// S5 巡查的"手的特写"：上面一块平板（机器的屏，只写事实），下面夹板上一张提醒单（勾违规、每项只写罚款数），一起摆在手里。
// review-3 第五节 S5：点人 → 圆环"查平板" → 平板 → 提醒单 → 勾 → ✓，要 ≤ 4 下；所以提醒单不另翻一页，平板一开，提醒单就从下面递上来
// （原版警察是车载电脑 + 夹板罚单两样东西，这里把两样同时拿在手里）。
//
// 画法全用公共特写（clubsite/hud/closeup.ts 的 buildCloseup：纸 / 机器两种面、格子、行），这里只做两件公共特写没有的事：
//   1. 两块板子叠着放（竖屏上下、横屏左右），右下一个 ✕ 和一个"交单"钮；
//   2. 平板上每个人一排：脸 44 px + 名字 + 一排 45 px 的事实格子（手环 / 鞋底 / 狗：灰 = 没看、绿 = 看到正常的样子、红 = 看到相反的）+ 会籍到哪天（过了是红字）。
//      点哪一排 = 提醒单写给谁（那一排亮一圈，单子抬头换名字）。
// 交单钮：一项没勾 = 一只手（放过）；勾了 = 绿 ✓（开单）。✕ = 先不管（什么都不算）。
// 不写结论、不写后果：按钮上只有罚款的钱（review-2 第 0 条）。
import { iconSpriteOf, miniSpriteOf, spriteCanvas, tap } from '../../clubsite/hud';
import { buildCloseup } from '../../clubsite/hud/closeup';
import { CREAM, hex, PALE_SUN } from '../../clubsite/hud/colors';
import { disc, RED, shrinkBar } from '../../clubsite/hud/kit2-draw';
import { blit } from '../../clubsite/hud/sprite';
import { PAL } from '../../clubsite/render/palette';

export interface TabletRow {
  id: string;
  /** 脸（faceIcon） */
  face: string;
  name: string;
  /** 名字下面一行小字（会籍到哪天、前科）；bad = 红字 */
  note?: string;
  noteBad?: boolean;
  /** 事实格子（cellIcon） */
  cells: string[];
}
export interface TabletPage {
  title: string;
  /** 标题右边（今天 D2 13:05） */
  sub?: string;
  /** 这一阶段要抓的（图标）+ 一条不带数字的进度条 */
  focus: { icons: string[]; progress: number };
  /** 订场那一行 */
  booking: { icon: string; text: string; value?: string; bad?: boolean };
  people: TabletRow[];
  guests: TabletRow[];
}
export interface TicketLine {
  id: string;
  icon: string;
  /** ≤ 4 个字 */
  text: string;
  fee: number;
}
export interface TabletResult {
  /** 'ticket' 开单、'pass' 放过、null = ✕ 先不管 */
  verdict: 'ticket' | 'pass' | null;
  who: string;
  items: string[];
}
export interface TabletOpen {
  done: Promise<TabletResult>;
  /** 收掉（当作 ✕） */
  close(): void;
  /** 调试 / 脚本：现在写给谁 */
  who(): string;
}

const TXT = { ticket: '提醒单', people: '人', guests: '客人', booking: '订场' };

