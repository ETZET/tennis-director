// 门诊 · 体能室的击球网（CLINIC-SPACE，北墙前，朝南）：一副深色的钢管方框（脚往前伸），中间绷着一整块深靛的网（不画网眼：
// 细网在近镜头下是一片噪点，用一块安静的深色 + 四角一纹素的亮扣），网中间一个奶白的方靶、靶心一块明黄；网脚下滚着三颗网球。
// 1.62 × 1.9 × 0.63 米（18 × 21 × 7 设计纹素）。三角形 ≈ 200。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const tube = k.m('ironwork', [0x6a6a90, 0x4a4a70, 0x2a2a48], { ...ROUND, edge: 0.5 });
  const net = k.m('ironwork', [0x4a4c84, 0x3a3c70, 0x262846], { ...FACE, edge: 0.15, convex: 0 });
  const clip = k.m('metal', [0xe0e4f0, 0xb0b4cc, 0x5a5e8a], FACE);
  const target = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], { ...FACE, lightUp: 0.8 });
  const bull = k.m('flowerYellow', [0xffe060, 0xe0b040, 0x7a5a50], { ...FACE, lightUp: 0.8 });
  const ball = k.m('ball', [0xe8ff50, 0xc4dc40, 0x6a8a5a], ROUND);
  const H = 15 * R;
  // 框：两根立柱、顶梁、底梁；两只脚往前伸
  for (const sx of [-1, 1]) {
    k.box(tube, 1, H, 1, sx * 8.5, 0, 0);
    k.box(tube, 1, 1, 7, sx * 8.5, 0, 2);
  }
  k.box(tube, 18, 1, 1, 0, H - 1, 0);
  k.box(tube, 16, 1, 1, 0, 0.6, 0);
  // 网面 + 四角的扣
  k.box(net, 16, H - 2.6, 0.4, 0, 1.6, -0.2);
  for (const sx of [-1, 1]) for (const yy of [2, H - 2]) k.face(clip, 1, R, sx * 7.4, yy - R / 2, 0.06);
  // 方靶 6 × 4 行，靶心 2 × 1.4 行
  k.face(target, 6, 4 * R, 0, 6 * R, 0.08);
  k.face(bull, 2, 1.4 * R, 0, 7.3 * R, 0.1);
  // 网脚下的球
  for (const [x, z] of [
    [-3, 1.6],
    [-1.8, 2.6],
    [4.2, 1.8],
  ])
    k.cyl(ball, 0.75, 1.3, x, 0, z, 8);
  return k.done('clinic-hit-net');
}
