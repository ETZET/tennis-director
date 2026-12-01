// 门诊 · 影像室（X 光）的 X 光机（第 5 节"X 光 / 超声"：拧电压、摇杆对准）：一根落地立柱（冷灰的厚底座、奶白柱身、正面一道竖槽），
// 柱上一只滑套，伸出一条横臂；臂端吊着球管头（奶白方盒、正面一块黄色警示三角 + 暗色感叹号——这件唯一的鲜艳色），
// 下面一只往下张开的方锥形限束器，底沿一圈浅色灯罩。机器自己说清这间屋干什么：一根柱子、一条臂、悬着的球管。
//
// 朝向：横臂沿 +x（立柱在西 x ≈ −0.76 米，球管头在 x ≈ +0.6 米、z = 0，管壳中心离地 ≈ 1.5 米，限束器底 ≈ 0.9 米）。
// 原来定的是"臂沿 +z、立柱在床北头"，但 45° 正对镜头时沿 z 的臂会缩成一根竖条，立柱、臂、球管叠成一根图腾柱，
// 柱子的影子还整个盖在床上（三件拼在一起的对比图：沿 z 读不出"臂悬在床上"，沿 x 一眼就是 X 光机）。所以改成横着伸。
// 摆法：床（clinic2-xray-bed，长边沿 z）的原点 + (−0.6, 0, −0.45) 米：立柱在床西边外 0.5 米，球管落在床中线、上半截（胸口）上方。
// 真要臂沿 +z（立柱在床北头）：rotation.y = −π/2，球管头 +x 那面也贴了警示三角、立柱 +x 面也有竖槽，转过来照样有正面。
//
// 2.0 × 2.3 × 0.9 米（22 × 25.5 × 10 设计纹素）。变体：v0 关（默认）；v1 开着（画廊里看亮灯用，等于 build 完调 setOn(true)）。
// 三角形 302（关）/ 308（开）。
// 钩子：userData.setOn(on)：开 = 灯罩换成发光的淡青 + 床面高度（0.77 米）上一块 7 × 9 纹素的淡青对位光片（中间一个暗十字，在球管正下方、往镜头多露一截）；默认关。
//       userData.field：那块光片（Object3D，开着才看得见），病人躺着时可以改它的 position.y 落在身上。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels, ROUND, TOP } from './clinic-kit';

