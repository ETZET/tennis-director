// 门诊 · 器材库的货架（CLINIC-SPACE，"药房"的架子；北墙一排三架，朝南）：钢架（四根立柱、四层搁板）+ 背后一块灰蓝的背板，
// 顶上一块会所蓝的号牌（奶白的 A / B / C，3 × 5 格、每格半纹素），每层搁板左头一张白签（深色的 1 / 2 / 3）。
// 三层放的东西照 map-lobby.ts 的 SHELF 表（1 = 上层、2 = 中层、3 = 下层）：
//   v0 = A：1 线（一卷卷，朝镜头的圆盘）2 避震器（一排彩色小盒）3 手胶（一筒筒，带彩色盖）
//   v1 = B：1 护肘（深色的软套）2 肌贴（粉 / 蓝 / 肤色 / 黑的小卷，两摞）3 护腕 · 绷带（白 / 肤色的卷）
//   v2 = C：1 冰袋（浅蓝的扁袋，斜靠着）2 电解质（橙 / 绿 / 蓝的瓶子 + 两只粉罐）3 毛巾（白 / 青叠成的三摞）
// 1.8 × 2.2 × 0.5 米（20 × 24.5 × 5.5 设计纹素，搁板在 1 / 6 / 11 / 16 行）。三角形 ≈ 600–800。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels, ROUND, TOP } from './clinic-kit';

type Ramp = [number, number, number];
const LETTER = [
  ['.#.', '#.#', '###', '#.#', '#.#'],
  ['##.', '#.#', '##.', '#.#', '##.'],
  ['.##', '#..', '#..', '#..', '.##'],
];
const NUM = [
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['##.', '..#', '.#.', '#..', '###'],
  ['##.', '..#', '.#.', '..#', '##.'],
];
const C = {
  lime: [0xd8f050, 0xa8c43a, 0x4e6a50] as Ramp,
  white: [0xf6f0e4, 0xd0cadc, 0x7a78a0] as Ramp,
  coral: [0xf07060, 0xc04a52, 0x642a58] as Ramp,
  black: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  blue: [0x6aa8f0, 0x3a78c8, 0x2a3c80] as Ramp,
  yellow: [0xffd860, 0xe0a840, 0x7a5a50] as Ramp,
  purple: [0xb488e0, 0x8460b8, 0x40306e] as Ramp,
  orange: [0xffa060, 0xe07448, 0x744054] as Ramp,
  teal: [0x6ad4c4, 0x34a0a4, 0x245a72] as Ramp,
  pink: [0xffa0c0, 0xe070a0, 0x704470] as Ramp,
  skin: [0xf6c8a0, 0xd8a080, 0x7a5a70] as Ramp,
  ice: [0xb4ecff, 0x7cc4f0, 0x3a6aa8] as Ramp,
  green: [0x8ce070, 0x58b058, 0x2e6a5a] as Ramp,
};

