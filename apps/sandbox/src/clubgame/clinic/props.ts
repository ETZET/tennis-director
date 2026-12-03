// 门诊的小 3D 东西（专门的一幕里、总监手里）：货架上的东西、一颗网球、手术里取出来的东西、包围盒小工具。
// 货架：旧的九样（线、避震器……，旧的那几幕还在用）+ 假医学的十样（CASES，2026-12-01：A 手胶 / 拍套 / 陀螺 · B 耳塞 / 墨镜 / 口罩 ·
// C 饼干 / 闪电香蕉 · 冰柜 冰镇拍套 · 墙上 打气筒）。手术里取的：开会的小人、小裁判连椅子、肘里那颗还在弹的球。
// 会动的（陀螺倒着转、香蕉的火花、冷气、小人吵架、小裁判挣扎、球在弹）挂 userData.update(dt, t)：一幕每帧调；只动自己的子节点。
// 人身上 / 手里的样子归近景人像（clubgame/portrait.ts、clubsite/portrait/）；穿线机上的拍子、线卷归 flat-racket.ts；布景归 sets.ts。
// 尺寸按设计纹素（0.09 米）；材质用分图的 clinic-kit（clubvista/assets/clinic-kit.ts，只读引用）。
import * as THREE from 'three';
import { FACE, kit, ROUND, TOP } from '../../clubvista/assets/clinic-kit';
import { COL, type StageKit, sk } from '../../clubvista/assets/stage-kit';
import type { AssetCtx } from '../../clubvista/ctx';

type Ramp = [number, number, number];
export const C = {
  coral: [0xf07060, 0xc04a52, 0x642a58] as Ramp,
  cream: [0xfff4dc, 0xe0d4c0, 0x8a849e] as Ramp,
  grey: [0x8a8aa8, 0x62628a, 0x3a3a5e] as Ramp,
  dark: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  lime: [0xd8f050, 0xa8c43a, 0x4e6a50] as Ramp,
  yellow: [0xffd860, 0xe0a840, 0x7a5a50] as Ramp,
  blue: [0x6aa8f0, 0x3a78c8, 0x2a3c80] as Ramp,
  ice: [0xb4ecff, 0x7cc4f0, 0x3a6aa8] as Ramp,
  orange: [0xffa060, 0xe07448, 0x744054] as Ramp,
  pink: [0xffa0c0, 0xe070a0, 0x704470] as Ramp,
  white: [0xf6f0e4, 0xd0cadc, 0x7a78a0] as Ramp,
  teal: [0x6ad4c4, 0x34a0a4, 0x245a72] as Ramp,
  red: [0xff6a5a, 0xd8404e, 0x7a2a50] as Ramp,
  sweat: [0xc8f0ff, 0x8cc8f0, 0x4a7ab0] as Ramp,
  wood: [0xe8b880, 0xc08a60, 0x6a4a58] as Ramp,
  floor: [0x9aa0c8, 0x7a80ac, 0x4a4e7a] as Ramp,
  wall: [0x5a5a8a, 0x48487a, 0x2e2e58] as Ramp,
  court: [0x5a9ad8, 0x3c78b8, 0x2a4a88] as Ramp,
};

/** 货架上的一样东西（拿在手里、递出去、一幕里摆着的）：约 0.25 米，底面在原点。id 是旧的九样或者假医学的十样 */
export function itemMesh(ctx: AssetCtx, it: string): THREE.Group {
  const fresh = NEW_ITEMS[it];
  if (fresh) {
    const g = fresh(ctx);
    g.name = `item-${it}`;
    return g;
  }
  const k = kit(ctx);
  const m = (c: Ramp, o: object = ROUND) => k.m('clothTeal', c, o);
  switch (it) {
    case 'string':
      k.disc(m(C.lime), 1.4, 1.2, 0, 1.4, 0, 10);
      k.disc(m(C.dark), 0.5, 1.4, 0, 1.4, 0, 6);
      break;
    case 'damp':
      k.box(m(C.yellow, FACE), 1.4, 1.0, 1.0, 0, 0, 0);
      break;
    case 'grip':
      k.cyl(m(C.white), 0.9, 3.2, 0, 0, 0, 8);
      k.cyl(m(C.coral), 0.95, 0.5, 0, 3.2, 0, 8);
      break;
    case 'sleeve':
      k.cyl(m(C.dark), 1.1, 2.6, 0, 0, 0, 8);
      k.cyl(m(C.grey), 1.15, 0.4, 0, 2.6, 0, 8);
      break;
    case 'tape':
      k.disc(m(C.pink), 1.2, 1.0, 0, 1.2, 0, 10);
      k.disc(m(C.white), 0.5, 1.1, 0, 1.2, 0, 6);
      break;
    case 'wrap':
      k.disc(m(C.white), 1.2, 1.3, 0, 1.2, 0, 10);
      k.disc(m(C.cream), 0.5, 1.4, 0, 1.2, 0, 6);
      break;
    case 'ice':
      k.box(m(C.ice, TOP), 2.6, 0.8, 1.8, 0, 0, 0);
      k.box(m(C.white, TOP), 0.6, 0.3, 0.6, -0.6, 0.8, 0.3);
      break;
    case 'salts':
      k.cyl(m(C.orange), 0.8, 2.8, 0, 0, 0, 8);
      k.cyl(m(C.white), 0.4, 0.6, 0, 2.8, 0, 6);
      k.box(m(C.white, FACE), 1.2, 1.0, 0.2, 0, 1.0, 0.75);
      break;
    case 'towel':
      k.box(m(C.white, TOP), 2.4, 0.5, 1.6, 0, 0, 0);
      k.box(m(C.teal, TOP), 2.4, 0.2, 1.62, 0, 0.5, 0);
      k.box(m(C.white, TOP), 2.4, 0.4, 1.6, 0, 0.7, 0);
      break;
  }
  const g = k.done(`item-${it}`);
  g.name = `item-${it}`;
  return g;
}

