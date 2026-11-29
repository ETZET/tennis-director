// 手的特写（INTEG-2，review-3 第二节第 3 条）：需要判断或手感的那一步，切到一块居中的特写（纸 / 机器 / 抽屉 / 台面），用手指在里面做——
// 勾格子、签名（手指划过那条线）、拖东西进一个区域（从收银抽屉里拿钱袋、把线轴装上）、拧旋钮（拖着转，吐出数值）；只读的行写事实（异常标红）。
// 右下 ✕ 退出，要确认时一个 ✓。只用 Pointer Events，点按目标 ≥ 44 px。画法：纸 = sheet.ts 那张奶油纸（夹在木夹板上），格子、旋钮是像素图。
//
//   const r = await kit2.closeup({
//     surface: 'paper', title: '提醒单', icon: 'ticket',
//     items: [
//       { kind: 'row', text: '会籍 到 D21', bad: true },
//       { kind: 'check', id: 'court', icon: 'net', text: '没订场占场', value: 40 },
//       { kind: 'sign', id: 'sig' },
//     ],
//     confirm: true,
//   });
//   if (r.ok) …r.checked / r.signed / r.taken / r.knobs
import { PAL } from '../render/palette';
import { CREAM, hex, INK, INK_SHADOW } from './colors';
import { textCanvas } from './font';
import { iconSpriteOf, miniSpriteOf } from './icons';
import { checkBox, disc, knobCanvas, PEN, RED } from './kit2-draw';
import { hudScale } from './scale';
import { tap } from './sheet';
import { blit, spriteCanvas } from './sprite';

export type CloseupSurface = 'paper' | 'machine' | 'drawer' | 'counter';

export type CloseupItem =
  /** 只读的一行（事实）：bad = 标红（"会籍 到 D21"），不写结论 */
  | { kind: 'row'; icon?: string; text: string; value?: string | number; bad?: boolean }
  /** 能勾的格子：value = 明码的钱（罚款 40），画成金币 + 数 */
  | { kind: 'check'; id: string; text: string; icon?: string; value?: number | string; on?: boolean }
  /** 能签的线：手指从左往右划过一大半算签上 */
  | { kind: 'sign'; id: string; text?: string }
  /** 能拖的东西（钱袋、线轴、毛巾）：拖进 spec.zone 算拿走 */
  | { kind: 'drag'; id: string; icon: string }
  /** 能拧的旋钮：拖着转（−135° … +135° = min … max），吐出数值（按 step 取整） */
  | { kind: 'knob'; id: string; text?: string; icon?: string; min: number; max: number; value: number; step?: number }
  /** 分隔虚线 */
  | { kind: 'rule' };

export interface CloseupSpec {
  /** 画面：纸（夹板）/ 机器 / 抽屉 / 台面。默认纸 */
  surface?: CloseupSurface;
  title?: string;
  icon?: string;
  items: CloseupItem[];
  /** 拖进去算拿走的区域（口袋、穿线台）：有 drag 项时要给。count: false = 不写"拿了几个"（挑一样装上，不是全拿走；默认写） */
  zone?: { icon: string; text?: string; count?: boolean };
  /** 要确认：右下多一个 ✓ */
  confirm?: boolean;
  /** 能拖的都拿走、能签的都签上 → 自己收（ok = true）；没有能拖能签的不起作用 */
  auto?: boolean;
  /** 每动一下（勾、签上、拿走一个、拧）：当下的状态 + 动的那一项的 id */
  onChange?(st: CloseupState, id: string): void;
  /** 哪个玩法开的（'s5'……）：静场（host.hush）时只有发起者的特写能开 */
  f?: string;
}

export interface CloseupState {
  checked: string[];
  signed: string[];
  taken: string[];
  knobs: Record<string, number>;
}
export interface CloseupResult extends CloseupState {
  /** ✓ 或 auto 收的 = true；✕ = false（拿走的、勾了的照样交回去，调用方自己决定算不算） */
  ok: boolean;
}

const ramp = (k: keyof typeof PAL, i: 0 | 1 | 2) => PAL[k].ramp[i];
const ink = hex(INK);
const shadow = hex(INK_SHADOW);
const cream = hex(CREAM);
const sp = (n: number) => `calc(var(--s) * ${n}px)`;
const FONT = `"PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif`;
const EDGE = (c: string) =>
  `box-shadow:${sp(1)} 0 0 0 ${c},${sp(-1)} 0 0 0 ${c},0 ${sp(1)} 0 0 ${c},0 ${sp(-1)} 0 0 ${c},0 ${sp(2)} 0 0 ${shadow};`;
