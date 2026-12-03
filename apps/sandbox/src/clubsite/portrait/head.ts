// 近景人像的头：脸（眼睛、眉毛、嘴、鼻子、耳朵、脸颊）+ 六种表情 + 发型 + 帽子 + 眼镜 / 墨镜 + 胡子。
// 头是一个椭球（HR 半轴，中心 HC，在头组的坐标里）；脸上的东西是贴在椭球表面的薄片（平涂、不描边），表情 = 换一套眼、眉、嘴。
// 发型、帽冠用"壳"：比头大一圈的椭球，按发际线把脸那一片的顶点缩回头里面（看不见），发际线是一条顺的曲线。
import * as THREE from 'three';
import { CLOTH, EYE, HAIR, type Ramp3, SKIN } from '../cast/colors';
import type { CastLook } from '../cast/types';
import {
  arcShape,
  barShape,
  CLOTH_O,
  capsule,
  clothKey,
  dropShape,
  ellipsoid,
  HAIR_O,
  type Mat,
  ovalShape,
  type PKit,
  polyline,
  polyShape,
  SKIN_O,
  SMALL_O,
  slab,
  tintRamp,
  V,
} from './kit';

/** 头的半轴（米）和中心（头组坐标：脖子顶 = 0） */
export const HR: [number, number, number] = [0.215, 0.232, 0.2];
export const HC = V(0, 0.215, 0);

/** 表情：平常 / 疼 / 累 / 高兴 / 不满 / "……" */
export type Expr = 'calm' | 'pain' | 'tired' | 'happy' | 'cross' | 'blank';
export const EXPRS: readonly Expr[] = ['calm', 'pain', 'tired', 'happy', 'cross', 'blank'];

const INK = EYE[1];
const GLINT = 0xfff8f0;
const MOUTH = 0x5a1f3a;
const TONGUE = 0xe86c7c;
const TEETH = 0xfffaf2;
const SWEAT: Ramp3 = [0xd8f6ff, 0x9ad4f4, 0x5a8ac0];

/** 椭球表面上 (x, y)（相对头中心）那一点、法线朝外的摆放矩阵；lift = 沿法线往外 */
export function onHead(x: number, y: number, lift = 0): THREE.Matrix4 {
  const [rx, ry, rz] = HR;
  const k = Math.max(0.02, 1 - (x / rx) ** 2 - (y / ry) ** 2);
  const z = rz * Math.sqrt(k);
  const n = V(x / rx ** 2, y / ry ** 2, z / rz ** 2).normalize();
  // 只要朝外：薄片的 +z 对法线；上方向尽量保持 +y（字形不歪）
  const zAxis = n;
  const xAxis = V(0, 1, 0).cross(zAxis).normalize();
  const yAxis = zAxis.clone().cross(xAxis).normalize();
  const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  const p = V(x, y, z).add(HC).addScaledVector(n, lift);
  m.setPosition(p);
  return m;
}
const place = (g: THREE.BufferGeometry, x: number, y: number, lift = 0.002) => g.applyMatrix4(onHead(x, y, lift));

/** 壳：比头大 d 的椭球，keep(dir) 0..1（1 = 有头发）；0 的地方缩回头里面 */
function shell(d: number | ((dir: THREE.Vector3) => number), keep: (dir: THREE.Vector3) => number, ws = 48, hs = 32) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const v = new THREE.Vector3();
  const [rx, ry, rz] = HR;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = THREE.MathUtils.clamp(keep(v), 0, 1);
    const dd = typeof d === 'number' ? d : d(v);
    const s = THREE.MathUtils.lerp(-0.02, dd, t);
    p.setXYZ(i, v.x * (rx + s), v.y * (ry + s), v.z * (rz + s));
    const nn = V(v.x / (rx + s), v.y / (ry + s), v.z / (rz + s)).normalize();
    n.setXYZ(i, nn.x, nn.y, nn.z);
  }
  return g.translate(HC.x, HC.y, HC.z);
}
const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 发际线：前 F、两侧 S、后 B（单位球上的 y），az = 方位（0 = 正前） */
function hairline(F: number, S: number, B: number, faceW = 0.5) {
  return (d: THREE.Vector3) => {
    const a = Math.abs(Math.atan2(d.x, d.z));
    const h =
      a < Math.PI / 2
        ? THREE.MathUtils.lerp(F, S, smooth(faceW, Math.PI / 2, a))
        : THREE.MathUtils.lerp(S, B, (a - Math.PI / 2) / (Math.PI / 2));
    return smooth(h - 0.04, h + 0.04, d.y);
  };
}

