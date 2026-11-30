# 把 S 档玩法搬到 clubvista 九张分图（计划，2026-11-28）

用户 2026-11-28 定：大脚怪 S 档玩法（现在全在 `clubwalk`）**现在就搬**到 `clubvista` 的九张分图（main 上的游戏入口 `clubgame/main.ts`）。
界面以 main 的 `locked.md` 为准：右下三键 [名册][地图][动作键]、日钟常驻。我们的点人圆环、手的特写、顶部窄条、当场一句、发票收盘、工具手势叠在上面。

这一页只是计划（PORT-PLAN 写，没改代码）。依据：
- 本分支 `feat/sasquatch-s-tier`：`clubsite/game/`、`clubwalk/game/`、`clubsite/play/`、`clubsite/hud/`、本目录的 README、review-3、integ / integ2 / integ3、各玩法 md。
- main（7711647）：`clubgame/`、`clubvista/`、`clubsite/castui/`、`clubsite/hud/`、`docs/lab/2026-11-07-3d-pixel/clubvista.md`、`redo-ui.md`、本地的 `club-redo4/less-text/locked.md`。
- 九张图 12 点竖屏 / 横屏截图（本地 `~/workspace/tennis-director-refs/stier/port-plan/`，不进仓库）。

坐标说明：分图的坐标是"本图坐标"（x 0…28 朝东，z 0…D 朝南，米）。九张图叠在同一块地方（`MAP_GAP` 0），只显示当前那张。

---

## 一、世界对照

### 1.1 开着的三个岗位（S1 + S2，要先搬）

| 玩法 | clubwalk 里在哪 | 分图里在哪 | 尺度够不够 | 缺什么、谁做 |
| --- | --- | --- | --- | --- |
| **红土一班**（JOBS-A `clay`） | `clubclay` 远场 outer_2（东西向）；工具架、水管卷盘在场边；会员在门外等 | **球场街 `street`**：真尺寸红土场 `C = x 7.5–25.8, z 11.5–48.1`，南北向，下沉 −1.1，四面石坡；工具架 `tool-rack (21.2, 8.1)`、卷盘 `hose-reel (25.4, 8.8)`、看拖场的 `watch-clay (6, 26.6)` | 场够（真尺寸，竖屏拉远 1.3，一屏 ≈ 23 米宽，整片场在画面里，手指画路够用）。**水管不够长**：卷盘在北台地脚下，南底线在 z ≈ 42，离卷盘 34 米 > 长水管 28 米 | ① 红土的格子模拟（拖平 / 起尘 / 盖线 / 湿度）、拖垫、扫线刷、水管、洒水器、红土材质（`clubclay/play.ts`、`crew.ts`、`assets/clay/shader.ts`）搬成分图的"台面模块"，**改成南北向**；② 卷盘挪到场东边网旁（z ≈ 30）；③ 一班时场上不放打球的人（life 要让开）；④ "东边后场"的话改"北边后场"。CLAY 代理 |
| **前台一班**（JOBS-B `desk`） | `clubdesk` 柜台（柜台里 6.6 × 6 米）、毛巾车、水站、毛巾架；队从大门排进来 | **到达 `arrive`**：露天前台 `front-desk (20, 10)`，柜台后 `desk (19.6, 8.8)`，队头 `desk-queue (20.2, 12)` 往南排，水站 `water (24.2, 10.6)`；客人从接驳车下来（main 已经有"拎行李到前台"的活） | 柜台够。**排队的地方短**：队往南 5 米就到石阶 / 桥口（桥在 z ≈ 17.8），5–6 个人会排上台阶 | ① 柜台上的毛巾叠、水杯（拖到人身上用）、毛巾车（台面模块，照 `clubdesk/play.ts`）；② 队改成沿台地东沿往东拐（或让队最多 4 人）；③ 签收的夹板纸照旧；④ main 的"拎行李"并进这一岗（客人下车 → 拎到前台 → 签到）。DESK 代理 |
| **餐车一班**（JOBS-B `food`） | `clubfood` 院子（21 × 36 米）：咖啡车窗口 + 鲜果水窗口 + 座位区 6 张单；保温灯、冰桶、冷柜、员工按档加 | **喷泉广场 `plaza` 东南集市角**：咖啡车 `kiosk (20, 31.6)` = 热饮窗口，奶茶三轮 `plaza:boba (24.4, 38.2)` = 冷饮窗口，野餐桌 `(16.2, 38.2)`、`(20.6, 42.4)` | 集市角约 14 × 14 米，比原来小一半。窗口两个对得上；**座位只有 2 张桌**，6 张单要 4 张桌 | ① 加 2 张桌伞（西南草地、`bench-sw` 一带）；② 保温灯、冰桶、冷柜、员工挂到 kiosk / boba 上；③ 东边奶茶三轮竖屏被切一半（clubvista.md 记过），一班时镜头要看得到两个窗口。见第五节问题 4。FOOD 代理 |

### 1.2 关着的四个岗位（以后开，先记在哪）

| 岗位 | 分图 | 现成的 | 缺 |
| --- | --- | --- | --- |
| 匹克球 `pickle` | 球场街南边两块匹克球场 `x 8.6–27, z 51.6–68.1`（真尺寸），拍架排队 `paddle-queue` | 场、网、记分牌、拍架 | 摇网把手、捡球、伞（台面模块） |
| 代客 `valet` | 到达下半屏停车场：代客亭 `valet-booth (19, 36.8)`、车门 `valet`、后备箱 `trunk` | 亭、车位、落客的车 | 钥匙板、开车（`drive.ts` 已有） |
| 硬地会员场 + 青训 `courts` | 青训场 `academy`：会员场 `C = x 1–19.3, z 19.6–56.2`（真尺寸），迷你场、球车 `youth-cart`、发球机 `ball-machine (23.4, 29.4)`；练习场 `practice` 发球机道 | 场、球车、发球机 | 刮水器、吹沙（台面模块）；main 已有"捡球 / 补发球机 / 补球筐"的活 |
| 中心球场 `stadium` | `court`：网柱 `net-post-e`、底线后 `baseline-sweep` | 场、看台、记分牌 | 划线车；main 已有"摇网 / 扫底线"的活 |
| 广场 `plaza` | `plaza`：池边捞叶 `fountain-skim`、保洁车 `leaf-cart (22.4, 18.6)` | 喷泉、保洁车 | 捞网、吹叶机（台面模块） |

### 1.3 别的玩法

