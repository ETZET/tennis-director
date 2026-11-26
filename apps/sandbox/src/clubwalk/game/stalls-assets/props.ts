// S9 合伙摊位的升级物件（成长第二层："地方长满"）：钱柜、招牌、串灯、冰柜、桌椅 + 伞、第二个窗口、"休息"的拦板。
// 演出模块（../stalls.ts）在区域建好以后用那个区域的资产上下文（clubfood / clubplaza 的 kit.ctxFor）建，挂进区域的 root。
// 材质规范 v2（docs/lab/2026-11-07-3d-pixel/material-spec.md）：朝镜头的竖直面 lightUp + 低 bands 留中档、小道具 noShadowReceive、
// 木头用 planks 元素、主色只在朝天的面（招牌板、伞面、篷）给亮档；偏移只用整纹素。
// 本地原点 = 落地点中心（y 0 = 地面），+z 朝镜头，单位米。设计纹素 T = 0.09（屏幕上默认 2 个纹素）。
// 只用底表 / 俱乐部表里都有的材质名（wood、timber、metal、ironwork、signPaint、clothWhite、dryGrass、straw、flowerYellow、
// fabricStripe、concrete、counter），主色 accent 由调用的传（餐车院子的 accCoffee / accBurger，广场的 fabricStripe）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Mats, ToonOpts } from '../../../clubsite/render/toon';

/** 区域的资产上下文里用到的那几样（clubfood / clubplaza 的 AssetCtx 都满足） */
export interface PropCtx {
  mats: Mats;
  mat(key: string, extra?: ToonOpts): THREE.MeshToonMaterial;
  rng(stream: string): () => number;
}

/** 朝镜头的竖直面：留中档 */
const SIDE: ToonOpts = { lightUp: 0.55, bands: [-0.45, 0.35], noShadowReceive: true, convex: 0.3, edge: 0.5 };
/** 朝天的主色面：亮档 */
const TOP: ToonOpts = { lightUp: 0.9, bands: [-0.6, 0.2], noShadowReceive: true, convex: 0.2, edge: 0.4 };

const flat = (g: THREE.BufferGeometry) => {
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};
/** 盒子：宽 w（x）× 高 h × 深 d，底面中心在 (x, y, z) */
const B = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  flat(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z));
const mesh = (name: string, geos: THREE.BufferGeometry[], m: THREE.Material) => {
  const o = new THREE.Mesh(geos.length === 1 ? geos[0] : mergeGeometries(geos), m);
  o.name = name;
  return o;
};
const planks = (key: string, ctx: PropCtx, extra: ToonOpts = {}) =>
  ctx.mat(key, { ...SIDE, elem: { kind: 'planks', space: 'local', p: [1, 0, 0, 0.18], seam: 1, hi: 0.5 }, ...extra });

/** 这个东西和它所有的上级都显示着（夜里的灯光圈只给看得见的） */
function shown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** 一箱柠檬（温德尔要的）：木箱 0.52 × 0.24 × 0.36，上面一层柠檬；两手端着（grip 同托盘） */
export function lemonCrate(ctx: PropCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-lemons';
  g.add(mesh('crate', [B(0.52, 0.24, 0.36, 0, 0, 0)], planks('timber', ctx)));
  const lem: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) lem.push(B(0.13, 0.11, 0.12, -0.15 + i * 0.15, 0.22, -0.08 + j * 0.16));
  g.add(mesh('lemons', lem, ctx.mat('flowerYellow', { ...SIDE, lightUp: 0.9, convex: 0.4 })));
  g.userData.grip = { at: [-0.27, 0.14, 0], at2: [0.27, 0.14, 0], axis: [1, 0, 0], up: [0, 1, 0] };
  ctx.mats.prepare(g);
  return g;
}

