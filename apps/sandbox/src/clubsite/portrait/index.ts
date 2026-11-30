// 近景人像（ART-PORTRAIT，2026-11-29）：只在专门的一幕（host.stage，docs/lab/2026-11-26-stier/integ4.md）里用的高细节人。
// 世界里的 Q 版人（clubsite/people）不动；这里按同一个人的演员表长相（CastLook：肤色、发色发型、帽子、眼镜、胡子、衣服颜色、身高胖瘦）
// 另建一个比例正常一点的人：脸上有眼睛、眉毛、嘴（六种表情），身上、手里的"线索"一眼看得出（门诊、前台的玩法要读的，不写字）。
//
//   const p = makePortrait(ctx, look, { clues: ['rub'], racket: facts });
//   s.spin.add(p.root);          // 摆进一幕；p.root.userData.update 每帧自己走（呼吸、眨眼、揉、汗往下掉）
//   p.expr('happy');             // 换表情
//   p.wear('sleeve');            // 递过去的东西戴上（护肘、肌贴、绷带、冰袋、毛巾），不是戴的就拿在左手
//
// 线索 → 怎么画（表在 integ4.md「近景人像」）。表情不给就按线索挑（疼的 → pain、汗 / 渴 → tired……）。
// 和世界里的人一样的接口：userData.pose(名字, phase)（idle / walk / forehand：录像、跑步机那两幕用）、名字叫 armL.hand / armR.hand 的手组、
// 名字叫 racket 的拍子组。
import * as THREE from 'three';
import { CLOTH, SKIN } from '../cast/colors';
import type { CastLook, Cloth } from '../cast/types';
import type { AssetCtx } from '../render/ctx';
import { buildFigure, DIM, KNUCKLE_Z, type Rig, type Side, SX } from './figure';
import {
  bottleGeo,
  dropMesh,
  duffelGeo,
  iceGeo,
  markGeo,
  neckTowelGeo,
  type RacketLook,
  racketBagGeo,
  racketGeo,
  sleeveGeo,
  sleeveLowGeo,
  strapsGeo,
  suitcaseGeo,
  sweatMat,
  tapeGeo,
  wetGeo,
  wrapGeo,
} from './gear';
import { type Expr, HC, onHeadPos } from './head';
import { CLOTH_O, capsule, ellipsoid, pkit, rbox, SKIN_O, SMALL_O, tintRamp, V } from './kit';

export type { RacketLook } from './gear';
export type { Expr } from './head';
export { EXPRS } from './head';

/**
 * 线索（玩法要读的样子）：
 *   门诊：rub 揉 / 托着右肘 · sleeve 戴着护肘 · tape 前臂贴着肌贴 · knuckle 攥拍攥得指节发白 · wrap 手腕绑着绷带 · red 晒得脸通红
 *         · sweat 大汗（汗珠 + 衣服湿了几片）· limp 一瘸一拐（右脚踮着、手按着大腿）· cramp 抽筋（弯腰抓着小腿）· shake 拍子震手（右手直抖）
 *         · show 把拍子举起来给你看（拍面朝你：断线、起毛、没避震器）
 *   前台：wet 一头湿发 + 冒汗 · bottle 倒提着空水瓶往嘴里控 · bag 背着拍包 · case 拖着拉杆箱 · duffel 斜挎旅行包 · kid 牵着孩子 · pal 带着球友
 *         · search 手搭凉棚找东西 · shoes 球鞋左右穿反了
 */
export type Clue =
  | 'rub'
  | 'sleeve'
  | 'tape'
  | 'knuckle'
  | 'wrap'
  | 'red'
  | 'sweat'
  | 'limp'
  | 'cramp'
  | 'shake'
  | 'show'
  | 'wet'
  | 'bottle'
  | 'bag'
  | 'case'
  | 'duffel'
  | 'kid'
  | 'pal'
  | 'search'
  | 'shoes';

export interface PortraitOpts {
  clues?: readonly Clue[];
  /** 手里拿着的拍子（右手；揉手肘 / 抽筋时靠在腿边，跛的时候左手拿）；null = 空手 */
  racket?: RacketLook | null;
  expr?: Expr;
  /** 箱子大不大（case） */
  big?: boolean;
  /** 东西的颜色（拍包、箱子；默认演员表的招牌色） */
  color?: Cloth;
}

export interface Portrait {
  root: THREE.Group;
  rig: Rig;
  /** 拍子组（名字 racket；查拍子的部件在里面）；没拿 = null */
  racket: THREE.Group | null;
  expr(e: Expr): void;
  /** 递过去的东西：戴上 / 搭上 / 拿在左手。返回放好的那个对象 */
  wear(item: string, obj?: THREE.Object3D): THREE.Object3D | null;
  /** 摆在身边的人（孩子 / 球友） */
  pals: THREE.Group[];
  clues: readonly Clue[];
  /** 摆到第 t 秒的样子（一般不用调：root.userData.update 每帧自己走） */
  tick(t: number): void;
}

