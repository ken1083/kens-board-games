# 桌游概念调研：Auction + Overlapping Sets + Secondary Market

> 状态：早期概念 / 竞品机制检索  
> 检索日期：2026-08-20  
> 目标：记录核心游戏 idea、相似游戏、差异点、风险与可发展的设计路线。

---

## 1. 当前核心 Idea

### 一句话概念

一个以**拍卖、组合收集和玩家间二级市场**为核心的经济桌游。

玩家不断通过公开拍卖获得卡牌；每张卡牌可能同时属于一个或多个不同的组合（Group / Set / Collection），因此同一张牌对不同玩家具有不同的边际价值。玩家获得卡牌后，还可以把手中的卡牌出售、交换，甚至再次公开拍卖给其他玩家。

最终得分主要来自：

- 剩余现金；
- 玩家最终持有的完整 / 部分组合价值；
- 未来也可以加入稀有组合、组合 bonus、collection multiplier 等。

概念上的最终价值可以写成：

`Final Score = Cash + Portfolio / Collection Value + Bonuses`

---

## 2. 最关键的设计特征

这个游戏不应被定义成单纯的：

> Auction + Set Collection

因为这一组合已经存在大量成熟作品。

真正值得保留的核心应该是以下四个机制同时存在：

1. **Primary Market**
   - 新卡不断从牌库进入市场。
   - 玩家通过拍卖取得这些卡牌。

2. **Overlapping Sets**
   - 一张卡不只是属于一个固定 set。
   - 同一张卡可以参与多个不同组合。
   - 因此牌没有固定“正确价值”。

3. **Secondary Market**
   - 已经被玩家获得的牌仍然可以交易。
   - 玩家可以：
     - 卖牌；
     - 换牌；
     - cash + card 组合交易；
     - 发起二次拍卖。

4. **Portfolio Valuation**
   - 卡牌不是买下来后立即消耗。
   - 游戏结束时仍根据玩家最终持有的 collection / portfolio 计算价值。
   - 现金本身也保留最终价值。

这四项同时存在，才构成目前这个设计真正有辨识度的核心。

---

# 3. 为什么 Overlapping Sets 很重要

假设：

- A 卡属于 Group 1、Group 3
- B 卡属于 Group 1、Group 2
- C 卡属于 Group 2、Group 4
- D 卡属于 Group 1、Group 4
- E 卡属于 Group 3

则：

- Group 1 = A + B + D
- Group 2 = B + C
- Group 3 = A + E
- Group 4 = C + D

于是：

- B 是 Group 1 / Group 2 的 connector card。
- D 是 Group 1 / Group 4 的 connector card。
- A 是 Group 1 / Group 3 的 connector card。

同一张 D：

- 对没有相关牌的玩家可能只值 $3；
- 对差一张完成 Group 4 的玩家可能值 $10；
- 对差一张完成高价值 Group 1 的玩家可能值 $15。

于是游戏产生的关键问题不再是：

> “这张牌值多少钱？”

而是：

> “这张牌现在对谁值多少钱？”

这会自然制造：

- asymmetric valuation；
- bidding wars；
- holdout；
- speculation；
- blocking；
- resale；
- arbitrage；
- bluffing；
- coalition / negotiation tension。

这应该成为游戏最核心的 emergent gameplay。

---

# 4. Deep Search 结论

## 4.1 结论先说

截至 2026-08-20 的这轮检索中：

**没有找到一个已经发表、且在我能核实到的规则层面上同时完整满足以下全部条件的游戏：**

- 新资产主要通过拍卖进入游戏；
- 每张资产明确可以属于多个彼此重叠的不同 scoring groups；
- 玩家拿到资产后可以自由形成二级市场；
- 玩家可以把已有资产卖给 / 换给其他玩家，最好还能再拍卖；
- 游戏结束时保留现金；
- 游戏结束时仍按手中组合 / portfolio 价值一起计分。

但是：

**不能声称“世界上绝对不存在”。**

桌游数量极大，尤其存在：

