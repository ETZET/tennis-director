# 球员门诊 · 游戏流程 demo 接线（INTEG，第 2 波，2026-12-01）

任务见 [README.md](README.md)"第 2 波"和第 1 波交回来的四份清单（SIM、STAGES、UI、MAP）；纯层 [sim.md](sim.md)、几幕 [stages.md](stages.md)、病例 [cases.md](cases.md) / [cases-art.md](cases-art.md)。
`clubvista.html?gamereset=1` 打开就站在门诊楼 1F 的 `start`，能从第 1 天玩到第 3 天（以后照样一天天往下）。

## 玩家视角的一天

1. **8:00** 在正门里面醒来（新开一局也是第 1 天 8:00）。老教练戴尔站在理疗室小黑板边，第一次走近他说一句"拿不准就问*平板*"（规则只说一次）。
2. **9:00 开门**：叫号牌跳号，病人按今天的安排一位位从正门进来。没人在看 = 直接走进诊室站上体重秤（头上 "!"）；有人在看 = 坐候诊椅，按座位号坐（1–6 号，不叠人）。
3. **点他** = 一圈五个：对话 / 看 / 测 / 给 / 让他走（名字牌写他的名字）。
   - 对话：他原话一句（底部说话框）。回来的人第一句先提上回（"他们又开起会了"、"我来上*下一次*课"、"又是我，这回是*别的*毛病"）；给错了回来复诊的先递一张复诊纸（上回给的 ✗、他现在怎么了、退的支票、退的场）。
   - 看：他的正面全身像（looks.ts 的 `portraitFor`，复诊的带上 `worse` 的样子）。点他身上哪儿推近哪儿 = 查了一样"推近"。
   - 测：后院（他走出后门去发球；你也从后门出去，镜头拉到 11 米，点三脚架录一段）/ 体能室跑步机 / 穿线间查拍子 / 影像室 X 光（建了才出这一格）。他走过去、你走到机器跟前，那一幕自己开。测完他回诊室。
   - 给：手里拿着东西 = 递东西那一幕（拖到他身上）；空手 = 理疗床（冰敷 / 拍背）/ 上课（后院改动作）/ 说一句（"晚上别抱手机，*抱着拍子*睡"）/ 手术（手术室开了才有）/ 安静室（建了才有）。
   - 东西：器材库的 A / B / C 货架（那一幕里手伸进那一层拿）、冰柜（冰镇拍套）、墙上的打气筒（急的才用）；小厨房建了就在那儿点台子现做一样（冰镇柠檬水 / 现做闪电香蕉 / 现烤饼干）。
   - 平板在诊室桌上：把查到的一叠拖到屏上，老教练只说下一步（"去*后院*打几球"、"凑近点，*推近*看看"……），查够了只说"该你拿主意了"。
4. **完成**：画面中间弹一下 **"看完了"** + 支票 + 他当面一句（给对给错一样，第 0 条）。给错了的两天后拿复诊纸回来，带着更怪的样子。
5. **手术**：给 → 手术，他上二楼躺上手术台；你走楼梯上去，点外科医生（格洛丽亚，头上 "!"）→ ✓ ✗。没拍片 = 她说"*片子*呢？"，他回诊室；拍了片再来 = 手术那一幕。做完他在恢复床上躺一晚，第二天早上出院。
6. **急的**（隔天一位，下午）：被发球砸扁的纸片人躺在理疗室东边那张床上，顶上一条在掉的条。器材库墙上拿打气筒 → 点他 → 给（拖到他身上，"噗——"）→ 点他 → 理疗床（拍平，"鼓回来了"）。
7. **扩建**：空房间里的"待建"牌、楼梯口的牌子（二楼没盖时）→ 图纸那一幕：拖一张卡到亮着的那间、盖章 = 付钱 → 那间房换成施工的样子，第二天早上开张。1F 两间三选二（影像室 1500 / 小厨房 900 / 安静室 1100，建过的那种不再出），加盖二楼 2500，二楼那间建手术室 1500（价钱都从 `ROOM_DEFS` / `FLOOR2_PRICE` 来）。
8. **收盘**：17:30 还有人在等，老教练头上 "!"（要我接手吗？✓ ✗）。前台存支票（拖进"存"）。**从正门出去 = 回家睡觉**：黑幕 + "第 N 天"，醒来是第二天 8:00，在 `start`。
9. 第二天：施工的房开张；约好的人回来（保守治的过几天同一个毛病、给错了的两天后复诊、疗程的隔一天上下一次课、治好的有时带新毛病来）；昨天治好的人来道谢（大堂里 "!"，他一句、老教练补一句经验上小黑板）。

