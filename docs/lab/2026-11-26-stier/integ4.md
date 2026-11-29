# 公共设施第四批（INTEG-4）：专门的一幕 `host.stage`

用户 2026-11-29 看了《大脚怪》医生的一天说它好在"有很多 UI 和视觉的变换"：鸟瞰展现不了细节，关键的一步都**切到一个专门画的一幕**
（病人的正面全身像、X 光屏、心电图、显微镜、货架、键盘、手）。定下来的原则（[研究](../../design/research-sneaky-sasquatch-interaction.md) 丙篇"用户的总结"）：
世界视角只管"我在哪、往哪走"，每个关键的一步换一个专门画的视角，比例和角度都可以不同。

`host.closeup`（INTEG-2）是**平的**一幕：纸、机器、抽屉、台面，里面勾、签、拖、拧。这一批加 **3D 的一幕**：整屏换成一个专门画的小场景
（这个人放大摆正面、某台机器的特写、货架正面），同一条像素管线（纹素对齐、深度 / 法线描边、三档色阶），里面的东西能点、能拖、能转。
第一个用它的是球员门诊（[clinic-play.md](clinic-play.md)）：正面全身像、摄像机取景、跑步机、穿线台、货架、递东西。**以后别的玩法都用它。**

代码：`clubsite/stage/stage.ts`（后台 + 框 + 手势，three + DOM）、`clubsite/render/pipeline.ts`（`PixelPipeline` 多一个可选的 `renderer`：借别的管线的渲染器）、
`clubvista/world.ts`（`drawOver`：这一帧画别的、世界不画）、`clubwalk/game/mount.ts`（`host.stage`、静场、调试钩子）、`clubgame/host-vista.ts`（把分图那条管线交给它）。

## 接口

```ts
host.stage(spec: StageSpec): Promise<{ ok: boolean; data?: unknown }>
host.staged(): boolean          // 现在开着吗

interface StageSpec {
  f?: string;                   // 哪个玩法开的（静场时只有发起者的能开）
  title?: string;               // 左上墨色名牌（人名 / 东西的名字）；不给 = 没有
  bg?: number;                  // 背景色（默认会所的深墙色 0x2c2848）
  view: { target: [x, y, z]; yaw?; pitch?; meters };   // 镜头：看向哪、绕 y 角、俯角（默认 0.12，几乎平视）、一屏短边多少米
  arrows?: boolean;             // 左右 ‹ ›：转 s.spin（45° 一格，0.25 秒过去）
  spinDrag?: boolean;           // 空白处横着拖 = 转 s.spin（默认 = arrows）
  confirm?: boolean;            // 右下多一个 ✓
  build(s: StageScene): (() => void) | undefined;   // 摆东西、接手势；返回清理函数
  frame?(dt: number, s: StageScene): void;          // 每帧（真实秒）
}

interface StageScene {
  root: THREE.Group;            // 这一幕自己的坐标：原点在地上，+z 朝镜头（和世界无关，不用避开谁）
  spin: THREE.Group;            // root 的孩子：‹ › / 横拖转它
  scene: THREE.Scene;  light: THREE.DirectionalLight;   // 一盏带投影的平行光，左前上方（想换方向改 position）
  el: HTMLElement;              // DOM 控件层（整屏）：小屏、旋钮、进度条往这里放，控件自己 pointer-events:auto
  view: StageView;              // 改了下一帧生效（推近、摇镜头）
  project(v): { x, y };         // 这一幕里的点 → 屏幕 CSS 像素
  pick(x, y, among?): Object3D | null;               // 点到谁（among 给了只在它们里找，返回 among 里那一个）
  unproject(x, y, at): Vector3; // 手指落在"过 at、正对镜头"的平面上哪
  tap(obj, fn): () => void;     // 点到 obj（或它的子孙）
  drag(obj, { start?, move?(p, x, y), drop?(x, y, over), onto?, back? }): () => void
                                // 按住拖：obj 跟着手指在正对镜头的平面上走（move 返回 false = 自己摆）；
                                // 松手 drop(落在谁身上：onto 给了只在它们里找)；back（默认 true）= 松手回原地
  line(who, text | null): void; // 底部深色对话框（名字在框上，一两行，*词* 标红一个关键词）；null 收起
  turn(yaw): void;              // 转 spin 到某个角度
  close(ok?, data?): void;      // 自己收（ok = 和 ✓ 一样；data 交回给调用方）
}
```

