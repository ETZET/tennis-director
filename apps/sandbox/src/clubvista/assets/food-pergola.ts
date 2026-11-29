// food-pergola：餐车院子正中的木凉棚（第五轮第 2 轮：照 clubfood 的 pergola 改，复制到这里重写，不改那边）。
// 第 1 轮评判：原来的 8 根柱 + 6 根板条 + 两道之字串灯在竖屏里读成一副格栅 / 脚手架，焦点最吵。改成"一块实心的暖顶 + 底下一块冷阴影"：
// - 顶（第 3 轮评判：平的木板顶读成码头 / 货盘）：三块顶，每块沿南北向屋脊做 20° 的双坡（东坡受光、西坡背光 = 读成屋顶），
//   木色用晒旧的灰褐木（woodWeathered，低彩：一屏最艳的暖色只给塔可车）；两条 1.2 米的缝（长桌和坐着的人成排露出来）；顶整块往北收 0.5 米（柱影落回棚下）；
//   顶的南北两边一圈 2 纹素的檐板；
// - 柱：只留四角 + 两侧正中（6 根，x ±4.92 / 0、z ±4.85），4 纹素见方，柱脚一圈 cap 矮墩；顶 3.4 米；
// - 两根东西向的主梁（北、南）托着顶；
// - 串灯：沿两条缝的四条檐边各挂一条（南北向、下垂；夜里缝里成两条暖光带）。
// 尺寸：本地 x ±5.1、z ±5.2，顶 3.4 米。userData 同 clubfood 的 pergola：setLit(k)、posts（柱子本地坐标）、beamY。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bulbLights, stringLights } from '../../clubfood/assets/pergola';
import type { AssetCtx } from '../ctx';

const T = 0.09;
const HX = 5.1;
const HZ = 5.2;
const TOP = 3.4;
/** 顶整块往北收（南边的柱影落回棚下，不在南边甩出梳齿） */
const ROOF_DZ = -0.5;
/** 每块顶沿南北向屋脊的浅双坡（东坡受光、西坡背光：读成屋顶，不是平放的木台） */
const PITCH = (20 * Math.PI) / 180;
const ROOF_H = 2 * T;
const BEAM_H = 4 * T;
const BEAM_D = 3 * T;
const BEAM_Y = TOP - ROOF_H - BEAM_H;
const POST_W = 4 * T;
const POST_X = [-4.92, 0, 4.92];
const POST_Z = 4.85;
/** 顶上的两条缝（本地 x 范围）：串灯就挂在它们底下 */
const GAPS: [number, number][] = [
  [-2.7, -1.5],
  [1.5, 2.7],
];
/** 顶多出柱子外沿多少（檐） */
const EAVE = 0.35;

