// 近景人像的身子：骨骼（臀 → 脊 → 脖子 → 头；脊 → 肩 → 肘 → 腕；臀 → 髋 → 膝 → 踝）、衣服、手、鞋，加两节手臂 / 腿的 IK
// （"左手按在右肘上"、"右脚踮起来"直接给一个点）。比例比世界里的 Q 版人正常一点（约 4 个头高），但头仍然大：脸要读得出来。
// 人像自己的坐标：脚底 y = 0，脸朝 +z，人物的右手在 −x。
import * as THREE from 'three';
import { CLOTH, SKIN } from '../cast/colors';
import type { CastLook, Cloth } from '../cast/types';
import { buildHead, type Head } from './head';
import {
  barShape,
  CLOTH_O,
  capsule,
  clothKey,
  ellipsoid,
  frustum,
  type Mat,
  type PKit,
  rbox,
  SKIN_O,
  SMALL_O,
  slab,
  V,
} from './kit';

/** 尺寸（米，大人；孩子整体缩） */
export const DIM = {
  hipY: 0.78,
  thigh: 0.36,
  shin: 0.34,
  /** 脊（腰）在臀上方 */
  spine: 0.05,
  /** 肩关节（脊坐标） */
  shX: 0.195,
  shY: 0.37,
  neckY: 0.44,
  ua: 0.265,
  fa: 0.235,
  hipX: 0.085,
};

export type Side = 'R' | 'L';
/** 人物的右 = −x */
export const SX: Record<Side, number> = { R: -1, L: 1 };

export interface Limb {
  /** 肩 / 髋 */
  a: THREE.Group;
  /** 肘 / 膝 */
  b: THREE.Group;
  /** 腕 / 踝 */
  c: THREE.Group;
  la: number;
  lb: number;
}

export interface Rig {
  root: THREE.Group;
  /** 整个身子（歪着站、往下蹲挪它） */
  body: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  neck: THREE.Group;
  headG: THREE.Group;
  head: Head;
  arm: Record<Side, Limb>;
  leg: Record<Side, Limb>;
  /** 手的样子：open 张开 / fist 握拳（握拍）/ grip 握着东西（拳心留个洞） */
  hand(side: Side, kind: 'open' | 'fist' | 'grip'): void;
  /** 两只手各自的握点（腕组里的一个点：拿东西挂这里） */
  grip: Record<Side, THREE.Group>;
  /** 衣服、皮肤的材质（线索换湿衣服、晒红用） */
  mats: { shirt: Mat; skin: Mat; bottom: Mat };
  /** 上衣、手臂、腿的网格（换材质用） */
  meshes: { shirt: THREE.Mesh[]; skinArms: THREE.Mesh[] };
  /** 裤兜口（臀组坐标）：兜口中点 + 那儿的表面朝向（翻兜、推近看口袋用） */
  pockets: Record<Side, { at: THREE.Vector3; n: THREE.Vector3 }>;
  /** 肩的静止角 */
  rest(): void;
  /** 手臂 IK：腕到 target（人像坐标），肘朝 pole 方向（人像坐标的方向） */
  reach(side: Side, target: THREE.Vector3, pole: THREE.Vector3): void;
  /** 腿 IK：踝到 target，膝朝 pole */
  step(side: Side, target: THREE.Vector3, pole?: THREE.Vector3): void;
  /** 某个骨骼组上一点 → 人像坐标 */
  toFig(o: THREE.Object3D, p?: THREE.Vector3): THREE.Vector3;
  kid: boolean;
}

const Y = V(0, -1, 0);
/** 手放大一点（近景里手要读得出：握拳、托着、扇风） */
export const HAND = 1.18;
/** 拳头上四个指节沿拳心那条轴（手的 z）排开 */
export const KNUCKLE_Z = [-0.031, -0.0105, 0.0105, 0.031];

/**
 * 一只鞋（踝组坐标：原点 = 踝，脚尖 +z，鞋底 y ≈ −0.084）。inner = 大脚趾那边是 +x 还是 −x（穿反了就给反的）
 */