| 玩法 | clubwalk 里用的地方 | 分图里在哪 | 缺什么 |
| --- | --- | --- | --- |
| **S5 巡查**（PATROL） | 三组人：红土 outer_3、会员场 outer_1、匹克球 2 号；经理在场边 | 球场街红土场（`clay-play-n/s`）+ 匹克球东块（`pickle-b-n`）+ 青训场会员场（`member-n/s`）。**跨两张图** | ① 画面外的组在**别的图**上：指针改成指向通往那张图的出口门（见第三节）；② 红土场早上是一班、白天才有人打，组的时段要错开 |
| **S6 穿线台 + 故障**（CLINIC） | 会所穿线间（`slot:shop-dropoff-rack`）、小黑板；会员场的发球机、记分牌、喷雾管（`clubcourts`） | 穿线：**会所大堂 `lobby`** 商店里的穿线机 `lobby:stringing-machine (20.6, 16.2)`、站位 `stringing (19.6, 15.6)`、收银 `till`；线轴、避震器 = 球拍墙一带。故障：发球机 `academy ball-machine` / `practice lane-machine`，记分牌 `court`（立在北台地上，比场面高出好几米）或球场街的翻牌记分牌，喷雾管 = 青训场家长区的遮阳帆 | ① 小黑板挂穿线机旁（小）；② 寄存架 `shop-dropoff-rack` 换成大堂里的一个摆件；③ 喷雾管资产加到遮阳帆下；④ 记分牌修理改用球场街的翻牌记分牌（中心球场那块太高，站在地上够不着） |
| **S7 陪人**（WISHES） | 地方：泳池、草坪、果岭、中心球场、喷泉、红土、匹克球 | 歇脚泳池、歇脚南草坪、果岭、中心球场、喷泉广场、球场街红土 / 匹克球。**全都有** | **跨图跟着走**：陪的人要跟着总监穿过出口门（转场后在入口旁出现）。分图里的人现在是一张图一批、不跨图（`clubvista/life.ts`） |
| **S9 摊位**（STALLS） | 汉堡拖车（餐车院子西南，4 × 4 米小院）、饮料车（喷泉广场北边，车东边的空石板）；六档各往小院里加东西 | 饮料车 → 广场西北的铺地（会所正面前、喷泉西边）；汉堡拖车 → 见第五节问题 4 | 两个 4 × 4 米小院 + 排队的地方。广场东南角已经给了餐车一班，再塞两个摊会挤 |
| **S3 钥匙（俱乐部的 4 把 + 镇上的 4 把）**（KEYS） | 8 处锁着的东西，见下表 | 见下表 | 有 3 处和分图上已经开着的东西撞了（第五节问题 3）；镇上的 4 把没有镇子（问题 1） |
| **S8 听证会**（RALLY） | 山谷 `valley.html` 的镇子：市政厅、报社、学校、体育用品店、日出公园 | **分图里没有镇子** | 见第五节问题 1 |
| **S4 赛事日**（EVENT） | 还没做（`event.ts` 是空壳） | 中心球场 + 球场街 + 青训场 | 直接在分图上做，不搬 |

### 1.4 钥匙要开的 8 处

| 钥匙 | clubwalk 里在哪 | 分图里放哪 | 备注 |
| --- | --- | --- | --- |
| 场地主管 `grounds`（器材间） | 会员场南边 `(-25, 44.5)` | 青训场东南、台阶口发球机 `ball-machine (23.4, 29.4)` 旁 | **撞**：青训场现在就摆着发球机。锁着时发球机收进器材间 |
| 会员日 `memberday`（帐篷） | 草坪南边 `(50, 43)` | 歇脚南边草地（`sun-lounger (17.6, 39.2)` 一带，约 8 × 6 米） | 够 |
| 戴尔 `dale`（1994 老记分牌 + 清晨长椅） | 中心球场南边长廊的长椅 | 中心球场南广场进场口外（`gate` 一带）：长椅 + 老记分牌 | 南广场有地方；老记分牌别和北台地的新记分牌挤 |
| 裁判证 `referee`（赛事台） | 东边步道旁 `(39.5, 38.5)` | 中心球场东廊 `east-walk (28.6, 44)` | 正好"东边步道旁" |
| 总编 `editor`（广告牌）+ 黄昏拍喷泉 | 广场东边 `(55, -19.5)`、喷泉南边拍照点 | 喷泉广场东口（→ 球场街）旁；拍照点 = 喷泉南沿 `fountain-rim-s` | 够；钥匙本身要镇上的报社（问题 1） |
| 校队教练 `coach`（青训角） | `(-53, 29)` | 青训场北边迷你场（`M = x 2.6–13.6, z 7.2–12.8`） | **撞**：迷你场现在就有教练带孩子。钥匙要镇上的学校（问题 1） |
| 对墙的孩子 `kid`（对墙） | `(-44, 42)` | 练习场西格练习墙 `wall-west (6.6, 20.8)` | **撞**：两面练习墙现在都开着、有人打。钥匙要镇上的公园（问题 1） |
| 酒牌 `liquor`（日落吧） | `(-14, 44.5)` | 歇脚露台东头（会所后墙下，毛巾车 `(17, 6.4)` 东边） | 够；夜里的灯串和歇脚"夜里没灯"正好补上。酒牌要镇上的市政厅（问题 1） |

### 1.5 演员表的"场景 → 图"不够用

分图上摆的人按 `clubvista/text.ts` 的 `CAST_SCENE` 选角：**一张图只对一个场景**。这样会漏人：
- `clubpickle`（匹克球的人、巡查的第三组）、`clubfood`（汉堡摊主达斯蒂）、`clubpark`（代客）在九张图上**一个都不出**；
- `practice` 和 `academy` 都对 `clubcourts`，同一个人可能两张图都出。

要改成一张图对几个场景（`street` = clubclay + clubpickle；`plaza` = clubplaza + clubfood；`arrive` = clubdesk + clubpark；`practice` 另给一个场景或只放路过的人），按站位分。第一波做。

---

## 二、接口差异

### 2.1 `mountGame` 要的东西，在分图里怎么拿

| GameHost / MountGameOpts | clubwalk 给法 | 分图里 |
| --- | --- | --- |
| `play`、`canvas`、`director`、`scene` | `walk.ts` | `mountVista` 的返回值有 `play`、`director`、`scene`；画布 `#c` |
| `hud`（PixelHud） | `mountPixelHud` | vista 自己挂的那份（`vista.hud`）。合 main 以后同一个 `clubsite/hud` |
| `day`（Daylight） | walk 的 | `vista.day`。**速度**：main 默认 `tspeed` 120（一天 8 分钟），游戏层设 60（一天 16 分钟）。用 60（S 档的一班都是按它调的），main 的人来人往跟着变慢一倍，`lifeday.mjs` 的门槛要重量 |
| `params` | 页面的 | 同 |
| `assetCtx(variant)` | 俱乐部调色板 `ClubPal` 的 ctx | vista 的 `kit`（`build.ts` 的 Kit）有 ctx；vista 调色板是俱乐部的超集，玩法建的东西能直接用。要 `mountVista` 把 `kit` 交出来 |
| `makePerson(id, kind)` | walk 的 | vista `kit.makeAsset('player' / 'kid' …)` + castui 的换装（按演员表 id） |
| `cast`（CastMount） | `clubwalk/cast` | `clubsite/castui`（见 2.3） |
| `region(id)` / `regionIds()` | 场景模块（`clubclay` …），走近才建，带 `RegionJobs`（probe / tune / onChore） | **没有场景模块**。分图是 `MapDef` 建出来的画面，没有活。新做"台面模块"（见 2.2）：`region('clubclay')` 返回 `{ region: 台面模块, jobs, root: street 的 BuiltMap.root, visible: 现在在 street }` |
| `onRegion(fn)` | 区域走近接上时回调 | 九张图开局全建好：台面模块挂上时回调一次。**另加 `onMap(fn)`**：换图时回调（清掉别的图的标记、窄条） |
| `anchor(name)` | `anchors.ts` 的世界坐标 + 山谷的 `town.*` | 锚点要带图：`'<图>:<站位 id>'`（从 `MapDef.spots` 读），老名字做别名（`'clay.far'` → `'street:clay-drag'`，`'desk'` → `'arrive:desk'`……）。`anchor(name)` 只在**当前图**上返回坐标，别的图返回 null；加 `anchorMap(name)` 查它在哪张图 |
| `hasTown` | 山谷 = true | false（问题 1） |
| `onStep` / `onFrame` | walk 的循环 | `mountVista` 加钩子 `step` / `frame`（同 `WalkHooks`），每个模拟步、每帧调 |
| 存档 | `td.game.v1` 读档时把日钟拨到存档时刻 | vista 也按演员表存档 `alignClock` 拨日钟。**两个都要当主钟**：以游戏存档为主，演员表跟着它（`reconcileClock` 照旧每步抄日钟） |
| 钱 | 右上 = 俱乐部的账 `g.s.cash`；`cast.money()` 是总监的零用钱 | main 右上 = `cast.money()`，main 的活（拎行李、换水、收杯子……）记进演员表。**改成一本账**：右上 = `g.s.cash`；main 的活走 `g.earn('core', 'chore.<活>', …)` + `host.chore(kind)`（S2 数熟练），收盘进发票 |
| 调试钩子 `window.__game` | 游戏层的（`s()`、`hour()`、`host`……） | **撞名**：clubgame 的 `__game`（`world()`、`toClub()`……）。合成一个对象，两边的字段都在 |

