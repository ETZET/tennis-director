# 公共设施（INTEG）：把九条玩法合成一个游戏

review-2 第四节要的那几样：点击路由、注意力预算、来访队列、名字、学到的认识、去掉数字报幕、今天的传闻、整合脚本。
都挂在 `GameHost` 上（`clubwalk/game/host.ts`），由 `mount.ts` 建；纯逻辑在 `clubwalk/game/integ-logic.ts`（单测 `integ-logic.test.ts`），
演出在 `integ-tap.ts`、`integ-attention.ts`、`integ-visits.ts`。

## 1. 点击路由 `host.tap`

以前 cast、S7、S9 各自包一层 `play.tapScreen`，谁后挂谁先拦。现在 `mount.ts` 只包一次，点屏幕时按 priority 从高到低问，
第一个命中的执行就停；都不命中才落到原来的（演员表的点人 → 场景的互动点 / 地面）。同 priority 后登记的先问。

```ts
register(r: { id: string; priority: number; hit(x, y, w, h): (() => void) | null }): () => void
```

`hit` 只判断、不改状态：命中返回要做的事。参考的优先级：来访 100、S9 钱柜 20、S7 跟着的人 10。

```ts
const off = host.tap.register({
  id: 's5:tablet',
  priority: 15,
  hit(x, y, w, h) {
    if (host.play.isBusy()) return null;
    const s = host.play.project(tabletTop, w, h);
    return Math.hypot(s.x - x, s.y - y) < 36 ? () => openTablet() : null;
  },
});
```

已迁移：`wishes.ts`（`s7:people`）、`stalls.ts`（`s9:box`），行为不变。

## 2. 注意力预算 `host.attention`

同屏最多 **3 个头顶标记、1 个左上的条、2 个边缘指针**。各玩法只申请，预算每帧按 priority、再按离总监的距离挑，其余不画。
底下还是 `kit.mark` / `kit.bar`。不要再直接调 `kit.mark`、`kit.bar`。

```ts
mark(key, at: Anchor | null, icon?, { tone?, priority?, own? }?): void   // 头顶标记；人在画面外就变成边缘指针（和 pointer 抢 2 个位置）
bar(key, { icon, progress, dims? } | null, priority?): void              // 左上的条，只画 priority 最高的一个
pointer(key, at: Anchor | null, icon?, priority?): void                  // 边缘指针；指的东西在画面里就不画
shown(key): 'head' | 'edge' | null                                       // 这一帧放没放行
```

- `at = null` 撤掉申请。同 key 再调 = 更新。
- `own: true`：头顶那个自己画（S9 的 DOM 泡），预算只记账；自己画之前看 `shown(key) === 'head'`。在画面外时预算照样画边缘指针。
- 参考的优先级：来访 50、正在做的事的小时刻（S7 回头看你）20、托付 / 要你回应（S3 会员日没人主持）10、招揽 / 张望 0。

```ts
host.attention.mark('s5:dan', danObj, 'ticket', { tone: 'loss', priority: 10 });
host.attention.bar('s1:shift', { icon: 'clock', progress: 0.4, dims }, 10);
host.attention.mark('s5:dan', null);
```

已迁移：`keys.ts` 的 `s3:host`、`s3:tease:bar`、`s3:tease:jr`；`wishes.ts` 的 `s7:moment`；`stalls.ts` 的 `s9:mood:*`、`s9:bub:*`（own）。

## 3. 来访队列 `host.visits`

"有人来找你"一次只放行一个：他头上一个标记（走注意力预算，人在画面外就是边缘指针），点他（头顶 36 像素内）或走到他跟前按动作键
（动作键上是他的名字）= `open()`。**INTEG-2 起来访不占动作键**：只点他本人或他圆环里的 "!"（[integ2.md](integ2.md) 第 10 节）。他原地等，不自己造寻路（要他走过来的玩法自己让他走，比如 S7 的 follow）。
两个来访之间至少隔 **20 游戏分钟**；S1 一班进行中不放行；他不在附近（演员表 `objOf` 为 null）就先放后面找得到的。

```ts
push({ id, who: personId | Object3D, f, icon, open(): void, expires?: 游戏分钟 }): void   // 同 id 再 push = 替换
cancel(id): void
active(): string | null
queued(): string[]
```

```ts
host.visits.push({
  id: `s5:back:${who}`,
  who,
  f: 's5',
  icon: 'ticket',
  expires: 180,
  open: () => void host.kit.card({ icon: 'ticket', who, rows: [{ icon: 'talk', text: '昨天那张单……' }], buttons: [...] }),
});
```

## 4. 名字 `cast.nameOf(id)`

中文界面中文叫法（两三个字），英文界面名（first name）；不认识的 id 原样返回。卡上、日志里写人一律用它，不写他 / 她。
已换：`wishes.ts` 的 `name()`、`stalls.ts` 卡头的名字。纯逻辑层（`clubsite/game/s9-stalls.ts` 的 `personName`，写日志用）碰不到演员表，没换。

## 5. 学到的认识 `cast.learn(id, icon, text)` / `cast.learned(id)`

