// S8 听证会集结的界面小件（守 redo-ui.md 的界面规则 + stier README「界面」）：
//   - 图标（registerIcons，前缀 s8-）：市政厅、灯泡、院子牌、报纸、心、感叹号、叉、话筒
//   - 签名板（第 3 版，换掉左上带数字的进度列）：左下一块夹着请愿书的板子，名字越签越满；点开看上面的名字
//   - 人头上的小标记：黄色感叹号 = 能找他签名（肯作证的人不标，他见了总监自己会招手）
//   - 人头上的话（说话气泡：名字 + 一句，≤ 14 字）：证人、主席、来找你的人说话时用（第 1 轮评判：话不要放在屏幕最上方）
//   - 握手：拇指区一张小卡 —— 按住大按钮，你的手往他的手那儿走，两只手在金色那段碰上时松开；碰上那一下震一下。卡上不写提示（看人自己判断）
// 只用 Pointer Events；按钮 ≥ 44 px；画面中间 60% 只有人头上的小东西。
import type * as THREE from 'three';
import { iconSpriteOf, registerIcons, iconRows as S, type Who } from '../../clubsite/hud';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { Play } from '../../clubsite/play';

registerIcons(
  {
    /** 市政厅：三角楣 + 四根柱 + 台阶 */
    's8-hall': S(
      '......ww......',
      '....wwWWww....',
      '..wwWWWWWWww..',
      'wwwwwwwwwwwwww',
      '.WsWWsWWsWWsW.',
      '.WsWWsWWsWWsW.',
      '.WsWWsWWsWWsW.',
      '.WsWWsWWsWWsW.',
      '.WsWWsWWsWWsW.',
      'vvvvvvvvvvvvvv',
      'SSSSSSSSSSSSSS',
    ),
    /** 灯泡（夜场灯） */
    's8-bulb': S(
      '...YYYY...',
      '..YWWYYY..',
      '.YWYYYYYy.',
      '.YWYYYYYy.',
      '.YYYYYYyy.',
      '..YYYYyy..',
      '...yyyy...',
      '...SSSS...',
      '...ssss...',
      '...SSSS...',
      '....dd....',
    ),
    /** 院子牌：蓝框奶油面，左边一盏灯、右边一个球，两根木桩 */
    's8-sign': S(
      'BBBBBBBBBBBB',
      'BWWWWWWWWWWB',
      'BWYYWWWWGGWB',
      'BWYYWWWGGGWB',
      'BWWWsssssWWB',
      'BWWWWWWWWWWB',
      'bbbbbbbbbbbb',
      '..tt....tt..',
      '..tt....tt..',
      '..uu....uu..',
    ),
    /** 报纸 */
    's8-paper': S(
      'WWWWWWWWWWWw',
      'WKKKKKKKKKWw',
      'WWWWWWWWWWWw',
      'WssWsssssWWw',
      'WssWWWWWWWWw',
      'WssWsssssWWw',
      'WWWWWWWWWWWw',
      'WsssssssssWw',
      'WWWWWWWWWWWw',
      'wwwwwwwwwwww',
    ),
    /** 心（作证的朋友） */
    's8-heart': S(
      '.RR...RR.',
      'RWRR.RRRr',
      'RWRRRRRRr',
      'RRRRRRRrr',
      '.RRRRRrr.',
      '..RRRrr..',
      '...RRr...',
      '....r....',
    ),
    /** 空心的心（好感还不够） */
    's8-heart0': S(
      '.RR...RR.',
      'R..R.R..r',
      'R...R...r',
      'R.......r',
      '.R.....r.',
      '..R...r..',
      '...R.r...',
      '....r....',
    ),
    /** 黄色感叹号（能找他签名） */
    's8-excl': S('.YY.', 'YWYy', 'YWYy', 'YYYy', '.Yy.', '.Yy.', '....', '.Yy.', '.yy.'),
    /** 叉（反对 / 没签） */
    's8-no': S('RR...RR', 'RRR.RRr', '.RRRRr.', '..RRr..', '.RRrRr.', 'RRr.RRr', 'Rr...Rr'),
    /** 话筒（上台）：网罩头 + 金箍 + 黑手柄，右边两道声波（第 2 轮评判：原来那个像球拍） */
    's8-mic': S(
      '...SSSS....W.',
      '..SdSdSd.W..W',
      '..dSdSdS..W.W',
      '..SdSdSd..W.W',
      '..dSdSdS.W..W',
      '...YYYY....W.',
      '...KKKK......',
      '...kKKk......',
      '....KK.......',
      '....KK.......',
      '....kk.......',
    ),
    /** 两块牌子（人多的牌位，算两块） */
    's8-sign2': S(
      '..BBBBBBBBBB..',
      'BBBBBBBBBBBWB.',
      'BWWWWWWWWWBWB.',
      'BWYYWWWWGGBWB.',
      'BWYYWWWGGGBbb.',
      'BWWWsssssWB...',
      'bbbbbbbbbbb...',
      '..tt....tt....',
      '..uu....uu....',
    ),
    /** 勾 */
    's8-ok': S('......P', '.....Pp', 'P...Pp.', 'PP.Pp..', '.PPp...', '..p....'),
  },
  {
    // 小图标（kit 卡片的行、≤ 9 纹素）：大图标自动缩一半会糊成一块，手画一份
    's8-hall': S('...ww...', '.wwWWww.', 'wwwwwwww', '.WsWWsW.', '.WsWWsW.', '.WsWWsW.', 'vvvvvvvv'),
    's8-bulb': S('..YYY..', '.YWYYy.', '.YWYYy.', '.YYYyy.', '..Yyy..', '..SSS..', '..sss..', '...d...'),
    's8-sign': S('BBBBBBBB', 'BWYWWGGB', 'BWYWWGGB', 'BWsssWWB', 'bbbbbbbb', '.t....t.', '.u....u.'),
    's8-sign2': S('BBBBBBBB', 'BWYWWGGB', 'BWYWWGGB', 'BWsssWWB', 'bbbbbbbb', '.t....t.', '.u....u.'),
    's8-paper': S('WWWWWWWw', 'WKKKKKWw', 'WWWWWWWw', 'WssWsssw', 'WssWWWWw', 'WWWWWWWw', 'WsssssWw', 'wwwwwwww'),
    's8-heart': S(
      '.RR...RR.',
      'RWRR.RRRr',
      'RWRRRRRRr',
      'RRRRRRRrr',
      '.RRRRRrr.',
      '..RRRrr..',
      '...RRr...',
      '....r....',
    ),
    's8-heart0': S(
      '.RR...RR.',
      'R..R.R..r',
      'R...R...r',
      'R.......r',
      '.R.....r.',
      '..R...r..',
      '...R.r...',
      '....r....',
    ),
    's8-mic': S(
      '.SSS....',
      'SdSdS.W.',
      'dSdSd..W',
      'SdSdS.W.',
      '.YYY....',
      '.KKK....',
      '..K.....',
      '..K.....',
      '..k.....',
    ),
  },
);

