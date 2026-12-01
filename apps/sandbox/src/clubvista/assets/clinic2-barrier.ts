// 门诊楼的路障（楼梯口封着 / 施工围挡）：锯木架式的一段，两个 A 形腿（灰钢，脚下黑橡胶垫）+ 正面两条横板，
// 横板白底、橙色斜纹（每条 2 纹素宽、周期 4 纹素，屏幕上 45°，两头按横板切齐）。橙色是这件唯一的鲜艳色。
// v0：2.2 × 1.0 × 0.5 米（24.4 × 11.1 × 5.6 设计纹素）· v1：窄的一段 1.2 米宽（13.3 纹素）。三角形 v0 ≈ 180、v1 ≈ 165。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, kit, ROUND } from './clinic-kit';

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const W = ctx.variant === 1 ? 13.3 : 24.4;
  const H = 11.1;
  const D = 2.6; // 腿脚往前 / 往后撑出去多少
  const tilt = Math.atan2(D, H - 0.6);
  const steel = k.m('metal', [0xb0b4d0, 0x7e82a6, 0x44466e], { ...ROUND, convex: 0.2 });
  const rubber = k.m('ironwork', [0x5a5670, 0x3c3854, 0x24203a], FACE);
  const white = k.m('clothWhite', [0xf6f2ee, 0xdcd4dc, 0x8a86a6], { ...FACE, lightUp: 0.7 });
  const orange = k.m('toolOrange', [0xffa050, 0xf07c34, 0x8a4450], { ...FACE, lightUp: 0.7 });

  // A 形腿：每边前后两块斜板，顶上一块合页，脚下橡胶垫
  const lx = W / 2 - 2.4;
  const legLen = Math.hypot(H - 0.6, D);
  for (const sx of [-1, 1]) {
    for (const zf of [-1, 1]) {
      const g = new THREE.BoxGeometry(1.6, legLen, 0.8)
        .rotateX(-zf * tilt)
        .translate(sx * lx, (H - 0.6) / 2, (zf * D) / 2);
      k.geo(steel, g);
      k.box(rubber, 2, 0.5, 1.4, sx * lx, 0, zf * D);
    }
    k.box(steel, 2, 0.9, 1.6, sx * lx, H - 0.9, 0);
  }

  // 两条横板（竖着钉在前腿上）：白底 + 橙斜纹
  const rh = 2.6; // 横板高（世界纹素；屏幕上 1.84 行）
  const s = rh / R; // 斜纹往上 rh 时往右错多少（屏幕 45°）
  for (const y of [3.6, 7.6]) {
    const zr = D * (1 - (y + rh / 2) / (H - 0.6)) + 0.4 + 0.3;
    k.box(white, W, rh, 0.6, 0, y, zr);
    for (let x = -W / 2 - s; x < W / 2; x += 4) {
      const g = clipPara(x, y, 2, rh, s, -W / 2, W / 2, zr + 0.32);
      if (g) k.geo(orange, g);
    }
  }
  return k.done('clinic2-barrier');
}

/** 朝镜头（+z）的平行四边形（底边 (x, y) 起宽 w，顶边往右错 s，高 h），切到 xa..xb 之间；切完没东西 = null */
function clipPara(
  x: number,
  y: number,
  w: number,
  h: number,
  s: number,
  xa: number,
  xb: number,
  z: number,
): THREE.BufferGeometry | null {
  let poly: [number, number][] = [
    [x, y],
    [x + w, y],
    [x + w + s, y + h],
    [x + s, y + h],
  ];
  // 两条竖线各切一刀（Sutherland–Hodgman）
  const cut = (pts: [number, number][], keep: (p: [number, number]) => boolean, xc: number) => {
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ka = keep(a);
      const kb = keep(b);
      if (ka) out.push(a);
      if (ka !== kb) {
        const t = (xc - a[0]) / (b[0] - a[0]);
        out.push([xc, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  };
  poly = cut(poly, (p) => p[0] >= xa, xa);
  poly = cut(poly, (p) => p[0] <= xb, xb);
  if (poly.length < 3) return null;
  const pos: number[] = [];
  for (let i = 1; i + 1 < poly.length; i++) for (const p of [poly[0], poly[i], poly[i + 1]]) pos.push(p[0], p[1], z);
  const n = pos.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Array(n * 3).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0), 2));
  return g;
}
