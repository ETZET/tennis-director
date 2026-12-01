// 门诊 · 影像室（X 光）的 X 光床：一张窄床，长边沿 z（床头在北 −z，脚在南 +z 朝镜头）。
// 冷灰的中央底座（一块落地脚板 + 一根方墩），奶白的床架，架子和软垫之间一道深色的片盒槽（脚头看得到一条暗缝 + 片盒的小拉手），
// 浅灰偏蓝的软垫（和浅奶油的地面靠色相拉开），床头一只小白枕，床架两侧和脚头贴一条细的会所青（这件唯一的点缀色）。
// 0.8 × 0.75 × 2.0 米（9 × 8.3 × 22 设计纹素；床面高 0.75 米 = 8.3 纹素，X 光机的对位光片就落在这个高度）。
// 变体：无。三角形 110。钩子：无。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const base = k.m('ironwork', [0x7a7c96, 0x56587a, 0x2e2e4c], TOP);
  const gray = k.m('metal', [0xa8acc0, 0x7e8298, 0x40426a], { ...FACE, edge: 0.45 });
  const frame = k.m('clothWhite', [0xccc6cc, 0xa29ca8, 0x5c5a82], { ...FACE, edge: 0.45 });
  const slot = k.m('ironwork', [0x3a3a5c, 0x2c2c4e, 0x1c1c34], FACE);
  const pad = k.m('clothBlue', [0xaab0c4, 0x868ca4, 0x7276a0], { ...TOP, edge: 0.35 });
  const pillow = k.m('clothWhite', [0xe6e8f2, 0xc0c4d6, 0x6a6e96], ROUND);
  const teal = k.m('clothTeal', [0x5cd0c0, 0x2ea4a0, 0x1e5a6e], FACE);

  // ── 中央底座：脚板 + 方墩（往床头偏一点，脚头底下空出来）
  k.box(base, 7, 0.6, 15, 0, 0, -1);
  k.box(gray, 5, 4.4, 11, 0, 0.6, -1.5);
  // ── 床架（奶白）+ 片盒槽（架子顶上一层深色，比架子窄一圈，四边露出一条暗缝）
  k.box(frame, 8.4, 1.4, 22, 0, 5, 0);
  k.box(slot, 7.8, 0.7, 21.4, 0, 6.4, 0);
  k.box(slot, 3, 0.5, 0.8, 0, 6.5, 10.9); // 脚头：片盒的小拉手（从槽里伸出来）
  // ── 会所青：两侧一条细边（俯看是床架两边的细线）+ 脚头一条
  for (const sx of [-1, 1]) k.box(teal, 0.8, 0.5, 21, sx * 4.45, 5.9, 0);
  k.face(teal, 8.4, 0.5 * R, 0, 5.15, 11.02);
  // ── 软垫 + 枕头（床头 −z）
  k.box(pad, 8, 1.2, 21.6, 0, 7.1, 0);
  k.box(pillow, 6, 1, 3.6, 0, 8.3, -8.4);
  return k.done('clinic2-xray-bed');
}