const wood = (i: 0 | 1 | 2) => hex(ramp('wood', i));

export const CLOSEUP_CSS = `
.k2c-shade{--s:2;position:fixed;inset:0;z-index:22;background:rgba(23,18,48,.45);pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.k2c-shade.in .k2c-board{animation:k2c-in .22s steps(4,end)}
@keyframes k2c-in{from{scale:.86;opacity:0}to{scale:1;opacity:1}}
.k2c-px{display:block;image-rendering:pixelated;image-rendering:crisp-edges;flex:none}
.k2c-board{position:absolute;left:50%;top:calc(50% - 30px);transform:translate(-50%,-50%);width:min(340px,calc(100vw - 32px));max-height:calc(100vh - 150px);
  display:flex;flex-direction:column;color:${ink};font:600 14px/1.3 ${FONT};letter-spacing:.4px}
.k2c-board.inline{position:relative;left:auto;top:auto;transform:none;margin:22px auto 8px}
@media (orientation:landscape) and (max-height:520px){.k2c-board{top:50%;max-height:calc(100vh - 24px);width:min(360px,calc(100vw - 140px))}}
.k2c-face{position:relative;display:flex;flex-direction:column;gap:${sp(2)};overflow-y:auto;overscroll-behavior:contain;min-height:0;padding:${sp(6)} ${sp(6)} ${sp(5)}}
/* 纸：夹在木夹板上（木头外框 + 顶上一个金属夹子） */
.k2c-board.paper{background:${wood(1)};padding:${sp(5)} ${sp(4)} ${sp(4)};${EDGE(ink)}}
.k2c-board.paper .k2c-face{background:${cream};${EDGE(ink)}}
.k2c-board.paper .clip{position:absolute;left:50%;top:${sp(-6)};transform:translateX(-50%);width:${sp(34)};height:${sp(9)};background:${hex(ramp('rockCool', 0))};${EDGE(ink)}z-index:1}
.k2c-board.paper .clip::after{content:"";position:absolute;left:50%;top:${sp(2)};transform:translateX(-50%);width:${sp(8)};height:${sp(3)};background:${hex(ramp('rockCool', 2))}}
/* 机器：冷灰外壳，字写在深色小屏上 */
.k2c-board.machine{background:${hex(ramp('rockCool', 0))};padding:${sp(4)};${EDGE(ink)}}
.k2c-board.machine .k2c-face{background:${hex(ramp('rockCool', 1))};${EDGE(ink)}}
.k2c-board.machine .k2c-row,.k2c-board.machine .k2c-title{background:${hex(ramp('ironwork', 2))};color:${hex(ramp('palm', 0))};padding:0 ${sp(3)}}
/* 抽屉：木框里一格深色的托盘 */
.k2c-board.drawer{background:${wood(0)};padding:${sp(4)};${EDGE(ink)}}
.k2c-board.drawer .k2c-face{background:${hex(ramp('ironwork', 2))};color:${cream};${EDGE(ink)}}
/* 台面：一块浅木头 */
.k2c-board.counter{background:${wood(2)};padding:${sp(3)};${EDGE(ink)}}
.k2c-board.counter .k2c-face{background:${wood(0)};${EDGE(ink)}}
.k2c-title{display:flex;align-items:center;gap:${sp(3)};font:700 17px/1.2 ${FONT};margin-bottom:${sp(2)}}
.k2c-row{display:flex;align-items:center;gap:${sp(3)};min-height:${sp(14)}}
.k2c-row .tx{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.k2c-row .tx.bad,.k2c-row .v.bad{color:${hex(RED)}}
.k2c-row .v{margin-left:auto;display:flex;align-items:center;gap:${sp(1)}}
.k2c-check{min-height:48px;cursor:pointer;touch-action:manipulation}
.k2c-check.down{filter:brightness(.94)}
.k2c-rule{height:${sp(1)};margin:${sp(2)} 0;background:repeating-linear-gradient(90deg,${hex(ramp('signPaint', 1))} 0 ${sp(2)},transparent ${sp(2)} ${sp(4)})}
/* 签名线：一块能划的地方（52 px 高），左边一个 ×，底下一条虚线 */
.k2c-sign{position:relative;height:56px;margin-top:${sp(2)};touch-action:none;cursor:crosshair}
.k2c-sign .lbl{position:absolute;left:0;top:0;font:600 12px/1.2 ${FONT};opacity:.6}
.k2c-sign .x{position:absolute;left:${sp(1)};bottom:${sp(3)};font:700 16px/1 ${FONT}}
.k2c-sign .ln{position:absolute;left:${sp(10)};right:${sp(2)};bottom:${sp(3)};height:${sp(1)};background:repeating-linear-gradient(90deg,${ink} 0 ${sp(3)},transparent ${sp(3)} ${sp(5)})}
.k2c-sign canvas{position:absolute;inset:0;width:100%;height:100%}
.k2c-sign.done .ln{background:${ink}}
/* 能拖的东西放在托盘里一排；拖进下面的区域算拿走 */
.k2c-tray{display:flex;flex-wrap:wrap;justify-content:center;gap:${sp(3)};padding:${sp(3)} 0}
.k2c-item{width:60px;height:60px;display:grid;place-items:center;touch-action:none;cursor:grab}
.k2c-item.gone{visibility:hidden}
.k2c-ghost{position:fixed;left:0;top:0;z-index:24;pointer-events:none;filter:drop-shadow(0 4px 0 rgba(23,18,48,.5))}
.k2c-ghost.back{transition:transform .18s steps(3,end)}
.k2c-zone{display:flex;align-items:center;justify-content:center;gap:${sp(3)};min-height:64px;margin-top:${sp(2)};
  outline:${sp(1)} dashed currentColor;outline-offset:-${sp(2)};opacity:.85}
.k2c-zone.hot{background:rgba(255,240,196,.18);opacity:1}
.k2c-zone.got{animation:k2c-got .3s steps(3,end)}
@keyframes k2c-got{50%{scale:1.06}}
/* 旋钮：图 + 名字 + 现在的数 */
.k2c-knobs{display:flex;flex-wrap:wrap;justify-content:space-around;gap:${sp(4)}}
.k2c-knob{display:flex;flex-direction:column;align-items:center;gap:${sp(1)};touch-action:none;cursor:grab}
.k2c-knob .cap{display:flex;align-items:center;gap:${sp(2)};font:600 12px/1.2 ${FONT}}
/* 右下：✕（永远有）、✓（要确认时） */
.k2c-btns{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));display:flex;gap:12px}
.k2c-btns button{width:60px;height:60px;border:0;padding:0;background:none;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
.k2c-btns button>*{grid-area:1/1}
.k2c-btns button.down>*{transform:translateY(${sp(1)})}
`;

