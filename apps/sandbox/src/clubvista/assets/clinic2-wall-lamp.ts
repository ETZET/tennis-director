// 门诊 · 室内夜灯：立在隔墙墙头 / 柜顶上的一盏小台灯（铜色的矮圆座 + 一节短颈 + 一只往下张开的奶白布灯罩，罩顶一颗铜钮）。
// 白天灯罩是奶白（照 toon，有明暗）；夜里（userData.night，clubsite/daylight 天黑调）换成发光的暖黄，
// 往屋里（+z）1.2 米投一个暖琥珀的光斑（r 3.2 米）——摆在北墙根 / 墙头时照到屋里的地。
// 0.34 × 0.45 × 0.34 米（3.8 × 5 × 3.8 设计纹素）。原点 = 底面中心（放在墙头时 y = 墙高）。变体：无。三角形 104。
// 钩子：userData.night（nightLight：setOn 换灯罩材质、pools 一个光斑）。
import * as THREE from 'three';
import { LAMP_AMBER, nightLight } from '../../clubsite/daylight/night';
import type { AssetCtx } from '../ctx';
import { GLOW, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const copper = k.m('brass', [0xe09c6c, 0xb47054, 0x5e4062], { ...ROUND, edge: 0.45 });
  const copperTop = k.m('brass', [0xeaaa78, 0xbe7c5c, 0x644666], TOP);
  // 灯罩：白天奶白（亮档 L ≈ 238），夜里暖黄自发光
  const shadeDay = k.m('clothWhite', [0xfaf0dc, 0xe0d2c0, 0x8a80a2], { ...ROUND, convex: 0.2, edge: 0.45 });
  const shadeNight = ctx.mat('flowerYellow', { ...GLOW, ramp: [0xffd88a, 0xffd88a, 0xffd88a], emissive: 0x2a1c06 });

  // 圆座 + 短颈
  k.cyl(copper, 1.5, 0.6, 0, 0, 0, 8);
  k.cyl(copperTop, 0.8, 0.3, 0, 0.6, 0, 6);
  k.box(copper, 0.8, 1.2, 0.8, 0, 0.9, 0);
  // 灯罩（往下张开的截锥 + 罩顶一片）+ 铜钮
  const y0 = 2.1;
  const h = 2.5;
  k.geo(shadeDay, new THREE.CylinderGeometry(1.1, 1.9, h, 8, 1, true).translate(0, y0 + h / 2, 0));
  k.geo(shadeDay, new THREE.CircleGeometry(1.1, 8).rotateX(-Math.PI / 2).translate(0, y0 + h, 0));
  k.box(copper, 0.6, 0.4, 0.6, 0, y0 + h, 0);

  const root = k.done('clinic2-wall-lamp');
  const shade = root.children.find((c) => (c as THREE.Mesh).material === shadeDay) as THREE.Mesh;
  root.userData.night = nightLight(root, {
    glow: [[shade, shadeDay, shadeNight]],
    spots: [{ at: [0, 0, 1.2], r: 3.2, h: 3.2, c: LAMP_AMBER, k: 0.9 }],
  });
  return root;
}
