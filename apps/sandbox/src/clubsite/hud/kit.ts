// 游戏界面的小组件（大脚怪 S 档玩法用；说明和样子的规则：docs/lab/2026-11-26-stier/ui.md）。和像素 HUD（index.ts）一家：
// - 全是像素图：图标、星、金币、进度环、条、按钮的边，都是纹素格子按整数倍放大（界面纹素 = hudScale() = 2 CSS 像素）。
// - 字分两种（redo-ui 第 2 条）：数字（+3、+34、07:30）用 5×7 点阵字（font.ts），和图标同一个网格；
//   话（标题、一行说明）用平滑的系统字：场景上 = 奶油字 + 1 px 墨描边，奶油牌子上 = 墨字。不做阈值切的伪像素字。
// - 颜色全从调色板拿（colors.ts / PAL），暖色都比草帽淡；奶油牌子 = 墨色缺角描边 + 下面一纹素深影（同按钮名小牌子）。
// - 位置：画面中间 60% 只许人头上的小东西（浮动数字、进度环、贴着人的转盘）；卡片、结算卡、日志在拇指区（下半屏），条在左上日钟下面，
//   解锁在上方。按钮 ≥ 48 px，只用 Pointer Events。
//
//   const kit = mountKit({ play, canvas });                 // clubwalk/game/mount.ts 建
//   kit.float(人或点, '+3', 'gain', 'heart')                 // 浮动数字（成长第一层）：弹出来往上飘 1.2 秒
//   kit.ring('shift', 人或点, 0.4, 'clock')                  // 头顶小进度环（常驻，同 key 更新；null 去掉）；满了变绿打勾
//   kit.bar({ icon, progress, dims: [{ icon, v }] } | null)  // 左上日钟下面一小条：正在干的一班（进度 + 每项几颗星）
//   await kit.card({ icon, stars, rows, coins, buttons })     // 拇指区底部的一张结果卡（图片优先）；返回点了哪个按钮的 id（点空白收起 = null）
//   await kit.wheel(人或点, [{ id, icon, label }], { multi }) // 围着一个点的图标转盘（开方、勾违规）；返回选了的 id[]（取消 = null）
//   kit.stamp('cart', '场地小车')                             // 解锁：大徽章从上落下 + 一行字（几个连着来就排队）
//   await kit.sheet({ title, rows, total })                  // 收盘结算卡（一行一个图标 + 一句 + 钱，一行行亮出来，总数滚上去）
//   kit.log(lines)                                            // 因果日志（右下"日志"按钮开），按天分组，新的在上
// ?kitsheet=1：所有组件的各种状态摆成一页（组件画廊，评判用）。
import type * as THREE from 'three';
import type { Anchor, Play } from '../play';
import { PAL } from '../render/palette';
import { COIN_KEYS, CREAM, hex, INK, INK_SHADOW, PALE_SUN } from './colors';
import { textCanvas } from './font';
import { ICONS, iconSpriteOf, MINI, miniSpriteOf } from './icons';
import { blit, rasterize, type Sprite, spriteCanvas } from './sprite';

export type Tone = 'gain' | 'coin' | 'loss' | 'favor' | 'plain';

export interface KitRow {
  icon: string;
  /** 一句（短）；没有就只有图标 */
  text?: string;
  /** 数字（钱、+好感）；正负决定颜色 */
  value?: number | string;
  /** 0..3 星 */
  stars?: number;
}

export interface KitButton {
  id: string;
  label: string;
  icon?: string;
  primary?: boolean;
}

export interface KitCard {
  icon: string;
  title?: string;
  stars?: number;
  rows?: KitRow[];
  coins?: number;
  buttons?: KitButton[];
  /** 自动收起（秒）；不给 = 等点 */
  sec?: number;
}

export interface WheelOpt {
  id: string;
  icon: string;
  label: string;
}

/** 日志的一行（GameState.log 的 LogLine 直接能传：f、cash、favor 有就画） */
export interface KitLogLine {
  text: string;
  day: number;
  minute: number;
  f?: string;
  cash?: number;
  favor?: number;
}

export interface HudKit {
  float(at: Anchor, text: string, tone?: Tone, icon?: string): void;
  ring(key: string, at: Anchor | null, value?: number, icon?: string): void;
  bar(b: { icon: string; progress: number; dims?: { icon: string; v: number }[] } | null): void;
  card(c: KitCard): Promise<string | null>;
  wheel(at: Anchor, opts: WheelOpt[], o?: { multi?: boolean; title?: string }): Promise<string[] | null>;
  stamp(icon: string, text: string): void;
  sheet(s: { title: string; rows: KitRow[]; total?: number }): Promise<void>;
  log(lines: KitLogLine[]): void;
  /** 每帧（hud.frame 之后）：跟着世界点挪 */
  frame(): void;
  readonly root: HTMLElement;
}

/** 玩家看得见的字（以后进 i18n） */
const TXT = {
  ok: '好',
  unlock: '解锁',
  log: '日志',
  logEmpty: '还没有事。',
  day: (d: number) => `第 ${d} 天`,
  today: '今天',
  pick: '选好了',
};

const ramp = (k: keyof typeof PAL, i: 0 | 1 | 2) => PAL[k].ramp[i];
/** 浮动数字的颜色（都比草帽淡；绿 = 鼠尾草亮档、金 = 金币、红 = 红衣亮档、好感 = 紫花亮档） */
const TONE: Record<Tone, number> = {
  gain: ramp('sage', 0),
  coin: COIN_KEYS.Y,
  loss: ramp('clothRed', 0),
  favor: ramp('flowerPurple', 0),
  plain: CREAM,
};
/** 浮动数字默认带的小图标 */
const TONE_ICON: Partial<Record<Tone, string>> = { coin: 'coin', favor: 'heart' };
/** 日志里每个玩法的小图标 */
const F_ICON: Record<string, string> = {
  s1: 'clock',
  s2: 'star',
  s3: 'key',
  s4: 'ball',
  s5: 'ticket',
  s6: 'string',
  s7: 'heart',
  s8: 'sign',
  s9: 'stall',
  core: 'note',
};

const ink = hex(INK);
const shadow = hex(INK_SHADOW);
const cream = hex(CREAM);
/** 奶油牌子的暗边（招牌漆中档）、虚线（招牌漆暗档） */
const creamMid = hex(ramp('signPaint', 1));
const creamDark = hex(ramp('signPaint', 2));
const ironMid = ramp('ironwork', 1);
const GREEN = ramp('sage', 0);
const GREEN_DARK = ramp('sage', 1);
const sp = (n: number) => `calc(var(--s) * ${n}px)`;
/** 像素牌子：墨色缺角描边（上下左右各一纹素，角上空着）+ 下面一纹素深影 + 底边一纹素暗奶油 */
const PANEL = (bg: string, edge: string) =>
  `background:${bg};box-shadow:inset 0 ${sp(-1)} 0 0 ${edge},${sp(1)} 0 0 0 ${ink},${sp(-1)} 0 0 0 ${ink},0 ${sp(1)} 0 0 ${ink},0 ${sp(-1)} 0 0 ${ink},0 ${sp(2)} 0 0 ${shadow},${sp(1)} ${sp(1)} 0 0 ${shadow},${sp(-1)} ${sp(1)} 0 0 ${shadow};`;
