// 近景人像（只在专门的一幕 host.stage 里用）的材质和几何小工具。
// 单位米；人像自己的坐标：脚底 y = 0，脸朝 +z（镜头），人物的右手在 −x（同 clubsite/people 的 Q 版人）。
// 一幕里一个设计纹素（0.09 米）≈ 15 像素，人像按"真的尺寸"建：眼睛 4～6 厘米、手指头那么大的东西都看得见。
// 材质走 ctx.mat（按调色板名字借组 → ?pal= 配色方案下和世界里同一个人同一个调子；肤色、发色、衣服色就是演员表的三档）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ramp3 } from '../cast/colors';
import type { Cloth } from '../cast/types';
import type { AssetCtx } from '../render/ctx';
import type { Pal } from '../render/palette';
import type { ToonOpts } from '../render/toon';

export type Mat = THREE.Material;
export type Ramp = readonly [number, number, number];

/** 人物的明暗（同世界里的 PERSON）：光往上偏 → 头顶、肩亮，朝镜头的脸和胸落中 / 亮档 */
export const SKIN_O: ToonOpts = { lightUp: 0.5, bands: [-0.5, 0.18], noShadowReceive: true, edge: 0.5, convex: 0.25 };
/** 衣服：和皮肤一样，凸边弱一点（褶子不出白线） */
export const CLOTH_O: ToonOpts = { lightUp: 0.5, bands: [-0.45, 0.22], noShadowReceive: true, edge: 0.5, convex: 0.2 };
/** 头发：块面大、描边弱 */
export const HAIR_O: ToonOpts = { lightUp: 0.55, bands: [-0.4, 0.3], noShadowReceive: true, edge: 0.35, convex: 0.15 };
/** 小东西（扣子、护具、贴布、汗珠）：圆、受光 */
export const SMALL_O: ToonOpts = { lightUp: 0.6, bands: [-0.5, 0.05], noShadowReceive: true, edge: 0.3, convex: 0.3 };
/** 平涂（眼睛、眉毛、嘴、高光）：永远一档、不描边 */
export const FLAT_O: ToonOpts = { lightUp: 1, bands: [-2, -1.5], noShadowReceive: true, edge: 0, convex: 0 };

/** 冷色衣服跟 club 组调色（同 people/dress.ts） */
const COOL: ReadonlySet<Cloth> = new Set<Cloth>(['teal', 'sky', 'blue', 'navy', 'purple', 'lavender', 'green']);
export const clothKey = (c: Cloth): keyof Pal => (COOL.has(c) ? 'clothBlue' : 'clothWhite');

export interface PKit {
  ctx: AssetCtx;
  /** 一个三档材质（key = 调色板里借组的名字） */
  m(key: keyof Pal, ramp: Ramp, o?: ToonOpts): Mat;
  /** 一个平涂色（眼睛、嘴、高光） */
  flat(c: number, key?: keyof Pal): Mat;
  /** 每个材质收一堆几何，最后合成一个 mesh（parent 上） */
  bin(): Bin;
}

export interface Bin {
  add(m: Mat, g: THREE.BufferGeometry): void;
  /** 合成网格挂到 parent 上（每个材质一个），返回这些网格 */
  done(parent: THREE.Object3D, name?: string): THREE.Mesh[];
}

export function pkit(ctx: AssetCtx): PKit {
  const k: PKit = {
    ctx,
    m: (key, ramp, o = CLOTH_O) => ctx.mat(key, { tones: undefined, ...o, ramp: [ramp[0], ramp[1], ramp[2]] }),
    flat: (c, key = 'hair') => ctx.mat(key, { tones: undefined, ...FLAT_O, ramp: [c, c, c] }),
    bin() {
      const bins = new Map<Mat, THREE.BufferGeometry[]>();
      return {
        add(m, g) {
          const a = bins.get(m);
          const q = g.index ? g.toNonIndexed() : g;
          if (!q.attributes.uv)
            q.setAttribute(
              'uv',
              new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2),
            );
          if (a) a.push(q);
          else bins.set(m, [q]);
        },
        done(parent, name = 'part') {
          const out: THREE.Mesh[] = [];
          for (const [m, gs] of bins) {
            const g = gs.length > 1 ? mergeGeometries(gs) : gs[0];
            const mesh = new THREE.Mesh(g, m);
            mesh.name = name;
            parent.add(mesh);
            out.push(mesh);
          }
          bins.clear();
          ctx.mats.prepare(parent);
          return out;
        },
      };
    },
  };
  return k;
}

// ── 几何 ──────────────────────────────────────────────────────────────────────────

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export { V };

