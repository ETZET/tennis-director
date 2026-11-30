# 公共设施第二批（INTEG-2）：照大脚怪的交互改的那几样

review-3 第四节 1–8 + 第三节（HUD 瘦身）。给后面按第五节改玩法的代理看：**新玩法一律用这些，不再自己画卡、条、泡**。
都挂在 `GameHost` 上（`clubwalk/game/host.ts`），`mount.ts` 建。界面小组件在 `clubsite/hud/kit2.ts`（窄条、完成小块、一句话、圆环）、
`clubsite/hud/closeup.ts`（手的特写）、`clubsite/hud/bag.ts`（背包）、像素图在 `kit2-draw.ts`，纯逻辑在 `kit2-logic.ts`（单测 `kit2-logic.test.ts`）
和 `clubwalk/game/integ-logic.ts`（发票合行，单测 `integ2-logic.test.ts`）；`clubsite/game` 的 `firstSeen`（单测 `firstseen.test.ts`）。

> **第 0 波合 main（2026-11-28）以后界面以 main 的 locked 为准**，这一页下面讲背包、"钱和日钟只在变时冒"、`?gamehud=old`、
> "对话"第一格、完成小块的地方都过时了，现在是这样（详见 `port-vista.md` 末尾「第 0 波做了什么」）：
> - 右下就是 main 的三键 [名册][地图][动作键]，日钟、钱常驻；没有背包、没有 `?gamehud=old`。
> - 人物簿 = 名册键；地图 = 地图键，钥匙串是地图卡底下一排；进度本、日志 = 总监自己的人物卡（名册看板第一格），两层；S5 平板 = 手里的东西（拿 / 放格，`hud.hand`）。
> - 点人 = main 的那一行（小人头 + 名字 + 一句）+ 圆环，圆环第一格是"人物卡"。
> - 头顶标记、边缘指针画成 main 的"有活的泡"和屏幕边指示（`hud.signs`），"!" 草帽色。
> - `host.done` 画成 main 的 `hud.gain`（钱下面一行"图标 + 金币 +n + 小星"）；`host.say` 照旧白气泡带字，字是点阵中文字。
> - 窄条在日钟和钱之间、`step` 只画图标 + 倒计时；特写开着时三键、日钟压暗；静场时名册、地图压暗不响应（`hud.lock`）。

~~**新界面默认开；`?gamehud=old` 是老样子**（底栏五个图标、钱和日钟常驻、点人 = 上方一行字、收盘卡带声望句、左上的条），方便对比。~~

组件画廊 `?kitsheet=1` 最上面是这一批的样子（特写那几格能玩）。试玩脚本 `tools/scen/integ2.mjs`。

## 1. 点人的圆环 `host.ring` / `host.ringItem`

点屏幕上的人 = 他身边一圈图标（≤ 4 个，盘 56 px，不写字；按住 280 ms 冒名字，按着在盘之间滑，在盘上松手 = 选）。
"对话"永远第一格：点了 → 他当场说一句（自己的台词，白气泡），那一格换成"人物卡"，再点才开人物大卡。**人物大卡不再是点人的默认结果**。
总监照样走到他跟前。点圆环外面任何地方 = 收起（这一下照常起作用）；他走出画面、10 秒没碰也收。

```ts
ring(who: string | Object3D, items?: RingItem[]): void      // items 不给 = 对话 + 登记的
ringItem(id: string, fn: (who: { id: string | null; obj: Object3D }) => RingItem | null): () => void
interface RingItem { id; icon; label /* ≤ 4 字，按住才看见 */; priority?; pick(): RingItem | 'keep' | undefined }
```

- 挑法：`'talk'` 第一个，别的按 priority 从高到低（同级先登记的先），满 4 个为止。参考：正在做的事 20、玩法的动作 10、顺手的 0。来访的人自动多一格 "!"（priority 30）。
- `pick` 返回一项 = 换掉这一格、圆环留着；`'keep'` = 留着；不返回 = 收起。登记 id 为 `'talk'` 的 = 顶掉默认的对话。

```ts
host.ringItem('s5:tablet', (w) =>
  w.id && patrolling() ? { id: 's5:tablet', icon: 's5-tablet', label: '查平板', priority: 10, pick: () => void openTablet(w.id!) } : null,
);
```

**人物卡的规矩（公共层守）**：玩法自己调 `host.cast.open(id)` → 新界面里出他的圆环（不直接开大卡）；**一班进行中（`s1` active）或静场时一律不开**
（`__game.integ2().cardBlocked` 数被挡了几次）。真要开卡只有圆环里那一格"人物卡"。调试直接开卡用 `window.__cast.open(id)`。
动作键"和 X 说话"在新界面里也出圆环（2026-11-28 用户定；`?gamehud=old` 下照旧直接开卡）（那是玩家明说要说话）。

