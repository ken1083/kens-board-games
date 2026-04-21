# 🔴 Critical Priority - Fix Immediately

1. **Marrakech board rendering**
    - Assam should move out of the board following the arrow
    - rug中间的gap要消掉
    - 2p变体的时候，应该要显示2种颜色的地毯分别剩下多少for each player。另外，也要显示出玩家当前的地毯颜色。（since each player gets 2 colour of rug during 2p game）

---

# 🟠 High Priority - Essential Gameplay

1. **Room Leaving Bug** - When a player leave a room (hard leave), the gameMenu UI shows that the player has an active room (the room he/she just left), but when he/she click the button to rejoin, error shows that he/she is not in the room or the room is no longer exist (in fact, it still exists)

---

# 🟡 Medium Priority - Feature Enhancements

1. **Distinguish obstacles by player** - treasure-hunt游戏分成2种模式：
    - 不区分障碍（current mode）（default）：统一障碍物的颜色，你不知道障碍物是哪个玩家放的（除非你看公告/记下来了）
    - 区分障碍：会以玩家颜色渲染障碍物，你可以知道障碍物是哪个玩家放的
    - change setting by host in room (with a brief of the modes)
    - in game, there will be a mode name under/beside the game's name in the top nav

2. **Room password option** - 让房主在创建房间的时候，选择是否需要密码加入房间。If yes, 则在创建之前设置密码。其他玩家加入房间的时候需要输入密码。

---

# 🔵 Low Priority - Future Enhancements

1. **Mobile/responsive design** - 前端页面的设计完全没有考虑过移动设备（如电话），需要重新设计
   - Future redesign when mobile support needed