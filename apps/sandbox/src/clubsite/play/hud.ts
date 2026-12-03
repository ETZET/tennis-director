// 玩法界面（DOM 叠层，样式 style.ts 自动塞进页面）：
// - 画面上按住 = 往手指下面走（开车 = 往手指那边开，手指离车越远越快；没有虚拟摇杆）；
//   轻点 = 走过去（点到互动点 / 地上的东西 = 走过去用它）；两指捏 / 滚轮 = 缩放。
// - 右下：大的动作键（按住干活），它上面是拿/放键；都 ≥ 56 px。只在有事可做时出现，字就是要做的事。
// - 顶栏（场景给的数：play.stat）、气泡（play.say / bubble，按相机投影摆，人在画面外就贴着画面边）、提示（play.toast）、
//   互动点头上的小箭头。
// - 键盘（桌面）：WASD/方向键走，空格/E 按住干活，F/回车 拿放。
// - 动作搬到世界里（INTEG-3，docs/lab/2026-11-26-stier/integ3.md）：手指按下以后谁说了算——
//   1. 第二根手指 = 缩放（手势、拖东西都当被打断）；
//   2. 轻点（≤ 250 ms、挪 ≤ 10 px；门诊第 3 轮：按住走路松手不算点）= 点：点人 / 点东西（够得着就做，够不着走过去再做）/ 点地面走过去（play.tapScreen，点击路由在它外面包着）；
//   3. 过了轻点的门槛（按满 140 ms 或挪过 12 px）那一刻：
//      a. 按下的地方是一个能拖的起点（play.handoff.source 的 at）→ 拖东西，松手在人身上 = 递过去；
//      b. 手里的工具登记了手势（play.toolGesture）→ 问它 down：不是 false 就归它（按 / 滑 / 画）；
//      c. 别的 = 按住走（原来的）。
//   边走边画的那串点（play.trail）、点了正走过去的那个东西（脚下一圈）、拖着的东西的小图标 + 能递的人身上一圈，画在 .play-world（不被像素界面藏）。
import * as THREE from 'three';
import type { Anchor, HandSource, Play, ToolGesture } from './control';
import { PLAY_CSS } from './style';

export interface Hud {
  /** 每帧（渲染后）刷新 */
  frame(): void;
  readonly root: HTMLElement;
}

/**
 * 轻点：多短、挪多少以内（门诊第 3 轮 judge-r2：按住 > 250 ms 或手指挪了 > 10 px 的那一下是在走路，松手不算点——
 * 以前 300 ms / 12 px，按住走 150–300 ms 松手 = 又走又点了松手处的平板、待建牌）
 */
const TAP_MS = 250;
const TAP_PX = 10;
/** 按着不动多久算"按住"（开始往手指走） */
const HOLD_MS = 140;