## 2. 手的特写 `host.closeup`

居中一块：`surface` = `'paper'`（夹在木夹板上的奶油纸，默认）/ `'machine'`（冷灰外壳 + 深色小屏）/ `'drawer'`（木框里深色托盘）/ `'counter'`（浅木台面）。
遮罩挡住场景；右下 ✕ 永远有，`confirm` 时多一个绿 ✓。

```ts
closeup(spec: CloseupSpec): Promise<{ ok: boolean; checked: string[]; signed: string[]; taken: string[]; knobs: Record<string, number> }>
items:
  { kind: 'row', icon?, text, value?, bad? }          // 只读的事实；bad = 标红（"会籍 到 D21"），不写结论
  { kind: 'check', id, text, icon?, value?, on? }     // 能勾的格子（整行 48 px 高）；value = 明码的钱（罚款 40），画成数 + 金币
  { kind: 'sign', id, text? }                          // 签名线：手指从左往右划过一大半算签上，笔迹留着
  { kind: 'drag', id, icon }                           // 能拖的东西：拖进 spec.zone 算拿走（区域里写"拿了几个 n/m"）
  { kind: 'knob', id, text?, icon?, min, max, value, step? }   // 旋钮：按住拖着转（−135°…+135°），吐出数值
  { kind: 'rule' }
zone?: { icon, text? }   confirm?: boolean   auto?: boolean（拖完、签完自己收，ok = true）   onChange?(state, id)   f?: 's5'（哪个玩法，静场用）
```

`ok` = ✓ 或 auto；✕ = false，但勾了的、拿走的照样交回去（钱袋拿走一半就关 = 拿走的那几袋算数，调用方定）。

```ts
const r = await host.closeup({ f: 's9', surface: 'drawer', auto: true, zone: { icon: 'coin', text: '口袋' },
  items: bags.map((b, i) => ({ kind: 'drag', id: `b${i}`, icon: 's9-bag' })),
  onChange: (st, id) => collectOne(id) });
```

## 3. 顶部窄条 `host.strip`

```ts
strip(key, spec | null, priority = 0)
  { kind: 'step', icon, text, left, total }   // 岗位图标 + 这一步 + 倒计时 m:ss（left/total 秒，剩 ≤ 20% 变红、闪）
  { kind: 'who', name, icon, left }           // 人名 + 物品 + 缩短的条（left 0..1，≤ 0.2 变红）
  { kind: 'segs', n, done, icon?, text? }     // 分段条：做完一件亮一格（新亮的那格白一下）
```

画面正上方一条墨色牌子（宽 ≤ 56vw），同时只画 priority 最高的（同级先来的）。每步重调同一个 key 就是更新（只在显示的东西变了时重画）。
`host.attention.bar(...)` 的老调用照样能用：新界面里它变成一条 `{ kind: 'bar' }`（图标 + 进度条 + 每项小星），和 strip 一起按 priority 挑。**新玩法用 strip**。

```ts
host.strip('s1:shift', { kind: 'segs', icon: 'drag', n: 7, done: dragged }, 10);
host.strip('s1:shift', null);
```

## 4. 完成小块 `host.done`

```ts
done(name, amount, { progress?: 0..1, stars?: 0..3, icon? })
host.done('红土 · 开场前', 34, { stars: 2, icon: 'drag' });
```

窄条下面一块奶油纸：名字 + 金额（+ 不带数的条、小星）；有进账时金币从小块右上飞向钱（钱这时自己冒出来）。1.6 秒自己收，不接点按。
它只是演：钱照旧由 `game.earn` 进账。

## 5. 收盘 = 发票；`game.firstSeen`

收盘卡改成发票：标题"第 N 天 · 发票"，逐项列钱（同一账目同一句合一行写"×n"），每个数后面一枚金币，最后"今天"的合计。**不写声望**。
`clubsite/game` 收盘时记每个账目（`ledgerKey = f.key`）第一次进账的那天（`GameState.seen`，跟着存档）；`lastClose.fresh` = 今天第一次出现的；
发票上那一行底下微微亮两下（淡日黄），不加说明。查：`game.firstSeen(f, key)` → 那天或 null。
奖励项（"准时开场"）要想被玩家学到，就给它一个**稳定的 key**（`earn('s1', 'bonus.early', …)`），别把人名、编号拼进 key。

