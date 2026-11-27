// 注意力预算（INTEG）：各玩法申请头顶标记、左上的条、边缘指针，这里每帧按优先级和离总监的距离挑：同屏最多 3 个头顶标记、
// 1 个条、2 个边缘指针（review-2 第二节第 1 条）。挑法是纯函数（integ-logic.ts 的 pickAttention / pickBar），这里只投影、画。
// 底下照旧是 kit.mark / kit.bar：kit.mark 在画面外会贴着画面边画，那就是"边缘指针"。
import * as THREE from 'three';
import type { HudKit, Tone } from '../../clubsite/hud';
import type { Anchor, Play } from '../../clubsite/play';
import type { Attention, AttnBar, AttnMarkOpts } from './host';
import { ATTENTION_LIMITS, type AttnReq, pickAttention, pickBar } from './integ-logic';

interface Req {
  kind: 'mark' | 'pointer';
  at: Anchor;
  icon: string;
  tone: Tone;
  priority: number;
  own: boolean;
  order: number;
}

export interface AttentionMount extends Attention {
  /** 每帧（kit.frame 之前） */
  frame(): void;
  /** 调试：这一帧放行了哪些 */
  debug(): { head: string[]; edge: string[]; bar: string | null; asked: number };
}

export function createAttention(o: {
  play: Play;
  kit: HudKit;
  canvas: HTMLCanvasElement;
  director: THREE.Object3D;
}): AttentionMount {
  const { play, kit, canvas, director } = o;
  const reqs = new Map<string, Req>();
  const bars = new Map<string, { key: string; spec: AttnBar; priority: number; order: number }>();
  let order = 0;
  let shown = new Map<string, 'head' | 'edge'>();
  /** 现在交给 kit.mark 画着的 key（预算撤掉时要 kit.mark(key, null)） */
  const drawn = new Set<string>();
  let barShown: string | null = null;
  const v = new THREE.Vector3();

  const world = (a: Anchor): THREE.Vector3 | null => {
    if (typeof a === 'function') {
      const r = a();
      return r ? v.copy(r) : null;
    }
    if ((a as { isObject3D?: boolean }).isObject3D) {
      (a as THREE.Object3D).getWorldPosition(v);
      v.y += 2.1;
      return v;
    }
    return v.copy(a as THREE.Vector3);
  };
  const set = (
    key: string,
    kind: 'mark' | 'pointer',
    at: Anchor | null,
    icon: string,
    tone: Tone,
    pr: number,
    own: boolean,
  ) => {
    if (!at) {
      reqs.delete(key);
      return;
    }
    const r = reqs.get(key);
    if (r) {
      r.kind = kind;
      r.at = at;
      r.icon = icon;
      r.tone = tone;
      r.priority = pr;
      r.own = own;
    } else reqs.set(key, { kind, at, icon, tone, priority: pr, own, order: order++ });
  };

  const api: AttentionMount = {
    mark(key, at, icon = 'note', mo: AttnMarkOpts = {}) {
      set(key, 'mark', at, icon, mo.tone ?? 'plain', mo.priority ?? 0, !!mo.own);
    },
    pointer(key, at, icon = 'note', priority = 0) {
      set(key, 'pointer', at, icon, 'plain', priority, false);
    },
    bar(key, spec, priority = 0) {
      if (!spec) bars.delete(key);
      else {
        const b = bars.get(key);
        if (b) {
          b.spec = spec;
          b.priority = priority;
        } else bars.set(key, { key, spec, priority, order: order++ });
      }
    },
    shown: (key) => shown.get(key) ?? null,
    frame() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const list: AttnReq[] = [];
      for (const [key, r] of reqs) {
        const p = world(r.at);
        const dist = p ? Math.hypot(p.x - director.position.x, p.z - director.position.z) : Infinity;
        list.push({
          key,
          kind: r.kind,
          priority: r.priority,
          dist,
          order: r.order,
          screen: p ? play.project(p, w, h) : null,
        });
      }
      shown = pickAttention(list, w, h, ATTENTION_LIMITS);
      const now = new Set<string>();
      for (const [key, where] of shown) {
        const r = reqs.get(key);
        if (!r || (r.own && where === 'head')) continue;
        now.add(key);
        kit.mark(`attn:${key}`, r.at, r.icon, r.tone);
      }
      for (const key of drawn) if (!now.has(key)) kit.mark(`attn:${key}`, null);
      drawn.clear();
      for (const k of now) drawn.add(k);
      // 条
      const b = pickBar([...bars.values()]);
      if (b) kit.bar(b.spec);
      else if (barShown) kit.bar(null);
      barShown = b?.key ?? null;
    },
    debug() {
      const head: string[] = [];
      const edge: string[] = [];
      for (const [k, wh] of shown) (wh === 'head' ? head : edge).push(k);
      return { head, edge, bar: barShown, asked: reqs.size };
    },
  };
  return api;
}
