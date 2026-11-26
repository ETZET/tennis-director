// S6 的"病历条"：有病人的时候贴在左上（日钟下面）的一小竖条，图标 + 两三个字：谁、什么症状、查出来的线索。
// 守界面规则：只在左边 ≤ 76 px 宽（画面中间 60% 不碰），图片优先、字是系统字 + 墨色细描边，点它在拇指区开一张写全的卡。

import type { Who } from '../../clubsite/hud';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';

export interface ChartRow {
  icon: string;
  text: string;
  /** warn = 不对劲的（橙），new = 刚查出来的（闪一下），dim = 上回的 */
  tone?: 'warn' | 'plain' | 'dim';
  fresh?: boolean;
}

const CSS = `
.s6-chart{position:fixed;left:max(6px,env(safe-area-inset-left));top:calc(max(6px,env(safe-area-inset-top)) + 132px);z-index:6;width:60px;
  display:flex;flex-direction:column;gap:2px;padding:4px 4px 5px;background:rgba(44,40,72,.62);border-radius:6px;pointer-events:auto;
  font:600 11px/1.15 system-ui,-apple-system,"PingFang SC",sans-serif;color:${hex(CREAM)};touch-action:manipulation}
.s6-chart[hidden]{display:none}
.s6-chart .r{display:flex;align-items:center;gap:3px;min-height:18px;white-space:nowrap;overflow:hidden}
.s6-chart .r span{text-shadow:1px 0 ${hex(INK)},-1px 0 ${hex(INK)},0 1px ${hex(INK)},0 -1px ${hex(INK)}}
.s6-chart .r.warn span{color:#f6b47a}
.s6-chart .r.dim{opacity:.6}
.s6-chart .r.fresh{animation:s6-fresh .9s steps(3,end) 2}
.s6-chart .hd{display:flex;align-items:center;gap:3px;padding-bottom:2px;border-bottom:1px solid rgba(255,240,196,.25)}
.s6-chart canvas{image-rendering:pixelated;flex:none}
@keyframes s6-fresh{50%{background:rgba(255,240,196,.28)}}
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
    set(who: Who | null, key: string, symptomIcon: string, rows: ChartRow[]) {
      const s = JSON.stringify([key, symptomIcon, rows.map((r) => [r.icon, r.text, r.tone])]);
      el.hidden = false;
      if (s === sig) return;
      sig = s;
      el.replaceChildren();
      const hd = document.createElement('div');
      hd.className = 'hd';
      if (who) hd.appendChild(head(who, key));
      hd.appendChild(icon(symptomIcon, 18));
      el.appendChild(hd);
      for (const r of rows) {
        const row = document.createElement('div');
        row.className = `r${r.tone && r.tone !== 'plain' ? ` ${r.tone}` : ''}${r.fresh ? ' fresh' : ''}`;
        row.appendChild(icon(r.icon, 14));
        const t = document.createElement('span');
        t.textContent = r.text;
        row.appendChild(t);
        el.appendChild(row);
      }
    },
    hide() {
      el.hidden = true;
      sig = '';
    },
  };
}
