// 出口靠布局讲（第四轮「让布局说话」，2026-11-28）：每个通到别的图的出口，路上立一道门（assets/exit-gate.ts：两根灰泥门柱 + 木横梁 + 小灯笼），
// 门外露出下一张图的一角（"预告"：球场的灯杆、公交站牌、果岭的小旗、广场的铁灯柱、泳池的遮阳伞……），不写目的地的字。
// 原来出口靠一块"← 到达 · 前台"的纸牌子；现在牌子没了（clubsite/hud/waysign.ts 只剩走近时一个小箭头）。
// 地图数据归 world（map-*.ts）；门和预告放这里按出口算，build.ts 的摆件循环拼在 def.props 后面（同 night-props.ts）。
//
// 默认摆法：门在出口里面 (出口半径 + 1 米) 处，朝向 = 出口 → 最近的入口（那就是路进来的方向）；预告摆在门外两侧。
// 东西向的出口（路横着出画面）镜头从侧面看门只是一根竖线：换成一段木架廊（assets/exit-arbor.ts，两对柱子 + 长梁 + 椽子）。
// 每个出口可以覆盖（TUNE：键 '<图>><去哪>'）：挪门、换成只有两根柱子（台阶口）、不要门（会所的门、更衣棚的门本身就是门）、换预告。
import type { MapDef, Prop } from './mapdef';

type V2 = [number, number];

/** 预告：门的本地坐标（x = 横过路，正 = 出门时的右手边；z = 往门外走多远），资产 id，朝向（相对门） */
interface Tease {
  a: string;
  x: number;
  z: number;
  r?: number;
  s?: number;
  /** r 是图上的绝对朝向（不跟门转）：球场一角的挡风网永远在北边（画面上在场面后面） */
  abs?: boolean;
}

interface Tune {
  /** 门离出口中心多远（米，往图里）；默认 出口半径 + 1 */
  d?: number;
  /** 门再挪一下（本图坐标，米） */
  dx?: number;
  dz?: number;
  /** 门的朝向（弧度，覆盖算出来的）：本地 +z 朝图外 */
  r?: number;
  /** gate = 门；arbor = 一段木架廊（东西向的出口默认）；posts = 只有两根柱子（台阶口）；none = 不要（建筑的门自己就是门） */
  kind?: 'gate' | 'arbor' | 'posts' | 'none';
  /** 预告（不给 = 按去哪张图挑 TEASE） */
  tease?: Tease[];
}

/**
 * 下一张图的"一角"：按去哪张图挑，每张目的地一个全俱乐部独一份、一眼认得的东西（第 2 轮：灯柱、站牌这种本图里也有的不算），
 * 摆在门外一侧（离路 ≥ 2.2 米，不挡路）。x 正 = 出门时的右手边。
 */
const TEASE: Record<string, Tease[]> = {
  // 中心球场：蓝色硬地一角 + 绿挡风网 + 看台顶上那种小旗
  court: [
    { a: 'tease-court', x: 6.2, z: 3.6, abs: true },
    { a: 'flag', x: 4.4, z: 0.6 },
  ],
  // 到达：候车亭（路边的车站只有到达那张图有）
  arrive: [{ a: 'bus-shelter', x: 5, z: 2.2, r: Math.PI / 2 }],
  // 喷泉广场：缩小的棕榈喷泉（池沿 + 水柱）
  plaza: [
    { a: 'plaza:fountain', x: -4.2, z: 2.6, s: 0.42 },
    { a: 'plaza:spray', x: -4.2, z: 2.6, s: 0.42 },
  ],
  // 球场街：红土场一角
  street: [{ a: 'tease-clay', x: 6.2, z: 3.6, abs: true }],
  // 青训场：硬地一角 + 场边的一筐球
  academy: [
    { a: 'tease-court', x: 6.2, z: 3.6, abs: true },
    { a: 'ball-cart', x: 3.4, z: 1.8 },
  ],
  // 果岭：一小块短草 + 小旗
  golf: [{ a: 'tease-green', x: 3.8, z: 2.2 }],
  // 练习场：发球机
  practice: [
    { a: 'tease-court', x: 6.2, z: 3.6, abs: true },
    { a: 'ball-machine', x: 3.4, z: 2 },
  ],
  // 餐车院子（第五轮）：一辆吉事果小推车（芥末黄小篷 + 两个木轮）
  food: [{ a: 'food:churros', x: 3.6, z: 2.4, r: -0.4 }],
  // 会所 1F（第五轮，从餐车院子的拱廊过去）：会所墙脚那种陶罐、一丛三角梅
  lobby: [
    { a: 'pot', x: 3.2, z: 1.6 },
    { a: 'bougainvillea', x: -3.4, z: 2.2 },
  ],
  // 歇脚（泳池）：两张泳池躺椅 + 遮阳伞
  oasis: [
    { a: 'lounger', x: 3.2, z: 1.6 },
    { a: 'lounger', x: 4.2, z: 1.6 },
    { a: 'parasol', x: 3.7, z: 0.2 },
  ],
};