- 小众自出版；
- Game Crafter / Gamefound / Kickstarter 原型；
- 日文同人桌游；
- 已绝版的 20 世纪经济游戏；
- 未被 BGG 完整录入或机制标签不完整的游戏。

因此更准确的表述应该是：

> “目前没有找到高度同构的已发表游戏；但若只拆成其中两到三个机制，已有多个非常接近的先例。”

---

# 5. 最重要的相似游戏

---

## 5.1 High-Bid / The Collector / Auction

- Designer：Larry Winters / Pearl Winters
- 首版：1963
- Publisher：3M
- 后续版本：
  - The Collector
  - Auction

### 为什么它非常重要

这是本次检索中最早、也最需要注意的近似项之一。

它已经包含：

- 拍卖收藏品；
- 收集完整 collection；
- 玩家可以出售物品；
- cash 是财富的一部分；
- completed sets 有资产价值。

一些版本的胜利条件直接以：

`completed sets + cash`

衡量玩家财富。

### 和当前 idea 相似

- Auction：高
- Set Collection：高
- Cash economy：高
- Buying / selling：中高
- Final wealth valuation：高

### 关键差异

High-Bid 的收藏品是预先划分好的 collection。

资料显示牌组由多个固定收藏组组成，例如不同 collection 有 3–6 张牌。

目前没有发现：

> 同一张 collectible 同时属于多个不同 collection。

因此它的卡牌价值网络主要是：

`Card -> one predefined collection`

而你的概念希望是：

`Card -> multiple possible collections`

### 设计意义

不能把：

> “拍卖收藏品，然后现金 + collection value 决定胜负”

当成创新点。

真正需要做出区别的是：

> overlapping set graph + dynamic resale market

### Sources

- BoardGameGeek: https://boardgamegeek.com/boardgame/218/high-bid
- Wikipedia: https://en.wikipedia.org/wiki/High-Bid
- BGG discussion on set structure: https://boardgamegeek.com/thread/1696927/high-bid-is-a-bad-game

---

## 5.2 Kuhhandel / You're Bluffing!

- Designer：Rüdiger Koltze
- 首版：1985
- Publisher：Ravensburger 等

### 核心结构

每回合玩家可以：

1. 翻出动物并进行拍卖；
2. 或对另一名拥有相同动物的玩家发起 Kuhhandel / horse trade。

目标是完成动物 quartet。

### 非常值得借鉴的地方

它已经把：

`Primary Auction + Player-Owned Asset Interaction`

结合起来。

也就是说：

市场里新出现的资产可以被拍卖；

而已经进入玩家手里的资产，仍然会继续产生玩家之间的经济互动。

### 和当前 idea 相似

- Primary auction：非常高
- Player-to-player transaction：高
- Set collection：高
- Public knowledge of holdings：高
- Dynamic card valuation：高

### 关键差异

每种动物是固定 quartet：

`Cow + Cow + Cow + Cow`

一张 Cow 没有其他 scoring identity。

所以：

- 没有 overlapping combinations；
- 没有 connector cards；
- 交易主要是争夺同一种 set；
- 钱本身通常不是最终主要分数资产。

### 设计意义

Kuhhandel 是“新牌拍卖 + 已有牌再发生交易博弈”的重要前例。

你的二级市场不能只做到：

> “玩家可以交易牌。”

需要让交易产生的原因更加结构化：

> 一张牌可能同时卡住多个玩家的不同组合。

### Sources

- BGG: https://boardgamegeek.com/boardgame/1117/youre-bluffing
- Game rules mirror: https://www.gamecabinet.com/rules/Kuhhandel.html
- BGG / Kuhhandel Master: https://boardgamegeek.com/boardgame/56786/kuhhandel-master

---

## 5.3 Hafid's Grand Bazaar

- Designer：Mike Richie
- 2017

### 这是目前机制上最需要认真研究的现代近似项之一

玩家：

- 通过 bidding 争夺 caravan / goods；
- 获得不同商品牌；
- 可以进行玩家交易；
- 再把商品组合卖给不同 buyers；
- 最终以 money / wealth 决定胜负。

