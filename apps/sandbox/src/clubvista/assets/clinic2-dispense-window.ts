// 门诊 · 器材库的发放口（替 clinic-window-counter：那件有夹板、彩色盒子，盲测读成了"用品店"）：嵌在隔墙 3 米宽的窗洞里，
// 台身和隔墙一个颜色（像墙在这儿变成了台子），墙头高（0.9 米）一道浅色的窄台面朝走廊（+z）出沿；
// 台面上只有"给你"的两样：西边一只浅钢托盘（上面一卷白线 + 一只小纸盒，大而简单），东边一只服务铃（黄铜半球 + 小按钮，这件唯一的暖亮点）；
// 台面两头各一根奶白立柱，撑起一道窄的上楣（离地 1.55–2.0 米）：奶白的楣板，下沿一条会所青，正中一个会所青的"箱子"小像素图标（不写字）。
// 不要收银机、价目牌、彩色商品。管器材的人站在台后（−z）。
// 3.0 × 2.0 × 0.47 米（33.3 × 22.2 × 5.2 设计纹素；台面高 0.9 米 = 10 纹素）。原点 = 台身底面中心（台身厚 0.29 米、前后对称，
// 台面往走廊 +z 出沿到 +0.27 米，背后 −0.19 米）。变体：无。钩子：无。三角形 296。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels, ROUND, TOP } from './clinic-kit';

/** 楣板正中的箱子（描边画法）：箱身一个框，上面一道箱盖线，盖上正中一道封箱带 */
const BOX = ['#########', '#...#...#', '#########', '#.......#', '#########'];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  // 台身：和隔墙一家的灰薰衣草灰泥（主面 L ≈ 160 / 128 / 76）
  const body = k.m('stucco', [0xa8a8cc, 0x8484ae, 0x4c4c7c], { ...FACE, edge: 0.35 });
  const kick = k.m('timber', [0x6a5470, 0x4e3c5a, 0x2a2240], FACE);
  // 台面：浅桦木（L ≈ 212，窄、浅，压在墙头）
  const top = k.m('wood', [0xe8d4b2, 0xc8ae96, 0x6e5a86], { ...TOP, edge: 0.45 });
  const topEdge = k.m('wood', [0xd8bea0, 0xb89a86, 0x62507e], FACE);
  // 立柱、楣板：奶白；下沿一条会所青
  const post = k.m('clothWhite', [0xece4d4, 0xc8c0c0, 0x726c94], { ...FACE, edge: 0.45 });
  const teal = k.m('clothTeal', [0x5ccabc, 0x2e9a9c, 0x24586e], { ...FACE, edge: 0.4 });
  const icon = k.m('clothTeal', [0x3aa8a8, 0x3aa8a8, 0x24586e], { ...FACE, lightUp: 1, bands: [-2, -1.5], edge: 0 });
  // 托盘、线、纸盒、铃
  const tray = k.m('metal', [0xc4c8d8, 0x9aa0b8, 0x4e5280], { ...TOP, edge: 0.45 });
  const spool = k.m('clothWhite', [0xf6f2ea, 0xd6d2dc, 0x86849f], { ...ROUND, edge: 0.45 });
  const core = k.m('ironwork', [0x5a5a7a, 0x46466a, 0x2a2a44], FACE);
  const card = k.m('straw', [0xd4a874, 0xb08460, 0x644a66], { ...FACE, edge: 0.45 });
  const tape = k.m('straw', [0xb88a5c, 0x94704e, 0x523c5a], FACE);
  const brass = k.m('brass', [0xffd06a, 0xd8a040, 0x7a5444], { ...ROUND, convex: 0.4, edge: 0.45 });
  const bellBase = k.m('ironwork', [0x4c4c6c, 0x38385a, 0x22223c], ROUND);

  const W = 33.3;
  const Y = 10; // 台面上沿（0.9 米）
  // 台身（和墙一样厚，背后 −z 齐）+ 踢脚 + 台面（往走廊出沿 0.7）
  k.face(kick, W - 0.4, 0.8, 0, 0, 1.62);
  k.box(body, W, Y - 0.6, 3.2, 0, 0, 0);
  k.box(top, W, 0.6, 5.2, 0, Y - 0.6, 0.45);
  k.face(topEdge, W, 0.6, 0, Y - 0.6, 3.06);
  // 台身正面一道浅的台下暗缝（台面的影子线）
  k.face(kick, W - 0.4, 0.4 * R, 0, Y - 0.6 - 0.4 * R, 1.62);

  // 两根立柱（台面两头）+ 上楣
  const px = W / 2 - 0.7;
  const lh = 3.5 * R;
  const yL = 22.2 - lh; // 楣板底（1.55 米），顶 2.0 米
  for (const s of [-1, 1]) k.box(post, 1.4, yL - Y, 1.4, s * px, Y, 0);
  k.box(post, W, lh, 1.6, 0, yL, 0);
  k.face(teal, W, 0.7 * R, 0, yL, 0.82);
  pixels(k, icon, BOX, -2.25, yL + 0.85 * R, 0.83, 0.5);

  // 托盘（西边）：一卷白线（朝镜头的线卷 + 深色轴心）+ 一只小纸盒（一道封箱带）
  const tx = -6;
  const tz = 1.1;
  k.box(tray, 7, 0.4, 3.6, tx, Y, tz);
  k.box(tray, 7, 0.4, 0.3, tx, Y + 0.4, tz + 1.65);
  k.disc(spool, 1.4, 1.6, tx - 1.6, Y + 0.4 + 1.4, tz, 10);
  k.face(core, 0.9, 0.9 * R, tx - 1.6, Y + 0.4 + 1.4 - 0.45 * R, tz + 0.82);
  k.box(card, 2.6, 2, 2.2, tx + 1.8, Y + 0.4, tz);
  k.face(tape, 0.6, 2, tx + 1.8, Y + 0.4, tz + 1.12);
  // 服务铃（东边）：深色小底座 + 黄铜半球 + 顶上一颗小钮
  const bx = 7;
  const bz = 1.3;
  k.cyl(bellBase, 1.6, 0.4, bx, Y, bz, 8);
  k.geo(brass, new THREE.SphereGeometry(1.6, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(bx, Y + 0.4, bz));
  k.box(bellBase, 0.6, 0.6, 0.6, bx, Y + 1.95, bz);
  return k.done('clinic2-dispense-window');
}
