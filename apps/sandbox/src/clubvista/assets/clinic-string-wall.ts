// 门诊 · 穿线间的线架（CLINIC-SPACE，北墙西头，朝南）：下面一只蜂蜜木矮柜（两扇门、一道深色踢脚），上面一块深靛的洞洞板，
// 三排挂钩上挂着 3 × 3 卷线（朝镜头的圆盘，半径 1.8 纹素：青柠、奶白、珊瑚红 / 黑、会所蓝、明黄 / 紫、橙、青），每卷中间一颗深色的轴心；
// 柜面上一卷拆开的线（散开的一截搭在柜沿）+ 一把剪刀。1.26 × 2.0 × 0.36 米（14 × 22 × 4 设计纹素）。三角形 ≈ 420。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

const REELS: [number, number, number][] = [
  [0xd8f050, 0xa8c43a, 0x4e6a50],
  [0xf6f0e4, 0xd0cadc, 0x7a78a0],
  [0xf07060, 0xc04a52, 0x642a58],
  [0x58587a, 0x3e3e5e, 0x24243e],
  [0x6aa8f0, 0x3a78c8, 0x2a3c80],
  [0xffd860, 0xe0a840, 0x7a5a50],
  [0xb488e0, 0x8460b8, 0x40306e],
  [0xffa060, 0xe07448, 0x744054],
  [0x6ad4c4, 0x34a0a4, 0x245a72],
];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const wood = k.m('wood', [0xe8a868, 0xb87452, 0x5e426e], FACE);
  const top = k.m('wood', [0xf4bc78, 0xc88458, 0x664672], TOP);
  const kick = k.m('timber', [0x6a4a5a, 0x4a3450, 0x2a2038], FACE);
  const board = k.m('ironwork', [0x6a6aa8, 0x4c4c8a, 0x2c2c58], { ...FACE, edge: 0.3 });
  const hole = k.m('ironwork', [0x3a3a6a, 0x30305a, 0x20203c], FACE);
  const hub = k.m('ironwork', [0x48486a, 0x34345a, 0x20203c], ROUND);
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  // 矮柜：0…6 行；两扇门之间一道 1 纹素的缝、门把
  k.box(kick, 14, 0.6, 3.6, 0, 0, 0);
  k.box(wood, 14, 6 * R - 0.6, 4, 0, 0.6, 0);
  k.box(top, 15, 0.8, 4.4, 0, 6 * R, 0);
  k.face(kick, 1, 4.5 * R, 0, 0.6 + 0.4 * R, 2.02);
  for (const sx of [-1, 1]) k.box(steel, 0.8, 0.8 * R, 0.4, sx * 1.4, 3.8 * R, 2.1);
  // 洞洞板：柜面往上 13 行，往后贴墙
  const y0 = 6 * R + 0.8;
  k.box(board, 14, 13 * R, 1, 0, y0, -1.5);
  // 洞：每 3 纹素一列、每 3 行一排的 1 × 1 暗点（只在没挂线的空隙里）
  for (let j = 0; j < 4; j++) for (const x of [-5.5, 0, 5.5]) k.face(hole, 1, R, x, y0 + (1 + j * 3.2) * R, -0.98);
  // 3 × 3 卷线：每卷半径 1.8、厚 1.4（离板 1 纹素，挂在钩上）
  REELS.forEach((c, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = (col - 1) * 4.4;
    const y = y0 + (10.6 - row * 4) * R;
    const m = k.m('clothTeal', c, ROUND);
    k.disc(m, 1.8, 1.4, x, y, -0.2, 10);
    k.disc(hub, 0.7, 0.3, x, y, 0.65, 6);
    k.box(steel, 0.5, 0.5, 1, x, y + 1.6, -0.7);
  });
  // 柜面上：一卷拆开的线（躺着的盘）+ 散出来搭在柜沿的一截、一把剪刀
  const loose = k.m('clothTeal', REELS[0], ROUND);
  k.cyl(loose, 1.6, 1, -3.5, y0, 0.6, 10);
  k.box(loose, 0.5, 0.4, 2.2, -1.8, y0, 1.4);
  k.box(loose, 0.5, 1.6, 0.4, -1.8, y0 - 1.4, 2.5);
  k.box(steel, 2.2, 0.3, 0.7, 3.4, y0, 1.0);
  k.box(kick, 1, 0.4, 1, 2.0, y0, 1.0);
  return k.done('clinic-string-wall');
}
