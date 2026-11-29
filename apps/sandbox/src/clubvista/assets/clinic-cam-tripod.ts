// 门诊 · 录像分析室的三脚架摄像机（CLINIC-SPACE，"X 光机"的翻版：以后点它进摄像机特写——取景框、对焦、录）：
// 三条深色的脚（两条朝前张开、一条朝后），中柱，云台上一台深靛的摄像机：镜头（圆筒 + 一圈亮的镜片）朝 +z，
// 机身左侧翻出一块亮青的小屏，顶上一盏红的录制灯（userData.setRec(on)：录的时候亮）。摆的时候转过去对着发球区。
// 0.6 × 1.5 × 0.7 米（7 × 16.5 × 8 设计纹素；镜头中心高 1.32）。三角形 ≈ 230。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, GLOW, kit, ROUND } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const T = k.T;
  const leg = k.m('ironwork', [0x6a6a90, 0x4a4a70, 0x2a2a48], ROUND);
  const body = k.m('ironwork', [0x5a5a8a, 0x3c3c66, 0x22223e], { ...FACE, edge: 0.5 });
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const lens = k.m('glass', [0x9ad8ff, 0x5a9ae0, 0x2c4c90], { ...FACE, lightUp: 0.9 });
  const scr = k.glow('clothTeal', 0x7ce4dc);
  const H = 12; // 云台高（纹素）
  // 三条脚：从云台下的中柱底（y 9）斜到地上
  const legTo = (fx: number, fz: number) => {
    const top = new THREE.Vector3(0, 9, 0);
    const bot = new THREE.Vector3(fx, 0, fz);
    const len = top.distanceTo(bot);
    // 脚沿 z 建（BufferGeometry.lookAt 让 +z 对着方向），再挪到脚底
    k.geo(
      leg,
      new THREE.BoxGeometry(0.8, 0.8, len)
        .translate(0, 0, len / 2)
        .lookAt(top.clone().sub(bot))
        .translate(bot.x, bot.y, bot.z),
    );
  };
  legTo(-3.2, 2.4);
  legTo(3.2, 2.4);
  legTo(0, -3.6);
  // 中柱、云台
  k.cyl(steel, 0.45, H - 8, 0, 8, 0, 6);
  k.box(leg, 2, 0.8, 2, 0, H, 0);
  // 机身 3.6 × 3 × 6（镜头朝 +z），镜头筒、镜片、翻出来的小屏、把手
  k.box(body, 3.6, 3, 6, 0, H + 0.8, -0.4);
  k.box(body, 1, 0.8, 4, 0, H + 3.8, -0.6);
  const root = k.done('clinic-cam-tripod');
  // 镜头：横着朝 +z 的筒（单独建：kit 的 cyl 是竖的）
  const tube = new THREE.CylinderGeometry(1.3 * T, 1.3 * T, 2.6 * T, 10).rotateX(Math.PI / 2);
  tube.translate(0, (H + 2.3) * T, 3.9 * T);
  root.add(new THREE.Mesh(tube, body));
  const glassG = new THREE.CircleGeometry(1.0 * T, 10).translate(0, (H + 2.3) * T, 5.22 * T);
  root.add(new THREE.Mesh(glassG, lens));
  const screen = new THREE.PlaneGeometry(2.4 * T, 1.6 * Math.SQRT2 * T)
    .rotateY(-Math.PI / 2 + 0.5)
    .translate(-2.6 * T, (H + 2.2) * T, 0.6 * T);
  root.add(new THREE.Mesh(screen, scr));
  const rec = new THREE.Mesh(
    new THREE.BoxGeometry(0.8 * T, 0.6 * T, 0.8 * T).translate(1.2 * T, (H + 4.0) * T, 1.6 * T),
    ctx.mat('clothRed', { ...GLOW, ramp: [0xff4a3a, 0xff4a3a, 0xff4a3a] }),
  );
  root.add(rec);
  root.userData.setRec = (on: boolean) => {
    rec.visible = on;
  };
  ctx.mats.prepare(root);
  return root;
}
