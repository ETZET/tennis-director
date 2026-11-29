// 门诊 · 理疗室的毛巾架（CLINIC-SPACE，东墙边）：两根柚木立柱 + 三道横杆，杆上搭着毛巾（白、会所青、白，每条前后两片垂下来、
// 下沿一道深一级的边），最下面一只编织筐装着卷好的白毛巾（朝镜头的一排圆端面）。正面朝 +z（摆的时候转 −π/2 朝西）。
// 0.81 × 1.4 × 0.45 米（9 × 15.6 × 5 设计纹素）。三角形 ≈ 240。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], FACE);
  const white = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], FACE);
  const teal = k.m('clothTeal', [0x7cdccc, 0x46b0ac, 0x285e78], FACE);
  const hem = k.m('clothWhite', [0xd8d4e4, 0xb4b0c8, 0x6a6890], FACE);
  const basket = k.m('straw', [0xf0c880, 0xc89a60, 0x6e5268], FACE);
  const roll = k.m('clothWhite', [0xffffff, 0xe4e0ec, 0x9a96b4], ROUND);
  for (const sx of [-1, 1]) {
    k.box(teak, 1, 11 * R, 1, sx * 4, 0, 0);
    k.box(teak, 1, 0.6, 4.4, sx * 4, 0, 0);
  }
  // 三道横杆（行 4、7、10），每道搭一条毛巾（前后两片）
  [
    [10, white],
    [7, teal],
    [4, white],
  ].forEach(([r, m], i) => {
    const y = (r as number) * R;
    k.box(teak, 8, 0.6, 0.6, 0, y, 0);
    const w = 5.6 - i * 0.4;
    const x = (i - 1) * 0.6;
    for (const z of [-0.5, 0.5]) k.box(m as THREE.Material, w, 2.2 * R, 0.25, x, y - 2.2 * R + 0.3, z);
    k.face(hem, w, 0.4 * R, x, y - 2.2 * R + 0.3, 0.64);
  });
  // 筐 + 卷好的毛巾（四个圆端面朝镜头）
  k.box(basket, 7, 2.2 * R, 3.6, 0, 0.6, 0.3);
  for (let i = 0; i < 4; i++) k.disc(roll, 0.8, 3, -2.4 + i * 1.6, 0.6 + 2.2 * R + 0.5, 0.3, 8);
  return k.done('clinic-towel-rack');
}
