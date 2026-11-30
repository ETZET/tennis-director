# 大脚怪 S 档玩法：做进 3D 俱乐部（2026-11-26 起）

用户 2026-11-26：S 档九条全部做；开子代理做；在最新的画面 demo（PR #49 的 `clubwalk.html`：新配色 + 像素 HUD）上做，**特别是界面设计**；
必须设独立的评判代理评**可玩性**，每条循环两轮。九条是什么见 [shortlist](../../design/research-sneaky-sasquatch-shortlist.md)「二、Shortlist · S 档」，
大脚怪原玩法的细节见 [细则](../../design/research-sneaky-sasquatch.md)。

试玩：`pnpm dev` → `/clubwalk.html`（游戏层默认开；`?gamereset=1` 新开一局，`?game=0` 关掉对照，`?debug=1` 调试牌）；镇子相关的（S3 一部分、S8）在 `/valley.html`。

## 一、分层

```
clubsite/game/        纯：状态、命令、事件、跨玩法查询（check:deps 的 clubgame-is-pure；只许 import clubsite/cast、clubsite/world.ts、本目录）
  types.ts core.ts rng.ts features.ts index.ts      ← lead，冻结
  posts.ts                                          ← lead，冻结（岗位表的形状）
  s1-shift.ts s2-mastery.ts                         ← lead 写的通用引擎（JOBS-A/B 有问题报给 lead 改）
  posts-grounds.ts / posts-service.ts               ← JOBS-A / JOBS-B 各填各的
  s3-keys.ts … s9-stalls.ts                         ← 各玩法的子代理
clubwalk/game/        演：登记互动点、读场景、发活的计数、画界面
  host.ts mount.ts presenters.ts anchors.ts         ← lead，冻结（anchors.ts 可以加点，lead 合并）
  jobs-grounds.ts jobs-service.ts keys.ts …         ← 各玩法的子代理（可以再建 <自己的前缀>-*.ts）
clubsite/hud/kit.ts   界面小组件（浮动数字、进度环、一班的条、结果卡、转盘、解锁、结算卡、日志）← UI 子代理打磨，接口不变
clubsite/hud/icons.ts 图标；各玩法自己的图标用 registerIcons 在自己的文件里登记（不改 icons.ts，UI 子代理除外）
```

演不决定数：分数、钱、好感、档位都在 clubsite/game 里算；演出只读状态、只订阅事件、只调命令函数。随机只用 `game.rng(流名)`。

## 二、契约

### 游戏核心（`clubsite/game/core.ts`）

- `createGame(seed, FEATURES, saved?)`；`g.setClock(day, minute)`（mount 每步按日钟喂）→ 各玩法 `tick`；跨过 22:00 → 各玩法 `close` → 结算 `lastClose` → 事件 `core/day-end`；换天 → `dawn` → `core/dawn`。
- `g.earn(f, key, text, amount)` 进今天的账（钱马上变）；`g.log({ f, key, text, who?, cash?, favor? })` 因果日志；`g.repDelta(d)` 声望。
- `g.emit(ev)` / `g.on('f/type' | '*', fn)`；`g.provide(name, fn)` / `g.query(name, fallback)`。
- 时间：游戏模式默认 1 真实秒 = 1 游戏分钟（`day.speed = 60`，营业 6:00–22:00 ≈ 16 分钟）；新开一局第 1 天 6:30。存档在 localStorage `td.game.v1`（每 5 秒），`?gamereset=1` 清掉。
- 右上角的钱 = 俱乐部的账 `g.s.cash`（总监的零用钱 `cast.money()` 只用在请客送礼）。

### 跨玩法的事件和查询（谁 provide 谁负责）