玩法代码里写死的 clubwalk 世界坐标要换：`jobs-grounds.ts` / `jobs-service.ts` 的 `VIEWS`（`inside` 框、`waitAt`）、`keys.ts` 的 `SPOT` / `PHOTO` / `DALE_BENCH`、`wishes-places.ts` 的 `PLACES`、`patrol-groups.ts` 的 `COURTS` 查表、`clinic.ts` 的 `clubcourts/layout`、`clubhouse/layout`、`CLUBHOUSE`、`stalls.ts` 的 `clubfood/layout`。一律改成"图 + 站位"。

### 2.2 台面模块（新）：把场景里的活搬到分图上

clubwalk 的活长在场景模块里（`clubclay/play.ts` 的拖垫、格子、水管；`clubdesk/play.ts` 的柜台……），游戏层只读 `probe`、写 `tune`、听 `onChore`。分图只有画面。做法：

- 新目录 `apps/sandbox/src/clubgame/stage/`：一个岗位一个文件（`clay.ts`、`desk.ts`、`food.ts`……）。输入：那张图的 `BuiltMap`（root、groundAt、站位、摆件）、`play`、vista 的 Kit。输出：`RegionJobs`（`step`、`probe`、`tune`、`onChore` + 原来多给的鸭子类型 `orders()`、`guest()`……）。
- 东西挂在那张图的 root 下（同 `stalls.ts` 往区域 root 加东西）；只有那张图在台上时 `step`。
- 红土要换掉 street 的平涂场面：`build.ts` 给一个口子，按 `Court.id` 拿到那块场面的网格（或让台面模块盖一层自己的红土面 + 格子）。
- `clubvista` 不认识游戏层（vista 只给钩子）；`clubgame/main.ts` 先 `mountVista`，再把台面模块和 `mountGame` 挂上去。`check:deps` 加一条：`clubvista` 不 import `clubgame`。
- 演出模块 `clubwalk/game/*` 搬到 `clubgame/present/`（`git mv`，保留历史），`clubwalk` 要不要还接着见问题 2。

### 2.3 演员表：`clubwalk/cast` → `clubsite/castui`

main 把演员表界面提到了 `clubsite/castui`，状态放进 `createCastStore()`。我们这边的 `CastMount` 比 main 多一圈游戏层要的口子。试合并（`git merge-tree`）时 git 认出了改名，我们的改动并进了 `castui/index.ts`（4 处冲突）。合并以后：

| 口子 | main 的 castui | 我们的 | 合并后 |
| --- | --- | --- | --- |
| `step` `frame` `suppress` `adopt` `open` `openRoster` `close` `money` `whoOf` | 有 | 有 | 有 |
| `whoById(id)` | **有**（life 用） | 没有 | 有 |
| `idOf` `person` `objOf` `bound` `favor` `nudge` `clock` `mute` `memories` `cardRow` `nameOf` `learn` `learned` `onTapPerson` `lineOf` | **没有** | 有 | 跟着合并进来；要验三处：① `nudge` / `learn` 写进 `store.state`（共用的盒子），不写自己那份；② `bound()` 只回当前图上的人（vista 的 `lives` 按 `visible` 认）；③ `clock()` 回的是对过日钟的那份（vista 关了演员表自己的秒表） |
| 找你的人 `CastState.seeking`、`provideSeekers`（main，life 报） | 有 | 我们是 `host.visits` 来访队列 | 并成一套，见第三节 |
| `mountCast` 的选项 | `store`、`lives`、`quiet`、`peek`、`focus`、`mats`、`scheme` | `commute` 等 | 以 main 为准；`commute`（clubwalk 的通勤）只在 clubwalk 给 |

`objOf(id)` 在分图上：人不在当前图 = null。来访、陪人、巡查都要处理"人在别的图上"（来访原地等、别的图上的人走 2.1 的出口指针）。

---

## 三、界面合并方案

### 3.1 规矩：locked 为准，我们的叠在上面

main 的 `locked.md`（第三、四轮）定死的照旧：右下三键同一种墨底板、动作键最右下、拿 / 放叠在动作键上、空槽留着；日钟环；纹素 2 px；草帽色只给"现在"、人物卡开着的那个人、"在找你"的小点；画面中间不放字和框（心情泡、互动小箭头、有活的泡除外）；出口不写字；进图不出地名；动作键只画图标；干活反馈 = 钱下面"图标 + 数字"；点人那一行保留；日钟下只有几点。

### 3.2 我们的东西：删、改、留

| 我们的（INTEG-2/3） | 处理 | 说明 |
| --- | --- | --- |
| 背包键 + 一排书（`bag.ts`、`setSlim`） | **删** | 右下只有三键 |
| 钱只在变时冒 | **删**（钱常驻，同 main） | 留"进账数字闪淡日黄、花钱闪红"那一下 |
| 日钟只在开门 / 收盘 / 变天时冒（`flashClock`） | **删**（日钟常驻） | `flashClock` 改成"点日钟"同样的效果：开门、收盘那一刻日钟下亮"第几天"（locked 12 本来就许换天时亮） |
| 点人的圆环 `host.ring` | **留** | 点人 = main 的那一行（小人头 + 名字 + 他一句，locked 11）**同时**他身边出圆环；圆环第一格从"对话"改成"人物卡"（他的话已经在那一行里了，省一下）；玩法的格子照旧 |
| 手的特写 `host.closeup` | **留** | 居中的模态层，开着时三键和日钟压暗 |
| 顶部窄条 `host.strip` | **留**，改位置 | 放在日钟和金币之间（同 locked 3 的地名位置）；`step` 那种只画图标 + 倒计时，不写步骤名（locked 9 的精神）；竖屏 390 宽两角之间约 230 px，窄条最宽改成 `min(56vw, 两角之间)`；点日钟亮地名时窄条让开 1.6 秒 |
| 完成小块 `host.done` | **改成 main 的 `hud.gain`** | 钱下面一行"岗位图标 + 金币 +n + 小星"，干活的地方冒一枚金币（locked 10）。接口 `host.done` 不变，里面换实现 |
| 当场一句 `host.say` | **留**，画法见问题 5 | 推荐：话进 locked 11 那一行（小人头 + 名字 + 一句），他头上出心情泡（带尾巴指着他）——字不进画面中间 |
| 发票收盘 | **留** | 用 main 的半屏纸卡（`sheet.ts` 的 `createSheet`）画，22:00 从底部升起；main 的活也一行行进发票 |
| 工具手势、拖东西到人身上、点东西直接开始 | **留** | 拿 / 放那一格按住拖（INTEG-3）并进 main 的拿 / 放格（main 只有 `press(pick.b, …)`，换成我们那段 pointer 逻辑） |
| 静场 `host.hush` | **留** | 静场时三键不藏（locked 1），只是不能开名册 / 地图（按了没反应、按钮压暗） |
| `?gamehud=old` | **删** | 只剩一套界面 |

### 3.3 背包里的书搬到哪

