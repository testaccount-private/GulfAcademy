
/* ========= Socket / in-memory helpers ========= */
let users = [], goals = [], chats = [], events = [];
let sessionUser = null;

function getUsers(){ return users; }
function setUsers(u){ users = u || []; try{ socket.emit('sync-users', users); }catch(e){}; renderAll(); }
function getGoals(){ return goals; }
function setGoals(g){ goals = g || []; try{ socket.emit('sync-goals', goals); }catch(e){}; renderAll(); }
function getChats(){ return chats; }
function setChats(c){ chats = c || []; /* local update only; server will broadcast chat-message when a new message is sent */ renderChat(); }
function getEvents(){ return events; }
function setEvents(e){ events = e || []; try{ socket.emit('sync-events', events); }catch(e){}; renderFeed(); }

function setCurrent(user){ sessionUser = user; if(user) localStorage.setItem('current_user', JSON.stringify(user)); else localStorage.removeItem('current_user'); }
function getCurrent(){ if(!sessionUser){ try{ sessionUser = JSON.parse(localStorage.getItem('current_user')); }catch(e){ sessionUser = null; } } return sessionUser; }

/* Render small user mini card in the header */
function renderUserMini(){
  const el = document.getElementById('userMini');
  if(!el) return;
  const cur = getCurrent();
  if(!cur){ el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  const avatar = cur.avatar || '/assets/default-avatar.png';
  el.innerHTML = `
    <div class="user-mini-inner">
      <img src="${avatar}" class="mini-avatar" onerror="this.src='/assets/default-avatar.png'" />
      <div class="mini-meta">
        <div class="mini-name">${escapeHtml(cur.username)}</div>
        <div class="mini-actions"><button id="logoutBtn" class="btn small">Logout</button></div>
      </div>
    </div>`;
  // wire logout
  const btn = document.getElementById('logoutBtn'); if(btn) btn.onclick = ()=>{ setCurrent(null); renderAll(); showPage('login'); };
}

/* ========= Socket.io setup ========= */
const socket = io();

// DM notifications map: senderId -> unread count
window.dmNotifications = window.dmNotifications || {};

socket.on('dm-received', (d) => {
  try{
    if(!d || !d.from) return;
    window.dmNotifications[d.from] = (window.dmNotifications[d.from] || 0) + 1;
    // toast
    const t = document.createElement('div'); t.className = 'goal-notif animate'; t.innerHTML = `<div style="font-weight:700">DM from ${escapeHtml(d.fromName)}</div><div style="font-size:0.9rem;margin-top:4px">${escapeHtml(d.msgPreview||'Sent you a message')}</div>`; document.body.appendChild(t); setTimeout(()=> t.classList.add('hide'), 2600); setTimeout(()=> t.remove(), 3200);
    renderUsers();
  }catch(e){ console.warn('dm received render err', e); }
});

socket.on('connect', ()=> {
  console.log('Socket connected', socket.id);
  // request full sync
  socket.emit('request-sync');
  // announce presence if we have a session
  const cur = getCurrent();
  if(cur) socket.emit('presence', { userId: cur.id, username: cur.username });
});

socket.on('sync-data', data => {
  users = data.users || [];
  goals = data.goals || [];
  chats = data.chats || [];
  events = data.events || [];
  renderAll();
});

socket.on('users-updated', d => { users = d || []; renderAll(); });
socket.on('user-created', u => { users.unshift(u); renderAll(); });
socket.on('user-updated', u => { const i = users.findIndex(x=>x.id===u.id); if(i>=0) users[i]=u; renderAll(); });
socket.on('user-deleted', id => { users = users.filter(x=>x.id!==id); renderAll(); });

socket.on('goals-updated', d => { goals = d || []; renderAll(); });
socket.on('goal-added', data => {
  goals.push(data);
  const p = users.find(u=>u.id===data.playerId);
  if(p){ p.goals = (p.goals||0)+1; p.xp = (p.xp||0) + (isMatchday(data.date)?20:10); }
  renderStats(); renderLeaderboard(); renderUsers();
  pushFeed(`${data.playerName}: GOAL`);
  showGoalNotif(data.playerName, p ? p.goals : 0);
});

socket.on('chats-updated', d => { chats = d || []; renderChat(); });
socket.on('chat-message', msg => { chats.push(msg); renderChat(); pushFeed(`${msg.fromName}: ${msg.msg}`); });

// Registration notifications for admins
socket.on('registration-notification', (reg) => {
  // show a modal with Approve / Deny
  const html = document.createElement('div');
  html.className = 'modal';
  html.innerHTML = `
    <div class="modal-card">
      <h3>New Registration</h3>
      <div><strong>${escapeHtml(reg.username)}</strong> applied to join.</div>
      <div style="margin-top:8px;">
        <div>Position: ${escapeHtml(reg.position||'-')}</div>
        <div>Jersey: ${escapeHtml(reg.jersey||'-')}</div>
        <div>Submitted: ${new Date(reg.createdAt).toLocaleString()}</div>
      </div>
      <div class="row" style="margin-top:12px;">
        <button id="approve_reg_${reg.id}" class="btn primary">Approve</button>
        <button id="deny_reg_${reg.id}" class="btn danger">Deny</button>
        <button id="dismiss_reg_${reg.id}" class="btn">Close</button>
      </div>
    </div>
  `;
  document.getElementById('modalRoot').appendChild(html);
  document.getElementById(`approve_reg_${reg.id}`).onclick = ()=>{
    socket.emit('approve-registration', { userId: reg.id });
    html.remove();
  };
  document.getElementById(`deny_reg_${reg.id}`).onclick = ()=>{
    const reason = prompt('Optional reason for denial:');
    socket.emit('deny-registration', { userId: reg.id, reason });
    html.remove();
  };
  document.getElementById(`dismiss_reg_${reg.id}`).onclick = ()=> html.remove();
});

// Applicant receives decision
socket.on('registration-decision', (d) => {
  if(!d) return;
  if(d.approved){
    alert('Your application was approved. You can now log in.');
  } else {
    alert('Your application was denied. ' + (d.reason || ''));
    // remove local pending user if present
    const users = getUsers();
    const filtered = users.filter(u=>u.id!==d.userId);
    setUsers(filtered);
    // show login
    showPage('login');
  }
});

socket.on('events-updated', d => { events = d || []; renderFeed(); });

// formations list updated from server
let savedFormations = [];
socket.on('formations-updated', (f) => { savedFormations = f || []; renderSavedFormations(); });
socket.on('formation-changed', (payload) => {
  // apply live changes from others (non-persistent unless saved)
  if(payload && payload.slotAssignments){ slotAssignments = payload.slotAssignments || {}; renderFormation(); }
});

// passthrough signaling listeners are still handled later in file

function uid(){ return 'u'+Math.random().toString(36).slice(2,9); }
function nowISO(){ return new Date().toISOString(); }
function isMatchday(dateISO){
  // matchday if Thursday (4) or Friday (5)
  const d = new Date(dateISO || Date.now());
  const day = d.getDay(); // 0 Sun ... 4 Thu 5 Fri
  return day===4 || day===5;
}

/* ========= UI Navigation ========= */
const pages = document.querySelectorAll('.page');
function showPage(id){
  pages.forEach(p=> p.classList.add('hidden'));
  document.getElementById('page-'+id).classList.remove('hidden');
  // update user mini
  renderUserMini();
}

document.body.addEventListener('click', e=>{
  if(e.target.matches('[data-nav]')) {
  const nav = e.target.getAttribute('data-nav');
  const path = '/' + nav;
  history.pushState(null, '', path);
  showPage(nav);
  } else if(e.target.matches('[data-back]')) {
  const to = e.target.getAttribute('data-back');
  const path = to === 'home' ? '/' : '/' + to;
  history.pushState(null, '', path);
  showPage(to);
  }
});

/* ========= Initial rendering ========= */
const loginForm = document.getElementById('loginForm');
const showRegisterBtn = document.getElementById('showRegister');

showRegisterBtn.addEventListener('click', ()=> showRegisterModal());

loginForm.addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const u = document.getElementById('loginUsername').value.trim();
  const p = document.getElementById('loginPassword').value;
  const stay = document.getElementById('stayLogged').checked;
  if(!u || !p) return alert('Enter username & password.');
  handleLogin(u,p,stay);
});

async function handleLogin(username, password, stay){
  // Prevent login if this username has a pending registration on the server
  try{
    const isPending = await new Promise(resolve => {
      try{ socket.emit('check-pending', username, (res) => resolve(!!res)); }
      catch(e){ resolve(false); }
    });
    if(isPending){ return alert('Your registration is pending approval. You cannot login until an admin approves your application.'); }
  }catch(e){ /* ignore and proceed if check fails */ }

  // special admin bootstrap: if username/password match admin creds, create admin user if not exists
  let users = getUsers();
  const adminUsername = 'Khxzi';
  const adminPassword = 'Khxzi2010';
  let found = users.find(x=>x.username===username && x.password===password);
  if(!found && username===adminUsername && password===adminPassword){
    // create admin user
    const admin = {
      id: uid(),
      username: adminUsername,
      password: adminPassword,
      role: 'admin',
      ovr: 0,
      jersey: null,
      position: '',
      goals: 0,
      assists: 0,
      xp: 0,
      level: 1,
      avatar: '/assets/logo.png',
      createdAt: nowISO()
    };
    users.push(admin); setUsers(users);
    found = admin;
  }

  if(!found){
    // if user not found, ask to create account
    if(confirm('User not found. Create account with these credentials?')){
      const newU = {
        id: uid(),
        username,
        password,
        role: 'user',
        ovr: 0,
        jersey: null,
        position: '',
        goals: 0,
        assists: 0,
        xp: 0,
        level: 1,
        avatar: '/assets/logo.png',
        createdAt: nowISO()
      };
      users.push(newU); setUsers(users);
      found = newU;
    } else return;
  }

  // Block login for local 'pending' users just in case client-side state contains them
  if(found && found.role === 'pending'){
    return alert('Your registration is still pending approval. You cannot login until an admin approves your application.');
  }

  // login success
  setCurrent(found);
  if(stay) saveSession(found);
  pushEvent({ type: 'login', text: `${found.username} logged in`, date: nowISO() });
  renderAll();
  showPage('home');
  socket.emit('user-login', {id: found.id, username: found.username});
}

/* Add session management */
function checkSession() {
  const session = localStorage.getItem('gulf_session');
  if (session) {
    try {
      const { user, expires } = JSON.parse(session);
      if (new Date().getTime() < expires) {
        // Valid session
        setCurrent(user);
        return true;
      }
    } catch(e) {}
    // Invalid/expired session
    localStorage.removeItem('gulf_session');
  }
  return false;
}

function saveSession(user) {
  const expires = new Date().getTime() + (12 * 60 * 60 * 1000); // 12 hours
  localStorage.setItem('gulf_session', JSON.stringify({
    user,
    expires
  }));
}