// ── 钱柜 ───────────────────────────────────────────────────────────
/**
 * 钱柜：一只开着盖的木箱（铁箍、黄铜锁），里面一袋袋的钱（意面热线的"最多 10 袋"）。画大 1.7 倍：箱子 1.3 米宽。
 * 前 6 袋在箱里（顶上看得见袋口）；第 7 袋起堆出箱沿；满了（10 袋）箱盖往后顶开、箱前地上再滚出两袋 → 10 米外看得出"满了"。
 * userData：setBags(n) 0..10；top（袋子堆顶的高度，浮动数字从这里冒）。
 */
export function cashbox(ctx: PropCtx): THREE.Object3D {
  const outer = new THREE.Group();
  outer.name = 's9-cashbox';
  const g = new THREE.Group();
  g.scale.setScalar(CASHBOX_K);
  outer.add(g);
  const W = 0.78;
  const H = 0.44;
  const D = 0.5;
  const wall = 0.06;
  const body = [
    B(W, 0.06, D, 0, 0.04, 0), // 底
    B(W, H, wall, 0, 0.04, D / 2 - wall / 2), // 前
    B(W, H, wall, 0, 0.04, -D / 2 + wall / 2), // 后
    B(wall, H, D - 2 * wall, -W / 2 + wall / 2, 0.04, 0), // 左
    B(wall, H, D - 2 * wall, W / 2 - wall / 2, 0.04, 0), // 右
  ];
  g.add(mesh('box', body, planks('timber', ctx)));
  const feet = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => B(0.08, 0.04, 0.08, (sx * (W - 0.1)) / 2, 0, (sz * (D - 0.1)) / 2)),
  );
  g.add(mesh('feet', feet, ctx.mat('ironwork', { ...SIDE, edge: 0.3 })));
  // 盖子：铰链在箱后上沿；平时往后掀 20° 立着，满了顶开到 60°
  const lid = new THREE.Group();
  lid.position.set(0, H + 0.04, -D / 2);
  const lidMesh = mesh('lid', [B(W + 0.04, 0.4, 0.05, 0, 0, -0.025)], planks('wood', ctx));
  lid.add(lidMesh);
  lid.add(mesh('lid-band', [B(W + 0.05, 0.05, 0.06, 0, 0.3, -0.025)], ctx.mat('ironwork', { ...SIDE, edge: 0.3 })));
  g.add(lid);
  const iron = [
    B(0.05, H + 0.01, 0.012, -W / 2 + 0.16, 0.04, D / 2 + 0.006),
    B(0.05, H + 0.01, 0.012, W / 2 - 0.16, 0.04, D / 2 + 0.006),
    B(W + 0.012, 0.04, 0.012, 0, H, D / 2 + 0.006),
  ];
  g.add(mesh('bands', iron, ctx.mat('ironwork', { ...SIDE, lightUp: 0.4, edge: 0.3, convex: 0 })));
  g.add(mesh('lock', [B(0.1, 0.1, 0.03, 0, H - 0.12, D / 2 + 0.015)], ctx.mat('flowerYellow', { ...SIDE, edge: 0.3 })));

  // 钱袋：袋身 + 扎口 + 袋上一枚金币记号。0–5 箱里，6–9 堆出箱沿，10–11 = 满了以后滚到箱前地上的两袋
  const SLOTS: [number, number, number][] = [
    [-0.22, 0.1, 0.09],
    [0, 0.1, 0.1],
    [0.22, 0.1, 0.08],
    [-0.21, 0.1, -0.1],
    [0.01, 0.1, -0.09],
    [0.22, 0.1, -0.1],
    [-0.14, 0.33, 0.04],
    [0.13, 0.33, 0.03],
    [0.0, 0.33, -0.12],
    [0.0, 0.55, -0.02],
    [-0.3, -0.04, 0.42],
    [0.16, -0.04, 0.5],
  ];
  const sack: THREE.BufferGeometry[] = [];
  const tie: THREE.BufferGeometry[] = [];
  const mark: THREE.BufferGeometry[] = [];
  const off: number[][] = [[0], [0], [0]];
  const cnt = (l: THREE.BufferGeometry[]) => l.reduce((n, q) => n + q.getAttribute('position').count, 0);
  for (const [x, y, z] of SLOTS) {
    sack.push(B(0.2, 0.18, 0.18, x, y, z), B(0.15, 0.04, 0.13, x, y + 0.18, z));
    tie.push(B(0.07, 0.06, 0.07, x, y + 0.22, z));
    mark.push(B(0.08, 0.08, 0.01, x, y + 0.05, z + 0.095));
    off[0].push(cnt(sack));
    off[1].push(cnt(tie));
    off[2].push(cnt(mark));
  }
  const bags = [
    mesh(
      'bags',
      sack,
      ctx.mat('dryGrass', { lightUp: 0.6, bands: [-0.5, 0.3], noShadowReceive: true, convex: 0.4, edge: 0.4 }),
    ),
    mesh('ties', tie, ctx.mat('straw', { ...SIDE, edge: 0.3 })),
    mesh('marks', mark, ctx.mat('flowerYellow', { ...SIDE, lightUp: 0.9, edge: 0.1, convex: 0 })),
  ];
  g.add(...bags);
  const setBags = (n: number) => {
    const k0 = Math.max(0, Math.min(10, Math.round(n)));
    const k = k0 >= 10 ? SLOTS.length : k0;
    bags.forEach((m, i) => {
      m.geometry.setDrawRange(0, off[i][k]);
      m.visible = k > 0;
    });
    lid.rotation.x = k0 >= 10 ? -1.05 : k0 >= 7 ? -0.55 : -0.3;
    outer.userData.bags = k0;
  };
  outer.userData.setBags = setBags;
  outer.userData.top = 0.8 * CASHBOX_K;
  setBags(0);
  ctx.mats.prepare(outer);
  return outer;
}
const CASHBOX_K = 1.7;

