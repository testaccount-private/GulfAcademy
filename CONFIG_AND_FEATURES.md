# Configuration & Feature Guide

## Overview
This document describes the recent major updates to the Academy Goal platform, including configuration management, admin authentication, 1:1 WebRTC calling, and UI/UX improvements.

---

## 1. Configuration File (config.json)

### Purpose
Centralized configuration management for the entire application. Replaces hardcoded values and environment variables with a version-controlled JSON file.

### File Location
`config.json` in the project root

### Structure
```json
{
  "port": 3000,
  "environment": "development",
  "server": {
    "corsOrigin": "*"
  },
  "admin": {
    "apiKey": "Khxzi2010_ADMIN_KEY_SECURE",
    "bootstrapPassword": "Khxzi2010"
  },
  "database": {
    "dataFile": "data.json",
    "autoSave": true,
    "saveInterval": 5000
  },
  "webrtc": {
    "iceServers": [
      { "urls": "stun:stun.l.google.com:19302" },
      { "urls": "stun:stun1.l.google.com:19302" }
    ]
  },
  "features": {
    "botSimulation": true,
    "registrationApprovalRequired": true,
    "enableBanSystem": true,
    "enableAppeals": true
  }
}
```

### Key Sections

#### Port & Environment
- `port`: Server listening port (default: 3000)
- `environment`: development | production (currently development)
- `corsOrigin`: CORS allowed origin for Socket.IO

#### Admin
- `apiKey`: Secret key for protecting admin endpoints (sent via `x-admin-key` header)
- `bootstrapPassword`: Password for in-app admin login (e.g., "Khxzi2010")

#### Database
- `dataFile`: Path to data persistence file
- `autoSave`: Whether to automatically save data
- `saveInterval`: Milliseconds between auto-saves

#### WebRTC
- `iceServers`: STUN/TURN servers for NAT traversal
- Can add TURN servers for production/restricted networks

#### Features
- Toggle bot simulation, registration approval, bans, and appeals

### Environment Variable Overrides
Any of these can be overridden via environment variables:
- `PORT` → `config.port`
- `NODE_ENV` → `config.environment`
- `ADMIN_API_KEY` → `config.admin.apiKey`
- `ADMIN_PASSWORD` → `config.admin.bootstrapPassword`

**Priority**: Environment variables override config.json (for deployment flexibility)

---

## 2. Admin API Authentication

### How It Works
All admin endpoints (`/api/admin/*`) now require authentication via an API key.

### Sending the API Key
Include the key in request headers:
```javascript
fetch('/api/admin/users', {
  headers: {
    'x-admin-key': 'Khxzi2010_ADMIN_KEY_SECURE'
  }
})
```

Or in the query string:
```
GET /api/admin/users?adminKey=Khxzi2010_ADMIN_KEY_SECURE
```

### Client-Side Helper
The web client includes a helper function `adminFetch()`:
```javascript
// Automatically adds the API key to the request
adminFetch('/api/admin/registrations/approve', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ userId: 'user123' })
});
```

### Admin Endpoints (Protected)
- `GET /api/admin/stats` — Server statistics
- `GET /api/admin/users` — All users
- `GET /api/admin/matches` — Active matches
- `POST /api/admin/users/:id/ban` — Ban/unban a user
- `POST /api/admin/users/:id/reset` — Reset user data
- `POST /api/admin/reset-all` — Delete all data
- `POST /api/admin/bots/start` — Start test bots
- `POST /api/admin/bots/stop` — Stop test bots
- `GET /api/admin/registrations/pending` — Pending registrations
- `POST /api/admin/registrations/approve` — Approve registration
- `POST /api/admin/registrations/deny` — Deny registration
- `GET /api/admin/chats` — All chats
- `POST /api/admin/users/:id/make-admin` — Make user admin
- `POST /api/admin/goals/:id/delete` — Delete a goal
- `GET /api/admin/appeals` — Ban appeals

### Changing the API Key
Edit `config.json`:
```json
{
  "admin": {
    "apiKey": "YOUR_NEW_SECURE_KEY_HERE"
  }
}
```

Then restart the server. Update the client-side `ADMIN_API_KEY` constant:
- In `index.html`: search for `const ADMIN_API_KEY`
- In `admin/index.html`: search for `const ADMIN_API_KEY`

---

## 3. WebRTC 1:1 Direct Call Feature

### Overview
Users can now initiate direct voice calls (1:1) from the user list or chat interface.

### User Interface
- **Call Button**: Each user tile displays a "📞 Call" button
- **Calling Modal**: Shows while waiting for peer to accept/reject
- **Incoming Call Modal**: Displays when receiving a call
- **Active Call UI**: Full-screen call interface with:
  - Peer name and status
  - Mute/Unmute button
  - End Call button
  - Real-time call timer

### How to Use
1. Go to the **Users** or **Chat** page
2. Click the **📞 Call** button on any user
3. Wait for them to accept
4. Chat audio will be active
5. Click **End Call** to disconnect

### Implementation Details

#### Socket Events (Server-to-Client)
- `incoming-call` — Receive notification of incoming call
- `call-accepted` — Peer accepted your call
- `call-rejected` — Peer declined your call
- `call-ended` — Peer ended the call
- `call-cancelled` — Caller cancelled before you answered

