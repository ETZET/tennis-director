# 公共设施第三批（INTEG-3）：动作搬到世界里

review-3 第二节第 10 条（用户 2026-11-28 定）：**不拿回摇杆，保留按住走；点什么就对什么动手；手里的工具决定手指在地上做什么；
右下角动作键只当备用。** 这一批只做公共层（接口 + 一个示范），各玩法自己接（红土、前台的代理按第十条改）。

不登记就是原来的行为：没登记手势的工具 = 按住走；没登记拖的起点 = 拿 / 放键按下那一刻拿 / 放；点击路由不给 `reach` = 命中马上做。

代码：`clubsite/play/control.ts`（数据和规则，不碰 DOM）、`clubsite/play/hud.ts`（画布上的手指仲裁 + 地上的点、脚下一圈、拖着的图标、人身上的圈）、
`clubsite/play/gesture.ts`（现成的两种手势）、`clubsite/hud/index.ts`（拿 / 放那一格按住拖）、`clubwalk/game/integ3.ts`（`host.handoff`）、
`clubwalk/game/integ-tap.ts`（路由的 `reach`）。示范：`clubclay/play.ts`（红土三样工具）、`clubwalk/game/integ3-demo.ts`（前台毛巾）。
单测 `clubsite/play/integ3.test.ts`（15 条，无画面）；试玩脚本 `tools/scen/integ3.mjs`。

## 手指按下时谁说了算（`clubsite/play/hud.ts`）

1. **第二根手指** = 缩放。第一根手指正在做的手势、拖东西都当"被打断"（手势 `cancel()`，拖的东西放回）。
2. **轻点**（< 300 ms、挪 < 12 px）= 点：点人 = 圆环；点东西 = 对它动手（够得着就做，够不着走过去再做）；点地面 = 走过去。
   点击路由（`host.tap`）照旧包在 `play.tapScreen` 外面，先问路由，再落到演员表的点人、场景的互动点 / 地上的东西、地面。
   **手里拿着工具时轻点也还是轻点**（拿着水管点人照样出圆环）。
3. **过了轻点的门槛**（按满 140 ms 或挪过 12 px）那一刻，按这个顺序：
   1. 按下的地方是一个能拖的起点（`play.handoff.source` 的 `at`，投影 40 px 内）→ **拖东西**；
   2. 手里的工具登记了手势（`play.toolGesture`）→ 问它 `down(p)`：**不是 `false` 就归它**，直到抬手；`false` = 不要这一下；
   3. 别的 = **按住走**（原来的）。
4. 手势进行中手里的东西换了（放下、被收走）→ 手势收掉，这根手指改成按住走。

右下角的动作键、拿 / 放键都保留，做的事和手势一样（水管的动作键"浇水"照旧是按住浇；拖垫照旧是拿着走 = 拖）。

## 1. 点东西直接开始

```ts
interface Interactable {
  tapToUse?: boolean;                          // 默认 true：点它 = 对它动手；false = 点它当点地面（走过去，不做事）
  onTap?(play: Play): boolean | undefined;      // 点了、走到够得着以后：给了就调它（开圆环 / 特写），不按动作键；返回 false = 照旧按
}
play.approach(target: { at(): Vector3; radius: number; stand?() }, fn): boolean   // 够得着马上 fn；不然走过去到了再 fn；手指按住别处 = 取消
interface TapRoute { reach?: { at(): Vector3; radius: number; stand?() } }       // 路由命中时够不着先走过去（play.approach）
```

- 互动点、地上的东西本来就能点（`tapScreen`）：够得着（≤ 0.9·radius）就直接做 = 按它的动作键 / 拿放键；够不着寻路走过去，到了再做（`autoUse`）。
  这一批补的：**够得着的地上的东西直接拿**（原来要先走到它的中心，拖垫这种躺得大的中心走不到就拿不起来）；`tapToUse`、`onTap`；
  点了正走过去时，它脚下一圈（`ui().goal`，`.play-goal`）。