export function build(ctx: AssetCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'food-pergola';
  const face = { lightUp: 0.55, bands: [-0.45, 0.35] as [number, number], noShadowReceive: true, convex: 0.3 };

  // ── 柱 + 柱脚 ──
  const posts: [number, number][] = [];
  for (const z of [-POST_Z, POST_Z]) for (const x of POST_X) posts.push([x, z]);
  const postGeo = mergeGeometries(
    posts.map(([x, z]) => new THREE.BoxGeometry(POST_W, BEAM_Y, POST_W).translate(x, BEAM_Y / 2, z)),
  ) as THREE.BufferGeometry;
  const post = new THREE.Mesh(
    postGeo,
    ctx.mat('timber', {
      ...face,
      elem: { kind: 'planks', space: 'local', seam: 0, hi: 0, p: [1, 0, 0, POST_W / 2], q: [1, 0, 0, 0] },
    }),
  );
  post.name = 'posts';
  const footGeo = mergeGeometries(
    posts.map(([x, z]) => new THREE.BoxGeometry(5 * T, 2 * T, 5 * T).translate(x, T, z)),
  ) as THREE.BufferGeometry;
  const foot = new THREE.Mesh(footGeo, ctx.mat('cap', { convex: 0.3, noShadowReceive: true }));
  foot.name = 'footings';

  // ── 主梁（北、南），接头在中柱上方 ──
  const beamGeo = mergeGeometries(
    [-POST_Z, POST_Z].map((z) => new THREE.BoxGeometry(2 * HX, BEAM_H, BEAM_D).translate(0, BEAM_Y + BEAM_H / 2, z)),
  ) as THREE.BufferGeometry;
  const beams = new THREE.Mesh(
    beamGeo,
    ctx.mat('timber', {
      ...face,
      elem: { kind: 'planks', space: 'local', seam: 1, hi: 1, p: [1, 0, 0, HX], q: [1, 0, 0, 0] },
    }),
  );
  beams.name = 'beams';

  // ── 顶：三块板（两条缝隔开），planks 顺南北（每 0.45 米一块板，缝浅） ──
  const xs: [number, number][] = [];
  let x0 = -HX - EAVE;
  for (const [a, b] of GAPS) {
    xs.push([x0, a]);
    x0 = b;
  }
  xs.push([x0, HX + EAVE]);
  const zd = 2 * (HZ + EAVE);
  // 每块板两半：西半往东抬、东半往西抬，屋脊在板中线上
  const roofGeo = mergeGeometries(
    xs.flatMap(([a, b]) => {
      const w = (b - a) / 2;
      const rise = w * Math.tan(PITCH);
      const len = w / Math.cos(PITCH);
      const y = TOP - ROOF_H / 2 + rise / 2;
      return [
        new THREE.BoxGeometry(len, ROOF_H, zd).rotateZ(PITCH).translate(a + w / 2, y, ROOF_DZ),
        new THREE.BoxGeometry(len, ROOF_H, zd).rotateZ(-PITCH).translate(a + 1.5 * w, y, ROOF_DZ),
      ];
    }),
  ) as THREE.BufferGeometry;
  const roof = new THREE.Mesh(
    roofGeo,
    // 第 3 轮评判后：晒旧的灰褐木（woodWeathered，同出口门的木头；timber 的橙和塔可车并成一团），不加 lightUp —— 两坡落两档
    ctx.mat('woodWeathered', {
      convex: 0,
      elem: { kind: 'planks', space: 'local', seam: 0.4, hi: 0.4, p: [1, 0, 0, 0.45], q: [1, 0, 0, 0] },
    }),
  );
  roof.name = 'roof';
  // 檐板：南北两条（南檐朝镜头 = 一条中档的木边，比顶暗一档）
  const fasciaGeo = mergeGeometries(
    xs.flatMap(([a, b]) =>
      [-1, 1].map((s) =>
        new THREE.BoxGeometry(b - a, 2 * T, T).translate(
          (a + b) / 2,
          TOP - ROOF_H - T,
          ROOF_DZ + s * (HZ + EAVE - T / 2),
        ),
      ),
    ),
  ) as THREE.BufferGeometry;
  const fascia = new THREE.Mesh(fasciaGeo, ctx.mat('timber', { ...face, convex: 0.2 }));
  fascia.name = 'fascia';
  g.add(post, foot, beams, roof, fascia);
  ctx.mats.prepare(g);

  // ── 串灯：沿两条缝的两条檐边各挂一条（南北向、下垂），夜里缝里成两条暖光带 ──
  const hangY = BEAM_Y + BEAM_H - 0.08;
  const wires: THREE.BufferGeometry[] = [];
  const bulbs: THREE.Vector3[] = [];
  const rnd = ctx.rng('food-pergola:zig');
  for (const [a, b] of GAPS)
    for (const x of [a + 0.15, b - 0.15]) {
      const z0 = -POST_Z + 0.35;
      const z1 = POST_Z - 0.35;
      const n = 3;
      for (let k = 0; k < n; k++) {
        const p = new THREE.Vector3(x, hangY, z0 + ((z1 - z0) * k) / n);
        const q = new THREE.Vector3(x, hangY, z0 + ((z1 - z0) * (k + 1)) / n);
        const sl = stringLights(p, q, 0.2 + rnd() * 0.06, 0.55);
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