// ── 招牌 ───────────────────────────────────────────────────────────
/**
 * 招牌：一根 3.2 米的立柱（水泥墩）顶着一块奶油底的大板（1.7 × 1.05，离地 2.0–3.05），主色的粗边框 + 正中一颗主色的星（不写字），
 * 板顶一盏小灯（夜里亮）。奶油板在暗的车身、柏油前面最跳。板稍往后仰 8°，45° 俯视下落在亮档。
 */
export function sign(ctx: PropCtx, accent: string): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-sign';
  const wood = planks('timber', ctx, { elem: undefined });
  g.add(mesh('post', [B(0.18, 3.1, 0.18, 0, 0, 0)], wood));
  g.add(mesh('foot', [B(0.5, 0.14, 0.5, 0, 0, 0)], ctx.mat('concrete', { ...SIDE, edge: 0.4 })));
  const board = new THREE.Group();
  board.position.set(0, 2.0, 0.12);
  board.rotation.x = -0.14;
  board.add(mesh('board', [B(1.7, 1.05, 0.08, 0, 0, 0)], ctx.mat('signPaint', { ...TOP, lightUp: 0.8, edge: 0.3 })));
  const fr = [
    B(1.7, 0.13, 0.03, 0, 0, 0.05),
    B(1.7, 0.13, 0.03, 0, 0.92, 0.05),
    B(0.13, 1.05, 0.03, -0.785, 0, 0.05),
    B(0.13, 1.05, 0.03, 0.785, 0, 0.05),
  ];
  const star: THREE.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 ? 0.13 : 0.32;
    star.push(new THREE.Vector2(Math.cos(ang) * r, Math.sin(ang) * r));
  }
  const starGeo = flat(new THREE.ShapeGeometry(new THREE.Shape(star)).translate(0, 0.52, 0.06));
  board.add(mesh('frame', [...fr, starGeo], ctx.mat(accent, { ...SIDE, lightUp: 0.8, edge: 0.2, convex: 0 })));
  g.add(board);
  // 板顶一盏灯：白天奶油，夜里亮
  // 方灯：一截短杆 + 0.3 见方的灯箱
  g.add(mesh('lamp-stem', [B(0.06, 0.14, 0.06, 0, 3.1, 0)], ctx.mat('ironwork', { ...SIDE, edge: 0.3 })));
  const lampGeo = [B(0.3, 0.3, 0.3, 0, 3.22, 0)];
  const day = mesh('lamp', lampGeo, ctx.mat('signPaint', { ...SIDE, edge: 0.3 }));
  const lit = mesh(
    'lamp-lit',
    lampGeo.map((q) => q.clone()),
    ctx.mat('flowerYellow', {
      lightUp: 1,
      bands: [-2, -2],
      noShadowReceive: true,
      convex: 0,
      edge: 0.2,
      emissive: 0x1c1404,
    }),
  );
  lit.visible = false;
  g.add(day, lit);
  const wp = new THREE.Vector3();
  g.userData.night = {
    setOn(on: boolean) {
      lit.visible = on;
      day.visible = !on;
    },
    pool(): [number, number, number, number] {
      if (!shown(g)) return [0, 0, 0, 0];
      g.localToWorld(wp.set(0, 0, 0.6));
      return [wp.x, wp.z, 2.0, wp.y + 3.3];
    },
  };
  ctx.mats.prepare(g);
  return g;
}

