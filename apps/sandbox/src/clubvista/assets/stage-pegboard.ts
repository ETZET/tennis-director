// 场地牌挂板的近景（专门的一幕"订场"用，ART-STAGE）：世界里那块（desk-pegboard：柚木腿、软木板、会所蓝檐板、五块场地牌）的近景版——
// 柚木框（四角一颗铜钉）、软木板（一小块一小块的软木纹）、檐板上一个白色的网球场小图；一排五个铜钩，每块牌用一截麻绳挂在钩上
// （牌：木牌、颜色条、号 / 儿童场的小人、铜孔）；牌下面钉着一张订场表（一格格、几格涂了颜色）、一张便签、一支拴着绳的铅笔，
// 几颗彩色图钉。牌拿走了钩子空着、绳还在。正面朝 +z。0.92 × 1.62 × 0.4 米（同 desk-pegboard）。
// userData.tags：{ id → 牌 }（一幕里点它们）；setTag(id, on)。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { TAG_COLOR, TAG_GLYPH, TAG_IDS } from './desk-pegboard';
import { COL, FACE, ROUND, sk } from './stage-kit';

/** 一块场地牌（挂孔在上 = 原点，往下垂）：木牌、上沿一道颜色条、大号的字（儿童场一个小人）、铜孔、挂绳 */
export function courtTag(ctx: AssetCtx, id: string): THREE.Group {
  const k = sk(ctx);
  const wood = k.m('wood', [0xfff0d8, 0xe8d4b8, 0x9a8aa0], { ...FACE, convex: 0.2 });
  const edge = k.m('wood', [0xe8c8a0, 0xc8a888, 0x7a6a86], FACE);
  const band = k.m('clothTeal', TAG_COLOR[id] ?? TAG_COLOR['1'], FACE);
  const ink = k.m('ironwork', [0x3a3a66, 0x2e2e58, 0x1c1c3a], { ...FACE, edge: 0 });
  k.box(edge, 0.16, 0.24, 0.018, 0, -0.3, 0);
  k.box(wood, 0.145, 0.225, 0.02, 0, -0.293, 0);
  k.box(band, 0.145, 0.04, 0.022, 0, -0.11, 0);
  k.disc(k.m('brass', COL.brass, ROUND), 0.012, 0.024, 0, -0.085, 0, 10);
  k.disc(ink, 0.005, 0.026, 0, -0.085, 0, 6);
  k.glyph(ink, TAG_GLYPH[id] ?? TAG_GLYPH['1'], -0.05, -0.27, 0.012, 0.025);
  const cord = k.m('wood', [0xe8c898, 0xc0a078, 0x6a5068], ROUND);
  k.geo(cord, new THREE.BoxGeometry(0.006, 0.09, 0.006).rotateZ(0.32).translate(-0.014, -0.04, 0.004));
  k.geo(cord, new THREE.BoxGeometry(0.006, 0.09, 0.006).rotateZ(-0.32).translate(0.014, -0.04, 0.004));
  const g = k.done(`tag-${id}`);
  g.name = `tag-${id}`;
  return g;
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], { ...FACE, convex: 0.3, noShadowReceive: false });
  const cork = k.m('wood', [0xe8b880, 0xc89a68, 0x6e5468], {
    ...FACE,
    edge: 0.15,
    noShadowReceive: false,
    elem: { kind: 'stones', size: [3, 3], seam: 0, hi: 0, contrast: [0.7, 0.3] },
  });
  const blue = k.m('clothBlue', [0x5a7ad8, 0x3a52a8, 0x22285e], FACE);
  const brass = k.m('brass', COL.brass, ROUND);
  const paper = k.m('clothWhite', COL.paper, { ...FACE, edge: 0.2 });
  const ink = k.m('ironwork', [0x5a5a80, 0x48486e, 0x2e2e4e], { ...FACE, edge: 0 });
  const W = 0.9;
  const yB = 0.53;
  const H = 0.94;
  // 两条腿 + 脚上一截横木
  for (const s of [-1, 1]) {
    k.box(teak, 0.07, yB + H + 0.05, 0.07, s * 0.4, 0, 0);
    k.box(teak, 0.07, 0.05, 0.4, s * 0.4, 0, 0);
  }
  // 框、软木、四角铜钉
  k.box(teak, W, H, 0.05, 0, yB, -0.02);
  k.box(cork, W - 0.1, H - 0.1, 0.03, 0, yB + 0.05, 0.015);
  for (const sx of [-1, 1])
    for (const sy of [0, 1]) k.disc(brass, 0.012, 0.01, sx * (W / 2 - 0.025), yB + 0.025 + sy * (H - 0.05), 0.01, 8);
  // 檐板：会所蓝，一个白色的网球场小图（外框 + 中线 + 网）
  k.box(blue, W + 0.04, 0.12, 0.1, 0, yB + H, 0);
  const white = k.m('clothWhite', COL.paper, { ...FACE, edge: 0 });
  k.box(white, 0.16, 0.008, 0.004, 0, yB + H + 0.025, 0.052);
  k.box(white, 0.16, 0.008, 0.004, 0, yB + H + 0.087, 0.052);
  k.box(white, 0.008, 0.07, 0.004, -0.076, yB + H + 0.025, 0.052);
  k.box(white, 0.008, 0.07, 0.004, 0.076, yB + H + 0.025, 0.052);
  k.box(white, 0.008, 0.07, 0.004, 0, yB + H + 0.025, 0.052);
  // 五个铜钩（行 hookY）
  const hookY = yB + H - 0.12;
  const hx = (i: number) => -0.34 + i * 0.17;
  for (let i = 0; i < 5; i++) {
    k.disc(brass, 0.014, 0.012, hx(i), hookY + 0.01, 0.035, 8);
    k.box(brass, 0.008, 0.008, 0.05, hx(i), hookY, 0.055);
    k.box(brass, 0.008, 0.02, 0.008, hx(i), hookY, 0.08);
  }
  // 订场表（一格格：5 列 × 4 行，几格涂了颜色）+ 两颗图钉
  const sx0 = -0.2;
  const sy0 = yB + 0.12;
  k.box(paper, 0.4, 0.3, 0.006, sx0, sy0, 0.035);
  const cell = [COL.coral, COL.green, COL.yellow, COL.blue];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++) {
      const on = (r * 3 + c * 7) % 5 === 0;
      const m = on ? k.m('clothTeal', cell[(r + c) % 4], { ...FACE, edge: 0 }) : ink;
      k.box(m, on ? 0.05 : 0.05, on ? 0.035 : 0.004, 0.003, sx0 - 0.13 + c * 0.065, sy0 + 0.04 + r * 0.055, 0.039);
    }
  k.box(ink, 0.3, 0.006, 0.003, sx0, sy0 + 0.265, 0.039);
  const pins = [COL.red, COL.blue, COL.yellow, COL.green];
  [
    [sx0 - 0.17, sy0 + 0.28],
    [sx0 + 0.17, sy0 + 0.28],
    [0.24, yB + 0.4],
    [0.3, yB + 0.2],
  ].forEach(([x, y], i) => {
    k.cyl(k.m('clothRed', pins[i], ROUND), 0.012, 0.025, x, y, 0.03, 8);
  });
  // 一张黄便签（三道墨线）+ 一支拴着绳的铅笔
  k.box(k.m('clothWhite', [0xfff0a8, 0xf0d880, 0x9a8a80], FACE), 0.14, 0.14, 0.006, 0.26, yB + 0.27, 0.035);
  for (let i = 0; i < 3; i++) k.box(ink, i === 2 ? 0.06 : 0.1, 0.006, 0.003, 0.25, yB + 0.37 - i * 0.03, 0.039);
  k.geo(
    k.m('clothTeal', COL.yellow, ROUND),
    new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6).rotateZ(0.2).translate(0.36, yB + 0.12, 0.05),
  );
  k.geo(
    k.m('wood', [0xe8c898, 0xc0a078, 0x6a5068], ROUND),
    new THREE.BoxGeometry(0.004, 0.2, 0.004).rotateZ(-0.1).translate(0.33, yB + 0.27, 0.045),
  );
  const root = k.done('stage-pegboard');
  const tags: Record<string, THREE.Object3D> = {};
  TAG_IDS.forEach((id, i) => {
    const t = courtTag(ctx, id);
    t.position.set(hx(i), hookY + 0.02, 0.08);
    root.add(t);
    tags[id] = t;
  });
  root.userData.tags = tags;
  root.userData.setTag = (id: string, on: boolean) => {
    const t = tags[id];
    if (t) t.visible = on;
  };
  return root;
}
