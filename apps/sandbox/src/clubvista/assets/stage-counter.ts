// 前台柜台的近景（专门的一幕"柜台"用，ART-STAGE）：从总监这一侧看过去（柜台里面）。世界里那张 L 形柜台（clubdesk 的 desk-counter：
// 浅石台面、俱乐部蓝的外板）的里侧——
//   台面：浅石面、外沿一道圆角（亮边）；
//   台面上（不动的）：右后角一台预约电脑（奶白方屏朝我们：屏上 5 × 3 的订场格、这个钟头一行黄边；底座、键盘、鼠标），
//     中间后面一只寄存牌的木座（两排黄铜钩、挂着一块块编了号的铜牌），左后角一盆小多肉 + 一只笔筒（几支笔）、右前一只服务铃；
//   台面下（柚木隔板三格两层）：左格一摞备用毛巾 + 一盒球（三罐黄盖）；中格一排文件夹（彩色书脊）+ 一只灰铁钱箱 + 一部电话；
//     右格一只小篮子（失物：一只袜子、一卷手胶）+ 一只急救箱（白盒红十字）；下层一卷收银纸、一摞纸杯、一只水壶。
// 原点 = 柜台里侧中间的地面，+z 朝镜头（总监这边），台面顶 y = TOP_Y。2.6 × 1.05 × 0.7 米（屏顶 1.45）。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { COL, digits, FACE, GLOW, type Ramp, ROUND, sk, TOP } from './stage-kit';

