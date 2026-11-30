// 专门的一幕（host.stage）的近景资产共用的小工具（ART-STAGE；这个文件没有 build，资产表不收它）。
// 和 clinic-kit 同一套合并几何、同一套材质（同 key + 同参数 ctx 复用），只是单位换成米：一幕的镜头近（一屏短边 1.2～3 米），
// 一个渲染纹素 ≈ 0.6～1.5 厘米，近景的东西按 1～3 厘米的细节画（按钮、刻度、价签、钉子、绳），远处的墙、地用材质元素。
// 坐标：x 朝右、y 朝上（box / cyl 的 y 是底面）、z 朝镜头。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import type { Pal } from '../palette';
import { kit } from './clinic-kit';

export type Ramp = [number, number, number];
type Opts = Parameters<AssetCtx['mat']>[1];

/** 朝镜头的竖面（柜子正面、机器外壳）：光往上偏、低档位，不接投影 */
export const FACE = { lightUp: 0.55, bands: [-0.45, 0.35] as [number, number], noShadowReceive: true, edge: 0.4 };
/** 圆的东西 */
export const ROUND = { lightUp: 0.55, bands: [-0.45, -0.1] as [number, number], noShadowReceive: true, convex: 0.3 };
/** 平的台面（接投影） */
export const TOP = { edge: 0.25, convex: 0.1 };
/** 背后的墙：接投影（前面东西的影子落在墙上 = 景深），朝镜头但留在中 / 暗档 */
export const WALL = { lightUp: 0.2, bands: [1.5, 2] as [number, number], edge: 0.15, convex: 0 };
/** 不投影（顶上的管子、吊灯：投影落在墙上是一大片斜的黑块） */
export function noCast(o: THREE.Object3D) {
  o.traverse((m) => {
    m.castShadow = false;
  });
  return o;
}
/** 发光的屏、灯：永远亮档 */
export const GLOW = { lightUp: 1, bands: [-2, -1.5] as [number, number], edge: 0, convex: 0, noShadowReceive: true };

export interface StageKit {
  T: number;
  m(key: keyof Pal, ramp: Ramp, extra?: Opts): THREE.Material;
  /** 调色板原样的材质（带 tones：会所的地板、墙），extra 里给 elem */
  pal(key: keyof Pal, extra?: Opts): THREE.Material;
  glow(key: keyof Pal, c: number): THREE.Material;
  /** 方块 w × h × d 米，底面中心 (x, y, z) */
  box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number): void;
  /** 竖圆柱：半径 r、高 h，底面中心 */
  cyl(m: THREE.Material, r: number, h: number, x: number, y: number, z: number, seg?: number): void;
  /** 横圆柱（轴沿 x）：中心 */
  cylX(m: THREE.Material, r: number, len: number, x: number, y: number, z: number, seg?: number): void;
  /** 朝镜头的圆片（轴沿 z）：中心，厚 th */
  disc(m: THREE.Material, r: number, th: number, x: number, y: number, z: number, seg?: number): void;
  /** 朝镜头的平片：w × h，底边中心 (x, y, z) */
  face(m: THREE.Material, w: number, h: number, x: number, y: number, z: number): void;
  /** 朝上的平片：w × d，中心 */
  flat(m: THREE.Material, w: number, d: number, x: number, y: number, z: number): void;
  /** 任意几何（米，已经摆好） */
  geo(m: THREE.Material, g: THREE.BufferGeometry): void;
  /**
   * 朝镜头的小图形 / 数字：rows 里 '#' = 一格，cell 米一格，左下角 (x0, y0)，贴在 z。
   * 用来画价签上的数、层号、号牌（不写字，只有数和图形）
   */
  glyph(m: THREE.Material, rows: readonly string[], x0: number, y0: number, z: number, cell: number): void;
  done(name: string): THREE.Group;
}

