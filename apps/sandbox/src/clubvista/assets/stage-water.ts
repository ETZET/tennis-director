// 自助水站的近景（专门的一幕"水站"用，ART-STAGE）：世界里那个（clubdesk 的 water-station：木柜 + 垫块上一只大圆水桶、铁龙头、
// 接水盘、一摞杯子）的近景版——
//   柚木柜（竖条板、两扇小门、铜把手、深色踢脚）；柜面一块浅石台，前沿一只不锈钢接水盘（一道道格栅）；
//   台上一只木垫座，座上一只大水桶（浅蓝的水、水面一圈亮线、几颗小气泡、桶身两道箍、顶上蓝盖），桶前一只铬龙头 + 压把（一幕里按住的就是它）；
//   右边一根透明杯筒（一摞倒扣的白纸杯从下口露出来），左边一小篮柠檬（黄的几只）。
// 原点 = 脚印中心的地面，+z 朝镜头。0.8 × 1.35 × 0.5 米。userData.ledge（接水盘面的高度）、front（杯子站的 z）、tap（龙头口）。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, FACE, ROUND, sk, TOP } from './stage-kit';

const LEDGE = 0.86;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], {
    ...FACE,
    noShadowReceive: false,
    elem: { kind: 'planks', p: [1, 0, 0, 0.08], seam: 0.4, hi: 0.2, seed: 6 },
  });
  const stone = k.m('clothWhite', [0xf0e8d8, 0xd0c8bc, 0x7e7890], { ...TOP, edge: 0.3 });
  const chrome = k.m('metal', COL.chrome, { ...ROUND, convex: 0.5 });
  const steel = k.m('metal', COL.steel, TOP);
  const W = 0.78;
  const D = 0.48;
  // 柜：柜身、两扇门（缝 + 铜把手）、踢脚、石台面
  k.box(teak, W, LEDGE - 0.08, D, 0, 0.06, 0);
  k.box(k.m('ironwork', COL.black, FACE), W - 0.04, 0.06, D - 0.04, 0, 0, 0);
  k.box(k.m('ironwork', [0x6a4a5a, 0x4a3450, 0x2a2038], FACE), 0.01, 0.6, 0.004, 0, 0.12, D / 2 + 0.001);
  for (const s of [-1, 1]) k.box(k.m('brass', COL.brass, ROUND), 0.015, 0.08, 0.02, s * 0.04, 0.52, D / 2 + 0.01);
  k.box(stone, W + 0.04, 0.04, D + 0.04, 0, LEDGE - 0.04, 0);
  // 接水盘（前沿，格栅一道道）
  const tz = D / 2 - 0.08;
  k.box(steel, 0.5, 0.03, 0.14, 0, LEDGE, tz);
  for (let i = 0; i < 9; i++)
    k.box(k.m('ironwork', COL.dark, { ...TOP, edge: 0 }), 0.006, 0.004, 0.12, -0.22 + i * 0.055, LEDGE + 0.03, tz);
  // 木垫座 + 水桶
  const jy = LEDGE + 0.12;
  k.box(k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE), 0.36, 0.12, 0.3, 0, LEDGE, -0.06);
  const water = k.m('clothTeal', [0xa8dcf8, 0x78b4e8, 0x3a68a8], { ...ROUND, lightUp: 0.8, convex: 0.5 });
  const glass = k.m('clothTeal', [0xe0f4ff, 0xb8d8f0, 0x6a88b8], { ...ROUND, lightUp: 0.9, convex: 0.6 });
  k.cyl(glass, 0.16, 0.44, 0, jy, -0.06, 18);
  k.cyl(water, 0.162, 0.3, 0, jy + 0.01, -0.06, 18);
  k.geo(
    k.glow('glass', 0xf0fcff),
    new THREE.TorusGeometry(0.162, 0.006, 4, 20).rotateX(Math.PI / 2).translate(0, jy + 0.31, -0.06),
  );
  for (const y of [0.06, 0.4])
    k.cyl(k.m('clothBlue', [0x5a7ad8, 0x3a52a8, 0x22285e], ROUND), 0.165, 0.02, 0, jy + y, -0.06, 18);
  k.cyl(k.m('clothBlue', COL.blue, ROUND), 0.08, 0.05, 0, jy + 0.44, -0.06, 12);
  for (const [x, y] of [
    [-0.06, 0.14],
    [0.05, 0.2],
    [-0.02, 0.24],
    [0.08, 0.1],
  ] as const)
    k.disc(k.glow('glass', 0xe8f8ff), 0.008, 0.004, x, jy + y, 0.103, 8);
  // 龙头 + 压把（桶前）
  k.cylX(chrome, 0.018, 0.04, 0, jy + 0.06, 0.12, 8);
  k.box(chrome, 0.03, 0.03, 0.08, 0, jy + 0.04, 0.12);
  k.cyl(chrome, 0.012, 0.04, 0, jy + 0.0, 0.15, 8);
  k.box(k.m('clothBlue', COL.blue, ROUND), 0.02, 0.07, 0.02, 0, jy + 0.07, 0.15);
  // 杯筒（右）：透明筒 + 倒扣的纸杯从下口露出来
  k.cyl(glass, 0.05, 0.38, 0.29, LEDGE + 0.06, -0.08, 12);
  for (let i = 0; i < 7; i++)
    k.cyl(k.m('clothWhite', COL.white, ROUND), 0.043, 0.05, 0.29, LEDGE + 0.06 + i * 0.05, -0.08, 12);
  k.cyl(k.m('metal', COL.steel, ROUND), 0.055, 0.06, 0.29, LEDGE, -0.08, 12);
  // 柠檬篮（左）
  k.cyl(k.m('wood', [0xe8c898, 0xc0a078, 0x6a5068], ROUND), 0.08, 0.06, -0.28, LEDGE, -0.05, 12);
  for (const [x, z] of [
    [-0.3, -0.06],
    [-0.25, -0.03],
    [-0.28, -0.08],
  ] as const)
    k.geo(
      k.m('flowerYellow', COL.yellow, ROUND),
      new THREE.SphereGeometry(0.03, 8, 6).scale(1.2, 1, 1).translate(x, LEDGE + 0.07, z),
    );
  const root = k.done('stage-water');
  root.userData.ledge = LEDGE + 0.03;
  root.userData.front = tz;
  return root;
}
