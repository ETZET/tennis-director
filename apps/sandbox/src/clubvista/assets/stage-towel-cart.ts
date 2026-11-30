// 毛巾车的近景（专门的一幕"毛巾车"用，ART-STAGE）：世界里那辆（clubdesk 的 towel-cart：两层木推车、胖轮子、铜把手、卷毛巾白蓝相间）
// 的近景版——柚木车架（四根立柱、两层托盘、托盘一圈矮边）、四只带叉的万向轮、一头铜推把；
// 上层左半一堆卷毛巾（端面朝镜头：一圈圈卷着，白 / 会所蓝相间，堆成 4 + 3），右半空着放叠好的那一摞（一幕里另摆，userData.stackAt）；
// 下层一排卷毛巾端面；侧面挂一只帆布脏毛巾袋（抽绳口、鼓着），袋口露一截用过的毛巾。
// 原点 = 脚印中心的地面，+z 朝镜头，长边沿 x。1.2 × 0.95 × 0.6 米。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, FACE, ROUND, sk, TOP } from './stage-kit';

const TOP_Y = 0.82;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], {
    ...FACE,
    noShadowReceive: false,
    elem: { kind: 'planks', p: [1, 0, 0, 0.12], seam: 0, hi: 0, seed: 4 },
  });
  const tray = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], TOP);
  const brass = k.m('brass', COL.brass, { ...ROUND, convex: 0.5 });
  const rubber = k.m('ironwork', COL.black, ROUND);
  const W = 1.1;
  const D = 0.56;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) k.box(teak, 0.05, TOP_Y - 0.05, 0.05, sx * (W / 2 - 0.03), 0.1, sz * (D / 2 - 0.03));
  for (const y of [0.22, TOP_Y - 0.04]) {
    k.box(tray, W, 0.03, D, 0, y, 0);
    k.box(teak, W, 0.07, 0.025, 0, y, D / 2);
    k.box(teak, W, 0.07, 0.025, 0, y, -D / 2);
    k.box(teak, 0.025, 0.07, D, -W / 2, y, 0);
    k.box(teak, 0.025, 0.07, D, W / 2, y, 0);
  }
  // 万向轮：叉 + 胖轮
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * (W / 2 - 0.06);
      const z = sz * (D / 2 - 0.06);
      k.box(k.m('metal', COL.steel, FACE), 0.05, 0.05, 0.03, x, 0.06, z);
      k.disc(rubber, 0.05, 0.035, x, 0.05, z, 12);
      k.disc(k.m('metal', COL.chrome, ROUND), 0.018, 0.04, x, 0.05, z, 8);
    }
  // 推把（左头，铜）
  for (const sz of [-1, 1]) k.box(brass, 0.025, 0.2, 0.025, -W / 2 - 0.04, TOP_Y - 0.02, sz * 0.18);
  k.cyl(brass, 0.016, 0.4, -W / 2 - 0.04, TOP_Y + 0.17, -0.2, 8);
  k.geo(
    brass,
    new THREE.CylinderGeometry(0.016, 0.016, 0.4, 8).rotateX(Math.PI / 2).translate(-W / 2 - 0.04, TOP_Y + 0.18, 0),
  );
  // 卷毛巾（端面朝镜头：外圈本色、一圈深一点、芯）
  const roll = (x: number, y: number, blue: boolean, z = 0.02) => {
    const c = blue ? [0x6a8ad8, 0x4a68b8, 0x2a3a78] : COL.white;
    const r = 0.055;
    k.disc(k.m('clothWhite', c as [number, number, number], ROUND), r, 0.3, x, y + r, z, 12);
    k.disc(
      k.m('clothWhite', [c[1], c[2], c[2]] as [number, number, number], { ...FACE, edge: 0 }),
      r * 0.62,
      0.302,
      x,
      y + r,
      z,
      10,
    );
    k.disc(k.m('clothWhite', c as [number, number, number], FACE), r * 0.4, 0.304, x, y + r, z, 8);
  };
  for (let i = 0; i < 4; i++) roll(-0.42 + i * 0.112, TOP_Y - 0.01, i % 2 === 1);
  for (let i = 0; i < 3; i++) roll(-0.364 + i * 0.112, TOP_Y + 0.085, i % 2 === 0);
  for (let i = 0; i < 9; i++) roll(-0.45 + i * 0.112, 0.25, i % 2 === 0);
  // 侧面挂的帆布脏毛巾袋（右头）：鼓着的袋、袋口抽绳、露出一截用过的毛巾
  const bag = k.m('clothWhite', [0xe8dcc4, 0xc0b4a8, 0x6e6890], { ...ROUND, convex: 0.4 });
  k.geo(bag, new THREE.SphereGeometry(0.17, 12, 8).scale(0.7, 1.1, 0.9).translate(W / 2 + 0.11, TOP_Y - 0.26, 0.0));
  k.cylX(k.m('clothTeal', [0xc8a878, 0xa08060, 0x5a4058], ROUND), 0.012, 0.16, W / 2 + 0.06, TOP_Y - 0.06, 0.0, 6);
  k.geo(
    k.m('clothWhite', COL.white, ROUND),
    new THREE.BoxGeometry(0.1, 0.06, 0.12).rotateZ(0.5).translate(W / 2 + 0.12, TOP_Y - 0.06, 0.02),
  );
  const root = k.done('stage-towel-cart');
  root.userData.top = TOP_Y;
  // 叠好的那一摞放在上层右半（一幕里摆）
  root.userData.stackAt = new THREE.Vector3(0.26, TOP_Y - 0.01, 0.02);
  return root;
}
