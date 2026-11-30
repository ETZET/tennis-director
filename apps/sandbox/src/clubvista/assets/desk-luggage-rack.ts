// 前台一班（DESK-VISTA）· 行李寄存架：凉棚西南角一个深色铁架子（两列 × 三层，最下一层高、放大箱子），柚木隔板，每格前沿一块黄铜小号牌；
// 一早就有两件（左下一只深蓝硬壳箱、右上一只绿色旅行包：昨天寄的）。今天收进来的一件件补进空格（右下 → 左中 → 右中 → 左上）。
// 正面朝 +z。1.5 × 1.78 × 0.47 米（16.6 × 14 行 × 5.2 设计纹素）。
// userData.setStored(n)：今天放进来几件（0…4）；slots：每一格的中心（本地，米）给一幕里摆箱子。三角形 ≈ 520。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND } from './clinic-kit';

type Ramp = [number, number, number];
const BAG_COLORS: Ramp[] = [
  [0x5a6a9a, 0x3e4a7a, 0x22284e],
  [0x7ac890, 0x4e9a6c, 0x2a5a52],
  [0xe8a070, 0xc07050, 0x643c50],
  [0xb08ad8, 0x8460b0, 0x463468],
  [0xd8c8a8, 0xb0a088, 0x6a6280],
  [0x70b8c8, 0x4a8aa0, 0x284a68],
];

/** 一件行李：big = 立着的硬壳箱（拉杆（handle = false 收起）、四个小轮）；不然 = 一只软旅行包（两根提手）。本地原点 = 底面中心 */
export function bagMesh(ctx: AssetCtx, big: boolean, color = 0, handle = true): THREE.Group {
  const k = kit(ctx);
  const R = k.R;
  const c = BAG_COLORS[color % BAG_COLORS.length];
  const body = k.m('clothBlue', c, FACE);
  const seam = k.m('clothBlue', [c[1], c[2], c[2]], { ...FACE, edge: 0 });
  const iron = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], ROUND);
  if (big) {
    k.box(body, 4.4, 4.6 * R, 2.6, 0, 0.5, 0);
    k.face(seam, 0.3, 4.6 * R - 0.4, 0, 0.7, 1.31);
    k.box(iron, 1.6, 0.4, 0.5, 0, 0.5 + 4.6 * R, 0);
    for (const sx of [-1.6, 1.6]) for (const sz of [-0.9, 0.9]) k.box(iron, 0.6, 0.5, 0.6, sx, 0, sz);
    if (handle) {
      for (const sx of [-1.2, 1.2]) k.box(iron, 0.3, 1.6 * R, 0.3, sx, 0.5 + 4.6 * R, -1.1);
      k.box(iron, 2.7, 0.3, 0.3, 0, 0.5 + 6.2 * R, -1.1);
    }
  } else {
    k.cylX(body, 1.5, 5, 0, 1.5, 0, 8);
    k.face(seam, 4.4, 0.3, 0, 2.6, 1.5);
    for (const sx of [-1, 1]) k.box(iron, 0.3, 1.2, 0.3, sx, 2.9, 0);
    k.box(iron, 2.3, 0.3, 0.3, 0, 4.0, 0);
  }
  const g = k.done(big ? 'bag-big' : 'bag-small');
  g.name = big ? 'bag-big' : 'bag-small';
  return g;
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const T = k.T;
  const iron = k.m('ironwork', [0x58587a, 0x3e3e5e, 0x24243e], FACE);
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], FACE);
  const back = k.m('ironwork', [0x48486a, 0x34345a, 0x1e1e38], { ...FACE, edge: 0 });
  const brass = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], FACE);
  const W = 16.6;
  const D = 5.2;
  // 层的底面（行）：0.6、6.4（下层高 5.8 行）、10；顶 13.6
  const rows = [0.6, 6.4, 10.0, 13.6].map((r) => r * R);
  // 四根立柱 + 中间一根 + 背板
  for (const x of [-W / 2 + 0.4, 0, W / 2 - 0.4])
    for (const z of [-D / 2 + 0.4, D / 2 - 0.4]) k.box(iron, 0.8, rows[3] + 0.6, 0.8, x, 0, z);
  // 顶上一圈铁框（不封板）
  k.box(iron, W, 0.5, 0.5, 0, rows[3], D / 2 - 0.4);
  k.box(iron, W, 0.5, 0.5, 0, rows[3], -D / 2 + 0.4);
  k.box(back, W - 0.8, rows[3] - 0.6, 0.3, 0, 0.6, -D / 2 + 0.3);
  // 隔板三层（顶上不封板：45° 往下看，最上一格放的东西看得见）
  for (const y of rows.slice(0, 3)) {
    k.box(teak, W, 0.5, D, 0, y - 0.5, 0);
    k.box(iron, W, 0.4, 0.5, 0, y - 0.5, D / 2 - 0.2);
  }
  // 每格的黄铜号牌（前沿正中）
  const slots: [number, number, number][] = [];
  for (let r = 0; r < 3; r++)
    for (const sx of [-1, 1]) {
      const x = sx * (W / 4);
      k.box(brass, 1.4, 0.5 * R, 0.3, x, rows[r] + 0.1, D / 2 + 0.05);
      slots.push([x * T, rows[r] * T, 0.2 * T]);
    }
  const root = k.done('desk-luggage-rack');
  // 一早就在的两件
  const put = (slot: number, big: boolean, color: number) => {
    const b = bagMesh(ctx, big, color, false);
    const [x, y, z] = slots[slot];
    b.position.set(x, y, z);
    if (!big) b.scale.setScalar(0.9);
    root.add(b);
    return b;
  };
  put(0, true, 0);
  put(5, false, 1);
  // 今天收进来的（右下、左中、右中、左上）
  const order: [number, boolean, number][] = [
    [1, true, 2],
    [2, false, 3],
    [3, false, 4],
    [4, false, 5],
  ];
  const today = order.map(([s, big, c]) => {
    const b = put(s, big, c);
    b.visible = false;
    return b;
  });
  root.userData.slots = slots;
  root.userData.setStored = (n: number) => {
    for (const [i, b] of today.entries()) b.visible = i < n;
  };
  return root;
}