let cssDone = false;
function injectCss() {
  if (cssDone || document.getElementById('k2c-css')) return;
  cssDone = true;
  const st = document.createElement('style');
  st.id = 'k2c-css';
  st.textContent = CLOSEUP_CSS;
  document.head.appendChild(st);
}

const S = () => hudScale();
const view = (src: HTMLCanvasElement, k = 1, cls = '') => {
  const c = document.createElement('canvas');
  c.className = `k2c-px ${cls}`.trim();
  blit(c, src, S() * k);
  return c;
};
const mini = (id: string) => view(spriteCanvas(miniSpriteOf(id), `kit-mini-${id}`, true));
const big = (id: string, k = 1) => view(spriteCanvas(iconSpriteOf(id), `kit-${id}`, true), k);
const div = (cls: string, ...kids: (Node | null | false | undefined)[]) => {
  const e = document.createElement('div');
  e.className = cls;
  for (const k of kids) if (k) e.appendChild(k);
  return e;
};
const span = (s: string, cls = '') => {
  const e = document.createElement('span');
  e.className = cls;
  e.textContent = s;
  return e;
};
/** 纸上的数（点阵、不描边）：墨色；bad = 红 */
const num = (v: number | string, color = INK) => view(textCanvas(String(v), { color, outline: null }));

/**
 * 建一块特写（不放上屏幕）：画廊里直接放进一格；openCloseup 再套上遮罩和右下的 ✕ ✓。
 * finish(ok) 由 auto 调；el = 那块板子。
 */