/** 一颗网球 */
export function ballMesh(ctx: AssetCtx): THREE.Group {
  const k = kit(ctx);
  k.cyl(k.m('clothTeal', C.lime, ROUND), 0.75, 1.5, 0, -0.75, 0, 8);
  return k.done('ball');
}
/** obj 里所有网格在 parent 坐标里的包围盒 */
export function boxIn(obj: THREE.Object3D, parent: THREE.Object3D): THREE.Box3 {
  parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const b = new THREE.Box3();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox?.clone();
    if (!bb) return;
    bb.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    b.union(bb);
  });
  return b;
}

// ═══ 假医学的新东西（CASES，2026-12-01）════════════════════════════════════════════
// 单位米（stage-kit 的 sk）；底面在原点，正面朝 +z（一幕的镜头几乎平视）。

type Mk = (ctx: AssetCtx) => THREE.Group;
const PI = Math.PI;
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** 一段管子（按点走） */
const tube = (pts: THREE.Vector3[], r: number, seg = 24) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 6, false);
/** 平面形状挤出来（z 居中、带一点倒角 = 鼓鼓的软东西） */
function puff(sh: THREE.Shape, depth: number, bevel: number): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(sh, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  }).translate(0, 0, -depth / 2);
}
function roundRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** 几个合好的部件拼一个组（会动的部件单独一个子组） */
function group(name: string, ...parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  for (const p of parts) g.add(p);
  return g;
}
const CHROME = COL.chrome;
const FROST: Ramp = [0xffffff, 0xe4f6ff, 0x9ac8e8];
/** 永远亮档的小东西（火花、冷气、动感线） */
const BRIGHT = { lightUp: 1, bands: [-2, -1.5] as [number, number], edge: 0.3, convex: 0 };