/** 签名板：木板 + 铁夹 + 一张纸，签一个名多一行字迹（0..SIGN_GOAL 行；没签的那几行是浅浅的空线） */
const BOARD_LINES = 8;
const scribble = (i: number) =>
  ['KKK.KKKK', 'KK.KKKK.', '.KKKK.KK', 'KKKK.KKK', 'K.KKK.KK', 'KKK.KK..', 'KK.KKKKK', '.KKK.KKK'][i % 8];
const boardRows = (n: number) => [
  '....SSSS....',
  'TTTTSddSTTTT',
  'TWWWWWWWWWWT',
  ...Array.from({ length: BOARD_LINES }, (_, i) => [
    `TW${i < n ? scribble(i).split('.').join('W') : 'vWvWvWvW'}WT`,
    'TWWWWWWWWWWT',
  ]).flat(),
  'TTTTTTTTTTTT',
  'uuuuuuuuuuuu',
];
registerIcons(
  Object.fromEntries(Array.from({ length: BOARD_LINES + 1 }, (_, n) => [`s8-board${n}`, S(...boardRows(n))])),
);

export const ICON = {
  hall: 's8-hall',
  bulb: 's8-bulb',
  sign: 's8-sign',
  sign2: 's8-sign2',
  paper: 's8-paper',
  heart: 's8-heart',
  heart0: 's8-heart0',
  excl: 's8-excl',
  no: 's8-no',
  ok: 's8-ok',
  mic: 's8-mic',
  hand: 'hand',
} as const;

