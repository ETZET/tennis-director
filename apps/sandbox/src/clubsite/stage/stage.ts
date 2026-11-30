// 专门的一幕（INTEG-4，docs/lab/2026-11-26-stier/integ4.md）：关键的那一步不叠在鸟瞰上，切到一个专门画的 3D 小场景
// ——病人的正面全身像、摄像机取景、跑步机、货架正面、穿线机上的拍子。用户 2026-11-29 看了《大脚怪》医生的一天定的（研究 丙篇"用户的总结"）。
//
// 怎么画：第二条像素管线（clubsite/render 的 PixelPipeline，借世界那条的渲染器 = 同一块画布、同一个 GL 上下文，
// 着色器程序、几何、贴图都共用，第一次打开不用再编）；纹素对齐、描边、色阶材质都和世界一样，只是相机近、角度自己定。
// 开着这一幕时世界照走（钟、人、来访）但不画（clubvista 的 drawOver），手机上省一整遍渲染。
// 灯：一盏带投影的平行光（和世界的灯一样多、一样的种类 → 材质的着色器程序不变，不重编）。
//
// 框：整屏。左上一块墨色名牌（人名 / 这一幕叫什么，可以不给），底下可以冒一行深色对话框（人当场说一句：名字在框上，一两行），
// 左右 ‹ ›（arrows：转 spin 组），右下 ✕（永远有）、✓（confirm）。里面的东西用手：
//   s.tap(obj, fn)                    点到 obj（或它的子孙）
//   s.drag(obj, { move, drop })        按住拖：obj 跟着手指在"过 obj、正对镜头"的平面上走；松手 drop(x, y, 落在谁身上)
//   s.el                              叠 DOM 控件（按钮、旋钮、小屏）的那一层（整屏、点得穿：控件自己 pointer-events:auto）
// 空白处横着拖 = 转 spin（看全身像时左右转着看）。
import * as THREE from 'three';
import { PixelPipeline } from '../render/pipeline';

export interface StageView {
  /** 镜头看向的点（这一幕自己的坐标，米） */
  target: [number, number, number];
  /** 绕 y 轴（弧度，0 = 从 +z 看过来）；默认 0 */
  yaw?: number;
  /** 俯角（弧度），默认 0.12（几乎平视） */
  pitch?: number;
  /** 一屏短边多少米（竖屏 = 宽） */
  meters: number;
}

export interface StageScene {
  /** 往这里摆东西（这一幕自己的坐标：原点在地上，+z 朝镜头） */
  readonly root: THREE.Group;
  /** ‹ › 和空白处横拖转的那一组（root 的孩子） */
  readonly spin: THREE.Group;
  readonly scene: THREE.Scene;
  /** 那盏平行光（想换方向就改它的 position） */
  readonly light: THREE.DirectionalLight;
  /** DOM 控件层（整屏）：控件自己设 pointer-events:auto */
  readonly el: HTMLElement;
  /** 镜头（改了下一帧生效） */
  view: StageView;
  /** 这一幕里的点 → 屏幕 CSS 像素 */
  project(v: THREE.Vector3): { x: number; y: number };
  /** 屏幕上 (x, y) 点到的第一个东西（among 给了就只在它们里找，返回 among 里那一个） */
  pick(x: number, y: number, among?: readonly THREE.Object3D[]): THREE.Object3D | null;
  /** 屏幕上 (x, y) 落在"过 at、正对镜头"的平面上哪一点 */
  unproject(x: number, y: number, at: THREE.Vector3): THREE.Vector3;
  tap(obj: THREE.Object3D, fn: () => void): () => void;
  drag(obj: THREE.Object3D, h: StageDrag): () => void;
  /** 底部深色对话框：谁（名字，可以不给）+ 一两行；text = null 收起 */
  line(who: string | null, text: string | null): void;
  /** 收掉这一幕（ok = 和 ✓ 一样；data 交回给 host.stage 的调用方） */
  close(ok?: boolean, data?: unknown): void;
  /** 转 spin 到某个角度（弧度，0.25 秒过去） */
  turn(yaw: number): void;
  /** ✕ 先问它：返回 true = 它自己接了（比如推近的镜头拉回全身），这一幕不收 */
  onBack: (() => boolean) | null;
  /** 点到空白（没点到 tap / drag 的东西，也没拖）：屏幕 CSS 像素 */
  onBlank: ((x: number, y: number) => void) | null;
}

