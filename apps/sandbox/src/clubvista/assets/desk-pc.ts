// 前台一班（DESK-VISTA）· 预约电脑：柜台南段台面上一台老式方屏显示器（奶白外壳、粗边框、后面一个鼓包），屏朝南（镜头），
// 屏上是订场表：五列（1–4 号场 + 儿童场）× 三行（这个钟头和后两个），有人订的格子珊瑚红、空的薄荷绿，最上一条深青的标题栏；
// 前面一块浅灰键盘。屏是发光材质（永远亮档）。
// 0.5 × 0.46 × 0.42 米（5.6 × 3.6 行 × 4.6 设计纹素）。userData.setGrid(rows: boolean[][])：每一格有没有人（true = 红），
// 最多 3 行 × 5 列；setAlert(on)：右上角一颗黄灯（有人在柜台前等着订场时亮——演出不用它，留给以后）。三角形 ≈ 220。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, GLOW, kit, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const T = k.T;
  const R = k.R;
  const shell = k.m('clothWhite', [0xf0e8d8, 0xd4ccc0, 0x8a849e], FACE);
  const back = k.m('clothWhite', [0xd8d0c4, 0xb8b0a8, 0x74708e], FACE);
  const keys = k.m('ironwork', [0xb8b8cc, 0x9a9ab4, 0x5c5c80], TOP);
  const keyCap = k.m('ironwork', [0xe0e0ec, 0xc4c4d8, 0x7a7a9a], TOP);
  const bar = k.glow('clothTeal', 0x2c6c8c);
  const bg = k.glow('clothTeal', 0x1e3a4a);
  // 底座 + 脖子
  k.box(shell, 2.4, 0.4, 2, 0, 0, -0.6);
  k.box(shell, 0.9, 0.9, 0.8, 0, 0.4, -0.8);
  // 屏壳：前框 5.6 × 3.6 行，后面一个鼓包
  const y0 = 1.2;
  const H = 3.6 * R;
  k.box(shell, 5.6, H, 1.0, 0, y0, -0.6);
  k.box(back, 4.2, H - 1, 1.8, 0, y0 + 0.5, -1.9);
  // 屏底（深）+ 标题栏
  k.face(bg, 4.6, H - 1.0, 0, y0 + 0.5, -0.09);
  k.face(bar, 4.6, 0.55 * R, 0, y0 + H - 0.5 - 0.55 * R, -0.08);
  // 键盘
  k.box(keys, 4.8, 0.35, 1.8, 0, 0, 1.6);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 2; j++) k.box(keyCap, 0.8, 0.2, 0.5, -1.65 + i * 1.1, 0.35, 1.2 + j * 0.8);
  const root = k.done('desk-pc');
  // 订场表的格子：5 列 × 3 行，各自一个网格（换颜色用两种材质）
  const free = ctx.mat('clothTeal', { ...GLOW, ramp: [0x8ce8a8, 0x8ce8a8, 0x8ce8a8] });
  const busy = ctx.mat('clothRed', { ...GLOW, ramp: [0xff7a68, 0xff7a68, 0xff7a68] });
  const cells: THREE.Mesh[][] = [];
  const cw = 0.72;
  const ch = 0.62 * R;
  for (let r = 0; r < 3; r++) {
    const row: THREE.Mesh[] = [];
    for (let c = 0; c < 5; c++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(cw * T, ch * T), free);
      m.position.set((-1.8 + c * 0.9) * T, (y0 + H - 1.25 - 0.55 * R - r * (ch + 0.25) - ch / 2) * T, -0.07 * T);
      root.add(m);
      row.push(m);
    }
    cells.push(row);
  }
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.5 * T, 0.5 * T, 0.3 * T),
    ctx.mat('flowerYellow', { ...GLOW, ramp: [0xffe060, 0xffe060, 0xffe060] }),
  );
  lamp.position.set(2.3 * T, (y0 + H - 0.5) * T, -0.05 * T);
  lamp.visible = false;
  root.add(lamp);
  const set = (rows: boolean[][]) => {
    for (const [r, row] of cells.entries()) for (const [c, m] of row.entries()) m.material = rows[r]?.[c] ? busy : free;
  };
  // 默认：随手几格有人
  set([
    [true, false, true, false, false],
    [false, true, true, false, true],
    [true, true, false, false, false],
  ]);
  root.userData.setGrid = set;
  root.userData.setAlert = (on: boolean) => {
    lamp.visible = on;
  };
  return root;
}