export function sk(ctx: AssetCtx): StageKit {
  const k = kit(ctx);
  const T = k.T;
  const u = (v: number) => v / T;
  const api: StageKit = {
    T,
    m: (key, ramp, extra) => k.m(key, ramp, extra),
    pal: (key, extra) => ctx.mat(key, extra),
    glow: (key, c) => k.glow(key, c),
    box: (m, w, h, d, x, y, z) => k.box(m, u(w), u(h), u(d), u(x), u(y), u(z)),
    cyl: (m, r, h, x, y, z, seg = 10) => k.cyl(m, u(r), u(h), u(x), u(y), u(z), seg),
    cylX: (m, r, len, x, y, z, seg = 10) => k.cylX(m, u(r), u(len), u(x), u(y), u(z), seg),
    disc: (m, r, th, x, y, z, seg = 12) => k.disc(m, u(r), u(th), u(x), u(y), u(z), seg),
    face: (m, w, h, x, y, z) => k.face(m, u(w), u(h), u(x), u(y), u(z)),
    flat: (m, w, d, x, y, z) => k.flat(m, u(w), u(d), u(x), u(y), u(z)),
    geo: (m, g) => k.geo(m, g.scale(1 / T, 1 / T, 1 / T)),
    glyph(m, rows, x0, y0, z, cell) {
      const n = rows.length;
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] === '#') api.box(m, cell, cell, cell * 0.4, x0 + (i + 0.5) * cell, y0 + (n - 1 - j) * cell, z);
      });
    },
    done: (name) => k.done(name),
  };
  return api;
}

/** 3 × 5 的数字（价签、层号、寄存牌的号） */
export const DIGIT: Record<string, readonly string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '##.'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  $: ['.##', '##.', '.#.', '.##', '##.'],
};

/** 一串数字的格子行（字间空一格） */
export function digits(s: string): string[] {
  const rows = ['', '', '', '', ''];
  [...s].forEach((ch, i) => {
    const g = DIGIT[ch] ?? ['...', '...', '...', '...', '...'];
    for (let r = 0; r < 5; r++) rows[r] += (i ? '.' : '') + g[r];
  });
  return rows;
}

/** 常用的颜色（三档：亮、中、暗；暗档冷色相） */
export const COL = {
  cream: [0xfff4dc, 0xe0d4c0, 0x8a849e] as Ramp,
  paper: [0xfff8ea, 0xece4dc, 0x9a96b4] as Ramp,
  ink: [0x3a3a6a, 0x30305a, 0x20203c] as Ramp,
  steel: [0xd8dcec, 0xa0a6c2, 0x50548a] as Ramp,
  chrome: [0xeef2fa, 0xb8c0d8, 0x5a6090] as Ramp,
  dark: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  black: [0x44445e, 0x30304a, 0x1c1c30] as Ramp,
  brass: [0xffe08a, 0xd8a24e, 0x6e4a5a] as Ramp,
  red: [0xff6a5a, 0xd8404e, 0x7a2a50] as Ramp,
  coral: [0xf07060, 0xc04a52, 0x642a58] as Ramp,
  lime: [0xd8f050, 0xa8c43a, 0x4e6a50] as Ramp,
  yellow: [0xffd860, 0xe0a840, 0x7a5a50] as Ramp,
  blue: [0x6aa8f0, 0x3a78c8, 0x2a3c80] as Ramp,
  club: [0x36a2e9, 0x2f7ec8, 0x2d4991] as Ramp,
  navy: [0x4a5a9a, 0x37427e, 0x22284e] as Ramp,
  teal: [0x6ad4c4, 0x34a0a4, 0x245a72] as Ramp,
  green: [0x8ce070, 0x58b058, 0x2e6a5a] as Ramp,
  orange: [0xffa060, 0xe07448, 0x744054] as Ramp,
  pink: [0xffa0c0, 0xe070a0, 0x704470] as Ramp,
  purple: [0xb488e0, 0x8460b8, 0x40306e] as Ramp,
  skin: [0xf6c8a0, 0xd8a080, 0x7a5a70] as Ramp,
  ice: [0xb4ecff, 0x7cc4f0, 0x3a6aa8] as Ramp,
  white: [0xf6f0e4, 0xd0cadc, 0x7a78a0] as Ramp,
  wood: [0xe8b880, 0xc08a60, 0x6a4a58] as Ramp,
  teak: [0xd89a60, 0xa86a48, 0x5a3e66] as Ramp,
  honey: [0xe8a868, 0xb87452, 0x5e426e] as Ramp,
  cork: [0xe8b880, 0xc89a68, 0x6e5468] as Ramp,
  rubber: [0x5a5e8a, 0x44486e, 0x2a2c4a] as Ramp,
  water: [0xc8f4ff, 0x8cd4f0, 0x4a8ac0] as Ramp,
};