/**
 * 车前的长篷（"篷布加长、换主色"）：从车身伸出来，x0…x1 宽，里沿 (zIn, yIn) 到外沿 (zOut, yOut)，外沿两根杆落地；
 * 主色 / 奶油相间的条，外沿一圈主色的扇形垂边。朝天 = 亮档（45° 俯视下整块读成主色），双面（投影）。
 */
export function awning(
  ctx: PropCtx,
  accent: string,
  x0: number,
  x1: number,
  zIn: number,
  yIn: number,
  zOut: number,
  yOut: number,
): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-awning';
  const n = Math.max(4, Math.round((x1 - x0) / 0.42));
  const w = (x1 - x0) / n;
  const strips: THREE.BufferGeometry[][] = [[], []];
  const len = Math.hypot(zOut - zIn, yOut - yIn);
  const tilt = Math.atan2(yIn - yOut, zOut - zIn);
  for (let i = 0; i < n; i++) {
    const q = flat(new THREE.BoxGeometry(w, 0.04, len));
    q.rotateX(tilt).translate(x0 + w * (i + 0.5), (yIn + yOut) / 2, (zIn + zOut) / 2);
    strips[i % 2].push(q);
    // 垂边：每条一个往下的小三角（扇形边）
    const v = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x0 + w * i, yOut, zOut + 0.01),
      new THREE.Vector3(x0 + w * (i + 0.5), yOut - 0.2, zOut + 0.01),
      new THREE.Vector3(x0 + w * (i + 1), yOut, zOut + 0.01),
    ]);
    v.computeVertexNormals();
    strips[0].push(v);
  }
  const DS = { ...TOP, side: THREE.DoubleSide, convex: 0.2 };
  g.add(mesh('awning-a', strips[0], ctx.mat(accent, DS)), mesh('awning-b', strips[1], ctx.mat('clothWhite', DS)));
  g.add(
    mesh(
      'poles',
      [B(0.07, yOut, 0.07, x0 + 0.1, 0, zOut - 0.05), B(0.07, yOut, 0.07, x1 - 0.1, 0, zOut - 0.05)],
      ctx.mat('metal', { ...SIDE, edge: 0.3 }),
    ),
  );
  ctx.mats.prepare(g);
  return g;
}

