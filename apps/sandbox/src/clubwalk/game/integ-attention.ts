// 注意力预算（INTEG）：各玩法申请头顶标记、左上的条、边缘指针，这里每帧按优先级和离总监的距离挑：同屏最多 3 个头顶标记、
// 1 个条、2 个边缘指针（review-2 第二节第 1 条）。挑法是纯函数（integ-logic.ts 的 pickAttention / pickBar），这里只投影、画。
// 底下照旧是 kit.mark / kit.bar：kit.mark 在画面外会贴着画面边画，那就是"边缘指针"。
// INTEG-2：icon 是世界符号（! ? $）；'$' 画在物件上（包围盒顶上）；条转成顶部窄条（kit2.strip）。
// 第 0 波合 main：放行的标记交给像素界面画（hud.signs）——同 main 的"有活的泡"（实心、带尾巴、慢慢跳，物品图标 / "!"（草帽色）/ "?" / "$" 画在泡里），
// 画面外的用 main 的屏幕边指示（makeEdge）；界面自己的"有活""在找你"和这里合成一个预算（同一个人只画一个，合计头顶 ≤ 3、屏幕边 ≤ 2）。
// 不给 hud = 老样子（kit.mark 的小圆牌）。
import * as THREE from 'three';
import type { HudKit, HudSign, PixelHud, Tone } from '../../clubsite/hud';
import type { Kit2 } from '../../clubsite/hud/kit2';
import type { Anchor, Play } from '../../clubsite/play';
import type { Attention, AttnBar, AttnMarkOpts } from './host';
import { ATTENTION_LIMITS, type AttnReq, pickAttention, pickBar } from './integ-logic';

