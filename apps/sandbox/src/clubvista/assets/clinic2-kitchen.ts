// 门诊 · 小厨房的料理台（做"吃的保守药"：冰镇柠檬水、闪电香蕉、饼干）：一整面靠北墙的台子，背贴墙（−z）、正面朝镜头。
// 台子分三段：西段一个两眼的小灶（深色灶面，东边那眼上坐一只钢锅；台下是烤箱门：深色小窗 + 一根横把手，上面两只旋钮）；
// 中段浅灰石台面上一盘香蕉（三根黄的弯香蕉，这件唯一最鲜艳的点）+ 一摞饼干（浅棕圆片）+ 一只装着柠檬水的玻璃壶（淡黄）；
// 东段一个水槽（钢沿 + 深的槽 + 鹅颈龙头）。中段、东段台下是鼠尾草绿的柜门（门缝、小把手），中段多一排抽屉。
// 台面后面一块浅薄荷灰的挡水墙砖；墙上（台面上方）一根钢横杆，挂一只平底锅、一只小奶锅、一把木铲（都沿 x 排开，朝镜头）。
// 台面、灶面、水槽不接投影（贴着北墙，墙和横杆的影子落上去会把吃的盖住）。
// 2.6 × 1.85 × 0.65 米（29 × 20.6 × 7.2 设计纹素；台面高 0.95 米 = 10.6 纹素，横杆 1.8 米）。原点 = 底面中心（台子前后的正中）。
// 变体：无。钩子：无。三角形 592（锅、壶、饼干都是没底的圆柱 + 顶片，省掉看不见的底）。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, type Kit, kit, ROUND, TOP } from './clinic-kit';

/** 朝上的圆片，中心 (x, y, z) 纹素 */
const circleUp = (k: Kit, m: THREE.Material, r: number, x: number, y: number, z: number, seg = 8) =>
  k.geo(m, new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2).translate(x, y, z));
/** 朝镜头的圆片 */
const circleFace = (k: Kit, m: THREE.Material, r: number, x: number, y: number, z: number, seg = 8) =>
  k.geo(m, new THREE.CircleGeometry(r, seg).translate(x, y, z));