/** 挂在车身上的菜单板：奶油底 0.95 × 0.75，主色的三行（图标式的色块，不写字）、木框 */
export function menuBoard(ctx: PropCtx, accent: string): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-menu';
  g.add(mesh('board', [B(0.95, 0.75, 0.04, 0, 0, 0)], ctx.mat('signPaint', { ...SIDE, lightUp: 0.85, edge: 0.3 })));
  g.add(
    mesh(
      'frame',
      [B(1.03, 0.06, 0.05, 0, -0.03, 0.01), B(1.03, 0.06, 0.05, 0, 0.72, 0.01)],
      ctx.mat('timber', { ...SIDE, edge: 0.3 }),
    ),
  );
  const rows: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 3; r++) {
    rows.push(B(0.16, 0.12, 0.02, -0.3, 0.12 + r * 0.2, 0.025), B(0.42, 0.06, 0.02, 0.1, 0.15 + r * 0.2, 0.025));
  }
  g.add(mesh('rows', rows, ctx.mat(accent, { ...SIDE, lightUp: 0.8, edge: 0.1, convex: 0 })));
  ctx.mats.prepare(g);
  return g;
}

/** 弹出来时的一团尘土：几块沙色方块往外飞、缩小（只是画面）。userData.update(k 0..1) */
export function dust(ctx: PropCtx, r: number): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-dust';
  const m = ctx.mat('sandHigh', { ...SIDE, lightUp: 1, bands: [-2, -2], edge: 0.2, convex: 0 });
  const rnd = ctx.rng('s9-dust');
  const bits: { o: THREE.Mesh; dx: number; dz: number; s: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.5;
    const s = 0.22 + rnd() * 0.2;
    const o = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), m);
    o.castShadow = false;
    g.add(o);
    bits.push({ o, dx: Math.cos(a), dz: Math.sin(a), s: 0.7 + rnd() * 0.6 });
  }
  g.userData.update = (k: number) => {
    for (const b of bits) {
      const d = r * (0.4 + 0.8 * k) * b.s;
      b.o.position.set(b.dx * d, 0.15 + 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.3)) * b.s, b.dz * d);
      b.o.scale.setScalar(Math.max(0.01, 1 - k));
    }
  };
  g.userData.update(0);
  return g;
}

/** 一根木杆（串灯在摊位前的那一头）：0.12 见方、高 h，脚下一块水泥墩 */
export function post(ctx: PropCtx, h: number): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-post';
  g.add(mesh('post', [B(0.12, h, 0.12, 0, 0, 0)], planks('timber', ctx, { elem: undefined })));
  g.add(mesh('foot', [B(0.34, 0.12, 0.34, 0, 0, 0)], ctx.mat('concrete', { ...SIDE, edge: 0.4 })));
  g.add(mesh('cap', [B(0.18, 0.1, 0.18, 0, h, 0)], ctx.mat('ironwork', { ...SIDE, edge: 0.3 })));
  ctx.mats.prepare(g);
  return g;
}

/**
 * 关门：窗口拉下的卷帘（餐车）或盖在推车上的帆布（饮料车）。w × h × d 的板，底面中心在原点；
 * 卷帘 = metal 横条（每 0.1 米一条缝），帆布 = canvas。
 */
export function shutter(ctx: PropCtx, w: number, h: number, d: number, tarp: boolean): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-shutter';
  const m = tarp
    ? ctx.mat('canvas', { ...SIDE, lightUp: 0.7, edge: 0.4 })
    : ctx.mat('metal', {
        ...SIDE,
        lightUp: 0.6,
        edge: 0.4,
        elem: { kind: 'planks', space: 'local', p: [0, 1, 0, 0.1], seam: 1, hi: 0.4 },
      });
  g.add(mesh('shutter', [B(w, h, d, 0, 0, 0)], m));
  // 卷帘顶上的卷轴盒 / 帆布的绑带
  g.add(
    mesh(
      'trim',
      tarp
        ? [B(0.06, h + 0.02, d + 0.02, -w * 0.3, -0.01, 0), B(0.06, h + 0.02, d + 0.02, w * 0.3, -0.01, 0)]
        : [B(w + 0.06, 0.14, d + 0.06, 0, h, 0)],
      ctx.mat('ironwork', { ...SIDE, edge: 0.3 }),
    ),
  );
  ctx.mats.prepare(g);
  return g;
}