/** 拍套（拍头形的软套 + 一圈拉链 + 拉链头；冰镇的那个浅蓝结霜） */
function coverBody(q: StageKit, body: Ramp, frost: boolean) {
  const m = q.m('clothBlue', body, { ...ROUND, convex: 0.45 });
  const zip = q.m('metal', CHROME, ROUND);
  const HY = 0.17;
  const A = 0.095;
  const B = 0.12;
  const head = new THREE.Shape();
  head.absellipse(0, HY, A, B, 0, PI * 2, false, 0);
  q.geo(m, puff(head, 0.03, 0.014));
  // 拍喉那一截：往下收窄的套口
  const neck = new THREE.Shape();
  neck.moveTo(-0.045, HY - B + 0.02);
  neck.lineTo(0.045, HY - B + 0.02);
  neck.lineTo(0.026, 0.0);
  neck.lineTo(-0.026, 0.0);
  neck.closePath();
  q.geo(m, puff(neck, 0.022, 0.01));
  // 套口一圈收边（深一档）
  q.geo(
    q.m('clothBlue', [body[1], body[2], body[2]], ROUND),
    new THREE.BoxGeometry(0.062, 0.014, 0.05).translate(0, 0.007, 0),
  );
  // 拉链：沿拍头一圈（正面边上），拉链头挂在右上
  const pts = new THREE.EllipseCurve(0, HY, A - 0.012, B - 0.012, 0, PI * 2, false, 0)
    .getPoints(48)
    .map((p) => V3(p.x, p.y, 0.031));
  q.geo(zip, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.0045, 4, true));
  q.geo(zip, new THREE.BoxGeometry(0.016, 0.03, 0.008).rotateZ(-0.6).translate(0.07, HY + 0.09, 0.036));
  if (frost) {
    // 结霜：一层白点 + 顶上一道白霜
    const fm = q.m('clothWhite', FROST, { ...ROUND, lightUp: 0.9 });
    const spots: [number, number, number][] = [
      [-0.05, 0.2, 0.011],
      [0.03, 0.24, 0.009],
      [0.05, 0.13, 0.012],
      [-0.03, 0.12, 0.008],
      [0.0, 0.18, 0.01],
      [-0.065, 0.16, 0.007],
      [0.065, 0.2, 0.008],
      [-0.01, 0.25, 0.007],
    ];
    for (const [x, y, r] of spots) q.geo(fm, new THREE.SphereGeometry(r, 6, 4).scale(1, 1, 0.4).translate(x, y, 0.03));
    q.geo(fm, new THREE.BoxGeometry(0.08, 0.014, 0.036).translate(0, HY + B - 0.004, 0));
    // 三根冰溜子挂在套口
    for (const x of [-0.018, 0.0, 0.02])
      q.geo(fm, new THREE.ConeGeometry(0.006, 0.026, 5).rotateZ(PI).translate(x, HY - B + 0.008, 0.014));
  } else {
    // 正面一颗网球的小标
    q.geo(
      q.m('clothTeal', COL.lime, ROUND),
      new THREE.CylinderGeometry(0.026, 0.026, 0.008, 14).rotateX(PI / 2).translate(0, HY, 0.031),
    );
    q.geo(
      q.m('clothWhite', COL.paper, ROUND),
      new THREE.TorusGeometry(0.02, 0.003, 4, 12, PI).rotateZ(0.6).translate(0.012, HY, 0.036),
    );
  }
}

/** 冷气：几团白雾往下飘（冰镇拍套） */
function vapor(ctx: AssetCtx, x: number, y: number): THREE.Group {
  const puffs: THREE.Object3D[] = [];
  const g = new THREE.Group();
  g.name = 'vapor';
  for (let i = 0; i < 3; i++) {
    const q = sk(ctx);
    const m = q.m('clothWhite', [0xffffff, 0xeaf8ff, 0xb4d8f0], BRIGHT);
    q.geo(m, new THREE.SphereGeometry(0.016, 8, 6));
    q.geo(m, new THREE.SphereGeometry(0.011, 6, 4).translate(0.014, 0.004, 0));
    const p = q.done('vapor-puff');
    g.add(p);
    puffs.push(p);
  }
  g.userData.update = (_dt: number, t: number) => {
    puffs.forEach((p, i) => {
      const ph = (t * 0.45 + i / 3) % 1;
      p.position.set(x + Math.sin(ph * 5 + i) * 0.015 + (i - 1) * 0.05, y - ph * 0.12, 0.045);
      p.scale.setScalar(0.4 + Math.sin(ph * PI) * 0.8);
      p.visible = ph < 0.92;
    });
  };
  return g;
}

