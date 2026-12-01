// 门诊 · 手术室（二楼）的器械台（Mayo 托盘台）：一块带三只小轮的 U 形深色底脚，西北角一根细钢腿（1 纹素见方）往上，
// 顶上悬臂托着一只不锈钢浅托盘（四周 1 纹素高的边）；盘里铺一块手术绿的垫布，布上顺着 z 摆三件银色器械
// （剪刀、镊子、止血钳：各一条 1 纹素宽的刃 / 柄，剪刀后头一只横的指环，列间露出绿布），盘后边一卷绿布。
// 器械都是 1 纹素宽的小条，顺着 z 摆（屏幕上是竖的一列像素，不闪）。
// 0.63 × 1.13 × 0.46 米（7 × 12.5 × 5 设计纹素；盘面高 0.95，盘后那卷布顶到 1.13）。变体：无。钩子：无。三角形 248。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const base = k.m('ironwork', [0x5c5c84, 0x40406a, 0x24243e], ROUND);
  const steel = k.m('metal', [0xb8bed4, 0x8a90ae, 0x4a4e7c], { ...FACE, edge: 0.45 });
  const cloth = k.m('clothTeal', [0x6cc890, 0x44a07c, 0x265a68], { ...TOP, edge: 0.3 });
  const roll = k.m('clothTeal', [0x5cb884, 0x3a9074, 0x22506a], ROUND);
  // 器械：比托盘亮的银白（落在绿布上才跳出来），描边压轻（小条每条都描一圈会发黑）
  const tool = k.m('metal', [0xe4e8f8, 0xbcc0d6, 0x6a6e98], { ...TOP, edge: 0.15, convex: 0.2, noShadowReceive: true });

  // 底脚：U 形（开口朝 +z），三只小轮
  k.box(base, 6, 0.6, 1, 0, 0.6, -2);
  k.box(base, 1, 0.6, 4.6, -2.5, 0.6, 0.3);
  k.box(base, 1, 0.6, 4.6, 2.5, 0.6, 0.3);
  for (const [x, z] of [
    [-2.5, 2.2],
    [2.5, 2.2],
    [0, -2],
  ])
    k.box(base, 0.9, 0.6, 0.9, x, 0, z);
  // 细腿：底脚西北角往上，顶上一个短接头横到托盘下
  k.box(steel, 1, 9.2, 1, -2.5, 1.2, -2);
  k.box(steel, 1, 0.6, 3, -2.5, 9.8, -0.5);
  // 托盘：底板 + 四周 1 纹素高的边
  const y = 10.4;
  k.box(steel, 7, 0.4, 5, 0, y, 0);
  k.box(steel, 7, 1, 0.5, 0, y + 0.4, -2.25);
  k.box(steel, 7, 1, 0.5, 0, y + 0.4, 2.25);
  k.box(steel, 0.5, 1, 4, -3.25, y + 0.4, 0);
  k.box(steel, 0.5, 1, 4, 3.25, y + 0.4, 0);
  // 绿垫布 + 盘后一卷绿布（沿 x 躺着）
  const yt = y + 0.6;
  k.box(cloth, 6, 0.2, 4, 0, y + 0.4, 0);
  k.cylX(roll, 0.75, 5.4, 0, y + 1.35, -1.2, 8);
  // 器械（顶面 yt，长条沿 z，三件各占一列、列间空 1 纹素露出绿布；盘子只有 4 行高，指环只给剪刀一只）
  // 剪刀（x −2）：刃 1 × 1.6 + 后头一只横的指环 2 × 1
  k.box(tool, 1, 0.3, 1.6, -2.2, yt, 0.2);
  k.box(tool, 2, 0.3, 1, -1.7, yt, 1.4);
  // 镊子（x 0.4）：一条 1 × 2.6
  k.box(tool, 1, 0.3, 2.6, 0.4, yt, 0.6);
  // 止血钳（x 2.4）：一条 1 × 2.2
  k.box(tool, 1, 0.3, 2.2, 2.4, yt, 0.8);
  return k.done('clinic2-instrument-tray');
}