// ── 串灯 ───────────────────────────────────────────────────────────
/**
 * 一条串灯：本地 a → b（米，原点 = 物体位置），中间下垂 sag；每 0.5 米一颗灯泡（0.14 见方）。
 * posts：两头各立一根木杆（从地面到 a / b 的高度）。夜里 userData.night.setOn 亮灯（flowerYellow 亮档 + 一点自发光），
 * 地上一圈光（pool，世界坐标）。
 */
export function lights(ctx: PropCtx, a: THREE.Vector3, b: THREE.Vector3, sag = 0.35, posts = false): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-lights';
  const pts: THREE.Vector3[] = [];
  const len = a.distanceTo(b);
  const n = Math.max(2, Math.round(len / 0.25));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  const wire: THREE.BufferGeometry[] = [];
  const bulbs: THREE.Vector3[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    const d = q.clone().sub(p);
    const l = d.length();
    const seg = new THREE.BoxGeometry(0.035, 0.035, l);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, up);
    seg.applyMatrix4(m).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    wire.push(flat(seg));
    if (i % 2 === 1) bulbs.push(q.clone().add(new THREE.Vector3(0, -0.09, 0)));
  }
  g.add(
    mesh(
      'wire',
      wire,
      ctx.mat('ironwork', { lightUp: 1, bands: [-2, -2], noShadowReceive: true, edge: 0.3, convex: 0 }),
    ),
  );
  const bulbGeo = bulbs.map((p) => B(0.14, 0.14, 0.14, p.x, p.y - 0.07, p.z));
  const day = mesh(
    'bulbs',
    bulbGeo,
    ctx.mat('signPaint', { lightUp: 0.8, bands: [-0.5, 0.2], noShadowReceive: true, convex: 0, edge: 0.3 }),
  );
  const lit = mesh(
    'bulbs-lit',
    bulbGeo.map((q) => q.clone()),
    ctx.mat('flowerYellow', {
      lightUp: 1,
      bands: [-2, -2],
      noShadowReceive: true,
      convex: 0,
      edge: 0.2,
      emissive: 0x1c1404,
    }),
  );
  lit.visible = false;
  for (const m of [day, lit]) m.castShadow = false;
  g.add(day, lit);
  if (posts) {
    const pg = [a, b].map((p) => B(0.12, p.y + 0.1, 0.12, p.x, 0, p.z));
    g.add(mesh('posts', pg, planks('timber', ctx, { elem: undefined })));
  }
  const mid = a.clone().lerp(b, 0.5);
  const wp = new THREE.Vector3();
  g.userData.night = {
    setOn(on: boolean) {
      lit.visible = on;
      day.visible = !on;
    },
    pool(): [number, number, number, number] {
      if (!shown(g)) return [0, 0, 0, 0];
      g.localToWorld(wp.copy(mid));
      return [wp.x, wp.z, Math.max(2.2, len * 0.5), wp.y + 0.2];
    },
  };
  // 串灯的线和灯泡都不投影（细线的影子在地上是一串噪点）
  ctx.mats.prepare(g, { cast: false });
  return g;
}

// ── 冰柜 ───────────────────────────────────────────────────────────
/** 卧式冰柜：白柜身 0.92 × 0.72 × 0.56，俱乐部蓝的盖子（朝天亮档），前面一条主色的腰线、把手，四只小轮 */
export function cooler(ctx: PropCtx, accent: string): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-cooler';
  g.add(mesh('body', [B(0.92, 0.64, 0.56, 0, 0.06, 0)], ctx.mat('clothWhite', { ...SIDE, edge: 0.5 })));
  g.add(mesh('lid', [B(0.96, 0.08, 0.6, 0, 0.7, 0)], ctx.mat('counter', { ...TOP, edge: 0.4 })));
  g.add(mesh('stripe', [B(0.92, 0.09, 0.012, 0, 0.42, 0.286)], ctx.mat(accent, { ...SIDE, lightUp: 0.7, edge: 0.2 })));
  g.add(
    mesh(
      'trim',
      [
        B(0.3, 0.05, 0.04, 0, 0.6, 0.3),
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => B(0.08, 0.06, 0.08, sx * 0.38, 0, sz * 0.2))),
      ],
      ctx.mat('ironwork', { ...SIDE, edge: 0.3 }),
    ),
  );
  ctx.mats.prepare(g);
  return g;
}

