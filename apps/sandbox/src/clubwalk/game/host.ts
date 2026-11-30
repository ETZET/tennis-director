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
import type { CastMount } from '../../clubsite/castui';
import type { Daylight } from '../../clubsite/daylight';
import type { Game } from '../../clubsite/game';
import type { ChoreKind } from '../../clubsite/game/types';
import type { HudKit, PixelHud, Tone } from '../../clubsite/hud';
import type { CloseupResult, CloseupSpec, Kit2, StripSpec } from '../../clubsite/hud/kit2';
import type { Anchor, HandTarget, Hud, Play } from '../../clubsite/play';
import type { Region, RegionJobs } from '../../clubsite/region';
import type { AssetCtx } from '../../clubsite/render/ctx';
import type { StageResult, StageSpec } from '../../clubsite/stage/stage';
import type { HostHandSource } from './integ3';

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
  /**
   * 有名字的世界点：俱乐部的（'desk'、'clay.far'……，见 anchors.ts）+ 山谷镇上的（valley 给：'town.cityhall'……）。
   * 分图（clubgame，第 1 波起）：'<图>:<站位 id>'（MapDef.spots；也认 '<图>:court:<场 id>' = 场中间、'<图>:<摆件>' = 那件摆件），
   * 老名字是别名（'desk' → 'arrive:desk'……，clubgame/host-vista.ts 的 ALIAS）；**只在总监现在那张图上**返回坐标，别的图 = null（用 anchorMap 查在哪）
   */
  anchor(name: string): [number, number] | null;
  /** 这个锚点在哪张图 / 哪个世界（'club' = clubwalk 的大世界、'town' = 小镇、分图的 id）；不认识 = null（第 1 波加的） */
  anchorMap(name: string): string | null;
  /** 总监现在在哪张图 / 哪个世界（clubwalk 一直是 'club'）（第 1 波加的） */
  map(): string;
  /** 换图 / 换世界时回调（清掉别的图的标记、窄条）；clubwalk 不会调。返回移除函数（第 1 波加的） */
  onMap(fn: (id: string) => void): () => void;
  /**
   * 镜头远近（第 1 波加的，用户 2026-11-29 定）：分图平时一屏短边约 7 米、跟着总监；要看整片场的活开始时要远一点
   * （红土一班、巡查 ≈ 17.5 米），结束 camera(null, 同一个 reason) 撤掉。几个玩法同时要取最大的，按 reason 记账；0.4 秒平滑过去。
   * clubwalk 上不起作用（它的镜头自己定）
   */
  camera(meters: number | null, reason: string): void;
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
  // ── 第二批公共设施（INTEG-2，说明：docs/lab/2026-11-26-stier/integ2.md；review-3 第四节） ──
  /**
   * 点人出的图标圆环：他身边一圈图标（≤ 4 个，不写字，按住看名字）。items 不给 = "人物卡"（第一格）+ 各玩法 ringItem 登记的（按 priority）。
   * 点屏幕上的人默认就走这个，同时日钟下面冒 main 的那一行（小人头 + 名字 + 他的一句，locked 11）；所以第一格直接是人物卡
   */
  ring(who: string | THREE.Object3D, items?: RingItem[]): void;
  /** 往点人的圆环里登记一项（巡查的"查平板"、穿线台的"看拍子"）：fn(who) 返回这一项或 null（这个人没有）。返回移除函数 */
  ringItem(id: string, fn: (who: RingWho) => RingItem | null): () => void;
  /** 手的特写：居中一块纸 / 机器 / 抽屉 / 台面，里面勾、签、拖、拧、读事实；右下 ✕，confirm 时 ✓。关掉时交回结果 */
  closeup(spec: CloseupSpec): Promise<CloseupResult>;
  /** 顶部窄条（一份活只占顶上一条）：同时只画 priority 最高的一条；null 撤掉。attention.bar 的老调用也转到这里 */
  strip(key: string, spec: StripSpec | null, priority?: number): void;
  /**
   * 完成一单（接口名照旧）：第 0 波合 main 以后画成 main 的 hud.gain —— 钱下面一行"岗位图标 + 金币 +n + 小星"，总监头上冒一枚金币
   * （locked 10，不写字；name 只给读屏）。progress 不再画。
   * unit（INTEG-4）：金额前面画什么（默认 'coin' 金币、飞向钱）；给 'cheque' 之类 = 这笔还不是钱（支票），画那个图标、不飞
   */
  done(name: string, amount: number, o?: { progress?: number; stars?: number; icon?: string; unit?: string }): void;
  // ── 第四批（INTEG-4，说明：docs/lab/2026-11-26-stier/integ4.md；用户 2026-11-29"关键的一步切到专门画的一幕"） ──
  /**
   * 专门的一幕：整屏换成一个专门画的 3D 小场景（病人的正面全身像、摄像机取景、货架正面、穿线机上的拍子……），同一条像素管线
   * （纹素对齐、描边、色阶材质）；里面能点、能拖、能转（clubsite/stage 的 StageScene），右下 ✕（+ ✓）。开着时世界照走但不画。
   * 没有后台（clubwalk）或静场（别的玩法）= 马上 { ok: false }
   */
  stage(spec: StageSpec): Promise<StageResult>;
  /** 现在开着专门的一幕吗 */
  staged(): boolean;
  /**
   * 人当场说一句（反馈）：他头上白底小气泡 + 表情，直接看得见（用户 2026-11-28 定的 locked 例外；字是 main 的点阵中文字 pxfont）；≤ 12 字（多的截掉，*词* 标红一个关键词），同屏最多 2 句，不打断操作。
   * who = 演员表 id 或场景里的 Object3D；mood = 心情字形 / 图标（'grr' 'heart' 'zzz' '!' '?'…，或 happy / angry / tired / sad）
   */
  say(who: string | THREE.Object3D, text: string, mood?: string, o?: { sec?: number }): void;
  /** 第二批小组件本身（画廊、调试用；玩法用上面的 ring / closeup / strip / done / say） */
  readonly kit2: Kit2;
  /**
   * 静场（S8 听证会、以后 S4 赛事日）：on = 这个玩法（reason = 'f' 前缀，如 's8'）要一个安静的屏幕。静场时：
   * 注意力预算只放行发起者的标记 / 条（key 以 'reason:' 或 'visit:reason:' 开头）；来访只放行发起者的；别的玩法的转盘、特写、
   * 圆环收起且不再开（kit.wheel → null、closeup → ok:false）；人物卡关掉；进度环、S9 的泡藏起来；顶部窄条只画发起者的。
   * 几个玩法可以同时要（按 reason 记）；都 off 才恢复。返回这一下是不是刚静下来
   */
  hush(on: boolean, reason: string): boolean;
  /** 现在谁在静场（没有 = null） */
  hushed(): string | null;
  // ── 第三批（INTEG-3，说明：docs/lab/2026-11-26-stier/integ3.md；review-3 第二节第 10 条"动作搬到世界里"） ──
  // 点东西直接开始：Interactable 默认就是（tapToUse、onTap，clubsite/play）；点击路由给 reach = 够不着先走过去。
  // 工具手势：host.play.toolGesture(手里东西的 id 前缀, trailGesture(play) | holdGesture(play, …) | 自己的)。
  /**
   * 拖东西到人身上：从世界里的一个起点（at：柜台上那叠毛巾）或手里的东西（held：id 前缀，HUD 上拿 / 放那一格按住拖）按住拖，
   * 松手在一个人身上 = give(to)（to.id = 演员表 id 或登记的 id）；松手在别处 = 放回。icon = 手指下面跟着的小图标（像素 HUD 的图标 id）。
   * 能收的人默认 = 总监附近看得见的演员表的人，加 handTargets 登记的。返回移除函数
   */
  handoff(src: HostHandSource): () => void;
  /** 多登记一批能收的人（前台排队的客人这种不在演员表里的）：fn(thing) 返回 { id, obj }[] */
  handTargets(fn: (thing: string) => readonly HandTarget[]): () => void;
}

