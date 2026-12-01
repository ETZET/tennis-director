# 球员门诊 · 纯层（SIM，第 1 波，2026-12-01）

任务书：[README.md](README.md) 的 SIM 一行；设计：[docs/design/clinic.md](../../design/clinic.md) 第 3、4.2、6.2、11 节和"游戏流程 demo 的范围"。
只动纯层 `apps/sandbox/src/clubsite/game/clinic*.ts`（不碰 three / DOM，随机只用 `g.rng`，状态能 JSON 往返）。演出层（`clubgame/clinic/`）没改，照旧编译。

| 文件 | 管什么 |
| --- | --- |
| `clinic.ts` | 门诊的状态机（FeatureId `'clinic'`）：来人、查、平板、给、复诊、急的、存支票、接手；头上的注释是事件和命令的总表 |
| `clinic-cases.ts` | 病例表：**结构**（查法、治法、一个病例长什么样）+ **占位内容**（CLINIC-PLAY 的 16 个） |
| `clinic-rules.ts` | 谜的规矩（第 4.2 节）写成对任何病例表都成立的检查 `checkTable`；引擎也用这里的 `plannable`、`candidatesIn` |
| `clinic-day.ts` | 一天：几位、谁、简单 / 复杂、几点来；`dayPlan`、`dayOver`、`sleep` |
| `clinic-return.ts` | 回来的人：又犯了（relapse）、带新毛病来（new）、复诊（comeback）、记得总监 |
| `clinic-build.ts` | 楼：房间槽 a / b（1F）、c（2F）、加盖二楼、施工、第二天开张、价钱；`available` |
| `clinic*.test.ts` | 单测（见最后一节）；`clinic-play.test.ts` 是下面的打法对照 |

## 一天

一天 ≈ 15 现实分钟（1 现实秒 = 1 游戏分钟）：

| 时刻 | 常数 | 发生什么 |
| --- | --- | --- |
| 8:00 | `WAKE` | 起床（睡一觉跳到这里） |
| 9:00 | `OPEN` | 开门叫号；第一位 9:15 左右（`FIRST_AT`） |
| 9:15–16:40 | `FIRST_AT`…`LAST_AT` | 今天的 4–6 位按份量摊开来 |
| 17:00 | `LAST_IN` | 不再进新的；`dayOver(g)` 在没人看、没人等时为真 |
| 17:30 | `OFFER_AT` | 还有人在等：老教练问"要我接手吗？" |
| 18:00 | `GIVE_UP` | 还在等的走了 |
| 22:00 | core 的 `CLOSE_MIN` | 收盘（今天的账结一次） |

**排人**（天亮时排好，`dayPlan(g)` 看得到）：先挑今天要几位复杂的 k（1–3），一位复杂的顶两位简单的，预算 7 →
k = 1 → 6 位、2 → 5 位、3 → 4 位，简单的、复杂的都有。今天到期的回来的人先排（最多 5 位，排不下的推到明天），新人补满。
来的时刻按份量摊（复杂的那位后面空得多），复诊的排最前（一早来要说法）。新人只从"现在能来的病例"里挑（`plannable`：
要靠没建的房间才分得开 / 治得了的病先不来，建了才开始来）。

**进门**：到点了 tick 让他进门；没人在看 → 直接轮到他（`arrive`），有人在看 → 坐候诊椅（`queue`，最多 `QUEUE_MAX` = 5 位，
坐 `QUEUE_PATIENCE` = 60 分钟等不及就走，`left`）。候诊椅坐满了他在门外等，等到 17:00 还进不来：新人就不来了，约好的推到明天。

**回家睡觉**：`sleep(g)`（INTEG 接到正门出口）= `g.setClock(第二天, WAKE)`：core 先收盘（门诊关门，还在的人都走：`left`）、再天亮
（昨天下单的房间开张：`built`；排今天的人）。还没到 8:00 就睡（过了半夜）= 睡到当天 8:00。
返回 `{ day, minute }`：**演出层要马上把日钟拨过去**，不然下一帧按旧日钟喂 `setClock` 会被当成"往回跳"，再往前走时又天亮一次。

## 回来的人

| 什么时候 | why | 怎么来 |
| --- | --- | --- |
| 给对了保守的（病例的 `quick`），病例写了 `relapse` 天数 | `relapse` | 过 `relapse` 天同一个毛病回来 |
| 给对了根治的（`lesson`、`surgery`），或者保守的但不会复发 | `new` | 有 `NEW_CHANCE` = 0.4 的机会过 3–6 天带新毛病来（换一种病） |
| 演员表里来过的人自己又来了（人不够时） | `new` | 同上，带新毛病 |
| 给错了 | `comeback` | 两天后一早回来复诊（老规矩：支票退、场退了 −20、伤了 −150、声望 −1、不收钱） |
| 复诊又给错了 | — | 再也不来（`gone`，以后不排他） |