function shoeParts(
  fb: ReturnType<PKit['bin']>,
  inner: number,
  m: { shoeM: Mat; soleM: Mat; stripeM: Mat; laceM: Mat },
) {
  // 鞋底轮廓（俯视；u = 往内侧，f = 往前）：内侧直、外侧收，鞋尖偏内
  const outline: [number, number][] = [
    [0.04, -0.075],
    [0.05, -0.02],
    [0.053, 0.05],
    [0.058, 0.11],
    [0.05, 0.155],
    [0.032, 0.18],
    [0.008, 0.19],
    [-0.018, 0.178],
    [-0.04, 0.15],
    [-0.056, 0.1],
    [-0.056, 0.04],
    [-0.05, -0.02],
    [-0.045, -0.072],
    [-0.028, -0.09],
    [0.0, -0.096],
    [0.026, -0.09],
  ];
  const shape = (k: number, du = 0, df = 0.05) => {
    const pts = outline.map(([u, f]) => new THREE.Vector2(inner * (u * k + du), -(df + (f - df) * k)));
    if (inner < 0) pts.reverse();
    const sh = new THREE.Shape();
    sh.moveTo(pts[0].x, pts[0].y);
    sh.splineThru([...pts.slice(1), pts[0]]);
    return sh;
  };
  const lift = (sh: THREE.Shape, depth: number, y0: number, bevel: number) =>
    new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 4,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, y0 + bevel, 0);
  // 鞋底（白）
  fb.add(m.soleM, lift(shape(1.04), 0.014, -0.086, 0.004));
  // 鞋面：一层低的（脚趾那段）+ 脚背到鞋跟高起来的一块（前低后高，往脚尖斜下去）
  fb.add(m.shoeM, lift(shape(0.9), 0.026, -0.066, 0.01));
  const SL = 0.18;
  const top = (f: number) => 0.004 - (f - 0.02) * Math.tan(SL);
  fb.add(
    m.shoeM,
    rbox(0.094, 0.074, 0.22, V(0, 0, 0), 0.02)
      .rotateX(SL)
      .translate(inner * 0.002, -0.033, 0.02),
  );
  // 鞋尖包一块白橡胶（鞋尖往哪儿指一眼看得出）
  fb.add(m.soleM, ellipsoid([0.036, 0.018, 0.022], V(inner * 0.012, -0.062, 0.172), 10, 6));
  // 鞋带：脚背上三道交叉（偏内一点），顺着脚背斜下去（袜口挡不住：在袜子前面）
  const lx = inner * 0.006;
  for (const f of [0.058, 0.083, 0.108]) {
    const y = top(f) + 0.002;
    fb.add(m.laceM, capsule(V(lx - 0.02, y + 0.0016, f - 0.009), V(lx + 0.02, y - 0.0016, f + 0.009), 0.0036, 5));
    fb.add(m.laceM, capsule(V(lx + 0.02, y + 0.0016, f - 0.009), V(lx - 0.02, y - 0.0016, f + 0.009), 0.0036, 5));
  }
  // 鞋带的结：两个圈 + 两根带头，耷拉在外侧（招牌色）
  const out = -inner;
  const by = top(0.045) + 0.005;
  const bow = (r: number, x: number, z: number, tilt: number) =>
    fb.add(
      m.stripeM,
      new THREE.TorusGeometry(r, 0.0042, 5, 10)
        .rotateX(Math.PI / 2 - SL)
        .rotateZ(out * tilt)
        .translate(lx + out * x, by, z),
    );
  bow(0.015, 0.019, 0.044, 0.35);
  bow(0.012, -0.004, 0.04, -0.2);
  fb.add(m.stripeM, capsule(V(lx + out * 0.006, by - 0.002, 0.046), V(out * 0.054, by - 0.034, 0.06), 0.0036, 5));
  fb.add(m.stripeM, capsule(V(lx + out * 0.004, by - 0.002, 0.042), V(out * 0.052, by - 0.044, 0.034), 0.0036, 5));
  // 外侧的勾（招牌）：一长一短两笔，长的往后上挑
  const check = (a: [number, number], b: [number, number], t: number, x: number, yaw: number) => {
    const g = slab(barShape(-a[0], a[1], -b[0], b[1], t), 0.004)
      .rotateY(Math.PI / 2 + out * yaw)
      .translate(out * x, 0, 0);
    fb.add(m.stripeM, g);
  };
  check([0.1, -0.052], [0.055, -0.064], 0.013, 0.066, 0);
  check([0.055, -0.064], [-0.065, -0.026], 0.013, 0.056, 0.06);
}

