// 门诊 · 器材库门口的器材手册（CLINIC-SPACE；医生里药房门口那本药典的翻版，世界里的物件，以后点它出手册特写）：
// 一只蜂蜜木的小讲台（方柱 + 斜面），斜面上摊着一本打开的厚册子：会所青的硬壳（左右各露 1 纹素）、两页奶白的纸，
// 每页三格"一样东西 + 架子号"的图块（一小块颜色 + 一道深色短线，不写字），中间一条红丝带书签垂下来。
// 0.54 × 1.15 × 0.45 米（6 × 12.8 × 5 设计纹素，斜面前低后高）。三角形 ≈ 200。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const wood = k.m('wood', [0xe8a868, 0xb87452, 0x5e426e], FACE);
  const cover = k.m('clothTeal', [0x5ccabc, 0x2e9a9c, 0x24586e], TOP);
  const page = k.m('clothWhite', [0xfff8ea, 0xece4dc, 0x9a96b4], { ...TOP, lightUp: 0.7, edge: 0.2 });
  const ink = k.m('ironwork', [0x5a5a8a, 0x44446e, 0x2a2a48], TOP);
  const ribbon = k.m('clothRed', [0xf07060, 0xc04a52, 0x642a58], FACE);
  const chips = [0xf07060, 0x6aa8f0, 0xd8f050, 0xffd860, 0x6ad4c4, 0xb488e0].map((c) =>
    k.m('clothBlue', [c, c, c], TOP),
  );
  // 底座 + 柱
  k.box(wood, 5, 0.8, 4, 0, 0, 0);
  k.box(wood, 2, 7 * R, 2, 0, 0.8, 0);
  // 斜面：往前低 30°（绕 x 轴），面上的书；几何先画在平面上再一起转
  const tilt = 0.5;
  const y0 = 7 * R + 1.2;
  const on = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) =>
    k.geo(
      m,
      new THREE.BoxGeometry(w, h, d)
        .translate(x, y + h / 2, z)
        .rotateX(tilt)
        .translate(0, y0, 0),
    );
  on(wood, 6, 0.8, 5, 0, -0.8, 0);
  on(cover, 6, 0.4, 4.2, 0, 0, 0);
  on(page, 2.6, 0.5, 3.6, -1.4, 0.2, 0);
  on(page, 2.6, 0.5, 3.6, 1.4, 0.2, 0);
  // 每页三格：一小块颜色 + 一道深色短线
  for (let p = 0; p < 2; p++)
    for (let i = 0; i < 3; i++) {
      const x = p ? 0.6 : -2.2;
      const z = -1.1 + i * 1.1;
      on(chips[p * 3 + i], 0.8, 0.1, 0.7, x, 0.7, z);
      on(ink, 1.0, 0.1, 0.25, x + 1.0, 0.7, z);
    }
  // 书签（中缝垂到斜面前沿下面）
  on(ribbon, 0.4, 0.1, 2.4, 0, 0.7, 1.4);
  k.box(ribbon, 0.4, 1.6, 0.3, 0, y0 - 2.6, 2.6);
  return k.done('clinic-manual-stand');
}
