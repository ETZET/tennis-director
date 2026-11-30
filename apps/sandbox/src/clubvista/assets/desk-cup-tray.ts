// 前台一班（DESK-VISTA）· 柜台上的水杯托盘 + 寄存牌：东段台面靠北一只圆角木托盘，上面一排盛了水的纸杯（白杯身、会所蓝杯套、
// 杯口一圈浅青的水面）；托盘旁边一个小木座，两根黄铜钩上挂着一串编了号的寄存牌（黄铜小牌）。正面朝 +z。
// 0.5 × 0.2 × 0.3 米（5.6 × 2.2 × 3.4 设计纹素）。userData.setCups(n)：托盘上几杯（0…4，默认 1）；setClaims(n)：钩上几块牌（0…6，默认 6）。
// 三角形 ≈ 260。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

/** 一只盛了水的纸杯（本地原点 = 杯底中心）：0.09 × 0.14 米 */
export function cupMesh(ctx: AssetCtx, full = true): THREE.Group {
  const k = kit(ctx);
  const cup = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], ROUND);
  const sleeve = k.m('clothBlue', [0x5a7ad8, 0x3a52a8, 0x22285e], ROUND);
  const water = k.m('clothTeal', [0xb4ecff, 0x7cc4f0, 0x3a6aa8], { ...TOP, lightUp: 0.8 });
  k.cyl(cup, 0.5, 1.5, 0, 0, 0, 8);
  k.cyl(sleeve, 0.53, 0.6, 0, 0.4, 0, 8);
  if (full) k.flat(water, 0.8, 0.8, 0, 1.45, 0);
  const g = k.done('cup');
  g.name = 'cup';
  return g;
}

/** 一块寄存牌（黄铜小牌，挂孔在上）：本地原点 = 挂孔 */
export function claimMesh(ctx: AssetCtx): THREE.Group {
  const k = kit(ctx);
  const R = k.R;
  const brass = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], FACE);
  const ink = k.m('ironwork', [0x6e4a5a, 0x5a3a50, 0x3a2440], { ...FACE, edge: 0 });
  k.box(brass, 1.0, 1.4 * R, 0.25, 0, -1.4 * R - 0.2, 0);
  k.box(ink, 0.4, 0.4, 0.3, 0, -0.55, 0);
  k.box(ink, 0.6, 0.3 * R, 0.3, 0, -1.4 * R + 0.2, 0);
  const g = k.done('claim');
  g.name = 'claim';
  return g;
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const T = k.T;
  const R = k.R;
  const tray = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], TOP);
  const rim = k.m('wood', [0xc08a60, 0x9a6a4a, 0x52384e], FACE);
  const stand = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE);
  const brass = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], ROUND);
  // 托盘
  k.box(tray, 3.4, 0.25, 2.6, -1.1, 0, 0);
  k.box(rim, 3.4, 0.4, 0.25, -1.1, 0.2, 1.2);
  k.box(rim, 3.4, 0.4, 0.25, -1.1, 0.2, -1.2);
  // 寄存牌的小木座：底板 + 一根横杆（两个钩子）
  k.box(stand, 1.6, 0.4, 1.6, 1.9, 0, 0);
  for (const sx of [1.3, 2.5]) k.box(stand, 0.4, 2.6 * R, 0.4, sx, 0.4, 0);
  k.box(stand, 1.8, 0.4, 0.5, 1.9, 0.4 + 2.6 * R, 0);
  k.box(brass, 0.3, 0.3, 0.6, 1.6, 0.2 + 2.6 * R, 0.3);
  k.box(brass, 0.3, 0.3, 0.6, 2.2, 0.2 + 2.6 * R, 0.3);
  const root = k.done('desk-cup-tray');
  const cups: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const c = cupMesh(ctx);
    c.position.set((-2.4 + i * 0.85) * T, 0.25 * T, (i % 2 ? 0.3 : -0.3) * T);
    root.add(c);
    cups.push(c);
  }
  const claims: THREE.Object3D[] = [];
  for (let i = 0; i < 6; i++) {
    const c = claimMesh(ctx);
    c.scale.setScalar(0.7);
    c.position.set((1.6 + (i % 2) * 0.6) * T, (0.2 + 2.6 * R) * T, (0.55 + Math.floor(i / 2) * 0.15) * T);
    root.add(c);
    claims.push(c);
  }
  const setCups = (n: number) => {
    for (const [i, c] of cups.entries()) c.visible = i < n;
  };
  const setClaims = (n: number) => {
    for (const [i, c] of claims.entries()) c.visible = i < n;
  };
  setCups(1);
  root.userData.setCups = setCups;
  root.userData.setClaims = setClaims;
  return root;
}
