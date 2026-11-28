// 第二批小组件（INTEG-2）的像素图：世界符号（! ? $）、圆环的细线、气泡的尾巴、可勾的格子、旋钮、背包里的书、分段条、背包。
// 全部 1 纹素 = 1 像素的 canvas（显示时按纹素整数倍放大，最近邻），颜色只从调色板拿（colors.ts / PAL），描边一律墨色。
import { PAL } from '../render/palette';
import { COIN_KEYS, CREAM, hex, INK, INK_SHADOW, PALE_SUN } from './colors';
import { iconRows, iconSpriteOf, registerIcons } from './icons';
import { rasterize, type Sprite, spriteCanvas } from './sprite';

const ramp = (k: keyof typeof PAL, i: 0 | 1 | 2) => PAL[k].ramp[i];
/** 笔（勾、签名）：俱乐部蓝的暗档 */
export const PEN = ramp('counter', 2);
/** 纸上标红的事实（到期日、超重）：红衣中档 */
export const RED = ramp('clothRed', 1);
export const GREEN = ramp('sage', 0);
export const GREEN_DARK = ramp('sage', 1);

function cv(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}
const dot = (g: CanvasRenderingContext2D, x: number, y: number, c: number) => {
  g.fillStyle = hex(c);
  g.fillRect(x, y, 1, 1);
};

// ── 世界符号：头顶只有四类（物品图标 / ! / ? / $），这里画后三个。大一号（8×14），墨描边 + 深影，不套小圆牌 ──
const SIGN_SPRITES: Record<'!' | '?' | '$', Sprite> = {
  // 黄 "!"：有人找你（同参考的黄感叹号；用淡日黄，不比草帽艳）
  '!': {
    ...iconRows(
      '..YYYY..',
      '..YYYy..',
      '..YYYy..',
      '..YYYy..',
      '..YYYy..',
      '...YYy..',
      '...YYy..',
      '...Yy...',
      '...yy...',
      '........',
      '...YYy..',
      '...YYy..',
      '...yy...',
    ),
    keys: { Y: PALE_SUN, y: COIN_KEYS.y },
  },
  // 奶油 "?"：有话说 / 有新内容
  '?': iconRows(
    '..WWWW..',
    '.WWWWWW.',
    'WWw..WWw',
    '.w...WWw',
    '....WWw.',
    '...WWw..',
    '...WWw..',
    '...ww...',
    '........',
    '...WWw..',
    '...WWw..',
    '...ww...',
  ),
  // 金 "$"：有钱可收（画在招牌、钱柜上）
  $: {
    ...iconRows(
      '...YY...',
      '.YYYYYy.',
      'YYyYY.yy',
      'YYyYY...',
      '.YYYYy..',
      '..YYYYy.',
      '...YYYYy',
      '...YYyYY',
      'yy.YYyYY',
      '.yYYYYy.',
      '...YY...',
      '...yy...',
    ),
    keys: COIN_KEYS,
  },
};

/** 世界符号的像素图（带墨描边、深影、1 纹素奶油贴纸边：任何地面上都分得开） */
export function signCanvas(id: '!' | '?' | '$'): HTMLCanvasElement {
  return spriteCanvas(SIGN_SPRITES[id], `sign-${id}`, true, CREAM);
}

// ── 背包（右下唯一常驻的键） ──
registerIcons({
  bag: iconRows(
    '.....TTTTTT.....',
    '....Tt....tT....',
    '....T......T....',
    '..XXXXXXXXXXXX..',
    '.XXXXXXXXXXXXXx.',
    'XXWXXXXXXXXXXXxx',
    'XWXXXXXXXXXXXXxx',
    'XXXXuuuuuuuuXXxx',
    'XXXXuTTTTTTuXXxx',
    'XXXXuTTYYTTuXXxx',
    'XXXXuuuuuuuuXXxx',
    'XXXXXXXXXXXXXXxx',
    'XXXXXXXXXXXXXXxx',
    '.xxXXXXXXXXXXxx.',
    '..xxxxxxxxxxxx..',
  ),
  // 进度本（空的占位：封面一个问号）
  progress: iconRows(
    'PPPPPPPPPPPPp',
    'PqPPPPPPPPPPp',
    'PqPPPWWWWPPPp',
    'PqPPWWppWWPPp',
    'PqPPPPPPWWPPp',
    'PqPPPPPWWPPPp',
    'PqPPPPWWPPPPp',
    'PqPPPPWWPPPPp',
    'PqPPPPPPPPPPp',
    'PqPPPPWWPPPPp',
    'PqPPPPPPPPPPp',
    'ZZZZZZZZZZZZz',
    'ppppppppppppp',
  ),
});