根治的不会回来同一个毛病。来过的人都记得总监：`met[who]` = 上回 `{ case, cure, day }`；回来的人进门时先发
`return { who, case, why, back, favor }`，再发 `arrive { …, why, back }`。演出层拿 `back` 写他那句话（"上回那个避震器又掉了"）。
好感：又犯了 `FAVOR.relapse` = −0.5，带新毛病还来找你 `FAVOR.back` = +0.5。

## 楼

| 槽 | 在哪 | 能建 |
| --- | --- | --- |
| `a`、`b` | 1F 两间空房间（"待建"牌） | 影像室 `xray`（1500） |
| `c` | 2F（加盖二楼以后才有） | 手术室 `surgery`（1500） |
| 二楼 | `buildFloor2(g)` | 2500 |

- `buildRoom(g, slot, kind)` / `buildFloor2(g)`：钱够就当场扣钱（进今天的账 `build.xray` / `build.surgery` / `build.floor2`），那间房 `building`，
  **第二天早上开张**（`built`）。钱不够、槽占着、楼层不对、二楼没盖好 → `{ ok: false, why: 'cash' | 'taken' | 'kind' | 'floor' }`，什么都不动（不破产、不倒扣）。
  `canBuild` / `canBuildFloor2` 同样的判断但不改状态（图纸那一幕把建不了的卡压暗）。
- `rooms(g)` = `{ slots: { a, b, c: { show, kind?, opens? } }, floor2: 'none' | 'building' | 'open' }`：
  `show` 直接喂 `clubvista/rooms.ts` 的 `setRoom(map, slot, show)`（`'empty' | 'building' | 'xray' | 'surgery'`），`floor2 === 'open'` 喂 `setFloor2`。
- `available(g)` = `{ probes, cures }`：现在能用的查法 / 治法。**X 光要影像室、手术要手术室**，没开张 = 不在里面 = 圆环里不出那一格。
  `probe(g, 'xray')`、`treat(g, 'surgery')` 没房间时返回 null。

## 查法、治法、病例表的结构（给第 2 波 CASES）

- 查法 `ProbeId` = `talk`、`look`（不用走，`WALK_FREE`）、`video`、`fit`、`check`、`xray`（`TestId` 是后四样）。`PROBE_ROOM` 写每样要的房间。
- 治法表 `CURES: CureDef[]`：`{ id, how, kind: 'quick' | 'root', fee, room, risky? }`。`how` = 穿线机 / 装到拍子上 / 递到手上 / 理疗床 / 说一句 /
  `yard`（后院改技术动作）/ `surgery`（手术台）。占位表：旧的十五样 + `surgery`（400，手术室，`risky` = 做错了一定伤人）；
  `lesson` 现在是"改技术动作"（后院，根治，60）。
- 一个病例 `CaseCore`（引擎只读这些）：

| 字段 | 是什么 |
| --- | --- |
| `id`、`complaint` | 主诉（他原话说的是哪一种毛病；同一主诉的病例互相是对手） |
| `facts: Record<ProbeId, string>` | 每样查法给的事实（键；一样的键 = 查着一样）。对话 = 原话，看 = 全身像上的样子，X 光 = 片子上的东西 |
| `quick?`、`root?` | 对的治法：保守的一样、根治的一样（至少一样） |
| `harm?`、`worse?` | 给错了的后果：给了会伤人的几样；给错某一样以后他回来时的样子（键，演出层画复诊纸） |
| `complex` | 简单（对话 + 看就够）/ 复杂（要去房间） |
| `relapse?` | 保守治好以后几天同一个毛病回来 |
| `cause`、`lesson` | 真正的原因（复诊揭晓、日志）、小黑板上的经验 |

占位表的 `CaseDef` 在这上面多了旧演出画图用的字段（`symptom`、`cure`、`talk`、`look`、`video`、`fit`、`xray`、`racket`），由 `old()` 从旧写法算出 `facts`、`quick` / `root`。
换病例表 = 换掉 `clinic-cases.ts` 的第二半（`CASES`、`CURES`、`CaseDef`、`racketFor`），引擎和 `clinic-rules.ts` 不动；`checkTable(CASES)` 还得是空的。

