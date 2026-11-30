# 设计文档

2026-11-08 起以 3D 像素场景为准（ADR 0027、0029）。这里是现在有效的文档。
2.5D 时期的主线（16 周修复、星级、赛事、结局）和派工（拖人上岗，原准则 5）2026-11-09 作废、2026-11-12 文档整个删除；2026-11-12 起模拟、内容、界面、游戏 app 整套归档在 [`docs/archive/2.5d-game/`](../archive/2.5d-game/README.md)，现在只有 3D 场景。游戏流程重新设计中（game-design.md「游戏流程：重新设计中」、backlog.md 的 M-0），不要照着旧设计补东西。

## 先读这四份

| 文件 | 内容 |
| --- | --- |
| [game-design.md](game-design.md) | 玩法设计 v1.0：玩法准则（五条）、总监在 3D 俱乐部里走着干活的循环、游戏流程：重新设计中（还站得住的、开放问题）、每个场景里发生什么、人、模拟里已经有的（每日结算、卡、场地可用度）、场景的活怎么对上模拟 |
| [architecture.md](architecture.md) | 技术架构 v1.0：分层和目录、模拟核心、内容、游戏 app、3D 像素画法、`clubsite/` 共用模块、场景的文件约定、pixel-scene 流程、性能、单文件交付、接回游戏的开放设计 |
| [testing.md](testing.md) | 测试 v1.0：测试分层、CI 和分层规则、单元测试、确定性、机器人和平衡、场景的数字验收和逐帧检查、试玩评审、接回游戏时要补的测试 |
| [backlog.md](backlog.md) | 待办：M-0 重新设计游戏流程、待用户拍板、M-A 场景美术做全（场景状态表、剩下的、缺的地方、欠账）、M-B 重写模拟和接回游戏、M-C 以后 |

另有 [people.md](people.md)：人物 v1（2026-11-13，ADR 0030）——三层人、演员表怎么叠在场景演出上、人的数据和外观、名册和当面互动的六个动作、人物表和关系网、分期；从 2.5D 的人物模拟净化而来。

## 研究

| 文件 | 内容 |
| --- | --- |
| [research-kairosoft.md](research-kairosoft.md) | 开罗游戏怎么推进（等级主轴、五种钥匙、日历节拍、赛事阶梯、软结局）；2.5D 时期写的，重新设计游戏流程时可以参考 |
| [research-sneaky-sasquatch.md](research-sneaky-sasquatch.md) | 《捣蛋大脚怪》玩法细则：基本盘、伪装和被抓、钱、四章主线、二十来份职业（门槛、操作、工资、升职）、生意、小游戏和收集、职业的共同模板、对网球总监的启发（2026-11-25） |
| [research-sneaky-sasquatch-shortlist.md](research-sneaky-sasquatch-shortlist.md) | 大脚怪玩法逐条审查（迁 / 改 / 不）和迁到俱乐部的 shortlist：S 档 9 条、A 档 9 条、B 档 12 条，要避开的毛病，对 M-0 开放问题的回答，建议先试的三样（2026-11-25） |

## 别处的文档

- `docs/adr/`：架构决策（0027 画面换成 3D 像素，0029 直接操控总监；主线和派工的 0011–0017、0020、0021、0028 已删除）。
- `docs/lab/2026-11-07-3d-pixel/`：3D 像素的实验记录（按日期的历史，不再改写）：`lessons.md`（配方和教训）、`material-spec.md`（材质规范）、`boundary.md`（地图边的山）、`clubmap-layout.md` 和每个场景的 `<场景>.md`（构图、站位、玩法计划、要商量的）、`tools/`（量图和截图工具）。
- `.claude/skills/pixel-scene/`：做一个新场景的流程。
- `docs/archive/2.5d-game/docs/`：归档的内容指南、人物设计、人物模拟、经营游戏主线研究（只作参考）。
- `docs/art/README.md`：还是 2.5D 时期的美术说明，待按 3D 重写（见 backlog）；3D 的画风和素材做法先看上面的 lab 文档和 `apps/sandbox/src/desert3d-v2/ASSETS.md`。
