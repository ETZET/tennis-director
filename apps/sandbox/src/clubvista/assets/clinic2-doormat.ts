// 门诊 · 门垫（MAP-3，评判 B：门口一块纯绿的平板）：深青的橡胶边框，里面一道道横的棱（亮 / 暗隔一屏幕行），
// 正门那块（v0）中间压一个奶白的十字（门诊的记号）；后门那块（v1）只有棱，短一点。
// v0 1.62 × 0.02 × 0.85 米（18 × 0.2 × 6 屏幕行），v1 1.26 × 0.02 × 0.85 米。原点 = 中心、贴地（摆件 y 给地面高 + 0.02）。
// 平的、接投影（人站在上面有影子）；不挡路。三角形 ≈ 40。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { kit, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const edge = k.m('rubber', [0x4a8a8a, 0x3a6e78, 0x284a5e], { ...TOP, edge: 0.4 });
  const ribHi = k.m('rubber', [0x6aa89a, 0x528a84, 0x345e66], { ...TOP, edge: 0, convex: 0 });
  const ribLo = k.m('rubber', [0x3e7678, 0x325e6a, 0x22404e], { ...TOP, edge: 0, convex: 0 });
  const mark = k.m('clothWhite', [0xf4ecda, 0xd6cec6, 0x8a86a6], { ...TOP, edge: 0, convex: 0 });
  const back = ctx.variant === 1;
  const W = back ? 14 : 18;
  const rows = 6;
  const D = rows * R;
  // 边框：整块（厚 0.2 纹素），里面的棱一行行盖在上面（四周露 1 纹素 / 1 行）
  k.box(edge, W, 0.2, D, 0, 0, 0);
  for (let j = 1; j < rows - 1; j++) k.flat(j % 2 ? ribHi : ribLo, W - 2, R, 0, 0.22, -D / 2 + (j + 0.5) * R);
  if (!back) {
    // 十字：横 5 纹素 × 1 行、竖 1 纹素 × 3 行（正中）
    k.flat(mark, 5, R, 0, 0.24, 0);
    k.flat(mark, 1.6, 3 * R, 0, 0.25, 0);
  }
  return k.done('clinic2-doormat');
}
