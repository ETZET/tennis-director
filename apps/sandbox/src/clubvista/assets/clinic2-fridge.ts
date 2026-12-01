// 门诊 · 小厨房的小冰箱（冰镇柠檬水住这里）：奶白偏薄荷的机身，两扇门（上小下大，门往前凸一点，深度描边出门缝），
// 东边一竖条门把（上门把在下沿、下门把在上沿，挨着门缝）；下门上贴一张淡黄小纸片 + 一张白纸片（几道浅蓝的格，不写字），
// 白纸片用一颗珊瑚红的小磁铁按着（这件唯一的鲜艳点）；脚下一条深色的踢脚 + 两道散热缝。
// 0.72 × 1.7 × 0.72 米（8 × 18.9 × 8 设计纹素：机身 0.65 深，门和门把往前凸）。原点 = 底面中心，背贴墙（−z），门朝镜头（+z）。
// 变体：无。钩子：无。三角形 102。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  // 机身：奶白偏薄荷（门面中间档 L ≈ 176，比奶白地面暗一档；暗档冷靛）
  const body = k.m('clothWhite', [0xcfe4d6, 0xa2c2b4, 0x52668a], { ...FACE, edge: 0.45 });
  const door = k.m('clothWhite', [0xd8ece0, 0xaccabe, 0x586c8e], { ...FACE, edge: 0.5 });
  const lid = k.m('clothWhite', [0xc4d8cc, 0xa6bcb6, 0x5a6c8c], TOP); // 顶面压暗一点（L ≈ 208），不和奶白地面糊成一片
  const dark = k.m('ironwork', [0x4e5a72, 0x3a4462, 0x22283e], FACE);
  const steel = k.m('metal', [0xd4d8e6, 0xa4aac2, 0x50548a], { ...ROUND, edge: 0.45 });
  // 纸片常亮（亮档），不然落中间档发土
  const PAPER = { ...FACE, lightUp: 1, bands: [-2, -1.5] as [number, number], edge: 0.2 };
  const note = k.m('flowerYellow', [0xf8e890, 0xe0cc78, 0x8a8292], PAPER);
  const paper = k.m('clothWhite', [0xfaf8f2, 0xe2e0e8, 0x8a88a8], PAPER);
  const ink = k.m('clothBlue', [0x9ab8e0, 0x7a98c8, 0x485a90], { ...FACE, edge: 0 });
  const magnet = k.m('clothRed', [0xff7060, 0xe24c48, 0x8a2c48], ROUND);

  const W = 8;
  const D = 7.2;
  const H = 18.9;
  // 踢脚（往里收）+ 机身 + 顶
  k.box(dark, W - 0.6, 1, D - 1, 0, 0, -0.5);
  k.box(body, W, H - 1, D - 0.4, 0, 1, -0.2);
  k.flat(lid, W, D - 0.4, 0, H + 0.01, -0.2);
  // 散热缝（踢脚正面两道横缝，浅一点）
  const fz = D / 2 - 0.2;
  for (let i = 0; i < 2; i++) k.face(body, W - 2, 0.3 * R, 0, 0.25 + i * 0.5 * R, fz - 0.45);
  // 两扇门：往前凸 0.4（下门 y 1.6 … 11.6，上门 12.2 … 18.3），中间一道深色门缝
  const dz = fz + 0.2;
  k.box(door, W - 0.4, 10, 0.4, 0, 1.6, dz);
  k.box(door, W - 0.4, 6.1, 0.4, 0, 12.2, dz);
  k.face(dark, W - 0.4, 0.5 * R, 0, 11.6 + (0.6 - 0.5 * R) / 2, dz + 0.01);
  // 门把：东边一竖条（上门在下沿、下门在上沿，挨着门缝）
  const hx = W / 2 - 1.1;
  const hz = dz + 0.5;
  k.box(steel, 0.7, 3, 0.6, hx, 12.8, hz);
  k.box(steel, 0.7, 4.6, 0.6, hx, 6.4, hz);
  // 下门上的纸片：淡黄便签（歪一点贴）+ 一张白纸（三道浅蓝格）+ 珊瑚红小磁铁
  const pz = dz + 0.42;
  k.face(note, 2, 2 * R, -2.1, 7.4, pz);
  k.face(paper, 2.6, 3.4 * R, 0.4, 5.2, pz);
  for (let i = 0; i < 3; i++) k.face(ink, 1.6, 0.4 * R, 0.2, 5.8 + i * 0.9 * R, pz + 0.01);
  k.box(magnet, 0.9, 0.9, 0.5, 0.4, 5.2 + 3.4 * R - 0.5, pz);
  return k.done('clinic2-fridge');
}
