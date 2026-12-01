# 球员门诊 · 新的几幕和总监的手（STAGES，第 1 波，2026-12-01）

任务见 [README.md](README.md) 第 1 波 STAGES 那一行；设计 [clinic.md](../../design/clinic.md) 第 5、6 节、第 8 节第 1、2 条、最后"游戏流程 demo 的范围"；
一幕的接口 `host.stage` 见 [integ4.md](../2026-11-26-stier/integ4.md)；照的是《大脚怪》医生的每一幕（[研究](../../design/research-sneaky-sasquatch-interaction.md) 丙篇）。

五幕新的，加一份共用的手：

| 一幕 | 文件 | 手在做什么 | 完成要点几下 |
| --- | --- | --- | --- |
| X 光 | `clubgame/clinic/stage-xray.ts` | 拧电压旋钮、握摇杆推、食指按红钮、捏起片子 | 3（旋钮、摇杆、红钮；片子自己举起来） |
| 手术小 demo | `stage-surgery.ts` | 捏着镊子夹、拉、放进弯盘 | 卡几样按几下（demo 三样 = 3） |
| 扩建图纸 | `stage-build.ts` | 捏一张房间卡拖到亮着的房间上、握印章盖下去 | 2 |
| 改技术动作 | `stage-lesson.ts` | 捏住一个关节点拖到别处 | 2（拖一下 + ✓） |
| 平板 | `stage-tablet.ts` | 捏住一叠卡拖到屏上 | 2（拖一下 + ✕） |
| 总监的手 + 共用小工具 | `hands.ts` | — | — |
| 调试入口 | `stage-demo.ts`（+ `clubgame/main.ts` 一行动态 import） | — | — |

每一幕只写**机器上的事实**（第 0 条，[review-2.md](../2026-11-26-stier/review-2.md)）：电压表的数、监视器上的像、片角的 "R · 86kV · 右肘"、心跳数和心跳条、卡上的名字和价钱、平板上"✓ 他的原话"。
结论（该照哪、电压多少合适、哪个关节错了、这病是什么）都不写：靠看监视器、看虚线小人、看结果自己攒。
**病的内容还没定**：每一幕"看到什么"都从参数来（片子上画什么、卡着什么、哪个关节歪、几张卡叫什么），现在是占位图形；调用方（INTEG + 第 2 波 CASES）给真的。

## 怎么打开（调试入口）

`clubvista.html?stagedemo=<xray|surgery|build|lesson|tablet>`：游戏照常起来，1.2 秒后直接开那一幕（占位参数，见 `stage-demo.ts` 的 `spec()`）；
收了以后 1.5 秒再开一次（反复试手感）；`&again=0` 不再开。结果记在 `window.__stagedemo`（`last` 最后一次 close 的 data、`log` 回调记下的、`opened` 开了几次、`open(kind)` 再开一幕）。
截图对比用 `&hour=10.5`（一幕的材质跟着天光的三档颜色走，早上偏粉）。`&hz=1` 把按区描成洋红虚线框（调按区大小）。

```
http://localhost:5403/clubvista.html?gamereset=1&stagedemo=xray&hour=10.5
```

接线：`clubgame/main.ts` 最后 `mountGame()` 之后加了一行（只在 URL 带 `stagedemo` 时动态 import，不进主包）：

```ts
if (/[?&]stagedemo=/.test(location.search)) void import('./clinic/stage-demo').then((m) => m.mountStageDemo());
```

## 总监的手（`hands.ts`）

一只 3D 的手（同一条像素管线：色阶、描边），从屏幕右下伸进来：晒黑的手背朝镜头、青绿袖子 + 金色袖口（总监的衣服，`clubsite/people/rig/director.ts`），
袖子一直伸到屏外。**一幕里看得见的控件都是 3D 画出来的**（旋钮、摇杆、红钮、卡、印章、关节点），手盖在它们上面；按区是透明的 DOM（≥ 48 px）只管手指。
字和图画在画布屏（`CanvasTexture` 的平片）上，所以手也能盖在屏上（DOM 做不到）。