/* Replace showUserProfile function */
function showUserProfile(userId) {
  const users = getUsers();
  const user = users.find(u => u.id === userId);
  if(!user) return;
  
  const isOwnProfile = user.id === getCurrent()?.id;
  const goals = getGoals();
  const userGoals = goals.filter(g => g.playerId === userId);
  const userAssists = goals.filter(g => g.assistById === userId);
  
  // Calculate badges
  const badges = [
    {id: 'scorer', name: '⚽ Scorer', earned: user.goals >= 5},
    {id: 'playmaker', name: '👟 Playmaker', earned: user.assists >= 5},
    {id: 'veteran', name: '🌟 Veteran', earned: user.level >= 5},
    {id: 'elite', name: '👑 Elite', earned: user.ovr >= 85},
    {id: 'pro', name: '🏆 Pro', earned: (user.goals + user.assists) >= 20}
  ];

  document.getElementById('userProfileContent').innerHTML = `
    <div class="profile-header">
      <div class="profile-avatar-wrap">
        <img src="${user.avatar || '/assets/default-avatar.png'}" 
             class="big-avatar" 
             onerror="this.src='/assets/default-avatar.png'"
             ${isOwnProfile ? 'onclick="changePFP()"' : ''}>
        ${isOwnProfile ? '<div class="avatar-hint">Click to change</div>' : ''}
      </div>
      <div class="profile-info">
        <h3>${escapeHtml(user.username)}</h3>
        <div class="profile-details">
          <div>Position: ${escapeHtml(user.position || '-')}</div>
          <div>Jersey: #${user.jersey || '-'}</div>
          <div>OVR: ${user.ovr || 0}</div>
        </div>
        <div class="badges-container">
          ${badges.filter(b => b.earned).map(b => 
            `<span class="badge" title="${b.name}">${b.name}</span>`
          ).join('')}
        </div>
      </div>
      ${isOwnProfile ? '<button onclick="editProfile()" class="btn primary">Edit Profile</button>' : ''}
    </div>
    
    <div class="profile-stats">
      <div class="stat-box">
        <div class="stat-value">${user.goals || 0}</div>
        <div class="stat-label">Goals</div>
      </div>
      <div class="stat-box">
        <div class="stat-value">${user.assists || 0}</div>
        <div class="stat-label">Assists</div>
      </div>
      <div class="stat-box">
        <div class="stat-value">${user.level || 1}</div>
        <div class="stat-label">Level</div>
      </div>
    </div>
    
    <div class="recent-activity">
      <h4>Recent Activity</h4>
      <div class="activity-list">
        ${[...userGoals, ...userAssists]
          .sort((a,b) => new Date(b.date) - new Date(a.date))
          .slice(0,10)
          .map(item => `
            <div class="activity-item">
              ${item.type === 'Goal' ? '⚽' : '👟'} 
              ${item.type || 'Goal'} 
              ${item.assistByName ? `(Assist: ${item.assistByName})` : 
                item.playerName ? `(To: ${item.playerName})` : ''}
              <div class="activity-time">${new Date(item.date).toLocaleString()}</div>
            </div>
          `).join('')}
      </div>
    </div>
  `;
  
  showPage('user-profile');
}

/* Add PFP change function */
// upload PFP to server and update avatar across clients
function changePFP() {
  const fileInput = document.getElementById('myprofileAvatarInput');
  if(!fileInput) return;
  fileInput.click();
}

// handle input change and upload to server
document.getElementById('myprofileAvatarInput').addEventListener('change', async (e)=>{
  const f = e.target.files && e.target.files[0];
  if(!f) return;
  const cur = getCurrent(); if(!cur) return alert('Login first');
  if(!confirm('Upload selected image as your profile picture?')) { e.target.value=''; return; }

  const form = new FormData();
  form.append('avatar', f);
  form.append('userId', cur.id);

  try{
    const res = await fetch('/api/upload/profile-picture', { method: 'POST', body: form });
    const data = await res.json();
    if(res.ok && data && data.url){
      // update local users list immediately (server will also broadcast user-updated)
      const usersArr = getUsers();
      const u = usersArr.find(x=>x.id===cur.id);
      if(u){ u.avatar = data.url; setUsers(usersArr); setCurrent(u); }
      renderAll();
      showUserProfile(cur.id);
      alert('Profile picture uploaded');
    } else {
      console.warn('Upload failed', data);
      alert('Upload failed: ' + (data && data.error ? data.error : 'server error'));
    }
  }catch(err){ console.error('upload err', err); alert('Upload failed: ' + err.message); }
  e.target.value = '';
});

// Wire clicking the profile-photo-container to open file picker (if viewing own profile)
const _photoCont = document.querySelector('.profile-photo-container');
if(_photoCont){
  _photoCont.addEventListener('click', ()=>{
    const cur = getCurrent(); if(!cur) return showPage('login'); changePFP();
  });
}

/* Add edit profile function */
function editProfile() {
  const cur = getCurrent();
  if(!cur) return;
  
  const html = document.createElement('div');
  html.className = 'modal';
  html.innerHTML = `
    <div class="modal-card">
      <h3>Edit Profile</h3>
      <form id="editProfileForm">
        <label>Username<input name="username" value="${cur.username}" required /></label>
        <label>Position<input name="position" value="${cur.position || ''}" /></label>
        <label>Jersey #<input name="jersey" type="number" value="${cur.jersey || ''}" /></label>
        <label>OVR<input name="ovr" type="number" min="0" max="99" value="${cur.ovr || 0}" /></label>
        <div class="row">
          <button type="submit" class="btn primary">Save</button>
          <button type="button" onclick="this.closest('.modal').remove()" class="btn">Cancel</button>
        </div>
      </form>
    </div>
  `;
  
  document.getElementById('modalRoot').appendChild(html);
  
  html.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const users = getUsers();
    const user = users.find(u => u.id === cur.id);
    if(user) {
      Object.assign(user, {
        username: formData.get('username'),
        position: formData.get('position'),
        jersey: formData.get('jersey'),
        ovr: Number(formData.get('ovr'))
      });
      setUsers(users);
      setCurrent(user);
      renderAll();
      showUserProfile(user.id);
      html.remove();
    }
  };
}

/* ========= Rendering helpers ========= */
function renderAll(){
  renderUserMini();
  renderStats();
  renderLeaderboard();
  renderUsers();
  renderChat();
  renderFeed();
  renderFormation();
  renderProfileForm();
}
/* ========= Events / Activity feed ========= */
function pushEvent(ev){
  const events = getEvents();
  events.unshift(ev);
  setEvents(events.slice(0,200));
  renderFeed();
}
function addEvent(ev){
  pushEvent(ev);
}
function renderFeed(){
  const feed = getEvents();
  const el = document.getElementById('feedList');
  if(!el) return;
  el.innerHTML = '';
  (feed.slice(0,30)).forEach(f=>{
    const node = document.createElement('div');
    node.className = 'feedItem';
    const d = new Date(f.date);
    const time = d.toLocaleString();
    node.innerHTML = `<div class="feedText">${f.text}</div><div class="feedTime">${time}</div>`;
    el.appendChild(node);
  });
}

/* ========= Stats / Goals UI ========= */
function renderStats(){
  const goals = getGoals();
  const users = getUsers();
  const el = document.getElementById('statsList');
  if(!el) return;
  el.innerHTML = '';

  // Summary stats (prominent boxes)
  const totalGoals = users.reduce((s,u) => s + (u.goals||0), 0) || goals.length;
  const totalAssists = users.reduce((s,u) => s + (u.assists||0), 0);
  const top = users.slice().sort((a,b)=> (b.goals||0) - (a.goals||0))[0];

  const summary = document.createElement('div');
  summary.className = 'stat-summary';
  summary.innerHTML = `
    <div class="stat-box">
      <div class="stat-value">${totalGoals}</div>
      <div class="stat-label">Total Goals</div>
    </div>
    <div class="stat-box">
      <div class="stat-value">${totalAssists}</div>
      <div class="stat-label">Total Assists</div>
    </div>
    <div class="stat-box">
      <div class="stat-value">${top ? escapeHtml(top.username) : '-'}</div>
      <div class="stat-label">Top Scorer</div>
    </div>
  `;
  el.appendChild(summary);

  if(goals.length===0){ 
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.innerText = 'No goals recorded yet.';
    el.appendChild(empty);
    return; 
  }

  // Recent goals list, show as cards
  const container = document.createElement('div');
  container.className = 'recent-goals';

  // Track seen goals to prevent duplicates
  const seenGoals = new Set();
  
  goals.slice().reverse().forEach(g => {
    const goalKey = `${g.playerName}-${g.date}-${g.type}`;
    if(seenGoals.has(goalKey)) return;
    seenGoals.add(goalKey);

    const user = users.find(u=>u.id===g.playerId) || {username:g.playerName, avatar:'/assets/default-avatar.png'};
    const assistName = g.assistByName || '-';

    const card = document.createElement('div');
    card.className = 'goal-card';
    card.innerHTML = `
      <img class="g-avatar" src="${user.avatar||'/assets/default-avatar.png'}" onerror="this.src='/assets/default-avatar.png'" />
      <div class="g-meta">
        <div class="g-player">${escapeHtml(user.username)} <span style="font-weight:600;color:var(--muted);">#${user.jersey||'-'}</span></div>
        <div class="g-type">${escapeHtml(g.type || 'Goal')} • Assist: ${escapeHtml(assistName)}</div>
      </div>
      <div class="g-time">${new Date(g.date).toLocaleString()}</div>
    `;
    container.appendChild(card);
  });

  el.appendChild(container);
}

/* Add Goal modal */
function showAddGoalModal(prefill){
  const users = getUsers();
  const html = document.createElement('div');
  html.className = 'modal';
  html.innerHTML = `
    <div class="modal-card">
      <h3>Add Goal</h3>
      <label>Date<input id="m_goal_date" type="datetime-local" value="${(new Date()).toISOString().slice(0,16)}" /></label>
      <label>Type<input id="m_goal_type" placeholder="e.g. header, penalty" /></label>
      <label>Assist by (username)<input id="m_goal_assist" placeholder="leave empty if none"/></label>
      <div class="row">
        <button id="m_goal_save" class="btn primary">Save</button>
        <button id="m_goal_cancel" class="btn">Cancel</button>
      </div>
    </div>
  `;
  const root = document.getElementById('modalRoot');
  root.appendChild(html);
  document.getElementById('m_goal_cancel').onclick = ()=> html.remove();
  document.getElementById('m_goal_save').onclick = ()=>{
    const date = document.getElementById('m_goal_date').value || new Date().toISOString();
    const type = document.getElementById('m_goal_type').value;
    const assistUser = document.getElementById('m_goal_assist').value.trim();
    const cur = getCurrent();
    if(!cur) return alert('Login first.');
    // create goal
    const goals = getGoals();
    const users = getUsers();
    // increment total goals for player in local storage
    const player = users.find(u=>u.id===cur.id);
    if(player){ player.goals = (player.goals||0)+1; player.xp = (player.xp||0) + (isMatchday(date)? 20 : 10); setUsers(users); }
    const assistObj = users.find(u=>u.username===assistUser);
    if(assistObj){ assistObj.assists = (assistObj.assists||0)+1; assistObj.xp = (assistObj.xp||0) + (isMatchday(date)? 12 : 6); setUsers(users); }
    const g = {
      id: uid(),
      playerId: cur.id,
      playerName: cur.username,
      date,
      type,
      assistBy: assistObj ? assistObj.id : null,
      assistByName: assistObj ? assistObj.username : (assistUser || null),
      createdAt: nowISO()
    };
    goals.push(g); setGoals(goals);
    addEvent({ type:'goal', text: `${cur.username} scored a GOAL!`, date: nowISO(), meta:g });
    renderStats(); renderLeaderboard(); renderUsers();
    // broadcast to others via socket
    socket.emit('goal-added', { ...g, totalGoals: player ? player.goals : 0 });
    html.remove();
    showGoalNotif(cur.username, player ? player.goals : 0);
  };
}

/* show animated goal notification */
function showGoalNotif(name, total){
  const n = document.createElement('div');
  n.className = 'goal-notif';
  n.innerHTML = `<div class="goal-title">⚽ ${escapeHtml(name)} scored a GOALLL!</div><div class="goal-sub">Total goals: ${total}</div>`;
  document.body.appendChild(n);
  n.classList.add('animate');
  setTimeout(()=> n.classList.add('hide'), 3800);
  setTimeout(()=> n.remove(), 4500);
}

