// 前台一班（DESK-VISTA）· 失物招领箱：柜台西南的一只敞口木条箱（三道横板、四角深色包角），旁边插一块小黄牌（一个大问号），
// 箱口露出几样别人落下的东西：一顶帽子的帽檐、一只球鞋、一只球拍套的拍柄、一条护腕。正面朝 +z。
// 0.78 × 1.0 × 0.52 米（8.6 × 7.8 行 × 5.8 设计纹素）。userData.setItems(list)：箱口露出来的东西换成这一波箱子里的（最多 4 件：
// { kind: 'cap' | 'cover' | 'band', color: [亮, 中, 暗] }）；不调 = 默认那几样。三角形 ≈ 300。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels, ROUND } from './clinic-kit';

type Ramp = [number, number, number];
export type LostShape = 'cap' | 'cover' | 'band';

/** 一件失物（本地原点 = 底面中心）：帽子（圆顶 + 帽檐朝 +z）、球拍套（拍头一个扁圆 + 一截拍柄）、护腕（一个圈） */
export function lostMesh(ctx: AssetCtx, kind: LostShape, color: Ramp): THREE.Group {
  const k = kit(ctx);
  const c = k.m('clothTeal', color, ROUND);
  const dark = k.m('clothTeal', [color[1], color[2], color[2]], { ...ROUND, edge: 0 });
  const white = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], ROUND);
  if (kind === 'cap') {
    k.cyl(c, 1.5, 1.2, 0, 0, 0, 10);
    k.cyl(c, 1.1, 0.5, 0, 1.2, 0, 10);
    k.box(dark, 2.2, 0.3, 1.6, 0, 0, 1.6);
    k.box(white, 0.4, 0.4, 0.4, 0, 1.7, 0);
  } else if (kind === 'cover') {
    k.disc(c, 1.7, 0.8, 0, 2.2, 0, 10);
    k.box(c, 0.7, 2.0, 0.7, 0, -1.0, 0);
    k.box(white, 1.8, 0.3, 0.86, 0, 2.6, 0);
    k.box(dark, 0.8, 0.5, 0.8, 0, -1.0, 0);
  } else {
    k.disc(c, 1.0, 0.9, 0, 1.0, 0, 8);
    k.disc(white, 1.02, 0.3, 0, 1.0, 0, 8);
  }
  const g = k.done(`lost-${kind}`);
  g.name = `lost-${kind}`;
  return g;
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const T = k.T;
  const slat = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE);
  const slatDark = k.m('wood', [0xc08a60, 0x9a6a4a, 0x52384e], FACE);
  const corner = k.m('ironwork', [0x58587a, 0x3e3e5e, 0x24243e], FACE);
  const sign = k.m('flowerYellow', [0xffd860, 0xe0a840, 0x7a5a50], FACE);
  const ink = k.m('ironwork', [0x3a3a66, 0x2e2e58, 0x1c1c3a], { ...FACE, edge: 0 });
  const stick = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], ROUND);
  const shoe = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], ROUND);
  const sole = k.m('clothTeal', [0xff8a6a, 0xd8504e, 0x7a2a50], ROUND);
  const W = 8.6;
  const D = 5.8;
  const H = 3.6 * R;
  // 箱底 + 四面木条（正面三道横板，缝里露深色）
  k.box(slatDark, W - 0.4, H - 0.2, D - 0.4, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    const y = 0.2 + i * 1.2 * R;
    k.box(slat, W, 1.0 * R, 0.4, 0, y, D / 2 - 0.2);
    k.box(slat, W, 1.0 * R, 0.4, 0, y, -D / 2 + 0.2);
    for (const sx of [-1, 1]) k.box(slat, 0.4, 1.0 * R, D, sx * (W / 2 - 0.2), y, 0);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) k.box(corner, 0.7, H, 0.7, sx * (W / 2 - 0.3), 0, sz * (D / 2 - 0.3));
  // 一只球鞋斜搭在箱沿上（白鞋面、珊瑚鞋底）
  k.geo(shoe, new THREE.BoxGeometry(1.4, 1.2, 3.0).rotateX(-0.5).translate(2.6, H + 0.4, 0.6));
  k.geo(sole, new THREE.BoxGeometry(1.5, 0.4, 3.1).rotateX(-0.5).translate(2.6, H - 0.2, 0.9));
  // 小黄牌（问号）插在箱子左后角
  k.box(stick, 0.4, 4.8 * R, 0.4, -W / 2 + 0.6, 0, -D / 2 + 0.8);
  k.box(sign, 3.0, 2.4 * R, 0.4, -W / 2 + 0.6, 4.8 * R - 0.6, -D / 2 + 1.1);
  pixels(k, ink, ['.##.', '#..#', '..#.', '.#..', '....', '.#..'], -W / 2 - 0.2, 4.8 * R - 0.2, -D / 2 + 1.33, 0.4);
  const root = k.done('desk-lostbox');
  // 箱口露出来的几样（换成这一波箱子里的）
  const spots: [number, number, number, number][] = [
    [-2.4, H - 1.2, -0.6, 0.2],
    [-0.4, H - 0.8, 0.8, -0.3],
    [0.9, H - 1.4, -1.2, 0.5],
    [-1.6, H - 1.0, 1.4, -0.6],
  ];
  const holder = new THREE.Group();
  root.add(holder);
  const set = (list: { kind: LostShape; color: Ramp }[]) => {
    for (const c of [...holder.children]) c.removeFromParent();
    list.slice(0, 4).forEach((it, i) => {
      const m = lostMesh(ctx, it.kind, it.color);
      const [x, y, z, r] = spots[i];
      m.position.set(x * T, y * T, z * T);
      m.rotation.set(it.kind === 'cover' ? -0.8 : 0, r, 0);
      m.scale.setScalar(0.85);
      holder.add(m);
    });
  };
  set([
    { kind: 'cap', color: [0x6aa8f0, 0x3a78c8, 0x2a3c80] },
    { kind: 'cover', color: [0x8ce070, 0x58b058, 0x2e6a50] },
    { kind: 'band', color: [0xffd860, 0xe0a840, 0x7a5a50] },
  ]);
  root.userData.setItems = set;
  return root;
}