| 名字 | 谁给 | 说明 |
| --- | --- | --- |
| 事件 `core/chore { kind, n }` | 场景（`RegionJobs.onChore`）或演出模块（`host.chore`） | 干完一个单位的活（`ChoreKind`，types.ts） |
| 事件 `s1/shift-start { post }`、`s1/shift-end { post, score, stars, coins, dims }` | S1 | 一班开始 / 结束 |
| 事件 `s2/unlock { chore, tier, reward }`、`s2/trained { post }` | S2 | 熟练到档、教出员工 |
| 查询 `s2.tier(kind)`、`s2.postTier(post)`、`s2.has(rewardId)`、`s2.staffed(post)`、`s2.canTrain(post)` | S2 | |
| 查询 `s3.has(key)`；事件 `s3/key { key, why }` | S3 | |
| 事件 `s4/announce`、`s4/start`、`s4/end { grade, lines }`；查询 `s4.today()` | S4 | |
| 事件 `s5/ticket { who, violation, fair, fee }`、`s5/reprimand` | S5 | |
| 事件 `s6/advice { who, case, right }`、`s6/comeback { who }`、`s6/fix { thing, right }` | S6 | 只在 clubwalk.html（`FEATURES`） |
| 事件 `clinic/arrive { n, who, case, repeat, queued, call }`、`clinic/give { who, case, give, right, cheque }`、`clinic/better`、`clinic/comeback { who, case, harm }`、`clinic/urgent`、`clinic/deposit { n, amount }`……；查询 `clinic.visit()`、`clinic.urgent()` | 球员门诊（`FeatureId` 'clinic'，CLINIC-PLAY 2026-11-29） | 分图 clubvista 里取代 S6（`VISTA_FEATURES`）；全表见 [clinic-play.md](clinic-play.md) |
| 事件 `front/wave { id, kind, n }`、`front/served { n, who, need, how, met }`、`front/wrong`、`front/left`、`front/booked { court, hour, clash, misfit }`、`front/stored`、`front/visit { who, what }`；查询 `front.front()` | 前台一班这一波人（`FeatureId` 'front'，DESK-VISTA 2026-11-29） | 只在分图（`VISTA_FEATURES`）；一班照旧是 S1 的 'desk'、熟练是 S2；全表见 [desk-vista.md](desk-vista.md) |
| 查询 `s7.away(personId)`；事件 `s7/called { who }`、`s7/wish-done { who, wish }`、`s7/full { who }` | S7 | 被叫走的人的岗位 / 摊位那段时间关门 |
| 事件 `s8/start`、`s8/progress { task, n, of }`、`s8/hearing { result, supporters }`；查询 `s8.lightsUntil()` | S8 | |
| 查询 `s9.open(stallId)`；事件 `s9/invest { stall, tier }`、`s9/collect { stall, coins }`、`s9/full { stall }` | S9 | |

### 场景接口（`clubsite/region.ts` 的 `RegionJobs`，都是可选的）

- `probe(): Record<string, number>`：场景此刻的几个 0..1 的数（S1 采样评分用）。键在下面「场景探针」记。
- `tune(key, value)`：游戏层改场景参数（S2 换了更好的工具）。键在下面记。
- `onChore(cb)`：场景在活干完的那一刻调 `cb(kind, n)`。

场景探针和参数（各 JOBS 代理做完填这张表）：

| 场景 | probe 的键 | tune 的键 | onChore 报的活 |
| --- | --- | --- | --- |
| （JOBS-A / JOBS-B 填） | | | |

### 演出宿主（`clubwalk/game/host.ts` 的 `GameHost`）

`game`、`play`、`hud`（像素 HUD：`pop`、`peek`、`place`、`iris`、`addButton`/`removeButton`）、`kit`、`cast`、`day`、`scene`、`director`、`params`、
`region(id)`（区域走近才建，别缓存）、`anchor(name)`（`anchors.ts` + 山谷给的 `town.*`）、`hasTown`、`chore(kind, n)`、`onStep`、`onFrame`、`onRegion`。
第 1 波（游戏层挂进整个游戏 clubgame，[port-vista.md](port-vista.md)）加了四个：`anchorMap(name)`（锚点在哪张图 / 哪个世界：分图 id、`'town'`、clubwalk 的 `'club'`）、`map()`（总监现在在哪）、`onMap(fn)`（换图 / 换世界）、`camera(米 | null, reason)`（分图的镜头远近：平时一屏短边 7 米跟着总监，要看整片场的活开始时要远、结束撤掉；几个同时要取最大的，0.4 秒平滑）。
分图里 `anchor` 认 `'<图>:<站位>'`（`MapDef.spots`）、`'<图>:court:<场>'`、`'<图>:<摆件>'`，老名字是别名（`clubgame/host-vista.ts` 的 `ALIAS`），**只在总监那张图上给坐标**，别的图 = null。
互动点 id 加自己的前缀（`s5:tablet`）。**priority 设成 ≥ 1**（演员表里的人是 −1、场景的活是 0）：在人多的地方（排队的窗口、场边）你的动作才不会被"和 X 说话"抢走；站位点放在导航走得到、又在半径以内的地方，脚本里要测"从 3 米外按住走过去拿得到动作键"（S9 第 1 轮评判的教训）。**人多的地方用 `host.cast.mute(() => 条件)`**（一班正在跑且总监在岗位范围里、站在摊位窗口前……）：条件为真时场景里的人不出"和 X 说话"、点屏幕不选人，连按动作键不会误开人物卡（S9、JOBS-B 第 1 轮评判的教训；脚本里加"岗位上连按 30 下，开人物卡 = 0 次"）。手里的东西（`play.addItem`）的 id 是全局的，也加前缀（`s5:tablet`、`pk-crank`），不然不同场景同名会互相顶掉。

