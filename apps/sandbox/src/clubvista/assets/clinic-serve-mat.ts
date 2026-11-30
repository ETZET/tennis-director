// 门诊 · 录像分析室的发球区地胶（CLINIC-SPACE，"X 光"那张床的翻版：病人站在上面挥拍，摄像机对着他拍）：
// 一块铺在地上的硬地蓝（外圈一道 2 纹素的外场绿边），南头一条白底线 + 中点，北头一道发球线；底线中点两边两个明黄的脚印（站位），
// 东北角一只橙色的小锥桶。平铺（noBlock），长边沿 z。2.0 × 0.3 × 3.24 米（22 × 0.4 × 36 设计纹素；锥桶 0.27 米高）。三角形 ≈ 90。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  // 场地用中心球场自己的两种材质（同一套硬地的元素和颜色，读得出是一小块球场）
  const edge = ctx.mat('courtOut', { edge: 0.1 });
  const court = ctx.mat('courtIn', { edge: 0.05 });
  const line = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], { ...TOP, edge: 0, convex: 0 });
  const foot = k.m('flowerYellow', [0xffe060, 0xe0b040, 0x7a5a50], { ...TOP, edge: 0, convex: 0 });
  const cone = k.m('toolOrange', [0xffa060, 0xe07448, 0x744054], ROUND);
  k.box(edge, 22, 0.25, 36, 0, 0, 0);
  k.box(court, 18, 0.3, 32, 0, 0, 0);
  // 底线（南头）+ 中点、发球线（北头）、两条边线
  k.box(line, 18, 0.36, 1, 0, 0, 14.5);
  k.box(line, 1, 0.36, 1.6, 0, 0, 13.2);
  k.box(line, 18, 0.36, 1, 0, 0, -13);
  for (const sx of [-1, 1]) k.box(line, 1, 0.36, 32, sx * 8.5, 0, 0);
  // 站位的两个脚印（底线北边）
  for (const sx of [-1, 1]) {
    k.box(foot, 1.4, 0.4, 2.6, sx * 1.8, 0, 11.4);
    k.box(foot, 1.0, 0.4, 0.8, sx * 1.8, 0, 9.6);
  }
  k.cyl(cone, 1.2, 0.4, 7.2, 0.3, -11.6, 8);
  k.geo(cone, new THREE.ConeGeometry(0.9, 2.4, 6).translate(7.2, 1.9, -11.6));
  return k.done('clinic-serve-mat');
}
