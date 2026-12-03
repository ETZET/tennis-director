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
import { EAR_R, type Expr, HC, NOSE, onHeadPos } from './head';
import { CLOTH_O, capsule, ellipsoid, pkit, rbox, SKIN_O, SMALL_O, tintRamp, V } from './kit';
import { clinicOdd, type OddClue } from './odd';

export type { RacketLook } from './gear';
export type { Expr } from './head';
export { EXPRS } from './head';
export { ODD_CLUES, type OddClue } from './odd';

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
  | 'shoes'
  // 门诊假医学（odd.ts，cases.md）：冒烟、发红的手、耳朵里的小人、格子眼、粘手的拍子、画圈的胳膊、瘫着、电池……和给错了以后的样子
  | OddClue;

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

/** 推近能看的几处（ZOOM-CLUES）：每个人都一样有（拍子只给拿着拍子的人，背上那一处转过去才看得见） */
export type SpotId = 'hand' | 'elbow' | 'knee' | 'feet' | 'pocket' | 'racket' | 'back' | 'ear' | 'face' | 'chest';
export interface PortraitSpot {
  id: SpotId;
  /** 那一处现在在哪（人像坐标；每帧跟着姿势走） */
  at(): THREE.Vector3;
  /** 推近后一屏短边多少米（大人的尺寸；孩子按人像的缩放乘） */
  meters: number;
  /** 推近后的俯角 */
  pitch?: number;
  /** 那一处朝哪（人像坐标的方向）；不给 = 哪个角度都看得见 */
  facing?(): THREE.Vector3;
}

