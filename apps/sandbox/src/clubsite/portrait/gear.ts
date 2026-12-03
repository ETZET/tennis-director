// 近景人像手里、身上的东西：病人的拍子（断线、起毛、没避震器、握把小、拍框掉漆一眼看得出）、空水瓶、背在背上的拍包（正面看得见肩带和露出的拍柄）、
// 拉杆箱、旅行包、护肘、肌贴、手腕的绷带、衣服上湿的那几片（腋下、领口往下一道、后背）、汗珠，还有几样"漫画记号"（疼的地方一跳一跳的红线、手抖的弧线、头顶冒的热气）。
// 单位米。都是"只读演员表颜色"的独立小件，挂到人像的骨骼上。
import * as THREE from 'three';
import { CLOTH, type Ramp3 } from '../cast/colors';
import type { Cloth } from '../cast/types';
import {
  arcShape,
  barShape,
  CLOTH_O,
  capsule,
  clothKey,
  dropGeo,
  ellipsoid,
  frustum,
  type Mat,
  ovalShape,
  type PKit,
  polyline,
  type Ramp,
  rbox,
  SMALL_O,
  slab,
  V,
  wetRamp,
} from './kit';

/** 拍子上看得出的（同 clubsite/game/clinic-cases 的 RacketFacts，结构一样） */
export interface RacketLook {
  str: 'poly' | 'multi';
  wear: 'new' | 'old' | 'fray' | 'snapMid' | 'snapEdge';
  grip: 'ok' | 'small';
  damp: boolean;
  frame: 'ok' | 'scuffed';
  /** 拍框颜色（默认珊瑚红） */
  color?: Cloth;
  /** 门诊假医学（拍子有点像主人）：burnt 拍线烤焦卷着 · honey 握把滴蜂蜜 + 一只蜜蜂 · cry 拍框上一张在哭的小脸 · fluff 满是新球绒毛 */
  odd?: 'burnt' | 'honey' | 'cry' | 'fluff';
}