// ── 圆环（点人出的图标圈）：一圈 1 纹素的墨色细线（70%），直径 2r+1 ──
export function circleLine(r: number): HTMLCanvasElement {
  const d = r * 2 + 3;
  const [c, g] = cv(d, d);
  g.fillStyle = 'rgba(44, 40, 72, 0.7)';
  const o = d / 2;
  for (let y = 0; y < d; y++)
    for (let x = 0; x < d; x++) {
      const q = Math.hypot(x + 0.5 - o, y + 0.5 - o);
      if (Math.abs(q - r) <= 0.5) g.fillRect(x, y, 1, 1);
    }
  return c;
}

/** 像素圆盘（直径 d 纹素）：fill 底、1 纹素墨边、右下一圈暗档，下面一纹素深影（同 kit 的转盘盘子） */
export function disc(d: number, fill: number, shade: number, edge = INK): HTMLCanvasElement {
  const [c, g] = cv(d, d + 1);
  const r = d / 2;
  for (let y = 0; y <= d; y++)
    for (let x = 0; x < d; x++) {
      const q = Math.hypot(x + 0.5 - r, y + 0.5 - r);
      if (q <= r) {
        const sh = Math.hypot(x + 0.5 - r + 1, y + 0.5 - r + 1) > r - 1;
        dot(g, x, y, q > r - 1 ? edge : sh ? shade : fill);
      } else if (Math.hypot(x + 0.5 - r, y - 0.5 - r) <= r) dot(g, x, y, INK_SHADOW);
    }
  return c;
}

/** 气泡的尾巴（7×5）：白底、墨边，尖朝左下 */
export function tailCanvas(fill = 0xffffff): HTMLCanvasElement {
  const rows = ['KFFFFK.', 'KFFFK..', 'KFFK...', 'KFK....', 'KK.....'];
  const [c, g] = cv(7, 5);
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      if (r[x] === 'K') dot(g, x, y, INK);
      else if (r[x] === 'F') dot(g, x, y, fill);
    }
  });
  return c;
}

/** 纸上能勾的格子（11×11）：墨边、奶油底；勾上 = 笔画的蓝勾（同参考的手写勾，出格一点） */
export function checkBox(on: boolean): HTMLCanvasElement {
  const [c, g] = cv(13, 12);
  for (let y = 1; y < 12; y++)
    for (let x = 0; x < 11; x++) dot(g, x, y, x === 0 || x === 10 || y === 1 || y === 11 ? INK : CREAM);
  if (on) {
    const pts: [number, number][] = [
      [2, 6],
      [3, 7],
      [4, 8],
      [5, 9],
      [6, 8],
      [7, 6],
      [8, 5],
      [9, 3],
      [10, 2],
      [11, 1],
      [12, 0],
    ];
    for (const [x, y] of pts) {
      dot(g, x, y, PEN);
      if (y + 1 < 12) dot(g, x, y + 1, PEN);
    }
  }
  return c;
}

/**
 * 旋钮（d 纹素）：冷灰盘、墨边、一圈 11 个刻度（−135° … +135°），v 0..1 = 指针转到哪（指针奶油、尖上一点红）。
 */
export function knobCanvas(v: number, d = 31): HTMLCanvasElement {
  const pad = 3;
  const W = d + pad * 2;
  const [c, g] = cv(W, W + 1);
  const o = W / 2;
  const r = d / 2;
  const base = disc(d, ramp('rockCool', 0), ramp('rockCool', 1));
  g.drawImage(base, pad, pad);
  // 刻度
  for (let i = 0; i <= 10; i++) {
    const a = ((-135 + i * 27) * Math.PI) / 180 - Math.PI / 2;
    const x = Math.round(o - 0.5 + Math.cos(a) * (r + 1.5));
    const y = Math.round(o - 0.5 + Math.sin(a) * (r + 1.5));
    dot(g, x, y, i % 5 === 0 ? INK : ramp('rockCool', 2));
  }
  // 指针：从心往外
  const a = ((-135 + Math.max(0, Math.min(1, v)) * 270) * Math.PI) / 180 - Math.PI / 2;
  for (let t = 2; t < r - 2; t += 0.5) {
    const x = Math.round(o - 0.5 + Math.cos(a) * t);
    const y = Math.round(o - 0.5 + Math.sin(a) * t);
    dot(g, x, y, t > r - 4 ? RED : CREAM);
  }
  // 中心的轴
  for (let y = -1; y <= 1; y++)
    for (let x = -1; x <= 1; x++) dot(g, Math.round(o - 0.5) + x, Math.round(o - 0.5) + y, INK);
  return c;
}

