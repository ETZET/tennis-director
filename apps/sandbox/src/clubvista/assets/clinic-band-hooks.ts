// 门诊 · 理疗室墙上挂着的弹力带（CLINIC-SPACE，北墙，朝南；摆的时候 y = 挂杆往下的底）：一道柚木挂杆、五个钢钩，
// 每个钩上挂一圈弹力带（两条 1 纹素宽的带子垂下来、底下连成一个圈，长短不一）：红、明黄、绿、蓝、黑（阻力从轻到重）。
// 1.26 × 0.9 × 0.12 米（14 × 7 行 × 1.3 设计纹素）。三角形 ≈ 200。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit } from './clinic-kit';

const BANDS: [number, number, number][] = [
  [0xf07060, 0xc04a52, 0x642a58],
  [0xffe060, 0xe0b040, 0x7a5a50],
  [0x8ce070, 0x58b058, 0x2e6a5a],
  [0x6aa8f0, 0x3a78c8, 0x2a3c80],
  [0x6a6a8a, 0x4a4a6a, 0x2a2a44],
];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], FACE);
  const steel = k.m('metal', [0xe0e4f0, 0xb0b4cc, 0x5a5e8a], FACE);
  const top = 7 * R;
  k.box(teak, 14, 0.8 * R, 0.8, 0, top - 0.8 * R, -0.2);
  BANDS.forEach((c, i) => {
    const x = -5.2 + i * 2.6;
    const m = k.m('clothRed', c, { ...FACE, lightUp: 0.7 });
    const len = (5 - (i % 3)) * R;
    k.box(steel, 0.6, 0.6, 1, x, top - 1.2 * R, 0.4);
    k.box(m, 0.8, len, 0.5, x - 0.6, top - 1.2 * R - len, 0.5);
    k.box(m, 0.8, len, 0.5, x + 0.6, top - 1.2 * R - len, 0.5);
    k.box(m, 2, 0.8 * R, 0.5, x, top - 1.2 * R - len - 0.3 * R, 0.5);
  });
  return k.done('clinic-band-hooks');
}