const OUTLINE = `text-shadow:1px 0 0 ${ink},-1px 0 0 ${ink},0 1px 0 ${ink},0 -1px 0 ${ink},1px 1px 0 ${ink},-1px 1px 0 ${ink},1px -1px 0 ${ink},-1px -1px 0 ${ink},0 2px 0 ${shadow};`;

const CSS = `
.kit-root{--s:2;position:fixed;inset:0;pointer-events:none;z-index:7;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
  color:${cream};font:600 13px/1.3 "PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif;letter-spacing:.5px}
.kit-root [hidden]{display:none!important}
.kit-root *,.kit-root *::before{box-sizing:border-box}
.kit-px{display:block;image-rendering:pixelated;image-rendering:crisp-edges;flex:none}
.kit-t{white-space:nowrap;${OUTLINE}}
.kit-ti{color:${ink};font-weight:700}
.kit-root button{border:0;margin:0;padding:0;background:none;font:inherit;color:inherit;cursor:pointer;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent}
.kit-veil{position:absolute;inset:0;pointer-events:auto}
.kit-veil.dim{background:rgba(23,18,48,.28)}

/* 浮动数字、进度环：跟着世界点，transform 定位 */
.kit-float,.kit-ring{position:absolute;left:0;top:0;will-change:transform}
.kit-float{display:flex;align-items:center;gap:${sp(1)}}
.kit-float.pop>*{animation:kit-pop .24s steps(3,end)}
@keyframes kit-pop{0%{transform:scale(.4)}60%{transform:scale(1.25)}100%{transform:scale(1)}}
.kit-ring.full{animation:kit-pop .3s steps(3,end)}

/* 一班的条：左上日钟下面，没有底板（图标、条、星都自带描边） */
.kit-bar{position:absolute;left:max(8px,env(safe-area-inset-left));top:calc(max(6px,env(safe-area-inset-top)) + var(--s) * 52px);
  display:flex;align-items:center;flex-wrap:wrap;gap:${sp(2)} ${sp(4)};max-width:calc(100vw - 20px)}
.kit-bar .dim{display:flex;align-items:center;gap:${sp(1)}}
.kit-bar .pips{display:flex;gap:0}
.kit-bar .pips .on{animation:kit-pop .3s steps(3,end)}

/* 奶油牌子（卡、结算卡、日志、转盘的小牌子） */
.kit-panel{${PANEL(cream, creamMid)}}
.kit-sign{${PANEL(cream, creamMid)}padding:${sp(1)} ${sp(4)};white-space:nowrap}

/* 拇指区底部的卡（结果卡、结算卡、日志共用的位置） */
.kit-dock{position:absolute;left:50%;bottom:calc(max(10px,env(safe-area-inset-bottom)) + var(--s) * 2px);transform:translateX(-50%);
  width:min(360px,calc(100vw - 24px));pointer-events:auto;display:flex;flex-direction:column}
.kit-dock.rise{animation:kit-rise .22s steps(4,end)}
@keyframes kit-rise{0%{transform:translate(-50%,40px);opacity:0}100%{transform:translate(-50%,0);opacity:1}}
.kit-card{padding:${sp(5)} ${sp(6)} ${sp(5)};display:flex;flex-direction:column;gap:${sp(4)}}
.kit-card .hd{display:flex;align-items:center;gap:${sp(5)}}
.kit-card .hd .ttl{display:flex;flex-direction:column;gap:${sp(2)};min-width:0}
.kit-card .hd .ttl .kit-ti{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kit-stars{display:flex;gap:${sp(1)}}
.kit-stars .on{animation:kit-pop .3s steps(3,end)}
.kit-chips{display:flex;flex-wrap:wrap;gap:${sp(3)} ${sp(8)}}
.kit-chip{display:flex;align-items:center;gap:${sp(2)}}
.kit-rule{height:${sp(1)};background:repeating-linear-gradient(90deg,${creamDark} 0 ${sp(2)},transparent ${sp(2)} ${sp(4)})}
.kit-rows{display:flex;flex-direction:column;gap:${sp(2)}}
.kit-row{display:flex;align-items:center;gap:${sp(3)};min-height:${sp(12)}}
.kit-row .txt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kit-row.wrap .txt{white-space:normal;overflow:visible}
.kit-row .v{margin-left:auto}
.kit-coins{display:flex;align-items:center;gap:${sp(3)}}
.kit-foot{display:flex;align-items:center;gap:${sp(4)}}
.kit-foot .sp{flex:1}
.kit-btn{min-width:56px;min-height:48px;padding:0 ${sp(6)};display:flex;align-items:center;justify-content:center;gap:${sp(2)};
  ${PANEL('#fff8e4', creamMid)}color:${ink};font-weight:700;font-size:14px}
.kit-btn.pri{${PANEL(ink, hex(INK_SHADOW))}color:${cream}}
.kit-btn.down{transform:translateY(${sp(1)});box-shadow:${sp(1)} 0 0 0 ${ink},${sp(-1)} 0 0 0 ${ink},0 ${sp(1)} 0 0 ${ink},0 ${sp(-1)} 0 0 ${ink}}

/* 结算卡、日志：同一个底部卡，中间一段能滚 */
.kit-sheet{padding:${sp(5)} ${sp(6)};display:flex;flex-direction:column;gap:${sp(4)};max-height:min(62vh,560px)}
@media (orientation:landscape) and (max-height:520px){.kit-sheet{max-height:calc(100vh - 24px)}}
.kit-sheet .hd{display:flex;align-items:center;gap:${sp(4)}}
.kit-sheet .hd .kit-ti{font-size:15px;flex:1}
.kit-sheet .list{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;display:flex;flex-direction:column;gap:${sp(2)};margin:0 ${sp(-2)};padding:0 ${sp(2)}}
.kit-sheet .kit-row{opacity:1}
.kit-sheet .kit-row.wait{opacity:0}
.kit-sheet .kit-row.show{animation:kit-in .18s steps(3,end)}
@keyframes kit-in{0%{opacity:0;transform:translateX(-8px)}100%{opacity:1;transform:none}}
.kit-sheet .dayhd{display:flex;align-items:center;gap:${sp(3)};margin-top:${sp(2)};color:${creamDark};font-size:12px}
.kit-sheet .dayhd .kit-rule{flex:1}
.kit-sheet .tm{width:${sp(26)};display:flex}
.kit-sheet .sub{font-weight:600;color:${creamDark}}

/* 转盘：贴着人，一圈奶油圆盘 */
.kit-wheel{position:absolute;left:0;top:0;width:0;height:0}
.kit-wheel .opt{position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;display:grid;place-items:center}
.kit-wheel .opt>*{grid-area:1/1}
.kit-wheel .opt.in{animation:kit-pop .24s steps(3,end) both}
.kit-wheel .opt.down>*{transform:translateY(${sp(1)})}
.kit-wheel .opt .tick{align-self:start;justify-self:end;margin:2px 0 0 0}
.kit-wheel .lbl{position:absolute;left:0;top:0;transform:translate(-50%,-100%)}
.kit-wheel .lbl .kit-ti{font-size:13px}
.kit-wheel .okb{position:absolute;left:0;top:0;transform:translate(-50%,0);white-space:nowrap}

/* 解锁：上方一枚徽章落下来 */
.kit-stamp{position:absolute;left:50%;top:max(9%,calc(env(safe-area-inset-top) + 76px));transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:${sp(2)}}
.kit-stamp .badge{display:grid;place-items:center}
.kit-stamp .badge>*{grid-area:1/1}
.kit-stamp .rays{animation:kit-blink .4s steps(2,end) infinite}
@keyframes kit-blink{50%{opacity:.35}}
.kit-stamp .cap{display:flex;align-items:center;gap:${sp(3)}}
.kit-stamp .kit-t{font-size:15px}

/* 组件画廊（?kitsheet=1） */
.kit-gal{position:fixed;inset:0;z-index:60;overflow-y:auto;pointer-events:auto;padding:8px 10px 60px;touch-action:pan-y;
  background:linear-gradient(rgba(23,18,48,.18),rgba(23,18,48,.18))}
.kit-gal section{margin:0 0 14px}
.kit-gal h3{margin:0 0 6px;display:inline-block;font:700 13px/1.3 "PingFang SC",system-ui,sans-serif;color:${ink};${PANEL(cream, creamMid)}padding:2px 8px}
.kit-gal .stage{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:14px 18px;padding:10px 8px;min-height:40px}
.kit-gal .sw{display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;padding:10px 10px}
.kit-gal .sw.light{background:${hex(ramp('concrete', 0))}}
.kit-gal .sw.court{background:${hex(ramp('cliffLip', 1))}}
.kit-gal .sw.dark{background:${hex(ramp('underside', 1))}}
.kit-gal .st{position:static!important;transform:none!important;animation:none}
.kit-gal .kit-dock.st{width:min(360px,100%)}
.kit-gal .cell{display:flex;flex-direction:column;align-items:center;gap:3px}
.kit-gal .cap{font:600 10px/1.2 system-ui,sans-serif;color:${cream};${OUTLINE}}
.kit-gal .wst{position:relative;height:330px;flex:1 1 100%}
`;

