// 游戏层的演出宿主（大脚怪 S 档）：每个玩法的演出模块（jobs-grounds.ts、patrol.ts……）拿到一个 GameHost，用它登记互动点、
// 读场景、发活的计数、画界面。契约，冻结：改了先改 docs/lab/2026-11-26-stier/README.md「契约」。
//
// 规矩（每个演出模块都守）：
//   - 状态只在 clubsite/game 里（纯）；这里只演、只读状态、只调 clubsite/game 导出的命令函数。动画不决定数值。
//   - 互动点 id 加自己的前缀（'s5:tablet'……），免得和场景的撞。
//   - 界面只用 host.kit（clubsite/hud/kit.ts）和 host.hud（像素 HUD），守 redo-ui.md 的界面规则：只占角落和拇指区、画面中间只许人头上的小东西、
//     图片优先少字、点击区 ≥ 44 px、只用 Pointer Events。文字走 i18n 以后再说（demo 先中文）。
//   - 随机只用 host.game.rng(流名)。不用 Math.random。
import type * as THREE from 'three';
import type { Daylight } from '../../clubsite/daylight';
import type { Game } from '../../clubsite/game';
import type { ChoreKind } from '../../clubsite/game/types';
import type { HudKit, PixelHud, Tone } from '../../clubsite/hud';
import type { Anchor, Hud, Play } from '../../clubsite/play';
import type { Region, RegionJobs } from '../../clubsite/region';
import type { AssetCtx } from '../../clubsite/render/ctx';
import type { CastMount } from '../cast';

export interface RegionView {
  region: Region;
  jobs: RegionJobs | null;
  root: THREE.Object3D;
  /** 现在建着、看得见（总监附近） */
  visible: boolean;
}

export interface GameHost {
  readonly game: Game;
  readonly play: Play & { hud: Hud };
  readonly hud: PixelHud;
  readonly kit: HudKit;
  /** 演员表（人物、好感、名册）；?cast=0 时为 null */
  readonly cast: CastMount | null;
  readonly day: Daylight;
  readonly scene: THREE.Scene;
  readonly director: THREE.Object3D;
  readonly params: URLSearchParams;
  /**
   * 建 3D 东西用的材质上下文（俱乐部的调色板 ClubPal + ?pal= 配色方案、共用的日夜 / 天气 / 风 uniform；clubsite/render/ctx 的 AssetCtx）。
   * variant 同场景的 ctxFor。新东西照 .claude/skills/pixel-scene 的材质规范画
   */
  assetCtx(variant?: number): AssetCtx;
  /**
   * 建一个 Q 版人（clubsite/people 的球员 / 孩子 / 青少年，材质和总监一套、跟着日夜走）；给了演员表 id 就按他的长相换装。
   * 建出来没加进场景：自己 scene.add、自己摆姿势（userData.pose …），用完 remove。别每帧建，按需建、复用
   */
  makePerson(personId?: string | null, kind?: 'adult' | 'kid' | 'teen'): THREE.Object3D;
  /** 场景（区域）：没建 / 没接 = null。区域是走近才建的，别缓存 */
  region(id: string): RegionView | null;
  /** 有名字的世界点：俱乐部的（'desk'、'clay.far'……，见 anchors.ts）+ 山谷镇上的（valley 给：'town.cityhall'……） */
  anchor(name: string): [number, number] | null;
  /** 在山谷里（有镇子）？ */
  readonly hasTown: boolean;
  /** 报一个单位的活（S2 数熟练）：场景接了 onChore 的会自动报，演出模块自己做的活自己报 */
  chore(kind: ChoreKind, n?: number): void;
  /** 每个模拟步（固定 1/60 秒，游戏钟已经推过） */
  onStep(fn: (dt: number) => void): () => void;
  /** 每帧（渲染之后） */
  onFrame(fn: (dt: number) => void): () => void;
  /** 某个区域接上了（它的 jobs 有了）：新接的和已经接的都会回调一次 */
  onRegion(fn: (id: string, v: RegionView) => void): () => void;
  // ── 公共设施（INTEG，说明：docs/lab/2026-11-26-stier/integ.md） ──
  /** 点击路由：点屏幕时按 priority 从高到低问，第一个命中的执行；都不命中才落到演员表的点人和地面 */
  readonly tap: TapRouter;
  /** 注意力预算：头顶标记、左上的条、边缘指针都在这里申请（同屏最多 3 / 1 / 2），别再直接调 kit.mark / kit.bar */
  readonly attention: Attention;
  /** 来访队列："有人来找你"一次一个，间隔 ≥ 20 游戏分钟，S1 一班进行中不放行 */
  readonly visits: Visits;
  /** 今天的传闻：天亮时各玩法报一条，挑 1–3 条，由前台 / 员工说出来 */
  readonly rumors: Rumors;
}

