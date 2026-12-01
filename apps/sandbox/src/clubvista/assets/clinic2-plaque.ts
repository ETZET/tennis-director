// 门诊楼的门牌（第二版，CLINIC 一层平面）：立在 1.3 米高的隔墙墙头（摆的时候 y = 1.3），朝镜头。
// 一块带框的牌 + 脚下一个小底座；牌面一个大而简单的奶白图标（不写字），7 米镜头（每设计纹素约 5 屏幕像素）下一眼认得出。
// 0.9 × 0.87 × 0.08 米（10 × 9.6 × 0.9 设计纹素：底座 0.6 行 + 牌 6.2 行，竖直面 1 行 = R 纹素；待建的牌 6.8 行，高 0.95 米）。
// 图标最多 15 × 9 格（一般 11 × 9），每格 0.55 纹素宽 × 0.55 行高（屏幕上是方的）；图标常亮（亮档），牌底中间调（主面 L 120–170）。
// v（图标 + 牌底色）：0 诊室（听诊器）· 1 体能（心 + 心电折线）· 2 理疗（十字）· 3 穿线（球拍 + 球）· 4 器材库（货架）·
//   5 影像室（骨头）· 6 手术室（剪刀 + 小十字）· 7 恢复室（床）· 8 楼梯（台阶 + 向上箭头）· 9 待建（锤子 × 扳手）·
//   10 前台（服务铃）· 11 后院 / 球场（网球）。
// 牌底：看病的（0 2 5 6 7）会所青 · 运动的（1 11）暖橙 · 器材的（3 4）蜂蜜木 · 楼梯 / 前台（8 10）灰紫 · 待建（9）琥珀黄 + 黑框上下两条黄斜纹。
// 三角形 50–85（框 + 牌 + 底座 36，图标同一行连着的格合成一片；v9 多上下两条斜纹 ≈ 90）。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, type Kit, kit } from './clinic-kit';

const ICONS: string[][] = [
  // 0 听诊器：两只耳件往下并成一根管，弯到右下的听头
  [
    '##...##....',
    '.#...#.....',
    '.#...#.....',
    '..#.#......',
    '...#....##.',
    '...#...####',
    '...#...####',
    '...#....##.',
    '....####...',
  ],
  // 1 心 + 从心里拉出来的一段心电折线（往上一尖、往下一尖）
  [
    '.##...##..#....',
    '####.####.#....',
    '#########.#....',
    '###########..##',
    '.#######...##..',
    '..#####....#...',
    '...###.....#...',
    '....#..........',
  ],
  // 2 十字
  ['...###...', '...###...', '...###...', '#########', '#########', '#########', '...###...', '...###...', '...###...'],
  // 3 斜着的球拍（拍面一格格的网线）+ 右上一颗球
  [
    '.#####.......',
    '#.#.#.#...##.',
    '##.#.##...##.',
    '#.#.#.#......',
    '##.#.##......',
    '.#####.......',
    '.....###.....',
    '.......##....',
    '........##...',
  ],
  // 4 货架：三层板，上两层摆着箱子
  [
    '###########',
    '#.........#',
    '#.##.###..#',
    '#.##.###..#',
    '###########',
    '#.........#',
    '#..###.##.#',
    '#..###.##.#',
    '###########',
  ],
  // 5 骨头
  ['.##.....##.', '####...####', '.#########.', '.#########.', '####...####', '.##.....##.'],
  // 6 剪刀 + 右上一个小十字
  [
    '.#.....#.#.',
    '..#...#.###',
    '...#.#...#.',
    '....#......',
    '...#.#.....',
    '.##...##...',
    '#..#.#..#..',
    '#..#.#..#..',
    '.##...##...',
  ],
  // 7 床：床头、枕上一个头、被子鼓起、床腿
  ['#..........', '#..........', '#.##..####.', '###########', '###########', '#.........#', '#.........#'],
  // 8 楼梯 + 向上的箭头
  [
    '..#.....###',
    '.###....###',
    '#####.#####',
    '..#...#####',
    '..#.#######',
    '....#######',
    '###########',
    '###########',
  ],
  // 9 锤子 × 扳手
  [
    '#..#..#####',
    '####..#####',
    '..##...##..',
    '...##.##...',
    '....###....',
    '....###....',
    '...##.##...',
    '..##...##..',
    '.##.....##.',
  ],
  // 10 服务铃：按钮、铃罩、底座
  [
    '.....#.....',
    '....###....',
    '..#######..',
    '.#########.',
    '.#########.',
    '###########',
    '...........',
    '###########',
  ],
  // 11 网球（两道往里弯的缝，镂空成 ")("）
  ['..#####..', '.#.###.#.', '##.###.##', '###.#.###', '###.#.###', '###.#.###', '##.###.##', '.#.###.#.', '..#####..'],
];