const TUNE: Record<string, Tune> = {
  // 练习场的南口在画面右下（右下三个按钮那儿）：门往图里多挪，落到按钮上面
  'practice>court': { d: 9 },
  // 练习场东桥（第五轮）：门放到桥东头外面的地上（默认的 3 米正好落在桥头，柱子把桥口堵窄）
  'practice>arrive': { d: 1.4 },
  // 餐车院子（第五轮评判：竖屏里看不到两头的木架廊）：架廊挪进院子的东西两沿（东 x 25、西 x 3.6，间距 21.4 米，竖屏一屏装得下）
  // 东口外是中心球场：两面看台顶上那种小旗插在路两边的棕榈台上（原来的"球场一角"落在台上像一块浮着的蓝牌子）
  'food>court': {
    d: 15,
    tease: [
      { a: 'flag', x: 2.6, z: 2.4 },
      { a: 'flag', x: -2.6, z: 3.2 },
    ],
  },
  'food>lobby': { d: 15.6 },
  // 建筑的门：门本身就是出口（会所的拱门、更衣棚的门、大堂的两道门）
  'plaza>lobby': { kind: 'none' },
  'oasis>lobby': { kind: 'none' },
  'lobby>plaza': { kind: 'none' },
  'lobby>oasis': { kind: 'none' },
  // 到达去小镇（第五轮）：公交站、马路路口本身就是"出去的路"，不加门
  'arrive>town': { kind: 'none' },
};

/** 出口 → 门、预告的摆件（本图坐标） */
export function exitProps(def: MapDef): Prop[] {
  const out: Prop[] = [];
  const ents = Object.values(def.entries);
  for (const ex of def.exits) {
    const tune = TUNE[`${def.id}>${ex.to}`] ?? {};
    if (tune.kind === 'none' || def.interior) continue;
    // 路进来的方向：出口 → 最近的入口
    let best: V2 | null = null;
    let bd = Number.POSITIVE_INFINITY;
    for (const e of ents) {
      const d = Math.hypot(e.at[0] - ex.at[0], e.at[1] - ex.at[1]);
      if (d < bd && d > 0.5) {
        bd = d;
        best = e.at;
      }
    }
    if (!best) continue;
    const ux = (best[0] - ex.at[0]) / bd;
    const uz = (best[1] - ex.at[1]) / bd;
    // 往南出画面的出口（门在画面最下面）：门往图里多挪 3.5 米，不让右下三个按钮压住；预告挪到左手边（按钮在右下）
    const south = uz < -0.7;
    const d = tune.d ?? ex.r + (south ? 4.5 : 1);
    const gx = ex.at[0] + ux * d + (tune.dx ?? 0);
    const gz = ex.at[1] + uz * d + (tune.dz ?? 0);
    // 本地 +z 朝图外（= −u）
    const r = tune.r ?? Math.atan2(-ux, -uz);
    // 东西向的出口（镜头从侧面看门）默认是木架廊；南北向的是门
    const kind = tune.kind ?? (Math.abs(ux) > Math.abs(uz) ? 'arbor' : 'gate');
    out.push({ a: `exit-${kind === 'gate' ? 'gate' : kind === 'arbor' ? 'arbor' : 'posts'}`, x: gx, z: gz, r });
    // 本地 (x, z) → 本图：+z = (sin r, cos r)，+x = (cos r, −sin r)
    const c = Math.cos(r);
    const s = Math.sin(r);
    for (const t0 of tune.tease ?? TEASE[ex.to] ?? []) {
      // 往南的出口 r ≈ 0：本地 +x = 画面右边（按钮那边）→ 换到左边；门往里挪了，预告也跟着离门远一点
      const t = south && !tune.tease ? { ...t0, x: -t0.x, z: Math.min(t0.z, 1.5) } : t0;
      out.push({
        a: t.a,
        x: gx + t.x * c + t.z * s,
        z: gz - t.x * s + t.z * c,
        r: t.abs ? (t.r ?? 0) : r + (t.r ?? 0),
        s: t.s,
        block: false,
      });
    }
  }
  return out;
}
