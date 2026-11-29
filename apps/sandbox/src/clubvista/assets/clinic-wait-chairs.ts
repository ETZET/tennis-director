// 门诊的候诊连排椅（CLINIC-SPACE）：一根钢横梁架着三张会所青的塑料椅（座面 + 靠背一体，靠背在北 −z），两头两只钢脚，
// 中间那张椅子座上丢着一份卷起的报纸（奶白）。r = 0 坐的人脸朝镜头；大堂、候诊里摆 r = π（朝北对着前台 / 诊室）。
// 1.89 × 0.86 × 0.63 米（21 × 9.5 × 7 设计纹素；座面高 0.45 = 5 纹素 = 接口的 seat）。三角形 ≈ 220。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const seat = k.m('clothTeal', [0x5ccabc, 0x2e9a9c, 0x24586e], { ...TOP, convex: 0.3 });
  const back = k.m('clothTeal', [0x52bcb2, 0x2a8c92, 0x22506a], FACE);
  const paper = k.m('clothWhite', [0xf6f0e4, 0xd6d0dc, 0x7c7aa0], ROUND);
  // 横梁（座面下）+ 两头的脚（落地的脚沿 z）
  k.box(steel, 20, 1, 1, 0, 3.2, 0);
  for (const sx of [-1, 1]) {
    k.box(steel, 1, 3.2, 1, sx * 8.5, 0, 0);
    k.box(steel, 1, 0.6, 6, sx * 8.5, 0, 0);
  }
  // 三张椅子：座面 6 × 5、厚 1；靠背 6 宽、从座面往上 4.5 纹素、贴在北沿（往后仰 1 纹素：两层台阶）
  for (const cx of [-7, 0, 7]) {
    k.box(seat, 6, 1, 5, cx, 4.2, 0.4);
    k.box(back, 6, 3, 1, cx, 5, -2.4);
    k.box(back, 6, 2, 1, cx, 7.6, -2.9);
  }
  // 中间座上一卷报纸
  k.cylX(paper, 0.7, 3.5, 0.3, 5.9, 1.2);
  return k.done('clinic-wait-chairs');
}