/** 线索没说表情时：疼的 pain、热 / 汗 / 渴 tired、找东西 / 东西坏了 blank、背包来打球 happy */
function exprFor(clues: readonly Clue[]): Expr {
  const has = (c: Clue) => clues.includes(c);
  if (has('rub') || has('limp') || has('cramp')) return 'pain';
  if (has('knuckle') || has('shake')) return 'cross';
  if (has('red') || has('sweat') || has('wet') || has('bottle')) return 'tired';
  if (has('search') || has('show')) return 'blank';
  if (has('bag') || has('kid') || has('pal')) return 'happy';
  return 'calm';
}

const ROLE_COLORS: Cloth[] = ['navy', 'red', 'teal', 'purple', 'orange', 'blue', 'charcoal'];

/** 建一个人像 */
export function makePortrait(ctx: AssetCtx, look: CastLook, o: PortraitOpts = {}): Portrait {
  const k = pkit(ctx);
  const clues = o.clues ?? [];
  const has = (c: Clue) => clues.includes(c);
  // 胳膊上的线索：袖子卷起来（长袖的人也露出前臂和肘）
  const armClue = (['rub', 'sleeve', 'tape', 'wrap', 'knuckle'] as Clue[]).some(has);
  const rig = buildFigure(k, armClue ? { ...look, longSleeves: false } : look, { swapShoes: has('shoes') });
  const { root, arm, leg, spine, head } = rig;
  const stout = THREE.MathUtils.clamp(look.stout ?? 1, 0.9, 1.32);
  const zs = 0.64 * (0.85 + stout * 0.15);
  const color: Cloth =
    o.color ??
    (look.accent && look.accent !== look.shirt ? look.accent : (ROLE_COLORS.find((c) => c !== look.shirt) ?? 'navy'));
  const anims: ((t: number) => void)[] = [];
  const pals: THREE.Group[] = [];
  root.userData.isPortrait = true;

  // ── 定位：目标点都挂在骨骼上（比例变了也跟着走） ──
  /** 脊（腰）坐标的点 → 人像坐标 */
  const sp = (x: number, y: number, z: number) => rig.toFig(spine, V(x, y, z));
  /** 脸上（相对头中心 x, y，沿法线往外 lift）→ 人像坐标 */
  const face = (x: number, y: number, lift = 0) => rig.toFig(head.group, onHeadPos(x, y, lift));
  /** 手组朝向：手指 → fingers、手背 → back（人像坐标的方向） */
  const orient = (side: Side, fingers: THREE.Vector3, back: THREE.Vector3) => {
    const s = SX[side];
    const c = arm[side].c;
    const yv = fingers.clone().normalize().multiplyScalar(-1);
    const xv = back.clone().multiplyScalar(s);
    xv.addScaledVector(yv, -xv.dot(yv)).normalize();
    const zv = xv.clone().cross(yv).normalize();
    const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xv, yv, zv));
    root.updateMatrixWorld(true);
    const parentQ = new THREE.Quaternion();
    (c.parent as THREE.Object3D).getWorldQuaternion(parentQ);
    const rootQ = new THREE.Quaternion();
    root.getWorldQuaternion(rootQ);
    c.quaternion.copy(parentQ.invert().multiply(rootQ).multiply(want));
  };

  /** 手组朝向：手的 z（拳心穿过去的方向：拍柄、瓶身）→ along，手背 → back */
  const orientZ = (side: Side, along: THREE.Vector3, back: THREE.Vector3) => {
    const s = SX[side];
    const zv = along.clone().normalize();
    const xv = back.clone().multiplyScalar(s);
    xv.addScaledVector(zv, -xv.dot(zv)).normalize();
    const yv = zv.clone().cross(xv).normalize();
    orient(side, yv.multiplyScalar(-1), xv.multiplyScalar(s));
  };

  /** 让手里某一点（obj 上的 local 点）落到 target：IK 的目标按误差挪两三回 */
  const reachPoint = (
    side: Side,
    obj: THREE.Object3D,
    local: THREE.Vector3,
    target: THREE.Vector3,
    pole: THREE.Vector3,
    turn: () => void,
  ) => {
    const w = target.clone();
    for (let i = 0; i < 3; i++) {
      rig.reach(side, w, pole);
      turn();
      const at = rig.toFig(obj, local);
      w.add(target.clone().sub(at));
    }
  };

  /** 漫画记号永远正对镜头（‹ › 转到侧面也看得见）：抵掉父级的转动，再绕 z 转 rotZ */
  const qTmp = new THREE.Quaternion();
  const billboard = (o: THREE.Object3D, rotZ = 0) => {
    (o.parent as THREE.Object3D).getWorldQuaternion(qTmp);
    o.quaternion.copy(qTmp.invert()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rotZ));
  };

  // ── 拍子 ──
  let racket: THREE.Group | null = null;
  /** 拍子在哪只手：揉手肘、抽筋 = 靠在右腿边；跛 = 左手 */
  const racketSide: Side | null = o.racket ? (has('limp') ? 'L' : has('rub') || has('cramp') ? null : 'R') : null;
  if (o.racket) {
    racket = racketGeo(k, o.racket);
    if (racketSide) {
      // 拳头里：拍柄沿手的 z 穿过去，拍面朝手背那一面
      const s = SX[racketSide];
      // 攥得指节发白的那位：拳面（指节）朝你，拍面也朝你
      if (has('knuckle'))
        racket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)));
      else racket.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, s, 0), V(0, 0, 1), V(s, 0, 0)));
      rig.grip[racketSide].add(racket);
    } else {
      // 靠在右腿边：拍头着地、拍柄歪向腿
      racket.rotation.set(0, 0.25, Math.PI - 0.18);
      racket.position.set(-0.3, 0.66, 0.12);
      root.add(racket);
    }
  }

  // ── 姿势：每帧从静止姿势起，按线索覆盖 ──
  const poseFns: ((t: number) => void)[] = [];
  /** 拿拍子的手：平时垂在身边、拍头朝下（拍面朝镜头）；show = 举到身侧给你看（拍头朝上、往外歪，不挡脸）；knuckle = 攥着举在胸前 */
  const holdRacket = (side: Side, t: number) => {
    const s = SX[side];
    const jit = has('shake') && side === 'R' ? Math.sin(t * 55) * 0.01 : 0;
    if (has('show')) {
      rig.reach(side, sp(s * 0.36, 0.2, 0.22), V(s * 0.8, -0.6, -0.3));
      orientZ(side, V(s * 0.3, 1, 0), V(0, 0, 1));
    } else if (has('knuckle')) {
      rig.reach(side, sp(s * 0.1 + jit, 0.16, 0.3), V(s * 0.8, -0.6, -0.3));
      orientZ(side, V(s * 0.6, 1, 0), V(s, 0, -0.25));
    } else {
      rig.reach(
        side,
        sp(s * 0.31 + jit, -0.1 + (has('shake') ? 0.14 : 0), 0.1 + (has('shake') ? 0.12 : 0)),
        V(s * 0.6, -0.4, -0.6),
      );
      orientZ(side, V(s * 0.12, -1, 0.05), V(0, 0, 1));
    }
    rig.hand(side, 'fist');
  };
  if (racketSide) poseFns.push((t) => holdRacket(racketSide, t));

  // 揉手肘：身子侧过来一点，右臂弯着、肘往外支；左手捂着右肘一圈圈地揉
  const elbowAt = () => rig.toFig(arm.R.b);
  if (has('rub')) {
    poseFns.push((t) => {
      // 右臂折起来（手到胸口、肘尖朝下往外支出来，一个清楚的拐角），左手从下面托着肘、一圈圈地揉；头歪向疼的那边
      rig.body.rotation.y = -0.22;
      rig.headG.rotation.set(0.18, -0.2, -0.16);
      rig.reach('R', sp(-0.04, 0.34, 0.2), V(-0.7, -1, 0.1));
      orient('R', V(0.4, 0.5, 0.2), V(0, 0.2, 1));
      rig.hand('R', 'fist');
      const e = elbowAt();
      const r = 0.014;
      rig.reach('L', e.add(V(0.03 + Math.cos(t * 6) * r, -0.06 + Math.sin(t * 6) * r, 0.07)), V(0.6, -1, 0.1));
      orient('L', V(-0.9, 0.3, 0.2), V(0, -0.6, 1));
      rig.hand('L', 'open');
    });
  }
  // 抽筋：侧过身来（看得见腿往前伸）、弯腰、右手抓着小腿
  if (has('cramp')) {
    poseFns.push((t) => {
      rig.body.rotation.y = -0.75;
      rig.body.position.y = -0.06;
      rig.hips.rotation.x = 0.12;
      spine.rotation.x = 0.42;
      rig.step('R', V(-0.12, 0.1, 0.24), V(0, 0.2, 1));
      rig.step('L', V(0.1, 0.13, -0.08), V(0, 0, 1));
      leg.R.c.rotation.x = -0.4 + Math.sin(t * 20) * 0.03;
      const calf = rig.toFig(leg.R.b, V(0, -0.12, 0.05));
      rig.reach('R', calf.add(V(-0.05, 0.02, 0.05)), V(-1, 0.3, 0));
      orient('R', V(0.2, -1, 0), V(-1, 0, 0.3));
      rig.reach('L', rig.toFig(leg.R.a, V(0.05, -0.26, 0.08)), V(1, 0.3, 0));
      orient('L', V(-0.3, -1, 0), V(0, 0, 1));
      rig.headG.rotation.set(-0.45, 0.55, 0.05);
    });
  }
  // 跛：重心压在左腿，右脚踮着、膝盖往前，右手按着大腿
  if (has('limp')) {
    poseFns.push((t) => {
      const sway = Math.sin(t * 2.2) * 0.008;
      rig.body.position.set(0.05 + sway, -0.025, 0);
      rig.body.rotation.z = 0.07;
      spine.rotation.z = -0.12;
      rig.step('L', V(0.12, 0.08, 0), V(0, 0, 1));
      rig.step('R', V(-0.16, 0.18, 0.08), V(0, 0.1, 1));
      leg.R.c.rotation.x = 0.55;
      rig.reach('R', rig.toFig(leg.R.a, V(-0.02, -0.2, 0.1)), V(-1, 0.2, -0.3));
      orient('R', V(0.1, -1, 0.3), V(0, 0.3, 1));
      rig.headG.rotation.set(0.12, 0, 0.1);
    });
  }
  // 拍子震手：右手直抖，左手扶着右手腕
  if (has('shake')) {
    poseFns.push((t) => {
      const w = rig.toFig(arm.R.c, V(0, 0.05, 0));
      rig.reach('L', w.add(V(0.06, -0.02, 0.05 + Math.sin(t * 55) * 0.005)), V(0.5, -1, 0));
      orient('L', V(-1, 0, 0.2), V(0, 0, 1));
    });
  }
  // 晒伤：左手在脸边扇风
  if (has('red')) {
    poseFns.push((t) => {
      const f = Math.sin(t * 12);
      rig.reach('L', face(0.24, -0.2, 0.1).add(V(0.04, f * 0.012, 0.02)), V(1, -0.4, -0.2));
      orient('L', V(-0.1, 1, 0), V(f * 0.5, 0, 1));
      rig.headG.rotation.set(-0.1, -0.1, 0);
    });
  }
  // 一头湿发（要毛巾）：两手在胸前拧一条湿透的小毛巾，水往下滴
  if (has('wet')) {
    const tw = new THREE.Group();
    tw.name = 'soaked-towel';
    const tb = k.bin();
    const tm = k.m('clothBlue', [0xc8d8ec, 0x98aacc, 0x56628e], { ...CLOTH_O, convex: 0.3 });
    const stripe = k.m('clothBlue', [0x9ab0d8, 0x6a7eb0, 0x3a4678], CLOTH_O);
    tb.add(tm, capsule(V(-0.11, 0, 0), V(0.11, 0, 0), 0.032, 10));
    for (let i = -4; i <= 4; i++)
      tb.add(
        stripe,
        new THREE.TorusGeometry(0.033, 0.006, 4, 10)
          .rotateY(Math.PI / 2)
          .rotateZ(0.5)
          .translate(i * 0.024, 0, 0),
      );
    tb.done(tw, 'soaked-towel');
    root.add(tw);
    const drips: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const d = dropMesh(k, 0.011 + i * 0.002);
      d.rotation.z = Math.PI;
      root.add(d);
      drips.push(d);
    }
    poseFns.push((t) => {
      const at = sp(0, 0.2, 0.3);
      tw.position.copy(at);
      tw.rotation.set(0, 0, Math.sin(t * 5) * 0.08);
      rig.reach('R', at.clone().add(V(-0.12, 0, 0)), V(-1, -0.6, -0.3));
      orient('R', V(1, 0, 0.1), V(0, Math.sin(t * 5) * 0.5, 1));
      rig.reach('L', at.clone().add(V(0.12, 0, 0)), V(1, -0.6, -0.3));
      orient('L', V(-1, 0, 0.1), V(0, -Math.sin(t * 5) * 0.5, 1));
      rig.hand('R', 'fist');
      rig.hand('L', 'fist');
      rig.headG.rotation.set(0.12, 0, 0.05);
      drips.forEach((d, i) => {
        const ph = (t * 1.3 + i * 0.33) % 1;
        d.position.set(at.x - 0.04 + i * 0.04, at.y - 0.05 - ph * 0.5, at.z);
        d.visible = ph < 0.9;
      });
    });
  }
  // 大汗：左手背抹脑门
  if (has('sweat') && !has('wet') && !has('red') && !has('bottle') && !has('cramp')) {
    poseFns.push((t) => {
      const sw = Math.sin(t * 3) * 0.025;
      rig.reach('L', face(0.22, -0.02, 0.14).add(V(sw, 0, 0)), V(1, -0.4, 0));
      orient('L', V(-0.75, 0.6, 0.1), V(0, 0.1, 1));
      rig.headG.rotation.set(-0.06, 0, 0.06);
    });
  }
  // 渴：右手倒提空水瓶往嘴里控，头往后仰
  let bottle: THREE.Group | null = null;
  let drop: THREE.Mesh | null = null;
  if (has('bottle')) {
    bottle = bottleGeo(k);
    // 瓶子沿拳头的 z：瓶底 → +z，瓶口 → −z
    bottle.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 0, 1));
    bottle.scale.setScalar(1.3);
    rig.grip.R.add(bottle);
    drop = dropMesh(k, 0.011);
    drop.rotation.z = Math.PI;
    root.add(drop);
    poseFns.push((t) => {
      rig.headG.rotation.set(-0.32, 0.1, 0.04);
      // 瓶口对着嘴、瓶底朝上偏外；手腕一抖一抖
      const sh = Math.sin(t * 9) * 0.06;
      const mouth = face(-0.03, -0.1, 0.03);
      reachPoint('R', bottle as THREE.Group, V(0, -0.15, 0), mouth, V(-1, -0.6, -0.2), () =>
        orientZ('R', V(-0.85, 0.5 + sh, 0.12), V(0, 0, 1)),
      );
      rig.hand('R', 'fist');
      rig.reach('L', sp(0.3, 0.05, 0.1), V(0.6, -0.6, -0.4));
    });
  }
  // 背拍包：右手大拇指勾着肩带
  if (has('bag')) {
    poseFns.push(() => {
      rig.reach('R', sp(-0.1, 0.28, 0.2), V(-1, -0.5, -0.2));
      orient('R', V(0.3, -1, 0), V(-0.3, 0, 1));
    });
  }
  // 拖箱子：右手握着拉杆，箱子在右后方
  let suitcase: THREE.Group | null = null;
  if (has('case')) {
    suitcase = suitcaseGeo(k, color, !!o.big);
    const hgt = suitcase.userData.height as number;
    const lean = 0.3;
    const handle = V(-0.4, Math.cos(lean) * hgt + 0.01, -0.04);
    suitcase.position.copy(handle);
    suitcase.rotation.set(-lean, 0.35, 0);
    root.add(suitcase);
    poseFns.push(() => {
      rig.reach('R', handle.clone().add(V(0.0, 0.055, 0)), V(-0.5, -0.5, -1));
      orient('R', V(0.2, -1, 0), V(-0.3, 0, 1));
      rig.hand('R', 'fist');
      rig.headG.rotation.set(0, 0, 0.04);
    });
  }
  // 牵着孩子：左手往下伸，孩子在左边举着右手
  if (has('kid')) {
    const kid = makePortrait(ctx, companionLook(look, 'kid'), {
      expr: 'happy',
      racket: { str: 'multi', wear: 'new', grip: 'small', damp: true, frame: 'ok', color: 'yellow' },
    });
    kid.root.position.set(0.46, 0, 0.12);
    kid.root.rotation.y = -0.3;
    kid.root.name = 'stage-pal';
    root.add(kid.root);
    pals.push(kid.root);
    kid.root.userData.update = undefined;
    poseFns.push((t) => {
      rig.reach('L', V(0.31, 0.72, 0.13), V(1, -0.2, -0.3));
      orient('L', V(0.1, -1, 0.2), V(1, 0, 0.3));
      rig.headG.rotation.set(0.12, 0.3, 0.04);
      kid.tick(t);
      const kp = kid.rig;
      root.updateMatrixWorld(true);
      const handW = rig.toFig(arm.L.c, V(0, -0.07, 0));
      const inKid = kid.root.worldToLocal(root.localToWorld(handW));
      kp.reach('R', inKid.multiplyScalar(1).add(V(0.0, -0.03, 0.0)), V(-1, -0.4, -0.2));
      kp.headG.rotation.set(-0.25, -0.35, 0);
    });
  }
  // 带着球友：后面一个扛着拍子的人；他自己左手往后一指
  if (has('pal')) {
    const pal = makePortrait(ctx, companionLook(look, 'pal'), {
      expr: 'happy',
      racket: { str: 'poly', wear: 'new', grip: 'ok', damp: true, frame: 'ok', color: 'blue' },
    });
    pal.root.position.set(0.52, 0, -0.45);
    pal.root.rotation.y = -0.35;
    pal.root.name = 'stage-pal';
    root.add(pal.root);
    pals.push(pal.root);
    poseFns.push(() => {
      rig.reach('L', sp(0.33, 0.3, -0.06), V(1, -0.3, -0.2));
      orient('L', V(0.6, 0, -0.8), V(0, 1, 0));
      rig.headG.rotation.set(0, 0.15, 0);
    });
  }
  // 旅行包：斜挎在右胯，右手搭着包
  if (has('duffel')) {
    const d = duffelGeo(k, color);
    root.add(d);
    const sb = k.bin();
    const c = CLOTH[color];
    const sm = k.m('clothBlue', [c[1], c[2], c[2]], SMALL_O);
    const strapG = new THREE.Group();
    spine.add(strapG);
    const pts = [
      V(-0.3, 0.05, 0.04),
      V(-0.18, 0.2, 0.15 * stout),
      V(0.0, 0.33, 0.14 * stout),
      V(0.12, 0.44, 0.07),
      V(0.14, 0.46, -0.04),
      V(0.08, 0.38, -0.14),
      V(-0.1, 0.12, -0.15),
    ];
    sb.add(sm, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.016, 6, false));
    sb.done(strapG, 'duffel-strap');
    poseFns.push(() => {
      const at = sp(-0.32, -0.08, 0.06);
      d.position.copy(at);
      d.rotation.set(0, 0.25, 0.1);
      rig.reach('R', sp(-0.27, 0.04, 0.17), V(-1, -0.5, -0.2));
      orient('R', V(0.2, -1, 0.1), V(-0.2, 0, 1));
    });
  }
  // 找东西：两个裤兜翻出来（白兜布耷拉在外面）、两手一摊、头一歪："……"
  if (has('search')) {
    const pm = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], { ...SMALL_O, convex: 0.3 });
    const pb = k.bin();
    const zs2 = 0.7 * (0.85 + stout * 0.15);
    for (const s2 of [-1, 1]) {
      const x = s2 * 0.172 * stout;
      pb.add(pm, rbox(0.04, 0.12, 0.1, V(x + s2 * 0.02, -0.08, 0.035 * zs2), 0.016));
    }
    pb.done(rig.hips, 'pockets');
    poseFns.push((t) => {
      const b = Math.sin(t * 2) * 0.012;
      for (const side of ['R', 'L'] as Side[]) {
        const s2 = SX[side];
        rig.reach(side, sp(s2 * 0.4, 0.12 + b, 0.18), V(s2 * 0.3, -1, -0.4));
        orient(side, V(s2 * 0.8, 0.1, 0.4), V(0, -1, 0.2));
        rig.hand(side, 'open');
      }
      rig.headG.rotation.set(0.05, 0, 0.18);
      spine.position.y = DIM.spine + 0.01 + b * 0.5;
    });
  }
  // 球鞋左右穿反：两只鞋左右对调（鞋头的鼓包朝外、外侧的条纹到了里面），脚尖往外撇，低头看着
  if (has('shoes')) {
    for (const side of ['R', 'L'] as Side[])
      for (const m of leg[side].c.children) if (m.name === 'shoe') m.scale.x = -1;
    poseFns.push(() => {
      for (const side of ['R', 'L'] as Side[]) {
        leg[side].c.rotation.y = SX[side] * 0.45;
        leg[side].a.rotation.z = SX[side] * 0.09;
      }
      rig.headG.rotation.set(0.3, 0, 0);
    });
  }

  // ── 身上的东西 ──
  const worn = new Set<string>();
  const putSleeve = () => {
    if (worn.has('sleeve')) return;
    worn.add('sleeve');
    arm.R.b.add(sleeveGeo(k, 0.09));
    arm.R.b.add(sleeveLowGeo(k, 0.08));
  };
  const putTape = () => {
    if (worn.has('tape')) return;
    worn.add('tape');
    arm.R.b.add(tapeGeo(k, SX.R, arm.R.lb));
  };
  const putWrap = () => {
    if (worn.has('wrap')) return;
    worn.add('wrap');
    arm.R.b.add(wrapGeo(k, arm.R.lb));
  };
  if (has('sleeve')) putSleeve();
  if (has('tape')) putTape();
  if (has('wrap')) putWrap();

  // 指节发白：拍子那只手的指节换成发白的一排 + 指缝的红印 + 手背两道筋；手抖、两边抖的弧线
  if (has('knuckle')) {
    const side: Side = racketSide ?? 'R';
    const s = SX[side];
    const pale = k.m('clothWhite', [0xffffff, 0xf8eee8, 0xc4b0bc], {
      ...SMALL_O,
      lightUp: 1,
      bands: [-1.5, -0.9],
      edge: 0.5,
    });
    const b = k.bin();
    for (const z of KNUCKLE_Z) b.add(pale, ellipsoid([0.0175, 0.018, 0.0145], V(s * 0.018, -0.088, z), 10, 8));
    // 指节之间攥出来的红印、手背两道绷着的筋
    const tendon = k.m('skinLight', tintRamp(SKIN[look.skin], 0xffffff, 0.4), SMALL_O);
    void tendon;
    const fistG = arm[side].c.getObjectByName('hand-fist');
    if (fistG) b.done(fistG, 'tell-knuckle');
    const mk = markGeo(k, 'shake');
    mk.name = 'tell-shake';
    root.add(mk);
    anims.push((t) => {
      arm[side].c.rotation.z += Math.sin(t * 50) * 0.03;
      const p = rig.toFig(arm[side].c, V(0, -0.06, 0));
      mk.position.set(p.x, p.y, p.z + 0.08);
      billboard(mk);
    });
  }
  if (has('shake')) {
    const mk = markGeo(k, 'shake');
    mk.name = 'tell-shake';
    root.add(mk);
    anims.push((t) => {
      const p = rig.toFig(arm.R.c, V(0, -0.05, 0));
      mk.position.set(p.x, p.y, p.z + 0.1);
      billboard(mk);
      mk.scale.setScalar(1 + Math.sin(t * 20) * 0.08);
    });
  }
  // 疼的地方一跳一跳的红线：肘（揉）、脚踝（跛）、小腿（抽筋）
  const throb = (at: () => THREE.Vector3, rot: number, dx: number) => {
    const mk = markGeo(k, 'throb');
    mk.name = 'tell-throb';
    root.add(mk);
    anims.push((t) => {
      const e = at();
      mk.position.set(e.x + dx, e.y, e.z + 0.1);
      billboard(mk, rot);
      mk.scale.setScalar(1 + Math.max(0, Math.sin(t * 7)) * 0.25);
    });
  };
  if (has('rub')) throb(() => elbowAt().add(V(-0.02, -0.02, 0)), Math.PI * 0.85, -0.03);
  if (has('limp')) throb(() => rig.toFig(leg.R.b, V(0, 0, 0.03)), Math.PI * 0.8, -0.05);
  if (has('cramp')) throb(() => rig.toFig(leg.R.b, V(0, -0.12, 0)), Math.PI * 0.85, -0.07);

  // 晒伤 / 脸通红：脸红、胳膊脖子也红，头顶冒热气
  if (has('red')) {
    head.flush(true);
    const burnt = k.m('skinLight', tintRamp(SKIN[look.skin], 0xf04848, 0.42), SKIN_O);
    for (const m of rig.meshes.skinArms) m.material = burnt;
    const neckM = rig.neck.getObjectByName('neck') as THREE.Mesh | undefined;
    if (neckM) neckM.material = burnt;
    const heat = markGeo(k, 'heat');
    heat.name = 'tell-heat';
    head.group.add(heat);
    anims.push((t) => {
      const ph = (t * 0.7) % 1;
      heat.position.set(0, HC.y + 0.29 + ph * 0.06, 0.04);
      heat.scale.set(1, 0.8 + ph * 0.4, 1);
      billboard(heat);
      heat.visible = ph < 0.85;
    });
  }
  // 大汗：头上几颗大汗珠、往外甩的汗、衣服湿了几片（腋下、领口往下、后背）
  if (has('sweat') || has('wet')) {
    const sm = sweatMat(k);
    for (const [x, y, r] of [
      [-0.12, 0.1, 0.02],
      [0.15, 0.03, 0.024],
      [-0.18, -0.07, 0.018],
      [0.05, 0.14, 0.016],
    ] as const) {
      const d = dropMesh(k, r, sm);
      d.position.copy(onHeadPos(x, y, 0.008));
      head.group.add(d);
    }
    const flying: { m: THREE.Mesh; s: number; ph: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const d = dropMesh(k, 0.018 + (i % 2) * 0.006, sm);
      head.group.add(d);
      flying.push({ m: d, s: i % 2 ? 1 : -1, ph: i * 0.27 });
    }
    anims.push((t) => {
      for (const f of flying) {
        const p = (t * 0.9 + f.ph) % 1;
        f.m.position.set(f.s * (0.24 + p * 0.12), HC.y + 0.12 - p * p * 0.35, 0.05 + p * 0.06);
        f.m.rotation.z = f.s * (0.5 + p * 0.8);
        f.m.visible = p < 0.9;
      }
    });
    spine.add(wetGeo(k, look.shirt, stout, zs));
  }
  if (has('wet')) head.wetHair(true);

  // 拍包背在背上 + 肩带
  if (has('bag')) {
    const bag = racketBagGeo(k, color);
    bag.position.set(-0.05, 0.18, -0.13 * stout - 0.1);
    bag.rotation.set(0.06, 0, 0.32);
    spine.add(bag);
    spine.add(strapsGeo(k, color, stout));
  }

  head.expr(o.expr ?? exprFor(clues));

  // ── 每帧：静止姿势 → 线索的姿势 → 呼吸、眨眼、动画 ──
  let pose: { name: string; ph: number } | null = null;
  const tick = (t: number) => {
    rig.rest();
    if (pose) poseNamed(rig, pose.name, pose.ph, racket);
    else for (const f of poseFns) f(t);
    // 呼吸（累的人喘得快）
    const fast = head.now === 'tired' ? 1.6 : 0.6;
    const br = Math.sin(t * fast * Math.PI * 2);
    spine.scale.set(1 + br * 0.006, 1 + br * 0.008, 1 + br * 0.01);
    head.pant((br + 1) / 2);
    // 眨眼（每 3.7 秒一次）
    const bt = t % 3.7;
    head.blink(bt > 3.58 ? Math.sin(((bt - 3.58) / 0.12) * Math.PI) : 0);
    if (!pose) for (const a of anims) a(t);
    if (drop && bottle) {
      const p = root.worldToLocal(bottle.localToWorld(V(0, -0.16, 0)));
      const ph = (t * 1.4) % 1;
      drop.position.set(p.x, p.y - ph * 0.1, p.z);
      drop.visible = ph < 0.8;
    }
  };
  let time = 0;
  root.userData.update = (dt: number) => {
    time += Math.min(0.1, dt);
    tick(time);
  };
  root.userData.pose = (name: string, ph = 0) => {
    pose = name === 'idle' ? null : { name, ph };
    tick(time);
  };
  root.userData.setProp = (name: string | null) => {
    if (racket) racket.visible = name === 'racket';
  };
  tick(0.6);

  const portrait: Portrait = {
    root,
    rig,
    racket,
    expr: (e) => head.expr(e),
    pals,
    clues,
    tick,
    wear(item, obj) {
      if (item === 'sleeve') {
        putSleeve();
        return arm.R.b;
      }
      if (item === 'tape') {
        putTape();
        return arm.R.b;
      }
      if (item === 'wrap') {
        putWrap();
        return arm.R.b;
      }
      if (item === 'towel') {
        const tw = neckTowelGeo(k, stout);
        spine.add(tw);
        return tw;
      }
      if (item === 'ice') {
        const ice = iceGeo(k);
        rig.neck.add(ice);
        ice.position.set(0, 0.03, -0.075);
        ice.rotation.x = -0.2;
        return ice;
      }
      if (obj) {
        obj.position.set(0, -0.08, 0.06);
        arm.L.c.add(obj);
        return obj;
      }
      return null;
    },
  };
  root.userData.portrait = portrait;
  return portrait;
}