商品牌同时有：

- specific good；
- category / type。

不同 buyer 要求不同形式的 combination，例如：

- 多张相同商品；
- 每个 type 各一张；
- 同一 type 中不同商品的完整 collection。

因此某张商品事实上可以用于不同 scoring / selling recipes。

### 为什么危险

它已经接近：

> Auction + Trading + Multi-attribute cards + Different combinations

所以如果你的游戏只是：

“每张牌有两个标签，拍卖后大家交易，凑套换钱”

那会和 Hafid's Grand Bazaar 非常接近。

### 关键差异

Hafid's 仍然主要是：

`collect goods -> fulfill buyer recipe -> sell`

也就是组合往往被**兑现 / 消耗**。

你的设计可以明确走另一条路线：

`acquire -> trade / speculate -> continue holding -> final portfolio valuation`

并且让组合本身形成一个显式的 overlapping graph，而不是只是：

- same type
- different type
- same item

这种通用 collection rule。

### 最重要的差异化方向

你的组合可以是**具体 named relationships**。

例如：

- Samurai + Katana + Kyoto = Edo
- Samurai + Katana = Warrior
- Samurai + Ninja + Shogun = Japanese Figures

而不是：

- 3 个 Food
- 5 个不同 Livestock

这样 overlapping relationship 会更强。

### Sources

- BGG: https://boardgamegeek.com/boardgame/227254/hafids-grand-bazaar
- GeekDad rules overview: https://geekdad.com/2017/11/trade-your-way-to-wealth-and-fame-in-hafids-grand-bazaar/
- ICv2 review / detailed combinations: https://icv2.com/print/article/38808
- Review: https://islaythedragon.com/featured/review-hafids-grand-bazaar/

---

## 5.4 Stamp Collection Cats

- 2020
- Japanese indie title

BGG 明确把它标成：

- Auction / Bidding
- Negotiation
- Set Collection

其简介也明确涉及：

> trade cat stamps with others while building collections.

### 相似处

机制标签组合本身已经非常接近：

`Auction + Negotiation + Set Collection`

### 目前没有确认的部分

这轮公开检索没有找到足够完整的规则文本来证明：

- 一张 stamp 是否可以属于多个 scoring set；
- 是否存在公开的玩家二次拍卖；
- cash 是否和最终 collection 同时计分。

因此暂时把它列为：

**需要继续关注，但目前不能判定为高度同构。**

### Sources

- BGG: https://boardgamegeek.com/boardgame/330237/stamp-collection-cats

---

## 5.5 Millennium Blades

- Designer：D. Brad Talton Jr.
- Publisher：Level 99 Games
- 2016

### 为什么值得研究

这是一个模拟 collectible card game 市场的桌游。

它允许：

- 买卡；
- 卖到 aftermarket；
- 从 aftermarket 买；
- 玩家之间直接 trade；
- 构筑 collection；
- collection 根据共同属性计分。

卡牌具有多个属性，例如：

- element；
- type；
- star rating。

因此同一张卡可以有多个潜在 collection 用途。

### 和当前 idea 的相似处

- Secondary market：非常高
- Player trade：非常高
- Multi-attribute cards：非常高
- Dynamic valuation：非常高
- Collection building：非常高

### 关键差异

它不是一个以 auction 为核心的游戏。

主要获得卡牌的方式类似：

- booster purchase；
- store；
- aftermarket；
- trade。

而且游戏还有：

- deckbuilding；
- tournament。

所以总体体验完全不同。

### 设计意义

如果未来强调：

> “玩家之间形成一个真正的卡牌经济 / resale economy”

那么 Millennium Blades 是必须研究的竞品。

### Sources

- Official Level 99 page: https://www.level99games.com/products/millennium-blades
- BGG: https://boardgamegeek.com/boardgame/151347/millennium-blades

---

## 5.6 Chinatown / Waterfall Park

### 相似处

核心体验是：

- 玩家各自拥有别人需要的资产；
- 自由谈判；
- cash + assets 可以混合交易；
- 资产对不同玩家拥有完全不同的边际价值。