**谜的规矩**（`checkTable(table, cures)` 返回问题列表，空 = 守）：

1. 单查一样永远分不全：每一样查法在每个主诉里都有两个病例看起来一样。
2. 不走路能猜个大概：对话 + 看在每个主诉里至少分成两堆；整张表至少有一组陷阱。
3. 每组陷阱要去的房间不一样：没有哪一间房能把所有陷阱都分开。
4. 全查一遍一定分得出来。
5. 数据：每样查法都有事实；治法在表里、保守 / 根治对得上；会回来的要有保守治法；伤人的不是对的；简单 / 复杂和"对话 + 看分不分得开"对得上；陷阱里的人对的治法互不相同。

占位表：16 个，手肘 / 震手 / 线老断 / 喘各一组陷阱（8 个复杂、8 个简单）。X 光只在"手肘伤了"上看得出东西（`tendon`），
那一位保守 = 理疗床（3 天后又疼）、根治 = 手术。会复发的还有"避震器掉了"（4 天）、"脱水"（3 天）。

## 平板

`advise(v, av)` / `enter(g, items)`：只说下一步，永远不说是什么、给什么。新字段 `step: ProbeId | null`（会说 `xray`，只在影像室开着时）；
旧字段 `next` 只装旧的五样（`step` 是 `xray` 时为 null），给现在的演出层用，INTEG 换成 `step` 以后删。候选只在"现在能来的病例"里算。

## 命令、事件、查询（INTEG 照着接）

命令：`probe`、`enter`、`advise`（不改状态）、`treat`、`sendHome`、`aid`、`takeOffer` / `declineOffer`、`deposit`、`tell`、
**`buildRoom(g, slot, kind)`、`buildFloor2(g)`、`sleep(g)`**；调试 `spawnVisit`、`spawnUrgent`；场景脚本"不要新人"= `st.next = 1e12`（回来的人照来）。

查询：`visit`、`waiting`、`urgent`、`cheques`、`lessons`、**`available(g)`、`rooms(g)`、`canBuild`、`canBuildFloor2`、`dayPlan(g)`、`dayOver(g)`、`returns(g)`**。

事件（f `'clinic'`；新的加粗）：

| 事件 | data |
| --- | --- |
| `arrive` | `{ n, who, case, repeat, queued, call, `**`why, back`**` }` |
| `queue` | `{ n, who, case, call, `**`why`**` }` |
| **`return`** | `{ who, case, why: 'relapse' \| 'new', back: { case, cure, day }, favor }`（在 `arrive` / `queue` 之前） |
| `probe` · `enter` | `{ who, probe }` · `{ who, next, `**`step`**`, settled }` |
| `give` | `{ who, case, give, right, cheque, `**`kind: 'quick' \| 'root'`**`, favor }` |
| `home` · `left` · `better` · `lesson` · `tier` | 同以前 |
| `comeback` | `{ who, case, harm, favor, giveUp? }`（复诊；现在按今天的安排一早进门） |
| `urgent` · `aid` · `urgent-done` · `urgent-lost` · `offer` · `handover` · `deposit` · `told` | 同以前 |
| **`build`** | `{ slot, kind, price, opens }`（下单那一刻：那间房换施工摆件；二楼 = `slot: 'floor2', kind: 'floor2'`） |
| **`built`** | `{ slot, kind }`（第二天早上开张；二楼 = `{ slot: 'floor2', kind: 'floor2' }`） |
| **`sleep`** · **`wake`** | `{ from, minute }` · `{ day, minute }` |

## 打法对照（5 个种子 × 10 天）

`clinic-play.test.ts`：机器人照 [clinic-play.md](../2026-11-26-stier/clinic-play.md) 那张表的打法看病，只开门诊、急病人关掉；
时间按 `MIN`（对话 2、看 3、去房间查 40、X 光 45、拿东西 25、穿线 20、理疗床 10、改技术动作 45、手术 60）；给的时候在剩下说得通的原因里随手挑一个
（没学过经验的新手），先挑保守的。每天 22:00 存支票、`sleep`。

```
PLAYTABLE=1 pnpm vitest run apps/sandbox/src/clubsite/game/clinic-play.test.ts --silent=false
```

