# Admin Panel UI Structure

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         GOD ADMIN PANEL                                 │
├─────────────┬───────────────────────────────────────────────────────────┤
│             │                                                           │
│  Dashboard  │  ┌─────────────────────────────────────────────┐          │
│             │  │           SERVER STATS                      │          │
│ 🤖 Bot Mgr  │  ├─────────────────────────────────────────────┤          │
│             │  │  ┌─────────────┐ ┌──────────────┐          │          │
│ Users       │  │  │   Active    │ │   Active     │          │          │
│             │  │  │   Players   │ │   Matches    │          │          │
│ Matches     │  │  │      2      │ │      1       │          │          │
│             │  │  └─────────────┘ └──────────────┘          │          │
│ Settings    │  │                                             │          │
│             │  │  ┌─────────────┐ ┌──────────────┐          │          │
│             │  │  │  Total      │ │   Server     │          │          │
│             │  │  │  Goals      │ │   Load       │          │          │
│             │  │  │     24      │ │     15%      │          │          │
│             │  │  └─────────────┘ └──────────────┘          │          │
│             │  └─────────────────────────────────────────────┘          │
│             │                                                           │
└─────────────┴───────────────────────────────────────────────────────────┘


┌─────────────────────────────────────────────────────────────────────────┐
│  🤖 BOT MANAGER                                                         │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌──────────────────────────┐    ┌──────────────────────────┐         │
│  │  🤖 Test Bots           │    │  ⏹ Stop Bots             │         │
│  ├──────────────────────────┤    ├──────────────────────────┤         │
│  │ Start 10 automated bots  │    │ Terminate all running    │         │
│  │ to test server           │    │ test bots and clean up   │         │
│  │ performance. Bots will   │    │ simulation data.         │         │
│  │ simulate goaling,        │    │                          │         │
│  │ assists, and DM.         │    │                          │         │
│  │                          │    │                          │         │
│  │  ┌──────────────────┐   │    │  ┌──────────────────┐   │         │
│  │  │ ▶ START 10 BOTS  │   │    │  │ ⏹ STOP ALL BOTS  │   │         │
│  │  └──────────────────┘   │    │  └──────────────────┘   │         │
│  │                          │    │                          │         │
│  │ No bots running         │    │ Bots: 0/10              │         │
│  │                          │    │                          │         │
│  └──────────────────────────┘    └──────────────────────────┘         │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘


┌─────────────────────────────────────────────────────────────────────────┐
│  USERS MANAGEMENT                                                       │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌────────────────────────────┐    ┌────────────────────────────┐     │
│  │ 🔄 Reset User Data         │    │ 🗑️ Reset All Data          │     │
│  ├────────────────────────────┤    ├────────────────────────────┤     │
│  │ Select a user and reset    │    │ ⚠️  WARNING: This will     │     │
│  │ their data (goals,         │    │ delete all users, goals,   │     │
│  │ assists, XP, level)        │    │ chats, and events!         │     │
│  │                            │    │                            │     │
│  │ ┌──────────────────────┐  │    │  ┌────────────────────┐    │     │
│  │ │ -- Select User --    │  │    │  │ 🗑️ RESET ALL DATA  │    │     │
│  │ │ Khxzi (admin)        │  │    │  └────────────────────┘    │     │
│  │ │ 1 (user)             │  │    │                            │     │
│  │ │ Bot_Alpha (bot)      │  │    │                            │     │
│  │ └──────────────────────┘  │    │                            │     │
│  │                            │    │                            │     │
│  │ ┌──────────────────────┐  │    │                            │     │
│  │ │ 🔄 Reset User Data   │  │    │                            │     │
│  │ └──────────────────────┘  │    │                            │     │
│  │                            │    │                            │     │
│  └────────────────────────────┘    └────────────────────────────┘     │
│                                                                         │
│  ┌──────────────────────────────────────────────────────────────┐     │
│  │ Username │ Role  │ Goals │ Assists │ XP   │ Actions        │     │
│  ├──────────────────────────────────────────────────────────────┤     │
│  │ Khxzi    │ admin │  14   │   0     │ 140  │ View | Ban     │     │
│  │ 1        │ user  │   0   │   0     │  0   │ View | Ban     │     │
│  │ Bot_Alp  │ bot   │  12   │   5     │ 95   │ View | Ban     │     │
│  │ Bot_Beta │ bot   │   8   │   3     │ 71   │ View | Ban     │     │
│  │ ...      │       │       │         │      │                │     │
│  └──────────────────────────────────────────────────────────────┘     │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘


BOT ACTIVITY CYCLE (Every 3 seconds)
────────────────────────────────────────────

Random Bot Action:
│
├─ 50% Goal Scoring
│  └─ Bot scores goal
│     └─ 30% chance of assist
│        └─ Update bot XP and goals count
│           └─ Broadcast goal-added event
│
├─ 30% Send DM
│  └─ Bot selects random user
│     └─ Bot sends random message
│        └─ Broadcast dm-received event
│
└─ 20% Update Stats
   └─ Bot gains random XP
      └─ Broadcast user-updated event


DATA CLEANUP PROCESS
────────────────────────────────────────────

When Bots are STOPPED:

Remove Bots:
├─ Delete all bot user accounts
├─ Delete all bot goals
├─ Delete all bot DMs
├─ Clear bot activity interval
├─ Save cleaned data.json
└─ Broadcast updates to all clients

Result: Server state as if bots never ran


SINGLE USER RESET
────────────────────────────────────────────

1. Admin selects user from dropdown
2. Admin clicks "Reset User Data"
3. Confirmation dialog appears
4. On confirm:
   ├─ Set user.goals = 0
   ├─ Set user.assists = 0
   ├─ Set user.xp = 0
   ├─ Set user.level = 1
   ├─ Remove all goals where playerId === user.id
   ├─ Save data.json
   └─ Broadcast updates

Result: User account remains but stats cleared


COMPLETE DATA RESET
────────────────────────────────────────────

1. Admin clicks "RESET ALL DATA"
2. FIRST confirmation: "Are you sure?"
3. If yes, SECOND confirmation: "FINAL WARNING?"
4. If yes, then:
   ├─ Clear users = []
   ├─ Clear goals = []
   ├─ Clear chats = []
   ├─ Clear events = []
   ├─ Clear registrations = []
   ├─ Clear testBots = []
   ├─ Set botsActive = false
   ├─ Save empty data.json
   └─ Broadcast sync-data to all clients

Result: Server completely empty
```

## Color Coding in Admin Panel

```
🟢 Green (Active/Success)
   - Active bots indicator
   - Primary action buttons
   - Active stats

🔴 Red (Danger/Stop)
   - Stop bots button
   - Ban user button
   - Delete all data button

🟡 Yellow (Warning)
   - Reset user data button
   - Caution on data operations

⚪ Gray (Inactive/Disabled)
   - Disabled buttons
   - Inactive status
   - Muted text
```

## Response Flow Diagram

```
Admin Panel (Client)
       │
       ├─ Click "Start Bots"
       │  └─ POST /api/admin/bots/start
       │     └─ Server creates 10 bot users
       │        └─ Starts bot activity interval
       │           └─ Return { ok: true, count: 10 }
       │              └─ Display success alert
       │                 └─ Update UI status
       │
       ├─ Bots Auto-Activity (every 3s)
       │  └─ Emit 'goal-added', 'dm-received', 'user-updated'
       │     └─ Clients receive real-time updates
       │        └─ Dashboard stats refresh
       │
       └─ Click "Stop Bots"
          └─ POST /api/admin/bots/stop
             └─ Server removes all bots
                └─ Stops activity interval
                   └─ Cleans bot data
                      └─ Return { ok: true }
                         └─ Display success alert
```
