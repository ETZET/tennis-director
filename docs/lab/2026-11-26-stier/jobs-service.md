# S1 顶岗 + S2 熟练：服务四岗（代客、前台、匹克球、餐车）· JOBS-B

大脚怪 S 档的 S1、S2（[shortlist](../../design/research-sneaky-sasquatch-shortlist.md)）做进 `clubwalk.html` 的四个服务场景。
前台做得最深；代客、匹克球、餐车第 1 版先接通。

## 怎么玩（玩家视角）

- **高峰**（`posts-service.ts` 的 `rush`）一到，那个场景自己忙起来，不弹菜单：
  前台 7:00–8:30 / 17:00–18:30，队伍从柜台排出大门；代客 7:30–9:00 / 16:30–18:00，每轮多来两辆落客的车；
  匹克球 8:30–10:00 / 18:00–19:30，来打球的人变密、拍架插满；餐车 11:30–13:00 / 18:30–20:00，塔可车排长队、"人手不够！"。
  上方冒一行（"前台排队了"），岗位头顶挂一个小环，转一圈 = 高峰还剩多少。
- **上岗**：走到岗位上（柜台转角里、落客点 / 代客台、匹克球围场里、塔可车窗口后面），或者高峰里在那儿干完第一件活。总监头上冒"上岗"，
  左上日钟下面一条：这一班走了多少 + 每一项现在几颗星。一个高峰只顶一班，一天两班（早、晚各一）。
- **干活**：每干完一件活头上冒 `+1`（带活的图标）。没做好只少拿钱，不会失败。
- **结果卡**（拇指区，6 秒自己收）：总星、每一项的星、主活熟练到哪（`17/20`）、进账。
- **熟练**：同一样活干到 5 / 20 / 60 件，大图标从上落下（`kit.stamp`），场景里跟着变（见下面的表）。
- **教员工**：主活到第 3 档、钱够 300：那张结果卡多一个"教一个人"。教了以后岗位上真的站着一个员工（教练那身衣服），
  总监不在时他替你干，干得比你慢、比你粗；每天收盘扣工资。

各岗位的活：

| 岗位 | 一班里干什么 | 评分看什么（`probe`） | 第 2 档起多看 |
| --- | --- | --- | --- |
| 前台 | 签到（动作键）、台面没毛巾去毛巾车拿一摞放回台面 / 递给等着的人、水站空了换桶 | `wait` 队尾站了多久 + 队多长；`supplies` 台面毛巾、水、有没有人干等毛巾 | `names` 会员一走到柜台 3 秒内就签上（"叫得出名字"，冒"♥ 记得我！"） |
| 代客 | 落客点接钥匙 → 挂到岗亭；取车的人来了去岗亭摘钥匙 → 递给他；推满了的球包车送进门 | `wait` 会员拿着钥匙干等多久 + 车道上堵的车；`gentle` 推着球包车撞上人 / 车的次数（25 秒内，出租车的"撞东西掉星"） | `right-key` 取车的人一到代客台多快拿到钥匙 |
| 匹克球 | 拿摇把把 1 号场的网摇紧（网打一阵就松）、捡球器推散球 → 倒进球篮、撑伞、换水桶 | `idle-court` 有人排队时 1 号场开没开；`balls` 场上散球 | `shade` 伞撑没撑 |
| 餐车 | 上塔可车窗口后面按住"出餐"（快一倍）；跑腿：坐着的客人要"热咖啡！/冰水！"→ 去咖啡车 / 鲜果水窗口取 → 端过去 | `speed` 塔可车的队；`temp` 送到时还热 / 还冰（R Corp 的跑腿：端得越久越不对，送错只算三成，45 秒没送到算 0） | `tidy` 脏托盘、垃圾桶 |

取舍（准则 2）：早上前台和代客的高峰撞在一起，傍晚四个接连撞，总监一次只能顶一个；顶着前台就顾不上代客的车堵在门口。
餐车里跑腿要从车里下来，下来塔可车就慢一半。员工省事但每天扣工资、干得慢；自动化（签到机、毛巾架、叫号机、挡球网）盖不满，总有一块要人。

## 场景探针和参数（README「场景探针和参数」那张表的四行）

`here` = 总监在不在岗位上（1 / 0），演出用它判断"走到岗位上 = 上岗"。每个场景还收 `<岗位>.rush`（0/1，游戏钟的高峰）、`<岗位>.staff`（0/1）、`<岗位>.day`（第几天）。