export function buildCloseup(
  spec: CloseupSpec,
  finish: (ok: boolean) => void,
): { el: HTMLElement; state(): CloseupState } {
  injectCss();
  const surface = spec.surface ?? 'paper';
  const board = div(`k2c-board ${surface}`);
  if (surface === 'paper') board.appendChild(div('clip'));
  const face = div('k2c-face');
  board.appendChild(face);
  const st: CloseupState = { checked: [], signed: [], taken: [], knobs: {} };
  for (const it of spec.items) {
    if (it.kind === 'check' && it.on) st.checked.push(it.id);
    if (it.kind === 'knob') st.knobs[it.id] = it.value;
  }
  const changed = (id: string) => {
    spec.onChange?.(snapshot(), id);
    if (!spec.auto) return;
    const drags = spec.items.filter((x) => x.kind === 'drag').length;
    const signs = spec.items.filter((x) => x.kind === 'sign').length;
    if (drags + signs === 0) return;
    if (st.taken.length >= drags && st.signed.length >= signs) setTimeout(() => finish(true), 450);
  };
  const snapshot = (): CloseupState => ({
    checked: [...st.checked],
    signed: [...st.signed],
    taken: [...st.taken],
    knobs: { ...st.knobs },
  });

  if (spec.title || spec.icon)
    face.appendChild(div('k2c-title', spec.icon ? big(spec.icon) : null, spec.title ? span(spec.title) : null));

  let tray: HTMLElement | null = null;
  let knobs: HTMLElement | null = null;
  let zone: HTMLElement | null = null;
  const dragIds: string[] = [];
  const onDark = surface === 'drawer';

  for (const it of spec.items) {
    if (it.kind !== 'drag') tray = null;
    if (it.kind !== 'knob') knobs = null;
    if (it.kind === 'rule') face.appendChild(div('k2c-rule'));
    else if (it.kind === 'row') {
      const row = div('k2c-row', it.icon ? mini(it.icon) : null, span(it.text, `tx${it.bad ? ' bad' : ''}`));
      if (it.value != null)
        row.appendChild(div(`v${it.bad ? ' bad' : ''}`, num(it.value, it.bad ? RED : onDark ? CREAM : INK)));
      face.appendChild(row);
    } else if (it.kind === 'check') {
      const box = view(checkBox(st.checked.includes(it.id)));
      const row = div('k2c-row k2c-check', box, it.icon ? mini(it.icon) : null, span(it.text, 'tx'));
      row.setAttribute('role', 'checkbox');
      row.dataset.id = it.id;
      if (it.value != null)
        row.appendChild(div('v', typeof it.value === 'number' ? num(it.value) : span(it.value), mini('coin')));
      tap(row, () => {
        const i = st.checked.indexOf(it.id);
        if (i >= 0) st.checked.splice(i, 1);
        else st.checked.push(it.id);
        blit(box, checkBox(i < 0), S());
        row.setAttribute('aria-checked', String(i < 0));
        changed(it.id);
      });
      face.appendChild(row);
    } else if (it.kind === 'sign') {
      face.appendChild(
        signLine(it, () => {
          if (!st.signed.includes(it.id)) {
            st.signed.push(it.id);
            changed(it.id);
          }
        }),
      );
    } else if (it.kind === 'drag') {
      if (!tray) {
        tray = div('k2c-tray');
        face.appendChild(tray);
      }
      dragIds.push(it.id);
      const b = div('k2c-item', big(it.icon, 1.5));
      b.dataset.id = it.id;
      b.setAttribute('role', 'button');
      tray.appendChild(b);
      dragItem(
        b,
        it.icon,
        () => zone,
        () => {
          st.taken.push(it.id);
          b.classList.add('gone');
          if (zone) {
            zone.classList.remove('got');
            void zone.offsetWidth;
            zone.classList.add('got');
            drawZone();
          }
          changed(it.id);
        },
      );
    } else if (it.kind === 'knob') {
      if (!knobs) {
        knobs = div('k2c-knobs');
        face.appendChild(knobs);
      }
      knobs.appendChild(
        knob(
          it,
          (v) => {
            st.knobs[it.id] = v;
            changed(it.id);
          },
          onDark,
        ),
      );
    }
  }
  // 拖进去的区域（口袋 / 穿线台）：图标 + 一两个字 + 拿了几个（自己出的力，可以写数）
  const zoneCount = view(textCanvas('0', { color: onDark ? CREAM : INK, outline: null }));
  const drawZone = () => {
    blit(
      zoneCount,
      textCanvas(`${st.taken.length}/${dragIds.length}`, { color: onDark ? CREAM : INK, outline: null }),
      S(),
    );
  };
  if (spec.zone) {
    zone = div(
      'k2c-zone',
      big(spec.zone.icon),
      spec.zone.text ? span(spec.zone.text) : null,
      dragIds.length && spec.zone.count !== false ? zoneCount : null,
    );
    face.appendChild(zone);
    drawZone();
  }
  return { el: board, state: snapshot };
}