export interface StageDrag {
  /** 按下：返回 false = 不拖这一下 */
  start?(): boolean | undefined;
  /** 拖着：p = 手指下面那个平面上的点（obj 默认跟过去；返回 false = 别挪它，自己摆） */
  move?(p: THREE.Vector3, x: number, y: number): boolean | undefined;
  /** 松手：落在谁身上（among = s.pick 的那批；不给 = 整个场景里第一个不是它自己的东西） */
  drop?(x: number, y: number, over: THREE.Object3D | null): void;
  /** drop 时在哪些东西里找"落在谁身上" */
  onto?: readonly THREE.Object3D[];
  /** 松手以后回到原地（默认 true；drop 里自己挪走了就给 false） */
  back?: boolean;
}

export interface StageSpec {
  /** 哪个玩法开的（静场时只有发起者的能开） */
  f?: string;
  /** 左上的名牌（人名 / 东西的名字）；不给 = 没有 */
  title?: string;
  /** 背景色（十六进制）；默认会所室内的深墙色 */
  bg?: number;
  view: StageView;
  /** 左右 ‹ ›：转 spin */
  arrows?: boolean;
  /** 空白处横着拖 = 转 spin（默认 = arrows） */
  spinDrag?: boolean;
  /** 右下多一个 ✓ */
  confirm?: boolean;
  /** 摆东西、接手势；返回清理函数（收的时候调） */
  build(s: StageScene): undefined | (() => void);
  /** 每帧（dt 真实秒） */
  frame?(dt: number, s: StageScene): void;
}

export interface StageResult {
  /** ✓ 或 s.close(true) = true；✕ = false */
  ok: boolean;
  data?: unknown;
}

export interface StageBackend {
  /** 世界那条管线（借它的渲染器、纹素大小、描边参数） */
  pipe: PixelPipeline;
  /** 世界的画面换成这一幕（每帧问 fn，返回 true = 它画了）；null 撤掉 */
  drawOver(fn: ((dt: number) => boolean) | null): void;
}

export interface StageMount {
  open(spec: StageSpec): Promise<StageResult>;
  /** 收掉开着的（当 ✕） */
  close(): void;
  isOpen(): boolean;
  /** 调试 / 脚本：开着的这一幕（title、几个能点 / 能拖的、spin 角度） */
  debug(): { open: boolean; title: string | null; taps: number; drags: number; spin: number; line: string | null };
  /** 脚本用：这一幕里某个东西在屏幕上哪（name 找） */
  where(name: string): { x: number; y: number } | null;
}

const DEFAULT_BG = 0x2c2848;
const CSS = `
.stg{--s:2;position:fixed;inset:0;z-index:21;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.stg-ui{position:absolute;inset:0;pointer-events:none}
.stg-ui>*{pointer-events:auto}
.stg-tag{position:absolute;left:max(12px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));padding:4px 14px;background:#171230;color:#fff6e6;
  font:700 18px/26px "TD Pixel 12","PingFang SC",system-ui,sans-serif;border:3px solid #fff6e6;box-shadow:0 4px 0 rgba(23,18,48,.5);pointer-events:none}
.stg-line{position:absolute;left:50%;bottom:max(92px,calc(env(safe-area-inset-bottom) + 84px));transform:translateX(-50%);width:min(360px,calc(100vw - 28px));
  background:rgba(23,18,48,.86);color:#fff6e6;padding:22px 16px 12px;font:400 20px/28px "TD Pixel 12","PingFang SC",system-ui,sans-serif;box-shadow:0 4px 0 rgba(23,18,48,.5);pointer-events:none}
@media (orientation:landscape) and (max-height:520px){.stg-line{left:auto;right:max(84px,env(safe-area-inset-right));bottom:12px;transform:none;width:min(320px,38vw)}}
.stg-line .who{position:absolute;left:12px;top:-14px;padding:0 8px;background:#fff6e6;color:#171230;font-size:16px;line-height:24px}
.stg-line b{color:#ff8a6a;font-weight:400}
.stg-arrow{position:absolute;top:50%;width:56px;height:72px;margin-top:-36px;border:0;padding:0;background:#fff6e6;color:#171230;
  font:700 30px/1 system-ui,sans-serif;border-radius:28px;box-shadow:0 0 0 3px #171230,0 5px 0 rgba(23,18,48,.5);cursor:pointer;touch-action:manipulation}
.stg-arrow.l{left:10px}.stg-arrow.r{right:10px}
.stg-arrow.down{transform:translateY(2px)}
.stg-btns{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));display:flex;gap:12px}
body.game-stage #labels,body.game-stage .k2-ring,body.game-stage .k2-say,body.game-stage .pxh-sign,body.game-stage .play-root,
body.game-stage .kit-mark,body.game-stage .kit-ring,body.game-stage .pxh-edge,body.game-stage .pxh-way,body.game-stage .pxh-dock,body.game-stage .pxh-mark,body.game-stage .pxh-job,body.game-stage .pxh-hint{visibility:hidden!important}
`;