| 书 | 去哪 | 为什么 |
| --- | --- | --- |
| 人物簿 | **名册键**（main 的"今天的人"看板） | 本来就是一回事 |
| 地图 | **地图键**（main 的像素小地图） | 同上 |
| **钥匙串** | **地图键**：小地图卡底下一排拿到的钥匙；锁着的地方在那张图的牌子上画一把小锁，开了换成那样东西的剪影 | 钥匙 = 地方开没开，看地图就看到；不加按钮 |
| **进度本** | **名册键**：看板第一格固定是总监自己的小人头；点它 = 总监的人物卡，第一层是进度本（岗位熟练、朋友、钥匙数，没碰过的写 ???） | 进度是"你是谁"，放在人物卡里最顺；不加按钮 |
| **日志** | 总监人物卡的**第二层**（卡顶的小箭头，同别人的第二层） | 因果日志是"你做过什么"；准则 3 要看得到，又不常看 |
| 巡查的平板（S5） | **手里的东西**：经理交给你以后它是一件手持物，拿着时叠在动作键上面的拿 / 放格里（locked 1）；点那一格 = 拿出 / 收起 | 平板本来就是"手里的东西"，不是书 |

`hud.addButton` 不再往右下加键（三键定死）；留着只给调试。`keys-ring.ts`、`patrol.ts`、`mount.ts` 里的 `addButton` 按上表改。

### 3.4 世界符号和 main 的泡、点、边缘指示统一成一套

现在两套：我们的注意力预算（头顶 ≤ 3、边缘 ≤ 2；符号 = 物品图标 / ! / ? / $）；main 的"有活的泡"（`play.bubble` 的 `chore:` `machine:` `luggage` 键，15 纹素实心带尾巴、慢慢跳，同屏 ≤ 3）+ "在找你"（画面里头顶草帽色小点、画面外屏幕边小人头、名册键右上的点、小地图那张图打点）+ 屏幕边的活指示。

合成：**一个预算，main 的画法。**

| 意思 | 谁报 | 画法（统一后） |
| --- | --- | --- |
| 这儿有活 / 这人要这样东西（物品图标） | 玩法 `attention.mark(…, 物品图标)`；main 的 life / chores 的 `play.bubble('chore:…')` 改成走 `attention.mark` | main 的"有活的泡"（实心、带尾巴、慢慢跳）里画物品图标 |
| 有人找你（!） | `host.visits` 一个队列；main life 的找你的人（`seeksOfDay`）改成往 `host.visits` 推 | 画面里：头顶草帽色"!"（locked 4 许草帽色给"在找你"）；画面外：main 的屏幕边小人头（点了走过去）；在别的图上：名册键的点 + 小地图打点。**一次只放一个、间隔 20 游戏分钟**用我们的；"他还会等多久"用 main 的倒计时边框 |
| 有话说 / 传闻（?） | `host.rumors` | 有活的泡里画 "?" |
| 有钱可收（$） | S9 钱柜、招牌 | 有活的泡里画 "$"，泡的尾巴指着钱柜 |
| 画面外的东西 | 预算的边缘指针 ≤ 2 | main 的屏幕边指示（`makeEdge`），活的图标；**在别的图上**：不画屏幕边，改成当前图通往那张图的出口门上冒一个小箭头 + 目的地剪影（main 的 `waysign`），离多远都出 |

预算的上限照旧（头顶 3、边缘 2），来访优先 50。main 的 `isJob` / `isSeek` 那段读 play.bubble 的逻辑删掉，界面只从预算拿。S3 的大箭头（`s3:arrow`，`own: 'both'`）去掉，改用上面"出口门上的小箭头"。

### 3.5 动作键的规矩照旧

动作键给离总监最近、和手里工具相关的那件（INTEG-2 第 10 节）；游戏层动作 priority 3。动作键只画图标，名字长按才出（locked 9）。来访不占动作键。

---

## 四、分波计划

一波一个分支、一个 worktree；lead 合并、跑全套检查、截图看过再开下一波。**同时最多两个代理开浏览器截图**（clubvista.md 记过：七个一起开机器负载 170–250，截图超时）。

通用验收（每一波都要）：
- `pnpm check` 全过；`pnpm test` 的条数不少于合并前（合并前先记下这个数）；`clubsite/game/*.test.ts`、`integ*-logic.test.ts`、`clubsite/play/integ3.test.ts` 全过、不改断言。
- 手机竖屏 390×844 截图，12 点 + 22 点各一套，本地 `~/workspace/tennis-director-refs/stier/port/<波>/`。
- 真触摸（CDP `Input.dispatchTouchEvent`）：轻点 < 300 ms 且挪 < 12 px；按住 ≥ 140 ms 或挪 > 12 px 才算按住 / 手势。脚本里不用鼠标、不用调试钩子替玩家点。
- 控制台报错 0。
- 画面中间 60% 的字和框 = 0（`hudshots.mjs … ui live`；心情泡、有活的泡、圆环、特写开着的那几帧除外）。
- 屏上文字占比（`lesstext.mjs`）静止帧 ≤ 1.2%（main 现在 0.89%）。
- 三键在、≥ 44 px；动作键空槽留着。
- `vistawalk.mjs` 67 条路线全走通；`unify.mjs` 全过。
- 每个玩法："一件事从看见到做完"的点按数 ≤ 4（脚本数）。

### 第 0 波：合 main（以 locked 为准）

- **谁**：MERGE 代理（或 lead 自己）。
- **改哪些**：在 `feat/sasquatch-s-tier` 上 `git merge origin/main`。7 个文件 22 处冲突：`clubsite/hud/index.ts` 10、`clubsite/castui/index.ts` 4、`castui/pxcard.ts` 2、`hud/i18n.ts` 2、`clubwalk/walk.ts` 2、`hud/style.ts` 1、`clubsite/play/control.ts` 1。
- **怎么解**：
  - `hud/index.ts`：按钮的底板、`bare()` 图标、名册键的找你小点、`gain`、`coinPop` 用 main 的；`iconSpriteOf`（玩法登记的图标）、`pop` 收字符串图标、`addButton`、拿 / 放格的拖东西用我们的（两样都要：main 的底板画法 + 我们的 pointer 逻辑）。钱的绘制用 main 的 `moneyTx`，把"进账闪一下"挪过去。
  - 这一波**不删**背包（clubwalk 的游戏层还在用）；vista 不开 `setSlim`，背包代码不跑。删在第 2 波。
  - `castui/*`：两边的字段都留（2.3 的表）；`pxcard.ts` 的游戏行（`cardRow`）接进 main 的卡。
  - `walk.ts`：main 的 `WalkHooks`（canvas、active、castStore、mapButton……）+ 我们的 `mountGame` 调用都留。
  - `control.ts`：main 的 `camera.lean` + 我们的 `tool` / `tapToUse` / `onTap` / 手势都留。
- **验收**：通用的那几条 + `clubvista.html` 和 main 一模一样（`vistashot.mjs` 九张图逐像素比，差 < 0.5%；`lesstext.mjs` 0.89%）；`clubwalk.html` 的 S 档脚本照旧过（`smoke`、`integ`、`integ2`、`integ3`、`jobs-grounds`、`jobs-service`，门槛同各自 md）。
- **工作量**：中。**风险**：中（`hud/index.ts` 两边都大改过；castui 的改名合并要逐个口子验）。

### 第 1 波：游戏层挂进 clubgame / clubvista（还不搬玩法）