/** 签名线：手指在上面划，划过的列占线宽 55% 以上算签上（笔迹留着） */
function signLine(it: { id: string; text?: string }, onSigned: () => void): HTMLElement {
  const el = div('k2c-sign');
  el.setAttribute('role', 'button');
  el.dataset.id = it.id;
  el.append(span(it.text ?? '', 'lbl'), span('×', 'x'), div('ln'));
  const c = document.createElement('canvas');
  c.className = 'k2c-px';
  el.appendChild(c);
  let cols: Uint8Array | null = null;
  let last: [number, number] | null = null;
  let done = false;
  const fit = () => {
    const r = el.getBoundingClientRect();
    const w = Math.max(10, Math.round(r.width / S()));
    const h = Math.max(10, Math.round(r.height / S()));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      cols = new Uint8Array(w);
    }
  };
  const at = (e: PointerEvent): [number, number] => {
    const r = el.getBoundingClientRect();
    return [Math.floor((e.clientX - r.left) / S()), Math.floor((e.clientY - r.top) / S())];
  };
  const plot = (x: number, y: number) => {
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = hex(PEN);
    g.fillRect(x, y, 1, 1);
    g.fillRect(x, y + 1, 1, 1);
    if (cols && x >= 0 && x < cols.length) cols[x] = 1;
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    fit();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
    last = at(e);
    plot(...last);
  });
  el.addEventListener('pointermove', (e) => {
    if (!last) return;
    const p = at(e);
    const n = Math.max(Math.abs(p[0] - last[0]), Math.abs(p[1] - last[1]), 1);
    for (let k = 1; k <= n; k++)
      plot(Math.round(last[0] + ((p[0] - last[0]) * k) / n), Math.round(last[1] + ((p[1] - last[1]) * k) / n));
    last = p;
    if (!done && cols) {
      // 线从 × 后面开始：只数线那一段的列
      const x0 = 10;
      let n2 = 0;
      for (let x = x0; x < cols.length - 2; x++) n2 += cols[x];
      if (n2 >= (cols.length - x0 - 2) * 0.55) {
        done = true;
        el.classList.add('done');
        onSigned();
      }
    }
  });
  const up = () => {
    last = null;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  return el;
}

/** 能拖的东西：按住拿起（一个跟着手指的影子），在区域里松手 = 拿走，别处松手 = 回去 */
function dragItem(b: HTMLElement, icon: string, zoneOf: () => HTMLElement | null, onTake: () => void) {
  let ghost: HTMLElement | null = null;
  let id = -1;
  let x0 = 0;
  let y0 = 0;
  const inZone = (x: number, y: number) => {
    const z = zoneOf();
    if (!z) return false;
    const r = z.getBoundingClientRect();
    return x >= r.left - 16 && x <= r.right + 16 && y >= r.top - 16 && y <= r.bottom + 16;
  };
  const place = (x: number, y: number) => {
    if (ghost) ghost.style.transform = `translate(${Math.round(x - 32)}px, ${Math.round(y - 40)}px)`;
  };
  b.addEventListener('pointerdown', (e) => {
    if (b.classList.contains('gone')) return;
    e.preventDefault();
    e.stopPropagation();
    id = e.pointerId;
    try {
      b.setPointerCapture(id);
    } catch {}
    const r = b.getBoundingClientRect();
    x0 = r.left + r.width / 2;
    y0 = r.top + r.height / 2;
    ghost = div('k2c-ghost', big(icon, 2));
    document.body.appendChild(ghost);
    b.style.opacity = '0.3';
    place(e.clientX, e.clientY);
  });
  b.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id || !ghost) return;
    place(e.clientX, e.clientY);
    zoneOf()?.classList.toggle('hot', inZone(e.clientX, e.clientY));
  });
  const end = (e: PointerEvent, cancel: boolean) => {
    if (e.pointerId !== id || !ghost) return;
    id = -1;
    const g = ghost;
    ghost = null;
    zoneOf()?.classList.remove('hot');
    b.style.opacity = '';
    if (!cancel && inZone(e.clientX, e.clientY)) {
      g.remove();
      onTake();
      return;
    }
    g.classList.add('back');
    place(x0, y0 + 8);
    g.style.transform = `translate(${Math.round(x0 - 32)}px, ${Math.round(y0 - 32)}px)`;
    setTimeout(() => g.remove(), 200);
  };
  b.addEventListener('pointerup', (e) => end(e, false));
  b.addEventListener('pointercancel', (e) => end(e, true));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** 旋钮：按住拖着转（角度 = 手指相对旋钮心的方向，12 点为中），min … max 按 step 取整 */
