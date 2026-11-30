// 躺在穿线机上的拍子（专门的一幕"查拍子 / 穿线"，ART-STAGE）：近景版，查得出的毛病都画在拍子上——
// 椭圆拍框（一整圈光滑的框，框顶一块护框胶；擦框 = 框顶几块灰白的擦痕）、V 形拍喉、八角拍柄（握把皮一道道斜缠；
// 握把小 = 细一圈 + 缠白手胶）、拍尾盖；线床（竖线 + 横线一格格；软线奶白、硬线深灰、旧线发灰；起毛 = 交叉处一撮撮毛刺；
// 断线 = 一根断开、两个断头翘起来）；避震器 = 拍喉上方两根竖线之间一颗彩色小块。
// 部件有名字（查拍子点它们）：handle / frame / strings / damp，框顶一个空的点 frame-tip（脚本找"拍框"在屏幕上哪）。
// 本地坐标：拍面朝上（+y），拍头中心在原点，拍柄朝 −z。拍头 0.36 × 0.46 米，全长 0.72 米。
// 和全身像里人手里那把（props.ts 的 racketMesh）是同一把拍子的两种画法：那把按人的比例，这把按穿线机的近景。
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
    const bedC: Ramp =
      f.str === 'poly'
        ? f.wear === 'old'
          ? [0xa8a8c0, 0x8888a8, 0x50507a]
          : [0x7a7a9a, 0x5c5c7e, 0x34344e]
        : COL.cream;
    const lineC: Ramp =
      f.str === 'poly'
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
