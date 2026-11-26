// S7 屏幕上的引路牌（DOM，挂在 kit.root 里，pointer-events 关着）。头上的进度环用 kit.ring(…, 'gold')，不在这里。
//   guides([{ key, icon, to }])  每个不同的目的地一块：奶油圆底 + 墨边 + 他那件事的图标 + 箭头；
//                                在画面里 = 悬在那儿、箭头朝下；在画面外 = 贴着屏幕边、箭头指过去（最多 3 块，挤在一处时错开）
// 避开左上日钟和右下拇指区。
import * as THREE from 'three';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { GameHost } from './host';

interface GuideEl {
  el: HTMLDivElement;
  icon: HTMLCanvasElement;
  arrow: HTMLDivElement;
  iconId: string;
}

export interface WishUi {
  guides(list: { key: string; icon: string; to: [number, number] }[]): void;
  frame(): void;
}

export function createWishUi(host: GameHost): WishUi {
  const { kit, play } = host;
  const root = kit.root;
  const guides: GuideEl[] = [];
  let want: { key: string; icon: string; to: [number, number] }[] = [];
  const tv = new THREE.Vector3();

  return {
    guides(list) {
      want = list.slice(0, 3);
    },
    frame() {
      const W = innerWidth;
      const H = innerHeight;
      while (guides.length < want.length) {
        const el = document.createElement('div');
        el.style.cssText = `position:absolute;transform:translate(-50%,-50%);width:48px;height:48px;border-radius:50%;background:${hex(CREAM)};border:3px solid ${hex(INK)};box-shadow:0 3px 0 ${hex(INK)};display:flex;align-items:center;justify-content:center;pointer-events:none;`;
        const ic = document.createElement('canvas');
        ic.style.imageRendering = 'pixelated';
        const arrow = document.createElement('div');
        arrow.style.cssText = `position:absolute;left:50%;top:50%;width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:14px solid ${hex(INK)};transform-origin:50% 50%;`;
        el.append(ic, arrow);
        root.appendChild(el);
        guides.push({ el, icon: ic, arrow, iconId: '' });
      }
      const x0 = 34;
      const x1 = W - 34;
      const y0 = 150;
      const y1 = H - 190;
      guides.forEach((gd, i) => {
        const w = want[i];
        if (!w) {
          gd.el.style.display = 'none';
          return;
        }
        tv.set(w.to[0], (play.nav.height(w.to[0], w.to[1]) ?? 0) + 1.6, w.to[1]);
        const s = play.project(tv, W, H);
        const on = s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
        let gx = s.x;
        let gy = s.y;
        if (!on) {
          const cx = W / 2;
          const cy = (y0 + y1) / 2;
          const dx = s.x - cx;
          const dy = s.y - cy;
          const k = Math.min(Math.abs((x1 - cx) / (dx || 1e-6)), Math.abs((y1 - cy) / (dy || 1e-6)));
          gx = cx + dx * k;
          gy = cy + dy * k;
        }
        // 几块牌挤在一处时错开
        for (const o of guides.slice(0, i)) {
          if (o.el.style.display === 'none') continue;
          const ox = Number.parseFloat(o.el.style.left);
          const oy = Number.parseFloat(o.el.style.top);
          if (Math.abs(ox - gx) < 52 && Math.abs(oy - gy) < 52) gy = oy + (gy > H / 2 ? -56 : 56);
        }
        if (gd.iconId !== w.icon) {
          gd.iconId = w.icon;
          blit(gd.icon, spriteCanvas(iconSpriteOf(w.icon), w.icon, true), 2);
        }
        gd.el.style.display = 'flex';
        gd.el.style.left = `${Math.round(gx)}px`;
        gd.el.style.top = `${Math.round(gy)}px`;
        if (on) gd.arrow.style.transform = 'translate(-50%,-50%) translate(0px,34px) rotate(180deg)';
        else {
          const a = Math.atan2(s.y - gy, s.x - gx);
          gd.arrow.style.transform = `translate(-50%,-50%) translate(${Math.cos(a) * 34}px,${Math.sin(a) * 34}px) rotate(${a + Math.PI / 2}rad)`;
        }
      });
    },
  };
}