let cssDone = false;
function injectCss() {
  if (cssDone) return;
  cssDone = true;
  const st = document.createElement('style');
  st.id = 'stage-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

/**
 * 建"专门的一幕"的后台（一页一个）。buttons：右下 ✕ / ✓ 的样子（像素界面给，和手的特写同一种圆钮）
 */
export function mountStage(
  be: StageBackend,
  ui: { button(kind: 'x' | 'ok', onTap: () => void): HTMLElement },
): StageMount {
  const world = be.pipe;
  const canvas = world.renderer.domElement;
  let pipe: PixelPipeline | null = null;
  let cur: {
    spec: StageSpec;
    s: StageScene;
    finish(ok: boolean, data?: unknown): void;
    taps: Map<THREE.Object3D, () => void>;
    drags: Map<THREE.Object3D, StageDrag>;
    lineText: string | null;
  } | null = null;

  const rigOf = (v: StageView) => {
    const short = Math.min(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
    return {
      target: new THREE.Vector3(...v.target),
      yaw: v.yaw ?? 0,
      pitch: v.pitch ?? 0.12,
      metersPerTexel: (v.meters * world.px) / Math.max(1, short),
    };
  };
  const sizeNow = () => {
    pipe?.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, Math.min(devicePixelRatio, 3));
  };
  addEventListener('resize', () => {
    if (cur) sizeNow();
  });

  function open(spec: StageSpec): Promise<StageResult> {
    injectCss();
    if (cur) cur.finish(false);
    return new Promise((res) => {
      const rig = rigOf(spec.view);
      if (!pipe)
        pipe = new PixelPipeline(canvas, {
          px: world.px,
          fxLayer: 1,
          rig,
          edges: { ...world.edges },
          renderer: world.renderer,
          dist: 30,
          far: 60,
        });
      else Object.assign(pipe.rig, rig);
      sizeNow();
      const p = pipe;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(spec.bg ?? DEFAULT_BG);
      const root = new THREE.Group();
      root.name = 'stage-root';
      const spin = new THREE.Group();
      spin.name = 'stage-spin';
      root.add(spin);
      scene.add(root);
      // 一盏带投影的平行光：左前上方（脸、身子正面亮，右边一档暗）。和世界一样一盏、带投影 → 材质不重编
      const light = new THREE.DirectionalLight(0xfff0d8, 1);
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      Object.assign(light.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 30 });
      light.shadow.bias = -0.0006;
      light.shadow.normalBias = 0.02;
      light.position.set(-4, 7, 9);
      light.target.position.set(0, 0.8, 0);
      scene.add(light, light.target);

      const shade = document.createElement('div');
      shade.className = 'stg';
      const uiEl = document.createElement('div');
      uiEl.className = 'stg-ui';
      const layer = document.createElement('div');
      layer.className = 'stg-ui';
      shade.append(layer, uiEl);

      const taps = new Map<THREE.Object3D, () => void>();
      const drags = new Map<THREE.Object3D, StageDrag>();
      let fin = false;
      let cleanup: (() => void) | undefined;
      let spinTo: number | null = null;
      let lineEl: HTMLElement | null = null;

      const ndcOf = (x: number, y: number) => {
        const w = canvas.clientWidth || innerWidth;
        const h = canvas.clientHeight || innerHeight;
        const n = new THREE.Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1);
        n.x *= w / p.px / p.lowSize.x;
        n.y *= h / p.px / p.lowSize.y;
        return n;
      };
      const ray = new THREE.Raycaster();
      const s: StageScene = {
        root,
        spin,
        scene,
        light,
        el: layer,
        view: spec.view,
        project(v) {
          const w = canvas.clientWidth || innerWidth;
          const h = canvas.clientHeight || innerHeight;
          const q = v.clone().project(p.camera);
          q.x /= w / p.px / p.lowSize.x;
          q.y /= h / p.px / p.lowSize.y;
          return { x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h };
        },
        pick(x, y, among) {
          ray.setFromCamera(ndcOf(x, y), p.camera);
          const list = among ?? root.children;
          const hits = ray.intersectObjects(list as THREE.Object3D[], true);
          for (const hit of hits) {
            if (!hit.object.visible) continue;
            if (!among) return hit.object;
            let o: THREE.Object3D | null = hit.object;
            while (o && !among.includes(o)) o = o.parent;
            if (o) return o;
          }
          return null;
        },
        unproject(x, y, at) {
          ray.setFromCamera(ndcOf(x, y), p.camera);
          const n = p.camera.getWorldDirection(new THREE.Vector3());
          const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, at);
          return ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? at.clone();
        },
        tap(obj, fn) {
          taps.set(obj, fn);
          return () => taps.delete(obj);
        },
        drag(obj, h) {
          drags.set(obj, h);
          return () => drags.delete(obj);
        },
        line(who, text) {
          if (cur) cur.lineText = text;
          if (!text) {
            lineEl?.remove();
            lineEl = null;
            return;
          }
          if (!lineEl) {
            lineEl = document.createElement('div');
            lineEl.className = 'stg-line';
            uiEl.appendChild(lineEl);
          }
          lineEl.replaceChildren();
          if (who) {
            const w = document.createElement('span');
            w.className = 'who';
            w.textContent = who;
            lineEl.appendChild(w);
          }
          // *词* 标红一个关键词
          const parts = text.split('*');
          parts.forEach((t, i) => {
            if (!t) return;
            if (i % 2) {
              const b = document.createElement('b');
              b.textContent = t;
              lineEl?.appendChild(b);
            } else lineEl?.appendChild(document.createTextNode(t));
          });
        },
        close: (ok = false, data) => finish(ok, data),
        turn(yaw) {
          spinTo = yaw;
        },
        onBack: null,
        onBlank: null,
      };

      // ── 手指：点 / 拖东西 / 空白处横拖转 ──
      const spinDrag = spec.spinDrag ?? !!spec.arrows;
      let ptr: {
        id: number;
        x0: number;
        y0: number;
        t0: number;
        obj: THREE.Object3D | null;
        drag: StageDrag | null;
        dragging: boolean;
        home: THREE.Vector3 | null;
        at: THREE.Vector3 | null;
        spin0: number;
      } | null = null;
      const owner = <T>(o: THREE.Object3D | null, m: Map<THREE.Object3D, T>): [THREE.Object3D, T] | null => {
        let q = o;
        while (q) {
          const v = m.get(q);
          if (v) return [q, v];
          q = q.parent;
        }
        return null;
      };
      shade.addEventListener('pointerdown', (e) => {
        if (e.target !== shade && !layer.contains(e.target as Node)) return;
        if ((e.target as HTMLElement) !== shade && (e.target as HTMLElement) !== layer) return;
        e.preventDefault();
        e.stopPropagation();
        if (ptr) return;
        const hit = s.pick(e.clientX, e.clientY, [...drags.keys(), ...taps.keys()]);
        const d = owner(hit, drags);
        ptr = {
          id: e.pointerId,
          x0: e.clientX,
          y0: e.clientY,
          t0: performance.now(),
          obj: hit,
          drag: d ? d[1] : null,
          dragging: false,
          home: d ? d[0].position.clone() : null,
          at: d ? d[0].getWorldPosition(new THREE.Vector3()) : null,
          spin0: spin.rotation.y,
        };
        if (d) ptr.obj = d[0];
        try {
          shade.setPointerCapture(e.pointerId);
        } catch {}
      });
      shade.addEventListener('pointermove', (e) => {
        if (!ptr || e.pointerId !== ptr.id) return;
        const dx = e.clientX - ptr.x0;
        const dy = e.clientY - ptr.y0;
        if (!ptr.dragging && Math.hypot(dx, dy) < 10) return;
        if (ptr.drag && ptr.obj && ptr.at) {
          if (!ptr.dragging) {
            if (ptr.drag.start?.() === false) {
              ptr.drag = null;
              return;
            }
            ptr.dragging = true;
          }
          const q = s.unproject(e.clientX, e.clientY, ptr.at);
          if (ptr.drag.move?.(q, e.clientX, e.clientY) !== false && ptr.obj.parent) {
            ptr.obj.position.copy(ptr.obj.parent.worldToLocal(q.clone()));
          }
          return;
        }
        if (spinDrag && !ptr.obj) {
          ptr.dragging = true;
          spinTo = null;
          spin.rotation.y = ptr.spin0 + dx * 0.012;
        }
      });
      const up = (e: PointerEvent) => {
        if (!ptr || e.pointerId !== ptr.id) return;
        const pp = ptr;
        ptr = null;
        if (pp.dragging && pp.drag && pp.obj) {
          const others = pp.drag.onto ?? null;
          const was = pp.obj.visible;
          pp.obj.visible = false;
          const over = others ? s.pick(e.clientX, e.clientY, others) : s.pick(e.clientX, e.clientY);
          pp.obj.visible = was;
          if (pp.drag.back !== false && pp.home) pp.obj.position.copy(pp.home);
          pp.drag.drop?.(e.clientX, e.clientY, over);
          return;
        }
        if (pp.dragging) return;
        if (performance.now() - pp.t0 > 600) return;
        const t = owner(pp.obj, taps);
        if (t) t[1]();
        else s.onBlank?.(e.clientX, e.clientY);
      };
      shade.addEventListener('pointerup', up);
      shade.addEventListener('pointercancel', (e) => {
        if (ptr && e.pointerId === ptr.id) {
          if (ptr.dragging && ptr.home && ptr.obj) ptr.obj.position.copy(ptr.home);
          ptr = null;
        }
      });
      shade.addEventListener('contextmenu', (e) => e.preventDefault());

      // ── 框：名牌、‹ ›、✕ ✓ ──
      if (spec.title) {
        const tag = document.createElement('div');
        tag.className = 'stg-tag';
        tag.textContent = spec.title;
        uiEl.appendChild(tag);
      }
      if (spec.arrows) {
        for (const side of ['l', 'r'] as const) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `stg-arrow ${side}`;
          b.setAttribute('aria-label', side === 'l' ? 'turn left' : 'turn right');
          b.textContent = side === 'l' ? '‹' : '›';
          b.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            b.classList.add('down');
          });
          b.addEventListener('pointerup', (e) => {
            e.stopPropagation();
            b.classList.remove('down');
            const step = Math.PI / 4;
            const base = spinTo ?? spin.rotation.y;
            spinTo = Math.round(base / step) * step + (side === 'l' ? -step : step);
          });
          uiEl.appendChild(b);
        }
      }
      const btns = document.createElement('div');
      btns.className = 'stg-btns k2c-btns';
      if (spec.confirm) btns.appendChild(ui.button('ok', () => finish(true)));
      btns.appendChild(
        ui.button('x', () => {
          if (!s.onBack?.()) finish(false);
        }),
      );
      uiEl.appendChild(btns);
      document.body.appendChild(shade);
      document.body.classList.add('game-stage', 'k2-closeup');

      function finish(ok: boolean, data?: unknown) {
        if (fin) return;
        fin = true;
        try {
          cleanup?.();
        } catch (e) {
          console.error('[stage] cleanup', e);
        }
        be.drawOver(null);
        shade.remove();
        document.body.classList.remove('game-stage');
        if (!document.querySelector('.k2c-shade')) document.body.classList.remove('k2-closeup');
        scene.remove(root);
        light.dispose();
        cur = null;
        res({ ok, data });
      }
      cur = { spec, s, finish, taps, drags, lineText: null };

      try {
        cleanup = spec.build(s) ?? undefined;
      } catch (e) {
        console.error('[stage] build', e);
      }
      be.drawOver((dt) => {
        if (!cur || cur.s !== s) return false;
        if (spinTo !== null) {
          const d = spinTo - spin.rotation.y;
          if (Math.abs(d) < 0.01) {
            spin.rotation.y = spinTo;
            spinTo = null;
          } else spin.rotation.y += d * Math.min(1, dt * 12);
        }
        try {
          spec.frame?.(dt, s);
        } catch (e) {
          console.error('[stage] frame', e);
        }
        Object.assign(p.rig, rigOf(s.view));
        root.traverse((o) => {
          const u = o.userData.update as ((dt: number, t: number) => void) | undefined;
          if (u && o.userData.stageAnim !== false) u(dt, performance.now() / 1000);
        });
        p.render(scene);
        return true;
      });
    });
  }

  return {
    open,
    close: () => cur?.finish(false),
    isOpen: () => !!cur,
    debug: () => ({
      open: !!cur,
      title: cur?.spec.title ?? null,
      taps: cur?.taps.size ?? 0,
      drags: cur?.drags.size ?? 0,
      spin: cur ? Math.round(cur.s.spin.rotation.y * 100) / 100 : 0,
      line: cur?.lineText ?? null,
    }),
    where(name) {
      if (!cur) return null;
      const o = cur.s.root.getObjectByName(name);
      if (!o) return null;
      // 有网格的：包围盒中心（部件的几何常常偏在原点一边）；空的点：它的位置
      const b = new THREE.Box3().setFromObject(o);
      return cur.s.project(b.isEmpty() ? o.getWorldPosition(new THREE.Vector3()) : b.getCenter(new THREE.Vector3()));
    },
  };
}
