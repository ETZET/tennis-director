// 总监操控的核心（不碰 DOM；界面在 hud.ts）：走路（手指按住 / 键盘 / 点地面寻路）、碰撞、台阶、相机跟随、
// 互动点（用 / 拿 / 放）、手里的东西、一次性动作（busy）、按住干活（hold）、气泡/顶栏/提示的数据。
// 接口说明见 index.ts 顶上。
import * as THREE from 'three';
import { setStride } from '../people/rig/rig';
import { type DriveSpec, type DriveState, driveHit, driveStep, newDriveState } from './drive';
import { type Circle, NavMap, type NavSpec, type Rect } from './nav';

/** 各场景自己那份 PixelPipeline 的结构（只用到这些） */
export interface PipeLike {
  rig: { target: THREE.Vector3; yaw: number; pitch: number; metersPerTexel: number };
  px: number;
  readonly lowSize: THREE.Vector2;
  readonly camera: THREE.Camera;
  pickGround(cssX: number, cssY: number, cssW: number, cssH: number, groundY?: number): THREE.Vector3 | null;
}

export interface PlayState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** 走路速度（米/秒） */
  speed: number;
  /** 手里拿着的东西 */
  held: Item | null;
  /** 正在做一次性动作（busy 的名字），没有 = '' */
  busy: string;
  /** 正在按住干活的互动点 / 东西的 id，没有 = '' */
  holding: string;
  /** 模拟时间（秒） */
  t: number;
  /** 开着车：车的速度、侧滑、转向（drive.ts）；走路 = null */
  drive: DriveState | null;
}

type Label = string | ((s: PlayState) => string);

/** 互动点：场景登记（play.add）。离 at() 的平面距离 ≤ radius 时生效；同时有好几个 → priority 大的、再近的 */
export interface Interactable {
  id: string;
  /** 世界坐标：标记悬在它上方 0.35 米；总监用的时候转身面向它；点屏幕时按它的投影位置命中 */
  at(): THREE.Vector3;
  /** 生效距离（米，总监脚下到 at() 的水平距离） */
  radius: number;
  /** 点它（点屏幕）时走到哪站着；不给 = at() 朝总监方向 radius·0.6 处附近能站的点 */
  stand?(): readonly [number, number] | null;
  priority?: number;
  /**
   * 和手里哪样东西相关（手里东西的 id 前缀，如 's6:spool'、'clay-drag'）：手里正拿着它时，动作键先给这一件（不看 priority），
   * 同样相关的几件里离总监近的先。不给 = 照旧按 priority、距离（INTEG-2 的规矩：动作键给离总监最近、和手里工具相关的那件事）
   */
  tool?: string;
  /** 不显示头顶标记 */
  noMark?: boolean;

  // ── 动作键（大按钮 / 空格 / E）──
  /** 按钮上的字（中文，2～4 个字最好）；没有 label = 这个互动点不占动作键 */
  label?: Label;
  canUse?(s: PlayState): boolean;
  /** 按下那一刻 */
  onUse?(play: Play): void;
  /** 按住期间每个模拟步（dt 秒）；返回 false = 干完了（松手前就结束） */
  onHold?(dt: number, play: Play): boolean | undefined;
  /** 松开（或干完、被打断） */
  onRelease?(play: Play): void;
  /** 按住时的姿势（按 period 循环）；不给 = 'idle' */
  pose?: string;
  /** 按住时还能走多快（米/秒，默认 0 = 站着干） */
  holdSpeed?: number;
  /** 点屏幕走到这里以后自动按一下（只对 onUse，默认 true） */
  autoUse?: boolean;
  /**
   * 点它 = 对它动手（INTEG-3，review-3 第十条）：默认 true —— 点屏幕上它的投影（40 px 内）：够得着就直接做（等同按它的动作键 / 拿放键），
   * 够不着就自己走过去、到了再做（中途手指按住别处 = 取消）。false = 点它不算点到它（点击落到地面 = 走过去，不做事）
   */
  tapToUse?: boolean;
  /**
   * 点它（走到够得着以后）那一刻：给了就调这个、不再按动作键（开圆环、开特写……）。返回 false = 当没接，照旧按动作键
   */
  onTap?(play: Play): boolean | undefined;
  /**
   * 只认短按（门诊第 3 轮，judge-r2：平板、待建牌、楼梯口的牌子）：手指按下到抬起超过 SHORT_TAP_MS 的那一下不算点到它
   * （按住走路时手指常停在路上的它身上，松得快一点就成了"点"，开了一整幕）。点击照旧落到地面 = 走过去
   */
  shortTap?: boolean;
  /**
   * 手里拿着别的东西时点它 = 放下手里的、拿起它（onPickUp 自己负责换手，比如 play.give）。不给 = 拿着东西时点它不算点到
   * （JOBS-A：红土的水管喷头；地上的东西（Item）拿着别的时点它本来就换手）
   */
  swap?: boolean;

  // ── 拿/放键（小按钮 / F / 回车）──
  /** 空手时：按钮上的字（如 "拿毛巾"）；有 onPickUp 才生效 */
  pickLabel?: Label;
  canPickUp?(s: PlayState): boolean;
  /** 一般在里面 play.give(新东西)；默认先做 0.5 秒 pickup 姿势，在中点调用 */
  onPickUp?(play: Play): void;
  /** 手里有东西时：这里收不收它 */
  accepts?(item: Item, s: PlayState): boolean;
  /** 手里有东西时按钮上的字（如 "递毛巾"、"放回架子"） */
  putLabel?: string | ((item: Item, s: PlayState) => string);
  /** 收下：item 已经离手（item.where = 'loose'）；在里面 item.place / stow / remove，都不做就放在总监脚前 */
  onPutDown?(item: Item, play: Play): void;
  /** 拿/放的动作：默认 { pose: 'pickup', dur: 0.5 }；null = 立刻 */
  pickBusy?: { pose: string; dur: number } | null;
}

/** 能拿在手里的东西（play.addItem）：躺在地上 → 走近 "拿起 X"；拿着 → "放下 X" 或放到收它的互动点 */
export interface ItemSpec {
  id: string;
  /** 中文名（按钮 "拿起 毛巾"） */
  name: string;
  /** 地上的样子（拿在手里时：没有 prop 就是这个对象挂到右手上） */
  obj: THREE.Object3D;
  /** 拿在手里用人物的内置道具（'broom' | 'blower' | 'picker' | 'paddle' | 'cup' | 登记过的工具名）；地上的 obj 这时藏起来 */
  prop?: string;
  /** 握点（clubsite/people 的 GripSpec）；不给就读 obj.userData.grip */
  grip?: Record<string, unknown>;
  /** 地上时多近能拿（米，默认 1.0） */
  radius?: number;
  /** 拿着走路的姿势（默认 'walk'；推车、捡球器用 'push'，拖垫 'drag'） */
  carryPose?: string;
  /** 拿着走多快（米/秒，默认跟总监一样） */
  carrySpeed?: number;
  /** 拿在手里时动作键能干的活（扫、吹、浇…）：和互动点的 label/canUse/onUse/onHold/onRelease/pose/holdSpeed 一样 */
  use?: Pick<Interactable, 'label' | 'canUse' | 'onUse' | 'onHold' | 'onRelease' | 'pose' | 'holdSpeed'>;
  /** 放在地上时离地多高（米，默认 0） */
  groundY?: number;
  /** false = 不能随手放下（只能放到收它的互动点） */
  droppable?: boolean;
}

export interface Item {
  readonly id: string;
  readonly spec: ItemSpec;
  readonly obj: THREE.Object3D;
  /** ground = 地上能拿；held = 在总监手里；loose = 刚离手；away = 场景摆到别处（不能拿）；gone = 删了 */
  where: 'ground' | 'held' | 'loose' | 'away' | 'gone';
  /** 摆到地上（能拿）：高度按导航的地面 + groundY */
  place(x: number, z: number, yaw?: number): void;
  /** 挂到 parent 上的本地位置（不能拿：放在柜台上、架子上、交给别人） */
  stow(parent: THREE.Object3D, pos?: THREE.Vector3, rotY?: number): void;
  /** 删掉（从场景拿走） */
  remove(): void;
}

