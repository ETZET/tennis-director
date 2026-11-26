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
import type { HudKit, PixelHud } from '../../clubsite/hud';
import type { Hud, Play } from '../../clubsite/play';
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
}

/** 每个玩法的演出模块导出这个形状；mount.ts 按顺序调 */
export type Presenter = (host: GameHost) => void;