/* ========= Leaderboard ========= */
function renderLeaderboard(){
  const users = getUsers().slice();
  const el = document.getElementById('leaderboardList');
  if(!el) return;
  if(users.length===0){ el.innerHTML = '<div class="empty">No players yet.</div>'; return; }
  users.sort((a,b)=> (b.goals||0) - (a.goals||0));

  // Build a card grid for leaderboard
  const grid = document.createElement('div');
  grid.className = 'leaderboard-grid';

  users.forEach((u,i)=>{
    const card = document.createElement('div');
    card.className = 'leader-card';
    card.innerHTML = `
      <img class="lc-avatar" src="${u.avatar||'/assets/default-avatar.png'}" onerror="this.src='/assets/default-avatar.png'" />
      <div class="lc-meta">
        <div class="lc-name">${escapeHtml(u.username)} ${u.role==='admin'?'<span class="admin-badge">[Admin]</span>':''}</div>
        <div class="lc-sub">Jersey #${u.jersey||'-'}</div>
      </div>
      <div class="lc-stats">
        <div class="stat-pill">G: ${u.goals||0}</div>
        <div class="stat-pill">A: ${u.assists||0}</div>
        <div class="stat-pill">OVR: ${u.ovr||'-'}</div>
      </div>
    `;
    grid.appendChild(card);
  });

  el.innerHTML = '';
  el.appendChild(grid);
}

/* ========= Users list ========= */
function renderUsers(){
  const users = getUsers();
  const el = document.getElementById('usersList');
  if(!el) return;
  if(users.length===0){ el.innerHTML = '<div class="empty">No players registered yet.</div>'; return; }
  el.innerHTML = users.map(u => {
    const adminTag = u.role === 'admin' ? ' <span class="admin-badge">[Admin]</span>' : '';
    const unread = window.dmNotifications && window.dmNotifications[u.id] ? `<span class="dm-badge">${window.dmNotifications[u.id]}</span>` : '';
    return `
    <div class="user-card" data-userid="${u.id}" draggable="true" ondragstart="onDragStart(event)">
      <img class="avatar" src="${u.avatar||'/assets/default-avatar.png'}" onerror="this.src='/assets/default-avatar.png'" />
      <div class="meta">
        <div class="name">${escapeHtml(u.username)}${adminTag} <small>#${u.jersey||'-'}</small> ${unread}</div>
        <div class="pos">${escapeHtml(u.position||'')}</div>
      </div>
      <div class="stats"><div>G:${u.goals||0}</div><div>A:${u.assists||0}</div></div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-left:8px">
        <button class="btn small dm-btn" data-uid="${u.id}">DM</button>
        <button class="btn small call-btn" data-uid="${u.id}">Call</button>
      </div>
    </div>`}).join('');

  // also refresh available players / bench area
  setTimeout(()=> renderAvailableAndBench(), 0);
}

/* Add click handler for user cards */
document.addEventListener('click', e => {
  const card = e.target.closest('.user-card');
  if(card) {
    const userId = card.getAttribute('data-userid');
    showUserProfile(userId);
  }
});

// Delegated handlers for DM and Call buttons
document.getElementById('usersList').addEventListener('click', (e)=>{
  const dm = e.target.closest('.dm-btn');
  if(dm){
    const uid = dm.dataset.uid;
    openDM(uid);
    return;
  }
  const call = e.target.closest('.call-btn');
  if(call){
    // (call button handler placeholder) - closing the call branch
  }

  // If a DM target is selected, send a private message instead
  if(selectedDMUser){
    const payload = { toUserId: selectedDMUser, from: cur.id, fromName: cur.username, msg: txt, time: nowISO() };
    // optimistically add to chat list for immediate feedback
    const dmMsg = { from: cur.id, fromName: cur.username, to: selectedDMUser, msg: JSON.stringify({ type: 'dm', text: txt }), time: nowISO() };
    const chats = getChats(); chats.push(dmMsg); setChats(chats);
    renderChat();
    try{ socket.emit('dm-send', payload); }catch(e){ console.warn('dm send failed', e); }
    document.getElementById('chatInput').value = '';
    // clear unread for that contact
    if(window.dmNotifications) window.dmNotifications[selectedDMUser] = 0; renderUsers();
    return;
  }

  const msg = { 
    from: cur.id, 
    fromName: cur.username, 
    msg: txt, 
    time: nowISO() 
  };
  
  const chats = getChats(); chats.push(msg); 
  setChats(chats);
  renderChat();
  socket.emit('chat-message', msg);
  document.getElementById('chatInput').value = '';
  const u = getUsers().find(x=>x.id===userId);
  if(!u) return alert('User not found');
  const cur = getCurrent(); if(!cur) return showPage('login');
  selectedDMUser = userId;
  // clear unread counter for that user
  if(window.dmNotifications) window.dmNotifications[userId] = 0;
  renderAll();
  showPage('chat');
  // focus input
  setTimeout(()=> document.getElementById('chatInput').focus(), 120);
});

// helper to exit DM mode
function closeDM(){ selectedDMUser = null; renderAll(); }

/* ========= Compare ========= */
function renderCompareOptions(){
  const users = getUsers();
  const a = document.getElementById('compareA');
  const b = document.getElementById('compareB');
  if(!a || !b) return;
  a.innerHTML = '<option value="">Select Player A</option>' + users.map(u=>`<option value="${u.id}">${u.username}</option>`).join('');
  b.innerHTML = '<option value="">Select Player B</option>' + users.map(u=>`<option value="${u.id}">${u.username}</option>`).join('');
}
document.getElementById('doCompare').addEventListener('click', ()=>{
  const a = document.getElementById('compareA').value;
  const b = document.getElementById('compareB').value;
  if(!a || !b) return alert('Select two players');
  renderCompareResult(a,b);
});

function renderCompareResult(aId, bId){
  const users = getUsers();
  const A = users.find(u=>u.id===aId);
  const B = users.find(u=>u.id===bId);
  const out = document.getElementById('compareResult');
  if(!A || !B) return;

  // Enhanced stats to compare with icons and colors
  const stats = [
    {key:'goals', label:'Goals', icon:'⚽'},
    {key:'assists', label:'Assists', icon:'👟'},
    {key:'ovr', label:'Overall Rating', icon:'⭐'},
    {key:'xp', label:'Experience', icon:'📈'},
    {key:'level', label:'Level', icon:'🏆'}
  ];

  // Calculate total score for player cards glow effect
  const getPlayerScore = (player) => {
    return (player.goals || 0) * 2 + 
           (player.assists || 0) * 1.5 + 
           (player.ovr || 0) + 
           (player.level || 1) * 3;
  };

  const scoreA = getPlayerScore(A);
  const scoreB = getPlayerScore(B);
  const winner = scoreA > scoreB ? 'A' : (scoreB > scoreA ? 'B' : 'tie');

  out.innerHTML = `
    <div class="vs-comparison">
      <div class="player-card ${winner === 'A' ? 'winner' : ''}" data-player="A">
        <div class="pc-avatar-wrap ${winner === 'A' ? 'glow' : ''}">
          <img src="${A.avatar||'/assets/default-avatar.png'}" class="pc-avatar" onerror="this.src='/assets/default-avatar.png'"/>
          ${winner === 'A' ? '<div class="crown">👑</div>' : ''}
        </div>
        <div class="pc-info">
          <div class="pc-name">${escapeHtml(A.username)}</div>
          <div class="pc-jersey">#${A.jersey||'-'}</div>
          <div class="pc-position">${escapeHtml(A.position||'No Position')}</div>
        </div>
      </div>
      
      <div class="vs-badge">VS</div>

      <div class="player-card ${winner === 'B' ? 'winner' : ''}" data-player="B">
        <div class="pc-avatar-wrap ${winner === 'B' ? 'glow' : ''}">
          <img src="${B.avatar||'/assets/default-avatar.png'}" class="pc-avatar" onerror="this.src='/assets/default-avatar.png'"/>
          ${winner === 'B' ? '<div class="crown">👑</div>' : ''}
        </div>
        <div class="pc-info">
          <div class="pc-name">${escapeHtml(B.username)}</div>
          <div class="pc-jersey">#${B.jersey||'-'}</div>
          <div class="pc-position">${escapeHtml(B.position||'No Position')}</div>
        </div>
      </div>
    </div>

    <div class="stats-comparison">
      ${stats.map(s => {
        const aVal = Number(A[s.key]||0);
        const bVal = Number(B[s.key]||0);
        const diff = aVal - bVal;
        const max = Math.max(aVal, bVal);
        const aPercent = max ? (aVal/max*100) : 0;
        const bPercent = max ? (bVal/max*100) : 0;
        
        return `
          <div class="stat-row" data-stat="${s.key}">
            <div class="stat-bars">
              <div class="bar-wrap left">
                <div class="stat-bar" style="width:${aPercent}%" data-value="${aVal}"></div>
              </div>
              <div class="stat-icon">${s.icon}</div>
              <div class="bar-wrap right">
                <div class="stat-bar" style="width:${bPercent}%" data-value="${bVal}"></div>
              </div>
            </div>
            <div class="stat-labels">
              <div class="stat-value ${diff > 0 ? 'better' : ''}">${aVal}</div>
              <div class="stat-name">${s.label}</div>
              <div class="stat-value ${diff < 0 ? 'better' : ''}">${bVal}</div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  // Animate stats in sequence
  const rows = out.querySelectorAll('.stat-row');
  rows.forEach((row, i) => {
    setTimeout(() => {
      row.classList.add('animate');
    }, i * 200);
  });

  // Add these styles if not present
  if(!document.getElementById('compareStyles')) {
    const style = document.createElement('style');
    style.id = 'compareStyles';
    style.textContent = `
      .vs-comparison {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 2rem;
        padding: 1rem;
        background: rgba(255,255,255,0.05);
        border-radius: 16px;
        position: relative;
      }
      
      .vs-badge {
        background: linear-gradient(45deg, #ff6b6b, #f53b57);
        color: white;
        padding: 1rem;
        border-radius: 50%;
        font-weight: bold;
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
        box-shadow: 0 4px 15px rgba(0,0,0,0.2);
        animation: pulse 2s infinite;
      }

      .player-card {
        flex: 0 0 45%;
        padding: 1.5rem;
        border-radius: 12px;
        background: rgba(255,255,255,0.1);
        transition: all 0.3s ease;
        position: relative;
      }

      .player-card.winner {
        background: linear-gradient(45deg, rgba(255,215,0,0.1), rgba(255,215,0,0.2));
        transform: scale(1.05);
      }

      .pc-avatar-wrap {
        width: 120px;
        height: 120px;
        margin: 0 auto 1rem;
        position: relative;
        border-radius: 60px;
        overflow: hidden;
      }

      .pc-avatar-wrap.glow {
        animation: avatarGlow 2s infinite;
      }

      .pc-avatar {
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: 60px;
        transition: transform 0.3s ease;
      }

      .crown {
        position: absolute;
        top: -20px;
        left: 50%;
        transform: translateX(-50%);
        font-size: 2rem;
        filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));
        animation: bounce 1s infinite;
      }

      .pc-info {
        text-align: center;
      }

      .pc-name {
        font-size: 1.5rem;
        font-weight: bold;
        margin-bottom: 0.5rem;
      }

      .pc-jersey {
        color: var(--muted);
        font-size: 0.9rem;
      }

      .pc-position {
        display: inline-block;
        padding: 0.25rem 0.75rem;
        background: rgba(255,255,255,0.1);
        border-radius: 12px;
        margin-top: 0.5rem;
        font-size: 0.9rem;
      }

      .stats-comparison {
        margin-top: 2rem;
      }

      .stat-row {
        margin-bottom: 1.5rem;
        opacity: 0;
        transform: translateY(20px);
        transition: all 0.5s ease;
      }

      .stat-row.animate {
        opacity: 1;
        transform: translateY(0);
      }

      .stat-bars {
        display: flex;
        align-items: center;
        gap: 1rem;
        margin-bottom: 0.5rem;
      }

      .bar-wrap {
        flex: 1;
        height: 12px;
        background: rgba(255,255,255,0.1);
        border-radius: 6px;
        overflow: hidden;
      }

      .bar-wrap.left { transform: scaleX(-1); }

      .stat-bar {
        height: 100%;
        background: linear-gradient(90deg, #00d2ff, #3a7bd5);
        transform-origin: left;
        transition: width 1s cubic-bezier(0.4, 0, 0.2, 1);
      }

      .stat-icon {
        flex: 0 0 auto;
        width: 2rem;
        text-align: center;
        font-size: 1.2rem;
      }

      .stat-labels {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .stat-name {
        font-size: 0.9rem;
        color: var(--muted);
      }

      .stat-value {
        font-weight: bold;
        transition: color 0.3s ease;
      }

      .stat-value.better {
        color: #00d2ff;
        text-shadow: 0 0 10px rgba(0,210,255,0.5);
      }

      @keyframes pulse {
        0% { transform: translateX(-50%) scale(1); }
        50% { transform: translateX(-50%) scale(1.1); }
        100% { transform: translateX(-50%) scale(1); }
      }

      @keyframes avatarGlow {
        0% { box-shadow: 0 0 20px rgba(255,215,0,0.3); }
        50% { box-shadow: 0 0 40px rgba(255,215,0,0.5); }
        100% { box-shadow: 0 0 20px rgba(255,215,0,0.3); }
      }

      @keyframes bounce {
        0%, 100% { transform: translateX(-50%) translateY(0); }
        50% { transform: translateX(-50%) translateY(-10px); }
      }
    `;
    document.head.appendChild(style);
  }
}

