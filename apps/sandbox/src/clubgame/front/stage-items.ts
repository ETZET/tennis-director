// 前台一班的专门的一幕里递来递去的东西（ART-STAGE，近景版）：一条叠好的毛巾、一杯水、一块黄铜寄存牌、一块场地牌、
// 一件失物（帽子 / 拍套 / 护腕）、一件行李（硬壳箱 / 旅行包）。每样有形状、有一两处细节（毛巾的折边和一道青边、杯里的水面和杯套、
// 寄存牌上压的号和一截红绳、场地牌的颜色条和号、帽子的帽檐和缝线、拍套的拉链、护腕的毛圈和一道边、箱子的轮子和拉杆和行李牌）。
// 尺寸是拿在手里的真大小（一幕里放在台面上时再放大）；本地原点：放在台面上的东西 = 底面中心，挂着的牌 = 挂孔。
import * as THREE from 'three';
import { COL, digits, FACE, type Ramp, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import { courtTag } from '../../clubvista/assets/stage-pegboard';
import type { AssetCtx } from '../../clubvista/ctx';

const darker = (c: Ramp): Ramp => [c[1], c[2], c[2]];

/** 一条叠好的毛巾（白，一道会所青的边、一颗黄色小球绣标）：0.26 × 0.08 × 0.17 米 */
export function towelItem(ctx: AssetCtx): THREE.Group {
  const k = sk(ctx);
  const w = k.m('clothWhite', COL.white, { ...ROUND, convex: 0.5 });
  const fold = k.m('clothWhite', [0xe8e4ec, 0xc8c4d8, 0x7a78a0], { ...FACE, edge: 0 });
  const teal = k.m('clothTeal', COL.teal, ROUND);
  k.box(w, 0.26, 0.035, 0.17, 0, 0, 0);
  k.box(w, 0.255, 0.035, 0.165, 0.003, 0.037, -0.002);
  // 折边：前面两道浅缝（叠了几折）
  k.box(fold, 0.24, 0.004, 0.004, 0, 0.034, 0.086);
  k.box(fold, 0.24, 0.004, 0.004, 0, 0.068, 0.083);
  // 一道青边（毛巾的一头）、一颗黄绣标
  k.box(teal, 0.03, 0.074, 0.172, -0.1, 0, 0);
  k.cyl(k.m('clothTeal', COL.lime, ROUND), 0.012, 0.004, 0.06, 0.072, 0.03, 8);
  const g = k.done('towel');
  g.name = 'towel';
  return g;
}

/** 一杯水（纸杯，上口大下口小；会所蓝杯套一道白条；杯口一圈水面、一点亮光）：0.09 × 0.13 米 */
export function cupItem(ctx: AssetCtx, full = true): THREE.Group {
  const k = sk(ctx);
  // 杯身开口、两面都画（看得见杯里），杯底一片
  const cup = k.m('clothWhite', COL.white, { ...ROUND, side: THREE.DoubleSide });
  const sleeve = k.m('clothBlue', [0x5a7ad8, 0x3a52a8, 0x22285e], ROUND);
  k.geo(cup, new THREE.CylinderGeometry(0.045, 0.034, 0.13, 12, 1, true).translate(0, 0.065, 0));
  k.geo(
    k.m('clothWhite', [0xd8d4e4, 0xb0acc8, 0x6a6890], TOP),
    new THREE.CircleGeometry(0.034, 12).rotateX(-Math.PI / 2).translate(0, 0.004, 0),
  );
  k.geo(sleeve, new THREE.CylinderGeometry(0.043, 0.039, 0.05, 12).translate(0, 0.06, 0));
  k.geo(
    k.m('clothWhite', COL.paper, ROUND),
    new THREE.CylinderGeometry(0.0425, 0.041, 0.008, 12).translate(0, 0.07, 0),
  );
  k.geo(
    k.m('clothWhite', COL.paper, ROUND),
    new THREE.TorusGeometry(0.044, 0.004, 4, 14).rotateX(Math.PI / 2).translate(0, 0.13, 0),
  );
  if (full) {
    k.geo(
      k.m('clothTeal', COL.water, { ...TOP, lightUp: 0.8, edge: 0 }),
      new THREE.CircleGeometry(0.041, 14).rotateX(-Math.PI / 2).translate(0, 0.118, 0),
    );
    k.box(k.glow('glass', 0xf0fcff), 0.016, 0.002, 0.008, -0.012, 0.119, -0.012);
  }
  const g = k.done('cup');
  g.name = 'cup';
  return g;
}

/** 一块黄铜寄存牌（挂孔在上 = 原点）：圆角牌、一圈铜眼、压着的号、穿一截红绳 */
export function claimItem(ctx: AssetCtx, n = 7): THREE.Group {
  const k = sk(ctx);
  const brass = k.m('brass', COL.brass, { ...FACE, convex: 0.3 });
  const ink = k.m('ironwork', [0x6e4a5a, 0x5a3a50, 0x3a2440], { ...FACE, edge: 0 });
  k.box(brass, 0.09, 0.12, 0.012, 0, -0.14, 0);
  k.box(brass, 0.07, 0.02, 0.012, 0, -0.02, 0);
  k.disc(k.m('brass', [0xfff0b0, 0xe8c070, 0x7a5a5a], ROUND), 0.012, 0.016, 0, -0.035, 0, 10);
  k.disc(ink, 0.005, 0.018, 0, -0.035, 0, 6);
  k.glyph(ink, digits(String(n)), -(String(n).length * 4 - 1) * 0.0055, -0.12, 0.008, 0.011);
  k.box(ink, 0.06, 0.004, 0.004, 0, -0.13, 0.008);
  const red = k.m('clothRed', COL.red, ROUND);
  k.geo(red, new THREE.BoxGeometry(0.005, 0.05, 0.005).rotateZ(0.4).translate(-0.008, -0.012, 0.006));
  k.geo(red, new THREE.BoxGeometry(0.005, 0.05, 0.005).rotateZ(-0.4).translate(0.008, -0.012, 0.006));
  const g = k.done('claim');
  g.name = 'claim';
  return g;
}

/** 一块场地牌（同挂板上那几块，挂孔在上 = 原点） */
export const courtTagItem = courtTag;

/** 一件失物（颜色 = 他衣服的颜色）：帽子（帽顶、帽檐、顶扣、两道缝线）、拍套（拍头形、拉链、背带）、护腕（毛圈、一道白边） */
export function lostItem(ctx: AssetCtx, kind: 'cap' | 'cover' | 'band', c: Ramp): THREE.Group {
  const k = sk(ctx);
  const m = k.m('clothTeal', c, { ...ROUND, convex: 0.5 });
  const dark = k.m('clothTeal', darker(c), { ...ROUND, edge: 0 });
  const white = k.m('clothWhite', COL.white, ROUND);
  if (kind === 'cap') {
    k.geo(m, new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1.05));
    k.geo(
      dark,
      new THREE.CylinderGeometry(0.1, 0.1, 0.012, 14, 1, false, -1.1, 2.2).scale(1, 1, 1.25).translate(0, 0.004, 0.06),
    );
    k.cyl(dark, 0.012, 0.012, 0, 0.074, 0, 8);
    for (const a of [-0.5, 0.5])
      k.geo(
        dark,
        new THREE.BoxGeometry(0.004, 0.07, 0.004)
          .rotateX(0.9)
          .rotateY(a)
          .translate(Math.sin(a) * 0.05, 0.045, 0.05),
      );
    k.box(white, 0.03, 0.02, 0.004, 0, 0.035, 0.1);
  } else if (kind === 'cover') {
    // 平放的拍套：拍头一个扁椭圆 + 拍喉一截，一圈拉链（深色）+ 拉链头（银），一条背带
    k.geo(m, new THREE.CylinderGeometry(0.14, 0.14, 0.04, 20).scale(1, 1, 1.25));
    k.box(m, 0.08, 0.04, 0.14, 0, 0, -0.22);
    k.geo(
      dark,
      new THREE.TorusGeometry(0.13, 0.006, 4, 24)
        .rotateX(Math.PI / 2)
        .scale(1, 1, 1.25)
        .translate(0, 0.04, 0),
    );
    k.box(k.m('metal', COL.chrome, ROUND), 0.02, 0.01, 0.03, 0.12, 0.04, 0.08);
    k.box(dark, 0.3, 0.008, 0.025, 0, 0.042, -0.06);
    k.box(white, 0.06, 0.004, 0.04, -0.03, 0.044, 0.06);
  } else {
    // 护腕：一只毛圈的圆筒竖着放（端面朝上看得见洞），一道白边
    k.geo(m, new THREE.CylinderGeometry(0.045, 0.045, 0.07, 14, 1, true));
    k.geo(m, new THREE.TorusGeometry(0.045, 0.006, 4, 14).rotateX(Math.PI / 2).translate(0, 0.035, 0));
    k.geo(white, new THREE.CylinderGeometry(0.047, 0.047, 0.012, 14).translate(0, 0.01, 0));
    k.geo(dark, new THREE.CylinderGeometry(0.035, 0.035, 0.07, 12, 1, true).translate(0, 0, 0));
    const g = k.done('lost-band');
    g.children.forEach((c) => {
      c.position.y = 0.035;
    });
    g.name = 'lost-band';
    return g;
  }
  const g = k.done(`lost-${kind}`);
  g.name = `lost-${kind}`;
  return g;
}