/** 录像室 / 跑步机：几个整段姿势（phase 0..1） */
function poseNamed(rig: Rig, name: string, ph: number, racket: THREE.Group | null) {
  const { arm, leg, spine } = rig;
  if (name === 'walk' || name === 'run') {
    // 侧着跑：腿前后摆、手臂反着摆、膝盖弯
    const a = Math.sin(ph * Math.PI * 2);
    const run = name === 'run' ? 1 : 0.7;
    leg.R.a.rotation.x = -a * 0.55 * run;
    leg.L.a.rotation.x = a * 0.55 * run;
    leg.R.b.rotation.x = Math.max(0, a) * 0.9 * run + 0.15;
    leg.L.b.rotation.x = Math.max(0, -a) * 0.9 * run + 0.15;
    arm.R.a.rotation.set(a * 0.6 * run, 0, -0.1);
    arm.L.a.rotation.set(-a * 0.6 * run, 0, 0.1);
    arm.R.b.rotation.x = -1.1;
    arm.L.b.rotation.x = -1.1;
    rig.body.position.y = Math.abs(Math.cos(ph * Math.PI * 2)) * 0.03 - 0.02;
    spine.rotation.x = 0.08;
    rig.hand('R', 'fist');
    rig.hand('L', 'fist');
    if (racket) racket.visible = false;
    return;
  }
  if (name === 'forehand') {
    // 正手：引拍（0..0.45）→ 击球（0.55）→ 随挥（0.55..1）
    const back = ph < 0.45 ? ph / 0.45 : 1 - Math.min(1, (ph - 0.45) / 0.15);
    const fwd = ph < 0.45 ? 0 : Math.min(1, (ph - 0.45) / 0.35);
    const turn = back * 0.7 - fwd * 0.6;
    spine.rotation.y = -turn;
    rig.hips.rotation.y = -turn * 0.5;
    rig.headG.rotation.y = turn * 0.6;
    const swing = THREE.MathUtils.lerp(0.9, -1.6, fwd) * (ph < 0.45 ? back : 1);
    arm.R.a.rotation.set(-0.2, swing, -0.9);
    arm.R.b.rotation.set(-0.5, 0, 0);
    arm.L.a.rotation.set(-0.9 * (1 - fwd), 0, 0.5);
    arm.L.b.rotation.x = -0.6;
    leg.R.a.rotation.set(0.1, 0, -0.08);
    leg.L.a.rotation.set(-0.15, 0, 0.12);
    leg.R.b.rotation.x = 0.25;
    leg.L.b.rotation.x = 0.2;
    rig.body.position.y = -0.04;
    rig.hand('R', 'fist');
    if (racket) racket.visible = true;
  }
}

