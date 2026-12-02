// 门诊 · 只有光、没有灯身的夜灯（MAP-3）：剖开的楼看不到天花板，屋子正中的吸顶灯也就画不出来 —— 夜里只留地上那一圈暖光。
// 摆在没有高墙可挂壁灯的屋子（诊室、器材库、体能室、走廊、大堂中段）正中。白天什么都看不见。
// 原点 = 光圈中心（地面）。变体：v0 圈半径 3.4 米、v1 4.2 米（大堂）。三角形 0。
import * as THREE from 'three';
import { LAMP_AMBER, nightLight } from '../../clubsite/daylight/night';
import type { AssetCtx } from '../ctx';

export function build(ctx: AssetCtx): THREE.Object3D {
  const root = new THREE.Group();
  root.name = 'clinic2-glow';
  const r = ctx.variant === 1 ? 4.2 : 3.4;
  root.userData.night = nightLight(root, { spots: [{ at: [0, 0, 0], r, h: 3.2, c: LAMP_AMBER, k: 0.8 }] });
  return root;
}
