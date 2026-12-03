// 门诊楼的"待建"牌：空房间正中立的一块 A 字形画架牌（玩家要点的东西，要一眼找得到）。
// 四条木腿（前两条往后仰 13°，后两条往后撑开），前腿上钉一块木框画板：顶边一条黄黑斜纹（这一屏最亮的暖色），
// 下面一张蓝图纸（蓝底、浅蓝细格线、中间一座白线画的小房子：屋顶、墙、门）。后腿之间一根横撑，两侧各一根拉杆。
// 0.8 × 1.36 × 0.6 米（8.9 × 15 × 6.7 设计纹素）。画板往后仰，屏幕上比竖着的板高 1.2 倍（格子按仰角换算成方的）。
// 没有变体。三角形 ≈ 200。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, type Kit, kit, ROUND } from './clinic-kit';

/** 蓝图上的小房子（白线）：屋顶、屋檐、两面墙、一扇门 */
const HOUSE = [
  '....#....',
  '...#.#...',
  '..#...#..',
  '.#.....#.',
  '#########',
  '.#.....#.',
  '.#.##..#.',
  '.#.##..#.',
  '.#######.',
];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const H = 14.4; // 腿顶
  const D = 3.3; // 腿脚往前 / 往后撑出去多少
  const tilt = Math.atan2(D, H); // 前腿往后仰的角度
  const leg = k.m('timber', [0xe0a874, 0xb0784e, 0x5e4060], { ...ROUND, convex: 0.2 });
  const wood = k.m('timber', [0xd89c68, 0xa86e48, 0x58405e], { ...FACE, lightUp: 0.7 });
  const steel = k.m('metal', [0xc8cce0, 0x9096b4, 0x4a4e7a], ROUND);

  // 腿：前两条（脚在 +z）、后两条（脚在 −z，稍窄一点）
  const legLen = Math.hypot(H, D);
  for (const [x, zf] of [
    [-3.9, 1],
    [3.9, 1],
    [-3.4, -1],
    [3.4, -1],
  ]) {
    const g = new THREE.BoxGeometry(1.1, legLen, 1.1).rotateX(-zf * tilt).translate(x, H / 2, (zf * D) / 2);
    k.geo(leg, g);
  }
  // 后腿之间的横撑、两侧的拉杆（前腿到后腿）；腿顶在板顶上露出一小截（合页）
  k.box(leg, 7.4, 1.1, 1.1, 0, 3.4, -D * (1 - 4 / H));
  for (const sx of [-1, 1]) k.box(steel, 0.6, 0.6, 2 * D * (1 - 5.5 / H), sx * 3.7, 5.2, 0);
  const root = k.done('clinic2-build-sign');

  // 画板：在自己的坐标里竖着画（+z 朝外，原点 = 板底中心），再整块往后仰、贴到前腿前面
  const bk = kit(ctx);
  const cosv = Math.cos(Math.PI / 4 - tilt);
  const Rl = 1 / cosv; // 板上 1 屏幕行 = Rl 纹素
  const y0 = 4.2; // 板底（世界高度）
  const y1 = 13.9; // 板顶
  const L = (y1 - y0) / Math.cos(tilt);
  const W = 8.6;
  const paper = bk.m('clothBlue', [0x6a9ce8, 0x4278c8, 0x2a4488], { ...FACE, lightUp: 0.6 });
  const grid = bk.m('clothBlue', [0x7eacec, 0x6a98dc, 0x3a5a9c], { ...FACE, lightUp: 0.6 });
  const chalk = bk.m('clothWhite', [0xf6f8ff, 0xe8ecf8, 0xa8b0d0], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const ink = bk.m('ironwork', [0x46405a, 0x322c46, 0x1e1a30], FACE);
  const yellow = bk.m('flowerYellow', [0xffd440, 0xf8c030, 0x8a6a40], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  // 木框
  bk.box(wood, W, L, 0.5, 0, 0, 0);
  // 顶边：黑底 + 黄的斜纹（屏幕上 45°）
  const band = 1.6 * Rl;
  const bot = 0.5 * Rl;
  bk.box(ink, W, band, 0.3, 0, L - band, 0.3);
  const s = band / Rl;
  for (let x = -W / 2; x + 1 + s <= W / 2 + 1e-6; x += 2) bk.geo(yellow, para(x, L - band, 1, band, s, 0.47));
  // 蓝图纸（往前凸一点，框线出来）
  const pw = W - 1;
  const ph = L - band - bot - 0.15 * Rl;
  bk.box(paper, pw, ph, 0.3, 0, bot, 0.3);
  const zp = 0.47;
  // 细格线：竖的每 1.9 纹素一条，横的每 1.25 行一条（0.25 宽）
  for (let i = -1.5; i <= 1.5; i++) bk.face(grid, 0.25, ph, i * 1.9, bot, zp);
  for (let j = 1; j * 1.25 * Rl < ph - 0.3; j++) bk.face(grid, pw, 0.25 * Rl, 0, bot + j * 1.25 * Rl - 0.12 * Rl, zp);
  // 小房子：格子 0.6 纹素 × 0.6 行，居中
  icon(bk, chalk, HOUSE, 0, bot + ph / 2, zp + 0.02, 0.6, 0.6 * Rl);
  // 纸的两个上角各一枚图钉
  for (const sx of [-1, 1]) bk.box(steel, 0.6, 0.6 * Rl, 0.3, sx * (pw / 2 - 0.6), bot + ph - 0.9 * Rl, 0.5);
  const board = bk.done('board');
  board.rotation.x = -tilt;
  // 板底贴在前腿前面：前腿在 y0 处的 z + 半条腿 + 半块板
  const zLeg = D * (1 - y0 / H);
  const n = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
  board.position
    .set(0, y0, zLeg)
    .addScaledVector(n, 0.55 + 0.25)
    .multiplyScalar(k.T);
  root.add(board);
  return root;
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
