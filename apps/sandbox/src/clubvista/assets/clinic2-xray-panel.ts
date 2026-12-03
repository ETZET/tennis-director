// 门诊 · 影像室（X 光）的控制台（第 5 节：拧电压、摇杆对准、按红钮照）：一张小操作台，台下一只机箱（正面一道门缝、三条散热缝），
// 台面后半截一块往后仰 45° 的屏（正对镜头，像素格 1:1 不变形）：深蓝黑底上一张片子——淡蓝的软组织里一根奶白的骨头，大而简单；
// 台面前沿三样手要碰的东西：左边一个大旋钮（电压，暗色刻度圈上一只浅金属圆钮 + 一道暗指针）、中间一根摇杆（小柱 + 黑圆头）、右边一个大红按钮（这件唯一的鲜艳色）。
// 1.1 × 1.32 × 0.66 米（12 × 14.6 × 7.3 设计纹素；台面高 0.85 米）。
// 变体：v0 片子亮着（默认）；v1 空屏（画廊里看用，等于 build 完调 setFilm(false)）。三角形 392（片子）/ 332（空屏）。
// 钩子：userData.setFilm(on)：屏上的骨头片子显示 / 换成空的深蓝屏（默认显示）。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

/** 片子（上 → 下）：'o' 软组织（淡蓝），'#' 骨头（奶白）；斜屏上一格 = 0.5 × 0.5 纹素 */
const FILM = [
  '................',
  '..oooo.....ooo..',
  '.o##ooooooo###o.',
  'o####oooooo####o',
  'o##############o',
  'o##############o',
  'o####oooooo####o',
  '.o##ooooooo###o.',
  '..oooo.....ooo..',
];

const S = Math.SQRT1_2;

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const body = k.m('clothWhite', [0xccc6cc, 0xa29ca8, 0x5c5a82], { ...FACE, edge: 0.45 });
  const top = k.m('metal', [0xb4b8cc, 0x8a8ea6, 0x464a72], TOP);
  const dark = k.m('ironwork', [0x4a4a6c, 0x34345a, 0x20203a], FACE);
  const bezel = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], { ...FACE, edge: 0.5 });
  const knob = k.m('metal', [0xc4c8d8, 0x9a9eb4, 0x4e5280], ROUND);
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const red = k.m('clothRed', [0xff5a4a, 0xe8383c, 0x8a2440], ROUND);

  // ── 机箱 + 踢脚 + 台面
  k.box(dark, 10.6, 0.6, 5.6, 0, 0, 0);
  k.box(body, 11.2, 8, 6.2, 0, 0.6, -0.2);
  k.face(dark, 0.5, 6.4, -1.6, 1.4, 2.92); // 门缝
  for (let i = 0; i < 3; i++) k.face(dark, 3, 0.5 * k.R, 3, 5.6 - i * 1.2 * k.R, 2.92); // 散热缝
  k.box(top, 12, 0.8, 6.8, 0, 8.6, 0);
  const y = 9.4;

  // ── 斜屏：底边在 (y0, z0)，沿斜面往上（往后）；u 横、v 沿斜面，lift 沿法线
  const y0 = y + 1.4;
  const z0 = 0.6;
  const slope = (g: THREE.BufferGeometry, u: number, v: number, lift: number) =>
    g.rotateX(-Math.PI / 4).translate(u, y0 + (v + lift) * S, z0 + (lift - v) * S);
  // 支撑：屏后面一块楔形的壳（屏底下藏着），台面上一道底槽
  k.box(bezel, 9, 1.4, 4.2, 0, y, -1.5);
  k.box(bezel, 9, 2.6, 2.6, 0, y, -2.3);
  k.box(bezel, 9, 4, 1.2, 0, y, -3);
  k.geo(bezel, slope(new THREE.BoxGeometry(9.6, 5.6, 0.8), 0, 2.8, -0.4));
  k.geo(k.glow('clothBlue', 0x1c2850), slope(new THREE.PlaneGeometry(8.6, 4.8), 0, 2.8, 0.02));
  // 片子：按行合并成一条条（三角形少），奶白骨头 + 淡蓝软组织
  const fk = kit(ctx);
  const mats: Record<string, THREE.Material> = {
    '#': fk.glow('clothWhite', 0xf2ecdc),
    o: fk.glow('clothBlue', 0x4a6aa8),
  };
  const c = 0.5;
  const n = FILM.length;
  const u0 = -(FILM[0].length * c) / 2;
  const v0 = 2.8 - (n * c) / 2;
  FILM.forEach((row, j) => {
    let i = 0;
    while (i < row.length) {
      const ch = row[i];
      let e = i;
      while (e < row.length && row[e] === ch) e++;
      const m = mats[ch];
      if (m)
        fk.geo(m, slope(new THREE.PlaneGeometry((e - i) * c, c), u0 + ((i + e) / 2) * c, v0 + (n - j - 0.5) * c, 0.05));
      i = e;
    }
  });

  // ── 台面前沿：旋钮（电压）、摇杆、红按钮
  const fz = 2.2;
  k.cyl(dark, 1.5, 0.4, -3.8, y, fz, 10); // 刻度圈
  k.cyl(knob, 1.15, 1, -3.8, y + 0.4, fz, 10);
  k.flat(dark, 0.5, 1.1, -3.8, y + 1.42, fz - 0.5); // 指针
  k.cyl(dark, 1, 0.4, 0, y, fz, 8);
  k.cyl(steel, 0.3, 1.4, 0, y + 0.4, fz, 6);
  k.geo(dark, new THREE.IcosahedronGeometry(0.85, 0).translate(0, y + 2.3, fz));
  k.cyl(dark, 1.35, 0.4, 3.8, y, fz, 10);
  k.cyl(red, 1.1, 1, 3.8, y + 0.4, fz, 10);

  const root = k.done('clinic2-xray-panel');
  const film = fk.done('xray-film');
  root.add(film);
  root.userData.setFilm = (on: boolean) => {
    film.visible = on;
  };
  if (ctx.variant === 1) root.userData.setFilm(false);
  return root;
}
