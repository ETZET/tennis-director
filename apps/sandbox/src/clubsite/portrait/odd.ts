// 门诊假医学的线索（CASES，2026-12-01；病例见 docs/lab/2026-12-01-clinic-demo/cases.md）：近景人像身上 / 手里的怪样子。
// 都不写字，靠形状、颜色、动画读出来。index.ts 的 makePortrait 建完老线索以后调 clinicOdd，往同一套 poseFns / anims 里加。
// **推近才有的**（第 2 轮，用户定"混着来"）：ladder、checker、spinEyes、bump 只在镜头推近（一屏短边 < NEAR_M 米）时画出来，
// 全身像上那一对长得一模一样（复杂的病和它的简单邻居）；推近那一处才分得开。镜头多远靠一个看不见的小三角在每次画之前记下相机。
//
//   smoke 头顶冒烟 · hotHand 右手通红发亮 · earChat 右耳边几个吵架的小人 · listen 歪头、左手拢在左耳后听 · ladder 右耳口一截小梯子
//   checker 黑白格子眼（一卡一卡）· stuck 拍子粘在右手掌心 · honey 手指缝的蜂蜜 · circle 右胳膊一直画大圈 · spinEyes 眼睛跟着转
//   bump 右肘一个一跳一跳的圆包 · slump 瘫着 · fuzzRash 红鼻子 + 黄色小绒疹 · battery 胸口闪红的电池 · flat 纸片人（下半截卷成一卷）
//   复诊（给错了以后）：kettle 头上一只鸣笛的水壶 · cloud 头顶一朵乌云 · refShades 右耳探出一个戴墨镜的小裁判 · frozen 右手和拍子冻成一坨
//   · float 离地飘着 · propeller 右胳膊转成螺旋桨、离地 · fluffFloor 打喷嚏、脚边一地黄绒毛
// 单位米；人像坐标：脚底 y = 0，脸朝 +z，人物的右手在 −x。头组坐标见 head.ts（头组整体放大 1.15）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOTH, SKIN } from '../cast/colors';
import type { CastLook } from '../cast/types';
import { DIM, HAND, type Rig, type Side, SX } from './figure';
import { dropMesh, markGeo } from './gear';
import { EAR_R, EYE_X, EYE_Y, HC, type Head, HR, NOSE, onHead, onHeadPos } from './head';
import type { Clue } from './index';
import {
  arcShape,
  barShape,
  CLOTH_O,
  capsule,
  ellipsoid,
  FLAT_O,
  frustum,
  type Mat,
  ovalShape,
  type PKit,
  rbox,
  SKIN_O,
  SMALL_O,
  slab,
  tintRamp,
  V,
} from './kit';

/** 门诊假医学的线索（index.ts 的 Clue 里这几个归这里画） */
export const ODD_CLUES = [
  'smoke',
  'hotHand',
  'earChat',
  'listen',
  'ladder',
  'checker',
  'stuck',
  'honey',
  'circle',
  'spinEyes',
  'bump',
  'slump',
  'fuzzRash',
  'battery',
  'flat',
  'kettle',
  'cloud',
  'refShades',
  'frozen',
  'float',
  'propeller',
  'fluffFloor',
] as const;
export type OddClue = (typeof ODD_CLUES)[number];

export interface OddCtx {
  k: PKit;
  look: CastLook;
  rig: Rig;
  head: Head;
  stout: number;
  /** 身子前后压扁的比例（胸口表面 z = 0.185 × zs） */
  zs: number;
  has(c: Clue): boolean;
  /** 脊坐标 → 人像坐标 */
  sp(x: number, y: number, z: number): THREE.Vector3;
  orient(side: Side, fingers: THREE.Vector3, back: THREE.Vector3): void;
  /** 手组的 z（拍柄穿过拳心的方向）→ along，手背 → back */
  orientZ(side: Side, along: THREE.Vector3, back: THREE.Vector3): void;
  billboard(o: THREE.Object3D, rotZ?: number): void;
  poseFns: ((t: number) => void)[];
  anims: ((t: number) => void)[];
  /** 他手里的拍子（没拿 = null） */
  racket: THREE.Group | null;
}

/** 画圈的胳膊、跟着转的眼睛用同一个相位（一秒一圈多一点） */
const ARM_W = 7;

// ── 材质 ──
const smokeRamp = [0xe2deea, 0xa8a4bc, 0x66627e] as const;
const steamRamp = [0xfcfaff, 0xd4d0e2, 0x8e8aa8] as const;
const honeyRamp = [0xffe070, 0xf0a828, 0xa05a20] as const;
const fuzzRamp = [0xecf464, 0xc8d444, 0x76883e] as const;
const iceRamp = [0x9ee8ff, 0x4aa8e4, 0x2a5aa8] as const;
const woodRamp = [0xf0c890, 0xc8905e, 0x6e4a52] as const;

/** 推近才画的细节：一屏短边小于这个（米）算"推近了"（全身像 1.3–1.5 米；推近那几处 0.26–0.66 米） */
export const NEAR_M = 0.9;
/**
 * 镜头多远：人像上挂一个看不见的小三角（不写颜色、不写深度、不投影），每次画之前记下正交相机的一屏短边，
 * 每帧（tick）取这一帧里最小的那个（按人像的缩放折回大人的尺寸）。on() = 推近了
 */
function nearWatch(root: THREE.Object3D) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1e-5, 0, 0, 0, 1e-5, 0], 3));
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }),
  );
  m.name = 'near-watch';
  m.frustumCulled = false;
  m.castShadow = false;
  m.receiveShadow = false;
  let seen = Number.POSITIVE_INFINITY;
  let view = Number.POSITIVE_INFINITY;
  m.onBeforeRender = (_r, _s, cam) => {
    const o = cam as THREE.OrthographicCamera;
    if (!o.isOrthographicCamera) return;
    const s = Math.min(o.right - o.left, o.top - o.bottom) / (o.zoom || 1);
    if (s > 0) seen = Math.min(seen, s);
  };
  root.add(m);
  const sc = new THREE.Vector3();
  return {
    tick: () => {
      if (seen < Number.POSITIVE_INFINITY) {
        root.getWorldScale(sc);
        view = seen / (sc.x || 1);
      }
      seen = Number.POSITIVE_INFINITY;
    },
    on: () => view < NEAR_M,
  };
}

/** 一团团的烟（头组坐标里，从 y0 往上冒；每帧调 tick） */
function puffs(
  k: PKit,
  parent: THREE.Object3D,
  o: { n: number; m: Mat; at: (i: number, p: number) => THREE.Vector3; size: (p: number) => number; speed: number },
) {
  const ms: THREE.Mesh[] = [];
  // 一团烟 = 三个挤在一起的球（不圆，像烟不像棉球）
  const geo = mergeGeometries([
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.SphereGeometry(0.72, 9, 7).translate(0.75, -0.2, 0.1),
    new THREE.SphereGeometry(0.62, 9, 7).translate(-0.62, -0.28, -0.05),
  ]);
  for (let i = 0; i < o.n; i++) {
    const m = new THREE.Mesh(geo, o.m);
    m.name = 'puff';
    parent.add(m);
    ms.push(m);
  }
  k.ctx.mats.prepare(parent);
  return (t: number) => {
    ms.forEach((m, i) => {
      const p = (t * o.speed + i / o.n) % 1;
      m.position.copy(o.at(i, p));
      const r = o.size(p);
      m.scale.set(r, r * 0.86, r);
      m.rotation.z = i * 1.3 + p * 1.5;
      m.visible = p < 0.93;
    });
  };
}

