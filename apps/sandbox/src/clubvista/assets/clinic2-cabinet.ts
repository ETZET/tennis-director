// 门诊 · 靠墙的矮柜（MAP-3：屋子沿墙补成簇的东西）：奶白的柜身、两扇浅灰蓝的柜门（中间一道缝、两只深色小把手）、
// 脚下一行深色踢脚；台面上按屋子摆几样小东西 —— 一眼是"医院的柜子"，不是家里的。
// 变体：0 诊室（一罐棉签、一盒蓝手套、一只黄色利器盒）· 1 理疗室（一摞青绿毛巾、一瓶喷雾、一卷肌贴）·
//       2 手术室（一只钢托盘、一叠绿色手术巾）· 3 器材库 / 穿线间（两只带盖的收纳箱、一卷胶带）。
// 1.35 × 0.9 × 0.5 米（15 × 10 × 5.5 设计纹素；台面 0.81，台上的东西到 ≈ 1.1）。原点 = 底面中心，背面（−z）贴墙。三角形 ≈ 130。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const body = k.m('clothWhite', [0xf4ece0, 0xd2cac8, 0x86829e], { ...FACE, edge: 0.4 });
  const top = k.m('clothWhite', [0xfaf4ea, 0xdcd6d2, 0x8e8aa6], TOP);
  const door = k.m('clothBlue', [0xb8c8e0, 0x94a2c4, 0x56608c], { ...FACE, edge: 0.35 });
  const dark = k.m('ironwork', [0x5c5a7a, 0x46446a, 0x2a2846], { ...FACE, edge: 0, convex: 0 });
  const v = ((ctx.variant % 4) + 4) % 4;

  // 柜身 15 × 9 × 5.5，台面 1 纹素厚往前探 0.4
  k.box(dark, 14.6, R * 0.7, 5.2, 0, 0, 0);
  k.box(body, 15, 8, 5.5, 0, R * 0.7, 0);
  k.box(top, 15.4, 0.8, 5.9, 0, R * 0.7 + 8, 0.1);
  // 两扇门（正面，中间 1 纹素缝）+ 把手
  k.face(door, 6.6, 6.2, -3.6, R * 0.7 + 0.9, 2.78);
  k.face(door, 6.6, 6.2, 3.6, R * 0.7 + 0.9, 2.78);
  k.face(dark, 0.6, R * 1.2, -0.9, R * 0.7 + 4.4, 2.8);
  k.face(dark, 0.6, R * 1.2, 0.9, R * 0.7 + 4.4, 2.8);

  const y = R * 0.7 + 8.8;
  if (v === 0) {
    // 棉签罐（玻璃 + 白棉）、蓝手套盒、黄利器盒
    const glass = k.m('metal', [0xd8e8f0, 0xaabcd0, 0x5e6a90], { ...ROUND, convex: 0.3 });
    const cotton = k.m('clothWhite', [0xffffff, 0xe6e2e6, 0x9a96b0], ROUND);
    const glove = k.m('clothBlue', [0x7ab0e8, 0x5a8cc8, 0x3a5490], { ...FACE, edge: 0.35 });
    const sharp = k.m('flowerYellow', [0xf6d46a, 0xd0a858, 0x7a6252], { ...FACE, edge: 0.4 });
    k.cyl(glass, 1.1, 2.6, -5.0, y, 0, 8);
    k.cyl(cotton, 0.9, 1.0, -5.0, y + 2.4, 0, 8);
    k.box(glove, 3.6, 1.8, 2.4, -1.0, y, -0.4);
    k.box(sharp, 2.6, 2.8, 2.4, 3.8, y, -0.2);
    k.box(dark, 1.2, 0.4, 1.2, 3.8, y + 2.8, -0.2);
  } else if (v === 1) {
    const towel = k.m('clothTeal', [0x7ad0bc, 0x58aca0, 0x346a74], { ...FACE, edge: 0.35 });
    const towelB = k.m('clothWhite', [0xf4f0e4, 0xd6d0cc, 0x8a86a6], { ...FACE, edge: 0.35 });
    const spray = k.m('clothBlue', [0x8ab4e8, 0x6890cc, 0x3e5896], ROUND);
    const tape = k.m('clothTeal', [0xf08a7a, 0xc86a6a, 0x6e3e5a], ROUND);
    for (let i = 0; i < 4; i++) k.box(i % 2 ? towelB : towel, 4.6, 0.9, 3.4, -3.8, y + i * 0.9, 0);
    k.cyl(spray, 0.8, 3.0, 1.4, y, 0, 8);
    k.box(spray, 0.5, 0.8, 1.0, 1.4, y + 3.0, 0.3);
    k.cylX(tape, 1.0, 1.2, 4.4, y + 1.0, 0.4, 10);
  } else if (v === 2) {
    const tray = k.m('metal', [0xe2e6f0, 0xb0b6cc, 0x5e6288], { ...TOP, noShadowReceive: true });
    const tool = k.m('metal', [0xf4f6fa, 0xc8ccdc, 0x6a6e90], { ...FACE, edge: 0, convex: 0 });
    const drape = k.m('clothTeal', [0x7cc4a8, 0x5aa092, 0x346670], { ...FACE, edge: 0.35 });
    k.box(tray, 6.4, 0.5, 3.6, -3.0, y, 0);
    for (const x of [-5.0, -3.6, -2.2, -1.0]) k.flat(tool, 0.5, 2.6, x, y + 0.55, 0);
    for (let i = 0; i < 3; i++) k.box(drape, 4.4, 0.8, 3.2, 3.6, y + i * 0.8, 0.1);
  } else {
    const bin = k.m('clothBlue', [0x9ab0d4, 0x7a8eb8, 0x48527e], { ...FACE, edge: 0.4 });
    const lid = k.m('clothBlue', [0xb4c6e4, 0x8ea2c6, 0x505c88], TOP);
    const tape = k.m('wood', [0xd8b080, 0xb08a68, 0x684e5a], ROUND);
    k.box(bin, 5.0, 2.4, 4.0, -4.2, y, 0);
    k.box(lid, 5.4, 0.5, 4.4, -4.2, y + 2.4, 0);
    k.box(bin, 4.2, 1.8, 3.6, 1.2, y, 0);
    k.box(lid, 4.6, 0.5, 4.0, 1.2, y + 1.8, 0);
    k.cylX(tape, 1.1, 1.0, 5.2, y + 1.1, 0.2, 10);
  }
  return k.done('clinic2-cabinet');
}