/** 拍子：原点 = 握点，拍柄沿 +y（拍头朝上），拍面朝 +z。部件有名字（handle / frame / strings / damp） */
export function racketGeo(k: PKit, f: RacketLook): THREE.Group {
  const g = new THREE.Group();
  g.name = 'racket';
  const fc = CLOTH[f.color ?? 'coral'];
  const frameM = k.m(clothKey(f.color ?? 'coral'), fc, { ...SMALL_O, edge: 0.55, convex: 0.35 });
  const scuffM = k.m('clothWhite', [0xc8c4d4, 0x9a96b0, 0x5a5878], SMALL_O);
  const gripM = k.m('clothWhite', f.grip === 'small' ? CLOTH.white : CLOTH.charcoal, SMALL_O);
  const capM = k.m('clothWhite', CLOTH.charcoal, SMALL_O);
  const burnt = f.odd === 'burnt';
  const sc: Ramp3 = burnt
    ? [0x7a5240, 0x4e3228, 0x24161a]
    : f.str === 'poly'
      ? f.wear === 'old'
        ? [0xa8a4b8, 0x86829c, 0x56526e]
        : [0x6a6684, 0x4e4a68, 0x2e2a46]
      : [0xfff6e0, 0xe8dcc4, 0x9a90a8];
  const strM = k.m('clothWhite', sc, { ...SMALL_O, edge: 0.2, convex: 0, bands: [-0.8, -0.2] });
  const brokeM = k.m('clothWhite', f.str === 'poly' ? [0x3a3654, 0x2a2640, 0x16142a] : [0xfffaf0, 0xf0e4cc, 0xa89cb0], {
    ...SMALL_O,
    edge: 0.7,
    convex: 0.3,
  });
  const fuzzM = k.m('clothWhite', [0xffffff, 0xf0ece4, 0xa8a4b8], { ...SMALL_O, edge: 0.15, convex: 0 });
  const dampM = k.m('clothWhite', CLOTH.yellow, SMALL_O);
  const HY = 0.47;
  const A = 0.125;
  const B = 0.165;
  const part = (name: string, fn: (b: ReturnType<PKit['bin']>) => void) => {
    const p = new THREE.Group();
    p.name = name;
    const b = k.bin();
    fn(b);
    b.done(p, name);
    g.add(p);
    return p;
  };
  // 拍柄：八角 + 手胶（握把小的细一圈、缠白手胶）+ 底盖
  part('handle', (b) => {
    const r = f.grip === 'small' ? 0.0135 : 0.018;
    b.add(gripM, new THREE.CylinderGeometry(r, r, 0.21, 8).translate(0, 0.045, 0));
    for (let i = 0; i < 5; i++)
      b.add(gripM, new THREE.CylinderGeometry(r + 0.0025, r + 0.0025, 0.006, 8).translate(0, -0.04 + i * 0.04, 0));
    b.add(capM, new THREE.CylinderGeometry(r + 0.005, r + 0.004, 0.018, 8).translate(0, -0.066, 0));
  });
  // 拍喉 + 拍框（一圈管子，前后厚一点）
  part('frame', (b) => {
    for (const s of [-1, 1]) b.add(frameM, capsule(V(s * 0.012, 0.15, 0), V(s * 0.085, HY - B * 0.82, 0), 0.0115, 8));
    b.add(frameM, capsule(V(-0.07, HY - B * 0.93, 0), V(0.07, HY - B * 0.93, 0), 0.008, 6));
    const curve = new THREE.EllipseCurve(0, HY, A, B, 0, Math.PI * 2, false, 0);
    const pts = curve.getPoints(64).map((p) => V(p.x, p.y, 0));
    const path = new THREE.CatmullRomCurve3(pts, true);
    b.add(frameM, new THREE.TubeGeometry(path, 80, 0.0125, 8, true).scale(1, 1, 1.25));
    if (f.frame === 'scuffed')
      for (const [a0, a1] of [
        [0.35, 0.6],
        [1.3, 1.45],
        [2.4, 2.75],
      ] as const) {
        const seg = new THREE.EllipseCurve(0, HY, A, B, a0, a1, false, 0).getPoints(8).map((p) => V(p.x, p.y, 0));
        b.add(scuffM, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seg), 8, 0.0135, 8, false).scale(1, 1, 1.3));
      }
  });
  // 拍面：7 根竖线、9 根横线（每根 ≥ 1 屏幕纹素粗）；断线 = 那一根中间空着、两头翘出来；起毛 = 交叉处一撮撮白毛
  const W = 0.0075;
  const chordY = (x: number) => B * Math.sqrt(Math.max(0, 1 - (x / A) ** 2)) - 0.012;
  const chordX = (y: number) => A * Math.sqrt(Math.max(0, 1 - ((y - HY) / B) ** 2)) - 0.012;
  const mains = [-0.09, -0.06, -0.03, 0, 0.03, 0.06, 0.09];
  const crosses = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((j) => HY + j * 0.034);
  const snap =
    f.wear === 'snapMid' ? { x: 0, y: HY + 0.005 } : f.wear === 'snapEdge' ? { x: 0.06, y: HY + 0.095 } : null;
  // 线床的底：比线深 / 浅一档的一片（拍面读得出是"一面"，也接得住拖过来的东西）；断线那一截露出底色
  const bedC: Ramp3 = burnt
    ? [0xa07a60, 0x7a5444, 0x3e2a2e]
    : f.str === 'poly'
      ? [0xb8b4cc, 0x9894b0, 0x5c5878]
      : [0x9a96b0, 0x7a7694, 0x4a4668];
  const bedM = k.m('clothWhite', bedC, { ...SMALL_O, edge: 0.1, convex: 0, bands: [-0.9, -0.3] });
  part('bed', (b) => {
    const sh = new THREE.Shape();
    sh.absellipse(0, HY, A - 0.008, B - 0.008, 0, Math.PI * 2, false, 0);
    b.add(bedM, slab(sh, 0.002, 24).translate(0, 0, -0.006));
  });
  part('strings', (b) => {
    for (const x of mains) {
      const h = chordY(x);
      if (snap && Math.abs(x - snap.x) < 1e-3) {
        // 断了：上下两截，断口各留一截往外翘（朝镜头）
        const gap = 0.042;
        const lo0 = HY - h;
        const hi1 = HY + h;
        b.add(strM, rbox(W, snap.y - gap - lo0, 0.004, V(x, (lo0 + snap.y - gap) / 2, 0), 0.002));
        b.add(strM, rbox(W, hi1 - (snap.y + gap), 0.004, V(x, (hi1 + snap.y + gap) / 2, 0), 0.002));
        // 断口两头卷着翘出来（弹簧一样往外、往前），远远就看得见
        const curl = (y0: number, dir: number, side: number) => {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI * 1.3;
            pts.push(
              V(
                x + side * Math.sin(a) * 0.034,
                y0 + dir * (1 - Math.cos(a)) * 0.022 + dir * i * 0.004,
                0.004 + i * 0.006,
              ),
            );
          }
          b.add(brokeM, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, W * 0.85, 6, false));
        };
        curl(snap.y - gap, 1, 1);
        curl(snap.y + gap, -1, -1);
      } else b.add(strM, rbox(W, h * 2, 0.004, V(x, HY, 0), 0.002));
    }
    for (const y of crosses) {
      const w = chordX(y);
      if (snap && Math.abs(y - snap.y) < 0.02) {
        // 断口那一排横线松了：往下耷拉一点、歪
        b.add(strM, rbox(w * 2, W, 0.004, V(0, y - 0.008, 0.003), 0.002).rotateZ(0.03));
      } else b.add(strM, rbox(w * 2, W, 0.004, V(0, y, 0.002), 0.002));
    }
  });
  if (f.wear === 'fray')
    part('fray', (b) => {
      const spots: [number, number][] = [
        [-0.03, 1],
        [0, 0],
        [0.03, -1],
        [0.06, 1],
        [-0.06, -1],
        [0, 2],
        [-0.03, -2],
        [0.03, 2],
        [0.09, 0],
        [-0.09, 1],
        [0.06, -3],
        [-0.03, 3],
      ];
      for (const [x, j] of spots) {
        const y = HY + j * 0.034;
        b.add(fuzzM, ellipsoid([0.017, 0.016, 0.01], V(x, y, 0.008), 8, 6));
        for (const [dx, dy] of [
          [-1, 1],
          [1, -1],
          [1, 1],
          [-1, -0.4],
        ] as const)
          b.add(
            fuzzM,
            capsule(V(x + dx * 0.006, y + dy * 0.006, 0.01), V(x + dx * 0.024, y + dy * 0.02, 0.022), 0.0035, 5),
          );
      }
    });
  if (f.damp)
    part('damp', (b) => {
      b.add(dampM, rbox(0.04, 0.024, 0.018, V(0, HY - B + 0.045, 0.004), 0.007));
      b.add(dampM, ellipsoid([0.01, 0.01, 0.01], V(0, HY - B + 0.045, 0.014), 6, 5));
    });
  if (f.odd) oddRacket(k, g, f.odd, { HY, A, B, W, mains, crosses, chordY, strM });
  const tip = new THREE.Object3D();
  tip.name = 'frame-tip';
  tip.position.set(0, HY + B, 0);
  g.add(tip);
  g.userData.parts = ['handle', 'frame', 'strings', 'damp'];
  /** 拍头中心（拍子组坐标） */
  g.userData.head = V(0, HY, 0);
  return g;
}