```ts
import { mountHand, canvasScreen, pixText, pixFontReady, iconTo, makeTweezers, type HandPose } from './hands';

build(s) {
  const rig = mountHand(s, d.ctx, { rest: [0.8, 0.9] });   // 闲着时手放在屏宽 80%、屏高 90%（可以出屏），张开
  rig.zone({
    name: 'knob',                     // 脚本按 [data-zone=knob] 找
    at: knobObj,                      // 跟着一个 3D 东西（或 () => Vector3）
    size: 96,                         // 边长 CSS 像素 / [宽, 高] / 'box'（投影包围盒，最小 48）
    pose: 'twist',                    // 按下时的手势
    grip: () => s.project(...),       // 按着时手放哪（旋钮中心、摇杆球头）；不给 = 手指在哪
    enabled: () => !busy,
    down(x, y) {}, move(x, y, dx, dy) {}, up(x, y, moved) {}, tap() {},
  });
  rig.lock(() => ({ x, y, pose: 'pinch' }) | null);   // 接管（片子举起来时手捏着它的角）
  rig.hand.push(1);                    // 按下去（按钮）
  rig.hand.hold(tool, tip);            // 捏一件工具（着力点换成工具尖）
}
```

- 手势 `HandPose`：`open` 张开（闲着）· `point` 伸食指（点、敲屏）· `press` 按下去 · `pinch` 拇指食指捏（卡片、镊子、关节点）· `grab` 握拳（摇杆、印章）· `twist` 五指成爪（拧旋钮）。
- 手跟着手指：按在一幕里任何地方（不在按区上）手跳过去大半、伸食指；按区按下时换成按区的手势、放到 `grip()`；松手停 0.9 秒回 rest。框的 ✕ / ✓ / ‹ › 不招手。
- 手一直在镜头前 3 米（盖在一幕所有东西前面）、大小 = 一屏短边的 26%（跟着 `s.view.meters` 变，推近时也一样大）、不投影。
- 手只是演出：不碰模拟、不决定数值。`window.__hand()` = 手现在在屏幕哪、什么手势（脚本用）。
- 其他小工具：`canvasScreen(宽米, 高米, 画布宽, 高)`（`.g` 画、`.flush()` 送上去、`.toWorld(x, y)`）、`pixText`（点阵字，12 px 一档）、`pixArt`（字符点阵图）、`iconTo`（界面图标画到画布上）、`pixFontReady()`、`makeTweezers(ctx)`。

### 给旧的几幕加手（不改 `stages.ts`，INTEG 接的时候照这个改）

`stages.ts` 的六幕（全身像、递东西、录像、跑步机、查拍子、穿线、货架）各自的 `build(s)` 里加一行就有手：

```ts
const rig = mountHand(s, d.ctx, { rest: [0.82, 0.92] });
```

- **3D 东西上的点 / 拖**（`s.tap` / `s.drag`：查拍子点拍面、递东西拖到他身上、穿线拖线卷）：手自动跟着手指（伸食指）。拖东西时想要"捏着"：
  `s.drag(it, { start() { rig.lock(() => ({ ...s.project(it.getWorldPosition(v)), pose: 'pinch' })); }, drop() { rig.lock(null); … } })`。
- **货架那一幕**（整屏一块 DOM 按区点层）：换成 `rig.zone({ name: 'level-1', at: 那一层的空点, size: [260, 90], pose: 'grab', tap: … })` 三个，手伸进那一层拿。
- **DOM 控件**（录像的红钮 `.cl-recbtn`、跑步机的绿钮 `.cl-hold`、穿线的张力旋钮 `.cl-knob`、录像的取景框 `.cl-aim`）：
  手会跟过去，但画在 DOM 下面（被按钮盖住）。要"手在上面"就照 X 光那一幕把控件换成 3D 的 + `rig.zone`（红钮 `pose: 'press'` + `rig.hand.push`、绿钮 `press`、旋钮 `twist`、取景框 `pinch`）。