/** 孩子 / 球友的长相：孩子随大人的肤色发色，衣服换一种；球友换个人 */
export function companionLook(look: CastLook, kind: 'kid' | 'pal'): CastLook {
  const shirts: Cloth[] = ['yellow', 'sky', 'pink', 'lime', 'orange', 'teal'];
  const h = [...`${look.shirt}${look.skin}${look.hair}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  if (kind === 'kid')
    return {
      body: 'kid',
      skin: look.skin,
      hair: look.hair === 'gray' || look.hair === 'white' ? 'brown' : look.hair,
      hairStyle: h % 2 ? 'ponytail' : 'short',
      shirt: shirts[h % shirts.length],
      bottom: 'navy',
      bottomKind: 'shorts',
      shoes: 'white',
      hat: h % 3 === 0 ? { kind: 'cap', color: 'red' } : undefined,
    };
  const skins = ['light', 'tan', 'brown', 'olive', 'pale'] as const;
  return {
    body: 'adult',
    skin: skins[h % skins.length],
    hair: (['black', 'brown', 'blonde', 'darkBrown'] as const)[h % 4],
    hairStyle: (['short', 'bob', 'curly', 'ponytail'] as const)[(h >>> 3) % 4],
    shirt: shirts[(h >>> 2) % shirts.length],
    bottom: 'white',
    bottomKind: h % 2 ? 'shorts' : 'skirt',
    shoes: 'white',
    hat: { kind: 'visor', color: 'white' },
  };
}

/** 一个"没有演员表的人"的长相（演员表关了 / 找不到这个 id） */
export const PLAIN: CastLook = {
  body: 'adult',
  skin: 'light',
  hair: 'brown',
  hairStyle: 'short',
  shirt: 'white',
  trim: 'navy',
  bottom: 'navy',
  bottomKind: 'shorts',
  shoes: 'white',
};