这其实和你的游戏想要制造的经济心理非常接近。

### 关键差异

它没有以 auction 作为新资产主要分配机制。

而它的 collection / business completion 更依赖：

- board position；
- adjacency；
- matching business tiles。

### 值得借鉴

它最值得研究的不是 set collection，而是：

> 如何设计一个让玩家“不得不交易”的系统。

### Sources

- BGG: https://boardgamegeek.com/boardgame/47/chinatown

---

# 6. 其他检索到的相关作品

以下游戏在 BGG 或公开资料中同时带有 Auction、Trading、Set Collection 等标签，但目前没有证据显示它们与核心结构高度同构：

- Black Market Auction House
- The Antique Auction Game
- Auction Junktion
- The Art of Bidding
- Auction Lords
- Coin Quest
- Money!
- Q.E.
- Modern Art / Modern Art Card Game
- Medici
- Ra
- Age of Change: Market Street

其中要特别注意：

### Black Market Auction House

有：

- bidding；
- bluffing；
- bargaining；
- buying / selling。

但公开规则描述显示胜负核心是 coins，暂未发现复杂 overlapping collection structure。

BGG:
https://boardgamegeek.com/boardgame/378335/black-market-auction-house

---

### The Antique Auction Game

玩家是 antique dealer：

- 按 client list 寻找特定物品；
- 通过 auction 买；
- 希望低于 client 愿意支付的价格买入。

更像：

`Auction + hidden/private valuation`

而不是 overlapping set portfolio。

BGG:
https://boardgamegeek.com/boardgame/16318/the-antique-auction-game

---

### Age of Change: Market Street

2025 的新游戏。

公开简介显示：

- auction；
- set collection；
- contracts；
- collecting goods；
- fulfill customer orders。

目前资料太少，暂时不能判断是否存在真正玩家间 secondary market。

BGG:
https://boardgamegeek.com/boardgame/450682/age-of-change-market-street

---

# 7. 当前 Novelty 判断

可以把游戏的潜在创新点拆成：

| Feature | 已有游戏中是否常见 | Novelty |
|---|---:|---:|
| Auction | 极常见 | 低 |
| Set Collection | 极常见 | 低 |
| Cash + sets valuation | 已存在 | 低 |
| Player trading | 常见 | 低 |
| Auction + trading | 已存在 | 低 |
| Auction + set collection | 大量存在 | 低 |
| Auction + trading + set collection | 已存在 | 中低 |
| Multi-attribute / multi-purpose cards | 已存在 | 中低 |
| Explicit overlapping named sets | 相对少 | 中高 |
| Secondary auction of player-owned cards | 相对少 | 中高 |
| Overlapping sets driving secondary market prices | 本轮未找到明确同构 | 高 |
| Cash + final overlapping portfolio valuation | 本轮未找到明确同构 | 高 |

所以最好的 positioning 不是：

> “一个创新的拍卖 set collection 游戏”

而应该是：

> **一个以重叠组合网络制造私人估值差异，并由玩家二级市场不断重新定价资产的拍卖游戏。**

---

# 8. 推荐的发展路线

## Route A：Pure Economic / Collection Market

这是目前最推荐的路线。

核心只保留：

- cards；
- money；
- auction；
- collections；
- trade；
- secondary auction。

不要一开始加入：

- 特殊技能；
- player powers；
- event cards；
- attack；
- resource conversion；
- board movement。

### 游戏循环

1. Reveal assets
2. Primary Auction
3. 玩家获得资产
4. Trading / Secondary Market
5. 下一批资产
6. End game portfolio valuation

优点：

- 机制辨识度最高；
- 容易 prototype；
- 玩家互动强；
- emergent strategy 多。

---

# 9. Route B：Art / Antique Collector Theme

非常自然。

卡牌可以是：

- Painting
- Sculpture
- Artifact
- Manuscript
- Jewelry
- Historical Object

同一个 object 可以属于：

- Artist collection；
- Era collection；
- Country collection；
- Theme collection；
- Museum exhibition；
- Named historical collection。

