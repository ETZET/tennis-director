// 门诊楼空房间"建着"的样子：一座两层的钢管脚手架（两跨 × 一排深），管子 1.2 纹素见方、根数少。
// 六根立杆踩在两条木垫板上；每层前后两根横杆 + 三根前后的小横杆；左跨正面两根斜撑走成 ">"；
// 顶上搭一块木跳板（后面一根挡脚木）；右跨正面从顶上搭下来一块浅灰青的塑料布（三条下沿长短不一，像折着垂下来），
// 布上隐约透出后面那根横杆和立杆（画成稍暗的两条，假装半透明）；左跨脚前一桶油漆（开着盖，青色的漆，顺着桶边淌下一道）。
// 2.45 × 2.25 × 1.4 米（27 × 25 × 15.5 设计纹素，含跳板出头和脚前的漆桶）。没有变体。三角形 ≈ 470。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const tube = k.m('metal', [0xbcc4de, 0x8a92b6, 0x4a4e7a], { ...ROUND, convex: 0.25 });
  const plank = k.m('timber', [0xeab47a, 0xc28652, 0x684a62], { ...TOP, edge: 0.35 });
  const sole = k.m('timber', [0xc89464, 0x9a6a48, 0x543e5a], FACE);
  const sheet = k.m('clothTeal', [0xd6ecee, 0xb6d4da, 0x6c88a8], { ...FACE, lightUp: 0.7 });
  const ghost = k.m('clothTeal', [0xb2cad4, 0x96b2c2, 0x5a7496], { ...FACE, lightUp: 0.7 });
  const can = k.m('metal', [0xe6e6f0, 0xbcbcd2, 0x66668e], ROUND);
  const paint = k.m('clothTeal', [0x5cdcc8, 0x34b4ac, 0x24687a], { ...ROUND, lightUp: 0.8 });

  const t = 1.2; // 管子粗细
  const XS = [-12.6, 0, 12.6]; // 立杆的 x
  const ZF = 4.9; // 前排立杆的 z（后排 = −ZF）
  const top = 25; // 立杆顶（跳板上面露一小截当护栏桩）
  // 木垫板（前后各一条）+ 立杆
  for (const sz of [-1, 1]) k.box(sole, 28, 0.6, 2.2, 0, 0, sz * ZF);
  for (const x of XS) for (const sz of [-1, 1]) k.box(tube, t, top - 0.6, t, x, 0.6, sz * ZF);
  // 横杆（沿 x，前后两根）：脚下一道、一层、二层；小横杆（沿 z）：一层、二层，搭在横杆上
  for (const y of [1.6, 9.6, 20.6]) for (const sz of [-1, 1]) k.box(tube, 27, t, t, 0, y, sz * ZF);
  for (const y of [10.8, 21.8]) for (const x of XS) k.box(tube, t, t, 2 * ZF + 1.4, x, y, 0);
  // 左跨正面的斜撑：一层从左下到右上，二层从右下到左上（走成 ">"），在立杆外面一点
  brace(-12.6, 2.2, 0, 10.2);
  brace(0, 11.4, -12.6, 20.6);
  // 顶上一块木跳板（靠前，两头各出头一点；后半边空着，看得见下面的小横杆）
  k.box(plank, 27.6, 0.8, 5.2, 0, 23, 1.6);
  k.box(sole, 27.6, 0.6, 0.6, 0, 23.8, 1.6 - 2.3);

  // 塑料布：右跨正面，从二层横杆上搭下来；三条下沿长短不一、前后错开一点（折痕靠深度描边出来）
  const zs = ZF + 1.3;
  const strips: [number, number, number, number][] = [
    // x0, x1, 下沿 y, z
    [0.9, 5.2, 6.6, zs],
    [5.2, 9.4, 8.2, zs + 0.5],
    [9.4, 13.8, 5.4, zs + 0.1],
  ];
  const yTop = 21.4;
  for (const [x0, x1, yb, z] of strips) {
    k.face(sheet, x1 - x0, yTop - yb, (x0 + x1) / 2, yb, z);
    // 透出来的一层横杆（y 9.6–10.8）
    k.face(ghost, x1 - x0, t, (x0 + x1) / 2, 9.6, z + 0.03);
  }
  // 透出来的右边那根立杆（只在第三条上）
  k.face(ghost, t, yTop - 5.4 - 1.2, 12.6, 5.4, zs + 0.13);
  // 布搭在横杆上的那一折
  k.box(sheet, 13, 1.6, 2.4, 7.35, 20.4, ZF + 0.3);

  // 脚前的漆桶：桶身、桶口一圈、里面的青漆面、顺着桶边淌下来的一道、一根提手
  const bx = -6.5;
  const bz = ZF + 4.2;
  k.cyl(can, 2.1, 3.6, bx, 0, bz, 10);
  k.cyl(can, 2.25, 0.5, bx, 3.3, bz, 10, true);
  k.cyl(paint, 1.85, 0.2, bx, 3.45, bz, 10);
  k.box(paint, 0.8, 2.2, 0.3, bx + 0.6, 1.6, bz + 2.05);
  k.box(paint, 0.8, 0.5, 0.6, bx + 0.6, 3.3, bz + 1.85);
  k.box(tube, 0.4, 1.8, 0.4, bx - 2.2, 3.4, bz);
  k.box(tube, 0.4, 1.8, 0.4, bx + 2.2, 3.4, bz);
  k.box(tube, 4.8, 0.4, 0.4, bx, 5.2, bz);
  return k.done('clinic2-scaffold');

  /** 正面的一根斜撑：从 (x0, y0) 到 (x1, y1)，在前排立杆外面 */
  function brace(x0: number, y0: number, x1: number, y1: number) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const g = new THREE.BoxGeometry(len, t, t)
      .rotateZ(Math.atan2(y1 - y0, x1 - x0))
      .translate((x0 + x1) / 2, (y0 + y1) / 2, ZF + t);
    k.geo(tube, g);
  }
}
