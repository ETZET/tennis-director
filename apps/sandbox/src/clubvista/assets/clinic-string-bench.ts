// 门诊 · 穿线间的小台（CLINIC-SPACE，西墙边，避震器 · 握把皮）：钢腿的蜂蜜木小台，下层一只装握把皮的纸箱。
// 台面上：一只敞口的浅盒，里面一格格五颜六色的避震器（1 纹素的小方块）；三卷立着的握把皮（白 / 黑 / 会所蓝）；一卷拆开摊着的；
// 一把卷尺（明黄）。正面朝 +z（摆的时候转 π/2 朝东对着屋里；俯着看台面的东西才是重点）。
// 0.99 × 0.97 × 0.54 米（11 × 10.8 × 6 设计纹素；台面高 0.81 = 9 纹素）。三角形 ≈ 330。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

const DAMP = [0xffd860, 0xf07060, 0x6aa8f0, 0xd8f050, 0xb488e0, 0xffa060, 0x6ad4c4, 0xf6f0e4];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const top = k.m('wood', [0xf4bc78, 0xc88458, 0x664672], TOP);
  const kraft = k.m('cap', [0xf6c088, 0xdc9466, 0x7c4e8a], FACE);
  const tray = k.m('clothWhite', [0xf6f0e4, 0xd6d0dc, 0x7c7aa0], FACE);
  const trayIn = k.m('ironwork', [0x5a5a80, 0x46466c, 0x2a2a48], TOP);
  // 腿、下层板、纸箱
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(steel, 0.8, 8.2, 0.8, sx * 5, 0, sz * 2.4);
  k.box(steel, 10, 0.5, 5, 0, 1.6, 0);
  k.box(kraft, 6, 3.4, 4, -1.5, 2.1, 0);
  // 台面
  k.box(top, 11, 0.8, 6, 0, 8.2, 0);
  const y = 9;
  // 避震器的浅盒：5 × 4 格，每格一个 1 × 1 的小方块（颜色轮着）
  k.box(tray, 5.4, 1, 4.4, -2.6, y, -0.2);
  k.box(trayIn, 4.6, 0.2, 3.6, -2.6, y + 0.85, -0.2);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4; i++) {
      const c = DAMP[(i * 3 + j * 5) % DAMP.length];
      k.box(
        k.m('clothTeal', [c, c, c], { ...FACE, lightUp: 0.8 }),
        0.8,
        0.6,
        0.8,
        -4.0 + i * 0.95,
        y + 1,
        -1.3 + j * 1.1,
      );
    }
  // 三卷立着的握把皮 + 一卷摊开的
  const grips: [number, number, number][] = [
    [0xf6f0e4, 0xd0cadc, 0x7a78a0],
    [0x58587a, 0x3e3e5e, 0x24243e],
    [0x6aa8f0, 0x3a78c8, 0x2a3c80],
  ];
  for (const [i, c] of grips.entries()) k.cyl(k.m('clothBlue', c, ROUND), 0.75, 2.6, 1.4 + i * 1.6, y, -1.4, 8);
  k.box(k.m('clothBlue', grips[0], TOP), 0.8, 0.15, 3.4, 3.0, y, 1.3);
  // 卷尺
  k.box(k.m('flowerYellow', [0xffe060, 0xe0b040, 0x7a5a50], FACE), 1.4, 1.2, 1.4, 4.4, y, 1.6);
  return k.done('clinic-string-bench');
}
