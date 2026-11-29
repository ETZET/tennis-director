// 门诊 · 体能室地上的敏捷梯（CLINIC-SPACE）：两条明黄的扁带（1 纹素宽）沿 z 铺开，每 4 纹素一根横档（黄 / 橙轮着），
// 贴着地（0.2 纹素厚，不挡路）。0.54 × 0.02 × 3.06 米（6 × 0.2 × 34 设计纹素）。三角形 ≈ 220。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { kit, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const strap = k.m('flowerYellow', [0xffe060, 0xe0b040, 0x7a5a50], { ...TOP, edge: 0, convex: 0 });
  const rung = k.m('toolOrange', [0xffa060, 0xe07448, 0x744054], { ...TOP, edge: 0, convex: 0 });
  for (const sx of [-1, 1]) k.box(strap, 1, 0.2, 34, sx * 2.5, 0, 0);
  for (let i = 0; i < 9; i++) k.box(i % 2 ? rung : strap, 4, 0.22, 1, 0, 0, -16 + i * 4);
  return k.done('clinic-ladder');
}