**声望那句挪去了第二天的传闻**：天亮时如果昨天声望涨 / 跌了 ≥ 1，`rumors.offer({ f: 'core', line: repLine(…) })`（"今天有人慕名而来"），
员工头上冒 "?"，点他说。没怎么变的日子不说。选传闻而不是"某个人的一句话"：传闻本来就是"世界里的人随口说起俱乐部"，有现成的来访和预算，不用新造谁走过来。

## 6. 世界符号（头顶只有四类）

`integ-logic.ts` 的 `SIGNS`：

| 符号 | 意思 | 谁用 |
| --- | --- | --- |
| 物品图标（`'towel'`、`'cup'`、`'racket'`……） | 这个人要这样东西 / 有这件活 | 玩法 `attention.mark(key, 人, 'towel')`（小圆牌） |
| `'!'`（`SIGNS.CALL`） | 有人找你（来访） | 来访队列自己画：新界面里来访的人头上一律 "!"（push 时给的 icon 只用在老界面） |
| `'?'`（`SIGNS.TALK`） | 有话说 / 有新内容 | 传闻（员工头上） |
| `'$'`（`SIGNS.CASH`） | 有钱可收 | `attention.mark('s9:cash:taco', 钱柜或招牌的 Object3D, '$')`：不是人的物件 = 画在它包围盒顶上 0.4 米；`dy` 可以自己给 |

`! ? $` 画大一号（8×14 纹素，墨描边 + 奶油贴纸边，一跳一跳），不套小圆牌；别的图标照旧是小圆牌。老调用（'talk'、'note'、'ticket'……）照样画。
`AttnMarkOpts` 多了 `dy?`（头顶多高）和 `own: 'both'`（头顶和画面边都自己画、预算只决定放不放行；S3 的大箭头这么用）。

## 7. 人当场说一句 `host.say`

```ts
say(who: 演员表 id | Object3D, text, mood?, { sec? })
host.say('hector', '我讨厌吃罚单', 'grr');
host.say(guestObj, '这正是我想要的*冰毛巾*', 'happy');   // *词* 标红一个关键词
```

他头上一个白底小气泡（墨边）+ 表情（心情字形 `! ? grr heart zzz wait cup ball…`，或别名 happy / angry / tired / sad / ask / wow，或任何图标 id），
≤ 12 字（多的截掉加 "…"），2.8 秒，同屏最多 2 句（第三句顶掉最早的，同一个人新说一句顶掉他自己的上一句），挤在一起的往上叠，不盖住开着的圆环。
不接点按、不打断操作。`play.say` 原来的行为没动（像素 HUD 还是画成心情泡、点了才看整句；别的场景照用）——**当场的反馈句用 host.say**。
传闻也走它（≤ 16 字，一句 3 秒）。

## 8. HUD 瘦身

- 右下只有一个**背包**键（`PixelHud.setSlim(true)`，mount 开）。原来的常驻按钮（地图、名册、日志、钥匙串、平板……）都收进背包成为一本书；
  背包打开 = 一排扇开的书：钥匙串、日志、人物簿、地图、进度本（空的占位，三行 "???"），别的排后面。点书 = 收背包 + 做那件事，按住冒名字。
  要留在右下的按钮：`addButton({ ..., keep: true })`。
- **钱**只在变的时候冒 3 秒（进账：金币跳一下、数字淡日黄；花钱：抖一下、数字闪红），平时不在。
- **日钟**只在开门（6:00）、收盘（22:00）、天气变了、开局时冒 4–5 秒；`hud.flashClock(sec)` 可以手动冒。背包开着时钱和日钟一直看得见。
- 左上的传闻文字不再写：传闻 = 员工头上 "?"，点他，他头上的白气泡一句句说。
- 背包开着时头顶标记、圆环、气泡先藏起来。

## 9. 静场 `host.hush`（S8 听证会；S4 赛事日以后也用）

```ts
hush(on: boolean, reason: string /* 玩法前缀 's8' */): boolean   // 返回这一下是不是刚静下来
hushed(): string | null
```

静场时：注意力预算只放行发起者的标记和条（key 以 `reason:`、`visit:reason:`、`attn:reason:` 开头）；来访只放行 `f === reason` 的；
别的玩法的转盘（`kit.wheel` 直接给 null）、特写（`closeup` 直接 `ok: false`，`spec.f === reason` 的除外）、圆环都收起且不再开，点人什么都不出；
人物卡关掉、背包收起；进度环、老的条、S9 的泡藏起来（`body.game-hush`）；顶部窄条只画发起者的。几个玩法可以同时要，都 off 才恢复。
S8 原来自己的 `s8-hush` CSS 已经换成调它（`rally.ts`：`host.hush(开会中 || 在大厅里, 's8')`）。和原来不一样的一处：**S8 自己走预算的标记静场时照样画**（原来的 CSS 把它们也藏了）。
S3 的大箭头改成走预算（`s3:arrow`，`own: 'both'`），静场、挤的时候让位。