const NEW_ITEMS: Record<string, Mk> = {
  /** A1 手胶：一卷新手胶（朝你的一面看得见一圈圈的层），尾巴拆开一截铺在地上，顶上一块珊瑚色的封口贴 */
  grip(ctx) {
    const q = sk(ctx);
    const white = q.m('clothWhite', [0xfffaf0, 0xe8e2e4, 0x9a94b4], ROUND);
    const line = q.m('clothWhite', [0xd8d2dc, 0xb8b2c8, 0x7a76a0], ROUND);
    const hole = q.m('ironwork', COL.black, ROUND);
    const tab = q.m('clothTeal', COL.coral, ROUND);
    const Y = 0.08;
    q.disc(white, 0.078, 0.07, 0, Y, 0, 20);
    for (const r of [0.064, 0.05, 0.037]) q.geo(line, new THREE.TorusGeometry(r, 0.0022, 4, 28).translate(0, Y, 0.036));
    q.disc(hole, 0.024, 0.072, 0, Y, 0, 14);
    q.box(white, 0.13, 0.006, 0.06, 0.1, 0.0, 0);
    q.box(tab, 0.024, 0.009, 0.062, 0.175, 0.0, 0);
    q.box(tab, 0.03, 0.012, 0.074, 0, Y + 0.072, 0);
    return group('grip', q.done('grip'));
  },
  /** A2 拍套：拍头形的藏青软套、一圈拉链、正面一颗网球小标 */
  cover(ctx) {
    const q = sk(ctx);
    coverBody(q, COL.navy, false);
    return group('cover', q.done('cover'));
  },
  /** A3 陀螺：倒着转（顶上印着一道反方向的弯箭头、腰上一圈反方向的人字纹） */
  top(ctx) {
    const q = sk(ctx);
    const body = q.m('clothTeal', COL.orange, ROUND);
    const rim = q.m('clothTeal', COL.red, ROUND);
    const cap = q.m('clothTeal', COL.yellow, ROUND);
    const white = q.m('clothWhite', COL.paper, ROUND);
    const stem = q.m('ironwork', COL.dark, ROUND);
    q.geo(body, new THREE.CylinderGeometry(0.085, 0.012, 0.1, 16).translate(0, 0.062, 0));
    q.geo(stem, new THREE.SphereGeometry(0.012, 8, 6).translate(0, 0.012, 0));
    q.geo(rim, new THREE.CylinderGeometry(0.098, 0.098, 0.026, 18).translate(0, 0.122, 0));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2;
      q.geo(
        white,
        new THREE.BoxGeometry(0.026, 0.008, 0.006)
          .rotateZ(0.5)
          .translate(0, 0, 0.099)
          .rotateY(a)
          .translate(0, 0.122, 0),
      );
    }
    q.geo(cap, new THREE.CylinderGeometry(0.075, 0.09, 0.02, 18).translate(0, 0.145, 0));
    q.geo(white, new THREE.TorusGeometry(0.05, 0.006, 4, 20, PI * 1.3).rotateX(-PI / 2).translate(0, 0.156, 0));
    q.geo(white, new THREE.ConeGeometry(0.014, 0.026, 6).rotateZ(PI / 2).translate(0.0, 0.157, 0.05));
    q.geo(stem, new THREE.CylinderGeometry(0.011, 0.011, 0.06, 8).translate(0, 0.185, 0));
    const spin = q.done('top-spin');
    // 往镜头歪一点，顶上那道反方向的箭头看得见
    const tilt = group('top-tilt', spin);
    tilt.rotation.x = 0.5;
    tilt.position.y = 0.02;
    const g = group('top', tilt);
    g.userData.update = (dt: number) => {
      spin.rotation.y -= dt * 7;
    };
    return g;
  },
  /** B1 耳塞：一对泡沫耳塞（橙、黄绿），一根蓝绳连着 */
  plugs(ctx) {
    const q = sk(ctx);
    const cord = q.m('clothBlue', COL.club, ROUND);
    const cols = [COL.orange, COL.lime];
    [-0.06, 0.06].forEach((x, i) => {
      const m = q.m('clothTeal', cols[i], { ...ROUND, convex: 0.5 });
      q.geo(m, new THREE.CylinderGeometry(0.03, 0.034, 0.075, 12).translate(x, 0.07, 0));
      q.geo(m, new THREE.SphereGeometry(0.03, 12, 8).scale(1, 0.7, 1).translate(x, 0.108, 0));
      q.geo(m, new THREE.SphereGeometry(0.034, 12, 8).scale(1, 0.4, 1).translate(x, 0.034, 0));
    });
    q.geo(
      cord,
      tube(
        [
          V3(-0.06, 0.03, 0.01),
          V3(-0.05, 0.008, 0.03),
          V3(0, 0.004, 0.05),
          V3(0.05, 0.008, 0.03),
          V3(0.06, 0.03, 0.01),
        ],
        0.005,
      ),
    );
    return group('plugs', q.done('plugs'));
  },
  /** B2 "不回放"墨镜：黑镜片、镜腿上一个划掉的回放箭头（斜着摆，看得见那条镜腿） */
  shades(ctx) {
    const q = sk(ctx);
    const frame = q.m('ironwork', COL.black, ROUND);
    const lens = q.m('ironwork', [0x3a3a5c, 0x24243e, 0x12121e], { ...ROUND, convex: 0.6 });
    const shine = q.m('clothWhite', [0xffffff, 0xd8dcf0, 0x8a8cb0], { ...BRIGHT, edge: 0 });
    const white = q.m('clothWhite', COL.paper, ROUND);
    const red = q.m('clothTeal', COL.red, ROUND);
    const Y = 0.1;
    for (const s of [-1, 1]) {
      q.geo(frame, puff(roundRect(0.092, 0.066, 0.022), 0.008, 0.004).translate(s * 0.055, Y, 0));
      q.geo(lens, puff(roundRect(0.078, 0.054, 0.018), 0.008, 0.002).translate(s * 0.055, Y, 0.004));
      q.geo(
        shine,
        new THREE.BoxGeometry(0.03, 0.007, 0.004).rotateZ(0.6).translate(s * 0.055 - 0.012, Y + 0.012, 0.011),
      );
      q.geo(frame, new THREE.BoxGeometry(0.008, 0.012, 0.15).translate(s * 0.103, Y + 0.018, -0.075));
      q.geo(frame, new THREE.BoxGeometry(0.008, 0.03, 0.012).rotateX(-0.4).translate(s * 0.103, Y + 0.004, -0.152));
    }
    q.geo(frame, new THREE.BoxGeometry(0.026, 0.009, 0.008).translate(0, Y + 0.016, 0));
    q.geo(frame, new THREE.BoxGeometry(0.21, 0.012, 0.01).translate(0, Y + 0.033, 0));
    // 镜腿外侧（转过来朝你那条）：一块白贴纸，上面一个回放箭头（一圈弯箭头）被一道红杠划掉
    const tx = -0.109;
    const tz = -0.075;
    const ty = Y + 0.02;
    q.geo(white, new THREE.BoxGeometry(0.004, 0.05, 0.062).translate(tx + 0.001, ty, tz));
    q.geo(frame, new THREE.TorusGeometry(0.016, 0.004, 4, 16, PI * 1.5).rotateY(PI / 2).translate(tx - 0.002, ty, tz));
    q.geo(frame, new THREE.ConeGeometry(0.008, 0.014, 5).rotateX(PI / 2).translate(tx - 0.002, ty + 0.016, tz + 0.007));
    q.geo(red, new THREE.BoxGeometry(0.004, 0.008, 0.07).rotateX(0.7).translate(tx - 0.004, ty, tz));
    const body = q.done('shades');
    body.rotation.y = 0.75;
    return group('shades', body);
  },
  /** B3 防绒口罩：白口罩三道褶、两边耳带，正中一颗划掉的黄绿绒球 */
  mask(ctx) {
    const q = sk(ctx);
    const m = q.m('clothWhite', [0xfffcf4, 0xe4e2ea, 0x9a98b8], { ...ROUND, convex: 0.5 });
    const pleat = q.m('clothWhite', [0xd4d2e0, 0xbab8cc, 0x7a789e], ROUND);
    const loop = q.m('clothWhite', [0xf0eef4, 0xc8c6d6, 0x8a88a8], ROUND);
    const fuzz = q.m('clothTeal', COL.lime, { ...ROUND, convex: 0.5 });
    const red = q.m('clothTeal', COL.red, ROUND);
    const Y = 0.1;
    q.geo(m, puff(roundRect(0.2, 0.12, 0.04), 0.024, 0.012).translate(0, Y, 0));
    for (const dy of [-0.032, 0.0, 0.032])
      for (const s of [-1, 1])
        q.geo(pleat, new THREE.BoxGeometry(0.05, 0.005, 0.006).translate(s * 0.068, Y + dy, 0.024));
    for (const s of [-1, 1])
      q.geo(
        loop,
        new THREE.TorusGeometry(0.042, 0.0045, 4, 14, PI).rotateZ(-s * (PI / 2)).translate(s * 0.1, Y, -0.005),
      );
    q.geo(fuzz, new THREE.SphereGeometry(0.026, 12, 8).scale(1, 1, 0.5).translate(0, Y, 0.028));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2;
      q.geo(
        fuzz,
        new THREE.CylinderGeometry(0.003, 0.003, 0.014, 4)
          .rotateZ(a + PI / 2)
          .translate(Math.cos(a) * 0.031, Y + Math.sin(a) * 0.031, 0.03),
      );
    }
    q.geo(red, new THREE.BoxGeometry(0.08, 0.008, 0.006).rotateZ(-0.75).translate(0, Y, 0.045));
    q.geo(red, new THREE.TorusGeometry(0.038, 0.004, 4, 20).translate(0, Y, 0.043));
    return group('mask', q.done('mask'));
  },
  /** C1 饼干：圆的、正面朝你，巧克力豆排成网球上那两道弯缝 */
  cookie(ctx) {
    const q = sk(ctx);
    const dough = q.m('clothTeal', [0xf0c088, 0xc88c5c, 0x6e4a5a], { ...ROUND, convex: 0.4 });
    const crust = q.m('clothTeal', [0xd8a060, 0xa86e48, 0x5a3a52], ROUND);
    const chip = q.m('ironwork', [0x7a4a40, 0x52303a, 0x2a1a2a], ROUND);
    const Y = 0.095;
    q.disc(dough, 0.09, 0.026, 0, Y, 0, 20);
    q.geo(crust, new THREE.TorusGeometry(0.088, 0.008, 4, 24).translate(0, Y, 0));
    for (const s of [-1, 1])
      for (let i = 0; i <= 5; i++) {
        const v = -1 + (i / 5) * 2;
        const x = s * (0.062 - Math.cos((v * PI) / 2) * 0.034);
        const y = v * 0.064;
        q.geo(chip, new THREE.BoxGeometry(0.015, 0.013, 0.008).rotateZ(i * 0.7).translate(x, Y + y, 0.014));
      }
    return group('cookie', q.done('cookie'));
  },
  /** C2 闪电香蕉：一根弯香蕉（两头褐色）、身上一道蓝闪电，头上冒两颗火花 */
  banana(ctx) {
    const q = sk(ctx);
    const peel = q.m('clothTeal', [0xffd848, 0xe8a830, 0x7a5a48], { ...ROUND, convex: 0.5 });
    const tip = q.m('clothTeal', [0x9a6a48, 0x6e4a3e, 0x3a2a32], ROUND);
    const bolt = q.m('clothBlue', COL.club, ROUND);
    const pts = [V3(-0.11, 0.06, 0), V3(-0.06, 0.03, 0), V3(0.0, 0.035, 0), V3(0.06, 0.07, 0), V3(0.1, 0.14, 0)];
    q.geo(peel, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.03, 10, false));
    q.geo(peel, new THREE.SphereGeometry(0.03, 10, 8).translate(-0.11, 0.06, 0));
    q.geo(tip, new THREE.CylinderGeometry(0.011, 0.016, 0.03, 6).rotateZ(PI / 2 - 0.3).translate(-0.135, 0.064, 0));
    q.geo(tip, new THREE.CylinderGeometry(0.012, 0.02, 0.04, 6).rotateZ(-0.6).translate(0.115, 0.17, 0));
    const zig: [number, number][] = [
      [-0.075, 0.052],
      [-0.025, 0.04],
      [-0.035, 0.026],
      [0.03, 0.042],
      [0.02, 0.058],
      [0.07, 0.088],
    ];
    for (let i = 0; i + 1 < zig.length; i++) {
      const [x0, y0] = zig[i];
      const [x1, y1] = zig[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      q.geo(
        bolt,
        new THREE.BoxGeometry(len + 0.008, 0.012, 0.008)
          .rotateZ(Math.atan2(y1 - y0, x1 - x0))
          .translate((x0 + x1) / 2, (y0 + y1) / 2, 0.029),
      );
    }
    const sparks: THREE.Object3D[] = [];
    for (const [x, y] of [
      [0.07, 0.21],
      [0.15, 0.19],
    ] as const) {
      const p = sk(ctx);
      const m = p.m('clothWhite', [0xffffff, 0xfff4b0, 0xd8b060], BRIGHT);
      p.geo(m, new THREE.BoxGeometry(0.038, 0.008, 0.006));
      p.geo(m, new THREE.BoxGeometry(0.008, 0.038, 0.006));
      const s = p.done('spark');
      s.position.set(x, y, 0.01);
      sparks.push(s);
    }
    const g = group('banana', q.done('banana'), ...sparks);
    g.userData.update = (_dt: number, t: number) => {
      sparks.forEach((s, i) => {
        const f = Math.sin(t * 9 + i * 2.1);
        s.scale.setScalar(0.6 + Math.max(0, f) * 0.7);
        s.rotation.z = t * 2 + i;
      });
    };
    return g;
  },
  /** 冰柜：冰镇拍套（浅蓝结霜、套口挂冰溜子、冒冷气） */
  icecover(ctx) {
    const q = sk(ctx);
    coverBody(q, COL.ice, true);
    return group('icecover', q.done('icecover'), vapor(ctx, 0.0, 0.06));
  },
  /** 墙上：打气筒（红色立筒、黑色 T 字把手、脚踏板、一根管子 + 黄铜嘴 + 针头） */
  pump(ctx) {
    const q = sk(ctx);
    const red = q.m('clothTeal', COL.red, { ...ROUND, convex: 0.5 });
    const blk = q.m('ironwork', COL.black, ROUND);
    const brass = q.m('metal', COL.brass, ROUND);
    const chrome = q.m('metal', CHROME, ROUND);
    q.box(blk, 0.17, 0.016, 0.07, 0, 0, 0);
    q.cyl(red, 0.026, 0.2, 0, 0.016, 0, 12);
    q.cyl(brass, 0.029, 0.014, 0, 0.21, 0, 12);
    q.cyl(brass, 0.029, 0.012, 0, 0.02, 0, 12);
    q.cyl(chrome, 0.006, 0.06, 0, 0.224, 0, 6);
    q.cylX(blk, 0.012, 0.13, 0, 0.29, 0, 8);
    q.box(q.m('clothWhite', COL.paper, ROUND), 0.01, 0.12, 0.004, 0, 0.06, 0.026);
    q.geo(
      blk,
      tube(
        [V3(0.02, 0.03, 0.02), V3(0.07, 0.02, 0.05), V3(0.11, 0.05, 0.05), V3(0.12, 0.12, 0.03), V3(0.11, 0.17, 0.02)],
        0.007,
      ),
    );
    q.geo(brass, new THREE.CylinderGeometry(0.01, 0.01, 0.03, 8).translate(0.11, 0.185, 0.02));
    q.geo(chrome, new THREE.CylinderGeometry(0.0025, 0.0025, 0.04, 4).translate(0.11, 0.22, 0.02));
    return group('pump', q.done('pump'));
  },
};