- 全身像（看）里推近的放大镜点是 `clubsite/stage/zoom.ts` 的 DOM 点，UI 代理在去掉它（"点到哪推近到哪"）；手不用管，点哪里手就伸食指到哪里。

## 一幕一幕

所有一幕都 `f: 'clinic'`，返回 `StageSpec`，用 `host.stage(spec)` 开。`d: StageDeps` 就是 `stages.ts` 里那个（`host`、`ctx`、`asset(id)`）。

### X 光（`xrayStage(d, o)`）

控制室的一角：上面一扇铅玻璃窗（里面他站在探测板前，机头对着他，背墙一块辐射警示牌），中间墙上一台监视器（实时的透视像 + 十字线 + 取景框），
下面控制台：电压表（弧形刻度 40–150 kV，130 以上一段红）+ 三位数码管 + 电压旋钮、摇杆（台子上一根竖杆红球头）、黄黑护圈的红钮、出片口、两颗指示灯、钥匙开关。

- **拧旋钮**（按住上下 / 左右拖）：电压变，表针和数码管跟着；监视器上的像跟着变：电压不够 = 暗 + 雪花，电压高了 = 发白（骨头看不见）。
- **推摇杆**（按住往一边推）：取景往那边走（速度控制，推得越歪走得越快）；松手时离某一处很近（14 px 以内）机器自己对正。
- **按红钮**：拍。片子从出片口冒出来，手捏起来举到监视器前看 3 秒；**能用的**（对准了一处、电压在 [lo, hi] 里）自己收起来交出去（点片子 = 早点收）；
  **照过头**（> hi）：监视器红框闪 + 屏中间 "DANGER"、窗里他一哆嗦、脸换成疼、底下他喊一句（`ouch`，默认"哎哟！"）、片子是白的；**发黑**（< lo）、**没对准**：片子扔掉，重拍。
- 开局：电压 58（暗）、取景在他左肩外面（几乎什么都看不见）——拧一下就看见他了。

```ts
xrayStage(d, {
  who, name,
  kv: [72, 98],                                   // 合适的电压：低于 lo 发黑、高于 hi 照过头（病人不一样，表上不写）
  body: {                                         // 片子上看见什么（病例给）
    bone: '#e4ecf0',                              // 骨头颜色
    boneAt: { elbow: '#c8a0ff' },                 // 某几处换颜色（假医学：发紫 = 旋多）
    things: [{ at: 'elbow', dx: -2, dy: 4, shape: 'ball' }],   // 卡着的：ball / whistle / figure / ring，或 draw(g, x, y) 自己画
    draw(g, at) {},                               // 骨架之上再画（身体图 200 × 420，at(部位) = 中心）；plain: true = 不画默认骨架
  },
  ouch: '哎哟！',
  shot(r) {},                                     // 每拍一张（废片也调）
  done(r) {},                                     // 拍到能用的那张
});
// r: XrayShot = { ok, why: 'ok' | 'over' | 'under' | 'aim', region: 'head'|'chest'|'belly'|'elbow'|'hand'|'knee'|'foot' | null, kv, film: HTMLCanvasElement(148×92) }
// host.stage 的结果：拍到能用的 → { ok: true, data: XrayShot }；✕ → { ok: false }
```

部位（`XRAY_REGIONS`）是固定的 7 处，他的右边（揉的、疼的那边）；`XRAY_AT` 是它们在身体图上的中心（调用方自己画时用）。片角印 "R 86kV" 和部位名（`XRAY_TXT.region`）。
调试：`window.__xray` = `{ kv(), aim(), region(), shot(), hand() }`。

### 手术小 demo（`surgeryStage(d, o)`）

手术台从上往下看：他躺着只露出头（脸朝上、白枕头），身上盖绿布，中间开一个口子（四角四个夹子），里面粉的肉、三根一跳一跳的血管、卡着的东西（每样底下一个暗窝）；
头上一台监视器：心电线、心跳数、一颗跳的心、**心跳条**，左上一排小方块 = 还剩几样（机器上的计数）；左下架在他腿上的器械托盘：弯盘 + 几样器械。手捏着镊子从右下伸进来。

