# 球员门诊 · 游戏流程 demo（2026-12-01 起）

设计：[docs/design/clinic.md](../../design/clinic.md)（尤其第 3、4、6.2、7、8、11 节和最后的"游戏流程 demo 的范围"）、[ADR 0031](../../adr/0031-clinic-core-loop.md)。
现在的门诊（起点）：[clinic-play.md](../2026-11-26-stier/clinic-play.md)、[clinic-space.md](../2026-11-26-stier/clinic-space.md)、[integ4.md](../2026-11-26-stier/integ4.md)（专门的一幕、近景人像）、[review-2.md](../2026-11-26-stier/review-2.md)（第 0 条）、[review-3.md](../2026-11-26-stier/review-3.md)。
分支 `feat/clinic-demo`（lead 在 worktree `bridge-cse_015fpBNPVZY8CHzHQrnoPNGF`）；代理各自的 worktree，**不提交**，做完报给 lead，lead 合。

## 目标

`clubvista.html?gamereset=1` 打开就站在**新的门诊楼 1F** 里，能从第 1 天玩到第 3 天：叫号 → 一天 4–6 位（简单的、复杂的都有）→ 收盘存支票 → 从正门出去 = 回家睡觉 → 第二天；
保守治疗的人过几天回来、治好的人带新毛病来；走进空房间点"待建"牌 → 图纸那一幕 → 付钱 → 第二天影像室（X 光）开张；加盖二楼 → 手术室；后院球场看他打球、改技术动作。

**病例内容（假医学，不用真实医学常识，搞怪、自洽）还在等用户定**（clinic.md 第 4.5 节）。第 1 波所有代理都**不写病的内容**：病例表做成数据驱动，查法 / 治法 / 一幕都能接任何病例；占位病例用现在的 16 个也行，但不要为它们画新东西。

## 第 1 波（并行，文件不重叠）

| 代理 | 做什么 | 只改这些 |
| --- | --- | --- |
| **MAP** | 门诊楼 1F（新图 `clinic`）、二楼（`clinic2f`，没盖时楼梯口封着）、后院球场（`yard`）；空房间的"空 / 建好"两套摆件能在运行时切换；按 pixel-scene 的规矩画、7 米镜头下不空、房间一眼读得出（clinic.md 第 7、8 节第 3 条） | `clubvista/map-clinic*.ts`、`map-yard.ts`、`clubvista/assets/clinic2-*`（新资产）、`clubvista/maps.ts`（登记）、`clubvista/rooms.ts`（新：房间切换） |
| **SIM** | 纯层：一天的流程（4–6 位，简单 / 复杂的权重，复杂的要去更多房间）、回来的人（保守治疗 N 天后同一个毛病回来；治好的过些天带新毛病来；记得总监）、楼（房间槽 → 建了什么、二楼盖没盖、施工第二天开张、价钱）、查法 / 治法加 `xray`、`lesson`（改动作）、`surgery`，病例表数据驱动；单测守 clinic.md 第 4.2 节的谜题规矩 | `clubsite/game/clinic*.ts`、新文件 `clubsite/game/clinic-day.ts`、`clinic-build.ts`、`clinic-return.ts` 和它们的 `*.test.ts` |
| **STAGES** | 新的几幕（用 `host.stage`，见 integ4.md）：**X 光**（拧电压、摇杆对准、按红钮；照过头他喊疼；片子拿到手）、**手术小 demo**（手拿镊子 / 钳子做一个动作，头上一条心跳条，做歪了条往下掉）、**扩建图纸**（桌上摊开的图纸，几张房间卡拖一张上去，付钱）、**改技术动作**（慢放里拖他的关节点到对的位置）、**平板做成真正的一幕**（桌面、平板、手在屏上拖）。每一幕都有**总监的手**。看到的东西从参数来（病例给什么就画什么），先用占位图形 | 新文件 `clubgame/clinic/stage-xray.ts`、`stage-surgery.ts`、`stage-build.ts`、`stage-lesson.ts`、`stage-tablet.ts`、`clubgame/clinic/hands.ts`（手的画法，共用） |
| **UI** | clinic.md 第 8 节里和地图、新一幕无关的几条：圆环（细线串起一样大的单色图标、名字牌、让开病人本人）、全身像去掉放大镜点（点到哪推近到哪）、切进一幕时藏掉地图上的日钟 / 屏外箭头、完成时画面中间弹一下（他好了 + 支票图标 + 数）、说话框（底部深色框、左上写人名、一次一句，地图上同时飘的字签 ≤ 1） | `clubsite/hud/`（圆环、完成、说话框）、`clubgame/portrait.ts`、`clubwalk/game/integ2-ring.ts`；要动 `clubgame/clinic/index.ts` 的地方**写成清单报给 lead**，不直接改 |

## 第 2 波