export interface BusySpec {
  /** 名字（state().busy） */
  name?: string;
  /** 秒 */
  dur: number;
  /** 姿势：phase 从 0 走到 1（loop = true 时按姿势的 period 循环） */
  pose?: string;
  loop?: boolean;
  /** 转身面向这个世界点 */
  face?: THREE.Vector3 | readonly [number, number];
  /** 0..1 的进度，每步 */
  tick?(k: number, play: Play): void;
  /** 进度过半那一刻（拿起来、按铃、递过去） */
  mid?(play: Play): void;
  end?(play: Play): void;
}

// ── 手指在地上（INTEG-3）──
/** 一根手指在画面上的点：CSS 像素 + 手指下面那块地（世界点，按总监的高度求交再按落点地面校一次；画面外 / 天上 = null） */
export interface FingerPoint {
  x: number;
  y: number;
  w: number;
  h: number;
  world: THREE.Vector3 | null;
}

/**
 * 工具手势（play.toolGesture）：手里拿着这件工具时，画面上一根手指的"按住 / 滑 / 画"交给它，而不是"往那儿走"。
 * 轻点照旧是轻点（点人、点东西、点地面走过去）；手指过了轻点的门槛（按满 140 ms 或挪过 12 px）那一刻问 down。
 */
export interface ToolGesture {
  /** 这一下要不要：false = 不要（退回按住走）；别的 = 这根手指归手势，直到抬手 */
  down(p: FingerPoint): boolean | undefined;
  /** 手指挪动：path = 按下以来手指下面的世界点（画过的路，相邻 ≥ 0.15 米） */
  move?(p: FingerPoint, path: readonly THREE.Vector3[]): void;
  /** 抬手 */
  up?(p: FingerPoint, path: readonly THREE.Vector3[]): void;
  /** 被打断（第二根手指落下 = 缩放、窗口失焦、手里的东西换了）：当抬手处理 */
  cancel?(): void;
}

/** 拖东西到人身上（play.handoff）：起点 */
export interface HandSource {
  /** 加自己的前缀（'desk:stack'） */
  id: string;
  /** 递的是什么（玩法自己的 id：'towel'、'cup'；回调里原样给回去） */
  thing: string;
  /** 世界里的起点（柜台上那叠毛巾）：手指按在它的投影 px 以内、按住或挪开 = 开始拖。不给 = 只从手里拖（held） */
  at?(): THREE.Vector3 | null;
  /** 手里的东西（id 前缀）：拿着它时，HUD 上"拿 / 放"那一格按住拖 = 拖它 */
  held?: string;
  /** 世界起点的命中半径（CSS 像素，默认 40） */
  px?: number;
  /** 递得着多远的人（米，总监脚下到他，默认 3）：更远的不出圈、松手在他身上 = 放回（先走过去再拖） */
  reach?: number;
  /** 现在能不能拖（总监够不够得着、柜台上还有没有） */
  can?(s: PlayState): boolean;
  /** 跟着手指的小图标（DOM；不给 = 一个小圆点） */
  ghost?(): HTMLElement | null;
  /** 松手在一个人身上：true / 不返回 = 递过去了；false = 他不收（东西放回） */
  give(to: HandTarget, play: Play): boolean | undefined;
}
/** 拖东西时能递的人 */
export interface HandTarget {
  /** 演员表 id 或玩法自己的 id */
  id: string;
  obj: THREE.Object3D;
}
export interface Handoff {
  /** 登记一个起点；返回移除函数 */
  source(s: HandSource): () => void;
  /** 登记谁能收（每次开始拖时问一次，拖的时候每帧再问一次）；返回移除函数 */
  targets(fn: (thing: string, src: HandSource) => readonly HandTarget[]): () => void;
  /** 手指在 (x, y) 按下：世界里的起点命中了谁（只看 at 的） */
  hitSource(x: number, y: number, w: number, h: number): HandSource | null;
  /** 手里的东西能不能拖（HUD 的拿 / 放那一格用） */
  heldSource(): HandSource | null;
  begin(src: HandSource, x: number, y: number, w: number, h: number): void;
  move(x: number, y: number): void;
  /** 松手：'given' 递过去了 / 'back' 放回 */
  end(x: number, y: number): 'given' | 'back' | null;
  cancel(): void;
  /** hud 每帧读：正在拖什么、手指在哪、能递的人、手指下面是谁 */
  ui(): HandUi | null;
}
export interface HandUi {
  src: HandSource;
  x: number;
  y: number;
  targets: readonly HandTarget[];
  over: HandTarget | null;
}

/** 气泡的锚：人（头顶上方）、世界点、或每帧求的点 */
export type Anchor = THREE.Object3D | THREE.Vector3 | (() => THREE.Vector3 | null);

export interface Bubble {
  key: string;
  anchor: Anchor;
  text: string;
  /** 到这个模拟时间消失（Infinity = 一直在，直到 bubble(key, null)） */
  until: number;
  /** 锚是人时，头顶上方多高（米，默认 2.15） */
  dy: number;
}

export interface CameraOpts {
  /** 总监在画面中心偏上多少（米，往南多看）：竖屏 / 横屏 */
  lead?: { portrait: number; landscape: number };
  /** 死区（米）：总监离相机目标这么远以内相机不动 */
  dead?: [number, number];
  /** 画面不出这个世界范围（只对 yaw 0） */
  view?: Rect;
  /** 缩放范围（相对开局的 米/纹素 ÷ 像素级别） */
  zoom?: [number, number];
  /** 镜头往哪偏（米，加在跟随的目标上；参数 = 总监的位置）：clubvista 竖屏在图边时往图中间偏，进图就看得到这张图是什么地方 */
  lean?: (x: number, z: number) => [number, number];
}

export interface PlayOpts {
  scene: THREE.Scene;
  pipe: PipeLike;
  /** clubsite/people 的 director（场景里已经有的那个人） */
  director: THREE.Object3D;
  start: readonly [number, number];
  /** 开局朝向（弧度，0 = 朝镜头 +z） */
  yaw?: number;
  nav: NavSpec;
  camera?: CameraOpts;
  /** 走路速度（米/秒，默认 3） */
  speed?: number;
}

export interface Play {
  readonly director: THREE.Object3D;
  readonly nav: NavMap;
  readonly scene: THREE.Scene;
  /** 模拟一步（main 的固定步长循环里调） */
  update(dt: number, t: number): void;

  // 互动
  add(it: Interactable): () => void;
  remove(id: string): void;
  get(id: string): Interactable | undefined;
  addItem(spec: ItemSpec): Item;
  item(id: string): Item | undefined;
  held(): Item | null;
  /** 把东西放到总监手里（手里原来的放在脚前） */
  give(item: Item): void;
  /** 从手里拿走（where = 'loose'，留在手的位置）；之后 place / stow / remove */
  take(): Item | null;
  /** 手里的放到脚前地上 */
  drop(): void;
  busy(spec: BusySpec): void;
  isBusy(): boolean;

  // 挡路的
  /** 会动的挡路圆（人、车）：每帧调 fn；返回移除函数 */
  addBlocker(fn: () => Circle | readonly Circle[] | null | undefined): () => void;
  /** 一个人当挡路圆（半径默认 0.3） */
  blockPerson(obj: THREE.Object3D, r?: number): () => void;

  // 界面数据（hud 读）
  say(anchor: Anchor, text: string, sec?: number, dy?: number): void;
  bubble(key: string, anchor: Anchor | null, text?: string, dy?: number): void;
  stat(key: string, label: string, value: string | number | null): void;
  toast(text: string, sec?: number): void;

  // 走
  walkTo(x: number, z: number): boolean;
  teleport(x: number, z: number, yaw?: number): void;
  state(): PlayState;