/** 一个小人（几厘米高：头、身子、两条胳膊、两条腿）；原点在脚底，脸朝 +z。返回挥手的两只胳膊 */
function tinyPerson(
  k: PKit,
  parent: THREE.Object3D,
  o: { h: number; shirt: Mat; skin: Mat; dark: Mat },
): { arms: THREE.Group[]; body: THREE.Group } {
  const body = new THREE.Group();
  body.name = 'tiny-person';
  const s = o.h / 0.06;
  const b = k.bin();
  b.add(o.dark, capsule(V(-0.006 * s, 0.002 * s, 0), V(-0.006 * s, 0.02 * s, 0), 0.0045 * s, 5));
  b.add(o.dark, capsule(V(0.006 * s, 0.002 * s, 0), V(0.006 * s, 0.02 * s, 0), 0.0045 * s, 5));
  b.add(o.shirt, capsule(V(0, 0.024 * s, 0), V(0, 0.038 * s, 0), 0.01 * s, 8));
  b.add(o.skin, ellipsoid([0.0095 * s, 0.0105 * s, 0.009 * s], V(0, 0.051 * s, 0), 10, 8));
  b.done(body, 'tiny-person');
  const arms: THREE.Group[] = [];
  for (const sd of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(sd * 0.011 * s, 0.038 * s, 0);
    const ab = k.bin();
    ab.add(o.shirt, capsule(V(0, 0, 0), V(sd * 0.006 * s, -0.014 * s, 0.002 * s), 0.0035 * s, 5));
    ab.add(o.skin, ellipsoid([0.0038 * s, 0.0038 * s, 0.0038 * s], V(sd * 0.007 * s, -0.017 * s, 0.002 * s), 6, 4));
    ab.done(a, 'tiny-arm');
    body.add(a);
    arms.push(a);
  }
  parent.add(body);
  return { arms, body };
}