/** 拍子的怪样子（门诊假医学；拍子组坐标：握点原点、拍柄 +y、拍面朝 +z） */
function oddRacket(
  k: PKit,
  g: THREE.Group,
  odd: NonNullable<RacketLook['odd']>,
  o: {
    HY: number;
    A: number;
    B: number;
    W: number;
    mains: number[];
    crosses: number[];
    chordY: (x: number) => number;
    strM: Mat;
  },
) {
  const { HY, A, B } = o;
  const part = (name: string, fn: (b: ReturnType<PKit['bin']>) => void) => {
    const p = new THREE.Group();
    p.name = name;
    const b = k.bin();
    fn(b);
    b.done(p, name);
    g.add(p);
    return p;
  };
  if (odd === 'burnt') {
    // 烤焦：几根线断了、卷成弹簧翘出来（焦黑），拍框上几块黑的焦痕
    const soot = k.m('hair', [0x4a3a40, 0x2e2430, 0x18121c], { ...SMALL_O, edge: 0.4 });
    part('burnt', (b) => {
      for (const [x, y, sx, sy] of [
        [-0.06, HY + 0.07, 1, 1],
        [0.03, HY - 0.05, -1, -1],
        [0.09, HY + 0.02, -1, 1],
        [-0.03, HY - 0.1, 1, -1],
      ] as const) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * Math.PI * 2.4;
          pts.push(
            V(x + sx * Math.sin(a) * 0.018, y + sy * (i * 0.0045 + (1 - Math.cos(a)) * 0.01), 0.004 + i * 0.005),
          );
        }
        b.add(o.strM, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, o.W * 0.8, 5, false));
      }
      for (const a of [0.6, 1.9, 2.9, 4.3, 5.4]) {
        const x = Math.cos(a) * A;
        const y = HY + Math.sin(a) * B;
        b.add(soot, ellipsoid([0.022, 0.022, 0.018], V(x, y, 0.004), 8, 6));
      }
      // 线床中间一大块烤黑的
      b.add(soot, slab(ovalShape(0.11, 0.14, 0, HY), 0.002).translate(0, 0, 0.0035));
    });
  } else if (odd === 'honey') {
    // 握把上一圈圈金黄的蜂蜜，底盖下面挂一滴；一只蜜蜂绕着握把转
    const hm = k.m('clothWhite', [0xffe070, 0xf0a828, 0xa05a20], { ...SMALL_O, lightUp: 0.9, convex: 0.7, edge: 0.6 });
    const gl = k.flat(0xfffaf0, 'clothWhite');
    part('honey', (b) => {
      for (const [y, a, r] of [
        [0.0, 0.3, 0.012],
        [0.05, 2.0, 0.014],
        [0.1, 4.0, 0.011],
        [0.13, 1.0, 0.01],
        [-0.03, 3.3, 0.013],
      ] as const) {
        const x = Math.cos(a) * 0.02;
        const z = Math.sin(a) * 0.02;
        b.add(hm, ellipsoid([r, r * 1.8, r], V(x, y, z), 8, 6));
        b.add(gl, ellipsoid([r * 0.3, r * 0.5, r * 0.3], V(x * 1.4, y + r * 0.6, z * 1.4 + 0.002), 4, 3));
      }
      b.add(hm, ellipsoid([0.012, 0.012, 0.012], V(0, -0.088, 0), 8, 6));
      b.add(hm, capsule(V(0, -0.075, 0), V(0, -0.088, 0), 0.006, 5));
    });
    const bee = new THREE.Group();
    bee.name = 'bee';
    const bb = k.bin();
    const yel = k.m('clothWhite', [0xffe050, 0xe8b030, 0x8a5a30], { ...SMALL_O, convex: 0.5 });
    const blk = k.flat(0x1c1828);
    const wing = k.m('clothWhite', [0xffffff, 0xe0e8f4, 0x9aa4c8], { ...SMALL_O, edge: 0.4 });
    bb.add(yel, ellipsoid([0.018, 0.013, 0.013], V(0, 0, 0), 10, 8));
    for (const x of [-0.005, 0.006]) bb.add(blk, ellipsoid([0.0035, 0.0135, 0.0135], V(x, 0, 0), 6, 6));
    bb.add(blk, ellipsoid([0.008, 0.008, 0.008], V(0.019, 0.002, 0), 6, 5));
    bb.add(wing, ellipsoid([0.01, 0.014, 0.003], V(-0.002, 0.016, 0.006), 6, 4));
    bb.add(wing, ellipsoid([0.01, 0.014, 0.003], V(-0.002, 0.016, -0.006), 6, 4));
    bb.done(bee, 'bee');
    g.add(bee);
    bee.userData.update = (_dt: number, t: number) => {
      const a = t * 3.2;
      bee.position.set(Math.cos(a) * 0.08, 0.06 + Math.sin(t * 7) * 0.02, Math.sin(a) * 0.08 + 0.02);
      bee.rotation.set(0, -a + Math.PI / 2, Math.sin(t * 40) * 0.2);
    };
    bee.userData.update(0, 0.4);
  } else if (odd === 'cry') {
    // 拍面上半截一张小脸：两只黑眼睛（高光）、往下撇的眉毛、张着哭的嘴；眼泪一颗颗往下掉
    const ink = k.flat(0x241c34);
    const gl = k.flat(0xfffaf0, 'clothWhite');
    const mouthM = k.flat(0x7a2a48, 'clothWhite');
    const z = 0.006;
    part('face', (b) => {
      for (const s of [-1, 1]) {
        b.add(ink, slab(ovalShape(0.03, 0.038, s * 0.042, HY + 0.045), 0.003).translate(0, 0, z));
        b.add(gl, slab(ovalShape(0.01, 0.012, s * 0.042 - 0.006, HY + 0.055), 0.003).translate(0, 0, z + 0.002));
        b.add(ink, slab(barShape(s * 0.025, HY + 0.08, s * 0.06, HY + 0.07, 0.008), 0.003).translate(0, 0, z));
      }
      const m = new THREE.Shape();
      m.moveTo(-0.03, HY - 0.03);
      m.quadraticCurveTo(0, HY + 0.0, 0.03, HY - 0.03);
      m.quadraticCurveTo(0, HY - 0.016, -0.03, HY - 0.03);
      b.add(mouthM, slab(ovalShape(0.05, 0.034, 0, HY - 0.032), 0.003).translate(0, 0, z));
      b.add(ink, slab(m, 0.003).translate(0, 0.0, z + 0.001));
      // 两道泪痕（从眼睛往下流到拍框）
      const tearM = k.m('clothBlue', [0xb4ecff, 0x62bcf2, 0x3a70c0], SMALL_O);
      for (const s of [-1, 1])
        b.add(
          tearM,
          slab(barShape(s * 0.05, HY + 0.026, s * 0.056, HY - 0.1, 0.008), 0.003).translate(0, 0, z + 0.001),
        );
    });
    const tears = new THREE.Group();
    tears.name = 'tears';
    g.add(tears);
    const ds: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const d = dropMesh(k, 0.012);
      tears.add(d);
      ds.push(d);
    }
    tears.userData.update = (_dt: number, t: number) => {
      ds.forEach((d, i) => {
        const ph = (t * 1.1 + i * 0.5) % 1;
        const s = i % 2 ? 1 : -1;
        d.position.set(s * (0.05 + ph * 0.01), HY + 0.02 - ph * 0.12, z + 0.008);
        d.visible = ph < 0.85;
      });
    };
    tears.userData.update(0, 0.3);
  } else {
    // 新球绒毛：拍面上、拍框上一撮撮黄绿的绒毛
    const fz = k.m('clothWhite', [0xecf464, 0xc8d444, 0x76883e], { ...SMALL_O, edge: 0.25, convex: 0.2 });
    part('fluff', (b) => {
      let n = 0;
      for (const x of o.mains)
        for (const y of o.crosses) {
          n++;
          if (n % 2 || Math.abs(x) > o.chordY(0) || Math.abs(y - HY) > o.chordY(x) - 0.01) continue;
          const r = 0.012 + (n % 3) * 0.003;
          b.add(fz, ellipsoid([r, r, r * 0.7], V(x, y, 0.008), 7, 5));
          for (const [dx, dy] of [
            [-1, 1],
            [1, -0.6],
            [0.8, 1],
            [-1, -0.8],
          ] as const)
            b.add(fz, capsule(V(x, y, 0.01), V(x + dx * r * 1.6, y + dy * r * 1.5, 0.018), r * 0.25, 4));
        }
      for (const a of [0.3, 1.2, 2.2, 3.4, 4.6, 5.6]) {
        const r = 0.014;
        b.add(fz, ellipsoid([r, r, r], V(Math.cos(a) * A, HY + Math.sin(a) * B, 0.006), 7, 5));
      }
    });
  }
}