/** 没有底的圆柱（底面看不见，省三角形）：侧面 + 顶上一片圆 */
const can = (k: Kit, m: THREE.Material, r: number, h: number, x: number, y: number, z: number, seg = 8, lid = m) => {
  k.cyl(m, r, h, x, y, z, seg, true);
  circleUp(k, lid, r, x, y + h, z, seg);
};
/** 朝镜头的圆盘（锅）：一圈侧面 + 正面一片圆（背面贴墙看不见） */
const pan = (k: Kit, m: THREE.Material, r: number, th: number, x: number, y: number, z: number, seg = 8) => {
  k.geo(m, new THREE.CylinderGeometry(r, r, th, seg, 1, true).rotateX(Math.PI / 2).translate(x, y, z));
  circleFace(k, m, r, x, y, z + th / 2, seg);
};

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  // 柜身：鼠尾草绿（主面 L ≈ 150 / 124 / 72，暗档偏冷靛）
  const cab = k.m('clothTeal', [0x86ae96, 0x628c82, 0x34506a], { ...FACE, edge: 0.45 });
  const seam = k.m('ironwork', [0x4e5a6e, 0x3a4260, 0x22263e], FACE);
  // 台面：浅灰紫的石台面（L ≈ 199 / 163 / 92）——冷一点，暖色的饼干、黄香蕉才跳得出来
  const top = k.m('stucco', [0xcac8d6, 0xa6a4bc, 0x5c5a82], { ...TOP, edge: 0.4, noShadowReceive: true });
  const tile = k.m('stucco', [0xc8d4cc, 0xa6b2b4, 0x5a6084], { ...FACE, edge: 0.3 });
  const tileLine = k.m('stucco', [0xaebab6, 0x8e98a2, 0x4a4e74], FACE);
  const steel = k.m('metal', [0xc8ccdc, 0x9aa0b8, 0x4e5280], { ...ROUND, edge: 0.4 });
  const steelFlat = k.m('metal', [0xbcc0d0, 0x9096b0, 0x4a4e7c], { ...TOP, edge: 0.4, noShadowReceive: true });
  const basin = k.m('ironwork', [0x7a7e98, 0x5e627e, 0x34365a], { ...TOP, noShadowReceive: true });
  const cook = k.m('ironwork', [0x5c5c7c, 0x464664, 0x26263e], { ...TOP, edge: 0.45, noShadowReceive: true });
  const ring = k.m('ironwork', [0x3a3a56, 0x2e2e48, 0x1a1a30], { ...TOP, noShadowReceive: true });
  const iron = k.m('ironwork', [0x4c4c6c, 0x38385a, 0x22223c], { ...ROUND, edge: 0.45 });
  const ironIn = k.m('ironwork', [0x6a6a8a, 0x52527a, 0x2c2c4c], { ...FACE, edge: 0 });
  const oven = k.m('metal', [0xd6d6dc, 0xaaaab8, 0x5a5a84], { ...FACE, edge: 0.45 });
  const glassDark = k.m('ironwork', [0x3a3c5e, 0x2c2e4c, 0x1c1c34], FACE);
  const spoon = k.m('wood', [0xd29a66, 0xae7656, 0x5e4068], { ...FACE, edge: 0.4 });
  const plate = k.m('clothWhite', [0xf8f4ee, 0xd8d4e0, 0x82809f], { ...ROUND, edge: 0.4 });
  // 香蕉：这件唯一的鲜艳色（亮档 L ≈ 208）
  const banana = k.m('flowerYellow', [0xffd23c, 0xeaaa24, 0x8a6a44], { ...ROUND, convex: 0.3 });
  const stem = k.m('wood', [0x7a5a3c, 0x5c4234, 0x34283a], ROUND);
  const cookie = k.m('straw', [0xe4b47e, 0xc68e5c, 0x70506a], { ...ROUND, edge: 0.45 });
  const chip = k.m('wood', [0x7a4e3a, 0x5c3a34, 0x30243a], FACE);
  const lemon = k.m('flowerYellow', [0xf4e08a, 0xd8c070, 0x8a8090], { ...ROUND, edge: 0.4 });
  const glass = k.m('glass', [0xe4f2f2, 0xbcd6de, 0x6a8aa6], { ...ROUND, edge: 0.4 });

  // 台面上沿（纹素）：踢脚 → 柜身 → 台面
  const Y = 10.6;
  const FZ = 2.8; // 柜身正面
  const fz = FZ + 0.03; // 正面上的缝、门
  k.face(seam, 28, 0.8, 0, 0, 2);
  k.box(cab, 28.4, 9, 6.2, 0, 0.8, -0.3);
  k.box(top, 29, 0.8, 7.2, 0, Y - 0.8, 0);
  // 段与段之间的竖缝（x = ±5）
  for (const x of [-5, 5]) k.face(seam, 0.5, 9, x, 0.8, fz);

  // ── 挡水墙砖（台面后面贴墙，4 行高）：两道横缝
  const bh = 4 * R;
  k.box(tile, 28.4, bh, 0.4, 0, Y, -3.4);
  for (let j = 1; j < 3; j++) k.face(tileLine, 28.4, 0.5 * R, 0, Y + j * (bh / 3) - 0.25 * R, -3.18);

  // ── 西段：小灶（x −14 … −5）：灶面一块深色板（顶 + 前沿）、两眼灶圈
  const sx = -9.6;
  k.flat(cook, 8.6, 6.2, sx, Y + 0.3, 0.2);
  k.face(cook, 8.6, 0.3, sx, Y, 3.31);
  for (const x of [sx - 2.3, sx + 2.3]) circleUp(k, ring, 1.9, x, Y + 0.32, 0.6);
  circleUp(k, steelFlat, 0.7, sx - 2.3, Y + 0.34, 0.6, 6);
  // 东边那眼上一只钢锅（锅身 + 锅盖 + 盖钮 + 两只耳）
  const px = sx + 2.3;
  can(k, steel, 2, 2.6, px, Y + 0.32, 0.6, 8, steelFlat);
  k.box(iron, 0.9, 0.7, 0.9, px, Y + 2.92, 0.6);
  for (const s of [-1, 1]) k.face(iron, 0.8, 0.6, px + s * 2.3, Y + 2, 1.8);
  // 灶下：两只旋钮 + 烤箱门（浅金属门、深色小窗、横把手）
  for (const x of [sx - 2.4, sx + 2.4]) k.face(iron, 1, 1, x, 8.4, FZ + 0.3);
  k.face(oven, 8.6, 6.4, sx, 1.4, fz);
  k.face(glassDark, 5.6, 3 * R, sx, 2.6, fz + 0.02);
  k.box(steel, 6, 0.6, 0.6, sx, 6.8, FZ + 0.3);

  // ── 中段：抽屉一排 + 两扇门；台面上一盘香蕉、一摞饼干、一壶柠檬水
  k.face(seam, 9.5, 0.5 * R, 0, 7.6, fz);
  k.face(seam, 0.5, 6.8, 0, 0.8, fz);
  for (const x of [-2.5, 2.5]) k.face(steel, 2, 0.5 * R, x, 8.4, FZ + 0.3);
  for (const x of [-1, 1]) k.face(steel, 0.6, 1.8, x, 4.6, FZ + 0.3);
  // 一盘香蕉（白盘子 + 三根弯香蕉沿 x 躺着，往东挤成一把、蒂在东头，西头三个深色的尖）
  const bx = -2.3;
  const bz = 0.6;
  can(k, plate, 2.9, 0.4, bx, Y, bz);
  // 三根像手指一样张开：西头的尖一高一低，屏幕上读成三道月牙
  const sy = Y + 2; // 蒂的高度
  [
    [-1, 0.2, 2.2],
    [0, 1.2, 1.8],
    [1, 2.1, 1.2],
  ].forEach(([dz, tipY, sag]) => {
    const c = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(bx - 2.7, Y + 1 + tipY, bz + dz),
      new THREE.Vector3(bx - 0.4, Y + 1.6 - sag, bz + dz),
      new THREE.Vector3(bx + 2.2, sy, bz + dz * 0.3),
    );
    k.geo(banana, new THREE.TubeGeometry(c, 4, 0.65, 4, false));
    k.box(stem, 0.8, 0.8, 0.8, bx - 2.8, Y + 0.6 + tipY, bz + dz); // 尖
  });
  k.box(stem, 1.2, 1, 1.4, bx + 2.5, sy - 0.5, bz); // 蒂（一把共一个）
  // 一摞饼干（三片，一片片错开一点）+ 顶上一片的三粒巧克力
  const cx = 3.3;
  const cz = 1.5;
  [-0.2, 0.25, -0.05].forEach((dx, i) => {
    can(k, cookie, 1.4, 0.6, cx + dx, Y + i * 0.75, cz, 6);
  });
  for (const [dx, dz] of [
    [-0.5, -0.4],
    [0.5, 0.2],
    [-0.1, 0.6],
  ])
    k.flat(chip, 0.5, 0.5, cx + dx, Y + 2.27, cz + dz);
  // 柠檬水壶（下半截淡黄的水、上半截玻璃、壶里一片柠檬；东边一只把手、西边一只嘴）
  const jx = 1;
  const jz = -1.6;
  k.cyl(lemon, 1.3, 2.4, jx, Y, jz, 8, true);
  can(k, glass, 1.3, 1.2, jx, Y + 2.4, jz, 8);
  circleFace(k, banana, 0.6, jx - 0.2, Y + 1.3, jz + 1.32, 6);
  k.box(glass, 0.5, 2.4, 0.6, jx + 1.7, Y + 0.8, jz);
  k.box(glass, 0.8, 0.5, 0.6, jx + 1.5, Y + 3, jz);
  k.face(glass, 0.8, 0.5, jx - 1.5, Y + 3.2, jz + 0.6);

  // ── 东段：水槽（钢沿 + 深槽 + 槽里迎光的北壁）+ 鹅颈龙头；台下两扇门
  const wx = 9.6;
  k.flat(steelFlat, 7, 5, wx, Y + 0.2, 0);
  k.flat(basin, 5.8, 3.4, wx, Y + 0.24, 0.4);
  k.flat(steelFlat, 5.8, 0.6, wx, Y + 0.25, -1.5);
  k.box(steel, 0.8, 3.4, 0.8, wx, Y, -2.2);
  k.box(steel, 0.8, 0.8, 2.2, wx, Y + 3.4, -1.5);
  k.box(steel, 0.8, 0.8, 0.8, wx, Y + 2.6, -0.8);
  k.face(seam, 0.5, 9, wx, 0.8, fz);
  for (const x of [wx - 1, wx + 1]) k.face(steel, 0.6, 1.8, x, 6.2, FZ + 0.3);

  // ── 墙上：一根钢横杆（台面上方 0.85 米），挂一只平底锅、一只小奶锅、一把木铲（把手朝上，杆下一小截挂钩）
  const ry = 20;
  const rz = -3.1;
  k.box(steel, 18, 0.6, 0.6, 3, ry, rz);
  // 平底锅（深铁，大圆朝镜头 + 浅一点的锅底圈）
  const fx = -2;
  k.face(iron, 0.8, 4, fx, ry - 3.6, rz + 0.2);
  pan(k, iron, 2.3, 0.5, fx, ry - 5.8, rz + 0.1);
  circleFace(k, ironIn, 1.6, fx, ry - 5.8, rz + 0.37);
  // 小奶锅（钢）
  const sx2 = 3.4;
  k.face(steel, 0.7, 3.2, sx2, ry - 3, rz + 0.2);
  pan(k, steel, 1.6, 0.6, sx2, ry - 4.6, rz + 0.1);
  circleFace(k, steelFlat, 1.1, sx2, ry - 4.6, rz + 0.42);
  // 木铲（长柄 + 宽铲头）
  const sp = 8;
  k.face(spoon, 0.6, 4.4, sp, ry - 4, rz + 0.2);
  k.box(spoon, 2, 2.6 * R, 0.4, sp, ry - 4 - 2.6 * R, rz);
  for (const x of [fx, sx2, sp]) k.face(iron, 0.5, 0.8, x, ry - 0.5, rz + 0.32);

  return k.done('clinic2-kitchen');
}
