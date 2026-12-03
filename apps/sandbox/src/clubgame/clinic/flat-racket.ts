// 躺在穿线机上的拍子（专门的一幕"查拍子 / 穿线"，ART-STAGE）：近景版，查得出的毛病都画在拍子上——
// 椭圆拍框（一整圈光滑的框，框顶一块护框胶；擦框 = 框顶几块灰白的擦痕）、V 形拍喉、八角拍柄（握把皮一道道斜缠；
// 握把小 = 细一圈 + 缠白手胶）、拍尾盖；线床（竖线 + 横线一格格；软线奶白、硬线深灰、旧线发灰；起毛 = 交叉处一撮撮毛刺；
// 断线 = 一根断开、两个断头翘起来）；避震器 = 拍喉上方两根竖线之间一颗彩色小块。
// 部件有名字（查拍子点它们）：handle / frame / strings / damp，框顶一个空的点 frame-tip（脚本找"拍框"在屏幕上哪）。
// 本地坐标：拍面朝上（+y），拍头中心在原点，拍柄朝 −z。拍头 0.36 × 0.46 米，全长 0.72 米。
// 和全身像里人手里那把（props.ts 的 racketMesh）是同一把拍子的两种画法：那把按人的比例，这把按穿线机的近景。
// 假医学（CASES，2026-12-01）"拍子有点像主人"：f.odd 给了就画怪样子——burnt 拍线烤焦卷着、冒一缕烟 · honey 手胶往下滴蜂蜜、
// 一只蜜蜂绕着拍子飞 · cry 拍框顶上长着一张小脸在哭（眼泪一滴滴掉）· fluff 拍面上全是黄绿色的新球绒毛。会动的挂 userData.update。
import * as THREE from 'three';
import type { RacketFacts } from '../../clubsite/game/clinic';
import { COL, FACE, type Ramp, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import type { AssetCtx } from '../../clubvista/ctx';

const HW = 0.18;
const HL = 0.23;
const TH = 0.022;

/** 椭圆环（拍框）：外 a × b、宽 w、厚 h，放平（y 朝上），中心原点 */
function ellipseRing(a: number, b: number, w: number, h: number) {
  const outer = new THREE.Shape();
  outer.absellipse(0, 0, a, b, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, a - w, b - w, 0, Math.PI * 2, true, 0);
  outer.holes.push(hole);
  return new THREE.ExtrudeGeometry(outer, { depth: h, bevelEnabled: false, curveSegments: 40 })
    .rotateX(-Math.PI / 2)
    .translate(0, 0, 0);
}

export function flatRacket(ctx: AssetCtx, f: RacketFacts): THREE.Group {
  const g = new THREE.Group();
  g.name = 'racket';
  const part = (name: string, fn: (q: ReturnType<typeof sk>) => void) => {
    const q = sk(ctx);
    fn(q);
    const p = q.done(name);
    p.name = name;
    g.add(p);
    return p;
  };
  const frameC: Ramp = f.frame === 'scuffed' ? [0xd8a090, 0xb06a6a, 0x5a3a58] : COL.coral;
  // 拍框 + 拍喉
  part('frame', (q) => {
    const fm = q.m('clothTeal', frameC, { ...ROUND, convex: 0.5 });
    q.geo(fm, ellipseRing(HW, HL, 0.03, TH));
    // 框顶的护框胶（深色一段）
    q.geo(
      q.m('ironwork', COL.black, ROUND),
      new THREE.TorusGeometry(HL - 0.011, 0.013, 4, 16, 1.1)
        .rotateZ(-Math.PI / 2 - 0.55)
        .scale(HW / HL, 1, 1)
        .rotateX(-Math.PI / 2)
        .translate(0, TH / 2, 0),
    );
    // 擦框：框顶几块灰白的擦痕
    if (f.frame === 'scuffed')
      for (const a of [-0.9, -0.55, 0.35, 0.75, 1.1]) {
        const x = Math.sin(a) * HW;
        const z = Math.cos(a) * HL;
        q.box(q.m('clothWhite', [0xe8e4ec, 0xb8b4c8, 0x6a6890], FACE), 0.026, 0.006, 0.02, x * 0.99, TH, z * 0.99);
      }
    // 拍喉：V 的两根，从拍头下沿收到拍柄
    for (const s of [-1, 1]) {
      const geo = new THREE.BoxGeometry(0.03, TH, 0.17).rotateY(s * 0.42).translate(s * 0.055, TH / 2, -HL - 0.06);
      q.geo(fm, geo);
    }
    q.box(fm, 0.12, TH, 0.022, 0, 0, -HL + 0.02);
  });
  // 拍柄：八角（这里用方块 + 斜缠的握把皮几道）、拍尾盖
  part('handle', (q) => {
    const small = f.grip === 'small';
    const w = small ? 0.028 : 0.036;
    const gripC: Ramp = small ? COL.white : COL.dark;
    const gm = q.m('clothTeal', gripC, ROUND);
    q.box(gm, w, w, 0.2, 0, -w / 2 + TH / 2, -HL - 0.25);
    const band = q.m('clothTeal', small ? [0xd8d4e4, 0xb0acc8, 0x6a6890] : COL.black, ROUND);
    // 握把皮斜着一道道缠（俯看是拍柄顶面上的斜条）
    for (let i = 0; i < 7; i++)
      q.geo(
        band,
        new THREE.BoxGeometry(w + 0.006, w + 0.004, 0.007).rotateY(0.5).translate(0, TH / 2, -HL - 0.17 - i * 0.026),
      );
    q.box(q.m('clothTeal', COL.coral, ROUND), w + 0.008, w + 0.008, 0.025, 0, -w / 2 - 0.004 + TH / 2, -HL - 0.36);
  });
  // 线床：底一层（看得出软 / 硬线的颜色）+ 竖线、横线；断了的一根两个断头翘起
  part('strings', (q) => {
    const burnt = f.odd === 'burnt';
    const bedC: Ramp = burnt
      ? [0x6a4a48, 0x4a3238, 0x241a26]
      : f.str === 'poly'
        ? f.wear === 'old'
          ? [0xa8a8c0, 0x8888a8, 0x50507a]
          : [0x7a7a9a, 0x5c5c7e, 0x34344e]
        : COL.cream;
    const lineC: Ramp = burnt
      ? [0x8a5a40, 0x5e3a32, 0x2e1e28]
      : f.str === 'poly'
        ? f.wear === 'old'
          ? [0xc8c8d8, 0xa0a0b8, 0x5a5a80]
          : [0x9a9ab8, 0x7a7a98, 0x44446a]
        : [0xfffaf0, 0xe8e0d4, 0x9a94b0];
    q.geo(
      q.m('clothWhite', bedC, { ...TOP, edge: 0 }),
      new THREE.CircleGeometry(1, 28)
        .scale(HW - 0.018, HL - 0.018, 1)
        .rotateX(-Math.PI / 2)
        .translate(0, TH * 0.35, 0),
    );
    const lm = q.m('clothWhite', lineC, { ...TOP, edge: 0.3 });
    const snapX = f.wear === 'snapMid' || f.wear === 'snapEdge' ? (f.wear === 'snapMid' ? 1 : 4) : 99;
    const gapZ = f.wear === 'snapMid' ? 0 : 0.12;
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.034;
      const half = Math.sqrt(Math.max(0, 1 - (x / (HW - 0.02)) ** 2)) * (HL - 0.02);
      if (i === snapX) {
        // 断了：上下两截，中间空 3 厘米，两个断头翘起来
        const a = half - (gapZ + 0.02);
        const b = half + (gapZ - 0.02);
        q.box(lm, 0.007, 0.006, a, x, TH * 0.6, gapZ + 0.02 + a / 2);
        q.box(lm, 0.007, 0.006, b, x, TH * 0.6, -half + b / 2);
        q.geo(lm, new THREE.BoxGeometry(0.007, 0.006, 0.04).rotateX(0.7).translate(x + 0.004, TH + 0.012, gapZ + 0.03));
        q.geo(
          lm,
          new THREE.BoxGeometry(0.007, 0.006, 0.04).rotateX(-0.7).translate(x - 0.004, TH + 0.012, gapZ - 0.03),
        );
      } else q.box(lm, 0.007, 0.006, half * 2, x, TH * 0.6, 0);
    }
    for (let j = -5; j <= 5; j++) {
      const z = j * 0.037;
      const half = Math.sqrt(Math.max(0, 1 - (z / (HL - 0.02)) ** 2)) * (HW - 0.02);
      q.box(lm, half * 2, 0.006, 0.007, 0, TH * 0.75, z);
    }
    // 起毛：交叉处一撮撮浅色毛刺
    if (f.wear === 'fray') {
      const fuzz = q.m('clothWhite', [0xfffaf0, 0xe8e0d4, 0x9a94b0], { ...ROUND, edge: 0 });
      for (const [x, z] of [
        [-0.034, 0.037],
        [0.068, -0.074],
        [0, 0.111],
        [-0.102, -0.037],
        [0.034, 0.0],
        [0.102, 0.074],
        [-0.068, -0.111],
      ] as const)
        q.box(fuzz, 0.014, 0.012, 0.014, x, TH, z);
    }
  });
  if (f.odd) oddParts(ctx, g, f.odd, part);
  if (f.damp)
    part('damp', (q) => {
      q.box(q.m('clothTeal', COL.yellow, ROUND), 0.04, 0.018, 0.026, 0, TH, -HL + 0.045);
      q.box(q.m('clothTeal', COL.coral, ROUND), 0.02, 0.006, 0.014, 0, TH + 0.018, -HL + 0.045);
    });
  const tip = new THREE.Object3D();
  tip.name = 'frame-tip';
  tip.position.set(0, TH, HL);
  g.add(tip);
  g.userData.parts = ['handle', 'frame', 'strings', 'damp'];
  return g;
}

