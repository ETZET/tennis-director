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
import { dropMesh, markGeo, sweatMat } from './gear';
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
  polyShape,
  rbox,
  SKIN_O,
  SMALL_O,
  slab,
  tintRamp,
  V,
} from './kit';

/**
 * 又犯了的人身上"用坏了的东西"（ART-3，2026-12-01）：键 = 纯层 CureDef.worn（wornOf(cure)，docs/lab/2026-12-01-clinic-demo/sim.md 第 2 节），
 * 线索名 = `worn-<键>`。不是病的样子，是上回给的那一样用坏了：给对了的时候**不缩**（网格名 worn-*，不是 tell-*：stages.ts 的反应只缩 tell-*），
 * 病消下去了，用坏的东西还在他身上（一眼看得出"上回那样撑不住"）。
 */
export const WORN_CLUES = [
  'worn-icecover-puddle',
  'worn-icepack-soft',
  'worn-lemon-cup',
  'worn-plugs-wet',
  'worn-quiet-tag',
  'worn-cookie-crumbs',
  'worn-cookie-bag',
  'worn-shades-cracked',
  'worn-cover-flat',
  'worn-top-stuck',
  'worn-pat-handprint',
  'worn-mask-fuzzed',
  'worn-banana-peel',
  'worn-foil-peel',
  'worn-grip-peel',
  'worn-lesson-note',
  'worn-phone-cheek',
  'worn-bandage-loose',
] as const;
export type WornClue = (typeof WORN_CLUES)[number];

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
  ...WORN_CLUES,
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

  // ── 给对了以后消下去（ART-3 第 8 条）：stages.ts 的反应把所有 tell-* 缩到 0.45、把人像的钟放慢到 0.35。
  //    光缩网格管不到"姿势"（歪头听、瘫着、飘着、甩手、画圈的半径……）和每帧自己设 scale 的东西（手抖记号、喷嚏、影子）：
  //    挂一个空的 tell-ease 组，它跟着一起缩，姿势和这些东西的幅度乘上它（1 → 0.45）。没反应的时候一直是 1 ──
  const easeG = new THREE.Group();
  easeG.name = 'tell-ease';
  root.add(easeG);
  const ease = () => easeG.scale.x;

  // ── 冒烟：头顶一团团灰白的烟往上冒、越冒越大 ──
  if (has('smoke')) {
    const g = new THREE.Group();
    g.name = 'tell-smoke';
    head.group.add(g);
    const top = HC.y + HR[1];
    // 组的原点放在头顶（缩的时候烟往头顶收、变小，不是沉进头里）
    g.position.y = top;
    const tick = puffs(k, g, {
      n: 7,
      m: smokeM,
      speed: 0.38,
      at: (i, p) => V(Math.sin(i * 2.3 + p * 4) * (0.03 + p * 0.08), -0.02 + p * 0.36, Math.cos(i * 1.7) * 0.03),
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
    const hotMeshes: THREE.Mesh[] = [];
    arm.R.c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material === skin) {
        m.material = hot;
        hotMeshes.push(m);
      }
    });
    // 给对了（ease 缩下去过半）：手的颜色退回皮肤（光芒、热气照旧跟着 tell-* 缩）
    c.anims.push(() => {
      const mat = ease() < 0.75 ? skin : hot;
      for (const m of hotMeshes) m.material = mat;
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
    // 组的原点放在右耳（缩的时候小人往耳朵里退，不是沉进头里）
    g.position.copy(EAR_R);
    const shirts = [CLOTH.red, CLOTH.blue, CLOTH.yellow];
    const tones = ['light', 'brown', 'tan'] as const;
    const folks = shirts.map((sh, i) => {
      const f = tinyPerson(k, g, {
        h: [0.034, 0.029, 0.024][i],
        shirt: k.m('clothWhite', sh, SMALL_O),
        skin: k.m('skinLight', SKIN[tones[i]], SKIN_O),
        dark: k.m('clothBlue', CLOTH.navy, SMALL_O),
      });
      f.body.position.set(-0.012 - i * 0.021, -0.05 + i * 0.004, 0.05 - i * 0.012);
      f.body.rotation.y = [-0.5, 0.1, 0.6][i];
      return f;
    });
    // 两道小声波（往外，一胀一缩）
    const w = new THREE.Group();
    const wb = k.bin();
    for (const r of [0.03, 0.05]) wb.add(white, slab(arcShape(r, 0.007, Math.PI * 0.78, Math.PI * 1.22), 0.004));
    wb.done(w, 'tell-chat-waves');
    w.position.set(-0.07, 0.02, 0.03);
    g.add(w);
    // 头往他左边转一点：右耳朝你（"听"的姿势自己转）
    if (!has('listen')) c.poseFns.push(() => rig.headG.rotation.set(0.02, 0.22, 0.04));
    c.anims.push((t) => {
      folks.forEach((f, i) => {
        const ph = t * 9 + i * 2.1;
        f.body.position.y = -0.05 + i * 0.004 + Math.max(0, Math.sin(ph)) * 0.006;
        f.arms[0].rotation.z = -0.4 - Math.max(0, Math.sin(ph)) * 1.6;
        f.arms[1].rotation.z = 0.4 + Math.max(0, Math.sin(ph + 1.6)) * 1.6;
      });
      w.scale.setScalar(0.9 + ((t * 2) % 1) * 0.3);
    });
  }

  // ── 第二对共用：歪着头、左手拢在左耳后面听（右耳转过来朝你） ──
  if (has('listen')) {
    c.poseFns.push((t) => {
      const a = ease();
      rig.headG.rotation.set(0.04 * a, 0.32 * a, (-0.14 + Math.sin(t * 1.3) * 0.02) * a);
      // 拢在耳后的那只手：消下去的时候往下放（从静止的位置往耳朵那儿走 a 那么多）
      const rest = rig.toFig(arm.L.c);
      const ear = rig.toFig(head.group, V(-EAR_R.x + 0.06, EAR_R.y - 0.1, 0.0));
      rig.reach('L', rest.lerp(ear, a), V(1, -0.6, -0.3));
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
      // 全身像上是平常的眼睛（和小裁判那位一样）；推近脸才看见格子。给对了（ease 缩下去）= 眼睛回到平常
      const on = near.on() && ease() > 0.95;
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
    // 不叫 tell-*：它的大小每帧自己设（× ease），不让反应再缩一遍（谁后设谁赢，会一跳一跳）
    mk.name = 'stuck-shake';
    root.add(mk);
    c.poseFns.push((t) => {
      const fl = Math.sin(t * 13) * ease();
      // 给对了：举在胸前的那只手往下放一些（从静止的位置往胸前走 ease 那么多）
      const rest = rig.toFig(arm.R.c);
      rig.reach('R', rest.lerp(c.sp(-0.22, 0.24 + fl * 0.035, 0.3), ease()), V(-1, -0.7, -0.1));
      c.orient('R', V(0.05 + fl * 0.15, 1, 0.1), V(0, 0, -1));
      rig.hand('R', 'open');
      rig.headG.rotation.set(0.12, -0.18, 0.06);
    });
    c.anims.push((t) => {
      const p = rig.toFig(arm.R.c, V(0, -0.06, 0));
      mk.position.set(p.x - 0.02, p.y + 0.02, p.z + 0.08);
      c.billboard(mk);
      mk.scale.setScalar((1.3 + Math.sin(t * 26) * 0.1) * ease());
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
      const e = ease();
      drip.scale.set(st * e, st * (ph < 0.35 ? 1.6 : 1) * e, st * e);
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
      // 半径跟着白弧一起缩（白弧是 tell-circle，缩到 0.45）
      const r = 0.17 * ease();
      const at = center.clone().add(V(Math.cos(a) * r, Math.sin(a) * r, 0));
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
      // 全身像上是平常的眼睛（和肘里卡了球那位一样）；推近脸才看见在转。给对了 = 眼睛回到平常
      const on = near.on() && ease() > 0.95;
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
      // 给对了：腰直回来一些、头抬起来一些（幅度 × ease）
      const e = ease();
      rig.body.position.y = -0.07 * e;
      spine.rotation.x = 0.16 * e;
      rig.neck.rotation.x = 0.05 * e;
      rig.headG.rotation.set(0.12 * e, 0.05 * e, 0.14 * e);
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
    b.done(g, 'kettle-body');
    // 缩的时候往头顶收（原点放在壶底那一圈，不沉进头里）：外面套一层 tell-kettle
    const kp = new THREE.Group();
    kp.name = 'tell-kettle';
    kp.position.y = top;
    g.position.y = -top;
    kp.add(g);
    head.group.add(kp);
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
      g.position.y = -top + Math.max(0, Math.sin(t * 30)) * 0.004;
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
    b.done(g, 'cloud-body');
    // 缩的时候往云中心收（不沉进头里）
    const cp = new THREE.Group();
    cp.name = 'tell-cloud';
    cp.position.y = y0;
    g.position.y = -y0;
    cp.add(g);
    head.group.add(cp);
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
    sh.name = 'float-shadow';
    sh.position.set(0, 0.03, 0.06);
    root.add(sh);
    k.ctx.mats.prepare(sh);
    c.anims.push(() => sh.scale.setScalar(scaleAt()));
  };
  if (has('float') && !has('propeller')) {
    c.poseFns.push((t) => {
      // 给对了：往下落一些（离地的高度 × ease）
      const e = ease();
      rig.body.position.y = (0.3 + Math.sin(t * 1.6) * 0.03) * e;
      rig.body.rotation.y = Math.sin(t * 0.55) * 0.6 * e;
      for (const side of ['R', 'L'] as Side[]) {
        const s = SX[side];
        leg[side].c.rotation.x = 0.7;
        leg[side].b.rotation.x = 0.2 + Math.sin(t * 2 + s) * 0.1;
        if (side === 'R' && c.racket && c.racket.parent === rig.grip.R) continue;
        rig.reach(side, c.sp(s * 0.5, 0.25 + Math.sin(t * 3 + s) * 0.06, 0.08), V(s, -0.4, -0.4));
        rig.hand(side, 'open');
      }
    });
    shadow(() => 0.62 + (1 - ease()) * 0.5);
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
      const e = ease();
      rig.body.position.set(0.1 * e, (0.26 + Math.sin(t * 9) * 0.012) * e, 0);
      rig.body.rotation.z = 0.12 * e;
      const sh = rig.toFig(arm.R.a);
      const a = t * 24;
      // 转的半径跟着那圈虚影一起缩
      rig.reach('R', sh.clone().add(V(Math.cos(a) * R * e, Math.sin(a) * R * e, 0.06)), V(0, 0, -1));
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
    shadow(() => 0.6 + (1 - ease()) * 0.5);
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
      m.name = 'sneeze';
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
      rig.headG.rotation.x += kick * ease();
      spine.rotation.x += kick * 0.3 * ease();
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
        m.scale.setScalar(r * ease());
      });
    });
  }

  // 又犯了的人身上用坏的东西（ART-3）
  clinicWorn(c, ink);
}