- 只有 `onHold` 的互动点（按住干的活）点了只走过去、转身对着它，不自动干（要按住动作键或者登记手势）。
- 一行用法（巡查点平板柜开特写）：`play.add({ id: 's5:locker', at, radius: 1.2, label: '查', onUse, onTap: () => void host.closeup(...) })`
- 点击路由的目标要"走过去再做"：`host.tap.register({ id: 's9:box', priority: 20, hit, reach: { at: () => box, radius: 1.3 } })`。

## 2. 工具手势

```ts
play.toolGesture(toolPrefix: string, g: ToolGesture | null): () => void   // 手里东西的 id 以 toolPrefix 开头（几条都对上 = 最长的）
interface ToolGesture {
  down(p: FingerPoint): boolean | undefined;             // false = 不要这一下（退回按住走）
  move?(p: FingerPoint, path: readonly Vector3[]): void; // path = 按下以来手指下面的世界点（相邻 ≥ 0.15 米）
  up?(p: FingerPoint, path: readonly Vector3[]): void;
  cancel?(): void;                                        // 第二根手指、失焦、手里东西换了
}
interface FingerPoint { x; y; w; h; world: Vector3 | null }   // 手指下面那块地（同 tapScreen 的求交）
```

总监跟不跟着走由手势决定。现成的两种（`clubsite/play/gesture.ts`）：

| 手势 | 用法 | 总监 |
| --- | --- | --- |
| `trailGesture(play, { where?, finish?, lead? })` | 边走边画：手指画过的地方就是总监走的路 | 沿着画的路走（`play.trail`，不寻路；第一点离得远、直线不通先寻路过去）；抬手以后把画完的走完。`lead` = 工具头在身前多远：总监走在线往回退 lead 的地方，工具头正好落在手指画的线上 |
| `holdGesture(play, { aim, where?, reach?, onStart?, onEnd? })` | 按住一块地：每次按下 / 挪动把手指下面的世界点交给 `aim`；抬手 `aim(null)` | 站着转身对准；离手指超过 `reach`（默认 4 米）才挪到 0.8·reach 以内 |

`where(x, z)` 返回 false = 按在这里不接（退回按住走），例如拿着拖垫按在红土外面 = 照旧按住走到别处。

手势里用的小件：`play.trail(pts | null, append?)`、`play.useHeld(down)`（手里东西的"用"，不看附近的互动点）、`play.face(x, z)`、
`play.fingerAt(x, y, w, h)`、`play.ui().trail`（还没走到的那串点，hud 画成地上一串奶油色虚线，`.play-trail`）。

## 3. 拖东西到人身上

```ts
play.handoff.source({
  id, thing,                 // thing = 递的是什么（玩法自己的 id）
  at?(): Vector3 | null,     // 世界里的起点（柜台上那叠毛巾）：画布上按在它投影 40 px 内、过了轻点门槛 = 开始拖
  held?: string,             // 或者：手里的东西（id 前缀）——像素 HUD 上拿 / 放那一格按住拖；轻点那一格照旧拿 / 放
  px?, reach?,               // 命中半径（px，默认 40）、递得着多远的人（米，默认 3：更远的不出圈）
  can?(s): boolean,
  ghost?(): HTMLElement,     // 手指下面跟着的小图标（游戏层用 host.handoff 给 icon 就行）
  give(to: { id, obj }, play): boolean | undefined,   // 松手在人身上；false = 他不收（放回）
}): () => void
play.handoff.targets(fn: (thing, src) => { id, obj }[]): () => void   // 谁能收（拖的时候每帧问）
// 游戏层：
host.handoff({ ...同上去掉 ghost, icon: 'towel' })   // 能收的人默认 = 总监附近看得见的演员表的人；静场时只放行 id 以 'reason:' 开头的
host.handTargets(fn)                                  // 多登记一批（前台排队的客人不在演员表里）
```

拖的时候：手指上方 30 px 跟着那样东西的像素图标（`.play-ghost`）；递得着的人身上一圈奶油色虚线圈，手指下面那个变成实的日黄圈、一跳一跳（`.play-hand-ring`），不写字。
松手在人身上（人从脚到头顶那一段的投影 36 px 内）= `give`；别处 = 放回（什么都不变）。不会"走过去再递"：远的人不出圈，先走过去。

## 示范（`?gesture=1`，默认关）