/** 背包里的书的颜色（id → 调色板 ramp）：没登记的按 id 挑一种 */
const BOOK_RAMP: Record<string, keyof typeof PAL> = {
  map: 'palm',
  roster: 'counter',
  log: 'wood',
  's3:keys': 'fabricStripe',
  progress: 'jug',
  's5:tablet': 'ironwork',
};
const BOOK_ALT: (keyof typeof PAL)[] = ['sage', 'straw', 'clothRed', 'rockCool'];

/**
 * 一本书（26×36 纹素）：封面 = 那一种颜色的中档，书脊在左（暗档两列），右上一纹素亮边；下面露出一摞奶油纸页；
 * 封面中间一个大图标（带奶油贴纸边）。
 */
export function bookCanvas(id: string, icon: string): HTMLCanvasElement {
  let k = BOOK_RAMP[id];
  if (!k) {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    k = BOOK_ALT[h % BOOK_ALT.length];
  }
  const [hi, mid, dark] = PAL[k].ramp;
  const W = 26;
  const H = 36;
  const [c, g] = cv(W, H + 1);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const edge = x === 0 || x === W - 1 || y === 0 || y === H - 1;
      const corner = (x === 0 || x === W - 1) && (y === 0 || y === H - 1);
      if (corner) continue;
      let col: number;
      if (edge) col = INK;
      else if (y >= H - 4) col = y === H - 4 ? INK : x <= 2 ? dark : (x + y) % 3 === 0 ? ramp('signPaint', 1) : CREAM;
      else if (x <= 2) col = dark;
      else if (x === 3) col = INK;
      else if (y === 1 || x === W - 2) col = hi;
      else col = mid;
      dot(g, x, y, col);
    }
  for (let x = 1; x < W - 1; x++) dot(g, x, H, INK_SHADOW);
  const { w, h, px } = rasterize(iconSpriteOf(icon), true, false, CREAM);
  const [ic, ig] = cv(w, h);
  ig.putImageData(new ImageData(px, w, h), 0, 0);
  g.drawImage(ic, Math.floor(4 + (W - 5 - w) / 2), Math.floor((H - 4 - h) / 2));
  return c;
}

/** 分段条（n 格）：每格 7×6，墨边，亮的 = 淡日黄（刚亮的那格白一下由 CSS 做），空 = 铁艺中档 */
export function segsCanvas(n: number, done: number): HTMLCanvasElement {
  const cw = 7;
  const W = n * (cw + 1) + 1;
  const [c, g] = cv(W, 7);
  for (let i = 0; i < n; i++) {
    const x0 = i * (cw + 1);
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < cw + 2; x++) {
        const edge = x === 0 || x === cw + 1 || y === 0 || y === 5;
        const corner = (x === 0 || x === cw + 1) && (y === 0 || y === 5);
        if (corner) continue;
        dot(g, x0 + x, y, edge ? INK : i < done ? (y === 1 ? CREAM : PALE_SUN) : ramp('ironwork', 1));
      }
    for (let x = 1; x < cw + 1; x++) dot(g, x0 + x, 6, INK_SHADOW);
  }
  return c;
}

/** 缩短的条（w × 5）：剩下的那段奶油（快完了变红），空的铁艺中档 */
export function shrinkBar(w: number, v: number, late: boolean): HTMLCanvasElement {
  const [c, g] = cv(w, 6);
  const fill = Math.round(Math.max(0, Math.min(1, v)) * (w - 2));
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || x === w - 1 || y === 0 || y === 4;
      if (edge && (x === 0 || x === w - 1) && (y === 0 || y === 4)) continue;
      dot(g, x, y, edge ? INK : x - 1 < fill ? (late ? RED : y === 1 ? 0xffffff : CREAM) : ramp('ironwork', 1));
    }
  for (let x = 1; x < w - 1; x++) dot(g, x, 5, INK_SHADOW);
  return c;
}
