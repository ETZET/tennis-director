// S8 听证会集结的界面小件（守 redo-ui.md 的界面规则 + stier README「界面」）：
//   - 图标（registerIcons，前缀 s8-）：市政厅、灯泡、院子牌、报纸、心、感叹号、叉
//   - 进度栏：左上日钟下面一列（图标 + 数字）：听证还有几天、签名、牌子（手里几块）、作证、公告；点它 = 上方一行提示下一步去哪
//   - 人头上的小标记：黄色感叹号 = 能找他签名；心 = 他肯来作证（好感够）
//   - 握手：拇指区一张小卡 —— 按住大按钮，力度条往上涨，松在金色那段 = 握得刚好
// 只用 Pointer Events；按钮 ≥ 44 px；画面中间 60% 只有人头上的小标记。
import type * as THREE from 'three';
import { iconSpriteOf, registerIcons, iconRows as S, type Who } from '../../clubsite/hud';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { Play } from '../../clubsite/play';

registerIcons({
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
  's8-heart': S('.RR...RR.', 'RWRR.RRRr', 'RWRRRRRRr', 'RRRRRRRrr', '.RRRRRrr.', '..RRRrr..', '...RRr...', '....r....'),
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
  /** 勾 */
  's8-ok': S('......P', '.....Pp', 'P...Pp.', 'PP.Pp..', '.PPp...', '..p....'),
});

export const ICON = {
  hall: 's8-hall',
  bulb: 's8-bulb',
  sign: 's8-sign',
  paper: 's8-paper',
  heart: 's8-heart',
  heart0: 's8-heart0',
  excl: 's8-excl',
  no: 's8-no',
  ok: 's8-ok',
  hand: 'hand',
} as const;

