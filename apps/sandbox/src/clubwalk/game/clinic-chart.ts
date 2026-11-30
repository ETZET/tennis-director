// S6 的"病历条"：有病人的时候贴在左上（日钟下面）的一小块图标格子：谁、什么症状、查到的线索。
// 第 3 版（review-2 第 0、5 条）：只记事实，不下判断——每条线索一个格子（图标 + 一两个字或数：61、2号、✓），不标颜色、不写"偏紧"；
// 点它在拇指区开一张写全的卡（还是只有事实）。守界面规则：只在左边 ≤ 64 px 宽（画面中间 60% 不碰）。

import type { Who } from '../../clubsite/hud';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';

export interface ChartCell {
  icon: string;
  /** 一两个字或一个数（事实）；没有就只有图标 */
  text?: string;
  /** dim = 上回的 / 还没查到（他在哪个场） */
  tone?: 'dim';
  /** 刚查出来的（闪一下） */
  fresh?: boolean;
}

const CSS = `
.s6-chart{position:fixed;left:max(6px,env(safe-area-inset-left));top:calc(max(6px,env(safe-area-inset-top)) + 132px);z-index:6;width:58px;
  display:grid;grid-template-columns:1fr 1fr;gap:2px;padding:4px;background:rgba(44,40,72,.62);border-radius:6px;pointer-events:auto;
  font:700 10px/1 system-ui,-apple-system,"PingFang SC",sans-serif;color:${hex(CREAM)};touch-action:manipulation;min-height:44px}
.s6-chart[hidden]{display:none}
.s6-chart .hd{grid-column:1/3;display:flex;align-items:center;justify-content:center;gap:3px;padding-bottom:3px;border-bottom:1px solid rgba(255,240,196,.25)}
.s6-chart .c{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:26px;border-radius:3px;background:rgba(255,240,196,.08);overflow:hidden}
.s6-chart .c span{white-space:nowrap;text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)}}
.s6-chart .c.dim{opacity:.55}
.s6-chart .c.fresh{animation:s6-fresh .9s steps(3,end) 2}
.s6-chart canvas{image-rendering:pixelated;flex:none}
@keyframes s6-fresh{50%{background:rgba(255,240,196,.38)}}
`;

function headSprite(w: Who) {
  return {
    rows: [
      '..HHHHH..',
      '.HHHHHHH.',
      '.HFFFFFH.',
      '.FFKFKFF.',
      '.FFFFFFF.',
      '..FFFFF..',
      '...FFF...',
      '.CCCCCCC.',
      'CCCCCCCCC',
    ],
    keys: { H: w.hair, F: w.skin, C: w.shirt },
  };
}

export function mountChart(onTap: () => void) {
  if (!document.getElementById('s6-css')) {
    const st = document.createElement('style');
    st.id = 's6-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 's6-chart';
  el.hidden = true;
  el.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    onTap();
  });
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.body.appendChild(el);

  const icon = (id: string, px = 16) => {
    const src = spriteCanvas(iconSpriteOf(id), id, true);
    const c = document.createElement('canvas');
    blit(c, src, 1);
    const k = px / Math.max(src.width, src.height);
    c.style.width = `${Math.round(src.width * k)}px`;
    c.style.height = `${Math.round(src.height * k)}px`;
    return c;
  };
  const head = (w: Who, key: string) => {
    const src = spriteCanvas(headSprite(w), `s6-head-${key}`, true);
    const c = document.createElement('canvas');
    blit(c, src, 1);
    c.style.width = `${src.width * 2}px`;
    c.style.height = `${src.height * 2}px`;
    return c;
  };
  let sig = '';
  return {
    el,
    set(who: Who | null, key: string, symptomIcon: string, cells: ChartCell[]) {
      const s = JSON.stringify([key, symptomIcon, cells.map((r) => [r.icon, r.text, r.tone, r.fresh])]);
      el.hidden = false;
      if (s === sig) return;
      sig = s;
      el.replaceChildren();
      const hd = document.createElement('div');
      hd.className = 'hd';
      if (who) hd.appendChild(head(who, key));
      hd.appendChild(icon(symptomIcon, 18));
      el.appendChild(hd);
      for (const r of cells) {
        const c = document.createElement('div');
        c.className = `c${r.tone ? ` ${r.tone}` : ''}${r.fresh ? ' fresh' : ''}`;
        c.appendChild(icon(r.icon, 13));
        if (r.text) {
          const t = document.createElement('span');
          t.textContent = r.text;
          c.appendChild(t);
        }
        el.appendChild(c);
      }
    },
    hide() {
      el.hidden = true;
      sig = '';
    },
  };
}