- **谁**：GAME-VISTA 代理。
- **改哪些**：
  - `clubvista/world.ts`：`VistaHooks` 加 `step`、`frame`、`ready(api)`；返回值交出 `kit`、`built`、`onMap`；顶岗时 life 要能"让开一块地"（给台面模块的口子：`life.reserve(map, rect, on)`）。
  - `clubvista/text.ts`：`CAST_SCENE` → 一张图几个场景（1.5）。
  - 新 `clubgame/stage/index.ts`（台面模块登记表，先是空的）、`clubgame/host-vista.ts`（照 2.1 拼 `MountGameOpts`：region、anchor / anchorMap、onMap、assetCtx、makePerson）。
  - `clubwalk/game/*` → `clubgame/present/`（`git mv`）；`anchors.ts` 换成"图 + 站位"+ 老名字的别名；`mount.ts` 加 `onMap`。
  - 一本账：HUD 的钱 = `g.s.cash`；`clubvista/chores.ts`、`life.ts` 的进账改成 `g.earn` + `host.chore`（活 → `ChoreKind`：拎行李 `valet.bag`、换水 `water.refill`、收杯子 `food.tray`、扫底线 `stadium.sand`、捡球 / 补球筐 `courts.balls`、补发球机 `courts.machine`；摇网、补毛巾在 `types.ts` 加两种）。
  - 一个钟：`day.speed = 60`；游戏存档为主钟。
  - `window.__game` 合成一个。
  - 这一波 `PRESENTERS` 只挂公共设施（点击路由、预算、来访、传闻、圆环、特写、窄条、发票、手势），九个玩法的演出模块先不挂（它们会往写死的 clubwalk 坐标上建东西）。
  - `stplay.mjs` 加 `PAGE=clubvista.html`；`integ.mjs`、`integ2.mjs`、`integ3.mjs` 搬一份到 vista（`scen/vista-integ*.mjs`）。
- **验收**：通用的 + `clubvista.html?gamereset=1` 从 6:30 跑到 22:00（1 秒 = 1 游戏分钟），22:00 出发票（有 main 的活那几行）、第二天 6:00 接着；刷新页面读档时刻对、钱对；`vista-integ*.mjs` 照 integ.md / integ2.md / integ3.md 的表全过（头顶 ≤ 3、边缘 ≤ 2、连按动作键 30 下误开人物卡 0、圆环 ≥ 44 px、特写勾 / 签 / 拖 / 拧、静场）；`lifeday.mjs` 每张图没有人卡住超过 6 秒（速度换了以后重量门槛）。
- **工作量**：大。**风险**：高（两个钟、两本账、两份存档要变成一份；`life.ts` 和游戏层都想管人）。

### 第 2 波：界面合并（和第 1 波并行）

- **谁**：UI 代理。
- **改哪些**：`clubsite/hud/index.ts`（删背包和瘦身、窄条位置、`done` → `gain`、`say` 画法、找你的点换 "!"、有活的泡从预算拿）、`hud/bag.ts`（删）、`hud/kit2*.ts`、`hud/closeup.ts`（开着时压暗三键）、`clubsite/castui/pxboard.ts`（看板第一格 = 总监）、`castui/pxcard.ts`（总监的卡：进度本 / 日志两层）、`hud/minimap.ts` + `clubgame/worldmap.ts`（钥匙串那一排、锁、!、$ 打点）、`hud/waysign.ts`（别的图上的目标 → 出口门上的箭头）、演出层的 `integ-attention.ts`、`integ-visits.ts`、`integ2-ring.ts`。和第 1 波的分界：第 1 波只碰 `clubvista/`、`clubgame/host-vista.ts`、`clubgame/stage/`、`mount.ts`；`integ-*` 归第 2 波。
- **验收**：通用的 + 开局右下正好 3 个键；画面里来访的人头顶 "!"（草帽色）、画面外屏幕边小人头、在别的图上名册键有点；有活的泡 / 来访 / 传闻 / $ 同屏合计 ≤ 3；`?hudsheet=1` 的盲猜不掉（≥ 74%）；`castui/icons.test.ts`、`hud.test.ts`（界面彩度不超过草帽）过；`panelshots.mjs` 总监的卡第一层 / 第二层截图；点人 → 一行字 + 圆环 1 下，开人物卡 2 下。
- **工作量**：中。**风险**：中（locked 和 review-3 有几处方向相反：第五节问题 5）。

### 第 3 波：一条一条搬玩法

每条一个代理，在第 1、2 波合进来以后开。每条都要：
1. 台面模块（要的话）写在 `clubgame/stage/<岗位>.ts`；演出模块里的坐标换成"图 + 站位"；
2. 它自己的试玩脚本搬到 vista（`scen/vista-<玩法>.mjs`），门槛同它的 md；
3. 它 md 里"每件事点几下"那张表在 vista 上重数一遍（≤ 4）；
4. lead 按 pixel-scene 的美术方向自评一遍再报（新加的摆件过 `stats.mjs` / `lum.mjs`）。

| 顺序 | 玩法 | 代理 | 去哪 | 主要的活 | 量 | 风险 |
| --- | --- | --- | --- | --- | --- | --- |
| 3a | 红土一班 | CLAY | street | 红土格子 / 材质 / 拖垫 / 刷 / 水管 / 洒水器搬成台面模块，东西向 → 南北向；卷盘挪位；life 一班时让开场子；老场地工雷要在 6–8 点出现在 street | 大 | 高（红土材质和格子是 clubclay 里最重的一块；场下沉 −1.1，手指画路在坡上要测） |
| 3b | 前台一班（+ 拎行李并进来） | DESK | arrive | 柜台上的毛巾 / 水杯、毛巾车、签到夹板纸、认人；队改形；main 的行李活并进来 | 中 | 中 |
| 3c | 餐车一班 | FOOD | plaza 东南（问题 4） | 两个窗口、单子串、热冷杯、加两张桌、保温灯 / 冰桶 / 冷柜 / 员工 | 中 | 中（竖屏两个窗口要同时看得到） |
| 3d | S5 巡查 | PATROL | street + academy | 三组换位置；跨图指针；平板改成手持物 | 中 | 中 |
| 3e | S9 摊位 | STALLS | plaza（+ 问题 4） | 两个小院、六档的东西挂到图上；收钱抽屉特写照旧 | 中 | 低 |
| 3f | S6 穿线台 + 故障 | CLINIC | lobby + academy + street | 穿线机、黑板、寄存架；三样故障的位置；室内图的固定光 | 中 | 中 |
| 3g | S7 陪人 | WISHES | 全图 | **跨图跟着走**（life 加"随行的人"：转场时带过去，出现在入口旁） | 大 | 高（vista 的人一张图一批） |
| 3h | S3 钥匙 | KEYS | academy / oasis / court / plaza / practice | 俱乐部 4 处 + 3 处撞了的（问题 3）；钥匙串挂地图卡 | 中 | 中 |
| 3i | S8 听证会 + 镇上的 4 把钥匙 | RALLY | 看问题 1 | — | 看问题 1 | 看问题 1 |
| 3j | 关着的四个岗位、S4 赛事日 | 以后 | 1.2 的表 | — | — | — |

**能并行的**：
- 第 0 波一个人做，别的都等它。
- 第 1、2 波并行（文件分开，见第 2 波的分界）。
- 第 3 波：3a、3b、3c 三条台面模块各是各的文件，可以一起开（浏览器最多两个同时截）；3d、3e、3f 第二批；3g、3h 第三批（它们要等 3a–3c 把"图 + 站位"和跨图的口子用熟）。3d 要等 3a（红土场的时段）。

---

## 五、要用户拍板的问题

