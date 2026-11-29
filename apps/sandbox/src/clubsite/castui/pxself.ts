// 总监自己的人物卡（第 0 波合 main：背包里的"进度本""日志"两本书搬到这里，port-vista 3.3）。
// 名册看板第一格固定是总监的小人头（草帽），点它 = 这张卡；同别人的人物卡一张半屏纸（sheet.ts 的 createSheet），
//   第一层 = 进度本：一行一样（图标 + 一条不带数的条；没碰过的写 ???，不写还差什么）；
//   第二层（卡顶的小箭头，同别人的第二层）= 日志：因果日志按天分组，新的在上。
// 内容由游戏层给（setSelfCard），这里只画；没给 = 看板上没有这一格。
import {
  actIcon,
  bar,
  costChip,
  createSheet,
  iconSpriteOf,
  miniSpriteOf,
  placeIcon,
  px,
  spriteCanvas,
  t,
  tap,
} from '../hud';
import { CREAM, KEYS } from '../hud/colors';

/** 进度本的一行：图标 + 条（v 0..1）；v = null = 没碰过（???） */
export interface SelfRow {
  icon: string;
  /** 图标的名字（点图标卡顶浮出来；读屏） */
  label: string;
  v: number | null;
}
/** 日志的一行 */
export interface SelfLog {
  day: number;
  minute: number;
  icon?: string;
  text: string;
}
export interface SelfCardSpec {
  /** 卡头的名字（"你"） */
  name: string;
  progress(): readonly SelfRow[];
  log(): readonly SelfLog[];
}

let SPEC: SelfCardSpec | null = null;
/** 游戏层登记总监的卡（进度本 + 日志）；null = 撤掉 */
export function setSelfCard(spec: SelfCardSpec | null): void {
  SPEC = spec;
}
export const hasSelfCard = () => !!SPEC;

const CSS = `
.pxs-self { padding-top: calc(var(--s) * 4px); }
.pxf-top { display: flex; gap: calc(var(--s) * 5px); align-items: center; margin-bottom: calc(var(--s) * 3px); }
.pxf-pic { flex: none; margin-top: calc(var(--s) * -16px); background: #5a4e7a; box-shadow: 2px 0 0 0 #2c2848, -2px 0 0 0 #2c2848, 0 2px 0 0 #2c2848, 0 -2px 0 0 #2c2848, 0 4px 0 0 #171230; }
.pxf-rows { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: calc(var(--s) * 2px) calc(var(--s) * 6px); }
.pxf-row { display: flex; align-items: center; gap: calc(var(--s) * 3px); min-height: 36px; }
.pxf-row .pxs-line { opacity: 0.55; }
.pxf-log { max-height: min(40vh, 300px); overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; scrollbar-width: none; display: flex; flex-direction: column; gap: calc(var(--s) * 1px); }
.pxf-log::-webkit-scrollbar { display: none; }
.pxf-l { display: flex; align-items: center; gap: calc(var(--s) * 3px); min-height: 28px; }
.pxf-l .pxs-line { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pxf-d { opacity: 0.6; }
.pxf-fold { position: absolute; left: 50%; top: calc(var(--s) * -22px); transform: translateX(-50%); width: 56px; height: 44px; justify-content: flex-start !important; }
`;

/** 小图标；'pl:<场景>' = 地点的剪影（同名册看板、小地图） */
const mini = (id: string) =>
  id.startsWith('pl:') ? px(placeIcon(id.slice(3))) : px(spriteCanvas(miniSpriteOf(id), `kit-mini-${id}`, true));
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
function div(cls: string, text?: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text !== undefined) d.textContent = text;
  return d;
}

/** 总监的小人头（草帽）：看板第一格、卡头 */
export function selfHead(size = 22): HTMLCanvasElement {
  const src = spriteCanvas(iconSpriteOf('director'), 'self-head', true, CREAM);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(src, Math.floor((size - src.width) / 2), Math.floor((size - src.height) / 2));
  return c;
}

export interface SelfCard {
  open(): void;
  close(): void;
  isOpen(): boolean;
}

export function createSelfCard(): SelfCard {
  if (!document.getElementById('pxf-css')) {
    const st = document.createElement('style');
    st.id = 'pxf-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  let more = false;
  const sheet = createSheet('self', () => {
    more = false;
  });
  function render() {
    const sp = SPEC;
    if (!sp) return;
    const top = div('pxf-top');
    top.appendChild(px(selfHead(32), 1, 'pxf-pic'));
    top.appendChild(div('pxs-name', sp.name));
    const parts: HTMLElement[] = [top];
    if (!more) {
      // 第一层：进度本
      const rows = div('pxf-rows');
      for (const r of sp.progress()) {
        const row = div('pxf-row');
        const ic = mini(r.icon);
        ic.dataset.tip = r.label;
        ic.setAttribute('aria-label', r.label);
        row.appendChild(ic);
        if (r.v === null) row.appendChild(div('pxs-line', '???'));
        else row.appendChild(px(bar(Math.max(0, Math.min(1, r.v)), 40, KEYS.s)));
        rows.appendChild(row);
      }
      parts.push(rows);
    } else {
      // 第二层：日志（按天分组，新的在上）
      const list = div('pxf-log');
      let day = -1;
      const lines = sp.log().slice(-40).reverse();
      for (const l of lines) {
        if (l.day !== day) {
          day = l.day;
          list.appendChild(div('pxs-line pxf-d', t('dayN', { d: day })));
          list.appendChild(div('pxs-rule'));
        }
        const row = div('pxf-l');
        row.appendChild(px(costChip(null, hhmm(l.minute))));
        row.appendChild(mini(l.icon ?? 'note'));
        row.appendChild(div('pxs-line', l.text));
        list.appendChild(row);
      }
      if (!lines.length) list.appendChild(div('pxs-line', '…'));
      parts.push(list);
    }
    const fold = document.createElement('button');
    fold.type = 'button';
    fold.className = 'pxs-btn pxf-fold';
    fold.dataset.more = '1';
    fold.setAttribute('aria-label', more ? t('less') : t('more'));
    const tab = div('pxs-tab');
    tab.appendChild(px(actIcon(more ? 'down' : 'up')));
    fold.appendChild(tab);
    tap(fold, () => {
      more = !more;
      render();
    });
    parts.push(fold);
    sheet.body.replaceChildren(...parts);
  }
  return {
    open() {
      if (!SPEC) return;
      sheet.open();
      render();
    },
    close: () => sheet.close(),
    isOpen: () => sheet.isOpen(),
  };
}