export interface Portrait {
  root: THREE.Group;
  /** 推近能看的几处 */
  spots: PortraitSpot[];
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
  // 门诊假医学（先看，给错了的样子优先）
  if (has('fluffFloor') || has('kettle') || has('propeller')) return 'pain';
  if (has('slump') || has('fuzzRash') || has('battery')) return 'tired';
  if (has('earChat') || has('listen') || has('stuck') || has('flat') || has('frozen') || has('float') || has('circle'))
    return 'blank';
  if (has('smoke') || has('hotHand') || has('cloud') || has('refShades') || has('checker')) return 'cross';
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
  const armClue = (['rub', 'sleeve', 'tape', 'wrap', 'knuckle', 'bump', 'fuzzRash', 'hotHand'] as Clue[]).some(has);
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
  // 粘在掌心的（stuck）由 odd.ts 贴到张开的手上；纸片人不拿拍子
  const racketSide: Side | null =
    o.racket && !has('stuck') ? (has('limp') ? 'L' : has('rub') || has('cramp') ? null : 'R') : null;
  if (o.racket && !has('flat')) {
    racket = racketGeo(k, o.racket);
    if (has('stuck')) {
      // odd.ts 摆
    } else if (racketSide) {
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
      orientZ(side, V(s * 0.6, 1, 0), V(s * 0.45, 0, 1));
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

  // 揉手肘：身子右半边转过来对着你，右臂折成一个尖朝外的"<"（拳头收在胸前、肘尖往外下支出去），左手从前面捂着肘尖一圈圈地揉；
  // 头歪过去看着那个肘（推近看：上臂、前臂两截夹出肘尖，手掌盖着肘尖，一块揉红的皮从手边露出来）
  const elbowTip = (out = 0.034) => {
    const e = rig.toFig(arm.R.b);
    const up = e.clone().sub(rig.toFig(arm.R.a)).normalize();
    const fo = e.clone().sub(rig.toFig(arm.R.c)).normalize();
    const n = up.add(fo).normalize();
    return { at: e.clone().addScaledVector(n, out), dir: n };
  };
  if (has('rub')) {
    poseFns.push((t) => {
      rig.body.rotation.y = 0.32;
      rig.headG.rotation.set(0.26, -0.55, -0.12);
      rig.reach('R', sp(-0.06, 0.3, 0.2), V(-1, -0.5, 0.2));
      orient('R', V(0.35, 0.8, 0.3), V(-0.3, 0, 1));
      rig.hand('R', 'fist');
      // 左手掌盖在肘尖前面，手指往外包过去；一圈圈地揉
      const tip = elbowTip(0.02).at;
      const r = 0.007;
      const want = tip.add(V(0.03 + Math.cos(t * 6) * r, 0.026 + Math.sin(t * 6) * r, 0.036));
      rig.hand('L', 'open');
      reachPoint('L', arm.L.c, V(0, -0.07, 0), want, V(0.6, -1, -0.2), () =>
        orient('L', V(-0.85, -0.15, -0.45), V(0.25, 0.2, 1)),
      );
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
      const calf = rig.toFig(leg.R.b, V(0, -0.06, 0.05));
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
    // 白毛巾（湿透了：灰一档），两头一道青条、带穗；中间拧成一股，两头从拳头外面耷拉下来
    const tm = k.m('clothWhite', [0xe6e2ee, 0xbcb6cc, 0x6e6890], { ...CLOTH_O, convex: 0.3 });
    const stripe = k.m('clothWhite', [0xc4cad8, 0x9aa2b8, 0x5a6080], CLOTH_O);
    const band = k.m('clothBlue', CLOTH.teal, CLOTH_O);
    tb.add(tm, capsule(V(-0.11, 0, 0), V(0.11, 0, 0), 0.032, 10));
    for (const sd of [-1, 1]) {
      const x0 = sd * 0.165;
      // 耷拉下来的一截：扁的布，下摆一道青条 + 一排穗
      tb.add(tm, rbox(0.075, 0.13, 0.012, V(x0, -0.075, 0.012), 0.008).rotateZ(sd * 0.12));
      tb.add(band, rbox(0.077, 0.016, 0.014, V(x0 + sd * 0.012, -0.112, 0.012), 0.004).rotateZ(sd * 0.12));
      for (let f = 0; f < 6; f++)
        tb.add(
          stripe,
          capsule(
            V(x0 - 0.03 + f * 0.012 + sd * 0.02, -0.14, 0.012),
            V(x0 - 0.03 + f * 0.012 + sd * 0.022, -0.158, 0.012),
            0.0028,
            4,
          ).rotateZ(sd * 0.12),
        );
    }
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
    // 兜布：从兜口翻出来、耷拉着的白布袋（扁的、底下圆），一圈缝线、底上两粒棉絮；兜口张着一道黑
    const pm = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], { ...SMALL_O, convex: 0.25 });
    const seam = k.m('clothWhite', [0x9a96b0, 0x8a86a4, 0x5a5878], { ...SMALL_O, edge: 0, convex: 0 });
    const lint = k.m('clothWhite', [0xb8b4c4, 0x9894a8, 0x6a6680], { ...SMALL_O, edge: 0.1 });
    const hole = k.flat(0x1c1830);
    for (const side of ['R', 'L'] as Side[]) {
      const pk = rig.pockets[side];
      const s2 = SX[side];
      const lg = new THREE.Group();
      lg.name = 'pocket-lining';
      const pb = k.bin();
      // 布袋：本地坐标 = 兜口中点，+z 朝表面外，往 −y 耷拉
      const bag = new THREE.Shape();
      bag.moveTo(-0.034, 0.006);
      bag.lineTo(0.034, 0.006);
      bag.bezierCurveTo(0.042, -0.04, 0.036, -0.1, 0.004, -0.112);
      bag.bezierCurveTo(-0.03, -0.11, -0.046, -0.05, -0.034, 0.006);
      pb.add(
        pm,
        new THREE.ExtrudeGeometry(bag, {
          depth: 0.008,
          bevelEnabled: true,
          bevelThickness: 0.006,
          bevelSize: 0.006,
          bevelSegments: 2,
          curveSegments: 6,
        }),
      );
      // 缝线：沿布袋边一圈虚线
      const edge = new THREE.Shape();
      edge.moveTo(0.03, 0.0);
      edge.bezierCurveTo(0.036, -0.04, 0.03, -0.092, 0.003, -0.102);
      edge.bezierCurveTo(-0.026, -0.1, -0.04, -0.05, -0.03, 0.0);
      const ep = edge.getSpacedPoints(26);
      for (let i = 0; i + 1 < ep.length; i += 2)
        pb.add(seam, capsule(V(ep[i].x, ep[i].y, 0.0145), V(ep[i + 1].x, ep[i + 1].y, 0.0145), 0.0016, 4));
      // 一道折痕 + 两粒棉絮
      pb.add(seam, capsule(V(-0.012, -0.02, 0.0146), V(0.008, -0.07, 0.0146), 0.0014, 4));
      pb.add(lint, ellipsoid([0.0055, 0.005, 0.004], V(0.012, -0.088, 0.016), 6, 4));
      pb.add(lint, ellipsoid([0.004, 0.0035, 0.003], V(-0.008, -0.095, 0.016), 6, 4));
      // 兜口张开：一道黑
      pb.add(hole, ellipsoid([0.036, 0.007, 0.004], V(0, 0.01, 0.001), 10, 4));
      pb.done(lg, 'pocket-lining');
      lg.position.copy(pk.at);
      // 布袋贴着胯往外、往下耷拉：+z 对着那儿的表面朝向，稍微往外歪
      const n = pk.n.clone();
      const up = V(0, 1, 0);
      const xA = up.clone().cross(n).normalize();
      lg.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, up, n));
      lg.rotateZ(s2 * -0.25);
      lg.rotateX(0.2);
      rig.hips.add(lg);
    }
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
    // 鞋本身在 buildFigure（swapShoes）里就左右对调了
    poseFns.push(() => {
      for (const side of ['R', 'L'] as Side[]) {
        leg[side].c.rotation.y = SX[side] * 0.32;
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
    // 四个指节绷得发白：一排四个分得开的白疙瘩（比平常的指节鼓、亮），疙瘩之间留着肤色的缝
    for (const z of KNUCKLE_Z) b.add(pale, ellipsoid([0.0155, 0.0165, 0.0095], V(s * 0.02, -0.088, z), 10, 8));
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
    // 拍头也在嗡嗡地震：拍头两边各两道弧（推近拍面时看得见：线床没有避震器、整个拍头在抖）
    if (racket) {
      const rk = racket;
      const hm = markGeo(k, 'shake');
      hm.name = 'tell-buzz';
      root.add(hm);
      const head = rk.userData.head as THREE.Vector3;
      const q0 = rk.quaternion.clone();
      const qz = new THREE.Quaternion();
      const zAx = V(0, 0, 1);
      anims.push((t) => {
        const p = rig.toFig(rk, head);
        hm.position.set(p.x, p.y, p.z + 0.05);
        billboard(hm, Math.PI / 2);
        hm.scale.setScalar(2.05 + Math.sin(t * 24) * 0.12);
        rk.quaternion.copy(q0).multiply(qz.setFromAxisAngle(zAx, Math.sin(t * 61) * 0.03));
      });
    }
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
  if (has('rub')) {
    throb(() => elbowTip(0.05).at.add(V(-0.03, 0.01, 0)), Math.PI * 0.85, -0.03);
    // 肘尖一块揉红了的皮（从捂着的手边露出来）
    const sore = k.m('skinLight', tintRamp(SKIN[look.skin], 0xe83a3a, 0.55), { ...SKIN_O, convex: 0.1 });
    const sg = new THREE.Group();
    sg.name = 'tell-sore';
    const sb = k.bin();
    // 一个比肘略大一圈的球，中心往肘尖偏：只在肘尖那一块冒出皮肤 = 肘尖整块发红
    sb.add(sore, ellipsoid([0.037, 0.037, 0.037], V(0, 0, 0), 16, 12));
    sb.done(sg, 'tell-sore');
    root.add(sg);
    const zAxis = V(0, 0, 1);
    anims.push(() => {
      const { at, dir } = elbowTip(0.02);
      sg.position.copy(at);
      sg.quaternion.setFromUnitVectors(zAxis, dir);
    });
  }
  if (has('limp')) throb(() => rig.toFig(leg.R.b, V(0, 0, 0.03)), Math.PI * 0.8, -0.05);
  if (has('cramp')) {
    throb(() => rig.toFig(leg.R.b, V(0.07, -0.15, -0.03)), Math.PI * 0.15, 0.05);
    // 小腿肚抽成一个硬疙瘩：后面鼓起一团（偏红），四周几道绷紧的褶
    const knotM = k.m('skinLight', tintRamp(SKIN[look.skin], 0xe04848, 0.35), { ...SKIN_O, convex: 0.35 });
    const tight = k.m('skinLight', tintRamp(SKIN[look.skin], 0x6a2a3a, 0.5), { ...SMALL_O, edge: 0, convex: 0 });
    const kb = k.bin();
    // 疙瘩在小腿肚内后侧（侧过身来正对镜头的那一面）
    kb.add(knotM, ellipsoid([0.042, 0.058, 0.04], V(0.038, -0.15, -0.03), 12, 8));
    for (const [y, a] of [
      [-0.1, 0.4],
      [-0.2, -0.4],
      [-0.12, 1.6],
      [-0.18, 1.9],
    ] as const)
      kb.add(
        tight,
        capsule(V(0.06, y, -0.01 - a * 0.012), V(0.07, y + (y < -0.15 ? -0.014 : 0.014), -0.02 - a * 0.02), 0.0026, 4),
      );
    kb.done(leg.R.b, 'tell-knot');
  }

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

  // 门诊假医学的线索（odd.ts）：姿势、动画排在老线索后面
  clinicOdd({ k, look, rig, head, stout, zs, has, sp, orient, orientZ, billboard, poseFns, anims, racket });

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

  // ── 推近能看的几处（ZOOM-CLUES）：都挂在骨骼上 ──
  const spots: PortraitSpot[] = [
    { id: 'hand', at: () => rig.toFig(arm.R.c, V(0, -0.045 * 1.18, 0)), meters: 0.3 },
    { id: 'elbow', at: () => elbowTip(0.02).at, meters: 0.4 },
    { id: 'knee', at: () => rig.toFig(leg.R.b, V(0, -0.07, 0.02)), meters: 0.44, pitch: 0.16 },
    {
      id: 'feet',
      at: () => rig.toFig(leg.R.c, V(0, -0.02, 0.06)).lerp(rig.toFig(leg.L.c, V(0, -0.02, 0.06)), 0.5),
      meters: 0.56,
      pitch: 0.62,
    },
    { id: 'pocket', at: () => rig.toFig(rig.hips, V(0, -0.06, 0.08)), meters: 0.5, pitch: 0.14 },
  ];
  if (racket) {
    const rk = racket;
    spots.push({ id: 'racket', at: () => rig.toFig(rk, rk.userData.head as THREE.Vector3), meters: 0.46 });
  }
  // 门诊假医学要推近的三处：右耳（耳朵里的小人 / 梯子）、脸（眼睛 + 鼻子）、胸口（电池）
  spots.push(
    { id: 'ear', at: () => rig.toFig(head.group, EAR_R.clone().add(V(-0.03, -0.02, 0.03))), meters: 0.26 },
    { id: 'face', at: () => rig.toFig(head.group, NOSE.clone().add(V(0, 0.03, 0))), meters: 0.34 },
    { id: 'chest', at: () => rig.toFig(spine, V(0.03, 0.29, 0.12)), meters: 0.42 },
  );
  spots.push({
    id: 'back',
    at: () => rig.toFig(spine, V(0, 0.24, -0.16)),
    meters: 0.66,
    facing: () =>
      rig
        .toFig(spine, V(0, 0, -1))
        .sub(rig.toFig(spine))
        .normalize(),
  });

  const portrait: Portrait = {
    root,
    spots,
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
