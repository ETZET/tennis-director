// 总监的手（STAGES，docs/lab/2026-12-01-clinic-demo/stages.md）+ 门诊几幕共用的小工具。
// clinic.md 第 8 节第 2 条：每一幕里都有总监的手——拧旋钮、推摇杆、按红钮、捏镊子、拖卡片、敲屏幕。
// 照《大脚怪》医生（研究 丙篇）：一只大手从屏幕右下伸进来，袖口一截，手指按在要按的地方；一幕的控件都是画出来的 3D 东西，手盖在它们上面。
//
//   makeHand(ctx)              3D 的手（同一条像素管线画：色阶、描边）：几种手势、能捏一件工具
//   mountHand(s, ctx, o)       把手放进一幕：手指按哪手到哪；按区（zone）按下时手跳到按区、换成按区的手势；松手一会儿回到 rest
//   rig.zone(o)                透明的按区（≥ 48 px）跟着一个 3D 东西走：点 / 按住拖。看得见的都是 3D，按区只管手指
//   canvasScreen(…)            一块画布屏（CanvasTexture）：平板、监视器、片子、读数、卡片的字（手盖在屏上面，DOM 做不到）
//   pixText / pixArt / iconTo  在画布屏上写点阵字、画点阵图、画界面图标（pixFontReady：点阵字加载好了再画）
//
// 旧的几幕（stages.ts：货架、递东西、穿线台……）怎么接手：见 stages.md 的"给旧的几幕加手"（一行 mountHand，按区换成 rig.zone）。
// 手只是演出：不碰模拟、不决定数值。
import * as THREE from 'three';
import { iconSpriteOf, spriteCanvas } from '../../clubsite/hud';
import { ensurePixelFont, PX_FAMILY } from '../../clubsite/hud/pxfont';
import type { StageScene } from '../../clubsite/stage/stage';
import { FACE, type Ramp, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import type { AssetCtx } from '../../clubvista/ctx';

// ── 手 ──────────────────────────────────────────────────────────────────────────

/**
 * 手势：open 张开（闲着）· point 伸食指（点、敲屏）· press 食指按下去（按钮）· pinch 拇指食指捏（镊子、卡片、关节点）·
 * grab 握拳（摇杆、印章）· twist 五指张成爪（拧旋钮）
 */
export type HandPose = 'open' | 'point' | 'press' | 'pinch' | 'grab' | 'twist';

/** 总监的颜色：晒黑的皮肤、青绿衬衫 + 金色滚边（clubsite/people/rig/director.ts） */
const SKIN: Ramp = [0xe8a878, 0xc0785e, 0x6a426c];
const NAIL: Ramp = [0xffd8c0, 0xf0b0a0, 0x8a5a70];
const SLEEVE: Ramp = [0x46c0b0, 0x2a8890, 0x24506e];
const TRIM: Ramp = [0xffe070, 0xe0a840, 0x7a5a50];

/** 每根手指两节的弯（弧度，负 = 往手心那边弯）：食指、中指、无名指、小指；拇指 [张开, 弯] */
const CURL: Record<HandPose, { f: [number, number][]; th: [number, number] }> = {
  open: {
    f: [
      [-0.15, -0.1],
      [-0.12, -0.08],
      [-0.15, -0.1],
      [-0.2, -0.12],
    ],
    th: [0.5, -0.15],
  },
  point: {
    f: [
      [0, 0],
      [-1.45, -1.6],
      [-1.5, -1.6],
      [-1.5, -1.6],
    ],
    th: [0.15, -0.9],
  },
  press: {
    f: [
      [-0.35, -0.25],
      [-1.5, -1.6],
      [-1.5, -1.6],
      [-1.55, -1.6],
    ],
    th: [0.15, -0.9],
  },
  pinch: {
    f: [
      [-0.55, -0.6],
      [-1.3, -1.4],
      [-1.45, -1.5],
      [-1.5, -1.5],
    ],
    th: [0.05, -0.45],
  },
  grab: {
    f: [
      [-1.55, -1.5],
      [-1.55, -1.5],
      [-1.55, -1.5],
      [-1.55, -1.5],
    ],
    th: [0.1, -1.0],
  },
  twist: {
    f: [
      [-0.75, -0.7],
      [-0.8, -0.7],
      [-0.8, -0.7],
      [-0.85, -0.75],
    ],
    th: [0.45, -0.5],
  },
};

export interface Hand {
  /** 放进一幕的那一组：原点 = 手的"着力点"（指尖 / 两指之间 / 拳心 / 捏着的工具尖） */
  root: THREE.Group;
  pose(p: HandPose): void;
  readonly now: HandPose;
  /** 按下去（0..1）：手往下一点、指头再弯一点 */
  push(k: number): void;
  /** 捏一件工具：tip = 工具尖在工具自己坐标里的位置（着力点换成工具尖）；null 放下 */
  hold(tool: THREE.Object3D | null, tip?: THREE.Vector3): void;
  /** 拿在两指之间的那个组（卡片、片子挂这里） */
  readonly grip: THREE.Group;
  /** 手腕转多少（弧度，绕朝镜头的轴：拧旋钮时跟着转一点） */
  roll(a: number): void;
  /** 每帧：手指往目标手势走 */
  update(dt: number): void;
}

/** 建一只右手（手背朝镜头、手指朝上；真实尺寸约 0.19 米长，mountHand 按镜头放大） */
export function makeHand(ctx: AssetCtx, o: { skin?: Ramp; sleeve?: Ramp; trim?: Ramp } = {}): Hand {
  const mat = (ramp: Ramp, extra: object = {}) =>
    sk(ctx).m('clothTeal', ramp, { ...ROUND, convex: 0.25, edge: 0.45, ...extra });
  const skin = mat(o.skin ?? SKIN);
  const nail = mat(NAIL, { convex: 0 });
  const sleeve = mat(o.sleeve ?? SLEEVE, { convex: 0.15 });
  const trim = mat(o.trim ?? TRIM, { convex: 0.1 });
  const part = (name: string, draw: (k: ReturnType<typeof sk>) => void) => {
    const k = sk(ctx);
    draw(k);
    const g = k.done(name);
    g.traverse((m) => {
      m.castShadow = false;
      m.receiveShadow = false;
    });
    return g;
  };

  const root = new THREE.Group();
  root.name = 'director-hand';
  const rollG = new THREE.Group();
  root.add(rollG);
  const wrist = new THREE.Group();
  rollG.add(wrist);
  // 手掌（指根在 y = 0，手腕在 y = −0.085）+ 袖口（金边）+ 一长截袖子（伸到屏外）
  wrist.add(
    part('palm', (k) => {
      k.box(skin, 0.088, 0.088, 0.034, 0, -0.088, 0);
      // 指根一排小鼓包（手背上的关节）
      for (const x of [-0.032, -0.011, 0.011, 0.031]) k.box(skin, 0.018, 0.012, 0.01, x, -0.012, 0.018);
      k.box(skin, 0.07, 0.03, 0.03, 0, -0.112, 0);
      k.box(trim, 0.104, 0.016, 0.06, 0, -0.13, 0);
      k.box(sleeve, 0.112, 1.6, 0.066, 0, -1.73, 0);
      // 袖子上一道缝线（深一档）
      k.box(mat([0x2a8890, 0x24506e, 0x1c3050]), 0.006, 1.58, 0.004, 0.03, -1.72, 0.034);
    }),
  );
  // 四根手指：每根两节，节点各一个转轴；指甲在第二节指尖的手背面
  const FINGERS: [number, number, number, number][] = [
    // x, 指根 y, 第一节长, 第二节长
    [-0.032, 0, 0.042, 0.036],
    [-0.011, 0.003, 0.047, 0.04],
    [0.011, 0, 0.044, 0.037],
    [0.032, -0.008, 0.034, 0.03],
  ];
  const segs: { a: THREE.Group; b: THREE.Group }[] = [];
  let indexTip: THREE.Object3D = wrist;
  FINGERS.forEach(([x, y, l1, l2], i) => {
    const a = new THREE.Group();
    a.position.set(x, y, 0);
    a.add(part(`f${i}a`, (k) => k.box(skin, 0.02, l1 + 0.004, 0.024, 0, -0.002, 0)));
    const b = new THREE.Group();
    b.position.y = l1;
    b.add(
      part(`f${i}b`, (k) => {
        k.box(skin, 0.019, l2, 0.022, 0, 0, 0);
        k.box(nail, 0.013, 0.014, 0.004, 0, l2 - 0.016, 0.012);
      }),
    );
    const tip = new THREE.Object3D();
    tip.position.y = l2;
    b.add(tip);
    if (i === 0) indexTip = tip;
    a.add(b);
    wrist.add(a);
    segs.push({ a, b });
  });
  // 拇指：从手掌左下伸出去（手背看过去，右手的拇指在左边）
  const thA = new THREE.Group();
  thA.position.set(-0.037, -0.062, 0.004);
  thA.add(part('tha', (k) => k.box(skin, 0.024, 0.04, 0.026, 0, -0.002, 0)));
  const thB = new THREE.Group();
  thB.position.y = 0.038;
  thB.add(
    part('thb', (k) => {
      k.box(skin, 0.022, 0.032, 0.024, 0, 0, 0);
      k.box(nail, 0.014, 0.012, 0.004, 0, 0.016, 0.013);
    }),
  );
  const thTip = new THREE.Object3D();
  thTip.position.y = 0.032;
  thB.add(thTip);
  thA.add(thB);
  wrist.add(thA);
  // 两指之间（捏东西挂这里）
  const grip = new THREE.Group();
  grip.name = 'hand-grip';
  wrist.add(grip);

  let now: HandPose = 'open';
  let pushK = 0;
  let rollA = 0;
  let tool: THREE.Object3D | null = null;
  let toolTip = new THREE.Vector3();
  // 现在的弯（跟着目标走）
  const cur = CURL.open.f.map((q) => [...q] as [number, number]);
  const th = [...CURL.open.th] as [number, number];

  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const place = () => {
    // 手指摆好 → 算着力点在手腕组里的位置 → 把手腕挪过去，让着力点落在 root 的原点
    const pp = pushK;
    segs.forEach((s, i) => {
      s.a.rotation.x = cur[i][0] - (i === 0 ? pp * 0.25 : 0);
      s.b.rotation.x = cur[i][1] - (i === 0 ? pp * 0.2 : 0);
    });
    thA.rotation.set(th[1] * 0.4, 0, th[0]);
    thB.rotation.set(th[1], 0, th[0] * 0.3);
    rollG.rotation.z = rollA;
    wrist.position.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const inW = (o: THREE.Object3D, v = new THREE.Vector3()) => wrist.worldToLocal(o.getWorldPosition(v));
    const it = inW(indexTip, tmp);
    const tt = inW(thTip, tmp2);
    // 两指之间：卡片、工具挂在这
    grip.position.copy(it).lerp(tt, 0.5);
    let hot: THREE.Vector3;
    if (tool) hot = wrist.worldToLocal(tool.localToWorld(toolTip.clone()));
    else if (now === 'point' || now === 'press') hot = it.clone();
    else if (now === 'pinch') hot = grip.position.clone();
    else if (now === 'grab') hot = new THREE.Vector3(0, -0.035, -0.02);
    else if (now === 'twist')
      hot = it
        .clone()
        .lerp(tt, 0.5)
        .add(new THREE.Vector3(0.012, -0.01, 0));
    else hot = new THREE.Vector3(0, -0.03, 0);
    wrist.position.set(-hot.x, -hot.y - pp * 0.006, -hot.z);
  };

  const hand: Hand = {
    root,
    grip,
    get now() {
      return now;
    },
    pose(p) {
      now = p;
    },
    push(k) {
      pushK = Math.max(0, Math.min(1, k));
    },
    hold(t, tip) {
      if (tool) tool.removeFromParent();
      tool = t;
      toolTip = tip?.clone() ?? new THREE.Vector3();
      if (t) {
        t.traverse((m) => {
          m.castShadow = false;
        });
        grip.add(t);
      }
    },
    roll(a) {
      rollA = a;
    },
    update(dt) {
      const k = 1 - Math.exp(-dt * 22);
      const tg = CURL[now];
      cur.forEach((c, i) => {
        c[0] += (tg.f[i][0] - c[0]) * k;
        c[1] += (tg.f[i][1] - c[1]) * k;
      });
      th[0] += (tg.th[0] - th[0]) * k;
      th[1] += (tg.th[1] - th[1]) * k;
      place();
    },
  };
  place();
  return hand;
}

/** 一把镊子（手术那一幕；尖在原点、柄往 −y）：两片钢片 + 一圈防滑纹。closed(0..1) 合上 */
export function makeTweezers(ctx: AssetCtx): { obj: THREE.Group; tip: THREE.Vector3; close(k: number): void } {
  const steel: Ramp = [0xf4f6fc, 0xb8c0d8, 0x5a6090];
  const obj = new THREE.Group();
  obj.name = 'tweezers';
  const leaf = (side: number) => {
    const k = sk(ctx);
    const m = k.m('clothTeal', steel, { ...ROUND, convex: 0.3, edge: 0.5 });
    // 一片：从尖（y = 0）到柄尾（y = −0.13），尖细、中间宽
    k.box(m, 0.005, 0.03, 0.006, 0, 0, 0);
    k.box(m, 0.008, 0.1, 0.007, side * 0.004, -0.1, 0);
    for (let i = 0; i < 4; i++)
      k.box(
        k.m('clothTeal', [0x9aa0c0, 0x6a7090, 0x3a3e60], ROUND),
        0.009,
        0.004,
        0.008,
        side * 0.004,
        -0.07 - i * 0.008,
        0.001,
      );
    const g = k.done(`tweezer-${side}`);
    const piv = new THREE.Group();
    piv.position.y = -0.13;
    g.position.y = 0.13;
    piv.add(g);
    piv.position.x = side * 0.005;
    obj.add(piv);
    return piv;
  };
  const L = leaf(-1);
  const R = leaf(1);
  obj.traverse((m) => {
    m.castShadow = false;
  });
  return {
    obj,
    tip: new THREE.Vector3(0, 0, 0),
    close(k) {
      const a = 0.05 * (1 - Math.max(0, Math.min(1, k)));
      L.rotation.z = a;
      R.rotation.z = -a;
    },
  };
}

// ── 把手放进一幕 ────────────────────────────────────────────────────────────────

export interface ZoneOpts {
  /** 名字（脚本按 [data-zone=名字] 找它） */
  name: string;
  /** 跟着哪个东西（包围盒中心投到屏上）或一个 3D 点（这一幕的坐标） */
  at: THREE.Object3D | (() => THREE.Vector3);
  /** 按区边长（CSS 像素；[宽, 高]）；'box' = 那个东西投影出来的包围盒（最小 48） */
  size?: number | [number, number] | 'box';
  /** 按下时的手势（默认 point） */
  pose?: HandPose;
  /** 按着的时候手放在哪（屏幕点，比如摇杆的球头）；不给 = 手指在哪手在哪 */
  grip?(): { x: number; y: number } | null;
  /** 能不能按（false = 按区不收手指，手指落到下面） */
  enabled?(): boolean;
  tap?(): void;
  down?(x: number, y: number): void;
  /** 按住拖（挪过 8 px 以后每一下）：dx, dy = 从按下那一点算 */
  move?(x: number, y: number, dx: number, dy: number): void;
  /** 松手：moved = 拖过 */
  up?(x: number, y: number, moved: boolean): void;
}

export interface Zone {
  el: HTMLElement;
  /** 屏幕上的中心 */
  center(): { x: number; y: number };
  remove(): void;
}

export interface HandRig {
  hand: Hand;
  /** 闲着的时候手放在屏幕的哪（占屏宽 / 屏高的比例，可以出屏），什么手势 */
  rest(fx: number, fy: number, pose?: HandPose): void;
  /** 接管：每帧问它手该在屏幕哪、什么手势（null = 不接管） */
  lock(fn: (() => { x: number; y: number; pose?: HandPose } | null) | null): void;
  /** 马上把手挪到屏幕点（换手势） */
  jump(x: number, y: number, pose?: HandPose): void;
  zone(o: ZoneOpts): Zone;
  /** 手现在在屏幕哪（着力点） */
  where(): { x: number; y: number; pose: HandPose };
  show(on: boolean): void;
}

/**
 * 歇着的手放在哪（屏宽、屏高的比例）：左下角（第 2 轮评判：歇在右下会压在 ✕ / ✓ 底下，手也看不见）。
 * 旧几幕（stages.ts）给的 rest 在右下角（fx > 0.6 且 fy > 0.75）的一律挪到这里；别处的照给的放。
 */
export const REST_LEFT: [number, number] = [0.15, 0.95];
/** 手、托盘从镜头的目标点往镜头挪多少米（一幕的镜头在目标前 30 米，近裁剪面 1 米）：在所有布景前面 */
const HAND_Z = 20;
const TRAY_Z = 18;
function restAt(r?: readonly [number, number]): [number, number] {
  if (!r) return [...REST_LEFT];
  return r[0] > 0.6 && r[1] > 0.75 ? [...REST_LEFT] : [r[0], r[1]];
}

/**
 * 把总监的手放进一幕（在 build 里调）。手跟着手指：按在哪手到哪（伸食指）；按区按下时手换成按区的手势、放在按区的握点；
 * 松手停一会儿回到 rest。每帧自己走（挂在 root.userData.update 上，stage 每帧调）。
 */
export function mountHand(s: StageScene, ctx: AssetCtx, o: { rest?: [number, number]; pose?: HandPose } = {}): HandRig {
  const hand = makeHand(ctx);
  const root = hand.root;
  s.root.add(root);
  const W = () => innerWidth;
  const H = () => innerHeight;
  const r0 = restAt(o.rest);
  let rest = { fx: r0[0], fy: r0[1], pose: o.pose ?? ('open' as HandPose) };
  let locked: (() => { x: number; y: number; pose?: HandPose } | null) | null = null;
  // 手指（不在按区上的）
  let finger: { id: number; x: number; y: number } | null = null;
  let held: { zone: ZoneRec; id: number; x: number; y: number } | null = null;
  let idleT = 99;
  const pos = { x: W() * rest.fx, y: H() * rest.fy };
  let visible = true;

  interface ZoneRec extends Zone {
    o: ZoneOpts;
    place(): void;
  }
  const zones: ZoneRec[] = [];

  // 这一幕收了（框从 body 上拿掉了）：下一次手指事件时把监听撤掉
  const gone = () => {
    if (document.body.contains(s.el)) return false;
    dispose();
    return true;
  };
  const onDown = (e: PointerEvent) => {
    if (gone()) return;
    const el = e.target as HTMLElement;
    if (el.closest?.('.hz')) return;
    if (!el.closest?.('.stg')) return;
    // 框的 ✕ / ✓ / ‹ › 不算（手别跑去按关闭）；旧几幕自己的 DOM 按钮（录像红钮、跑步机绿钮）算：手跟过去
    if (el.closest?.('.stg-btns') || el.closest?.('.stg-arrow')) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    pos.x += (e.clientX - pos.x) * 0.75;
    pos.y += (e.clientY - pos.y) * 0.75;
    idleT = 0;
  };
  const onMove = (e: PointerEvent) => {
    if (gone()) return;
    if (finger && e.pointerId === finger.id) {
      finger.x = e.clientX;
      finger.y = e.clientY;
    }
  };
  const onUp = (e: PointerEvent) => {
    if (finger && e.pointerId === finger.id) finger = null;
    idleT = 0;
  };
  addEventListener('pointerdown', onDown, true);
  addEventListener('pointermove', onMove, true);
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onUp, true);

  const basis = () => {
    const v = s.view;
    const yaw = v.yaw ?? 0;
    const pitch = v.pitch ?? 0.12;
    const F = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const R = new THREE.Vector3(0, 1, 0).cross(F).normalize();
    const U = F.clone().cross(R).normalize();
    return { R, U, F };
  };
  const m4 = new THREE.Matrix4();
  let alive = true;

  const update = (dt: number) => {
    if (!alive) return;
    if (!document.body.contains(s.el)) {
      dispose();
      return;
    }
    for (const z of zones) z.place();
    idleT += dt;
    // 目标：接管的 > 按着的按区 > 手指 > 刚松手停一会儿 > rest
    let tx = W() * rest.fx;
    let ty = H() * rest.fy;
    let pose: HandPose = rest.pose;
    const L = locked?.();
    if (L) {
      tx = L.x;
      ty = L.y;
      pose = L.pose ?? hand.now;
    } else if (held) {
      const g = held.zone.o.grip?.();
      tx = g?.x ?? held.x;
      ty = g?.y ?? held.y;
      pose = held.zone.o.pose ?? 'point';
    } else if (finger) {
      tx = finger.x;
      ty = finger.y;
      pose = 'point';
    } else if (idleT < 0.9) {
      tx = pos.x;
      ty = pos.y;
      pose = hand.now;
    }
    const k = 1 - Math.exp(-dt * (held || finger || L ? 26 : 7));
    pos.x += (tx - pos.x) * k;
    pos.y += (ty - pos.y) * k;
    hand.pose(pose);
    // 手腕的倾斜：手在左边时胳膊从右下斜着伸过来（倾得多），在右边时几乎竖着
    const fx = Math.max(0, Math.min(1, pos.x / W()));
    hand.roll(0.18 + 0.5 * (1 - fx));
    // 3D：手指那一点 → 过镜头中心、正对镜头的平面上一点，往镜头挪 HAND_Z 米（盖在所有东西前面）。
    // 第 2 轮：原来挪 3 米，平视的几幕（货架、全身像）屏幕下沿那一点在地面以下，地板往镜头伸得比 3 米远，手被地板挡住看不见
    // （评判 "A 架那幕平时没手"）；一幕的镜头离目标 30 米，挪 20 米就在所有布景前面。
    const { R, U, F } = basis();
    const target = new THREE.Vector3(...s.view.target);
    const p = s.unproject(pos.x, pos.y, target).addScaledVector(F, HAND_Z);
    root.position.copy(p);
    m4.makeBasis(R, U, F);
    root.quaternion.setFromRotationMatrix(m4);
    // 手的大小跟着镜头：一只手 ≈ 一屏短边的 26%
    root.scale.setScalar((s.view.meters * 0.26) / 0.19);
    root.visible = visible;
    hand.update(dt);
  };
  root.userData.update = (dt: number) => update(dt);
  // 脚本：手现在在屏幕哪
  const win = window as unknown as Record<string, unknown>;
  const whereFn = () => rig.where();
  win.__hand = whereFn;

  function dispose() {
    if (!alive) return;
    alive = false;
    removeEventListener('pointerdown', onDown, true);
    removeEventListener('pointermove', onMove, true);
    removeEventListener('pointerup', onUp, true);
    removeEventListener('pointercancel', onUp, true);
    for (const z of [...zones]) z.remove();
    if (win.__hand === whereFn) delete win.__hand;
  }

  const rig: HandRig = {
    hand,
    rest(fx, fy, pose = 'open') {
      const [x, y] = restAt([fx, fy]);
      rest = { fx: x, fy: y, pose };
    },
    lock(fn) {
      locked = fn;
    },
    jump(x, y, pose) {
      pos.x = x;
      pos.y = y;
      if (pose) hand.pose(pose);
      idleT = 0;
    },
    where: () => ({ x: Math.round(pos.x), y: Math.round(pos.y), pose: hand.now }),
    show(on) {
      visible = on;
    },
    zone(zo) {
      const el = document.createElement('div');
      el.className = 'hz';
      el.dataset.zone = zo.name;
      Object.assign(el.style, {
        position: 'absolute',
        pointerEvents: 'auto',
        touchAction: 'none',
        // 调试：?hz=1 把按区描出来
        outline: /[?&]hz=1/.test(location.search) ? '2px dashed #ff00ff' : 'none',
      });
      s.el.appendChild(el);
      const c = { x: 0, y: 0 };
      const box = new THREE.Box3();
      const pts = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector3());
      const rec: ZoneRec = {
        o: zo,
        el,
        center: () => ({ ...c }),
        remove() {
          el.remove();
          const i = zones.indexOf(rec);
          if (i >= 0) zones.splice(i, 1);
        },
        place() {
          let w = typeof zo.size === 'number' ? zo.size : Array.isArray(zo.size) ? zo.size[0] : 56;
          let h = Array.isArray(zo.size) ? zo.size[1] : w;
          if (typeof zo.at === 'function') {
            const q = s.project(zo.at());
            c.x = q.x;
            c.y = q.y;
          } else {
            box.setFromObject(zo.at);
            if (box.isEmpty()) {
              const q = s.project(zo.at.getWorldPosition(new THREE.Vector3()));
              c.x = q.x;
              c.y = q.y;
            } else {
              const { min, max } = box;
              let i = 0;
              for (const x of [min.x, max.x])
                for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) pts[i++].set(x, y, z);
              let x0 = 1e9;
              let y0 = 1e9;
              let x1 = -1e9;
              let y1 = -1e9;
              for (const p of pts) {
                const q = s.project(p);
                x0 = Math.min(x0, q.x);
                y0 = Math.min(y0, q.y);
                x1 = Math.max(x1, q.x);
                y1 = Math.max(y1, q.y);
              }
              c.x = (x0 + x1) / 2;
              c.y = (y0 + y1) / 2;
              if (zo.size === 'box') {
                w = Math.max(48, x1 - x0);
                h = Math.max(48, y1 - y0);
              }
            }
          }
          const on = zo.enabled?.() ?? true;
          el.style.display = on ? '' : 'none';
          el.style.left = `${Math.round(c.x - w / 2)}px`;
          el.style.top = `${Math.round(c.y - h / 2)}px`;
          el.style.width = `${Math.round(w)}px`;
          el.style.height = `${Math.round(h)}px`;
        },
      };
      let p0: { id: number; x: number; y: number; t: number; moved: boolean } | null = null;
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (p0) return;
        p0 = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
        held = { zone: rec, id: e.pointerId, x: e.clientX, y: e.clientY };
        // 手一下子跟过去大半（点一下也看得见手按到了那儿）
        pos.x += (e.clientX - pos.x) * 0.75;
        pos.y += (e.clientY - pos.y) * 0.75;
        finger = null;
        idleT = 0;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {}
        zo.down?.(e.clientX, e.clientY);
      });
      el.addEventListener('pointermove', (e) => {
        if (!p0 || e.pointerId !== p0.id) return;
        e.stopPropagation();
        const dx = e.clientX - p0.x;
        const dy = e.clientY - p0.y;
        if (held) {
          held.x = e.clientX;
          held.y = e.clientY;
        }
        if (!p0.moved && Math.hypot(dx, dy) < 8) return;
        p0.moved = true;
        zo.move?.(e.clientX, e.clientY, dx, dy);
      });
      const up = (e: PointerEvent) => {
        if (!p0 || e.pointerId !== p0.id) return;
        e.stopPropagation();
        const q = p0;
        p0 = null;
        held = null;
        idleT = 0;
        zo.up?.(e.clientX, e.clientY, q.moved);
        if (!q.moved && performance.now() - q.t < 600) zo.tap?.();
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      zones.push(rec);
      rec.place();
      return rec;
    },
  };
  return rig;
}

