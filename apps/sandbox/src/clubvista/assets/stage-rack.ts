// 行李寄存架的近景（专门的一幕"寄存"用，ART-STAGE）：世界里那个（desk-luggage-rack：深色铁架两列三层、柚木隔板、黄铜号牌）的近景版——
// 深色方钢的架子（四根立柱、横撑、背后两道交叉的斜拉）、柚木隔板（一条条板）、每一格前沿一块黄铜号牌（压着 1–6），
// 顶上一块小木牌（一只箱子的图形）；一早放着两件（深蓝硬壳箱、绿旅行包），今天放进来的按顺序进空格（setStored）。
// 原点 = 脚印中心的地面，+z 朝镜头。1.5 × 1.8 × 0.5 米。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, DIGIT, FACE, type Ramp, ROUND, sk, TOP } from './stage-kit';

const BAG: Ramp[] = [
  [0x5a6a9a, 0x3e4a7a, 0x22284e],
  [0x7ac890, 0x4e9a6c, 0x2a5a52],
  [0xe8a070, 0xc07050, 0x643c50],
  [0xb08ad8, 0x8460b0, 0x463468],
  [0xd8c8a8, 0xb0a088, 0x6a6280],
  [0x70b8c8, 0x4a8aa0, 0x284a68],
];

/** 一件放在格子里的行李（硬壳箱 / 旅行包），原点 = 底面中心 */
function stowed(ctx: AssetCtx, big: boolean, c: Ramp) {
  const k = sk(ctx);
  const body = k.m('clothBlue', c, { ...FACE, convex: 0.3 });
  const rib = k.m('clothBlue', [c[1], c[2], c[2]], { ...FACE, edge: 0 });
  const iron = k.m('ironwork', COL.black, ROUND);
  if (big) {
    k.box(body, 0.5, 0.36, 0.3, 0, 0, 0);
    for (const y of [0.09, 0.18, 0.27]) k.box(rib, 0.5, 0.02, 0.004, 0, y, 0.151);
    k.box(iron, 0.16, 0.025, 0.03, 0, 0.36, 0);
    k.box(k.m('clothWhite', COL.paper, FACE), 0.05, 0.07, 0.006, 0.16, 0.2, 0.154);
  } else {
    k.cylX(body, 0.15, 0.5, 0, 0.15, 0, 14);
    for (const x of [-0.23, 0.23]) k.cylX(rib, 0.152, 0.03, x, 0.15, 0, 14);
    k.box(iron, 0.42, 0.012, 0.012, 0, 0.297, 0);
    k.box(iron, 0.22, 0.02, 0.14, 0, 0.34, 0);
  }
  return k.done(big ? 'stowed-big' : 'stowed-small');
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const iron = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], { ...FACE, convex: 0.3, noShadowReceive: false });
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], TOP);
  const teakF = k.m('wood', [0xe8a868, 0xb87452, 0x5e426e], FACE);
  const brass = k.m('brass', COL.brass, { ...FACE, convex: 0.3 });
  const ink = k.m('ironwork', [0x6e4a5a, 0x5a3a50, 0x3a2440], { ...FACE, edge: 0 });
  const W = 1.5;
  const D = 0.48;
  const H = 1.78;
  for (const x of [-W / 2 + 0.03, 0, W / 2 - 0.03])
    for (const sz of [-1, 1]) k.box(iron, 0.05, H, 0.05, x, 0, sz * (D / 2 - 0.025));
  // 背后两道交叉斜拉
  for (const s of [-1, 1])
    for (const cx of [-W / 4, W / 4])
      k.geo(iron, new THREE.BoxGeometry(0.02, 1.7, 0.02).rotateZ(s * 0.62).translate(cx, H / 2, -D / 2 + 0.02));
  const levels = [0.12, 0.7, 1.28];
  for (const y of [...levels, H - 0.03]) {
    for (let i = 0; i < 6; i++) k.box(teak, W - 0.08, 0.03, 0.07, 0, y, -D / 2 + 0.05 + i * 0.076);
    k.box(teakF, W - 0.06, 0.05, 0.02, 0, y - 0.02, D / 2 - 0.01);
    k.box(iron, W, 0.03, 0.03, 0, y - 0.03, D / 2 - 0.025);
  }
  // 号牌：每格前沿一块（1–6，左列 1 3 5、右列 2 4 6 从上往下）
  const slots: [number, number, number][] = [];
  levels
    .slice()
    .reverse()
    .forEach((y, r) => {
      for (let c = 0; c < 2; c++) {
        const x = (c ? 1 : -1) * (W / 4);
        const n = r * 2 + c + 1;
        k.box(brass, 0.08, 0.06, 0.008, x, y - 0.035, D / 2 + 0.006);
        k.glyph(ink, DIGIT[String(n)], x - 0.0165, y - 0.026, D / 2 + 0.011, 0.011);
        slots.push([x, y + 0.03, 0.0]);
      }
    });
  // 顶上一块小木牌（箱子的图形）
  k.box(teakF, 0.3, 0.16, 0.03, 0, H, 0.0);
  const cream = k.m('clothWhite', COL.paper, { ...FACE, edge: 0 });
  k.box(cream, 0.12, 0.07, 0.004, 0, H + 0.035, 0.017);
  k.box(cream, 0.05, 0.02, 0.004, 0, H + 0.11, 0.017);
  const root = k.done('stage-rack');
  // 一早就在的两件（右列最上、左列中间）+ 今天的（空格按顺序）
  const early: [number, boolean, Ramp][] = [
    [1, true, BAG[0]],
    [2, false, BAG[1]],
  ];
  for (const [i, big, c] of early) {
    const b = stowed(ctx, big, c);
    b.position.set(...slots[i]);
    root.add(b);
  }
  const free = slots.filter((_, i) => !early.some(([j]) => j === i));
  const today = free.map((p, i) => {
    const b = stowed(ctx, i % 2 === 0, BAG[2 + (i % 4)]);
    b.position.set(...p);
    b.visible = false;
    root.add(b);
    return b;
  });
  root.userData.slots = slots;
  root.userData.setStored = (n: number) => {
    for (const [i, b] of today.entries()) b.visible = i < n;
  };
  return root;
}