人（`host.makePerson(id)`）、分图的摆件（门诊玩法从 `vista.kit.makeAsset` 拿）都能直接放进来：材质是世界那一套（同一个渲染器 → 已经编好的着色器程序直接用），
开第一次不卡。人身上 `userData.update` 每帧自动走（呼吸、循环的姿势）；不想它动就给 `userData.stageAnim = false`。

```ts
const r = await host.stage({
  f: 'clinic', title: '哈罗德', arrows: true,
  view: { target: [0, 0.95, 0], meters: 2.4 },
  build(s) {
    const p = host.makePerson('harold');
    s.spin.add(p);
    s.line('哈罗德', '我手肘*疼*得要命');
    s.drag(icePack, { onto: [p], drop: (_x, _y, over) => over && s.close(true, 'ice') });
    return () => p.removeFromParent();
  },
});
```

## 怎么画、多费

- 第二条 `PixelPipeline`，**借世界那条的渲染器**（`new PixelPipeline(canvas, { …, renderer: world.renderer })`）：同一块画布、同一个 GL 上下文。
  纹素大小（`px`）、描边参数照世界的；一屏短边 `meters` 米 → `metersPerTexel = meters × px / 短边像素`。近的一幕（全身像 2.4 米）一个设计纹素（0.09 米）≈ 15 像素，块面大、描边清楚。
- 开着时分图的循环（`clubvista/world.ts` 的 `drawOver`）**不画世界**，只画这一幕：模拟照走（钟、人、来访、病人的体力条），手机上省掉一整遍世界的渲染（几千个网格 + 法线 pass）。
  这一幕自己就几十个网格。
- 灯：一盏带投影的平行光（和世界一样一盏、一样带投影）→ 材质的着色器程序不变（three 按灯的数量和种类编程序），不重编。
- 框：整屏。左上名牌、底下对话框、左右 ‹ ›、右下 ✕ / ✓（和手的特写同一种圆钮）。开着时：右下三键和日钟压暗（同特写的 `body.k2-closeup`），
  世界上的东西（圆环、头上的气泡和符号、地上的点、标签）藏起来（`body.game-stage`）。
- 手指：点（< 10 px、< 600 ms）= `tap`；按住挪过 10 px = 拖（按在能拖的东西上）或者转（按在空白处、`spinDrag`）。只用 Pointer Events。

## 静场、调试

- `host.hush` 静场时只有 `spec.f === reason` 的能开；静下来那一刻开着的一幕收掉（当 ✕）。
- `window.__game.stage()` → `{ open, title, taps, drags, spin, line }`；`__game.stageWhere(名字)` → 这一幕里某个有名字（`obj.name`）的东西在屏幕上哪（脚本点它用）。
- clubwalk.html 不给后台：`host.stage` 直接 `{ ok: false }`（那里的玩法不用它）。

## 顺带改的两处小公共

- **点人的圆环**：玩法自己给的一圈（`host.ring(who, items)`）最多 **5** 个（默认那一圈照旧 4 个）——门诊的病人是医生那样的五个：对话 / 看 / 测 / 给 / 让他走。
  5 个盘 56 px、半径 64 px，相邻两盘中心隔 75 px，不挤。
- **完成小块** `host.done(name, amount, { unit })`：`unit` 给了（比如 `'clinic-cheque'`）= 金额前面画那个图标、不往钱那儿飞金币——这笔还不是钱（支票，存了才是）。

## 验证

门诊的场景脚本（`tools/scen/clinic-vista.mjs`，竖屏 390 × 844 真触摸）把六种一幕各开过、各截一张；数字和截图见 [clinic-play.md](clinic-play.md)。
`vista-game.mjs` 照旧全过（没有一幕开着时 `drawOver` 是 null，世界照常画）。

## 已知问题

- 一幕里没有画"手"（参考里那只手）：手指本身就是手，拖着的东西跟着手指走。
- 横屏时一幕的镜头按短边（高）算，人在中间，两边空着背景色。
- 背景是一块平色（`bg`）+ 玩法自己摆的地板、墙；没有把世界当背景（世界停画了）。
