// S8 听证会集结的界面小件（守 redo-ui.md 的界面规则 + stier README「界面」）：
//   - 图标（registerIcons，前缀 s8-）：市政厅、灯泡、院子牌、报纸、心、感叹号、叉、话筒
//   - 进度栏：左上日钟下面一列（图标 + 数字）+ 一根小拔河条（支持 vs 两条线）；点它 = 上方一行提示下一步去哪
//   - 人头上的小标记：黄色感叹号 = 能找他签名；心 = 他肯来作证（好感够）
//   - 人头上的话（说话气泡：名字 + 一句，≤ 14 字）：证人、主席、来找你的人说话时用（第 1 轮评判：话不要放在屏幕最上方）
//   - 握手：拇指区一张小卡 —— 按住大按钮，你的手往他的手那儿走，两只手在金色那段碰上时松开；碰上那一下震一下
//   - 结果卡：一根拔河条（四件事各一色叠起来、下面被街坊吃掉一截把线往右推、21 / 22 两条线）+ 一句"还差什么"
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
    /** 话筒（上台） */
    's8-mic': S(
      '..SSS..',
      '.SdSdS.',
      '.SSSSS.',
      '.SdSdS.',
      '..SSS..',
      '...d...',
      '.d.d.d.',
      '..ddd..',
      '...d...',
      '..TTT..',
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
    's8-mic': S('.SSS.', 'SdSdS', 'SSSSS', '.SSS.', '..d..', 'd.d.d', '.ddd.', '..d..', '.TTT.'),
  },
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

/** 拔河条的颜色：四件事各一色（签名 = 手的肤色、牌子 = 俱乐部蓝、作证 = 心的红、公告 = 报纸的奶油），反对 = 暗梅紫 */
export const TUG_COLORS = {
  sign: '#e9a77c',
  signs: '#5b84c8',
  witness: '#d9566e',
  notice: '#e8dcb4',
  oppose: '#4a3a5c',
};

export interface TugData {
  parts: { sign: number; signs: number; witness: number; notice: number };
  weight: { sign: number; signs: number; witness: number; notice: number };
  oppose: number;
  /** 没到场扣的（0 = 到场） */
  absent: number;
  win21: number;
  win22: number;
}

