// 门诊 · 老教练的平板（CLINIC-SPACE，穿线柜台上；"虚拟医生"那台电脑的翻版）：深色的平板斜靠在一只小支架上，屏朝南上方（镜头看得见），
// 屏是亮青的，上面三条横道（一条短的亮黄 = "有新东西"）+ 右上一个红点。以后点它出平板的特写。
// 0.32 × 0.2 × 0.27 米（3.6 × 2.2 × 3 设计纹素）。userData.setAlert(on)：右上的红点亮 / 灭（有新数据）。三角形 ≈ 60。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, GLOW, kit } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const T = k.T;
  const shell = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], FACE);
  const screen = k.glow('clothTeal', 0x7ce4dc);
  const line = k.glow('clothBlue', 0x2c6c9c);
  const hot = k.glow('flowerYellow', 0xffe060);
  // 支架（一块小三角楔子）
  k.box(shell, 2, 0.6, 1.4, 0, 0, -0.6);
  // 平板：往后仰 55°，绕本地 x 轴转；几何先画成平躺，再一起转
  const tilt = -0.95;
  const slab = (m: THREE.Material, w: number, d: number, x: number, z: number, y: number, h = 0.3) =>
    k.geo(
      m,
      new THREE.BoxGeometry(w, h, d)
        .translate(x, y + h / 2, z)
        .rotateX(tilt)
        .translate(0, 0.4, 0.2),
    );
  slab(shell, 3.6, 2.6, 0, 0, 0);
  slab(screen, 3.0, 2.0, 0, 0, 0.3, 0.05);
  for (let i = 0; i < 3; i++)
    slab(i === 0 ? hot : line, i === 0 ? 1.2 : 2.2, 0.3, i === 0 ? -0.5 : -0.1, -0.6 + i * 0.6, 0.36, 0.04);
  const root = k.done('clinic-tablet');
  const dot = new THREE.Mesh(
    new THREE.BoxGeometry(0.5 * T, 0.05 * T, 0.5 * T)
      .translate(1.1 * T, 0.38 * T, -0.75 * T)
      .rotateX(tilt)
      .translate(0, 0.4 * T, 0.2 * T),
    ctx.mat('clothRed', { ...GLOW, ramp: [0xff4a3a, 0xff4a3a, 0xff4a3a] }),
  );
  root.add(dot);
  root.userData.setAlert = (on: boolean) => {
    dot.visible = on;
  };
  return root;
}