// ═══ 手术里取出来的东西（给 stage-surgery 的 SurgeryThing.make；4～7 厘米，原点在中心）══════════════

/** 开会的小人（大头、西装、领带，张着嘴在吵；i 换领带色、发型）：胳膊在肩上挥来挥去 */
export function meetingFolkMesh(ctx: AssetCtx, i: number): THREE.Group {
  const q = sk(ctx);
  const suitC = i % 2 ? COL.purple : COL.navy;
  const skin = q.m('clothTeal', COL.skin, ROUND);
  const shirt = q.m('clothWhite', COL.paper, ROUND);
  const suit = q.m('clothBlue', suitC, ROUND);
  const tie = q.m('clothTeal', i % 2 ? COL.lime : COL.red, ROUND);
  const hair = q.m('ironwork', i % 2 ? COL.yellow : [0x5a4048, 0x3e2a36, 0x22161e], ROUND);
  const ink = q.m('ironwork', COL.black, ROUND);
  q.geo(skin, new THREE.SphereGeometry(0.012, 12, 8).translate(0, 0.016, 0));
  if (i % 2) {
    for (const x of [-0.006, 0, 0.006])
      q.geo(hair, new THREE.ConeGeometry(0.004, 0.012, 4).rotateZ(-x * 30).translate(x, 0.031, 0));
  } else q.geo(hair, new THREE.SphereGeometry(0.0125, 10, 6, 0, PI * 2, 0, PI * 0.45).translate(0, 0.0175, -0.001));
  q.geo(ink, new THREE.SphereGeometry(0.0035, 6, 4).scale(1.2, 1, 0.5).translate(0, 0.01, 0.011));
  for (const s of [-1, 1]) q.geo(ink, new THREE.BoxGeometry(0.002, 0.004, 0.002).translate(s * 0.0045, 0.019, 0.0115));
  q.geo(suit, new THREE.BoxGeometry(0.022, 0.022, 0.013).translate(0, -0.007, 0));
  q.geo(shirt, new THREE.BoxGeometry(0.008, 0.018, 0.002).translate(0, -0.004, 0.0068));
  q.geo(tie, new THREE.BoxGeometry(0.004, 0.015, 0.002).translate(0, -0.006, 0.0082));
  for (const s of [-1, 1]) q.geo(ink, new THREE.BoxGeometry(0.008, 0.016, 0.009).translate(s * 0.0055, -0.026, 0));
  const body = q.done('folk');
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = sk(ctx);
    a.geo(a.m('clothBlue', suitC, ROUND), new THREE.BoxGeometry(0.006, 0.018, 0.006).translate(0, -0.008, 0));
    a.geo(a.m('clothTeal', COL.skin, ROUND), new THREE.SphereGeometry(0.0038, 6, 4).translate(0, -0.018, 0));
    const arm = a.done('folk-arm');
    arm.position.set(s * 0.014, 0.002, 0);
    body.add(arm);
    arms.push(arm);
  }
  const g = group('meeting-folk', body);
  g.userData.update = (_dt: number, t: number) => {
    const w = t * 9 + i * 1.7;
    arms[0].rotation.z = -2.2 - Math.sin(w) * 0.6;
    arms[1].rotation.z = 0.5 + Math.sin(w * 1.3) * 0.9;
    body.rotation.z = Math.sin(w * 0.5) * 0.12;
  };
  return g;
}