#### Socket Events (Client-to-Server)
- `initiate-call` — Request to call a user
- `accept-call` — Accept an incoming call
- `reject-call` — Decline an incoming call
- `end-call` — End an active call
- `cancel-call` — Cancel a pending call

#### Functions
```javascript
// Initiate a call
initiateDirectCall(userId, username);

// Accept/reject incoming call
acceptDirectCall(fromUserId, fromUsername);
rejectDirectCall(fromUserId);

// During active call
toggleCallMute();     // Toggle microphone
endDirectCall();      // End the call

// UI management
showDirectCallUI(peerId, peerName);
cancelDirectCall();
```

### Technical Notes
- Uses existing STUN servers from config.json
- Audio only (no video in 1:1 direct calls)
- Microphone required; will prompt for permission
- Automatically stops call if user closes modal
- Mute/unmute toggles the local audio track

### Future Enhancements
- Add video option (requires config.webrtc.iceServers)
- Screen sharing support
- Call history/missed calls tracking
- Call duration statistics

---

## 4. Chat UI Improvements (NEXT LEVEL)

### New Chat Styling
The chat interface has been redesigned with:

#### Visual Enhancements
- **Gradient backgrounds** for chat containers
- **Smooth animations** for message slide-in
- **Rounded message bubbles** with accent colors
- **Enhanced input field** with focus effects
- **Contact bar** showing recent/active DM contacts

#### Components
1. **Chat Container** (`chat-container`)
   - Flex layout with gradient background
   - Rounded corners and shadow effects

2. **Contact Bar** (`chat-contacts`)
   - Horizontal scrollable list of users
   - Public Chat button
   - Individual contact buttons
   - Active state highlighting
   - DM unread badges

3. **Chat Messages** (`chat-msg`)
   - Sent messages aligned right with accent gradient
   - Received messages aligned left with subtle border
   - Smooth fade-in animation

4. **Chat Input** (`chat-input-area`)
   - Modern rounded input field
   - Send button with gradient
   - Focus state with accent border

5. **User Tiles** (with Call Button)
   - Avatar + user info
   - Quick DM and Call buttons
   - Hover effects with transforms

### CSS Classes
- `.chat-container` — Main chat wrapper
- `.chat-contacts` — Contact list bar
- `.chat-box` — Message area
- `.chat-msg` — Individual message
- `.chat-input-area` — Input section
- `.user-tile-with-call` — User card with actions
- `.call-btn-mini` — Call button styling

### Usage
The improved chat UI activates automatically when you:
1. Click a **DM** button on a user
2. Navigate to the **Chat** page
3. Click **Public Chat** to enter group chat

---

## 5. Deployment Checklist

### Before Production
- [ ] Change `config.admin.apiKey` to a strong random value
- [ ] Change `config.admin.bootstrapPassword` to a strong random value
- [ ] Set `config.environment` to `"production"`
- [ ] Update WebRTC TURN servers for your region
- [ ] Set environment variables for any overrides:
  - `ADMIN_API_KEY=your_strong_key`
  - `ADMIN_PASSWORD=your_strong_password`
  - `NODE_ENV=production`

### Environment Variables
```bash
export PORT=3000
export NODE_ENV=production
export ADMIN_API_KEY=your_strong_key
export ADMIN_PASSWORD=your_strong_password
```

### Server Restart
```bash
node server.js
```

---

## 6. Security Considerations

### Admin API Key
- **Keep it secret** — Don't commit real keys to public repos
- **Rotate periodically** — Update config and restart
- **Use strong passwords** — Consider 32+ character random strings
- **HTTPS in production** — Always use TLS/SSL for authentication

### Bootstrap Password
- **In-app admin login** password
- **Change default** if possible
- **Don't share** with untrusted users

### WebRTC Privacy
- Calls are **peer-to-peer** encrypted by the browser
- Server acts as **signaling only** (no audio/video processed)
- Microphone access requires **user permission**

### Registration Approval
- **Pending users cannot login** until approved
- **Admin approval required** for user creation
- **Deny functionality** with optional rejection reason

---

## 7. Troubleshooting

### Config Not Loading?
```
Error: Failed to load config.json, using defaults
```
- Check file exists: `c:\...\Academy-Goal\config.json`
- Verify JSON syntax (use JSON validator)
- Ensure proper file permissions

### Admin Endpoints Returning 401?
- Verify API key matches `config.admin.apiKey`
- Check header name is `x-admin-key` (exact case)
- Restart server after config changes

### Call Not Connecting?
- Check STUN servers are reachable
- Verify microphone permissions granted
- Check peer is online (socket connected)
- Inspect browser console for errors

### Port Already in Use?
- Change `config.port` to different value
- Or kill process using the port:
  ```bash
  netstat -ano | findstr :3000  # Windows
  lsof -i :3000                  # Mac/Linux
  ```

---

## 8. Future Roadmap

- [ ] Implement TURN server support for restrictive networks
- [ ] Add video to 1:1 calls
- [ ] Call recording (admin feature)
- [ ] Call history and statistics
- [ ] Screen sharing in calls
- [ ] Group calling (3+ participants)
- [ ] SMS/Email notifications for calls
- [ ] Two-factor authentication for admin
- [ ] API rate limiting
- [ ] Audit logging for admin actions

---

## Support
For issues or questions, refer to:
- `Prompt_and_help.MD` — General help & prompts
- Server logs — Check console output for errors
- Browser console — Check client-side errors (F12)