## 10. 规矩：来访和动作键

- **来访不占动作键**。放行的那个人只在点他本人（头顶 36 px 内）或他圆环里那一格 "!" 时开；走到他跟前不会把动作键变成他的名字。
  （原来来访占着动作键 priority 3，S7 的"叫杰丝过来"挡住了附近别的互动。）
- **动作键给离总监最近、和手里工具相关的那件事**：
  1. 手里拿着东西时，登记了 `tool`（手里东西 id 的前缀，`play.add({ ..., tool: 's6:spool' })`）且能用的那一件先拿到动作键（不看 priority；几件里近的先）。`clubsite/play` 新加的可选字段，不给 = 老规矩。
  2. 别的照旧按 priority、再按距离。**游戏层的动作一律用同一档 priority 3**（比场景的活 0–2、演员表 −1 高），同档里近的先；
     只有"你手里正在做的这件事的下一步"才用 4，且要配 `canUse` 只在那一刻为真。别再用 4、5、7、8 去抢别人的键
     （S6 的"修"4 曾抢过 S8 签名 3：两个都该是 3，谁近给谁）。各玩法按这条自己改（INTEG-2 不改玩法文件）。

## 验证（第 1 轮，2026-11-28）

`tools/scen/integ2.mjs`（390×844，真触摸）：

| 量 | 结果 |
| --- | --- |
| 开局右下的常驻按钮 | 1 个（背包）；钱、日钟透明度 0 |
| 点人出圆环 | 出（只有对话）；登记 4 项后放了 4 个（对话、查平板、看拍子、请客；第 5 项"让他走"挤掉） |
| 圆环盘的大小 | 56 px（≥ 44） |
| 按住看名字 | "查平板"；在它上面松手 = 选 → 夹板纸特写 |
| 夹板纸：勾两项、手指签名、✓ | `{ ok: true, checked: [court, card], signed: [sig] }` |
| 对话 → 他说一句 → 那一格换成人物卡 → 再点 | 说"还要等多久？"，换了，人物卡开 1 次 |
| 玩法自己调 cast.open | 平时出圆环、不开卡；一班进行中什么都不开（挡 1 次） |
| 背包 | 6 本书；开着时钱、日钟可见；点日志那本 = 背包收、日志开 |
| 抽屉拖 3 袋（auto） | 拿走 3，自己收 ok |
| 旋钮 | 62 → 46 |
| 窄条 | 同时 2 条申请，只画 1 条（priority 高的）；最后 20% 变红 |
| 完成小块 | 钱冒出来，1.6 秒后小块没了 |
| 一句话同屏最多 | 2（申请 3 句） |
| 静场（s8） | 预算从 3 个（含 s7、传闻）变成只有 s8 的；别的圆环、特写、转盘都没开；s8 自己的特写能开 |
| 发票 | 第 2 天只有"准时开场"那行亮；没有声望句 |
| 控制台报错 | 0 |
| `?gamehud=old` | 五个按钮、钱和日钟常驻，点人不出圆环 |

回归：`integ.mjs`（头顶 ≤ 3、边缘 ≤ 2、连按动作键 30 下误开人物卡 0、收盘卡没有数字报幕，0 报错）、`smoke.mjs`（0 报错）、
`rally.mjs`（valley，静场换成 host.hush 以后：入口动作键 10/10、签名人跟前连按 30 下误开 0、听证会跑完 14:3、灯开到 22:00，0 报错。
脚本里"走到会员跟前按动作键开来访"改成了点她本人——来访不再占动作键）。

## 已知问题 / 没做的

- 动作键"和 X 说话"照旧直接开人物卡（没改成圆环）：玩家明说要说话；要改成圆环得动演员表的互动点，留给 lead 定。
- 圆环里默认只有"对话"一格；陪着 / 请客 / 让他走、查平板、看拍子都等各玩法自己 `ringItem`。
- 特写里没有画"手"（参考里那只手）；手指本身就是手。
- 进度本是空的占位（三行 ???），各玩法的熟练、钥匙、朋友条以后接。
- S6 穿线台的 `hud.pop`（"阿尔在会所穿线台等你" + 大图标）还在画面上方中间，是玩法自己的，留给 S6 改成 say / 来访。
- 窄条、完成小块在横屏 844×390 上是顶上居中，和左上冒出来的日钟不重叠，但窄条最宽 56vw 时会碰到右上冒出来的钱（3 秒）。
