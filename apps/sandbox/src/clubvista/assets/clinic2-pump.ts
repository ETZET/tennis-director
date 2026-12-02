// 门诊 · 器材库墙边的打气筒（MAP-3，锚点 store-pump；"急的"那位要的就是它）：一块挂在墙上的木挂板（背贴墙），
// 板前地上立一台落地打气筒 —— 黑色脚踏板、红色立筒（上下两圈黄铜箍）、钢杆、黑色 T 字把手；筒身正面一只白底气压表，
// 一根黑管子从筒底绕到东边、管嘴卡在筒身上半截的夹子里。和演出层手里拿的那只（clubgame/clinic/props.ts 的 pump）同一套颜色：一眼认得是一个东西。
// 0.62 × 1.05 × 0.36 米（≈ 7 × 11.7 × 4 设计纹素，挂板到 1.05、把手顶 0.93）。原点 = 底面中心，背面（−z）贴墙。变体：无。三角形 ≈ 190。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND, TOP } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  // 挂板：浅木（比地暗一档、比墙暖），四角一颗深色钉
  const board = k.m('wood', [0xd8a878, 0xb07e60, 0x684a5a], { ...FACE, edge: 0.4 });
  const nail = k.m('ironwork', [0x5a5678, 0x46426a, 0x2c2848], { ...FACE, edge: 0, convex: 0 });
  // 红立筒（同手里那只：clubgame/clinic/props.ts COL.red 一家）
  const red = k.m('clothRed', [0xf07a62, 0xc4505a, 0x6e3058], { ...ROUND, convex: 0.45, edge: 0.45 });
  const brass = k.m('brass', [0xf0c070, 0xc08a58, 0x6a4a58], { ...ROUND, edge: 0.35 });
  const black = k.m('ironwork', [0x5c5a7a, 0x3e3c5e, 0x24223e], { ...ROUND, edge: 0.4 });
  const steel = k.m('metal', [0xdce0ec, 0xa8aec8, 0x5a5e88], { ...ROUND, edge: 0.3 });
  const foot = k.m('ironwork', [0x5c5a7a, 0x3e3c5e, 0x24223e], { ...TOP, noShadowReceive: true });
  const dial = k.m('clothWhite', [0xfaf4e4, 0xe0dad6, 0x8e8aa8], { ...FACE, edge: 0.2 });
  const needle = k.m('clothRed', [0xd84a4a, 0xb03c48, 0x6a2a48], { ...FACE, edge: 0, convex: 0 });

  // 挂板：7 × 11.7 纹素、厚 0.8，背贴墙（z −2.4…−1.6）；下沿离地 3 纹素（立着的筒挡住下半截）
  const zb = -2.0;
  k.box(board, 7, 8.7, 0.8, 0, 3, zb);
  for (const [x, y] of [
    [-2.8, 3.8],
    [2.8, 3.8],
    [-2.8, 10.6],
    [2.8, 10.6],
  ] as const)
    k.face(nail, 0.8, R * 0.7, x, y, zb + 0.42);

  // 脚踏板：两片黑脚踏（东西各一）+ 中间一块座
  k.box(foot, 6.2, 0.6, 2.2, 0, 0, 0);
  k.box(black, 2.0, 0.9, 2.4, 0, 0.6, 0);
  // 立筒：r 1.3、高 7.4（≈ 0.67 米），上下黄铜箍
  k.cyl(red, 1.3, 7.4, 0, 1.4, 0, 10);
  k.cyl(brass, 1.5, 0.7, 0, 1.4, 0, 10);
  k.cyl(brass, 1.5, 0.7, 0, 8.4, 0, 10);
  // 钢杆 + T 字把手（东西向，两头黑握把粗一点）
  k.cyl(steel, 0.35, 1.0, 0, 9.1, 0, 6);
  k.cylX(black, 0.55, 7.0, 0, 10.4, 0, 8);
  k.cylX(black, 0.8, 2.2, -2.5, 10.4, 0, 8);
  k.cylX(black, 0.8, 2.2, 2.5, 10.4, 0, 8);
  // 气压表：筒身正面（+z）偏下，白底圆盘 + 黑圈 + 一根红指针
  k.disc(black, 1.25, 0.5, 0, 3.6, 1.35, 12);
  k.disc(dial, 1.0, 0.3, 0, 3.6, 1.62, 12);
  k.face(needle, 0.5, R * 0.9, 0.35, 3.6, 1.8);
  // 管子：从筒底东边绕出去、往上弯回筒身东侧的夹子（管嘴黄铜）
  const pts = [
    new THREE.Vector3(1.2, 1.6, 0.6),
    new THREE.Vector3(2.6, 1.2, 1.4),
    new THREE.Vector3(3.3, 3.2, 1.2),
    new THREE.Vector3(3.0, 6.0, 0.8),
    new THREE.Vector3(1.9, 7.0, 0.4),
  ];
  k.geo(black, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.4, 5, false));
  k.box(brass, 0.9, 1.4, 0.9, 1.9, 6.6, 0.4);
  k.box(black, 0.6, 1.8, 0.8, 1.45, 6.2, 0.2);
  return k.done('clinic2-pump');
}