/** 迷你裁判高椅 + 坐着的小裁判（藏青西装、白帽、张嘴喊；挣扎：身子扭、胳膊乱挥） */
export function refereeChairMesh(ctx: AssetCtx): THREE.Group {
  const q = sk(ctx);
  const wood = q.m('clothTeal', COL.club, ROUND);
  const dark = q.m('ironwork', COL.dark, ROUND);
  const Y0 = -0.035;
  for (const [x, z] of [
    [-0.012, -0.01],
    [0.012, -0.01],
    [-0.012, 0.01],
    [0.012, 0.01],
  ] as const)
    q.geo(wood, new THREE.BoxGeometry(0.0035, 0.04, 0.0035).translate(x, Y0 + 0.02, z));
  for (const y of [0.012, 0.025]) q.geo(dark, new THREE.BoxGeometry(0.026, 0.003, 0.003).translate(0, Y0 + y, 0.011));
  q.geo(wood, new THREE.BoxGeometry(0.03, 0.004, 0.026).translate(0, Y0 + 0.041, 0));
  q.geo(wood, new THREE.BoxGeometry(0.03, 0.02, 0.003).translate(0, Y0 + 0.052, -0.012));
  for (const s of [-1, 1]) q.geo(dark, new THREE.BoxGeometry(0.003, 0.003, 0.022).translate(s * 0.014, Y0 + 0.052, 0));
  const chair = q.done('ref-chair');
  const u = sk(ctx);
  const skin = u.m('clothTeal', COL.skin, ROUND);
  const navy = u.m('clothBlue', COL.navy, ROUND);
  const white = u.m('clothWhite', COL.paper, ROUND);
  const ink = u.m('ironwork', COL.black, ROUND);
  u.geo(navy, new THREE.BoxGeometry(0.018, 0.018, 0.012).translate(0, 0.009, 0));
  u.geo(white, new THREE.BoxGeometry(0.006, 0.014, 0.002).translate(0, 0.01, 0.0062));
  u.geo(skin, new THREE.SphereGeometry(0.0095, 10, 8).translate(0, 0.027, 0));
  u.geo(white, new THREE.CylinderGeometry(0.0098, 0.0098, 0.004, 10).translate(0, 0.034, 0));
  u.geo(white, new THREE.BoxGeometry(0.012, 0.002, 0.008).translate(0, 0.032, 0.008));
  u.geo(ink, new THREE.SphereGeometry(0.003, 6, 4).scale(1, 1.3, 0.5).translate(0, 0.022, 0.009));
  for (const s of [-1, 1]) u.geo(ink, new THREE.BoxGeometry(0.0018, 0.0035, 0.002).translate(s * 0.0038, 0.028, 0.009));
  for (const s of [-1, 1]) u.geo(navy, new THREE.BoxGeometry(0.006, 0.006, 0.014).translate(s * 0.005, 0.001, 0.008));
  const ump = u.done('ref-ump');
  ump.position.set(0, Y0 + 0.043, 0.002);
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = sk(ctx);
    a.geo(a.m('clothBlue', COL.navy, ROUND), new THREE.BoxGeometry(0.005, 0.016, 0.005).translate(0, -0.007, 0));
    a.geo(a.m('clothTeal', COL.skin, ROUND), new THREE.SphereGeometry(0.0033, 6, 4).translate(0, -0.016, 0));
    const arm = a.done('ref-arm');
    arm.position.set(s * 0.011, 0.016, 0);
    ump.add(arm);
    arms.push(arm);
  }
  const g = group('referee-chair', chair, ump);
  g.userData.update = (_dt: number, t: number) => {
    ump.rotation.z = Math.sin(t * 13) * 0.25;
    ump.rotation.y = Math.sin(t * 7) * 0.3;
    arms[0].rotation.z = -2.4 + Math.sin(t * 17) * 0.8;
    arms[1].rotation.z = 2.4 + Math.sin(t * 15 + 1) * 0.8;
  };
  return g;
}