## 接了什么

| 清单 | 怎么接的 | 在哪 |
| --- | --- | --- |
| 开局在门诊 | `clubgame/main.ts`：没给 `?map=` 就 `map=clinic`（新开、读档都站在 `start`）；新开一局第 1 天拨到 8:00 | main.ts、clinic/index.ts 末尾 |
| 三张图 | 演出层的人按图挂在那张图的根上（`Pt.map`），跨图走：后门 ↔ 后院、楼梯口 ↔ 二楼（总监不在那张图上 = 直接到）；挡路只挡同一张图上的总监；互动点按图登记 | clinic/index.ts |
| 锚点 | 全部换成 `clinic:*` / `clinic2f:*` / `yard:*`（每次现查 `MapDef.spots`：rooms.ts 会把 `xray-*` 挪到影像室、加 `slot-*-use`） | 同上 |
| SIM 1 | `Advice.next` 删了，平板用 `a.step`（会说 `xray`、`zoom`） | clinic.ts、text.ts |
| SIM 2 | 复诊纸用 `v.back.cure`；`Visit.prev` 删了（`clinic.test.ts` 那一处改成 `v.back?.cure`） | clinic.ts、clinic.test.ts |
| SIM 3 | `TEST_NAME` 改成 `RoomTest`（加 X 光）；`ROOM` 换成 `roomOf(test)` | text.ts、index.ts |
| SIM 4 | 候诊椅按座位号坐（`seatOf`：进门的先后挑空着的最小号，走了空出来） | index.ts `sync` |
| SIM 5 / 7 | 来人照 `dayPlan` 由纯层 tick 放进门，演出只跟着 `arrive` / `queue` / `left` 摆人 | — |
| SIM 6 | 正门 `{ to: 'home' }` → `hooks.outer` → `vg.outer` → 门诊的 `goHome`：黑幕 → `CL.sleep(g)` → **马上 `host.day.total = 返回的时刻`** → `vista.enter('clinic', '')` | host-vista.ts、main.ts、index.ts |
| SIM 8 | 上课的字"好，我去后院上课"；`lesson` 走后院那一幕 | text.ts |
| SIM 9 | `return`（好感 `cast.nudge`）、`build` / `built` / `wake`（房间按 `rooms(g)` 摆）、`sleep`、`need`（外科医生 / 老教练一句）、`recover`（上恢复床）、`discharge`（早上出院） | index.ts 事件 |
| SIM 10 | 老存档 `init` 补字段（SIM 做了），演出读档时按 `rooms(g)`、`recovering` 摆回去 | index.ts 开局 |
| CASES 1 | 全身像 / 递东西那一幕用 `portraitFor(caseId, { worse, racket })`；`PortraitOpts` 加了 `clues` / `racket` / `expr` / `onZoom`（旧的 `look` 留着给旧调用） | stages.ts |
| CASES 2 | 推近任何一处 → `CL.probe(g, 'zoom')`（`portraitZoom` 加了 `onZoom` 回调）；平板的卡有"推近看到的" | portrait.ts、index.ts |
| CASES 3 | X 光 `xrayStage(deps, { ...xrayFor(id), who })`；手术 `surgeryFor(id)`（null = 打开什么也没有，不开那一幕，纯层照算）；上课 `lessonFor(id)`（没有歪法的给错了也照上一课：腕往下垂一点）；`treat` 先判 `isNeed` | index.ts |
| CASES 4 | 后院看他打球那一句用 `VIDEO_FACT`（`videoStage` 加了 `fact`）；跑步机 `FIT_FACT` | stages.ts、text.ts |
| CASES 5 | 货架那一幕按 `SHELF` 摆新的十样（A1–C2，C3 空着），那一层上摆着那样东西 | stages.ts |
| CASES 6 | 急的：打气筒 `CL.aid(g, 'pump')` → 理疗床 `CL.aid(g, 'bed')`；全身像 `URGENT_LOOK` | index.ts |
| CASES 7 / 8 | `TXT.back(why, …)`、`need`、`recover`、`discharge` 都接了 | index.ts |
| CASES 第 2 轮 | `text.ts` 补了 `TALK_LINE.smoke / circle`、`LOOK_FACT.stuck / nose-fuzz / battery`、`ZOOM_FACT.spin / ball`，删了用不到的旧键 | text.ts |
| STAGES 1 | 平板换成 `tabletStage`（诊室桌上的平板） | index.ts |
| STAGES 2–5 | X 光、手术（外科医生 ✓ 以后）、扩建（价钱从 SIM 来）、改动作（判对：歪的那个关节离标准 < 5 厘米、别的 < 8 厘米） | index.ts |
| STAGES 6 | 旧几幕（全身像 / 递东西、录像、跑步机、查拍子、穿线、货架）各加 `mountHand`；递东西拖的时候手捏着那样东西；货架换成三个 `rig.zone`（手握拳伸进那一层） | stages.ts |
| UI 1 / 2 | `given()` 和救下急的换成**一个** `kit2.cheer({ title: '看完了', amount, unit: 'clinic-cheque', line })`，不再另外 say；老教练接手、熟了送东西照旧 `host.done` | index.ts |
| UI 3 | 圆环一律通用 id（`talk / look / test / give / leave / camera / pulse / yes / no / rest`）；X 光、手术、上课、小厨房用 `registerRingGlyphs` 画单色图标（`cl-r-*`）；安静室借 `rest`；`integ2-ring.ts` 的别名表删了 | index.ts、integ2-ring.ts |
| UI 4 | 病人对象叫 `clinic:${who}`；`host-vista.ts` 的 `makePerson` 记上 `userData.castId / castDressed`（演员表扫场景时不再把他绑成随机客人、换一身衣服），门诊每 0.5 秒再记一次（演员表换天会清掉） | host-vista.ts、index.ts |
| UI 5 | `vista-game.mjs` 读 `.k2-say` 的改成 `.k2-talk` / `kit2.talking()`；`desk-vista.mjs` 的 `.stg-spot` 改用 `__portrait.spots()`（`clinic-vista.mjs` 是旧会所门诊的，`clinic-vista-ui.mjs` 就是改好的副本） | stier/tools/scen |
| MAP | `NAMES` / `SHORT` / `CAST_SCENE` 加了 clinic / clinic2f / yard（中英）；`attachRooms(v)` 在 mountVista 以后调一次（host-vista）；正门 = 回家；候诊椅不给闲人坐（`lifeClosed('clinic', 'sit')`）；三张图只互相连（别的分图的代码没删） | clubvista/text.ts、host-vista.ts |
| 镜头 | 进后院 `host.camera(11, 'clinic:yard')`，出来撤掉（平时 7 米） | index.ts `onMap` |

