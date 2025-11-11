// server.js
const express = require('express');
const path = require('path');
const app = express();
const fs = require('fs');
const multer = require('multer');

// Load config from config.json, with process.env fallbacks
let config = {
  port: 3000,
  environment: 'development',
  server: { corsOrigin: '*' },
  admin: { apiKey: 'Khxzi2010_ADMIN_KEY_SECURE', bootstrapPassword: 'Khxzi2010' },
  database: { dataFile: 'data.json', autoSave: true, saveInterval: 5000 },
  webrtc: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] },
  features: { botSimulation: true, registrationApprovalRequired: true, enableBanSystem: true, enableAppeals: true }
};

try {
  const configFile = path.join(__dirname, 'config.json');
  if (fs.existsSync(configFile)) {
    const configData = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    config = Object.assign(config, configData);
    console.log('Loaded config from config.json');
  }
} catch (e) {
  console.warn('Failed to load config.json, using defaults:', e.message);
}

// Apply env overrides (process.env takes precedence)
config.port = process.env.PORT || config.port;
config.environment = process.env.NODE_ENV || config.environment;
if (process.env.ADMIN_API_KEY) config.admin.apiKey = process.env.ADMIN_API_KEY;
if (process.env.ADMIN_PASSWORD) config.admin.bootstrapPassword = process.env.ADMIN_PASSWORD;

const port = config.port;
const http = require('http').createServer(app);
const io = require('socket.io')(http, { cors: { origin: config.server.corsOrigin } });

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'avatar-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: function (req, file, cb) {
    // Accept images only
    if (!file.originalname.match(/\.(jpg|jpeg|png|gif)$/)) {
      return cb(new Error('Only image files are allowed!'), false);
    }
    cb(null, true);
  }
});



// Admin socket handlers (defined inline below)
const DATA_FILE = path.join(__dirname, 'data.json');

// In-memory data
let users = [];
let goals = [];
let chats = [];
let events = [];
let registrations = []; // pending registrations: { ...user, applicantSocket }
let bannedIPs = []; // list of banned IPs
let sessions = {}; // ip -> { userId, expires }
let formations = []; // saved formations: { id, name, slotAssignments, formationPositions, createdBy, createdAt }
let appeals = []; // ban appeals: { id, ip, reason, status, createdAt, decidedBy, decidedAt, decision }

// Bot management
let testBots = []; // Array of bot users
let botsActive = false;

// Persistence helpers
function loadData(){
  try{
    if(fs.existsSync(DATA_FILE)){
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const obj = JSON.parse(raw || '{}');
  users = obj.users || users;
  goals = obj.goals || goals;
  chats = obj.chats || chats;
  events = obj.events || events;
  registrations = obj.registrations || registrations;
  bannedIPs = obj.bannedIPs || bannedIPs;
  sessions = obj.sessions || sessions;
  formations = obj.formations || formations;
  appeals = obj.appeals || appeals;
      console.log('Loaded data:', { users: users.length, goals: goals.length, chats: chats.length, events: events.length, registrations: registrations.length });
    }
  }catch(e){ console.warn('Failed to load data file', e); }
}

function saveData(){
  try{
    const obj = { users, goals, chats, events, registrations, formations, appeals };
    obj.bannedIPs = bannedIPs;
    obj.sessions = sessions;
    fs.writeFileSync(DATA_FILE, JSON.stringify(obj, null, 2), 'utf8');
  }catch(e){ console.warn('Failed to save data file', e); }
}

// Load persisted data at startup
loadData();

// global handlers to surface otherwise-silent errors during runtime
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT_EXCEPTION', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (reason, p) => {
  console.error('UNHANDLED_REJECTION', reason);
});

// NOTE: persistent JSON files removed — data is kept in-memory only.

app.use(express.static(__dirname)); // serve index.html, style.css, assets/
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); // serve uploaded files
app.use(express.json());

// ===== ADMIN AUTH MIDDLEWARE =====
const adminAuthMiddleware = (req, res, next) => {
  const apiKey = req.headers['x-admin-key'] || req.body?.adminKey || req.query?.adminKey;
  if (apiKey === config.admin.apiKey) {
    return next();
  }
  // If no API key, check if user is admin (socket-based auth in socket handlers)
  // For now, reject without valid key
  res.status(401).json({ error: 'Unauthorized: invalid or missing admin API key' });
};