export function createHud(
  play: Play,
  canvas: HTMLCanvasElement,
  opts: { root?: HTMLElement; hint?: string } = {},
): Hud {
  if (!document.getElementById('club-play-css')) {
    const st = document.createElement('style');
    st.id = 'club-play-css';
    st.textContent = PLAY_CSS;
    document.head.appendChild(st);
  }
  const root = opts.root ?? document.body.appendChild(document.createElement('div'));
  root.classList.add('play-root');
  root.innerHTML = `
    <div class="play-bar"></div>
    <div class="play-hint">${opts.hint ?? '按住画面往手指走 · 点地面走过去'}</div>
    <div class="play-mark" hidden></div>
    <div class="play-bubbles"></div>
    <div class="play-toast gone"></div>
    <div class="play-world"><svg class="play-trail" width="100%" height="100%"><polyline /></svg><div class="play-goal" hidden></div><div class="play-hand-rings"></div><div class="play-ghost" hidden></div></div>
    <div class="play-buttons">
      <button class="play-btn play-pick" type="button" hidden></button>
      <button class="play-btn play-use" type="button" hidden></button>
    </div>`;
  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const el = {
    bar: q('.play-bar'),
    hint: q('.play-hint'),
    mark: q('.play-mark'),
    bubbles: q('.play-bubbles'),
    toast: q('.play-toast'),
    pick: q<HTMLButtonElement>('.play-pick'),
    use: q<HTMLButtonElement>('.play-use'),
    trail: q('.play-trail'),
    goal: q('.play-goal'),
    rings: q('.play-hand-rings'),
    ghost: q('.play-ghost'),
  };
  const trailLine = el.trail.querySelector('polyline') as SVGPolylineElement;
  const W = () => canvas.clientWidth;
  const Hh = () => canvas.clientHeight;

  // ── 画面上的指针：按住走 / 轻点 / 两指缩放 ──
  // 没有虚拟摇杆（同《Sneaky Sasquatch》）：手指按住画面，总监往手指下面走、车往手指那边开（play.setPointer）。
  // 按下以后挪过 TAP_PX 或按满 HOLD_MS 才算"按住"（不然轻点也会先蹭一步）；第二根手指落下 = 缩放，不走了。
  type P = { x0: number; y0: number; x: number; y: number; t0: number; far: number };
  const ptrs = new Map<number, P>();
  /** 正在按住的那根手指 */
  let steerId: number | null = null;
  /**
   * 这根手指归谁：pending = 还没过轻点的门槛；steer = 按住走；gesture = 工具手势；drag = 拖东西到人身上
   */
  let mode: 'pending' | 'steer' | 'gesture' | 'drag' = 'pending';
  /** 按下的地方是能拖的起点 */
  let grab: HandSource | null = null;
  let gest: ToolGesture | null = null;
  let gestHeld = '';
  const gestPath: THREE.Vector3[] = [];
  let pinch0 = 0;
  let hintGone = false;
  const hideHint = () => {
    if (hintGone) return;
    hintGone = true;
    el.hint.classList.add('gone');
  };
  const steerTo = (p: P) => play.setPointer({ x: p.x, y: p.y, w: W(), h: Hh() });
  const startSteer = (p: P) => {
    mode = 'steer';
    steerTo(p);
    hideHint();
  };
  const gestMove = (p: P) => {
    const g = gest;
    if (!g) return;
    // 手里的东西换了（放下了、被收走了）：手势收掉，这根手指改成按住走
    if ((play.held()?.id ?? '') !== gestHeld) {
      endGesture(true);
      startSteer(p);
      return;
    }
    const fp = play.fingerAt(p.x, p.y, W(), Hh());
    const last = gestPath[gestPath.length - 1];
    if (fp.world && (!last || last.distanceTo(fp.world) >= 0.15)) gestPath.push(fp.world.clone());
    g.move?.(fp, gestPath);
  };
  const endGesture = (cancel: boolean, p?: P) => {
    const g = gest;
    gest = null;
    if (!g) return;
    if (cancel || !p) g.cancel?.();
    else g.up?.(play.fingerAt(p.x, p.y, W(), Hh()), gestPath);
    gestPath.length = 0;
  };
  /** 过了轻点的门槛：拖东西 / 工具手势 / 按住走 */
  const engage = (p: P) => {
    hideHint();
    if (grab) {
      mode = 'drag';
      play.handoff.begin(grab, p.x, p.y, W(), Hh());
      grab = null;
      return;
    }
    const g = play.gestureFor();
    if (g) {
      gestPath.length = 0;
      const f0 = play.fingerAt(p.x0, p.y0, W(), Hh());
      if (f0.world) gestPath.push(f0.world.clone());
      let r: boolean | undefined;
      try {
        r = g.down(f0);
      } catch (e) {
        console.error('[play] tool gesture failed', e);
        r = false;
      }
      if (r !== false) {
        mode = 'gesture';
        gest = g;
        gestHeld = play.held()?.id ?? '';
        if (p.x !== p.x0 || p.y !== p.y0) gestMove(p);
        return;
      }
      gestPath.length = 0;
    }
    startSteer(p);
  };
  /** 这根手指放掉（抬手 / 被第二根手指打断）：cancel = 被打断 */
  const release = (cancel: boolean, p?: P) => {
    if (mode === 'gesture') endGesture(cancel, p);
    else if (mode === 'drag') {
      if (cancel || !p) play.handoff.cancel();
      else play.handoff.end(p.x, p.y);
    }
    grab = null;
    steerId = null;
    mode = 'pending';
    play.setPointer(null);
  };
  const endSteer = () => release(true);
  const pinchDist = () => {
    const pts = [...ptrs.values()];
    return pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
  };

  canvas.addEventListener('pointerdown', (e) => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    const p: P = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), far: 0 };
    ptrs.set(e.pointerId, p);
    if (ptrs.size >= 2) {
      // 第二根手指：缩放（手势、拖东西都当被打断）
      endSteer();
      pinch0 = pinchDist();
      return;
    }
    steerId = e.pointerId;
    mode = 'pending';
    grab = play.handoff.hitSource(p.x, p.y, W(), Hh());
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    p.far = Math.max(p.far, Math.hypot(p.x - p.x0, p.y - p.y0));
    if (e.pointerId === steerId) {
      if (mode === 'steer') steerTo(p);
      else if (mode === 'gesture') gestMove(p);
      else if (mode === 'drag') play.handoff.move(p.x, p.y);
      else if (Math.hypot(p.x - p.x0, p.y - p.y0) > TAP_PX) engage(p);
      return;
    }
    const d = pinchDist();
    if (d > 0) {
      if (pinch0 > 0) play.zoomBy(pinch0 / Math.max(d, 1));
      pinch0 = d;
    }
  });
  const up = (e: PointerEvent) => {
    const p = ptrs.get(e.pointerId);
    ptrs.delete(e.pointerId);
    if (!p) return;
    const ms = performance.now() - p.t0;
    // 挪的距离按整根手指走过的最远处算（挪出去又挪回来也是在走路）
    const tap = ms <= TAP_MS && p.far <= TAP_PX;
    // 手势接过去、可手指没挪、很快就抬了（按满 HOLD_MS 才接，人的轻点常常 100–250 ms）：还是轻点 —— 手势当被打断收掉，
    // 照常点（拿着扫线刷点卷盘下的喷头 = 换手，不是"在那儿画了一个点"）。JOBS-A 第 4 轮
    const quickTool = tap && e.pointerId === steerId && mode === 'gesture';
    // 拖东西接过去的那一下不算轻点
    const owned = e.pointerId === steerId && (mode === 'drag' || (mode === 'gesture' && !quickTool));
    if (e.pointerId === steerId) release(e.type !== 'pointerup' || quickTool, p);
    if (ptrs.size < 2) pinch0 = 0;
    if (tap && !owned && e.type === 'pointerup' && ptrs.size === 0 && pinchDist() === 0) {
      // 这一下按了多久交给 play：平板、待建牌这种只认短按的，按得久一点（按住走路松得快）不算点到它
      play.setTapPress({ ms });
      try {
        play.tapScreen(p.x, p.y, W(), Hh());
      } finally {
        play.setTapPress(null);
      }
      hideHint();
    }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      play.zoomBy(Math.exp(e.deltaY * 0.001));
    },
    { passive: false },
  );

  // ── 按钮 ──
  const press = (b: HTMLButtonElement, down: () => void, upFn?: () => void) => {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {}
      b.classList.add('down');
      down();
    });
    const release = () => {
      if (!b.classList.contains('down')) return;
      b.classList.remove('down');
      upFn?.();
    };
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  press(
    el.use,
    () => play.setUse(true),
    () => play.setUse(false),
  );
  press(el.pick, () => play.pick());

  // ── 键盘（桌面第二布局） ──
  const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    if (MOVE.has(e.code)) {
      play.setKey(e.code, true);
      hideHint();
      e.preventDefault();
    } else if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat) {
      play.setUse(true);
      el.use.classList.add('down');
      e.preventDefault();
    } else if ((e.code === 'KeyF' || e.code === 'Enter') && !e.repeat) {
      play.pick();
      e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => {
    if (MOVE.has(e.code)) play.setKey(e.code, false);
    else if (e.code === 'Space' || e.code === 'KeyE') {
      play.setUse(false);
      el.use.classList.remove('down');
    }
  });
  addEventListener('blur', () => {
    for (const k of MOVE) play.setKey(k, false);
    play.setUse(false);
    endSteer();
  });

  // 拖东西的小图标、人身上的圈
  let ghostOf: HandSource | null = null;
  const ringEls: HTMLDivElement[] = [];
  const dot = () => {
    const d = document.createElement('div');
    d.className = 'play-ghost-dot';
    return d;
  };
  // ── 每帧 ──
  const bubbleEls: HTMLDivElement[] = [];
  let lastUse = '';
  let lastPick = '';
  let lastStats = '';
  let toastId = 0;
  return {
    root,
    frame() {
      // 按着不动满 HOLD_MS：过了轻点的门槛（拖东西 / 工具手势 / 往手指走）
      if (steerId !== null && mode === 'pending') {
        const p = ptrs.get(steerId);
        if (p && performance.now() - p.t0 >= HOLD_MS) engage(p);
      }
      const ui = play.ui();
      const w = W();
      const h = Hh();
      if (ui.use !== lastUse) {
        lastUse = ui.use;
        el.use.textContent = ui.use;
        el.use.hidden = !ui.use;
        if (!ui.use && el.use.classList.contains('down')) {
          el.use.classList.remove('down');
          play.setUse(false);
        }
      }
      el.use.classList.toggle('on', ui.usingNow);
      if (ui.pick !== lastPick) {
        lastPick = ui.pick;
        el.pick.textContent = ui.pick;
        el.pick.hidden = !ui.pick;
      }
      const sk = ui.stats.map((s) => `${s.label}\u0001${s.value}`).join('\u0002');
      if (sk !== lastStats) {
        lastStats = sk;
        el.bar.replaceChildren(
          ...ui.stats.map((s) => {
            const sp = document.createElement('span');
            sp.append(s.label);
            const b = document.createElement('b');
            b.textContent = s.value;
            sp.append(b);
            return sp;
          }),
        );
      }
      // 头上的小箭头
      el.mark.hidden = !ui.mark;
      if (ui.mark) {
        const p = play.project(ui.mark, w, h);
        el.mark.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px)`;
      }
      // 气泡（复用 DOM）
      while (bubbleEls.length < ui.bubbles.length) {
        const b = document.createElement('div');
        b.className = 'play-bubble';
        el.bubbles.appendChild(b);
        bubbleEls.push(b);
      }
      bubbleEls.forEach((b, i) => {
        const a = ui.bubbles[i];
        const wp = a ? anchorPoint(a.anchor, a.dy) : null;
        b.hidden = !wp;
        if (!a || !wp) return;
        if (b.textContent !== a.text) b.textContent = a.text;
        const p = play.project(wp, w, h);
        // 人在画面外：贴着画面边（顶栏下面、按钮左边）
        const x = Math.min(Math.max(p.x, 48), w - 48);
        const y = Math.min(Math.max(p.y, 100), h - 24);
        b.classList.toggle('edge', x !== p.x || y !== p.y);
        b.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`;
      });
      // 提示
      if (ui.toast && ui.toast.id !== toastId) {
        toastId = ui.toast.id;
        el.toast.textContent = ui.toast.text;
      }
      el.toast.classList.toggle('gone', !ui.toast);
      drawWorld(ui.trail, ui.goal, w, h);
    },
  };

  // ── 画在地上 / 手指下面的（不被像素界面藏） ──
  function drawWorld(trail: readonly THREE.Vector3[], goal: THREE.Vector3 | null, w: number, h: number) {
    // 边走边画：还没走到的那串点
    if (trail.length) {
      const pts = [play.director.position, ...trail].map((v) => {
        const p = play.project(v, w, h);
        return `${p.x.toFixed(0)},${p.y.toFixed(0)}`;
      });
      trailLine.setAttribute('points', pts.join(' '));
      el.trail.classList.add('on');
    } else el.trail.classList.remove('on');
    // 点了一个东西、正走过去：它脚下一圈
    el.goal.hidden = !goal;
    if (goal) {
      const p = play.project(goal, w, h);
      el.goal.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px)`;
    }
    // 拖着东西：手指下面它的小图标；能递的人身上一圈（手指下面那个亮）
    const hu = play.handoff.ui();
    el.ghost.hidden = !hu;
    if (hu) {
      if (ghostOf !== hu.src) {
        ghostOf = hu.src;
        el.ghost.replaceChildren(hu.src.ghost?.() ?? dot());
      }
      el.ghost.style.transform = `translate(${hu.x.toFixed(0)}px, ${(hu.y - 30).toFixed(0)}px)`;
      el.ghost.classList.toggle('over', !!hu.over);
    } else ghostOf = null;
    const list = hu?.targets ?? [];
    while (ringEls.length < list.length) {
      const r = document.createElement('div');
      r.className = 'play-hand-ring';
      el.rings.appendChild(r);
      ringEls.push(r);
    }
    ringEls.forEach((r, i) => {
      const t = list[i];
      r.hidden = !t;
      if (!t) return;
      t.obj.getWorldPosition(tmp);
      tmp.y += 0.85;
      const p = play.project(tmp, w, h);
      r.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px)`;
      r.classList.toggle('over', t === hu?.over);
    });
  }
}

const tmp = new THREE.Vector3();
function anchorPoint(a: Anchor, dy: number): THREE.Vector3 | null {
  if (typeof a === 'function') return a();
  if ((a as THREE.Vector3).isVector3) return a as THREE.Vector3;
  const o = a as THREE.Object3D;
  if (!o.parent || !o.visible) return null;
  o.getWorldPosition(tmp);
  tmp.y += dy;
  return tmp.clone();
}
