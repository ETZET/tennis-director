// 前台一班（DESK-VISTA）· 签到本：柜台东段台面上一本摊开的大本子（奶油纸、深红布面、一条红丝带垂过台沿），
// 左页写满了一行行墨线（签过的人），右页写了两行、下面空着；一支深蓝的笔斜躺在右页上。
// 0.53 × 0.07 × 0.38 米（5.8 × 0.8 × 4.2 设计纹素），平放在台面上（y = 台面高），正面朝 +z。三角形 ≈ 130。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const cover = k.m('clothRed', [0xc04a52, 0x9a3448, 0x4a2050], FACE);
  const page = k.m('clothWhite', [0xfff4dc, 0xe8dcc4, 0x9a94b0], TOP);
  const edge = k.m('clothWhite', [0xe8dcc4, 0xd0c4b0, 0x847e9c], FACE);
  const ink = k.m('ironwork', [0x4a4a78, 0x3a3a66, 0x22223e], { ...TOP, edge: 0 });
  const pen = k.m('clothBlue', [0x4a6ad0, 0x2e4aa0, 0x1c2058], ROUND);
  const ribbon = k.m('clothRed', [0xff6a5a, 0xd8404e, 0x7a2a50], FACE);
  // 封面（比纸大一圈）+ 布脊
  k.box(cover, 5.8, 0.3, 4.2, 0, 0, 0);
  k.box(cover, 0.6, 0.7, 4.2, 0, 0, 0);
  // 两页纸 + 前沿一道纸边
  for (const sx of [-1, 1]) {
    k.box(page, 2.6, 0.45, 3.8, sx * 1.45, 0.3, 0);
    k.box(edge, 2.6, 0.45, 0.2, sx * 1.45, 0.3, 1.9);
  }
  // 墨线：左页满（6 行），右页两行
  for (let i = 0; i < 6; i++) k.flat(ink, i % 2 ? 1.6 : 2.0, 0.22, -1.6, 0.77, -1.4 + i * 0.55);
  for (let i = 0; i < 2; i++) k.flat(ink, i ? 1.2 : 1.8, 0.22, 1.2, 0.77, -1.4 + i * 0.55);
  // 丝带：从脊上垂过前沿
  k.box(ribbon, 0.4, 0.1, 2.4, 0.2, 0.78, 1.0);
  k.box(ribbon, 0.4, 1.2, 0.15, 0.2, -0.45, 2.2);
  // 笔：斜躺在右页上（轴在台面上转 0.5）
  k.geo(
    pen,
    new THREE.CylinderGeometry(0.22, 0.22, 3.2, 6)
      .rotateZ(Math.PI / 2)
      .rotateY(0.5)
      .translate(1.5, 1.0, 0.6),
  );
  return k.done('desk-signbook');
}
