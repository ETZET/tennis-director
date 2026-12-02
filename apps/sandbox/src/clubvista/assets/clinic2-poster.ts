// 门诊 · 墙上的挂图（MAP-3：屋子沿墙补东西，"这间屋干什么"靠墙上的图讲，不写字）：一块深色细框 + 奶白纸面，纸上一幅 7 × 8 格的像素图。
// 变体：0 人体（蓝色的小人、关节两颗红点，诊室）· 1 动作（绿色的小人弓步 + 箭头，体能室）· 2 球拍（橙框 + 弦，穿线间）·
//       3 洗手（两只手 + 蓝水滴，手术室 / 诊室水槽边）· 4 风景（山 + 太阳 + 草，家属厅 / 安静）· 5 拉伸（小人侧弯 + 弧线，理疗室）。
// 0.81 × 1.27 × 0.05 米（9 × 10 屏幕行 × 0.5 设计纹素）。原点 = 底边中心、背面贴墙（z = 0），挂多高由摆件的 y 给。三角形 ≈ 60–110。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels } from './clinic-kit';

const ART: string[][] = [
  ['..bbb..', '..bbb..', '.bbbbb.', 'b.brb.b', 'b.bbb.b', '..b.b..', '..r.r..', '..b.b..'],
  ['...g...', '..ggg.d', '.g.g.dd', '...g..d', '..g.g..', '.g...g.', 'g.....g', 'ddddddd'],
  ['.ooooo.', 'os.s.so', 'ossssso', 'os.s.so', '.ooooo.', '...o...', '...d...', '...d...'],
  ['.b...b.', '..b.b..', '...b...', 'kk...kk', 'kkk.kkk', '.kkkkk.', '..kkk..', '...k...'],
  ['.....yy', '.....yy', '...m...', '..mmm..', '.mmmmm.', 'mmmmmmm', 'ggggggg', 'ggggggg'],
  ['..g....', '..g.d..', '..gg..d', '..g.g.d', '..g..gd', '..g....', '.g.g...', 'g...g..'],
];

const COL: Record<string, [number, number, number]> = {
  b: [0x78a6dc, 0x5a86c0, 0x3a508a],
  r: [0xe0645c, 0xb84a54, 0x6a2c4c],
  g: [0x58b894, 0x40927e, 0x2a5e66],
  d: [0x5c5a82, 0x4a4870, 0x2e2c4c],
  o: [0xf09a5a, 0xc8724e, 0x6e4456],
  s: [0x9a98b4, 0x7e7c9c, 0x4c4a70],
  k: [0xf0bc98, 0xcc927e, 0x7a5a6e],
  y: [0xf6d070, 0xd0a45c, 0x7a6058],
  m: [0x9a94c4, 0x7c76a8, 0x4c4878],
};

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const frame = k.m('ironwork', [0x6e6890, 0x56507a, 0x34304e], { ...FACE, edge: 0.45 });
  const paper = k.m('clothWhite', [0xf8f2e2, 0xdcd4cc, 0x8c88a6], { ...FACE, edge: 0.15 });
  const v = ((ctx.variant % ART.length) + ART.length) % ART.length;
  // 框 9 宽 × 10 行，纸面 7 宽 × 8 行（四周各露 1 纹素 / 1 行的框）
  k.box(frame, 9, 10 * R, 0.5, 0, 0, 0.25);
  k.face(paper, 7, 8 * R, 0, R, 0.52);
  const art = ART[v];
  for (const ch of Object.keys(COL)) {
    const rows = art.map((row) => row.replace(new RegExp(`[^${ch}]`, 'g'), '.'));
    if (!rows.some((r) => r.includes(ch))) continue;
    const m = k.m('clothWhite', COL[ch], { ...FACE, edge: 0, convex: 0 });
    pixels(k, m, rows, -3.5, R, 0.56);
  }
  return k.done('clinic2-poster');
}