/** 空塑料水瓶：原点 = 握点（瓶腰），瓶口沿 −y（倒提着），瓶身空的（浅青、没有水线） */
export function bottleGeo(k: PKit): THREE.Group {
  const g = new THREE.Group();
  g.name = 'bottle';
  const b = k.bin();
  const clear = k.m('clothBlue', [0xe6faff, 0xb4dcf0, 0x6a8cb8], { ...SMALL_O, lightUp: 0.8, convex: 0.5 });
  const cap = k.m('clothBlue', CLOTH.blue, SMALL_O);
  const label = k.m('clothWhite', CLOTH.white, SMALL_O);
  b.add(clear, new THREE.CylinderGeometry(0.034, 0.034, 0.17, 12).translate(0, 0.02, 0));
  b.add(clear, new THREE.CylinderGeometry(0.034, 0.014, 0.05, 12).translate(0, -0.088, 0));
  b.add(clear, new THREE.CylinderGeometry(0.013, 0.013, 0.02, 10).translate(0, -0.12, 0));
  b.add(cap, new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10).translate(0, -0.14, 0));
  b.add(label, new THREE.CylinderGeometry(0.0355, 0.0355, 0.05, 12).translate(0, 0.03, 0));
  // 瓶底一圈凸起（看得出是瓶底、朝上）
  b.add(clear, new THREE.CylinderGeometry(0.03, 0.034, 0.012, 12).translate(0, 0.111, 0));
  b.done(g, 'bottle');
  return g;
}