人物（`host.cast`，`clubwalk/cast` 的 `CastMount`）给游戏层开的口子：`idOf(obj)`、`person(id)`（名字、身份、属性、特质）、`objOf(id)`、`bound()`（现在场景里对上的人）、
`favor(id)`、`nudge(id, delta, 一句记忆)`（改好感并在人物卡"最近"留一行）、`clock()`、`whoOf(obj)`（界面上方那行字的小人头）、`open(id)`（人物卡）。
`nameOf(id)`（名字：中文界面中文叫法，卡上一律用它，不写他 / 她）、`learn(id, 图标, 一句)` / `learned(id)`（玩家学到的认识，人物卡第二层一排小图标）。
要别的口子报给 lead（`clubwalk/cast/` 不归任何子代理）。

### 公共设施（INTEG，`host.tap / attention / visits / rumors`，详见 [integ.md](integ.md)）

- **点击路由** `host.tap.register({ id, priority, hit(x, y, w, h) → (() => void) | null })`，返回移除函数。不要再自己包 `play.tapScreen`。
- **注意力预算** `host.attention.mark(key, at | null, icon, { tone?, priority?, own? })`、`.bar(key, spec | null, priority?)`、`.pointer(key, at | null, icon, priority?)`、`.shown(key)`：
  同屏最多 3 个头顶标记、1 个条、2 个边缘指针。不要再直接调 `kit.mark` / `kit.bar`。
- **来访队列** `host.visits.push({ id, who, f, icon, open(), expires? })`：一次一个人，间隔 ≥ 20 游戏分钟，S1 一班进行中不放行；点他 / 按动作键 = `open()`。"有人来找你"一律走这里。
- **今天的传闻** `host.rumors.offer({ f, line, who? })`：在 `core/dawn` 里报一条（挂上时也报一次），走近员工时挑 1–3 条说出来。
- **不报数**：`kit.float(…, 'favor')` 只画心 / 碎心；`KitButton.gives` 只画 coin、clock、director；收盘卡不写声望的数。调试钩子 `window.__game`（`s()`、`hour(h)`、`emit(ev)`、`game`、`host`、`kit`、`reset()`）。

### 公共设施第二批（INTEG-2，详见 [integ2.md](integ2.md)；review-3 第四节）

- **点人的圆环** `host.ring(who, items?)`、`host.ringItem(id, (who) => item | null)`：点人默认出圆环（≤ 4，对话永远第一格，对话 → 再点才开人物卡）。
  玩法自己调 `host.cast.open` = 出圆环；一班进行中、静场时不开人物卡。
- **手的特写** `host.closeup({ surface, items: row / check / sign / drag / knob, zone?, confirm?, auto?, f? })` → `{ ok, checked, signed, taken, knobs }`。
- **顶部窄条** `host.strip(key, { kind: 'step' | 'who' | 'segs', … } | null, priority)`（`attention.bar` 转过来；新玩法用 strip）。
- **完成小块** `host.done(name, amount, { progress?, stars?, icon? })`；**当场一句** `host.say(who, text, mood?)`（≤ 12 字，同屏 2 句）。
- **发票收盘** + `game.firstSeen(f, key)`（`GameState.seen`、`lastClose.fresh`）：奖励项给稳定的 key。声望句挪到第二天的传闻。
- **世界符号**：头顶只用 物品图标 / `'!'` / `'?'` / `'$'`（`integ-logic.ts` 的 `SIGNS`）；`'$'` 可以画在物件上。
- **静场** `host.hush(on, reason)`：只放行发起者的标记、来访、特写；别的转盘、特写、圆环、人物卡收起。
- **规矩**：来访不占动作键（点他本人或他圆环里的 "!"）；动作键给和手里工具相关（`play.add({ tool })`）、离总监最近的那件；游戏层的动作统一 priority 3。
- HUD 瘦身：右下只有背包（书：钥匙串、日志、人物簿、地图、进度本）；钱、日钟只在变的时候冒；`?gamehud=old` 老样子。