- 一根手指按住不放：**镊子尖在手指上面 64 px**（手指不挡着尖）。尖停在一样东西上 0.35 秒 = 夹住（镊子合上）；东西每跳一下心就挪一点（趁两下之间夹）。
- 往外拉：**头 5 厘米还卡着要慢**；**心跳那一下手要停住**（那一下还在拉 = 扯到了：出血、掉回去、条掉 9%）；拉太快 = 滑掉（条掉 5%）。夹着东西的时候尖是抬着的，碰不到血管。
- 出了口子拖到弯盘上松手 = 取出来一样；在别处松手 = 掉回去。都放进弯盘 = 完。
- 空着的镊子尖碰到血管 = 出血（红点、条掉得快）。条一直在慢慢掉（麻药的时间），掉光 = 失败；条越低心跳越快、东西挪得越远。
- 节奏提示：心跳前 0.2 秒血管先鼓起来一点、心电线有个小 P 波；跳的那一下血管鼓、心亮。

```ts
surgeryStage(d, {
  who, name,
  things: [{ shape: 'ball' }, { shape: 'whistle' }, { shape: 'figure' }],   // 或 thing: {…} 一样；make(ctx) 给自己的 3D 东西（4～7 厘米，原点在中心）
  hard: 0.5,                                      // 0..1：心跳快慢、挪多远、条掉多快、拉多快会滑
  done(r) {},
});
// r: SurgeryResult = { ok, hp (0..1 剩下的条), sec, bleeds, slips }；host.stage → { ok: true, data: r }（ok 在 r 里）；中途 ✕ → { ok: false }
```

调试：`window.__surgery` = `{ state(): 'free'|'held'|'out'|'done'|'dead', left(), hp(), bpm(), thing(), dish(), exit(), tipUp, beat(), bleeds(), slips(), why() }`。

### 扩建图纸（`buildStage(d, o)`）

从上往下看一张木桌：摊开一张蓝图（白线画的房间，每间一个小图；空房间是虚线框，**你点的那间亮黄、一呼一吸**；右下图签、左下指北针），
下面一排房间卡（图、名字、价钱），右下一枚红印章在印泥上，左下杯子、铅笔，右边一把尺。

- 捏一张卡拖到亮着的房间上 → 卡缩成那间那么大贴上去；拖到别处 = 回去；再拖另一张 = 换。
- 点印章 → 手握着它举起、盖到卡上（`pay(card)` 在盖下去那一刻调）→ 卡上一个红圈"付讫" → 0.9 秒后收，交出 `{ slot, card, price }`。没放卡点印章 = 拿起来在印泥上蘸一下放回去。
- **钱不够的卡是灰的**：按它只抖一下，拖不动。`pay` 返回 false（比如钱在这一刻变了）= 卡退回来。

```ts
buildStage(d, {
  plan: PLAN_1F,                                  // 默认 clinic.md 第 7 节的 1F；{ cols, rows, rooms: [{ id, x, y, w, h, kind: 'room'|'slot'|'hall', mark }] }
  lit: 'slot-a',                                  // 亮着的空房间
  cards: [{ id: 'xray', label: '影像室', price: 1200, icon: 'xray' }, …],   // icon：占位图 xray/surgery/diet/gym/floor2 或界面图标 id；draw(g,x,y,w,h) 自己画
  cash: 1800,
  pay: (card) => CL.buildRoom(g, slot, card) !== null,   // SIM 的命令
  done(r) {},
});
// host.stage → { ok: true, data: { slot, card, price } }；✕ → { ok: false }
```

调试：`window.__build` = `{ card(id), lit(), filled(), stamp() }`。加盖二楼：给一张 `{ id: 'floor2', icon: 'floor2' }` 的卡，`plan` 里给一个 `slot` 当楼顶（或者 MAP / INTEG 定一张二楼的图纸）。

### 改技术动作（`lessonStage(d, o)`）