function knob(
  it: { id: string; text?: string; icon?: string; min: number; max: number; value: number; step?: number },
  onSet: (v: number) => void,
  onDark: boolean,
): HTMLElement {
  const step = it.step ?? 1;
  let v = it.value;
  const v01 = () => (it.max === it.min ? 0 : (v - it.min) / (it.max - it.min));
  const k = view(knobCanvas(v01()), 1);
  const val = view(textCanvas(String(v), { color: onDark ? CREAM : INK, outline: null }));
  const capKids: Node[] = [];
  if (it.icon) capKids.push(mini(it.icon));
  if (it.text) capKids.push(span(it.text));
  const el = div('k2c-knob', k, div('cap', ...capKids, val));
  el.setAttribute('role', 'slider');
  el.dataset.id = it.id;
  el.setAttribute('aria-valuenow', String(v));
  let id = -1;
  const setFrom = (e: PointerEvent) => {
    const r = k.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < 6) return;
    const deg = Math.max(-135, Math.min(135, (Math.atan2(dx, -dy) * 180) / Math.PI));
    const raw = it.min + ((deg + 135) / 270) * (it.max - it.min);
    const nv = Math.max(it.min, Math.min(it.max, Math.round(raw / step) * step));
    if (nv === v) return;
    v = Math.round(nv * 1000) / 1000;
    blit(k, knobCanvas(v01()), S());
    blit(val, textCanvas(String(v), { color: onDark ? CREAM : INK, outline: null }), S());
    el.setAttribute('aria-valuenow', String(v));
    onSet(v);
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    id = e.pointerId;
    try {
      el.setPointerCapture(id);
    } catch {}
    setFrom(e);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === id) setFrom(e);
  });
  const up = () => {
    id = -1;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  return el;
}

/** 右下的圆钮（✕ 奶油、✓ 绿）；专门的一幕（clubsite/stage）也用同一种 */
export function roundBtn(kind: 'x' | 'ok', onTap: () => void): HTMLButtonElement {
  injectCss();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `k2c-${kind}`;
  b.setAttribute('aria-label', kind === 'x' ? 'close' : 'ok');
  b.append(
    view(kind === 'ok' ? disc(28, ramp('sage', 0), ramp('sage', 1)) : disc(28, CREAM, ramp('signPaint', 1))),
    view(
      spriteCanvas(
        miniSpriteOf(kind === 'ok' ? 'check' : 'cross'),
        `kit-mini-${kind === 'ok' ? 'check' : 'cross'}`,
        true,
      ),
      1.5,
    ),
  );
  tap(b, onTap);
  return b;
}

/** 开着的特写（静场时一把收掉） */
const openOnes = new Set<(ok: boolean) => void>();
/** 收掉所有开着的特写（当作 ✕） */
export function closeAllCloseups(): void {
  for (const f of [...openOnes]) f(false);
}
export const closeupOpen = () => openOnes.size > 0;

/** 特写放上屏幕：遮罩挡住场景（点不穿），右下 ✕（+ ✓）；关掉时交回结果 */
export function openCloseup(spec: CloseupSpec): Promise<CloseupResult> {
  injectCss();
  return new Promise((res) => {
    const shade = div('k2c-shade in');
    shade.style.setProperty('--s', String(S()));
    let fin = false;
    let built: { el: HTMLElement; state(): CloseupState } | null = null;
    const finish = (ok: boolean) => {
      if (fin) return;
      fin = true;
      openOnes.delete(finish);
      document.body.classList.toggle('k2-closeup', openOnes.size > 0);
      shade.remove();
      res({ ok, ...(built?.state() ?? { checked: [], signed: [], taken: [], knobs: {} }) });
    };
    built = buildCloseup(spec, finish);
    openOnes.add(finish);
    // 开着时右下三键和日钟压暗（像素界面的 style.ts）
    document.body.classList.add('k2-closeup');
    const btns = div('k2c-btns');
    if (spec.confirm) btns.appendChild(roundBtn('ok', () => finish(true)));
    btns.appendChild(roundBtn('x', () => finish(false)));
    shade.append(built.el, btns);
    // 遮罩本身：吞掉点按（不穿到场景），也不关（要关点 ✕）
    shade.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    shade.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(shade);
  });
}
