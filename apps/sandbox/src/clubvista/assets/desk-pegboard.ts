// 前台一班（DESK-VISTA）· 场地牌挂板：预约电脑旁边一块立着的软木板（两条柚木腿、木框、顶上一道会所蓝的檐板），
// 板上一排五个黄铜钩，每个钩上挂一块木牌：上半一道颜色条（1 号蓝、2 号绿、3 号黄、4 号珊瑚、儿童场粉），下半奶油底上一个深色的大号字
// （1 / 2 / 3 / 4，儿童场是一个小人）。牌拿走了钩子空着。正面朝 +z。
// 0.92 × 1.62 × 0.4 米（10 × 12.7 行 × 4.4 设计纹素）。userData.setTag(id, on)：某块牌在不在钩上；tags：{ id → 牌的 Object3D }
// （一幕里点它们）。三角形 ≈ 420。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, pixels } from './clinic-kit';

type Ramp = [number, number, number];
/** 场地牌的颜色（同一幕里的大牌、手里拿着的那块） */
export const TAG_COLOR: Record<string, Ramp> = {
  '1': [0x6aa8f0, 0x3a78c8, 0x2a3c80],
  '2': [0x8ce070, 0x58b058, 0x2e6a50],
  '3': [0xffd860, 0xe0a840, 0x7a5a50],
  '4': [0xff8a6a, 0xd8504e, 0x7a2a50],
  K: [0xffa0c0, 0xe070a0, 0x704470],
};
/** 牌上的字（4 × 5 格，# = 墨） */
export const TAG_GLYPH: Record<string, string[]> = {
  '1': ['.##.', '###.', '.##.', '.##.', '####'],
  '2': ['###.', '...#', '.##.', '#...', '####'],
  '3': ['###.', '...#', '.##.', '...#', '###.'],
  '4': ['#..#', '#..#', '####', '...#', '...#'],
  K: ['.##.', '.##.', '####', '.##.', '#..#'],
};
export const TAG_IDS = ['1', '2', '3', '4', 'K'] as const;

/** 一块场地牌（本地原点 = 牌顶的挂孔；牌往下垂）。scale 1 = 0.2 × 0.35 米 */
export function tagMesh(ctx: AssetCtx, id: string): THREE.Group {
  const k = kit(ctx);
  const R = k.R;
  const wood = k.m('wood', [0xfff0d8, 0xe8d4b8, 0x9a8aa0], FACE);
  const band = k.m('clothTeal', TAG_COLOR[id] ?? TAG_COLOR['1'], FACE);
  const ink = k.m('ironwork', [0x3a3a66, 0x2e2e58, 0x1c1c3a], { ...FACE, edge: 0 });
  const ring = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], FACE);
  const H = 2.6 * R;
  k.box(wood, 2.2, H, 0.35, 0, -H - 0.2, 0);
  k.box(band, 2.2, 0.5 * R, 0.4, 0, -0.5 * R - 0.3, 0);
  k.box(ring, 0.4, 0.3, 0.3, 0, -0.25, 0);
  pixels(k, ink, TAG_GLYPH[id] ?? TAG_GLYPH['1'], -0.72, -H + 0.05, 0.19, 0.36);
  const g = k.done(`tag-${id}`);
  g.name = `tag-${id}`;
  return g;
}

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const teak = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], FACE);
  const cork = k.m('wood', [0xe8b880, 0xc89a68, 0x6e5468], { ...FACE, edge: 0.2 });
  const blue = k.m('clothBlue', [0x5a7ad8, 0x3a52a8, 0x22285e], FACE);
  const brass = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], FACE);
  // 两条腿（前后一对斜撑，侧面看是个 A）+ 板
  for (const sx of [-1, 1]) {
    k.box(teak, 0.8, 12.6 * R, 0.8, sx * 4.4, 0, 0);
    k.box(teak, 0.8, 0.6, 4.4, sx * 4.4, 0, 0);
  }
  const yB = 4.2 * R;
  k.box(teak, 10, 7.4 * R, 0.6, 0, yB, -0.2);
  k.box(cork, 8.8, 6.6 * R, 0.4, 0, yB + 0.4 * R, 0.15);
  k.box(blue, 10.4, 0.9 * R, 1.2, 0, yB + 7.4 * R, 0);
  // 钩子：一排五个（行 9.3）
  const hookY = yB + 5.6 * R;
  for (let i = 0; i < 5; i++) k.box(brass, 0.35, 0.35, 0.9, -3.8 + i * 1.9, hookY, 0.5);
  // 牌子下面钉着一张订场的纸（两枚红图钉，纸上几行墨线）
  const paper = k.m('clothWhite', [0xfff4dc, 0xe8dcc4, 0x9a94b0], { ...FACE, edge: 0.2 });
  const ink = k.m('ironwork', [0x5a5a80, 0x48486e, 0x2e2e4e], { ...FACE, edge: 0 });
  const pin = k.m('clothRed', [0xff6a5a, 0xd8404e, 0x7a2a50], FACE);
  k.box(paper, 5.2, 2.4 * R, 0.2, -0.6, yB + 0.9 * R, 0.4);
  for (let i = 0; i < 3; i++) k.face(ink, i === 1 ? 3 : 4, 0.3 * R, -0.8, yB + (1.4 + i * 0.6) * R, 0.51);
  for (const sx of [-2.8, 1.6]) k.box(pin, 0.5, 0.5, 0.3, sx, yB + 3.0 * R, 0.5);
  const root = k.done('desk-pegboard');
  const tags: Record<string, THREE.Object3D> = {};
  TAG_IDS.forEach((id, i) => {
    const t = tagMesh(ctx, id);
    t.scale.setScalar(0.82);
    t.position.set((-3.8 + i * 1.9) * k.T, (hookY + 0.2) * k.T, 0.75 * k.T);
    root.add(t);
    tags[id] = t;
  });
  root.userData.tags = tags;
  root.userData.setTag = (id: string, on: boolean) => {
    const t = tags[id];
    if (t) t.visible = on;
  };
  return root;
}
