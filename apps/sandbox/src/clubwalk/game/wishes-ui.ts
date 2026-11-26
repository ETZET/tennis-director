// S7 头顶的小圆牌和屏幕边的引路牌（DOM，挂在 kit.root 里，pointer-events 关着）。
//   plate(key, 人, 进度, 图标, 抬高)  人头上一个墨色圆牌：中间是他想做的事的图标，外圈一道黄的进度（0% 也看得出是"一件事"，不像加载圈）；
//                                    带几个人时各自贴在自己头上、按排队顺序一个比一个高一点，不叠成"∞"
//   guides([{ key, icon, to }])      每个不同的目的地一个：在画面里 = 悬在那儿；在画面外 = 贴着屏幕边、箭头指过去（最多 3 个）
// 画面中间 60% 只有人头上的小牌（界面规则 4）；引路牌在画面外时贴边，避开左上日钟和右下拇指区。
import * as THREE from 'three';
import { CREAM, hex, INK, PALE_SUN } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { GameHost } from './host';

interface PlateEl {
  el: HTMLDivElement;
  ring: HTMLCanvasElement;
  icon: HTMLCanvasElement;
  obj: THREE.Object3D;
  prog: number;
  iconId: string;
  lift: number;
  drawn: string;
  seen: boolean;
}

interface GuideEl {
  el: HTMLDivElement;
  icon: HTMLCanvasElement;
  arrow: HTMLDivElement;
  iconId: string;
}

export interface WishUi {
  plate(key: string, obj: THREE.Object3D | null, prog?: number, icon?: string, lift?: number): void;
  guides(list: { key: string; icon: string; to: [number, number] }[]): void;
  /** 圆牌在画面上的位置（浮动数字放在它上面） */
  plateTop(key: string): THREE.Vector3 | null;
  frame(): void;
}

const RING = 22;

export function createWishUi(host: GameHost): WishUi {
  const { kit, play } = host;
  const root = kit.root;
  const plates = new Map<string, PlateEl>();
  const guides: GuideEl[] = [];
  let guideWant: { key: string; icon: string; to: [number, number] }[] = [];
  const tv = new THREE.Vector3();

  const drawRing = (c: HTMLCanvasElement, v: number) => {
    c.width = RING;
    c.height = RING;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, RING, RING);
    const m = RING / 2;
    g.fillStyle = hex(INK);
    g.beginPath();
    g.arc(m, m, m - 0.5, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255,240,196,0.28)';
    g.beginPath();
    g.arc(m, m, m - 2.5, 0, Math.PI * 2);
    g.stroke();
    if (v > 0.001) {
      g.strokeStyle = hex(PALE_SUN);
      g.beginPath();
      g.arc(m, m, m - 2.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, v));
      g.stroke();
    }
  };
  const putIcon = (c: HTMLCanvasElement, id: string, k: number) => {
    blit(c, spriteCanvas(iconSpriteOf(id), id, true), k);
    c.style.imageRendering = 'pixelated';
  };
  const headPos = (obj: THREE.Object3D, lift: number) => {
    obj.getWorldPosition(tv);
    tv.y += lift;
    return tv;
  };

  const ui: WishUi = {
    plate(key, obj, prog = 0, icon = 's7.heart', lift = 2.25) {
      let p = plates.get(key);
      if (!obj) {
        p?.el.remove();
        plates.delete(key);
        return;
      }
      if (!p) {
        const el = document.createElement('div');
        el.style.cssText =
          'position:absolute;transform:translate(-50%,-100%);width:44px;height:44px;pointer-events:none;';
        const ring = document.createElement('canvas');
        ring.style.cssText = 'position:absolute;left:0;top:0;width:44px;height:44px;image-rendering:pixelated;';
        const ic = document.createElement('canvas');
        ic.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);';
        el.append(ring, ic);
        root.appendChild(el);
        p = { el, ring, icon: ic, obj, prog, iconId: '', lift, drawn: '', seen: false };
        plates.set(key, p);
      }
      p.obj = obj;
      p.prog = prog;
      p.lift = lift;
      if (p.iconId !== icon) {
        p.iconId = icon;
        putIcon(p.icon, icon, 1);
      }
    },
    plateTop(key) {
      const p = plates.get(key);
      if (!p) return null;
      return headPos(p.obj, p.lift + 1.25).clone();
    },
    guides(list) {
      guideWant = list.slice(0, 3);
    },
    frame() {
      const W = innerWidth;
      const H = innerHeight;
      // 几块牌挨在一起（几个人站成一堆）：后来的往上挪，不叠
      const placed: { x: number; y: number }[] = [];
      for (const p of plates.values()) {
        const s = play.project(headPos(p.obj, p.lift), W, H);
        const off = s.x < -40 || s.x > W + 40 || s.y < -40 || s.y > H + 40 || !p.obj.visible;
        p.el.style.display = off ? 'none' : 'block';
        if (off) continue;
        let y = s.y;
        for (let k = 0; k < placed.length; k++) {
          const q = placed[k];
          if (Math.abs(q.x - s.x) < 44 && Math.abs(q.y - y) < 44) {
            y = q.y - 46;
            k = -1;
          }
        }
        placed.push({ x: s.x, y });
        p.el.style.left = `${Math.round(s.x)}px`;
        p.el.style.top = `${Math.round(y)}px`;
        const k = p.prog.toFixed(2);
        if (k !== p.drawn) {
          p.drawn = k;
          drawRing(p.ring, p.prog);
        }
      }
      // 引路牌
      while (guides.length < guideWant.length) {
        const el = document.createElement('div');
        el.style.cssText = `position:absolute;transform:translate(-50%,-50%);width:48px;height:48px;border-radius:50%;background:${hex(CREAM)};border:3px solid ${hex(INK)};box-shadow:0 3px 0 ${hex(INK)};display:flex;align-items:center;justify-content:center;pointer-events:none;`;
        const ic = document.createElement('canvas');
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
        const want = guideWant[i];
        if (!want) {
          gd.el.style.display = 'none';
          return;
        }
        tv.set(want.to[0], (play.nav.height(want.to[0], want.to[1]) ?? 0) + 1.6, want.to[1]);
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
        // 几个牌子挤在一处时错开
        for (const o of guides.slice(0, i)) {
          if (o.el.style.display === 'none') continue;
          const ox = Number.parseFloat(o.el.style.left);
          const oy = Number.parseFloat(o.el.style.top);
          if (Math.abs(ox - gx) < 52 && Math.abs(oy - gy) < 52) gy = oy + (gy > H / 2 ? -56 : 56);
        }
        if (gd.iconId !== want.icon) {
          gd.iconId = want.icon;
          putIcon(gd.icon, want.icon, 2);
        }
        gd.el.style.display = 'flex';
        gd.el.style.left = `${Math.round(gx)}px`;
        gd.el.style.top = `${Math.round(gy)}px`;
        if (on) {
          // 在画面里：箭头朝下指着那儿
          gd.arrow.style.transform = 'translate(-50%,-50%) translate(0px,34px) rotate(180deg)';
        } else {
          const a = Math.atan2(s.y - gy, s.x - gx);
          const r = 34;
          gd.arrow.style.transform = `translate(-50%,-50%) translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${a + Math.PI / 2}rad)`;
        }
      });
    },
  };
  return ui;
}