/** 拍包（长方的、背在背上）：原点 = 包的中心；包长沿 y，背面贴着身子（−z 是外面）。三截拍柄从顶上右边露出来 */
export function racketBagGeo(k: PKit, color: Cloth): THREE.Group {
  const g = new THREE.Group();
  g.name = 'racket-bag';
  const c = CLOTH[color];
  const m = k.m(clothKey(color), c, CLOTH_O);
  const dk = k.m(clothKey(color), [c[1], c[2], c[2]], CLOTH_O);
  const zip = k.m('clothWhite', CLOTH.gray, SMALL_O);
  const b = k.bin();
  b.add(m, rbox(0.34, 0.78, 0.17, V(0, 0, 0), 0.07));
  b.add(dk, rbox(0.26, 0.3, 0.04, V(0, -0.16, -0.095), 0.03));
  b.add(zip, rbox(0.3, 0.012, 0.012, V(0, 0.32, -0.088), 0.004));
  b.add(zip, rbox(0.012, 0.6, 0.012, V(0.16, 0.0, -0.06), 0.004));
  // 拍柄（三把：手胶白 / 黑 / 红）从包顶右边伸出来
  const grips: Cloth[] = ['white', 'charcoal', 'red'];
  grips.forEach((gc, i) => {
    const gm = k.m(clothKey(gc), CLOTH[gc], SMALL_O);
    const x = -0.09 + i * 0.065;
    b.add(gm, new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8).translate(x, 0.5 + (i % 2) * 0.03, 0));
    b.add(
      k.m('clothWhite', CLOTH.charcoal, SMALL_O),
      new THREE.CylinderGeometry(0.026, 0.024, 0.024, 8).translate(x, 0.64 + (i % 2) * 0.03, 0),
    );
  });
  b.done(g, 'racket-bag');
  return g;
}

