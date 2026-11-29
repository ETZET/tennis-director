// 门诊的门牌（CLINIC-SPACE）：立在隔墙墙头（摆的时候 y = CUT_H）的一块会所青的小牌，朝镜头，上面一个奶白的图标（不写字）。
// 0.54 × 0.64 × 0.06 米（6 × 7 设计纹素，脚下 1 行的小底座 + 4.5 行的牌）。图标 9 × 7 格、每格半纹素 × 半行。
// v：0 穿线（球拍）· 1 器材库（一格格的货架）· 2 录像分析（摄像机）· 3 体能（心）· 4 理疗（十字）。三角形 ≈ 120。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels } from './clinic-kit';

const ICONS: string[][] = [
  ['..###....', '.#...#...', '.#...#...', '..###....', '....#....', '.....#...', '......##.'],
  ['.#######.', '.#..#..#.', '.#######.', '.#..#..#.', '.#######.', '.#.....#.', '.#.....#.'],
  ['.........', '..##.....', '.######.#', '.#.##.###', '.#.##.###', '.######.#', '.........'],
  ['.##...##.', '####.####', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  ['...###...', '...###...', '#########', '#########', '#########', '...###...', '...###...'],
];
/** 牌底的颜色：同一套牌（会所青），穿线是蜂蜜木（在店里），其余青 */
const PLATE: [number, number, number][] = [
  [0xf0b070, 0xc88052, 0x6a4670],
  [0x5ccabc, 0x2e9a9c, 0x24586e],
  [0x5ccabc, 0x2e9a9c, 0x24586e],
  [0x5ccabc, 0x2e9a9c, 0x24586e],
  [0x5ccabc, 0x2e9a9c, 0x24586e],
];

export function build(ctx: AssetCtx): THREE.Object3D {
  const v = Math.max(0, Math.min(4, ctx.variant));
  const k = kit(ctx);
  const R = k.R;
  const frame = k.m('timber', [0x8a6a8a, 0x5e4a72, 0x342a4e], FACE);
  const plate = k.m('clothTeal', PLATE[v], { ...FACE, lightUp: 0.7 });
  const ink = k.m('clothWhite', [0xfff8ea, 0xf0e6d6, 0xb0aac8], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  // 底座（墙头上的小脚）+ 框 + 牌面
  k.box(frame, 2, R, 0.8, 0, 0, 0);
  k.box(frame, 6, 4.5 * R, 0.6, 0, R, 0);
  k.box(plate, 5, 3.9 * R, 0.4, 0, 1.3 * R, 0.15);
  pixels(k, ink, ICONS[v], -2.25, 1.55 * R, 0.37, 0.5);
  return k.done('clinic-plaque');
}