后院的场：蓝色硬地、白线、深绿挡风网、网柱和上面一截铁丝网、远处一道淡紫的山；左边三脚架上一台摄像机。他侧过身（右边朝镜头、脸朝屏幕右边），
慢放 0.3 倍挥一拍正手（拍头走过的路留下一串点，球从右边飞来、碰拍、飞出去），停在击球那一下：身上亮出五个关节点（肩、肘、腕、髋、膝，一样亮），
旁边一副青色虚线小人 = 录像软件里的"标准动作"（机器上的事实，不标"这里错了"）。

- 捏住一个点（离手指最近的，36 px 内）拖：他的那个关节跟着手指走（骨头长度不变，够不着停在最近处）。松手 = 再慢放一遍：新的一串点（黄绿）和上一串（珊瑚色）并排，球这回怎么飞。
- 可以再拖；✓ 收，交出每个关节挪了多少、离标准多远。

```ts
lessonStage(d, {
  who, name,
  fault: { joint: 'wrist', off: [-0.1, -0.16] },  // 哪个关节歪、击球那一下比标准挪了多少（米，画面平面 [右, 上]）；Joint = shoulder|elbow|wrist|hip|knee
  guide: true,                                    // 画不画虚线小人
  done(r) {},                                     // 只在 ✓ 时调
});
// r: LessonResult = { moved: { wrist: [dx, dy] }, err: { shoulder, elbow, wrist, hip, knee }（米）, worst }
// host.stage → ✓：{ ok: true, data: r }；✕：{ ok: false }
```

`off` 是"真的歪这么多"：建的时候迭代几下让 IK 摆出来的关节真落在那（肘的挪动有限：腕钉住时肘只能绕肩—腕那条线转，挪得动的不多，**歪的关节用腕 / 髋 / 膝最明显**）。
判对错归调用方（比如 `err[fault.joint] < 0.04 && 别的关节没挪 > 0.06` = 改好了）。调试：`window.__lesson` = `{ phase(), dot(j), textbook(j), result() }`。

### 平板（`tabletStage(d, o)`）

取代 `index.ts` 的 `openTablet`（"老教练的平板"那块浮在地图上的紫色面板）。整屏是桌面的特写：一块平板平放（连着充电线），旁边杯子、笔、小仙人掌、便利贴；
屏上：青色顶栏、老教练的小头像（点阵）+ 一个对话泡（一个字一个字打出来，`*词*` 标红），有新东西时泡右上一个红点、屏中间一个虚线框 + 一闪一闪的下箭头。
查到的东西是平板下面扇开的一叠卡（图标 + 名字）。

- 捏住那一叠拖到屏上 → 卡一张张滑进去 → 屏上"症状已添加"+ 一行行"✓ 图标 名字" → 头像说 `enter(ids)` 返回的那一句。✕ 收。
- 没有新卡：一打开就 `enter([])`，头像直接说。点屏 = 头像再说一遍。

```ts
tabletStage(d, {
  cards: a.fresh.map((p) => ({ id: p, label: PROBE_NAME[p], icon: DATA_ICON[p] })),
  entered: v.entered.map(…),                      // 以前输过的（屏上先列出来）
  enter: (ids) => {                               // 输进去 → 头像那一句（只说下一步；查够了只说"该你拿主意了"）
    const a = CL.enter(g, ids as CL.Probe[]) ?? CL.advise(v);
    return a.settled ? TABLET_SETTLED : a.next ? tabletNext(a.next) : TABLET_SETTLED;
  },
});
// host.stage → ✕：{ ok: false }（输进去的事在 enter 里已经做了）
```

调试：`window.__tablet` = `{ pile(), screen(), said(), added(), rows() }`。

## 场景脚本和截图

脚本在 `docs/lab/2026-12-01-clinic-demo/scen/`（`stage-<幕>.mjs` + 共用 `_stage.mjs`；`peek.mjs` 开着的一幕截一张），用 `docs/lab/2026-11-26-stier/tools/stplay.mjs` 跑：
竖屏 390×844、2 倍像素、触屏；点按用 `touchscreen.tap`，按住 / 拖用 CDP 的 `Input.dispatchTouchEvent`（真触摸，像手指一样）。截图在 `~/workspace/tennis-director-refs/clinic-demo/stages/<幕>/`（不进仓库）。

