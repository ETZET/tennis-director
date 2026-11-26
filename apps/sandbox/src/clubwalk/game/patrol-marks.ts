// S5 场地巡查：人头顶的小标记（一组人今天查没查、正在打一分、鞋底看过了……）。kit 没有"常驻小图标"，先在这里画（同 kit 的像素精灵：
// 墨色描边 + 奶油贴纸边 + 深影，2 倍）；画面中间只许人头上的小东西 —— 标记就是这种。edge = 人在画面外时贴着画面边（告诉你往哪走）。
// 要收进 kit（kit.mark）的话报给 lead / UI 子代理。
import * as THREE from 'three';
import { CREAM } from '../../clubsite/hud/colors';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { Play } from '../../clubsite/play';

interface Mark {
  el: HTMLCanvasElement;
  at: () => THREE.Vector3 | null;
  icon: string;
  edge: boolean;
  /** 一跳一跳（还没查的组） */
  bob: boolean;
  last: { x: number; y: number } | null;
}

export interface Marks {
  set(key: string, at: () => THREE.Vector3 | null, icon: string, o?: { edge?: boolean; bob?: boolean }): void;
  clear(key: string): void;
  clearAll(prefix?: string): void;
  /** 屏幕上的位置（点标记 = 点那组人；上一帧算的） */
  screen(key: string): { x: number; y: number } | null;
  keys(): string[];
  frame(): void;
}

const SCALE = 2;

export function createMarks(play: Play): Marks {
  const root = document.createElement('div');
  root.className = 's5-marks';
  root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6';
  document.body.appendChild(root);
  const marks = new Map<string, Mark>();

  const draw = (el: HTMLCanvasElement, icon: string) => {
    const src = spriteCanvas(iconSpriteOf(icon), `${icon}#ring`, true, CREAM);
    blit(el, src, SCALE);
    el.style.width = `${src.width * SCALE}px`;
    el.style.height = `${src.height * SCALE}px`;
  };

  return {
    set(key, at, icon, o = {}) {
      let m = marks.get(key);
      if (!m) {
        const el = document.createElement('canvas');
        el.style.cssText = 'position:absolute;image-rendering:pixelated;transform:translate(-50%,-100%)';
        root.appendChild(el);
        m = { el, at, icon: '', edge: false, bob: false, last: null };
        marks.set(key, m);
      }
      m.at = at;
      m.edge = !!o.edge;
      m.bob = !!o.bob;
      if (m.icon !== icon) {
        m.icon = icon;
        draw(m.el, icon);
      }
    },
    clear(key) {
      marks.get(key)?.el.remove();
      marks.delete(key);
    },
    clearAll(prefix = '') {
      for (const k of [...marks.keys()]) if (k.startsWith(prefix)) this.clear(k);
    },
    screen: (key) => marks.get(key)?.last ?? null,
    keys: () => [...marks.keys()],
    frame() {
      const W = innerWidth;
      const H = innerHeight;
      const t = performance.now() / 1000;
      for (const m of marks.values()) {
        const v = m.at();
        if (!v) {
          m.el.style.display = 'none';
          m.last = null;
          continue;
        }
        const p = play.project(v, W, H);
        let { x, y } = p;
        const off = x < 0 || x > W || y < 0 || y > H;
        if (off && !m.edge) {
          m.el.style.display = 'none';
          m.last = null;
          continue;
        }
        if (m.edge) {
          // 贴边：上面躲开日钟和钱，下面躲开拇指区的按钮
          x = Math.max(24, Math.min(W - 24, x));
          y = Math.max(130, Math.min(H - 150, y));
        }
        if (m.bob) y -= Math.round(Math.abs(Math.sin(t * 3)) * 4);
        m.el.style.display = '';
        m.el.style.left = `${Math.round(x)}px`;
        m.el.style.top = `${Math.round(y)}px`;
        m.last = { x, y };
      }
    },
  };
}

/** 某个人头顶上方 dy 米的世界点（每帧调；返回同一个 Vector3） */
export function headOf(obj: THREE.Object3D, dy = 2.3): () => THREE.Vector3 {
  const v = new THREE.Vector3();
  return () => {
    obj.getWorldPosition(v);
    v.y += dy;
    return v;
  };
}