/** 像素圆盘（直径 d 纹素）：fill 底、1 纹素墨边、右下一圈暗档（立体），下面一纹素深影 */
function discCanvas(d: number, fill: number, shade: number, edge = INK): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = d;
  c.height = d + 1;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = d / 2;
  for (let y = 0; y <= d; y++)
    for (let x = 0; x < d; x++) {
      const q = Math.hypot(x + 0.5 - r, y + 0.5 - r);
      if (q <= r) {
        const sh = Math.hypot(x + 0.5 - r + 1, y + 0.5 - r + 1) > r - 1;
        g.fillStyle = hex(q > r - 1 ? edge : sh ? shade : fill);
        g.fillRect(x, y, 1, 1);
      } else if (Math.hypot(x + 0.5 - r, y - 0.5 - r) <= r) {
        g.fillStyle = hex(INK_SHADOW);
        g.fillRect(x, y, 1, 1);
      }
    }
  return c;
}

/** 头顶的进度环（17 纹素）：外墨边、2 纹素的带（空 = 铁艺中档，满的那段 = 奶油，整圈满 = 绿）、内墨边、奶油的心 + 小图标 */
function ringCanvas(v: number, glyph: Sprite | null): HTMLCanvasElement {
  const d = 17;
  const c = document.createElement('canvas');
  c.width = d;
  c.height = d + 1;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = d / 2;
  const full = v >= 1;
  for (let y = 0; y <= d; y++)
    for (let x = 0; x < d; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const q = Math.hypot(dx, dy);
      let col: number | null = null;
      if (q <= r) {
        if (q > r - 1 || (q > 3.6 && q <= 4.6)) col = INK;
        else if (q > 4.6) {
          // 从 12 点顺时针
          let a = Math.atan2(dx, -dy) / (Math.PI * 2);
          if (a < 0) a += 1;
          col = full ? GREEN : a < v ? CREAM : ironMid;
        } else col = CREAM;
      } else if (Math.hypot(dx, dy - 1) <= r) col = INK_SHADOW;
      if (col !== null) {
        g.fillStyle = hex(col);
        g.fillRect(x, y, 1, 1);
      }
    }
  if (glyph) {
    const { w, h, px } = rasterize(glyph, false);
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    (tmp.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(px, w, h), 0, 0);
    g.drawImage(tmp, Math.floor((d - w) / 2), Math.floor((d - h) / 2));
  }
  return c;
}

/** 一班的进度条（w × 6 纹素）：墨边缺角、空 = 铁艺中档、满的 = 奶油（顶上一行白）、整条满 = 绿；下面一纹素深影 */
function trackCanvas(w: number, v: number): HTMLCanvasElement {
  const h = 6;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const put = (x: number, y: number, col: number) => {
    g.fillStyle = hex(col);
    g.fillRect(x, y, 1, 1);
  };
  const inner = w - 2;
  const fill = Math.round(Math.max(0, Math.min(1, v)) * inner);
  const full = v >= 1;
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w; x++) {
      const corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 2);
      if (corner) continue;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 2) put(x, y, INK);
      else if (x - 1 < fill) put(x, y, full ? (y === 1 ? CREAM : GREEN) : y === 1 ? ramp('clothWhite', 0) : CREAM);
      else put(x, y, y === 1 ? INK : ironMid);
    }
  for (let x = 1; x < w - 1; x++) put(x, h - 1, INK_SHADOW);
  return c;
}