`clubwalk.html?gesture=1`。红土一班、评分、前台的逻辑都没改。

- **红土拖垫**：拿着拖垫，手指在远场上（含场边 1.5 米）画 = 总监沿着画的路拖，拖垫拖在身后，拖过的那条在地上看得见。
- **红土扫线刷**：手指沿一条线滑 = 刷头沿那一段扫（`lead: 1.5`，刷头推在身前 1.5 米）。
- **红土水管**：手指按住一块地 = 站着往手指下面浇（水珠按距离飞到手指下面；够不着才挪），按久了积水（同原来的积水算法，同一处 ≈ 3 秒后开始积）。
- **前台毛巾**：站在柜台里，柜台上那叠毛巾按住拖到客人身上 = 递过去（台面少一条，他说一句"正要这个，毛巾"）；拖到空地 = 放回。
  手里拿着毛巾时，拿 / 放那一格按住拖到人身上也行。一班进行中、递给柜台前那位 = 走前台原来的"拿一条 → 递过去"（`desk-stock` 的拿 + `desk-serve` 的用），
  对错、计数由前台照旧算。

## 验证（2026-11-28，第 1 轮）

`tools/scen/integ3.mjs`（390×844，CDP 真触摸）：

| 量 | 结果 |
| --- | --- |
| 空手按住 1.5 秒（手指在总监左边 110 px） | 走了 4.76 米；没有手势接手 |
| 点 7.4 米外的拖垫 | 自己走过去拿起（1.5 秒）；路上拖垫脚下一圈 |
| 拿拖垫画一条 S 形（远场东半边，6 米 × ±3 米） | 画的时候地上一串虚线；总监停在最后一点 0.2 米内；S 线上的点拖平 0/14 → 9/14，平均起尘 0.40 → 0.16 |
| 点卷盘下的喷头 | 走过去拿起水管（1.2 秒） |
| 拿水管按住 3 米外一块地 | 总监没挪（0 米）、转身对着浇；那一点湿 0.00 → 1 秒 1.00；积水格 0 → 3 秒 0 → 7 秒 0.7%（≈ 2 格，画面上一滩反光的水） |
| 点扫线刷、沿东底线滑 9 米 | 滑过的那一段干净的格子 0/50 → 48/50（另一轮 50/50；整条线盖土 0.95 → 0.60，没滑的两头还盖着） |
| 前台：毛巾从柜台拖到空地 | 放回（台面 4 条不变） |
| 前台：毛巾从柜台拖到客人身上 | 拖到他身上时他身上的圈变实；松手递过去（台面 4 → 3），他说"正要这个，毛巾" |
| 横屏 844×390 | 拿水管按住一块地照样浇 |
| 控制台报错 | 0 |

回归（不带 `?gesture=1`）：`smoke.mjs` 0 报错；`integ2.mjs` 0 报错，第二遍全过（第一遍"按住查平板松手选中"没选上：被点的人走开了，圆环跟着他挪出了手指下面，不是这一批改的）；
`jobs-service.mjs` 0 报错（前台一班 2★ / 3★、餐车 2★，同原来）；`jobs-grounds.mjs` 0 报错，门槛：走到拖垫 20.5 秒、3 米外拿拖垫 10/10、一班里连按动作键误开人物卡 0。
单测 `clubsite/play/integ3.test.ts` 15 条全过。

## 已知问题 / 没做的

- 拖垫 2.4 米宽、拖在身后 1.75 米，画的 S 在地上是一条宽而圆的 S（小弯被垫子抹平）；最后 1.75 米没拖到（垫子还没过去）。
- 边走边画时镜头跟着总监走（死区 0.8 × 0.6 米），画得快、画得远时手指下面的世界点会跟着镜头挪一点；拖垫走得慢（1.1 米/秒），手感上可以接受，要再稳可以画的时候锁镜头。
- 拖东西只能递给 3 米以内的人（不走过去再递）；"递的是什么"不区分会不会拿（前台的对错只在一班里走前台的逻辑）。
- 只有 `onHold` 的互动点点了不自动干。
- 一根手指按着动作键"浇水"、另一根在地上按水管手势：抬起地上那根会把浇水也停掉（两条路都在开关同一个"按住干活"）。
