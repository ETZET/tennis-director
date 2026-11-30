// 器材库的货架正面（专门的一幕"货架"用，ART-STAGE）：世界里那三架（clinic-shelf，A / B / C）的近景版，同样的尺寸、层高、颜色、东西，
// 只是每一样都有形状：
//   A：1 线（五卷：法兰、绕着的线一圈圈、轴心、白标签；右头立着两袋散线）2 避震器（三只敞口展示盒，盒里一排排彩色小块）
//      3 手胶（四筒：白筒、彩色腰标、彩色盖；右头一盒三联装）
//   B：1 护肘（四只软套横躺，一圈罗纹边；右头一摞盒装的）2 肌贴（两摞彩色卷 + 一盒）3 护腕 · 绷带（毛圈护腕一摞 + 白 / 肤色绷带卷）
//   C：1 冰袋（五只浅蓝扁袋，压花的边，斜靠着）2 电解质（瓶子：瓶盖、腰标；两只粉罐）3 毛巾（三摞，每条一道青边）
// 钢架：四根带孔的立柱、搁板前沿一道亮边（能点的层一眼看得出）、背后洞洞板；顶上 A / B / C 号牌、搁过的纸箱；每层左头层号签，
// 东西下面一张价签（白签、深色的数）。1.8 × 2.2 × 0.5 米（层底 0.127 / 0.764 / 1.40，层高 0.636，同 clinic-shelf）。
// 变体 v0 / v1 / v2 = A / B / C。三角形 ≈ 2–3 千（只在一幕里用）。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, DIGIT, digits, FACE, GLOW, type Ramp, ROUND, sk, TOP } from './stage-kit';

const T = 0.09;
const R = T * Math.SQRT2;
/** 三层的底（1 上、2 中、3 下） */
export const SHELF_LEVELS = [11 * R, 6 * R, 1 * R];
const W = 1.8;
const D = 0.5;
/** 每层的价签（同器材手册的钱） */
const PRICE: Record<number, string[]> = {
  0: ['45', '8', '20'],
  1: ['25', '15', '12'],
  2: ['10', '12', '5'],
};

