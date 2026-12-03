// 器材库的货架正面（专门的一幕"货架"用，ART-STAGE；STAGES-2 2026-12-01 换货）：世界里那三架（clinic-shelf，A / B / C）的近景版，同样的尺寸、层高。
// 第 1 轮评判：架子上还印着旧的九样货（线、避震器、手胶筒……），新的十样（clubgame/clinic/props.ts 的 itemMesh，一幕 stages.ts 摆上去）叠在前面。
// 现在架子本身不印货：每层中间一块白色展示台（新的那样东西由一幕摆在台上，正好落在台面），两头各一摞封着的纸箱（库存，不露是什么），
// 左头层号签。东西是什么、几样全看一幕摆上去的（纯层 SHELF 表定），架子不再自己画。
// 钢架：四根带孔的立柱、搁板前沿一道亮边（能点的层一眼看得出）、背后洞洞板；顶上 A / B / C 号牌、搁过的纸箱。
// 1.8 × 2.2 × 0.5 米（层底 0.127 / 0.764 / 1.40，层高 0.636，同 clinic-shelf）。变体 v0 / v1 / v2 = A / B / C。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, DIGIT, FACE, type Ramp, sk, TOP } from './stage-kit';

const T = 0.09;
const R = T * Math.SQRT2;
/** 三层的底（1 上、2 中、3 下） */
export const SHELF_LEVELS = [11 * R, 6 * R, 1 * R];
const W = 1.8;
const D = 0.5;
export function build(ctx: AssetCtx): THREE.Object3D {
  const v = ((ctx.variant % 3) + 3) % 3;
  const k = sk(ctx);
  const steel = k.m('metal', [0xd8dcec, 0xa0a6c2, 0x50548a], { ...FACE, edge: 0.45 });
  const plank = k.m('metal', [0xe4e8f4, 0xb4b8d0, 0x5a5e90], TOP);
  const lip = k.m('metal', [0xfff8ea, 0xd8dcec, 0x7a7ea8], { ...FACE, lightUp: 1 });
  const hole = k.m('ironwork', [0x5a5e8a, 0x44486e, 0x2a2c4a], { ...FACE, edge: 0 });
  // 背板：会所蓝的洞洞板（世界里那架背后是一块灰蓝，近景里提一点彩度，整屏才不是一片灰）
  const backM = k.m('ironwork', [0x86a0e0, 0x6a84c8, 0x3c4a8a], { ...FACE, lightUp: 0.8, edge: 0.2 });
  const tag = k.m('clothWhite', COL.paper, { ...FACE, lightUp: 1 });
  const ink = k.m('ironwork', COL.ink, { ...FACE, lightUp: 1, bands: [-2, -1.5], edge: 0 });
  const H = 16 * R + 0.05;
  // 立柱（带一列孔）
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * (W / 2 - 0.045);
      const z = sz * (D / 2 - 0.045);
      k.box(steel, 0.08, H, 0.08, x, 0, z);
      if (sz > 0) for (let i = 0; i < 26; i++) k.box(hole, 0.025, 0.025, 0.004, x, 0.1 + i * 0.075, z + 0.041);
    }
  // 背板（洞洞板：一格格小孔）
  k.box(backM, W - 0.1, H - R, 0.02, 0, R, -D / 2 + 0.04);
  for (let iy = 0; iy < 17; iy++)
    for (let ix = 0; ix < 14; ix++)
      if ((ix + iy) % 2 === 0 && iy % 5 !== 4)
        k.box(hole, 0.018, 0.018, 0.004, -0.78 + ix * 0.12, R + 0.1 + iy * 0.115, -D / 2 + 0.052);
  // 搁板：板面 + 前沿一道亮边（一层层能点）
  for (const y of [...SHELF_LEVELS, 16 * R]) {
    k.box(plank, W - 0.06, 0.035, D - 0.04, 0, y - 0.035, 0);
    k.box(lip, W - 0.1, 0.045, 0.012, 0, y - 0.05, D / 2 - 0.01);
  }
  // 号牌：会所蓝底、奶白的字（立在顶板上）
  const sign = k.m('clothBlue', [0x5a96e8, 0x3a6cc8, 0x283a80], { ...FACE, lightUp: 0.8 });
  const signInk = k.m('clothWhite', [0xfff8ea, 0xf0e6d6, 0xb0aac8], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  k.box(sign, 0.34, 0.42, 0.04, 0, 16 * R + 0.01, 0.06);
  k.box(k.m('clothWhite', COL.paper, FACE), 0.3, 0.02, 0.045, 0, 16 * R + 0.36, 0.06);
  k.glyph(signInk, DIGIT['ABC'[v]], -0.075, 16 * R + 0.08, 0.085, 0.05);
  // 顶上搁过的两只纸箱（一只开着口）
  const card = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE);
  const tape = k.m('clothWhite', [0xf0d8a8, 0xd0b088, 0x8a7480], FACE);
  k.box(card, 0.42, 0.28, 0.36, -0.58, 16 * R, -0.02);
  k.box(tape, 0.424, 0.04, 0.364, -0.58, 16 * R + 0.24, -0.02);
  k.box(card, 0.36, 0.22, 0.34, 0.6, 16 * R, 0.0);
  k.geo(card, new THREE.BoxGeometry(0.36, 0.01, 0.16).rotateX(-0.9).translate(0.6, 16 * R + 0.27, 0.2));
  // 层号签（每层左头，白签深色的号）
  SHELF_LEVELS.forEach((y, i) => {
    k.box(tag, 0.16, 0.2, 0.012, -W / 2 + 0.17, y + 0.08, D / 2 - 0.02);
    k.glyph(ink, DIGIT[String(i + 1)], -W / 2 + 0.17 - 0.045, y + 0.115, D / 2 - 0.005, 0.03);
  });
  // 每层：中间一块白色展示台（一幕把那样东西摆在 x 0.05、台面上）+ 两头各一摞封着的纸箱（库存）
  const riser = k.m('clothWhite', COL.paper, { ...FACE, edge: 0.35 });
  const riserTop = k.m('clothWhite', [0xfffaf0, 0xf0e8dc, 0xa8a4c0], TOP);
  const box: Ramp = [0xe8b880, 0xc08a60, 0x6a4a58];
  const boxM = k.m('wood', box, FACE);
  const boxTape = k.m('clothWhite', [0xf0d8a8, 0xd0b088, 0x8a7480], FACE);
  const boxLabel = k.m('clothWhite', COL.paper, { ...FACE, lightUp: 1 });
  for (const y of SHELF_LEVELS) {
    k.box(riser, 0.4, 0.045, 0.3, 0.05, y, 0.08);
    k.box(riserTop, 0.42, 0.008, 0.32, 0.05, y + 0.045, 0.08);
    // 左头（层号签右边）一摞两只、右头一只大的；纸箱上一道胶带、一张白签
    for (const [x, w, h, dy] of [
      [-0.5, 0.26, 0.2, 0],
      [-0.5, 0.22, 0.16, 0.2],
      [0.62, 0.3, 0.3, 0],
    ] as const) {
      k.box(boxM, w, h, 0.3, x, y + dy, -0.02);
      k.box(boxTape, w + 0.004, 0.03, 0.304, x, y + dy + h - 0.05, -0.02);
      k.box(boxLabel, w * 0.4, h * 0.3, 0.004, x - w * 0.15, y + dy + h * 0.2, 0.13);
    }
  }
  void v;
  return k.done('stage-shelf');
}
