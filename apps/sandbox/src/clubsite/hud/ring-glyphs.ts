// 圆环的单色图标（clinic.md 第 8 节第 4 条，2026-12-01）：一圈细线串起一样大的白盘，盘里一个墨色剪影，不要彩色。
// 同大脚怪医生的圆环（research-sneaky-sasquatch-interaction.md 丙篇）：白圆 + 黑图标，一眼读出是什么动作。
//
// 每个图标画在同一个 RING_BOX × RING_BOX 的格子里（不够大的居中），所以每一格看起来一样大。
// '#' = 墨（按着的那一格反过来画成奶油），'.' = 空（透出盘底）。只画实心剪影 + 挖空，不画细线：手机上 1 纹素的线太轻。
//
// 找图标的顺序：这里画好的（RING_GLYPHS + registerRingGlyphs）→ 别名（ringGlyphAlias：玩法自己的图标 id → 这里的 id）
// → 都没有就把彩色图标自动压成单色（亮的挖空、暗的和外轮廓画墨），保证圆环里永远没有彩色。

import { iconSpriteOf } from './icons';
import { rasterize } from './sprite';

/** 一个图标的格子（纹素） */
export const RING_BOX = 18;

const R = (...rows: string[]) => rows;

/** 通用的几个动作（玩法可以直接用这些 id，也可以用别名指过来） */
export const RING_GLYPHS: Record<string, readonly string[]> = {
  /** 对话：实心对话泡，挖三个点 */
  talk: R(
    '..############..',
    '.##############.',
    '################',
    '################',
    '###..##..##..###',
    '###..##..##..###',
    '################',
    '.##############.',
    '..############..',
    '...###..........',
    '...##...........',
    '...#............',
  ),
  /** 看：一只眼睛 */
  look: R(
    '.....######.....',
    '...##########...',
    '.####......####.',
    '###....##....###',
    '##....####....##',
    '##...######...##',
    '##....####....##',
    '###....##....###',
    '.####......####.',
    '...##########...',
    '.....######.....',
  ),
  /** 测：夹板上一张单子（三行勾选） */
  test: R(
    '.....######.....',
    '..####....####..',
    '..############..',
    '..##........##..',
    '..##.##.###.##..',
    '..##........##..',
    '..##.##.###.##..',
    '..##........##..',
    '..##.##.###.##..',
    '..##........##..',
    '..############..',
    '..############..',
  ),
  /** 给 / 治：急救箱（提手 + 十字） */
  give: R(
    '.....######.....',
    '.....##..##.....',
    '################',
    '################',
    '#######..#######',
    '#######..#######',
    '####........####',
    '####........####',
    '#######..#######',
    '#######..#######',
    '################',
    '################',
  ),
  /** 让他走：一扇门 + 往外的箭头 */
  leave: R(
    '#######.........',
    '#######.........',
    '#######....#....',
    '#######....##...',
    '#######....###..',
    '#######....####.',
    '####.##.########',
    '#######.########',
    '#######....####.',
    '#######....###..',
    '#######....##...',
    '#######....#....',
    '#######.........',
    '#######.........',
  ),
  /** 人物卡：一张卡，左边一张小照片，右边两行字 */
  card: R(
    '.##############.',
    '################',
    '##....##########',
    '##.##.##......##',
    '##.##.##########',
    '##....##....####',
    '#.####.#########',
    '################',
    '.##############.',
  ),
  /** 有人找你（来访）：大感叹号 */
  '!': R(
    '..####..',
    '..####..',
    '..####..',
    '..####..',
    '...###..',
    '...##...',
    '...##...',
    '........',
    '...##...',
    '..####..',
    '...##...',
  ),
  /** 录像：一台摄像机（两个片盘 + 机身 + 镜头罩） */
  camera: R(
    '..###...###.....',
    '.#####.#####....',
    '.#####.#####....',
    '..###...###.....',
    '###########...##',
    '###########..###',
    '##..#######.####',
    '##..############',
    '###########.####',
    '###########..###',
    '###########...##',
  ),
  /** 体能：一颗心，挖一道心跳线 */
  pulse: R(
    '..####....####..',
    '.######..######.',
    '################',
    '######.#########',
    '#####.#.########',
    '.....###.##.....',
    '.#######.#.####.',
    '..#######.####..',
    '...##########...',
    '....########....',
    '.....######.....',
    '......####......',
    '.......##.......',
  ),
  /** 穿线：一把拍子，拍面上的线 */
  restring: R(
    '....########....',
    '...##########...',
    '..##..#..#..##..',
    '..##..#..#..##..',
    '..############..',
    '..##..#..#..##..',
    '..##..#..#..##..',
    '..############..',
    '..##..#..#..##..',
    '..##..#..#..##..',
    '...##########...',
    '....########....',
    '......####......',
    '.......##.......',
    '.......##.......',
    '.......##.......',
  ),
  /** 回家歇着：月牙 + 一个 z */
  rest: R(
    '............####',
    '....###.......#.',
    '...###.......#..',
    '..###.......####',
    '.####...........',
    '.####...........',
    '#####...........',
    '#####...........',
    '######..........',
    '.######.........',
    '.#######........',
    '..##########....',
    '...########.....',
    '....######......',
  ),
  /** 是 / 好：一个对勾 */
  yes: R(
    '.............###',
    '............###.',
    '...........###..',
    '..........###...',
    '###......###....',
    '.###....###.....',
    '..###..###......',
    '...######.......',
    '....####........',
    '.....##.........',
  ),
  /** 不 / 算了：一个叉 */
  no: R(
    '###........###',
    '.###......###.',
    '..###....###..',
    '...###..###...',
    '....######....',
    '.....####.....',
    '....######....',
    '...###..###...',
    '..###....###..',
    '.###......###.',
    '###........###',
  ),
};

