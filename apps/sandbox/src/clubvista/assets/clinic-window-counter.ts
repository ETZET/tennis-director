// 门诊 · 器材库的窗口（CLINIC-SPACE，器材库南墙上的 3 米窗洞里，台面朝南对着商店街）：白灰泥的台身（和隔墙同色，像墙在这儿矮了一截），
// 一道蜂蜜木的宽台面（出沿 1 纹素），两头各一根窗框立到隔墙那么高（1.3 米），框顶一道会所青的窗檐；台面上：一只黄铜服务铃、
// 一个夹着单子的夹板、一只装着一卷线和两盒避震器的浅托盘（"这是你要的"）。管器材的人站在台后（北边）。
// 3.0 × 1.3 × 0.54 米（33 × 14.4 × 6 设计纹素；台面高 0.95）。三角形 ≈ 280。
import type * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const body = k.m('stucco', [0x9a9ac4, 0x7a7aa8, 0x4a4a7a], { ...FACE, edge: 0.35 });
  const kick = k.m('timber', [0x6a4a5a, 0x4a3450, 0x2a2038], FACE);
  const top = k.m('wood', [0xf4bc78, 0xc88458, 0x664672], TOP);
  const jamb = k.m('wood', [0xe8a868, 0xb87452, 0x5e426e], FACE);
  const eave = k.m('clothTeal', [0x5ccabc, 0x2e9a9c, 0x24586e], FACE);
  const brass = k.m('brass', [0xffe08a, 0xd8a24e, 0x6e4a5a], ROUND);
  const paper = k.m('clothWhite', [0xfff8ea, 0xe8e0d8, 0x9a96b4], { ...TOP, edge: 0.2 });
  const board = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], TOP);
  const trayM = k.m('ironwork', [0x7a80b0, 0x5a608e, 0x343860], TOP);
  const lime = k.m('clothTeal', [0xd8f050, 0xa8c43a, 0x4e6a50], ROUND);
  const coral = k.m('clothRed', [0xf07060, 0xc04a52, 0x642a58], FACE);
  const W = 33;
  // 台身 + 踢脚 + 台面（0.95 米 = 7.5 行）
  k.box(kick, W - 2, 0.8, 4.6, 0, 0, 0.2);
  k.box(body, W - 2, 7.5 * R - 1.6, 5, 0, 0.8, 0);
  k.box(top, W, 0.8, 6, 0, 7.5 * R - 0.8, 0.3);
  // 两头的窗框（立到 1.3 米 = 隔墙顶）+ 窗檐
  const H = 1.3 / k.T;
  for (const sx of [-1, 1]) k.box(jamb, 1.2, H - 7.5 * R, 3.4, sx * (W / 2 - 0.6), 7.5 * R, -0.6);
  k.box(eave, W, 1, 4, 0, H - 1, -0.4);
  // 台面上的东西
  const y = 7.5 * R;
  k.cyl(brass, 1.0, 0.4, -10, y, 1.2, 8);
  k.cyl(brass, 0.7, 0.8, -10, y + 0.4, 1.2, 8);
  k.box(board, 3, 0.3, 4, -5, y, 0.8);
  k.box(paper, 2.4, 0.2, 3.2, -5, y + 0.3, 1.0);
  k.box(trayM, 6, 0.6, 4, 6, y, 0.6);
  k.disc(lime, 1.3, 1.2, 4.6, y + 1.9, 0.4, 10);
  k.box(coral, 1.6, 1.0, 2.2, 7.0, y + 0.6, 0.8);
  k.box(coral, 1.6, 1.0, 2.2, 8.0, y + 0.6, 0.2);
  return k.done('clinic-window-counter');
}