// ═══ 又犯了的人身上"用坏了的东西"（ART-3）：WORN_CLUES，键见 sim.md 第 2 节 ═══════════════════════════════════════════
// 全身像的距离上就要读得出（一屏 ≈ 1.6 米人高）：每样 10–25 厘米、和白衬衫 / 皮肤拉开明暗；亮面暖、暗档冷。
// 网格都叫 worn-*（不是 tell-*）：给对了的反应只缩病的样子，用坏的东西留着。
//   icecover-puddle 脚边一滩浅蓝的水 + 泡在水里化塌了的冰镇拍套，右手湿着往下滴
//   icepack-soft    左肩上搭着一只化软了、两头往下耷拉的蓝冰袋（滴水）
//   lemon-cup       左手捏着喝空的柠檬水塑料杯：杯口卡一片干柠檬，吸管咬扁折了
//   plugs-wet       右耳下挂着一对湿了的橙色耳塞（一根绳），一颗还在滴水
//   quiet-tag       脖子上挂着的安静室挂牌（藏青、白色的"嘘"：一张脸 + 竖在嘴上的手指），歪着、一角折了
//   cookie-crumbs   左手半块网球纹饼干（缺一个大口），衬衫前襟、脚边一地饼干渣
//   cookie-bag      左手倒提着一只空的牛皮纸饼干袋（口开着、揉皱了），往下掉两粒渣
//   shades-cracked  脸上一副不回放墨镜（白框黑片），右边那片裂了（白色裂纹、缺一角），歪着
//   cover-flat      左手拎着一只瘪了的拍套（拍子形状的布袋，空的、软塌塌往下垂，一道拉链）
//   top-stuck       右裤兜里倒插着一只陀螺（尖朝上、歪着，红黄条纹），转不动
//   pat-handprint   胸口一只倒着的淡粉色手印（手指朝下）
//   mask-fuzzed     脸上一只防绒口罩，绒毛钻透了：上面长满黄绿色的小绒球
//   banana-peel     左裤兜口上挂着一张香蕉皮（三瓣往下垂、带褐斑；那道闪电灰掉了）
//   foil-peel       左手一团揉皱的锡纸，里面露出一截香蕉皮
//   grip-peel       拍柄上的新手胶翘起来、松开一长条往下打卷（没拿拍子 = 右手里攥着一截打卷的手胶）
//   lesson-note     领口塞着一张揉皱的动作纸条（白纸、蓝笔画的火柴人挥拍 + 箭头）
//   phone-cheek     右脸上压出一个手机印（圆角长方形的红印 + 一个摄像头小圈）
//   bandage-loose   头上一圈松了的绷带（滑到一边），一长截绷带头垂到肩上，一枚别针
function clinicWorn(c: OddCtx, ink: Mat): void {
  const { k, rig, head, has } = c;
  const { arm, spine, root } = rig;
  const white = k.flat(0xfffaf2, 'clothWhite');
  const W = (key: string) => has(`worn-${key}` as Clue);
  if (!WORN_CLUES.some((w) => has(w))) return;
  const zFront = 0.186 * c.zs;
  /** 胸前一点（脊坐标，x 按胖瘦放宽）：贴着衣服、朝外 */
  // 全身像的距离上读得出：手里、兜里的东西放大一倍左右（一屏 ≈ 340 像素 / 米，10 厘米的东西才 30 像素）
  const onChest = (x: number, y: number, name: string, lift = 0.008, sc = 1) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x * c.stout, y, zFront + lift);
    g.rotation.y = (x * 1.4) / c.stout;
    g.scale.setScalar(sc);
    spine.add(g);
    return g;
  };
  /** 左手里拿着（手握成"握着东西"；东西挂在手组 −y 指尖那头、往前一点） */
  const inLeft = (name: string, sc = 1.8) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(0, -0.07 * HAND, 0.035);
    g.scale.setScalar(sc);
    arm.L.c.add(g);
    c.poseFns.push(() => rig.hand('L', 'grip'));
    return g;
  };
  /** 裤兜口（臀组坐标）：东西从兜口往外 */
  const atPocket = (side: Side, name: string, sc = 1.9) => {
    const p = rig.pockets[side];
    const o = new THREE.Group();
    o.position.copy(p.at).addScaledVector(p.n, 0.01);
    o.quaternion.setFromUnitVectors(V(0, 0, 1), p.n);
    rig.hips.add(o);
    // 里面一层：东西自己的转、晃都在这一层（外面那层贴着兜口的朝向）
    const g = new THREE.Group();
    g.name = name;
    g.scale.setScalar(sc);
    o.add(g);
    return g;
  };
  const water = sweatMat(k);
  const drips = (from: () => THREE.Vector3, n: number, r: number, speed: number, fall: number) => {
    const ds: THREE.Mesh[] = [];
    for (let i = 0; i < n; i++) {
      const d = dropMesh(k, r, water);
      d.name = 'worn-drip';
      d.rotation.z = Math.PI;
      root.add(d);
      ds.push(d);
    }
    c.anims.push((t) => {
      const p = from();
      ds.forEach((d, i) => {
        const ph = (t * speed + i / n) % 1;
        d.position.set(p.x + (i - (n - 1) / 2) * 0.02, p.y - ph * ph * fall, p.z + 0.01);
        d.visible = ph < 0.9;
      });
    });
  };

  // ── 冰镇拍套化成一滩水 ──
  if (W('icecover-puddle')) {
    const g = new THREE.Group();
    g.name = 'worn-icecover-puddle';
    const pud = k.m('clothBlue', [0xb8ecff, 0x7cc4ee, 0x4a7ab8], { ...FLAT_O, lightUp: 1 });
    const shine = k.flat(0xf4fcff, 'clothWhite');
    const sock = k.m('clothBlue', [0x7ad0f4, 0x4a96d0, 0x2e5a9a], { ...SMALL_O, convex: 0.3, edge: 0.5 });
    const cuff = k.m('clothWhite', [0xf0fbff, 0xb8d8ec, 0x6a84b0], SMALL_O);
    const b = k.bin();
    // 一滩水：几个扁椭圆拼起来（不圆、边上有小水洼）
    for (const [x, z, w, d] of [
      [0, 0, 0.56, 0.36],
      [0.24, 0.08, 0.22, 0.16],
      [-0.27, -0.03, 0.2, 0.14],
      [0.08, 0.17, 0.18, 0.12],
    ] as const)
      b.add(pud, slab(ovalShape(w, d, x, -z), 0.004).rotateX(-Math.PI / 2));
    b.add(
      shine,
      slab(ovalShape(0.08, 0.018, -0.06, 0.03), 0.004)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.002, 0),
    );
    b.add(
      shine,
      slab(ovalShape(0.04, 0.012, 0.12, 0.0), 0.004)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.002, 0),
    );
    // 泡在水里塌了的拍套：拍头那一截扁扁的一摊 + 白色的袋口
    b.add(sock, ellipsoid([0.15, 0.04, 0.1], V(0.03, 0.035, 0.03), 14, 8));
    b.add(sock, ellipsoid([0.09, 0.032, 0.06], V(-0.11, 0.03, 0.06), 10, 6));
    b.add(cuff, ellipsoid([0.045, 0.035, 0.065], V(-0.19, 0.035, 0.07), 8, 6));
    // 化剩的两块小冰（棱角、发亮）
    const iceM = k.m('clothBlue', iceRamp, { ...SMALL_O, lightUp: 0.6, convex: 0.5, edge: 0.7 });
    b.add(iceM, rbox(0.045, 0.035, 0.045, V(0.17, 0.02, -0.02), 0.008).rotateY(0.5));
    b.add(iceM, rbox(0.035, 0.03, 0.035, V(0.11, 0.018, 0.1), 0.007).rotateY(-0.3));
    b.done(g, 'worn-icecover-puddle');
    g.position.set(-0.2, 0.006, 0.2);
    root.add(g);
    // 右手湿着：手背一块水亮 + 往下滴
    const hw = k.bin();
    hw.add(water, ellipsoid([0.035, 0.045, 0.014], V(0, -0.05 * HAND, 0.03), 8, 6));
    hw.add(shine, ellipsoid([0.008, 0.014, 0.004], V(-0.008, -0.04 * HAND, 0.044), 5, 4));
    hw.done(arm.R.c, 'worn-wet-hand');
    drips(() => rig.toFig(arm.R.c, V(0, -0.1 * HAND, 0.02)), 3, 0.016, 0.9, 0.55);
    // 拿着拍子的：拍头上还套着化了一半的拍套（软塌塌往下坠、半透的蓝），水滴进脚边那一滩
    const rk = c.racket;
    if (rk) {
      const hy = (rk.userData.head as THREE.Vector3 | undefined)?.y ?? 0.47;
      const sb = k.bin();
      sb.add(sock, ellipsoid([0.15, 0.13, 0.045], V(0, hy + 0.1, 0), 14, 10));
      sb.add(sock, ellipsoid([0.09, 0.07, 0.04], V(0.02, hy + 0.21, 0.01), 10, 8));
      sb.add(
        cuff,
        new THREE.TorusGeometry(0.12, 0.016, 6, 18)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 0.4)
          .translate(0, hy + 0.0, 0),
      );
      sb.add(shine, ellipsoid([0.02, 0.04, 0.006], V(-0.06, hy + 0.12, 0.046), 5, 4));
      sb.done(rk, 'worn-icecover-sock');
      drips(() => rig.toFig(rk, V(0, hy + 0.25, 0)), 2, 0.018, 1.1, 0.35);
      // 那一滩跟着拍头（落在拍头正下方）
      c.anims.push(() => {
        const p = rig.toFig(rk, V(0, hy + 0.2, 0));
        g.position.set(p.x + 0.04, 0.006, p.z + 0.04);
      });
    }
  }

  // ── 化软了的冰袋：左肩上搭着，软塌塌两头往下耷拉（白封边、白雪花，滴水） ──
  if (W('icepack-soft')) {
    const g = new THREE.Group();
    const gel = k.m('clothBlue', [0x8adcff, 0x4aa2e0, 0x2c5ca8], { ...SMALL_O, convex: 0.35, edge: 0.5, lightUp: 0.7 });
    const seam = k.flat(0xf4fbff, 'clothWhite');
    const b = k.bin();
    // 前面垂下来的那半截（朝镜头，最显眼）：一块圆角方袋，底下鼓（水都流到底了），上半截搭过肩
    b.add(gel, rbox(0.15, 0.12, 0.035, V(0, -0.07, 0.17), 0.03));
    b.add(gel, ellipsoid([0.085, 0.05, 0.03], V(0, -0.13, 0.175), 12, 8));
    b.add(gel, rbox(0.13, 0.04, 0.12, V(0, 0.02, 0.08), 0.02).rotateX(0.5));
    b.add(gel, rbox(0.12, 0.1, 0.03, V(0, -0.04, -0.03), 0.025));
    // 白封边（一圈）+ 白雪花
    for (const [x0, y0, x1, y1] of [
      [-0.07, -0.01, 0.07, -0.01],
      [-0.075, -0.01, -0.08, -0.15],
      [0.075, -0.01, 0.08, -0.15],
    ] as const)
      b.add(seam, slab(barShape(x0, y0, x1, y1, 0.008), 0.004).translate(0, 0, 0.19));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      b.add(
        seam,
        slab(
          barShape(-Math.cos(a) * 0.03, -Math.sin(a) * 0.03, Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.008),
          0.004,
        ).translate(0, -0.075, 0.192),
      );
    }
    b.done(g, 'worn-icepack-soft');
    g.position.set(DIM.shX * c.stout - 0.04, DIM.shY + 0.05, 0);
    g.rotation.z = -0.15;
    spine.add(g);
    drips(() => rig.toFig(g, V(0, -0.17, 0.18)), 2, 0.013, 0.8, 0.5);
  }

  // ── 喝空的柠檬水杯：左手举在胸前（第 2 轮盲测：拿在腰边读成"手腕上缠着东西"）——高高的透明杯、杯沿卡一片柠檬轮、
  //    一根折了的条纹吸管，杯底剩一点黄 ──
  if (W('lemon-cup')) {
    const g = new THREE.Group();
    g.name = 'worn-lemon-cup';
    const glass = k.m('clothBlue', [0xb4e4ff, 0x78b4e4, 0x4a6aa8], {
      ...SMALL_O,
      lightUp: 0.8,
      edge: 0.8,
      convex: 0.3,
    });
    const rim = k.flat(0xffffff, 'clothWhite');
    const juice = k.m('clothWhite', [0xfff07a, 0xe8c030, 0x8a6a3a], { ...SMALL_O, convex: 0.3 });
    const lemon = k.m('clothWhite', [0xfff07a, 0xf0c838, 0x8a6a3a], { ...SMALL_O, edge: 0.6, convex: 0 });
    const pith = k.flat(0xfffbe0, 'clothWhite');
    const red = k.m('clothRed', [0xff5a5a, 0xd83a4c, 0x7a2a50], SMALL_O);
    const b = k.bin();
    // 杯：上宽下窄（杯口 y 0.2），透明的浅蓝；杯口一圈白；杯底一层黄
    b.add(glass, frustum(V(0, 0.2, 0), V(0, 0, 0), 0.062, 0.046, 18));
    b.add(rim, new THREE.TorusGeometry(0.062, 0.006, 5, 18).rotateX(Math.PI / 2).translate(0, 0.2, 0));
    b.add(juice, frustum(V(0, 0.035, 0), V(0, 0.002, 0), 0.049, 0.046, 16));
    // 两道竖的高光（看得出是玻璃杯）
    b.add(rim, rbox(0.008, 0.13, 0.004, V(-0.03, 0.1, 0.052), 0.003));
    // 柠檬轮：卡在杯沿右上，正对镜头（黄圈 + 白瓤 + 几道放射的分瓣）
    const lx = 0.06;
    const ly = 0.205;
    b.add(lemon, slab(ovalShape(0.09, 0.09), 0.01).translate(lx, ly, 0.07));
    b.add(pith, slab(arcShape(0.033, 0.007, 0, Math.PI * 2), 0.004).translate(lx, ly, 0.077));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.add(
        pith,
        slab(barShape(lx, ly, lx + Math.cos(a) * 0.033, ly + Math.sin(a) * 0.033, 0.005), 0.004).translate(0, 0, 0.078),
      );
    }
    // 吸管：从杯里伸出来、往外折下去（红白相间：几截红）
    const sp = [V(-0.02, 0.05, 0), V(-0.035, 0.29, 0.0), V(0.02, 0.33, 0.02)];
    for (let i = 0; i < 2; i++) {
      const [a0, a1] = [sp[i], sp[i + 1]];
      const n = 4;
      for (let j = 0; j < n; j++) {
        const u0 = j / n;
        const u1 = (j + 1) / n;
        b.add(j % 2 ? rim : red, capsule(a0.clone().lerp(a1, u0), a0.clone().lerp(a1, u1), 0.009, 6));
      }
    }
    b.done(g, 'worn-lemon-cup');
    root.add(g);
    // 左手举到胸前、握着杯身
    c.poseFns.push(() => {
      rig.reach('L', c.sp(0.36, 0.14, 0.22), V(1, -0.6, -0.2));
      c.orient('L', V(-0.3, -1, 0.1), V(0.2, 0, 1));
      rig.hand('L', 'grip');
    });
    c.anims.push(() => {
      const h = rig.toFig(arm.L.c, V(0, -0.05 * HAND, 0.02));
      g.position.set(h.x + 0.03, h.y - 0.09, h.z + 0.05);
    });
  }

  // ── 湿了的耳塞：右耳下挂着一对（一根绳），湿得发暗、亮晶晶，一直往下滴；肩上湿了一块 ──
  if (W('plugs-wet')) {
    const g = new THREE.Group();
    g.name = 'worn-plugs-wet';
    // 湿了：比干的暗一档、发蓝，表面一点白亮
    const wet = k.m('clothWhite', [0xe8805a, 0xb04a4e, 0x5a2a5a], {
      ...SMALL_O,
      convex: 0.45,
      lightUp: 0.6,
      edge: 0.65,
    });
    const cord = k.m('clothBlue', CLOTH.sky, SMALL_O);
    const shine = k.flat(0xffffff, 'clothWhite');
    const b = k.bin();
    b.add(wet, capsule(V(0, 0, 0), V(-0.035, -0.01, 0.01), 0.02, 8));
    b.add(shine, ellipsoid([0.006, 0.004, 0.003], V(-0.02, 0.012, 0.02), 4, 3));
    const pts = [V(-0.02, -0.015, 0.01), V(-0.03, -0.07, 0.03), V(-0.01, -0.13, 0.05), V(0.01, -0.16, 0.06)];
    b.add(cord, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0045, 5, false));
    // 绳上挂着的两颗水珠
    b.add(water, ellipsoid([0.006, 0.008, 0.006], V(-0.03, -0.06, 0.03), 5, 4));
    b.add(water, ellipsoid([0.005, 0.007, 0.005], V(-0.015, -0.11, 0.045), 5, 4));
    b.done(g, 'worn-plugs-wet');
    const hang = new THREE.Group();
    const hb = k.bin();
    hb.add(wet, capsule(V(0, 0, 0), V(0, -0.045, 0), 0.02, 8));
    hb.add(shine, ellipsoid([0.006, 0.014, 0.004], V(-0.008, -0.015, 0.019), 4, 4));
    hb.add(water, ellipsoid([0.009, 0.012, 0.008], V(0, -0.066, 0.004), 6, 5));
    hb.done(hang, 'worn-plug-hang');
    hang.position.set(0.01, -0.16, 0.06);
    g.add(hang);
    g.position.set(EAR_R.x + 0.005, EAR_R.y - 0.02, EAR_R.z + 0.03);
    g.scale.setScalar(1.7);
    head.group.add(g);
    c.anims.push((t) => {
      hang.rotation.z = Math.sin(t * 2.2) * 0.25;
    });
    drips(() => rig.toFig(hang, V(0, -0.07, 0.01)), 3, 0.013, 0.8, 0.45);
    // 肩上被滴湿的一块（衬衫暗一档、发蓝的一摊）
    const wb = k.bin();
    wb.add(
      k.m('clothBlue', [0xa8c8e8, 0x7c9cc8, 0x4a5a98], { ...FLAT_O, lightUp: 1 }),
      slab(ovalShape(0.09, 0.06), 0.003),
    );
    const patch = onChest(-0.15, 0.31, 'worn-plugs-damp', 0.006);
    wb.done(patch, 'worn-plugs-damp');
  }

  // ── 安静室的"嘘"门挂牌：脖子上挂着、歪了（第 2 轮盲测：小牌子上的图读成 i / ?）——
  //    门把手挂牌的样子（上头一个圆孔），一张大圆脸：闭着的两道眼、一根竖在嘴上的手指（"嘘"），旁边两个 z ──
  if (W('quiet-tag')) {
    const g = onChest(0.0, 0.2, 'worn-quiet-tag', 0.02, 1.35);
    const card = k.m('clothBlue', [0x5a6ab8, 0x3c4a8e, 0x22285a], { ...SMALL_O, convex: 0, edge: 0.6, lightUp: 0.8 });
    const faceM = k.flat(0xfff0d0, 'clothWhite');
    const skinM = k.m('skinLight', SKIN.light, { ...SKIN_O, convex: 0 });
    const inkM = k.flat(0x22285a);
    const zM = k.flat(0xfff4dc, 'clothWhite');
    const cord = k.m('clothWhite', CLOTH.cream, SMALL_O);
    const tag = new THREE.Group();
    const tb = k.bin();
    // 门挂牌：长条、上头圆、一个挂把手的圆孔（孔里露出衬衫：画成白圈）
    const hw = 0.07;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -0.11);
    shape.lineTo(hw, -0.11);
    shape.lineTo(hw, 0.06);
    shape.absarc(0, 0.06, hw, 0, Math.PI, false);
    shape.lineTo(-hw, -0.11);
    const hole = new THREE.Path();
    hole.absarc(0, 0.075, 0.025, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    tb.add(card, slab(shape, 0.008));
    // 大圆脸
    tb.add(faceM, slab(ovalShape(0.105, 0.105, 0, -0.04), 0.004).translate(0, 0, 0.006));
    // 闭着的眼（两道向下弯的弧）
    for (const sx of [-0.022, 0.022])
      tb.add(inkM, slab(arcShape(0.012, 0.005, Math.PI * 1.1, Math.PI * 1.9), 0.003).translate(sx, -0.02, 0.009));
    // 嘴（一个小 o）+ 竖在嘴上的手指（皮肤色，指尖圆）
    tb.add(inkM, slab(ovalShape(0.014, 0.01, 0, -0.07), 0.003).translate(0, 0, 0.009));
    tb.add(skinM, slab(barShape(0.0, -0.1, 0.0, -0.055, 0.018), 0.005).translate(0, 0, 0.011));
    tb.add(inkM, slab(arcShape(0.009, 0.003, 0, Math.PI), 0.003).translate(0, -0.06, 0.014));
    tb.done(tag, 'worn-quiet-card');
    // 牌子旁边飘着两个 z（安静 / 睡）
    const zb = k.bin();
    for (const [x, y, sc] of [
      [0.1, 0.02, 1],
      [0.13, 0.07, 0.7],
    ] as const) {
      const w = 0.02 * sc;
      zb.add(zM, slab(barShape(x - w, y + w, x + w, y + w, 0.007 * sc), 0.003));
      zb.add(zM, slab(barShape(x + w, y + w, x - w, y - w, 0.007 * sc), 0.003));
      zb.add(zM, slab(barShape(x - w, y - w, x + w, y - w, 0.007 * sc), 0.003));
    }
    zb.done(tag, 'worn-quiet-z');
    tag.position.set(0, -0.02, 0);
    tag.rotation.z = -0.22;
    g.add(tag);
    // 绳子：从脖子两边下来，挂到圆孔上
    const b = k.bin();
    const rz = tag.rotation.z;
    const hx = -0.075 * Math.sin(rz);
    const hy = 0.075 * Math.cos(rz) + tag.position.y;
    for (const sd of [-1, 1]) b.add(cord, capsule(V(sd * 0.06, 0.13, -0.02), V(hx, hy + 0.02, 0.004), 0.004, 5));
    b.done(g, 'worn-quiet-cord');
  }

  // ── 饼干：左手半块（缺一个大口），衬衫前襟、脚边一地渣 ──
  const cookieM = k.m('clothWhite', [0xf0c070, 0xc88a4a, 0x6a4a4a], { ...SMALL_O, convex: 0.3, edge: 0.6 });
  const crumbM = k.m('clothWhite', [0xe8b060, 0xb07a44, 0x5a3e48], { ...SMALL_O, convex: 0.2 });
  const seamM = k.flat(0xfff2c4, 'clothWhite');
  const crumbs = (b: ReturnType<PKit['bin']>, pts: readonly (readonly [number, number, number])[], s: number) => {
    for (const [x, y, z] of pts) b.add(crumbM, rbox(s, s * 0.8, s * 0.7, V(x, y, z), s * 0.25).rotateZ(x * 40));
  };
  if (W('cookie-crumbs')) {
    // 半块饼干塞在左裤兜口（耳朵里住了小裁判的那位左手一直拢在耳朵后面：手里拿不了）
    const g = atPocket('L', 'worn-cookie-crumbs', 1.5);
    const b = k.bin();
    // 半块饼干：一个大圆片，咬掉一大口（拿一圈小圆咬出来的缺口 = 多边形）
    const pts: [number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI * 0.35 + (i / 24) * Math.PI * 1.45;
      pts.push([Math.cos(a) * 0.06, Math.sin(a) * 0.06]);
    }
    // 咬口：三个小弧
    for (const [x, y] of [
      [0.0, -0.035],
      [0.025, -0.012],
      [0.04, 0.015],
    ] as const)
      pts.push([x, y]);
    b.add(cookieM, slab(polyShape(pts), 0.016));
    // 网球纹：两道弯缝
    b.add(seamM, slab(arcShape(0.05, 0.007, Math.PI * 0.6, Math.PI * 1.15), 0.004).translate(0.03, 0.0, 0.009));
    b.add(seamM, slab(arcShape(0.05, 0.007, -0.6, 0.15), 0.004).translate(-0.065, 0.0, 0.009));
    b.done(g, 'worn-cookie-half');
    g.position.y = 0.035;
    g.rotation.set(0, 0, 0.5);
    // 前襟上的渣 + 脚边一小撮
    const cb = k.bin();
    crumbs(
      cb,
      [
        [-0.05, 0.12, 0],
        [0.02, 0.09, 0],
        [0.07, 0.15, 0],
        [-0.09, 0.06, 0],
        [0.0, 0.18, 0],
        [0.05, 0.04, 0],
        [-0.03, 0.02, 0],
      ],
      0.026,
    );
    cb.done(onChest(0, 0, 'worn-crumbs-shirt', 0.004), 'worn-crumbs-shirt');
    const fb = k.bin();
    crumbs(
      fb,
      [
        [0.18, 0.006, 0.12],
        [0.22, 0.006, 0.18],
        [0.13, 0.006, 0.2],
        [0.26, 0.006, 0.1],
        [0.2, 0.006, 0.25],
      ],
      0.03,
    );
    fb.done(root, 'worn-crumbs-floor');
  }

  // ── 空了的饼干纸袋（第 2 轮盲测：倒挂的袋子读成"一把稻草"）：立着从左裤兜里冒出来——牛皮纸袋、口卷了两道、
  //    侧面一道折缝、皱着，袋口露出半块饼干，往外掉渣 ──
  if (W('cookie-bag')) {
    const g = atPocket('L', 'worn-cookie-bag', 1.5);
    const kraft = k.m('clothWhite', [0xe8b878, 0xb4845a, 0x5e4458], { ...SMALL_O, convex: 0.15, edge: 0.65 });
    const fold = k.m('clothWhite', [0xc0905a, 0x8e6048, 0x4a3450], { ...SMALL_O, convex: 0 });
    const b = k.bin();
    // 袋身（扁方，上面略窄 = 皱着）、上头卷了两道的口
    b.add(kraft, rbox(0.11, 0.13, 0.05, V(0, 0.065, 0), 0.008));
    b.add(kraft, rbox(0.115, 0.022, 0.06, V(0, 0.14, 0), 0.008).rotateZ(0.05));
    b.add(fold, rbox(0.118, 0.006, 0.062, V(0, 0.128, 0), 0.002).rotateZ(0.05));
    b.add(fold, rbox(0.118, 0.006, 0.062, V(0, 0.152, 0), 0.002).rotateZ(0.05));
    // 侧面的折缝 + 几道皱
    b.add(fold, slab(barShape(-0.035, 0.005, -0.03, 0.12, 0.005), 0.003).translate(0, 0, 0.027));
    for (const [x0, y0, x1, y1] of [
      [0.0, 0.03, 0.04, 0.05],
      [-0.02, 0.09, 0.03, 0.08],
    ] as const)
      b.add(fold, slab(barShape(x0, y0, x1, y1, 0.005), 0.003).translate(0, 0, 0.027));
    b.done(g, 'worn-cookie-bag');
    // 袋口露出半块饼干（网球纹的一道白缝）
    const ck = k.bin();
    ck.add(cookieM, slab(arcShape(0.022, 0.044, 0, Math.PI), 0.012).translate(0.015, 0.155, 0.0));
    ck.add(seamM, slab(arcShape(0.03, 0.005, 0.4, 2.4), 0.003).translate(0.015, 0.14, 0.008));
    ck.done(g, 'worn-cookie-bag-cookie');
    g.position.y = 0.01;
    g.rotation.z = -0.25;
    // 往下掉两粒渣
    const bits: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(rbox(0.018, 0.015, 0.014, V(0, 0, 0), 0.004), crumbM);
      m.name = 'worn-crumb-fall';
      root.add(m);
      bits.push(m);
    }
    k.ctx.mats.prepare(root);
    c.anims.push((t) => {
      const p = rig.toFig(g, V(0.04, 0.15, 0.03));
      bits.forEach((m, i) => {
        const ph = (t * 0.6 + i / 3) % 1;
        const y = p.y - ph * ph * 0.9;
        m.position.set(p.x + 0.03 + i * 0.015, y, p.z);
        m.rotation.z = ph * 6;
        m.visible = ph < 0.92 && y > 0.02;
      });
    });
    const fb = k.bin();
    crumbs(
      fb,
      [
        [0.22, 0.006, 0.12],
        [0.27, 0.006, 0.18],
        [0.18, 0.006, 0.2],
      ],
      0.028,
    );
    fb.done(root, 'worn-crumbs-floor');
  }

  // ── 裂了的不回放墨镜：戴在脸上，右边那片裂了、缺一角，歪着 ──
  if (W('shades-cracked')) {
    const g = new THREE.Group();
    g.name = 'worn-shades-cracked';
    const frame = k.m('clothWhite', [0xfffaf0, 0xd8d0e0, 0x8a84a8], { ...SMALL_O, edge: 0.7 });
    const lens = k.flat(0x1c1a34);
    const glint = k.flat(0x6a6a9a, 'clothBlue');
    const crack = k.flat(0xffffff, 'clothWhite');
    const b = k.bin();
    for (const s of [-1, 1]) {
      b.add(frame, slab(ovalShape(0.135, 0.1), 0.006).applyMatrix4(onHead(s * EYE_X, EYE_Y + 0.002, 0.012)));
      b.add(lens, slab(ovalShape(0.112, 0.08), 0.006).applyMatrix4(onHead(s * EYE_X, EYE_Y + 0.002, 0.016)));
    }
    // 好的那片（他的左 = +x）一道斜高光
    b.add(glint, slab(barShape(-0.02, 0.012, 0.0, 0.022, 0.008), 0.004).applyMatrix4(onHead(EYE_X, EYE_Y, 0.02)));
    // 右边那片：几道白裂纹从一点放射出去 + 缺掉的一角（露出底下的白框）
    const cx = -EYE_X + 0.012;
    const cy = EYE_Y + 0.008;
    for (const [x1, y1] of [
      [-0.03, 0.022],
      [0.03, 0.018],
      [-0.025, -0.024],
      [0.02, -0.026],
      [0.035, -0.004],
    ] as const)
      b.add(crack, slab(barShape(0, 0, x1 * 1.3, y1 * 1.3, 0.0065), 0.004).applyMatrix4(onHead(cx, cy, 0.021)));
    b.add(crack, slab(barShape(-0.02, 0.014, -0.006, 0.024, 0.006), 0.004).applyMatrix4(onHead(cx, cy, 0.021)));
    b.add(
      frame,
      slab(
        polyShape([
          [-0.056, -0.006],
          [-0.026, -0.04],
          [-0.056, -0.04],
        ]),
        0.004,
      ).applyMatrix4(onHead(-EYE_X, EYE_Y, 0.022)),
    );
    // 鼻梁 + 两条腿往耳朵
    b.add(frame, slab(barShape(-0.03, 0, 0.03, 0, 0.014), 0.006).applyMatrix4(onHead(0, EYE_Y + 0.01, 0.02)));
    for (const s of [-1, 1])
      b.add(frame, capsule(V(s * 0.19, HC.y + EYE_Y + 0.01, 0.07), V(s * 0.205, HC.y + EYE_Y, -0.04), 0.006, 5));
    b.done(g, 'worn-shades-cracked');
    // 歪着
    g.position.set(0, 0.004, 0);
    g.rotation.z = 0.07;
    head.group.add(g);
    // 墨镜底下不露眼睛（格子眼那条线索每帧会把眼睛开回来：排在它后面再关一次）
    head.hideEyes(true);
    c.anims.push(() => head.hideEyes(true));
  }

  // ── 瘪了的拍套：左手拎着，空的、软塌塌往下垂 ──
  if (W('cover-flat')) {
    const g = inLeft('worn-cover-flat', 1.25);
    const cloth = k.m('clothTeal', CLOTH.teal, { ...SMALL_O, convex: 0.2, edge: 0.55 });
    const zip = k.flat(0xffd23c, 'clothWhite');
    const crease = k.m('clothBlue', [0x2a8890, 0x24506e, 0x183850], SMALL_O);
    const b = k.bin();
    // 拍子形状的布袋，压扁了、拍头那一截往一边耷拉（不是撑开的椭圆，是瘪的、褶的）
    const outline: [number, number][] = [
      [-0.02, 0.0],
      [0.02, 0.0],
      [0.025, -0.12],
      [0.075, -0.17],
      [0.095, -0.25],
      [0.07, -0.33],
      [0.0, -0.355],
      [-0.06, -0.32],
      [-0.075, -0.25],
      [-0.05, -0.18],
      [-0.025, -0.12],
    ];
    b.add(cloth, slab(polyShape(outline), 0.022));
    // 瘪下去的几道褶
    for (const [x0, y0, x1, y1] of [
      [-0.04, -0.2, 0.05, -0.23],
      [-0.05, -0.27, 0.06, -0.3],
      [0.0, -0.13, 0.01, -0.19],
    ] as const)
      b.add(crease, slab(barShape(x0, y0, x1, y1, 0.008), 0.004).translate(0, 0, 0.012));
    // 拉链：沿边一道黄线
    b.add(zip, slab(barShape(0.07, -0.18, 0.08, -0.29, 0.007), 0.004).translate(0, 0, 0.013));
    b.done(g, 'worn-cover-flat');
    g.rotation.set(0, 0.3, 0.12);
    c.anims.push((t) => {
      g.rotation.z = 0.12 + Math.sin(t * 1.3) * 0.05;
    });
  }

  // ── 倒着转不动的陀螺（第 2 轮盲测：读成"压扁的红杯子"）：一只大陀螺倒插在腰带左边（尖朝上、歪着，红黄条纹的大圆盘 + 木柄），
  //    旁边一道"转"的弯箭头，箭头尖上一道横杠（卡住了、转不动） ──
  if (W('top-stuck')) {
    const g = onChest(0.13, -0.02, 'worn-top-stuck', 0.04, 2.2);
    const red = k.m('clothRed', CLOTH.red, { ...SMALL_O, convex: 0.35, edge: 0.6 });
    const yel = k.m('clothWhite', CLOTH.yellow, { ...SMALL_O, convex: 0.35 });
    const wood = k.m('clothWhite', woodRamp, SMALL_O);
    const b = k.bin();
    // 陀螺本身（正着画：柄朝上、尖朝下；整个倒过来插）：木柄、宽圆盘（红黄红三道）、尖
    b.add(wood, capsule(V(0, 0.05, 0), V(0, 0.085, 0), 0.008, 6));
    b.add(red, frustum(V(0, 0.05, 0), V(0, 0.035, 0), 0.03, 0.058, 18));
    b.add(yel, frustum(V(0, 0.035, 0), V(0, 0.022, 0), 0.058, 0.06, 18));
    b.add(red, frustum(V(0, 0.022, 0), V(0, 0.0, 0), 0.06, 0.03, 18));
    b.add(wood, frustum(V(0, 0.0, 0), V(0, -0.035, 0), 0.03, 0.003, 10));
    const top = new THREE.Group();
    b.done(top, 'worn-top-body');
    // 倒着：转 180°，再歪一点；柄插在腰带里（往下）
    top.rotation.set(0.2, 0, Math.PI - 0.45);
    top.position.set(0, 0.03, 0);
    g.add(top);
    // 一道"转"的弯箭头（白）+ 箭头尖上一道横杠（墨色：卡住）
    const mk = new THREE.Group();
    const mb = k.bin();
    mb.add(white, slab(arcShape(0.075, 0.009, 0.3, 2.6), 0.003));
    mb.add(white, slab(barShape(-0.064, 0.044, -0.085, 0.03, 0.009), 0.003));
    mb.add(white, slab(barShape(-0.064, 0.044, -0.06, 0.02, 0.009), 0.003));
    mb.add(ink, slab(barShape(0.05, 0.02, 0.085, 0.06, 0.011), 0.003).translate(0, 0, 0.002));
    mb.done(mk, 'worn-top-mark');
    mk.position.set(0, 0.03, 0.05);
    g.add(mk);
  }

  // ── 倒着的淡手印：胸口一只手指朝下的淡粉手印 ──
  if (W('pat-handprint')) {
    const g = onChest(0.03, 0.2, 'worn-pat-handprint', 0.003);
    const pink = k.m('clothRed', [0xf6a6b4, 0xd07a92, 0x7a4a7a], { ...FLAT_O, lightUp: 1 });
    const b = k.bin();
    // 手掌 + 五根手指（朝下 = 倒着）
    b.add(pink, slab(ovalShape(0.1, 0.09, 0, 0.02), 0.003));
    for (const [x, len, w] of [
      [-0.036, 0.07, 0.022],
      [-0.012, 0.085, 0.022],
      [0.012, 0.08, 0.022],
      [0.034, 0.065, 0.02],
    ] as const)
      b.add(pink, slab(barShape(x, -0.01, x * 1.1, -0.01 - len, w), 0.003));
    // 大拇指（朝上斜出去）
    b.add(pink, slab(barShape(0.045, 0.03, 0.075, 0.07, 0.022), 0.003));
    b.done(g, 'worn-pat-handprint');
    g.rotation.z = 0.15;
  }

  // ── 起了球的防绒口罩：戴在脸上，上面长满黄绿色的小绒球 ──
  if (W('mask-fuzzed')) {
    const g = new THREE.Group();
    g.name = 'worn-mask-fuzzed';
    const mask = k.m('clothWhite', [0xe8f4f8, 0xb4cce0, 0x6a7aa8], { ...SMALL_O, edge: 0.5 });
    const fz = k.m('clothWhite', fuzzRamp, { ...SMALL_O, edge: 0.25, convex: 0.2 });
    const strap = k.m('clothWhite', CLOTH.white, SMALL_O);
    const b = k.bin();
    // 口罩：盖住鼻子以下的一块（贴着脸的曲面：几行贴片）
    for (let j = 0; j < 4; j++)
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.028;
        const y = -0.05 - j * 0.026;
        b.add(mask, rbox(0.032, 0.03, 0.01, V(0, 0, 0), 0.004).applyMatrix4(onHead(x, y, 0.012)));
      }
    // 两道褶
    for (const y of [-0.085, -0.115])
      b.add(strap, slab(barShape(-0.08, 0, 0.08, 0, 0.004), 0.003).applyMatrix4(onHead(0, y, 0.02)));
    // 挂耳绳
    for (const s of [-1, 1])
      b.add(strap, capsule(V(s * 0.1, HC.y - 0.06, 0.15), V(s * 0.2, HC.y - 0.02, 0.0), 0.004, 4));
    // 小绒球（钻透出来的）：一颗颗毛茸茸的
    const rng = k.ctx.rng('portrait:mask-fuzz');
    for (let i = 0; i < 14; i++) {
      const x = (rng() - 0.5) * 0.17;
      const y = -0.055 - rng() * 0.08;
      const r = 0.008 + rng() * 0.006;
      const m = onHead(x, y, 0.02);
      b.add(fz, ellipsoid([r, r, r * 0.7], V(0, 0, 0), 6, 5).applyMatrix4(m));
      for (let j = 0; j < 4; j++) {
        const a = (j / 4) * Math.PI * 2 + rng();
        b.add(
          fz,
          capsule(V(0, 0, 0), V(Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6, r * 0.5), r * 0.3, 3).applyMatrix4(m),
        );
      }
    }
    b.done(g, 'worn-mask-fuzzed');
    head.group.add(g);
  }

  // ── 香蕉皮：左裤兜口上挂着（三瓣往下垂、褐斑，那道闪电灰了） ──
  const peelM = k.m('clothWhite', [0xffe066, 0xe0a83a, 0x7a5444], { ...SMALL_O, convex: 0.35, edge: 0.6 });
  const spotM = k.flat(0x7a4a32);
  const peel = (b: ReturnType<PKit['bin']>, spots: boolean) => {
    // 柄（顶上一截深色）+ 三瓣往下垂（中间那瓣朝前、两边往外翻）
    b.add(spotM, capsule(V(0, 0.0, 0), V(0, 0.03, 0), 0.008, 5));
    for (const [a, len] of [
      [-0.55, 0.13],
      [0.05, 0.16],
      [0.6, 0.12],
    ] as const) {
      const tip = V(Math.sin(a) * 0.06, -len, Math.cos(a) * 0.03 + 0.01);
      b.add(peelM, frustum(V(0, -0.005, 0), tip, 0.022, 0.012, 7).scale(1, 1, 0.55));
      if (spots) {
        b.add(
          spotM,
          ellipsoid(
            [0.007, 0.01, 0.004],
            tip
              .clone()
              .multiplyScalar(0.55)
              .add(V(0, 0, 0.012)),
            5,
            4,
          ),
        );
        b.add(
          spotM,
          ellipsoid(
            [0.005, 0.007, 0.004],
            tip
              .clone()
              .multiplyScalar(0.85)
              .add(V(0, 0, 0.01)),
            4,
            4,
          ),
        );
      }
    }
  };
  if (W('banana-peel')) {
    const g = atPocket('L', 'worn-banana-peel');
    const b = k.bin();
    peel(b, true);
    // 灰掉的闪电（原来是亮黄的 ⚡）：中间那瓣上一道灰的折线
    const dead = k.flat(0x8a8698, 'clothWhite');
    b.add(dead, slab(barShape(0.0, -0.04, 0.012, -0.07, 0.008), 0.003).translate(0.005, 0, 0.028));
    b.add(dead, slab(barShape(0.012, -0.07, -0.004, -0.085, 0.008), 0.003).translate(0.005, 0, 0.028));
    b.add(dead, slab(barShape(-0.004, -0.085, 0.01, -0.115, 0.008), 0.003).translate(0.005, 0, 0.028));
    b.done(g, 'worn-banana-peel');
    // 搭在兜口上：皮挂在外面往下垂
    g.position.y = 0.03;
    c.anims.push((t) => {
      g.rotation.z = Math.sin(t * 1.7) * 0.06;
    });
  }

  // ── 锡纸包着的香蕉皮：左手一团揉皱的锡纸，露出一截香蕉皮 ──
  if (W('foil-peel')) {
    const g = inLeft('worn-foil-peel', 1.7);
    const foil = k.m('clothWhite', [0xf4f6ff, 0xb4b8d0, 0x5e6488], {
      ...SMALL_O,
      convex: 0.55,
      edge: 0.75,
      lightUp: 0.9,
    });
    const b = k.bin();
    // 揉皱的锡纸团：几块棱角的小块挤成一团
    for (const [x, y, z, s, r] of [
      [0, -0.04, 0, 0.06, 0.2],
      [0.03, -0.07, 0.01, 0.05, 0.9],
      [-0.03, -0.075, -0.01, 0.05, -0.5],
      [0.0, -0.1, 0.02, 0.045, 1.4],
    ] as const)
      b.add(
        foil,
        rbox(s, s * 0.9, s * 0.8, V(x, y, z), 0.006)
          .rotateZ(r)
          .rotateX(r * 0.7),
      );
    b.done(g, 'worn-foil-peel');
    const pg = new THREE.Group();
    const pb = k.bin();
    peel(pb, true);
    pb.done(pg, 'worn-foil-peel-skin');
    pg.position.set(0.0, -0.04, 0.03);
    pg.rotation.z = Math.PI;
    pg.scale.setScalar(0.8);
    g.add(pg);
  }

  // ── 翘起来的新手胶：拍柄上松开一长条往下打卷（没拿拍子 = 右手里攥着一截打卷的手胶） ──
  if (W('grip-peel')) {
    const g = new THREE.Group();
    g.name = 'worn-grip-peel';
    const tape = k.m('clothBlue', [0x7ad4ff, 0x3a9ae0, 0x2a58a8], { ...SMALL_O, convex: 0.3, edge: 0.55 });
    const b = k.bin();
    // 一条手胶打着卷往下垂（螺旋的扁带：一串扁胶囊）
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 26; i++) {
      const u = i / 26;
      const a = u * Math.PI * 5;
      pts.push(V(Math.cos(a) * 0.03 * (0.5 + u), -u * 0.26, Math.sin(a) * 0.03 * (0.5 + u) + 0.02));
    }
    b.add(tape, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.012, 4, false).scale(1.4, 1.3, 1.4));
    b.done(g, 'worn-grip-peel');
    const rk = c.racket;
    if (rk) {
      // 拍柄中段（拍子组：柄在 y 0…0.2，拍头 y 0.47）
      g.position.set(0, 0.1, 0.02);
      rk.add(g);
      // 拍子转来转去：卷子要一直往下垂（每帧抵掉拍子的旋转）
      c.anims.push(() => {
        rk.updateWorldMatrix(true, false);
        const q = new THREE.Quaternion();
        rk.getWorldQuaternion(q);
        const qr = new THREE.Quaternion();
        root.getWorldQuaternion(qr);
        g.quaternion.copy(q.invert().multiply(qr));
      });
    } else {
      g.position.set(0, -0.06 * HAND, 0.03);
      arm.R.c.add(g);
      c.poseFns.push(() => rig.hand('R', 'grip'));
    }
  }

  // ── 皱了的动作纸条：领口塞着一张揉皱的纸（蓝笔画的火柴人挥拍 + 箭头） ──
  if (W('lesson-note')) {
    // 用胶带贴在胸口（第一回塞在领口，全身像上被下巴挡掉了）
    const g = onChest(0.07, 0.14, 'worn-lesson-note', 0.02, 1.7);
    // 黄色的便签纸（白纸贴在白衬衫上分不出来）+ 两条透明胶带
    const paper = k.m('clothWhite', [0xfff09a, 0xe0c060, 0x8a7458], {
      ...SMALL_O,
      convex: 0.1,
      edge: 0.7,
      lightUp: 0.85,
    });
    const tapeM = k.m('clothWhite', [0xf4f4ff, 0xc8c8dc, 0x7a7aa0], { ...SMALL_O, convex: 0, edge: 0.3 });
    const pen = k.flat(0x3a5cc8, 'clothBlue');
    const b = k.bin();
    b.add(tapeM, rbox(0.05, 0.014, 0.004, V(-0.05, 0.07, 0.012), 0.002).rotateZ(-0.6));
    b.add(tapeM, rbox(0.05, 0.014, 0.004, V(0.06, 0.068, 0.012), 0.002).rotateZ(0.6));
    // 揉皱的纸：几块歪着的四边形拼起来（皱褶 = 块与块之间错一点）
    for (const [x, y, w, h, r] of [
      [-0.03, 0.03, 0.08, 0.07, 0.12],
      [0.035, 0.035, 0.07, 0.07, -0.1],
      [-0.025, -0.035, 0.08, 0.07, -0.08],
      [0.04, -0.03, 0.07, 0.07, 0.15],
    ] as const)
      b.add(
        paper,
        rbox(w, h, 0.006, V(x, y, 0), 0.004)
          .rotateZ(r)
          .translate(0, 0, Math.abs(r) * 0.03),
      );
    // 火柴人挥拍（蓝笔）
    const P = (x0: number, y0: number, x1: number, y1: number) =>
      b.add(pen, slab(barShape(x0, y0, x1, y1, 0.006), 0.003).translate(0, 0, 0.01));
    b.add(pen, slab(arcShape(0.011, 0.005, 0, Math.PI * 2), 0.003).translate(-0.02, 0.045, 0.01));
    P(-0.02, 0.033, -0.02, -0.01);
    P(-0.02, -0.01, -0.035, -0.045);
    P(-0.02, -0.01, -0.005, -0.045);
    P(-0.02, 0.02, 0.015, 0.04);
    b.add(pen, slab(arcShape(0.012, 0.005, 0, Math.PI * 2), 0.003).translate(0.027, 0.05, 0.01));
    // 挥拍的箭头
    b.add(pen, slab(arcShape(0.035, 0.005, -0.4, 1.2), 0.003).translate(0.0, 0.0, 0.01));
    P(0.03, -0.015, 0.042, -0.002);
    P(0.03, -0.015, 0.045, -0.02);
    b.done(g, 'worn-lesson-note');
    g.rotation.z = -0.3;
  }

  // ── 脸上压出的手机印（第 2 轮盲测：实心的红格子读成"翘起来的膏药"）：右脸上一个淡粉的圆角长方形**空心**框，
  //    顶上一道听筒缝、底下一个小圆键 —— 手机的样子，框里面就是脸 ──
  if (W('phone-cheek')) {
    const g = new THREE.Group();
    g.name = 'worn-phone-cheek';
    const pink = k.m('skinLight', [0xe06a86, 0xc0587a, 0x7a3a6a], { ...FLAT_O, lightUp: 1 });
    const b = k.bin();
    const cx = -0.135;
    const cy = -0.02;
    const w = 0.085;
    const h = 0.14;
    const r = 0.02;
    const t = 0.012;
    // 圆角框：四条边 + 四个角的弧
    for (const [x0, y0, x1, y1] of [
      [-w / 2 + r, h / 2, w / 2 - r, h / 2],
      [-w / 2 + r, -h / 2, w / 2 - r, -h / 2],
      [-w / 2, -h / 2 + r, -w / 2, h / 2 - r],
      [w / 2, -h / 2 + r, w / 2, h / 2 - r],
    ] as const)
      b.add(pink, slab(barShape(x0, y0, x1, y1, t), 0.003).applyMatrix4(onHead(cx, cy, 0.004)));
    for (const [sx, sy, a0] of [
      [1, 1, 0],
      [-1, 1, Math.PI / 2],
      [-1, -1, Math.PI],
      [1, -1, Math.PI * 1.5],
    ] as const)
      b.add(
        pink,
        slab(arcShape(r, t, a0, a0 + Math.PI / 2), 0.003)
          .translate(sx * (w / 2 - r), sy * (h / 2 - r), 0)
          .applyMatrix4(onHead(cx, cy, 0.004)),
      );
    // 听筒缝、圆键
    b.add(
      pink,
      slab(barShape(-0.014, h / 2 - 0.016, 0.014, h / 2 - 0.016, 0.006), 0.003).applyMatrix4(onHead(cx, cy, 0.005)),
    );
    b.add(
      pink,
      slab(arcShape(0.007, 0.004, 0, Math.PI * 2), 0.003)
        .translate(0, -h / 2 + 0.016, 0)
        .applyMatrix4(onHead(cx, cy, 0.005)),
    );
    b.done(g, 'worn-phone-cheek');
    head.group.add(g);
  }

  // ── 松了的绷带：头上一圈滑到一边，一长截绷带头垂到肩上，一枚别针 ──
  if (W('bandage-loose')) {
    const g = new THREE.Group();
    g.name = 'worn-bandage-loose';
    const gauze = k.m('clothWhite', [0xfffcf4, 0xdcd4e0, 0x8a84a8], { ...SMALL_O, convex: 0.3, edge: 0.6 });
    const pin = k.m('clothWhite', [0xf0f2f8, 0xaab0c8, 0x5a6080], SMALL_O);
    const b = k.bin();
    // 一圈（歪着套在额头上）：两层
    for (const [dy, r] of [
      [0.0, 1.06],
      [-0.035, 1.07],
    ] as const)
      b.add(
        gauze,
        new THREE.TorusGeometry(1, 0.022, 6, 32)
          .rotateX(Math.PI / 2)
          .scale(HR[0] * r, 1, HR[2] * r)
          .translate(0, HC.y + 0.08 + dy, 0),
      );
    // 垂下来的一长截（从他右边太阳穴往下，打两个弯）
    const tail = [
      V(-0.2, HC.y + 0.06, 0.06),
      V(-0.25, HC.y - 0.05, 0.08),
      V(-0.24, HC.y - 0.17, 0.12),
      V(-0.28, HC.y - 0.3, 0.1),
    ];
    b.add(gauze, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tail), 16, 0.02, 5, false).scale(1, 1, 0.6));
    b.add(pin, capsule(V(-0.18, HC.y + 0.1, 0.12), V(-0.13, HC.y + 0.12, 0.16), 0.006, 4));
    b.done(g, 'worn-bandage-loose');
    // 滑到一边：整圈往他右边歪
    g.rotation.z = 0.22;
    head.group.add(g);
    c.anims.push((t) => {
      g.rotation.x = Math.sin(t * 1.1) * 0.02;
    });
  }
}