// ── 桌椅 + 伞 ──────────────────────────────────────────────────────
/** 小圆桌（0.72，木面铁腿）+ 两只方凳 + 一把八片伞（主色 / 奶油相间，⌀ 2.0、顶 2.25） */
export function table(ctx: PropCtx, accent: string, plain = false): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-table';
  // 桌面：八边形
  const top = new THREE.CylinderGeometry(0.36, 0.36, 0.05, 8).translate(0, 0.74, 0);
  g.add(
    mesh(
      'top',
      [flat(top)],
      ctx.mat('wood', {
        ...SIDE,
        lightUp: 0.7,
        elem: { kind: 'planks', space: 'local', p: [1, 0, 0, 0.12], seam: 1, hi: 0.5 },
      }),
    ),
  );
  const iron = [B(0.06, 0.72, 0.06, 0, 0, 0), B(0.4, 0.04, 0.4, 0, 0, 0)];
  // 两只凳子（东西各一）
  for (const sx of [-1, 1]) {
    iron.push(
      B(0.05, 0.42, 0.05, sx * 0.62 - 0.1, 0, -0.1),
      B(0.05, 0.42, 0.05, sx * 0.62 + 0.1, 0, -0.1),
      B(0.05, 0.42, 0.05, sx * 0.62 - 0.1, 0, 0.1),
      B(0.05, 0.42, 0.05, sx * 0.62 + 0.1, 0, 0.1),
    );
  }
  g.add(mesh('iron', iron, ctx.mat('ironwork', { ...SIDE, edge: 0.3 })));
  g.add(
    mesh(
      'seats',
      [-1, 1].map((sx) => B(0.32, 0.06, 0.32, sx * 0.62, 0.42, 0)),
      ctx.mat('timber', { ...SIDE, lightUp: 0.7 }),
    ),
  );
  // 伞杆 + 伞面（8 片三角，主色 / 奶油相间；双面，投影）
  g.add(mesh('pole', [B(0.06, 2.25, 0.06, 0, 0.74, 0)], ctx.mat('metal', { ...SIDE, edge: 0.3 })));
  const R = 1.0;
  const apex = new THREE.Vector3(0, 2.3, 0);
  const rim = 1.95;
  const parts: THREE.BufferGeometry[][] = [[], []];
  for (let i = 0; i < 8; i++) {
    const a0 = ((i + 0.5) / 8) * Math.PI * 2;
    const a1 = ((i + 1.5) / 8) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.sin(a0) * R, rim, Math.cos(a0) * R);
    const p1 = new THREE.Vector3(Math.sin(a1) * R, rim, Math.cos(a1) * R);
    const geo = new THREE.BufferGeometry().setFromPoints([apex, p0, p1]);
    geo.computeVertexNormals();
    parts[i % 2].push(geo);
  }
  const canopy = (key: string, list: THREE.BufferGeometry[]) =>
    mesh(`canopy-${key}`, list, ctx.mat(key, { ...TOP, side: THREE.DoubleSide, convex: 0.25 }));
  // plain = 奶油素面（挨着别的摊的条纹时，别再排一串彩条）
  if (plain) g.add(canopy('clothWhite', [...parts[0], ...parts[1]]));
  else g.add(canopy(accent, parts[0]), canopy('clothWhite', parts[1]));
  ctx.mats.prepare(g);
  return g;
}