// ── 托盘：递东西（第 2 轮 PLAY 用）─────────────────────────────────────────────────

/** 托盘里的一样东西：obj 是调用方建好的 3D 东西（比如 props.ts 的 itemMesh，米为单位、底面在原点） */
export interface TrayItem {
  id: string;
  obj: THREE.Object3D;
}

export interface TrayOpts {
  items: TrayItem[];
  /** 落点：他整个身体（这些东西的包围盒投到屏上，四边再放宽 pad 像素）；或者直接给屏幕上的框 */
  onto: THREE.Object3D | readonly THREE.Object3D[] | (() => { x0: number; y0: number; x1: number; y1: number } | null);
  /** 落点框四边放宽多少（CSS 像素，默认 28） */
  pad?: number;
  /** 托盘在屏幕哪（中心，屏宽 / 屏高的比例）；默认竖屏 [0.52, 0.92]、横屏 [0.3, 0.88]（避开底下的说话框和右下的 ✕） */
  at?: [number, number];
  /** 一格多宽（CSS 像素，默认 68；按区就是一格，≥ 44） */
  slot?: number;
  /** 放到他身上：obj 已经从托盘里拿出来、大小还原（米）；返回 false = 不收，东西回托盘 */
  give(id: string, obj: THREE.Object3D, x: number, y: number): boolean | undefined;
  /** 放在别处（东西自己回托盘） */
  miss?(id: string, x: number, y: number): void;
  /** 能不能拖（比如他正在说话）；默认能 */
  enabled?(): boolean;
}