1. **镇子怎么办？** S8 听证会整个、钥匙里的总编 / 校队教练 / 对墙的孩子 / 酒牌 / 裁判证（4 把半）都要去镇上，分图里没有镇子。
   - 甲：到达图的公交站坐车去山谷（`valley.html` 当第二个世界接进来，像以前的"内场"：两块画布、两个 WebGL 上下文、第一次去要加载 1–2 秒）；
   - 乙：照分图的做法新画两三张镇上的图（市政厅 + 报社、学校 + 体育用品店、日出公园），一张图一个代理，大；
   - 丙：先不管，S8 和镇上的钥匙只在 `valley.html` 里玩；分图里这几把钥匙暂时拿不到（钥匙串里不出）。
   - 推荐：**现在丙，后面乙**。
2. **clubwalk 版本要不要留着对照？** 留着 = 演出模块要同时认两种世界（世界坐标 / 图 + 站位），每改一处改两遍。
   - 推荐：打一个标签（`stier-clubwalk-final`）留下最后能玩的样子；之后 `clubwalk.html` 默认不挂游戏层（`?game=0` 的样子），不再维护。
3. **钥匙要开的东西和分图上已经开着的撞了 3 处**：青训场的迷你场（教练带孩子）、练习场的练习墙、青训场的发球机。
   - 甲：把现成的锁起来（盖帆布、拉警戒带，人不来），拿到钥匙才开——"锁着 → 打开"的那一下有分量；
   - 乙：现成的不动，钥匙另开一样新东西（第三面墙、第二块迷你场），要多画。
   - 推荐：**甲**（main 的第三轮评判本来就嫌青训场、练习场"太满"）。
4. **吃的放哪？** 餐车一班（咖啡窗口 + 冷饮窗口 + 4 张桌）和 S9 的两个摊（汉堡拖车、饮料车，各要 4 × 4 米小院）原来都在"餐车院子 + 广场"，分图上都落在喷泉广场，东南角只有 14 × 14 米。
   - 甲：全放广场，广场东南角往外扩 8 米（改 `map-plaza.ts`，地图那条线做）；
   - 乙：餐车一班在广场东南角，饮料车在广场西北，汉堡拖车挪到歇脚的露台东头（和日落吧挨着）；
   - 丙：餐车一班挪到歇脚露台（要补一个冷饮窗口），两个摊都在广场。
   - 推荐：**乙**（广场是中枢、人最多；三样分两张图，竖屏不挤）。
5. **"当场一句"的字放哪？** locked 5 说画面中间不放字（心情泡除外）；review-3 第 6 条要反馈"当场看得见"。
   - 甲：话放进 locked 11 那一行（日钟下面：小人头 + 名字 + 一句，2 秒），他头上同时出一个带尾巴的心情泡（看得出是谁说的）；
   - 乙：照现在的白底小气泡带字贴在他头上（≤ 12 字），算 locked 5 的一个例外。
   - 推荐：**甲**（守 locked；人物卡、点人用的也是那一行，玩家只要看一个地方）。

---

## 附：试合并的冲突清单（`git merge-tree HEAD origin/main`，2026-11-28）

| 文件 | 处 | 两边各改了什么 |
| --- | --- | --- |
| `clubsite/hud/index.ts` | 10 | main：按钮墨底板 `plateCanvas` / `bare()`、名册键找你小点、`gain`、`coinPop`、`press()`；我们：背包 `createBag`、`keep`、`iconSpriteOf`（字符串图标）、拿 / 放格拖东西、钱闪色、`allBtns` |
| `clubsite/castui/index.ts` | 4 | main：`whoById`、`provideSeekers`、store；我们：游戏层的口子（2.3） |
| `clubsite/castui/pxcard.ts` | 2 | main：卡的画法；我们：`cardRow`、学到的认识 |
| `clubsite/hud/i18n.ts` | 2 | 两边各加了字 |
| `clubwalk/walk.ts` | 2 | main：`WalkHooks` 多的钩子；我们：`mountGame` |
| `clubsite/hud/style.ts` | 1 | main：底板样式；我们：背包、钱闪色 |
| `clubsite/play/control.ts` | 1 | main：`camera.lean`；我们：`tool`、`tapToUse`、手势 |

自动合并成功的：`.dependency-cruiser.cjs`、`clubsite/cast/types.ts`、`clubsite/hud/icons.ts`。

## 用户的回答（2026-11-28）

1. 镇子（S8 听证会、镇上的钥匙）：**先等**——另一个会话正在重做地图，等它做完再定。
2. clubwalk 版本：打了标签 `stier-clubwalk-final`（lead 定），之后 clubwalk 不再维护游戏层。
3. 钥匙和现成东西撞了的 3 处：**先锁起来，拿到钥匙才开**（甲）。
4. 吃的放哪：**先等**地图重做完再答。
5. "当场一句"：**头上白底气泡带字**（乙，算 locked 的一个例外）。

因为地图正在重做：先只做和地图无关的——第 0 波合 main（界面以 locked 为准，一起做掉第 2 波的界面合并）、第 1 波游戏层挂进分图。第 3 波逐条搬玩法等新地图落地再开。

## 第 0 波做了什么（WAVE0，2026-11-28）

`origin/main`（6f8c305）合进本分支，界面以 main 的 locked 为准，第 2 波的界面合并一起做了（只在 clubwalk 上；第 1 波才挂进分图）。
提交：合并 02037ba（22 处冲突怎么解写在提交说明里）、界面 8afaf5a、空动作键吞点按 e05d9a6，脚本和文档另一个提交。

| locked / 3.2 的表 | 现在 |
| --- | --- |
| 背包、钱只在变时出、日钟平时藏、`?gamehud=old` | 删了（`hud/bag.ts`、`setSlim`、`flashClock`、各玩法的老界面分支）；右下就是 [名册][地图][动作键]，日钟、钱常驻；钱变了照旧闪一下（淡日黄 / 红，0.7 秒） |
| 人物簿 / 地图 | 名册键 / 地图键 |
| 钥匙串 | 地图卡底下一排（`keys-ring.ts`：地图开着时贴在小地图下面；一把没有 = 不出）。**小地图牌子上的小锁没做** |
| 进度本、日志 | 总监自己的人物卡（`castui/pxself.ts`，`setSelfCard`）：名册看板第一格是草帽小人头；第一层进度本（8 个岗位、钥匙、朋友，不带数的条，没碰过 ???），第二层日志 |
| S5 平板 | 手里的东西：`hud.hand()`，叠在动作键上面的拿 / 放格里，点 = 拿出来 / 收起 |
| 点人 | main 的那一行（小人头 + 名字 + 一句）+ 圆环一起出，圆环第一格"人物卡"（玩法登记了 `talk` 的占第一格，人物卡挪后） |
| 世界符号 | 预算放行的交给 `hud.signs()`：main 的"有活的泡"（物品图标 / 草帽色 "!" / "?" / "$"）+ main 的 `makeEdge`；和 main 自己的"有活""在找你"合成一个预算（同一个人只画一个，头顶 ≤ 3、屏幕边 ≤ 2）。main life 的"找你的人"没改成来访（第 1 波） |
| `host.done` | main 的 `hud.gain`（钱下面一行"岗位图标 + 金币 +n + 小星"，总监头上冒一枚金币） |
| 顶部窄条 | 日钟和钱之间，宽 ≤ min(56vw, 100vw − 172px)；`step` 只画图标 + 倒计时；点日钟亮地名时让开 1.6 秒 |
| 手的特写 / 静场 | 特写开着时三键、日钟压暗；静场时三键不藏，名册、地图压暗不响应（`hud.lock`） |
| 当场一句 | 照旧头上白底气泡带字（用户定的例外），字换成点阵中文字；`pxfont` 子集多扫 `clubwalk/game`、`clubsite/game`（1802 → 2002 字，60 KB） |
| 发票 | `kit.sheet` 本来就是 main 的半屏纸卡（`pxs-sheet`），只去掉老收盘卡 |