/** 画一根拔河条（canvas 像素；w × h）：上半条 = 支持（四色叠起来，没到场的那截打斜线退掉），下半条 = 反对把线往右推 */
export function drawTug(c: HTMLCanvasElement, t: TugData, w: number, h: number, big: boolean) {
  c.width = w;
  c.height = h;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.imageSmoothingEnabled = false;
  const pad = big ? 2 : 1;
  const W0 = w - pad * 2;
  const X = (v: number) => Math.round(pad + Math.max(0, Math.min(1.05, v)) * (W0 / 1.05));
  const topH = Math.round(h * 0.58);
  g.fillStyle = hex(INK);
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#e9dcc0';
  g.fillRect(pad, pad, W0, topH - pad);
  g.fillStyle = '#cbbd9e';
  g.fillRect(pad, topH + 1, W0, h - topH - 1 - pad);
  let v = 0;
  for (const k of ['witness', 'sign', 'signs', 'notice'] as const) {
    const d = t.parts[k] * t.weight[k];
    if (d <= 0) continue;
    g.fillStyle = TUG_COLORS[k];
    g.fillRect(X(v), pad, Math.max(1, X(v + d) - X(v)), topH - pad);
    v += d;
  }
  if (t.absent > 0) {
    const a = X(v - t.absent);
    const b = X(v);
    g.fillStyle = 'rgba(44,40,72,.6)';
    for (let x = a; x < b; x++) for (let y = pad; y < topH; y++) if ((x + y) % 3 === 0) g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = TUG_COLORS.oppose;
  g.fillRect(pad, topH + 1, X(t.oppose) - pad, h - topH - 1 - pad);
  const line = (val: number, col: string) => {
    const x = X(val);
    g.fillStyle = hex(INK);
    g.fillRect(x - 1, 0, big ? 4 : 3, h);
    g.fillStyle = col;
    g.fillRect(x, 0, big ? 2 : 1, h);
  };
  line(t.oppose + t.win21, '#f6dc84');
  line(t.oppose + t.win22, '#ffd23c');
}

const CSS = `
.s8-panel{position:fixed;left:8px;top:122px;z-index:7;display:flex;flex-direction:column;gap:2px;pointer-events:auto;
  padding:4px 6px 4px 4px;border-radius:6px;background:rgba(44,40,72,.42);touch-action:manipulation;min-width:44px}
.s8-panel[hidden]{display:none}
.s8-panel .r{display:flex;align-items:center;gap:4px;height:22px}
.s8-panel .r.done{opacity:.55}
.s8-panel .tug{display:flex;flex-direction:column;gap:2px;margin-top:2px}
.s8-txt{font:700 13px/1 system-ui,-apple-system,"PingFang SC",sans-serif;color:${hex(CREAM)};white-space:nowrap;
  text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)};font-variant-numeric:tabular-nums}
.s8-txt.hot{color:#f6dc84}
.s8-txt.sm{font-size:11px}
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
.s8-grip .tip{font:600 12px/1 system-ui,-apple-system,"PingFang SC",sans-serif;opacity:.75;white-space:nowrap}
.s8-grip .btn{width:76px;height:76px;flex:none;border-radius:50%;border:3px solid ${hex(INK)};background:#fff8e0;box-shadow:0 3px 0 ${hex(INK)};
  display:flex;align-items:center;justify-content:center;touch-action:none}
.s8-grip .btn.on{background:#f2c45a;transform:translateY(2px);box-shadow:0 1px 0 ${hex(INK)}}
.s8-res{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9;pointer-events:auto;
  width:min(350px,93vw);background:${hex(CREAM)};color:${hex(INK)};border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};
  padding:10px 12px;display:flex;flex-direction:column;gap:6px;font:600 14px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif}
.s8-res .hd{display:flex;align-items:center;gap:8px;font-size:17px}
.s8-res .leg{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12px}
.s8-res .leg span{display:flex;align-items:center;gap:3px;white-space:nowrap}
.s8-res .leg i{display:inline-block;width:10px;height:10px;border:1px solid ${hex(INK)}}
.s8-res .lines{position:relative;height:14px;font-size:11px}
.s8-res .lines span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.s8-res .short{font-size:14px;background:#fff8e0;border:2px dashed #c48c58;border-radius:6px;padding:5px 8px}
.s8-res .btns{display:flex;justify-content:flex-end}
.s8-res button{min-width:88px;min-height:44px;border:2px solid ${hex(INK)};border-radius:6px;background:${hex(INK)};color:${hex(CREAM)};font:inherit}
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

export interface PanelRow {
  icon: string;
  text: string;
  done?: boolean;
  hot?: boolean;
}

export interface GripOpts {
  who: Who | null;
  name: string;
  zone: [number, number];
  /** 涨到 1 要几秒 */
  rise: number;
  /** 卡上一句提示（≤ 14 字） */
  tip: string;
}

export interface ResultOpts {
  icon: string;
  title: string;
  stars?: number;
  tug: TugData;
  legend: { key: keyof typeof TUG_COLORS; text: string }[];
  short: string | null;
}

export interface RallyUi {
  /** 左上的进度栏（null = 收起）；tug = 小拔河条 + 一句 */
  panel(rows: PanelRow[] | null, tug?: TugData | null, tugText?: string): void;
  /** 人头上的标记：key → 世界点 + 图标；不在表里的去掉 */
  marks(list: { key: string; at: THREE.Vector3; icon: string }[]): void;
  /** 人头上说一句（同 key 换掉上一句）；sec 秒后消失 */
  say(key: string, at: () => THREE.Vector3, text: string, who?: Who | null, sec?: number): void;
  /** 握手：按住、松手；返回力度 0..1.15（取消 = null） */
  grip(o: GripOpts): Promise<number | null>;
  /** 结果卡（拔河条 + 还差什么）：点"好"收起 */
  result(o: ResultOpts): Promise<void>;
  readonly gripping: boolean;
  frame(): void;
}

const MAX = 1.15;

export function mountRallyUi(o: { play: Play; canvas: HTMLCanvasElement; onPanelTap(): void }): RallyUi {
  css();
  const { play, canvas } = o;
  const panelEl = document.createElement('div');
  panelEl.className = 's8-panel';
  panelEl.hidden = true;
  panelEl.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    o.onPanelTap();
  });
  panelEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.body.appendChild(panelEl);
  let panelKey = '';

  const markEls = new Map<string, { el: HTMLCanvasElement; at: THREE.Vector3; icon: string }>();
  const says = new Map<string, { el: HTMLElement; at: () => THREE.Vector3; until: number }>();
  let gripping = false;

  const ui: RallyUi = {
    get gripping() {
      return gripping;
    },
    panel(rows, tug, tugText) {
      if (!rows) {
        panelEl.hidden = true;
        panelKey = '';
        return;
      }
      const k = JSON.stringify([rows, tug, tugText]);
      panelEl.hidden = false;
      if (k === panelKey) return;
      panelKey = k;
      const kids: HTMLElement[] = rows.map((r) => {
        const d = document.createElement('div');
        d.className = `r${r.done ? ' done' : ''}`;
        d.append(iconEl(r.icon, 1.5), txt(r.text, `s8-txt${r.hot ? ' hot' : ''}`));
        if (r.done) d.append(iconEl(ICON.ok, 1.5));
        return d;
      });
      if (tug) {
        const d = document.createElement('div');
        d.className = 'tug';
        const c = document.createElement('canvas');
        drawTug(c, tug, 46, 8, false);
        c.style.cssText = 'width:92px;height:16px;image-rendering:pixelated';
        d.append(c);
        if (tugText) d.append(txt(tugText, 's8-txt sm hot'));
        kids.push(d);
      }
      panelEl.replaceChildren(...kids);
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
    grip({ who, name, zone, rise, tip }) {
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
        col.append(hd, trk, txt(tip, 'tip'));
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
    result(r) {
      return new Promise((res) => {
        const el = document.createElement('div');
        el.className = 's8-res';
        const hd = document.createElement('div');
        hd.className = 'hd';
        hd.append(iconEl(r.icon, 2), txt(r.title, ''));
        if (r.stars) hd.append(txt('★'.repeat(r.stars), ''));
        const c = document.createElement('canvas');
        drawTug(c, r.tug, 160, 14, true);
        c.style.cssText = 'width:100%;height:28px;image-rendering:pixelated';
        const lines = document.createElement('div');
        lines.className = 'lines';
        const at = (v: number) => `${(Math.max(0, Math.min(1.05, v)) / 1.05) * 100}%`;
        const l21 = txt('21:00', '');
        l21.style.left = at(r.tug.oppose + r.tug.win21);
        const l22 = txt('22:00', '');
        l22.style.left = at(r.tug.oppose + r.tug.win22);
        lines.append(l21, l22);
        const leg = document.createElement('div');
        leg.className = 'leg';
        for (const g of r.legend) {
          const sp = document.createElement('span');
          const sw = document.createElement('i');
          sw.style.background = TUG_COLORS[g.key];
          sp.append(sw, g.text);
          leg.append(sp);
        }
        el.append(hd, lines, c, leg);
        if (r.short) {
          const sh = document.createElement('div');
          sh.className = 'short';
          sh.textContent = r.short;
          el.append(sh);
        }
        const bs = document.createElement('div');
        bs.className = 'btns';
        const ok = document.createElement('button');
        ok.type = 'button';
        ok.className = 's8-ok';
        ok.textContent = '好';
        ok.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          el.remove();
          res();
        });
        bs.append(ok);
        el.append(bs);
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
        document.body.appendChild(el);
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
