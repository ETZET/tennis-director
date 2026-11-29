// 门诊 · 理疗室的冰敷桶（CLINIC-SPACE；以后点它 = 拿冰袋 / 冰敷）：一只不锈钢的圆桶（口沿一圈亮的卷边、两道箍），
// 里面满满一桶浅青的冰水，水面上冒着几块白的冰；口沿搭着一条白毛巾（垂到桶外），旁边地上一只小舀子。
// 0.5 × 0.62 × 0.5 米（5.6 × 6.9 × 5.6 设计纹素）。三角形 ≈ 200。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const steel = k.m('metal', [0xe0e4f0, 0xa8aec8, 0x525690], { ...ROUND, convex: 0.45 });
  const rim = k.m('metal', [0xf4f6ff, 0xc8ccdc, 0x6a6e9a], ROUND);
  const water = k.m('water', [0xa8ecf4, 0x7cd0e4, 0x3a7aa8], { ...TOP, edge: 0.15, convex: 0 });
  const ice = k.m('clothWhite', [0xffffff, 0xe0f4ff, 0x9ab8dc], { ...TOP, convex: 0.4 });
  const towel = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], FACE);
  k.cyl(steel, 2.6, 5.6, 0, 0, 0, 12);
  for (const y of [1.2, 4.0]) k.cyl(rim, 2.7, 0.4, 0, y, 0, 12);
  k.cyl(rim, 2.8, 0.6, 0, 5.6, 0, 12);
  k.cyl(water, 2.3, 0.2, 0, 5.6, 0, 12);
  for (const [x, z, s] of [
    [-1, -0.6, 1],
    [0.6, 0.4, 0.8],
    [0.4, -1.2, 0.7],
    [-0.6, 1.0, 0.6],
  ])
    k.box(ice, s, 0.6, s, x, 5.7, z);
  // 毛巾：搭在西南口沿上，外面垂下来一截
  k.box(towel, 2.2, 0.3, 1.6, -1.6, 6.1, 1.4);
  k.box(towel, 2.2, 3.4, 0.3, -1.8, 2.9, 2.75);
  // 小舀子
  k.cyl(rim, 0.8, 0.8, 3.6, 0, 1.4, 8);
  k.box(rim, 1.8, 0.3, 0.4, 4.9, 0.6, 1.4);
  return k.done('clinic-ice-bucket');
}