改到的别人的文件（小改，都是接线要的）：`clubsite/game/clinic.ts`（删 `Advice.next`、`Visit.prev` 和用不到的 import）、`clinic.test.ts`（一行）、`clubwalk/game/integ2-ring.ts`（删别名表）、
`clubgame/portrait.ts`（`portraitZoom` 加 `onZoom`）、`clubgame/clinic/stages.ts`（见上）；工具 `stier/tools/stplay.mjs`（截图最多等 20 秒，偶尔一帧出不来时不卡死整个脚本）。
`mount.ts` / `host.ts` 没改；MAP 的文件（map-clinic*、map-yard、rooms.ts、world.ts、clinic2-*）没改，只读 import 了 `CLINIC_SLOTS` / `CLINIC2F_SLOT`。

## 调试参数（`window.__clinic`）

| 钩子 | 做什么 |
| --- | --- |
| `__game.hour(h)` | 跳到今天的某个时刻（往后跳照样 tick） |
| `sleep()` | 跳天（同走出正门：收盘、睡觉、第二天 8:00 在 start 醒来） |
| `build(slot, kind?, now?)` | 直接建房（扣钱；`slot` 'a' / 'b' / 'c' / 'floor2'）；`now = true` 马上开张 |
| `openNow()` | 施工中的马上开张（纯层是第二天早上开张；三天的 demo 里第 3 天当天就要开刀） |
| `soon(who?)` | 约好回来的人提前到明天（纯层排 2–6 天以后；三天的 demo 里演完复诊、又犯了） |
| `cash(n)` | 给钱（记一笔"调试"；三天里攒不够 5500 的扩建） |
| `calm()` | 新人、急的不自己来（挑好病例一位一位 `spawn(who, case)`；约好的照来） |
| `spawn(who, case)` / `urgent(who)` / `hold(item)` / `treat(cure, ok?)` | 来一位、来一个急的、手里拿一样、直接给 |
| `where(name)` / `target(name)` / `at('<图>:<站位>')` / `spot(...)` | 人 / 互动点在屏幕上哪、世界坐标、锚点坐标 |
| `plan()` / `pts()` / `seats()` / `pending()` / `room(kind)` | 今天的安排、场景里的人、候诊椅、正在等测 / 上课 / 手术的、那种房建在哪个槽 |