export interface Tray {
  /** 托盘 + 托盘里的东西（贴着镜头，在这一幕所有东西前面、手后面） */
  readonly group: THREE.Group;
  /** 那样东西在屏幕上哪（在托盘里 / 拖着的时候跟着手指）；已经给出去了 = null */
  where(id: string): { x: number; y: number } | null;
  /** 落点框（屏幕 CSS 像素，已经放宽了 pad） */
  target(): { x0: number; y0: number; x1: number; y1: number } | null;
  /** 还在托盘里的 */
  ids(): string[];
  /** 拖着的那样（没有 = null） */
  dragging(): string | null;
  /** 往托盘里再放一样（给错了退回来、或者换一批） */
  put(it: TrayItem): void;
  remove(): void;
}

/**
 * 递东西的托盘（clinic.md 第 8 节第 2 条"递东西"；第 1 轮评判：小东西抓不住、一拖变成转人）：
 * 东西不放在人身上，放在画面下方一个托盘里（一格一个按区，≥ 44 px）；手指按住一样拖出来（手捏着它），
 * 松手时落在他整个身体的框里（不是非得点中某一块网格）= give。按区接住手指，所以拖东西不会转人。
 * 托盘贴着镜头画（往镜头挪 TRAY_Z 米，手在 HAND_Z），镜头推近、转人都不影响它在屏上的位置和大小。
 */