/**
 * 一卷线（穿线那一幕，拖到拍子上 = 换线）：躺着的线盘，彩色法兰、绕着的线一圈圈（软线奶白、硬线深灰）、轴心孔、白标签、
 * 拆开的线头垂下一截；能拖的东西下面垫一圈浅色的亮边（一眼看得出能拿起来）
 */
export function reelMesh(ctx: AssetCtx, soft: boolean): THREE.Group {
  const q = sk(ctx);
  const c: Ramp = soft ? COL.cream : [0x7a7a9a, 0x5c5c7e, 0x34344e];
  const flange = q.m('ironwork', soft ? COL.coral : COL.lime, ROUND);
  q.cyl(q.m('clothWhite', [0xfffaf0, 0xf4ecdc, 0xb0aac8], { ...TOP, lightUp: 1, edge: 0 }), 0.1, 0.006, 0, 0, 0, 20);
  q.cyl(flange, 0.09, 0.012, 0, 0.006, 0, 20);
  q.cyl(q.m('clothWhite', c, ROUND), 0.078, 0.05, 0, 0.018, 0, 20);
  q.cyl(q.m('clothWhite', [c[1], c[2], c[2]] as Ramp, ROUND), 0.06, 0.052, 0, 0.018, 0, 16);
  q.cyl(q.m('clothWhite', c, ROUND), 0.045, 0.054, 0, 0.018, 0, 14);
  q.cyl(flange, 0.09, 0.012, 0, 0.068, 0, 20);
  q.cyl(q.m('ironwork', COL.black, ROUND), 0.018, 0.084, 0, 0.0, 0, 10);
  q.box(q.m('clothWhite', COL.paper, TOP), 0.06, 0.004, 0.03, 0.035, 0.08, 0.02);
  q.box(q.m('clothWhite', c, ROUND), 0.006, 0.006, 0.12, 0.075, 0.04, 0.06);
  return q.done('reel');
}