// ── 点人的圆环 ──
export interface RingWho {
  /** 演员表 id（场景里的 Object3D 不是演员表的人 = null） */
  id: string | null;
  obj: THREE.Object3D;
}
export interface RingItem {
  /** 加自己的前缀（'s5:tablet'）；'talk' = 对话那一格（登记了就顶掉默认的对话） */
  id: string;
  icon: string;
  /** 名字（按住才看见，≤ 4 个字） */
  label: string;
  /** 高的先进圆环（"对话"永远第一个；满 4 个为止）。参考：正在做的事 20、玩法的动作 10、顺手的 0 */
  priority?: number;
  /** 选了：返回一项 = 换掉这一格、圆环留着；'keep' = 圆环留着；不返回 = 收起 */
  pick(): RingItem | 'keep' | undefined;
}

// ── 点击路由 ──
export interface TapRoute {
  /** 加自己的前缀（'s9:box'） */
  id: string;
  /** 高的先问。参考：来访 100、摊位钱柜 20、S7 跟着的人 10；演员表的点人和地面永远在最后 */
  priority: number;
  /** 点在 (x, y)（CSS 像素，画面 w × h）：命中返回要做的事，不命中返回 null。要便宜，别在这里改状态 */
  hit(x: number, y: number, w: number, h: number): (() => void) | null;
  /**
   * 点了以后要总监够得着才做（INTEG-3，review-3 第十条"点什么就对什么动手"）：给了 = 命中时总监离 at() ≤ radius 就马上做，
   * 不然自己走过去（stand() 给站哪），到了再做；中途手指按住别处 = 取消。不给 = 原来的（命中马上做，不管远近）
   */
  reach?: { at(): THREE.Vector3; radius: number; stand?(): readonly [number, number] | null };
}
export interface TapRouter {
  register(r: TapRoute): () => void;
}