export function mountTray(s: StageScene, rig: HandRig, ctx: AssetCtx, o: TrayOpts): Tray {
  const SLOT = Math.max(48, o.slot ?? 68);
  const pad = o.pad ?? 28;
  const land = () => innerWidth > innerHeight;
  const at = () => o.at ?? (land() ? ([0.3, 0.88] as [number, number]) : ([0.52, 0.92] as [number, number]));
  // 歇着的手让开托盘：左下角再往边上靠一点
  rig.rest(0.09, 0.975);
  const group = new THREE.Group();
  group.name = 'tray';
  s.root.add(group);
  // 托盘本身：一格一格（按 px 建，group 的 1 单位 = 1 CSS 像素）
  const trayG = new THREE.Group();
  group.add(trayG);
  let trayFor = -1;
  const buildTray = (n: number) => {
    if (n === trayFor) return;
    trayFor = n;
    trayG.clear();
    const k = sk(ctx);
    const cells = Math.max(1, n);
    const w = cells * SLOT + 18;
    const d = SLOT * 0.95;
    // 托盘在格子坐标里按"米"建（sk 的单位换算只是比例，这里 1 = 1 px）：青色塑料托盘（底 + 一圈高边 + 两头的把手），
    // 里面一格一格凹下去的白衬垫，格子之间一道青色的隔条（ART-3：东西都拿走了，空托盘也看得出是一只分了格的托盘，不是一块白方块）
    const rim = k.m('clothTeal', [0x6ad4c4, 0x34a0a4, 0x245a72], { ...FACE, edge: 0.5 });
    const rimTop = k.m('clothTeal', [0x9ae8d8, 0x5cc0bc, 0x2e6a80], { ...TOP, edge: 0.4 });
    const liner = k.m('clothWhite', [0xfff8ea, 0xe8e0d8, 0x9a96b4], { ...TOP, edge: 0.2 });
    // 格子里远的那道内壁（斜着看进去看得见的一条阴影）
    const well = k.m('clothWhite', [0xd8d0dc, 0xb8b0c8, 0x7a76a0], { ...FACE, edge: 0.2 });
    k.box(rim, w, 8, d, 0, -8, 0);
    // 一圈高边（顶面浅一档：边沿读得出）
    k.box(rim, w, 10, 7, 0, -2, d / 2 - 3.5);
    k.box(rim, w, 10, 7, 0, -2, -d / 2 + 3.5);
    k.box(rim, 7, 10, d, -w / 2 + 3.5, -2, 0);
    k.box(rim, 7, 10, d, w / 2 - 3.5, -2, 0);
    k.box(rimTop, w, 1.5, 7, 0, 8, d / 2 - 3.5);
    k.box(rimTop, w, 1.5, 7, 0, 8, -d / 2 + 3.5);
    k.box(rimTop, 7, 1.5, d, -w / 2 + 3.5, 8, 0);
    k.box(rimTop, 7, 1.5, d, w / 2 - 3.5, 8, 0);
    // 两头的把手（带一道手指抠的槽）
    for (const sd of [-1, 1]) {
      k.box(rim, 12, 7, d * 0.45, sd * (w / 2 + 5), -1, 0);
      k.box(well, 5, 1.5, d * 0.3, sd * (w / 2 + 6), 6, 0);
    }
    // 一格一格：衬垫凹在边下面，远的那道内壁一条灰；格子之间的隔条和边一样高
    for (let i = 0; i < cells; i++) {
      const cx = -w / 2 + 9 + (i + 0.5) * SLOT;
      k.box(liner, SLOT - 8, 2, d - 18, cx, 0, 0);
      k.box(well, SLOT - 8, 6, 2, cx, 0, -d / 2 + 9);
      if (i > 0) {
        k.box(rim, 5, 9, d - 10, cx - SLOT / 2, -1, 0);
        k.box(rimTop, 5, 1.5, d - 10, cx - SLOT / 2, 8, 0);
      }
    }
    const g = k.done('tray-body');
    noShadow(g);
    // 托盘斜着朝镜头（从上往下看进去）
    g.rotation.x = 0.95;
    g.position.y = -SLOT * 0.18;
    trayG.add(g);
  };
  interface Rec {
    it: TrayItem;
    holder: THREE.Group;
    fit: number;
    center: THREE.Vector3;
    home: THREE.Vector2;
    drag: { x: number; y: number } | null;
    zone: Zone | null;
    /** 放在第几格（格子不跟着拿走的东西收拢：拿走了那一格空着） */
    cell: number;
  }
  const recs: Rec[] = [];
  /** 托盘有几格：只增不减（东西给出去了，托盘不缩成一块白方块） */
  let cells = 0;
  const freeCell = () => {
    for (let i = 0; i < cells; i++) if (!recs.some((r) => r.cell === i)) return i;
    return cells;
  };
  const layout = () => {
    // 至少两格：一样东西也放在一只分了格的托盘里（只有一格就是一块白方块）
    cells = Math.max(cells, 2, recs.length, ...recs.map((r) => r.cell + 1));
    buildTray(cells);
    for (const r of recs) r.home.set((r.cell - (cells - 1) / 2) * SLOT, 0);
  };
  const anchor = () => {
    const [fx, fy] = at();
    return { x: innerWidth * fx, y: innerHeight * fy };
  };
  let dragging: Rec | null = null;
  const v3 = new THREE.Vector3();
  const box = new THREE.Box3();
  const rectOf = (objs: readonly THREE.Object3D[]) => {
    let x0 = 1e9;
    let y0 = 1e9;
    let x1 = -1e9;
    let y1 = -1e9;
    for (const ob of objs) {
      box.setFromObject(ob);
      if (box.isEmpty()) continue;
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z]) {
            const q = s.project(v3.set(x, y, z));
            x0 = Math.min(x0, q.x);
            y0 = Math.min(y0, q.y);
            x1 = Math.max(x1, q.x);
            y1 = Math.max(y1, q.y);
          }
    }
    return x1 < x0 ? null : { x0, y0, x1, y1 };
  };
  const target = () => {
    const r =
      typeof o.onto === 'function'
        ? (o.onto as () => { x0: number; y0: number; x1: number; y1: number } | null)()
        : rectOf(Array.isArray(o.onto) ? (o.onto as THREE.Object3D[]) : [o.onto as THREE.Object3D]);
    return r ? { x0: r.x0 - pad, y0: r.y0 - pad, x1: r.x1 + pad, y1: r.y1 + pad } : null;
  };
  const inside = (x: number, y: number) => {
    const r = target();
    return !!r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  };
  /** 东西在托盘坐标里的屏幕点（托盘中心 + 偏移，y 朝下） */
  const screenOf = (r: Rec) => {
    const a = anchor();
    return r.drag ? { x: r.drag.x, y: r.drag.y } : { x: a.x + r.home.x, y: a.y - r.home.y };
  };
  const add = (it: TrayItem) => {
    const holder = new THREE.Group();
    holder.name = `tray-${it.id}`;
    it.obj.position.set(0, 0, 0);
    it.obj.rotation.set(0, 0, 0);
    it.obj.scale.setScalar(1);
    it.obj.updateMatrixWorld(true);
    box.setFromObject(it.obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const fit = (SLOT * 0.62) / Math.max(1e-3, size.x, size.y, size.z * 0.7);
    it.obj.scale.setScalar(fit);
    it.obj.position.copy(center).multiplyScalar(-fit);
    // 东西稍微转一点给镜头看到顶面
    it.obj.rotation.set(0.35, -0.5, 0);
    it.obj.position.applyEuler(it.obj.rotation);
    it.obj.traverse((m) => {
      m.castShadow = false;
    });
    holder.add(it.obj);
    group.add(holder);
    const r: Rec = { it, holder, fit, center, home: new THREE.Vector2(), drag: null, zone: null, cell: freeCell() };
    recs.push(r);
    layout();
    r.zone = rig.zone({
      name: `tray-${it.id}`,
      at: () => {
        const p = screenOf({ ...r, drag: null });
        return s.unproject(p.x, p.y, new THREE.Vector3(...s.view.target));
      },
      size: [SLOT, Math.round(SLOT * 0.95)],
      pose: 'pinch',
      enabled: () => (o.enabled?.() ?? true) && (!dragging || dragging === r),
      grip: () => {
        const p = screenOf(r);
        return { x: p.x + SLOT * 0.12, y: p.y - SLOT * 0.05 };
      },
      down(x, y) {
        dragging = r;
        r.drag = { x, y };
      },
      move(x, y) {
        if (dragging === r) r.drag = { x, y };
      },
      up(x, y) {
        if (dragging !== r) return;
        dragging = null;
        r.drag = null;
        if (inside(x, y)) {
          // 给出去：从托盘拿出来，大小还原（米），交给调用方摆到他身上
          const ob = r.it.obj;
          ob.removeFromParent();
          ob.scale.setScalar(1);
          ob.position.set(0, 0, 0);
          ob.rotation.set(0, 0, 0);
          r.zone?.remove();
          r.holder.removeFromParent();
          recs.splice(recs.indexOf(r), 1);
          layout();
          const ok = o.give(r.it.id, ob, x, y);
          if (ok === false) add(r.it);
        } else o.miss?.(r.it.id, x, y);
      },
    });
  };
  for (const it of o.items) add(it);

  // 每帧：整个托盘贴着镜头（屏幕点 → 往镜头挪 TRAY_Z 米），1 单位 = 1 CSS 像素
  const m4 = new THREE.Matrix4();
  let t = 0;
  group.userData.update = (dt: number) => {
    t += dt;
    if (!document.body.contains(s.el)) return;
    const v = s.view;
    const yaw = v.yaw ?? 0;
    const pitch = v.pitch ?? 0.12;
    const F = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const R = new THREE.Vector3(0, 1, 0).cross(F).normalize();
    const U = F.clone().cross(R).normalize();
    const a = anchor();
    const tgt = new THREE.Vector3(...v.target);
    group.position.copy(s.root.worldToLocal(s.unproject(a.x, a.y, tgt).addScaledVector(F, TRAY_Z)));
    m4.makeBasis(R, U, F);
    group.quaternion.setFromRotationMatrix(m4);
    group.scale.setScalar(v.meters / Math.max(1, Math.min(innerWidth, innerHeight)));
    for (const r of recs) {
      const p = screenOf(r);
      const want = new THREE.Vector3(p.x - a.x, -(p.y - a.y), r.drag ? 60 : 4);
      // 拖着的时候跟紧手指；回托盘的时候滑回去
      r.holder.position.lerp(want, 1 - Math.exp(-dt * (r.drag ? 40 : 14)));
      const over = r.drag && inside(r.drag.x, r.drag.y);
      const sc = r.drag ? (over ? 1.4 : 1.22) : 1 + Math.sin(t * 3 + r.home.x) * 0.02;
      r.holder.scale.setScalar(r.holder.scale.x + (sc - r.holder.scale.x) * Math.min(1, dt * 16));
    }
  };
  layout();

  return {
    group,
    where(id) {
      const r = recs.find((q) => q.it.id === id);
      return r ? screenOf(r) : null;
    },
    target,
    ids: () => recs.map((r) => r.it.id),
    dragging: () => dragging?.it.id ?? null,
    put: (it) => add(it),
    remove() {
      for (const r of [...recs]) r.zone?.remove();
      recs.length = 0;
      group.removeFromParent();
    },
  };
}