第一次吃到某种后果时写一条（"爱面子"）。存进演员表状态（`PersonMem.learned`，跟着 `td-cast-v1` 存档），同一个图标只记一条（再记换那句），
最多 6 条。人物卡第二层（点卡顶的小箭头）一排小图标，点了在卡上说出那一句。没说过话的人第二层还是一个问号。
`learn` 返回是不是第一次学到这个图标（演出可以据此冒一下）。纯函数 `learnAbout`（`clubsite/cast/state.ts`，单测 `learn.test.ts`）。

```ts
if (cast.learn('hector', 'grr', '爱面子：当众被罚就退场')) kit.float(hectorObj, '', 'plain', 'grr');
```

## 6. 去掉数字报幕（review-2 第二节第 0 条）

- `kit.float(at, text, 'favor', icon?)`：不再画数，只画一颗心（文字以 `-` / `−` 开头的画碎心 `heartBreak`）。接口不变，传进来的数不画。
  S9 掉好感以前用 `'loss'` 色调飘 −0.5，改成 `'favor'`。
- 日志里好感那一格只画心 / 碎心，不写数。钱照旧写数。
- `KitButton.gives` 只画 `coin`（钱）、`clock`（时间）、`director`（占用总监），别的（心、声望、risk……）接口照收、不画（`kit.ts` 的 `PAID_NOW`）。
  S9 按钮上的钱以前用 `s9-bag` 图标，换成 `coin`，免得被滤掉。人物卡上的游戏行（`cast.cardRow`）还没滤，留给各玩法自己改（S7 的"♥ 0/6"）。
- 收盘卡上"声望 N · 明天顶岗进账 ×M"那一行换成一句世界里的话：按今天声望的变化（涨 ≥ 1 / 跌 ≥ 1）和高低挑（`integ-logic.ts` 的 `repLine`），
  例如"今天有人慕名而来""有人在门口嘀咕昨天的事""和往常一样的一天"。不出现数字。

## 7. 今天的传闻 `host.rumors`

天亮时各玩法各报最多一条，总监第一次走近任何一个员工（演员表 role = staff，8 米内）时挑 1–3 条（按 `game.rng('integ:rumor:<天>')`），
作为一次来访：那个员工头上冒一个说话的泡，点了他就一句句说出来（上方那行字 + 他头上的话）。不做清单、不指路、不进日志。

```ts
offer({ f, line, who? }): void   // 每个玩法一天只算第一条；挑过以后再报不收
today(): RumorOffer[]
```

```ts
const tell = () => {
  if (!has(g, 'coach')) host.rumors.offer({ f: 's3', line: '教练说下午缺个场地' });
};
tell(); // 开局那天没有天亮事件，挂上时报一次
g.on('core/dawn', tell);
```

现在还没有哪条玩法报传闻（各玩法在自己的文件里接）。

## 8. 整合脚本 `tools/scen/integ.mjs`

```
PORT=5311 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/integ.mjs ~/workspace/tennis-director-refs/stier/integ/round-1
```

手的操作一律真触摸（CDP 的 `Input.dispatchTouchEvent`；按住走用 touchStart/Move/End，点一下用 playwright 的 `touchscreen.tap`——
只发 touchStart/End 不带 move 时画面不认作轻点）。跳时间用调试钩子。测试用的传闻和来访由钩子塞（玩法还没接），压预算那一步也是钩子申请的。
页面里每 100 ms 采一次：头顶标记（kit 的小圆牌 + S9 的泡）、边缘指针、人物卡开了几次。

第 1 轮的数（2026-11-27）：

| 量 | 结果 | 要求 |
| --- | --- | --- |
| 同屏头顶标记最多 | 3（压预算时申请了 6 个） | ≤ 3 |
| 边缘指针最多 | 2（申请了 3 个指针 + 画面外的 mark） | ≤ 2 |
| 控制台报错 | 0 | 0 |
| 连按动作键 30 下误开人物卡 | 0（30 次都是"和 X 说话"开的卡，算正常） | 0 |
| 收盘卡有没有数字报幕 | 没有（"老面孔照常来了"） | 没有 |
| 传闻：走近员工 → 冒泡 → 点他说出来 | 走过去 12 秒，点到 | — |
| 来访：间隔 20 分钟后放行 → 点他 = open | 点到 | — |

调试：`__game.integ()` 给出注意力预算放行了谁、来访队列、点击路由的顺序、今天的传闻。

## 已知问题

- S9 的泡自己的"安全区"比预算的画面范围窄（避开左上日钟、下面按钮），两者之间那一圈泡不画、也不算边缘，什么都没有。
- 来访的人原地等，不走过来；他走出演员表的范围（`objOf` 为 null）时标记消失，等他回来或者到期。
- 头顶的进度环（`kit.ring`）、S9 的金环和柠檬泡不归预算管（任务书只要求标记、条、指针）。
- 传闻只认 role = staff 的人；前台排队的时候前台员工常常不在画面里，第一次碰到的多半是门童 / 代客。