  // 输入（hud 和测试用）
  setStick(x: number, y: number): void;
  /**
   * 手指按在画面上（CSS 像素，同 tapScreen）：总监往手指下面那块地走、车往那儿开；null = 抬手。
   * 走路：走到手指下面就停。开车：手指离车（画面上）越远油门越大，按在车尾后面 = 倒车（drive.ts）。
   */
  setPointer(p: { x: number; y: number; w: number; h: number } | null): void;
  setKey(code: string, down: boolean): void;
  setUse(down: boolean): void;
  pick(): void;
  tapScreen(cssX: number, cssY: number, cssW: number, cssH: number): void;
  /**
   * 这一下点是怎么按的（hud 在调 tapScreen 之前设、之后清）：ms = 按下到抬起多久。shortTap 的互动点只认 ms ≤ SHORT_TAP_MS；
   * null = 不是手指点的（脚本、测试直接调 tapScreen）= 当短按
   */
  setTapPress(p: { ms: number } | null): void;
  tapWorld(x: number, z: number): void;
  pathLeft(): number;
  /** 导航变了（大世界建好了新区域）：正在走的路按原来的目标、从现在的位置重新规划；走不到就停。没在走 = false */
  replan(): boolean;

  /** hud 用：当前的按钮文字、标记、气泡、顶栏、提示 */
  ui(): PlayUi;
  /** 屏幕投影（CSS 像素） */
  project(p: THREE.Vector3, cssW: number, cssH: number): { x: number; y: number };
  /** 缩放（pinch / 滚轮）：乘一个系数，按 camera.zoom 夹住 */
  zoomBy(k: number): void;
  /**
   * 开车（球车、汽车：src/valley）：给了就换成 drive.ts 的车（往手指 / 键盘的方向开、惯性、转弯半径、倒车、侧滑；不寻路），
   * 姿势停在 pose；null = 下车走路。拖动的手势不变。
   */
  drive(spec: DriveSpec | null): void;
  /** 画面不出这个世界范围（同 camera.view；null = 不限）：进到一个小房间（valley 的店内）时把镜头关在房间里 */
  setView(view: Rect | null): void;

  // ── 动作搬到世界里（INTEG-3，说明：docs/lab/2026-11-26-stier/integ3.md） ──
  /**
   * 走到够得着再做：总监离 target.at() 的水平距离 ≤ radius 就马上 fn()，不然寻路走到 stand()（不给 = at() 朝总监一侧 radius·0.6 处），
   * 到了再 fn()。中途手指按住别处 / 键盘走 / 再点别处 = 取消（fn 不调）。走不到 = false
   */
  approach(
    target: { at(): THREE.Vector3; radius: number; stand?(): readonly [number, number] | null },
    fn: () => void,
  ): boolean;
  /**
   * 工具手势：手里拿着 id 以 toolPrefix 开头的东西时，画面上手指的按 / 滑 / 画交给 g（null = 撤掉）。几条前缀都对上 = 最长的那条。
   * 没登记的工具 = 原来的按住走。返回移除函数
   */
  toolGesture(toolPrefix: string, g: ToolGesture | null): () => void;
  /** hud 用：手里的东西现在对应的手势（没有 = null） */
  gestureFor(): ToolGesture | null;
  /** 屏幕点 → 手指下面那块地（同 tapScreen 的求交：按总监高度，再按落点地面校一次） */
  fingerAt(cssX: number, cssY: number, cssW: number, cssH: number): FingerPoint;
  /**
   * 沿着一串世界点走（不寻路，边走边画用）：append = 接在现在这串后面。第一个点离总监远、直线不通 = 先寻路过去。
   * 能站的点才收，相邻 ≥ 0.25 米。手指按住走 / 再点地面 = 停。null = 停下
   */
  trail(pts: readonly (readonly [number, number])[] | null, append?: boolean): void;
  /** 手里东西的"用"（同动作键，但不看附近的互动点）：down = 开始按住，false = 松开 */
  useHeld(down: boolean): void;
  /** 转身面向 (x, z)（站着干活时每步调） */
  face(x: number, z: number): void;
  /**
   * 手指在地上画的时候锁住镜头（JOBS-A：边走边画时镜头跟着走，手指下面的世界点会漂）：on = 镜头不跟着总监挪，
   * 只在他快出画面（离镜头中心超过画面的 0.35 宽 / 0.3 高）时才跟过去；off = 照旧跟（平滑地挪回去）
   */
  holdCamera(on: boolean): void;
  /** 拖东西到人身上：起点、谁能收、拖的状态（hud 画图标和圈） */
  readonly handoff: Handoff;
}

export type { DriveSpec, DriveState } from './drive';

export interface PlayUi {
  use: string;
  usingNow: boolean;
  pick: string;
  mark: THREE.Vector3 | null;
  bubbles: readonly Bubble[];
  stats: readonly { key: string; label: string; value: string }[];
  toast: { text: string; id: number } | null;
  /** 边走边画（play.trail）还没走到的那串点（hud 画成地上一串小点）；没有 = [] */
  trail: readonly THREE.Vector3[];
  /** 点了一个东西、正走过去要对它动手：它在哪（hud 在它脚下画一圈）；没有 = null */
  goal: THREE.Vector3 | null;
}

/** shortTap 的互动点只认这么短的点（毫秒）：人的轻点多在 80–180 ms；按住走路松得快也有 200 多 ms */
export const SHORT_TAP_MS = 190;

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const turnTo = (a: number, b: number, k: number) => {
  let d = b - a;
  d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  return a + d * Math.min(1, k);
};
const lab = (l: Label | undefined, s: PlayState) => (typeof l === 'function' ? l(s) : (l ?? ''));

