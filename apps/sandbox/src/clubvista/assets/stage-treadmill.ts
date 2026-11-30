// 跑步机的近景（专门的一幕"体能"用，ART-STAGE）：世界里那台（clubhouse 的 gym-treadmill：淡紫的机身、俱乐部蓝的电机罩和控制台、
// 深色跑带一道道横棱）的近景版——
//   跑带：深色橡胶、一道道横棱（userData.run(米) 让棱往后走 = 带子在转），两边银色踏边、前后滚筒盖；
//   电机罩（前头，俱乐部蓝，一排散热缝）、两根立柱、两根扶手（握的地方一段银色心率片）；
//   控制台朝跑的人斜着：深色外壳、一块青色的段码屏（速度 / 时间两组数）、两排小按钮（彩色）、上下两个箭头键、
//   一颗大红的急停钮、插着的红色安全钥匙 + 卷线夹、侧边杯架里一瓶水；扶手上搭一条毛巾。
// 本地：跑的方向 +z（控制台在 +z 一头），原点 = 脚印中心的地面。0.85 × 1.4 × 1.9 米。跑带顶 userData.beltY = 0.28。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, digits, FACE, type Ramp, ROUND, sk, TOP } from './stage-kit';

const BELT = 0.28;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const deck: Ramp = [0xb0a8d8, 0x8a80bc, 0x4c4480];
  const frame = k.m('metal', deck, { ...FACE, convex: 0.3, noShadowReceive: false });
  const blue = k.m('counter', COL.club, { ...FACE, convex: 0.35 });
  const blueTop = k.m('counter', COL.club, { ...TOP, convex: 0.3 });
  const chrome = k.m('metal', COL.chrome, { ...ROUND, convex: 0.5 });
  const rubber = k.m('ironwork', [0x4a4e7a, 0x383c66, 0x22254a], { ...TOP, edge: 0.1 });
  const shell = k.m('ironwork', COL.black, { ...FACE, convex: 0.3 });
  const L = 1.9;
  const Wd = 0.8;
  // 机身（两条长边框 + 后滚筒盖），跑带面
  for (const s of [-1, 1]) {
    k.box(frame, 0.08, 0.22, L - 0.3, s * (Wd / 2 - 0.04), 0.03, -0.15);
    k.box(chrome, 0.07, 0.02, L - 0.35, s * (Wd / 2 - 0.05), 0.25, -0.15);
  }
  k.box(frame, Wd, 0.2, 0.12, 0, 0.03, -L / 2 + 0.06);
  k.box(rubber, Wd - 0.16, 0.02, L - 0.4, 0, BELT - 0.02, -0.15);
  for (const [x, z] of [
    [-0.35, -0.9],
    [0.35, -0.9],
    [-0.35, 0.6],
    [0.35, 0.6],
  ] as const)
    k.box(shell, 0.08, 0.04, 0.1, x, 0, z);
  // 电机罩（前头）+ 散热缝
  k.box(blue, Wd, 0.26, 0.36, 0, 0.03, L / 2 - 0.28);
  k.box(blueTop, Wd - 0.04, 0.03, 0.34, 0, 0.29, L / 2 - 0.28);
  for (let i = 0; i < 6; i++) k.box(shell, 0.28, 0.012, 0.01, 0.12, 0.09 + i * 0.025, L / 2 - 0.1 + 0.002);
  // 立柱（往前斜一点）+ 扶手
  for (const s of [-1, 1]) {
    k.geo(
      frame,
      new THREE.BoxGeometry(0.07, 1.05, 0.07).rotateX(-0.12).translate(s * (Wd / 2 - 0.02), 0.8, L / 2 - 0.32),
    );
    k.box(frame, 0.05, 0.05, 0.5, s * (Wd / 2 - 0.02), 0.98, L / 2 - 0.62);
    k.box(chrome, 0.056, 0.056, 0.14, s * (Wd / 2 - 0.02), 0.977, L / 2 - 0.62);
  }
  // 控制台：深色外壳，斜着朝跑的人（−z）
  const con = new THREE.Group();
  {
    const q = sk(ctx);
    const sh = q.m('ironwork', COL.black, { ...FACE, convex: 0.3 });
    q.box(q.m('counter', COL.club, { ...FACE, convex: 0.35 }), 0.86, 0.36, 0.1, 0, -0.18, 0);
    q.box(sh, 0.8, 0.3, 0.02, 0, -0.15, 0.05);
    // 段码屏（青）：两组数（速度、时间）
    q.box(q.glow('glass', 0x2a5a5a), 0.42, 0.12, 0.01, 0, -0.02, 0.06);
    const seg = q.glow('glass', 0x8cf0c8);
    q.glyph(seg, digits('8.5'), -0.18, 0.0, 0.066, 0.009);
    q.glyph(seg, digits('12'), 0.05, 0.0, 0.066, 0.009);
    q.box(q.glow('glass', 0xff6a5a), 0.02, 0.02, 0.005, 0.16, 0.05, 0.066);
    // 两排小按钮 + 上下箭头键
    const btn = [COL.yellow, COL.green, COL.blue, COL.white, COL.purple, COL.orange];
    btn.forEach((c, i) => {
      q.box(
        q.m('clothTeal', c, ROUND),
        0.04,
        0.025,
        0.02,
        -0.25 + (i % 3) * 0.06,
        -0.11 - Math.floor(i / 3) * 0.045,
        0.06,
      );
    });
    for (const s of [-1, 1]) {
      q.box(q.m('clothWhite', COL.white, ROUND), 0.05, 0.035, 0.025, 0.2 + 0.07 * (s > 0 ? 1 : 0), -0.12, 0.06);
      q.geo(
        q.m('ironwork', COL.ink, { ...FACE, edge: 0 }),
        new THREE.ConeGeometry(0.012, 0.016, 3)
          .rotateZ(s > 0 ? 0 : Math.PI)
          .translate(0.2 + 0.07 * (s > 0 ? 1 : 0), -0.1, 0.075),
      );
    }
    // 大红急停钮 + 安全钥匙（红夹子、卷线）
    q.cyl(q.m('clothRed', COL.red, ROUND), 0.035, 0.03, 0.33, -0.12, 0.06, 12);
    q.box(q.m('clothRed', COL.red, ROUND), 0.05, 0.03, 0.03, -0.33, -0.12, 0.06);
    for (let i = 0; i < 4; i++)
      q.cylX(q.m('clothRed', COL.coral, ROUND), 0.012, 0.012, -0.33, -0.17 - i * 0.02, 0.08, 6);
    con.add(q.done('console'));
  }
  con.position.set(0, 1.3, L / 2 - 0.42);
  con.rotation.x = 0.7;
  con.rotation.y = Math.PI;
  // 杯架里一瓶水（右边）、扶手上一条毛巾（左边）
  k.box(shell, 0.12, 0.05, 0.12, Wd / 2 + 0.06, 1.0, L / 2 - 0.42);
  k.cyl(k.m('clothTeal', COL.water, ROUND), 0.035, 0.18, Wd / 2 + 0.06, 1.02, L / 2 - 0.42, 10);
  k.cyl(k.m('clothBlue', COL.blue, ROUND), 0.025, 0.03, Wd / 2 + 0.06, 1.2, L / 2 - 0.42, 8);
  const towel = k.m('clothWhite', COL.white, ROUND);
  k.box(towel, 0.07, 0.03, 0.3, -Wd / 2 + 0.0, 1.0, L / 2 - 0.66);
  k.box(towel, 0.03, 0.22, 0.3, -Wd / 2 - 0.035, 0.8, L / 2 - 0.66);
  k.box(k.m('clothTeal', COL.teal, ROUND), 0.032, 0.03, 0.3, -Wd / 2 - 0.035, 0.82, L / 2 - 0.66);
  const root = k.done('stage-treadmill');
  root.add(con);
  // 跑带上的横棱：一组，run(米) 往后挪，满一格回去
  const ribs = new THREE.Group();
  {
    const q = sk(ctx);
    const rib = q.m('ironwork', [0x6070a8, 0x4c5a92, 0x2c3462], { ...TOP, edge: 0 });
    for (let i = 0; i < 18; i++) q.box(rib, Wd - 0.18, 0.004, 0.025, 0, 0, -L / 2 + 0.25 + i * 0.08);
    ribs.add(q.done('ribs'));
  }
  ribs.position.y = BELT;
  root.add(ribs);
  let off = 0;
  root.userData.beltY = BELT;
  root.userData.run = (m: number) => {
    off = (off + m) % 0.08;
    ribs.position.z = -off;
  };
  return root;
}
