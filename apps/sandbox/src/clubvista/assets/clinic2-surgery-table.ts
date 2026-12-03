// 门诊 · 手术室（二楼）的手术台（"一幕：手术台"的那张台子）：窄台面沿 z（头在 −z），台面上铺一块手术绿的单子
// （顶上两道浅的折痕、中间一块深一点的手术窗，往两侧垂下 3 行、脚那头垂 1 行），头那头露出一块灰蓝的小头垫；台面下一根粗的立柱（偏脚那头，45° 下才露得出来）+ 一圈立柱箍，
// 落在一块深色的长底座上（底座前头两只脚踏）；东侧伸出一块托手板。和理疗床（四条钢腿、青色床面、趴脸的洞）一眼分得开：
// 一根柱子、深色底座、绿单子垂边、托手板。
// 0.85 × 0.97 × 2.0 米（9.4 × 10.8 × 22 设计纹素；连东侧托手板 1.17 米宽）。变体：无。钩子：无。三角形 214。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const base = k.m('ironwork', [0x5c5c84, 0x40406a, 0x24243e], { ...FACE, edge: 0.45 });
  const steel = k.m('metal', [0xb8bed4, 0x8a90ae, 0x4a4e7c], { ...FACE, edge: 0.45 });
  const col = k.m('metal', [0xa8aec6, 0x7a80a0, 0x40446e], ROUND);
  const pad = k.m('clothBlue', [0x98a2c8, 0x6c76a4, 0x3a3e6c], { ...TOP, edge: 0.4, convex: 0.3 });
  // 手术绿：偏青的绿，主面中间调（L ≈ 163 / 130 / 78），比理疗床的青色更绿、更浅
  const drape = k.m('clothTeal', [0x5cba84, 0x40987a, 0x245668], { ...TOP, edge: 0.35 });
  const drapeV = k.m('clothTeal', [0x5cb884, 0x3a9074, 0x22506a], { ...FACE, edge: 0.3 });
  const crease = k.m('clothTeal', [0x8edcaa, 0x62b890, 0x346e74], { edge: 0, convex: 0 });
  const win = k.m('clothTeal', [0x46a078, 0x347e6a, 0x1e4a60], { edge: 0, convex: 0 });

  // 柱子靠脚那头（z +4.4）：45° 往下看，台面悬出去的那截会挡住台下，柱子和底座放在脚头才露得出来
  const zc = 4.4;
  // 底座：一块深色长座（6 × 11，往脚头多伸出去）+ 上面收一圈的台阶，前头两只脚踏
  k.box(base, 6, 1, 11, 0, 0, zc + 0.5);
  k.box(base, 4, 0.6, 7, 0, 1, zc);
  for (const x of [-1.6, 1.6]) k.box(base, 1.4, 0.6, 1.4, x, 0, zc + 6.6);
  // 中央立柱（粗）+ 上面一圈箍
  k.cyl(col, 1.8, 5.6, 0, 1.6, zc, 10);
  k.box(steel, 4.4, R, 5, 0, 7.2, zc);
  // 台面钢板（四周露 0.3 纹素）
  k.box(steel, 7.4, 1, 21, 0, 8.6, 0);
  // 头垫（−z，露在单子外面）+ 垫子身（被单子盖住）
  k.box(pad, 5.4, 1.2, 3.6, 0, 9.6, -8.6);
  k.box(pad, 7.2, 0.8, 15.6, 0, 9.6, 2.6);
  // 手术单：顶上一块 + 两侧垂下来 3 行，脚头只垂 1 行（垂长了挡住柱子）
  k.box(drape, 9.4, 0.4, 16.4, 0, 10.4, 2.6);
  for (const sx of [-1, 1]) k.box(drapeV, 0.4, 3 * R, 16.4, sx * 4.7, 10.8 - 3 * R, 2.6);
  k.box(drapeV, 9.4, 1.6 * R, 0.4, 0, 10.8 - 1.6 * R, 11);
  // 折痕：单子上横着两道浅的（各 1 屏幕行），中间一块深一点的手术窗（3 × 2 行）
  k.flat(crease, 9.4, R, 0, 10.82, -1.6);
  k.flat(crease, 9.4, R, 0, 10.82, 7.4);
  k.flat(win, 3, 2 * R, 0, 10.82, 2.2);
  // 托手板：东侧伸出去（钢杆 + 灰蓝垫）
  k.box(steel, 3.6, 0.6, 1.2, 5.6, 9.4, -3);
  k.box(pad, 3, 0.8, 2.4, 6.6, 10, -3);
  return k.done('clinic2-surgery-table');
}