export function createPlay(opts: PlayOpts): Play {
  const { scene, pipe, director: D } = opts;
  const ud = D.userData;
  const nav = new NavMap(opts.nav);
  const SPEED = opts.speed ?? 3.4;
  const camOpts = opts.camera ?? {};
  const poses = new Set<string>((ud.poses as readonly string[] | undefined) ?? []);
  const periodOf = (p: string) => (ud.period?.(p) as number | undefined) ?? 1;

  // ── 总监 ──
  const pos = v3(opts.start[0], 0, opts.start[1]);
  {
    const free = nav.standAt(pos.x, pos.z) === null ? nav.nearestFree(pos.x, pos.z, 3) : null;
    if (free) pos.set(free[0], 0, free[1]);
    pos.y = nav.height(pos.x, pos.z) ?? opts.nav.groundAt(pos.x, pos.z);
  }
  let yaw = opts.yaw ?? Math.PI;
  let speed = 0;
  let walkPh = 0;
  let idlePh = 0;
  let simT = 0;
  if (D.parent !== scene) scene.add(D);

  // ── 互动点、东西 ──
  const inters = new Map<string, Interactable>();
  const items = new Map<string, Item>();
  let held: Item | null = null;
  let drv: DriveSpec | null = null;
  const dst = newDriveState();
  /** 镜头往车开的方向多看出去的（米，平滑过的） */
  const camLead = { x: 0, z: 0 };

  // ── 输入 ──
  const stick = new THREE.Vector2();
  let finger: { x: number; y: number; w: number; h: number } | null = null;
  const fingerAt = new THREE.Vector3();
  const keys = new Set<string>();
  let path: [number, number][] = [];
  /** fn：走到了要做的事（play.approach、点一个登记的东西）；手动走 / 换目标 = 不调 */
  let pathTarget: {
    x: number;
    z: number;
    inter: Interactable | null;
    item: Item | null;
    fn?: () => void;
    goal?: THREE.Vector3;
  } | null = null;
  /** path 是边走边画的那串（play.trail）：走空了不算"到了" */
  let trailing = false;
  /** 工具手势（前缀 → 手势） */
  const gestures = new Map<string, ToolGesture>();
  let stuckT = 0;
  let replans = 0;

  // ── 动作 ──
  let busy: (BusySpec & { t: number; half: boolean }) | null = null;
  /** 这一下点是怎么按的（hud 设，见 Play.setTapPress） */
  let tapPress: { ms: number } | null = null;
  let hold: {
    id: string;
    spec: Interactable | NonNullable<ItemSpec['use']>;
    face: Interactable | null;
    t: number;
  } | null = null;

  // ── 挡路的圆 ──
  const blockers = new Set<() => Circle | readonly Circle[] | null | undefined>();
  const circles = (): Circle[] => {
    const out: Circle[] = [];
    for (const f of blockers) {
      const c = f();
      if (!c) continue;
      if (Array.isArray(c)) out.push(...(c as Circle[]));
      else out.push(c as Circle);
    }
    return out;
  };

  // ── 界面数据 ──
  const bubbles = new Map<string, Bubble>();
  let sayN = 0;
  const stats = new Map<string, { key: string; label: string; value: string }>();
  let toastV: { text: string; id: number; until: number } | null = null;
  let toastN = 0;

  const state = (): PlayState => ({
    x: +pos.x.toFixed(3),
    y: +pos.y.toFixed(3),
    z: +pos.z.toFixed(3),
    yaw: +yaw.toFixed(3),
    speed: +speed.toFixed(2),
    held,
    busy: busy ? (busy.name ?? 'busy') : '',
    holding: hold?.id ?? '',
    t: simT,
    drive: drv ? dst : null,
  });

  const flat = (p: THREE.Vector3) => Math.hypot(p.x - pos.x, p.z - pos.z);
  const faceTo = (x: number, z: number) => {
    if (Math.hypot(x - pos.x, z - pos.z) > 0.05) yaw = Math.atan2(x - pos.x, z - pos.z);
  };

  /** 范围里的互动点，按 priority、距离排 */
  const nearby = (ok: (it: Interactable, s: PlayState) => boolean): Interactable | null => {
    const s = state();
    let best: Interactable | null = null;
    let bp = -Infinity;
    let bd = Infinity;
    for (const it of inters.values()) {
      const d = flat(it.at());
      if (d > it.radius) continue;
      if (!ok(it, s)) continue;
      const p = it.priority ?? 0;
      if (p > bp || (p === bp && d < bd)) {
        best = it;
        bp = p;
        bd = d;
      }
    }
    return best;
  };
  /**
   * 动作键的目标：范围里的互动点。手里拿着能用的工具时，priority < 0 的互动点（演员表里"和 X 说话"）让给工具的"用"，
   * 免得在人多的地方干活按出别的东西（大脚怪 S 档第 1 轮评判）
   */
  const useOk = (it: Interactable, s: PlayState) => {
    if (!(it.label && (it.onUse || it.onHold) && (it.canUse?.(s) ?? true) && lab(it.label, s))) return false;
    if ((it.priority ?? 0) < 0) {
      const u = held?.spec.use;
      if (u && (u.canUse?.(s) ?? true) && lab(u.label, s)) return false;
    }
    return true;
  };
  const useTarget = () => {
    // 手里拿着的东西有相关的活（it.tool）：先给它，相关的几件里近的先
    const hid = held?.spec.id;
    if (hid) {
      let best: Interactable | null = null;
      let bd = Infinity;
      for (const it of inters.values()) {
        if (!it.tool || !hid.startsWith(it.tool)) continue;
        const d = flat(it.at());
        if (d <= it.radius && d < bd && useOk(it, state())) {
          best = it;
          bd = d;
        }
      }
      if (best) return best;
    }
    return nearby(useOk);
  };
  const putTarget = (item: Item) => nearby((it, s) => !!(it.onPutDown && (it.accepts?.(item, s) ?? false)));
  const pickTarget = () => nearby((it, s) => !!(it.onPickUp && (it.canPickUp?.(s) ?? true) && lab(it.pickLabel, s)));
  const groundItem = (): Item | null => {
    let best: Item | null = null;
    let bd = Infinity;
    for (const it of items.values()) {
      if (it.where !== 'ground') continue;
      const d = flat(it.obj.position);
      if (d <= (it.spec.radius ?? 1) && d < bd) {
        best = it;
        bd = d;
      }
    }
    return best;
  };

  const useLabel = (): string => {
    if (busy) return '';
    const s = state();
    if (hold) return lab(hold.spec.label, s);
    const it = useTarget();
    if (it) return lab(it.label, s);
    const u = held?.spec.use;
    if (u && (u.canUse?.(s) ?? true)) return lab(u.label, s);
    return '';
  };
  const pickLabel = (): string => {
    if (busy || hold) return '';
    const s = state();
    if (held) {
      const t = putTarget(held);
      if (t) {
        const pl = t.putLabel;
        return typeof pl === 'function' ? pl(held, s) : (pl ?? `放下 ${held.spec.name}`);
      }
      return held.spec.droppable === false ? '' : `放下 ${held.spec.name}`;
    }
    const t = pickTarget();
    const gi = groundItem();
    if (t && (!gi || (t.priority ?? 0) >= 0)) return lab(t.pickLabel, s);
    if (gi) return `拿起 ${gi.spec.name}`;
    return '';
  };

  // ── 手里的东西 ──
  const groundAt = (x: number, z: number) => nav.height(x, z) ?? opts.nav.groundAt(x, z);
  const makeItem = (spec: ItemSpec): Item => {
    const it: Item = {
      id: spec.id,
      spec,
      obj: spec.obj,
      where: 'away',
      place(x, z, ry) {
        if (held === it) releaseHand();
        if (it.obj.parent !== scene) scene.attach(it.obj);
        it.obj.position.set(x, groundAt(x, z) + (spec.groundY ?? 0), z);
        it.obj.rotation.set(0, ry ?? it.obj.rotation.y, 0);
        it.obj.visible = true;
        it.obj.userData.setState?.('ground');
        it.where = 'ground';
      },
      stow(parent, p, ry) {
        if (held === it) releaseHand();
        parent.add(it.obj);
        if (p) it.obj.position.copy(p);
        it.obj.rotation.set(0, ry ?? 0, 0);
        it.obj.visible = true;
        it.obj.userData.setState?.('ground');
        it.where = 'away';
      },
      remove() {
        if (held === it) releaseHand();
        it.obj.removeFromParent();
        it.where = 'gone';
        items.delete(it.id);
      },
    };
    return it;
  };
  /** 手松开（东西留在手的世界位置，挂回场景，where = loose） */
  const releaseHand = () => {
    const it = held;
    if (!it) return;
    held = null;
    if (it.spec.prop) {
      ud.setProp?.(null);
      D.updateMatrixWorld(true);
      const hp = (ud.handPoint?.('R') as THREE.Vector3 | undefined) ?? pos.clone().setY(pos.y + 0.9);
      if (it.obj.parent !== scene) scene.attach(it.obj);
      it.obj.position.copy(hp);
      it.obj.visible = true;
    } else {
      D.updateMatrixWorld(true);
      ud.release?.(scene);
      if (it.obj.parent !== scene) scene.attach(it.obj);
    }
    it.where = 'loose';
  };
  /** 脚前 0.6 米能站就放那，不然脚下 */
  const dropSpot = (): [number, number] => {
    const x = pos.x + Math.sin(yaw) * 0.6;
    const z = pos.z + Math.cos(yaw) * 0.6;
    const g = nav.height(x, z);
    return g !== null && Math.abs(g - pos.y) <= nav.stepUp && !nav.hitsBlocked(x, z, 0.05) ? [x, z] : [pos.x, pos.z];
  };
  const giveItem = (it: Item) => {
    if (held === it) return;
    if (held) dropHeld();
    if (it.spec.prop) {
      it.obj.visible = false;
      ud.setProp?.(it.spec.prop);
    } else {
      ud.hold?.(it.obj, it.spec.grip, it.id);
    }
    it.where = 'held';
    held = it;
  };
  const dropHeld = () => {
    const it = held;
    if (!it) return;
    releaseHand();
    const [x, z] = dropSpot();
    it.place(x, z, yaw);
  };

  // ── 动作 ──
  const startBusy = (b: BusySpec) => {
    stopHold();
    clearPath();
    if (b.face) {
      const f = b.face as THREE.Vector3;
      if ((f as THREE.Vector3).isVector3) faceTo(f.x, f.z);
      else faceTo((b.face as readonly number[])[0], (b.face as readonly number[])[1]);
    }
    busy = { ...b, t: 0, half: false };
  };
  const pickAct = (face: THREE.Vector3 | null, pb: Interactable['pickBusy'], fn: () => void) => {
    const spec = pb === undefined ? { pose: 'pickup', dur: 0.5 } : pb;
    if (!spec) {
      if (face) faceTo(face.x, face.z);
      fn();
      return;
    }
    startBusy({ name: 'pick', dur: spec.dur, pose: spec.pose, face: face ?? undefined, mid: fn });
  };
  const doPick = () => {
    if (busy || hold) return;
    if (held) {
      const t = putTarget(held);
      if (t) {
        pickAct(t.at(), t.pickBusy, () => {
          const it = held;
          if (!it) return;
          releaseHand();
          t.onPutDown?.(it, api);
          if (it.where === 'loose') {
            const [x, z] = dropSpot();
            it.place(x, z, yaw);
          }
        });
        return;
      }
      if (held.spec.droppable === false) return;
      pickAct(null, undefined, dropHeld);
      return;
    }
    const t = pickTarget();
    const gi = groundItem();
    if (t && (!gi || (t.priority ?? 0) >= 0)) {
      pickAct(t.at(), t.pickBusy, () => t.onPickUp?.(api));
      return;
    }
    if (gi) pickAct(gi.obj.position.clone(), undefined, () => gi.where === 'ground' && giveItem(gi));
  };
  const stopHold = () => {
    if (!hold) return;
    const h = hold;
    hold = null;
    h.spec.onRelease?.(api);
  };
  const doUse = (down: boolean) => {
    if (!down) {
      stopHold();
      return;
    }
    if (busy || hold) return;
    const s = state();
    const it = useTarget();
    const spec = it ?? (held?.spec.use && (held.spec.use.canUse?.(s) ?? true) ? held.spec.use : null);
    if (!spec) return;
    if (it) {
      const a = it.at();
      faceTo(a.x, a.z);
    }
    clearPath();
    spec.onUse?.(api);
    if (spec.onHold && !busy) hold = { id: it?.id ?? held?.id ?? '', spec, face: it, t: 0 };
  };

  // ── 姿势 ──
  const setPose = (name: string, ph: number) => {
    const n = poses.has(name) ? name : 'idle';
    ud.pose?.(n, ((ph % 1) + 1) % 1);
  };

  // ── 移动 ──
  /** 迈一步：推出挡路的，查能站；不行就只走 x / 只走 z。返回走了多远 */
  /** yaw0：开车时这一步转弯以前的朝向（车头扎没扎进去按它算） */
  const tryStep = (dx: number, dz: number, circ: readonly Circle[], yaw0 = yaw): number => {
    // 现在已经压着挡路的多少（关场把总监关在里面、人走到总监身上）：推出这一段不算"被挤着走"，不然哪个方向都动不了
    const cur = { x: pos.x, z: pos.z };
    nav.pushOut(cur, circ);
    const pre = Math.hypot(cur.x - pos.x, cur.z - pos.z);
    const cands: [number, number][] = [
      [dx, dz],
      [dx, 0],
      [0, dz],
    ];
    // 开车：路边是斜的（弯道），只走 x / 只走 z 两个分量都会出路面 → 车贴着路边停死。
    // 再试往两边偏 20°、40°、65°（长度按夹角的余弦缩），能沿着路边滑过去（走路不加，行为同原来）
    if (drv)
      for (const a of [0.35, -0.35, 0.7, -0.7, 1.13, -1.13]) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        cands.push([(dx * c - dz * s) * c, (dx * s + dz * c) * c]);
      }
    // 开车：车头（往前开）/ 车尾（倒车）那一头也得站得住。现在那头已经扎在里面（停车停歪了）就不管，免得卡死
    const reach = drv?.reach ?? 0;
    const endClear = (x: number, z: number, s: number, a = yaw) =>
      nav.standAt(x + Math.sin(a) * reach * s, z + Math.cos(a) * reach * s) !== null;
    const fwd = dx * Math.sin(yaw) + dz * Math.cos(yaw) >= 0 ? 1 : -1;
    const probe = reach > 0 && endClear(pos.x, pos.z, fwd, yaw0);
    for (const [ax, az] of cands) {
      if (Math.abs(ax) + Math.abs(az) < 1e-7) continue;
      const np = { x: pos.x + ax, z: pos.z + az };
      nav.pushOut(np, circ);
      const h = nav.clearAt(np.x, np.z);
      if (h === null || Math.abs(h - pos.y) > nav.stepUp) continue;
      if (nav.hitsBlocked(np.x, np.z, nav.body - 0.03)) continue;
      if (probe && !endClear(np.x, np.z, fwd)) continue;
      const moved = Math.hypot(np.x - pos.x, np.z - pos.z);
      // 推出去的比想走的还远（被挤着走）：只接受不往回走的（已经压进去的那段除外）
      if (moved > Math.hypot(ax, az) * 1.5 + 0.02 + pre) continue;
      pos.set(np.x, h, np.z);
      return moved;
    }
    return 0;
  };
  const clearPath = () => {
    path = [];
    pathTarget = null;
    trailing = false;
  };
  const plan = (
    x: number,
    z: number,
    inter: Interactable | null,
    item: Item | null,
    fn?: () => void,
    goal?: THREE.Vector3,
  ): boolean => {
    // 开车不寻路（车有转弯半径，按走路的折线开会打转）：只用手指按住 / 键盘
    if (drv) return false;
    const p = nav.findPath(pos.x, pos.z, x, z, circles());
    if (!p) {
      clearPath();
      return false;
    }
    path = p;
    trailing = false;
    pathTarget = { x, z, inter, item, fn, goal };
    stuckT = 0;
    return true;
  };
  const standFor = (it: {
    at(): THREE.Vector3;
    radius: number;
    stand?(): readonly [number, number] | null;
  }): [number, number] => {
    const s = it.stand?.();
    if (s) return [s[0], s[1]];
    const a = it.at();
    const dx = pos.x - a.x;
    const dz = pos.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const k = Math.min(it.radius * 0.6, d);
    const want: [number, number] = [a.x + (dx / d) * k, a.z + (dz / d) * k];
    return nav.nearestFree(want[0], want[1], it.radius) ?? want;
  };
  const arrive = () => {
    const t = pathTarget;
    pathTarget = null;
    if (!t) return;
    if (t.fn) {
      if (t.goal) faceTo(t.goal.x, t.goal.z);
      t.fn();
      return;
    }
    if (t.inter) {
      const a = t.inter.at();
      faceTo(a.x, a.z);
      if (flat(a) > t.inter.radius) return;
      // 点了以后的钩子（开圆环、开特写）：接了就不按动作键
      if (t.inter.onTap && t.inter.onTap(api) !== false) return;
      if (t.inter.onUse && t.inter.autoUse !== false && useTarget() === t.inter && !t.inter.onHold) {
        doUse(true);
        stopHold();
        return;
      }
      if (!held && t.inter.onPickUp && pickTarget() === t.inter) doPick();
      else if (held && t.inter.onPutDown && putTarget(held) === t.inter) doPick();
      else if (held && t.inter.swap && t.inter.onPickUp && (t.inter.canPickUp?.(state()) ?? true)) {
        const it = t.inter;
        pickAct(it.at(), it.pickBusy, () => it.onPickUp?.(api));
      }
    } else if (t.item && t.item.where === 'ground') {
      faceTo(t.item.obj.position.x, t.item.obj.position.z);
      // 拿着别的东西点地上的东西 = 换手（放下手里的、拿起它）；拿着放不下的东西不换
      const it = t.item;
      if (!held && groundItem() === it) doPick();
      else if (held && held.spec.droppable !== false && flat(it.obj.position) <= (it.spec.radius ?? 1))
        pickAct(it.obj.position.clone(), undefined, () => it.where === 'ground' && giveItem(it));
    }
  };

  // ── 相机 ──
  const cam = pipe.rig.target;
  const ratio0 = pipe.rig.metersPerTexel / pipe.px;
  const leadZ = () => {
    const L = camOpts.lead ?? { portrait: 1.4, landscape: 0.5 };
    return innerWidth > innerHeight ? L.landscape : L.portrait;
  };
  const clampCam = () => {
    const V = camOpts.view;
    if (!V) return;
    const low = pipe.lowSize;
    const mpt = pipe.rig.metersPerTexel;
    const halfW = ((low.x - 2) * mpt) / 2;
    const halfD = ((low.y - 2) * mpt) / 2 / Math.sin(pipe.rig.pitch);
    cam.x = halfW * 2 >= V.x1 - V.x0 ? (V.x0 + V.x1) / 2 : THREE.MathUtils.clamp(cam.x, V.x0 + halfW, V.x1 - halfW);
    cam.z = halfD * 2 >= V.z1 - V.z0 ? (V.z0 + V.z1) / 2 : THREE.MathUtils.clamp(cam.z, V.z0 + halfD, V.z1 - halfD);
  };
  let camHeld = false;
  const follow = (dt: number, snap = false) => {
    // 开车：往车速的方向多看出去（0.6 秒的路，最多 11 米），平滑地挪过去；没有死区（车一动镜头就跟）
    const lk = drv ? 0.6 : 0;
    const lx = THREE.MathUtils.clamp(dst.vx * lk, -11, 11);
    const lz = THREE.MathUtils.clamp(dst.vz * lk, -11, 11);
    if (snap) camLead.x = camLead.z = 0;
    else {
      const a = 1 - Math.exp(-dt * 1.8);
      camLead.x += (lx - camLead.x) * a;
      camLead.z += (lz - camLead.z) * a;
    }
    const ln = camOpts.lean?.(pos.x, pos.z) ?? [0, 0];
    const wx = pos.x + camLead.x + ln[0];
    const wz = pos.z + leadZ() + camLead.z + ln[1];
    let [DX, DZ] = drv ? [0, 0] : (camOpts.dead ?? [0.8, 0.6]);
    if (camHeld && !drv) {
      // 画的时候：死区放大到画面的大半（总监快出画面才跟）
      const low = pipe.lowSize;
      const mpt = pipe.rig.metersPerTexel;
      DX = Math.max(DX, low.x * mpt * 0.35);
      DZ = Math.max(DZ, ((low.y * mpt) / Math.sin(pipe.rig.pitch)) * 0.3);
    }
    const gx = wx - cam.x > DX ? wx - DX : wx - cam.x < -DX ? wx + DX : cam.x;
    const gz = wz - cam.z > DZ ? wz - DZ : wz - cam.z < -DZ ? wz + DZ : cam.z;
    if (snap) {
      cam.set(wx, pos.y, wz);
    } else {
      const k = 1 - Math.exp(-dt * (drv ? 6 : 4));
      cam.x += (gx - cam.x) * k;
      cam.z += (gz - cam.z) * k;
      cam.y += (pos.y - cam.y) * (1 - Math.exp(-dt * 3));
    }
    clampCam();
  };
  follow(0, true);

  // ── 投影 ──
  const pv = v3();
  const project = (p: THREE.Vector3, W: number, Hh: number) => {
    const low = pipe.lowSize;
    const lowW = low.x * pipe.px;
    const lowH = low.y * pipe.px;
    pv.copy(p).project(pipe.camera);
    return { x: ((pv.x + 1) / 2) * lowW - (lowW - W) / 2, y: ((1 - pv.y) / 2) * lowH - (lowH - Hh) / 2 };
  };

  /** 屏幕点 → 地面：先按自己的高度求交，再按落点的地面高度求一次 */
  const groundPick = (cssX: number, cssY: number, W: number, Hh: number): THREE.Vector3 | null => {
    let p = pipe.pickGround(cssX, cssY, W, Hh, pos.y);
    if (!p) return null;
    const g = nav.height(p.x, p.z);
    if (g !== null && Math.abs(g - pos.y) > 0.05) {
      const p2 = pipe.pickGround(cssX, cssY, W, Hh, g);
      if (p2 && nav.height(p2.x, p2.z) !== null) p = p2;
    }
    return p;
  };
  /** 点了一个东西、正走过去要对它动手：它脚下那块地 */
  const goalAt = (): THREE.Vector3 | null => {
    if (!pathTarget || !path.length) return null;
    const g = pathTarget.goal ?? pathTarget.inter?.at() ?? pathTarget.item?.obj.position ?? null;
    return g ? new THREE.Vector3(g.x, groundAt(g.x, g.z), g.z) : null;
  };
  /** 手里东西的"用"（不看附近的互动点） */
  const doUseHeld = (down: boolean) => {
    if (!down) {
      if (hold && hold.face === null) stopHold();
      return;
    }
    if (busy || hold || !held) return;
    const u = held.spec.use;
    if (!u || !(u.canUse?.(state()) ?? true)) return;
    u.onUse?.(api);
    if (u.onHold && !busy) hold = { id: held.id, spec: u, face: null, t: 0 };
  };

  // ── 拖东西到人身上（handoff）──
  const hSources = new Map<string, HandSource>();
  const hTargets = new Set<(thing: string, src: HandSource) => readonly HandTarget[]>();
  let hDrag: {
    src: HandSource;
    x: number;
    y: number;
    w: number;
    h: number;
    targets: HandTarget[];
    over: HandTarget | null;
  } | null = null;
  const hv = v3();
  const listTargets = (src: HandSource): HandTarget[] => {
    const out: HandTarget[] = [];
    const seen = new Set<THREE.Object3D>();
    const reach = src.reach ?? 3;
    for (const fn of hTargets) {
      let r: readonly HandTarget[] = [];
      try {
        r = fn(src.thing, src);
      } catch (e) {
        console.error('[play] handoff targets failed', e);
      }
      for (const t of r)
        if (t.obj && t.obj !== D && t.obj.visible && t.obj.parent && !seen.has(t.obj)) {
          seen.add(t.obj);
          t.obj.getWorldPosition(hv);
          if (flat(hv) <= reach) out.push(t);
        }
    }
    return out;
  };
  /** 手指下面是谁：人从脚到头顶那一段（投影）离手指 ≤ 36 像素，近的先 */
  const overTarget = (x: number, y: number, W: number, Hh: number, list: readonly HandTarget[]): HandTarget | null => {
    let best: HandTarget | null = null;
    let bd = 36;
    for (const t of list) {
      t.obj.getWorldPosition(hv);
      const a = project(hv, W, Hh);
      hv.y += 1.7;
      const b = project(hv, W, Hh);
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const L = vx * vx + vy * vy || 1;
      const k = THREE.MathUtils.clamp(((x - a.x) * vx + (y - a.y) * vy) / L, 0, 1);
      const d = Math.hypot(x - (a.x + vx * k), y - (a.y + vy * k));
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  };
  const handoff: Handoff = {
    source(src) {
      hSources.set(src.id, src);
      return () => {
        if (hSources.get(src.id) === src) hSources.delete(src.id);
      };
    },
    targets(fn) {
      hTargets.add(fn);
      return () => hTargets.delete(fn);
    },
    hitSource(x, y, W, Hh) {
      if (busy || drv) return null;
      const s = state();
      let best: HandSource | null = null;
      let bd = Infinity;
      for (const src of hSources.values()) {
        const at = src.at?.();
        if (!at || !(src.can?.(s) ?? true)) continue;
        const p = project(at, W, Hh);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d <= (src.px ?? 40) && d < bd) {
          bd = d;
          best = src;
        }
      }
      return best;
    },
    heldSource() {
      if (!held || busy) return null;
      const s = state();
      for (const src of hSources.values())
        if (src.held && held.id.startsWith(src.held) && (src.can?.(s) ?? true)) return src;
      return null;
    },
    begin(src, x, y, W, Hh) {
      const targets = listTargets(src);
      hDrag = { src, x, y, w: W, h: Hh, targets, over: overTarget(x, y, W, Hh, targets) };
    },
    move(x, y) {
      if (!hDrag) return;
      hDrag.x = x;
      hDrag.y = y;
      hDrag.targets = listTargets(hDrag.src);
      hDrag.over = overTarget(x, y, hDrag.w, hDrag.h, hDrag.targets);
    },
    end(x, y) {
      const d = hDrag;
      if (!d) return null;
      handoff.move(x, y);
      hDrag = null;
      if (!d.over) return 'back';
      const r = d.src.give(d.over, api);
      return r === false ? 'back' : 'given';
    },
    cancel() {
      hDrag = null;
    },
    ui: () => (hDrag ? { src: hDrag.src, x: hDrag.x, y: hDrag.y, targets: hDrag.targets, over: hDrag.over } : null),
  };

  const api: Play = {
    director: D,
    nav,
    scene,
    update(dt, t) {
      simT = t;
      const circ = circles();
      // ── 想往哪走 ──
      const want = new THREE.Vector2();
      const yc = pipe.rig.yaw;
      const R = { x: Math.cos(yc), z: -Math.sin(yc) };
      const Dn = { x: Math.sin(yc), z: Math.cos(yc) };
      let kx = 0;
      let ky = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;
      const sx = stick.x + kx;
      const sy = stick.y + ky;
      want.set(sx * R.x + sy * Dn.x, sx * R.z + sy * Dn.z);
      if (want.lengthSq() > 1) want.normalize();
      if (finger) {
        // 手指按着：往手指下面那块地（相机在动，每步重新算）
        const g = pipe.pickGround(finger.x, finger.y, finger.w, finger.h, pos.y);
        if (g) {
          // 开车：从"镜头不往前看时车在画面上的位置"量（车 + camLead）。不然手指按着不动，镜头往前看把车往后推，
          // 手指离车越来越远 → 越开越快 → 镜头看得更远（自己加速停不下来）
          const ax = pos.x + (drv ? camLead.x : 0);
          const az = pos.z + (drv ? camLead.z : 0);
          const dx = g.x - ax;
          const dz = g.z - az;
          const wd = Math.hypot(dx, dz);
          let m: number;
          if (drv) {
            // 油门按画面上手指离车多远：贴着车（≈ 20 像素内）= 松油门，离开屏幕短边的 30% ≈ 满油门
            const me = project(fingerAt.set(ax, pos.y, az), finger.w, finger.h);
            const sd = Math.hypot(finger.x - me.x, finger.y - me.y);
            m = Math.min(1, sd / (Math.min(finger.w, finger.h) * 0.4));
          } else m = wd < 0.08 ? 0 : Math.min(1, wd / 0.5); // 走到手指下面慢下来、停住
          if (wd > 1e-4) want.set((dx / wd) * m, (dz / wd) * m);
        }
      }
      const manual = want.lengthSq() > 0.0025;
      if (manual && path.length) {
        clearPath();
      }
      if (!manual && path.length && !busy) {
        const [px, pz] = path[0];
        const dx = px - pos.x;
        const dz = pz - pos.z;
        const d = Math.hypot(dx, dz);
        const last = path.length === 1;
        // 中间的拐点 0.3 米内就算到了；可是从这里直着去下一个点不通（拐角、贴着不能走的边）就得走到拐点上（0.08）
        const near = last || (d < 0.3 && !nav.lineClear(pos.x, pos.z, path[1][0], path[1][1])) ? 0.08 : 0.3;
        if (d < near) {
          path.shift();
          if (!path.length) arrive();
        } else want.set(dx / d, dz / d).multiplyScalar(last ? Math.min(1, d / 0.5 + 0.3) : 1);
      }

      speed = 0;
      if (busy) {
        // ── 一次性动作：不能走 ──
        const b = busy;
        b.t += dt;
        const k = Math.min(1, b.t / b.dur);
        if (!b.half && k >= 0.5) {
          b.half = true;
          b.mid?.(api);
        }
        b.tick?.(k, api);
        const pose = b.pose ?? 'idle';
        setPose(pose, b.loop ? b.t / periodOf(pose) : Math.min(0.999, k));
        if (k >= 1) {
          busy = null;
          b.end?.(api);
        }
      } else {
        let max = held?.spec.carrySpeed ?? SPEED;
        if (hold) max = hold.spec.holdSpeed ?? 0;
        const mag = want.length();
        if (drv && !hold) {
          // ── 开车：drive.ts 的车（惯性、转弯半径、倒车、侧滑），再试碰撞 ──
          const yaw0 = yaw;
          const r = driveStep(dst, drv, pos.x, pos.z, yaw, want.x, want.y, dt);
          yaw = r.yaw;
          const go = Math.hypot(r.dx, r.dz);
          const moved = go > 1e-6 ? tryStep(r.dx, r.dz, circ, yaw0) : 0;
          // 哪儿都去不了：车头别甩进去（这一步的转弯也不算）
          if (moved === 0 && go > 1e-6) {
            yaw = yaw0;
            dst.yawRate = 0;
          }
          driveHit(dst, go, moved);
          speed = moved / Math.max(dt, 1e-4);
        } else if (mag > 0.05 && max > 0) {
          const dir = Math.atan2(want.x, want.y);
          yaw = turnTo(yaw, dir, dt * (hold ? 5 : 12));
          let dd = dir - yaw;
          dd -= Math.round(dd / (Math.PI * 2)) * Math.PI * 2;
          const go = Math.max(0, Math.cos(dd)) * mag * max * dt;
          const moved = tryStep((want.x / mag) * go, (want.y / mag) * go, circ);
          speed = moved / Math.max(dt, 1e-4);
          if (path.length) {
            stuckT = moved < go * 0.25 ? stuckT + dt : 0;
            if (stuckT > 0.45) {
              // 被人挡住了：按现在的位置重新规划一次，还不行就停
              const tg = pathTarget;
              if (tg && replans < 2 && plan(tg.x, tg.z, tg.inter, tg.item, tg.fn, tg.goal)) replans++;
              else {
                clearPath();
              }
              stuckT = 0;
            }
          } else replans = 0;
        } else stuckT = 0;

        if (hold) {
          // ── 按住干活 ──
          const h = hold;
          h.t += dt;
          if (h.face && speed < 0.05) {
            const a = h.face.at();
            yaw = turnTo(yaw, Math.atan2(a.x - pos.x, a.z - pos.z), dt * 8);
          }
          const pose = h.spec.pose ?? 'idle';
          setPose(pose, h.t / periodOf(pose));
          // 走出范围 / 不能再用了 → 停
          const s = state();
          const out = h.face && (flat(h.face.at()) > h.face.radius + 0.3 || !(h.face.canUse?.(s) ?? true));
          if (out || h.spec.onHold?.(dt, api) === false) {
            stopHold();
          }
        } else if (drv) {
          setPose(drv.pose ?? 'idle', 0);
        } else if (speed > 0.2) {
          // 小跑（3.4 米/秒）：步幅 1.45，腿按它摆（rig 的 walkLegs），脚不溜
          walkPh = (walkPh + (speed * dt) / setStride(D, 1.45)) % 1;
          setPose(held?.spec.carryPose ?? 'walk', walkPh);
        } else {
          idlePh = (idlePh + dt / periodOf('idle')) % 1;
          setPose('idle', idlePh);
        }
      }

      D.position.copy(pos);
      D.rotation.y = yaw;
      follow(dt);

      // 过期的气泡、提示
      for (const [k, b] of bubbles) if (b.until <= simT) bubbles.delete(k);
      if (toastV && toastV.until <= simT) toastV = null;
    },

    add(it) {
      inters.set(it.id, it);
      return () => {
        if (inters.get(it.id) === it) inters.delete(it.id);
      };
    },
    remove(id) {
      inters.delete(id);
    },
    get: (id) => inters.get(id),
    addItem(spec) {
      items.get(spec.id)?.remove();
      const it = makeItem(spec);
      items.set(spec.id, it);
      return it;
    },
    item: (id) => items.get(id),
    held: () => held,
    give: giveItem,
    take() {
      const it = held;
      if (!it) return null;
      releaseHand();
      return it;
    },
    drop: dropHeld,
    busy: startBusy,
    isBusy: () => !!busy,

    addBlocker(fn) {
      blockers.add(fn);
      return () => blockers.delete(fn);
    },
    blockPerson(obj, r = 0.3) {
      const c: Circle = { x: 0, z: 0, r };
      return api.addBlocker(() => {
        if (!obj.visible || !obj.parent || obj === D) return null;
        c.x = obj.matrixWorld.elements[12] || obj.position.x;
        c.z = obj.matrixWorld.elements[14] || obj.position.z;
        return c;
      });
    },

    say(anchor, text, sec = 2.5, dy = 2.15) {
      const key = `say${sayN++}`;
      bubbles.set(key, { key, anchor, text, until: simT + sec, dy });
    },
    bubble(key, anchor, text = '', dy = 2.15) {
      if (!anchor || !text) bubbles.delete(key);
      else bubbles.set(key, { key, anchor, text, until: Infinity, dy });
    },
    stat(key, label, value) {
      if (value === null) stats.delete(key);
      else stats.set(key, { key, label, value: String(value) });
    },
    toast(text, sec = 1.8) {
      toastV = { text, id: ++toastN, until: simT + sec };
    },

    walkTo: (x, z) => plan(x, z, null, null),
    teleport(x, z, ry) {
      pos.set(x, nav.height(x, z) ?? opts.nav.groundAt(x, z), z);
      if (ry !== undefined) yaw = ry;
      clearPath();
      Object.assign(dst, newDriveState());
      D.position.copy(pos);
      D.rotation.y = yaw;
      follow(0, true);
    },
    state,

    setStick(x, y) {
      stick.set(x, y);
    },
    setPointer(p) {
      finger = p ? { ...p } : null;
    },
    setKey(code, down) {
      if (down) keys.add(code);
      else keys.delete(code);
    },
    setUse: doUse,
    pick: doPick,
    setTapPress(p) {
      tapPress = p;
    },
    tapScreen(cssX, cssY, W, Hh) {
      if (busy) return;
      const long = !!tapPress && tapPress.ms > SHORT_TAP_MS;
      // 先看点到的是不是互动点 / 地上的东西（投影 40 像素以内）
      let best: { d: number; inter: Interactable | null; item: Item | null } | null = null;
      const s = state();
      for (const it of inters.values()) {
        if (it.tapToUse === false || (long && it.shortTap)) continue;
        const usable =
          (it.label && (it.onUse || it.onHold) && (it.canUse?.(s) ?? true)) ||
          ((!held || it.swap) && it.onPickUp && (it.canPickUp?.(s) ?? true)) ||
          (held && it.onPutDown && it.accepts?.(held, s));
        if (!usable) continue;
        const p = project(it.at(), W, Hh);
        const d = Math.hypot(p.x - cssX, p.y - cssY);
        if (d < 40 && (!best || d < best.d)) best = { d, inter: it, item: null };
      }
      for (const it of items.values()) {
        // 拿着东西也能点地上的别的东西（换手）；拿着放不下的东西不行
        if (it.where !== 'ground' || held?.spec.droppable === false) continue;
        const p = project(it.obj.position, W, Hh);
        const d = Math.hypot(p.x - cssX, p.y - cssY);
        if (d < 36 && (!best || d < best.d)) best = { d, inter: null, item: it };
      }
      if (best?.inter) {
        const [x, z] = standFor(best.inter);
        if (Math.hypot(x - pos.x, z - pos.z) < 0.15 || flat(best.inter.at()) <= best.inter.radius * 0.9) {
          pathTarget = { x, z, inter: best.inter, item: null };
          arrive();
        } else plan(x, z, best.inter, null);
        return;
      }
      if (best?.item) {
        const ip = best.item.obj.position;
        // 够得着：直接拿（原来要先走到它中心，躺得大的东西 —— 拖垫 —— 中心那儿走不到就拿不起来）
        if (flat(ip) <= (best.item.spec.radius ?? 1) * 0.9) {
          pathTarget = { x: pos.x, z: pos.z, inter: null, item: best.item };
          arrive();
        } else plan(ip.x, ip.z, null, best.item);
        return;
      }
      const p = groundPick(cssX, cssY, W, Hh);
      if (p) plan(p.x, p.z, null, null);
    },
    tapWorld(x, z) {
      plan(x, z, null, null);
    },
    pathLeft: () => path.length,
    replan() {
      const t = pathTarget;
      if (!t || !path.length) return false;
      return plan(t.x, t.z, t.inter, t.item, t.fn, t.goal);
    },

    ui() {
      let mark: THREE.Vector3 | null = null;
      if (!busy) {
        let m: Interactable | null = hold?.face ?? null;
        if (!m) m = useTarget();
        if (!m) m = held ? putTarget(held) : pickTarget();
        if (m && !m.noMark)
          mark = m
            .at()
            .clone()
            .setY(m.at().y + 0.35);
        else if (!m && !held) {
          const gi = groundItem();
          if (gi) mark = gi.obj.position.clone().setY(gi.obj.position.y + 0.5);
        }
      }
      return {
        use: useLabel(),
        usingNow: !!hold,
        pick: pickLabel(),
        mark,
        bubbles: [...bubbles.values()],
        stats: [...stats.values()],
        toast: toastV ? { text: toastV.text, id: toastV.id } : null,
        trail: trailing ? path.map(([x, z]) => new THREE.Vector3(x, groundAt(x, z), z)) : [],
        goal: goalAt(),
      };
    },
    project,
    drive(spec) {
      drv = spec;
      Object.assign(dst, newDriveState());
      clearPath();
    },

    setView(view) {
      camOpts.view = view ?? undefined;
      clampCam();
    },

    approach(target, fn) {
      if (drv) return false;
      const a = target.at();
      if (flat(a) <= target.radius) {
        clearPath();
        faceTo(a.x, a.z);
        fn();
        return true;
      }
      const [x, z] = standFor(target);
      return plan(
        x,
        z,
        null,
        null,
        () => {
          if (flat(target.at()) <= target.radius + 0.3) fn();
        },
        a.clone(),
      );
    },
    toolGesture(prefix, g) {
      if (g) gestures.set(prefix, g);
      else gestures.delete(prefix);
      return () => {
        if (g && gestures.get(prefix) === g) gestures.delete(prefix);
      };
    },
    gestureFor() {
      if (!held || drv) return null;
      let best: ToolGesture | null = null;
      let bl = -1;
      for (const [k, g] of gestures)
        if (held.id.startsWith(k) && k.length > bl) {
          best = g;
          bl = k.length;
        }
      return best;
    },
    fingerAt(cssX, cssY, W, Hh) {
      return { x: cssX, y: cssY, w: W, h: Hh, world: groundPick(cssX, cssY, W, Hh) };
    },
    holdCamera(on) {
      camHeld = on;
    },
    trail(pts, append = false) {
      if (!pts) {
        if (trailing) clearPath();
        return;
      }
      if (drv) return;
      if (!append || !trailing) {
        path = [];
        pathTarget = null;
        trailing = true;
        stuckT = 0;
        replans = 0;
      }
      for (const [x, z] of pts) {
        if (nav.standAt(x, z) === null) continue;
        const lp = path.length ? path[path.length - 1] : ([pos.x, pos.z] as [number, number]);
        if (Math.hypot(x - lp[0], z - lp[1]) < 0.25) continue;
        // 第一个点离得远、直线过不去：先寻路过去
        if (!path.length && Math.hypot(x - pos.x, z - pos.z) > 1.2 && !nav.lineClear(pos.x, pos.z, x, z)) {
          const pre = nav.findPath(pos.x, pos.z, x, z, circles());
          if (!pre) continue;
          path.push(...pre);
        } else path.push([x, z]);
      }
    },
    useHeld: doUseHeld,
    face(x, z) {
      faceTo(x, z);
    },
    handoff,

    zoomBy(k) {
      const [lo, hi] = camOpts.zoom ?? [0.6, 1.6];
      const r = THREE.MathUtils.clamp((pipe.rig.metersPerTexel / pipe.px) * k, ratio0 * lo, ratio0 * hi);
      pipe.rig.metersPerTexel = r * pipe.px;
      clampCam();
    },
  };
  D.position.copy(pos);
  D.rotation.y = yaw;
  return api;
}
