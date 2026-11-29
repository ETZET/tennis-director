// 球员门诊（clinic-*）资产共用的小工具（这个文件没有 build，资产表不收它）：按设计纹素（ctx.texel = 0.09 米）摆方块、圆柱、平片，
// 同一个材质的几何最后合成一个 mesh（三角形少、描边干净）。坐标单位都是纹素：x 朝东、y 朝上（box 的 y 是底面）、z 朝南（+z 对镜头）；
// 竖直面上一屏幕行 = R = √2 纹素（要水平的线按 R 取整，45° 下才不断）。
// 材质预设照材质规范 v2 的经验：朝镜头的面 lightUp + 低 bands（太阳在后面也不黑）；发光的屏永远落亮档；小道具不接投影。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetCtx } from '../ctx';
import type { Pal } from '../palette';

type Ramp = [number, number, number];
type Opts = Parameters<AssetCtx['mat']>[1];

/** 朝镜头的竖面（柜子正面、屏幕外壳） */
export const FACE = { lightUp: 0.55, bands: [-0.45, 0.35] as [number, number], noShadowReceive: true, edge: 0.4 };
/** 圆的东西（线卷、瓶子、桶） */
export const ROUND = { lightUp: 0.55, bands: [-0.45, -0.1] as [number, number], noShadowReceive: true, convex: 0.3 };
/** 平的台面、垫子（接投影，影子落在上面） */
export const TOP = { edge: 0.25, convex: 0.1 };
/** 发光的屏、灯：永远亮档 */
export const GLOW = {
  tones: undefined,
  lightUp: 1,
  bands: [-2, -1.5] as [number, number],
  edge: 0,
  convex: 0,
  noShadowReceive: true,
};

export interface Kit {
  T: number;
  R: number;
  /** 拿一个材质（同 key + 同参数复用由 ctx 负责） */
  m(key: keyof Pal, ramp: Ramp, extra?: Opts): THREE.Material;
  /** 发光的屏 / 灯（一个颜色） */
  glow(key: keyof Pal, c: number): THREE.Material;
  /** 方块：w × h × d 纹素，底面中心在 (x, y, z) */
  box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number): void;
  /** 竖着的圆柱（seg 段），底面中心在 (x, y, z) */
  cyl(m: THREE.Material, r: number, h: number, x: number, y: number, z: number, seg?: number, open?: boolean): void;
  /** 横躺的圆柱（轴沿 x）：中心在 (x, y, z) */
  cylX(m: THREE.Material, r: number, len: number, x: number, y: number, z: number, seg?: number): void;
  /** 朝镜头的圆片 / 线卷（轴沿 z）：中心 (x, y, z)，厚 th */
  disc(m: THREE.Material, r: number, th: number, x: number, y: number, z: number, seg?: number): void;
  /** 朝镜头（+z）的平片：w × h，左下角 … 中心 (x, y 底, z) */
  face(m: THREE.Material, w: number, h: number, x: number, y: number, z: number): void;
  /** 朝上的平片：w × d，中心 (x, y, z) */
  flat(m: THREE.Material, w: number, d: number, x: number, y: number, z: number): void;
  /** 任意几何（纹素单位，已经摆好） */
  geo(m: THREE.Material, g: THREE.BufferGeometry): void;
  /** 合成一个 Group（每个材质一个 mesh），prepare 过 */
  done(name: string): THREE.Group;
}

export function kit(ctx: AssetCtx): Kit {
  const T = ctx.texel;
  const R = Math.SQRT2;
  const bins = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (m: THREE.Material, g: THREE.BufferGeometry) => {
    const a = bins.get(m);
    if (a) a.push(g);
    else bins.set(m, [g]);
  };
  return {
    T,
    R,
    m: (key, ramp, extra) => ctx.mat(key, { tones: undefined, ...extra, ramp }),
    glow: (key, c) => ctx.mat(key, { ...GLOW, ramp: [c, c, c] }),
    box: (m, w, h, d, x, y, z) =>
      put(m, new THREE.BoxGeometry(w * T, h * T, d * T).translate(x * T, (y + h / 2) * T, z * T)),
    cyl: (m, r, h, x, y, z, seg = 8, open = false) =>
      put(m, new THREE.CylinderGeometry(r * T, r * T, h * T, seg, 1, open).translate(x * T, (y + h / 2) * T, z * T)),
    cylX: (m, r, len, x, y, z, seg = 8) =>
      put(
        m,
        new THREE.CylinderGeometry(r * T, r * T, len * T, seg).rotateZ(Math.PI / 2).translate(x * T, y * T, z * T),
      ),
    disc: (m, r, th, x, y, z, seg = 10) =>
      put(m, new THREE.CylinderGeometry(r * T, r * T, th * T, seg).rotateX(Math.PI / 2).translate(x * T, y * T, z * T)),
    face: (m, w, h, x, y, z) => put(m, new THREE.PlaneGeometry(w * T, h * T).translate(x * T, (y + h / 2) * T, z * T)),
    flat: (m, w, d, x, y, z) =>
      put(m, new THREE.PlaneGeometry(w * T, d * T).rotateX(-Math.PI / 2).translate(x * T, y * T, z * T)),
    geo: (m, g) => put(m, g.scale(T, T, T)),
    done(name) {
      const root = new THREE.Group();
      root.name = name;
      for (const [m, gs] of bins) {
        const g = gs.length > 1 ? mergeGeometries(gs.map((q) => (q.index ? q.toNonIndexed() : q))) : gs[0];
        root.add(new THREE.Mesh(g, m));
      }
      ctx.mats.prepare(root);
      return root;
    },
  };
}

/** 门牌 / 货架号上的小图形：一串 [x, y] 纹素格（左下为 0,0），画成 1 × 1 纹素的小方块（朝镜头） */
export function pixels(k: Kit, m: THREE.Material, rows: string[], x0: number, y0: number, z: number, cell = 1) {
  const n = rows.length;
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++)
      if (row[i] !== '.' && row[i] !== ' ')
        k.face(m, cell, cell * k.R, x0 + i * cell + cell / 2, y0 + (n - 1 - j) * cell * k.R, z);
  });
}