const DOT = /^[0-9+\-,.:/%·]+$/;
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function mountKit(o: { play: Play; canvas: HTMLCanvasElement; scale?: number }): HudKit {
  const { play, canvas } = o;
  const S = o.scale ?? 2;
  if (!document.getElementById('kit-css')) {
    const st = document.createElement('style');
    st.id = 'kit-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'kit-root';
  root.style.setProperty('--s', String(S));
  document.body.appendChild(root);

  // ── 像素图 → 页面 ──
  /** canvas（1 纹素 = 1 像素）→ 页面上的一份，k 倍纹素 */
  const view = (src: HTMLCanvasElement, k = 1, cls = '') => {
    const c = document.createElement('canvas');
    c.className = `kit-px ${cls}`.trim();
    blit(c, src, S * k);
    return c;
  };
  /** 大图标（≤ 18 纹素 + 墨描边 + 深影） */
  const iconEl = (id: string, k = 1) => view(spriteCanvas(iconSpriteOf(id), `kit-${id}`, true), k);
  /** 小图标（≤ 9 纹素 + 墨描边 + 深影） */
  const miniEl = (id: string, k = 1, cls = '') => view(spriteCanvas(miniSpriteOf(id), `kit-mini-${id}`, true), k, cls);
  /** 点阵数字（5×7，带墨描边 + 深影）；ink = 墨色、不描边（奶油牌子上的小字） */
  const digits = (s: string, color: number = CREAM, k = 1, inkOnly = false) =>
    view(inkOnly ? textCanvas(s, { color: INK, outline: null }) : textCanvas(s, { color }), k);
  /** 话：场景上 = 奶油 + 墨描边；牌子上 = 墨字 */
  const say = (s: string, onPanel = false, color?: number) => {
    const e = document.createElement('span');
    e.className = onPanel ? 'kit-ti' : 'kit-t';
    if (color !== undefined) e.style.color = hex(color);
    e.textContent = s;
    return e;
  };
  /** 一个数：能用点阵就点阵，不能（汉字）就用话 */
  const num = (s: string, color: number, k = 1) => (DOT.test(s) ? digits(s, color, k) : say(s, false, color));
  const starsEl = (n: number, of = 3, small = false) => {
    const e = document.createElement('div');
    e.className = 'kit-stars';
    for (let i = 0; i < of; i++) e.appendChild(miniEl(i < n ? (small ? 'pip' : 'star') : small ? 'pipOff' : 'starOff'));
    return e;
  };
  const div = (cls: string, ...kids: (Node | null | false | undefined)[]) => {
    const e = document.createElement('div');
    e.className = cls;
    for (const k of kids) if (k) e.appendChild(k);
    return e;
  };
  const valueColor = (v: number | string): number => {
    const n = typeof v === 'number' ? v : Number.parseFloat(String(v).replace(/,/g, ''));
    if (Number.isNaN(n) || n === 0) return CREAM;
    return n > 0 ? GREEN : TONE.loss;
  };
  const valueEl = (v: number | string) => {
    const s = typeof v === 'number' ? signed(v) : v;
    const e = num(s, valueColor(v));
    e.classList.add('v');
    return e;
  };

  /** 按钮：按下沉一纹素，松开在按钮上才算点（手指滑出去 = 不点） */
  const button = (b: { label?: string; icon?: string; primary?: boolean; mini?: boolean }, onTap: () => void) => {
    const be = document.createElement('button');
    be.type = 'button';
    be.className = `kit-btn${b.primary ? ' pri' : ''}`;
    if (b.icon) be.appendChild(b.mini === false ? iconEl(b.icon) : miniEl(b.icon));
    if (b.label) be.appendChild(say(b.label, false));
    const lbl = be.querySelector('span');
    if (lbl) {
      lbl.className = '';
      lbl.style.color = b.primary ? cream : ink;
    }
    tapper(be, onTap);
    return be;
  };
  const tapper = (el: HTMLElement, onTap: () => void, onDown?: () => void, onOut?: () => void) => {
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      el.classList.add('down');
      onDown?.();
    });
    el.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      if (!el.classList.contains('down')) return;
      el.classList.remove('down');
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      if (hit && (hit === el || el.contains(hit))) onTap();
      else onOut?.();
    });
    el.addEventListener('pointercancel', () => {
      el.classList.remove('down');
      onOut?.();
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  const anchorPos = (a: Anchor): { x: number; y: number } | null => {
    let v: THREE.Vector3 | null = null;
    if (typeof a === 'function') v = a();
    else if ((a as { isObject3D?: boolean }).isObject3D) {
      const ob = a as THREE.Object3D;
      v = ob.getWorldPosition(new (ob.position.constructor as typeof THREE.Vector3)());
      v.y += 2.1;
    } else v = (a as THREE.Vector3).clone();
    if (!v) return null;
    return play.project(v, canvas.clientWidth, canvas.clientHeight);
  };
  /** 对齐到纹素（不糊） */
  const snap = (n: number) => Math.round(n / S) * S;

  // ── 浮动数字 ──
  const buildFloat = (text: string, tone: Tone, icon?: string) => {
    const el = div('kit-float pop');
    const ic = icon ?? TONE_ICON[tone];
    if (ic) el.appendChild(miniEl(ic));
    el.appendChild(num(text, TONE[tone]));
    return el;
  };
  const floats: { el: HTMLElement; at: Anchor; t0: number; lane: number }[] = [];

  // ── 进度环 ──
  const rings = new Map<string, { el: HTMLCanvasElement; at: Anchor; v: number; icon?: string; drawn: string }>();
  const drawRing = (el: HTMLCanvasElement, v: number, icon?: string) => {
    const full = v >= 1;
    const glyph = full ? MINI.check : icon ? miniSpriteOf(icon) : null;
    blit(el, ringCanvas(v, glyph), S);
  };

  // ── 条 ──
  let barEl: HTMLElement | null = null;
  let barKey = '';
  let barStars: number[] = [];
  const buildBar = (
    b: { icon: string; progress: number; dims?: { icon: string; v: number }[] },
    prev: number[] = [],
  ) => {
    const el = div('kit-bar');
    el.appendChild(miniEl(b.icon));
    el.appendChild(view(trackCanvas(34, b.progress)));
    const now: number[] = [];
    (b.dims ?? []).forEach((d, i) => {
      const n = Math.max(0, Math.min(3, Math.round(d.v * 3)));
      now.push(n);
      const pips = div('pips');
      for (let k = 0; k < 3; k++) {
        const p = miniEl(k < n ? 'pip' : 'pipOff');
        // 新亮的那颗星弹一下
        if (k < n && k >= (prev[i] ?? n)) p.classList.add('on');
        pips.appendChild(p);
      }
      el.appendChild(div('dim', miniEl(d.icon), pips));
    });
    return { el, now };
  };

  // ── 结果卡 ──
  const buildCard = (c: KitCard, finish: (id: string | null) => void, animate = true) => {
    const el = div('kit-dock kit-panel kit-card');
    // 头：大图标 + 标题 + 大星
    const hd = div('hd', iconEl(c.icon, 1));
    const ttl = div('ttl');
    if (c.title) ttl.appendChild(say(c.title, true));
    let bigStars: HTMLCanvasElement[] = [];
    if (c.stars != null) {
      const st = div('kit-stars');
      for (let i = 0; i < 3; i++) {
        const lit = i < c.stars && !animate;
        const s = view(spriteCanvas(lit ? ICONS.star : starOffBig(), lit ? 'kit-star' : 'kit-star-off', true));
        st.appendChild(s);
        bigStars.push(s);
      }
      ttl.appendChild(st);
    }
    hd.appendChild(ttl);
    el.appendChild(hd);
    // 评分项：没有话的 = 一格一格（图标 + 星）；有话的 = 一行一行
    const chips = (c.rows ?? []).filter((r) => !r.text);
    const lines = (c.rows ?? []).filter((r) => r.text);
    if (chips.length) {
      const box = div('kit-chips');
      for (const r of chips) {
        const ch = div('kit-chip', miniEl(r.icon));
        if (r.stars != null) ch.appendChild(starsEl(r.stars));
        if (r.value != null) ch.appendChild(valueEl(r.value));
        box.appendChild(ch);
      }
      el.appendChild(box);
    }
    if (lines.length) {
      const box = div('kit-rows');
      for (const r of lines) box.appendChild(rowEl(r));
      el.appendChild(box);
    }
    // 底：金币 + 数（2 倍点阵）……按钮靠右（右手拇指）
    const foot = div('kit-foot');
    let coinNum: HTMLCanvasElement | null = null;
    if (c.coins != null) {
      if (chips.length || lines.length) el.appendChild(div('kit-rule'));
      const cs = div('kit-coins', view(spriteCanvas(ICONS.coin, 'kit-coin', true), 2));
      coinNum = digits(signed(animate ? 0 : c.coins), TONE.coin, 2);
      cs.appendChild(coinNum);
      foot.appendChild(cs);
    }
    foot.appendChild(div('sp'));
    for (const b of c.buttons ?? []) foot.appendChild(button(b, () => finish(b.id)));
    if (foot.childElementCount > 1) el.appendChild(foot);
    if (!c.buttons?.length) tapper(el, () => finish(null));
    else el.addEventListener('pointerup', (e) => e.stopPropagation());
    // 演：大星一颗颗亮，金币滚上去
    if (animate) {
      const n = Math.max(0, Math.min(3, c.stars ?? 0));
      bigStars = bigStars.slice(0, n);
      bigStars.forEach((s, i) => {
        setTimeout(
          () => {
            blit(s, spriteCanvas(ICONS.star, 'kit-star', true), S);
            s.classList.add('on');
          },
          260 + i * 240,
        );
      });
      if (coinNum && c.coins)
        countUp(coinNum, c.coins, 260 + n * 240, 520, (v) => textCanvas(signed(v), { color: TONE.coin }), 2);
    }
    return el;
  };
  /** 没拿到的大星：同形，暗紫灰 */
  let offBig: Sprite | null = null;
  const starOffBig = (): Sprite => {
    if (!offBig) offBig = { rows: ICONS.star.rows.map((r) => r.replace(/[YyW]/g, 's')) };
    return offBig;
  };
  /** 数字从 0 滚到 to */
  const countUp = (
    el: HTMLCanvasElement,
    to: number,
    delay: number,
    ms: number,
    draw: (v: number) => HTMLCanvasElement,
    k = 1,
  ) => {
    const t0 = performance.now() + delay;
    let last = Number.NaN;
    const tick = () => {
      if (!el.isConnected && performance.now() > t0) return;
      const k01 = Math.max(0, Math.min(1, (performance.now() - t0) / ms));
      const v = Math.round(to * (1 - (1 - k01) ** 2));
      if (v !== last) {
        last = v;
        blit(el, draw(v), S * k);
      }
      if (k01 < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  /** 一行：小图标 + 一句 + 星 + 数 */
  const rowEl = (r: KitRow, wrap = false) => {
    const row = div(`kit-row${wrap ? ' wrap' : ''}`, miniEl(r.icon));
    if (r.text) {
      const t = say(r.text, true);
      t.classList.add('txt');
      row.appendChild(t);
    }
    if (r.stars != null) row.appendChild(starsEl(r.stars));
    if (r.value != null) row.appendChild(valueEl(r.value));
    return row;
  };

  // ── 转盘 ──
  const buildWheel = (
    opts: WheelOpt[],
    w: { multi?: boolean; title?: string },
    finish: (v: string[] | null) => void,
    pre: string[] = [],
  ) => {
    const el = div('kit-wheel');
    const n = opts.length;
    // 半径：盘之间留 4 px；至少 66 px（让开中间的人）
    const R = Math.max(66, Math.ceil((n * 60) / (Math.PI * 2)));
    const on = new Set<string>(pre);
    const lbl = div('lbl kit-sign');
    const lblTxt = say(w.title ?? '', true);
    lbl.appendChild(lblTxt);
    lbl.style.transform = `translate(-50%, calc(-100% - ${R + 34}px))`;
    lbl.hidden = !w.title;
    const showLabel = (s: string | undefined) => {
      lblTxt.textContent = s ?? w.title ?? '';
      lbl.hidden = !lblTxt.textContent;
    };
    const disc = (sel: boolean) =>
      view(sel ? discCanvas(26, GREEN, GREEN_DARK) : discCanvas(26, CREAM, ramp('signPaint', 1)));
    let okB: HTMLButtonElement | null = null;
    const refreshOk = () => {
      if (!okB) return;
      okB.replaceChildren(miniEl('check'), say(on.size ? `${TXT.pick} ${on.size}` : TXT.pick));
      const s = okB.querySelector('span');
      if (s) {
        s.className = '';
        s.style.color = cream;
      }
    };
    opts.forEach((op, i) => {
      // 从 12 点开始顺时针；两个的时候放左右
      const a = n === 2 ? (i === 0 ? Math.PI : 0) : -Math.PI / 2 + (i / n) * Math.PI * 2;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt in';
      b.style.animationDelay = `${i * 40}ms`;
      b.setAttribute('aria-label', op.label);
      b.style.left = `${Math.round(Math.cos(a) * R)}px`;
      b.style.top = `${Math.round(Math.sin(a) * R)}px`;
      const paint = () => {
        const sel = on.has(op.id);
        b.replaceChildren(disc(sel), iconEl(op.icon));
        if (sel) {
          const t = miniEl('check', 1, 'tick');
          b.appendChild(t);
        }
      };
      paint();
      tapper(
        b,
        () => {
          if (!w.multi) return finish([op.id]);
          if (on.has(op.id)) on.delete(op.id);
          else on.add(op.id);
          paint();
          refreshOk();
          showLabel(op.label);
        },
        () => showLabel(op.label),
        () => showLabel(undefined),
      );
      el.appendChild(b);
    });
    if (w.multi) {
      okB = document.createElement('button');
      okB.type = 'button';
      okB.className = 'kit-btn pri okb';
      okB.style.transform = `translate(-50%, ${R + 34}px)`;
      refreshOk();
      tapper(okB, () => finish([...on]));
      el.appendChild(okB);
    }
    el.appendChild(lbl);
    return { el, R };
  };

  // ── 解锁 ──
  const buildStamp = (icon: string, text: string) => {
    const el = div('kit-stamp');
    const badge = div('badge');
    badge.append(view(raysCanvas(), 1, 'rays'), view(discCanvas(30, CREAM, ramp('signPaint', 1))), iconEl(icon));
    el.appendChild(badge);
    el.appendChild(div('cap', miniEl('star'), say(`${TXT.unlock} · ${text}`), miniEl('star')));
    return el;
  };
  const stampQ: { icon: string; text: string }[] = [];
  let stampBusy = false;
  const nextStamp = () => {
    const s = stampQ.shift();
    if (!s) {
      stampBusy = false;
      return;
    }
    stampBusy = true;
    const el = buildStamp(s.icon, s.text);
    // 一班的条开着：落在条下面，不压住它
    if (barEl) el.style.top = `${Math.round(barEl.getBoundingClientRect().bottom + 6)}px`;
    root.appendChild(el);
    el.animate(
      [
        { transform: 'translate(-50%,-90px)', opacity: 0 },
        { transform: 'translate(-50%,6px)', opacity: 1, offset: 0.12 },
        { transform: 'translate(-50%,-4px)', offset: 0.17 },
        { transform: 'translate(-50%,0)', offset: 0.21 },
        { transform: 'translate(-50%,0)', opacity: 1, offset: 0.86 },
        { transform: 'translate(-50%,-12px)', opacity: 0 },
      ],
      { duration: 2400, easing: 'steps(24, end)' },
    ).onfinish = () => {
      el.remove();
      nextStamp();
    };
  };

  // ── 结算卡、日志（底部同一个卡） ──
  const buildSheet = (
    head: HTMLElement[],
    rows: HTMLElement[],
    total: HTMLElement | null,
    close: () => void,
    o2: { stagger?: boolean } = {},
  ) => {
    const el = div('kit-dock kit-panel kit-sheet');
    el.appendChild(div('hd', ...head));
    const list = div('list');
    for (const r of rows) list.appendChild(r);
    el.appendChild(list);
    if (total) {
      el.appendChild(div('kit-rule'));
      el.appendChild(total);
    }
    // 关：右下一个按钮（拇指），或者点外面；卡里面能滚，不关
    const foot = div('kit-foot', div('sp'), button({ icon: 'check', label: TXT.ok, primary: true }, close));
    el.appendChild(foot);
    el.addEventListener('pointerup', (e) => e.stopPropagation());
    if (o2.stagger) {
      const rs = rows.filter((r) => r.classList.contains('kit-row'));
      rs.forEach((r, i) => {
        if (i >= 14) return;
        r.classList.add('wait');
        setTimeout(
          () => {
            r.classList.remove('wait');
            r.classList.add('show');
          },
          180 + i * 90,
        );
      });
    }
    return el;
  };
  const sheetTotal = (total: number, animate: boolean) => {
    const coinNum = digits(signed(animate ? 0 : total), total < 0 ? TONE.loss : TONE.coin, 2);
    const row = div(
      'kit-coins',
      say(TXT.today, true),
      div('sp'),
      view(spriteCanvas(ICONS.coin, 'kit-coin', true), 2),
      coinNum,
    );
    (row.children[1] as HTMLElement).style.flex = '1';
    return { row, coinNum };
  };
  const buildSettle = (sh: { title: string; rows: KitRow[]; total?: number }, close: () => void, animate = true) => {
    const rows = sh.rows.map((r) => rowEl(r));
    const tot = sh.total != null ? sheetTotal(sh.total, animate) : null;
    const el = buildSheet([iconEl('moon'), say(sh.title, true)], rows, tot?.row ?? null, close, { stagger: animate });
    if (animate && tot && sh.total)
      countUp(
        tot.coinNum,
        sh.total,
        180 + Math.min(14, rows.length) * 90,
        600,
        (v) => textCanvas(signed(v), { color: sh.total! < 0 ? TONE.loss : TONE.coin }),
        2,
      );
    return el;
  };
  const hhmm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
  const buildLog = (lines: KitLogLine[], close: () => void) => {
    const rows: HTMLElement[] = [];
    let day = -1;
    const pick = lines.slice(-40).reverse();
    for (const l of pick) {
      if (l.day !== day) {
        day = l.day;
        const hd = div('dayhd', say(TXT.day(day), true), div('kit-rule'));
        (hd.firstChild as HTMLElement).classList.add('sub');
        rows.push(hd);
      }
      const row = div(
        'kit-row wrap',
        div('tm', view(textCanvas(hhmm(l.minute), { color: ramp('signPaint', 2), outline: null }))),
        miniEl(F_ICON[l.f ?? 'core'] ?? 'note'),
      );
      const t = say(l.text, true);
      t.classList.add('txt');
      row.appendChild(t);
      if (l.cash) row.appendChild(div('chip kit-chip', miniEl('coin'), valueEl(l.cash)));
      if (l.favor) row.appendChild(div('chip kit-chip', miniEl('heart'), valueEl(l.favor)));
      rows.push(row);
    }
    if (!pick.length) {
      const e = say(TXT.logEmpty, true);
      e.classList.add('sub');
      rows.push(e);
    }
    return buildSheet([iconEl('log'), say(TXT.log, true)], rows, null, close);
  };

  /** 底部卡同一时间只有一张：新的来了，旧的先收（结算卡排在结果卡后面） */
  const modalQ: (() => void)[] = [];
  let modalBusy = false;
  const runModal = (open: (done: () => void) => void) => {
    const go = () => {
      modalBusy = true;
      open(() => {
        modalBusy = false;
        const n = modalQ.shift();
        if (n) n();
      });
    };
    if (modalBusy) modalQ.push(go);
    else go();
  };

  const kit: HudKit = {
    root,
    float(at, text, tone = 'gain', icon) {
      const el = buildFloat(text, tone, icon);
      root.appendChild(el);
      // 同一个点连着冒：一条条往上错开，不叠在一起
      const now = performance.now();
      const busy = floats.filter((f) => f.at === at && now - f.t0 < 450).map((f) => f.lane);
      let lane = 0;
      while (busy.includes(lane)) lane++;
      floats.push({ el, at, t0: now, lane });
      kit.frame();
    },
    ring(key, at, v = 0, icon) {
      const r = rings.get(key);
      if (!at) {
        r?.el.remove();
        rings.delete(key);
        return;
      }
      if (r) {
        r.at = at;
        r.v = v;
        if (icon !== undefined) r.icon = icon;
        return;
      }
      const el = document.createElement('canvas');
      el.className = 'kit-ring kit-px';
      root.appendChild(el);
      rings.set(key, { el, at, v, icon, drawn: '' });
    },
    bar(b) {
      if (!b) {
        barEl?.remove();
        barEl = null;
        barKey = '';
        barStars = [];
        return;
      }
      const key = `${b.icon}|${Math.round(b.progress * 32)}|${(b.dims ?? []).map((d) => `${d.icon}${Math.round(d.v * 3)}`).join(',')}`;
      if (key === barKey && barEl) return;
      barKey = key;
      const { el, now } = buildBar(b, barStars);
      barStars = now;
      if (barEl) barEl.replaceWith(el);
      else root.appendChild(el);
      barEl = el;
    },
    card(c) {
      return new Promise((res) => {
        runModal((done) => {
          const veil = div('kit-veil');
          let fin = false;
          const finish = (id: string | null) => {
            if (fin) return;
            fin = true;
            veil.remove();
            el.remove();
            done();
            res(id);
          };
          const el = buildCard(c, finish);
          el.classList.add('rise');
          veil.addEventListener('pointerup', () => finish(null));
          root.append(veil, el);
          if (c.sec) setTimeout(() => finish(null), c.sec * 1000);
        });
      });
    },
    wheel(at, opts, w = {}) {
      return new Promise((res) => {
        const veil = div('kit-veil');
        let fin = false;
        const finish = (v: string[] | null) => {
          if (fin) return;
          fin = true;
          veil.remove();
          el.remove();
          res(v);
        };
        const { el, R } = buildWheel(opts, w, finish);
        // 钉在人身上；整个转盘留在屏幕里
        const p = anchorPos(at) ?? { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
        const m = R + 32;
        const x = Math.max(m, Math.min(canvas.clientWidth - m, p.x));
        const y = Math.max(m + 40, Math.min(canvas.clientHeight - m - (w.multi ? 70 : 0), p.y));
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        veil.addEventListener('pointerup', () => finish(null));
        root.append(veil, el);
      });
    },
    stamp(icon, text) {
      stampQ.push({ icon, text });
      if (!stampBusy) nextStamp();
    },
    sheet(sh) {
      return new Promise((res) => {
        runModal((done) => {
          const veil = div('kit-veil dim');
          const close = () => {
            veil.remove();
            el.remove();
            done();
            res();
          };
          const el = buildSettle(sh, close);
          el.classList.add('rise');
          veil.addEventListener('pointerup', close);
          root.append(veil, el);
        });
      });
    },
    log(lines) {
      runModal((done) => {
        const veil = div('kit-veil dim');
        const close = () => {
          veil.remove();
          el.remove();
          done();
        };
        const el = buildLog(lines, close);
        el.classList.add('rise');
        veil.addEventListener('pointerup', close);
        root.append(veil, el);
      });
    },
    frame() {
      const now = performance.now();
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        const k = (now - f.t0) / 1200;
        const p = anchorPos(f.at);
        if (k >= 1 || !p) {
          f.el.remove();
          floats.splice(i, 1);
          continue;
        }
        // 先快后慢往上飘（按纹素跳），最后 30% 淡掉；起点在头顶进度环上面
        const rise = 40 * (1 - (1 - k) ** 2);
        const x = snap(p.x);
        // 头顶有进度环就从环上面冒
        let ringed = false;
        for (const r of rings.values()) if (r.at === f.at) ringed = true;
        const y = snap(p.y - (ringed ? 40 : 6) - f.lane * 22 - rise);
        f.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        f.el.style.opacity = String(k < 0.7 ? 1 : Math.round((1 - (k - 0.7) / 0.3) * 4) / 4);
      }
      for (const r of rings.values()) {
        const p = anchorPos(r.at);
        if (!p) {
          r.el.hidden = true;
          continue;
        }
        r.el.hidden = false;
        r.el.style.transform = `translate(${snap(p.x)}px, ${snap(p.y - 2)}px) translate(-50%, -100%)`;
        const key = `${Math.min(1, Math.max(0, r.v)).toFixed(2)}|${r.icon ?? ''}`;
        if (key !== r.drawn) {
          const wasFull = r.drawn.startsWith('1.00');
          drawRing(r.el, r.v, r.icon);
          r.drawn = key;
          if (r.v >= 1 && !wasFull) {
            r.el.classList.remove('full');
            void r.el.offsetWidth;
            r.el.classList.add('full');
          }
        }
      }
    },
  };

  if (new URLSearchParams(location.search).get('kitsheet') === '1')
    showGallery({
      div,
      say,
      iconEl,
      miniEl,
      buildFloat,
      buildBar,
      buildCard,
      buildWheel,
      buildStamp,
      buildSettle,
      buildLog,
      view,
    });
  return kit;
}

/** 解锁徽章后面一圈闪的光（40 纹素）：八条短光芒，淡干草黄 */
function raysCanvas(): HTMLCanvasElement {
  const d = 44;
  const c = document.createElement('canvas');
  c.width = d;
  c.height = d;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r0 = 17.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 ? 3 : 5;
    for (let t = 0; t < len; t++) {
      const x = Math.round(d / 2 - 0.5 + Math.cos(a) * (r0 + t));
      const y = Math.round(d / 2 - 0.5 + Math.sin(a) * (r0 + t));
      g.fillStyle = hex(INK);
      g.fillRect(x - 1, y - 1, 3, 3);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 ? 3 : 5;
    for (let t = 0; t < len; t++) {
      const x = Math.round(d / 2 - 0.5 + Math.cos(a) * (r0 + t));
      const y = Math.round(d / 2 - 0.5 + Math.sin(a) * (r0 + t));
      g.fillStyle = hex(PALE_SUN);
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// ── 组件画廊（?kitsheet=1）：每个组件的各种状态摆成能滚的一页，评判和截图用 ──
interface GalleryParts {
  div(cls: string, ...kids: (Node | null | false | undefined)[]): HTMLElement;
  say(s: string, onPanel?: boolean, color?: number): HTMLElement;
  iconEl(id: string, k?: number): HTMLCanvasElement;
  miniEl(id: string, k?: number, cls?: string): HTMLCanvasElement;
  view(src: HTMLCanvasElement, k?: number, cls?: string): HTMLCanvasElement;
  buildFloat(text: string, tone: Tone, icon?: string): HTMLElement;
  buildBar(b: { icon: string; progress: number; dims?: { icon: string; v: number }[] }): { el: HTMLElement };
  buildCard(c: KitCard, finish: (id: string | null) => void, animate?: boolean): HTMLElement;
  buildWheel(
    opts: WheelOpt[],
    w: { multi?: boolean; title?: string },
    finish: (v: string[] | null) => void,
    pre?: string[],
  ): { el: HTMLElement; R: number };
  buildStamp(icon: string, text: string): HTMLElement;
  buildSettle(sh: { title: string; rows: KitRow[]; total?: number }, close: () => void, animate?: boolean): HTMLElement;
  buildLog(lines: KitLogLine[], close: () => void): HTMLElement;
}

function showGallery(p: GalleryParts) {
  const gal = p.div('kit-gal kit-root');
  gal.style.position = 'fixed';
  gal.style.pointerEvents = 'auto';
  gal.style.setProperty('--s', '2');
  const sec = (id: string, title: string, ...kids: HTMLElement[]) => {
    const s = document.createElement('section');
    s.id = `kit-s-${id}`;
    const h = document.createElement('h3');
    h.textContent = title;
    s.append(h, ...kids);
    gal.appendChild(s);
    return s;
  };
  const st = (el: HTMLElement) => {
    el.classList.add('st');
    return el;
  };
  const cell = (el: HTMLElement, cap: string) => p.div('cell', el, p.div('cap', document.createTextNode(cap)));
  const noop = () => {};

  // 浮动数字：四种色调 + 话，三种地面
  const floats = () => [
    cell(st(p.buildFloat('+2', 'gain')), 'gain'),
    cell(st(p.buildFloat('+12', 'coin')), 'coin'),
    cell(st(p.buildFloat('-5', 'loss')), 'loss'),
    cell(st(p.buildFloat('+1', 'favor')), 'favor'),
    cell(st(p.buildFloat('+3', 'gain', 'drag')), 'gain+图标'),
    cell(st(p.buildFloat('干净', 'plain', 'broom')), 'plain 话'),
  ];
  sec(
    'float',
    '浮动数字 float',
    p.div('sw light', ...floats()),
    p.div('sw court', ...floats()),
    p.div('sw dark', ...floats()),
  );
  // 进度环
  const ringCell = (v: number, icon: string | null) => {
    const c = document.createElement('canvas');
    c.className = 'kit-px';
    blit(c, ringCanvas(v, v >= 1 ? MINI.check : icon ? miniSpriteOf(icon) : null), 2);
    return cell(c, `${v}${icon ? ` ${icon}` : ''}`);
  };
  sec(
    'ring',
    '进度环 ring',
    p.div(
      'sw light',
      ringCell(0, 'clock'),
      ringCell(0.5, 'clock'),
      ringCell(0.83, 'water'),
      ringCell(1, 'clock'),
      ringCell(0.3, null),
    ),
    p.div('sw dark', ringCell(0, 'clock'), ringCell(0.5, 'drag'), ringCell(1, null)),
  );
  // 一班的条
  sec(
    'bar',
    '一班的条 bar',
    p.div(
      'stage',
      st(
        p.buildBar({
          icon: 'drag',
          progress: 0.35,
          dims: [
            { icon: 'drag', v: 0.66 },
            { icon: 'broom', v: 0.33 },
            { icon: 'water', v: 1 },
          ],
        }).el,
      ),
    ),
    p.div(
      'stage',
      st(
        p.buildBar({
          icon: 'key',
          progress: 1,
          dims: [
            { icon: 'clock', v: 1 },
            { icon: 'car', v: 0.66 },
          ],
        }).el,
      ),
    ),
  );
  // 结果卡
  sec(
    'card',
    '结果卡 card',
    p.div(
      'stage',
      st(
        p.buildCard(
          {
            icon: 'drag',
            title: '红土 · 开场前',
            stars: 2,
            rows: [
              { icon: 'drag', stars: 3 },
              { icon: 'broom', stars: 2 },
              { icon: 'water', stars: 1 },
            ],
            coins: 34,
            buttons: [
              { id: 'again', label: '再来', icon: 'clock' },
              { id: 'ok', label: '好', icon: 'check', primary: true },
            ],
          },
          noop,
          false,
        ),
      ),
    ),
    p.div(
      'stage',
      st(
        p.buildCard(
          {
            icon: 'string',
            title: 'Harper 的拍子',
            rows: [
              { icon: 'heart', text: '他说手肘不疼了', value: 3 },
              { icon: 'coin', text: '穿线费', value: 25 },
              { icon: 'clock', text: '三天后来复查' },
            ],
            buttons: [{ id: 'ok', label: '好', primary: true }],
          },
          noop,
          false,
        ),
      ),
    ),
    p.div(
      'stage',
      st(
        p.buildCard(
          {
            icon: 'ticket',
            title: '开单还是放过？',
            rows: [{ icon: 'ticket', text: '没订场占着 3 号场', value: 40 }],
            buttons: [
              { id: 'let', label: '放过', icon: 'cross' },
              { id: 'fine', label: '开单', icon: 'ticket', primary: true },
            ],
          },
          noop,
          false,
        ),
      ),
    ),
  );
  // 转盘
  const person = () => {
    const c = p.div('');
    c.style.cssText =
      'position:absolute;left:50%;top:50%;width:20px;height:34px;margin:-26px 0 0 -10px;background:#6e4682;border:2px solid #2c2848';
    return c;
  };
  const wheelStage = (multi: boolean, opts: WheelOpt[], pre: string[], title: string) => {
    const s = p.div('wst');
    s.appendChild(person());
    const { el } = p.buildWheel(opts, { multi, title }, noop, pre);
    el.style.left = '50%';
    el.style.top = multi ? '42%' : '50%';
    s.appendChild(el);
    return s;
  };
  sec(
    'wheel',
    '转盘 wheel（左：单选，右：多选）',
    p.div(
      'stage',
      wheelStage(
        false,
        [
          { id: 'lb', icon: 'string', label: '降磅数' },
          { id: 'soft', icon: 'heart', label: '换软线' },
          { id: 'damp', icon: 'towel', label: '加避震器' },
          { id: 'coach', icon: 'clock', label: '去上课' },
        ],
        [],
        '开方',
      ),
      wheelStage(
        true,
        [
          { id: 'court', icon: 'net', label: '没订场占场' },
          { id: 'guest', icon: 'ticket', label: '客人没登记' },
          { id: 'over', icon: 'clock', label: '超时' },
          { id: 'shoe', icon: 'shirt', label: '黑底鞋' },
          { id: 'card', icon: 'lock', label: '会籍过期' },
          { id: 'dog', icon: 'bird', label: '带狗' },
        ],
        ['court', 'over'],
        '勾违规',
      ),
    ),
  );
  // 解锁
  sec(
    'stamp',
    '解锁 stamp',
    p.div('stage', st(p.buildStamp('cart', '场地小车'))),
    p.div('stage', st(p.buildStamp('water', '定时喷灌'))),
  );
  // 结算卡
  sec(
    'sheet',
    '收盘结算卡 sheet',
    p.div(
      'stage',
      st(
        p.buildSettle(
          {
            title: '第 3 天 · 收盘',
            rows: [
              { icon: 'drag', text: '红土一班 ★★', value: '+34' },
              { icon: 'key', text: '代客早高峰', value: '+52' },
              { icon: 'ticket', text: '巡查开了两张单', value: '+80' },
              { icon: 'stall', text: '塔可车分成', value: '+18' },
              { icon: 'shirt', text: '小林的工资', value: '-30' },
              { icon: 'water', text: '喷灌的水费', value: '-6' },
            ],
            total: 148,
          },
          noop,
          false,
        ),
      ),
    ),
  );
  // 日志
  sec(
    'log',
    '日志 log',
    p.div(
      'stage',
      st(
        p.buildLog(
          [
            { day: 2, minute: 7 * 60 + 40, f: 's1', text: '红土一班两颗星', cash: 34 },
            { day: 2, minute: 12 * 60 + 5, f: 's7', text: '陪 Harper 去泳池躺了一会儿', favor: 2 },
            { day: 3, minute: 8 * 60, f: 's5', text: '给 Dan 开了单：没订场占着 3 号场', cash: 40, favor: -3 },
            { day: 3, minute: 9 * 60 + 30, f: 's2', text: '拖场熟练到第 1 档：宽拖垫' },
            { day: 3, minute: 15 * 60 + 12, f: 's9', text: '塔可车的钱柜满了' },
          ],
          noop,
        ),
      ),
    ),
  );
  // 图标
  const icons = p.div('sw dark');
  for (const id of Object.keys(ICONS)) icons.appendChild(cell(p.iconEl(id), id));
  const minis = p.div('sw light');
  for (const id of Object.keys(MINI)) minis.appendChild(cell(p.miniEl(id), id));
  sec('icons', '图标 ICONS / MINI', icons, minis);
  document.body.appendChild(gal);
}
