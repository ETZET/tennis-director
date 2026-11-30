// 前台一班的专门的一幕的布景（ART-STAGE）：露天，到达图的凉棚下。和世界里那一块对得上：石板露台、凉棚（染色木柱、奶白帆布、
// 俱乐部蓝包边）、草坪、那一排站、远处的球场和山。
//   out：从柜台里往外看（全身像、柜台那一幕）——脚下石板露台，凉棚的一根柱子 + 棚沿框住画面上沿，露台沿下去一级台阶是草坪，
//        再远是球场：围网（深绿挡风布）、场地、网、对面的围网、一排烟树、两层远山、天
//   row：几个站那一排（站在草坪上，背后一道矮石墙 + 三角梅，远处一样的球场和山）
//   shade：凉棚底下（毛巾车）：头顶的棚沿、柱子，露台更深
// 远处的东西在正交镜头里"越远越高"（深度 × sin 俯角），所以球场、树、山都摆在十几二十米内，按画面里的高度定。
import * as THREE from 'three';
import { COL, FACE, noCast, sk, TOP } from '../clubvista/assets/stage-kit';
import type { AssetCtx } from '../clubvista/ctx';
import { EL } from '../clubvista/palette';
import type { SetDeps } from './sets';

export type FrontSet = 'out' | 'row' | 'shade';

const A = (d: SetDeps, id: string, v = 0, s = 1) => {
  const o = d.asset(id, v) ?? new THREE.Group();
  o.scale.setScalar(s);
  return o;
};

/** 天的颜色（一幕的背景色，前台几幕都用它） */
export const SKY = 0x8ccaf0;

