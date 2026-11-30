// 门诊 · 体能室的心率监视器（CLINIC-SPACE，"心电"那台机器的翻版；以后点它出三条心电线 + 进度条的特写）：
// 带四个小轮的深色推车底座、一根钢杆，顶上一台微微仰着的监视器（深色外框，屏是墨绿的）：屏上一条绿的心电线（中间一个尖）、
// 一条青的、右上一颗红心 + 下面一条明黄的进度条；杆上挂着两根垂下来的导线（往跑步机那边弯）。
// 0.63 × 1.5 × 0.54 米（7 × 16.7 × 6 设计纹素）。userData.update(dt, t)：红心一秒跳一下（换大小）。三角形 ≈ 260。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, GLOW, kit, pixels, ROUND } from './clinic-kit';

const ECG = ['..............', '....#.........', '...#.#........', '##.#..#.######', '..#....#......'];
const ECG2 = ['..............', '.##....##....#', '#..#..#..#..#.', '....##....##..'];
const HEART = ['##.##', '#####', '.###.', '..#..'];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const T = k.T;
  const R = k.R;
  const base = k.m('ironwork', [0x6a6a90, 0x4a4a70, 0x2a2a48], ROUND);
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const bezel = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], { ...FACE, edge: 0.5 });
  const scr = k.glow('clothTeal', 0x1e3a3e);
  const green = k.glow('clothTeal', 0x6cf08c);
  const cyan = k.glow('clothBlue', 0x7cd8f0);
  const bar = k.glow('flowerYellow', 0xffd860);
  const wire = k.m('clothWhite', [0xe8e4f0, 0xc0bcd4, 0x6a6890], ROUND);
  // 底座：十字的脚 + 四个轮
  k.box(base, 6, 0.6, 1, 0, 0.6, 0);
  k.box(base, 1, 0.6, 5, 0, 0.6, 0);
  for (const [x, z] of [
    [-2.8, 0],
    [2.8, 0],
    [0, -2.3],
    [0, 2.3],
  ])
    k.box(base, 0.8, 0.6, 0.8, x, 0, z);
  k.cyl(steel, 0.45, 9, 0, 1.2, 0, 6);
  // 监视器：外框 7 × 5 行，屏 6 × 4 行
  const y = 10;
  k.box(bezel, 7, 5 * R, 1.4, 0, y, 0);
  k.face(scr, 6, 4 * R, 0, y + 0.5 * R, 0.72);
  pixels(k, green, ECG, -3, y + 2.2 * R, 0.74, 0.43);
  pixels(k, cyan, ECG2, -3, y + 0.9 * R, 0.74, 0.43);
  k.face(bar, 3.2, 0.3 * R, -1.2, y + 0.6 * R, 0.74);
  // 导线：从屏下垂下来，弯向西（跑步机）
  k.box(wire, 0.4, 4, 0.4, -2.6, y - 4, 0.6);
  k.box(wire, 2.4, 0.4, 0.4, -3.6, y - 4.2, 0.6);
  k.box(wire, 0.4, 5, 0.4, -1.8, y - 5, 0.5);
  const root = k.done('clinic-hr-monitor');
  // 红心（单独一组，会跳）
  const heart = new THREE.Group();
  const hk = kit(ctx);
  pixels(hk, ctx.mat('clothRed', { ...GLOW, ramp: [0xff4a5a, 0xff4a5a, 0xff4a5a] }), HEART, -1.25, -1, 0, 0.5);
  heart.add(hk.done('heart'));
  heart.position.set(2.0 * T, (y + 3.6 * R) * T, 0.75 * T);
  root.add(heart);
  root.userData.update = (_dt: number, t: number) => {
    const beat = t % 1 < 0.15 ? 1.25 : 1;
    heart.scale.setScalar(beat);
  };
  return root;
}
