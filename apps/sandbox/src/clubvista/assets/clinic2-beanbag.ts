// 门诊 · 安静室的软东西（一套暗玫瑰色，柔和、不鲜艳）：
// v0 懒人豆袋：一团软的（压扁的球，底下摊开、贴地平），后半截鼓起来当靠背，前半截正中压出一个窝；
//    顶上一道浅一点的缝线（一条弯的接缝）。1.09 × 0.79 × 0.99 米（12 × 8.8 × 11 设计纹素）。三角形 176。
// v1 两人矮软沙发：深色小脚、一整块座身，两只圆滚滚的扶手（侧板 + 顶上一根沿 z 的圆枕），两块坐垫、两块靠垫（软的方块，convex 出圆边），
//    靠背上一只小的浅奶色抱枕。1.62 × 0.86 × 0.78 米（18 × 9.6 × 8.7 设计纹素）。三角形 224。
// 原点 = 底面中心，正面（坐的那面）朝镜头（+z）。钩子：无。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND } from './clinic-kit';

/** 豆袋的形（纹素）：单位球 → 底摊开压平、后背鼓、前面压个窝 */
function bagGeo(rx: number, ry: number, rz: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 12, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const up = Math.max(0, y);
    // 底下 1/4 压平在地上，越往下越摊开
    let py = ry * Math.max(0, (y + 0.7) / 1.7);
    const spread = 1 + 0.2 * (1 - y) * 0.5;
    // 后背鼓起来，前面正中压个窝
    py += 0.3 * ry * Math.max(0, -z) * up;
    const d = Math.exp(-((x / 0.5) ** 2 + ((z - 0.2) / 0.45) ** 2));
    py -= 0.62 * ry * d * up;
    p.setXYZ(i, x * rx * spread, py, z * rz * spread);
  }
  g.computeVertexNormals();
  return g;
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  // 暗玫瑰（主面 L ≈ 165 / 127 / 72，暗档冷紫）
  const ramp: [number, number, number] = [0xcc9a9c, 0xa6747e, 0x5a4262];
  // 软面：光不太往上偏、亮档门槛高一点——朝上的面亮，窝的南坡和侧面落中间档，团的形才出得来
  const soft = k.m('clothRed', ramp, {
    lightUp: 0.3,
    bands: [-0.4, 0.55],
    noShadowReceive: true,
    convex: 0.3,
    edge: 0.45,
  });
  const seam = k.m('clothRed', [0xb2848c, 0x8e6272, 0x4a3656], { ...FACE, edge: 0 });

  if (ctx.variant === 1) {
    const face = k.m('clothRed', ramp, { ...FACE, convex: 0.3, edge: 0.45 });
    // 垫子朝镜头的竖面：照 FACE（光往上偏），不然太阳在后面时靠垫正面全落暗档，像个黑洞
    const cush = k.m('clothRed', [0xd2a2a2, 0xae7c84, 0x604668], { ...FACE, convex: 0.35, edge: 0.45 });
    const leg = k.m('ironwork', [0x4e4466, 0x3a3254, 0x221e36], FACE);
    const pillow = k.m('clothWhite', [0xf0e2d0, 0xccbcb8, 0x7a6a8a], { ...ROUND, convex: 0.35, edge: 0.4 });
    const W = 17.8;
    const D = 9.1;
    // 小脚 + 座身 + 靠背板
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) k.box(leg, 0.9, 0.8, 0.9, sx * (W / 2 - 1.2), 0, sz * (D / 2 - 1.2));
    k.box(face, W - 0.6, 2.6, D - 0.4, 0, 0.8, 0);
    k.box(face, W - 3.6, 5, 2.2, 0, 3.4, -D / 2 + 1.3);
    // 扶手：侧板 + 顶上一根沿 z 的圆枕
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 1);
      k.box(face, 2, 4, D - 0.4, x, 0.8, 0);
      k.disc(soft, 1.1, D - 0.4, x, 4.8, 0, 8);
    }
    // 两块坐垫（中间一道缝）+ 两块靠垫（软的方块，往前倾一点）
    for (const sx of [-1, 1]) {
      const x = sx * 3.6;
      k.box(cush, 6.8, 1.6, D - 3.4, x, 3.4, 1.3);
      k.geo(cush, new THREE.BoxGeometry(6.6, 4.4, 1.8).rotateX(-0.2).translate(sx * 3.7, 7.2, -D / 2 + 3));
    }
    // 两块坐垫之间、两块靠垫之间的暗缝
    k.face(seam, 0.6, 1.6, 0, 3.4, D / 2 - 0.4 + 0.02);
    k.face(seam, 0.8, 4.6, 0, 5, -1.6);
    // 东边靠垫前一只小抱枕（浅奶色，斜着）
    k.geo(pillow, new THREE.BoxGeometry(3, 2.8, 1.2).rotateZ(0.25).rotateX(-0.25).translate(4.6, 6.6, -0.6));
    return k.done('clinic2-beanbag');
  }

  // v0 豆袋
  k.geo(soft, bagGeo(5.5, 7.4, 5));
  // 顶上一道弯的接缝（从后背顶上斜着往前绕到东侧），几小段朝镜头的短线
  for (const [x, y] of [
    [-2.6, 7.4],
    [-1.2, 8.1],
    [0.4, 8.2],
    [1.9, 7.6],
  ])
    k.face(seam, 1.4, 0.4 * R, x, y, -2.1);
  return k.done('clinic2-beanbag');
}
