// food-pergola：餐车院子正中的木凉棚（第五轮；照 clubfood 的 pergola 改，复制到这里重写，不改那边）。
// 加时轮（主代理）：第 2～3 轮的实心 / 人字顶把长桌和吃饭的人整个盖住了，方向反了 —— 改回开敞的，比第 1 轮那版更轻、更稀：
// - 柱：只留四周（四角 + 东西两侧正中，6 根），3 纹素见方，晒旧的浅木本色（woodWeathered），柱脚一圈 cap 矮墩；
// - 两根东西向的主梁（北、南），同样浅木；
// - 顶上只有 3 根南北向的板条（x −4.92 / 0 / 4.92，压在柱子那条线上），之间 4.9 米的大空当 ——
//   竖屏俯视时下面的两排长桌、坐着的人、灯串整个露出来；板条 3 纹素宽、2 纹素高，顶面浅木亮档；
// - 两道之字串灯挂在两个空当里（长桌上方，x ±0.85 ↔ ±3.2），白天是暖白的小玻璃点，夜里亮。
// 原来的 8 根深色柱 + 6 根板条（第 1 轮评判：读成格栅 / 脚手架）：这一版柱子少一个尺寸、颜色浅一档、板条只剩一半，地上的影子也跟着稀。
// 尺寸：本地 x ±5.1、z ±5.2，顶 3.0 米。userData 同 clubfood 的 pergola：setLit(k)、posts（柱子本地坐标）、beamY、night。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bulbLights, stringLights } from '../../clubfood/assets/pergola';
import type { AssetCtx } from '../ctx';

const T = 0.09;
const HX = 5.1;
const HZ = 5.2;
const TOP = 3.0;
const SLAT_H = 2 * T;
const SLAT_W = 3 * T;
const BEAM_H = 3 * T;
const BEAM_D = 3 * T;
const BEAM_Y = TOP - SLAT_H - BEAM_H;
const POST_W = 3 * T;
const POST_X = [-4.92, 0, 4.92];
const POST_Z = 4.85;
/** 板条：只压在柱子那三条线上 */
const SLAT_X = [-4.92, 0, 4.92];

export function build(ctx: AssetCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'food-pergola';
  // 朝镜头的竖面（柱、梁的南面）背着太阳：lightUp + 低 bands 留在浅木的中档，不成一根根暗条
  const face = { lightUp: 0.6, bands: [-0.5, 0.3] as [number, number], noShadowReceive: true, convex: 0.2, edge: 0.4 };
  const wood = ctx.mat('woodWeathered', face);

  // ── 柱 + 柱脚 ──
  const posts: [number, number][] = [];
  for (const z of [-POST_Z, POST_Z]) for (const x of POST_X) posts.push([x, z]);
  const post = new THREE.Mesh(
    mergeGeometries(
      posts.map(([x, z]) => new THREE.BoxGeometry(POST_W, BEAM_Y, POST_W).translate(x, BEAM_Y / 2, z)),
    ) as THREE.BufferGeometry,
    wood,
  );
  post.name = 'posts';
  const foot = new THREE.Mesh(
    mergeGeometries(
      posts.map(([x, z]) => new THREE.BoxGeometry(4 * T, 2 * T, 4 * T).translate(x, T, z)),
    ) as THREE.BufferGeometry,
    ctx.mat('cap', { convex: 0.3, noShadowReceive: true, edge: 0.4 }),
  );
  foot.name = 'footings';

  // ── 主梁（北、南） ──
  const beams = new THREE.Mesh(
    mergeGeometries(
      [-POST_Z, POST_Z].map((z) => new THREE.BoxGeometry(2 * HX, BEAM_H, BEAM_D).translate(0, BEAM_Y + BEAM_H / 2, z)),
    ) as THREE.BufferGeometry,
    wood,
  );
  beams.name = 'beams';

  // ── 板条：3 根，南北向，搭在两根梁上、两头各出 0.35 米 ──
  const slats = new THREE.Mesh(
    mergeGeometries(
      SLAT_X.map((x) => new THREE.BoxGeometry(SLAT_W, SLAT_H, 2 * HZ).translate(x, BEAM_Y + BEAM_H + SLAT_H / 2, 0)),
    ) as THREE.BufferGeometry,
    wood,
  );
  slats.name = 'slats';
  g.add(post, foot, beams, slats);
  ctx.mats.prepare(g);

  // ── 两道之字串灯：挂在两个空当里（长桌上方），线 1 纹素、下垂 ──
  const hangY = BEAM_Y + BEAM_H - 0.06;
  const wires: THREE.BufferGeometry[] = [];
  const bulbs: THREE.Vector3[] = [];
  const rnd = ctx.rng('food-pergola:zig');
  for (const side of [-1, 1]) {
    const xa = side * 0.85;
    const xb = side * 3.2;
    const n = 4;
    const z0 = -POST_Z + 0.35;
    const z1 = POST_Z - 0.35;
    for (let k = 0; k < n; k++) {
      const p = new THREE.Vector3(k % 2 ? xb : xa, hangY, z0 + ((z1 - z0) * k) / n);
      const q = new THREE.Vector3(k % 2 ? xa : xb, hangY, z0 + ((z1 - z0) * (k + 1)) / n);
      const sl = stringLights(p, q, 0.3 + rnd() * 0.08, 0.62);
      wires.push(sl.geo);
      bulbs.push(...sl.bulbs);
    }
  }
  const wire = new THREE.Mesh(
    mergeGeometries(wires) as THREE.BufferGeometry,
    ctx.mat('ironwork', { lightUp: 1, bands: [-2, -2], noShadowReceive: true, edge: 0.3, convex: 0 }),
  );
  wire.name = 'zigzag-wire';
  wire.castShadow = false;
  wire.receiveShadow = false;
  g.add(wire);
  const lights = bulbLights(ctx, bulbs, ctx.rng('food-pergola:lit'));
  g.add(lights.root);

  g.userData.setLit = lights.setLit;
  g.userData.night = { setOn: (on: boolean) => lights.setLit(on ? 1 : 0) };
  g.userData.posts = posts;
  g.userData.beamY = BEAM_Y;
  if (ctx.params.has('lit')) lights.setLit(Number(ctx.params.get('lit')));
  return g;
}