/* ========= Profile form ========= */
function renderProfileForm(){
  const cur = getCurrent();
  if(!cur) return;
  document.getElementById('p_username').value = cur.username || '';
  document.getElementById('p_position').value = cur.position || '';
  document.getElementById('p_jersey').value = cur.jersey || '';
  document.getElementById('p_ovr').value = cur.ovr || '';
  document.getElementById('p_avatar').value = cur.avatar || '/assets/logo.png';
}
document.getElementById('myProfileForm').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const cur = getCurrent();
  if(!cur) return alert('Not logged in');
  const users = getUsers();
  const u = users.find(x=>x.id===cur.id);
  if(!u) return alert('User not found');
  u.username = document.getElementById('p_username').value.trim() || u.username;
  const pw = document.getElementById('p_password').value;
  if(pw) u.password = pw;
  u.position = document.getElementById('p_position').value.trim();
  u.jersey = document.getElementById('p_jersey').value || u.jersey;
  u.ovr = Number(document.getElementById('p_ovr').value) || u.ovr;
  u.avatar = document.getElementById('p_avatar').value || u.avatar;
  setUsers(users);
  setCurrent(u);
  renderAll();
  alert('Profile updated.');
});

/* Delete account */
document.getElementById('deleteAccount').addEventListener('click', ()=>{
  if(!confirm('Delete your account? This cannot be undone.')) return;
  const cur = getCurrent();
  if(!cur) return;
  let users = getUsers();
  users = users.filter(u=>u.id!==cur.id);
  setUsers(users);
  setCurrent(null);
  renderAll();
  showPage('login');
});

/* ========= Formation ========= */
const pitch = document.getElementById('pitch');
// default formation slots (11)
const formationPositions = ['GK','LB','CB','CB','RB','LM','CM','RM','LW','ST','RW'];

// numeric percentage coordinates for each slot (left %, top %)
const FORMATION_COORDS = [
  {left:50, top:8},    // GK
  {left:20, top:25},   // LB
  {left:40, top:25},   // CB
  {left:60, top:25},   // CB
  {left:80, top:25},   // RB
  {left:15, top:45},   // LM
  {left:50, top:45},   // CM
  {left:85, top:45},   // RM
  {left:25, top:65},   // LW
  {left:50, top:70},   // ST
  {left:75, top:65}    // RW
];

// state: slotIndex -> userId
let slotAssignments = {};

// position limits map: { POS: max }
let positionLimits = {};

