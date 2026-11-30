// 专门的一幕里"点他身上那一处，镜头推过去看"（ZOOM-CLUES，2026-11-29；integ4.md「近景人像 · 推近」）。
// 像医生看 X 光：全身像里每个人身上都有同样几处能推近（手、肘、膝、脚、口袋、拍面、背），有问题的和没问题的看起来一样，
// 玩家自己挑一处推过去、自己比哪里不对。不写字：每一处一个小小的放大镜点（所有人、所有处一模一样，一起轻轻地呼吸），
// 手指按上去那一圈亮起来；点空白处也行（落在离手指最近的那一处）。推近以后点空白或 ✕ = 拉回全身。
//
//   const z = mountZoom(s, spots);      // spots：这一幕里能推近的几处（世界坐标的点 + 推近后一屏短边多少米）
//   z.zoom('hand');                     // 脚本 / 截图直接推过去（instant = 不走动画）
//   z.zoomed();                         // 现在推在哪一处（null = 全身）
//
// 只改镜头（s.view），不碰模拟、不记任何东西：推近只是"看"。
import * as THREE from 'three';
import type { StageScene, StageView } from './stage';

export interface ZoomSpot {
  /** 哪一处（hand / elbow / knee / feet / pocket / racket / back） */
  id: string;
  /** 那一处现在在哪（这一幕的世界坐标；每帧问，跟着姿势和转动走） */
  at(): THREE.Vector3;
  /** 推近后一屏短边多少米 */
  meters: number;
  /** 推近后的俯角（默认 0.1） */
  pitch?: number;
  /** 那一处朝哪（世界方向）：转到背对镜头时那一处的点藏起来（背上那一处只在转过去以后才有）；不给 = 一直有 */
  facing?(): THREE.Vector3;
}

export interface ZoomCtl {
  zoomed(): string | null;
  zoom(id: string | null, instant?: boolean): void;
  /** 放大镜点藏起来（盲测截图） */
  hints(on: boolean): void;
}

const CSS = `
.stg-spot{position:absolute;width:44px;height:44px;margin:-22px 0 0 -22px;padding:0;border:0;background:none;touch-action:none;cursor:pointer;
  -webkit-tap-highlight-color:transparent;transition:opacity .25s}
.stg-spot i{position:absolute;left:12px;top:12px;width:14px;height:14px;border-radius:50%;box-sizing:border-box;border:4px solid #fff6e6;
  box-shadow:0 0 0 2px #171230,inset 0 0 0 2px #171230;opacity:.72;animation:stg-spot 2.6s ease-in-out infinite;transition:transform .12s,opacity .12s}
.stg-spot i::after{content:"";position:absolute;left:9px;top:9px;width:4px;height:8px;background:#fff6e6;box-shadow:0 0 0 2px #171230;transform:rotate(-45deg);transform-origin:2px 0}
.stg-spot.on i{opacity:1;transform:scale(1.7);animation:none}
.stg-spot.off{opacity:0;pointer-events:none}
@keyframes stg-spot{0%,100%{opacity:.55}50%{opacity:.85}}
.stg.zoomed .stg-arrow{visibility:hidden}
`;
let cssDone = false;

const ease = (t: number) => 1 - (1 - t) ** 3;