- **CASES**：用户定了病例以后，把病例写进 SIM 的表、画全身像上的样子 / 片子上的东西 / 货架上的新东西。
- **INTEG**：`clubgame/clinic/index.ts` 和 `host-vista.ts` 接线：游戏从 `clinic` 图开局；锚点从 `lobby:*` 换到 `clinic:*`；接 SIM 的一天 / 回来 / 楼、STAGES 的几幕、UI 的清单；正门出口 = 回家睡觉；楼梯口按二楼盖没盖开关。
- 每条两轮独立的可玩性评判（`docs/lab/2026-11-26-stier/judge.md` 的写法，九项打分），lead 复验后合。

## 锚点（MAP 按这个名字放 `MapDef.spots`，别的代理按名字用）

`clinic`（1F）：`door-front`（正门，出 = 回家）· `start`（开局总监站的地方）· `desk`（前台，存支票）· `call-board`（叫号牌）· `wait-1`…`wait-6`（候诊椅）·
`exam-stand`（诊室里病人站的地方）· `exam-tablet`（平板）· `exam-bed` · `treadmill` · `treadmill-stand` · `physio-bed-1` · `physio-bed-2` · `blackboard` · `physio-cart` ·
`stringer` · `stringer-stand` · `store-window` · `store-manual` · `store-shelf-a` / `-b` / `-c` · `store-fridge` · `store-pump`（器材库东墙的打气筒前，MAP-3 加；摆件 `clinic2-pump` 在锚点东边 0.9 米）·
`slot-a` / `slot-b`（两间空房间的中心）· `slot-a-sign` / `slot-b-sign`（"待建"牌）· `xray-machine` · `xray-bed` · `xray-panel`（建了影像室以后才有东西）·
`stairs`（楼梯口）· `door-back`（后门 → 后院）。
`clinic2f`：`stairs-top` · `surgery-table` · `surgery-surgeon` · `surgery-lamp` · `recover-bed` · `slot-c` / `slot-c-sign`（二楼的空房间）。
`yard`：`door-back` · `court` · `serve-spot`（他发球 / 挥拍）· `tripod`（摄像机）· `coach-spot`（总监站着看）· `bench`。

房间切换（MAP 提供，INTEG 调）：`clubvista/rooms.ts` 导出 `setRoom(map: string, slot: 'a' | 'b' | 'c', kind: 'empty' | 'building' | 'xray' | 'kitchen' | 'quiet' | 'surgery')`（2026-12-01 加小厨房、安静室：1F 三选二；建好的房各有一个病人用的位置 `slot-a-use` / `slot-b-use` / `slot-c-use`），
运行时换掉那间房的摆件（建好的门牌也跟着换）；`setFloor2(open: boolean)` 开关楼梯口。

## 纯层的命令和事件（SIM 定，写进 `clinic.ts` 头上的注释；INTEG 照着接）

在现有的 `probe / enter / advise / treat / sendHome / deposit …` 之外：
`buildRoom(g, slot, kind)`（扣钱，第二天开张）· `buildFloor2(g)` · `rooms(g)` · `dayPlan(g)`（今天会来几位、谁、简单 / 复杂，演出不用但测试用）·
事件 `built { slot, kind }` · `return { who, case, why: 'relapse' | 'new' }` · 查法 `xray`、治法 `lesson`、`surgery`（要的房间没建 = 圆环里不出那一格）。

## 验收（每个代理报告前自己跑，lead 合并前再跑）

- `pnpm typecheck`、`pnpm lint`、`pnpm check:deps`、相关的 `vitest` 全过；控制台 0 报错。
- MAP：pixel-scene 的数字门槛（`docs/lab/2026-11-07-3d-pixel/tools/stats.mjs`、`lum.mjs`）、`clinicshot.mjs` 的空地面、`vistawalk.mjs` 每个锚点走得到；正午 / 傍晚 / 夜里三张；**房间盲测**：只给截图，让一个不知情的代理说出每间屋是干什么的（≥ 80%）。
- SIM：单测覆盖第 4.2 节的规矩（换内容不换规矩）、一天 4–6 位、回来的人、楼；跑 5 个种子 × 10 天的打法对照表（照 clinic-play.md 的那张）。
- STAGES：每一幕一个场景脚本（`docs/lab/2026-11-26-stier/tools/stplay.mjs`，竖屏 390×844 触屏），截图在 `~/workspace/tennis-director-refs/clinic-demo/<代理>/`（不进仓库）；每一幕手在画面里。
- UI：`hud.test.ts` 过；圆环、完成、说话框各一张对比图（改前 / 改后）。
- 所有截图过 `refcheck.mjs`；参考图（大脚怪的帧）永远不进仓库。

## 第 1 波交回来的（lead 记，给 INTEG）

