# 🎯 Admin Panel - Quick Reference Card

## 🚀 Get Started in 30 Seconds

1. Go to: `http://localhost:3000/admin`
2. Click: "🤖 Bot Manager" in sidebar
3. Click: "▶ START 10 BOTS"
4. Watch: Dashboard updates
5. Click: "⏹ STOP ALL BOTS" when done

---

## 📋 Admin Panel Features

### 🤖 BOT MANAGER
```
Action                          Result
─────────────────────────────────────────────────────
▶ START 10 BOTS                Creates 10 bot players
⏹ STOP ALL BOTS                Removes all bots
```

### 👥 USER MANAGEMENT  
```
Action                          Result
─────────────────────────────────────────────────────
View Users                      See all users in table
Ban User                        Ban/unban account
🔄 Reset User Data              Reset single user stats
```

### 🗑️ DATA MANAGEMENT
```
Action                          Result
─────────────────────────────────────────────────────
🗑️ RESET ALL DATA               Delete everything
```

### 📊 DASHBOARD
```
Metric                          Updated
─────────────────────────────────────────────────────
Active Players                  Real-time
Active Matches                  Real-time
Total Goals                     Real-time
Server Load                     Real-time
```

---

## 🤖 What Bots Do (Every 3 seconds)

```
Probability    Action              Effect
──────────────────────────────────────────────────
50%           Score Goal          +1 goal, +10 XP
30%           Send DM             Chat message
20%           Update Stats        +1-5 XP
```

---

## ⚙️ Bot Settings

| Property | Value |
|----------|-------|
| Bot Count | 10 |
| Activity Interval | 3 seconds |
| Goal Probability | 50% |
| DM Probability | 30% |
| Assist Chance | 30% |
| Bot Names | Bot_Alpha - Bot_Kappa |
| Overall Rating | 70-110 (random) |
| Positions | All (random) |

---

## 📊 API Endpoints

### GET Endpoints
```
GET /api/admin/stats            Get server statistics
GET /api/admin/users            Get all users
GET /api/admin/matches          Get active matches
```

### POST Endpoints
```
POST /api/admin/bots/start      Start 10 bots
POST /api/admin/bots/stop       Stop all bots
POST /api/admin/users/:id/ban   Ban user
POST /api/admin/users/:id/reset Reset user data
POST /api/admin/reset-all       Delete all data
```

---

## 🎮 Common Workflows

### Test Performance (5 min)
```
1. ▶ START 10 BOTS
2. Monitor Dashboard
3. Check server logs
4. ⏹ STOP ALL BOTS
```

### Test Goals System (5 min)
```
1. ▶ START 10 BOTS
2. Wait 15 seconds
3. Check Goals count
4. View goals in list
5. ⏹ STOP ALL BOTS
```

### Test DMs (5 min)
```
1. ▶ START 10 BOTS
2. Wait 10 seconds
3. Check user inboxes
4. Verify DM delivery
5. ⏹ STOP ALL BOTS
```

### Clean Test Data (2 min)
```
1. ⏹ STOP ALL BOTS
2. Select user
3. 🔄 Reset User Data
```

### Full Database Reset (1 min)
```
1. 🗑️ RESET ALL DATA
2. Confirm (1st dialog)
3. Confirm (2nd dialog)
4. Done!
```

---

## 🔍 Troubleshooting

| Problem | Solution |
|---------|----------|
| Bots won't start | Stop existing bots first |
| Stats not updating | Refresh page, wait 2s |
| Can't stop bots | Try refreshing page |
| Data not deleting | Click through BOTH dialogs |
| Server error | Check browser console |

---

## 💡 Pro Tips

1. **Auto-refresh**: Stats update every 2s when bots active
2. **Clean removal**: All bot data deleted when bots stop
3. **Safe reset**: Two confirmations prevent accidents
4. **Real-time**: See changes instantly in dashboard
5. **No impact**: Bots don't affect real users

---

## 📝 Bot Activity Log Example

```
[00:00] ▶ Started 10 bots
[00:03] Bot_Alpha scored goal (assist: Bot_Beta)
[00:06] Bot_Gamma sent DM to Khxzi
[00:09] Bot_Delta gained 3 XP
[00:12] Bot_Epsilon scored goal (no assist)
[00:15] Bot_Zeta sent DM to user1
...
[10:00] ⏹ Stopped all bots
        - Removed 10 bots
        - Deleted 127 goals
        - Deleted 48 DMs
```

---

## ✨ Bot Names Reference

```
1. Bot_Alpha     6. Bot_Zeta
2. Bot_Beta      7. Bot_Eta
3. Bot_Gamma     8. Bot_Theta
4. Bot_Delta     9. Bot_Iota
5. Bot_Epsilon   10. Bot_Kappa
```

---

## 🎯 Button Color Meanings

| Color | Meaning | Examples |
|-------|---------|----------|
| 🔵 Blue | Primary Action | Start, Save |
| 🔴 Red | Dangerous | Stop, Delete, Ban |
| 🟡 Yellow | Warning | Reset User |
| ⚪ Gray | Disabled | Inactive button |

---

## 📱 Mobile View

⚠️ **Note**: Admin panel optimized for desktop (1024px+)

---

## 🔐 Security

- Admin role required for all operations
- Double confirmation for destructive actions
- All changes logged to data.json
- Real-time validation on server

---

## 📞 Support Files

- `ADMIN_GUIDE.md` - Full documentation
- `ADMIN_IMPLEMENTATION.md` - Feature details
- `ADMIN_PANEL_STRUCTURE.md` - Visual diagrams
- `ADMIN_COMPLETE.md` - Complete implementation

---

## 🎉 You're Ready!

Start using the admin panel now. It's fully functional and production-ready.

**Questions?** Check the documentation files or server logs.
