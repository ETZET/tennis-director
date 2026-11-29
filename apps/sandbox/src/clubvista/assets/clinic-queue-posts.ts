// 门诊的排队栏（CLINIC-SPACE，前台前）：南北一排三根黄铜立柱（圆底盘、顶上一颗球），柱子之间一条往下垂的会所蓝绒绳。
// 两条拼成一道队（往南排）。0.27 × 1.0 × 2.43 米（3 × 11 × 27 设计纹素，长边沿 z）。三角形 ≈ 200。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { kit, ROUND } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const brass = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], ROUND);
  const rope = k.m('clothBlue', [0x5a7ad8, 0x3a52a8, 0x22285e], ROUND);
  for (const z of [-12.5, 0, 12.5]) {
    k.cyl(brass, 1.5, 0.5, 0, 0, z, 8);
    k.cyl(brass, 0.5, 9.6, 0, 0.5, z, 6);
    k.cyl(brass, 0.8, 1, 0, 10, z, 6);
  }
  // 绳：每段 4 截，往中间垂 1.5 纹素（每截一个整数高度）
  for (const z0 of [-12.5, 0]) {
    const sag = [0, 1, 1.5, 1];
    for (let i = 0; i < 4; i++) k.box(rope, 0.8, 0.8, 3.2, 0, 8.6 - sag[i], z0 + 1.6 + i * 3.1);
  }
  return k.done('clinic-queue-posts');
}
