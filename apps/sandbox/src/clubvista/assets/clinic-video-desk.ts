// 门诊 · 录像分析室的录像桌（CLINIC-SPACE，贴北墙、朝南；以后点显示器出"逐帧看挥拍"的特写）：奶白桌面、钢腿，
// 桌上两台显示器（深色外框、亮屏，朝镜头）：左边一个挥拍的小人剪影（发球的姿势，半纹素一格），右边三格缩略图 + 下面一条时间轴（一个红的播放头）；
// 键盘、鼠标、一只水杯；桌东头一台小机箱（绿灯）。1.44 × 1.32 × 0.72 米（16 × 14.6 × 8 设计纹素；桌面 0.76）。三角形 ≈ 330。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels, ROUND, TOP } from './clinic-kit';

const SWING = [
  '............',
  '.....##..#..',
  '.....##.#...',
  '....####....',
  '...#.##.....',
  '.....##.....',
  '....#..#....',
  '...#....#...',
];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const top = k.m('clothWhite', [0xf6f2ea, 0xd6d2e0, 0x7c7aa0], TOP);
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const bezel = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], { ...FACE, edge: 0.5 });
  const scrA = k.glow('clothBlue', 0x3a5ca8);
  const fig = k.glow('clothWhite', 0xf8f4ec);
  const scrB = k.glow('clothTeal', 0x2e7c90);
  const thumb = k.glow('clothTeal', 0x7ce4dc);
  const bar = k.glow('clothWhite', 0xc8d4e8);
  const head = k.glow('clothRed', 0xff5a4a);
  const keys = k.m('ironwork', [0x7a7aa0, 0x5a5a80, 0x34345a], TOP);
  const cup = k.m('clothWhite', [0xfff8ea, 0xe0d8d8, 0x8a86a8], ROUND);
  const led = k.glow('clothTeal', 0x8cf0a0);
  // 桌：面 16 × 8、高 8.4，四条钢腿
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(steel, 0.8, 7.6, 0.8, sx * 7.4, 0, sz * 3.4);
  k.box(top, 16, 0.8, 8, 0, 7.6, 0);
  const y = 8.4;
  // 两台显示器：支架 + 外框 7 × 5 行 + 屏 6 × 4 行（往后靠 2 纹素）
  for (const [cx, side] of [
    [-3.8, 0],
    [3.8, 1],
  ] as const) {
    k.box(steel, 2, 0.4, 1.6, cx, y, -1.8);
    k.box(steel, 0.8, 2 * R, 0.6, cx, y + 0.4, -2.2);
    k.box(bezel, 7, 5 * R, 0.8, cx, y + 1.4 * R, -1.8);
    const sy = y + 1.9 * R;
    k.face(side ? scrB : scrA, 6, 4 * R, cx, sy, -1.38);
    if (!side) pixels(k, fig, SWING, cx - 3, sy, -1.36, 0.5);
    else {
      for (let i = 0; i < 3; i++) k.face(thumb, 1.6, 1.6 * R, cx - 2 + i * 2, sy + 1.9 * R, -1.36);
      k.face(bar, 5, 0.4 * R, cx, sy + 0.7 * R, -1.36);
      k.face(head, 0.5, 0.9 * R, cx + 0.6, sy + 0.45 * R, -1.34);
    }
  }
  // 键盘、鼠标、水杯；东头小机箱
  k.box(keys, 5, 0.4, 1.8, -1, y, 1.6);
  k.box(keys, 0.8, 0.4, 1.2, 2.6, y, 1.8);
  k.cyl(cup, 0.6, 1.2, -6.4, y, 1.4, 8);
  k.box(bezel, 2, 3.4 * R, 4, 7.2, y, 0.6);
  k.face(led, 0.6, 0.4 * R, 7.6, y + 2.6 * R, 2.62);
  return k.done('clinic-video-desk');
}