const CSS = `
.s8-board{position:fixed;left:10px;bottom:calc(150px + env(safe-area-inset-bottom));z-index:7;pointer-events:auto;touch-action:manipulation;
  width:56px;height:76px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:rgba(44,40,72,.32)}
.s8-board[hidden]{display:none}
.s8-board canvas{filter:drop-shadow(0 2px 0 rgba(23,18,48,.6))}
.s8-hush .kit-mark,.s8-hush .kit-ring,.s8-hush .kit-bar,.s8-hush .kit-wheel,.s8-hush .s3-arrow,.s8-hush .s9-bub,.s8-hush .s9-mood{display:none!important}
.s8-txt{font:700 13px/1 system-ui,-apple-system,"PingFang SC",sans-serif;color:${hex(CREAM)};white-space:nowrap;
  text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)};font-variant-numeric:tabular-nums}
.s8-mark{position:fixed;z-index:6;transform:translate(-50%,-100%);pointer-events:none}
.s8-say{position:fixed;z-index:7;transform:translate(-50%,-100%);pointer-events:none;max-width:190px;width:max-content;
  background:${hex(CREAM)};color:${hex(INK)};border:2px solid ${hex(INK)};border-radius:7px;box-shadow:0 2px 0 ${hex(INK)};
  padding:4px 7px 5px;font:600 13px/1.25 system-ui,-apple-system,"PingFang SC",sans-serif}
.s8-say b{display:flex;align-items:center;gap:4px;font-size:11px;opacity:.85;white-space:nowrap;font-weight:700}
.s8-say::after{content:"";position:absolute;left:50%;bottom:-8px;margin-left:-5px;border:5px solid transparent;border-top:6px solid ${hex(INK)}}
.s8-grip{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:8;pointer-events:auto;
  width:min(340px,92vw);background:${hex(CREAM)};color:${hex(INK)};border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};
  padding:10px 12px;display:flex;align-items:center;gap:12px;touch-action:none;user-select:none;-webkit-user-select:none}
.s8-grip .col{flex:1;display:flex;flex-direction:column;gap:6px;min-width:0}
.s8-grip .hd{display:flex;align-items:center;gap:6px;font:600 14px/1.1 system-ui,-apple-system,"PingFang SC",sans-serif;white-space:nowrap}
.s8-grip .trk{position:relative;height:30px;border:2px solid ${hex(INK)};border-radius:4px;background:#e9dcc0}
.s8-grip .zone{position:absolute;top:0;bottom:0;background:#f2c45a;box-shadow:inset 2px 0 0 #c48c58,inset -2px 0 0 #c48c58}
.s8-grip .trk.in .zone{background:#ffe27a}
.s8-grip .fill{position:absolute;left:0;top:0;bottom:0;background:${hex(INK)};opacity:.2}
.s8-grip .hand{position:absolute;top:50%}
.s8-grip .btn{width:76px;height:76px;flex:none;border-radius:50%;border:3px solid ${hex(INK)};background:#fff8e0;box-shadow:0 3px 0 ${hex(INK)};
  display:flex;align-items:center;justify-content:center;touch-action:none}
.s8-grip .btn.on{background:#f2c45a;transform:translateY(2px);box-shadow:0 1px 0 ${hex(INK)}}
`;

