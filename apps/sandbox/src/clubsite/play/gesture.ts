// 现成的工具手势（INTEG-3，说明：docs/lab/2026-11-26-stier/integ3.md）。登记：play.toolGesture('clay-drag', trailGesture(play, …))。
//   trailGesture  边走边画：手指画过的地方就是总监走的路（拖垫 = 拖过那一条；扫线刷 = 沿着线扫一段）。
//                 按下的那一点离总监远、直线不通 = 先寻路过去，再沿着画的走；抬手以后把画完的走完（finish: false = 抬手就停）。
//   holdGesture   按住一块地：总监站着（够不着才挪到 reach 以内），每步把手指下面的世界点交给 aim（水管往那儿浇）；抬手 aim(null)。
import type * as THREE from 'three';
import type { FingerPoint, Play, ToolGesture } from './control';

export interface TrailOpts {
  /** 只在这些地方接手（按下那一点的世界坐标）：不给 = 哪儿都接；不接 = 退回按住走 */
  where?(x: number, z: number): boolean;
  /** 抬手以后接着把画完的路走完（默认 true）；false = 抬手就停 */
  finish?: boolean;
  /**
   * 工具头在总监前面多远（米，默认 0）：扫线刷推在身前 1.5 米，给了就让总监走在手指画的线往回退 lead 的地方，
   * 刷头正好落在手指画过的线上（从手指按下的那一点扫起，扫到抬手那一点）
   */
  lead?: number;
  /** 开始画 / 画完（抬手或被打断） */
  onStart?(p: FingerPoint): void;
  onEnd?(path: readonly THREE.Vector3[]): void;
}

/** 边走边画：手指画过的世界点 → play.trail（总监沿着走） */
export function trailGesture(play: Play, o: TrailOpts = {}): ToolGesture {
  /** 已经交给 play.trail 的点数 */
  let sent = 0;
  const lead = o.lead ?? 0;
  /** 第 i 个点往回退 lead（沿这一段的方向） */
  const back = (path: readonly THREE.Vector3[], i: number): readonly [number, number] => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.max(1, i)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const p = path[i];
    return [p.x - (dx / d) * lead, p.z - (dz / d) * lead];
  };
  const feed = (path: readonly THREE.Vector3[]) => {
    if (path.length <= sent) return;
    if (lead > 0) {
      // 方向要两个点才知道：第一段出来时把按下那一点也补上
      if (path.length < 2) return;
      const pts: (readonly [number, number])[] = [];
      for (let i = sent; i < path.length; i++) pts.push(back(path, i));
      play.trail(pts, sent > 0);
    } else
      play.trail(
        path.slice(sent).map((v) => [v.x, v.z] as const),
        true,
      );
    sent = path.length;
  };
  return {
    down(p) {
      if (!p.world) return false;
      if (o.where && !o.where(p.world.x, p.world.z)) return false;
      if (lead > 0) sent = 0;
      else {
        play.trail([[p.world.x, p.world.z]]);
        sent = 1;
      }
      o.onStart?.(p);
      return true;
    },
    move(_p, path) {
      feed(path);
    },
    up(_p, path) {
      feed(path);
      if (o.finish === false) play.trail(null);
      o.onEnd?.(path);
    },
    cancel() {
      play.trail(null);
      o.onEnd?.([]);
    },
  };
}

export interface HoldOpts {
  /** 只在这些地方接手：不给 = 哪儿都接 */
  where?(x: number, z: number): boolean;
  /** 手指下面那块地离总监超过这么远（米）就往那边挪到 reach·0.8 以内（默认 4） */
  reach?: number;
  /** 每次手指挪动 / 按下：手指下面的世界点；抬手 / 打断 = null */
  aim(at: THREE.Vector3 | null): void;
  /** 按下（开始干，例如 play.useHeld(true)）/ 抬手（play.useHeld(false)） */
  onStart?(): void;
  onEnd?(): void;
}

/** 按住一块地：总监站着往手指下面干（浇水）；够不着才挪 */
export function holdGesture(play: Play, o: HoldOpts): ToolGesture {
  const reach = o.reach ?? 4;
  let lastWalk = -1;
  const toward = (at: THREE.Vector3) => {
    const s = play.state();
    const d = Math.hypot(at.x - s.x, at.z - s.z);
    if (d <= reach) {
      play.face(at.x, at.z);
      return;
    }
    // 够不着：往那边挪到 reach·0.8（隔 0.3 秒重新寻一次路，免得每次挪手指都寻路）
    if (s.t - lastWalk < 0.3 && play.pathLeft() > 0) return;
    lastWalk = s.t;
    const k = (d - reach * 0.8) / d;
    play.walkTo(s.x + (at.x - s.x) * k, s.z + (at.z - s.z) * k);
  };
  const end = () => {
    o.aim(null);
    o.onEnd?.();
  };
  return {
    down(p) {
      if (!p.world) return false;
      if (o.where && !o.where(p.world.x, p.world.z)) return false;
      o.onStart?.();
      o.aim(p.world);
      toward(p.world);
      return true;
    },
    move(p) {
      if (!p.world) return;
      o.aim(p.world);
      toward(p.world);
    },
    up: end,
    cancel: end,
  };
}
