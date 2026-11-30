// 失物招领箱的近景（专门的一幕"失物"用，ART-STAGE）：世界里那只（desk-lostbox：木条箱、深色包角、一块黄 "?" 牌）的近景版——
// 木条箱（三道横板、板缝里露深色、四角铁包角 + 一颗颗铆钉、两侧挖出的提手洞）、插在箱角的一块黄牌（一个大问号），
// 箱口乱塞着一只球鞋（白鞋身、珊瑚鞋底、鞋带）、一只水瓶、一副墨镜搭在箱沿、一只袜子垂出来、一卷手胶。
// （他要找的那几样摊在箱子前面的布上，一幕里摆。）原点 = 箱底中心，+z 朝镜头。0.78 × 1.0 × 0.52 米。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, FACE, ROUND, sk } from './stage-kit';

const Q = ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'];

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const slat = k.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], { ...FACE, convex: 0.2, noShadowReceive: false });
  const gap = k.m('wood', [0x8a5a48, 0x6a4440, 0x3a2638], FACE);
  const iron = k.m('ironwork', COL.black, { ...FACE, convex: 0.3 });
  const rivet = k.m('metal', COL.chrome, ROUND);
  const W = 0.78;
  const D = 0.52;
  const H = 0.46;
  k.box(gap, W - 0.03, H - 0.02, D - 0.03, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    const y = 0.01 + i * 0.15;
    k.box(slat, W, 0.13, 0.025, 0, y, D / 2 - 0.012);
    k.box(slat, W, 0.13, 0.025, 0, y, -D / 2 + 0.012);
    k.box(slat, 0.025, 0.13, D, -W / 2 + 0.012, y, 0);
    k.box(slat, 0.025, 0.13, D, W / 2 - 0.012, y, 0);
  }
  // 提手洞（两侧）
  for (const s of [-1, 1]) k.box(gap, 0.004, 0.04, 0.14, s * (W / 2 + 0.001), H - 0.12, 0);
  // 四角铁包角 + 铆钉
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.box(iron, 0.05, H, 0.05, sx * (W / 2 - 0.02), 0, sz * (D / 2 - 0.02));
      if (sz > 0)
        for (const y of [0.06, 0.22, 0.38]) k.disc(rivet, 0.008, 0.006, sx * (W / 2 - 0.02), y, D / 2 + 0.005, 6);
    }
  // 黄牌：一根木杆插在箱角，牌上一个大问号
  k.box(k.m('wood', COL.teak, ROUND), 0.025, 0.55, 0.025, W / 2 - 0.1, 0.25, -D / 2 + 0.08);
  k.box(k.m('flowerYellow', COL.yellow, { ...FACE, convex: 0.2 }), 0.22, 0.24, 0.02, W / 2 - 0.1, 0.72, -D / 2 + 0.1);
  k.glyph(
    k.m('ironwork', [0x3a3a66, 0x2e2e58, 0x1c1c3a], { ...FACE, edge: 0 }),
    Q,
    W / 2 - 0.1 - 0.075,
    0.75,
    -D / 2 + 0.115,
    0.03,
  );
  // 箱口塞着的东西
  const shoe = k.m('clothWhite', COL.white, { ...ROUND, convex: 0.4 });
  k.geo(
    shoe,
    new THREE.BoxGeometry(0.3, 0.1, 0.11)
      .rotateZ(0.35)
      .rotateY(0.3)
      .translate(-0.16, H + 0.02, -0.02),
  );
  k.geo(
    k.m('clothRed', COL.coral, ROUND),
    new THREE.BoxGeometry(0.3, 0.03, 0.115)
      .rotateZ(0.35)
      .rotateY(0.3)
      .translate(-0.17, H - 0.03, -0.03),
  );
  for (let i = 0; i < 3; i++)
    k.geo(
      k.m('clothTeal', COL.navy, ROUND),
      new THREE.BoxGeometry(0.008, 0.008, 0.07).rotateY(0.3).translate(-0.22 + i * 0.03, H + 0.09 + i * 0.01, 0.0),
    );
  k.geo(
    k.m('clothTeal', COL.water, ROUND),
    new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10).rotateZ(-0.6).translate(0.14, H + 0.03, 0.04),
  );
  k.geo(
    k.m('clothBlue', COL.blue, ROUND),
    new THREE.CylinderGeometry(0.025, 0.025, 0.03, 8).rotateZ(-0.6).translate(0.23, H + 0.1, 0.04),
  );
  // 墨镜搭在前沿（两片深色镜片 + 一道梁）
  const lens = k.m('ironwork', [0x4a4a7a, 0x34345e, 0x1e1e3e], { ...ROUND, convex: 0.6 });
  for (const x of [-0.06, 0.06]) k.disc(lens, 0.035, 0.012, 0.05 + x, H + 0.01, D / 2 + 0.01, 10);
  k.box(k.m('ironwork', COL.black, ROUND), 0.05, 0.008, 0.008, 0.05, H + 0.02, D / 2 + 0.01);
  // 一只袜子从前沿垂出来、一卷手胶
  k.box(k.m('clothWhite', COL.pink, ROUND), 0.06, 0.16, 0.02, -0.26, H - 0.14, D / 2 + 0.012);
  k.box(k.m('clothWhite', COL.white, ROUND), 0.06, 0.03, 0.022, -0.26, H - 0.14, D / 2 + 0.013);
  k.cyl(k.m('clothTeal', COL.purple, ROUND), 0.03, 0.06, 0.28, H - 0.04, -0.12, 10);
  return k.done('stage-lostbox');
}