```
PORT=5403 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage-xray.mjs \
  ~/workspace/tennis-director-refs/clinic-demo/stages/xray "http://localhost:5403/clubvista.html?gamereset=1&stagedemo=xray&again=0&hour=10.5"
```

| 一幕 | 脚本做了什么 | 结果（2026-12-01） | 截图 |
| --- | --- | --- | --- |
| X 光 | 拧到 135 kV → 摇杆推到右肘 → 按红钮（照过头）→ 拧回 86 → 再按 | 第一遍 3 下（旋钮、摇杆、红钮）：DANGER 红框、他喊"哎哟！"、白片扔掉；重拍 2 下：`{ ok, region: 'elbow', kv: 86 }`，片子上紫色的肘骨里一颗球 | `open` 开局（暗、取景在肩外）· `kv-high` · `aimed-elbow-high` 发白的像 · `danger` 红框 + 喊疼 · `kv-ok` 手在旋钮上 · `fire-press` 手按红钮 · `film-up` 片子举在监视器前 |
| 手术 | 三样东西，每样：心跳刚过按下 → 尖跟着东西直到夹住 → 两拍之间拉一小段、心跳那一下停住 → 拖到弯盘松手 | 按 3 下，`{ ok: true, hp: 0.6, sec: 29.7, bleeds: 1, slips: 0 }`（机器人拉得很碎，人手快一些）；`ROUGH=1`（一口气拉、不看心跳）：一样都没取出来，8 下里滑掉 / 扯到 8 次，条掉到 0.39 | `open` · `tip-on-thing` 镊子尖落在球上 · `out` 夹着出了口子 · `over-dish` · `done` 三样都在弯盘里、心跳快了、条短了一截 |
| 扩建 | 先拖灰的"手术室"（钱不够）→ 拖"影像室"到亮着的空房间 → 点印章 | 灰卡拖不动（抖一下）；2 下：`{ slot: 'slot-a', card: 'xray', price: 1200 }`，`pay('xray')` 调了一次 | `open` · `grey-card-shakes` · `dragging-card` 手捏着卡 · `card-on-slot` · `stamp-down` 印章盖下去 · `paid` 卡上红圈 |
| 改动作 | 慢放一遍 → 停在击球 → 把腕那个点拖到虚线小人的腕上 → 再慢放 → ✓ | 2 下：`{ moved: { wrist: [0.072, 0.315] }, err.wrist 0.016, worst 0.02 }`；`ONLY=wrong`（拖肘不碰腕）：`err.wrist 0.184、err.elbow 0.067` | `slowmo` · `paused-joints` 五个点 + 虚线小人（腕垂得低）· `dragging-joint` 手捏着点 · `replay` 再慢放 · `after-replay` 两串点并排 |
| 平板 | 那一叠拖到屏上 → 等头像说完 → ✕ | 2 下：`enter(['talk','look','xray'])` 调一次，头像说"查得差不多了，该你拿主意了" | `open` · `dragging-pile` · `cards-sliding-in` · `coach-says` |

每一幕：手在画面里（`window.__hand()` 每张都记了）；完成 ≤ 4 下；字只写机器上的事实；按区、按钮都 ≥ 44 px（脚本 `targets()` 记在 log：X 光三个 96、手术 380×440、卡 98～106 × 124～129、印章 88、关节一块 300×420、平板一叠 158×111、✕ / ✓ 60）；
控制台 0 报错（五个脚本的 `report.json` 都是 `errors: []`）。

## 要 INTEG 配合的（`clubgame/clinic/index.ts`，第 2 波）

1. **平板换成这一幕**：`openTablet()` 里两次 `host.closeup({ … '老教练的平板' … })` 换成一次 `host.stage(tabletStage(deps, { cards, entered, enter }))`（上面的例子）；没有 visit 时那句 `TXT.noData` 照旧。
   `index.ts` 的 `tablets` 上的 `setAlert` 红点照旧。