例如：

`Monet Water Lilies`

可能属于：

- Monet Collection
- Impressionism
- French Art
- Nature Series

这和 overlapping set 机制天然一致。

问题：

High-Bid、Masterpiece 等已有大量 antique / art auction theme。

所以机制可以新，但 theme 会显得传统。

---

# 10. Route C：Historical Connections

这是比较有特色的一条路线。

每张牌代表：

- Character
- Place
- Object
- Event

组合通过历史关系产生。

例如：

**Samurai**
- Japan
- Warrior
- Edo
- Character

**Katana**
- Japan
- Weapon
- Edo
- Object

**Kyoto**
- Japan
- City
- Edo
- Place

组合：

- Samurai + Katana = Warrior Set
- Samurai + Kyoto + Katana = Edo Set
- Samurai + Ninja + Shogun = Japanese Characters

这种设计的优势是：

> overlap 不再像数学标签，而像“发现关系”。

---

# 11. Route D：Patent / Technology / Company Network

玩家收集：

- Inventor
- Technology
- Company
- Product
- Patent

例如：

`Transistor`

可以进入：

- Computing
- Bell Labs
- Semiconductor
- Electronics Revolution

玩家会争夺 connector assets。

很适合偏经济 / strategy 的 presentation。

---

# 12. Route E：Criminal / Black Market Network

卡牌：

- Person
- Artifact
- Location
- Job
- Vehicle
- Information

例如：

- Thief
- Museum
- Painting
- Fake Passport

可以形成：

- Heist
- Smuggling Ring
- Art Crime
- Forgery Network

二级交易也和主题高度匹配。

---

# 13. 组合系统最好避免的做法

## 不建议只是颜色 / 数字

例如：

- three red cards；
- four cards same number；
- five different colors。

这种虽然简单，但会非常像普通 set collection / rummy。

---

## 更推荐 Named Set Graph

例如总共有：

- 36 cards
- 15 groups

每张牌属于：

- 1–3 groups

平均：

`~1.8 groups / card`

例如：

| Card | Group A | Group B | Group C |
|---|---|---|---|
| A | ✓ | | ✓ |
| B | ✓ | ✓ | |
| C | | ✓ | ✓ |
| D | ✓ | | |
| E | | ✓ | |

整个牌池实际上形成一个：

> hypergraph

Group 是 hyperedge，Card 是 node。

这可能成为游戏平衡最核心的数据结构。

---

# 14. 组合价值设计

最简单模型：

- 2-card set：5
- 3-card set：10
- 4-card set：18
- 5-card set：30

但建议加入 scarcity / overlap。

例如：

### Group Alpha

需要：

A + B + C

Value = 12

### Group Beta

需要：

C + D

Value = 8

### Group Gamma

需要：

C + E + F + G

Value = 22

C 同时是三个组合的 connector。

这样 C 即使没有 printed value，也可能成为市场最贵的资产。

---

# 15. 一个重要规则问题：牌能不能同时算进多个完成组合？

这是未来必须尽早决定的。

## Model 1：Reusable

同一张牌可以同时为多个 set 计分。

例如 C 同时完成：

- Alpha
- Beta
- Gamma

优点：

- overlap 非常重要；
- connector card 极有价值；
- combo 爆发感强。

风险：

- runaway leader；
- 某些 card 会变成明显必抢；
- 分数可能指数膨胀。

---

## Model 2：Exclusive Assignment

终局时每张牌只能分配给一个 scoring set。

玩家必须优化：

> 这张 C 应该放 Alpha，还是 Beta？

优点：

- puzzle 更深；
- 减少 connector card 过强。

缺点：

- 二级市场即时价值不那么明显；
- endgame calculation 更复杂。

---

## Model 3：Primary + Secondary Bonus

一张牌只能完整计入一个 group，

但如果同时满足其他 relation，可以拿小 bonus。

这是目前较推荐的折中方案。

---

# 16. Secondary Market 可以怎样实现

## Option A：Free Negotiation

任何时候：