interface Req {
  kind: 'mark' | 'pointer';
  at: Anchor;
  /** 头顶多高（米）：给了 / '$' 画在物件上时，交给 kit.mark 的是一个算好位置的函数 */
  dy: number | null;
  draw: Anchor;
  icon: string;
  tone: Tone;
  priority: number;
  own: boolean | 'both';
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
  /** 条画成顶部窄条；不给 = 老的左上条 */
  kit2?: Kit2 | null;
  /** 像素界面：放行的标记交给它画（main 的泡和屏幕边指示）；不给 = kit.mark */
  hud?: PixelHud | null;
  /** 这个 Object3D 是不是演员表里的人（'$' 画在物件上时用：人头顶 2.1 米，物件包围盒顶上） */
  isPerson?: (obj: THREE.Object3D) => boolean;
  /** 静场（host.hush）：给了 = 只放行 allow(key) 为真的（发起者的标记、条）；null = 不静 */
  allow?: () => ((key: string) => boolean) | null;
}): AttentionMount {
  const { play, kit, canvas, director } = o;
  /** 物件的包围盒顶（相对原点，米）：第一次算了记住 */
  const tops = new WeakMap<THREE.Object3D, number>();
  const box = new THREE.Box3();
  const topOf = (ob: THREE.Object3D) => {
    let t = tops.get(ob);
    if (t === undefined) {
      box.setFromObject(ob);
      t = Number.isFinite(box.max.y) ? box.max.y - ob.getWorldPosition(new THREE.Vector3()).y + 0.4 : 2.1;
      tops.set(ob, t);
    }
    return t;
  };
  const reqs = new Map<string, Req>();
  /** 交给像素界面画的（hud.signs 每帧来拿）：key → 世界点 */
  let signs: HudSign[] = [];
  const signPos = new Map<string, THREE.Vector3>();
  o.hud?.signs(() => signs);
  const bars = new Map<string, { key: string; spec: AttnBar; priority: number; order: number }>();
  let order = 0;
  let shown = new Map<string, 'head' | 'edge'>();
  /** 现在交给 kit.mark 画着的 key（预算撤掉时要 kit.mark(key, null)） */
  const drawn = new Set<string>();
  let barShown: string | null = null;
  const v = new THREE.Vector3();

  const world = (a: Anchor, dy: number | null = null): THREE.Vector3 | null => {
    if (typeof a === 'function') {
      const r = a();
      return r ? v.copy(r) : null;
    }
    if ((a as { isObject3D?: boolean }).isObject3D) {
      (a as THREE.Object3D).getWorldPosition(v);
      v.y += dy ?? 2.1;
      return v;
    }
    return v.copy(a as THREE.Vector3);
  };
  /** 这一条申请头顶的高度：给了 dy 用 dy；'$' 在不是人的物件上 = 包围盒顶上 0.4；别的 = null（kit 默认 2.1） */
  const dyOf = (at: Anchor, icon: string, dy: number | undefined): number | null => {
    if (dy != null) return dy;
    if (icon !== '$' || !(at as { isObject3D?: boolean }).isObject3D) return null;
    const ob = at as THREE.Object3D;
    return o.isPerson?.(ob) ? null : topOf(ob);
  };
  const drawAnchor = (at: Anchor, dy: number | null): Anchor => {
    if (dy == null) return at;
    const out = new THREE.Vector3();
    return () => {
      const p = world(at, dy);
      return p ? out.copy(p) : null;
    };
  };
  const set = (
    key: string,
    kind: 'mark' | 'pointer',
    at: Anchor | null,
    icon: string,
    tone: Tone,
    pr: number,
    own: boolean | 'both',
    dy0?: number,
  ) => {
    if (!at) {
      reqs.delete(key);
      return;
    }
    const r = reqs.get(key);
    const dy = dyOf(at, icon, dy0);
    if (r) {
      if (r.at !== at || r.dy !== dy) r.draw = drawAnchor(at, dy);
      r.dy = dy;
      r.kind = kind;
      r.at = at;
      r.icon = icon;
      r.tone = tone;
      r.priority = pr;
      r.own = own;
    } else reqs.set(key, { kind, at, dy, draw: drawAnchor(at, dy), icon, tone, priority: pr, own, order: order++ });
  };

  const api: AttentionMount = {
    mark(key, at, icon = 'note', mo: AttnMarkOpts = {}) {
      set(key, 'mark', at, icon, mo.tone ?? 'plain', mo.priority ?? 0, mo.own === 'both' ? 'both' : !!mo.own, mo.dy);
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
      const ok = o.allow?.() ?? null;
      for (const [key, r] of reqs) {
        if (ok && !ok(key)) continue;
        const p = world(r.at, r.dy);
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
      const out: HudSign[] = [];
      for (const [key, where] of shown) {
        const r = reqs.get(key);
        if (!r || (r.own && where === 'head') || r.own === 'both') continue;
        if (o.hud) {
          let pv = signPos.get(key);
          if (!pv) {
            pv = new THREE.Vector3();
            signPos.set(key, pv);
          }
          const pp = pv;
          const rr = r;
          const obj = (r.at as { isObject3D?: boolean }).isObject3D ? (r.at as THREE.Object3D) : null;
          const k2 = o.kit2;
          out.push({
            key,
            where,
            icon: r.icon,
            obj,
            // 他头上同时挂着一句话（kit2.say）：泡让到气泡上面
            avoid: obj && k2 ? () => k2.sayBox(obj) : undefined,
            at: () => {
              const p = world(rr.at, rr.dy);
              return p ? pp.copy(p) : null;
            },
          });
          continue;
        }
        now.add(key);
        kit.mark(`attn:${key}`, r.draw, r.icon, r.tone);
      }
      signs = out;
      for (const k of signPos.keys()) if (!reqs.has(k)) signPos.delete(k);
      for (const key of drawn) if (!now.has(key)) kit.mark(`attn:${key}`, null);
      drawn.clear();
      for (const k of now) drawn.add(k);
      // 条
      const b = pickBar([...bars.values()].filter((x) => !ok || ok(x.key)));
      // 新界面：老的左上条画成顶部窄条（同一个 key，和玩法直接用 host.strip 的一起按 priority 挑）
      if (o.kit2) {
        if (b && b.key !== barShown && barShown) o.kit2.strip(`attn:${barShown}`, null);
        if (b) o.kit2.strip(`attn:${b.key}`, { kind: 'bar', ...b.spec }, b.priority);
        else if (barShown) o.kit2.strip(`attn:${barShown}`, null);
      } else if (b) kit.bar(b.spec);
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
