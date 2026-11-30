// 门诊的叫号牌（CLINIC-SPACE，前台东头）：一根钢立柱顶着一只深色的屏，屏上两个亮红的数码字（"37"，3 × 5 格一个字、每格 1 纹素 × 1 行），
// 柱脚一块圆底盘，柱子半腰一个取号机（奶白小盒 + 一条吐出来的票）。照医生那块红色叫号屏：这一屏里唯一亮红的东西。
// 0.9 × 2.25 × 0.4 米（10 × 25 设计纹素）。userData.setNumber(n)：换号（两位数，玩法叫号时调；屏上的字重画）。三角形 ≈ 260。
import * as THREE from 'three';
import type { AssetCtx } from '../ctx';
import { FACE, GLOW, kit, ROUND } from './clinic-kit';

const DIGITS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '###', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '..#', '..#', '..#'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
};

export function build(ctx: AssetCtx): THREE.Object3D {
  const k = kit(ctx);
  const R = k.R;
  const steel = k.m('metal', [0xd0d4e4, 0x9aa0bc, 0x4e5280], ROUND);
  const shell = k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], { ...FACE, edge: 0.5 });
  const unlit = k.m('clothRed', [0x4a2840, 0x4a2840, 0x4a2840], GLOW);
  const white = k.m('clothWhite', [0xf6f0e4, 0xd6d0dc, 0x7c7aa0], FACE);
  const ticket = k.m('clothWhite', [0xfffaf0, 0xe8e0d8, 0x9a96b4], { ...FACE, lightUp: 1 });
  // 底盘、立柱
  k.cyl(steel, 2.4, 0.6, 0, 0, 0, 10);
  k.box(steel, 1.2, 15 * R, 1.2, 0, 0.6, 0);
  // 取号机（柱子半腰，朝镜头）+ 吐出来的一条票
  k.box(white, 3, 2.5 * R, 2, 0, 7 * R, 1.2);
  k.box(shell, 2, 0.5 * R, 0.4, 0, 8 * R, 2.3);
  k.box(ticket, 1, R, 0.2, 0, 7 * R - 0.6 * R, 2.3);
  // 屏：外壳 10 × 7 行，屏面 8 × 5 行（不亮的数码段暗红），两个字
  const y0 = 15 * R + 0.6;
  k.box(shell, 10, 7 * R, 3, 0, y0, 0);
  k.face(unlit, 8, 5 * R, 0, y0 + R, 1.52);
  const root = k.done('clinic-call-board');
  // 数码字：单独一个 mesh，换号时重建
  const lit = ctx.mat('clothRed', { ...GLOW, ramp: [0xff4a3a, 0xff4a3a, 0xff4a3a] });
  const digits = new THREE.Mesh(new THREE.BufferGeometry(), lit);
  root.add(digits);
  const setNumber = (n: number) => {
    const s = String(Math.max(0, Math.min(99, Math.round(n)))).padStart(2, '0');
    const gs: THREE.BufferGeometry[] = [];
    [...s].forEach((ch, d) => {
      DIGITS[ch].forEach((row, j) => {
        for (let i = 0; i < 3; i++)
          if (row[i] === '#')
            gs.push(
              new THREE.PlaneGeometry(k.T, R * k.T).translate(
                (-3.5 + d * 4 + i + 0.5) * k.T,
                (y0 + R + (4 - j) * R + R / 2) * k.T,
                1.56 * k.T,
              ),
            );
      });
    });
    digits.geometry.dispose();
    digits.geometry = mergeAll(gs);
  };
  setNumber(37);
  root.userData.setNumber = setNumber;
  ctx.mats.prepare(root);
  return root;
}

function mergeAll(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  for (const g of gs) {
    const q = g.index ? g.toNonIndexed() : g;
    pos.push(...(q.getAttribute('position').array as Float32Array));
    nrm.push(...(q.getAttribute('normal').array as Float32Array));
    uv.push(...(q.getAttribute('uv').array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