### 公共设施第三批（INTEG-3，详见 [integ3.md](integ3.md)；review-3 第二节第 10 条"动作搬到世界里"）

- **点东西直接开始**：互动点 / 地上的东西点了 = 对它动手（够得着直接做，够不着走过去再做，手指按住别处 = 取消）；`Interactable.tapToUse: false` 关掉，
  `onTap(play)` 换成自己的（圆环、特写）；`play.approach({ at, radius }, fn)`；点击路由 `host.tap.register({ …, reach })` = 够不着先走过去。
- **工具手势** `host.play.toolGesture(手里东西的 id 前缀, g)`：手里拿着它时手指过了轻点门槛先问 `g.down(p)`，不是 false 就归它。
  现成的 `trailGesture(play, { where?, lead? })`（边走边画：总监沿手指画的路走）、`holdGesture(play, { aim, reach? })`（按住一块地：站着往那儿干）。
- **拖东西到人身上** `host.handoff({ id, thing, icon, at? | held?, give(to) })`、`host.handTargets(fn)`：从柜台上的东西或手里的东西（拿 / 放那一格）按住拖，
  松手在人身上 = `give`，别处 = 放回；递得着的人身上一圈。
- 不登记 = 原来的行为。示范 `?gesture=1`（红土三样工具、前台毛巾）。

## 三、界面（特别重要）

守 [redo-ui.md](../2026-11-07-3d-pixel/redo-ui.md)「界面规则」九条，再加这几条：

1. **玩法的入口在场景里，不在菜单里**（准则 1）：走过去、点人、点东西。右下角最多再加 1–2 个常驻按钮（日志已经有了）。
2. **图片优先**：一张卡上能用图标 + 星 + 数字说清楚的不写句子；一句话 ≤ 14 个字。
3. **反馈分三层**（记忆里的成长三层）：小而频繁 = 浮动数字（`kit.float`）；持续看得见 = 场景里的东西变了（工具换了、摊位长了、员工站上岗位）；大而偶尔 = 结果卡 / 解锁 / 收盘结算卡。
4. **画面中间 60% 只许人头上的小东西**（心情泡、进度环、浮动数字）。卡片和转盘在拇指区（下半屏）或贴着被点的那个人。
5. 手机竖屏 390×844 为准，按钮 ≥ 44 px，只用 Pointer Events，不依赖悬停和键盘；横屏也要能用。
6. 中文先写死在演出代码里可以（demo），但集中在每个文件顶上的一个 `TXT` 表里，方便以后进 i18n。

## 四、分工（文件归属；只改自己名下的，要改别人的报给 lead）

| 代理 | 波次 | 做什么 | 能改的文件 | 端口 |
| --- | --- | --- | --- | --- |
| UI | 1 | 打磨 `kit.ts` 的每个组件 + 补图标（posts-*.ts 里用到的 drag、water、clock、cup、bench、bird、net、car、towel、heart、umbrella、tray、crank、shirt、coin……）+ 结算卡、日志、结果卡的样子；做一页 `?kitsheet=1` 的组件画廊 | `clubsite/hud/kit.ts`、`clubsite/hud/icons.ts`、`clubsite/hud/style.ts`、`clubsite/hud/index.ts`（只为 kit 和按钮）、`docs/lab/2026-11-26-stier/ui.md` | 5301 |
| JOBS-A | 1 | S1 + S2：红土、硬地、中心球场、广场 | `clubsite/game/posts-grounds.ts`、`clubwalk/game/jobs-grounds.ts`（+ `jobs-grounds-*.ts`）、`clubclay/`、`clubcourts/`、`clubstadium/`、`clubplaza/` 的 `play.ts` 和 `scene.ts`（attach 的返回值）、`docs/lab/2026-11-26-stier/jobs-grounds.md` | 5302 |
| JOBS-B | 1 | S1 + S2：代客、前台、匹克球、餐车 | `clubsite/game/posts-service.ts`、`clubwalk/game/jobs-service.ts`（+ `jobs-service-*.ts`）、`clubpark/`、`clubdesk/`、`clubpickle/`、`clubfood/` 的 `play.ts` 和 `scene.ts`、`docs/lab/2026-11-26-stier/jobs-service.md` | 5303 |
| PATROL | 1 | S5 场地巡查 | `clubsite/game/s5-patrol.ts`、`clubwalk/game/patrol*.ts`、`docs/lab/2026-11-26-stier/patrol.md` | 5304 |
| WISHES | 1 | S7 陪他做想做的事 + 叫人离岗 | `clubsite/game/s7-wishes.ts`、`clubwalk/game/wishes*.ts`、`docs/lab/2026-11-26-stier/wishes.md` | 5305 |
| STALLS | 1 | S9 合伙摊位（不改 clubfood 的场景文件：摊位的升级物件从演出模块加进场景） | `clubsite/game/s9-stalls.ts`、`clubwalk/game/stalls*.ts`、`docs/lab/2026-11-26-stier/stalls.md` | 5306 |
| KEYS | 2 | S3 钥匙 | `clubsite/game/s3-keys.ts`、`clubwalk/game/keys*.ts`、`docs/lab/2026-11-26-stier/keys.md` | 5307 |
| CLINIC | 2 | S6 穿线台 + 设施故障 | `clubsite/game/s6-clinic.ts`、`clubwalk/game/clinic*.ts`、`docs/lab/2026-11-26-stier/clinic.md` | 5308 |
| RALLY | 2 | S8 听证会（山谷：开像素界面、给镇上的 anchors） | `clubsite/game/s8-rally.ts`、`clubwalk/game/rally*.ts`、`valley/main.ts`、`docs/lab/2026-11-26-stier/rally.md` | 5309 |
| EVENT | 3 | S4 赛事日 | `clubsite/game/s4-event.ts`、`clubwalk/game/event*.ts`、`docs/lab/2026-11-26-stier/event.md` | 5310 |