/** 椭球（中心 c，半轴 r） */
export function ellipsoid(r: [number, number, number], c: THREE.Vector3, ws = 18, hs = 12): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, ws, hs).scale(r[0], r[1], r[2]).translate(c.x, c.y, c.z);
}
/** 胶囊：从 a 到 b，半径 r */
export function capsule(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 12): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const len = d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
  g.applyQuaternion(q);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(mid.x, mid.y, mid.z);
}
/** 圆台：从 a（半径 ra）到 b（半径 rb），sz = z 方向压扁 */
export function frustum(
  a: THREE.Vector3,
  b: THREE.Vector3,
  ra: number,
  rb: number,
  seg = 14,
  sz = 1,
): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, seg, 1, false).scale(1, 1, sz);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
  g.applyQuaternion(q);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(mid.x, mid.y, mid.z);
}
/** 圆角方块（中心 c） */
export function rbox(w: number, h: number, d: number, c: THREE.Vector3, r = 0.012): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x0 = -w / 2;
  const y0 = -h / 2;
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  s.moveTo(x0 + rr, y0);
  s.lineTo(x0 + w - rr, y0);
  s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + rr);
  s.lineTo(x0 + w, y0 + h - rr);
  s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - rr, y0 + h);
  s.lineTo(x0 + rr, y0 + h);
  s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - rr);
  s.lineTo(x0, y0 + rr);
  s.quadraticCurveTo(x0, y0, x0 + rr, y0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, d - 2 * rr),
    bevelEnabled: true,
    bevelThickness: rr,
    bevelSize: 0,
    bevelSegments: 2,
    curveSegments: 3,
  });
  g.translate(0, 0, -(d - 2 * rr) / 2);
  return g.translate(c.x, c.y, c.z);
}
/** 一个平面形状挤出薄片（朝 +z，厚 th，中心在 z = 0） */
export function slab(s: THREE.Shape, th: number, curve = 8): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: curve });
  return g.translate(0, 0, -th / 2);
}
/** 椭圆形状 */
export function ovalShape(w: number, h: number, cx = 0, cy = 0): THREE.Shape {
  const s = new THREE.Shape();
  s.absellipse(cx, cy, w / 2, h / 2, 0, Math.PI * 2, false, 0);
  return s;
}
/** 一段粗弧（圆心 0,0，半径 r，粗 t，角度 a0..a1，弧度，逆时针） */
export function arcShape(r: number, t: number, a0: number, a1: number): THREE.Shape {
  const s = new THREE.Shape();
  s.absarc(0, 0, r + t / 2, a0, a1, false);
  s.absarc(0, 0, r - t / 2, a1, a0, true);
  s.closePath();
  return s;
}
/** 多边形 */
export function polyShape(pts: [number, number][]): THREE.Shape {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => {
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  });
  s.closePath();
  return s;
}
/** 一条粗线（两端圆头）：从 (x0,y0) 到 (x1,y1)，粗 t */
export function barShape(x0: number, y0: number, x1: number, y1: number, t: number): THREE.Shape {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const a = Math.atan2(dy, dx);
  const s = new THREE.Shape();
  s.absarc(x1, y1, t / 2, a - Math.PI / 2, a + Math.PI / 2, false);
  s.absarc(x0, y0, t / 2, a + Math.PI / 2, a + (Math.PI * 3) / 2, false);
  s.closePath();
  return s;
}
/** 一条折线（每段圆头粗线，合成一个形状列表） */
export function polyline(pts: [number, number][], t: number): THREE.Shape[] {
  const out: THREE.Shape[] = [];
  for (let i = 1; i < pts.length; i++) out.push(barShape(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], t));
  return out;
}
/** 泪滴（尖朝上，底圆半径 r，总高 h；中心在圆心） */
export function dropShape(r: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, h - r);
  s.quadraticCurveTo(r * 0.9, r * 0.6, r, 0);
  s.absarc(0, 0, r, 0, Math.PI, true);
  s.quadraticCurveTo(-r * 0.9, r * 0.6, 0, h - r);
  return s;
}
/** 一颗立体的水珠（泪滴挤成圆，尖朝上） */
export function dropGeo(r: number, h: number, c: THREE.Vector3): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI;
    pts.push(new THREE.Vector2(Math.max(0.0005, Math.cos(a) * r), Math.sin(a) * r));
  }
  pts.push(new THREE.Vector2(0.0005, h - r));
  const g = new THREE.LatheGeometry(pts, 10);
  return g.translate(c.x, c.y, c.z);
}

/** 色阶往暗压（湿了的布：深一档、略冷） */
export function wetRamp(r: Ramp3): Ramp {
  const f = (c: number, k: number, cool: number) => {
    const col = new THREE.Color(c).multiplyScalar(k);
    col.lerp(new THREE.Color(0x283068), cool);
    return col.getHex();
  };
  return [f(r[1], 0.92, 0.12), f(r[2], 1.05, 0.15), f(r[2], 0.7, 0.25)];
}
/** 色阶混一个颜色（晒红的皮肤） */
export function tintRamp(r: Ramp3, c: number, k: number): Ramp {
  return r.map((x) => new THREE.Color(x).lerp(new THREE.Color(c), k).getHex()) as unknown as Ramp;
}