const ramp = (k: keyof typeof PAL, i: 0 | 1 | 2) => PAL[k].ramp[i];
const S = 2;
const CSS = `
.s5t-stack{position:absolute;left:50%;top:max(14px,env(safe-area-inset-top));transform:translateX(-50%);display:flex;flex-direction:column;align-items:stretch;gap:${S * 7}px;
  width:min(372px,calc(100vw - 14px));max-height:calc(100vh - 96px)}
.s5t-stack .k2c-board{position:relative;left:auto;top:auto;transform:none;width:auto;max-height:none;min-height:0;flex:0 1 auto}
.s5t-stack .k2c-board.machine{flex:0 1 auto}
.s5t-paper{animation:s5t-up .3s steps(4,end) .12s both}
@keyframes s5t-up{from{translate:0 60px;opacity:0}to{translate:0 0;opacity:1}}
.s5t-two .k2c-face{display:grid;grid-template-columns:1fr 1fr;column-gap:${S * 3}px}
.s5t-two .k2c-title{grid-column:1/-1}
.s5t-two .k2c-check .tx{font-size:13px}
.s5t-sec{font:700 11px/1 "PingFang SC","Hiragino Sans GB",system-ui,sans-serif;color:${hex(ramp('palm', 0))};opacity:.7;margin:${S * 2}px 0 0 ${S}px;letter-spacing:2px}
.s5t-book .sl{margin-left:auto;white-space:nowrap}
.s5t-book .bad{color:${hex(RED)}}
.s5t-p{min-height:52px;gap:${S * 3}px;cursor:pointer;touch-action:manipulation;outline-offset:-${S}px}
.s5t-p.on{outline:${S}px solid ${hex(PALE_SUN)};background:${hex(ramp('ironwork', 1))} !important}
.s5t-p.down{filter:brightness(1.12)}
.s5t-p .who{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
.s5t-p .who .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s5t-p .who .nt{font-size:12px;opacity:.85}
.s5t-p .who .nt.bad{color:${hex(RED)};opacity:1}
.s5t-p .cells{display:flex;gap:${S * 2}px;flex:none}
.s5t-focus{display:flex;align-items:center;gap:${S * 3}px}
.s5t-focus .bar{margin-left:auto}
.s5t-btns .k2c-ok,.s5t-btns .k2c-x{width:60px;height:60px}
@media (orientation:landscape) and (max-height:520px){
  .s5t-stack{flex-direction:row;align-items:flex-start;top:8px;left:calc(50% - 36px);width:min(780px,calc(100vw - 96px));max-height:calc(100vh - 16px)}
  .s5t-stack .k2c-board{flex:1 1 0;max-height:calc(100vh - 16px)}
  .s5t-paper{margin-top:${S * 6}px}
}
`;
let cssDone = false;
function injectCss() {
  if (cssDone) return;
  cssDone = true;
  const st = document.createElement('style');
  st.id = 's5t-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

const el = (cls: string, ...kids: (Node | null | false | undefined)[]) => {
  const e = document.createElement('div');
  e.className = cls;
  for (const k of kids) if (k) e.appendChild(k);
  return e;
};
const txt = (s: string, cls = '') => {
  const e = document.createElement('span');
  e.className = cls;
  e.textContent = s;
  return e;
};
/** 像素图按 scale 倍放大（最近邻） */
const px = (src: HTMLCanvasElement, scale: number) => {
  const c = document.createElement('canvas');
  c.className = 'k2c-px';
  blit(c, src, scale);
  return c;
};
const icon = (id: string, scale = S, outline = true) =>
  px(spriteCanvas(iconSpriteOf(id), `kit-${id}${outline ? '' : '-n'}`, outline), scale);

/** 右下的圆钮：✕（奶油）；交单（没勾 = 手，勾了 = 绿 ✓） */
function roundBtn(kind: 'x' | 'ok', onTap: () => void): { b: HTMLButtonElement; set(check: boolean): void } {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `k2c-${kind}`;
  b.setAttribute('aria-label', kind === 'x' ? 'close' : 'pass');
  const set = (check: boolean) => {
    b.replaceChildren(
      px(
        kind === 'x'
          ? disc(28, CREAM, ramp('signPaint', 1))
          : check
            ? disc(28, ramp('sage', 0), ramp('sage', 1))
            : disc(28, CREAM, ramp('signPaint', 1)),
        S,
      ),
      px(
        spriteCanvas(
          miniSpriteOf(kind === 'x' ? 'cross' : check ? 'check' : 's5-pass'),
          `kit-mini-${kind === 'x' ? 'cross' : check ? 'check' : 's5-pass'}`,
          true,
        ),
        S * 1.5,
      ),
    );
    if (kind === 'ok') b.setAttribute('aria-label', check ? 'ok' : 'pass');
  };
  set(false);
  tap(b, onTap);
  return { b, set };
}

/** 一个人那一排（点了 = 提醒单写给他） */
function personRow(r: TabletRow, onPick: (id: string) => void): HTMLElement {
  const row = el(
    'k2c-row s5t-p',
    icon(r.face, S * 2),
    el('who', txt(r.name, 'nm'), r.note ? txt(r.note, `nt${r.noteBad ? ' bad' : ''}`) : null),
    el('cells', ...r.cells.map((c) => icon(c, S * 2.5, false))),
  );
  row.dataset.id = r.id;
  row.setAttribute('role', 'button');
  tap(row, () => onPick(r.id));
  return row;
}

/** 平板 + 提醒单放上屏幕；关掉时交回结果 */
export function openTablet(o: {
  page: TabletPage;
  lines: TicketLine[];
  who: string;
  nameOf(id: string): string;
  /** 换了写给谁（平板上点了另一排） */
  onWho?(id: string): void;
}): TabletOpen {
  injectCss();
  let who = o.who;
  let checked: string[] = [];
  let fin = false;
  let resolve: (r: TabletResult) => void = () => {};
  const done = new Promise<TabletResult>((res) => {
    resolve = res;
  });

  // ── 平板（机器的屏）：标题 + 这阶段要抓的 + 订场 + 人 + 客人 ──
  const p = o.page;
  // （订场这一行自己画：公共特写的机器面上，行尾的数是墨色，落在深色屏上看不见）
  const tablet = buildCloseup(
    { surface: 'machine', title: p.sub ? `${p.title}  ${p.sub}` : p.title, icon: 's5-tablet', items: [] },
    () => {},
  );
  tablet.el.classList.add('s5t-tablet');
  const face = tablet.el.querySelector('.k2c-face') as HTMLElement;
  // 这一阶段要抓什么（图标）+ 不带数字的条：标题下面
  const focus = el('k2c-row s5t-focus', ...p.focus.icons.map((id) => icon(id, S)));
  focus.appendChild(el('bar', px(shrinkBar(40, p.focus.progress, false), S)));
  const b = p.booking;
  face.append(
    focus,
    el('s5t-sec', txt(TXT.booking)),
    el(
      'k2c-row s5t-book',
      icon(b.icon, S),
      txt(b.text, `tx${b.bad && !b.value ? ' bad' : ''}`),
      b.value ? txt(b.value, `sl${b.bad ? ' bad' : ''}`) : null,
    ),
  );
  const rows: HTMLElement[] = [];
  const pick = (id: string) => {
    if (fin) return;
    who = id;
    for (const r of rows) r.classList.toggle('on', r.dataset.id === id);
    const t = paper.el.querySelector('.k2c-title span');
    if (t) t.textContent = `${TXT.ticket} · ${o.nameOf(id)}`;
    o.onWho?.(id);
  };
  const section = (label: string, list: TabletRow[]) => {
    if (!list.length) return;
    face.appendChild(el('s5t-sec', txt(label)));
    for (const r of list) {
      const row = personRow(r, pick);
      rows.push(row);
      face.appendChild(row);
    }
  };
  section(TXT.people, p.people);
  section(TXT.guests, p.guests);

  // ── 提醒单（夹板纸）：勾违规，每项只写罚款数 ──
  const paper = buildCloseup(
    {
      surface: 'paper',
      title: `${TXT.ticket} · ${o.nameOf(who)}`,
      icon: 's5-ticket',
      items: o.lines.map((l) => ({ kind: 'check', id: l.id, icon: l.icon, text: l.text, value: l.fee })),
      onChange: (st) => {
        checked = st.checked;
        okBtn.set(checked.length > 0);
      },
    },
    () => {},
  );
  paper.el.classList.add('s5t-paper');
  if (o.lines.length > 3) paper.el.classList.add('s5t-two');

  const shade = el('k2c-shade in s5t');
  shade.style.setProperty('--s', String(S));
  const finish = (verdict: TabletResult['verdict']) => {
    if (fin) return;
    fin = true;
    shade.remove();
    resolve({ verdict, who, items: verdict === 'ticket' ? [...checked] : [] });
  };
  const okBtn = roundBtn('ok', () => finish(checked.length ? 'ticket' : 'pass'));
  const xBtn = roundBtn('x', () => finish(null));
  shade.append(el('s5t-stack', tablet.el, paper.el), el('k2c-btns s5t-btns', okBtn.b, xBtn.b));
  shade.addEventListener('pointerdown', (e) => e.stopPropagation());
  shade.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.appendChild(shade);
  pick(who);
  return { done, close: () => finish(null), who: () => who };
}