每个代理在自己的 worktree 里做、在自己的分支上提交（不推送）；lead 按波合并、解冲突、跑全套检查。新的测试文件放在自己的目录里（`clubsite/game/<玩法>.test.ts`）。

## 五、验收（每轮都要过，lead 合并前再跑一遍）

1. `pnpm typecheck`、`pnpm lint`、`pnpm check:deps`、`pnpm test` 全过。
2. 纯逻辑有单测（命令 → 状态 / 事件 / 账）。
3. 试玩脚本：`docs/lab/2026-11-26-stier/tools/scen/<玩法>.mjs`，用 `tools/stplay.mjs` 跑（手机竖屏 390×844），控制台 **0 报错**；脚本从开局走到这个玩法的每个关键时刻（开始、做的过程、结果、第二天的后果），每个时刻一张图。
4. 截图只放本地 `~/workspace/tennis-director-refs/stier/<玩法>/round-N/`（不进仓库）。
5. 界面：画面中间 60% 没有框和整句（人头上的小东西除外）；按钮 ≥ 44 px。
6. 文档 `docs/lab/2026-11-26-stier/<玩法>.md`：玩法怎么玩（玩家视角）、取舍在哪、用到的契约、两轮评判的分数和改了什么、还差什么（老实写）。

## 六、可玩性评判（每条两轮）

流程：建造代理做完第 1 版 → **独立的评判代理**（只读，不改代码）按下面的表试玩、打分、挑最严重的 5 条 → 建造代理改 → 评判第 2 轮 → 建造代理再改 → 交 lead。
评判看的是截图序列 + 自己用 `stplay.mjs` 写的试玩脚本（可以自己点、自己跳时间），不是读代码。

打分表（每项 1–5，附一句理由；总分 = 各项和 ÷ 4.5，满分 10）：

| # | 项 | 5 分的样子 |
| --- | --- | --- |
| 1 | 一眼看懂 | 不看说明，3 秒内知道这里能干什么、该去哪 |
| 2 | 手感 | 手机竖屏单手能玩：按住走、点人、点东西都顺；没有误触、没有找不到按钮 |
| 3 | 取舍 | 每个选择都换来一些、付出一些（准则 2）；没有"永远该点"的选项 |
| 4 | 反馈 | 做了马上有浮动数字 / 画面变化；做完有结果；三层成长都有 |
| 5 | 节奏 | 一次 1–3 分钟真实时间，不拖；有每天的限额或冷却，不会一直刷 |
| 6 | 后果 | 选择留下痕迹：人物态度、第二天的事、日志里看得到（准则 3） |
| 7 | 界面 | 守界面规则：图片优先、角落和拇指区、画面中间干净、和像素 HUD 一家 |
| 8 | 和大脚怪的那条对得上 | 抓住了原玩法好玩的地方（shortlist 里写的），不是空壳 |
| 9 | 想再玩一次 | 主观：玩完一次想不想明天再来 |

评判的回复格式：分数表 → 最严重的 5 条（每条：看到了什么、为什么是问题、建议怎么改、对应哪张图）→ 一句总评。