export function frontSet(d: SetDeps, kind: FrontSet, pitch = 0.16): THREE.Group {
  const g = new THREE.Group();
  g.name = `set-front-${kind}`;
  const k = sk(d.ctx);
  const edge = kind === 'out' ? -1.25 : kind === 'shade' ? -1.9 : 0.6;
  // 石板露台（edge 往前）+ 草坪（edge 往后）
  k.box(k.pal('paving', { elem: { ...EL.flag, contrast: [0.3, 0.25, 0.15] } }), 14, 0.06, 14, 0, -0.06, edge + 7);
  k.box(k.pal('curb'), 14, 0.08, 0.14, 0, -0.06, edge - 0.02);
  // 几个站立在草坪上（row：草坪和露台一样高，站的脚底 = 0）
  // 草坪在近景里是一大块背景：草叶、草丛收一点（大块安静）
  const turf = k.pal('turf', { elem: { ...EL.turf, contrast: [0.55, 0.45, 0.3] } });
  const ly = kind === 'row' ? -0.06 : -0.14;
  k.box(turf, 14, 0.06, 4.1, 0, ly, edge - 2.07);
  k.box(turf, 30, 0.06, 8, 0, -0.16, edge - 4.2 - 11 - 4);
  // 远山（棕榈泉那排山：两层，远的偏蓝）+ 地平线一道浅的天：正交镜头里越远越高，按草坪远沿在画面上的高度摆，
  // 山脚藏在草坪后面（天是一幕的背景色 SKY）
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const zf = edge - 4.2 - 11 - 8;
  const vf = -0.14 * cp - zf * sp;
  const at = (z: number, v: number) => (v + z * sp) / cp;
  k.box(k.glow('glass', 0xc8e8f8), 60, 0.9 / cp, 0.1, 0, at(-27, vf + 0.2), -27);
  const ridge = (c: number, z: number, y0: number, pts: [number, number][]) => {
    const sh = new THREE.Shape([
      new THREE.Vector2(-20, y0 - 3),
      ...pts.map(([x, y]) => new THREE.Vector2(x, y0 + y)),
      new THREE.Vector2(20, y0 - 3),
    ]);
    k.geo(k.glow('glass', c), new THREE.ShapeGeometry(sh).translate(0, 0, z));
  };
  ridge(0xa8b0e0, -26, at(-26, vf - 0.1), [
    [-20, 0.4],
    [-11, 1.4],
    [-7, 0.6],
    [-3, 2.0],
    [1, 0.9],
    [5, 1.6],
    [9, 0.5],
    [20, 1.2],
  ]);
  ridge(0x8a8cc8, -24, at(-24, vf - 0.2), [
    [-20, 0.2],
    [-12, 0.6],
    [-8, 0.1],
    [-4, 0.9],
    [0, 0.2],
    [4, 0.7],
    [8, 0.0],
    [12, 0.6],
    [20, 0.2],
  ]);
  // 球场（远处）：近的围网（柱、横杆、深绿挡风布）、场地、白线、网，对面的围网
  const cz = edge - 4.2;
  const post = k.m('ironwork', [0x5a6a7a, 0x46566a, 0x2a344a], { ...FACE, noShadowReceive: false });
  const screen = k.m('clothTeal', [0x3e7a6a, 0x30625a, 0x1e3e44], { ...FACE, edge: 0.1, noShadowReceive: false });
  k.box(k.pal('courtOut'), 16, 0.02, 11, 0, -0.1, cz - 5.5);
  k.box(k.pal('courtIn'), 6.5, 0.025, 8.5, 0.6, -0.1, cz - 5.5);
  const line = k.m('clothWhite', COL.paper, { ...TOP, edge: 0 });
  for (const x of [-2.65, 3.85]) k.box(line, 0.07, 0.03, 8.5, x, -0.09, cz - 5.5);
  for (const z of [-1.25, -9.75]) k.box(line, 6.5, 0.03, 0.07, 0.6, -0.09, cz + z);
  k.box(line, 0.07, 0.03, 3.2, 0.6, -0.09, cz - 2.85);
  for (const fz of [cz, cz - 11]) {
    for (let x = -8; x <= 8; x += 2.4) k.box(post, 0.06, 2.6, 0.06, x, -0.12, fz);
    k.box(post, 16, 0.05, 0.05, 0, 2.45, fz);
    k.box(screen, 16, 1.25, 0.03, 0, -0.12, fz + 0.03);
  }
  // 露台沿：out 下去一级台阶；row / shade 草坪后面一道矮石墙
  if (kind === 'out') k.box(k.pal('stepStone'), 14, 0.06, 0.4, 0, -0.12, edge - 0.25);
  else {
    const stone = k.m('mesa', [0xd8b490, 0xb08a7a, 0x6a5a7e], {
      ...FACE,
      noShadowReceive: false,
      elem: { kind: 'stones', size: [10, 5], seam: 0.4, hi: 0.3, contrast: [0.4, 0.35, 0.2] },
    });
    k.box(stone, 14, 0.55, 0.4, 0, -0.1, edge - 1.7);
    k.box(k.m('mesa', [0xf0d0a8, 0xc8a088, 0x7a6a8a], TOP), 14, 0.06, 0.46, 0, 0.45, edge - 1.7);
  }
  // 冷的一块：凉棚底下的阴影池（out / shade：我们站在棚下，前景的露台在棚影里，后沿一排扇形 = 棚的垂边）；
  // row：前景露台上几块硬边的树影（镜头外的一棵树）。影子是低彩度的冷灰紫，主角留在亮处（受光暖、背光冷）
  const shade = k.m('clothWhite', [0x8a82a8, 0x8a82a8, 0x8a82a8], {
    lightUp: 1,
    bands: [-2, -1.5],
    edge: 0,
    convex: 0,
  });
  const pool = (pts: [number, number][]) => {
    const v = pts.map(([x, z]) => new THREE.Vector2(x, -z));
    if (THREE.ShapeUtils.isClockWise(v)) v.reverse();
    k.geo(shade, new THREE.ShapeGeometry(new THREE.Shape(v)).rotateX(-Math.PI / 2).translate(0, 0.004, 0));
  };
  if (kind === 'out' || kind === 'shade') {
    const z0 = kind === 'out' ? 0.55 : -0.7;
    const pts: [number, number][] = [
      [-7, 9],
      [7, 9],
    ];
    // 后沿：一个个半圆的扇（同棚沿的垂边，0.4 米一个）
    for (let i = 0; i < 35; i++) {
      const cx = 7 - 0.2 - i * 0.4;
      for (let j = 0; j <= 4; j++) {
        const a = (j / 4) * Math.PI;
        pts.push([cx + Math.cos(a) * 0.2, z0 - Math.sin(a) * 0.14]);
      }
    }
    pool(pts);
  } else {
    const blob = (cx: number, cz: number, r: number, seed: number) => {
      const pts: [number, number][] = [];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const rr = r * (0.75 + 0.3 * Math.abs(Math.sin(seed + i * 2.1)));
        pts.push([cx + Math.cos(a) * rr * 1.4, cz + Math.sin(a) * rr * 0.8]);
      }
      pool(pts);
    };
    // 镜头外左右两棵树：影子落在前景的两个角上，中间（主角站的地方）留亮
    blob(-1.05, 1.9, 0.42, 1);
    blob(-0.75, 2.9, 0.36, 2);
    blob(1.1, 2.3, 0.45, 3);
    // 俯角大的几幕（失物：前景一大片露台）再一团压在正前方
    if (pitch > 0.4) {
      blob(-0.6, 1.45, 0.4, 4);
      blob(0.62, 1.95, 0.48, 5);
    }
  }
  g.add(k.done('front-ground'));
  // 树：一排烟树在对面的围网后面（俯角大的几幕里它们被抬到画面中间、成了一大团暗影：不摆）
  for (const [x, dz, s] of pitch > 0.2 || kind === 'row'
    ? []
    : ([
        [-4.4, -11.8, 1.0],
        [-1.4, -12.4, 0.85],
        [2.4, -11.6, 1.1],
        [5.6, -12.2, 0.9],
      ] as const)) {
    const t = A(d, 'smoke-tree', 0, s);
    t.position.set(x, -0.12, cz + dz);
    g.add(t);
  }
  // 网（court-net 沿本地 z：转 90° 横过来，缩到这块场的宽）
  const net = d.asset('net', 0);
  if (net) {
    net.position.set(0.6, -0.08, cz - 5.5);
    net.rotation.y = Math.PI / 2;
    net.scale.setScalar(0.55);
    g.add(net);
  }
  // 凉棚（out / shade：一根柱子 + 头顶的棚沿）；row：石墙上两丛三角梅
  if (kind === 'out') g.add(canopyEdge(d.ctx, -1.3, -0.95));
  if (kind === 'shade') g.add(canopyEdge(d.ctx, 0.62, -0.75));
  // row：石墙根下两盆龙舌兰（同世界里露台边的那几盆）
  if (kind === 'row')
    for (const [x, s] of [
      [-1.35, 0.8],
      [1.45, 0.7],
    ] as const) {
      const pot = A(d, 'pot', 1, s);
      pot.position.set(x, 0, edge - 1.2);
      g.add(pot);
      const ag = A(d, 'agave', 0, s * 0.55);
      ag.position.set(x, 0.85 * s, edge - 1.2);
      g.add(ag);
    }
  return g;
}

