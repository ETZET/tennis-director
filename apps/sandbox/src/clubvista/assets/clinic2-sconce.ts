// 门诊 · 壁灯（MAP-3，换掉立在墙头上的小台灯 clinic2-wall-lamp —— 评判 B：墙头一颗颗"鸡蛋"）：钉在高墙（外墙 2.6 米）上，
// 一块竖的铜底板 + 一根往外伸的短臂 + 一只朝上开口的半筒灯罩（奶白、正面一条铜边）。一眼是"墙上的灯"，不是摆在墙头的东西。
// 白天灯罩是奶白（toon 有明暗）；夜里（userData.night）罩子换暖黄自发光，往屋里（+z）1.4 米投一圈 3.4 米的暖光。
// 0.4 × 0.5 × 0.3 米（4.4 × 5.6 × 3.3 设计纹素）。原点 = 底板背面的下沿中心（挂在墙上：y = 挂多高、z = 墙面）。变体：无。三角形 ≈ 90。
import * as THREE from 'three';
import { LAMP_AMBER, nightLight } from '../../clubsite/daylight/night';
import type { AssetCtx } from '../ctx';
import { FACE, GLOW, kit, ROUND } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const copper = k.m('brass', [0xe8a874, 0xb87856, 0x5e4062], { ...FACE, edge: 0.4 });
  const shadeDay = k.m('clothWhite', [0xfcf2de, 0xe2d4c2, 0x8a80a2], { ...ROUND, convex: 0.15, edge: 0.4 });
  const shadeNight = ctx.mat('flowerYellow', { ...GLOW, ramp: [0xffda8e, 0xffda8e, 0xffda8e], emissive: 0x2a1c06 });

  // 底板：竖的小铜片（贴墙）
  k.box(copper, 1.8, 3.6, 0.5, 0, 0, 0.25);
  // 短臂：从底板中间往外伸 1.4 纹素
  k.box(copper, 0.7, 0.7, 1.4, 0, 1.6, 1.1);
  // 灯罩：朝上开口的半筒（前半圈，轴竖直），宽 4.4、高 2.8（2 屏幕行），前沿一条铜边
  const y0 = 2.0;
  const h = 2.0 * R;
  k.geo(
    shadeDay,
    new THREE.CylinderGeometry(2.2, 1.6, h, 8, 1, true, -Math.PI / 2, Math.PI).translate(0, y0 + h / 2, 0.6),
  );
  k.geo(shadeDay, new THREE.CircleGeometry(1.6, 8, 0, Math.PI).rotateX(Math.PI / 2).translate(0, y0, 0.6));
  k.box(copper, 4.4, 0.5, 0.5, 0, y0 + h - 0.25, 2.65);

  const root = k.done('clinic2-sconce');
  const shade = root.children.find((c) => (c as THREE.Mesh).material === shadeDay) as THREE.Mesh;
  root.userData.night = nightLight(root, {
    glow: [[shade, shadeDay, shadeNight]],
    spots: [{ at: [0, 0, 1.4], r: 3.4, h: 3.4, c: LAMP_AMBER, k: 0.9 }],
  });
  return root;
}
