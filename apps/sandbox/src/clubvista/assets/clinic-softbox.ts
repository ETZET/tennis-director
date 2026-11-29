// 门诊 · 录像分析室的补光灯（CLINIC-SPACE，西北角斜对着发球区）：三条短脚 + 一根钢灯杆，顶上一只方的柔光箱（深色外壳，
// 朝 +z 那面是亮的奶白柔光布，四周一圈 1 纹素的深框）。0.63 × 1.8 × 0.63 米（7 × 20 × 7 设计纹素）。三角形 ≈ 120。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const leg = k.m('ironwork', [0x6a6a90, 0x4a4a70, 0x2a2a48], ROUND);
  const pole = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const shell = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], { ...FACE, edge: 0.45 });
  const cloth = k.glow('clothWhite', 0xfff6e0);
  for (const [x, z] of [
    [-2.6, 1.6],
    [2.6, 1.6],
    [0, -3],
  ])
    k.box(leg, 0.8, 0.6, 0.8, x, 0, z);
  k.box(leg, 6, 0.6, 0.8, 0, 0.6, 1.6);
  k.box(leg, 0.8, 0.6, 4.6, 0, 0.6, -0.7);
  k.cyl(pole, 0.45, 13, 0, 1.2, 0, 6);
  // 柔光箱 7 × 6 行 × 3，朝 +z 一面亮布（四周 1 纹素框）
  k.box(shell, 7, 6 * R, 3, 0, 13, -0.5);
  k.face(cloth, 5, 4.6 * R, 0, 13 + 0.7 * R, 1.02);
  return k.done('clinic-softbox');
}