export interface Head {
  group: THREE.Group;
  /** 换表情 */
  expr(e: Expr): void;
  readonly now: Expr;
  /** 眨眼（0 = 睁开，1 = 闭上） */
  blink(k: number): void;
  /** 嘴张多大（喘气：tired 的嘴随呼吸缩放） */
  pant(k: number): void;
  /** 脸通红（晒伤）：两颊一大片红 + 脸色发红 */
  flush(on: boolean): void;
  /** 汗湿的头发（颜色深一档、额前几绺贴着） */
  wetHair(on: boolean): void;
  /** 头发的材质（湿了换）、皮肤材质 */
  mats: { skin: Mat; hair: Mat };
  /** 藏起表情的眼睛（换成线索自己画的眼睛：格子眼、转圈的眼） */
  hideEyes(on: boolean): void;
}

/** 眼睛的位置（相对头中心）：x = ±EYE_X，y = EYE_Y */
export const EYE_X = 0.085;
export const EYE_Y = -0.015;
/** 鼻头（头组坐标） */
export const NOSE = V(0, HC.y - 0.055, HR[2] * 0.95);
/** 右耳（头组坐标；人物的右 = −x） */
export const EAR_R = V(-0.205, HC.y - 0.02, -0.005);

export function buildHead(k: PKit, look: CastLook, o: { kid?: boolean } = {}): Head {
  const group = new THREE.Group();
  group.name = 'head';
  const skinR = SKIN[look.skin];
  const hairR = HAIR[look.hair];
  const skin = k.m('skinLight', skinR, SKIN_O);
  const red = k.m('skinLight', tintRamp(skinR, 0xf04848, 0.38), SKIN_O);
  const hairM = k.m('hair', look.hairStyle === 'buzz' ? tintRamp(hairR, skinR[0], 0.25) : hairR, HAIR_O);
  const wetHairM = k.m('hair', tintRamp(hairR, 0x1a2040, 0.35), { ...HAIR_O, lightUp: 0.7, bands: [-0.35, 0.55] });
  const light = look.hair === 'white' || look.hair === 'gray' || look.hair === 'blonde';
  const browC = light ? hairR[2] : hairR[1];
  const ink = k.flat(INK);
  const glint = k.flat(GLINT, 'clothWhite');
  const mouth = k.flat(MOUTH, 'skinLight');
  const tongue = k.flat(TONGUE, 'skinLight');
  const teeth = k.flat(TEETH, 'clothWhite');
  const brow = k.flat(browC);
  const blushM = k.flat(new THREE.Color(skinR[0]).lerp(new THREE.Color(0xff6a78), 0.45).getHex(), 'skinLight');
  const flushM = k.flat(new THREE.Color(skinR[0]).lerp(new THREE.Color(0xf03c44), 0.7).getHex(), 'skinLight');
  const sweatM = k.m('clothBlue', SWEAT, { ...SMALL_O, lightUp: 0.9 });
  const TH = 0.008;

  // ── 头、耳朵、鼻子 ──
  const skinMeshes: THREE.Mesh[] = [];
  {
    const b = k.bin();
    b.add(skin, ellipsoid(HR, HC, 32, 24));
    for (const s of [-1, 1]) b.add(skin, ellipsoid([0.026, 0.05, 0.034], V(s * 0.205, HC.y - 0.02, -0.005), 10, 8));
    b.add(skin, ellipsoid([0.026, 0.022, 0.024], V(0, HC.y - 0.055, HR[2] * 0.95), 10, 8));
    skinMeshes.push(...b.done(group, 'head-skin'));
  }

  // ── 头发 ──
  const hairG = new THREE.Group();
  hairG.name = 'hair';
  group.add(hairG);
  const hb = k.bin();
  const st = look.hairStyle;
  const capped = look.hat && (look.hat.kind === 'cap' || look.hat.kind === 'bucket' || look.hat.kind === 'straw');
  if (st === 'short') {
    hb.add(hairM, shell(0.022, hairline(0.42, 0.02, -0.5)));
    // 额前一绺斜刘海（三团，往一边扫）
    if (!capped)
      for (const [x, y, r] of [
        [-0.09, 0.16, 0.06],
        [-0.02, 0.175, 0.055],
        [0.06, 0.19, 0.045],
      ] as const)
        hb.add(hairM, ellipsoid([r, r * 0.55, 0.03], onHeadPos(x, y, 0.004), 10, 8));
  } else if (st === 'buzz') {
    hb.add(hairM, shell(0.007, hairline(0.5, 0.12, -0.42)));
  } else if (st === 'bald') {
    hb.add(
      hairM,
      shell(0.014, (d) => {
        const a = Math.abs(Math.atan2(d.x, d.z));
        return smooth(1.05, 1.3, a) * smooth(-0.5, -0.42, d.y) * (1 - smooth(0.08, 0.16, d.y));
      }),
    );
  } else if (st === 'bob' || st === 'long') {
    const puff = (d: THREE.Vector3) => 0.03 + Math.max(0, -d.y) * 0.02;
    hb.add(
      hairM,
      shell(puff, (d) => {
        const a = Math.abs(Math.atan2(d.x, d.z));
        // 脸那一块（前 ±0.85 弧度、刘海以下）露出来；两侧垂到下巴
        if (a < 0.85) return smooth(0.22, 0.3, d.y);
        return smooth(st === 'bob' ? -0.62 : -0.8, st === 'bob' ? -0.55 : -0.72, d.y);
      }),
    );
    if (st === 'long') {
      // 背后一大片垂到肩下
      hb.add(hairM, ellipsoid([0.2, 0.2, 0.07], V(0, HC.y - 0.28, -0.12), 16, 10));
      for (const s of [-1, 1]) hb.add(hairM, ellipsoid([0.055, 0.15, 0.05], V(s * 0.19, HC.y - 0.24, 0.02), 10, 8));
    }
  } else if (st === 'ponytail' || st === 'bun' || st === 'braids') {
    hb.add(hairM, shell(0.016, hairline(0.4, -0.02, -0.55)));
    if (!capped)
      for (const [x, y, r] of [
        [-0.07, 0.17, 0.07],
        [0.07, 0.17, 0.07],
      ] as const)
        hb.add(hairM, ellipsoid([r, r * 0.45, 0.028], onHeadPos(x, y, 0.004), 10, 8));
    const tie = k.m(clothKey(look.shirt), CLOTH[look.shirt], SMALL_O);
    if (st === 'ponytail') {
      hb.add(hairM, ellipsoid([0.06, 0.15, 0.06], V(0, HC.y - 0.06, -HR[2] - 0.07), 12, 10));
      hb.add(tie, ellipsoid([0.035, 0.022, 0.035], V(0, HC.y + 0.07, -HR[2] - 0.03), 10, 6));
    } else if (st === 'bun') {
      hb.add(hairM, ellipsoid([0.085, 0.075, 0.085], V(0, HC.y + 0.2, -0.08), 14, 10));
      hb.add(tie, ellipsoid([0.06, 0.02, 0.06], V(0, HC.y + 0.135, -0.06), 12, 6));
    } else {
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++)
          hb.add(
            hairM,
            ellipsoid(
              [0.032, 0.036, 0.032],
              V(s * (0.2 - i * 0.004), HC.y - 0.12 - i * 0.055, -0.04 + i * 0.012),
              8,
              6,
            ),
          );
      for (const s of [-1, 1]) hb.add(tie, ellipsoid([0.024, 0.016, 0.024], V(s * 0.18, HC.y - 0.4, 0.008), 8, 6));
    }
  } else if (st === 'curly') {
    hb.add(hairM, shell(0.04, hairline(0.42, -0.05, -0.5)));
    const rng = k.ctx.rng('portrait:curls');
    for (let i = 0; i < 22; i++) {
      const az = (i / 22) * Math.PI * 2;
      const el = 0.25 + rng() * 0.6;
      const d = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      if (d.z > 0.55 && d.y < 0.6) continue;
      if (capped && d.y > 0.3) continue;
      const p = V(d.x * (HR[0] + 0.04), d.y * (HR[1] + 0.04), d.z * (HR[2] + 0.04)).add(HC);
      const r = 0.045 + rng() * 0.02;
      hb.add(hairM, ellipsoid([r, r, r], p, 10, 8));
    }
  }
  const hairMeshes = hb.done(hairG, 'hair');

  // ── 帽子 ──
  if (look.hat) {
    const hat = look.hat;
    const hk = clothKey(hat.color);
    const hm = k.m(hk, CLOTH[hat.color], { ...CLOTH_O, lightUp: 0.6 });
    const dark = k.m(hk, [CLOTH[hat.color][1], CLOTH[hat.color][2], CLOTH[hat.color][2]], CLOTH_O);
    const b = k.bin();
    const ring = (y0: number, y1: number, r0: number, r1: number, th: number) => {
      const pts = [
        new THREE.Vector2(r0, y0),
        new THREE.Vector2(r1, y1),
        new THREE.Vector2(r1 + th, y1 + 0.004),
        new THREE.Vector2(r0 + th, y0 + 0.004),
        new THREE.Vector2(r0, y0),
      ];
      return new THREE.LatheGeometry(pts, 36).scale(1, 1, HR[2] / HR[0]);
    };
    const bandAt = (yRel: number) => HR[0] * Math.sqrt(1 - yRel * yRel);
    /** 头发蓬起来多厚（帽子、头带要套在头发外面） */
    const puff = st === 'curly' ? 0.075 : st === 'bob' || st === 'long' ? 0.035 : 0.018;
    if (hat.kind === 'cap' || hat.kind === 'bucket' || hat.kind === 'straw') {
      const cut = hat.kind === 'cap' ? 0.34 : 0.32;
      b.add(
        hm,
        shell(
          Math.max(hat.kind === 'cap' ? 0.03 : 0.04, Math.min(puff, 0.05) + 0.012),
          (d) => smooth(cut - 0.03, cut + 0.03, d.y),
          36,
          24,
        ),
      );
      if (hat.kind === 'cap') {
        // 帽舌：前面一块半圆，往下压一点
        const s = new THREE.Shape();
        s.moveTo(-0.15, 0);
        s.quadraticCurveTo(-0.15, 0.17, 0, 0.18);
        s.quadraticCurveTo(0.15, 0.17, 0.15, 0);
        s.closePath();
        const bill = slab(s, 0.016, 10)
          .rotateX(-Math.PI / 2 + 0.22)
          .translate(0, HC.y + HR[1] * cut + 0.005, HR[2] * 0.86);
        b.add(dark, bill);
        b.add(dark, ellipsoid([0.02, 0.012, 0.02], V(0, HC.y + HR[1] + 0.034, 0), 8, 6));
      } else if (hat.kind === 'bucket') {
        const r = bandAt(cut) + 0.04;
        b.add(hm, ring(cut * HR[1] + HC.y + 0.01, cut * HR[1] + HC.y - 0.035, r - 0.01, r + 0.065, 0.012));
        b.add(dark, ring(cut * HR[1] + HC.y + 0.0, cut * HR[1] + HC.y + 0.03, r - 0.004, r - 0.004, 0.006));
      } else {
        const r = bandAt(cut) + 0.04;
        b.add(hm, ring(cut * HR[1] + HC.y + 0.0, cut * HR[1] + HC.y - 0.025, r - 0.01, r + 0.17, 0.012));
        b.add(
          k.m('hair', HAIR.darkBrown, HAIR_O),
          ring(cut * HR[1] + HC.y + 0.0, cut * HR[1] + HC.y + 0.035, r - 0.002, r - 0.002, 0.008),
        );
      }
    } else {
      // 遮阳帽檐 / 头带：额头一圈
      const yRel = 0.36;
      const r = bandAt(yRel) + puff;
      b.add(hm, ring(HC.y + yRel * HR[1] - 0.03, HC.y + yRel * HR[1] + 0.03, r, r - 0.012, 0.016));
      if (hat.kind === 'visor') {
        const s = new THREE.Shape();
        s.moveTo(-0.14, 0);
        s.quadraticCurveTo(-0.14, 0.15, 0, 0.16);
        s.quadraticCurveTo(0.14, 0.15, 0.14, 0);
        s.closePath();
        b.add(
          dark,
          slab(s, 0.014, 10)
            .rotateX(-Math.PI / 2 + 0.25)
            .translate(0, HC.y + yRel * HR[1] - 0.02, HR[2] * 0.84),
        );
      }
    }
    b.done(group, 'hat');
  }

  // ── 胡子 ──
  if (look.facial) {
    const b = k.bin();
    if (look.facial === 'mustache') {
      const s = new THREE.Shape();
      s.moveTo(0, 0.012);
      s.quadraticCurveTo(0.03, 0.02, 0.05, -0.006);
      s.quadraticCurveTo(0.03, -0.004, 0, -0.008);
      s.quadraticCurveTo(-0.03, -0.004, -0.05, -0.006);
      s.quadraticCurveTo(-0.03, 0.02, 0, 0.012);
      b.add(hairM, place(slab(s, 0.012), 0, -0.083, 0.004));
    } else {
      b.add(
        hairM,
        shell(0.02, (d) => {
          const a = Math.abs(Math.atan2(d.x, d.z));
          return (1 - smooth(-0.32, -0.22, d.y)) * (1 - smooth(1.4, 1.7, a));
        }),
      );
    }
    b.done(group, 'facial');
  }

  // ── 眼镜 / 墨镜（不跟表情换） ──
  // 墨镜不戴在脸上：一幕在近处，挂在领口（figure.ts），眼睛露出来
  if (look.eyes === 'glasses') {
    const b = k.bin();
    {
      const fm = k.m('clothWhite', [0x6a6488, 0x4a4468, 0x2a2440], SMALL_O);
      for (const s of [-1, 1]) {
        const outer = new THREE.Shape();
        outer.absellipse(0, 0, 0.05, 0.042, 0, Math.PI * 2, false, 0);
        const hole = new THREE.Path();
        hole.absellipse(0, 0, 0.04, 0.032, 0, Math.PI * 2, true, 0);
        outer.holes.push(hole);
        b.add(fm, place(slab(outer, 0.01, 16), s * 0.085, -0.015, 0.012));
      }
      b.add(fm, place(slab(barShape(-0.035, 0, 0.035, 0, 0.01), 0.01), 0, -0.008, 0.016));
      for (const s of [-1, 1])
        b.add(fm, capsule(onHeadPos(s * 0.135, -0.012, 0.012), V(s * 0.212, HC.y - 0.005, 0.02), 0.005, 6));
    }
    b.done(group, 'eyewear');
  }
  // ── 表情：每种一组（眼、眉、嘴），换的时候只开一组 ──
  const sets = new Map<Expr, { g: THREE.Group; eyes: THREE.Object3D[]; mouth: THREE.Object3D | null }>();
  const EY = -0.015;
  const EX = 0.085;
  const BY = 0.05;
  const MY = -0.112;
  const beardLift = look.facial === 'beard' ? 0.02 : 0.002;
  for (const e of EXPRS) {
    const g = new THREE.Group();
    g.name = `expr-${e}`;
    group.add(g);
    const eyes: THREE.Object3D[] = [];
    let mouthObj: THREE.Object3D | null = null;
    const shaded = false;
    // 眼睛（每只一组，眨眼时压扁）
    for (const s of [-1, 1]) {
      const eg = new THREE.Group();
      eg.name = `eye${s}`;
      const eb = k.bin();
      const ex = s * EX;
      const put = (m: Mat, sh: THREE.Shape | THREE.Shape[], dx = 0, dy = 0, lift = 0.002) => {
        for (const one of Array.isArray(sh) ? sh : [sh]) {
          const geo = slab(one, TH, 12).translate(dx, dy, 0);
          eb.add(m, place(geo, ex, EY, lift));
        }
      };
      if (!shaded) {
        if (e === 'calm' || e === 'cross') {
          if (e === 'calm') put(ink, ovalShape(0.044, 0.062));
          else {
            // 不满：上眼皮压下来（斜切），眼珠小一点
            const pts: [number, number][] = [];
            for (let i = 0; i <= 24; i++) {
              const a = (i / 24) * Math.PI * 2;
              const x = Math.cos(a) * 0.022;
              const y = Math.sin(a) * 0.028;
              const cap = 0.008 + s * x * 0.7;
              pts.push([x, Math.min(y, cap)]);
            }
            put(ink, polyShape(pts));
          }
          put(glint, ovalShape(0.016, 0.018), -0.008, 0.012, 0.004);
        } else if (e === 'happy') {
          put(ink, arcShape(0.024, 0.012, Math.PI * 0.12, Math.PI * 0.88), 0, -0.012);
        } else if (e === 'pain') {
          // >< 闭紧
          const w = 0.024;
          const h = 0.02;
          const pts: [number, number][] =
            s < 0
              ? [
                  [-w, h],
                  [w, 0],
                  [-w, -h],
                ]
              : [
                  [w, h],
                  [-w, 0],
                  [w, -h],
                ];
          put(ink, polyline(pts, 0.012));
        } else if (e === 'tired') {
          // 半睁：下半个眼珠 + 一道厚眼皮（外眼角往下耷拉）+ 眼下一道青
          const pts: [number, number][] = [];
          for (let i = 0; i <= 12; i++) {
            const a = Math.PI + (i / 12) * Math.PI;
            pts.push([Math.cos(a) * 0.022, Math.sin(a) * 0.026]);
          }
          put(ink, polyShape(pts), 0, -0.002);
          put(ink, barShape(-0.028, s * 0.004, 0.028, -s * 0.004, 0.011), 0, 0.0);
          put(
            k.flat(new THREE.Color(skinR[1]).lerp(new THREE.Color(0x6a5a9a), 0.35).getHex(), 'skinLight'),
            arcShape(0.024, 0.006, Math.PI * 1.15, Math.PI * 1.85),
            0,
            -0.008,
          );
        } else {
          // ……：两颗小黑点
          put(ink, ovalShape(0.022, 0.024));
        }
      }
      eb.done(eg, `eye${s}`);
      g.add(eg);
      eyes.push(eg);
    }
    // 眉毛
    {
      const bb = k.bin();
      for (const s of [-1, 1]) {
        const bx = s * (EX + 0.004);
        let ang = 0;
        let dy = 0;
        let shape: THREE.Shape = barShape(-0.034, 0, 0.034, 0, 0.016);
        if (e === 'pain') {
          ang = -s * 0.42;
          dy = 0.006;
        } else if (e === 'cross') {
          ang = s * 0.45;
          dy = -0.008;
        } else if (e === 'tired') {
          ang = -s * 0.22;
          dy = -0.006;
        } else if (e === 'happy') {
          shape = arcShape(0.05, 0.015, Math.PI * 0.32, Math.PI * 0.68);
          dy = -0.036;
        } else if (e === 'blank') dy = 0.012;
        const geo = slab(shape, TH, 10).rotateZ(ang).translate(0, dy, 0);
        bb.add(brow, place(geo, bx, BY + (shaded ? 0.012 : 0), shaded ? 0.016 : 0.002));
      }
      bb.done(g, 'brows');
    }
    // 嘴
    {
      const mg = new THREE.Group();
      mg.name = 'mouth';
      const mb = k.bin();
      const put = (m: Mat, sh: THREE.Shape | THREE.Shape[], dx = 0, dy = 0, lift = beardLift) => {
        for (const one of Array.isArray(sh) ? sh : [sh]) mb.add(m, slab(one, TH, 12).translate(dx, dy, lift));
      };
      if (e === 'calm') put(mouth, arcShape(0.032, 0.011, Math.PI * 1.2, Math.PI * 1.8), 0, 0.022);
      else if (e === 'happy') {
        const s = new THREE.Shape();
        s.moveTo(-0.045, 0.012);
        s.lineTo(0.045, 0.012);
        s.quadraticCurveTo(0.044, -0.042, 0, -0.042);
        s.quadraticCurveTo(-0.044, -0.042, -0.045, 0.012);
        put(mouth, s);
        put(tongue, ovalShape(0.046, 0.024, 0, -0.028), 0, 0, beardLift + 0.003);
        put(
          teeth,
          polyShape([
            [-0.036, 0.011],
            [0.036, 0.011],
            [0.032, 0.0],
            [-0.032, 0.0],
          ]),
          0,
          0,
          beardLift + 0.003,
        );
      } else if (e === 'pain') {
        // 咬紧的牙：一排白牙、上下一道缝
        const outer = new THREE.Shape();
        outer.moveTo(-0.05, 0.018);
        outer.lineTo(0.05, 0.018);
        outer.lineTo(0.044, -0.02);
        outer.lineTo(-0.044, -0.02);
        outer.closePath();
        put(mouth, outer);
        put(
          teeth,
          polyShape([
            [-0.042, 0.011],
            [0.042, 0.011],
            [0.038, -0.013],
            [-0.038, -0.013],
          ]),
          0,
          0,
          beardLift + 0.003,
        );
        put(mouth, [barShape(-0.04, -0.001, 0.04, -0.001, 0.005)], 0, 0, beardLift + 0.005);
        for (const x of [-0.02, 0, 0.02]) put(mouth, [barShape(x, -0.011, x, 0.009, 0.004)], 0, 0, beardLift + 0.005);
      } else if (e === 'tired') {
        put(mouth, ovalShape(0.036, 0.046, 0, -0.006));
        put(tongue, ovalShape(0.024, 0.014, 0, -0.022), 0, 0, beardLift + 0.003);
      } else if (e === 'cross') put(mouth, arcShape(0.03, 0.011, Math.PI * 0.2, Math.PI * 0.8), 0, -0.026);
      else put(mouth, barShape(-0.024, 0, 0.024, 0, 0.011));
      mb.done(mg, 'mouth');
      mg.matrixAutoUpdate = true;
      mg.matrix.identity();
      // 嘴组摆在脸上（mg 的原点 = 嘴中心，+z 朝外）
      const m = onHead(0, MY, 0);
      m.decompose(mg.position, mg.quaternion, mg.scale);
      g.add(mg);
      mouthObj = mg;
    }
    // 脸颊（高兴、累）、"……"的冷汗
    if (e === 'happy' || e === 'tired') {
      const cb = k.bin();
      for (const s of [-1, 1]) cb.add(blushM, place(slab(ovalShape(0.05, 0.026), TH, 12), s * 0.125, -0.07, 0.001));
      cb.done(g, 'blush');
    }
    if (e === 'blank') {
      const cb = k.bin();
      cb.add(sweatM, place(slab(dropShape(0.016, 0.05), 0.01, 10).rotateZ(0.2), 0.165, 0.07, 0.006));
      cb.done(g, 'cold-sweat');
    }
    g.visible = false;
    sets.set(e, { g, eyes, mouth: mouthObj });
  }

  // 脸通红：两颊一大片 + 鼻头
  const flushG = new THREE.Group();
  flushG.name = 'flush';
  {
    const b = k.bin();
    for (const s of [-1, 1]) b.add(flushM, place(slab(ovalShape(0.085, 0.05), TH, 14), s * 0.115, -0.068, 0.001));
    b.add(flushM, place(slab(ovalShape(0.16, 0.022), TH, 14), 0, 0.012, 0.001));
    b.done(flushG, 'flush');
  }
  flushG.visible = false;
  group.add(flushG);

  let now: Expr = 'calm';
  let eyesOff = false;
  const set = (e: Expr) => {
    for (const [k2, s] of sets) {
      s.g.visible = k2 === e;
      for (const eg of s.eyes) eg.visible = !eyesOff;
    }
    now = e;
  };
  set('calm');
  let wet = false;
  const head: Head = {
    group,
    expr: set,
    get now() {
      return now;
    },
    blink(kk) {
      const s = sets.get(now);
      if (!s || (now !== 'calm' && now !== 'cross')) return;
      for (const e of s.eyes) e.scale.y = Math.max(0.08, 1 - kk);
    },
    pant(kk) {
      const s = sets.get(now);
      if (!s?.mouth || now !== 'tired') return;
      s.mouth.scale.y = 0.75 + kk * 0.45;
    },
    flush(on) {
      flushG.visible = on;
      for (const m of skinMeshes) m.material = on ? red : skin;
    },
    wetHair(on) {
      wet = on;
      for (const m of hairMeshes) m.material = wet ? wetHairM : hairM;
    },
    mats: { skin, hair: hairM },
    hideEyes(on) {
      eyesOff = on;
      set(now);
    },
  };
  void o;
  return head;
}

/** 椭球表面上那一点（相对头中心 x, y），沿法线往外 lift（头组坐标） */
export function onHeadPos(x: number, y: number, lift = 0): THREE.Vector3 {
  return new THREE.Vector3().setFromMatrixPosition(onHead(x, y, lift));
}