/** 线床的颜色（换了线以后：软线奶白、硬线深灰） */
export function flatStringsMat(ctx: AssetCtx, soft: boolean): THREE.Material {
  return sk(ctx).m('clothWhite', soft ? COL.cream : [0x7a7a9a, 0x5c5c7e, 0x34344e], { ...TOP, edge: 0.3 });
}

// ── 拍子有点像主人：怪样子（假医学）──────────────────────────────────────────────

type Part = (name: string, fn: (q: ReturnType<typeof sk>) => void) => THREE.Group;
const BRIGHT = { lightUp: 1, bands: [-2, -1.5] as [number, number], edge: 0.25, convex: 0 };
const PI = Math.PI;
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** 往拍子上加怪样子；固定的部件并进已有的部件（点得到），会动的单独一组 */
function oddParts(ctx: AssetCtx, g: THREE.Group, odd: NonNullable<RacketFacts['odd']>, part: Part) {
  const anim: ((t: number) => void)[] = [];
  if (odd === 'burnt') {
    // 烤焦：几根线断了往上卷（焦黑的弹簧），线床上几块焦斑
    part('burn', (q) => {
      const char = q.m('ironwork', [0x4a3034, 0x2e1e26, 0x161018], ROUND);
      const ember = q.m('clothTeal', [0xff9a50, 0xe0603e, 0x7a3040], BRIGHT);
      for (const [x, z, dir] of [
        [-0.068, 0.05, 1],
        [0.034, -0.06, -1],
        [0.102, 0.03, 1],
        [-0.034, -0.11, -1],
      ] as const) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * PI * 2.2;
          pts.push(V3(x + Math.sin(a) * 0.014, TH + 0.004 + i * 0.006, z + dir * (0.01 + (1 - Math.cos(a)) * 0.012)));
        }
        q.geo(char, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0045, 5, false));
        q.box(ember, 0.01, 0.006, 0.01, x, TH + 0.002, z);
      }
      for (const [x, z, r] of [
        [0.0, 0.0, 0.05],
        [-0.08, -0.06, 0.035],
        [0.07, 0.11, 0.03],
      ] as const)
        q.geo(char, new THREE.CircleGeometry(r, 10).rotateX(-PI / 2).translate(x, TH * 0.82, z));
    });
    // 冒一缕烟：几团灰烟往上飘
    const smoke = new THREE.Group();
    smoke.name = 'smoke';
    const puffs: THREE.Object3D[] = [];
    for (let i = 0; i < 4; i++) {
      const q = sk(ctx);
      const m = q.m('clothWhite', [0xd8d4e4, 0xa8a4bc, 0x6a6890], { ...ROUND, lightUp: 0.8 });
      q.geo(m, new THREE.SphereGeometry(0.022, 8, 6));
      q.geo(m, new THREE.SphereGeometry(0.015, 6, 4).translate(0.018, 0.006, 0));
      const p = q.done('smoke-puff');
      smoke.add(p);
      puffs.push(p);
    }
    g.add(smoke);
    anim.push((t) => {
      puffs.forEach((p, i) => {
        const ph = (t * 0.35 + i / 4) % 1;
        p.position.set(0.01 + Math.sin(ph * 6 + i) * 0.02, TH + 0.03 + ph * 0.22, 0.0);
        p.scale.setScalar(0.5 + ph * 1.1);
        p.visible = ph < 0.9;
      });
    });
  }
  if (odd === 'honey') {
    // 握把上的手胶在往下滴蜂蜜：握把两边挂着几道金黄的蜜、地上一小摊
    const honey = (q: ReturnType<typeof sk>) =>
      q.m('clothTeal', [0xffd060, 0xe89a30, 0x7a4a3a], { ...ROUND, lightUp: 0.85, convex: 0.6 });
    part('honey', (q) => {
      const m = honey(q);
      // 握把靠拍喉那一截（俯看露在外面的那段）裹着一层蜜，两边往下挂几道，拍喉、转台上各一摊
      q.geo(m, new THREE.BoxGeometry(0.048, 0.014, 0.09).translate(0, TH / 2 + 0.014, -HL - 0.19));
      for (const [x, z, h] of [
        [-0.024, -HL - 0.16, 0.05],
        [0.024, -HL - 0.2, 0.07],
        [-0.024, -HL - 0.22, 0.035],
        [0.024, -HL - 0.15, 0.03],
      ] as const) {
        q.geo(m, new THREE.CylinderGeometry(0.007, 0.007, h, 6).translate(x, TH / 2 - h / 2 + 0.012, z));
        q.geo(m, new THREE.SphereGeometry(0.012, 8, 6).scale(1, 1.3, 1).translate(x, TH / 2 - h + 0.008, z));
      }
      q.geo(m, new THREE.SphereGeometry(0.03, 10, 6).scale(1.3, 0.3, 1).translate(0.0, TH + 0.002, -HL - 0.08));
      q.geo(m, new THREE.SphereGeometry(0.012, 8, 6).scale(1, 1.4, 1).translate(0.026, TH / 2 + 0.008, -HL - 0.12));
    });
    // 一滴正往下掉
    const dq = sk(ctx);
    dq.geo(honey(dq), new THREE.SphereGeometry(0.009, 8, 6).scale(1, 1.4, 1));
    const drop = dq.done('honey-drop');
    g.add(drop);
    // 一只蜜蜂绕着拍子飞（黄黑条的身子、两片白翅膀扇着）
    const bq = sk(ctx);
    const yel = bq.m('clothTeal', [0xffe060, 0xe8b040, 0x7a5a40], ROUND);
    const blk = bq.m('ironwork', COL.black, ROUND);
    bq.geo(yel, new THREE.SphereGeometry(0.018, 10, 8).scale(1.4, 1, 1));
    for (const x of [-0.008, 0.008])
      bq.geo(
        blk,
        new THREE.CylinderGeometry(0.0185, 0.0185, 0.006, 10)
          .rotateZ(PI / 2)
          .scale(1, 1, 1)
          .translate(x, 0, 0),
      );
    bq.geo(blk, new THREE.SphereGeometry(0.01, 8, 6).translate(0.026, 0.002, 0));
    bq.geo(blk, new THREE.ConeGeometry(0.004, 0.012, 4).rotateZ(PI / 2).translate(-0.03, 0, 0));
    const bee = bq.done('bee');
    const wings: THREE.Object3D[] = [];
    for (const s2 of [-1, 1]) {
      const wq = sk(ctx);
      wq.geo(
        wq.m('clothWhite', [0xffffff, 0xe8f0ff, 0xa8b8d8], BRIGHT),
        new THREE.SphereGeometry(0.016, 8, 4).scale(1, 0.25, 0.6).translate(0, 0, s2 * 0.012),
      );
      const w = wq.done('bee-wing');
      w.position.set(0, 0.016, 0);
      bee.add(w);
      wings.push(w);
    }
    bee.scale.setScalar(1.7);
    g.add(bee);
    anim.push((t) => {
      const ph = (t * 0.9) % 1;
      drop.position.set(0.024, TH / 2 - 0.06 - ph * 0.08, -HL - 0.2);
      drop.visible = ph < 0.85;
      const a = t * 1.6;
      bee.position.set(Math.cos(a) * 0.14, TH + 0.09 + Math.sin(t * 5) * 0.015, -0.04 + Math.sin(a) * 0.15);
      bee.rotation.y = -a - PI / 2;
      wings.forEach((w, i) => {
        w.rotation.x = (i ? 1 : -1) * (0.3 + Math.abs(Math.sin(t * 40)) * 0.8);
      });
    });
  }
  if (odd === 'cry') {
    // 拍框顶上长出一张小脸（框色的鼓包，朝着镜头）：两只往下耷拉的眼、往下撇的嘴、皱着的眉
    const tilt = 0.72;
    const FZ = HL + 0.012;
    const FY = TH + 0.04;
    const onFace = (geo: THREE.BufferGeometry, x: number, y: number, lift: number) =>
      geo
        .translate(x, y, lift)
        .rotateX(-PI / 2 + tilt)
        .translate(0, FY, FZ);
    part('face', (q) => {
      const skin = q.m('clothTeal', COL.coral, { ...ROUND, convex: 0.5 });
      const ink = q.m('ironwork', COL.black, ROUND);
      const white = q.m('clothWhite', COL.paper, ROUND);
      q.geo(skin, onFace(new THREE.SphereGeometry(0.05, 14, 10).scale(1, 0.85, 0.5), 0, 0, 0));
      for (const s2 of [-1, 1]) {
        q.geo(white, onFace(new THREE.SphereGeometry(0.012, 8, 6).scale(1, 1.1, 0.4), s2 * 0.019, 0.008, 0.022));
        q.geo(ink, onFace(new THREE.SphereGeometry(0.007, 6, 4).scale(1, 1, 0.4), s2 * 0.019, 0.004, 0.026));
        // 眉毛：往中间抬（哭相）
        q.geo(ink, onFace(new THREE.BoxGeometry(0.02, 0.0045, 0.004).rotateZ(-s2 * 0.45), s2 * 0.02, 0.026, 0.024));
      }
      // 往下撇的嘴
      q.geo(ink, onFace(new THREE.TorusGeometry(0.014, 0.003, 4, 10, PI), 0, -0.03, 0.022));
    });
    // 眼泪：两边各一串往下掉，落到穿线机上溅一小摊
    const tq = sk(ctx);
    const tm = tq.m('clothBlue', [0xc8f0ff, 0x7cc4f0, 0x3a6aa8], { ...ROUND, lightUp: 0.9 });
    tq.geo(tm, new THREE.SphereGeometry(0.008, 8, 6).scale(1, 1.4, 1));
    const tear0 = tq.done('tear');
    const tears = [tear0, tear0.clone(), tear0.clone(), tear0.clone()];
    for (const t2 of tears) g.add(t2);
    part('puddle', (q) => {
      for (const s2 of [-1, 1])
        q.geo(
          tm,
          new THREE.CircleGeometry(0.022, 10)
            .scale(1.4, 1, 1)
            .rotateX(-PI / 2)
            .translate(s2 * 0.03, -0.006, HL + 0.07),
        );
    });
    anim.push((t) => {
      tears.forEach((d, i) => {
        const s2 = i % 2 ? 1 : -1;
        const ph = (t * 0.8 + i * 0.25) % 1;
        d.position.set(s2 * 0.028, FY + 0.005 - ph * 0.07, FZ + 0.04 + ph * 0.05);
        d.visible = ph < 0.9;
      });
    });
  }
  if (odd === 'fluff') {
    // 新球绒毛：拍面、拍框上一撮撮黄绿色的毛球
    part('fluff', (q) => {
      const fm = q.m('clothTeal', [0xe8ff70, 0xc0d84a, 0x6a7a4a], { ...ROUND, convex: 0.4 });
      let seed = 7;
      const r = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 34; i++) {
        const a = r() * PI * 2;
        const d = Math.sqrt(r()) * 0.95;
        const x = Math.cos(a) * d * HW;
        const z = Math.sin(a) * d * HL;
        const s3 = 0.011 + r() * 0.008;
        q.geo(fm, new THREE.SphereGeometry(s3, 6, 4).scale(1, 0.6, 1).translate(x, TH + 0.004, z));
        for (let k = 0; k < 3; k++) {
          const b = r() * PI * 2;
          q.geo(
            fm,
            new THREE.CylinderGeometry(0.0022, 0.0022, s3 * 1.6, 3)
              .rotateZ(PI / 2)
              .rotateY(b)
              .translate(x + Math.cos(b) * s3, TH + 0.006, z - Math.sin(b) * s3),
          );
        }
      }
    });
  }
  if (anim.length) {
    const prev = g.userData.update as ((dt: number, t: number) => void) | undefined;
    g.userData.update = (dt: number, t: number) => {
      prev?.(dt, t);
      for (const a of anim) a(t);
    };
  }
}