另外：游戏层开着时（`body.game-on`）空着的动作键也吞点按（main 的空槽不接点按，拇指连按会把总监点走）；
clubgame 的内场 `mountWalk` 传 `game: false`（第 1 波之前内场不挂游戏层，免得两边都写 `window.__game`）。

验收：clubvista 九张图 12 点竖屏 / 横屏和 main 逐像素比 0.000%（`vistashot.mjs`）。clubwalk 的 S 档脚本（`stplay.mjs`）和合并前（95b7360）同一批对照跑过。
脚本改了：背包 → 名册 / 地图键 / 拿放格（`integ2`、`keys`、`patrol`）、头顶标记的选择器（`integ`）、完成一单的记法（`jobs-grounds`）、
连按空动作键不算进"一单几下"（`clinic`）。

## 第 1 波做了什么（WAVE1，2026-11-29）

先把 `origin/main`（#57：餐车院子、会所三层、俱乐部 ↔ 小镇）合进本分支（两处冲突，写在合并提交里：valley 的游戏层口子搬进 `valley/game-hooks.ts`、
clubgame 的 `game: false` 从删掉的内场挪到小镇）。再把游戏层挂进整个游戏 `clubvista.html`（clubgame）：**只挂公共设施，九个玩法不挂**（`presenters: []`）。

| 要的 | 怎么做的 |
| --- | --- |
| 一个钟 | 分图的天光是主钟，`day.speed = 60`（1 现实秒 = 1 游戏分钟，`mountGame` 照旧设）。游戏存档为准：读档拨好日钟以后 `clockSet` 把演员表的钟拨到同一刻（往回也拨）。小镇里：小镇的天光每步抄给分图的天光，再推游戏层（`GameMount.step(dt, away)`：钟、玩法的 onStep、存档照走，来访、传闻不走）；换世界时 `carryDay` 连钟速一起抄。`?gamereset=1` 连演员表一起清 |
| 一本账 | 右上的钱 = `g.s.cash`（分图 `VistaHooks.money`、小镇 `ValleyOpts.money` → `WalkHooks.money`）。main 的活（`life.ts` 的 `reward`，含 `chores.ts`、`foodChores`）和"找你的人"的小费走 `VistaHooks.earn` → `g.earn('core', 'chore.<活>', 发票那一行, 钱)` + `host.chore(kind)`（S2 数熟练；对照表 `host-vista.ts` 的 `CHORE_OF`，`types.ts` 加了 `stadium.net` 摇网、`towel.cart` 补毛巾车）。演员表的钱只剩总监的零用钱（请客、送礼）。收盘发票里有 main 的活那几行 |
| 一份存档 | 游戏存档（`td.game.v1`）每 5 秒存的那一刻，演员表的共用盒子（`td-cast-v1`，好感、记忆）一起存；`pagehide` / 切走 / 换世界也存一次 |
| GameHost 在分图里 | `clubgame/host-vista.ts`：`anchor('<图>:<站位>' / '<图>:court:<场>' / '<图>:<摆件>' / 'town.*')`，老名字是别名（`ALIAS`），**只在总监那张图 / 那个世界给坐标**；新口子 `anchorMap`、`map`、`onMap`（换图 = vista 的 `onMap`，换世界 = `worldChanged`）、`camera`。`makePerson` = 分图 Kit 的 player / kid + castui 的换装；`assetCtx` = 分图 Kit 的 `ctxFor`；`cast` = 分图挂的 castui；`region()` = null（台面模块第 3 波）。`mountVista` 加的钩子：`step`、`frame`、`money`、`earn`、`seekBubbles`；返回值多了 `built`、`curMap`、`kit`、`scheme`、`onMap`、`camera`、`cameraMeters`。`check:deps` 加了 `clubgame-is-top`（谁也不 import clubgame） |
| 找你的人 → 来访 | main life 的 `seeksOfDay` 不再自己画"！"（`seekBubbles: false`），每个人推进 `host.visits`（一次放一个、间隔 20 游戏分钟、头顶 "!"）；点他 = `life.meetSeeker`（好感、小费进账、记一笔）+ 开他的人物卡。画面外 / 别的图上的提示照旧用 main 的（屏幕边小人头、名册键的点） |
| 演员表 | `CAST_EXTRA`（`clubvista/text.ts`）：球场街南边的匹克球场 = clubpickle，到达图下半屏的停车场 = clubpark（代客亭边的 = 代客泊车 `#0`）；`prepareLife` 用掉的人位按场景记、几张图共用（会所三层、练习场 / 青训场不再出同一个人）；人身上 `userData.castScene`，castui 的 `Binder` 认它。达斯蒂（汉堡拖车）#57 起在餐车院子 |
| 调试钩子 | 一个 `window.__game`：游戏层的 `game / host / kit / s() / emit / integ* / reset` + clubgame 的 `world / where / busy / toTown / toVista / map / iris / vista / town / timing / state / clock` + `hour(h)`（拨在台上那个世界的天光）、`camera(m, reason)` |
| 内场 clubwalk | 不变：clubwalk.html 单页照旧挂全部玩法（`presenters: PRESENTERS` 现在由 walk.ts 传，`mount.ts` 不再 import 玩法）；clubgame 里没有内场了 |
| 四个小默认 | ① 空动作键吞点按：游戏层挂上就有（`body.game-on`），分图、小镇都生效；② 圆环第一格画"一张人物卡"（新图标 `card`，名册键还是两个人）；③ "!" 墨色、泡边草帽色（`hud/index.ts` 的 `signBubble`）；④ 点人：他的话只出在头上的白气泡里（`host.say`），日钟下那一行不出（castui：游戏层接了点人就不 `peek`） |
| 镜头（用户 2026-11-29 加的） | 分图平时一屏短边 7 米（竖屏 = 宽，横屏 = 高；`metersPerTexel ≈ 0.0179`），跟着总监；`host.camera(米 \| null, reason)` 要远一点，几个同时要取最大的，对数插值 0.4 秒过去；`camera.lean`（往图的焦点偏）只在 ≥ 12 米时起作用；近镜头时镜头范围往外放（总监走到图边的门口离画面边 ≥ 1.6 米，不然门在画面外、手指没地方按）。`MapDef.portraitZoom`（× 0.045 的倍数）删了，换成可选的 `camMeters`（这张图平时多远），默认 7。`?camm=` 改默认、`?zoom=` 照旧直接给 |

验收（`tools/scen/vista-game.mjs`，数字见交付报告）：走一圈（到达 → 广场 → 会所 1F → 2F → 1F → B1 → 1F → 餐车院子 → 中心球场 → 到达 → 公交去小镇 → 公交回来）只点地面，每段钟跟真实时间走、钱不变；
空动作键连按不把总监点走；点人出圆环 + 头上一句；来访 "!" 点开；窄条、特写、当场一句；main 的活进账 → 22:00 发票有那一行；刷新钟、钱、好感对得上；12 张图开局总监都在画面里（7 米）。

**7 米下场景显得空**（用户说这一波不管美术，记下来）：一屏只框进一个柜台、一段路；餐车院子、中心球场这种大图走起来像在一片空地上。另外近镜头时图边外露出一截（室内图是黑的）。

## 第 1 波后的世界对照（#57 之后）