/** 两根肩带（脊坐标）：背后 → 肩头 → 胸前 → 腋下，正面看得见 */
export function strapsGeo(k: PKit, color: Cloth, stout: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'straps';
  const c = CLOTH[color];
  const m = k.m(clothKey(color), [c[1], c[2], c[2]], { ...CLOTH_O, edge: 0.4 });
  const buckle = k.m('clothWhite', CLOTH.gray, SMALL_O);
  const b = k.bin();
  for (const s of [-1, 1]) {
    const x = s * 0.1 * stout;
    const pts = [
      V(x * 1.1, 0.3, -0.16),
      V(x * 1.05, 0.45, -0.06),
      V(x, 0.47, 0.03),
      V(x * 0.95, 0.4, 0.12 * stout),
      V(x * 1.15, 0.26, 0.135 * stout),
      V(x * 1.65, 0.16, 0.11 * stout),
      V(x * 1.85, 0.12, 0.0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    b.add(m, new THREE.TubeGeometry(curve, 30, 0.017, 6, false).scale(1, 1, 1));
    const p = curve.getPoint(0.55);
    b.add(buckle, rbox(0.04, 0.03, 0.016, V(p.x, p.y, p.z + 0.012), 0.006));
  }
  b.done(g, 'straps');
  return g;
}

/** 拉杆箱：原点 = 拉杆把手（握点）；箱子在把手下面（往后倾、轮子着地由摆的人调） */
export function suitcaseGeo(k: PKit, color: Cloth, big: boolean): THREE.Group {
  const g = new THREE.Group();
  g.name = 'suitcase';
  const c = CLOTH[color];
  const m = k.m(clothKey(color), c, { ...CLOTH_O, convex: 0.3 });
  const dk = k.m(clothKey(color), [c[1], c[2], c[2]], CLOTH_O);
  const metal = k.m('clothWhite', [0xd8d4e4, 0xa8a4bc, 0x5e5a7a], SMALL_O);
  const blk = k.m('clothWhite', CLOTH.black, SMALL_O);
  const tag = k.m('clothWhite', CLOTH.yellow, SMALL_O);
  const b = k.bin();
  const H = big ? 0.6 : 0.44;
  const Wd = big ? 0.42 : 0.34;
  const D = big ? 0.25 : 0.2;
  const rod = big ? 0.36 : 0.3;
  // 把手 + 两根拉杆
  b.add(blk, capsule(V(-0.08, 0, 0), V(0.08, 0, 0), 0.016, 8));
  for (const s of [-1, 1])
    b.add(metal, new THREE.CylinderGeometry(0.009, 0.009, rod, 6).translate(s * 0.08, -rod / 2, 0));
  // 箱身（三道竖棱）、轮子
  const top = -rod;
  b.add(m, rbox(Wd, H, D, V(0, top - H / 2, 0), 0.045));
  for (const x of [-Wd / 4, 0, Wd / 4]) b.add(dk, rbox(0.022, H - 0.06, 0.012, V(x, top - H / 2, D / 2), 0.006));
  b.add(blk, rbox(0.12, 0.03, 0.04, V(0, top - 0.005, D / 2 - 0.03), 0.01));
  for (const s of [-1, 1])
    b.add(
      blk,
      new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10)
        .rotateZ(Math.PI / 2)
        .translate(s * (Wd / 2 - 0.05), top - H - 0.018, -D / 2 + 0.04),
    );
  // 行李牌（挂在把手上）
  b.add(tag, rbox(0.05, 0.07, 0.008, V(0.11, -0.08, 0.02), 0.008));
  b.add(blk, capsule(V(0.08, 0, 0), V(0.11, -0.045, 0.02), 0.003, 4));
  b.done(g, 'suitcase');
  g.userData.height = rod + H + 0.048;
  return g;
}

/** 旅行包（斜挎）：原点 = 包的中心 */
export function duffelGeo(k: PKit, color: Cloth): THREE.Group {
  const g = new THREE.Group();
  g.name = 'duffel';
  const c = CLOTH[color];
  const m = k.m(clothKey(color), c, CLOTH_O);
  const dk = k.m(clothKey(color), [c[1], c[2], c[2]], CLOTH_O);
  const b = k.bin();
  b.add(m, capsule(V(-0.13, 0, 0), V(0.13, 0, 0), 0.11, 12));
  b.add(dk, rbox(0.3, 0.012, 0.012, V(0, 0.1, 0.03), 0.004));
  for (const s of [-1, 1]) b.add(dk, ellipsoid([0.02, 0.105, 0.105], V(s * 0.2, 0, 0), 8, 8));
  b.done(g, 'duffel');
  return g;
}

/** 护肘（黑色氯丁橡胶套，上下一道彩边）：套在肘组上（原点 = 肘，上臂沿 +y 回肩、前臂沿 −y） */
export function sleeveGeo(k: PKit, upper: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sleeve';
  const m = k.m('clothBlue', [0x4a4660, 0x34304a, 0x1c1a2e], { ...CLOTH_O, convex: 0.3 });
  const edge = k.m('clothBlue', CLOTH.teal, SMALL_O);
  const b = k.bin();
  b.add(m, frustum(V(0, upper, 0), V(0, -0.0, 0), 0.058, 0.056, 14));
  b.add(m, ellipsoid([0.057, 0.04, 0.057], V(0, 0, 0), 12, 8));
  b.add(edge, frustum(V(0, upper + 0.012, 0), V(0, upper, 0), 0.059, 0.059, 14));
  b.done(g, 'sleeve-up');
  return g;
}
export function sleeveLowGeo(k: PKit, lower: number): THREE.Group {
  const g = new THREE.Group();
  const m = k.m('clothBlue', [0x4a4660, 0x34304a, 0x1c1a2e], { ...CLOTH_O, convex: 0.3 });
  const edge = k.m('clothBlue', CLOTH.teal, SMALL_O);
  const b = k.bin();
  b.add(m, frustum(V(0, 0.0, 0), V(0, -lower, 0), 0.054, 0.05, 14));
  b.add(edge, frustum(V(0, -lower, 0), V(0, -lower - 0.012, 0), 0.051, 0.051, 14));
  b.done(g, 'sleeve-low');
  return g;
}

/**
 * 贴在圆柱（前臂）表面上的一条带子：path(t) 给 t∈[0,1] 时带子中线的角度（0 = 正前方 +z，往 side·x 转）和 y；
 * 宽 w 米，两头圆（半圆收口）。原点 = 圆柱轴，半径 r（贴着皮肤再抬一点）
 */
function skinStrip(path: (t: number) => [number, number], side: number, w: number, r: number, n = 24) {
  const across = 5;
  const pos: number[] = [];
  const idx: number[] = [];
  const half = w / 2;
  // 带子总长（米，按表面量）
  let total = 0;
  for (let i = 1; i <= 40; i++) {
    const p0 = path((i - 1) / 40);
    const p1 = path(i / 40);
    total += Math.hypot((p1[0] - p0[0]) * r, p1[1] - p0[1]);
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [a, y] = path(t);
    // 中线的切向（表面上：角度 × r、y）→ 横向 = 切向转 90°
    const p0 = path(Math.max(0, t - 0.02));
    const p1 = path(Math.min(1, t + 0.02));
    let tx = (p1[0] - p0[0]) * r;
    let ty = p1[1] - p0[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    // 两头收成半圆
    const d = Math.min(t, 1 - t) * total;
    const k = d >= half ? 1 : Math.sqrt(Math.max(0.03, 1 - ((half - d) / half) ** 2));
    for (let j = 0; j <= across; j++) {
      const u = (j / across - 0.5) * 2 * half * k;
      const aa = a + (-ty * u) / r;
      const yy = y + tx * u;
      pos.push(side * Math.sin(aa) * r, yy, Math.cos(aa) * r);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < across; j++) {
      const q = i * (across + 1) + j;
      const q2 = q + across + 1;
      if (side > 0) idx.push(q, q2, q + 1, q + 1, q2, q2 + 1);
      else idx.push(q, q + 1, q2, q + 1, q2 + 1, q2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 肌贴（运动贴布）：前臂外侧一条 Y 形的亮蓝贴布——腕上一截底、往肘那边分成两条尾巴包着肌肉，肘下再横贴一条短的；
 * 贴布是平的、贴着皮肤、四角圆，上面一道浅色波浪纹（肌贴的胶纹）。前臂组坐标（原点 = 肘，沿 −y）
 */
export function tapeGeo(k: PKit, side: number, len: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'tape';
  const m = k.m('clothBlue', [0x7ad8ff, 0x2e9ee6, 0x1c4c8e], {
    ...SMALL_O,
    lightUp: 0.7,
    bands: [-0.6, -0.05],
    edge: 0.55,
    convex: 0.15,
  });
  const wave = k.m('clothBlue', [0xc8f0ff, 0xa0dcf8, 0x6aa8d8], { ...SMALL_O, edge: 0, convex: 0 });
  const b = k.bin();
  const r = 0.0445;
  const y = (t: number) => -0.035 - t * (len - 0.07);
  const strips: { path: (t: number) => [number, number]; w: number }[] = [
    // 底（腕上）：t 0.55 → 1
    { path: (t) => [0.55, y(0.55 + t * 0.42)], w: 0.03 },
    // 两条尾巴：从分叉处往肘那边分开
    { path: (t) => [0.55 - t * 0.55, y(0.58 - t * 0.56)], w: 0.022 },
    { path: (t) => [0.55 + t * 0.6, y(0.58 - t * 0.56)], w: 0.022 },
    // 肘下横的一条
    { path: (t) => [-0.25 + t * 1.6, y(0.16)], w: 0.024 },
  ];
  for (const st of strips) {
    b.add(m, skinStrip(st.path, side, st.w, r));
    // 胶纹：两道细波浪顺着贴布走
    for (const off of [0]) {
      const wp = (t: number): [number, number] => {
        const [a, yy] = st.path(0.08 + t * 0.84);
        return [a + (off * st.w + Math.sin(t * 14) * st.w * 0.22) / r, yy];
      };
      b.add(wave, skinStrip(wp, side, 0.0028, r + 0.0012, 40));
    }
  }
  b.done(g, 'tape');
  return g;
}

/** 手腕的绷带：几圈白纱布 + 一截耷拉的尾巴（前臂组坐标：腕在 y = −len） */
export function wrapGeo(k: PKit, len: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'wrap';
  const m = k.m('clothWhite', [0xfffcf4, 0xe8e0d8, 0x9a94b0], { ...SMALL_O, convex: 0.25 });
  const b = k.bin();
  for (let i = 0; i < 4; i++)
    b.add(
      m,
      new THREE.TorusGeometry(0.044, 0.011, 6, 16)
        .rotateX(Math.PI / 2 + (i % 2 ? 0.25 : -0.25))
        .translate(0, -len + 0.012 + i * 0.022, 0),
    );
  b.add(m, frustum(V(0, -len + 0.005, 0), V(0, -len + 0.08, 0), 0.046, 0.045, 14));
  b.add(m, rbox(0.022, 0.06, 0.006, V(0.03, -len + 0.0, 0.04), 0.003).rotateZ(-0.3));
  b.done(g, 'wrap');
  return g;
}

/** 衣服湿了的几片：贴着身子（车削的躯干）的一层，只留湿的那几块（腋下、领口往下一道、后背一大片），边是不规则的 */
export function wetGeo(k: PKit, shirt: Cloth, stout: number, zs: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'wet';
  const m = k.m(clothKey(shirt), wetRamp(CLOTH[shirt]), { ...CLOTH_O, edge: 0.05, convex: 0 });
  const prof: [number, number][] = [
    [0.168, -0.05],
    [0.16, 0.06],
    [0.168, 0.18],
    [0.184, 0.28],
    [0.186, 0.34],
    [0.165, 0.395],
    [0.12, 0.43],
    [0.06, 0.45],
  ];
  const rAt = (y: number) => {
    for (let i = 1; i < prof.length; i++)
      if (y <= prof[i][1]) {
        const t = (y - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1]);
        return THREE.MathUtils.lerp(prof[i - 1][0], prof[i][0], t);
      }
    return prof[prof.length - 1][0];
  };
  const wob = (a: number, y: number) => Math.sin(a * 9 + y * 31) * 0.012 + Math.sin(a * 23 - y * 17) * 0.007;
  /** a = 方位（0 = 正前，±π 背后），y = 脊坐标高度 */
  const wet = (a: number, y: number) => {
    const aa = Math.abs(a);
    const w = wob(a, y);
    // 胸口正中一大团（领口下面，边是不规则的），下面挂一滴
    const v = (aa / (0.5 + w * 5)) ** 2 + ((y - 0.31) / (0.1 + w)) ** 2 < 1;
    const drip = aa < 0.08 + w && y > 0.16 + w && y < 0.24;
    // 腋下一大块（两侧，月牙）
    const pit = Math.abs(aa - Math.PI / 2) < 0.38 + w * 6 && y > 0.2 + w * 2 && y < 0.37;
    // 后背：肩胛之间一大片往下流
    const back = aa > 2.25 + w * 5 && y > 0.06 + Math.abs(Math.PI - aa) * 0.25 + w * 2 && y < 0.42;
    return v || drip || pit || back;
  };
  const NA = 96;
  const NY = 60;
  const y0 = -0.04;
  const y1 = 0.445;
  const pos: number[] = [];
  const pt = (a: number, y: number) => {
    const r = rAt(y) + 0.0035;
    return [Math.sin(a) * r * stout, y, Math.cos(a) * r * zs];
  };
  for (let i = 0; i < NA; i++)
    for (let j = 0; j < NY; j++) {
      const a0 = -Math.PI + (i / NA) * Math.PI * 2;
      const a1 = -Math.PI + ((i + 1) / NA) * Math.PI * 2;
      const ya = y0 + (j / NY) * (y1 - y0);
      const yb = y0 + ((j + 1) / NY) * (y1 - y0);
      if (!wet((a0 + a1) / 2, (ya + yb) / 2)) continue;
      const p00 = pt(a0, ya);
      const p10 = pt(a1, ya);
      const p01 = pt(a0, yb);
      const p11 = pt(a1, yb);
      pos.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'wet';
  g.add(mesh);
  k.ctx.mats.prepare(g);
  return g;
}

/** 一颗汗珠（立体水滴，尖朝上） */
export function sweatMat(k: PKit): Mat {
  return k.m('clothBlue', [0xb4ecff, 0x62bcf2, 0x3a70c0], {
    ...SMALL_O,
    lightUp: 0.4,
    bands: [-0.6, 0.35],
    convex: 0.6,
    edge: 0.7,
  });
}
export function dropMesh(k: PKit, r: number, m?: Mat): THREE.Mesh {
  const mesh = new THREE.Mesh(dropGeo(r, r * 2.6, V(0, 0, 0)), m ?? sweatMat(k));
  k.ctx.mats.prepare(mesh);
  return mesh;
}

/** 漫画记号：疼（三道红线放射，一跳一跳）、手抖（两边各两道弧）、热（头顶三道波浪）。平片，朝 +z */
export function markGeo(k: PKit, kind: 'throb' | 'shake' | 'heat'): THREE.Group {
  const g = new THREE.Group();
  g.name = `mark-${kind}`;
  const b = k.bin();
  if (kind === 'throb') {
    const m = k.flat(0xff4a4a, 'clothRed' as never);
    for (const a of [-0.5, 0.35, 1.2]) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.add(m, slab(barShape(c * 0.05, s * 0.05, c * 0.095, s * 0.095, 0.014), 0.006));
    }
  } else if (kind === 'shake') {
    const m = k.flat(0xfff6e6, 'clothWhite');
    for (const s of [-1, 1])
      for (const r of [0.06, 0.085])
        b.add(
          m,
          slab(
            arcShape(r, 0.009, s < 0 ? Math.PI * 0.75 : -Math.PI * 0.25, s < 0 ? Math.PI * 1.25 : Math.PI * 0.25),
            0.006,
          ),
        );
  } else {
    const m = k.flat(0xff8a4a, 'clothRed' as never);
    for (const x of [-0.07, 0, 0.07]) {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 8; i++) pts.push([x + Math.sin((i / 8) * Math.PI * 2) * 0.014, (i / 8) * 0.1]);
      for (const s of polyline(pts, 0.012)) b.add(m, slab(s, 0.006));
    }
  }
  b.done(g, `mark-${kind}`);
  return g;
}

/** 冰袋（递了冰袋：贴在后颈 / 手里）、毛巾（搭在脖子上）、电解质（手里一瓶） */
export function iceGeo(k: PKit): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ice';
  const b = k.bin();
  b.add(k.m('clothBlue', [0xc4f0ff, 0x88c8f0, 0x3a6aa8], SMALL_O), rbox(0.14, 0.1, 0.035, V(0, 0, 0), 0.02));
  b.add(k.m('clothWhite', CLOTH.white, SMALL_O), rbox(0.05, 0.03, 0.01, V(-0.03, 0.02, 0.019), 0.006));
  b.done(g, 'ice');
  return g;
}
export function neckTowelGeo(k: PKit, stout: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'towel';
  const m = k.m('clothWhite', CLOTH.white, CLOTH_O);
  const t = k.m('clothBlue', CLOTH.teal, CLOTH_O);
  const b = k.bin();
  for (const s of [-1, 1]) {
    const pts = [
      V(s * 0.03, 0.47, -0.1),
      V(s * 0.09, 0.47, -0.02),
      V(s * 0.1, 0.44, 0.08 * stout),
      V(s * 0.09, 0.3, 0.135 * stout),
      V(s * 0.09, 0.18, 0.14 * stout),
    ];
    b.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.03, 6, false).scale(1, 1, 1));
    b.add(t, frustum(V(s * 0.09, 0.2, 0.14 * stout), V(s * 0.09, 0.17, 0.14 * stout), 0.032, 0.032, 8));
  }
  b.add(
    m,
    new THREE.TorusGeometry(0.1, 0.03, 6, 16, Math.PI)
      .rotateX(Math.PI / 2)
      .rotateZ(Math.PI)
      .translate(0, 0.46, -0.02),
  );
  b.done(g, 'towel');
  return g;
}

export type { Ramp };
