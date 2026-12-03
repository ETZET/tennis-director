// 门诊 · 安静室的吸音墙（贴北墙）：一块深色木框的背板上 8 列 × 4 行吸音棉方块，凹凸交错（棋盘格）——
// 凸的是灰紫的棉块（往前凸 0.9 纹素，块上两道楔形的压槽，横竖一块一换），凹的是深青的底块；
// 下面两行的中间四列不贴棉，是一整块暗梅紫的拉扣软包（沙发靠在这里，留出一块安静的地方）。整件冷、暗、安静，没有鲜艳色。
// 方块屏幕上是方的：宽 3.6 纹素、高 3.6 × R 纹素（竖直面 1 屏幕行 = R 纹素）。
// 2.72 × 2.0 × 0.15 米（30.2 × 22.3 × 1.7 设计纹素；棉块区 2.6 × 1.84 米）。原点 = 底面中心，背贴墙（−z）。
// 变体：无。钩子：无。三角形 ≈ 330。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  // 凸块：灰紫（主面 L ≈ 136 / 112 / 62）
  const foam = k.m('clothBlue', [0x8a84aa, 0x6e6892, 0x3c3862], { ...FACE, edge: 0.35, convex: 0.2 });
  const groove = k.m('clothBlue', [0x6a6490, 0x56507a, 0x2c284c], { ...FACE, edge: 0 });
  // 凹块：深青（L ≈ 112 / 92 / 54）
  const deep = k.m('clothTeal', [0x4e7a88, 0x3e6474, 0x223a52], { ...FACE, edge: 0.2 });
  // 软包：暗梅紫
  const pad = k.m('clothRed', [0x6e5c80, 0x5a4a6c, 0x302844], { ...FACE, edge: 0.3 });
  const padSeam = k.m('clothRed', [0x5a4a6c, 0x4a3c5c, 0x261e3a], { ...FACE, edge: 0 });
  const frame = k.m('timber', [0x5e4a6c, 0x4a3a5c, 0x2a2240], { ...FACE, edge: 0.45 });

  const COLS = 8;
  const ROWS = 4;
  const cw = 3.6;
  const ch = cw * R;
  const W = COLS * cw;
  const y0 = 0.5; // 背板底边（离地一点）
  const H = ROWS * ch;
  // 背板 + 框（上沿一条压顶，两边立条）
  k.box(frame, W + 1.2, 0.6, 1.2, 0, 0, -0.25);
  k.box(frame, W + 1.2, H + 0.6, 0.8, 0, y0, -0.45);
  k.box(frame, W + 1.4, R, 1.4, 0, y0 + H, -0.15);
  const zb = -0.05; // 背板正面
  for (let i = 0; i < COLS; i++)
    for (let j = 0; j < ROWS; j++) {
      const x = -W / 2 + (i + 0.5) * cw;
      const y = y0 + j * ch;
      // 下两行中间四列：留给沙发的软包（这里不画方块，下面一整块画）
      if (j < 2 && i >= 2 && i <= 5) continue;
      if ((i + j) % 2 === 0) {
        // 凸的棉块：比格子小一圈，往前凸；两道压槽，横竖一块一换
        k.box(foam, cw - 0.2, ch - 0.2 * R, 0.9, x, y + 0.1 * R, zb + 0.45);
        const zf = zb + 0.92;
        if ((i + j) % 4 === 0)
          for (const d of [-1, 1]) k.face(groove, cw - 0.8, 0.5 * R, x, y + ch / 2 + d * 1.2 * R - 0.25 * R, zf);
        else for (const d of [-1, 1]) k.face(groove, 0.5, ch - 0.8 * R, x + d * 0.9, y + 0.4 * R, zf);
      } else {
        // 凹的底块：贴着背板，深青
        k.face(deep, cw, ch, x, y, zb + 0.02);
      }
    }
  // 软包：下两行中间四列一整块，稍往前鼓一点；面上 3 × 2 颗拉扣（读成沙发背后的一块软垫，不是柜门）
  const pw = 4 * cw - 0.2;
  const ph = 2 * ch - 0.2 * R;
  k.box(pad, pw, ph, 0.6, 0, y0 + 0.1 * R, zb + 0.3);
  for (const bx of [-pw / 3, 0, pw / 3])
    for (const by of [ph / 3, (2 * ph) / 3]) k.face(padSeam, 0.7, 0.7 * R, bx, y0 + by - 0.35 * R, zb + 0.62);
  return k.done('clinic2-quiet');
}