URL：`?map=clinic2f` / `yard` 直接看那张图；`?hour=` 开局时刻（给了就不拨到 8:00）；`?settle=0` 不弹收盘发票；`?stagedemo=` 照旧。

## 场景脚本

`scen/demo-3days.mjs`（+ `_clinic.mjs` 共用手指、`_days23.mjs` 第 2、3 天）：

```
PORT=5407 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/demo-3days.mjs \
  ~/workspace/tennis-director-refs/clinic-demo/integ/demo "http://localhost:5407/clubvista.html?gamereset=1"
```

竖屏 390×844、2 倍像素、触屏：点按 = `touchscreen.tap`，拖 / 按住走 = CDP 的 `Input.dispatchTouchEvent`。**走路不传送**：按住地面走（按在总监身边、往目标那边偏，让开右下三键和点得到的东西）、走楼梯 / 后门 / 正门都是走过去。
调试钩子只用来：挑病例（`calm` + `spawn`）、跳时刻（`hour`、跳到约好的人进门那一刻）、`soon`、`openNow`、`cash`、钟走慢一点（`day.speed = 20`：脚本的手指比人慢）。

## 验收（2026-12-01，`scen/demo-3days.mjs` 一遍跑完）

- `pnpm typecheck`、`pnpm lint`、`pnpm check:deps`、`pnpm test`（718 个）全过。
- 场景脚本：**74 项 ok、0 FAIL，控制台 0 报错**（`report.json` 的 `errors: []`），63 张截图在 `~/workspace/tennis-director-refs/clinic-demo/integ/demo/`（不进仓库）。
- 看到的：开局在门诊楼 1F 的 `start`（8:00）；病人进门走进诊室、名字牌是他自己的名字；对话一句在底部说话框；全身像（冒烟、画圈、复诊时飘起来）；推近手；平板"带他去*后院*打几球"；
  冰柜拿冰镇拍套 → 递东西那一幕（手捏着拖到他身上）→ "看完了 + 支票 38 + 他一句"；给错的拍背也是"看完了"；纸片人：打气筒 → 打气 → 理疗床拍平 → "看完了 + 60"；
  待建牌 → 图纸 → 影像室（施工中的脚手架）；前台存支票（一叠一起拖）；正门出去 → 黑幕"第 2 天" → 8:00 醒在 start、发票卡；
  第 2 天：影像室开张；琼拿复诊纸回来（上回：倒着拍拍背 ✗ / 我转得飘起来了 / −30 / −20），全身像离地飘着；A 架第 3 层拿陀螺递给她；
  米姬（肘里卡了颗球）：推近手肘、去影像室拍 X 光（86 kV 对准手肘，片子上一颗球）、平板"该你拿主意了"、理疗床拍背（保守）；楼梯口的牌子加盖二楼；
  第 3 天：上楼建手术室（调试：马上开张）；米姬又来了 → 手术 → 外科医生"*片子*呢？"→ 回去拍片 → 再上楼 ✓ → 手术那一幕（一样取出来，心跳条剩 0.9）→ "看完了 + 420" → 恢复床；
  布丽安娜（上旋过量）送去后院：走出后门镜头拉到 11 米、点她 → 改动作那一幕（腕拖回标准，误差 0.3 厘米）→ "看完了"、疗程 1/2；第 4 天早上米姬出院。