### SIM（已合，fd2e839；说明 [sim.md](sim.md)）
演出层要跟着改（INTEG 做）：
1. `Advice.next` → `a.step`（会是 `'xray'`），删 `next`；`text.ts` 的 `tabletNext`。
2. 复诊纸用 `v.back.cure`（`Visit.prev` 只装旧的 15 样，删掉）。
3. `text.ts` 的 `PROBE_NAME` / `tabletNext` / `TEST_NAME` / `GIVE_NAME`、`index.ts` 的 `ROOM` 改用 `ProbeId` / `TestId` / `CureId`，加 `xray` / `surgery`。
4. `QUEUE_MAX` 2 → 5（`wait-1…6`）、`QUEUE_PATIENCE` 40 → 60：演出按座位号坐，不要取模叠人。
5. 来人按 `dayPlan` 进门；复诊一早进门。
6. **`sleep(g)` 之后马上把日钟拨到它返回的时刻**（否则下一帧被当成往回跳、再天亮一次）。
7. 关门时还在看的、在等的都发 `left`。
8. `lesson` 的文字是"去改动作"，`GIVE_HOW.lesson = 'yard'`。
9. 新事件 `return`、`build`、`built`、`sleep`、`wake` 要听；`return` 的 `favor` 接 `cast.nudge`。
10. 老存档 `init` 里自动补字段。
lead 定：`patientPool` 只有 15 位，放宽到演员表里所有 regular + crowd 能当病人的（CASES / INTEG 做）；价钱（影像室 1500、二楼 2500、手术室 1500、手术 400）、`NEW_CHANCE` 0.4 先这样，评判以后再调。

### STAGES（已合，b9a23d7；说明 [stages.md](stages.md)，调试入口 `clubvista.html?gamereset=1&stagedemo=xray|surgery|build|lesson|tablet`）
INTEG 照 stages.md 的"INTEG 清单"接：平板换成 `tabletStage`、查法 `xray`、确认 ✓ 后开 `surgeryStage`、待建牌开 `buildStage`（**价钱从 SIM 的 `ROOM_DEFS` / `FLOOR2_PRICE` 传进去**，占位的 1200 / 2600 不对）、`lessonStage({ fault })`、旧几幕各加一行 `mountHand`。
lead 看截图记下的：改技术动作那一幕手臂太大、盖住了他的半边身子（手要能让开、或者拖关节时变小）；手术那一幕开口太小（屏宽三分之一），东西要更大；五幕左上都透出地图日钟（UI 在修）；"付讫"等新字查点阵字子集。

### UI（已合；改前 / 改后对比在 `~/workspace/tennis-director-refs/clinic-demo/ui/cmp-*.png`）
圆环（一样大的白盘 + 单色图标 + 细线 + 名字牌，`ringFit` 让开本人）、全身像去掉放大镜点（点到哪推近哪；调试 `__portrait.open({ hints: true })` 才画点，`__portrait.spots()` 给脚本）、`body.game-stage` 时藏掉地图界面、`kit2.cheer(...)` 画面中间那一下、`kit2.say` 改成底部说话框（一次一句、头上只冒表情小泡）。
INTEG 照做：
1. `given()`：`sayLong` + `host.done(…clinic-cheque)` 换成**一个** `host.kit2.cheer({ title, amount, unit: 'clinic-cheque', line })`（两样都留，那句话会出现两遍）。**lead 定：标题一律写"看完了"**，不管给对给错（第 0 条：给错了他其实没好，几天后拿复诊纸回来）。
2. 急的救下来、老教练接手照样换 `cheer`；送东西（没有数）留 `host.done`。
3. 圆环图标用通用 id（`talk / look / test / give / leave / camera / pulse / restring / rest / yes / no`），删掉 `integ2-ring.ts` 的别名表；X 光、手术、改动作、小厨房、安静室用 `registerRingGlyphs` 画单色图标。
4. 病人对象继续叫 `clinic:${who}`；`host-vista.ts` 的 makePerson 把病人绑成随机客人的问题修掉（人物卡上名字不对）。
5. 场景脚本：`clinic-vista.mjs`、`desk-vista.mjs` 读 `.stg-spot` 的地方改用 `__portrait.spots()`（改好的副本 `scen/clinic-vista-ui.mjs`）；`vista-game.mjs` 读 `.k2-say` 的字改读 `.k2-talk` 或 `kit2.talking()`。