2. **X 光**：圆环"查"里加 X 光（SIM 的查法 `xray`，影像室建了才有）→ 他走去 `clinic:xray-bed`、总监走到 `clinic:xray-panel` → `host.stage(xrayStage(deps, { who, name, kv: 病例给, body: 病例给, done: (r) => CL.probe(g, 'xray') … }))`；
   片子（`r.film` 画布）可以当查到的卡的图（平板卡的 `icon` 现在只收界面图标 id，要片子缩略图就给 `TabletCard` 加一个 `draw`，我来加）。
3. **手术**：外科医生当面确认 ✓ 以后 `host.stage(surgeryStage(deps, { who, name, things: 病例给, hard: 按档, done: (r) => CL.treat(g, 'surgery', r.ok …) }))`；失败的后果（事故、赔钱、复诊纸）由 SIM 定。
4. **扩建**：空房间的"待建"牌（`clinic:slot-a-sign` …）点了 → `host.stage(buildStage(deps, { lit: 'slot-a', cards: SIM 给能建的、价钱, cash: g 的钱, pay: (k) => CL.buildRoom(g, 'slot-a', k) }))`
   → 结果 `ok` 时 `rooms.setRoom('clinic', 'a', 'building')`（MAP 的接口），第二天 SIM 的 `built` 事件里换成建好的。二楼：卡 `floor2` → `CL.buildFloor2(g)` + `setFloor2(true)`。
   `plan` 想跟 MAP 的真平面一致就按 `clubvista/map-clinic.ts` 的房间给（现在用 `PLAN_1F` 占位）。
5. **改动作**：后院 `yard:serve-spot` 他挥拍、总监在 `yard:coach-spot` → `host.stage(lessonStage(deps, { who, name, fault: 病例给, done: (r) => CL.treat(g, 'lesson', …) }))`，对不对由 SIM 按 `r.err` 判。
6. **旧几幕加手**：照上面"给旧的几幕加手"，在 `stages.ts` 每个 `build(s)` 里加 `mountHand`（我没动 `stages.ts`）；货架、录像、跑步机的 DOM 控件想要手盖在上面得换成 3D + `rig.zone`（X 光那一幕是样板）。
7. `stage-demo.ts` 和 `main.ts` 那一行是调试入口，留着不碍事（只在 `?stagedemo=` 时加载）。

## 已知问题、没做的

- **病的内容是占位的**：片子上的骨架是简单的白线骨头 + 占位的球 / 哨子 / 小人；手术的三样东西是占位的；改动作的歪法只是"腕垂低了"。CASES 定了以后给参数。
- 文案（标题、"哎哟！"、"DANGER"、"付讫"、"症状已添加"、"你有新数据要输入"、部位名）写在各文件顶上的 `*_TXT` 常量里，跟现在 `clinic/text.ts` 一样还没进 i18n 表；新字（"付讫"等）可能不在点阵字子集里（落回系统字，重跑 `font-zh/subset-chars.py`）。
- 地图上的日钟、屏外箭头在一幕里还透出来（UI 代理在做"切进一幕时藏掉"）；右上的钱在一幕里照旧显示。
- 手术的节奏全靠眼睛看（心电线、血管鼓）；没有声音（嘀——）。手机上手指的抖动会让"拉太快"偶尔误判，阈值（头 5 厘米 0.37 m/s、之后 0.8 m/s、心跳那一下 0.08 m/s）可能要按真手指再调。
- 改动作里肘的歪法挪不动多少（IK：腕钉住），歪的关节用腕 / 髋 / 膝更明显；挥拍是人像现成的 `forehand` 姿势 + IK 偏移，没有对着 1/30 秒连拍细调。
- X 光的透视像是一张画好的身体图在监视器上平移（不是真的从 3D 人算出来的）；窗里那个人是缩小的近景人像（0.2 倍）。
- 手是一只右手；横屏没调过（一幕都按竖屏短边算镜头，横屏时两边空着）。