/** 黄色警示三角（'y'）+ 暗色感叹号（'#'）。试过辐射三叶：7 × 6 格里三团暗色不管方牌圆牌都读成一张脸 / 骷髅 */
const BADGE = ['...y...', '..y#y..', '.yy#yy.', '.yyyyy.', 'yyy#yyy', 'yyyyyyy'];
const BADGE_BG = BADGE.map((r) => r.replace(/#/g, 'y'));
const BADGE_FG = BADGE.map((r) => r.replace(/y/g, '.'));

/** 方锥台（四棱，边和 x/z 对齐）：上边长 a、下边长 b、高 h，底面中心 (x, y, z)；平面法线（toon 每个面一个颜色） */
function frustum(a: number, b: number, h: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(a * Math.SQRT1_2, b * Math.SQRT1_2, h, 4, 1)
    .rotateY(Math.PI / 4)
    .translate(x, y + h / 2, z)
    .toNonIndexed();
  g.computeVertexNormals();
  return g;
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const T = k.T;
  const R = k.R;
  // 机身：奶白，但朝镜头的主面压在中间调（地面是 L ≈ 210 的浅奶油，机器要和它拉开）
  const body = k.m('clothWhite', [0xccc6cc, 0xa29ca8, 0x5c5a82], { ...FACE, edge: 0.45 });
  const gray = k.m('metal', [0xa8acc0, 0x7e8298, 0x40426a], { ...FACE, edge: 0.45 });
  const base = k.m('ironwork', [0x7a7c96, 0x56587a, 0x2e2e4c], TOP);
  const dark = k.m('ironwork', [0x4a4a6c, 0x34345a, 0x20203a], FACE);
  const yellow = k.m('flowerYellow', [0xffd84a, 0xf2c23e, 0x9a7a3a], FACE);
  const rimOff = k.m('clothWhite', [0xf4eee4, 0xdcd6d6, 0x8a88a8], ROUND);

  // ── 底座（冷灰，厚，压得住一根 2.3 米的柱子）
  const cx = -8.4;
  k.box(base, 7.6, 1.2, 10, cx + 1.2, 0, 0);
  k.box(gray, 5.6, 0.8, 7.6, cx + 0.6, 1.2, 0);
  // ── 立柱：奶白柱身 + 正面（和 +x 面）一道暗槽（滑套顺着它上下）+ 顶帽
  k.box(body, 3.6, 22.9, 3.6, cx, 1.8, 0);
  k.face(dark, 0.9, 15.5, cx, 3.2, 1.82);
  k.box(dark, 0.04, 15.5, 0.9, cx + 1.82, 3.2, 0);
  k.box(gray, 4.2, 0.8, 4.2, cx, 24.7, 0);
  // ── 滑套 + 横臂（沿 +x 伸到球管头上方）
  k.box(gray, 4.8, 4.2, 4.8, cx, 19.4, 0);
  k.box(body, 17.2, 2.2, 3, 0.2, 20.4, 0);
  k.box(gray, 0.8, 2.6, 3.2, 8.6, 20.2, 0); // 臂端的帽
  k.face(dark, 13, 0.5 * R, 0, 20.4, 1.52); // 臂下沿一道暗线（臂和球管分开）
  // ── 球管头：吊颈 + 方盒
  const hx = 6.7;
  k.box(gray, 2, 1.4, 2, hx, 19, 0);
  k.box(body, 6.4, 5, 5, hx, 14, 0);
  k.face(dark, 6.4, 0.5 * R, hx, 14, 2.52); // 下沿一道暗缝（盒和限束器分开）
  // 正面：黄底辐射标（像素画）；+x 面再贴一块（rotation.y = −π/2 摆的时候它朝镜头）
  pixels(k, yellow, BADGE_BG, hx - 0.95, 14.72, 2.52, 0.5);
  pixels(k, dark, BADGE_FG, hx - 0.95, 14.72, 2.54, 0.5);
  const side = kit(ctx);
  pixels(side, yellow, BADGE_BG, -1.75, 14.72, 0, 0.5);
  pixels(side, dark, BADGE_FG, -1.75, 14.72, 0.02, 0.5);
  const sideObj = side.done('xray-side-badge');
  sideObj.rotation.y = Math.PI / 2;
  sideObj.position.set((hx + 3.22) * T, 0, 0);
  // ── 限束器：往下张开的方锥 + 底沿灯罩；正面一颗小旋钮
  k.geo(gray, frustum(3.8, 5.4, 3.2, hx, 10.8, 0));
  k.disc(dark, 0.6, 0.4, hx - 1.2, 12.4, 2.45, 6);

  const root = k.done('clinic2-xray');
  root.add(sideObj);

  // 灯罩：关 = 浅奶白；开 = 发光的淡青（两份，换 visible）
  const shadeOff = kit(ctx);
  shadeOff.box(rimOff, 6, 0.9, 6, hx, 9.9, 0);
  const offObj = shadeOff.done('shade-off');
  root.add(offObj);
  const onGroup = new THREE.Group();
  const shadeOn = kit(ctx);
  shadeOn.box(shadeOn.glow('clothTeal', 0xb8fff0), 6, 0.9, 6, hx, 9.9, 0);
  onGroup.add(shadeOn.done('shade-on'));
  // 对位光片：床面高度上一块淡青方片 + 中间暗十字（真 X 光机开灯时投在病人身上的那块）
  const fk = kit(ctx);
  const lite = fk.glow('clothTeal', 0xa6f4e6);
  const cross = fk.glow('clothTeal', 0x4aa8a4);
  fk.flat(lite, 7, 9, 0, 0, 0);
  fk.flat(cross, 7, 1.4, 0, 0.02, 0);
  fk.flat(cross, 0.8, 9, 0, 0.02, 0);
  const field = fk.done('xray-field');
  field.position.set(hx * T, 8.5 * T, 0);
  for (const c of field.children) c.castShadow = false;
  onGroup.add(field);
  onGroup.visible = false;
  root.add(onGroup);

  root.userData.field = field;
  root.userData.setOn = (on: boolean) => {
    onGroup.visible = on;
    offObj.visible = !on;
  };
  if (ctx.variant === 1) root.userData.setOn(true);
  return root;
}