| 场景 | probe 的键 | tune 的键 | onChore 报的活 |
| --- | --- | --- | --- |
| clubdesk | `here` `wait` `supplies` `names` | `desk.rush` `desk.staff` `desk.serveDur`（扫码枪：签到 1.0 → 0.45 秒，台面上多一把扫码枪）`desk.armful`（大毛巾车：一摞 3 → 5 条）`desk.names` `desk.kiosk`（自助签到机：门里一台，每 8 秒队里第三个人去机器上签）`desk.coldTowel`（搭冰毛巾的人少喝一半水）`desk.rack`（自取毛巾架：去水站的路上，6 条，15 秒补 1 条） | `desk.checkin` `desk.towel` `water.refill` |
| clubpark | `here` `wait` `gentle` `right-key` | `valet.rush` `valet.staff`（员工站在代客台边，落客的人 2.5 秒内接钥匙挂上）`valet.keyBoard`（接 / 挂 / 摘钥匙快一倍）`valet.memory` `valet.caller`（取车的人等 8 秒，叫号机让他自己去拿，15 秒一个）`valet.trolleySpeed`（快轮球包车）`valet.bellhop`（推车满了 10 秒门童自己送） | `valet.key` `valet.bag`（一个包一件） |
| clubpickle | `here` `idle-court` `balls` `shade` | `pickle.rush` `pickle.staff`（员工站在绞盘边，网松了自己摇，12 秒）`pickle.day`（换天：伞收起、网松、又一地球）`pickle.crankSpeed`（快摇把 1.8、棘轮绞盘 3 + 网松得慢一半）`pickle.rackBoard`（叫号牌：高峰来人少四分之一）`pickle.pickerWidth` `pickle.ballBoy` `pickle.sideNet`（每天散的球各少一半） | `pickle.net`（从停用摇到绷紧才算）`pickle.balls`（倒一篮）`pickle.umbrella` `water.refill` |
| clubfood | `here` `speed` `temp` `tidy`（另有调试用的 `order` `orderX` `orderZ`） | `food.rush` `food.staff`（员工站在塔可车窗口里，出餐 1.5 倍）`food.heatLamp`（跑腿凉得慢一半）`food.orderPad` `food.window2` `food.trayMax`（托盘一次 4 → 6 → 8 只）`food.birdNet` | `food.serve`（帮忙出的每一份、送到的每一杯）`food.tray`（一只一件）`food.trash` `food.stock` |

奖励表（`posts-service.ts`）：前台 签到：扫码枪 → 叫得出名字 → 自助签到机；毛巾：大毛巾车 → 冰毛巾柜 → 自取毛巾架。
代客 钥匙：大钥匙板 → 记得谁的车 → 取车叫号机；球包：快轮球包车 → 门童自己送包 → 接驳球车。
匹克球 网：快摇把 → 棘轮绞盘 → 排队叫号牌；球：宽口捡球器 → 球童来帮忙 → 挡球网。
餐车 出餐：保温灯 → 点单板 → 多开一个窗口；托盘：托盘推车 → 大托盘 → 防鸟网。

## 用到的契约

- S1：`canStart`、`startShift`、`sample`、`active`；事件 `s1/shift-start`、`s1/shift-end`。S2：`canTrain`、`train`、`mainChore`；查询 `s2.postTier`；事件 `s2/unlock`、`s2/trained`。
- 宿主：`host.region(id).jobs.probe/tune`、`host.onRegion`、`host.chore`、`host.onStep`、`kit.float/ring/bar/card/stamp`、`hud.pop`。
- 场景 `life.ts` 里加了口子（只加不改原来的演出；没接游戏层的独立页面和 `?game=0` 照旧）：前台 `DeskLife.game`、匹克球 `Life.game`、餐车 `FoodLife.game`、代客 `ParkLifeOpts.rush`。

## 试玩脚本

`PORT=5303 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-service.mjs ~/workspace/tennis-director-refs/stier/jobs-service/round-N`
（`ONLY=desk,pickle,food,unlock,valet,desk2,day2` 只跑几段）。总监由脚本按 play 的测试口子驱动，像一个手快的玩家。

## 第 1 轮（2026-11-26）

自测（round-1，22 张，控制台 0 报错）：前台早班 ★★（138），匹克球 ★★（110），餐车 ★（143，跑腿的单脚本没送到），代客 ★★★（167），
前台晚班 ★（来晚了 33 分钟，队里的人已经站了几分钟）→ 教员工 → 收盘扣工资 100。

评判分数：待评判。

## 还差什么（老实写）

- 代客偏容易：代客 NPC 自己忙得过来，脚本没帮多少也拿 ★★★。要再加压（第 2 版）。接驳球车（第 3 档）还不能开，只是名字。
- 匹克球、餐车的奖励大多是数（摇得快、托盘多），画面上没有新东西；前台的扫码枪、签到机、毛巾架是简单的几何块，没走素材流程。
- 叫得出名字没接人物系统（`cast.nudge`）：只冒一句"♥ 记得我！"，好感不变。
- 一个高峰只顶一班这条记在演出层（刷新页面会忘）。
- 场景自己的提示（"签到 ✓ 今天第 N 位"）和浮动 +1 有点重复。