/** 肘里那颗网球（还在弹：着底压扁、弹起来，弹高的时候两边两道动感弧线） */
export function bouncyBallMesh(ctx: AssetCtx): THREE.Group {
  const q = sk(ctx);
  q.geo(q.m('clothTeal', COL.lime, { ...ROUND, convex: 0.5 }), new THREE.SphereGeometry(0.028, 16, 12));
  const seam = q.m('clothWhite', [0xfff8ea, 0xf0e8dc, 0xa8a4c0], ROUND);
  q.geo(seam, new THREE.TorusGeometry(0.028, 0.0028, 4, 20, PI).rotateY(0.5).translate(0.012, 0, 0));
  q.geo(seam, new THREE.TorusGeometry(0.028, 0.0028, 4, 20, PI).rotateY(0.5).rotateZ(PI).translate(-0.012, 0, 0));
  const ball = q.done('bouncy-ball');
  const lines: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const l = sk(ctx);
    l.geo(
      l.m('clothWhite', [0xffffff, 0xf4f0e4, 0xb0acc8], BRIGHT),
      new THREE.TorusGeometry(0.04, 0.003, 4, 10, 0.7).rotateZ(PI / 2 - 0.35 + s * 0.45),
    );
    lines.push(l.done('bounce-line'));
  }
  const g = group('bouncy-ball', ball, ...lines);
  g.userData.update = (_dt: number, t: number) => {
    const ph = (t * 2.2) % 1;
    const h = Math.abs(Math.sin(ph * PI));
    const squash = ph < 0.12 || ph > 0.88 ? 0.28 : 0;
    ball.position.y = -0.012 + h * 0.024;
    ball.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
    for (const l of lines) {
      l.position.y = ball.position.y;
      l.visible = h > 0.4;
    }
  };
  return g;
}