export function mountZoom(s: StageScene, spots: readonly ZoomSpot[]): ZoomCtl {
  if (!cssDone) {
    cssDone = true;
    const st = document.createElement('style');
    st.id = 'stage-zoom-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const base: StageView = { ...s.view, target: [...s.view.target] as [number, number, number] };
  const shade = s.el.parentElement;
  let cur: ZoomSpot | null = null;
  /** 镜头动画：从 from 到 cur（或 base），t 0..1 */
  let from: StageView = base;
  let t = 1;
  const DUR = 0.38;
  /** 推近时跟着那一处走（低通：手在抖的时候画面不跟着抖） */
  const follow = new THREE.Vector3();
  let showHints = true;

  const dots = new Map<string, HTMLButtonElement>();
  for (const sp of spots) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'stg-spot off';
    b.dataset.spot = sp.id;
    b.setAttribute('aria-label', sp.id);
    b.appendChild(document.createElement('i'));
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      id = e.pointerId;
      x0 = e.clientX;
      y0 = e.clientY;
      b.classList.add('on');
    });
    b.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      b.classList.remove('on');
      if (id === e.pointerId && Math.hypot(e.clientX - x0, e.clientY - y0) < 14) go(sp.id);
      id = -1;
    });
    b.addEventListener('pointercancel', () => {
      id = -1;
      b.classList.remove('on');
    });
    s.el.appendChild(b);
    dots.set(sp.id, b);
  }

  const viewNow = (): StageView => ({ ...s.view, target: [...s.view.target] as [number, number, number] });
  const goalOf = (sp: ZoomSpot | null): StageView =>
    sp ? { yaw: base.yaw, target: [follow.x, follow.y, follow.z], meters: sp.meters, pitch: sp.pitch ?? 0.1 } : base;

  function go(id: string | null, instant = false) {
    const sp = id ? (spots.find((q) => q.id === id) ?? null) : null;
    if (sp === cur) return;
    from = viewNow();
    if (sp) follow.copy(sp.at());
    cur = sp;
    t = instant ? 1 : 0;
    shade?.classList.toggle('zoomed', !!sp);
    if (shade) shade.dataset.zoom = sp?.id ?? '';
    if (instant) s.view = goalOf(cur);
  }

  /** 屏幕上的放大镜点：投到屏幕上，挨得太近的互相推开（每个点 44 px 的按区不重叠） */
  const place = () => {
    const vis = !cur && t >= 1 && showHints;
    const cam = new THREE.Vector3(Math.sin(base.yaw ?? 0), 0, Math.cos(base.yaw ?? 0));
    const pts: { b: HTMLButtonElement; x: number; y: number; on: boolean }[] = [];
    for (const sp of spots) {
      const b = dots.get(sp.id) as HTMLButtonElement;
      const f = sp.facing?.();
      const on = vis && (!f || f.dot(cam) > 0.25);
      const p = s.project(sp.at());
      pts.push({ b, x: p.x, y: p.y, on });
    }
    const live = pts.filter((p) => p.on);
    for (let it = 0; it < 4; it++)
      for (let i = 0; i < live.length; i++)
        for (let j = i + 1; j < live.length; j++) {
          const a = live[i];
          const c = live[j];
          const dx = c.x - a.x;
          const dy = c.y - a.y;
          const d = Math.hypot(dx, dy);
          if (d >= 46) continue;
          const k = (46 - d) / 2 / Math.max(d, 0.01);
          const ux = d < 0.01 ? 1 : dx;
          const uy = d < 0.01 ? 0 : dy;
          a.x -= ux * k;
          a.y -= uy * k;
          c.x += ux * k;
          c.y += uy * k;
        }
    for (const p of pts) {
      p.b.classList.toggle('off', !p.on);
      if (p.on) {
        p.b.style.left = `${Math.round(p.x)}px`;
        p.b.style.top = `${Math.round(p.y)}px`;
      }
    }
  };

  // 每帧（这一幕的 root 里一个空对象：stage 每帧调 userData.update）
  const ctl = new THREE.Object3D();
  ctl.name = 'stage-zoom';
  let placeT = 0;
  ctl.userData.update = (dt: number) => {
    if (cur) follow.lerp(cur.at(), Math.min(1, dt * 3));
    if (t < 1) {
      t = Math.min(1, t + dt / DUR);
      const k = ease(t);
      const g = goalOf(cur);
      const ft = from.target;
      s.view = {
        yaw: base.yaw,
        target: [
          THREE.MathUtils.lerp(ft[0], g.target[0], k),
          THREE.MathUtils.lerp(ft[1], g.target[1], k),
          THREE.MathUtils.lerp(ft[2], g.target[2], k),
        ],
        meters: Math.exp(THREE.MathUtils.lerp(Math.log(from.meters), Math.log(g.meters), k)),
        pitch: THREE.MathUtils.lerp(from.pitch ?? 0.12, g.pitch ?? 0.12, k),
      };
    } else if (cur) s.view = goalOf(cur);
    placeT += dt;
    // 一开场等人站定（0.5 秒）再冒点
    if (placeT > 0.5) place();
  };
  s.root.add(ctl);

  s.onBack = () => {
    if (!cur) return false;
    go(null);
    return true;
  };
  s.onBlank = (x, y) => {
    if (cur) {
      go(null);
      return;
    }
    if (t < 1 || !showHints) return;
    // 没点在点上：离手指最近的那一处（60 px 内）
    let best: ZoomSpot | null = null;
    let bd = 60;
    for (const sp of spots) {
      const b = dots.get(sp.id);
      if (!b || b.classList.contains('off')) continue;
      const d = Math.hypot(Number.parseFloat(b.style.left) - x, Number.parseFloat(b.style.top) - y);
      if (d < bd) {
        bd = d;
        best = sp;
      }
    }
    if (best) {
      const b = dots.get(best.id) as HTMLButtonElement;
      b.classList.add('on');
      setTimeout(() => b.classList.remove('on'), 160);
      go(best.id);
    }
  };

  return {
    zoomed: () => cur?.id ?? null,
    zoom: go,
    hints(on) {
      showHints = on;
      place();
    },
  };
}
