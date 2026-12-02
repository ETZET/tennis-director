// 门诊 · 器材库的货架（CLINIC-SPACE，"药房"的架子；北墙一排三架，朝南）：钢架（四根立柱、四层搁板）+ 背后一块灰蓝的背板，
// 顶上一块会所蓝的号牌（奶白的 A / B / C，3 × 5 格、每格半纹素），每层搁板左头一张白签（深色的 1 / 2 / 3）。
// MAP-3（2026-12-01，跟专门的一幕 stage-shelf.ts 对上，STAGES-2 52bfd99）：每层的摆法和近景一样 —— 左头一摞两只封箱、
// 中间一块白色展示台、台上摆这层的那样东西（两三件）、右头一只大封箱。货是纯层 SHELF 表的新十样（clubsite/game/clinic-cases.ts）：
//   v0 = A（拍子用的）：1 手胶（白卷 + 珊瑚封口）2 拍套（藏青拍头形软套 + 黄绿小球标）3 陀螺（三只彩色）
//   v1 = B（戴的）：1 耳塞（透明小盒里一对橙 / 黄绿）2 墨镜（黑镜片，两副）3 口罩（白、三道褶、蓝耳带）
//   v2 = C（吃的）：1 饼干（网球纹，一摞 + 一块立着）2 闪电香蕉（两根，身上一道蓝闪电）3 只有封箱（库存）
// 冰柜里的冰镇拍套、墙上的打气筒不在架子上（clinic-ice-chest、clinic2-pump）。颜色照手里那几样（clubgame/clinic/props.ts）。
// 1.8 × 2.2 × 0.5 米（20 × 24.5 × 5.5 设计纹素，搁板在 1 / 6 / 11 / 16 行）。三角形 ≈ 500–700。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels, ROUND, TOP } from './clinic-kit';

type Ramp = [number, number, number];
const LETTER = [
  ['.#.', '#.#', '###', '#.#', '#.#'],
  ['##.', '#.#', '##.', '#.#', '##.'],
  ['.##', '#..', '#..', '#..', '.##'],
];
const NUM = [
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['##.', '..#', '.#.', '#..', '###'],
  ['##.', '..#', '.#.', '..#', '##.'],
];
const C = {
  lime: [0xd8f050, 0xa8c43a, 0x4e6a50] as Ramp,
  white: [0xf6f0e4, 0xd0cadc, 0x7a78a0] as Ramp,
  coral: [0xf07060, 0xc04a52, 0x642a58] as Ramp,
  black: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  blue: [0x6aa8f0, 0x3a78c8, 0x2a3c80] as Ramp,
  yellow: [0xffd860, 0xe0a840, 0x7a5a50] as Ramp,
  purple: [0xb488e0, 0x8460b8, 0x40306e] as Ramp,
  orange: [0xffa060, 0xe07448, 0x744054] as Ramp,
  teal: [0x6ad4c4, 0x34a0a4, 0x245a72] as Ramp,
  pink: [0xffa0c0, 0xe070a0, 0x704470] as Ramp,
  skin: [0xf6c8a0, 0xd8a080, 0x7a5a70] as Ramp,
  ice: [0xb4ecff, 0x7cc4f0, 0x3a6aa8] as Ramp,
  green: [0x8ce070, 0x58b058, 0x2e6a5a] as Ramp,
  navy: [0x5a6aa8, 0x3e4a86, 0x262c58] as Ramp,
  biscuit: [0xf0c888, 0xc89a6a, 0x6e5258] as Ramp,
  choc: [0x6a4a4a, 0x523a40, 0x30242e] as Ramp,
};