function renderFormation(){
  const usersArr = getUsers();
  pitch.innerHTML = '';
  // Set new field background
  pitch.style.backgroundImage = 'url("/assets/football field final.webp")';
  pitch.style.backgroundSize = 'cover';
  pitch.style.backgroundPosition = 'center';
  pitch.style.backgroundRepeat = 'no-repeat';
  // ensure pitch has an appropriate aspect ratio for the field image
  pitch.style.minHeight = '520px';
  pitch.style.height = pitch.style.height || '520px';


/* Save / Load formations UI */
document.getElementById('saveFormationBtn').addEventListener('click', ()=>{
  const html = document.createElement('div'); html.className='modal';
  html.innerHTML = `<div class="modal-card"><h3>Save Formation</h3>
    <label>Name<input id="formationName" placeholder="e.g. Good Defence"/></label>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;"><button id="saveFormationConfirm" class="btn primary">Save</button><button id="saveFormationCancel" class="btn">Cancel</button></div>
  </div>`;
  document.getElementById('modalRoot').appendChild(html);
  document.getElementById('saveFormationCancel').onclick = ()=> html.remove();
  document.getElementById('saveFormationConfirm').onclick = ()=>{
    const name = document.getElementById('formationName').value.trim() || ('Formation ' + new Date().toLocaleString());
    const cur = getCurrent();
    const payload = { name, slotAssignments, formationPositions, createdBy: cur ? cur.id : null };
    socket.emit('save-formation', payload, (res)=>{
      if(res && res.ok){ alert('Formation saved'); html.remove(); socket.emit('get-formations'); }
      else alert('Save failed');
    });
  };
});

function renderSavedFormations(){
  const container = document.getElementById('adminLog') || document.getElementById('bench');
  // try to find a dedicated container; add one near the bench if not present
  let holder = document.getElementById('savedFormationsList');
  if(!holder){
    const side = document.querySelector('.formation-sidebar');
    if(side){
      const sec = document.createElement('div'); sec.className='sidebar-section';
      sec.innerHTML = '<h4>Saved Formations</h4><div id="savedFormationsList"></div>';
      side.appendChild(sec);
      holder = document.getElementById('savedFormationsList');
    }
  }
  if(!holder) return;
  holder.innerHTML = savedFormations.length === 0 ? '<div class="muted">No saved formations</div>' : savedFormations.map(f=>`<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.03)"><div><strong>${escapeHtml(f.name)}</strong><div style="font-size:0.8rem;color:var(--muted)">By: ${escapeHtml((getUsers().find(u=>u.id===f.createdBy)||{username:'Unknown'}).username)} • ${new Date(f.createdAt).toLocaleString()}</div></div><div style="display:flex;gap:6px"><button class="btn small load-formation" data-id="${f.id}">Load</button><button class="btn small delete-formation" data-id="${f.id}">Delete</button></div></div>`).join('');
  holder.querySelectorAll('.load-formation').forEach(b=> b.addEventListener('click', (e)=>{
    const id = e.currentTarget.dataset.id; const f = savedFormations.find(x=>x.id===id); if(!f) return alert('Not found');
    slotAssignments = Object.assign({}, f.slotAssignments || {}); renderFormation();
  }));
  holder.querySelectorAll('.delete-formation').forEach(b=> b.addEventListener('click', (e)=>{
    const id = e.currentTarget.dataset.id; if(!confirm('Delete formation?')) return; socket.emit('delete-formation', { id }, (res)=>{ if(res && res.ok){ socket.emit('get-formations'); }else alert('Delete failed'); });
  }));
}

// send current formation to chat
document.getElementById('sendFormationChat').addEventListener('click', ()=>{
  // render a snapshot of the pitch with players into a canvas and send as image in chat
  const pw = pitch.clientWidth || pitch.offsetWidth;
  const ph = pitch.clientHeight || pitch.offsetHeight || 520;
  const canvas = document.createElement('canvas'); canvas.width = pw; canvas.height = ph;
  const ctx = canvas.getContext('2d');
  // draw background field - use computed background-image from pitch element
  const computedStyle = window.getComputedStyle(pitch);
  const bgUrl = computedStyle.backgroundImage.slice(4, -1).replace(/["']/g, "");
  const bg = new Image(); 
  bg.crossOrigin = 'anonymous'; 
  bg.src = bgUrl;
  bg.onload = async () => {
    // draw background to cover canvas
    ctx.drawImage(bg, 0, 0, pw, ph);
    // draw each slot avatar and name
    const users = getUsers();
    for(let i=0;i<formationPositions.length;i++){
      const uid = slotAssignments[i];
      if(!uid) continue;
      const user = users.find(u=>u.id===uid);
      if(!user) continue;
        // compute pixel pos based on shared FORMATION_COORDS
        const c = FORMATION_COORDS[i] || { left: 50, top: 50 };
        const left = Math.round((c.left / 100) * pw);
        const top = Math.round((c.top / 100) * ph);
      // draw avatar circle
      try{
        const img = new Image(); img.crossOrigin='anonymous'; img.src = user.avatar || '/assets/default-avatar.png';
        await new Promise((res,rej)=>{ img.onload = res; img.onerror = res; });
        const r = Math.round(pw * 0.06); // radius proportional to width
        // circular clip
        ctx.save(); ctx.beginPath(); ctx.arc(left, top, r, 0, Math.PI*2); ctx.closePath(); ctx.clip();
        ctx.drawImage(img, left - r, top - r, r*2, r*2);
        ctx.restore();
        // draw name below
        ctx.fillStyle = 'white'; ctx.font = `${Math.max(12, Math.round(pw*0.02))}px Arial`; ctx.textAlign = 'center';
        ctx.fillText(user.username || 'Player', left, top + r + 18);
      }catch(e){ console.warn('avatar draw err', e); }
    }
    const dataUrl = canvas.toDataURL('image/png');
    const name = prompt('Optional caption for this formation (leave empty for none):') || '';
    const cur = getCurrent();
    const payload = { type: 'formation-image', dataUrl, name };
    const msg = { from: cur ? cur.id : 'system', fromName: cur ? cur.username : 'System', msg: JSON.stringify(payload), time: new Date().toISOString() };
    const chats = getChats(); chats.push(msg); setChats(chats); try{ socket.emit('chat-message', msg); }catch(e){}
    alert('Formation image sent to chat');
  };
  bg.onerror = ()=> alert('Failed to load field image for snapshot');
});
  const coords = FORMATION_COORDS;

  formationPositions.forEach((slotPos, i)=>{
    const el = document.createElement('div');
    el.className = 'field-player slot';
    el.dataset.slotIndex = String(i);
    el.dataset.slotPos = slotPos;
  const c = coords[i] || {left: (10 + i*8), top: (20 + i*5)};
  // compute pixel position based on current pitch size so players line up correctly regardless of aspect
  const pw = pitch.clientWidth || pitch.offsetWidth;
  const ph = pitch.clientHeight || pitch.offsetHeight || 520;
  const leftPx = Math.round((Number(c.left) / 100) * pw);
  const topPx = Math.round((Number(c.top) / 100) * ph);
  el.style.left = leftPx + 'px'; el.style.top = topPx + 'px';

    // droppable handlers
    el.addEventListener('dragover', e=> e.preventDefault());
    el.addEventListener('drop', onDropToSlot);

    const assignedId = slotAssignments[i];
    if(assignedId){
      const user = usersArr.find(u=>u.id===assignedId);
      if(user){
        el.innerHTML = `
          <img class="fp-avatar" src="${user.avatar||'/assets/default-avatar.png'}" onerror="this.src='/assets/default-avatar.png'" draggable="true" ondragstart="onDragStart(event)" data-userid="${user.id}" />
          <div class="fp-name">${escapeHtml(user.username)}<div class="pos-tag">${escapeHtml(user.position||slotPos)}</div></div>
        `;
      } else {
        el.innerHTML = `<div class="fp-name">Empty</div>`;
      }
    } else {
      el.innerHTML = `<div class="fp-name">${escapeHtml(slotPos)}<div class="pos-slot-hint">Drop player here</div></div>`;
    }

    // allow dragging the slot content (to bench)
    el.addEventListener('dragstart', onDragStart);
    // clicking an empty slot opens a quick assign menu
    el.addEventListener('click', (ev)=>{
      ev.stopPropagation();
      handleSlotClick(i);
    });

    pitch.appendChild(el);
  });

  // render available players and bench
  renderAvailableAndBench();
}

/* Quick assign UI when clicking a slot */
function handleSlotClick(slotIdx){
  const users = getUsers();
  const assigned = new Set(Object.values(slotAssignments));
  // build modal with list of users (available + bench + option to clear)
  const html = document.createElement('div'); html.className='modal';
  html.innerHTML = `<div class="modal-card"><h3>Assign to ${formationPositions[slotIdx] || 'Slot'}</h3><div id="slotAssignList" style="max-height:320px;overflow:auto;margin-top:8px"></div><div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end;"><button id="clearSlot" class="btn">Clear Slot</button><button id="cancelAssign" class="btn">Cancel</button></div></div>`;
  document.getElementById('modalRoot').appendChild(html);
  const list = document.getElementById('slotAssignList');
  // option: show only unassigned + currently assigned
  users.forEach(u=>{
    const isAssigned = assigned.has(u.id);
    const row = document.createElement('div');
    row.style.display='flex'; row.style.alignItems='center'; row.style.justifyContent='space-between'; row.style.padding='6px 4px';
    row.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><img src="${u.avatar||'/assets/default-avatar.png'}" style="width:32px;height:32px;border-radius:50%;object-fit:cover" onerror="this.src='/assets/default-avatar.png'"/><div><div style="font-weight:700">${escapeHtml(u.username)}</div><div style="font-size:0.85rem;color:var(--muted)">#${u.jersey||'-'} • ${escapeHtml(u.position||'-')}</div></div></div><div><button class="btn small assign-btn" data-uid="${u.id}">${isAssigned? 'Move' : 'Assign'}</button></div>`;
    list.appendChild(row);
  });
  document.getElementById('cancelAssign').onclick = ()=> html.remove();
  document.getElementById('clearSlot').onclick = ()=>{ delete slotAssignments[slotIdx]; renderFormation(); socket.emit('formation-changed', { slotAssignments }); html.remove(); };
  list.querySelectorAll('.assign-btn').forEach(b=> b.addEventListener('click', (e)=>{
    const uid = e.currentTarget.dataset.uid;
    // remove previous assignment for this uid
    for(const k in slotAssignments){ if(slotAssignments[k]===uid) delete slotAssignments[k]; }
    slotAssignments[slotIdx] = uid;
    renderFormation();
    try{ socket.emit('formation-changed', { slotAssignments }); }catch(e){}
    html.remove();
  }));
}

function renderAvailableAndBench(){
  const usersArr = getUsers().slice();
  const assigned = new Set(Object.values(slotAssignments));
  const availableEl = document.getElementById('availablePlayers');
  const benchEl = document.getElementById('bench');
  if(!availableEl || !benchEl) return;
  availableEl.innerHTML = '';
  benchEl.innerHTML = '';

  // Add style for new circular subs design if not exists
  if(!document.getElementById('subsStyles')) {
    const style = document.createElement('style');
    style.id = 'subsStyles';
    style.textContent = `
      .formation-sidebar {
        background: rgba(0,0,0,0.6);
        backdrop-filter: blur(10px);
        border-left: 1px solid rgba(255,255,255,0.1);
        padding: 1rem;
      }
      .sub-player {
        position: relative;
        width: 80px;
        height: 80px;
        margin: 0.5rem auto;
        cursor: grab;
        transition: all 0.3s ease;
      }
      .sub-player:hover {
        transform: scale(1.05);
      }
      .sub-player:active {
        cursor: grabbing;
      }
      .sub-avatar {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        border: 2px solid rgba(255,255,255,0.2);
        object-fit: cover;
        transition: all 0.3s ease;
      }
      .sub-player:hover .sub-avatar {
        border-color: rgba(255,255,255,0.5);
        box-shadow: 0 0 15px rgba(255,255,255,0.2);
      }
      .sub-info {
        position: absolute;
        bottom: -25px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(0,0,0,0.8);
        padding: 2px 8px;
        border-radius: 10px;
        font-size: 0.8rem;
        white-space: nowrap;
        opacity: 0;
        transition: all 0.3s ease;
      }
      .sub-player:hover .sub-info {
        opacity: 1;
        bottom: -20px;
      }
      .sub-position {
        position: absolute;
        top: -5px;
        right: -5px;
        background: #444;
        color: white;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        font-size: 0.7rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #222;
      }
      .on-pitch-badge {
        position: absolute;
        top: -8px;
        left: -8px;
        background: linear-gradient(45deg, #4CAF50, #45a049);
        color: white;
        padding: 3px;
        border-radius: 50%;
        font-size: 0.7rem;
        width: 22px;
        height: 22px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #222;
      }
    `;
    document.head.appendChild(style);
  }

  usersArr.forEach(u=>{
    const card = document.createElement('div');
    card.className = 'sub-player';
    card.draggable = true;
    card.dataset.userid = u.id;
    
    const onPitch = assigned.has(u.id);
    const slotIndex = onPitch ? Object.keys(slotAssignments).find(k=>slotAssignments[k]===u.id) : null;
    
    card.innerHTML = `
      <img src="${u.avatar||'/assets/default-avatar.png'}" class="sub-avatar" 
           onerror="this.src='/assets/default-avatar.png'" />
      ${u.position ? `<div class="sub-position">${u.position.slice(0,2)}</div>` : ''}
      ${onPitch ? `<div class="on-pitch-badge">${Number(slotIndex) + 1}</div>` : ''}
      <div class="sub-info">
        ${escapeHtml(u.username)}
        ${u.jersey ? `#${u.jersey}` : ''}
      </div>
    `;
    
    card.addEventListener('dragstart', onDragStart);
    
    if(onPitch){
      benchEl.appendChild(card);
    } else {
      availableEl.appendChild(card);
    }
  });

  // make bench and available droppable
  benchEl.addEventListener('dragover', e=> e.preventDefault());
  benchEl.addEventListener('drop', e=>{
    e.preventDefault();
    const uid = e.dataTransfer.getData('text/plain');
    // remove assignment if exists
    for(const k in slotAssignments){ if(slotAssignments[k]===uid) delete slotAssignments[k]; }
    renderFormation();
  });
  // request current saved formations list (for sidebar UI)
  try{ socket.emit('get-formations'); }catch(e){}
}

// Reposition slots on window resize so they follow pitch aspect
let _resizeTimer = null;
window.addEventListener('resize', ()=>{
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(()=>{ try{ renderFormation(); }catch(e){} }, 150);
});

function onDragStart(e){
  // element with dataset.userid
  const el = e.target.closest('[data-userid]') || e.target.closest('.slot');
  if(!el) return;
  const uid = el.dataset.userid;
  if(uid) e.dataTransfer.setData('text/plain', uid);
  else {
    // if dragging from a slot, find assigned userId
    const slot = el.closest('.slot');
    if(slot){
      const idx = slot.dataset.slotIndex;
      const assigned = slotAssignments[idx];
      if(assigned) e.dataTransfer.setData('text/plain', assigned);
    }
  }
  e.dataTransfer.effectAllowed = 'move';
}

function onDropToSlot(e){
  e.preventDefault();
  const slot = e.currentTarget;
  const slotIdx = slot.dataset.slotIndex;
  const slotPos = slot.dataset.slotPos;
  const uid = e.dataTransfer.getData('text/plain');
  if(!uid) return;

  const usersArr = getUsers();
  const user = usersArr.find(u=>u.id===uid);
  if(!user) return;

  // If position limits enabled, check
  const enabled = document.getElementById('enablePositionLimits')?.checked;
  if(enabled){
    // compute counts of user.position on pitch after this assignment
    const pos = user.position || slotPos;
    const currentCount = Object.values(slotAssignments).filter(id=>{
      const uu = usersArr.find(x=>x.id===id);
      return uu && (uu.position||'') === pos;
    }).length;
    const max = positionLimits[pos] || null;
    // if id is already assigned somewhere, decrement count as we'll move it
    const alreadySlot = Object.keys(slotAssignments).find(k=>slotAssignments[k]===uid);
    let effectiveCount = currentCount;
    if(alreadySlot) effectiveCount = Math.max(0, effectiveCount - 1);

    if(max !== null && max !== undefined && max !== '' && max >= 0){
      if(effectiveCount + 1 > Number(max)){
        // problem
        slot.classList.add('invalid');
        setTimeout(()=> slot.classList.remove('invalid'), 1600);
        alert(`Position limit exceeded: ${pos} max ${max}`);
        return;
      }
    }
  }

  // remove from previous slot
  for(const k in slotAssignments){ if(slotAssignments[k]===uid) delete slotAssignments[k]; }
  // assign to this slot
  slotAssignments[slotIdx] = uid;
  renderFormation();
}

/* Auto best11 */
document.getElementById('best11').addEventListener('click', ()=>{
  const users = getUsers().slice().sort((a,b)=> (b.ovr||0) - (a.ovr||0));
  // assign top 11 to slots
  slotAssignments = {};
  for(let i=0;i<formationPositions.length;i++){
    if(users[i]) slotAssignments[i] = users[i].id;
  }
  renderFormation();
});

// Position limits config UI
document.getElementById('posLimitAdd')?.addEventListener('click', ()=>{
  const pos = document.getElementById('posLimitSelect').value;
  const val = document.getElementById('posLimitValue').value;
  if(!pos) return;
  if(val === '') {
    delete positionLimits[pos];
  } else {
    positionLimits[pos] = Number(val);
  }
  refreshPosLimitsUI();
});

function refreshPosLimitsUI(){
  const container = document.getElementById('posLimitsList');
  if(!container) return;
  container.innerHTML = Object.keys(positionLimits).length === 0 ? '<div class="muted">No limits set</div>' : Object.entries(positionLimits).map(([p,v])=>`<div>${p}: ${v} <button data-pos="${p}" class="btn small remove-pos">Remove</button></div>`).join('');
  document.querySelectorAll('.remove-pos').forEach(b=> b.addEventListener('click', e=>{ const p = e.target.dataset.pos; delete positionLimits[p]; refreshPosLimitsUI(); }));
}

document.getElementById('enablePositionLimits')?.addEventListener('change', (e)=>{
  const enabled = e.target.checked;
  const el = document.getElementById('positionLimitsConfig');
  if(el) el.style.opacity = enabled ? '1' : '0.6';
});

// Export formation assignment (slot -> user)
document.getElementById('exportFormation')?.addEventListener('click', ()=>{
  const exportData = { slotAssignments, formationPositions };
  const blob = new Blob([JSON.stringify(exportData, null,2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'formation_export.json'; a.click();
});

// initialize UI state
refreshPosLimitsUI();

/* ========= Chat ========= */
function renderChat(){
  const box = document.getElementById('chatBox');
  if(!box) return;
  const chats = getChats();
  if(chats.length===0){ 
    box.innerHTML='<div class="empty">No messages yet.</div>'; 
    return; 
  }
  
  // Create or render contacts / DM bar (above chat area)
  const panel = box.parentElement;
  if(panel){
    let contacts = document.getElementById('chatContacts');
    if(!contacts){
      contacts = document.createElement('div');
      contacts.id = 'chatContacts';
      contacts.style.display = 'flex';
      contacts.style.gap = '8px';
      contacts.style.alignItems = 'center';
      contacts.style.marginBottom = '8px';
      contacts.style.overflowX = 'auto';
      panel.insertBefore(contacts, box);
    }
    // build contacts list
    const usersList = getUsers().filter(u=> u.id !== getCurrent()?.id ).slice(0,60);
    contacts.innerHTML = '';
    const publicBtn = document.createElement('button');
    publicBtn.className = 'btn small';
    publicBtn.innerText = selectedDMUser ? 'Public Chat' : 'Public (active)';
    publicBtn.onclick = ()=>{ selectedDMUser = null; renderChat(); };
    contacts.appendChild(publicBtn);
    usersList.forEach(u=>{
      const btn = document.createElement('button');
      btn.className = 'btn small';
      btn.style.display = 'flex'; btn.style.alignItems='center'; btn.style.gap='6px';
      btn.innerHTML = `<img src="${u.avatar||'/assets/default-avatar.png'}" style="width:28px;height:28px;border-radius:50%;object-fit:cover" onerror="this.src='/assets/default-avatar.png'" /> <span style="font-weight:700">${escapeHtml(u.username)}</span> ${window.dmNotifications && window.dmNotifications[u.id] ? `<span class="dm-badge">${window.dmNotifications[u.id]}</span>` : ''}`;
      btn.onclick = ()=>{ openDM(u.id); };
      contacts.appendChild(btn);
    });
    // add a close DM button when in DM
    if(selectedDMUser){
      const close = document.createElement('button'); close.className='btn small'; close.innerText='Close DM'; close.onclick = ()=>{ closeDM(); };
      contacts.appendChild(close);
    }
  }

  // Clear existing content
  box.innerHTML = '';

  // choose messages to display based on DM selection and role
  const cur = getCurrent();
  const isAdmin = cur && cur.role === 'admin';

  // Build display list
  let display = [];
  if(selectedDMUser){
    display = chats.filter(c => {
      // DM messages include a 'to' property on the chat object
      return (c.to && ((c.to === selectedDMUser && c.from === cur.id) || (c.to === cur.id && c.from === selectedDMUser)));
    });
  } else {
    // Public mode: show only public messages (no c.to) unless admin, then include DMs as marked
    display = chats.filter(c => { if(!c.to) return true; return isAdmin; });
  }

  // Render messages
  let lastMsg = '';
  display.forEach(c => {
    if(c.msg === lastMsg) return; lastMsg = c.msg;
    const isSent = c.from === cur.id;
    const div = document.createElement('div');
    div.className = `chat-msg ${isSent ? 'sent' : 'received'}`;

    // Try to parse structured messages (images, audio, polls, formation snapshots, dm)
    let rendered = '';
    try{
      const payload = JSON.parse(c.msg);
      if(payload && payload.type === 'image'){
        rendered = `${!isSent ? `<b>${escapeHtml(c.fromName)}</b><br>` : ''}<div class="chat-image-wrap"><img src="${payload.dataUrl}" alt="image" class="chat-image"/></div>`;
      } else if(payload && (payload.type === 'audio' || payload.type === 'voice')){
        rendered = `${!isSent ? `<b>${escapeHtml(c.fromName)}</b><br>` : ''}<div class="chat-audio-wrap"><audio controls src="${payload.dataUrl}"></audio></div>`;
      } else if(payload && payload.type === 'formation-image'){
        rendered = `${!isSent ? `<b>${escapeHtml(c.fromName)}</b><br>` : ''}<div class="chat-image-wrap"><img src="${payload.dataUrl}" alt="formation" class="chat-image"/></div>${payload.name?`<div class="chat-caption">${escapeHtml(payload.name)}</div>`:''}`;
      } else if(payload && payload.type === 'poll'){
        const poll = payload.poll;
        const optionsHtml = (poll.options||[]).map((opt, idx)=>{ const votes = (poll.votes && poll.votes[idx]) || 0; return `<div class="poll-option" data-poll="${poll.id}" data-idx="${idx}"><button class="btn small vote-btn" data-poll="${poll.id}" data-idx="${idx}" data-multi="${poll.multi? 'true':'false'}">${escapeHtml(opt)}</button> <span class="vote-count">${votes}</span></div>`; }).join('');
        rendered = `${!isSent ? `<b>${escapeHtml(c.fromName)}</b><br>` : ''}<div class="chat-poll"><div class="poll-question">${escapeHtml(poll.question||'Poll')}</div>${optionsHtml}</div>`;
      } else if(payload && payload.type === 'dm'){
        // private message payload
        // If admin viewing public, mark DM origin/recipients
        if(!selectedDMUser && isAdmin){
          rendered = `<div style="opacity:0.9;font-size:0.85rem;color:var(--muted)">[Private] ${escapeHtml(c.fromName)} → ${escapeHtml((getUsers().find(u=>u.id===c.to)||{username:c.to}).username||c.to)}</div><div style="margin-top:6px">${escapeHtml(payload.text)}</div>`;
        } else {
          rendered = `${!isSent ? `<b>${escapeHtml(c.fromName)}</b><br>` : ''}${escapeHtml(payload.text)}`;
        }
      } else {
        rendered = `${!isSent ? `<b>${escapeHtml(c.fromName)}</b><br>` : ''}${escapeHtml(String(c.msg))}`;
      }
    }catch(e){
      rendered = `${!isSent ? `<b>${escapeHtml(c.fromName)}</b><br>` : ''}${escapeHtml(c.msg)}`;
    }

    div.innerHTML = `
      <div class="chat-bubble">
        ${rendered}
      </div>
      <div class="chat-time">${new Date(c.time).toLocaleTimeString()}</div>
    `;
    box.appendChild(div);
  });

  // Scroll to bottom
  box.scrollTop = box.scrollHeight;
}
document.getElementById('sendChat').addEventListener('click', ()=>{
  const txt = document.getElementById('chatInput').value.trim();
  if(!txt) return;
  const cur = getCurrent(); 
  if(!cur) return alert('Login first.');
  
  // Prevent duplicate messages
  const lastMsg = getChats().slice(-1)[0]?.msg;
  if(txt === lastMsg) return;
  
  // If a DM target is selected, send a private message instead
  if(selectedDMUser){
    const payload = { toUserId: selectedDMUser, from: cur.id, fromName: cur.username, msg: txt, time: nowISO() };
    // optimistically add to chat list for immediate feedback
    const dmMsg = { from: cur.id, fromName: cur.username, to: selectedDMUser, msg: JSON.stringify({ type: 'dm', text: txt }), time: nowISO() };
    const chats = getChats(); chats.push(dmMsg); setChats(chats);
    renderChat();
    try{ socket.emit('dm-send', payload); }catch(e){ console.warn('dm send failed', e); }
    document.getElementById('chatInput').value = '';
    // clear unread for that contact
    if(window.dmNotifications) window.dmNotifications[selectedDMUser] = 0; renderUsers();
    return;
  }

  const msg = { 
    from: cur.id, 
    fromName: cur.username, 
    msg: txt, 
    time: nowISO() 
  };
  
  const chats = getChats(); 
  chats.push(msg); 
  setChats(chats);
  renderChat();
  socket.emit('chat-message', msg);
  document.getElementById('chatInput').value = '';
});

// Send chat on Enter (Shift+Enter for newline)
document.getElementById('chatInput').addEventListener('keydown', (e)=>{
  if(e.key === 'Enter' && !e.shiftKey){
    e.preventDefault();
    document.getElementById('sendChat').click();
  }
});

/* Chat attachments & voice recording handlers */
const chatFile = document.getElementById('chatFile');
document.getElementById('attachBtn').addEventListener('click', ()=> chatFile.click());
chatFile.addEventListener('change', async (ev)=>{
  const f = ev.target.files && ev.target.files[0];
  if(!f) return;
  const cur = getCurrent(); if(!cur) return alert('Login first.');
  const reader = new FileReader();
  reader.onload = ()=>{
    const dataUrl = reader.result;
    const type = f.type.startsWith('image/') ? 'image' : 'audio';
    const payload = { type, dataUrl, name: f.name };
    const msg = { from: cur.id, fromName: cur.username, msg: JSON.stringify(payload), time: nowISO() };
    const chats = getChats(); chats.push(msg); setChats(chats); try{ socket.emit('chat-message', msg); }catch(e){}
    chatFile.value = '';
  };
  reader.readAsDataURL(f);
});

let mediaRecorder = null; let audioChunks = [];
document.getElementById('recordBtn').addEventListener('click', async ()=>{
  if(!mediaRecorder || mediaRecorder.state === 'inactive'){
    // start recording
    try{
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];
      mediaRecorder.ondataavailable = e=> audioChunks.push(e.data);
      mediaRecorder.onstop = async ()=>{
        const blob = new Blob(audioChunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = ()=>{
          const dataUrl = reader.result;
          const cur = getCurrent(); if(!cur) return alert('Login first.');
          const payload = { type: 'voice', dataUrl, name: 'voice.webm' };
          const msg = { from: cur.id, fromName: cur.username, msg: JSON.stringify(payload), time: nowISO() };
          const chats = getChats(); chats.push(msg); setChats(chats); try{ socket.emit('chat-message', msg); }catch(e){}
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorder.start();
      document.getElementById('recordBtn').innerText = '⏺️ Recording';
    }catch(e){ alert('Microphone access denied or not available'); }
  } else if(mediaRecorder && mediaRecorder.state === 'recording'){
    mediaRecorder.stop();
    document.getElementById('recordBtn').innerText = '🎤';
  }
});

/* Poll vote flow: emit poll-vote to server instead of re-posting chat messages */
function votePoll(pollId, optionIndex, multi){
  const cur = getCurrent(); if(!cur) return alert('Login first.');
  const payload = { pollId, voterId: cur.id, selections: Array.isArray(optionIndex)? optionIndex : [Number(optionIndex)], multi: !!multi };
  try{ socket.emit('poll-vote', payload); }catch(e){ console.warn('vote emit failed', e); }
}

// handle poll-updated from server and refresh local chats
socket.on('poll-updated', ({ pollId, chatTime, poll }) => {
  const chats = getChats();
  for(let i=0;i<chats.length;i++){
    try{
      const d = JSON.parse(chats[i].msg);
      if(d && d.type === 'poll' && d.poll && d.poll.id === pollId){
        d.poll = poll; chats[i].msg = JSON.stringify(d); setChats(chats); renderChat(); break;
      }
    }catch(e){}
  }
});

/* ========= Admin actions ========= */
document.getElementById('btnAdmin').addEventListener('click', ()=>{
  const cur = getCurrent();
  if(!cur || cur.role!=='admin'){
    const pw = prompt('Enter admin password:');
    if(pw==='Khxzi2010'){
      // make current user admin if password correct
      let users = getUsers();
      const me = getCurrent();
      if(me){
        let u = users.find(x=>x.id===me.id);
        if(u) { u.role = 'admin'; setUsers(users); setCurrent(u); renderAll(); }
      }
      showPage('admin');
      renderAdminPanel();
    } else {
      alert('Wrong password.');
    }
  } else {
    showPage('admin');
    renderAdminPanel();
  }
});
document.getElementById('resetAll').addEventListener('click', ()=>{
  if(!confirm('Reset ALL data on server? This will delete users, stats and chats.')) return;
  socket.emit('reset-all');
  // local UI refresh will happen when server broadcasts sync-data
});
document.getElementById('approvePending').addEventListener('click', ()=> alert('No pending system in this build — goals are added live. You can extend this to require approval.'));

/* New: renderAdminPanel - populate admin page with user selector to grant/revoke admin */
function renderAdminPanel(){
  const adminLog = document.getElementById('adminLog');
  const users = getUsers();
  if(!adminLog) return;
  const pending = users.filter(u=>u.role==='pending');
  adminLog.innerHTML = `
    <div class="admin-panel-card">
      <label>Select user:
        <select id="adminUserSelect">${users.map(u => `<option value="${u.id}">${escapeHtml(u.username)}${u.role==='admin'?' (admin)':''}</option>`).join('')}</select>
      </label>
      <div class="row" style="margin-top:8px;">
        <button id="promoteBtn" class="btn primary">Grant Admin</button>
        <button id="demoteBtn" class="btn danger">Revoke Admin</button>
      </div>
      <div style="margin-top:10px;"><small>Promoting gives [Admin] badge everywhere.</small></div>
    </div>

    <div style="margin-top:12px;">
      <h4>Pending Registrations</h4>
      <div id="pendingList">${pending.length===0? '<div class="muted">No pending applications</div>' : pending.map(u=>`
        <div class="pending-row" style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
          <div style="flex:1">${escapeHtml(u.username)} — ${escapeHtml(u.position||'-')} — #${escapeHtml(u.jersey||'-')}</div>
          <div>
            <button class="btn small approve-reg" data-uid="${u.id}">Approve</button>
            <button class="btn small deny-reg" data-uid="${u.id}">Deny</button>
          </div>
        </div>
      `).join('')}</div>
    </div>
  `;
  document.getElementById('promoteBtn').onclick = ()=>{
    const uid = document.getElementById('adminUserSelect').value;
    let users = getUsers();
    const u = users.find(x=>x.id===uid);
    if(!u) return alert('User not found');
    u.role = 'admin';
    setUsers(users);
    pushEvent({ type:'admin', text:`${u.username} promoted to Admin`, date: nowISO() });
    renderAll();
    renderAdminPanel();
  };
  document.getElementById('demoteBtn').onclick = ()=>{
    const uid = document.getElementById('adminUserSelect').value;
    let users = getUsers();
    const u = users.find(x=>x.id===uid);
    if(!u) return alert('User not found');
    u.role = 'user';
    setUsers(users);
    pushEvent({ type:'admin', text:`${u.username} demoted from Admin`, date: nowISO() });
    renderAll();
    renderAdminPanel();
  };

  // wire pending approve/deny buttons
  document.querySelectorAll('.approve-reg').forEach(b=> b.addEventListener('click', (e)=>{
    const uid = e.currentTarget.dataset.uid;
    if(!confirm('Approve this registration?')) return;
    socket.emit('approve-registration', { userId: uid });
    // refresh admin panel after a short delay to allow server broadcast
    setTimeout(()=> renderAdminPanel(), 400);
  }));
  document.querySelectorAll('.deny-reg').forEach(b=> b.addEventListener('click', (e)=>{
    const uid = e.currentTarget.dataset.uid;
    if(!confirm('Deny this registration?')) return;
    const reason = prompt('Optional reason for denial:');
    socket.emit('deny-registration', { userId: uid, reason });
    setTimeout(()=> renderAdminPanel(), 400);
  }));
}

/* Ensure "My Profile" opens full player profile (editable) instead of plain form */
document.getElementById('btnMyProfile').addEventListener('click', (e)=>{
  e.preventDefault();
  const cur = getCurrent();
  if(!cur) { showPage('login'); return; }
  showUserProfile(cur.id);
});

/* Ensure "My Profile" opens full player profile (editable) instead of plain form */
document.getElementById('btnMyProfile').addEventListener('click', (e)=>{
  e.preventDefault();
  const cur = getCurrent();
  if(!cur) { showPage('login'); return; }
  showUserProfile(cur.id);
});

/* Replace init - use session check if available */
window.addEventListener('DOMContentLoaded', () => {
  // Handle deep linking on initial load
  const path = window.location.pathname;
  // Support /vc/:id deep links: if path starts with /vc/ we'll go to vc page and store roomFromPath
  let route = path.substring(1) || 'home'; // Remove leading slash
  let roomFromPath = null;
  if(path.startsWith('/vc/')){
    route = 'vc';
    roomFromPath = path.split('/').slice(2).join('/');
    if(!roomFromPath) roomFromPath = null;
  }
  
  // First check session
  if(checkSession()){
    renderAll();
    showPage(route);
    // if deep-linked to a VC room, prefill and auto-join
    if(route === 'vc' && roomFromPath){
      const rid = decodeURIComponent(roomFromPath);
      document.getElementById('roomIdInput').value = rid;
      // auto-click create/join after short delay
      setTimeout(()=> document.getElementById('createRoom').click(), 350);
    }
  } else {
    renderAll();
    showPage('login');
  }
});

/* ========= Export / Import ========= */
document.getElementById('exportData').addEventListener('click', ()=>{
  const data = {
    users: getUsers(), goals: getGoals(), chats: getChats(), events: getEvents()
  };
  const blob = new Blob([JSON.stringify(data, null,2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'gulf_academy_export.json'; a.click();
});

/* ========= Helpers ========= */
function showRegisterModal(){
  const html = document.createElement('div');
  html.className = 'modal';
  html.innerHTML = `<div class="modal-card"><h3>Register</h3>
    <label>Username<input id="r_user" /></label>
    <label>Password<input id="r_pass" type="password" /></label>
    <label>Position<input id="r_pos" /></label>
    <label>Jersey#<input id="r_jersey" type="number" /></label>
    <div class="row"><button id="r_save" class="btn primary">Create</button><button id="r_cancel" class="btn">Cancel</button></div>
    <div class="info-text" style="margin-top: 10px; color: #666; font-size: 0.9em;">Please wait until our admins approve your registration request.</div>
    </div>`;
  document.getElementById('modalRoot').appendChild(html);
  document.getElementById('r_cancel').onclick = ()=> html.remove();
  document.getElementById('r_save').onclick = ()=>{
    const u = document.getElementById('r_user').value.trim();
    const p = document.getElementById('r_pass').value;
    if(!u||!p) return alert('Enter username & password');
    const users = getUsers();
    if(users.find(x=>x.username===u)) return alert('Username taken');
    // Create as pending registration; admin will approve/deny
    const newU = { id: uid(), username:u, password:p, role:'pending', ovr:0, jersey:document.getElementById('r_jersey').value || null, position: document.getElementById('r_pos').value||'', goals:0, assists:0, xp:0, level:1, avatar:'/assets/logo.png', createdAt: nowISO() };
    users.push(newU);
    setUsers(users);
    // notify server/admins about new registration
    try{ socket.emit('new-registration', newU); }catch(e){}
    alert('Application submitted. An admin will review your registration.');
    html.remove();
  };
}

/* escape html */
function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]); }

/* ========= Init ========= */
renderAll();
showPage('login');

/* wire quick action buttons */
document.getElementById('quickGoal').addEventListener('click', ()=> showAddGoalModal());
document.getElementById('addGoalBtn').addEventListener('click', ()=> showAddGoalModal());
document.getElementById('quickAssist').addEventListener('click', ()=> showAddAssistModal());
document.getElementById('addAssistBtn').addEventListener('click', ()=> showAddAssistModal());

/* Modify assist modal function */
function showAddAssistModal(){
  const html = document.createElement('div');
  html.className = 'modal';
  html.innerHTML = `<div class="modal-card"><h3>Add Assist</h3>
    <label>Date<input id="m_assist_date" type="datetime-local" value="${(new Date()).toISOString().slice(0,16)}" /></label>
    <label>To whom<input id="m_assist_to" placeholder="Can be any name, registered or not"/></label>
    <label>Was it a goal?<select id="m_assist_wasgoal"><option value="no">No</option><option value="yes">Yes</option></select></label>
    <div class="row"><button id="m_assist_save" class="btn primary">Save</button><button id="m_assist_cancel" class="btn">Cancel</button></div></div>`;
  document.getElementById('modalRoot').appendChild(html);
  document.getElementById('m_assist_cancel').onclick = ()=> html.remove();
  document.getElementById('m_assist_save').onclick = ()=>{
    const date = document.getElementById('m_assist_date').value || nowISO();
    const toUser = document.getElementById('m_assist_to').value.trim();
    const wasGoal = document.getElementById('m_assist_wasgoal').value === 'yes';
    const cur = getCurrent(); if(!cur) return alert('Login first.');
    const users = getUsers();
    const me = users.find(u=>u.id===cur.id);
    me.xp = (me.xp||0) + (isMatchday(date)? 12 : 6);
    me.assists = (me.assists||0) + 1;
    setUsers(users);
    
    // Handle registered or external player
    const target = users.find(u=>u.username===toUser);
    if(target && wasGoal){
      target.goals = (target.goals||0) + 1;
      target.xp = (target.xp||0) + (isMatchday(date)? 20 : 10);
      setUsers(users);
    }
    
    const assists = getGoals();
    assists.push({
      id: uid(),
      playerId: target ? target.id : null,
      playerName: toUser,
      assistById: me.id,
      assistByName: me.username,
      date,
      wasGoal,
      createdAt: nowISO(),
      isExternal: !target // flag for external player
    });
    setGoals(assists);
    addEvent({ type:'assist', text: `${me.username} assisted ${toUser}`, date: nowISO() });
    renderAll();
    socket.emit('goal-added', { 
      playerName: toUser,
      date, 
      type: wasGoal? 'Goal (from assist)':'Assist',
      assistByName: me.username,
      totalGoals: target ? target.goals : null
    });
    html.remove();
  };
}

/* ========= WebRTC (basic) ========= */

let localStream = null;
let pcMap = {}; // peerId -> RTCPeerConnection
let peerInfo = {}; // socketId -> { username, userId }
let currentRoom = null;
let vcMode = 'voice';
const servers = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

document.getElementById('createRoom').addEventListener('click', async ()=>{
  const input = document.getElementById('roomIdInput').value.trim();
  const room = input || ('room-' + Math.random().toString(36).slice(2,8));
  const mode = document.querySelector('input[name="vcMode"]:checked')?.value || 'voice';
  joinRoom(room, mode);
  document.getElementById('roomIdInput').value = room;
});

document.getElementById('leaveRoom').addEventListener('click', ()=> leaveRoom());

async function joinRoom(roomId, mode){
  if(currentRoom) { alert('Already in a room'); return; }
  const cur = getCurrent(); if(!cur) return alert('Login first');
  currentRoom = roomId;
  vcMode = mode || 'voice';
  // show/hide UI areas
  if(vcMode === 'voice'){
    document.getElementById('videoGrid').style.display = 'none';
    document.getElementById('audioList').style.display = 'block';
  } else {
    document.getElementById('videoGrid').style.display = 'flex';
    document.getElementById('audioList').style.display = 'none';
  }
  document.getElementById('leaveRoom').classList.remove('hidden');
  // show copy link button
  const copyBtn = document.getElementById('copyRoomLink'); if(copyBtn){ copyBtn.classList.remove('hidden'); copyBtn.onclick = ()=>{ try{ navigator.clipboard.writeText(window.location.origin + '/vc/' + encodeURIComponent(roomId)); alert('Link copied to clipboard'); }catch(e){ prompt('Copy this link:', window.location.origin + '/vc/' + encodeURIComponent(roomId)); } } }
  // get media
  try {
    if(vcMode === 'voice') localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    else localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
  } catch(e){
    console.warn('getUserMedia failed', e);
    // fallback to audio only
    localStream = await navigator.mediaDevices.getUserMedia({ audio:true, video:false });
    vcMode = 'voice';
    document.getElementById('videoGrid').style.display = 'none';
    document.getElementById('audioList').style.display = 'block';
  }
  // show local stream
  addVideoElement('local', localStream, true);
  socket.emit('join-room', { roomId, userId: cur.id, username: cur.username });
  // server will send 'room-users' event with list; handle below
}

socket.on('room-users', async data => {
  // data: { roomId, clients: [{userId, socketId, username}] }
  const me = getCurrent();
  for(const c of data.clients){
    if(c.userId === me.id) continue;
    peerInfo[c.socketId] = { username: c.username, userId: c.userId };
    // create peer connection to each
    await createPeerConnectionAndOffer(c.socketId, c.username, c.userId);
  }
});

socket.on('user-joined-room', ({ socketId, username }) => {
  // notify and optionally create a peer offer
  const t = document.createElement('div'); t.className = 'goal-notif animate'; t.innerHTML = `<div style="font-weight:700">${escapeHtml(username)} joined the room</div>`; document.body.appendChild(t); setTimeout(()=> t.classList.add('hide'), 2000); setTimeout(()=> t.remove(), 2600);
});

socket.on('user-left-room', ({ socketId }) => {
  // remove their video tile if present
  const el = document.getElementById('vc-' + socketId); if(el) el.remove();
});

socket.on('webrtc-offer', async d=>{
  // {fromSocket, toSocket, sdp}
  if(d.toSocket !== socket.id) return;
  const pc = createPeer(d.fromSocket);
  await pc.setRemoteDescription(new RTCSessionDescription(d.sdp));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  socket.emit('webrtc-answer', { toSocket: d.fromSocket, fromSocket: socket.id, sdp: pc.localDescription });
});

socket.on('webrtc-answer', async d=>{
  if(d.toSocket !== socket.id) return;
  const pc = pcMap[d.fromSocket];
  if(!pc) return;
  await pc.setRemoteDescription(new RTCSessionDescription(d.sdp));
});

socket.on('webrtc-ice', async d=>{
  // { fromSocket, candidate, toSocket }
  if(d.toSocket !== socket.id) return;
  const pc = pcMap[d.fromSocket];
  if(pc && d.candidate) {
    try { await pc.addIceCandidate(new RTCIceCandidate(d.candidate)); } catch(e){ console.warn(e); }
  }
});

function createPeer(fromSocket){
  if(pcMap[fromSocket]) return pcMap[fromSocket];
  const pc = new RTCPeerConnection(servers);
  pcMap[fromSocket] = pc;
  // add local tracks
  if(localStream){
    localStream.getTracks().forEach(t=>pc.addTrack(t, localStream));
  }
  pc.ontrack = ev => {
    const stream = ev.streams[0];
    addVideoElement(fromSocket, stream, false);
  };
  pc.onicecandidate = ev => {
    if(ev.candidate){
      socket.emit('webrtc-ice', { toSocket: fromSocket, fromSocket: socket.id, candidate: ev.candidate });
    }
  };
  return pc;
}

async function createPeerConnectionAndOffer(targetSocket, username, userId){
  // store peer info for labeling
  peerInfo[targetSocket] = { username, userId };
  const pc = createPeer(targetSocket);
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  socket.emit('webrtc-offer', { toSocket: targetSocket, fromSocket: socket.id, sdp: pc.localDescription });
}

function addVideoElement(id, stream, muted){
  // If stream contains video track and we're in video mode, create a video element.
  const grid = document.getElementById('videoGrid');
  const audioList = document.getElementById('audioList');
  const hasVideo = stream.getVideoTracks && stream.getVideoTracks().length > 0;

  // remove existing element for this id
  const existing = document.getElementById('vc-' + id);
  if(existing) existing.remove();

  if(hasVideo && vcMode === 'video'){
    let v = document.createElement('video');
    v.id = 'vc-' + id;
    v.autoplay = true; v.playsInline = true; v.muted = !!muted;
    v.srcObject = stream;
    v.className = 'vc-video';
    v.style = 'width:48%; max-height:480px; object-fit:cover; margin:4px;';
    grid.appendChild(v);
  } else {
    // audio-only participant: create a participant card and hidden audio element to play
    const wrap = document.createElement('div');
    wrap.id = 'vc-' + id;
    wrap.className = 'vc-audio-participant';
    const name = (id === 'local') ? (getCurrent()?.username || 'You') : (peerInfo[id]?.username || 'Participant');
    const avatar = '/assets/default-avatar.png';
    wrap.innerHTML = `<div style="display:flex;align-items:center;gap:8px;"><img src="${avatar}" style="width:48px;height:48px;border-radius:6px;object-fit:cover" /><div><div style="font-weight:700">${escapeHtml(name)}</div><div style="font-size:0.85rem;color:var(--muted);">Audio</div></div></div>`;
    // audio element
    const a = document.createElement('audio');
    a.autoplay = true; a.srcObject = stream;
    a.style.display = 'none';
    wrap.appendChild(a);
    audioList.appendChild(wrap);
  }
}

function leaveRoom(){
  // stop streams, pcs
  for(const k in pcMap){ try { pcMap[k].close(); } catch(e){} }
  pcMap = {};
  if(localStream) { localStream.getTracks().forEach(t=>t.stop()); localStream = null; }
  document.getElementById('videoGrid').innerHTML = '';
  document.getElementById('audioList').innerHTML = '';
  if(currentRoom) socket.emit('leave-room', { roomId: currentRoom });
  currentRoom = null;
  document.getElementById('leaveRoom').classList.add('hidden');
  const copyBtn2 = document.getElementById('copyRoomLink'); if(copyBtn2) copyBtn2.classList.add('hidden');
}

/* Language Toggle */
const translations = {
  en: {
    welcome: "Welcome to Gulf Academy",
    login: "Login",
    register: "Register",
    stats: "Stats",
    leaderboard: "Leaderboard",
    compare: "Compare",
    players: "Players",
    formation: "Formation",
    chat: "Chat",
    myProfile: "My Profile",
    admin: "Admin",
    quickActions: "Quick Actions",
    addGoal: "Add Goal",
    addAssist: "Add Assist",
    exportData: "Export Data",
    liveActivity: "Live Activity",
    username: "Username",
    password: "Password",
    position: "Position",
    jerseyNumber: "Jersey Number",
    save: "Save",
    cancel: "Cancel",
    delete: "Delete Account",
  },
  ar: {
    welcome: "مرحباً بكم في أكاديمية الخليج",
    login: "تسجيل الدخول",
    register: "تسجيل",
    stats: "الإحصائيات",
    leaderboard: "المتصدرين",
    compare: "مقارنة",
    players: "اللاعبين",
    formation: "التشكيل",
    chat: "الدردشة",
    myProfile: "ملفي",
    admin: "المشرف",
    quickActions: "إجراءات سريعة",
    addGoal: "إضافة هدف",
    addAssist: "إضافة تمريرة حاسمة",
    exportData: "تصدير البيانات",
    liveActivity: "النشاط المباشر",
    username: "اسم المستخدم",
    password: "كلمة المرور",
    position: "المركز",
    jerseyNumber: "رقم القميص",
    save: "حفظ",
    cancel: "إلغاء",
    delete: "حذف الحساب",
  }
};

let currentLang = 'en';

function translatePage(lang) {
  currentLang = lang;
  const elements = document.querySelectorAll('[data-translate]');
  elements.forEach(el => {
    const key = el.getAttribute('data-translate');
    if (translations[lang][key]) {
      if (el.tagName === 'INPUT' && el.type === 'submit') {
        el.value = translations[lang][key];
      } else {
        el.textContent = translations[lang][key];
      }
    }
  });
  
  // Update placeholders
  document.querySelectorAll('input[data-placeholder]').forEach(input => {
    const key = input.getAttribute('data-placeholder');
    if (translations[lang][key]) {
      input.placeholder = translations[lang][key];
    }
  });
  
  // Update button texts
  if (lang === 'ar') {
    document.getElementById('languageToggle').textContent = 'English';
    document.body.style.direction = 'rtl';
  } else {
    document.getElementById('languageToggle').textContent = 'العربية';
    document.body.style.direction = 'ltr';
  }
  
  // Update all dynamic content
  renderAll();
}

document.getElementById('languageToggle').addEventListener('click', () => {
  const newLang = currentLang === 'en' ? 'ar' : 'en';
  translatePage(newLang);
});

// Initialize page with English
translatePage('en');

/* Poll functionality */
document.getElementById('createPoll').addEventListener('click', () => {
  showCreatePollModal();
});

function showCreatePollModal() {
  const html = document.createElement('div');
  html.className = 'modal';
  html.innerHTML = `
    <div class="modal-card">
      <h3>Create Poll</h3>
      <input id="poll_question" placeholder="Your question" style="width:100%; margin-bottom:10px;" />
      <div id="poll_options">
        <input placeholder="Option 1" class="poll-option" style="width:100%; margin-bottom:5px;" />
        <input placeholder="Option 2" class="poll-option" style="width:100%; margin-bottom:5px;" />
      </div>
      <label style="display:block;margin-top:8px;"><input type="checkbox" id="poll_multi" /> Allow multiple selections</label>
      <button id="add_option" class="btn" style="margin-top:5px;">+ Add Option</button>
      <div class="row" style="margin-top:10px;">
        <button id="create_poll" class="btn primary">Create Poll</button>
        <button id="cancel_poll" class="btn">Cancel</button>
      </div>
    </div>
  `;
  document.getElementById('modalRoot').appendChild(html);

  document.getElementById('add_option').onclick = () => {
    const options = document.getElementById('poll_options');
    const newOption = document.createElement('input');
    newOption.className = 'poll-option';
    newOption.placeholder = 'Option ' + (options.children.length + 1);
    newOption.style = 'width:100%; margin-bottom:5px;';
    options.appendChild(newOption);
  };

  document.getElementById('cancel_poll').onclick = () => html.remove();

  document.getElementById('create_poll').onclick = () => {
    const question = document.getElementById('poll_question').value.trim();
    const options = [...document.querySelectorAll('.poll-option')]
      .map(o => o.value.trim())
      .filter(o => o);

    if (!question || options.length < 2) {
      alert('Please add a question and at least 2 options');
      return;
    }

    const pollId = 'poll-' + Math.random().toString(36).substr(2, 9);
    const poll = {
      id: pollId,
      question,
      options,
      multi: document.getElementById('poll_multi') ? !!document.getElementById('poll_multi').checked : false,
      votes: options.map(() => 0),
      voters: {},
      createdBy: getCurrent().id,
      createdAt: nowISO()
    };

    // Send poll as a special message type
    const msg = {
      from: getCurrent().id,
      fromName: getCurrent().username,
      msg: JSON.stringify({
        type: 'poll',
        poll
      }),
      time: nowISO()
    };

    const chats = getChats();
    chats.push(msg);
    setChats(chats);
    socket.emit('chat-message', msg);
    renderChat();
    html.remove();
  };
}

// Delegated click handler for poll votes (buttons rendered by renderChat)
document.getElementById('chatBox').addEventListener('click', (e)=>{
  const btn = e.target.closest('.vote-btn');
  if(!btn) return;
  const pollId = btn.dataset.poll;
  const idx = Number(btn.dataset.idx);
  const multi = btn.dataset.multi === 'true';
  if(!pollId || isNaN(idx)) return;
  votePoll(pollId, idx, multi);
});

/* escape for safety final */
