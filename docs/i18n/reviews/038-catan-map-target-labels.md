# Catan 地图落点读屏位置标签

2026-12-04 实施，用户已审阅，决定不做双人审查。来源是 [036](036-catan-errors-records-review.md) 审查时发现的无障碍缺口：
C1 地图（`be0db01`）的每个落点只读「强盗落点 3，共 18 个位置」，读屏用户分不清是哪块地或哪个角。
[033](033-catan-c1-review.md) 没有覆盖这一点。

## 方案

位置信息放在最前面，保留「第几个，共几个」。道路采用方案 A（两块地之间或海边），
没有采用「连接哪栋建筑」的方案 B，因为同一栋建筑旁常有 2～3 条可建道路，读出来会一样。

| 类型 | 修改前（zh-CN） | zh-CN | zh-TW | en |
| --- | --- | --- | --- | --- |
| 强盗 | 强盗落点 1，共 18 个位置 | 山脉 10，可偷 玩家4，强盗落点 1，共 18 个位置 | 山脈 10，可偷 玩家4，強盜落點 1，共 18 個位置 | Mountains 10, can rob 玩家4, robber hex 1 of 18 |
| 强盗（无人可偷） | 强盗落点 2，共 18 个位置 | 牧场 2，无人可偷，强盗落点 2，共 18 个位置 | 牧場 2，無人可偷，強盜落點 2，共 18 個位置 | Pasture 2, no one to rob, robber hex 2 of 18 |
| 强盗（沙漠，单元测试） | 同上 | 沙漠，无点数，无人可偷 | 沙漠，無點數，無人可偷 | Desert, no number, no one to rob |
| 村庄/城市 | 村庄位置 2，共 35 个位置 | 山脉 10、牧场 2、丘陵 6，村庄位置 2，共 35 个位置 | 山脈 10、牧場 2、丘陵 6，村莊位置 2，共 35 個位置 | Mountains 10, Pasture 2, Hills 6, settlement spot 2 of 35 |
| 道路 | 道路位置 1，共 3 个位置 | 山脉 10 和牧场 2 之间，道路位置 1，共 3 个位置 | 山脈 10 和牧場 2 之間，道路位置 1，共 3 個位置 | Between Mountains 10 and Pasture 2, road spot 1 of 3 |
| 海边道路（单元测试） | 同上 | 山脉 8 海边 | 山脈 8 海邊 | Mountains 8 coast |

## 实现

- [mapTargetLabel.js](../../../games/catan/frontend/components/mapTargetLabel.js) 生成位置文字，
  [MapPlacementLayer.jsx](../../../games/catan/frontend/components/MapPlacementLayer.jsx) 把它填入 `map.targetAria` 的 `{{place}}`。
- 地形和点数取自 `gameState.map`。周围地块用 `hexesAtVertex` / `hexesAtEdge`。迷雾只读「迷雾」，不读点数。
  「无点数」只在强盗标签里出现，村庄和道路标签中的沙漠只读地形名。
- 「可偷」与引擎 `turnLoop.js` 的 `stealCandidates` 一致：对手在该地块角上有建筑，且手牌至少 1 张。
  手牌数用 `totalResources`（对手为公开的 `cardCount`）。友善强盗的保护地块和迷雾地块本来就不在落点中。
- 多个名字用 `formatRoomNames`，中文写成「Ken 和 Mira」。
- 新词条在 `map.*`：`terrain.*`、`hex`、`hexNoNumber`、`listSeparator`、`between`、`coast`、`robberPlace`、`canRob`、`noVictim`。
  英文 `map.target.*` 改为小写，因为现在跟在位置后面。英文地形用不带冠词的名称，所以没有复用 `records.terrain.*`。

## 验证

- 单元测试 [mapTargetLabel.test.js](../../../games/catan/frontend/components/mapTargetLabel.test.js)：
  三语完整标签，跳过自己和没有手牌的对手，沙漠、迷雾、海边和两块地之间的道路。
- `npm test`（203 个文件，3088 项）和 `npm run lint --workspace platform/web` 零警告通过。
- 浏览器（5173 开发服务器）三语读取 DOM 中的 `aria-label`：
  `/dev/catan/discard?mode=live&seat=0` 弃牌后读 18 个强盗落点。在 zh-CN 中把强盗放到「森林 11，可偷 玩家2」后，
  引擎自动从玩家2 偷到 1 张（玩家2 手牌 4→3），与标签一致。
  `/dev/catan/hud-setup-settlement?mode=live&seat=0` 读 35 个村庄位置，放置后读 3 个开局道路位置。

## 已知限制

- 只有一块陆地的海边角（例如「牧场 2」）或同一块地相邻的两段海边道路，读出来会相同，只能靠序号区分。
- 不读港口，也不提示该地块上有你自己的建筑。
- 城市位置、海边道路、沙漠强盗落点和多名可偷对手只在单元测试中覆盖，开发场景里没有现成局面。
- 平时浏览整张地图属于另一项任务（地图读屏浏览模式）。