export function build(ctx: AssetCtx): THREE.Object3D {
  const v = ((ctx.variant % 3) + 3) % 3;
  const k = kit(ctx);
  const R = k.R;
  const steel = k.m('metal', [0xd8dcec, 0xa0a6c2, 0x50548a], { ...FACE, edge: 0.45 });
  const plank = k.m('metal', [0xe4e8f4, 0xb4b8d0, 0x5a5e90], TOP);
  const backM = k.m('ironwork', [0x8a92bc, 0x6c74a2, 0x3c4272], { ...FACE, edge: 0.2 });
  const sign = k.m('clothBlue', [0x5a96e8, 0x3a6cc8, 0x283a80], { ...FACE, lightUp: 0.8 });
  const ink = k.m('clothWhite', [0xfff8ea, 0xf0e6d6, 0xb0aac8], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const tag = k.m('clothWhite', [0xfff8ea, 0xece4dc, 0x9a96b4], { ...FACE, lightUp: 1 });
  const tagInk = k.m('ironwork', [0x3a3a6a, 0x30305a, 0x20203c], { ...FACE, lightUp: 1, bands: [-2, -1.5] });
  const mat = (c: Ramp, o: object = ROUND) => k.m('clothTeal', c, o);
  const W = 20;
  const D = 5.5;
  // 立柱、背板、四层搁板（底 1 行、6 行、11 行、16 行）
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) k.box(steel, 1, 17 * R, 1, sx * (W / 2 - 0.5), 0, sz * (D / 2 - 0.5));
  k.box(backM, W - 2, 16 * R, 0.5, 0, R, -D / 2 + 0.4);
  const levels = [11, 6, 1]; // 1 = 上层、2 = 中层、3 = 下层（底面的行）
  for (const r of [...levels, 16]) k.box(plank, W - 1, 0.6, D - 0.4, 0, r * R - 0.6, 0);
  // 顶上的号牌（立在顶板上，朝镜头）
  k.box(sign, 4, 3.6 * R, 0.6, 0, 16 * R, 0.6);
  pixels(k, ink, LETTER[v], -0.75, 16 * R + 0.55 * R, 0.95, 0.5);
  // 每层左头（立柱边）一张白签 + 号，货从签的右边开始摆
  levels.forEach((r, i) => {
    k.box(tag, 2.2, 1.9 * R, 0.3, -W / 2 + 2.1, r * R + 0.8 * R, D / 2 - 0.4);
    pixels(k, tagInk, NUM[i], -W / 2 + 2.1 - 0.45, r * R + 1.0 * R, D / 2 - 0.22, 0.3);
  });
  const fz = 0.6; // 货往前站一点（前沿留 1 纹素）
  const card = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], FACE);
  const cardTape = k.m('clothWhite', [0xf0d8a8, 0xd0b088, 0x8a7480], FACE);
  const riser = k.m('clothWhite', [0xfbf6ec, 0xe2dcd4, 0x9692b0], { ...FACE, edge: 0.35 });
  const riserTop = k.m('clothWhite', [0xfffaf0, 0xf0e8dc, 0xa8a4c0], TOP);
  /** 一只封箱（一道胶带） */
  const carton = (x: number, y: number, w: number, h: number) => {
    k.box(card, w, h, 3.2, x, y, -0.2);
    k.box(cardTape, w + 0.05, 0.4, 3.25, x, y + h - 0.6, -0.2);
  };
  /** 一层上的东西（y = 这层搁板面）：左头两只封箱、中间展示台 + 货、右头一只大封箱（同 stage-shelf） */
  const fill = (lv: number, y: number) => {
    carton(-5.0, y, 3.0, 2.2);
    carton(-5.0, y + 2.2, 2.4, 1.8);
    carton(7.0, y, 3.4, 3.3);
    if (v === 2 && lv === 2) {
      // C3：没有货，台子上也是封箱
      carton(0.6, y, 4.0, 2.6);
      return;
    }
    k.box(riser, 4.6, 0.5, 3.4, 0.6, y, fz);
    k.box(riserTop, 4.8, 0.1, 3.6, 0.6, y + 0.5, fz);
    const y0 = y + 0.6;
    if (v === 0 && lv === 0)
      // 手胶：三卷站着，顶上珊瑚色的封口贴
      [-0.9, 0.6, 2.1].forEach((x) => {
        k.cyl(mat(C.white), 0.75, 2.4, x, y0, fz, 8);
        k.cyl(mat(C.coral), 0.8, 0.5, x, y0 + 2.4, fz, 8);
      });
    if (v === 0 && lv === 1)
      // 拍套：两只藏青的拍头形软套（朝镜头的圆盘 + 下面一截柄套），正面一颗黄绿小球
      [-0.4, 1.7].forEach((x, i) => {
        k.box(mat(C.navy, FACE), 0.9, 1.2, 1.0, x, y0, fz + i * 0.3);
        k.disc(mat(C.navy), 1.45, 0.9, x, y0 + 2.5, fz + i * 0.3, 10);
        k.disc(mat(C.lime), 0.45, 0.3, x, y0 + 2.5, fz + i * 0.3 + 0.55, 6);
      });
    if (v === 0 && lv === 2)
      // 陀螺：三只倒圆锥（珊瑚、青、黄），顶上一颗小钮
      [C.coral, C.teal, C.yellow].forEach((c, i) => {
        const x = -0.9 + i * 1.5;
        k.geo(mat(c), new THREE.CylinderGeometry(0.95, 0.15, 1.6, 8).translate(x, y0 + 0.8, fz));
        k.cyl(mat(C.black), 0.3, 0.6, x, y0 + 1.6, fz, 6);
      });
    if (v === 1 && lv === 0)
      // 耳塞：三只透明小盒，每盒一对（橙、黄绿）
      [-1.0, 0.6, 2.2].forEach((x) => {
        k.box(mat(C.ice, FACE), 1.4, 1.2, 1.4, x, y0, fz);
        k.box(mat(C.orange, FACE), 0.4, 0.6, 0.3, x - 0.3, y0 + 0.3, fz + 0.6);
        k.box(mat(C.lime, FACE), 0.4, 0.6, 0.3, x + 0.3, y0 + 0.3, fz + 0.6);
      });
    if (v === 1 && lv === 1)
      // 墨镜：两副（两片黑镜片 + 鼻梁），一副立在小支架上、一副平放
      [
        [-0.3, 1.2],
        [1.9, 0.2],
      ].forEach(([x, dy]) => {
        if (dy > 0.5) k.box(mat(C.white, FACE), 0.3, dy, 0.3, x, y0, fz);
        k.disc(mat(C.black), 0.6, 0.3, x - 0.65, y0 + dy + 0.5, fz + 0.3, 8);
        k.disc(mat(C.black), 0.6, 0.3, x + 0.65, y0 + dy + 0.5, fz + 0.3, 8);
        k.box(mat(C.black, FACE), 0.6, 0.2, 0.2, x, y0 + dy + 0.75, fz + 0.3);
      });
    if (v === 1 && lv === 2) {
      // 口罩：一摞两只平放 + 一只立着（白、三道灰褶、两边蓝耳带）
      for (const j of [0, 1]) k.box(mat(C.white, FACE), 2.4, 0.4, 1.6, -0.4, y0 + j * 0.4, fz);
      k.box(mat(C.white, FACE), 2.2, 1.5, 0.3, 1.8, y0, fz + 0.5);
      for (const dy of [0.35, 0.75, 1.15]) k.box(mat(C.black, FACE), 1.8, 0.1, 0.05, 1.8, y0 + dy, fz + 0.68);
      k.box(mat(C.blue, FACE), 0.2, 1.1, 0.3, 0.6, y0 + 0.2, fz + 0.5);
      k.box(mat(C.blue, FACE), 0.2, 1.1, 0.3, 3.0, y0 + 0.2, fz + 0.5);
    }
    if (v === 2 && lv === 0) {
      // 饼干：一摞三块（扁圆）+ 一块立着朝镜头，巧克力豆排成网球的两道弯缝
      for (let j = 0; j < 3; j++) k.cyl(mat(C.biscuit), 1.0, 0.4, -0.6, y0 + j * 0.4, fz, 10);
      k.disc(mat(C.biscuit), 1.1, 0.4, 1.9, y0 + 1.1, fz + 0.4, 10);
      for (const [dx, dy] of [
        [-0.5, 0.4],
        [-0.2, 0.0],
        [-0.5, -0.4],
        [0.5, 0.4],
        [0.2, 0.0],
        [0.5, -0.4],
      ])
        k.box(mat(C.choc, FACE), 0.25, 0.25, 0.1, 1.9 + dx, y0 + 1.1 + dy - 0.12, fz + 0.65);
    }
    if (v === 2 && lv === 1)
      // 闪电香蕉：两根弯香蕉（弧朝下）、两头褐色，身上一道蓝闪电
      [-0.4, 1.8].forEach((x, i) => {
        const arc = new THREE.TorusGeometry(1.3, 0.42, 5, 8, Math.PI * 0.7).rotateZ(Math.PI * 1.15 + i * 0.2);
        k.geo(mat(C.yellow), arc.translate(x, y0 + 1.7, fz + i * 0.4));
        k.box(mat(C.blue, FACE), 0.25, 0.7, 0.1, x, y0 + 0.55, fz + i * 0.4 + 0.42);
      });
  };
  for (const [lv, r] of levels.entries()) fill(lv, r * R);
  return k.done('clinic-shelf');
}
