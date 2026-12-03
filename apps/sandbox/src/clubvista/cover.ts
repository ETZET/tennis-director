// 室内图（MapDef.interior：黑底上浮着的一层楼）的镜头范围：画面只框画得到东西的地方，不露出图外的黑（CAMFIX，2026-11-29）。
// 用户把镜头定成一屏 7 米以后，室内图贴着边走时画面边上露出一条图外的黑。室外图的做法（近镜头时镜头范围往外放，门够得着）在室内不行：
// 外面是虚空。这里按台面算一个"整片都画得到"的矩形：
//   东西 = 墙（有壁、高过 0.9 米的台面）的外沿；南北 = 从开局那一行往上、往下扫，每一行在东西范围里整行都有台面盖着就算进来。
//   "盖着"按画面算（镜头俯 45°）：高 h 的台面在画面上往北挪 h 米（北墙 2.6 米高，墙头在画面上比墙脚北 2.6 米）；有壁的台面从墙脚到墙头都算。
// 返回的 z 是"地面高 0 时的画面行"；镜头抬高（站在楼梯平台上）时外面自己加上镜头的高度。
// 门在墙外（出口的圈在矩形外面）：exitIn 把触发点挪到矩形边上（门洞里），不然门在画面外、手指够不着。
import type { Exit, MapDef, Plate, V2 } from './mapdef';

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const STEP = 0.25;
/** 留一点余量（纹素对齐会差 1–2 个纹素）：矩形每边往里收这么多 */
const INSET = 0.06;

function inPoly(x: number, z: number, pts: readonly V2[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i];
    const [xj, zj] = pts[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

interface Box {
  p: Plate;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** 画面上要查的高度（顶面；有壁的从墙脚到墙头） */
  ys: number[];
}

function boxes(def: MapDef): Box[] {
  return def.plates.map((p) => {
    const xs = p.pts.map((q) => q[0]);
    const zs = p.pts.map((q) => q[1]);
    const base = p.base ?? 0;
    const ys = [p.h];
    if ((p.wall ?? 'none') !== 'none') {
      const lo = Math.min(base, p.h);
      const hi = Math.max(base, p.h);
      for (let y = lo; y < hi; y += STEP) ys.push(y);
    }
    return { p, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), ys };
  });
}

/** 画面上 (x, 地面行 z) 那一点有没有台面盖着 */
function covered(bs: readonly Box[], x: number, z: number) {
  for (const b of bs) {
    if (x < b.x0 || x > b.x1) continue;
    for (const y of b.ys) {
      const zz = z + y;
      if (zz >= b.z0 && zz <= b.z1 && inPoly(x, zz, b.p.pts)) return true;
    }
  }
  return false;
}

/** 室内图的镜头范围（不是室内 / 算不出来 = null） */
export function interiorView(def: MapDef): Rect | null {
  if (!def.interior) return null;
  const bs = boxes(def);
  // 东西：墙的外沿（有壁、比墙脚高 0.9 米以上的台面）
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  for (const b of bs) {
    if ((b.p.wall ?? 'none') === 'none' || b.p.h - (b.p.base ?? 0) < 0.9) continue;
    x0 = Math.min(x0, b.x0);
    x1 = Math.max(x1, b.x1);
  }
  if (!(x1 > x0)) return null;
  // viewPad（门诊楼）：东西两边各往外放，南北照样按"整行都画得到"扫（楼外一圈室外的地盖着，自然就放出去了）
  const pad = def.viewPad ?? 0;
  x0 -= pad;
  x1 += pad;
  const row = (z: number) => {
    for (let x = x0 + 0.01; x <= x1 - 0.01; x += STEP) if (!covered(bs, x, z)) return false;
    return covered(bs, x1 - 0.01, z);
  };
  const seed = def.start.at[1];
  if (!row(seed)) return null;
  let z0 = seed;
  let z1 = seed;
  const lim = def.D + 40;
  while (z0 - STEP > -40 && row(z0 - STEP)) z0 -= STEP;
  while (z1 + STEP < lim && row(z1 + STEP)) z1 += STEP;
  return { x0: x0 + INSET, x1: x1 - INSET, z0: z0 + INSET, z1: z1 - INSET };
}

/** 出口的触发点：在镜头范围外面的挪到范围边上（离边 0.35 米，门洞里）；范围里的不动 */
export function exitIn(ex: Exit, v: Rect | null): V2 {
  if (!v) return ex.at;
  const m = 0.35;
  const [x, z] = ex.at;
  if (x >= v.x0 && x <= v.x1 && z >= v.z0 && z <= v.z1) return ex.at;
  return [Math.min(v.x1 - m, Math.max(v.x0 + m, x)), Math.min(v.z1 - m, Math.max(v.z0 + m, z))];
}