export function buildFigure(k: PKit, look: CastLook, o: { swapShoes?: boolean } = {}): Rig {
  const kid = look.body === 'kid';
  const teen = look.body === 'teen';
  const root = new THREE.Group();
  root.name = 'portrait';
  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);
  const stout = THREE.MathUtils.clamp(look.stout ?? 1, 0.9, 1.32);
  const skin = k.m('skinLight', SKIN[look.skin], SKIN_O);
  /** 皮肤上的缝、褶（手指之间）：肤色最暗一档 */
  const crease = k.m('skinLight', [SKIN[look.skin][1], SKIN[look.skin][2], SKIN[look.skin][2]], {
    ...SMALL_O,
    edge: 0,
    convex: 0,
  });
  const shirtM = k.m(clothKey(look.shirt), CLOTH[look.shirt], CLOTH_O);
  const bottomM = k.m(clothKey(look.bottom), CLOTH[look.bottom], CLOTH_O);
  const shoeM = k.m(clothKey(look.shoes), CLOTH[look.shoes], { ...SMALL_O, edge: 0.45 });
  // 白鞋的鞋底、鞋尖橡胶压暗一点（不然整只鞋白成一团，看不出鞋尖往哪儿）
  const soleM = k.m('clothWhite', look.shoes === 'white' ? [0xdcd6e6, 0xb2aac6, 0x746c96] : CLOTH.white, SMALL_O);
  const sockM = k.m('clothWhite', CLOTH.white, CLOTH_O);
  const trimC: Cloth | undefined = look.trim;
  const trimM = trimC ? k.m(clothKey(trimC), CLOTH[trimC], SMALL_O) : null;
  const acc0: Cloth = look.shoes === 'white' ? (look.trim ?? look.accent ?? 'navy') : 'white';
  // 鞋上的勾和鞋带结要和鞋面分得开（白鞋配白勾就看不见了）
  const accentC: Cloth = acc0 === look.shoes ? (look.shoes === 'white' ? 'navy' : 'white') : acc0;
  const stripeM = k.m(clothKey(accentC), CLOTH[accentC], SMALL_O);
  const laceM = k.m('clothWhite', look.shoes === 'white' ? [0xc8c2dc, 0xa49cc0, 0x6e6694] : CLOTH.white, {
    ...SMALL_O,
    edge: 0.2,
  });

  // ── 骨骼 ──
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.set(0, DIM.hipY, 0);
  body.add(hips);
  const spine = new THREE.Group();
  spine.name = 'spine';
  spine.position.set(0, DIM.spine, 0);
  hips.add(spine);
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, DIM.neckY, 0);
  spine.add(neck);
  const headG = new THREE.Group();
  headG.name = 'headG';
  headG.position.set(0, 0.035, 0);
  neck.add(headG);

  const limb = (parent: THREE.Object3D, at: THREE.Vector3, la: number, lb: number, name: string): Limb => {
    const a = new THREE.Group();
    a.name = `${name}.a`;
    a.position.copy(at);
    parent.add(a);
    const b = new THREE.Group();
    b.name = `${name}.b`;
    b.position.set(0, -la, 0);
    a.add(b);
    const c = new THREE.Group();
    c.name = `${name}.c`;
    c.position.set(0, -lb, 0);
    b.add(c);
    return { a, b, c, la, lb };
  };
  const arm = {
    R: limb(spine, V(-DIM.shX * stout, DIM.shY, 0), DIM.ua, DIM.fa, 'armR'),
    L: limb(spine, V(DIM.shX * stout, DIM.shY, 0), DIM.ua, DIM.fa, 'armL'),
  };
  const leg = {
    R: limb(hips, V(-DIM.hipX * Math.min(stout, 1.15), 0, 0), DIM.thigh, DIM.shin, 'legR'),
    L: limb(hips, V(DIM.hipX * Math.min(stout, 1.15), 0, 0), DIM.thigh, DIM.shin, 'legL'),
  };
  // 世界里的 Q 版人：手组叫 armL.hand（递东西的代码按名字找）
  arm.R.c.name = 'armR.hand';
  arm.L.c.name = 'armL.hand';

  // ── 躯干：一个车削的身子（腰细、胸宽、肩圆进脖子），前后压扁 ──
  const shirtMeshes: THREE.Mesh[] = [];
  {
    const prof: [number, number][] = [
      [0.0, -0.05],
      [0.168, -0.05],
      [0.16, 0.06],
      [0.168, 0.18],
      [0.184, 0.28],
      [0.186, 0.34],
      [0.165, 0.395],
      [0.12, 0.43],
      [0.06, 0.45],
      [0.0, 0.455],
    ];
    const g = new THREE.LatheGeometry(
      prof.map(([r, y]) => new THREE.Vector2(r, y)),
      28,
    ).scale(stout, 1, 0.64 * (0.85 + stout * 0.15));
    g.computeVertexNormals();
    const b = k.bin();
    b.add(shirtM, g);
    // 肩头（袖子的上端，跟着身子）
    for (const s of [-1, 1])
      b.add(shirtM, ellipsoid([0.06, 0.055, 0.058], V(s * DIM.shX * stout * 0.97, DIM.shY - 0.012, 0), 12, 10));
    shirtMeshes.push(...b.done(spine, 'shirt'));
    // 领口 / 下摆滚边（有 trim 的 Polo）+ 一颗扣子
    if (trimM) {
      const t = k.bin();
      t.add(
        trimM,
        new THREE.TorusGeometry(0.075, 0.014, 6, 20)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 0.8)
          .translate(0, 0.44, 0.0),
      );
      t.add(trimM, rbox(0.03, 0.09, 0.012, V(0, 0.385, 0.118 * (0.85 + stout * 0.15) * stout), 0.006));
      t.done(spine, 'trim');
    } else {
      const t = k.bin();
      t.add(
        shirtM,
        new THREE.TorusGeometry(0.072, 0.012, 6, 20)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 0.8)
          .translate(0, 0.442, 0.0),
      );
      t.done(spine, 'collar');
    }
    // 墨镜（演员表里戴墨镜的人）：一幕在近处，墨镜摘下来、一条腿勾在领口挂着（斜着、偏一边），眼睛露出来
    if (look.eyes === 'shades') {
      const sg = new THREE.Group();
      sg.name = 'shades';
      const sb = k.bin();
      const lens = k.m('hair', [0x4a4064, 0x2a2240, 0x18122a], { ...SMALL_O, edge: 0.5 });
      const rim = k.m('clothWhite', [0xe8c070, 0xb88a48, 0x6a4a3a], { ...SMALL_O, edge: 0.4 });
      const glint = k.flat(0xfff8f0, 'clothWhite');
      for (const s2 of [-1, 1]) {
        sb.add(rim, new THREE.TorusGeometry(0.03, 0.0055, 6, 16).scale(1, 0.85, 1).translate(s2 * 0.036, 0, 0.004));
        sb.add(lens, ellipsoid([0.029, 0.024, 0.006], V(s2 * 0.036, 0, 0.004), 12, 6));
        sb.add(glint, ellipsoid([0.007, 0.004, 0.002], V(s2 * 0.036 - 0.01, 0.01, 0.011), 6, 4));
      }
      sb.add(rim, capsule(V(-0.008, 0.012, 0.006), V(0.008, 0.012, 0.006), 0.004, 6));
      // 勾在领口的那条腿
      sb.add(rim, capsule(V(0.064, 0.008, 0.0), V(0.07, 0.06, -0.03), 0.0035, 6));
      sb.done(sg, 'shades');
      const fz = 0.186 * 0.64 * (0.85 + stout * 0.15) * stout;
      sg.position.set(-0.035, 0.36, fz * 0.97);
      sg.rotation.set(0.15, 0, -0.5);
      spine.add(sg);
    }
    // 脖子
    const n = k.bin();
    n.add(skin, capsule(V(0, -0.03, 0), V(0, 0.06, 0), 0.052, 10));
    n.done(neck, 'neck');
  }

  // ── 手臂：袖子（短袖到肘上；长袖到腕）、皮肤 ──
  const skinArms: THREE.Mesh[] = [];
  const handGroups: Record<Side, Record<'open' | 'fist' | 'grip', THREE.Group>> = { R: {} as never, L: {} as never };
  const grip = { R: new THREE.Group(), L: new THREE.Group() };
  for (const side of ['R', 'L'] as Side[]) {
    const s = SX[side];
    const L = arm[side];
    const ub = k.bin();
    if (look.longSleeves) {
      ub.add(shirtM, capsule(V(0, 0, 0), V(0, -L.la, 0), 0.054, 12));
    } else {
      ub.add(shirtM, frustum(V(0, 0.02, 0), V(0, -0.135, 0), 0.066, 0.061, 14));
      ub.add(skin, capsule(V(0, -0.1, 0), V(0, -L.la, 0), 0.046, 12));
      if (trimM) ub.add(trimM, frustum(V(0, -0.12, 0), V(0, -0.142, 0), 0.064, 0.063, 14));
    }
    const um = ub.done(L.a, 'upper');
    const fb = k.bin();
    if (look.longSleeves) {
      fb.add(shirtM, capsule(V(0, 0, 0), V(0, -L.lb + 0.02, 0), 0.049, 12));
      fb.add(skin, capsule(V(0, -L.lb + 0.03, 0), V(0, -L.lb, 0), 0.036, 10));
    } else fb.add(skin, capsule(V(0, 0, 0), V(0, -L.lb, 0), 0.042, 12));
    const fm = fb.done(L.b, 'fore');
    for (const m of [...um, ...fm]) if (m.material === skin) skinArms.push(m);
    // 手：三种样子（只开一种）。腕组原点 = 腕；手往 −y 伸，掌心朝身子（内侧 = −s·x），大拇指朝前（+z）
    const mk = (kind: 'open' | 'fist' | 'grip') => {
      const g = new THREE.Group();
      g.name = `hand-${kind}`;
      const hb = k.bin();
      if (kind === 'open') {
        // 手掌 + 四根手指 + 大拇指（掌心朝身子，大拇指朝前）
        hb.add(skin, rbox(0.04, 0.08, 0.086, V(0, -0.046, 0), 0.018));
        for (const z of [-0.03, -0.01, 0.01, 0.03])
          hb.add(skin, capsule(V(-s * 0.003, -0.085, z), V(-s * 0.006, -0.128 + Math.abs(z) * 0.5, z), 0.0115, 8));
        hb.add(skin, capsule(V(-s * 0.012, -0.03, 0.04), V(-s * 0.026, -0.078, 0.064), 0.0145, 8));
      } else {
        // 拳：拳头 + 掌心那边蜷着的手指 + 手背下沿一排四个指节（沿拳心那条轴排开）+ 压在前面的大拇指
        hb.add(skin, rbox(0.06, 0.076, 0.09, V(0, -0.048, 0), 0.024));
        hb.add(skin, rbox(0.036, 0.05, 0.086, V(-s * 0.028, -0.068, 0), 0.016));
        for (const z of KNUCKLE_Z) hb.add(skin, ellipsoid([0.014, 0.014, 0.0115], V(s * 0.016, -0.086, z), 8, 6));
        hb.add(skin, capsule(V(-s * 0.018, -0.03, 0.046), V(-s * 0.036, -0.068, 0.034), 0.0145, 8));
        // 蜷着的四根手指之间三道缝（推近看得出是四根手指攥着，不是一块）
        for (const z of [-0.0205, 0, 0.0205]) {
          hb.add(crease, capsule(V(s * 0.002, -0.0932, z), V(-s * 0.04, -0.0932, z), 0.0015, 4));
          hb.add(crease, capsule(V(-s * 0.0462, -0.088, z), V(-s * 0.0462, -0.05, z), 0.0015, 4));
        }
      }
      hb.done(g, `hand-${kind}`);
      g.scale.setScalar(HAND);
      g.visible = false;
      L.c.add(g);
      handGroups[side][kind] = g;
      return g;
    };
    mk('open');
    mk('fist');
    handGroups[side].grip = handGroups[side].fist;
    handGroups[side].open.visible = true;
    // 握点：拳心（拍柄从这里穿过，沿 −y 伸出）
    grip[side].name = `grip${side}`;
    grip[side].position.set(0, -0.055 * HAND, 0);
    L.c.add(grip[side]);
  }

  // ── 下装、腿、鞋 ──
  const pockets = {} as Record<Side, { at: THREE.Vector3; n: THREE.Vector3 }>;
  {
    const b = k.bin();
    const kind = look.bottomKind;
    const zs = 0.7 * (0.85 + stout * 0.15);
    if (kind === 'skirt') {
      b.add(
        bottomM,
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.0, 0.1),
            new THREE.Vector2(0.165, 0.1),
            new THREE.Vector2(0.18, 0.02),
            new THREE.Vector2(0.255, -0.22),
            new THREE.Vector2(0.0, -0.22),
          ],
          28,
        ).scale(stout, 1, zs + 0.05),
      );
    } else {
      b.add(
        bottomM,
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.0, 0.1),
            new THREE.Vector2(0.168, 0.1),
            new THREE.Vector2(0.178, 0.0),
            new THREE.Vector2(0.16, -0.09),
            new THREE.Vector2(0.0, -0.1),
          ],
          28,
        ).scale(stout, 1, zs),
      );
    }
    b.done(hips, 'bottom');
    // 裤兜口：前胯两道斜的兜口（深一档的细线）——每个人都有，推近看口袋时和"翻出来的兜"比
    const prof: [number, number][] =
      kind === 'skirt'
        ? [
            [0.1, 0.165],
            [0.02, 0.18],
            [-0.22, 0.255],
          ]
        : [
            [0.1, 0.168],
            [0.0, 0.178],
            [-0.09, 0.16],
          ];
    const rAt = (y: number) => {
      for (let i = 1; i < prof.length; i++) {
        const [y0, r0] = prof[i - 1];
        const [y1, r1] = prof[i];
        if (y >= y1) return THREE.MathUtils.lerp(r0, r1, (y0 - y) / (y0 - y1));
      }
      return prof[prof.length - 1][1];
    };
    const zz = kind === 'skirt' ? zs + 0.05 : zs;
    const surf = (side: number, phi: number, y: number, lift: number) => {
      const r = rAt(y) + lift;
      return V(side * stout * r * Math.sin(phi), y, zz * r * Math.cos(phi));
    };
    const slitM = k.m('hair', [CLOTH[look.bottom][2], CLOTH[look.bottom][2], CLOTH[look.bottom][2]], {
      ...SMALL_O,
      edge: 0,
      convex: 0,
    });
    const pb = k.bin();
    for (const side of ['R', 'L'] as Side[]) {
      const sd = SX[side];
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        pts.push(surf(sd, THREE.MathUtils.lerp(0.66, 1.14, t), THREE.MathUtils.lerp(-0.004, -0.07, t), 0.003));
      }
      pb.add(slitM, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0042, 5, false));
      const mid = surf(sd, 0.9, -0.035, 0.004);
      const n = V((sd * Math.sin(0.9)) / stout, 0, Math.cos(0.9) / zz).normalize();
      pockets[side] = { at: mid, n };
    }
    pb.done(hips, 'pocket-slits');
    for (const side of ['R', 'L'] as Side[]) {
      const L = leg[side];
      const s = SX[side];
      const tb = k.bin();
      if (kind === 'pants') tb.add(bottomM, frustum(V(0, 0.02, 0), V(0, -L.la - 0.01, 0), 0.085, 0.068, 14));
      else {
        tb.add(skin, capsule(V(0, -0.05, 0), V(0, -L.la, 0), 0.07, 12));
        if (kind === 'shorts') tb.add(bottomM, frustum(V(0, 0.03, 0), V(0, -0.2, 0), 0.09, 0.084, 14));
      }
      tb.done(L.a, 'thigh');
      const sb = k.bin();
      if (kind === 'pants') sb.add(bottomM, frustum(V(0, 0.01, 0), V(0, -L.lb + 0.03, 0), 0.068, 0.062, 14));
      else {
        sb.add(skin, capsule(V(0, 0, 0), V(0, -L.lb + 0.04, 0), 0.055, 12));
        // 小腿肚
        sb.add(skin, ellipsoid([0.06, 0.09, 0.06], V(0, -0.11, -0.01), 10, 8));
        sb.add(sockM, frustum(V(0, -L.lb + 0.07, 0), V(0, -L.lb + 0.0, 0), 0.047, 0.05, 12));
      }
      sb.done(L.b, 'shin');
      // 鞋：照真的鞋楦做——大脚趾那边（内侧）直、小脚趾那边往回收，鞋尖偏向内侧；鞋尖包一块白橡胶；
      // 外侧一道勾（招牌）、鞋带的结和两根带头也偏外侧。穿反了（swapShoes）= 整只鞋左右对调：鞋尖往外撇、勾和结到了里面
      const ss = o.swapShoes ? -s : s;
      const fb = k.bin();
      shoeParts(fb, -ss, { shoeM, soleM, stripeM, laceM });
      fb.done(L.c, 'shoe');
    }
  }

  // 头
  const head = buildHead(k, look, { kid });
  headG.add(head.group);

  // 整体比例
  if (kid) root.scale.setScalar(0.62);
  else if (teen) root.scale.setScalar(0.86);
  else root.scale.setScalar(THREE.MathUtils.clamp(look.height ?? 1, 0.92, 1.08));
  head.group.scale.setScalar(kid ? 1.25 : 1.15);

  const m4 = new THREE.Matrix4();
  const inv = new THREE.Matrix4();
  /** 人像坐标 → 某个组的本地坐标 */
  const figToLocal = (o: THREE.Object3D, p: THREE.Vector3) => {
    root.updateMatrixWorld(true);
    m4.copy(root.matrixWorld);
    const w = p.clone().applyMatrix4(m4);
    inv.copy(o.matrixWorld).invert();
    return w.applyMatrix4(inv);
  };
  const toFig = (o: THREE.Object3D, p = V(0, 0, 0)) => {
    root.updateMatrixWorld(true);
    const w = p.clone().applyMatrix4(o.matrixWorld);
    return w.applyMatrix4(inv.copy(root.matrixWorld).invert());
  };
  /** 两节 IK（在 L.a 的父坐标里解） */
  const solve = (L: Limb, target: THREE.Vector3, pole: THREE.Vector3) => {
    const parent = L.a.parent as THREE.Object3D;
    const T = figToLocal(parent, target);
    const P = figToLocal(parent, target.clone().add(pole)).sub(T);
    const S = L.a.position.clone();
    const d0 = T.clone().sub(S);
    const dist = THREE.MathUtils.clamp(d0.length(), Math.abs(L.la - L.lb) + 0.01, L.la + L.lb - 0.002);
    const dir = d0.normalize();
    const cosA = (L.la * L.la + dist * dist - L.lb * L.lb) / (2 * L.la * dist);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const perp = P.clone().addScaledVector(dir, -P.dot(dir));
    if (perp.lengthSq() < 1e-8) perp.set(0, 0, 1).addScaledVector(dir, -dir.z);
    perp.normalize();
    const E = S.clone()
      .addScaledVector(dir, L.la * cosA)
      .addScaledVector(perp, L.la * sinA);
    const Tc = S.clone().addScaledVector(dir, dist);
    const q1 = new THREE.Quaternion().setFromUnitVectors(Y, E.clone().sub(S).normalize());
    L.a.quaternion.copy(q1);
    const fd = Tc.clone().sub(E).normalize().applyQuaternion(q1.clone().invert());
    L.b.quaternion.setFromUnitVectors(Y, fd);
    L.c.quaternion.identity();
  };
  const rig: Rig = {
    root,
    body,
    hips,
    spine,
    neck,
    headG,
    head,
    arm,
    leg,
    grip,
    hand(side, kind) {
      const hg = handGroups[side];
      hg.open.visible = kind === 'open';
      hg.fist.visible = kind !== 'open';
    },
    mats: { shirt: shirtM, skin, bottom: bottomM },
    meshes: { shirt: shirtMeshes, skinArms },
    pockets,
    rest() {
      body.position.set(0, 0, 0);
      body.rotation.set(0, 0, 0);
      hips.rotation.set(0, 0, 0);
      spine.rotation.set(0, 0, 0);
      spine.position.set(0, DIM.spine, 0);
      neck.rotation.set(0, 0, 0);
      headG.rotation.set(0, 0, 0);
      for (const side of ['R', 'L'] as Side[]) {
        const s = SX[side];
        const A = arm[side];
        A.a.rotation.set(0.04, 0, s * 0.13);
        A.b.rotation.set(-0.16, 0, 0);
        A.c.rotation.set(0, 0, 0);
        const G = leg[side];
        G.a.rotation.set(0, 0, s * 0.02);
        G.b.rotation.set(0, 0, 0);
        G.c.rotation.set(0, 0, -s * 0.02);
        rig.hand(side, 'open');
      }
    },
    reach(side, target, pole) {
      solve(arm[side], target, pole);
    },
    step(side, target, pole = V(0, 0, 1)) {
      solve(leg[side], target, pole);
    },
    toFig,
    kid,
  };
  rig.rest();
  return rig;
}
