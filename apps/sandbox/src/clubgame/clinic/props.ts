// 门诊的小 3D 东西（专门的一幕里、总监手里）：货架上的九样东西、一颗网球、包围盒小工具。
// 人身上 / 手里的样子归近景人像（clubgame/portrait.ts、clubsite/portrait/）；穿线机上的拍子、线卷归 flat-racket.ts；布景归 sets.ts。
// 尺寸按设计纹素（0.09 米）；材质用分图的 clinic-kit（clubvista/assets/clinic-kit.ts，只读引用）。
import * as THREE from 'three';
import type { Item } from '../../clubsite/game/clinic';
import { FACE, kit, ROUND, TOP } from '../../clubvista/assets/clinic-kit';
import type { AssetCtx } from '../../clubvista/ctx';

type Ramp = [number, number, number];
export const C = {
  coral: [0xf07060, 0xc04a52, 0x642a58] as Ramp,
  cream: [0xfff4dc, 0xe0d4c0, 0x8a849e] as Ramp,
  grey: [0x8a8aa8, 0x62628a, 0x3a3a5e] as Ramp,
  dark: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  lime: [0xd8f050, 0xa8c43a, 0x4e6a50] as Ramp,
  yellow: [0xffd860, 0xe0a840, 0x7a5a50] as Ramp,
  blue: [0x6aa8f0, 0x3a78c8, 0x2a3c80] as Ramp,
  ice: [0xb4ecff, 0x7cc4f0, 0x3a6aa8] as Ramp,
  orange: [0xffa060, 0xe07448, 0x744054] as Ramp,
  pink: [0xffa0c0, 0xe070a0, 0x704470] as Ramp,
  white: [0xf6f0e4, 0xd0cadc, 0x7a78a0] as Ramp,
  teal: [0x6ad4c4, 0x34a0a4, 0x245a72] as Ramp,
  red: [0xff6a5a, 0xd8404e, 0x7a2a50] as Ramp,
  sweat: [0xc8f0ff, 0x8cc8f0, 0x4a7ab0] as Ramp,
  wood: [0xe8b880, 0xc08a60, 0x6a4a58] as Ramp,
  floor: [0x9aa0c8, 0x7a80ac, 0x4a4e7a] as Ramp,
  wall: [0x5a5a8a, 0x48487a, 0x2e2e58] as Ramp,
  court: [0x5a9ad8, 0x3c78b8, 0x2a4a88] as Ramp,
};

/** 货架上的一样东西（拿在手里、递出去、一幕里摆着的）：约 0.25 米 */
export function itemMesh(ctx: AssetCtx, it: Item): THREE.Group {
  const k = kit(ctx);
  const m = (c: Ramp, o: object = ROUND) => k.m('clothTeal', c, o);
  switch (it) {
    case 'string':
      k.disc(m(C.lime), 1.4, 1.2, 0, 1.4, 0, 10);
      k.disc(m(C.dark), 0.5, 1.4, 0, 1.4, 0, 6);
      break;
    case 'damp':
      k.box(m(C.yellow, FACE), 1.4, 1.0, 1.0, 0, 0, 0);
      break;
    case 'grip':
      k.cyl(m(C.white), 0.9, 3.2, 0, 0, 0, 8);
      k.cyl(m(C.coral), 0.95, 0.5, 0, 3.2, 0, 8);
      break;
    case 'sleeve':
      k.cyl(m(C.dark), 1.1, 2.6, 0, 0, 0, 8);
      k.cyl(m(C.grey), 1.15, 0.4, 0, 2.6, 0, 8);
      break;
    case 'tape':
      k.disc(m(C.pink), 1.2, 1.0, 0, 1.2, 0, 10);
      k.disc(m(C.white), 0.5, 1.1, 0, 1.2, 0, 6);
      break;
    case 'wrap':
      k.disc(m(C.white), 1.2, 1.3, 0, 1.2, 0, 10);
      k.disc(m(C.cream), 0.5, 1.4, 0, 1.2, 0, 6);
      break;
    case 'ice':
      k.box(m(C.ice, TOP), 2.6, 0.8, 1.8, 0, 0, 0);
      k.box(m(C.white, TOP), 0.6, 0.3, 0.6, -0.6, 0.8, 0.3);
      break;
    case 'salts':
      k.cyl(m(C.orange), 0.8, 2.8, 0, 0, 0, 8);
      k.cyl(m(C.white), 0.4, 0.6, 0, 2.8, 0, 6);
      k.box(m(C.white, FACE), 1.2, 1.0, 0.2, 0, 1.0, 0.75);
      break;
    case 'towel':
      k.box(m(C.white, TOP), 2.4, 0.5, 1.6, 0, 0, 0);
      k.box(m(C.teal, TOP), 2.4, 0.2, 1.62, 0, 0.5, 0);
      k.box(m(C.white, TOP), 2.4, 0.4, 1.6, 0, 0.7, 0);
      break;
  }
  const g = k.done(`item-${it}`);
  g.name = `item-${it}`;
  return g;
}

/** 一颗网球 */
export function ballMesh(ctx: AssetCtx): THREE.Group {
  const k = kit(ctx);
  k.cyl(k.m('clothTeal', C.lime, ROUND), 0.75, 1.5, 0, -0.75, 0, 8);
  return k.done('ball');
}
/** obj 里所有网格在 parent 坐标里的包围盒 */
export function boxIn(obj: THREE.Object3D, parent: THREE.Object3D): THREE.Box3 {
  parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const b = new THREE.Box3();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox?.clone();
    if (!bb) return;
    bb.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    b.union(bb);
  });
  return b;
}