#57 加了三样：**餐车院子**（`food`，28 × 40 米，会所 1F 东门 ↔ 中心球场西口之间；三辆车 + 汉堡拖车 + 鲜果水车 + 冰棍三轮 + 奶茶三轮 + 吉事果车，木凉棚下三排长桌，南边野餐桌）、
**会所三层**（1F `lobby` = 大堂 + 商店 + 穿线机 + 咖啡吧；2F `house2f` = 会员层：前台、保险柜、宴会厅、厨房、吧台、休息区、露台；B1 `houseb1` = 健身房：器械、跑步机、洗衣房、冰浴）、
**小镇**（`valley/town.ts` 的 gate 模式：到达图南边公交 / 开车去；默认开着"小镇"那片市中心，学校、公园锁着）。

| 玩法 | 去哪（#57 之后） | 有了吗 | 还缺 |
| --- | --- | --- | --- |
| 红土一班 | 球场街 `street`（不变） | 场有 | 台面模块（格子、拖垫、水管）；开工 `host.camera(17.5, 'clay')` |
| 前台一班 | 到达 `arrive`（不变） | 柜台有；main 的"拎行李"已经进账（`valet.bag`） | 台面模块 |
| **餐车一班** | **餐车院子 `food`**（原来挤在喷泉广场东南角，问题 4 的那一半有答案了）：咖啡车 = 热饮窗口，奶茶三轮 = 冷饮窗口，凉棚下三排长桌 + 南边三张野餐桌 = 座位（远多于 6 张单要的 4 张） | 窗口、桌子都有；main 的 `foodChores`（倒垃圾、收托盘、补货、高峰出餐）已经按 `food.trash / tray / stock / serve` 进账 | 台面模块（单子串、热冷杯、保温灯、冰桶）；main 的四件活和一班的活要合成一套（见问题 W1-1） |
| S9 摊位 | 汉堡拖车 = 餐车院子西列的银色汉堡拖车（达斯蒂在里面）；饮料车 = 见问题 W1-1 | 车有 | 每个摊 4 × 4 米的小院：汉堡拖车南边是补货堆 / 回收台，要挪 |
| S6 穿线台 | **会所 1F**：穿线机 `lobby:stringing`（11.7, 9.2）、收银 `till`、球拍墙 `racket-wall`；寄存架 = 1F 的 `cargo-boxes` 一带 | 有 | 小黑板、寄存架摆件；故障三样照旧（发球机：青训场 / 练习场；记分牌：球场街的翻牌；喷雾管：青训场家长区） |
| S6 故障（新的可选） | B1 健身房的跑步机（main 已经有"修跑步机"的活 `treadmill-fix`） | 有 | 可以当第四样故障，或者留给 main 的活（问题 W1-3） |
| S7 陪人 | 多了三处能陪的地方：2F 吧台 / 露台、B1 冰浴、餐车院子长桌 | 有 | 跨图跟着走（第 3 波） |
| S3 钥匙（俱乐部 4 把 + 撞了的 3 处） | 照第一节；撞了的 3 处先锁起来（用户答了） | — | 锁着的样子（帆布、警戒带） |
| 酒牌 `liquor`（日落吧） | 原来放歇脚露台东头；#57 以后 **2F 露台**（`house2f:terrace-rail` 一带，已经有伞、躺椅、吧台）更像"日落吧" | 地方有 | 问题 W1-2 |
| S8 听证会 | **小镇市政厅**（`town.cityhall`，店内 `cityhall`；听证会布景 `valley/rally/stage.ts` 已经在小镇里登记） | 有 | 演出模块在小镇里跑要小镇那份 play / scene（现在 GameHost 只给分图的）：第 3 波给 host 一个"在小镇时"的口子 |
| 镇上的钥匙 | 总编 = 报社 `town.paper`（市中心，开着）；校队教练 = 学校 `town.school_coach` / `school_event`（**学校那片锁着**）；对墙的孩子 = 公园 `town.kid`（**公园锁着**）；酒牌 = 市政厅 `town.cityhall`；体育用品店 `town.sports` 开着 | 地方有 | 学校、公园在游戏里默认锁着（问题 W1-4） |
| S5 巡查 | 球场街 + 青训场（不变）；开查 `host.camera(17.5, 's5')` | 有 | 跨图指针 |

要用户点头的：

- **W1-1 餐车院子里谁是谁**：推荐 餐车一班 = 咖啡车（热）+ 奶茶三轮（冷）+ 凉棚长桌；S9 = 汉堡拖车（达斯蒂）+ 鲜果水车（饮料车）。main 的四件活（倒垃圾、收托盘、补货、高峰出餐）做成餐车一班里的活（一班之外照旧偶发）。
- **W1-2 日落吧放哪**：推荐会所 2F 露台（有吧台、伞、躺椅，夜里有灯），不再放歇脚露台。
- **W1-3 跑步机**：推荐留给 main 的活（B1 的"修跑步机"），不进 S6 的故障（S6 的三样都在球场边，和穿线台一个主题）。
- **W1-4 小镇的学校、公园**：游戏里默认锁着。推荐：钥匙那条线自己开（拿到"去学校问问"的线索那天学校那片解锁），不默认打开。
- **W1-5 镜头 7 米**：近镜头时图边外露出一截（室内图是黑的，见截图），要不要改成"门口那一侧不夹、别的边照旧夹"；大图在 7 米下很空，美术要不要按 7 米再过一遍。

## 用户的回答（2026-11-29，第 1 波后）

- W1-1 餐车院子：餐车一班 = 咖啡车（热饮）+ 奶茶三轮（冷饮）+ 长桌，main 的四件吃的杂活并进这一班；合伙摊位 = 汉堡拖车（达斯蒂）+ 鲜榨果汁车。
- W1-2 / W1-3 / W1-4：日落吧（酒牌钥匙）放会所 2F 露台；会所 B1 跑步机坏了留作 main 的杂活（不归球员门诊）；小镇的学校和公园默认锁着、靠钥匙任务打开。
- W1-5：出口箭头和室内黑边马上修；场景加密跟「球员门诊」一起从会所三层做起，再扩到别的图。
- 另：穿线台 S6 由「球员门诊」取代（照医生的一天，`docs/design/research-sneaky-sasquatch-interaction.md` 丙篇）；镜头默认 7 米、按任务拉远。

## 近镜头的两处修（CAMFIX，2026-11-29，W1-5 的回答）

| 毛病 | 改法 |
| --- | --- |
| 出口小箭头太多（7 米下屏幕边一次五六个） | `clubsite/hud/waysign-logic.ts` 的 `pickWays`：近镜头（< 12 米）只给画面里看得见的出口（近的先），不够再补最近的一个画面外的（9 米以内），**同屏最多 2 个**；玩法拉远（`host.camera`，≥ 12 米）照旧：9 米以内的都出。箭头本身的画法没动 |
| 室内图贴边露黑 | `clubvista/cover.ts`：室内图的镜头范围按台面算 —— 东西到外墙外沿，南北从开局那一行往上下扫，整行都有台面盖着（按 45° 俯视算墙头、楼下的球场）才算进来；镜头夹在里面，比一屏窄的方向居中；镜头随楼梯平台抬高时范围跟着挪。墙外的出口（1F 正门、东门、后门）触发点挪到范围边上的门洞里（`exitIn`），不然门在画面外够不着。室内图的 `MapDef.view` 不再用。室外图照旧往外放（地面台面本来就铺得比 view 大，12 点量过 0% 黑） |
| 来访的 "!" 被他的话压住 | `kit2.sayBox(人)` 给出那句话的框，`HudSign.avoid`（`integ-attention` 填）：泡叠上了就挪到气泡上面 |

代价：会所 1F 的三道门在近镜头下只看得到墙上的门洞，门外那一角（广场石板、餐车院子的伞、泳池池边）出了画面；正门在画面最下沿。
验收：`tools/scen/camfix.mjs`（十二张图 × 每个出口 + 四条边，箭头数、纯黑占比；拉远时箭头数；来访 + 一句不叠）。
