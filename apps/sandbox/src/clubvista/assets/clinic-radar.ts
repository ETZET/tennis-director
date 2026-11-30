// 门诊 · 体能室的测速雷达（CLINIC-SPACE；以后点它出读数特写）：矮三脚架上一把深灰的测速枪，枪口（一圈亮的圆）朝北（−z）对着击球网，
// 朝镜头（+z）的背面一块深色小屏，三个琥珀色的数码字（"176"，半纹素一格）。userData.setSpeed(n)：换读数（三位数）。
// 0.54 × 1.16 × 0.6 米（6 × 12.9 × 6.6 设计纹素）。三角形 ≈ 220。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, GLOW, kit, pixels, ROUND } from './clinic-kit';

const D: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '###', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '..#', '..#', '..#'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
};

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const leg = k.m('ironwork', [0x6a6a90, 0x4a4a70, 0x2a2a48], ROUND);
  const body = k.m('ironwork', [0x7a7a9a, 0x56567a, 0x30304e], { ...FACE, edge: 0.5 });
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const mouth = k.m('glass', [0xd4f6ff, 0x9ad8ff, 0x4a7ab0], { ...FACE, lightUp: 0.8 });
  const scr = k.m('ironwork', [0x2a2236, 0x2a2236, 0x2a2236], GLOW);
  for (const [x, z] of [
    [-2.6, 1.8],
    [2.6, 1.8],
    [0, -2.8],
  ])
    k.box(leg, 0.8, 0.6, 0.8, x, 0, z);
  k.box(leg, 5.8, 0.6, 0.8, 0, 0.6, 1.8);
  k.box(leg, 0.8, 0.6, 4.4, 0, 0.6, -0.5);
  k.cyl(steel, 0.45, 8, 0, 1.2, 0, 6);
  // 枪身 3 × 2.6 × 5（枪口在 −z），把手往下
  const y = 9.2;
  k.box(body, 3, 2.6, 5, 0, y, -0.4);
  k.box(body, 1.2, 2.2, 1.4, 0, y - 1.8, 1.0);
  k.disc(body, 1.5, 1.4, 0, y + 1.3, -3.4, 10);
  k.disc(mouth, 1.1, 0.3, 0, y + 1.3, -4.15, 10);
  // 背面的屏（朝 +z）
  k.face(scr, 2.6, 1.9 * R, 0, y + 0.2, 2.12);
  const root = k.done('clinic-radar');
  const lit = ctx.mat('flowerYellow', { ...GLOW, ramp: [0xffb040, 0xffb040, 0xffb040] });
  const digits = new THREE.Mesh(new THREE.BufferGeometry(), lit);
  root.add(digits);
  const setSpeed = (n: number) => {
    const txt = String(Math.max(0, Math.min(999, Math.round(n)))).padStart(3, ' ');
    // 三个字：每字 3 × 5 格、格 0.22 纹素 × 0.22 行，字间空一格
    const rows = [0, 1, 2, 3, 4].map((j) => [...txt].map((ch) => (D[ch] ? D[ch][j] : '...')).join('.'));
    const dk = kit(ctx);
    pixels(dk, lit, rows, -1.21, y + 0.6 * R, 2.14, 0.22);
    const g = dk.done('digits').children[0] as THREE.Mesh | undefined;
    digits.geometry.dispose();
    digits.geometry = g ? g.geometry : new THREE.BufferGeometry();
  };
  setSpeed(176);
  root.userData.setSpeed = setSpeed;
  ctx.mats.prepare(root);
  return root;
}