### MAP（已合；截图 `~/workspace/tennis-director-refs/clinic-demo/map/`，工具 `tools/mapshot.mjs`、`roomswalk.mjs`）
三张图 `clinic` / `clinic2f` / `yard`，`rooms.ts`（`attachRooms(vista)` 在 mountVista 以后调一次，再 `setRoom` / `setFloor2`），调试 `clubvista.html?map=clinic`。
房间盲测（13 张，不知情代理）：12 间读对，器材库读成"用品店"（货架 + 柜台 + 收银机）算半对，≈ 92%。
INTEG 要做：`text.ts` 的 `NAMES` / `SHORT` / `CAST_SCENE` 加 clinic / clinic2f / yard；正门出口 `{ to: 'home', entry: 'fromClinic' }` 走 `hooks.outer` 接回家睡觉；候诊椅 `wait-1…6` 是 rest（闲人会坐上去）。
没做完：小厨房 / 安静室的资产（`clinic2-kitchen`、`-fridge`、`-quiet`、`-beanbag`、`-dim-lamp`、门牌 v12 / v13），缺的显示成灰白模。
lead 美术意见：隔墙 1.3 米在 7 米镜头下是一条条很重的灰紫带子；地面还是碎石纹（第 8 节第 3 条要"大片平静"）；器材库像商店（收银机去掉、窗口改成发药窗口那种）；室内光不跟时刻走（门诊没有傍晚 / 夜里）。

### MAP 第 2 轮（已合）
小厨房 / 安静室 / 发东西的窗口 / 墙头小灯（1F 12 盏、2F 5 盏）、门诊的隔墙降到 0.9 米 + 浅墙头、大块平静地砖、门诊楼室内光跟时刻走（`map-clinic-light.ts`，`world.ts` +11 行只对 clinic / clinic2f 生效，会所三层前后截图逐字节相同）。
盲测：器材库（读成"物资库房 / 发药柜台"）、小厨房、安静室 3/3 对。截图 `~/workspace/tennis-director-refs/clinic-demo/map/r2/`。
没达标：平静纹素 84–90%（目标 65–75%）、冷色 5–14%（目标 ≥ 25%）——地压平以后的代价，以后换偏冷的浅地砖或多摆东西；隔墙还比家具暗一档；2F 上下露黑 15%；后院看打球、改动作时镜头拉到约 11 米。

### INTEG（已合，19cec50；说明 [integ.md](integ.md)，脚本 `scen/demo-3days.mjs`）
lead 复验（端口 5420，截图 `~/workspace/tennis-director-refs/clinic-demo/lead-verify/`）：71 ok、**3 FAIL**、0 报错。失败都在第 1 天的急的：纸片人坐在理疗床上头顶 "!"，但**世界里画的是普通人，不扁**；拿了打气筒以后点他**圆环不出来**（总监停在理疗室南墙外的走廊上），完成那一下没出。INTEG 两遍全过，说明跟时机 / 站位有关，要修成稳的。

### MAP 第 3 轮（MAP-3，2026-12-01，合在 52bfd99 上：美术评审的棋盘地砖 / 室内光 / 干净影子为底）
布局：诊室挪到中排正中，四道门——西 = 体能室、东 = 器材库（货架、冰柜、打气筒）、北 = 走廊（对门穿线间）、南 = 大堂；`start` 在诊室南门口（叫号牌在左手边）。
北排从西到东：空 a · 穿线间 · 理疗室 · 空 b；后门挪到走廊西头；器材库发东西的窗口朝大堂；前台在正门东边。锚点名字一个没改，位置都挪了。
步行（`tools/walktime.mjs`，模拟秒）：诊室 → 器材库 → 诊室 31.1 → 3.7；诊室 → 体能室 5.3 → 2.3；诊室 → 后门 9.7 → 5.0；十段合计 102 → 30。
画面：隔墙 0.9 → 0.6 米、墙面浅冷蓝灰（`clinicWall`）；壁灯 `clinic2-sconce` 挂外墙、没高墙的屋子用只有光的 `clinic2-glow`（替掉墙头的小台灯）；每屋沿墙补成簇的东西（`clinic2-cabinet`、`clinic2-poster`、垃圾桶、绿植……）；
门垫 `clinic2-doormat`；手术室一个穿手术服的护士 `clinic2-scrubs`（演出摆件，晚上下班）；楼外一圈室外的地 / 2F 外面一楼的平屋顶（空调外机、天窗），`MapDef.viewPad = 1.5`（镜头四边放 1.5 米，不露黑，正门出口离画面下沿 ≥ 2 米）；
器材库货架 `clinic-shelf` 换成新十样（同 `stage-shelf` 的摆法：两头封箱 + 中间白台）。出口小箭头：`Exit.icon` / `Exit.way`（剪影：上楼 / 下楼台阶、后院 = 球拍、正门 = 房子、后院回来 = 门诊楼），同屏 ≤ 2（`tools/wayshot.mjs`）。
INTEG / PLAY 要跟着改的：`index.ts` 的 `C.pump` 改读锚点 `store-pump`（演出层自己挂的那只打气筒可以去掉，或挂到锚点东边 0.9 米的摆件上）；`PLAN_CLINIC`（扩建图纸的平面）照新布局重排；外科医生的手术服在演员表 / 穿衣那边（见 MAP-3 的报告）。