### 每件事点几下（照 clinic-play.md 那张；点按、拖各算一下，按住走路不算）

| 一件 | 点了几下 | 怎么点的 |
| --- | --- | --- |
| 对话 | 2 | 点他、对话 |
| 看（+ 推近一处） | 2（+3 查的） | 点他、看（推近手、✕ 拉回、✕ 关） |
| 平板 | 3 | 平板、拖那一叠进屏、✕ |
| 冰柜拿冰镇拍套 | 1 | 冰柜 |
| 货架拿一样 | 2 | A 架、第 3 层 |
| 递东西（看完了 + 支票） | 3 | 点他、给、拖到他身上 |
| 理疗床（冰敷 / 拍背） | 4 | 点他、给、理疗床、拍背 |
| 带去拍 X 光 | 3 | 点他、测、X 光（他走过去、你走到控制台，那一幕自己开） |
| X 光那一幕 | 3 | 拧旋钮、推摇杆、红钮 |
| 送去手术 | 3 | 点他、给、手术（走楼梯上去不算） |
| 外科医生确认 | 2 | 外科医生、✓（没片子她说"片子呢？"） |
| 手术那一幕（一样东西） | 1 | 镊子按住夹、拉、拖进弯盘（一口气，算一下） |
| 送去后院上课 | 3 | 点他、给、上课（走出后门不算） |
| 改动作那一幕 | 3 | 点他、拖腕、✓ |
| 急的：拿打气筒 / 打气 / 拍平 | 1 / 3 / 2 | 打气筒；点他、给、拖；点他、理疗床 |
| 复诊纸 | 3 | 点他、对话、✕ |
| 建一间房 / 加盖二楼 | 3 | 待建牌（楼梯口的牌子）、拖卡、印章 |
| 存支票 | 2 | 前台、拖那一叠 |
| 回家睡觉 | 0 | 走出正门 |

每件 ≤ 4 下。一位病人从进门到看完：简单的（对话 + 看 + 冰柜 + 递）= 8 下 + 查的；复杂的要去房间、上楼的多 6–9 下。

## 已知问题 / 没做的（老实写）