/** 凉棚的一根柱子（染色木、柱脚一块垫石）+ 头顶的棚沿：横梁、奶白帆布、俱乐部蓝包边、一排扇形垂边（同 clubdesk 的 desk-canopy） */
function canopyEdge(ctx: AssetCtx, px: number, pz: number) {
  const k = sk(ctx);
  // 柱子在棚影里（世界里它是深靛的一根）：染色木的暗档
  const timber = k.m('timber', [0x6a5a7a, 0x524668, 0x3a3050], { ...FACE, lightUp: 0, bands: [0.3, 0.9] });
  k.box(timber, 0.3, 3.0, 0.3, px, 0, pz);
  k.box(k.m('ironwork', [0xc8c0d0, 0x9a92b0, 0x5a5480], FACE), 0.42, 0.12, 0.42, px, 0, pz);
  k.box(timber, 12, 0.24, 0.26, 0, 2.95, pz);
  const canvas = k.pal('canvas', { lightUp: 0.3, bands: [-0.45, 0.45] });
  const stripe = k.pal('canvasStripe', { lightUp: 0.3, bands: [-0.45, 0.45] });
  k.box(canvas, 12, 0.06, 4, 0, 3.19, pz - 1.6);
  k.box(stripe, 12, 0.1, 0.06, 0, 3.12, pz + 0.42);
  for (let i = 0; i < 30; i++)
    k.geo(
      canvas,
      new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10, 1, false, 0, Math.PI)
        .rotateX(Math.PI / 2)
        .rotateZ(Math.PI)
        .translate(-6 + i * 0.4, 3.12, pz + 0.46),
    );
  return noCast(k.done('canopy-edge'));
}