type Ramp = [number, number, number];
const TEAL: Ramp = [0x5ccabc, 0x2e9a9c, 0x24586e];
const ORANGE: Ramp = [0xffa862, 0xe0783a, 0x7a3e58];
const HONEY: Ramp = [0xf0b070, 0xc88052, 0x6a4670];
const MAUVE: Ramp = [0xb0a6d0, 0x8a80aa, 0x4a4270];
const YELLOW: Ramp = [0xf0b42c, 0xd49020, 0x7a5040];
const PLATE: Ramp[] = [TEAL, ORANGE, TEAL, HONEY, HONEY, TEAL, TEAL, TEAL, MAUVE, YELLOW, MAUVE, ORANGE];

export function build(ctx: AssetCtx): THREE.Object3D {
  const v = Math.max(0, Math.min(ICONS.length - 1, ctx.variant | 0));
  const k = kit(ctx);
  const R = k.R;
  const hazard = v === 9;
  const frame = hazard
    ? k.m('ironwork', [0x4a4660, 0x34304a, 0x201c32], FACE)
    : k.m('timber', [0x8a6a8a, 0x5e4a72, 0x342a4e], FACE);
  const plate = k.m('clothTeal', PLATE[v], { ...FACE, lightUp: 0.7 });
  const ink = k.m('clothWhite', [0xfff8ea, 0xf0e6d6, 0xb0aac8], { ...FACE, lightUp: 1, bands: [-2, -1.5] });

  // 底座：墙头上一块小脚（比牌窄、比牌厚，压在墙头上）
  const baseH = 0.6 * R;
  k.box(frame, 4, baseH, 1.6, 0, 0, 0);
  // 框 10 × 6.2 行（待建 6.8 行，框宽一倍好画斜纹）；牌面往前凸一点（深度描边出一圈框线）
  const W = 10;
  const H = (hazard ? 6.8 : 6.2) * R;
  const bx = hazard ? 0.9 : 0.5;
  const by = (hazard ? 0.9 : 0.4) * R;
  k.box(frame, W, H, 0.9, 0, baseH, 0);
  const pw = W - 2 * bx;
  const ph = H - 2 * by;
  k.box(plate, pw, ph, 0.3, 0, baseH + by, 0.45);
  const zFace = 0.45 + 0.15 + 0.02;

  // 待建：黑框的上下两条画黄斜纹（屏幕上 45°，一条 1.2 纹素宽、周期 2.4 纹素）；两条竖边留黑
  if (hazard) {
    const stripe = k.m('flowerYellow', [0xffd848, 0xf0bc30, 0x8a6a40], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
    for (const yb of [baseH, baseH + H - by]) stripes(k, stripe, -W / 2, W / 2, yb, by, 0.47);
  }

  // 图标：居中，格子屏幕上是方的（宽 c 纹素、高 c 行）
  const c = hazard ? 0.5 : 0.55;
  const cy = baseH + by + ph / 2;
  icon(k, ink, ICONS[v], 0, cy, zFace, c, c * R);
  return k.done('clinic2-plaque');
}

/** 一行行的格子图（'#' = 格），同一行连着的格合成一片；(cx, cy) 是图的中心，格宽 cw、格高 ch（纹素） */
function icon(k: Kit, m: THREE.Material, rows: string[], cx: number, cy: number, z: number, cw: number, ch: number) {
  const n = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  rows.forEach((row, j) => {
    let i = 0;
    while (i < row.length) {
      if (row[i] !== '#') {
        i++;
        continue;
      }
      let e = i;
      while (row[e] === '#') e++;
      k.face(m, (e - i) * cw, ch, cx + ((i + e) / 2 - w / 2) * cw, cy + (n / 2 - 1 - j) * ch, z);
      i = e;
    }
  });
}

/** x0..x1 之间一条高 h 的带子上画斜纹（屏幕上 45°：往上 h 行 = 往右 h/R 纹素）；只画亮的那几条（宽 1.2、周期 2.4），暗的是底下的框 */
function stripes(k: Kit, m: THREE.Material, x0: number, x1: number, y: number, h: number, z: number) {
  const s = h / k.R;
  for (let x = x0 + 0.3; x + 1.2 + s <= x1 + 1e-6; x += 2.4) k.geo(m, para(x, y, 1.2, h, s, z));
}

/** 朝镜头（+z）的平行四边形：底边 (x, y) 起宽 w，顶边往右错 s，高 h（纹素） */
function para(x: number, y: number, w: number, h: number, s: number, z: number): THREE.BufferGeometry {
  const p = [x, y, x + w, y, x + w + s, y + h, x, y, x + w + s, y + h, x + s, y + h];
  const pos: number[] = [];
  for (let i = 0; i < 6; i++) pos.push(p[i * 2], p[i * 2 + 1], z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Array(18).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
  return g;
}