const CSS = `
.s8-panel{position:fixed;left:8px;top:122px;z-index:7;display:flex;flex-direction:column;gap:2px;pointer-events:auto;
  padding:4px 6px 4px 4px;border-radius:6px;background:rgba(44,40,72,.42);touch-action:manipulation;min-width:44px}
.s8-panel[hidden]{display:none}
.s8-panel .r{display:flex;align-items:center;gap:4px;height:22px}
.s8-panel .r.done{opacity:.55}
.s8-txt{font:700 13px/1 system-ui,-apple-system,"PingFang SC",sans-serif;color:${hex(CREAM)};white-space:nowrap;
  text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)};font-variant-numeric:tabular-nums}
.s8-txt.hot{color:#f6dc84}
.s8-mark{position:fixed;z-index:6;transform:translate(-50%,-100%);pointer-events:none}
.s8-grip{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:8;pointer-events:auto;
  width:min(330px,92vw);background:${hex(CREAM)};color:${hex(INK)};border:2px solid ${hex(INK)};border-radius:8px;box-shadow:0 3px 0 ${hex(INK)};
  padding:10px 12px;display:flex;align-items:center;gap:12px;touch-action:none;user-select:none;-webkit-user-select:none}
.s8-grip .col{flex:1;display:flex;flex-direction:column;gap:6px}
.s8-grip .hd{display:flex;align-items:center;gap:6px;font:600 14px/1.1 system-ui,-apple-system,"PingFang SC",sans-serif}
.s8-grip .trk{position:relative;height:22px;border:2px solid ${hex(INK)};border-radius:4px;background:#e9dcc0;overflow:hidden}
.s8-grip .zone{position:absolute;top:0;bottom:0;background:#f2c45a;box-shadow:inset 2px 0 0 #c48c58,inset -2px 0 0 #c48c58}
.s8-grip .fill{position:absolute;left:0;top:0;bottom:0;background:${hex(INK)};opacity:.78}
.s8-grip .tip{font:600 12px/1 system-ui,-apple-system,"PingFang SC",sans-serif;opacity:.7}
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

export interface PanelRow {
  icon: string;
  text: string;
  done?: boolean;
  hot?: boolean;
}

export interface RallyUi {
  /** 左上的进度栏（null = 收起） */
  panel(rows: PanelRow[] | null): void;
  /** 人头上的标记：key → 世界点 + 图标；不在表里的去掉 */
  marks(list: { key: string; at: THREE.Vector3; icon: string }[]): void;
  /** 握手：按住、松手；返回力度 0..1.2（取消 = null） */
  grip(o: { who: Who | null; name: string; zone: [number, number] }): Promise<number | null>;
  readonly gripping: boolean;
  frame(): void;
}

/** 力度条涨满要多久（秒）：按住的时长 / RISE = 力度；涨过 1 还在涨（捏疼了） */
const RISE = 1.25;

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
  let gripping = false;

  const ui: RallyUi = {
    get gripping() {
      return gripping;
    },
    panel(rows) {
      if (!rows) {
        panelEl.hidden = true;
        panelKey = '';
        return;
      }
      const k = JSON.stringify(rows);
      panelEl.hidden = false;
      if (k === panelKey) return;
      panelKey = k;
      panelEl.replaceChildren(
        ...rows.map((r) => {
          const d = document.createElement('div');
          d.className = `r${r.done ? ' done' : ''}`;
          const ic = iconEl(r.icon, 1.5);
          d.append(ic, txt(r.text, `s8-txt${r.hot ? ' hot' : ''}`));
          if (r.done) d.append(iconEl(ICON.ok, 1.5));
          return d;
        }),
      );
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
    grip({ who, name, zone }) {
      return new Promise((res) => {
        gripping = true;
        const el = document.createElement('div');
        el.className = 's8-grip';
        const col = document.createElement('div');
        col.className = 'col';
        const hd = document.createElement('div');
        hd.className = 'hd';
        if (who) {
          const sw = document.createElement('i');
          sw.style.cssText = `display:inline-block;width:14px;height:14px;border:2px solid ${hex(INK)};border-radius:3px;background:linear-gradient(${hex(who.hair)} 0 35%,${hex(who.skin)} 35% 65%,${hex(who.shirt)} 65%)`;
          hd.append(sw);
        }
        hd.append(txt(name, ''), iconEl(ICON.hand, 1));
        const trk = document.createElement('div');
        trk.className = 'trk';
        const zoneEl = document.createElement('div');
        zoneEl.className = 'zone';
        const MAX = 1.15;
        zoneEl.style.left = `${(zone[0] / MAX) * 100}%`;
        zoneEl.style.width = `${((zone[1] - zone[0]) / MAX) * 100}%`;
        const fill = document.createElement('div');
        fill.className = 'fill';
        fill.style.width = '0%';
        trk.append(zoneEl, fill);
        const tip = txt('按住，松在金色里', 'tip');
        col.append(hd, trk, tip);
        const btn = document.createElement('div');
        btn.className = 'btn';
        btn.append(iconEl(ICON.hand, 2));
        el.append(col, btn);
        document.body.appendChild(el);
        let t0 = 0;
        let raf = 0;
        let done = false;
        const finish = (v: number | null) => {
          if (done) return;
          done = true;
          cancelAnimationFrame(raf);
          clearTimeout(idle);
          gripping = false;
          setTimeout(() => el.remove(), v === null ? 0 : 450);
          res(v);
        };
        // 力度 = 按住的时长（真实时间，按下 → 松开）/ RISE；条只是把它画出来
        const value = () => Math.min(MAX, (performance.now() - t0) / 1000 / RISE);
        const draw = () => {
          fill.style.width = `${(value() / MAX) * 100}%`;
          if (value() >= MAX) {
            release();
            return;
          }
          raf = requestAnimationFrame(draw);
        };
        const release = () => {
          if (!t0) return;
          const v = value();
          btn.classList.remove('on');
          fill.style.width = `${(v / MAX) * 100}%`;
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
          tip.style.visibility = 'hidden';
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
    },
  };
  return ui;
}