export const TOP_Y = 1.05;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = sk(ctx);
  const stone = k.m('clothWhite', [0xf0e8d8, 0xd0c8bc, 0x7e7890], { ...TOP, edge: 0.3 });
  const stoneF = k.m('clothWhite', [0xf8f0e4, 0xd8d0c4, 0x8a84a0], { ...FACE, lightUp: 0.9 });
  // 柜台里侧在棚影里（世界里朝镜头的竖面背光）：柚木落暗档的冷紫褐，格子里的东西照样彩色
  const teak = k.m('wood', [0xc08a60, 0x9a6a4a, 0x6a4a5e], {
    ...FACE,
    lightUp: 0,
    bands: [0.55, 1.5],
    noShadowReceive: false,
  });
  const teakDk = k.m('wood', [0x8a5a48, 0x6a4440, 0x3a2a44], {
    ...FACE,
    lightUp: 0,
    bands: [1.5, 2],
    noShadowReceive: false,
  });
  const club = k.m('counter', COL.club, FACE);
  const mat = (c: Ramp, o: object = FACE) => k.m('clothTeal', c, o);
  const W = 2.6;
  const z0 = -0.1;
  const z1 = 0.6;
  const D = z1 - z0;
  const zc = (z0 + z1) / 2;
  // 台面（外沿圆角 = 一根横圆柱的亮边）
  k.box(stone, W, 0.07, D, 0, TOP_Y - 0.07, zc);
  k.cylX(stoneF, 0.035, W, 0, TOP_Y - 0.035, z0, 10);
  k.box(stoneF, W, 0.07, 0.02, 0, TOP_Y - 0.07, z1);
  // 外板（客人那面，俱乐部蓝）露一条顶沿；柜体：深色背板、三格两层柚木隔板
  k.box(club, W, TOP_Y - 0.07, 0.04, 0, 0, z0 + 0.02);
  k.box(teakDk, W - 0.04, TOP_Y - 0.07, 0.02, 0, 0, z0 + 0.06);
  const shelfY = [0.08, 0.5, 0.9];
  for (const y of shelfY) k.box(teak, W - 0.04, 0.035, D - 0.1, 0, y, zc + 0.03);
  for (const x of [-1.28, -0.43, 0.43, 1.28]) k.box(teak, 0.05, TOP_Y - 0.07, D - 0.08, x, 0, zc + 0.03);
  k.box(teakDk, W, 0.08, 0.03, 0, 0, z1 - 0.02);
  // ── 台面下 ──
  const y1 = shelfY[1] + 0.035;
  const y0 = shelfY[0] + 0.035;
  const zf = zc + 0.05;
  // 左格：备用毛巾一摞（白 / 青相间）+ 一盒球（三罐，黄盖）
  for (let i = 0; i < 4; i++) {
    k.box(mat(i % 2 ? COL.teal : COL.white, ROUND), 0.34, 0.06, 0.3, -1.02, y1 + i * 0.062, zf);
    k.box(mat(i % 2 ? COL.white : COL.teal, FACE), 0.34, 0.012, 0.302, -1.02, y1 + i * 0.062 + 0.046, zf);
  }
  for (let i = 0; i < 3; i++) {
    const x = -0.72 + i * 0.09;
    k.cyl(mat(COL.white, ROUND), 0.04, 0.2, x, y1, zf + 0.05, 10);
    k.cyl(mat(COL.yellow, ROUND), 0.042, 0.025, x, y1 + 0.2, zf + 0.05, 10);
    k.cyl(mat(COL.red, ROUND), 0.041, 0.04, x, y1 + 0.08, zf + 0.05, 10);
  }
  // 中格：文件夹一排（彩色书脊、白标签）、钱箱、电话
  [COL.red, COL.blue, COL.yellow, COL.green, COL.navy].forEach((c, i) => {
    const x = -0.36 + i * 0.07;
    k.box(mat(c), 0.06, 0.32, 0.26, x, y1, zf);
    k.box(k.m('clothWhite', COL.paper, FACE), 0.035, 0.06, 0.004, x, y1 + 0.2, zf + 0.132);
  });
  const steel = k.m('metal', [0xb8c0d8, 0x8a92b4, 0x4a5080], { ...FACE, convex: 0.3 });
  k.box(steel, 0.28, 0.12, 0.2, 0.15, y1, zf);
  k.box(k.m('ironwork', COL.black, FACE), 0.1, 0.02, 0.02, 0.15, y1 + 0.12, zf + 0.03);
  k.box(k.m('ironwork', COL.black, FACE), 0.03, 0.03, 0.004, 0.15, y1 + 0.05, zf + 0.102);
  k.box(mat(COL.black), 0.16, 0.06, 0.18, 0.15, y1 + 0.12, zf);
  k.box(mat(COL.black, ROUND), 0.18, 0.04, 0.05, 0.15, y1 + 0.18, zf - 0.02);
  // 右格：失物小篮（一只袜子、一卷手胶）+ 急救箱
  const basket = k.m('wood', [0xe8c898, 0xc0a078, 0x6a5068], FACE);
  k.box(basket, 0.32, 0.14, 0.26, 0.68, y1, zf);
  for (let i = 0; i < 4; i++)
    k.box(k.m('wood', [0xc8a878, 0xa08060, 0x5a4058], FACE), 0.32, 0.01, 0.262, 0.68, y1 + 0.03 + i * 0.03, zf);
  k.box(mat(COL.pink, ROUND), 0.14, 0.05, 0.08, 0.62, y1 + 0.13, zf + 0.04);
  k.cyl(mat(COL.white, ROUND), 0.03, 0.1, 0.78, y1 + 0.13, zf, 8);
  k.box(mat(COL.white), 0.3, 0.2, 0.2, 1.05, y1, zf);
  k.box(mat(COL.red), 0.12, 0.04, 0.004, 1.05, y1 + 0.08, zf + 0.102);
  k.box(mat(COL.red), 0.04, 0.12, 0.004, 1.05, y1 + 0.04, zf + 0.102);
  // 下层：收银纸卷、一摞纸杯（倒扣）、水壶
  k.cylX(mat(COL.white, ROUND), 0.06, 0.12, -1.05, y0 + 0.06, zf, 10);
  for (let i = 0; i < 6; i++)
    k.cyl(mat(i === 5 ? COL.white : [0x5a7ad8, 0x3a52a8, 0x22285e], ROUND), 0.045, 0.03, -0.7, y0 + i * 0.03, zf, 10);
  k.cyl(k.m('clothTeal', COL.water, ROUND), 0.08, 0.26, 0.3, y0, zf, 12);
  k.cyl(mat(COL.blue, ROUND), 0.05, 0.04, 0.3, y0 + 0.26, zf, 10);
  // ── 台面上 ──
  const top = TOP_Y;
  // 右后角：预约电脑（奶白方屏、发光的订场格、底座、键盘、鼠标）
  const pc = new THREE.Group();
  {
    const q = sk(ctx);
    const shell = q.m('clothWhite', [0xf4ecdc, 0xd4ccc0, 0x84809c], { ...FACE, convex: 0.3 });
    q.box(shell, 0.08, 0.06, 0.08, 0, 0, -0.02);
    q.box(shell, 0.04, 0.1, 0.04, 0, 0.05, -0.04);
    q.box(shell, 0.46, 0.36, 0.06, 0, 0.13, -0.04);
    q.box(q.glow('glass', 0x1e3a4a), 0.4, 0.28, 0.005, 0, 0.17, -0.008);
    q.box(q.glow('glass', 0x2c6c8c), 0.4, 0.04, 0.006, 0, 0.41, -0.007);
    const on = [
      [1, 1, 0, 1, 1],
      [1, 0, 0, 0, 1],
      [0, 0, 1, 0, 0],
    ];
    for (const [r, row] of on.entries())
      for (const [c, v] of row.entries())
        q.box(
          q.glow('glass', v ? 0x8ce8a8 : 0xff7a68),
          0.055,
          0.05,
          0.006,
          -0.12 + c * 0.065,
          0.33 - r * 0.075,
          -0.006,
        );
    q.box(q.glow('glass', 0xffd860), 0.34, 0.006, 0.007, 0.01, 0.385, -0.005);
    q.box(q.glow('glass', 0xffd860), 0.34, 0.006, 0.007, 0.01, 0.325, -0.005);
    for (let i = 0; i < 3; i++) q.box(q.glow('glass', 0x8ab0c0), 0.04, 0.012, 0.006, -0.18, 0.345 - i * 0.075, -0.006);
    q.box(q.glow('glass', 0x6ad48a), 0.012, 0.012, 0.006, 0.19, 0.135, -0.006);
    // 键盘（一格格键）+ 鼠标
    q.box(shell, 0.4, 0.02, 0.14, -0.02, 0, 0.14);
    const key = q.m('clothWhite', [0xe8e0d4, 0xc0b8b0, 0x6a6890], TOP);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 11; c++) q.box(key, 0.026, 0.008, 0.022, -0.19 + c * 0.034, 0.02, 0.09 + r * 0.03);
    q.box(shell, 0.05, 0.02, 0.08, 0.26, 0, 0.16);
    pc.add(q.done('pc'));
  }
  pc.position.set(0.62, top, 0.0);
  pc.rotation.y = -0.2;
  // 中后：寄存牌的木座（两排铜钩，一块块编了号的铜牌）
  const board = new THREE.Group();
  {
    const q = sk(ctx);
    const wood = q.m('wood', [0xe8b880, 0xc08a60, 0x6a4a58], { ...FACE, convex: 0.2 });
    const brassF = q.m('brass', COL.brass, { ...FACE, convex: 0.3 });
    const ink = q.m('ironwork', [0x6e4a5a, 0x5a3a50, 0x3a2440], { ...FACE, edge: 0 });
    q.box(wood, 0.36, 0.03, 0.12, 0, 0, 0);
    q.box(wood, 0.36, 0.34, 0.03, 0, 0.03, -0.04);
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < 4; c++) {
        const x = -0.12 + c * 0.08;
        const y = 0.3 - r * 0.15;
        q.box(brassF, 0.008, 0.008, 0.03, x, y, -0.015);
        const n = r * 4 + c + 1;
        if (n === 7) continue;
        q.box(brassF, 0.05, 0.075, 0.008, x, y - 0.09, -0.012);
        q.glyph(ink, digits(String(n)), x - 0.0085, y - 0.075, -0.006, 0.0065);
      }
    board.add(q.done('claims'));
  }
  board.position.set(0.2, top, 0.0);
  // 左后：一盆小多肉 + 笔筒
  k.cyl(k.m('clothRed', [0xe08a6a, 0xb8645e, 0x6a3a58], ROUND), 0.06, 0.09, -1.12, top, 0.02, 10);
  for (const [x, z, s] of [
    [-1.12, 0.02, 1],
    [-1.09, 0.04, 0.7],
    [-1.15, 0.0, 0.8],
  ] as const)
    k.geo(k.m('clothTeal', COL.green, ROUND), new THREE.SphereGeometry(0.035 * s, 8, 6).translate(x, top + 0.11, z));
  k.cyl(k.m('ironwork', COL.navy, ROUND), 0.035, 0.1, -0.92, top, 0.0, 10);
  for (const [dx, c] of [
    [-0.012, COL.blue],
    [0.01, COL.red],
    [0.0, COL.yellow],
  ] as const)
    k.geo(
      mat(c, ROUND),
      new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6).rotateZ(dx * 10).translate(-0.92 + dx, top + 0.14, 0.0),
    );
  // 后面：服务铃（毛巾和水杯托盘之间）
  const bx = -0.5;
  const bz = 0.02;
  k.cyl(k.m('brass', COL.brass, { ...ROUND, convex: 0.5 }), 0.05, 0.012, bx, top, bz, 12);
  k.geo(
    k.m('brass', COL.brass, { ...ROUND, convex: 0.5 }),
    new THREE.SphereGeometry(0.045, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(bx, top + 0.012, bz),
  );
  k.cyl(k.m('ironwork', COL.black, ROUND), 0.01, 0.02, bx, top + 0.055, bz, 6);
  const root = k.done('stage-counter');
  root.add(pc, board);
  root.userData.top = TOP_Y;
  void GLOW;
  return root;
}