// Profile picture upload endpoint
app.post('/api/upload/profile-picture', upload.single('avatar'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const userId = req.body.userId;
    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    // Update user's profile picture URL in the users array
    const user = users.find(u => u.id === userId);
    if (user) {
      // Delete old profile picture if it exists
      if (user.avatar && String(user.avatar).startsWith('/uploads/')) {
        const oldFile = path.join(__dirname, user.avatar);
        if (fs.existsSync(oldFile)) {
          try{ fs.unlinkSync(oldFile); }catch(e){}
        }
      }

      // Store under `avatar` to match client usage
      user.avatar = '/uploads/' + req.file.filename;
      io.emit('user-updated', user); // Broadcast user update to all clients
      saveData();
    }

    res.json({ 
      success: true, 
      file: req.file,
      url: '/uploads/' + req.file.filename
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// Serve index.html for client-side routes so deep links work
const CLIENT_ROUTES = [
  '/admin',
  '/stats',
  '/players',
  '/myprofile',
  '/tos',
  '/privacypolicy',
  '/rules',
  '/vc',
  '/vc/:id',
  '/login',
  '/signup',
  '/logout',
  '/home',
  '/leaderboard',
  '/compare',
  '/formation',
  '/chat',
  '/user-profile'
];
CLIENT_ROUTES.forEach(r => {
  app.get(r, (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
});

// Serve VC deep-links as well (/vc/:id)
app.get('/vc/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Serve DM and user deep-links so client-side routing can open DMs or profiles
app.get('/users/:id/dm', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/user/:id/dm', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/users/:id/vc', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/user/:id/vc', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
// Optional: deep-link to a user's profile page
app.get('/users/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/user/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Support chat deep-links like /chat/:id to open a DM via client-side routing
app.get('/chat/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Appeals routes for banned users
app.get('/appeals/ban/chat', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/appeals/status', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ============ ADMIN API ENDPOINTS ============

// Admin Stats
app.get('/api/admin/stats', adminAuthMiddleware, (req, res) => {
  const activePlayers = users.filter(u => u.role !== 'admin').length;
  const activeMatches = Object.keys(matchRooms).length;
  const todayGoals = goals.length;
  const serverLoad = Math.round((activePlayers / 100) * 100) + '%';
  res.json({ activePlayers, activeMatches, todayGoals, serverLoad });
});

// Admin get all users
app.get('/api/admin/users', adminAuthMiddleware, (req, res) => {
  res.json(users);
});

// Admin get all matches
app.get('/api/admin/matches', adminAuthMiddleware, (req, res) => {
  const matches = Object.keys(matchRooms).map(rid => ({
    id: rid,
    players: Object.keys(matchRooms[rid].players || {}).length,
    status: 'Active'
  }));
  res.json(matches);
});

// Admin ban/unban user
app.post('/api/admin/users/:id/ban', adminAuthMiddleware, (req, res) => {
  const user = users.find(u => u.id === req.params.id);
  if (user) {
    user.banned = !user.banned;
    saveData();
    io.emit('user-updated', user);
    res.json({ ok: true, banned: user.banned });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

// Admin reset single user data
app.post('/api/admin/users/:id/reset', adminAuthMiddleware, (req, res) => {
  const user = users.find(u => u.id === req.params.id);
  if (user) {
    user.goals = 0;
    user.assists = 0;
    user.xp = 0;
    user.level = 1;
    saveData();
    
    // Remove user's goals
    goals = goals.filter(g => g.playerId !== user.id);
    io.emit('goals-updated', goals);
    io.emit('user-updated', user);
    io.emit('users-updated', users);
    
    res.json({ ok: true, message: `Reset data for ${user.username}` });
  } else {
    res.status(404).json({ error: 'User not found' });
  }
});

// Admin reset all data
app.post('/api/admin/reset-all', adminAuthMiddleware, (req, res) => {
  users = [];
  goals = [];
  chats = [];
  events = [];
  registrations = [];
  testBots = [];
  botsActive = false;
  
  saveData();
  io.emit('sync-data', { users, goals, chats, events });
  
  res.json({ ok: true, message: 'All data has been reset' });
});

// Admin start test bots
app.post('/api/admin/bots/start', adminAuthMiddleware, (req, res) => {
  const count = req.body.count || 10;
  
  if (botsActive && testBots.length > 0) {
    return res.status(400).json({ error: 'Bots already running' });
  }

  // Create bot users
  testBots = [];
  const botNames = ['Bot_Alpha', 'Bot_Beta', 'Bot_Gamma', 'Bot_Delta', 'Bot_Epsilon', 
                     'Bot_Zeta', 'Bot_Eta', 'Bot_Theta', 'Bot_Iota', 'Bot_Kappa'];
  
  for (let i = 0; i < Math.min(count, botNames.length); i++) {
    const bot = {
      id: 'bot_' + Math.random().toString(36).slice(2, 9),
      username: botNames[i],
      email: botNames[i].toLowerCase() + '@bots.test',
      goals: 0,
      assists: 0,
      xp: 0,
      level: 1,
      avatar: null,
      role: 'user',
      approved: true,
      createdAt: new Date().toISOString()
    };
    testBots.push(bot);
    users.push(bot);
  }
  
  botsActive = true;
  startBotActivities();
  saveData();
  io.emit('users-updated', users);
  
  res.json({ ok: true, count: testBots.length, message: `${testBots.length} bots started` });
});

// Admin stop test bots
app.post('/api/admin/bots/stop', adminAuthMiddleware, (req, res) => {
  if (!botsActive) {
    return res.status(400).json({ error: 'No bots running' });
  }

  // Stop bot interval
  if (global.botActivityInterval) {
    clearInterval(global.botActivityInterval);
    global.botActivityInterval = null;
  }

  // Remove bot users and their goals
  const botIds = testBots.map(b => b.id);
  users = users.filter(u => !botIds.includes(u.id));
  goals = goals.filter(g => !botIds.includes(g.playerId));
  chats = chats.filter(c => !botIds.includes(c.from) && !botIds.includes(c.to));

  testBots = [];
  botsActive = false;
  
  saveData();
  io.emit('users-updated', users);
  io.emit('goals-updated', goals);
  io.emit('chats-updated', chats);

  res.json({ ok: true, message: 'All bots stopped and removed' });
});

// ===== REGISTRATION MANAGEMENT ENDPOINTS =====

// Get pending registrations (admin only)
app.get('/api/admin/registrations/pending', adminAuthMiddleware, (req, res) => {
  try {
    // Filter out applicantSocket from each registration before sending
    const filtered = registrations.map(r => {
      const copy = {...r};
      delete copy.applicantSocket;
      return copy;
    });
    res.json(filtered);
  } catch(e) {
    console.error('Error getting registrations:', e);
    res.status(500).json({ error: 'Failed to load registrations' });
  }
});

// Admin: list chats (including DMs)
app.get('/api/admin/chats', adminAuthMiddleware, (req, res) => {
  try {
    res.json(chats || []);
  } catch (e) { res.status(500).json({ error: 'failed' }); }
});

// Admin: make a user admin
app.post('/api/admin/users/:id/make-admin', adminAuthMiddleware, (req, res) => {
  try {
    const id = req.params.id;
    const u = users.find(x=>x.id===id);
    if(!u) return res.status(404).json({ error: 'not found' });
    u.role = 'admin';
    saveData();
    io.emit('users-updated', users);
    res.json({ ok:true });
  } catch(e){ res.status(500).json({ error: String(e) }); }
});

// Admin: delete a goal by id
app.post('/api/admin/goals/:id/delete', adminAuthMiddleware, (req, res) => {
  try {
    const id = req.params.id;
    const g = goals.find(x=>x.id===id);
    if(!g) return res.status(404).json({ error: 'not found' });
    // update user stats
    const p = users.find(u=>u.id===g.playerId);
    if(p) p.goals = Math.max(0, (p.goals||0)-1);
    if(g.assistBy){ const a = users.find(u=>u.id===g.assistBy); if(a) a.assists = Math.max(0, (a.assists||0)-1); }
    goals = goals.filter(x=>x.id!==id);
    saveData();
    io.emit('goals-updated', goals);
    io.emit('users-updated', users);
    res.json({ ok:true });
  } catch(e){ res.status(500).json({ error: String(e) }); }
});

// Admin: list appeals
app.get('/api/admin/appeals', adminAuthMiddleware, (req, res) => {
  try{ res.json(appeals || []); } catch(e){ res.status(500).json({ error:'failed' }); }
});

// Approve registration (admin only)
app.post('/api/admin/registrations/approve', adminAuthMiddleware, (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    
    // Find registration
    const regIndex = registrations.findIndex(r => r.id === userId);
    if (regIndex < 0) return res.status(404).json({ error: 'Registration not found' });
    
    const reg = registrations[regIndex];
    
    // Add user to users list with approved status
    let user = users.find(u => u.id === userId);
    if (!user) {
      user = {
        ...reg,
        role: 'user',
        approved: true,
        approvedAt: new Date().toISOString()
      };
      delete user.applicantSocket;
      users.push(user);
    } else {
      user.approved = true;
      user.approvedAt = new Date().toISOString();
    }
    
    // Notify applicant if connected
    if (reg.applicantSocket) {
      io.to(reg.applicantSocket).emit('registration-approved', { 
        message: 'Your registration has been approved! You can now login.' 
      });
    }
    
    // Remove from pending
    registrations.splice(regIndex, 1);
    
    saveData();
    io.emit('users-updated', users);
    res.json({ ok: true, message: `${reg.username} approved` });
  } catch(e) {
    console.error('Error approving registration:', e);
    res.status(500).json({ error: 'Failed to approve registration' });
  }
});

// Deny registration (admin only)
app.post('/api/admin/registrations/deny', adminAuthMiddleware, (req, res) => {
  try {
    const { userId, reason } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    
    // Find registration
    const regIndex = registrations.findIndex(r => r.id === userId);
    if (regIndex < 0) return res.status(404).json({ error: 'Registration not found' });
    
    const reg = registrations[regIndex];
    
    // Notify applicant if connected
    if (reg.applicantSocket) {
      io.to(reg.applicantSocket).emit('registration-denied', { 
        reason: reason || 'Your registration was denied',
        message: `Registration denied: ${reason || 'Does not meet requirements'}`
      });
    }
    
    // Remove from pending
    registrations.splice(regIndex, 1);
    
    // Remove user from users list if exists
    users = users.filter(u => u.id !== userId);
    
    saveData();
    io.emit('users-updated', users);
    res.json({ ok: true, message: `${reg.username} denied` });
  } catch(e) {
    console.error('Error denying registration:', e);
    res.status(500).json({ error: 'Failed to deny registration' });
  }
});

// ===== BOT ACTIVITIES FUNCTION =====
function startBotActivities() {
  if (global.botActivityInterval) clearInterval(global.botActivityInterval);

  global.botActivityInterval = setInterval(() => {
    if (!botsActive || testBots.length === 0) return;

    // Random bot actions
    const action = Math.random();

    if (action < 0.5) {
      // Bot scores a goal
      const bot = testBots[Math.floor(Math.random() * testBots.length)];
      const assister = Math.random() > 0.3 ? testBots[Math.floor(Math.random() * testBots.length)] : null;
      
      const goal = {
        id: 'g_' + Math.random().toString(36).slice(2, 9),
        playerId: bot.id,
        playerName: bot.username,
        date: new Date().toISOString(),
        type: ['regular', 'header', 'ninja'][Math.floor(Math.random() * 3)],
        assistBy: assister && assister.id !== bot.id ? assister.id : null,
        assistByName: assister && assister.id !== bot.id ? assister.username : null,
        createdAt: new Date().toISOString()
      };

      goals.push(goal);
      
      bot.goals = (bot.goals || 0) + 1;
      bot.xp = (bot.xp || 0) + 10;

      if (assister && assister.id !== bot.id) {
        assister.assists = (assister.assists || 0) + 1;
        assister.xp = (assister.xp || 0) + 6;
      }

      io.emit('goal-added', goal);
      io.emit('goals-updated', goals);
      io.emit('users-updated', users);
    } else if (action < 0.8) {
      // Bot sends DM
      const fromBot = testBots[Math.floor(Math.random() * testBots.length)];
      const toUser = users[Math.floor(Math.random() * users.length)];
      
      if (toUser && toUser.id !== fromBot.id) {
        const messages = [
          'Great match! 🎉',
          'Nice goal! ⚽',
          'Let\'s play next match!',
          'You\'re amazing! 💪',
          'Teamwork makes the dream work! 🤝',
          'See you in the next game! 👋'
        ];

        const dmMsg = {
          id: 'c_' + Math.random().toString(36).slice(2, 9),
          from: fromBot.id,
          fromName: fromBot.username,
          to: toUser.id,
          msg: JSON.stringify({ type: 'dm', text: messages[Math.floor(Math.random() * messages.length)] }),
          time: new Date().toISOString()
        };

        chats.push(dmMsg);
        io.emit('dm-received', {
          from: fromBot.id,
          fromName: fromBot.username,
          msgPreview: dmMsg.msg,
          time: dmMsg.time
        });
      }
    } else {
      // Bot updates stats
      const bot = testBots[Math.floor(Math.random() * testBots.length)];
      bot.xp = (bot.xp || 0) + Math.floor(Math.random() * 5);
      io.emit('user-updated', bot);
    }

    saveData();
  }, 3000); // Every 3 seconds
}

// ===== BROADCAST SYNC FUNCTION =====
function broadcastSync(socket) {
  const payload = { users, goals, chats, events };
  if (socket) socket.emit('sync-data', payload);
  else io.emit('sync-data', payload);
}

// Match rooms and sockets
const rooms = {}; // roomId -> Set of socketIds

// Simple authoritative simulation rooms
const matchRooms = {};

// Formation slot definitions (4-4-2)
                                                                   
formations = {
  home: [
    { pos: [-45, 1, 0], role: 'GK' },
    { pos: [-35, 1, -15], role: 'LB' },
    { pos: [-35, 1, -5], role: 'CB' },
    { pos: [-35, 1, 5], role: 'CB' },
    { pos: [-35, 1, 15], role: 'RB' },
    { pos: [-20, 1, -20], role: 'LM' },
    { pos: [-20, 1, -7], role: 'CM' },
    { pos: [-20, 1, 7], role: 'CM' },
    { pos: [-20, 1, 20], role: 'RM' },
    { pos: [-10, 1, -7], role: 'ST' },
    { pos: [-10, 1, 7], role: 'ST' }
  ],
  away: [
    { pos: [45, 1, 0], role: 'GK' },
    { pos: [35, 1, 15], role: 'LB' },
    { pos: [35, 1, 5], role: 'CB' },
    { pos: [35, 1, -5], role: 'CB' },
    { pos: [35, 1, -15], role: 'RB' },
    { pos: [20, 1, 20], role: 'LM' },
    { pos: [20, 1, 7], role: 'CM' },
    { pos: [20, 1, -7], role: 'CM' },
    { pos: [20, 1, -20], role: 'RM' },
    { pos: [10, 1, 7], role: 'ST' },
    { pos: [10, 1, -7], role: 'ST' }
  ]
};
function createMatchRoom(hostSocket, options){
  const roomId = 'm_' + Math.random().toString(36).slice(2,8);
  matchRooms[roomId] = {
    players: {},
    slots: {}, // slotId -> socketId
    ball: { pos: { x:0, y:0.22, z:0 }, vel: { x:0, y:0, z:0 } },
    options: options || {},
    host: hostSocket.id,
    interval: null
  };

  // start authoritative tick
  matchRooms[roomId].interval = setInterval(()=> {
    try{ runMatchTick(roomId, 1/20); }catch(e){ console.warn('match tick err', e); }
  }, 50);

  return roomId;
}

function destroyMatchRoom(roomId){
  const r = matchRooms[roomId];
  if(!r) return;
  if(r.interval) clearInterval(r.interval);
  delete matchRooms[roomId];
}

function runMatchTick(roomId, dt){
  const room = matchRooms[roomId];
  if(!room) return;
  // simple physics: integrate player velocities, ball physics
  // players: apply velocity to pos
  for(const sid in room.players){
    const p = room.players[sid];
    p.pos.x += (p.vel.x || 0) * dt;
    p.pos.z += (p.vel.z || 0) * dt;
    // clamp bounds
    p.pos.x = Math.max(-48, Math.min(48, p.pos.x));
    p.pos.z = Math.max(-30, Math.min(30, p.pos.z));
  }

  // ball physics (very simple)
  const ball = room.ball;
  // gravity and ground
  ball.vel.y += -9.81 * dt;
  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;
  ball.pos.z += ball.vel.z * dt;
  if(ball.pos.y <= 0.22){
    ball.pos.y = 0.22;
    if(ball.vel.y < 0) ball.vel.y *= -0.35;
    ball.vel.x *= 0.92;
    ball.vel.z *= 0.92;
    if(Math.abs(ball.vel.x) < 0.05) ball.vel.x = 0;
    if(Math.abs(ball.vel.z) < 0.05) ball.vel.z = 0;
  }

  // simple collision: if player close to ball and moving, transfer small impulse
  for(const sid in room.players){
    const p = room.players[sid];
    const dx = ball.pos.x - p.pos.x; const dz = ball.pos.z - p.pos.z;
    const dist2 = dx*dx + dz*dz;
    if(dist2 < 1.2*1.2){
      // player touches ball, if player has input vel, nudge ball
      const speed = Math.hypot(p.vel.x||0, p.vel.z||0);
      if(speed > 0.2){
        ball.vel.x = (p.vel.x || 0) * 0.9;
        ball.vel.z = (p.vel.z || 0) * 0.9;
        ball.vel.y = 0.5;
      }
    }
  }

  // bounds
  if(ball.pos.x > 50){ ball.pos.x = 50; ball.vel.x *= -0.6; }
  if(ball.pos.x < -50){ ball.pos.x = -50; ball.vel.x *= -0.6; }
  if(ball.pos.z > 32){ ball.pos.z = 32; ball.vel.z *= -0.6; }
  if(ball.pos.z < -32){ ball.pos.z = -32; ball.vel.z *= -0.6; }

  // broadcast state to room
  io.to(roomId).emit('sim-state', { slots: room.slots, players: room.players, ball: room.ball });
}

io.on('connection', socket => {
  console.log('socket connected', socket.id);

  // Send full data when client asks or on connect
  socket.on('request-sync', () => broadcastSync(socket));

  socket.on('presence', data => {
    socket.username = data.username;
    socket.userId = data.userId;
  });

  // Clients may send a full users array (sync) or individual user actions
  socket.on('sync-users', (u) => { users = u || []; io.emit('users-updated', users); saveData(); });
  socket.on('create-user', (u) => { users.unshift(u); io.emit('user-created', u); saveData(); });
  socket.on('update-user', (u) => { const i = users.findIndex(x=>x.id===u.id); if(i>=0) users[i]=u; io.emit('user-updated', u); saveData(); });
  socket.on('delete-user', (id) => { users = users.filter(x=>x.id!==id); io.emit('user-deleted', id); saveData(); });

  // Chats
  socket.on('sync-chats', c => { chats = c || []; io.emit('chats-updated', chats); saveData(); });
  socket.on('sync-events', e => { events = e || []; io.emit('events-updated', events); saveData(); });
  
  // New registration submitted by a client
  socket.on('new-registration', (reg) => {
    try{
      // ensure reg has id
      if(!reg || !reg.id) return;
      // store pending registration with applicant socket id
      const r = { ...reg, applicantSocket: socket.id, ip: socket.handshake.address, createdAt: new Date().toISOString() };
  registrations.push(r);

      // notify connected admin sockets only
  io.sockets.sockets.forEach(s => {
        try{
          const sidUserId = s.userId;
          if(!sidUserId) return;
          const u = users.find(x=>x.id===sidUserId);
          if(u && u.role === 'admin'){
            s.emit('registration-notification', r);
          }
        }catch(e){/* ignore per-socket errors */}
      });
      saveData();
    }catch(e){ console.warn('new-registration handler error', e); }
  });

  // Admin asks for list of pending registrations
  socket.on('get-pending-registrations', () => {
    socket.emit('pending-registrations', registrations);
  });

  // Formations: save, list, delete, and realtime change
  socket.on('get-formations', () => {
    socket.emit('formations-updated', formations);
  });

  socket.on('save-formation', (f, cb) => {
    try{
      // f: { id?, name, slotAssignments, formationPositions, createdBy }
      if(!f || !f.name || !f.slotAssignments) return cb && cb({ ok:false, error: 'invalid' });
      if(!f.id){ f.id = 'f' + Math.random().toString(36).slice(2,9); f.createdAt = new Date().toISOString(); formations.push(f); }
      else {
        const i = formations.findIndex(x=>x.id===f.id);
        if(i>=0) formations[i] = Object.assign({}, formations[i], f);
        else { f.createdAt = new Date().toISOString(); formations.push(f); }
      }
      io.emit('formations-updated', formations);
      saveData();
      cb && cb({ ok:true, id: f.id });
    }catch(e){ console.warn('save-formation error', e); cb && cb({ ok:false, error: String(e) }); }
  });

  socket.on('delete-formation', ({ id }, cb) => {
    try{
      formations = formations.filter(x=>x.id !== id);
      io.emit('formations-updated', formations);
      saveData();
      cb && cb({ ok:true });
    }catch(e){ console.warn('delete-formation error', e); cb && cb({ ok:false }); }
  });

  // lightweight realtime change broadcast when someone updates slot assignments without saving
  socket.on('formation-changed', (payload) => {
    // payload: { slotAssignments }
    socket.broadcast.emit('formation-changed', payload);
  });

  // Admin approves a registration
  socket.on('approve-registration', ({ userId }) => {
    try{
      // verify requester is admin
      const requester = users.find(u=>u.id===socket.userId);
      if(!requester || requester.role !== 'admin') return;

      // find registration
      const reg = registrations.find(r=>r.id===userId);
      // ensure user exists in users list; if not, add
      let usr = users.find(u=>u.id===userId);
      if(!usr && reg) {
        usr = { ...reg, role: 'user' };
        // remove applicantSocket before adding to users
        delete usr.applicantSocket;
        users.push(usr);
      } else if(usr) {
        usr.role = 'user';
      }

      // notify applicant socket if connected
      if(reg && reg.applicantSocket){
        io.to(reg.applicantSocket).emit('registration-decision', { userId, approved: true });
      }

      // remove from pending list
      registrations = registrations.filter(r=>r.id!==userId);

      // broadcast updated users
      io.emit('users-updated', users);
      saveData();
    }catch(e){ console.warn('approve-registration error', e); }
  });
  socket.on('deny-registration', ({ userId, reason }) => {
    try{
      const requester = users.find(u=>u.id===socket.userId);
      if(!requester || requester.role !== 'admin') return;

      const reg = registrations.find(r=>r.id===userId);
      if(reg && reg.applicantSocket){
        // when denied, ban the IP by default
        if(reg.ip) bannedIPs.push(reg.ip);
        io.to(reg.applicantSocket).emit('registration-decision', { userId, approved: false, reason: reason || 'Denied by admin' });
      }

      // remove registration and any user entry
      registrations = registrations.filter(r=>r.id!==userId);
      users = users.filter(u=>u.id!==userId || (u.role && u.role !== 'pending'));

      io.emit('users-updated', users);
      saveData();
    }catch(e){ console.warn('deny-registration error', e); }
  });
  socket.on('chat-message', msg => {
    try{
      console.log('[VERBOSE] chat-message received:', { from: msg.fromName, msgPreview: (msg.msg||'').slice(0,50) });
      // ensure chat has id and timestamp
      if(!msg.id) msg.id = 'c' + Math.random().toString(36).slice(2,9);
      if(!msg.time) msg.time = new Date().toISOString();
      chats.push(msg);
      io.emit('chat-message', msg);
      io.emit('chats-updated', chats);
      saveData();
      console.log('[VERBOSE] chat-message broadcast complete:', { id: msg.id });
    }catch(e){ console.warn('chat-message error', e); }
  });

  // Direct message passthrough: emit to recipient sockets and notify sender
  socket.on('dm-send', (payload) => {
    try{
      // payload: { toUserId, from, fromName, msg, time }
      if(!payload || !payload.toUserId) return;
      console.log('[VERBOSE] dm-send received:', { from: payload.fromName, to: payload.toUserId, msgPreview: (payload.msg||'').slice(0,50) });
      // notify online sockets for that user
      let notifiedSockets = 0;
      io.sockets.sockets.forEach(s => {
        try{
          if(s.userId && s.userId === payload.toUserId){
            s.emit('dm-received', { from: payload.from, fromName: payload.fromName, msgPreview: (payload.msg||'').slice(0,140), time: payload.time });
            notifiedSockets++;
          }
        }catch(e){ console.warn('dm socket notify error', e); }
      });
      console.log('[VERBOSE] dm-send notifications sent to', notifiedSockets, 'sockets');
      // also persist as a chat entry (type dm) so sender/recipient can fetch history
      const dmMsg = { id: 'c' + Math.random().toString(36).slice(2,9), from: payload.from, fromName: payload.fromName, to: payload.toUserId, msg: JSON.stringify({ type:'dm', text: payload.msg }), time: payload.time || new Date().toISOString() };
      chats.push(dmMsg); io.emit('chats-updated', chats); saveData();
    }catch(e){ console.warn('dm-send handler error', e); }
  });

  socket.on('delete-chat', ({ id }) => {
    const requester = users.find(u=>u.id===socket.userId);
    if(!requester || requester.role !== 'admin') return;
    chats = chats.filter(c=>c.id !== id);
    io.emit('chats-updated', chats);
    saveData();
  });

  // Admin: list VC sessions
  socket.on('admin-list-vc-sessions', () => {
    const requester = users.find(u=>u.id===socket.userId);
    if(!requester || requester.role !== 'admin') return;
    const sessions = Object.keys(matchRooms || {}).map(rid => ({ roomId: rid, players: Object.keys(matchRooms[rid].players || {}).length }));
    socket.emit('admin-vc-list', sessions);
  });

  // Admin: list DMs
  socket.on('admin-list-dms', () => {
    const requester = users.find(u=>u.id===socket.userId);
    if(!requester || requester.role !== 'admin') return;
    const dms = chats.filter(c => {
      try{ const p = typeof c.msg === 'string' ? JSON.parse(c.msg) : c.msg; return p && p.type === 'dm'; }catch(e){ return false; }
    });
    socket.emit('admin-dms', dms);
  });

  // Ban / unban IPs
  socket.on('admin-ban-ip', ({ ip, reason }) => {
    const requester = users.find(u=>u.id===socket.userId);
    if(!requester || requester.role !== 'admin') return;
    if(ip && !bannedIPs.includes(ip)) bannedIPs.push(ip);
    saveData();
  });
  socket.on('admin-unban-ip', ({ ip }) => {
    const requester = users.find(u=>u.id===socket.userId);
    if(!requester || requester.role !== 'admin') return;
    bannedIPs = bannedIPs.filter(x=>x !== ip);
    saveData();
  });

  // Appeals system
  socket.on('create-appeal', ({ reason }) => {
    try {
      const ip = socket.handshake.address;
      if (!bannedIPs.includes(ip)) {
        socket.emit('appeal-error', { error: 'IP not banned' });
        return;
      }

      // Check for existing pending appeal
      const existing = appeals.find(a => a.ip === ip && a.status === 'pending');
      if (existing) {
        socket.emit('appeal-error', { error: 'Appeal already pending' });
        return;
      }

      const appeal = {
        id: 'a' + Math.random().toString(36).slice(2,9),
        ip,
        reason,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      appeals.push(appeal);
      saveData();
      socket.emit('appeal-created', appeal);

      // Notify admins
      io.sockets.sockets.forEach(s => {
        try {
          const sidUserId = s.userId;
          if (!sidUserId) return;
          const u = users.find(x => x.id === sidUserId);
          if (u && u.role === 'admin') {
            s.emit('new-appeal-notification', appeal);
          }
        } catch(e) {}
      });
    } catch(e) {
      console.warn('create-appeal error', e);
      socket.emit('appeal-error', { error: 'Server error' });
    }
  });

  socket.on('get-appeals', () => {
    const requester = users.find(u=>u.id===socket.userId);
    if(!requester || requester.role !== 'admin') return;
    socket.emit('appeals-list', appeals);
  });

  socket.on('decide-appeal', ({ appealId, approved, reason }) => {
    try {
      const requester = users.find(u=>u.id===socket.userId);
      if(!requester || requester.role !== 'admin') return;

      const appeal = appeals.find(a => a.id === appealId);
      if (!appeal) return;

      appeal.status = approved ? 'approved' : 'rejected';
      appeal.decidedBy = requester.id;
      appeal.decidedAt = new Date().toISOString();
      appeal.decision = reason;

      if (approved) {
        bannedIPs = bannedIPs.filter(ip => ip !== appeal.ip);
      }

      saveData();
      io.emit('appeal-decided', appeal);
    } catch(e) {
      console.warn('decide-appeal error', e);
    }
  });

  socket.on('check-appeal-status', () => {
    try {
      const ip = socket.handshake.address;
      const appeal = appeals.find(a => a.ip === ip);
      if (appeal) {
        socket.emit('appeal-status', appeal);
      } else {
        socket.emit('appeal-status', null);
      }
    } catch(e) {
      console.warn('check-appeal-status error', e);
    }
  });

  // User login handshake: verifies IP and ban status before allowing session
  socket.on('user-login', ({ id }, cb) => {
    try{
      const user = users.find(u=>u.id===id);
      const ip = socket.handshake.address;
      if(!user) return cb && cb({ ok:false, reason: 'user-not-found' });
      if(bannedIPs.includes(ip)) return cb && cb({ ok:false, reason: 'banned', banned:true, redirect: '/appeals/ban/chat' });
      // if there's a pending registration from this ip that is not approved, block
      const pending = registrations.find(r=>r.ip === ip);
      if(pending) return cb && cb({ ok:false, reason: 'registration-pending' });
      // create a short session
      sessions[ip] = { userId: id, expires: Date.now() + (12*60*60*1000) };
      socket.userId = id;
      return cb && cb({ ok:true });
    }catch(e){ if(cb) cb({ ok:false, reason: String(e) }); }
  });
  

  // Poll voting: aggregate votes server-side and emit poll-updated (do not repost the poll message)
  socket.on('poll-vote', (data) => {
    try{
      // data: { pollId, voterId, selections: [indexes], multi }
      if(!data || !data.pollId || !data.voterId) return;
      // find chat message that contains the poll
      for(let i=0;i<chats.length;i++){
        const ch = chats[i];
        try{
          const payload = typeof ch.msg === 'string' ? JSON.parse(ch.msg) : ch.msg;
          if(payload && payload.type === 'poll' && payload.poll && payload.poll.id === data.pollId){
            const poll = payload.poll;
            poll.voters = poll.voters || {};
            poll.votes = poll.votes || (poll.options ? poll.options.map(()=>0) : []);

            // remove any previous single-selection vote if not multi
            if(!data.multi){
              const prev = poll.voters[data.voterId];
              if(typeof prev === 'number'){ poll.votes[prev] = Math.max(0, (poll.votes[prev]||0) - 1); }
            }

            // apply new selections
            const sels = Array.isArray(data.selections) ? data.selections : [data.selections];
            sels.forEach(sel => {
              const idx = Number(sel);
              if(isNaN(idx)) return;
              poll.votes[idx] = (poll.votes[idx]||0) + 1;
            });

            // store voter's choices (overwrite)
            poll.voters[data.voterId] = Array.isArray(data.selections) ? data.selections : data.selections[0] || data.selections;

            // write back to chats and persist
            payload.poll = poll;
            ch.msg = JSON.stringify(payload);
            chats[i] = ch;
            io.emit('poll-updated', { pollId: poll.id, chatTime: ch.time, poll });
            saveData();
            break;
          }
        }catch(e){ continue; }
      }
    }catch(e){ console.warn('poll-vote handler error', e); }
  });

  // Goals / assists
  socket.on('sync-goals', g => { goals = g || []; io.emit('goals-updated', goals); });
  socket.on('goal-added', data => {
    try{
      // prevent duplicate goals (ignore if a goal with same id already exists)
      if (data && data.id && goals.find(g => g.id === data.id)) {
        // already recorded, ignore
        return;
      }
      goals.push(data);
      // update user stats if present
      const player = users.find(u => u.id === data.playerId);
      if (player) {
        player.goals = (player.goals||0) + 1;
        player.xp = (player.xp||0) + ( (new Date(data.date).getDay()===4 || new Date(data.date).getDay()===5) ? 20 : 10 );
      }

      let assistTotal = null;
      if (data.assistBy) {
        const as = users.find(u=>u.id===data.assistBy);
        if(as){
          as.assists = (as.assists||0) + 1;
          as.xp = (as.xp||0) + ( (new Date(data.date).getDay()===4 || new Date(data.date).getDay()===5) ? 12 : 6 );
          assistTotal = as.assists;
        }
      }

      // emit an enriched payload so clients can trust server-side totals
      const payload = { ...data, totalGoals: player ? player.goals : null, assistTotal };

      // persist and broadcast
      saveData();
      io.emit('goals-updated', goals);
      io.emit('users-updated', users);
      io.emit('goal-added', payload);
    }catch(e){ console.warn('goal-added handler error', e); }
  });

  // Admin actions
  socket.on('reset-all', () => { users = []; goals = []; chats = []; events = []; registrations = []; io.emit('sync-data', { users, goals, chats, events }); saveData(); });

  // Allow client to check if a username is pending approval
  socket.on('check-pending', (username, cb) => {
    try{ const found = registrations.find(r => r.username === username); if(typeof cb === 'function') cb(!!found); }catch(e){ if(typeof cb === 'function') cb(false); }
  });

  // WebRTC signaling passthrough
  socket.on('webrtc-offer', (d) => {
    if(d.toSocket && io.sockets.sockets.get(d.toSocket)){
      io.to(d.toSocket).emit('webrtc-offer', d);
    }
  });
  socket.on('webrtc-answer', (d) => {
    if(d.toSocket && io.sockets.sockets.get(d.toSocket)){
      io.to(d.toSocket).emit('webrtc-answer', d);
    }
  });
  socket.on('webrtc-ice', (d) => {
    if(d.toSocket && io.sockets.sockets.get(d.toSocket)){
      io.to(d.toSocket).emit('webrtc-ice', d);
    }
  });

  // ===== DIRECT CALL (1:1) HANDLERS =====
  socket.on('initiate-call', (data) => {
    try {
      const { targetUserId, fromUserId, fromUsername } = data;
      if (!targetUserId) return;
      
      // Find socket(s) for target user
      let targetSockets = [];
      io.sockets.sockets.forEach(s => {
        if (s.userId === targetUserId) {
          targetSockets.push(s);
        }
      });

      if (targetSockets.length === 0) {
        // User not online
        socket.emit('call-rejected', { 
          fromUserId: targetUserId, 
          reason: 'offline',
          fromUsername: 'System'
        });
        return;
      }

      // Send incoming-call to all sockets for that user
      targetSockets.forEach(s => {
        s.emit('incoming-call', {
          fromUserId,
          fromUsername,
          fromSocketId: socket.id
        });
      });

      // Store call state
      socket.activeCallTarget = targetUserId;
    } catch(e) {
      console.warn('initiate-call error', e);
    }
  });

  socket.on('accept-call', (data) => {
    try {
      const { targetUserId } = data;
      const caller = io.sockets.sockets.get(socket.id);
      if (!caller) return;

      // Notify caller that call was accepted
      io.sockets.sockets.forEach(s => {
        if (s.userId === targetUserId) {
          s.emit('call-accepted', {
            fromUserId: socket.userId,
            fromUsername: socket.username || 'Peer'
          });
        }
      });

      socket.activeCallPeer = targetUserId;
    } catch(e) {
      console.warn('accept-call error', e);
    }
  });

  socket.on('reject-call', (data) => {
    try {
      const { targetUserId, reason } = data;
      
      io.sockets.sockets.forEach(s => {
        if (s.userId === targetUserId) {
          s.emit('call-rejected', {
            fromUserId: socket.userId,
            fromUsername: socket.username || 'Peer',
            reason: reason || 'declined'
          });
        }
      });
    } catch(e) {
      console.warn('reject-call error', e);
    }
  });

  socket.on('end-call', (data) => {
    try {
      const { targetUserId } = data;
      
      io.sockets.sockets.forEach(s => {
        if (s.userId === targetUserId) {
          s.emit('call-ended', {
            fromUserId: socket.userId,
            fromUsername: socket.username || 'Peer'
          });
        }
      });

      socket.activeCallPeer = null;
    } catch(e) {
      console.warn('end-call error', e);
    }
  });

  socket.on('cancel-call', (data) => {
    try {
      const { targetUserId } = data;
      
      io.sockets.sockets.forEach(s => {
        if (s.userId === targetUserId) {
          s.emit('call-cancelled', {
            fromUserId: socket.userId
          });
        }
      });

      socket.activeCallTarget = null;
    } catch(e) {
      console.warn('cancel-call error', e);
    }
  });

  // Multiplayer: create/join authoritative match rooms
  socket.on('sim-challenge', (payload) => {
    const roomId = createMatchRoom(socket, payload && payload.options);
    socket.join(roomId);
    rooms[roomId] = rooms[roomId] || new Set();
    rooms[roomId].add(socket.id);
    socket.emit('sim-challenge-created', { roomId });
  });

  socket.on('join-sim', ({ roomId }) => {
    try{
      const room = matchRooms[roomId];
      if(!room) { socket.emit('sim-join-failed', { reason: 'not found' }); return; }
      socket.join(roomId);
      rooms[roomId] = rooms[roomId] || new Set();
      rooms[roomId].add(socket.id);
      socket.emit('sim-joined', { roomId, state: { slots: room.slots, players: room.players, ball: room.ball } });
    }catch(e){ socket.emit('sim-join-failed', { reason: String(e) }); }
  });

  // Handle slot selection
  socket.on('sim-select-slot', ({ roomId, slot }) => {
    try{
      const room = matchRooms[roomId];
      if(!room) return;
      
      // Validate slot format (team_idx)
      const [team, idx] = slot.split('_');
      if(!team || !idx || !formations[team] || idx >= formations[team].length) return;
      
      // Check if slot is available
      if(room.slots[slot]) return;
      
      // Remove player from any previous slot
      Object.keys(room.slots).forEach(s => {
        if(room.slots[s] === socket.id) delete room.slots[s];
      });
      
      // Assign slot
      room.slots[slot] = socket.id;
      
      // Create or update player
      const pos = formations[team][idx].pos;
      const role = formations[team][idx].role;
      room.players[socket.id] = {
        id: socket.id,
        team,
        role,
        pos: { x: pos[0], y: pos[1], z: pos[2] },
        vel: { x:0, y:0, z:0 }
      };
      
      // Broadcast updated state
      io.to(roomId).emit('sim-state', {
        slots: room.slots,
        players: room.players,
        ball: room.ball
      });
    }catch(e){ console.warn('sim-select-slot error', e); }
  });

  socket.on('leave-sim', ({ roomId }) => {
    try{
      const room = matchRooms[roomId];
      if(room && room.players[socket.id]){ delete room.players[socket.id]; }
      socket.leave(roomId);
      if(rooms[roomId]) rooms[roomId].delete(socket.id);
      io.to(roomId).emit('sim-player-left', { id: socket.id });
    }catch(e){}
  });

  // Clients send control inputs: { roomId, input: { vx, vz, shoot, pass, power } }
  socket.on('sim-input', (data) => {
    try{
      const room = matchRooms[data.roomId];
      if(!room) return;
      const pl = room.players[socket.id];
      if(!pl) return;
      if(data.input){
        pl.vel.x = Number(data.input.vx) || 0;
        pl.vel.z = Number(data.input.vz) || 0;
        if(data.input.shoot){
          const dx = room.ball.pos.x - pl.pos.x; const dz = room.ball.pos.z - pl.pos.z;
          const dist2 = dx*dx + dz*dz;
          if(dist2 < 1.8*1.8){
            const len = Math.sqrt(dx*dx + dz*dz) || 1;
            room.ball.vel.x = (dx/len) * (data.input.power || 15);
            room.ball.vel.z = (dz/len) * (data.input.power || 15);
            room.ball.vel.y = 3.5;
          }
        }
        if(data.input.pass){
          let best=null; let bd=Infinity;
          for(const sid in room.players){ if(sid===socket.id) continue; const o=room.players[sid]; const dx=o.pos.x-pl.pos.x; const dz=o.pos.z-pl.pos.z; const d=dx*dx+dz*dz; if(d<bd){bd=d;best=o;} }
          if(best){ const dx=best.pos.x-pl.pos.x; const dz=best.pos.z-pl.pos.z; const len=Math.sqrt(dx*dx+dz*dz)||1; room.ball.vel.x=(dx/len)*10; room.ball.vel.z=(dz/len)*10; room.ball.vel.y=1.2; }
        }
      }
    }catch(e){ }
  });

  // room join/leave
  socket.on('join-room', ({ roomId, userId, username }) => {
    socket.join(roomId);
    socket.roomId = roomId;
    rooms[roomId] = rooms[roomId] || new Set();
    rooms[roomId].add(socket.id);
    const clients = Array.from(rooms[roomId]).map(sid => {
      const s = io.sockets.sockets.get(sid);
      return { socketId: sid, username: s ? s.username : 'unknown', userId: s ? s.userId : null };
    });
    io.to(socket.id).emit('room-users', { roomId, clients });
    socket.to(roomId).emit('user-joined-room', { socketId: socket.id, username });
  });

  socket.on('leave-room', ({ roomId }) => {
    if(rooms[roomId]) rooms[roomId].delete(socket.id);
    socket.leave(roomId);
    socket.to(roomId).emit('user-left-room', { socketId: socket.id });
  });

  socket.on('disconnect', () => {
    Object.keys(rooms).forEach(roomId => { rooms[roomId].delete(socket.id); });
    console.log('socket disconnected', socket.id);
  });
});

http.listen(port, ()=> {
  console.log('Server listening on port', port);
          saveData();
});