export function build(ctx: AssetCtx): THREE.Object3D {
  const v = ((ctx.variant % 3) + 3) % 3;
  const k = kit(ctx);
  const R = k.R;
  const steel = k.m('metal', [0xd8dcec, 0xa0a6c2, 0x50548a], { ...FACE, edge: 0.45 });
  const plank = k.m('metal', [0xe4e8f4, 0xb4b8d0, 0x5a5e90], TOP);
  const backM = k.m('ironwork', [0x8a92bc, 0x6c74a2, 0x3c4272], { ...FACE, edge: 0.2 });
  const sign = k.m('clothBlue', [0x5a96e8, 0x3a6cc8, 0x283a80], { ...FACE, lightUp: 0.8 });
  const ink = k.m('clothWhite', [0xfff8ea, 0xf0e6d6, 0xb0aac8], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const tag = k.m('clothWhite', [0xfff8ea, 0xece4dc, 0x9a96b4], { ...FACE, lightUp: 1 });
  const tagInk = k.m('ironwork', [0x3a3a6a, 0x30305a, 0x20203c], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const mat = (c: Ramp, o: object = ROUND) => k.m('clothTeal', c, o);
  const W = 20;
  const D = 5.5;
  // 立柱、背板、四层搁板（底 1 行、6 行、11 行、16 行）
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) k.box(steel, 1, 17 * R, 1, sx * (W / 2 - 0.5), 0, sz * (D / 2 - 0.5));
  k.box(backM, W - 2, 16 * R, 0.5, 0, R, -D / 2 + 0.4);
  const levels = [11, 6, 1]; // 1 = 上层、2 = 中层、3 = 下层（底面的行）
  for (const r of [...levels, 16]) k.box(plank, W - 1, 0.6, D - 0.4, 0, r * R - 0.6, 0);
  // 顶上的号牌（立在顶板上，朝镜头）
  k.box(sign, 4, 3.6 * R, 0.6, 0, 16 * R, 0.6);
  pixels(k, ink, LETTER[v], -0.75, 16 * R + 0.55 * R, 0.95, 0.5);
  // 每层左头（立柱边）一张白签 + 号，货从签的右边开始摆
  levels.forEach((r, i) => {
    k.box(tag, 2.2, 1.9 * R, 0.3, -W / 2 + 2.1, r * R + 0.8 * R, D / 2 - 0.4);
    pixels(k, tagInk, NUM[i], -W / 2 + 2.1 - 0.45, r * R + 1.0 * R, D / 2 - 0.22, 0.3);
  });
  const fz = 0.6; // 货往前站一点（前沿留 1 纹素）
  /** 一层上的东西（y = 这层搁板面） */
  const fill = (lv: number, y: number) => {
    const x0 = -W / 2 + 3.4;
    if (v === 0 && lv === 0)
      // 线：一排五卷朝镜头的圆盘（半径 1.6）
      [C.lime, C.white, C.coral, C.black, C.blue].forEach((c, i) => {
        k.disc(mat(c), 1.55, 1.6, x0 + 1.6 + i * 3.3, y + 1.6, fz, 10);
        k.disc(mat(C.black), 0.55, 0.3, x0 + 1.6 + i * 3.3, y + 1.6, fz + 0.9, 6);
      });
    if (v === 0 && lv === 1)
      // 避震器：一排小盒（2 × 1.5 行 × 3），每盒一个颜色，盒面一道白
      [C.yellow, C.coral, C.blue, C.lime, C.purple, C.orange].forEach((c, i) => {
        k.box(mat(c, FACE), 2.1, 1.6 * R, 3, x0 + 1.2 + i * 2.7, y, fz);
        k.face(tag, 1.3, 0.5 * R, x0 + 1.2 + i * 2.7, y + 0.8 * R, fz + 1.52);
      });
    if (v === 0 && lv === 2)
      // 手胶：五筒（半径 1.1、高 3 行），彩色盖
      [C.black, C.blue, C.pink, C.coral].forEach((c, i) => {
        k.cyl(mat(C.white), 1.1, 3 * R, x0 + 1.6 + i * 4.2, y, fz, 8);
        k.cyl(mat(c), 1.15, 0.6, x0 + 1.6 + i * 4.2, y + 3 * R, fz, 8);
      });
    if (v === 1 && lv === 0)
      // 护肘：四只深色的软套（横躺的圆筒，一圈浅色的边）
      [C.black, C.blue, C.black, C.purple].forEach((c, i) => {
        k.cylX(mat(c), 1.2, 3.2, x0 + 2 + i * 4.0, y + 1.2, fz, 8);
        k.cylX(mat(C.white), 1.25, 0.4, x0 + 2 + i * 4.0 - 1.4, y + 1.2, fz, 8);
      });
    if (v === 1 && lv === 1)
      // 肌贴：两摞小卷（朝镜头的圆盘，半径 1），每摞三卷
      [C.pink, C.blue, C.skin, C.black, C.teal, C.pink].forEach((c, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        k.disc(mat(c), 1.0, 1.2, x0 + 2 + col * 2.4 + row * 8, y + 1.0, fz, 8);
        k.disc(mat(c), 1.0, 1.2, x0 + 2 + col * 2.4 + row * 8, y + 3.0, fz, 8);
      });
    if (v === 1 && lv === 2)
      // 护腕 · 绷带：白 / 肤色的卷（横躺），一层三个、上面再两个
      for (let i = 0; i < 5; i++) {
        const top = i >= 3;
        k.cylX(
          mat(i % 2 ? C.skin : C.white),
          1.0,
          2.6,
          x0 + 2.4 + (top ? (i - 3) * 3 + 1.5 : i * 3),
          y + 1 + (top ? 2 : 0),
          fz,
          8,
        );
      }
    if (v === 2 && lv === 0)
      // 冰袋：五只浅蓝的扁袋斜靠着背板
      for (let i = 0; i < 5; i++)
        k.box(mat(C.ice, FACE), 2.6, 3 * R, 0.8, x0 + 1.6 + i * 3.1, y, fz - 0.6 + (i % 2) * 0.4);
    if (v === 2 && lv === 1) {
      // 电解质：三种颜色的瓶子 + 两只粉罐
      [C.orange, C.orange, C.green, C.blue, C.blue].forEach((c, i) => {
        k.cyl(mat(c), 0.8, 2.6 * R, x0 + 1.2 + i * 1.9, y, fz, 8);
        k.cyl(mat(C.white), 0.45, 0.6, x0 + 1.2 + i * 1.9, y + 2.6 * R, fz, 6);
      });
      for (let i = 0; i < 2; i++) {
        k.cyl(mat(C.white), 1.4, 2.4 * R, x0 + 11.2 + i * 3.1, y, fz, 10);
        k.cyl(mat(i ? C.green : C.orange), 1.45, 0.6, x0 + 11.2 + i * 3.1, y + 2.4 * R, fz, 10);
      }
    }
    if (v === 2 && lv === 2)
      // 毛巾：三摞（白、青、白），每摞三条（每条 1 行厚）
      [C.white, C.teal, C.white].forEach((c, i) => {
        for (let j = 0; j < 3; j++)
          k.box(mat(j === 1 ? C.white : c, FACE), 4.4, R, 3.6, x0 + 2.6 + i * 5.3, y + j * R, fz);
      });
  };
  for (const [lv, r] of levels.entries()) fill(lv, r * R);
  return k.done('clinic-shelf');
}
