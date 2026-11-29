// 门诊 · 理疗室墙上老教练的小黑板（CLINIC-SPACE，北墙，朝南；"虚拟医生"的另一半 —— 以后点它出黑板特写：一条条攒下的经验）：
// 柚木框里一块墨绿的板，板上粉笔画的东西（不写字）：左边一个小人挥拍 + 一支箭头指向他的手肘（红粉笔圈了一圈），
// 右边三道"一样东西 → 一个勾"（线卷 → ✓、冰块 → ✓、一个问号还空着），下沿的粉笔槽里两截粉笔和一块板擦。
// userData.setNew(on)：右上角一枚黄的图钉（有新的一条），默认亮。1.17 × 0.89 × 0.1 米（13 × 7 行 × 1.1 设计纹素）。三角形 ≈ 260。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels } from './clinic-kit';

const FIG = ['..#....', '.###.#.', '..#.#..', '..##...', '.#..#..', '#....#.'];
const ROWS = [
  '##...####....#.',
  '##.....#....#..',
  '.........#.#...',
  '..........#....',
  '...............',
  '##...####...##.',
  '##.....#...#..#',
  '...........#.#.',
  '............#..',
  '...............',
  '.#...####...##.',
  '#.#....#...#..#',
  '.#.........#.#.',
  '............#..',
];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const frame = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], { ...FACE, edge: 0.45 });
  const slate = k.m('ironwork', [0x3e5a52, 0x34504a, 0x22343a], { ...FACE, edge: 0.1, convex: 0 });
  const chalk = k.m('clothWhite', [0xeef2ee, 0xdce4e0, 0xa8b4b8], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const red = k.m('clothRed', [0xff8a7a, 0xf07060, 0xa84a5a], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const yel = k.m('flowerYellow', [0xffe890, 0xf0d070, 0xa89060], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const eraser = k.m('clothBlue', [0x6aa8f0, 0x3a78c8, 0x2a3c80], FACE);
  // 框 13 × 7 行、板 11.6 × 5.8 行
  k.box(frame, 13, 7 * R, 0.8, 0, 0, -0.2);
  k.face(slate, 11.6, 5.8 * R, 0, 0.6 * R, 0.21);
  // 左：小人（半纹素一格）+ 指向手肘的箭头 + 红圈
  pixels(k, chalk, FIG, -5.2, 2.2 * R, 0.24, 0.5);
  k.face(chalk, 2.2, 0.25 * R, -0.9, 4.6 * R, 0.24);
  k.face(chalk, 0.4, 0.6 * R, -1.9, 4.4 * R, 0.24);
  for (const [x, y] of [
    [-3.4, 4.4],
    [-2.6, 4.4],
    [-3.6, 3.9],
    [-2.4, 3.9],
    [-3.4, 3.4],
    [-2.6, 3.4],
  ])
    k.face(red, 0.4, 0.25 * R, x, y * R, 0.25);
  // 右：三道"东西 → 勾"（第三道是问号，还空着）
  pixels(k, chalk, ROWS, 0.6, 1.1 * R, 0.24, 0.32);
  k.face(yel, 0.6, 0.6 * R, 0.85, 5.1 * R, 0.26);
  // 粉笔槽 + 两截粉笔 + 板擦
  k.box(frame, 12, 0.6, 1.4, 0, 0, 0.6);
  k.box(chalk, 1.2, 0.4, 0.4, -3, 0.6, 0.8);
  k.box(yel, 0.9, 0.4, 0.4, -1.4, 0.6, 0.8);
  k.box(eraser, 2.2, 0.8, 0.9, 3.6, 0.6, 0.7);
  const root = k.done('clinic-coach-board');
  const pin = new THREE.Mesh(
    new THREE.BoxGeometry(0.8 * k.T, 0.8 * k.T, 0.6 * k.T).translate(5.6 * k.T, 6.3 * R * k.T, 0.4 * k.T),
    ctx.mat('flowerYellow', { tones: undefined, ramp: [0xffe060, 0xffd040, 0xc09040], lightUp: 1, bands: [-2, -1.5] }),
  );
  root.add(pin);
  root.userData.setNew = (on: boolean) => {
    pin.visible = on;
  };
  ctx.mats.prepare(root);
  return root;
}