- trade；
- cash；
- cards；
- mixed deals。

优点：

最自由。

问题：

极易拖时间。

---

## Option B：Trading Window

例如：

每 3 次 primary auction 后：

> Market Phase

持续一轮。

这是目前推荐方案。

---

## Option C：Player Listing

玩家可以把牌放进：

> For Sale Market

标价。

其他玩家可以买。

像真正 secondary market。

---

## Option D：Secondary Auction

玩家在 Market Phase：

选择一张自己拥有的牌公开 auction。

卖家获得最终 bid。

这非常符合核心 identity。

---

## Option E：Buy Order

玩家公开：

> “我愿意 $8 买任何 Group-X card。”

其他玩家可以成交。

会产生更像真实市场的感觉。

---

# 17. Primary Auction 推荐尝试

第一版 prototype 建议只测一种：

### English Auction

- reveal one card / lot；
- ascending bids；
- highest bidder wins；
- money paid to bank。

这是最容易判断系统是否本身好玩的版本。

后面可以测试：

- once-around auction；
- sealed bid；
- Dutch auction；
- simultaneous auction；
- seller chooses；
- Ra-style lot auction。

不要一开始混太多 auction mechanism。

---

# 18. 钱应该怎么处理

如果：

`Final Score = Cash + Collection Value`

那么每一次 bid 都会有很漂亮的 opportunity cost：

如果一张牌：

- 预计让 portfolio 增值 12；
- 但你花 11 买；

实际净增值只有约 1。

但如果它阻止另一玩家完成 25 分 group：

它的 strategic value 又远高于 printed value。

这正是游戏可以产生深度的地方。

---

# 19. 最大设计风险

## 19.1 Kingmaking

玩家 A 已经不能赢。

但他手里有 B / C 都需要的一张牌。

他可以决定卖给谁。

可能直接决定胜负。

需要测试：

- forced auction；
- anonymous market；
- trade restrictions；
- endgame trade cutoff。

---

## 19.2 Negotiation Drag

如果任何时候都能交易：

四人局可能变成：

> 每拿一张牌都讨论五分钟。

建议：

- market phase；
- trade tokens；
- limited listings；
- timer。

---

## 19.3 Connector Card Dominance

某牌属于 4 个高价值 group。

可能导致：

> 看到它就无脑抢。

要控制：

- degree；
- rarity；
- group value；
- alternate cards；
- substitutes。

---

## 19.4 Rich-get-richer

如果完成 set 会直接产生更多 cash：

> 有钱 -> 赢更多 auction -> 完成更多 set -> 更有钱

容易 snowball。

因此初版更建议：

- set 不在游戏中即时 payout；
- 只在终局 valuation。

---

## 19.5 Hidden Information vs Open Information

如果所有持牌公开：

- valuation game 更 strategic；
- auction 更 calculable；
- blocking 更明显。

如果隐藏：

- bluffing 更强；
- negotiation 更不确定。

目前推荐：

> **已拥有的 cards 完全公开，cash 隐藏或半公开。**

因为你希望玩家能判断：

> “这张牌对 Ken 非常值钱。”

---

# 20. 第一版 Prototype 建议

不要先做 100 张。

建议：

### Players

3–4

### Cards

30–36

### Groups

12–16

### Card Membership

每张牌平均：

1.5–2.2 个 group

### Starting Cash

例如：

$30

### Game Length

约：

20–30 auctions

### Trading

每 3 个 primary auctions：

1 次 Market Phase

### End Score

`Cash + Completed Group Value`

第一版先不加：

- card abilities；
- events；
- player powers；
- loans；
- interest；
- hidden objectives。

---

# 21. Prototype 最先要测试的问题

不要先测试“主题好不好”。

先测试：

1. 玩家会不会自然地产生不同估值？
2. 玩家有没有真的想交易？
3. 玩家愿不愿意卖掉自己已经买到的牌？
4. 二级市场价格会不会明显不同于 primary auction price？
5. connector card 是否产生有趣 bidding war？
6. 玩家能不能推断谁最需要哪张牌？
7. 钱 + collection value 是否形成合理 opportunity cost？
8. 有没有明显 kingmaking？
9. 有没有玩家因为前期组合方向错误而彻底出局？
10. endgame scoring 是否太复杂？

