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

## 近景人像（ART-PORTRAIT，2026-11-29）

一幕里的人不再是世界里的 Q 版人放大（方块大头、黑条眼睛）：`clubsite/portrait/` 按**同一个人的演员表长相**（`CastLook`：肤色、发色发型、帽子、眼镜、胡子、衣服 / 滚边 / 下装 / 鞋的颜色、身高胖瘦）另建一个近景用的人。
世界里的人（`clubsite/people`）一行没动。比例比 Q 版正常一点（约 4 个头高，头还是大：脸要读得出），一幕里一个设计纹素 ≈ 15 像素，所以眼睛、手指、断了的一根线都是"真尺寸"建的。

```ts
import { makePortrait } from '../clubsite/portrait';          // 底层：任何 CastLook
import { portraitOf, portraitView, clinicClues, frontClues } from '../clubgame/portrait';   // 玩法用：按演员表 id

const p = portraitOf(ctx, who, { clues: ['rub'], racket: facts });   // p.root 名字 stage-person
s.spin.add(p.root);                       // root.userData.update 每帧自己走：呼吸、眨眼、揉、汗往下掉、手抖
view: portraitView(clues)                 // 全身像的镜头：竖屏宽 1.3 米（身边有箱子 / 孩子 / 球友 1.5 米），脚落在对话框上沿
p.expr('happy');                          // 换表情
p.wear('sleeve');                         // 递过去的东西戴上：sleeve 护肘 · tape 肌贴 · wrap 绷带 · ice 冰袋（后颈）· towel 毛巾（搭脖子）
p.wear('hand', obj);                      // 别的东西拿在左手
p.racket                                  // 他手里的拍子组（名字 racket；部件 handle / frame / strings / damp；userData.head = 拍头中心）
```

和世界里的人同样的接口（老代码不用改）：`userData.pose('idle' | 'walk' | 'forehand', phase)`（录像室、跑步机）、`userData.setProp('racket' | null)`、手组名字 `armL.hand` / `armR.hand`。

**表情**（`Expr`）：`calm` 平常（椭圆眼 + 高光、小笑）· `pain` 疼（>< 闭紧、眉头往上皱、咬紧一排牙）· `tired` 累（半睁的眼 + 眼下青、喘气的 o 形嘴随呼吸一张一合、脸颊红）·
`happy` 高兴（^^ 眼、张嘴笑露舌头、脸颊红）· `cross` 不满（上眼皮压下来、眉头往下拧、嘴角往下）· `blank` "……"（两颗小黑点、一字嘴、脑门一颗冷汗）。
不给就按线索挑：疼的 → pain、攥紧 / 震手 → cross、热 / 汗 / 渴 → tired、找东西 / 拍子坏了 → blank、来打球 → happy。递对了 → happy，递错了 → blank（门诊、柜台那两幕已接）。

**线索 → 怎么画**（不写字；`Clue`，门诊 `clinicClues(look, hurt, urgent)`、前台 `frontClues(guest)` 换过来）：