function css() {
  if (document.getElementById('s8-css')) return;
  const st = document.createElement('style');
  st.id = 's8-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

/** 图标画成一张 canvas（k = 放大倍数，界面纹素 2 CSS 像素） */
export function iconEl(id: string, k = 2): HTMLCanvasElement {
  const src = spriteCanvas(iconSpriteOf(id), id, true);
  const c = document.createElement('canvas');
  blit(c, src, k);
  c.style.width = `${src.width * k}px`;
  c.style.height = `${src.height * k}px`;
  c.style.imageRendering = 'pixelated';
  return c;
}

const txt = (s: string, cls = 's8-txt') => {
  const e = document.createElement('span');
  e.className = cls;
  e.textContent = s;
  return e;
};

/** 说话的人的小人头（发色、肤色、衣服色三段） */
function headEl(who: Who): HTMLElement {
  const sw = document.createElement('i');
  sw.style.cssText = `display:inline-block;flex:none;width:12px;height:12px;border:2px solid ${hex(INK)};border-radius:3px;background:linear-gradient(${hex(who.hair)} 0 35%,${hex(who.skin)} 35% 65%,${hex(who.shirt)} 65%)`;
  return sw;
}

export interface GripOpts {
  who: Who | null;
  name: string;
  zone: [number, number];
  /** 涨到 1 要几秒 */
  rise: number;
}

export interface RallyUi {
  /**
   * 静场（开会时）：别的玩法画在屏幕上的头顶标记、边缘指针、进度环、左上的条、转盘都藏起来；开着的转盘收掉（点外面 = 不选）。
   * 返回这一下是不是刚静下来
   */
  hush(on: boolean): boolean;
  /** 签名板（null = 收起；n = 签了几个，画几行字迹） */
  board(n: number | null): void;
  /** 人头上的标记：key → 世界点 + 图标；不在表里的去掉 */
  marks(list: { key: string; at: THREE.Vector3; icon: string }[]): void;
  /** 人头上说一句（同 key 换掉上一句）；sec 秒后消失 */
  say(key: string, at: () => THREE.Vector3, text: string, who?: Who | null, sec?: number): void;
  /** 握手：按住、松手；返回力度 0..1.15（取消 = null） */
  grip(o: GripOpts): Promise<number | null>;
  readonly gripping: boolean;
  frame(): void;
}

const MAX = 1.15;

export function mountRallyUi(o: { play: Play; canvas: HTMLCanvasElement; onBoardTap(): void }): RallyUi {
  css();
  const { play, canvas } = o;
  const boardEl = document.createElement('div');
  boardEl.className = 's8-board';
  boardEl.hidden = true;
  boardEl.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    o.onBoardTap();
  });
  boardEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.body.appendChild(boardEl);
  let boardN = -1;

  const markEls = new Map<string, { el: HTMLCanvasElement; at: THREE.Vector3; icon: string }>();
  const says = new Map<string, { el: HTMLElement; at: () => THREE.Vector3; until: number }>();
  let gripping = false;

  const ui: RallyUi = {
    get gripping() {
      return gripping;
    },
    hush(on) {
      const was = document.body.classList.contains('s8-hush');
      document.body.classList.toggle('s8-hush', on);
      if (on && !was) {
        // 开着的转盘（kit.wheel 的纱）：在左上角按下、松开 = 点了转盘外面 = 不选，转盘自己收掉
        for (const v of document.querySelectorAll<HTMLElement>('.kit-veil')) {
          const o = { pointerId: 77, clientX: 1, clientY: 1, bubbles: true };
          v.dispatchEvent(new PointerEvent('pointerdown', o));
          v.dispatchEvent(new PointerEvent('pointerup', o));
        }
        // 钥匙串（S3）的纱：点一下就收
        for (const v of document.querySelectorAll<HTMLElement>('.s3-veil'))
          v.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      }
      return on && !was;
    },
    board(n) {
      if (n === null) {
        boardEl.hidden = true;
        boardN = -1;
        return;
      }
      boardEl.hidden = false;
      const k = Math.max(0, Math.min(BOARD_LINES, n));
      if (k === boardN) return;
      boardN = k;
      boardEl.replaceChildren(iconEl(`s8-board${k}`, 3));
    },
    marks(list) {
      const keep = new Set<string>();
      for (const m of list) {
        keep.add(m.key);
        const cur = markEls.get(m.key);
        if (cur && cur.icon === m.icon) {
          cur.at = m.at;
          continue;
        }
        cur?.el.remove();
        const el = iconEl(m.icon, 2);
        el.className = 's8-mark';
        document.body.appendChild(el);
        markEls.set(m.key, { el, at: m.at, icon: m.icon });
      }
      for (const [k, v] of markEls)
        if (!keep.has(k)) {
          v.el.remove();
          markEls.delete(k);
        }
    },
    say(key, at, text, who, sec = 2.6) {
      says.get(key)?.el.remove();
      const el = document.createElement('div');
      el.className = 's8-say';
      if (who) {
        const b = document.createElement('b');
        b.append(headEl(who), who.name);
        el.append(b);
      }
      el.append(text);
      document.body.appendChild(el);
      says.set(key, { el, at, until: performance.now() + sec * 1000 });
    },
    grip({ who, name, zone, rise }) {
      return new Promise((res) => {
        gripping = true;
        const el = document.createElement('div');
        el.className = 's8-grip';
        const col = document.createElement('div');
        col.className = 'col';
        const hd = document.createElement('div');
        hd.className = 'hd';
        if (who) hd.append(headEl(who));
        hd.append(txt(name, ''));
        const trk = document.createElement('div');
        trk.className = 'trk';
        const zoneEl = document.createElement('div');
        zoneEl.className = 'zone';
        zoneEl.style.left = `${(zone[0] / MAX) * 100}%`;
        zoneEl.style.width = `${((zone[1] - zone[0]) / MAX) * 100}%`;
        const fill = document.createElement('div');
        fill.className = 'fill';
        fill.style.width = '0%';
        // 他的手（伸在金色那段正中，掌心朝左）和你的手（跟着力度往右走）：两只手在金色里碰上 = 握得刚好
        const his = iconEl(ICON.hand, 1);
        his.classList.add('hand');
        his.style.left = `${((zone[0] + zone[1]) / 2 / MAX) * 100}%`;
        his.style.transform = 'translate(-30%,-50%) scaleX(-1)';
        const mine = iconEl(ICON.hand, 1);
        mine.classList.add('hand');
        mine.style.left = '0%';
        mine.style.transform = 'translate(-70%,-50%)';
        trk.append(zoneEl, fill, his, mine);
        col.append(hd, trk);
        const btn = document.createElement('div');
        btn.className = 'btn';
        btn.append(iconEl(ICON.hand, 2));
        el.append(col, btn);
        document.body.appendChild(el);
        let t0 = 0;
        let raf = 0;
        let done = false;
        let wasIn = false;
        const finish = (v: number | null) => {
          if (done) return;
          done = true;
          cancelAnimationFrame(raf);
          clearTimeout(idle);
          gripping = false;
          setTimeout(() => el.remove(), v === null ? 0 : 500);
          res(v);
        };
        // 力度 = 按住的时长（真实时间）/ rise；条和两只手只是把它画出来
        const value = () => Math.min(MAX, (performance.now() - t0) / 1000 / rise);
        const show = (v: number) => {
          const pct = `${(v / MAX) * 100}%`;
          fill.style.width = pct;
          mine.style.left = pct;
          const inZ = v >= zone[0] && v <= zone[1];
          trk.classList.toggle('in', inZ);
          if (inZ && !wasIn) (navigator as Navigator & { vibrate?: (n: number) => boolean }).vibrate?.(25);
          wasIn = inZ;
        };
        const draw = () => {
          const v = value();
          show(v);
          if (v >= MAX) {
            release();
            return;
          }
          raf = requestAnimationFrame(draw);
        };
        const release = () => {
          if (!t0) return;
          const v = value();
          btn.classList.remove('on');
          show(v);
          t0 = 0;
          finish(v);
        };
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (done || t0) return;
          btn.setPointerCapture?.(e.pointerId);
          t0 = performance.now();
          btn.classList.add('on');
          raf = requestAnimationFrame(draw);
        });
        btn.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          release();
        });
        btn.addEventListener('pointercancel', () => release());
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
        // 8 秒没按 = 算了
        const idle = setTimeout(() => {
          if (!t0) finish(null);
        }, 8000);
      });
    },
    frame() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      for (const m of markEls.values()) {
        const p = play.project(m.at, w, h);
        const off = p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20;
        m.el.style.display = off ? 'none' : '';
        m.el.style.left = `${p.x}px`;
        m.el.style.top = `${p.y}px`;
      }
      const now = performance.now();
      for (const [k, v] of says) {
        if (now > v.until) {
          v.el.remove();
          says.delete(k);
          continue;
        }
        const p = play.project(v.at(), w, h);
        const half = v.el.offsetWidth / 2;
        v.el.style.left = `${Math.max(half + 4, Math.min(w - half - 4, p.x))}px`;
        v.el.style.top = `${Math.max(v.el.offsetHeight + 6, p.y - 8)}px`;
      }
    },
  };
  return ui;
}