如果这十项成立，游戏核心就已经有潜力。

---

# 22. 推荐的 Concept Statement

> A competitive auction and trading game in which every card belongs to a network of overlapping collections. Players acquire assets through a primary auction, then buy, sell, trade, and re-auction those assets as their value changes depending on who needs them. At the end of the game, both remaining cash and the value of each player's completed portfolio determine the winner.

中文版：

> 一个围绕拍卖与玩家交易展开的经济型卡牌游戏。每张卡牌同时连接一个或多个不同收藏组合，因此其价值并非固定，而会随着其他玩家的持牌情况不断变化。玩家先在一级市场竞拍新资产，再通过交易、出售和二次拍卖重新配置自己的收藏。游戏结束时，以剩余现金与最终收藏组合的总价值决定胜负。

---

# 23. 当前定位建议

暂定核心标签：

- Auction / Bidding
- Negotiation
- Trading
- Set Collection
- Closed Economy
- Market
- Variable Player Valuation

更准确的设计关键词：

- **Overlapping Set Collection**
- **Secondary Market**
- **Dynamic Valuation**
- **Connector Cards**
- **Portfolio Optimization**

---

# 24. 当前竞品优先研究顺序

如果只打算实际学 5 个：

1. **Hafid's Grand Bazaar**
   - 看 multi-attribute goods + bidding + negotiation。

2. **Kuhhandel / You're Bluffing!**
   - 看 primary auction 后的 player-owned card conflict。

3. **High-Bid / The Collector**
   - 看最经典的 collector auction + wealth valuation。

4. **Chinatown / Waterfall Park**
   - 看如何让资产对不同玩家产生巨大不同价值并迫使交易。

5. **Millennium Blades**
   - 看真正的 card aftermarket 和 collection economy。

另外可以玩：

- Ra
- Medici
- Modern Art
- For Sale
- High Society
- Q.E.

用来研究不同 auction format。

---

# 25. 最终结论

目前这个游戏**值得继续设计**。

但其核心不能被描述为：

> “拍卖卡牌，凑组合，最后现金 + 组合算分。”

因为 High-Bid 等游戏早已覆盖了相当一部分。

更有潜力、且本次 deep search 尚未发现明显同构成熟作品的结构是：

> **Primary auction + explicit overlapping-set graph + player-driven secondary market + final portfolio valuation**

尤其应该强化：

> **同一张 card 同时是不同玩家、不同组合的关键节点。**

如果最终 playtest 能做到：

> 玩家看到一张牌后，不是在问“这张牌值几分”，而是在观察桌面并想“谁最需要它、我能不能先买下来再卖给他、如果不给他会发生什么？”

那么这个游戏会拥有非常清晰的 identity。

---

# 26. Research Confidence / 限制

这次检索覆盖了：

- BoardGameGeek 游戏页与机制标签；
- BGG discussions / GeekLists；
- 官方 publisher pages；
- 可获取的规则说明 / review；
- 多组关键词搜索：
  - auction + set collection + trading
  - auction + negotiation + set collection
  - secondary market + cards
  - overlapping sets
  - multiple-set cards
  - cash + collection valuation
  - player-owned card auction / resale

但没有办法数学意义上证明“从未有人设计过”。

因此后续如果要：

- 商业发行；
- Kickstarter；
- pitch publisher；
- 宣传“unique / first ever”；

应该再次进行：

1. BGG Advanced Search；
2. Board Game Design forums；
3. Tabletop Game Designers Association / publisher catalog；
4. Kickstarter / Gamefound archive；
5. Japanese Game Market catalogue；
6. The Game Crafter；
7. 专利 / 商标层面独立检查（如果涉及商业法律主张）。

在没有进一步检索前，宣传语应该使用：

> “A distinctive combination of…”

而不要使用：

> “The first board game ever to…”