| 线索 | 玩法里是 | 怎么画 |
| --- | --- | --- |
| `rub` | 门诊 看 = 揉手肘 | 右臂折起来（拳头到胸口、肘尖朝下往外支），左手从下面托着右肘一圈圈地揉；肘边三道红线一跳一跳；疼的脸、头歪向那边；拍子靠在右腿边 |
| `knuckle` | 指节发白 | 右手攥着拍子举在胸前、拳面朝你：一排四个发白的指节 + 指缝里攥出的红印，手在抖；不满的脸 |
| `sleeve` | 护肘（递了护肘也这样） | 右肘套着黑色氯丁橡胶护肘、上下一道青边（长袖的人袖子卷起来） |
| `tape` | 肌贴 | 右前臂两条粉红肌贴从腕上到肘下 + 肘下一圈 |
| `wrap` | 手腕绑着 | 右手腕几圈白纱布 + 耷拉的一截尾巴 |
| `red` | 晒伤 / 中暑 / 脸通红 | 脸、脖子、胳膊整个晒红，两颊一大片红；头顶冒三道热气；左手在脸边扇风；累的脸 |
| `sweat` | 大汗 / 抽筋那位 | 脑门、太阳穴几颗大蓝汗珠，两边往外甩汗；衣服湿了几块（腋下两块、胸口一团往下挂一滴、后背一大片）——同色深一档、不规则的边，像湿不像口袋；左手背抹脑门 |
| `limp` | 复诊（上回给错了） | 重心压左腿、身子歪，右脚踮着、膝盖往前，右手按着大腿；脚踝边红线一跳一跳；拍子换左手 |
| `cramp` | 急的：抽筋 | 侧过身、弯腰、右腿往前伸，右手抓着小腿肚、脚绷着；小腿边红线 + 大汗 |
| `shake` | 没避震器（拍子震手） | 拿拍子的右手举在身侧直抖，两边各两道抖的弧线，左手扶着右手腕；不满的脸 |
| `show` + 拍子 | 起毛 / 断线 | 把拍子举到身侧、拍面朝你（不挡脸）："……"的脸。起毛 = 线的交叉处一撮撮白毛；断线 = 那一根中间空一截，两个断头卷着往外翘；拍框掉漆 = 框上三段灰；握把小 = 拍柄细一圈、缠白手胶 |
| `wet` | 前台 要毛巾 | 同 `sweat`（汗珠、湿衣服）+ 一头湿发 + 两手在胸前拧一条湿透的小毛巾、水往下滴 |
| `bottle` | 要水 | 右手倒提一只空塑料瓶（浅青、没水线），瓶口对着张开的嘴、瓶底朝天，最后一滴往下掉；头往后仰；累的脸 |
| `bag` | 来签到 | 背上一只长拍包，三截拍柄从右肩后面露出来；正面看得见两根肩带和扣子，右手大拇指勾着肩带；高兴的脸 |
| `case`（`duffel`） | 寄行李（大箱子 / 小箱子） | 右手握着拉杆，拉杆箱斜靠在右后方（轮子着地、行李牌），小行李 = 小一号的箱子（盲测里斜挎的旅行包读不出"要寄存"，前台不用了；`duffel` 留着） |
| `kid` / `pal` | 订场（儿童场 / 大场） | 左手牵着一个孩子（随大人的肤色发色，举着手够大人的手）/ 身后一个扛着拍子的球友，他左手往后一指；他自己拎着拍子 |
| `search` | 来找东西 | 两个裤兜翻出来（白兜布耷拉在外面）、两手一摊、头一歪；"……"的脸（衣服的颜色就是他丢的那件的颜色） |
| `shoes` | 收货单的梗"球鞋左右穿反了" | 两只鞋左右对调：鞋头的鼓包朝外撇、外侧的条纹到了里面，脚尖外八，低头看着 |

‹ › 转 45° / 90° / 背面也成立：拍包在背上、湿的那块在后背、马尾 / 发髻在后面、拉杆箱在右后方。
墨镜（演员表里戴墨镜的人）在一幕里摘下来、一条腿勾在领口斜挂着：眼睛露出来，那副墨镜还在，认得出是他（推到脑门上的版本盲测里被看成"头顶又一双眼睛"）。

**线索盲测**（只读的评判子代理只看图，21 张，每种线索一个不同的人；严格算 / 部分对的算半分）：第 1 轮 11/21；第 2 轮 11/21（≈ 64%）；第 3 轮 12/21 = 57%（≈ 67%）。
一眼读对：护肘、绷带、晒红 / 中暑、大汗、跛、起毛、断线、渴、签到拍包、拉杆箱、带球友订场。读偏：肌贴（"夹板 / 护腕"）、震手、拧湿毛巾、牵孩子（"报儿童课"）、抽筋（"崴脚"）。
读错：揉手肘（三轮都读成手腕）、指节发白、翻裤兜找东西、球鞋穿反。没到 80% 的目标。

调试 / 截图：`window.__portrait.open({ who, clues, racket, expr, yaw, meters, y })`（clubvista.html，门诊挂的钩子）开一幕只有这个人；
`tools/portraitshot.mjs`（截一组）、`tools/portrait-set.mjs`（线索全集，`blind` / `turn`）、`tools/portrait-all.sh`（截 + 拼总览）。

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

- 一幕里的人现在是近景人像（上一节）；录像室、跑步机两幕的挥拍 / 跑步是简单的整段姿势，还没有对着 1/30 秒连拍细调。
- 一幕里没有画"手"（参考里那只手）：手指本身就是手，拖着的东西跟着手指走。
- 横屏时一幕的镜头按短边（高）算，人在中间，两边空着背景色。
- 背景是一块平色（`bg`）+ 玩法自己摆的地板、墙；没有把世界当背景（世界停画了）。