export function build(ctx: AssetCtx): THREE.Object3D {
  const v = ((ctx.variant % 3) + 3) % 3;
  const k = sk(ctx);
  const steel = k.m('metal', [0xd8dcec, 0xa0a6c2, 0x50548a], { ...FACE, edge: 0.45 });
  const plank = k.m('metal', [0xe4e8f4, 0xb4b8d0, 0x5a5e90], TOP);
  const lip = k.m('metal', [0xfff8ea, 0xd8dcec, 0x7a7ea8], { ...FACE, lightUp: 1 });
  const hole = k.m('ironwork', [0x5a5e8a, 0x44486e, 0x2a2c4a], { ...FACE, edge: 0 });
  // 背板：会所蓝的洞洞板（世界里那架背后是一块灰蓝，近景里提一点彩度，整屏才不是一片灰）
  const backM = k.m('ironwork', [0x86a0e0, 0x6a84c8, 0x3c4a8a], { ...FACE, lightUp: 0.8, edge: 0.2 });
  const tag = k.m('clothWhite', COL.paper, { ...FACE, lightUp: 1 });
  const ink = k.m('ironwork', COL.ink, { ...FACE, lightUp: 1, bands: [-2, -1.5], edge: 0 });
  const H = 16 * R + 0.05;
  // 立柱（带一列孔）
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * (W / 2 - 0.045);
      const z = sz * (D / 2 - 0.045);
      k.box(steel, 0.08, H, 0.08, x, 0, z);
      if (sz > 0) for (let i = 0; i < 26; i++) k.box(hole, 0.025, 0.025, 0.004, x, 0.1 + i * 0.075, z + 0.041);
    }
  // 背板（洞洞板：一格格小孔）
  k.box(backM, W - 0.1, H - R, 0.02, 0, R, -D / 2 + 0.04);
  for (let iy = 0; iy < 17; iy++)
    for (let ix = 0; ix < 14; ix++)
      if ((ix + iy) % 2 === 0 && iy % 5 !== 4)
        k.box(hole, 0.018, 0.018, 0.004, -0.78 + ix * 0.12, R + 0.1 + iy * 0.115, -D / 2 + 0.052);
  // 搁板：板面 + 前沿一道亮边（一层层能点）
  for (const y of [...SHELF_LEVELS, 16 * R]) {
    k.box(plank, W - 0.06, 0.035, D - 0.04, 0, y - 0.035, 0);
    k.box(lip, W - 0.1, 0.045, 0.012, 0, y - 0.05, D / 2 - 0.01);
  }
  // 号牌：会所蓝底、奶白的字（立在顶板上）
  const sign = k.m('clothBlue', [0x5a96e8, 0x3a6cc8, 0x283a80], { ...FACE, lightUp: 0.8 });
  const signInk = k.m('clothWhite', [0xfff8ea, 0xf0e6d6, 0xb0aac8], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  k.box(sign, 0.34, 0.42, 0.04, 0, 16 * R + 0.01, 0.06);
  k.box(k.m('clothWhite', COL.paper, FACE), 0.3, 0.02, 0.045, 0, 16 * R + 0.36, 0.06);
  k.glyph(signInk, DIGIT['ABC'[v]], -0.075, 16 * R + 0.08, 0.085, 0.05);
  // 顶上搁过的两只纸箱（一只开着口）
  const card = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE);
  const tape = k.m('clothWhite', [0xf0d8a8, 0xd0b088, 0x8a7480], FACE);
  k.box(card, 0.42, 0.28, 0.36, -0.58, 16 * R, -0.02);
  k.box(tape, 0.424, 0.04, 0.364, -0.58, 16 * R + 0.24, -0.02);
  k.box(card, 0.36, 0.22, 0.34, 0.6, 16 * R, 0.0);
  k.geo(card, new THREE.BoxGeometry(0.36, 0.01, 0.16).rotateX(-0.9).translate(0.6, 16 * R + 0.27, 0.2));
  // 层号签（每层左头，白签深色的号）
  SHELF_LEVELS.forEach((y, i) => {
    k.box(tag, 0.16, 0.2, 0.012, -W / 2 + 0.17, y + 0.08, D / 2 - 0.02);
    k.glyph(ink, DIGIT[String(i + 1)], -W / 2 + 0.17 - 0.045, y + 0.115, D / 2 - 0.005, 0.03);
    // 价签：每层的货下面一张（贴在前沿上）
    const p = PRICE[v][i];
    const px = 0.25;
    k.box(tag, 0.06 + p.length * 0.055, 0.09, 0.006, px, y - 0.07, D / 2 + 0.002);
    k.glyph(ink, digits(p), px - (p.length * 4 - 1) * 0.0075, y - 0.062, D / 2 + 0.006, 0.015);
  });
  const fz = 0.02;
  const x0 = -W / 2 + 0.3;
  const mat = (c: Ramp, o: object = ROUND) => k.m('clothTeal', c, o);
  const label = k.m('clothWhite', COL.paper, FACE);
  /** 一卷线（朝镜头）：法兰、一圈圈线、轴心 + 孔、白标签 */
  const reel = (c: Ramp, x: number, y: number, r = 0.13) => {
    // 后法兰（深色、大一圈）→ 绕着的线（本色，一圈深一点的线 = 一层层）→ 前面只露一圈细法兰边 + 轴心
    k.disc(mat(COL.black, FACE), r, 0.012, x, y + r, fz - 0.1, 16);
    k.disc(mat(c), r * 0.92, 0.2, x, y + r, fz, 16);
    k.disc(mat([c[1], c[2], c[2]] as Ramp, FACE), r * 0.74, 0.202, x, y + r, fz, 16);
    k.disc(mat(c, FACE), r * 0.68, 0.204, x, y + r, fz, 14);
    k.disc(mat([c[1], c[2], c[2]] as Ramp, FACE), r * 0.46, 0.206, x, y + r, fz, 12);
    k.disc(mat(c, FACE), r * 0.4, 0.208, x, y + r, fz, 12);
    k.disc(mat(COL.dark, FACE), r * 0.24, 0.21, x, y + r, fz, 10);
    k.disc(k.m('ironwork', COL.black, { ...FACE, edge: 0 }), r * 0.1, 0.214, x, y + r, fz, 8);
    k.box(label, r * 0.7, r * 0.3, 0.004, x, y + 0.01, fz + 0.105);
  };
  const fill = (lv: number, y: number) => {
    if (v === 0 && lv === 0) {
      for (const [i, c] of [COL.lime, COL.white, COL.coral, COL.black, COL.blue].entries())
        reel(c, x0 + 0.13 + i * 0.27, y);
      // 散线：两袋立着（彩色的盘线隔着透明袋）
      for (let i = 0; i < 2; i++) {
        k.box(k.m('clothWhite', [0xe8f4ff, 0xc0d4ec, 0x6a7aa8], FACE), 0.12, 0.3, 0.02, x0 + 1.43 + i * 0.13, y, fz);
        k.disc(mat(i ? COL.yellow : COL.purple, FACE), 0.04, 0.01, x0 + 1.43 + i * 0.13, y + 0.16, fz + 0.015, 10);
      }
    }
    if (v === 0 && lv === 1) {
      // 避震器：三只敞口展示盒（前低后高），盒里三排小块
      const trays: Ramp[][] = [
        [COL.yellow, COL.coral],
        [COL.blue, COL.lime],
        [COL.purple, COL.orange],
      ];
      trays.forEach((cols, i) => {
        const x = x0 + 0.2 + i * 0.45;
        const box = k.m('clothWhite', COL.cream, FACE);
        k.box(box, 0.4, 0.07, 0.3, x, y, fz);
        k.box(box, 0.4, 0.22, 0.03, x, y, fz - 0.14);
        k.box(mat(cols[0], FACE), 0.4, 0.035, 0.305, x, y + 0.035, fz);
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 6; c++)
            k.box(
              mat(cols[(r + c) % 2], ROUND),
              0.045,
              0.035,
              0.045,
              x - 0.15 + c * 0.06,
              y + 0.07 + r * 0.035,
              fz + 0.09 - r * 0.08,
            );
      });
    }
    if (v === 0 && lv === 2) {
      // 手胶：四筒（白筒、腰标、彩色盖）+ 一盒三联装
      [COL.black, COL.blue, COL.pink, COL.coral].forEach((c, i) => {
        const x = x0 + 0.1 + i * 0.22;
        k.cyl(mat(COL.white), 0.075, 0.34, x, y, fz, 12);
        k.cyl(mat(c), 0.077, 0.08, x, y + 0.12, fz, 12);
        k.cyl(mat(c), 0.08, 0.04, x, y + 0.34, fz, 12);
        k.cyl(mat(COL.white), 0.03, 0.02, x, y + 0.38, fz, 8);
      });
      k.box(k.m('clothBlue', COL.navy, FACE), 0.36, 0.26, 0.12, x0 + 1.2, y, fz);
      for (let i = 0; i < 3; i++)
        k.disc(mat(COL.white, FACE), 0.04, 0.01, x0 + 1.08 + i * 0.12, y + 0.14, fz + 0.065, 10);
    }
    if (v === 1 && lv === 0) {
      // 护肘：四只软套套在展示的手臂模型上立着（上下两圈罗纹边、一块小标），右头一摞盒装的（盒上一扇透明窗）
      [COL.black, COL.navy, COL.black, COL.purple].forEach((c, i) => {
        const x = x0 + 0.12 + i * 0.25;
        k.box(k.m('clothWhite', COL.cream, FACE), 0.12, 0.02, 0.12, x, y, fz);
        k.cyl(mat(c), 0.055, 0.34, x, y + 0.02, fz, 12);
        k.cyl(mat(c), 0.06, 0.2, x, y + 0.08, fz, 12);
        k.cyl(mat(COL.white), 0.058, 0.03, x, y + 0.33, fz, 12);
        k.cyl(mat(COL.white), 0.062, 0.03, x, y + 0.05, fz, 12);
        k.box(mat(i === 3 ? COL.yellow : COL.coral, FACE), 0.04, 0.04, 0.006, x, y + 0.18, fz + 0.06);
      });
      for (let i = 0; i < 2; i++) {
        k.box(k.m('clothBlue', COL.navy, FACE), 0.3, 0.16, 0.22, x0 + 1.3, y + i * 0.16, fz);
        k.box(k.glow('glass', 0xa8c8e8), 0.12, 0.08, 0.004, x0 + 1.3, y + 0.04 + i * 0.16, fz + 0.112);
      }
    }
    if (v === 1 && lv === 1) {
      // 肌贴：两摞彩色卷（每卷一道深色的芯）+ 一盒
      const cols = [COL.pink, COL.blue, COL.skin, COL.black, COL.teal, COL.pink];
      cols.forEach((c, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = x0 + 0.15 + col * 0.2 + row * 0.66;
        for (let j = 0; j < 3; j++) {
          k.disc(mat(c), 0.08, 0.07, x, y + 0.08 + j * 0.16, fz, 14);
          k.disc(k.m('clothWhite', COL.cream, FACE), 0.04, 0.075, x, y + 0.08 + j * 0.16, fz, 10);
        }
      });
    }
    if (v === 1 && lv === 2) {
      // 护腕（毛圈的一摞，白 / 青）+ 绷带卷（横躺，白 / 肤色，绷带头垂下一截）
      for (let j = 0; j < 4; j++) k.cyl(mat(j % 2 ? COL.teal : COL.white), 0.08, 0.06, x0 + 0.12, y + j * 0.06, fz, 12);
      for (let j = 0; j < 3; j++)
        k.cyl(mat(j % 2 ? COL.coral : COL.white), 0.08, 0.06, x0 + 0.32, y + j * 0.06, fz, 12);
      // 绷带卷：端面朝镜头（一圈圈卷着的、中间一个孔），三个一排、上面两个；最前面那卷的头垂下一截
      for (let i = 0; i < 5; i++) {
        const top = i >= 3;
        const x = x0 + 0.66 + (top ? (i - 3) * 0.22 + 0.11 : i * 0.22);
        const yy = y + 0.095 + (top ? 0.19 : 0);
        const c = i % 2 ? COL.skin : COL.white;
        k.disc(mat(c), 0.095, 0.16, x, yy, fz, 16);
        k.disc(mat([c[1], c[1], c[2]] as Ramp, FACE), 0.06, 0.162, x, yy, fz, 14);
        k.disc(mat(c, FACE), 0.052, 0.164, x, yy, fz, 12);
        k.disc(k.m('ironwork', COL.dark, { ...FACE, edge: 0 }), 0.022, 0.166, x, yy, fz, 8);
        if (i === 1) k.box(mat(c, FACE), 0.07, 0.12, 0.006, x + 0.04, y + 0.0, fz + 0.09);
      }
    }
    if (v === 2 && lv === 0) {
      // 冰袋：五只浅蓝扁袋斜靠着（压花的边一圈浅色，袋里一格格）
      for (let i = 0; i < 5; i++) {
        const g = new THREE.Group();
        const kk = sk(ctx);
        const ice = kk.m('clothTeal', COL.ice, FACE);
        kk.box(ice, 0.22, 0.32, 0.04, 0, 0, 0);
        kk.box(kk.m('clothWhite', [0xe8faff, 0xc0e4f8, 0x6a8ac0], FACE), 0.24, 0.025, 0.045, 0, 0.3, 0);
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 2; c++)
            kk.box(
              kk.m('clothTeal', [0xd8f6ff, 0xa8dcf4, 0x5a8ac0], FACE),
              0.07,
              0.06,
              0.01,
              -0.05 + c * 0.1,
              0.05 + r * 0.08,
              0.022,
            );
        g.add(kk.done('ice'));
        g.position.set(x0 + 0.13 + i * 0.29, y, fz - 0.04 + (i % 2) * 0.04);
        g.rotation.x = -0.18;
        g.rotation.z = (i % 2 ? -1 : 1) * 0.06;
        extra.push(g);
      }
    }
    if (v === 2 && lv === 1) {
      // 电解质：瓶子（瓶身、腰标、瓶盖）+ 两只粉罐（大口、盖子一道边）
      [COL.orange, COL.orange, COL.green, COL.blue, COL.blue].forEach((c, i) => {
        const x = x0 + 0.08 + i * 0.16;
        k.cyl(mat(c), 0.055, 0.28, x, y, fz, 10);
        k.cyl(mat(c), 0.035, 0.05, x, y + 0.28, fz, 8);
        k.cyl(mat(COL.white), 0.057, 0.09, x, y + 0.1, fz, 10);
        k.cyl(mat(COL.white), 0.03, 0.035, x, y + 0.33, fz, 8);
      });
      for (let i = 0; i < 2; i++) {
        const x = x0 + 0.98 + i * 0.3;
        k.cyl(mat(COL.white), 0.12, 0.26, x, y, fz, 14);
        k.cyl(mat(i ? COL.green : COL.orange), 0.125, 0.06, x, y + 0.26, fz, 14);
        k.cyl(mat(i ? COL.green : COL.orange), 0.122, 0.09, x, y + 0.08, fz, 14);
      }
    }
    if (v === 2 && lv === 2) {
      // 毛巾：三摞（白、青、白），每条叠好的毛巾一道边
      [COL.white, COL.teal, COL.white].forEach((c, i) => {
        const x = x0 + 0.24 + i * 0.48;
        for (let j = 0; j < 4; j++) {
          const cc = j === 1 ? COL.white : c;
          k.box(mat(cc, FACE), 0.4, 0.09, 0.34, x, y + j * 0.095, fz);
          k.box(mat(cc === COL.teal ? COL.white : COL.teal, FACE), 0.4, 0.014, 0.344, x, y + j * 0.095 + 0.07, fz);
        }
      });
    }
  };
  const extra: THREE.Object3D[] = [];
  for (const [lv, y] of SHELF_LEVELS.entries()) fill(lv, y);
  const root = k.done('stage-shelf');
  for (const e of extra) root.add(e);
  void GLOW;
  return root;
}