const EXTRA: Record<string, readonly string[]> = {};
const ALIAS: Record<string, string> = {};

/** 玩法加自己的单色图标（同上的格子写法，≤ RING_BOX） */
export function registerRingGlyphs(m: Record<string, readonly string[]>): void {
  Object.assign(EXTRA, m);
}
/** 玩法自己的图标 id → 这里的 id（'cl-give' → 'give'） */
export function ringGlyphAlias(m: Record<string, string>): void {
  Object.assign(ALIAS, m);
}

/** 这个图标 id 圆环里画成什么：'#' 墨、'.' 空的格子（RING_BOX 见方，居中） */
export function ringGlyphRows(id: string): string[] {
  const a = ALIAS[id] ?? id;
  const rows = EXTRA[a] ?? RING_GLYPHS[a] ?? autoMono(a);
  return centerIn(rows, RING_BOX);
}

/** 有没有画好的（不是自动压的） */
export const hasRingGlyph = (id: string) => {
  const a = ALIAS[id] ?? id;
  return a in EXTRA || a in RING_GLYPHS;
};

function centerIn(rows: readonly string[], n: number): string[] {
  const h = rows.length;
  const w = Math.max(0, ...rows.map((r) => r.length));
  const top = Math.max(0, Math.floor((n - h) / 2));
  const left = Math.max(0, Math.floor((n - w) / 2));
  const out: string[] = [];
  for (let y = 0; y < n; y++) {
    const src = rows[y - top];
    let line = '';
    for (let x = 0; x < n; x++) line += src?.[x - left] === '#' ? '#' : '.';
    out.push(line);
  }
  return out;
}

const autoCache = new Map<string, string[]>();
/**
 * 彩色图标 → 单色：暗的（亮度 < 0.5）画墨，亮的挖空，外面再描一圈墨（八邻域）。超出格子的从中间裁。
 * 结果是"白盘上一个墨色剪影 + 挖空"，和画好的那几个一个样子
 */
function autoMono(id: string): string[] {
  const hit = autoCache.get(id);
  if (hit) return hit;
  let ras: { w: number; h: number; px: Uint8ClampedArray };
  try {
    ras = rasterize(iconSpriteOf(id), false, false);
  } catch {
    ras = { w: 0, h: 0, px: new Uint8ClampedArray(0) };
  }
  const pad = 1;
  const w = ras.w + pad * 2;
  const h = ras.h + pad * 2;
  const solid = new Uint8Array(w * h);
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < ras.h; y++)
    for (let x = 0; x < ras.w; x++) {
      const i = (y * ras.w + x) * 4;
      if (ras.px[i + 3] < 128) continue;
      const lum = (0.299 * ras.px[i] + 0.587 * ras.px[i + 1] + 0.114 * ras.px[i + 2]) / 255;
      const k = (y + pad) * w + x + pad;
      solid[k] = 1;
      if (lum < 0.5) ink[k] = 1;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (solid[k]) continue;
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && solid[yy * w + xx]) {
            edge = true;
            break;
          }
        }
      if (edge) ink[k] = 2;
    }
  // 裁到格子里（从中间）
  const cx = Math.max(0, Math.floor((w - RING_BOX) / 2));
  const cy = Math.max(0, Math.floor((h - RING_BOX) / 2));
  const rows: string[] = [];
  for (let y = cy; y < Math.min(h, cy + RING_BOX); y++) {
    let line = '';
    for (let x = cx; x < Math.min(w, cx + RING_BOX); x++) line += ink[y * w + x] ? '#' : '.';
    rows.push(line);
  }
  autoCache.set(id, rows);
  return rows;
}

/** 画成 canvas（1 纹素 = 1 像素）：'#' 用 fg */
export function ringGlyphCanvas(id: string, fg: string): HTMLCanvasElement {
  const rows = ringGlyphRows(id);
  const c = document.createElement('canvas');
  c.width = RING_BOX;
  c.height = RING_BOX;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = fg;
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) if (r[x] === '#') g.fillRect(x, y, 1, 1);
  });
  return c;
}