| 打法 | 进门 | 其中：第一次 / 又犯了 / 带新毛病 / 复诊 | 走掉 | 给对 | 给错 | 弄伤 | 钱（含扩建） | 扩建花的 | 好感合计 | 总监花的分钟 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 直接给（只对话） | 50.4 | 15 / 3 / 21.2 / 11.2 | 0 | 27.8 | 15.6 | 0 | 1942.6 | 0 | 20.8 | 1518.8 |
| 只看（对话 + 看） | 51.2 | 15 / 3.6 / 26.6 / 6 | 0 | 36.4 | 9 | 0 | 3077.4 | 0 | 45.3 | 1690 |
| 都测（能去的房间全去） | 51.2 | 25.6 / 3.8 / 21.8 / 0 | 22 | 26.2 | 0 | 0 | 2274.4 | 0 | 37.4 | 4619 |
| 看情况（分不开才去平板说的那间） | 49.8 | 15 / 7 / 27.8 / 0 | 0 | 45 | 0 | 0 | 3846.2 | 0 | 70.3 | 2464 |
| 看情况 + 治根 + 扩建（影像室、二楼、手术室） | 51 | 15 / 5.4 / 30.6 / 0 | 0 | 45.2 | 0 | 0 | −344.6 | 5500 | 73.1 | 2546 |

读法：

- 一天 4.98–5.12 位（10 天 50 位上下），回来的人占一大半——演员表里能来门诊的只有 15 位（`patientPool`），第三四天以后几乎全是熟面孔。
- 查得越多给得越准：给错 直接给 15.6 > 只看 9 > 都测 = 看情况 = 0（全查一遍一定分得出来）。
- 都测的代价：总监的时间是只看的 2.7 倍，候诊的人等不及走掉 22 位（43%）；钱 都测 ÷ 只看 = 0.74（clinic-play.md 要的 0.7–1.4 里），好感都测略低（走掉的人扣好感）。
- 看情况（攒了经验 / 问平板）钱、好感都最好，这条规律不写在任何地方。
- 保守的会又犯：看情况 7 次"又犯了"（他回来再付一次钱，好感 −0.5）；扩建以后伤了的手肘能做手术，又犯的降到 5.4，总监多花一点时间。
  五个种子 10 天里都把影像室、二楼、手术室建齐了（5500），钱比开局少 345，但没有一次花成负的。
- 直接给 0 次弄伤：机器人先挑保守的，占位表里伤人的几样（改技术动作、加磅、硬线）很少是保守的那一个。

## 单测

| 文件 | 守什么 |
| --- | --- |
| `clinic-rules.test.ts` | 占位表守第 4.2 节全部规矩；一张守规矩的小表没有问题；故意做坏的小表规矩 1、2、3、4 和数据检查各自会响；房间没建时哪些病能来 |
| `clinic-day.test.ts` | 一天长度；8 个种子 × 8 天每天 4–6 位、简单复杂都有、份量正好用完、时刻按顺序、复杂的后面空得多；排的人真的进门；回来的人也算在 4–6 位里；`sleep` 先收盘再天亮、过了半夜睡到当天 8:00；`dayOver` |
| `clinic-return.test.ts` | 保守治好的过 relapse 天同一个毛病回来（事件带上回的病例 / 治法）；根治的不回来同一个毛病、有时带新毛病来；不会复发的保守治法不回来；给错 = 复诊排一早、复诊又错 = 再也不来；排不下推到明天；存档往返 |
| `clinic-build.test.ts` | 开局什么都没建、X 光 / 手术不能用；建影像室扣钱、施工、第二天开张；钱不够建不了不倒扣；槽 / 楼层 / 二楼的限制；二楼 → 手术室 → 手术能做；手术对了根治、错了伤人；存档往返 |
| `clinic-play.test.ts` | 上面的打法对照（数量关系写成断言） |
| `clinic.test.ts` | 原来的：平板只说下一步、一位病人、复诊、急的、熟练档、接手、存档 |

## 没做到 / 老实写

- 病的内容没写（等用户定假医学）；占位的 16 个照旧，X 光只给"手肘伤了"一个 `tendon`。
- 演员表里能当病人的只有 15 位：10 天里"带新毛病来"占一大半，有的是"人不够，约好改天来的人提前来"。CASES / INTEG 要不要放宽 `patientPool`（比如加路人档）请 lead 定。
- 名气等级（第 4.3 节）、疗程、两个原因、招人、进货都没做（demo 范围外）。熟练档（老教练送秒表 / 工牌）照旧。
- 机器人只算 `MIN` 里的时间，不算走路：看情况一天只用掉总监 4 分钟左右（一天 14 分钟），演出里走路、切一幕会多很多。
- 急病人（隔天一位）照旧，不算在一天的 4–6 位里。
