// 门诊 · 诊室（一楼）的检查床：一只奶咖色的柜体当床座（不是四条腿），朝镜头的床尾那面和床面齐平，是上下两个抽屉
// （中间一道深缝、每个一根亮钢拉手），柜脚往里收一圈深色踢脚；柜上一张灰紫的软垫床面，床头（−z）那一截靠背斜着翘起来（≈ 38°，
// 铰链处一道深缝），床面中间从靠背顶一直铺到床尾一条白卷纸（比床面窄，两边露出紫色的垫子），床尾横着一根卷纸筒（两只小支架托着）。
// 和理疗床（四条钢腿、青色床面、趴脸的洞）一眼分得开：柜子座、翘起的靠背、白纸。
// 0.72 × 1.12 × 1.78 米（8 × 12.4 × 19.8 设计纹素，床面高 0.7，靠背顶 1.1；靠背翘起来以后比平放的 1.9 短）。变体：无。钩子：无。三角形 178。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

/** 靠背翘起的角度 */
const BACK = (38 * Math.PI) / 180;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const cab = k.m('clothWhite', [0xd8c0a8, 0xb4a092, 0x6a6286], { ...FACE, edge: 0.45 });
  const seam = k.m('ironwork', [0x6a5a6a, 0x54485a, 0x302a44], { ...FACE, edge: 0 });
  const kick = k.m('ironwork', [0x5c5c84, 0x40406a, 0x24243e], FACE);
  // 软垫：灰紫（L ≈ 150 / 115 / 70），跟理疗床的青色、手术绿都分开
  const pad = k.m('clothBlue', [0x9c94c4, 0x7870a4, 0x40386a], { ...TOP, edge: 0.45, convex: 0.3 });
  const paper = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], { ...TOP, edge: 0.2, convex: 0 });
  const rollM = k.m('clothWhite', [0xfaf6ee, 0xdcd8e4, 0x8a88b0], ROUND);
  const steel = k.m('metal', [0xb8bed4, 0x8a90ae, 0x4a4e7c], ROUND);

  // 柜体：7 × 5.4 × 18（床尾那面 z = 9 和床面齐平），踢脚往里收
  const zf = 9;
  k.box(kick, 6.4, 0.8, 17, 0, 0, zf - 9);
  k.box(cab, 7, 5.4, 18, 0, 0.8, zf - 9);
  // 床尾那面（45° 下只露 3～4 行）：两个抽屉，中间一道 1 行的深缝，每个抽屉中间一根亮钢拉手（2 × 1 行，凸出来）
  k.face(seam, 6.4, R, 0, 0.8 + 2.7 - R / 2, zf + 0.02);
  for (const y of [0.8 + 1.0 - R / 2, 0.8 + 3.9 - R / 2]) k.box(steel, 2, R, 0.6, 0, y, zf);
  // 床面：平的那段（z −2.6 … +10）
  const yp = 6.2;
  k.box(pad, 8, 1.6, 12.4, 0, yp, 3.8);
  // 靠背：铰在 z = −2.6，往 −z 翘起来，长 7.6；铰链处一道深缝（靠背底下那截压暗）
  const hinge = new THREE.Matrix4().makeRotationX(BACK).setPosition(0, yp + 0.8, -2.6);
  const put = (m: THREE.Material, g: THREE.BufferGeometry) => k.geo(m, g.applyMatrix4(hinge));
  put(pad, new THREE.BoxGeometry(8, 1.6, 7.6).translate(0, 0, -4));
  k.box(seam, 8, 1.4, 0.6, 0, yp + 0.2, -2.6);
  // 靠背下的撑：柜顶上一块斜撑（侧面看是个楔子，这里用一块矮盒子垫着）
  k.box(cab, 6, 2.2, 4, 0, yp, -6.6);
  // 卷纸：平段上铺一条（4.4 宽），靠背上也铺一条
  k.box(paper, 4.4, 0.2, 11.4, 0, yp + 1.6, 3.3);
  put(paper, new THREE.BoxGeometry(4.4, 0.2, 7.2).translate(0, 0.9, -3.9));
  // 卷纸筒（床尾，床面上沿 x 躺着）+ 两只小支架
  k.cylX(rollM, 1.1, 5.4, 0, yp + 2.4, 9.4, 8);
  for (const x of [-3.2, 3.2]) k.box(steel, 1, 2.2, 1, x, yp + 1.6, 9.4);
  return k.done('clinic2-exam-bed');
}
