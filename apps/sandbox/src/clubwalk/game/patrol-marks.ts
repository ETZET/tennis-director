// S5 场地巡查：画面外那几组人的指针（人头上的小圆牌用 kit.mark；人走出画面后 kit.mark 会贴边，但几组叠在一个点上分不清 ——
// 这里换成带场地颜色角标和箭头的指针，贴着画面边、叠在一起时错开）。点指针 = 去那组。
import type * as THREE from 'three';
import { CREAM, hex, INK } from '../../clubsite/hud/colors';
import { miniSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { Play } from '../../clubsite/play';

interface Ptr {
  el: HTMLDivElement;
  ic: HTMLCanvasElement;
  arrow: HTMLDivElement;
  at: () => THREE.Vector3 | null;
  icon: string;
  on: boolean;
  last: { x: number; y: number } | null;
}

export interface Pointers {
  /** at = 这组人的世界点；off = 这一帧它在不在画面外（frame 算） */
  set(key: string, at: () => THREE.Vector3 | null, icon: string, color: string): void;
  clear(key: string): void;
  /** 这一组现在在画面外（指针在显示） */
  off(key: string): boolean;
  screen(key: string): { x: number; y: number } | null;
  frame(): void;
}

const S = 2;

export function createPointers(play: Play): Pointers {
  const root = document.createElement('div');
  root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6';
  document.body.appendChild(root);
  const ptrs = new Map<string, Ptr>();
  return {
    set(key, at, icon, color) {
      let p = ptrs.get(key);
      if (!p) {
        const el = document.createElement('div');
        el.style.cssText = `position:absolute;width:34px;height:34px;transform:translate(-50%,-50%);border-radius:50%;background:${hex(CREAM)};
          box-shadow:0 0 0 2px ${hex(INK)},0 2px 0 2px ${hex(INK)};display:flex;align-items:center;justify-content:center;border:4px solid ${color};box-sizing:border-box`;
        const ic = document.createElement('canvas');
        ic.style.imageRendering = 'pixelated';
        const arrow = document.createElement('div');
        arrow.style.cssText = `position:absolute;width:0;height:0;border:7px solid transparent;left:50%;top:50%`;
        el.append(ic, arrow);
        root.appendChild(el);
        p = { el, ic, arrow, at, icon: '', on: false, last: null };
        ptrs.set(key, p);
      }
      p.at = at;
      if (p.icon !== icon) {
        p.icon = icon;
        blit(p.ic, spriteCanvas(miniSpriteOf(icon), `${icon}#mini`, true), S);
      }
      (p.el.style as CSSStyleDeclaration & { borderColor: string }).borderColor = color;
    },
    clear(key) {
      ptrs.get(key)?.el.remove();
      ptrs.delete(key);
    },
    off: (key) => !!ptrs.get(key)?.on,
    screen: (key) => {
      const p = ptrs.get(key);
      return p?.on ? p.last : null;
    },
    frame() {
      const W = innerWidth;
      const H = innerHeight;
      const shown: { p: Ptr; x: number; y: number; side: 'l' | 'r' | 't' | 'b' }[] = [];
      for (const p of ptrs.values()) {
        const v = p.at();
        const s = v ? play.project(v, W, H) : null;
        p.on = !!s && (s.x < 8 || s.x > W - 8 || s.y < 8 || s.y > H - 8);
        if (!s || !p.on) {
          p.el.style.display = 'none';
          p.last = null;
          continue;
        }
        // 贴边：上面躲开日钟和钱，下面躲开拇指区的按钮
        const x = Math.max(26, Math.min(W - 26, s.x));
        const y = Math.max(150, Math.min(H - 170, s.y));
        const dx = s.x - W / 2;
        const dy = s.y - H / 2;
        const side = Math.abs(dx) * H > Math.abs(dy) * W ? (dx < 0 ? 'l' : 'r') : dy < 0 ? 't' : 'b';
        shown.push({ p, x, y, side });
      }
      // 同一条边上叠在一起的错开（≥ 40 px）
      for (const side of ['l', 'r', 't', 'b'] as const) {
        const on = shown.filter((s) => s.side === side);
        const vert = side === 'l' || side === 'r';
        on.sort((a, b) => (vert ? a.y - b.y : a.x - b.x));
        for (let i = 1; i < on.length; i++) {
          if (vert && on[i].y - on[i - 1].y < 40) on[i].y = on[i - 1].y + 40;
          if (!vert && on[i].x - on[i - 1].x < 40) on[i].x = on[i - 1].x + 40;
        }
      }
      for (const s of shown) {
        const { p } = s;
        p.el.style.display = 'flex';
        p.el.style.left = `${Math.round(s.x)}px`;
        p.el.style.top = `${Math.round(s.y)}px`;
        p.last = { x: s.x, y: s.y };
        const a = p.arrow.style;
        const ink = hex(INK);
        a.borderColor = 'transparent';
        a.transform = '';
        if (s.side === 'l') {
          a.borderRightColor = ink;
          a.transform = 'translate(-38px,-7px)';
        } else if (s.side === 'r') {
          a.borderLeftColor = ink;
          a.transform = 'translate(24px,-7px)';
        } else if (s.side === 't') {
          a.borderBottomColor = ink;
          a.transform = 'translate(-7px,-38px)';
        } else {
          a.borderTopColor = ink;
          a.transform = 'translate(-7px,24px)';
        }
      }
    },
  };
}