// ── 点击路由 ──
export interface TapRoute {
  /** 加自己的前缀（'s9:box'） */
  id: string;
  /** 高的先问。参考：来访 100、摊位钱柜 20、S7 跟着的人 10；演员表的点人和地面永远在最后 */
  priority: number;
  /** 点在 (x, y)（CSS 像素，画面 w × h）：命中返回要做的事，不命中返回 null。要便宜，别在这里改状态 */
  hit(x: number, y: number, w: number, h: number): (() => void) | null;
}
export interface TapRouter {
  register(r: TapRoute): () => void;
}

// ── 注意力预算 ──
export interface AttnMarkOpts {
  tone?: Tone;
  /** 高的先放行（默认 0；同级离总监近的先）。参考：来访 50、正在做的事的小时刻 20、托付 / 要你回应 10、招揽 / 张望 0 */
  priority?: number;
  /** 头顶那个自己画（自己的 DOM 泡），预算只记账；在画面外时预算照样画边缘指针。用 attention.shown(key) 看放没放行 */
  own?: boolean;
}
export interface AttnBar {
  icon: string;
  progress: number;
  dims?: { icon: string; v: number }[];
}
export interface Attention {
  /** 头顶标记（同 kit.mark：同 key 更新，at = null 撤掉）；人在画面外时变成边缘指针（和 pointer 一起抢 2 个位置） */
  mark(key: string, at: Anchor | null, icon?: string, o?: AttnMarkOpts): void;
  /** 左上的条（同 kit.bar）：同时只画一个，priority 高的 */
  bar(key: string, spec: AttnBar | null, priority?: number): void;
  /** 边缘指针：指着画面外的东西（在画面里时不画） */
  pointer(key: string, at: Anchor | null, icon?: string, priority?: number): void;
  /** 这一帧放没放行：'head' 头顶、'edge' 边缘、null 没有 */
  shown(key: string): 'head' | 'edge' | null;
}

// ── 来访队列 ──
export interface VisitSpec {
  /** 加自己的前缀（'s5:back:dan'）；同 id 再 push = 替换 */
  id: string;
  /** 谁来找你：演员表 id（他在附近时才放行）或场景里的一个 Object3D */
  who: string | THREE.Object3D;
  f: string;
  /** 他头上的小图标 */
  icon: string;
  /** 点他 / 走到他跟前按动作键 = 开卡（自己 await kit.card({ who, ... })） */
  open(): void;
  /** 多少游戏分钟以后作废（从 push 算） */
  expires?: number;
}
export interface Visits {
  push(v: VisitSpec): void;
  /** 撤掉（还在排队的直接去掉；正在放行的也收起，算一次结束） */
  cancel(id: string): void;
  /** 现在放行的是谁（id），没有 = null */
  active(): string | null;
  /** 排着的 id（含正在放行的） */
  queued(): string[];
}

// ── 今天的传闻 ──
export interface RumorOffer {
  f: string;
  /** 一句（≤ 14 个字），场景里的人随口说的，不指路、不写数 */
  line: string;
  /** 说的是谁（演员表 id，可选：以后开他的人物卡用） */
  who?: string;
}
export interface Rumors {
  /** 报一条今天的传闻（每个玩法一天只算第一条）；在 game.on('core/dawn') 里报，挂上时也报一次（开局那天没有天亮事件） */
  offer(r: RumorOffer): void;
  /** 今天挑中的（调试、脚本用） */
  today(): RumorOffer[];
}

/** 每个玩法的演出模块导出这个形状；mount.ts 按顺序调 */
export type Presenter = (host: GameHost) => void;