const BAG: Ramp[] = [
  [0x5a6a9a, 0x3e4a7a, 0x22284e],
  [0x7ac890, 0x4e9a6c, 0x2a5a52],
  [0xe8a070, 0xc07050, 0x643c50],
  [0xb08ad8, 0x8460b0, 0x463468],
  [0xd8c8a8, 0xb0a088, 0x6a6280],
  [0x70b8c8, 0x4a8aa0, 0x284a68],
];

/** 一件行李（原点 = 底面中心）：big = 硬壳拉杆箱（竖棱、四个轮、拉杆、提手、一张行李牌）；否则 = 旅行包（圆筒、拉链、两个提手、两头的圆盖） */
export function bagItem(ctx: AssetCtx, big: boolean, color = 0): THREE.Group {
  const k = sk(ctx);
  const c = BAG[color % BAG.length];
  const body = k.m('clothBlue', c, { ...FACE, convex: 0.3 });
  const rib = k.m('clothBlue', darker(c), { ...FACE, edge: 0 });
  const iron = k.m('ironwork', COL.black, ROUND);
  const tag = k.m('clothWhite', COL.paper, FACE);
  if (big) {
    k.box(body, 0.42, 0.56, 0.24, 0, 0.05, 0);
    for (const x of [-0.12, 0, 0.12]) k.box(rib, 0.025, 0.5, 0.004, x, 0.08, 0.121);
    k.box(rib, 0.43, 0.02, 0.245, 0, 0.32, 0);
    for (const x of [-0.17, 0.17]) for (const z of [-0.08, 0.08]) k.cyl(iron, 0.025, 0.05, x, 0, z, 8);
    // 拉杆（两根 + 横把）、顶上提手
    for (const x of [-0.1, 0.1]) k.box(k.m('metal', COL.chrome, ROUND), 0.015, 0.28, 0.015, x, 0.61, -0.1);
    k.box(iron, 0.24, 0.03, 0.03, 0, 0.88, -0.1);
    k.box(iron, 0.14, 0.025, 0.03, 0, 0.61, 0.02);
    // 行李牌（挂在提手上）
    k.box(tag, 0.06, 0.08, 0.006, 0.08, 0.5, 0.125);
    k.box(k.m('clothRed', COL.red, FACE), 0.06, 0.015, 0.007, 0.08, 0.565, 0.126);
  } else {
    k.cylX(body, 0.15, 0.48, 0, 0.15, 0, 14);
    k.cylX(rib, 0.152, 0.03, -0.22, 0.15, 0, 14);
    k.cylX(rib, 0.152, 0.03, 0.22, 0.15, 0, 14);
    k.box(iron, 0.4, 0.012, 0.012, 0, 0.297, 0);
    k.box(k.m('metal', COL.chrome, ROUND), 0.02, 0.02, 0.03, 0.16, 0.29, 0.0);
    for (const x of [-0.08, 0.08]) {
      k.box(iron, 0.02, 0.1, 0.02, x, 0.28, 0.06);
      k.box(iron, 0.02, 0.1, 0.02, x, 0.28, -0.06);
    }
    k.box(iron, 0.2, 0.02, 0.14, 0, 0.37, 0);
    k.box(tag, 0.05, 0.07, 0.006, 0.12, 0.2, 0.153);
  }
  const g = k.done(big ? 'bag-big' : 'bag-small');
  g.name = big ? 'bag-big' : 'bag-small';
  return g;
}
