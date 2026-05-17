# 🔴 Critical Priority - Fix Immediately

1. **Spectator can join the game** - Currently, in room, spectator cannot join the game. This problem becomes more serious when the spectator is the host, because only the host can end/restart a game. (The host can start a game as a spectator, but cannot join it now)

2. **Combine settings into a panel** - In room, the default settings (player number, game mode) are displayed separately. To make it more scalable for future settings (there might be more than 2 settings for a game), we should combine them into a panel.

---

# 🟠 High Priority - Essential Gameplay

1. **Card effect for opponent player bug** - When a player plays "redeploy" tactics card in battle-line game, the opponent player's card effect should not be triggered.

2. **Add timestamp for console logs** - Add timestamp for console logs to make it easier to track the order of events. Use a format like "YYYY-MM-DD HH:MM:SS". Use a function to initialize the output format with timestamp when the game starts.

---

# 🟡 Medium Priority - Feature Enhancements

1. **Flag claiming timing** - In battle-line, a player can only claim a flag at the end of his/her turn after placing and drawing cards. But for the future, we should consider if it's possible to claim a flag at any time during the turn, especially during the tactical card play.

2. **Room password option** - 让房主在创建房间的时候，选择是否需要密码加入房间。If yes, 则在创建之前设置密码。其他玩家加入房间的时候需要输入密码。

---

# 🔵 Low Priority - Future Enhancements

1. **Mobile/responsive design** - 前端页面的设计完全没有考虑过移动设备（如电话、tablet），需要重新设计
   - Future redesign when mobile support needed