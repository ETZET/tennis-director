// 穿线机的近景（专门的一幕"查拍子 / 穿线"用，ART-STAGE）：世界里那台（clubhouse 的 stringing-machine：俱乐部蓝的立柱、深靛转台、
// 蓝色拉线头）的近景版，镜头从斜上方往下看（俯角 49°）——
//   落地的十字脚 + 俱乐部蓝立柱，立柱半腰一只工具盘（锥子、钳子、剪子、一卷线）；
//   深靛转台：一圈刻度（每 15° 一道、每 90° 一道长的）、锁紧的小红把；
//   转台上一根顺着拍子的支撑梁，两头各一只 V 形托（拍头、拍喉），两边两只侧托（软垫）；梁下两只银色固定夹（夹口、拧钮）；
//   右后方立着拉线头：盒子、斜着朝镜头的张力表盘（奶白盘面、一圈刻度、红针）、夹线的钳口、摇柄。
// 原点 = 转台正下方的地面，拍子躺在 userData.bed（米）高的托上，拍头中心 = (0, bed, 0)，拍柄朝 −z。
// 1.1 × 1.25 × 1.0 米。三角形 ≈ 1.5 千（只在一幕里用）。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, FACE, ROUND, sk, TOP } from './stage-kit';

const BED = 0.95;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const body = k.m('counter', COL.club, { ...FACE, convex: 0.35 });
  const bodyTop = k.m('counter', COL.club, { ...TOP, convex: 0.3 });
  const indigo = k.m('ironwork', [0x5a5e9a, 0x40447e, 0x262a52], { ...TOP, convex: 0.2 });
  const tick = k.m('clothWhite', [0xe8eaf8, 0xb8bcd8, 0x6a6e9a], { ...TOP, edge: 0 });
  const steel = k.m('metal', COL.chrome, { ...ROUND, convex: 0.5 });
  const steelF = k.m('metal', COL.steel, { ...FACE, convex: 0.4 });
  const black = k.m('ironwork', COL.black, ROUND);
  const pad = k.m('clothTeal', [0x5a5e8a, 0x44486e, 0x2a2c4a], ROUND);
  const red = k.m('clothRed', COL.red, ROUND);
  // 十字脚 + 立柱
  k.box(body, 0.9, 0.05, 0.1, 0, 0, 0);
  k.box(body, 0.1, 0.05, 0.9, 0, 0, 0);
  for (const [x, z] of [
    [0.44, 0],
    [-0.44, 0],
    [0, 0.44],
    [0, -0.44],
  ] as const)
    k.cyl(black, 0.03, 0.03, x, 0, z, 8);
  k.box(body, 0.14, BED - 0.2, 0.14, 0, 0.05, 0);
  k.box(bodyTop, 0.22, 0.05, 0.22, 0, BED - 0.2, 0);
  // 工具盘（立柱半腰，朝镜头）：锥子、钳子、剪子、一卷线
  k.box(steelF, 0.34, 0.02, 0.18, 0.0, 0.5, 0.16);
  k.box(steelF, 0.34, 0.05, 0.01, 0.0, 0.5, 0.25);
  k.cylX(k.m('wood', COL.wood, ROUND), 0.012, 0.08, -0.1, 0.535, 0.16, 6);
  k.cylX(steel, 0.004, 0.07, -0.025, 0.535, 0.16, 4);
  k.geo(
    k.m('clothBlue', COL.blue, ROUND),
    new THREE.BoxGeometry(0.1, 0.015, 0.025).rotateY(0.5).translate(0.05, 0.53, 0.18),
  );
  k.disc(k.m('clothTeal', COL.lime, ROUND), 0.04, 0.03, 0.12, 0.56, 0.16, 12);
  // 转台（深靛圆盘）+ 一圈刻度 + 锁紧小红把
  const ty = BED - 0.15;
  k.cyl(indigo, 0.3, 0.04, 0, ty, 0, 32);
  k.cyl(k.m('ironwork', [0x6a6eaa, 0x50548e, 0x30345e], TOP), 0.24, 0.045, 0, ty, 0, 28);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const L = i % 6 ? 0.025 : 0.05;
    k.geo(tick, new THREE.BoxGeometry(0.008, 0.004, L).translate(0, ty + 0.042, -(0.3 - 0.006 - L / 2)).rotateY(a));
  }
  k.box(red, 0.08, 0.02, 0.02, 0.33, ty + 0.01, 0.06);
  k.cyl(red, 0.018, 0.04, 0.37, ty, 0.06, 8);
  // 支撑梁（顺 z）+ 两头的 V 托（拍头 +z、拍喉 −z）+ 两边侧托
  const by = ty + 0.045;
  k.box(steelF, 0.07, 0.05, 0.78, 0, by, -0.03);
  const vMount = (z: number) => {
    k.box(steelF, 0.05, BED - by - 0.02, 0.05, 0, by + 0.05, z);
    k.geo(pad, new THREE.BoxGeometry(0.03, 0.05, 0.04).rotateZ(0.6).translate(-0.022, BED - 0.005, z));
    k.geo(pad, new THREE.BoxGeometry(0.03, 0.05, 0.04).rotateZ(-0.6).translate(0.022, BED - 0.005, z));
  };
  vMount(0.25);
  vMount(-0.25);
  for (const s of [-1, 1]) {
    k.box(steelF, 0.34, 0.03, 0.05, s * 0.17, by + 0.02, 0.0);
    k.box(steelF, 0.03, BED - by - 0.02, 0.04, s * 0.2, by + 0.02, 0.0);
    k.box(pad, 0.035, 0.05, 0.06, s * 0.2, BED - 0.035, 0.0);
  }
  // 两只固定夹（梁下的滑杆上）：银色夹块、夹口一道缝、黑色拧钮
  for (const [x, z] of [
    [-0.08, 0.11],
    [0.09, -0.08],
  ] as const) {
    k.box(steelF, 0.06, 0.06, 0.05, x, BED - 0.075, z);
    k.box(k.m('ironwork', COL.black, FACE), 0.062, 0.008, 0.052, x, BED - 0.035, z);
    k.cyl(black, 0.02, 0.05, x, BED - 0.13, z, 8);
  }
  // 拉线头（右后方）：立柱、盒子、斜着朝镜头的表盘、钳口、摇柄
  const hx = 0.37;
  const hz = -0.2;
  k.box(body, 0.09, 0.2, 0.09, hx, ty - 0.05, hz);
  k.box(body, 0.2, 0.22, 0.26, hx, ty + 0.13, hz);
  k.box(k.m('counter', COL.club, { ...TOP, convex: 0.3 }), 0.2, 0.02, 0.26, hx, ty + 0.35, hz);
  // 钳口朝拍子（−x）
  k.box(steelF, 0.08, 0.05, 0.05, hx - 0.13, BED - 0.01, hz);
  k.box(k.m('ironwork', COL.black, FACE), 0.03, 0.055, 0.008, hx - 0.17, BED - 0.01, hz);
  // 摇柄（右侧）
  k.cylX(steel, 0.012, 0.12, hx + 0.16, ty + 0.25, hz, 6);
  k.cyl(k.m('clothRed', COL.red, ROUND), 0.02, 0.07, hx + 0.22, ty + 0.25, hz, 8);
  const dial = new THREE.Group();
  {
    const q = sk(ctx);
    q.disc(q.m('ironwork', COL.black, ROUND), 0.11, 0.03, 0, 0, 0, 20);
    q.disc(q.m('clothWhite', COL.paper, { ...FACE, lightUp: 1 }), 0.095, 0.01, 0, 0, 0.018, 20);
    const ink = q.m('ironwork', COL.ink, { ...FACE, edge: 0 });
    for (let i = 0; i <= 20; i++) {
      const a = -2.4 + (i / 20) * 4.8;
      const L = i % 5 ? 0.012 : 0.024;
      q.geo(ink, new THREE.BoxGeometry(0.006, L, 0.004).translate(0, 0.08 - L / 2, 0.024).rotateZ(-a));
    }
    // 绿的一段（常用的磅数）、红针、针轴
    for (let i = 0; i < 5; i++) {
      const a = -0.3 + i * 0.15;
      q.geo(
        q.glow('glass', 0x6ad48a),
        new THREE.BoxGeometry(0.014, 0.008, 0.004).translate(0, 0.088, 0.024).rotateZ(-a),
      );
    }
    q.geo(
      q.m('clothRed', COL.red, FACE),
      new THREE.BoxGeometry(0.008, 0.075, 0.004).translate(0, 0.032, 0.028).rotateZ(-0.35),
    );
    q.disc(q.m('brass', COL.brass, ROUND), 0.012, 0.01, 0, 0, 0.03, 8);
    dial.add(q.done('dial'));
  }
  dial.position.set(hx, ty + 0.26, hz + 0.135);
  dial.rotation.x = -0.75;
  dial.name = 'tension-dial';
  const root = k.done('stage-stringer');
  root.add(dial);
  root.userData.bed = BED;
  root.userData.dial = dial;
  return root;
}