// ── 注意力预算 ──
export interface AttnMarkOpts {
  tone?: Tone;
  /**
   * 画在头顶 / 物件上方多高（米，从 Object3D 的原点算）。不给：人 2.1；icon 是 '$' 而 at 是一个不是人的物件（招牌、钱柜）= 它的包围盒顶上 0.4。
   * （INTEG-2 加的可选字段）
   */
  dy?: number;
  /** 高的先放行（默认 0；同级离总监近的先）。参考：来访 50、正在做的事的小时刻 20、托付 / 要你回应 10、招揽 / 张望 0 */
  priority?: number;
  /**
   * 头顶那个自己画（自己的 DOM 泡），预算只记账；在画面外时预算照样画边缘指针。用 attention.shown(key) 看放没放行。
   * 'both' = 头顶和画面边都自己画（S3 的大箭头：画面里跳在头上、画面外贴边转向），预算只决定放不放行（INTEG-2）
   */
  own?: boolean | 'both';
}
export interface AttnBar {
  icon: string;
  progress: number;
  dims?: { icon: string; v: number }[];
}
export interface Attention {
  /**
   * 头顶标记（同 kit.mark：同 key 更新，at = null 撤掉）；人在画面外时变成边缘指针（和 pointer 一起抢 2 个位置）。
   * icon 只用四类（review-3 第二节第 1 条，常量表 integ-logic.ts 的 SIGNS）：物品图标（他要这样东西 / 有这件活）、
   * '!' 有人找你（来访自己会用）、'?' 有话说（传闻）、'$' 有钱可收（at 传招牌 / 钱柜的 Object3D）。老的别的图标照样画（小圆牌）
   */
  mark(key: string, at: Anchor | null, icon?: string, o?: AttnMarkOpts): void;
  /** 老的左上条（同 kit.bar）：同时只画一个，priority 高的。新界面里转成顶部窄条（host.strip 的 'bar'）；新玩法直接用 host.strip */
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