function noShadow(g: THREE.Object3D) {
  g.traverse((m) => {
    m.castShadow = false;
    m.receiveShadow = false;
  });
}

// ── 画布屏 ──────────────────────────────────────────────────────────────────────

export interface Screen {
  mesh: THREE.Mesh;
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  /** 画布的像素尺寸 */
  w: number;
  h: number;
  /** 画完了：送上 GPU */
  flush(): void;
  /** 屏上一点（画布像素）→ 这一幕的 3D 点 */
  toWorld(x: number, y: number): THREE.Vector3;
}

/**
 * 一块画布屏：w × h 米的平片（朝 +z），画布 cw × ch 像素（最近邻）。字和图都画在画布上，所以手能盖在屏上面。
 * 画布一个像素 ≈ 屏幕两个 CSS 像素时，12 px 的点阵字 = 界面上的字一样大
 */
export function canvasScreen(wM: number, hM: number, cw: number, ch: number, name = 'screen'): Screen {
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), new THREE.MeshBasicMaterial({ map: tex }));
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return {
    mesh,
    cv,
    g,
    w: cw,
    h: ch,
    flush() {
      tex.needsUpdate = true;
    },
    toWorld(x, y) {
      return mesh.localToWorld(new THREE.Vector3((x / cw - 0.5) * wM, (0.5 - y / ch) * hM, 0.002));
    },
  };
}

