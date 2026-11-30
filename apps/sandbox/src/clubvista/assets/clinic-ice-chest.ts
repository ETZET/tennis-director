// 门诊 · 器材库的冰柜（CLINIC-SPACE，东墙边；冰袋的那一份）：奶白的卧式冰柜，柜身正面一道会所青的腰线 + 一块小绿灯屏，
// 顶上两扇推拉的玻璃盖（浅青、亮）——俯着看看得见里面一排排浅蓝的冰袋；柜沿一圈白霜（1 纹素）。正面朝 +z（摆的时候转 −π/2 朝西）。
// 1.08 × 0.86 × 0.63 米（12 × 9.5 × 7 设计纹素）。三角形 ≈ 180。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const body = k.m('clothWhite', [0xf6f2ea, 0xd2cede, 0x7a7aa0], { ...FACE, edge: 0.45 });
  const band = k.m('clothTeal', [0x5ccabc, 0x2e9a9c, 0x24586e], FACE);
  const kick = k.m('ironwork', [0x5a5a80, 0x46466c, 0x2a2a48], FACE);
  const glass = k.m('glass', [0xd4f6ff, 0xa0dcf0, 0x5a8ab8], { ...TOP, lightUp: 0.6, edge: 0.3 });
  const pack = k.m('clothBlue', [0x8cd4ff, 0x5aa8e8, 0x2e5ca0], TOP);
  const frost = k.m('clothWhite', [0xffffff, 0xe8f4ff, 0xa0b4d8], TOP);
  const led = k.glow('clothTeal', 0x8cf0a0);
  k.box(kick, 11.4, 0.8, 6.4, 0, 0, 0);
  k.box(body, 12, 6.5 * R - 0.8, 7, 0, 0.8, 0);
  k.face(band, 12, R, 0, 3.6 * R, 3.52);
  k.face(led, 1.4, 0.6 * R, 4.2, 3.8 * R, 3.55);
  const y = 6.5 * R;
  // 柜沿一圈霜 + 里面的冰袋（比沿低 0.4）+ 两扇玻璃盖（后面那扇推过去一半，露出冰袋）
  k.box(frost, 12, 0.3, 7, 0, y, 0);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 4; i++) k.box(pack, 2.2, 0.5, 2.4, -3.9 + i * 2.6, y - 0.2, -1.5 + j * 2.8);
  k.box(glass, 6, 0.3, 6, -2.6, y + 0.3, 0);
  k.box(glass, 4.2, 0.3, 6, 4.4, y + 0.55, 0);
  return k.done('clinic-ice-chest');
}
