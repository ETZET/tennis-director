// 门诊 · 安静室的暗落地灯：一只铜色的重圆底座、一根细杆（1 纹素见方，不更细）、杆顶一只往下张开的布灯罩。
// 灯罩一直是开着的：罩身是暖的暗琥珀（发光色，但暗），罩口下沿一圈亮琥珀（光从下面漏出来），罩顶露出里面更暗的一圈。
// 夜里（userData.night，clubsite/daylight 天黑调）：罩身换成更亮的琥珀 + 一点自发光，灯下一个小的暗光斑（r 1.8 米、强度 0.6）。
// 0.41 × 1.44 × 0.41 米（4.6 × 16 × 4.6 设计纹素）。原点 = 底面中心。变体：无。三角形 120。
// 钩子：userData.night（nightLight：setOn 换罩身材质、pools 一个光斑）。
import * as THREE from 'three';
import { LAMP_AMBER, nightLight } from '../../clubsite/daylight/night';
import type { AssetCtx } from '../ctx';
import { GLOW, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const brass = k.m('brass', [0xc8946a, 0x9c6c58, 0x54405e], { ...ROUND, edge: 0.45 });
  const brassTop = k.m('brass', [0xd4a074, 0xa87660, 0x5a4462], TOP);
  // 灯罩：暗琥珀（L ≈ 122，比亮着的落地灯暗得多）；罩口一圈亮琥珀；罩顶里面一圈更暗
  const shadeDay = k.glow('toolOrange', 0xb4703e);
  const shadeNight = ctx.mat('toolOrange', { ...GLOW, ramp: [0xe8984c, 0xe8984c, 0xe8984c], emissive: 0x2a1406 });
  const rim = k.glow('flowerYellow', 0xffc874);
  const inner = k.glow('toolOrange', 0x7a4630);

  // 底座（矮圆盘 + 一个小台）+ 杆
  k.cyl(brass, 2, 0.6, 0, 0, 0, 8);
  k.cyl(brassTop, 0.9, 0.5, 0, 0.6, 0, 6);
  k.box(brass, 1, 9.6, 1, 0, 1.1, 0);
  // 灯罩：往下张开的截锥（没顶没底），罩顶一片暗圆，罩口一圈亮的
  // 罩口那圈亮的高 R（竖直面上 1 屏幕行），再矮就在 45° 下看不见了
  const R = k.R;
  const y0 = 10.4;
  const h = 3.6;
  k.geo(shadeDay, new THREE.CylinderGeometry(1.2, 2.2, h, 8, 1, true).translate(0, y0 + R + h / 2, 0));
  k.geo(inner, new THREE.CircleGeometry(1.2, 8).rotateX(-Math.PI / 2).translate(0, y0 + R + h, 0));
  k.geo(rim, new THREE.CylinderGeometry(2.2, 2.25, R, 8, 1, true).translate(0, y0 + R / 2, 0));
  k.box(brass, 0.6, 0.6, 0.6, 0, y0 + R + h, 0); // 罩顶的小钮

  const root = k.done('clinic2-dim-lamp');
  const shade = root.children.find((c) => (c as THREE.Mesh).material === shadeDay) as THREE.Mesh;
  root.userData.night = nightLight(root, {
    glow: [[shade, shadeDay, shadeNight]],
    spots: [{ at: [0, 0, 0.3], r: 1.8, h: 1.6, c: LAMP_AMBER, k: 0.6 }],
  });
  return root;
}
