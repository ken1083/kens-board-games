# 历史设计与实施计划

[文档导航](../README.md)

`specs/` 与 `plans/` 中的日期文件保留当时的设计决策、探索方案和实施步骤。它们不是当前开发指令；未勾选的历史步骤也不自动代表今天仍未实现。

- [设计记录](specs/)
- [实施记录](plans/)

2026-10-03 通用游戏 Timer：[设计](specs/2026-10-03-shared-game-timer-design.md) · [实施计划](plans/2026-10-03-shared-game-timer.md) · [实现与代码 review](reviews/2026-10-03-shared-game-timer-review.md)。已实现 Catan 首次接入、阶段预算、时间同步与加时；review 记录列出全部变更、验证证据和限制。

2026-10-07：[新 reviewer 独立复审](reviews/2026-10-07-shared-game-timer-fresh-review.md)。无 P0/P1/P2 功能缺陷；记录一项未实施的 P3 订阅优化，以及本轮独立测试和 live 验证范围。

2026-10-08：[修路共享主预算与终止订阅清理](reviews/2026-10-08-catan-shared-road-timer.md)。用户批准修路卡取消独立预算，金矿仍暂停共享余额；P3 已实施并由同一 reviewer 复核，当前规则以 Catan TIMER.md 为准。

当前行为以代码、[游戏开发指南](../game-development.md)、[UI/UX 规范](../ui-ux.md) 和各游戏文档为准。Battle Line 最新布局见 [RESPONSIVE_UI.md](../../games/battle-line/RESPONSIVE_UI.md)，不要重做旧计划里的 mockup。

新增历史记录保留日期；如需延续其中的待办，先核实现状，再将明确的剩余工作记录到当前任务或问题清单。不批量修改历史内容来伪造完成状态。