/** 门诊假医学的线索：姿势进 poseFns、动画进 anims、东西挂到骨骼上 */
export function clinicOdd(c: OddCtx): void {
  const { k, look, rig, head, has } = c;
  const { arm, leg, spine, root } = rig;
  const any = ODD_CLUES.some((x) => has(x));
  if (!any) return;
  const skinR = SKIN[look.skin];
  const skin = rig.mats.skin;
  const ink = k.flat(0x2a2240);
  const white = k.flat(0xfffaf2, 'clothWhite');
  const smokeM = k.m('clothWhite', smokeRamp, { ...SMALL_O, convex: 0.35, edge: 0.5 });
  const steamM = k.m('clothWhite', steamRamp, { ...SMALL_O, convex: 0.35, edge: 0.45 });

  // ── 推近才有的细节：记下这一帧相机一屏短边多少米（正交相机），远了（全身像）就藏起来 ──
  const near = nearWatch(root);
  c.anims.unshift(near.tick);

  // ── 冒烟：头顶一团团灰白的烟往上冒、越冒越大 ──
  if (has('smoke')) {
    const g = new THREE.Group();
    g.name = 'tell-smoke';
    head.group.add(g);
    const top = HC.y + HR[1];
    const tick = puffs(k, g, {
      n: 7,
      m: smokeM,
      speed: 0.38,
      at: (i, p) => V(Math.sin(i * 2.3 + p * 4) * (0.03 + p * 0.08), top - 0.02 + p * 0.36, Math.cos(i * 1.7) * 0.03),
      size: (p) => 0.04 + p * 0.06,
    });
    c.anims.push(tick);
  }

  // ── 发球过热：右手通红发亮（手换成发光的红、四周一圈短光芒在转）+ 手上几道热气 ──
  if (has('hotHand')) {
    const hot = k.m('skinLight', tintRamp(skinR, 0xff3a1c, 0.72), {
      ...SKIN_O,
      lightUp: 1,
      bands: [-1.2, -0.3],
      emissive: 0x401008,
    });
    arm.R.c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material === skin) m.material = hot;
    });
    // 前臂下半截也泛红（从手往上烧上来）
    const fb = k.bin();
    fb.add(hot, capsule(V(0, -arm.R.lb * 0.55, 0), V(0, -arm.R.lb, 0), 0.0445, 10));
    fb.done(arm.R.b, 'tell-hot-fore');
    // 光芒：一圈 8 道短的橘黄光条（平片，正对镜头）
    const rays = new THREE.Group();
    rays.name = 'tell-glow';
    const rb = k.bin();
    const rayM = k.flat(0xffb040, 'clothWhite');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      rb.add(
        rayM,
        slab(barShape(Math.cos(a) * 0.105, Math.sin(a) * 0.105, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.016), 0.004),
      );
    }
    rb.done(rays, 'tell-glow');
    root.add(rays);
    const heat = markGeo(k, 'heat');
    heat.name = 'tell-hand-heat';
    root.add(heat);
    if (!c.racket || c.racket.parent !== rig.grip.R) {
      // 空着手：右手举在胸前、手掌朝你（一眼看见那只手）
      c.poseFns.push((t) => {
        const j = Math.sin(t * 40) * 0.004;
        rig.reach('R', c.sp(-0.26, 0.12 + j, 0.24), V(-1, -0.6, -0.2));
        c.orient('R', V(0.1, 1, 0.05), V(0, 0, -1));
        rig.hand('R', 'open');
      });
    } else {
      // 拿着拍子：发红的拳头举到胸前（垂在身边会被全身像左边的 ‹ 按钮挡住）
      c.poseFns.push((t) => {
        const j = Math.sin(t * 40) * 0.004;
        rig.reach('R', c.sp(-0.26, 0.04 + j, 0.26), V(-1, -0.6, -0.2));
        c.orientZ('R', V(-0.9, 0.7, 0.1), V(0, 0, 1));
        rig.hand('R', 'fist');
      });
    }
    c.anims.push((t) => {
      const p = rig.toFig(arm.R.c, V(0, -0.06 * HAND, 0));
      rays.position.set(p.x, p.y, p.z + 0.06);
      c.billboard(rays, t * 0.8);
      rays.scale.setScalar(1 + Math.sin(t * 9) * 0.08);
      const ph = (t * 0.8) % 1;
      heat.position.set(p.x, p.y + 0.11 + ph * 0.05, p.z + 0.05);
      heat.scale.set(0.7, 0.6 + ph * 0.4, 0.7);
      heat.visible = ph < 0.85;
      c.billboard(heat);
    });
  }

  // ── 脑子里在开会：右耳边三个小人在吵（全身像上只是耳边几颗小点 + 两道小声波；推近右耳看得见三个人、挥着手） ──
  if (has('earChat')) {
    const g = new THREE.Group();
    g.name = 'tell-ear-chat';
    head.group.add(g);
    const shirts = [CLOTH.red, CLOTH.blue, CLOTH.yellow];
    const tones = ['light', 'brown', 'tan'] as const;
    const folks = shirts.map((sh, i) => {
      const f = tinyPerson(k, g, {
        h: [0.034, 0.029, 0.024][i],
        shirt: k.m('clothWhite', sh, SMALL_O),
        skin: k.m('skinLight', SKIN[tones[i]], SKIN_O),
        dark: k.m('clothBlue', CLOTH.navy, SMALL_O),
      });
      f.body.position.set(EAR_R.x - 0.012 - i * 0.021, EAR_R.y - 0.05 + i * 0.004, EAR_R.z + 0.05 - i * 0.012);
      f.body.rotation.y = [-0.5, 0.1, 0.6][i];
      return f;
    });
    // 两道小声波（往外，一胀一缩）
    const w = new THREE.Group();
    const wb = k.bin();
    for (const r of [0.03, 0.05]) wb.add(white, slab(arcShape(r, 0.007, Math.PI * 0.78, Math.PI * 1.22), 0.004));
    wb.done(w, 'tell-chat-waves');
    w.position.set(EAR_R.x - 0.07, EAR_R.y + 0.02, EAR_R.z + 0.03);
    g.add(w);
    // 头往他左边转一点：右耳朝你（"听"的姿势自己转）
    if (!has('listen')) c.poseFns.push(() => rig.headG.rotation.set(0.02, 0.22, 0.04));
    c.anims.push((t) => {
      folks.forEach((f, i) => {
        const ph = t * 9 + i * 2.1;
        f.body.position.y = EAR_R.y - 0.05 + i * 0.004 + Math.max(0, Math.sin(ph)) * 0.006;
        f.arms[0].rotation.z = -0.4 - Math.max(0, Math.sin(ph)) * 1.6;
        f.arms[1].rotation.z = 0.4 + Math.max(0, Math.sin(ph + 1.6)) * 1.6;
      });
      w.scale.setScalar(0.9 + ((t * 2) % 1) * 0.3);
    });
  }

  // ── 第二对共用：歪着头、左手拢在左耳后面听（右耳转过来朝你） ──
  if (has('listen')) {
    c.poseFns.push((t) => {
      rig.headG.rotation.set(0.04, 0.32, -0.14 + Math.sin(t * 1.3) * 0.02);
      const ear = rig.toFig(head.group, V(-EAR_R.x + 0.06, EAR_R.y - 0.1, 0.0));
      rig.reach('L', ear, V(1, -0.6, -0.3));
      c.orient('L', V(-0.2, 1, 0.25), V(0.3, 0, -1));
      rig.hand('L', 'open');
    });
  }

  // ── 耳朵里住了个小裁判：右耳口露出一截小木梯（往外、往上斜） ──
  if (has('ladder')) {
    const g = new THREE.Group();
    g.name = 'tell-ladder';
    const b = k.bin();
    const wood = k.m('clothWhite', woodRamp, { ...SMALL_O, edge: 0.6 });
    const len = 0.1;
    for (const dz of [-0.011, 0.011]) b.add(wood, capsule(V(0, 0, dz), V(-len, 0, dz), 0.0042, 5));
    for (let i = 1; i <= 5; i++)
      b.add(wood, capsule(V(-(i * len) / 6, 0, -0.011), V(-(i * len) / 6, 0, 0.011), 0.0032, 4));
    b.done(g, 'tell-ladder');
    g.position.set(EAR_R.x + 0.005, EAR_R.y - 0.01, EAR_R.z + 0.02);
    // 梯子往外、往上斜，梯面朝镜头
    g.rotation.set(Math.PI / 2 - 0.25, 0, -0.55);
    head.group.add(g);
    // 推近右耳才看得见（全身像上和鹰眼焦虑那位一样）
    c.anims.push(() => {
      g.visible = near.on();
    });
  }

  // ── 鹰眼焦虑：两只眼睛变成 3 × 3 的黑白格子，每 0.25 秒黑白翻一下（一卡一卡） ──
  if (has('checker')) {
    head.hideEyes(true);
    const g = new THREE.Group();
    g.name = 'tell-checker';
    head.group.add(g);
    const black = k.flat(0x1c1830);
    const A = new THREE.Group();
    const B = new THREE.Group();
    const ab = k.bin();
    const bb = k.bin();
    const cell = 0.0135;
    const square = (h: number) =>
      new THREE.Shape([
        new THREE.Vector2(-h, -h),
        new THREE.Vector2(h, -h),
        new THREE.Vector2(h, h),
        new THREE.Vector2(-h, h),
      ]);
    for (const s of [-1, 1]) {
      // 墨色的方框（和平常的眼睛差不多大）
      ab.add(ink, slab(square(cell * 1.5 + 0.004), 0.004).applyMatrix4(onHead(s * EYE_X, EYE_Y, 0.001)));
      bb.add(ink, slab(square(cell * 1.5 + 0.004), 0.004).applyMatrix4(onHead(s * EYE_X, EYE_Y, 0.001)));
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const sq = slab(square(cell / 2 - 0.0008), 0.004)
            .translate(i * cell, j * cell, 0)
            .applyMatrix4(onHead(s * EYE_X, EYE_Y, 0.004));
          const on = (i + j + 2) % 2 === 0;
          ab.add(on ? black : white, sq);
          bb.add(on ? white : black, sq.clone());
        }
    }
    ab.done(A, 'tell-checker-a');
    bb.done(B, 'tell-checker-b');
    g.add(A, B);
    c.anims.push((t) => {
      // 全身像上是平常的眼睛（和小裁判那位一样）；推近脸才看见格子
      const on = near.on();
      head.hideEyes(on);
      g.visible = on;
      const f = Math.floor(t / 0.25) % 2 === 0;
      A.visible = f;
      B.visible = !f;
      // 卡一下：每翻一次整块往旁边跳一个格子的零头
      g.position.x = f ? 0 : 0.003;
    });
  }

  // ── 拍子粘在右手掌心：手举在胸前、五指张开、手掌朝你，拍柄横贴在掌心上、拍头往下耷拉；他一甩一甩想甩掉 ──
  if (has('stuck')) {
    const rk = c.racket;
    if (rk) {
      // 拍子组：拍柄沿手的 +y（指尖的反方向 = 往下）、拍面朝手掌那面（右手的手掌 = 手组 +x）
      // 拍柄斜着横过掌心（指头从两边露出来），拍头往外下方耷拉
      const tilt = 0.75;
      rk.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(
          V(0, Math.sin(tilt), -Math.cos(tilt)),
          V(0, Math.cos(tilt), Math.sin(tilt)),
          V(1, 0, 0),
        ),
      );
      rk.position.set(0.04, -0.085, 0.02);
      arm.R.c.add(rk);
      // 拍子倒着挂：拍面上的小脸 / 眼泪绕拍头中心转半圈（脸还是正的）
      const hy = (rk.userData.head as THREE.Vector3).y;
      for (const n of ['face', 'tears']) {
        const f = rk.getObjectByName(n);
        if (f) {
          f.position.set(0, 2 * hy, 0);
          f.rotation.z = Math.PI;
        }
      }
    }
    const mk = markGeo(k, 'shake');
    mk.name = 'tell-shake';
    root.add(mk);
    c.poseFns.push((t) => {
      const fl = Math.sin(t * 13);
      rig.reach('R', c.sp(-0.22, 0.24 + fl * 0.035, 0.3), V(-1, -0.7, -0.1));
      c.orient('R', V(0.05 + fl * 0.15, 1, 0.1), V(0, 0, -1));
      rig.hand('R', 'open');
      rig.headG.rotation.set(0.12, -0.18, 0.06);
    });
    c.anims.push((t) => {
      const p = rig.toFig(arm.R.c, V(0, -0.06, 0));
      mk.position.set(p.x - 0.02, p.y + 0.02, p.z + 0.08);
      c.billboard(mk);
      mk.scale.setScalar(1.3 + Math.sin(t * 26) * 0.1);
    });
  }

  // ── 蜂蜜：手指缝里一坨坨金黄的蜂蜜（高光一点白）、手掌边往下挂一滴 ──
  if (has('honey')) {
    const hm = k.m('clothWhite', honeyRamp, { ...SMALL_O, lightUp: 0.9, convex: 0.7, edge: 0.6, emissive: 0x281400 });
    const s = SX.R;
    const inner = -s;
    const open = arm.R.c.getObjectByName('hand-open');
    const fist = arm.R.c.getObjectByName('hand-fist');
    for (const hg of [open, fist]) {
      if (!hg) continue;
      const b = k.bin();
      const isOpen = hg === open;
      // 指缝（三道）+ 手掌一大片
      for (const z of [-0.02, 0, 0.02]) {
        const y = isOpen ? -0.098 : -0.08;
        b.add(hm, ellipsoid([0.008, 0.02, 0.0085], V(inner * (isOpen ? 0.008 : 0.03), y, z), 8, 6));
        b.add(
          white,
          ellipsoid([0.0028, 0.005, 0.002], V(inner * (isOpen ? 0.016 : 0.038), y + 0.006, z + 0.003), 5, 4),
        );
      }
      b.add(hm, ellipsoid([0.008, 0.03, 0.03], V(inner * 0.022, -0.052, 0.004), 10, 8));
      b.done(hg, 'tell-honey');
    }
    const drip = dropMesh(k, 0.008, hm);
    drip.rotation.z = Math.PI;
    root.add(drip);
    c.anims.push((t) => {
      const p = rig.toFig(arm.R.c, V(inner * 0.03, 0.0, 0.02));
      const ph = (t * 0.7) % 1;
      drip.position.set(p.x, p.y - 0.01 - ph * ph * 0.22, p.z + 0.02);
      const st = ph < 0.35 ? 0.6 + ph : 1;
      drip.scale.set(st, st * (ph < 0.35 ? 1.6 : 1), st);
      drip.visible = ph < 0.92;
    });
  }

  // ── 第四对共用：右胳膊停不下来地画大圈（一道白弧跟在手后面） ──
  if (has('circle') && !has('propeller')) {
    const center = c.sp(-0.3, 0.16, 0.3);
    const arc = new THREE.Group();
    arc.name = 'tell-circle';
    const ab = k.bin();
    // 手后面拖着一道 3/4 圈的白弧（越往后越细），外面再一道短的
    for (let i = 0; i < 6; i++)
      ab.add(white, slab(arcShape(0.17, 0.018 - i * 0.0025, -0.35 - (i + 1) * 0.72, -0.35 - i * 0.72), 0.004));
    ab.add(white, slab(arcShape(0.215, 0.008, -1.4, -0.45), 0.004));
    ab.done(arc, 'tell-circle');
    root.add(arc);
    c.poseFns.push((t) => {
      const a = t * ARM_W;
      const at = center.clone().add(V(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0));
      rig.reach('R', at, V(-1, -0.3, -0.6));
      rig.hand('R', 'fist');
      // 拍子顺着前臂往外伸（不压在胳膊上，肘露出来）
      const dir = rig.toFig(arm.R.c).sub(rig.toFig(arm.R.b)).normalize();
      c.orientZ('R', dir, V(0, 0, 1));
      rig.headG.rotation.set(-0.05 - Math.sin(a) * 0.05, -0.12 - Math.cos(a) * 0.08, 0);
    });
    c.anims.push((t) => {
      arc.position.copy(center).add(V(0, 0, 0.05));
      arc.rotation.set(0, 0, t * ARM_W);
    });
  }

  // ── 眼睛跟着转：眼白一圈 + 黑眼珠绕着转（和画圈的胳膊同一个相位） ──
  if (has('spinEyes')) {
    head.hideEyes(true);
    const g = new THREE.Group();
    g.name = 'tell-spin-eyes';
    head.group.add(g);
    const eb = k.bin();
    for (const s of [-1, 1]) {
      eb.add(ink, slab(ovalShape(0.062, 0.072), 0.004).applyMatrix4(onHead(s * EYE_X, EYE_Y, 0.001)));
      eb.add(white, slab(ovalShape(0.052, 0.062), 0.004).applyMatrix4(onHead(s * EYE_X, EYE_Y, 0.003)));
    }
    eb.done(g, 'tell-eye-white');
    // 眼白里一道转着的螺旋（晕了）
    const spiralM = k.flat(0x9a94b4, 'clothWhite');
    const spirals = [-1, 1].map((s) => {
      const sg = new THREE.Group();
      const sb2 = k.bin();
      const pts: [number, number][] = [];
      for (let i = 0; i <= 30; i++) {
        const a = (i / 30) * Math.PI * 4;
        const r = 0.003 + (i / 30) * 0.019;
        pts.push([Math.cos(a) * r, Math.sin(a) * r * 1.15]);
      }
      for (let i = 1; i < pts.length; i++)
        sb2.add(spiralM, slab(barShape(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 0.0035), 0.003));
      sb2.done(sg, 'tell-spiral');
      g.add(sg);
      return { sg, s };
    });
    const pupils = [-1, 1].map((s) => {
      const pg = new THREE.Group();
      const pb = k.bin();
      pb.add(ink, slab(ovalShape(0.026, 0.03), 0.004));
      pb.add(white, slab(ovalShape(0.008, 0.009), 0.004).translate(-0.005, 0.007, 0.002));
      pb.done(pg, 'tell-pupil');
      g.add(pg);
      return { pg, s };
    });
    c.anims.push((t) => {
      // 全身像上是平常的眼睛（和肘里卡了球那位一样）；推近脸才看见在转
      const on = near.on();
      head.hideEyes(on);
      g.visible = on;
      const a = t * ARM_W;
      for (const { sg, s } of spirals) {
        const m = onHead(s * EYE_X, EYE_Y, 0.005);
        m.decompose(sg.position, sg.quaternion, sg.scale);
        sg.rotateZ(-a);
      }
      for (const { pg, s } of pupils) {
        const m = onHead(s * EYE_X + Math.cos(a) * 0.012, EYE_Y + Math.sin(a) * 0.016, 0.007);
        m.decompose(pg.position, pg.quaternion, pg.scale);
      }
    });
  }

  // ── 肘里卡了颗球：右肘朝镜头那一面鼓出半颗网球（黄绿、两道白缝线），一跳一跳（"咚"的那一下顶出来、旁边闪几道短线）。
  //    推近手肘才看得见（全身像上和上旋过量那位一样） ──
  if (has('bump')) {
    const g = new THREE.Group();
    g.name = 'tell-bump';
    const ball = new THREE.Group();
    const b = k.bin();
    const felt = k.m('clothWhite', [0xe4f25a, 0xb4cc3c, 0x5e7a3a], { ...SMALL_O, convex: 0.55, edge: 0.55 });
    const seam = k.flat(0xfffaf0, 'clothWhite');
    const R = 0.044;
    b.add(felt, new THREE.SphereGeometry(R, 16, 12));
    // 两道弯缝：两条反着弯的弧，贴在球面上（朝镜头那半边）
    for (const sd of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = -1.1 + (i / 14) * 2.2;
        const x = sd * (0.017 + 0.017 * Math.cos(a)) - sd * 0.008;
        const y = Math.sin(a) * 0.035;
        const z = Math.sqrt(Math.max(0, R * R - x * x - y * y)) + 0.0008;
        pts.push(V(x, y, z));
      }
      b.add(seam, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0036, 5, false));
    }
    // 皮肤绷着的一圈（球从肘里顶出来的口）
    b.add(skin, new THREE.TorusGeometry(R * 0.98, 0.006, 6, 18).translate(0, 0, -0.008));
    b.done(ball, 'tell-bump');
    g.add(ball);
    // 挂在人像上、每帧摆到肘关节朝镜头那一面（胳膊怎么转都看得见）
    root.add(g);
    c.anims.push(() => {
      const e = rig.toFig(arm.R.b);
      g.position.set(e.x - 0.012, e.y - 0.006, e.z + 0.05);
    });
    const mk = new THREE.Group();
    mk.name = 'tell-bump-mark';
    const mb = k.bin();
    for (const a of [0.5, 1.1, -0.1]) {
      const cc = Math.cos(a + Math.PI);
      const ss = Math.sin(a + Math.PI);
      mb.add(white, slab(barShape(cc * 0.042, ss * 0.042, cc * 0.064, ss * 0.064, 0.008), 0.004));
    }
    mb.done(mk, 'tell-bump-mark');
    root.add(mk);
    c.anims.push((t) => {
      const on = near.on();
      g.visible = on;
      // 弹：每 0.67 秒顶出来一下（球往外一冲、压扁一点）
      const ph = (t * 1.5) % 1;
      const kk = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
      ball.position.z = kk * 0.014;
      ball.scale.set(1 + kk * 0.08, 1 - kk * 0.1, 1);
      const p = rig.toFig(g);
      mk.position.set(p.x, p.y, p.z + 0.045);
      c.billboard(mk);
      mk.visible = on && kk > 0.2;
    });
  }

  // ── 第五对共用：瘫着（往下坐一截、腰往前塌、头耷拉、两手垂着晃） ──
  if (has('slump')) {
    c.poseFns.push((t) => {
      rig.body.position.y = -0.07;
      spine.rotation.x = 0.16;
      rig.neck.rotation.x = 0.05;
      rig.headG.rotation.set(0.12, 0.05, 0.14);
      for (const side of ['R', 'L'] as Side[]) {
        const s = SX[side];
        rig.step(side, V(s * 0.1, 0.084, 0.03), V(0, 0, 1));
        const A = arm[side];
        // 抵掉腰往前塌的那一下，手垂直往下，跟着晃
        if (!(side === 'R' && c.racket && c.racket.parent === rig.grip.R)) {
          A.a.rotation.set(-0.18 + Math.sin(t * 1.4 + s) * 0.07, 0, s * 0.05);
          A.b.rotation.set(-0.05, 0, 0);
          rig.hand(side, 'open');
        }
      }
    });
  }

  // ── 新球过敏：红鼻头 + 脸上、两条前臂几颗黄绿色的小绒疹（毛茸茸的小球） ──
  if (has('fuzzRash')) {
    const nb = k.bin();
    const nose = k.m('skinLight', tintRamp(skinR, 0xf02c3c, 0.7), { ...SKIN_O, lightUp: 0.8 });
    nb.add(nose, ellipsoid([0.03, 0.026, 0.028], NOSE.clone().add(V(0, 0, 0.004)), 12, 10));
    nb.done(head.group, 'tell-red-nose');
    const fz = k.m('clothWhite', fuzzRamp, { ...SMALL_O, edge: 0.25, convex: 0.2 });
    const tuft = (b: ReturnType<PKit['bin']>, p: THREE.Vector3, n: THREE.Vector3, r: number) => {
      b.add(fz, ellipsoid([r, r, r * 0.7], p, 8, 6));
      const up = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
      const t1 = up.clone().cross(n).normalize();
      const t2 = n.clone().cross(t1).normalize();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const d = t1
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(t2, Math.sin(a))
          .multiplyScalar(r * 1.5)
          .addScaledVector(n, r * 0.6);
        b.add(fz, capsule(p, p.clone().add(d), r * 0.28, 4));
      }
    };
    const hb = k.bin();
    for (const [x, y] of [
      [-0.13, -0.06],
      [0.12, -0.075],
      [0.06, 0.1],
      [-0.07, 0.13],
      [0.15, 0.02],
    ] as const) {
      const p = onHeadPos(x, y, 0.004);
      tuft(hb, p, p.clone().sub(HC).normalize(), 0.014);
    }
    hb.done(head.group, 'tell-fuzz-face');
    for (const side of ['R', 'L'] as Side[]) {
      const fb = k.bin();
      const s = SX[side];
      for (const [y, a] of [
        [-0.07, 0.4],
        [-0.13, -0.3],
        [-0.18, 0.9],
      ] as const) {
        const n = V(s * Math.sin(a), 0, Math.cos(a));
        tuft(fb, V(n.x * 0.043, y, n.z * 0.043), n, 0.012);
      }
      fb.done(arm[side].b, 'tell-fuzz-arm');
    }
  }

  // ── 电量不足：胸口一个电池图标（墨框 + 小凸头 + 一格电），那一格一闪一闪的红 ──
  if (has('battery')) {
    const g = new THREE.Group();
    g.name = 'tell-battery';
    const fb = k.bin();
    const W = 0.066;
    const H = 0.036;
    const T = 0.007;
    // 墨色的底（像一块小屏）+ 一圈框 + 右边的小凸头；框一闪一闪地变红，里面只剩一格红电
    // rbox 的圆角会往前后各鼓 r：底板往后放，框和电格才在它前面
    fb.add(ink, rbox(W + T, H + T, 0.004, V(0, 0, -0.0055), 0.004));
    fb.add(ink, rbox(0.009, 0.016, 0.004, V(W / 2 + T / 2 + 0.004, 0, -0.0055), 0.002));
    fb.done(g, 'tell-battery');
    const rim = (col: number, name: string) => {
      const rg = new THREE.Group();
      const rb2 = k.bin();
      const m = k.flat(col, 'clothWhite');
      for (const [x0, y0, x1, y1] of [
        [-W / 2, H / 2, W / 2, H / 2],
        [-W / 2, -H / 2, W / 2, -H / 2],
        [-W / 2, -H / 2, -W / 2, H / 2],
        [W / 2, -H / 2, W / 2, H / 2],
      ] as const)
        rb2.add(m, slab(barShape(x0, y0, x1, y1, 0.008), 0.001).translate(0, 0, 0.0016));
      rb2.add(m, slab(barShape(W / 2 + 0.007, -0.005, W / 2 + 0.007, 0.005, 0.007), 0.001).translate(0, 0, 0.0016));
      rb2.done(rg, name);
      g.add(rg);
      return rg;
    };
    const rimW = rim(0xf4f0ea, 'tell-battery-rim');
    const rimR = rim(0xff3a3a, 'tell-battery-rim-red');
    const cell = new THREE.Group();
    const cb = k.bin();
    cb.add(
      k.flat(0xff2a2a, 'clothWhite'),
      slab(barShape(-W / 2 + 0.013, -H / 2 + 0.01, -W / 2 + 0.013, H / 2 - 0.01, 0.014), 0.001).translate(0, 0, 0.0016),
    );
    cb.done(cell, 'tell-battery-cell');
    g.add(cell);
    const zFront = 0.186 * c.zs;
    g.position.set(0.055 * c.stout, 0.29, zFront + 0.006);
    g.rotation.y = 0.28 / c.stout;
    // 第五对两个都简单：一眼读得出（第 2 轮放大一半）
    g.scale.setScalar(1.6);
    spine.add(g);
    c.anims.push((t) => {
      const on = t % 0.8 < 0.45;
      cell.visible = on;
      rimR.visible = on;
      rimW.visible = !on;
    });
  }

  // ── 纸片人：整个人压成一张纸（前后很薄），贴在一张白纸上（人形的海报，纸的白边一圈、右上角翘起来一个卷角），
  //    下半截卷成一卷（卷筒两头看得见一圈圈纸边），斜靠着。正面看也读得出"扁"：白纸边 + 卷角 + 卷筒 + 折痕 ──
  if (has('flat')) {
    rig.body.scale.z = 0.07;
    leg.R.a.visible = false;
    leg.L.a.visible = false;
    const zf = 0.22 / 0.07;
    // 折过的纸：胸口、脸上横两道、竖一道浅色折痕（身子压扁了，z 放大回来贴在前面）
    {
      const cb = k.bin();
      const crease = k.flat(0xfffaf0, 'clothWhite');
      for (const y of [DIM.hipY + 0.32, DIM.hipY + 0.68])
        cb.add(crease, slab(barShape(-0.3 * c.stout, y, 0.3 * c.stout, y - 0.02, 0.008), 0.01).translate(0, 0, zf));
      cb.add(crease, slab(barShape(0.02, DIM.hipY - 0.05, -0.03, DIM.hipY + 1.0, 0.007), 0.01).translate(0, 0, zf));
      cb.done(rig.body, 'tell-paper-crease');
    }
    const paper = k.m('clothWhite', [0xfcf8f0, 0xdcd6e4, 0x8a86a8], CLOTH_O);
    // 人背后的一张白纸（比人宽一圈）+ 右上角翘起来的卷角
    {
      const sb = k.bin();
      const W = 0.7 * c.stout;
      const y0 = DIM.hipY - 0.12;
      const y1 = DIM.hipY + 1.14;
      sb.add(paper, rbox(W, y1 - y0, 0.05, V(0, (y0 + y1) / 2, -0.3), 0.01));
      // 卷角：左上（他的左手边、画面右上）一截往前卷的纸筒
      sb.add(
        paper,
        new THREE.CylinderGeometry(0.05, 0.05, 0.16, 12, 1, true, 0, Math.PI * 1.4)
          .rotateZ(Math.PI / 4)
          .scale(1, 1, zf)
          .translate(W / 2 - 0.06, y1 - 0.06, -0.3 + 0.05 * zf),
      );
      sb.done(rig.body, 'tell-paper-sheet');
    }
    const roll = new THREE.Group();
    roll.name = 'tell-paper-roll';
    const rb = k.bin();
    const R = 0.17;
    const Lw = 0.5 * c.stout;
    const bottom = k.m('clothWhite', CLOTH[look.bottom], CLOTH_O);
    rb.add(paper, new THREE.CylinderGeometry(R, R, Lw, 24).rotateZ(Math.PI / 2));
    // 卷筒外面印着的一截裤子 / 腿（纸背白里露出的一道颜色）
    rb.add(
      bottom,
      new THREE.CylinderGeometry(R + 0.003, R + 0.003, Lw * 0.8, 24, 1, true, 0.2, 1.4).rotateZ(Math.PI / 2),
    );
    rb.add(
      skin,
      new THREE.CylinderGeometry(R + 0.003, R + 0.003, Lw * 0.8, 24, 1, true, 1.6, 1.0).rotateZ(Math.PI / 2),
    );
    // 两头：一圈圈纸边（裤子色 / 皮肤 / 纸背白交替）
    const rings: Mat[] = [bottom, paper, skin, paper, bottom, paper];
    for (const sd of [-1, 1])
      rings.forEach((m, i) => {
        const r0 = R * (1 - (i + 0.5) * 0.15);
        rb.add(
          m,
          new THREE.CylinderGeometry(r0, r0, 0.004, 20)
            .rotateZ(Math.PI / 2)
            .translate(sd * (Lw / 2 + 0.002 + i * 0.001), 0, 0),
        );
      });
    // 卷筒上一道纸边（从卷上翘起来、接着上半身）
    rb.add(paper, rbox(Lw * 0.98, 0.012, 0.03, V(0, R - 0.004, 0.02), 0.004));
    rb.done(roll, 'tell-paper-roll');
    roll.position.set(0, R, 0.03);
    roll.rotation.y = 0.35;
    root.add(roll);
    c.poseFns.push((t) => {
      rig.body.position.y = 2 * R - DIM.hipY + 0.1;
      // 斜一点（看得见纸的薄边），但大半张脸还朝着你
      rig.body.rotation.set(-0.08, 0.35, Math.sin(t * 1.1) * 0.02);
      spine.rotation.x = -0.05;
      for (const side of ['R', 'L'] as Side[]) {
        const A = arm[side];
        A.a.rotation.set(0, 0, SX[side] * 0.32);
        A.b.rotation.set(0, 0, 0);
        rig.hand(side, 'open');
      }
    });
  }

  // ═══ 复诊：给错了以后更怪的样子 ═══

  // ── 水壶头：头上扣着一只红搪瓷水壶，壶嘴朝他右边，鸣着笛往外喷两道白汽；脸通红 ──
  if (has('kettle')) {
    head.flush(true);
    const g = new THREE.Group();
    g.name = 'tell-kettle';
    const b = k.bin();
    const enamel = k.m('clothWhite', [0xff7060, 0xd8404e, 0x7a2a50], { ...SMALL_O, convex: 0.5, edge: 0.6 });
    const steel = k.m('clothWhite', [0xf0f2f8, 0xaab0c8, 0x5a6080], { ...SMALL_O, convex: 0.6 });
    const top = HC.y + HR[1] * 0.62;
    const prof: [number, number][] = [
      [0.0, 0],
      [0.235, 0],
      [0.25, 0.05],
      [0.22, 0.13],
      [0.14, 0.19],
      [0.06, 0.205],
      [0.0, 0.205],
    ];
    b.add(
      enamel,
      new THREE.LatheGeometry(
        prof.map(([r, y]) => new THREE.Vector2(r, y)),
        28,
      ).translate(0, top, 0),
    );
    b.add(steel, new THREE.TorusGeometry(0.237, 0.01, 5, 28).rotateX(Math.PI / 2).translate(0, top + 0.004, 0));
    b.add(steel, ellipsoid([0.035, 0.022, 0.035], V(0, top + 0.215, 0), 10, 6));
    // 提手：一道弧跨过壶顶
    b.add(ink, new THREE.TorusGeometry(0.13, 0.013, 6, 16, Math.PI).translate(0, top + 0.17, 0));
    // 壶嘴（往他的右边、往上翘）+ 鸣笛帽
    const sa = V(-0.2, top + 0.07, 0.02);
    const sb = V(-0.34, top + 0.2, 0.04);
    b.add(enamel, frustum(sa, sb, 0.045, 0.022, 12));
    b.add(steel, frustum(sb, sb.clone().add(V(-0.03, 0.03, 0)), 0.026, 0.026, 10));
    b.done(g, 'tell-kettle');
    head.group.add(g);
    const tip = sb.clone().add(V(-0.04, 0.04, 0));
    const steam = new THREE.Group();
    head.group.add(steam);
    const tickA = puffs(k, steam, {
      n: 5,
      m: steamM,
      speed: 1.3,
      at: (_i, p) => tip.clone().add(V(-p * 0.3, p * 0.12, 0)),
      size: (p) => 0.02 + p * 0.045,
    });
    const steam2 = new THREE.Group();
    head.group.add(steam2);
    const tickB = puffs(k, steam2, {
      n: 5,
      m: steamM,
      speed: 1.1,
      at: (_i, p) => tip.clone().add(V(-p * 0.1, p * 0.34, 0.01)),
      size: (p) => 0.018 + p * 0.04,
    });
    c.anims.push((t) => {
      tickA(t);
      tickB(t);
      g.position.y = Math.max(0, Math.sin(t * 30)) * 0.004;
    });
  }

  // ── 乌云：头顶一朵深灰的云，往下掉几滴雨 ──
  if (has('cloud')) {
    const g = new THREE.Group();
    g.name = 'tell-cloud';
    const b = k.bin();
    const cm = k.m('clothBlue', [0x8a86a6, 0x5c587a, 0x34304e], { ...SMALL_O, convex: 0.35, edge: 0.5 });
    const y0 = HC.y + HR[1] + 0.17;
    for (const [x, y, r] of [
      [-0.15, 0, 0.085],
      [-0.05, 0.05, 0.11],
      [0.07, 0.04, 0.1],
      [0.17, -0.005, 0.075],
      [0.01, -0.03, 0.09],
    ] as const)
      b.add(cm, ellipsoid([r, r * 0.8, r * 0.8], V(x, y0 + y, 0), 12, 9));
    b.done(g, 'tell-cloud');
    head.group.add(g);
    const drops: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const d = dropMesh(k, 0.011);
      d.rotation.z = Math.PI;
      head.group.add(d);
      drops.push(d);
    }
    c.anims.push((t) => {
      g.position.x = Math.sin(t * 0.9) * 0.02;
      drops.forEach((d, i) => {
        const ph = (t * 1.2 + i * 0.27) % 1;
        d.position.set(-0.12 + i * 0.08, y0 - 0.06 - ph * 0.2, 0.02);
        d.visible = ph < 0.85;
      });
    });
  }

  // ── 戴墨镜的小裁判：从右耳里探出半个身子（藏青西装、白衬衫、黑墨镜），举着手喊 ──
  if (has('refShades')) {
    const g = new THREE.Group();
    g.name = 'tell-ref-shades';
    const navy = k.m('clothBlue', CLOTH.navy, SMALL_O);
    const shirt = k.m('clothWhite', CLOTH.white, SMALL_O);
    const sk = k.m('skinLight', SKIN.light, SKIN_O);
    const b = k.bin();
    b.add(navy, capsule(V(0, 0.0, 0), V(0, 0.04, 0), 0.022, 10));
    b.add(shirt, ellipsoid([0.012, 0.022, 0.008], V(0, 0.036, 0.019), 6, 6));
    b.add(ink, ellipsoid([0.004, 0.012, 0.004], V(0, 0.034, 0.026), 4, 4));
    b.add(sk, ellipsoid([0.02, 0.022, 0.019], V(0, 0.082, 0), 12, 10));
    // 墨镜：两片大黑镜片 + 一道梁 + 高光
    for (const sd of [-1, 1]) {
      b.add(ink, ellipsoid([0.012, 0.009, 0.004], V(sd * 0.011, 0.085, 0.019), 8, 5));
      b.add(white, ellipsoid([0.0035, 0.0022, 0.002], V(sd * 0.011 - 0.004, 0.088, 0.023), 4, 3));
    }
    b.add(ink, rbox(0.044, 0.004, 0.004, V(0, 0.089, 0.018), 0.001));
    // 帽子（裁判的白帽舌）
    b.add(shirt, ellipsoid([0.021, 0.008, 0.021], V(0, 0.101, 0), 10, 6));
    b.add(shirt, rbox(0.03, 0.004, 0.018, V(0, 0.098, 0.022), 0.002));
    b.done(g, 'tell-ref-shades');
    const armG = new THREE.Group();
    armG.position.set(-0.02, 0.048, 0);
    const ab = k.bin();
    ab.add(navy, capsule(V(0, 0, 0), V(-0.01, 0.03, 0.006), 0.007, 6));
    ab.add(sk, ellipsoid([0.008, 0.008, 0.008], V(-0.012, 0.038, 0.007), 6, 4));
    ab.done(armG, 'tell-ref-arm');
    g.add(armG);
    g.scale.setScalar(1.9);
    g.position.set(EAR_R.x - 0.05, EAR_R.y - 0.1, EAR_R.z + 0.05);
    g.rotation.set(0, 0.25, 0.3);
    head.group.add(g);
    // 头往他左边转一点：右耳朝你
    if (!has('listen')) c.poseFns.push(() => rig.headG.rotation.set(0.02, 0.22, 0.04));
    c.anims.push((t) => {
      armG.rotation.z = Math.sin(t * 8) * 0.5;
      g.position.y = EAR_R.y - 0.1 + Math.abs(Math.sin(t * 3)) * 0.01;
    });
  }

  // ── 冻成一坨：右手 + 拍喉包在一块浅蓝的冰里（几块棱角的冰、底下挂冰溜子），拍子结了霜；身子被冰坠得往右歪 ──
  if (has('frozen')) {
    const g = new THREE.Group();
    g.name = 'tell-frozen';
    const ice = k.m('clothBlue', iceRamp, { ...SMALL_O, lightUp: 0.45, convex: 0.75, edge: 0.75, bands: [-0.3, 0.35] });
    const frost = k.m('clothBlue', [0xc4f0ff, 0x7cc4ec, 0x4878b8], { ...SMALL_O, edge: 0.35 });
    const shine = k.flat(0xffffff, 'clothWhite');
    const b = k.bin();
    const holding = c.racket && c.racket.parent === rig.grip.R;
    b.add(ice, rbox(0.19, 0.24, 0.18, V(0, -0.08, 0.0), 0.03).rotateY(0.3));
    b.add(ice, rbox(0.13, 0.15, 0.14, V(0.03, -0.17, 0.05), 0.025).rotateZ(0.3));
    b.add(ice, rbox(0.12, 0.12, 0.12, V(-0.05, 0.0, -0.04), 0.02).rotateX(0.4));
    if (holding) b.add(ice, rbox(0.12, 0.14, 0.34, V(0, -0.065, 0.17), 0.025).rotateZ(0.15));
    // 冰面上的几道白高光（看得出是冰、不是白布）
    for (const [x, y, z] of [
      [-0.06, -0.02, 0.09],
      [0.05, -0.12, 0.1],
      [-0.02, -0.2, 0.11],
    ] as const)
      b.add(shine, capsule(V(x, y, z), V(x + 0.03, y + 0.04, z), 0.005, 4));
    for (const [x, z, h] of [
      [-0.05, -0.03, 0.07],
      [0.03, 0.04, 0.09],
      [0.0, 0.1, 0.06],
      [0.06, -0.06, 0.05],
    ] as const)
      b.add(ice, frustum(V(x, -0.2, z), V(x, -0.2 - h, z), 0.016, 0.002, 6));
    b.add(frost, ellipsoid([0.02, 0.006, 0.02], V(-0.03, 0.02, 0.06), 6, 4));
    b.add(frost, ellipsoid([0.016, 0.005, 0.016], V(0.04, 0.0, -0.05), 6, 4));
    b.done(g, 'tell-frozen');
    arm.R.c.add(g);
    if (c.racket)
      c.racket.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && (m.name === 'frame' || m.name === 'strings' || m.name === 'bed')) m.material = frost;
      });
    c.poseFns.push(() => {
      rig.body.rotation.z = 0.07;
      spine.rotation.z = 0.05;
      rig.headG.rotation.set(0.18, -0.25, 0.08);
      // 冻住的手挪到肚子前面（靠边会被全身像左边的 ‹ 按钮挡住）
      rig.reach('R', c.sp(-0.12, 0.04, 0.3), V(-1, -0.6, -0.2));
    });
  }

  // ── 飘起来：整个人离地 0.3 米，慢慢左右转；脚尖朝下、两手张开乱抓；地上一块影子 ──
  const shadow = (scaleAt: () => number) => {
    const sh = new THREE.Mesh(
      slab(ovalShape(0.5, 0.18), 0.002).rotateX(-Math.PI / 2),
      k.m('hair', [0x3a3656, 0x2e2a48, 0x22203a], { ...FLAT_O }),
    );
    sh.name = 'tell-float-shadow';
    sh.position.set(0, 0.03, 0.06);
    root.add(sh);
    k.ctx.mats.prepare(sh);
    c.anims.push(() => sh.scale.setScalar(scaleAt()));
  };
  if (has('float') && !has('propeller')) {
    c.poseFns.push((t) => {
      rig.body.position.y = 0.3 + Math.sin(t * 1.6) * 0.03;
      rig.body.rotation.y = Math.sin(t * 0.55) * 0.6;
      for (const side of ['R', 'L'] as Side[]) {
        const s = SX[side];
        leg[side].c.rotation.x = 0.7;
        leg[side].b.rotation.x = 0.2 + Math.sin(t * 2 + s) * 0.1;
        if (side === 'R' && c.racket && c.racket.parent === rig.grip.R) continue;
        rig.reach(side, c.sp(s * 0.5, 0.25 + Math.sin(t * 3 + s) * 0.06, 0.08), V(s, -0.4, -0.4));
        rig.hand(side, 'open');
      }
    });
    shadow(() => 0.62);
    // 脚底下三道往下飘的小波浪（"浮着"，不是在跳）
    const wv = new THREE.Group();
    wv.name = 'tell-float-waves';
    const wb = k.bin();
    for (const x of [-0.12, 0, 0.12]) {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 8; i++) pts.push([x + Math.sin((i / 8) * Math.PI * 2) * 0.016, -(i / 8) * 0.12]);
      for (let i = 1; i < pts.length; i++)
        wb.add(white, slab(barShape(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 0.01), 0.003));
    }
    wb.done(wv, 'tell-float-waves');
    root.add(wv);
    c.anims.push((t) => {
      wv.position.set(0, 0.24 + rig.body.position.y - 0.3 + ((t * 0.8) % 1) * -0.03, 0.15);
      c.billboard(wv);
    });
  }

  // ── 螺旋桨：右胳膊伸直绕着肩飞快地转（一圈白色的虚影 + 几道转的弧），把他带离了地面、身子往右歪 ──
  if (has('propeller')) {
    if (c.racket) c.racket.visible = false;
    const disc = new THREE.Group();
    disc.name = 'tell-propeller';
    const db = k.bin();
    const blur = k.m('clothWhite', [0xf4f2fa, 0xd8d4e8, 0xa09cc0], { ...FLAT_O });
    db.add(blur, slab(arcShape(0.46, 0.018, 0, Math.PI * 2), 0.003));
    for (const a of [0, Math.PI * 0.66, Math.PI * 1.33]) db.add(blur, slab(arcShape(0.36, 0.05, a, a + 0.9), 0.003));
    db.done(disc, 'tell-propeller');
    root.add(disc);
    const R = 0.46;
    c.poseFns.push((t) => {
      rig.body.position.set(0.1, 0.26 + Math.sin(t * 9) * 0.012, 0);
      rig.body.rotation.z = 0.12;
      const sh = rig.toFig(arm.R.a);
      const a = t * 24;
      rig.reach('R', sh.clone().add(V(Math.cos(a) * R, Math.sin(a) * R, 0.06)), V(0, 0, -1));
      rig.hand('R', 'open');
      rig.reach('L', c.sp(0.42, -0.05, 0.1), V(1, -0.3, -0.3));
      rig.hand('L', 'open');
      for (const side of ['R', 'L'] as Side[]) {
        leg[side].c.rotation.x = 0.6;
        leg[side].b.rotation.x = 0.35;
      }
      rig.headG.rotation.set(0.1, 0.2, 0.15);
    });
    c.anims.push((t) => {
      const sh = rig.toFig(arm.R.a);
      disc.position.set(sh.x, sh.y, sh.z + 0.08);
      disc.rotation.set(0, 0, -t * 6);
    });
    shadow(() => 0.6);
  }

  // ── 打喷嚏、一地黄绒毛：脚边十几团黄绿的绒毛；每两秒一个大喷嚏（头往前一点，鼻子前面喷出一把绒毛） ──
  if (has('fluffFloor')) {
    const fz = k.m('clothWhite', fuzzRamp, { ...SMALL_O, edge: 0.3, convex: 0.25 });
    const fb = k.bin();
    const rng = k.ctx.rng('portrait:fluff');
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rng() * 0.3;
      const r = 0.2 + rng() * 0.36;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.7 + 0.12;
      const s = 0.03 + rng() * 0.025;
      fb.add(fz, ellipsoid([s, s * 0.6, s], V(x, s * 0.5, z), 8, 6));
      for (let j = 0; j < 5; j++) {
        const b = (j / 5) * Math.PI * 2 + rng();
        fb.add(
          fz,
          capsule(
            V(x, s * 0.6, z),
            V(x + Math.cos(b) * s * 1.5, s * (0.6 + rng() * 1.2), z + Math.sin(b) * s * 1.5),
            s * 0.22,
            4,
          ),
        );
      }
    }
    fb.done(root, 'tell-fluff-floor');
    const spray: THREE.Mesh[] = [];
    const sg = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(sg, i < 3 ? steamM : fz);
      m.name = 'tell-sneeze';
      root.add(m);
      spray.push(m);
    }
    k.ctx.mats.prepare(root);
    const dirs = spray.map((_m, i) => V(Math.sin(i * 2.4) * 0.5, -0.2 + Math.cos(i * 1.7) * 0.4, 1).normalize());
    const PER = 2.2;
    c.poseFns.push((t) => {
      const ph = (t % PER) / PER;
      const kick =
        ph < 0.08 ? -0.25 * (ph / 0.08) : ph < 0.2 ? -0.25 + 0.6 * ((ph - 0.08) / 0.12) : 0.35 * (1 - (ph - 0.2) / 0.8);
      rig.headG.rotation.x += kick;
      spine.rotation.x += kick * 0.3;
    });
    c.anims.push((t) => {
      const ph = (t % PER) / PER;
      const nose = rig.toFig(head.group, NOSE);
      spray.forEach((m, i) => {
        const q = (ph - 0.12) / 0.5;
        m.visible = q > 0 && q < 1;
        if (!m.visible) return;
        const d = 0.05 + q * (0.25 + (i % 3) * 0.08);
        m.position.copy(nose).addScaledVector(dirs[i], d);
        m.position.y -= q * q * 0.15;
        const r = i < 3 ? 0.02 + q * 0.04 : 0.012;
        m.scale.setScalar(r);
      });
    });
  }
}
