// 背包（INTEG-2，review-3 第三节）：右下唯一常驻的键；打开是一排扇开的书（钥匙串、日志、人物簿、地图、进度本……），
// 同参考的"背包 → 一扇扇的书"。点一本 = 收起背包、做那件事（开日志、开名册……）；按住一本 = 冒名字。点书外面 = 收起。
// 背包开着时日钟和钱一直看得见（index.ts 给 body 加 pxh-bagopen）。
import { CREAM, hex, INK, INK_SHADOW } from './colors';
import { bookCanvas } from './kit2-draw';
import { hudScale } from './scale';
import { blit } from './sprite';

export interface BagBook {
  id: string;
  icon: string;
  /** 按住时冒的名字 */
  label: string;
  onTap(): void;
}

const ink = hex(INK);
const shadow = hex(INK_SHADOW);
const cream = hex(CREAM);

export const BAG_CSS = `
.pxh-bag{position:absolute;inset:0;pointer-events:auto;touch-action:none;background:rgba(23,18,48,.38);z-index:3}
.pxh-bag[hidden]{display:none!important}
.pxh-bag .books{position:absolute;left:50%;bottom:calc(max(6px, env(safe-area-inset-bottom)) + var(--s) * 34px);transform:translateX(-50%);display:flex;align-items:flex-end;gap:calc(var(--s) * 2px)}
.pxh-bag .book{position:relative;width:calc(var(--s) * 28px);height:calc(var(--s) * 40px);display:grid;place-items:end center;border:0;padding:0;background:none;cursor:pointer;touch-action:none;
  transform-origin:50% 100%;animation:pxh-book .26s steps(4,end) both}
.pxh-bag .book.down canvas{translate:0 calc(var(--s) * -3px)}
@keyframes pxh-book{from{opacity:0;translate:0 40px}to{opacity:1;translate:0 0}}
.pxh-bag .nm{position:absolute;left:50%;bottom:calc(100% + var(--s) * 4px);transform:translateX(-50%);white-space:nowrap;padding:1px 6px;
  font:700 12px/16px "PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif;color:${ink};background:${cream};
  box-shadow:2px 0 0 0 ${ink},-2px 0 0 0 ${ink},0 2px 0 0 ${ink},0 -2px 0 0 ${ink},0 4px 0 0 ${shadow}}
`;

const LONG_MS = 420;

export interface Bag {
  readonly el: HTMLElement;
  open(books: BagBook[]): void;
  close(): void;
  isOpen(): boolean;
}

export function createBag(parent: HTMLElement, onChange: (open: boolean) => void): Bag {
  if (!document.getElementById('pxh-bag-css')) {
    const st = document.createElement('style');
    st.id = 'pxh-bag-css';
    st.textContent = BAG_CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 'pxh-bag';
  el.hidden = true;
  parent.appendChild(el);
  const row = document.createElement('div');
  row.className = 'books';
  el.appendChild(row);
  // 点书外面：收起（这一下不落到场景里）
  el.addEventListener('pointerdown', (e) => {
    if (e.target === el || e.target === row) {
      e.stopPropagation();
      e.preventDefault();
      bag.close();
    }
  });
  const bag: Bag = {
    el,
    open(books) {
      row.replaceChildren();
      const n = books.length;
      books.forEach((bk, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'book';
        b.dataset.id = bk.id;
        b.setAttribute('aria-label', bk.label);
        const c = document.createElement('canvas');
        c.className = 'pxh-px';
        blit(c, bookCanvas(bk.id, bk.icon), hudScale());
        b.appendChild(c);
        // 扇开：中间的直、两边的往外歪、矮一点
        const k = i - (n - 1) / 2;
        b.style.transform = `rotate(${k * 6}deg) translateY(${Math.abs(k) * Math.abs(k) * 3}px)`;
        b.style.animationDelay = `${i * 35}ms`;
        let t0 = 0;
        let timer = 0;
        let nm: HTMLElement | null = null;
        b.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          t0 = performance.now();
          b.classList.add('down');
          timer = window.setTimeout(() => {
            nm = document.createElement('div');
            nm.className = 'nm';
            nm.textContent = bk.label;
            b.appendChild(nm);
          }, LONG_MS);
        });
        const up = (fire: boolean) => {
          clearTimeout(timer);
          nm?.remove();
          nm = null;
          if (!b.classList.contains('down')) return;
          b.classList.remove('down');
          if (fire && performance.now() - t0 < LONG_MS) {
            bag.close();
            bk.onTap();
          }
        };
        b.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          up(true);
        });
        b.addEventListener('pointercancel', () => up(false));
        b.addEventListener('pointerleave', () => up(false));
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        row.appendChild(b);
      });
      el.hidden = false;
      onChange(true);
    },
    close() {
      if (el.hidden) return;
      el.hidden = true;
      onChange(false);
    },
    isOpen: () => !el.hidden,
  };
  return bag;
}