**要地图 / 镜头配合的（MAP 清单）**
1. **正门在屏幕最下面、被右下三键压着**：站在 `start`（正门里面）时总监在屏幕最下沿（室内图镜头夹在画得到东西的矩形里），门外那一截台阶和出口的小箭头都在三键底下，手指只能按在三键左边往外走。建议：室内图镜头范围往南放出 2–3 米（门外台阶），或者正门出口挪进门洞里（z ≈ 25.5，现在 `ZS + 2`）。
2. **打气筒没有摆件**：演出层自己在器材库东墙（冰柜南边 2 米，门口里面）挂了一个 `itemMesh('pump')`（挂在冰柜北边时挨着 C 架，点打气筒会点成货架）。请 MAP 摆 `clinic-pump` + 锚点 `store-pump`，演出层改读锚点。
2b. **北墙边的东西被日钟压着**：站在器材库 A 架前时，室内图镜头夹在图的北沿，A 架在屏幕左上角、正好在日钟底下（点不着，只能按动作键）。货架那一层的按区我挪到了货架脚下（离地 0.35 米）。同样，站在正门里时门外在三键底下（第 1 条）。建议室内图镜头四边各放出 1–2 米。
2c. 货架那一幕的货架模型（`stage-shelf` / `clinic-shelf`）上还印着旧的九样（冰袋、瓶子、毛巾）：新的十样摆在每一层前面，后面的旧货还在。要 MAP / CASES 换货架上的货。
3. 门诊图按 `clubhouse` 选角（`CAST_SCENE`），管器材的、家属厅的人有了，但也会有路过的会所客人在走廊里走（候诊椅已经不让闲人坐）。要不要一个只有门诊人位的场景，等 MAP / 演员表定。
4. 外科医生借演员表的 `gloria`（员工，名字牌写"格洛丽亚"），没有手术服；理疗师、前台没有人（前台存支票时字从柜台那儿冒）。

**演出 / 几幕**
5. **换新手胶（`grip`）**走的是递东西那一幕（拖到他拍子上），不是穿线台那一幕：旧的穿线那一幕只会拧张力、换线卷（旧的四种给法已经没有了）。要"剥旧手胶、缠新的"得 STAGES 画一幕。
6. 小厨房现做的三样借货架上东西的模型（柠檬水 = 冰镇拍套、现做香蕉 = 闪电香蕉、现烤饼干 = 饼干）；小厨房、安静室没有自己的一幕（点台子出三样、他进安静室坐一会儿）。
7. 后院"看他打球"用的还是旧录像那一幕（取景框 + 红钮，背景是会所的录像角），只有底下那句换成了 `VIDEO_FACT`；他在后院场上不会真的挥拍打球。
8. 收盘发票：睡一觉时 core 收盘，`mount.ts` 的发票卡在醒来时弹出来（第 N 天 · 发票）。clinic.md 第 3 节说"收盘不弹满屏数字"——要不要关掉（`?settle=0` 能关）等 lead 定。
9. 存支票改成"一叠一起拖"（一张一张拖，支票多了一件事超过 4 下）；存支票还是 closeup 卡片，不是专门的一幕（第 8 节第 1 条）。
10. "第 N 天"、外科医生、小厨房等新字写在 `clinic/text.ts`（同门诊其他字，demo 先中文，没进 i18n）；新字可能不在点阵字子集里。
11. 治好的人第二天来道谢时站在大堂（候诊椅东边），来访的 "!" 照旧。
11b. 付钱以后那间房马上换成脚手架（rooms.ts 按房间矩形清挡路、摆新的），总监站在房里会被围住：图纸那一幕收了以后，总监在那间房里就请他站到门外（`openBuild` 末尾）。rooms.ts 要是以后自己处理"房里有人"，这几行可以删。
11c. 说话框一次一句、后一句会顶掉前一句：回来的人"上回……"那句和原话之间隔了 3.8 秒（复诊纸那位同样）。
11d. 病人躺手术台 / 恢复床用的是人像的 `lie`（躺椅那种半躺），外科医生借的员工没有手术服、也不动。

**纯层的节奏和三天的 demo**
12. 纯层：给错了两天后回来、保守治的 2–6 天后回来、建的房第二天早上开张、扩建一共 5500。三天的场景脚本要演完"第 2 天复诊、第 3 天开刀"，用了调试钩子 `soon()`（约好的人提前到明天）、`openNow()`（手术室当天开张）、`cash()`（给钱）。自然玩：第 1 天建影像室 + 加盖二楼（4000），第 2 天建手术室，第 3 天就能开刀；复诊最早第 3 天。