// ── 第二个窗口 ─────────────────────────────────────────────────────
/**
 * 多开的一个窗口：一个小售卖亭（柜台 1.3 × 1.0 × 0.62，主色朝镜头的面 + 木台面）+ 两根杆撑一块条纹篷（主色 / 奶油），
 * 台上一台收银机、两只杯子。人手多了一个口子出货（分成涨）。
 */
export function counter(ctx: PropCtx, accent: string, plain = false): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-counter';
  g.add(mesh('body', [B(1.3, 0.96, 0.62, 0, 0, 0)], ctx.mat(accent, { ...SIDE, lightUp: 0.65 })));
  g.add(
    mesh(
      'top',
      [B(1.42, 0.06, 0.74, 0, 0.96, 0.02)],
      ctx.mat('timber', {
        ...SIDE,
        lightUp: 0.8,
        elem: { kind: 'planks', space: 'local', p: [1, 0, 0, 0.18], seam: 1, hi: 0.5 },
      }),
    ),
  );
  g.add(
    mesh(
      'posts',
      [B(0.08, 2.2, 0.08, -0.6, 0, -0.26), B(0.08, 2.2, 0.08, 0.6, 0, -0.26)],
      planks('timber', ctx, { elem: undefined }),
    ),
  );
  // 篷：6 条，往前斜
  const stripes: THREE.BufferGeometry[][] = [[], []];
  for (let i = 0; i < 6; i++) {
    const w = 1.5 / 6;
    const s = flat(new THREE.BoxGeometry(w, 0.04, 0.9));
    s.rotateX(0.32).translate(-0.75 + w * (i + 0.5), 2.1, 0.08);
    stripes[i % 2].push(s);
  }
  // plain = 主色素面的篷
  if (plain) g.add(mesh('awning', [...stripes[0], ...stripes[1]], ctx.mat(accent, { ...TOP })));
  else
    g.add(
      mesh('awning-a', stripes[0], ctx.mat(accent, { ...TOP })),
      mesh('awning-b', stripes[1], ctx.mat('clothWhite', { ...TOP })),
    );
  g.add(mesh('till', [B(0.3, 0.2, 0.24, -0.35, 1.02, -0.05)], ctx.mat('metal', { ...SIDE, edge: 0.4 })));
  g.add(
    mesh(
      'cups',
      [B(0.1, 0.14, 0.1, 0.25, 1.02, 0.1), B(0.1, 0.14, 0.1, 0.42, 1.02, 0.05)],
      ctx.mat('clothWhite', { ...SIDE, edge: 0.3 }),
    ),
  );
  ctx.mats.prepare(g);
  return g;
}

// ── 休息（关门）────────────────────────────────────────────────────
/** 摊主不在：窗口前一副拦板（两副 A 字腿 + 一块红白斜条的横板，1.0 宽、0.8 高） */
export function closedBar(ctx: PropCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 's9-closed';
  const legs: THREE.BufferGeometry[] = [];
  for (const sx of [-0.42, 0.42])
    for (const sz of [-1, 1]) {
      const l = flat(new THREE.BoxGeometry(0.06, 0.86, 0.06));
      l.rotateX(sz * 0.22).translate(sx, 0.42, sz * 0.1);
      legs.push(l);
    }
  g.add(mesh('legs', legs, ctx.mat('timber', { ...SIDE, edge: 0.4 })));
  const strip: THREE.BufferGeometry[][] = [[], []];
  for (let i = 0; i < 5; i++) {
    const w = 1.0 / 5;
    strip[i % 2].push(B(w, 0.2, 0.05, -0.5 + w * (i + 0.5), 0.6, 0));
  }
  g.add(
    mesh('bar-a', strip[0], ctx.mat('fabricStripe', { ...SIDE, lightUp: 0.7, edge: 0.3 })),
    mesh('bar-b', strip[1], ctx.mat('clothWhite', { ...SIDE, lightUp: 0.7, edge: 0.3 })),
  );
  ctx.mats.prepare(g);
  return g;
}