let fontP: Promise<unknown> | null = null;
/** 点阵字体（界面那一套）：加载好了 resolve（画布上的字要等它，不然落回系统字） */
export function pixFontReady(): Promise<unknown> {
  ensurePixelFont();
  fontP ??= document.fonts?.load(`12px ${PX_FAMILY}`).catch(() => null) ?? Promise.resolve();
  return fontP;
}

/** 画布上写点阵字（12 px 一档；size = 倍数，整数） */
export function pixText(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  o: { size?: number; align?: CanvasTextAlign; base?: CanvasTextBaseline } = {},
) {
  g.font = `${12 * (o.size ?? 1)}px ${PX_FAMILY}`;
  g.fillStyle = color;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = o.base ?? 'top';
  g.fillText(text, Math.round(x), Math.round(y));
}

/** 画布上一张点阵图：rows 里一个字一格，pal 给颜色（'.' 和空格 = 透明） */
export function pixArt(
  g: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  pal: Record<string, string>,
  cell = 1,
) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = pal[row[i]];
      if (!c) continue;
      g.fillStyle = c;
      g.fillRect(Math.round(x + i * cell), Math.round(y + j * cell), cell, cell);
    }
  });
}

/** 画布上画一个界面图标（clubsite/hud 的点阵图标，带描边）：左上角 (x, y)，scale 倍 */
export function iconTo(g: CanvasRenderingContext2D, id: string, x: number, y: number, scale = 1) {
  const c = spriteCanvas(iconSpriteOf(id), id, true);
  g.imageSmoothingEnabled = false;
  g.drawImage(c, Math.round(x), Math.round(y), c.width * scale, c.height * scale);
}
