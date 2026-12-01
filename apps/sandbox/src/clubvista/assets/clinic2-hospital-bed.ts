// 门诊 · 恢复室（二楼）的病床：钢框床身架在四根短腿 + 四只深色小轮上，床头（−z）一块高的灰蓝床头板、床尾一块矮的，
// 床上一张白床垫、头那头一只白枕头，一床浅蓝被子从枕头下面盖到床尾、两侧和床尾垂下一截，被头往回折一道白的被单；
// 两侧上半截各一道钢护栏（一根横杆 + 两根立杆）。床头东侧立着一根输液架：十字小脚 + 细杆（1 纹素见方）+ 顶上的挂钩横杆，
// 挂一袋浅青的液袋（亮一条高光、一块白标签），下面一节滴壶和垂下来的输液管。
// 床 1.0 × 1.05 × 2.1 米（11 × 11.6 × 23.4 设计纹素）；连东边的输液架整件 1.53 × 1.85 × 2.11 米（原点 = 床的底面中心，输液架在 x +0.8）。
// 变体：无。钩子：无。三角形 528。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const steel = k.m('metal', [0xb8bed4, 0x8a90ae, 0x4a4e7c], { ...FACE, edge: 0.45 });
  const pole = k.m('metal', [0xc8cee0, 0x9aa0bc, 0x4e5280], ROUND);
  const wheel = k.m('ironwork', [0x4a4a70, 0x34345a, 0x20203a], ROUND);
  const board = k.m('clothBlue', [0x8a96c0, 0x646ea0, 0x363a68], { ...FACE, edge: 0.45 });
  const boardHi = k.m('clothBlue', [0xa8b2d8, 0x7c86b4, 0x444a78], { ...FACE, edge: 0.2 });
  const sheet = k.m('clothWhite', [0xf4f0ec, 0xd4d0de, 0x7e7ca2], { ...TOP, edge: 0.4, convex: 0.3 });
  const pillow = k.m('clothWhite', [0xfaf6f0, 0xdcd8e6, 0x8886ac], { ...ROUND, convex: 0.4 });
  // 浅蓝被子：主面中间调（L ≈ 163 / 130 / 70），比地面暗一档
  const quilt = k.m('clothBlue', [0x76aaee, 0x5284d8, 0x324696], { ...TOP, edge: 0.35 });
  const quiltV = k.m('clothBlue', [0x74a8ec, 0x4e7cd0, 0x2e408c], { ...FACE, edge: 0.3 });
  const bag = k.m('water', [0xc4f0f0, 0x96dce4, 0x5a94b4], { ...FACE, edge: 0.35 });
  const bagHi = k.m('clothWhite', [0xffffff, 0xeef8fa, 0xa0c4d8], { ...FACE, edge: 0, convex: 0 });

  // 腿 + 轮（四角，往里收 1 纹素）
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.box(steel, 1, 2.4, 1, sx * 4, 1.2, sz * 9.6);
      k.cylX(wheel, 0.7, 0.9, sx * 4, 0.7, sz * 9.6, 8);
    }
  // 床身钢框
  k.box(steel, 10, 1, 21, 0, 3.6, 0);
  // 床头板（高，−z）：灰蓝的板 + 上沿一条亮的圆顶边；床尾板（矮，+z）
  k.box(board, 11, 7.8, 1, 0, 2.4, -11);
  k.box(boardHi, 11, R, 1.2, 0, 10.2, -11);
  k.box(board, 11, 2.6 * R, 1, 0, 2.4, 11.2);
  k.box(boardHi, 11, R, 1.2, 0, 2.4 + 2.6 * R, 11.2);
  // 床垫（白）+ 枕头
  k.box(sheet, 10, 1.6, 20.4, 0, 4.6, 0);
  k.box(pillow, 7, 1.6, 3.4, 0, 6.2, -8.2);
  // 被子：顶上一块（被头在 z = −5.6）+ 两侧、床尾垂下来 2 行；被头往回折一道白的被单（1.4 宽）
  const yq = 6.2;
  k.box(quilt, 10.6, 0.6, 15.4, 0, yq, 2.9);
  for (const sx of [-1, 1]) k.box(quiltV, 0.4, 2 * R, 15.4, sx * 5.3, yq + 0.6 - 2 * R, 2.9);
  k.box(quiltV, 10.6, 2 * R, 0.4, 0, yq + 0.6 - 2 * R, 10.6);
  k.box(sheet, 10.6, 0.4, 1.6, 0, yq + 0.6, -3.8);
  // 护栏：两侧上半截（z −8 … −1），一根横杆 + 两根立杆
  for (const sx of [-1, 1]) {
    const x = sx * 5.6;
    k.box(steel, 1, 1, 7.6, x, 8, -4.6);
    for (const z of [-8, -1.2]) k.box(steel, 1, 3.4, 1, x, 4.6, z);
  }
  // 输液架：床头东侧（x 8.8，z −8.4，和床头板在屏幕上分开）
  const ix = 8.8;
  const iz = -8.4;
  k.box(wheel, 4, 0.6, 1, ix, 0.4, iz);
  k.box(wheel, 1, 0.6, 4, ix, 0.4, iz);
  k.cyl(pole, 0.55, 19.4, ix, 1, iz, 6);
  k.box(pole, 4, 0.6, 0.8, ix, 20, iz);
  for (const x of [-1.6, 1.6]) k.box(pole, 1, 1, 1, ix + x, 19.2, iz);
  // 液袋（挂在西边的钩上，朝镜头）：浅青袋身 + 一条亮的高光 + 白标签 + 下面滴壶 + 输液管
  const bx = ix - 1.6;
  k.box(bag, 2.6, 3 * R, 1, bx, 19.2 - 3 * R, iz + 0.2);
  k.face(bagHi, 1, 2 * R, bx - 0.6, 19.2 - 2.6 * R, iz + 0.72);
  k.face(bagHi, 1.2, R, bx + 0.4, 19.2 - 2 * R, iz + 0.72);
  k.box(bag, 0.8, 1.6, 0.8, bx, 19.2 - 3 * R - 1.6, iz + 0.2);
  k.box(bag, 1, 6, 1, bx, 19.2 - 3 * R - 7.6, iz + 0.2);
  k.box(bag, 1, 1, 3.2, bx, 19.2 - 3 * R - 7.6, iz + 1.8);
  return k.done('clinic2-hospital-bed');
}
