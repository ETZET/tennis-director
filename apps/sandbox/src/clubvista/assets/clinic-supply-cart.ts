// 门诊 · 理疗室的小推车（CLINIC-SPACE，两张床之间）：奶白的两层小车（钢框、四个深色小轮、一根推把），
// 上层：三卷肌贴（粉 / 蓝 / 肤色，朝镜头的圆盘）、一只喷雾瓶（青）、一把剪刀、一包纱布；下层：一摞叠好的白毛巾 + 一只蓝冰袋。
// 0.63 × 0.95 × 0.45 米（7 × 10.5 × 5 设计纹素）。三角形 ≈ 260。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const steel = k.m('metal', [0xd8dcec, 0xa0a6c2, 0x50548a], ROUND);
  const tray = k.m('clothWhite', [0xf6f2ea, 0xd6d2e0, 0x7c7aa0], { ...TOP, edge: 0.4 });
  const wheel = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], ROUND);
  const towel = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], FACE);
  const pack = k.m('clothBlue', [0x8cd4ff, 0x5aa8e8, 0x2e5ca0], TOP);
  const spray = k.m('clothTeal', [0x7cdccc, 0x46b0ac, 0x285e78], ROUND);
  const gauze = k.m('clothWhite', [0xffffff, 0xe8e4ee, 0x9a96b4], FACE);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.box(steel, 0.6, 8.6, 0.6, sx * 3, 0.8, sz * 2);
      k.cyl(wheel, 0.5, 0.8, sx * 3, 0, sz * 2, 6);
    }
  k.box(tray, 7, 0.6, 5, 0, 3, 0);
  k.box(tray, 7, 0.6, 5, 0, 8.2, 0);
  k.box(steel, 0.6, 2, 0.6, 3, 8.8, -2);
  k.box(steel, 0.6, 0.6, 4.6, 3, 10.4, 0);
  // 下层
  for (let j = 0; j < 3; j++) k.box(towel, 3.6, 0.8, 3, -1.4, 3.6 + j * 0.8, 0);
  k.box(pack, 2, 0.5, 2.4, 1.8, 3.6, 0.4);
  // 上层
  const y = 8.8;
  [
    [0xffa0c0, 0xe070a0, 0x704470],
    [0x6aa8f0, 0x3a78c8, 0x2a3c80],
    [0xf6c8a0, 0xd8a080, 0x7a5a70],
  ].forEach((c, i) => {
    k.disc(k.m('clothRed', c as [number, number, number], ROUND), 0.9, 1, -2.4 + i * 1.6, y + 0.9, -1.2, 8);
  });
  k.cyl(spray, 0.6, 2.2, 1.6, y, -1.2, 8);
  k.box(spray, 0.6, 0.6, 1, 1.6, y + 2.2, -0.9);
  k.box(steel, 1.8, 0.3, 0.6, -1.4, y, 1.2);
  k.box(gauze, 1.6, 0.6, 1.6, 1.2, y, 1.2);
  return k.done('clinic-supply-cart');
}
