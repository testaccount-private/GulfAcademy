# Admin Panel Guide - Academy Goal

## Overview
The Admin Panel provides comprehensive server management tools including **bot testing**, **user management**, and **data reset** functionality.

---

## 🤖 Bot Management System

### What Are Test Bots?
Test bots are automated players that simulate real user activity on the server. They help you:
- Test server performance under load
- Generate sample game data (goals, assists)
- Test messaging system with DMs
- Verify real-time data synchronization

### Starting Test Bots

1. **Navigate to Admin Panel**
   - Go to `http://localhost:3000/admin`

2. **Click "🤖 Bot Manager" in the Sidebar**

3. **Click "▶ START 10 BOTS"**
   - The button will change to "Starting..."
   - 10 automated bots will be created with names:
     - Bot_Alpha, Bot_Beta, Bot_Gamma, etc.
   - A success alert will appear with bot information

### What Bots Do
Once started, bots automatically perform every 3 seconds:

- **⚽ Score Goals (50% of actions)**
  - Random goal types: regular, header, ninja
  - 30% chance of having an assist
  - Bots earn XP and increase goal count

- **💬 Send DMs (30% of actions)**
  - Send messages to random users
  - Messages include: "Great match!", "Nice goal!", etc.
  - Tests real-time messaging system

- **📊 Update Stats (20% of actions)**
  - Increase XP randomly
  - Verify data persistence

### Stopping Test Bots

1. **Click "⏹ STOP ALL BOTS"**
   - Button will change to "Stopping..."
   - All 10 bots will be removed
   - All bot-generated data (goals, DMs) will be deleted
   - Success alert confirms removal

### Bot Status Indicators
- Green status: "✅ X bot(s) active - Generating test data..."
- Inactive: "No bots running"
- Counter: "Bots: 0/10" (shows active count)

---

## 👥 User Management

### View All Users
The Users section displays a table with:
- **Username**: User's login name
- **Role**: Admin or User
- **Goals**: Total goals scored
- **Assists**: Total assists
- **XP**: Experience points
- **Actions**: View or Ban buttons

### Reset Single User Data

1. **Select User from Dropdown**
   - Click "Reset User Data" card
   - Select a user from the dropdown list

2. **Click "🔄 Reset User Data"**
   - Confirmation dialog will appear
   - Shows what will be reset:
     - Goals (set to 0)
     - Assists (set to 0)
     - XP (set to 0)
     - Level (set to 1)

3. **Confirm the Action**
   - First confirmation: "Reset all data for user X?"
   - On success: User appears updated in the table

### Reset All Data

⚠️ **WARNING: THIS ACTION CANNOT BE UNDONE**

1. **Click "🗑️ RESET ALL DATA"**
   - First warning dialog appears
   - Shows what will be deleted:
     - All users
     - All goals
     - All chats
     - All events

2. **Confirm First Warning**
   - If you continue, a second warning appears
   - "FINAL WARNING: Click OK to permanently delete ALL server data"

3. **Complete Reset**
   - All data is permanently deleted
   - Server returns to empty state
   - All bots (if running) are also removed

---

## 📊 Dashboard

The dashboard displays real-time server statistics:

- **Active Players**: Total non-admin users online
- **Active Matches**: Number of ongoing matches
- **Total Goals**: All goals scored
- **Server Load**: Percentage of capacity in use

Stats update automatically and refresh every 2 seconds when bots are active.

---

## ⚙️ Settings

### Game Settings
Configure server-side game parameters:
- **Game Difficulty**: Easy, Normal, or Hard
- **Max Players**: 1-100
- **Server Name**: Custom server identifier

Changes are saved immediately to the server.

---

## 🎮 Matches Management

View and manage active multiplayer sessions:
- **Match ID**: Unique identifier
- **Players**: Number of players in the match
- **Status**: Current state (Active, Paused, etc.)
- **Actions**: End Match button to terminate session

---

## 📈 Use Cases

### 1. Performance Testing
```
1. Start 10 bots
2. Monitor Active Players, Goals, and Server Load
3. Observe data updates in real-time
4. Check server logs for any issues
5. Stop bots and review collected metrics
```

### 2. Testing New Features
```
1. Start bots to generate activity
2. Test features with active bot data
3. Verify real-time updates work
4. Stop bots when testing is complete
```

### 3. Cleaning Up Test Data
```
1. Stop any running bots
2. Select users to reset individual data
3. Or click "RESET ALL DATA" for complete wipe
4. Verify data is clean
```

### 4. Monitoring Production
```
1. Check Dashboard for current player counts
2. Monitor Active Matches
3. View user statistics
4. Ban problematic users if needed
```

---

## 🔐 Security Notes

- **Admin Only**: All admin endpoints require admin role
- **Destructive Actions**: Double confirmation required for data resets
- **Bot Cleanup**: Bots are automatically removed when stopped
- **Data Persistence**: All changes saved to `data.json`

---

## 🐛 Troubleshooting

### Bots Won't Start
- Check that no bots are already running
- Try stopping existing bots first
- Check server logs for errors

### Stats Not Updating
- Refresh the page
- Wait 2-3 seconds for automatic refresh
- Check server connection

### Data Not Deleting
- Ensure you're clicking through both confirmation dialogs
- Check browser console for error messages
- Verify admin role is correct

---

## 📝 API Endpoints (For Reference)

```
GET  /api/admin/stats               - Get server statistics
GET  /api/admin/users               - Get all users
GET  /api/admin/matches             - Get active matches

POST /api/admin/users/:id/ban       - Ban/unban a user
POST /api/admin/users/:id/reset     - Reset user data
POST /api/admin/reset-all           - Reset all data

POST /api/admin/bots/start          - Start test bots
POST /api/admin/bots/stop           - Stop test bots
```

---

## ✨ Quick Start

**First Time Setup:**
1. Log in as admin
2. Go to `/admin`
3. Click "🤖 Bot Manager"
4. Click "▶ START 10 BOTS"
5. Watch the Dashboard stats update
6. Click "⏹ STOP ALL BOTS" when done

**That's it!** The admin panel is ready to use.
