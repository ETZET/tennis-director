// ════════════════════════════════════════════════════════════════════════════════════════
// I · 餐车院子（第五轮新图：照旧小景 clubfood 搬过来；会所 1F 东边、中心球场西边，球员从会所穿过院子去球场）
//   竖屏一屏（拉远 1.2，≈ 21 米宽）从上到下：
//   北边一道 1.6 米的草台（顶上成簇的蒲葵、烟树 = 上沿的框）；台脚下一条 2.4 米的后巷（摊主上下车、补货的路）；
//   一排三辆餐车朝南（焦点：车顶和篷是画面里最饱和的三块色）—— 西头薄荷咖啡车、中间日落橙塔可车（总监能从后门的铁台阶走进去）、
//     东头番茄红窑烤披萨车（窑冒烟）；车前一条安静的碎石带（排队的人站在这里，地上不放东西）；
//   中间：木凉棚（陶砖地，三排长桌，三条串灯从凉棚北梁拉到车顶前沿）= 最大的一块"有人"的地方；
//     西边一列：补货堆 + 手推车、回收台、银色汉堡拖车；东边一列：鲜果水车、冰棍三轮；
//   凉棚南边一条东西向的石板路 = 球员通道：西头穿过会所拱廊（→ 会所 1F），东头穿过棕榈台的豁口（→ 中心球场）；
//     通道北沿的三色回收站（总监倒垃圾），会所东南角墙脚的垃圾袋堆（倒垃圾的终点）；
//   通道南边：三张野餐桌 + 伞、孩子玩沙包投洞的草皮角；西南角奶茶三轮、东南角吉事果车；南沿一条矮灌木带 + 棕榈。
//   边框：西北 = 会所东翼（白灰泥 + 陶土瓦，朝镜头的南墙上两扇拱窗、一丛三角梅），西南、东边 = 1.2 米的棕榈台，北 = 草台，南 = 灌木。
//   层：院子 0（红砂碎石）/ 凉棚陶砖 0.014 / 塔可车车厢 0.84 / 棕榈台 1.2 / 北草台 1.6 / 会所 4.4。
//   坐标：旧 clubfood 的世界坐标平移 (+46, +44.8)（凉棚中心 (−31.5, −28.6) → (14.5, 16.2)），三辆车往两边各让一点。
// ════════════════════════════════════════════════════════════════════════════════════════
import { blob, cluster, type MapDef, type Prop, rect, type Spot, stones, type V2 } from './mapdef';

const PI = Math.PI;
const D = 40;
/** 北草台的南沿（后巷北边）、会所南墙、球员通道 */
const NORTH_Z = 1.6;
const HOUSE_X = 3;
const HOUSE_Z = 17.4;
const SPINE_Z = 24.6;
const SPINE_W = 2.4;
/** 三辆车（朝南，rotY 0）：中心、长、深；车地板 0.85 */
const TRUCK = {
  coffee: { x: 8.2, z: 6.8, len: 4.4, dep: 2.2, vx: -0.3 },
  taco: { x: 14.6, z: 5.2, len: 5.8, dep: 2.4, vx: 0.2 },
  pizza: { x: 21.4, z: 5.6, len: 5.4, dep: 2.4, vx: 1.0 },
} as const;
/** 第 2 轮：三辆车车顶不连成一条线 —— 咖啡车往前（南）、披萨车斜过来朝着凉棚（"2 + 1"） */
const PIZZA_R = -0.25;
const FLOOR = 0.85;
/** 塔可车：车厢壳、过道、后门（世界坐标；车本地 aisle x −2.6…1.2、z −0.6…0.8，door x −2.5…−1.6，见 clubfood/assets/truck-taco.ts） */
const TT = TRUCK.taco;
const TACO = {
  x0: TT.x - 2.9,
  x1: TT.x + 2.9,
  z0: TT.z - 1.2,
  z1: TT.z + 1.2,
  ax0: TT.x - 2.6,
  ax1: TT.x + 1.2,
  az0: TT.z - 0.6,
  az1: TT.z + 0.8,
  dx0: TT.x - 2.5,
  dx1: TT.x - 1.6,
};
/** 凉棚（中心、半宽、半深；第 2 轮换成实心木顶的 assets/food-pergola.ts，柱子在 x 0 / ±4.92、z ±4.85）+ 三排长桌 × 两张 */
// 第 3 轮评判后往南挪 1 米：车前留出排队的空地
const PG = { x: 14.5, z: 17.2, hx: 5.1, hz: 5.2 };
const ROWS = [PG.z - 3, PG.z, PG.z + 3];
const TXS = [PG.x - 2.6, PG.x + 2.6];
const BENCH = 0.65;
const SEAT = 0.46;
/** 第 3 轮：野餐桌"两张 + 一张" —— 西边两张靠近、前后错开 0.8；伞桌单独往东南靠到草舌边（原来三张等距一排） */
const PICNICS: V2[] = [
  [8.6, 28.4],
  [11.6, 29.2],
  [16.4, 30.4],
];
const PIC_BENCH = 0.62;
/** 草皮角（沙包投洞） */
/** 草皮角（第 3 轮：挪到东南角，一条圆边的草舌接上南沿种植台；原来是正中一块直角的绿地毯） */
const LAWN_C: V2 = [20.6, 34.4];
const LAWN = { x0: LAWN_C[0] - 4.6, x1: LAWN_C[0] + 4.6, z0: LAWN_C[1] - 2.6, z1: LAWN_C[1] + 2.6 };

/** 球员通道的中心线（西 → 东，中段往南弯 1 米） */
const SPINE: V2[] = [
  [-20, SPINE_Z],
  [2, SPINE_Z],
  [8, SPINE_Z + 0.6],
  [14.6, SPINE_Z + 1.0],
  [21, SPINE_Z + 0.5],
  [27, SPINE_Z],
  [50, SPINE_Z],
];

/** 本地偏移按摆件的朝向转到图上（rotation.y = r：本地 +z → (sin r, cos r)） */
const at = (x: number, z: number, r: number, dx: number, dz: number): V2 => [
  Math.round((x + dx * Math.cos(r) + dz * Math.sin(r)) * 100) / 100,
  Math.round((z - dx * Math.sin(r) + dz * Math.cos(r)) * 100) / 100,
];

/** 窗口里的摊主（车本地 vx，站在窗后 0.25 米，y = 车地板） */
const vendor = (t: { x: number; z: number; dep: number; vx: number }, v: number): Prop => ({
  a: 'player',
  x: t.x + t.vx,
  z: t.z + t.dep / 2 - 0.25,
  y: FLOOR,
  r: 0,
  pose: 'idle',
  v,
  block: false,
});

// 小推车：位置 + 朝向
const BURGER = { x: 5.6, z: 19.4, r: 0.22 };
const AGUA = { x: 22.2, z: 10.4, r: -0.5 };
const PALETA = { x: 22.6, z: 15.8, r: -0.75 };
const BOBA = { x: 5.4, z: 30.6, r: -0.35 };
const CHURRO = { x: 25.4, z: 30.2, r: -0.5 };

const trucks: Prop[] = [
  // 主角：一排三辆车（塔可车不按包围盒挡路：车厢里能走，壳在 noWalk 里）
  { a: 'food:coffee', x: TRUCK.coffee.x, z: TRUCK.coffee.z },
  { a: 'food:taco', x: TT.x, z: TT.z, block: false },
  { a: 'food:pizza', x: TRUCK.pizza.x, z: TRUCK.pizza.z, r: PIZZA_R },
  vendor(TRUCK.coffee, 1),
  vendor(TRUCK.taco, 3),
  {
    ...vendor(TRUCK.pizza, 2),
    x: at(TRUCK.pizza.x, TRUCK.pizza.z, PIZZA_R, 1.0, 0.95)[0],
    z: at(TRUCK.pizza.x, TRUCK.pizza.z, PIZZA_R, 1.0, 0.95)[1],
    r: PIZZA_R,
  },
  // 塔可和披萨之间一摞箱子（咖啡和塔可之间空着 = 去后巷的小道）
  { a: 'food:supply', x: 17.9, z: 4.2, v: 2, s: 0.8 },
  // 串灯：凉棚北梁（y 2.82）往北拉到车顶前沿（默认往 −z 4.5 米，放到 1.15 倍：凉棚南挪了 1 米）
  ...[11.2, 13.65, 17.7].map(
    (x): Prop => ({ a: 'food:festoon', x, z: PG.z - PG.hz + 0.2, y: 0.32, s: 1.15, block: false, noCast: true }),
  ),
  // 排队：塔可车窗口两个、咖啡车一个（斜着往西南排）
  { a: 'player', x: 14.7, z: 7.3, r: PI + 0.2, pose: 'idle', v: 1 },
  { a: 'player', x: 14.0, z: 8.1, r: PI + 0.2, pose: 'idle', v: 3 },
  { a: 'kid', x: 13.5, z: 8.6, r: PI + 0.3, pose: 'idle', v: 2 },
  { a: 'player', x: 21.7, z: 8.2, r: PI - 0.25, pose: 'idle', v: 0 },
];

const westCol: Prop[] = [
  // 补货堆 + 手推车（会所东墙下）
  { a: 'food:supply', x: 4.4, z: 9.0, v: 0 },
  { a: 'food:hand-truck', x: 3.7, z: 10.9, r: 0.4 },
  // 回收台（正面朝东对着凉棚）
  { a: 'food:tray-return', x: 5.8, z: 12.6, r: PI / 2 - 0.2 },
  // 银色汉堡拖车 + 车里的厨师 + 窗口一个人
  { a: 'food:burger', x: BURGER.x, z: BURGER.z, r: BURGER.r },
  {
    a: 'player',
    x: at(BURGER.x, BURGER.z, BURGER.r, 0.25, 0.9)[0],
    z: at(BURGER.x, BURGER.z, BURGER.r, 0.25, 0.9)[1],
    y: 0.7,
    r: BURGER.r,
    pose: 'idle',
    v: 0,
    block: false,
  },
  // 会所东南角墙脚：倒垃圾的地方（扎好的垃圾袋堆着）
  { a: 'food:trash-bag', x: 1.2, z: 18.2, r: 0.4 },
  { a: 'food:trash-bag', x: 2.0, z: 18.5, r: -0.6, s: 0.9 },
  { a: 'food:trash-bag', x: 1.5, z: 18.9, r: 1.3, s: 0.8 },
  // 球员通道北沿：三色回收站
  { a: 'food:bins', x: 6.8, z: 22.6 },
];

const eastCol: Prop[] = [
  // 鲜果水车 + 摊主
  { a: 'food:agua', x: AGUA.x, z: AGUA.z, r: AGUA.r },
  {
    a: 'player',
    x: at(AGUA.x, AGUA.z, AGUA.r, -0.7, -0.85)[0],
    z: at(AGUA.x, AGUA.z, AGUA.r, -0.7, -0.85)[1],
    r: AGUA.r,
    pose: 'idle',
    v: 4,
  },
  // 冰棍三轮 + 摊主 + 一个买冰棍的孩子
  { a: 'food:paletas', x: PALETA.x, z: PALETA.z, r: PALETA.r },
  {
    a: 'player',
    x: at(PALETA.x, PALETA.z, PALETA.r, 1.0, -0.35)[0],
    z: at(PALETA.x, PALETA.z, PALETA.r, 1.0, -0.35)[1],
    r: PALETA.r,
    pose: 'idle',
    v: 2,
  },
  { a: 'kid', x: 21.3, z: 16.9, r: PI + PALETA.r, pose: 'idle', v: 1 },
];

const pergola: Prop[] = [
  { a: 'food-pergola', x: PG.x, z: PG.z, block: false },
  // 三排长桌（每排两张）
  ...ROWS.flatMap((z) => TXS.map((x): Prop => ({ a: 'food:long-table', x, z }))),
  // 坐着吃饭的人：北凳面朝镜头、南凳背对
  {
    a: 'player',
    x: TXS[0] - 1,
    z: ROWS[0] - BENCH,
    pose: 'sip',
    prop: 'cup',
    seat: [SEAT + 0.02, 0],
    v: 0,
    block: false,
  },
  { a: 'player', x: TXS[0] + 0.6, z: ROWS[0] + BENCH, r: PI, pose: 'sit', seat: [SEAT + 0.02, 0], v: 2, block: false },
  { a: 'player', x: TXS[1] + 0.4, z: ROWS[1] - BENCH, pose: 'sit', seat: [SEAT + 0.02, 0], v: 3, block: false },
  { a: 'kid', x: TXS[1] - 0.7, z: ROWS[1] - BENCH, pose: 'sit', seat: [SEAT + 0.02, 0], v: 0, block: false },
  { a: 'coach', x: TXS[0] - 0.3, z: ROWS[2] - BENCH, pose: 'sip', prop: 'cup', seat: [SEAT + 0.02, 0], block: false },
  { a: 'player', x: TXS[1] + 1.2, z: ROWS[2] + BENCH, r: PI, pose: 'sit', seat: [SEAT + 0.02, 0], v: 1, block: false },
  // 桌上的托盘（吃到一半的塔可、披萨）
  { a: 'food:tray', x: TXS[0] - 0.9, z: ROWS[0] - 0.15, y: 0.76, v: 0, block: false },
  { a: 'food:tray', x: TXS[1] + 0.4, z: ROWS[1] - 0.2, y: 0.76, v: 1, block: false },
  { a: 'food:tray', x: TXS[1] + 1.1, z: ROWS[2] + 0.2, y: 0.76, v: 2, block: false },
];

const south: Prop[] = [
  // 野餐桌 + 伞（西、东收起的薄荷伞，中间撑开的芥末黄伞）；一家人在中间那张
  // 西边两张收着薄荷伞；东南那张撑一把米白伞（一家人坐在伞下）
  ...PICNICS.flatMap(([x, z], i): Prop[] => [
    { a: 'food:picnic', x, z },
    i === 2 ? { a: 'parasol', x, z, v: 0, block: false } : { a: 'food:umbrella', x, z, v: 2, block: false },
  ]),
  {
    a: 'player',
    x: PICNICS[2][0] - 0.4,
    z: PICNICS[2][1] - PIC_BENCH,
    pose: 'sip',
    prop: 'cup',
    seat: [0.48, 0],
    v: 4,
    block: false,
  },
  {
    a: 'player',
    x: PICNICS[2][0] + 0.5,
    z: PICNICS[2][1] + PIC_BENCH,
    r: PI,
    pose: 'sit',
    seat: [0.48, 0],
    v: 3,
    block: false,
  },
  { a: 'food:tray', x: PICNICS[0][0], z: PICNICS[0][1], y: 0.74, v: 3, block: false },
  // 草皮角：沙包投洞（两个孩子，一个扔、一个等着捡）
  { a: 'food:lawn-games', x: LAWN_C[0], z: LAWN_C[1], block: false },
  { a: 'kid', x: LAWN_C[0] - 4.2, z: LAWN_C[1] + 0.5, r: PI / 2, pose: 'idle', v: 1 },
  { a: 'kid', x: LAWN_C[0] + 2.5, z: LAWN_C[1] + 1.2, r: -PI / 2 - 0.3, pose: 'idle', v: 2 },
  // 西南角奶茶三轮、东南角吉事果车（+ 摊主）
  { a: 'food:boba', x: BOBA.x, z: BOBA.z, r: BOBA.r },
  {
    a: 'player',
    x: at(BOBA.x, BOBA.z, BOBA.r, 0.72, -0.95)[0],
    z: at(BOBA.x, BOBA.z, BOBA.r, 0.72, -0.95)[1],
    r: BOBA.r + PI,
    pose: 'idle',
    v: 1,
  },
  { a: 'food:churros', x: CHURRO.x, z: CHURRO.z, r: CHURRO.r },
  {
    a: 'player',
    x: at(CHURRO.x, CHURRO.z, CHURRO.r, 0.2, -0.8)[0],
    z: at(CHURRO.x, CHURRO.z, CHURRO.r, 0.2, -0.8)[1],
    r: CHURRO.r,
    pose: 'idle',
    v: 3,
  },
  // 球员从会所往球场走（通道上）
  { a: 'player', x: 4.6, z: SPINE_Z + 0.3, r: PI / 2, pose: 'walk', prop: 'racket', v: 0 },
];

const house: Prop[] = [
  // 会所东翼的南墙（朝镜头）：两扇拱窗、一丛三角梅、一棵树池里的小棕榈
  { a: 'arch-window', x: -6.4, z: HOUSE_Z, y: 0.9, block: false },
  { a: 'arch-window', x: -1.8, z: HOUSE_Z, y: 0.9, block: false },
  { a: 'bougainvillea', x: 0.6, z: HOUSE_Z + 0.15, block: false },
  { a: 'pot', x: 2.6, z: HOUSE_Z + 0.6, v: 1 },
];

/** 边框：北草台、西南 / 东棕榈台、南边的灌木带 */
const frame: Prop[] = [
  // 北草台顶（画面上沿的框）。第 2 轮：并成两大簇（西北、东北）+ 中间一小团矮的，簇和簇之间空着；
  // 高的蒲葵只放在三辆车的两头或离车 ≥ 9 米（正后面的树影中午落在车顶上，焦点就灭了：第 1 轮披萨车整辆在影子里）
  ...cluster('fan-palm', 2.4, -1.8, [
    [0, 0, 1.1],
    [-2.6, 1, 0.75],
  ]),
  ...cluster(
    'fan-palm',
    7.4,
    -7.2,
    [
      [0, 0, 1.15],
      [3, 1.2, 0.8],
      [-2.8, 1.6, 0.9],
      [1.2, -2.6, 1],
    ],
    { v0: 2 },
  ),
  ...cluster('creosote', 7.6, -0.4, [
    [0, 0, 0.9],
    [1.6, 0.3, 0.65],
    [0.6, -1.4, 0.7],
  ]),
  // 会所后花园（西北）：棕榈 + 烟树成两簇
  ...cluster(
    'fan-palm',
    -6.4,
    5.4,
    [
      [0, 0, 1.2],
      [2.8, 1.6, 0.8],
      [-2.4, 2.6, 0.95],
    ],
    { v0: 1 },
  ),
  ...cluster('smoke-tree', -11, -1, [
    [0, 0, 1.1],
    [3.4, 2, 0.85],
  ]),
  ...cluster('agave', -1.2, 9.4, [
    [0, 0, 0.9],
    [1.2, 0.8, 0.65],
  ]),
  // 中间一小团矮的（塔可车正后面）
  ...cluster('rocks', 15.8, -1.8, [
    [0, 0, 1.1],
    [1.4, 0.8, 0.7],
  ]),
  ...cluster('brittlebush', 13.8, -0.6, [
    [0, 0, 0.8],
    [-1.2, 0.5, 0.6],
  ]),
  // 东北大簇
  ...cluster(
    'fan-palm',
    28.8,
    -1.4,
    [
      [0, 0, 1.15],
      [2.8, 1, 0.7],
      [5.4, -0.6, 0.85],
    ],
    { v0: 1 },
  ),
  ...cluster(
    'fan-palm',
    21.8,
    -7.2,
    [
      [0, 0, 1.1],
      [2.8, 1.2, 0.8],
      [-2.4, 1.6, 0.9],
    ],
    { v0: 0 },
  ),
  ...cluster('smoke-tree', 26.4, -9.4, [
    [0, 0, 1],
    [-3.6, -1.6, 0.8],
  ]),
  ...cluster('palo-verde', 35, -4, [
    [0, 0, 1.1],
    [3.6, 2.4, 0.8],
  ]),
  ...cluster('brittlebush', 23.6, -0.4, [
    [0, 0, 0.85],
    [1.4, 0.4, 0.65],
  ]),
  // 东棕榈台（北段）：会所以外最密的一边
  ...cluster(
    'fan-palm',
    29.4,
    8,
    [
      [0, 0, 1.15],
      [2.6, 2.4, 0.75],
      [0.4, 5, 0.9],
    ],
    { v0: 2 },
  ),
  ...cluster('smoke-tree', 36, 12, [
    [0, 0, 1.1],
    [2.4, 3.6, 0.8],
  ]),
  // 东口北边只放矮的（棕榈的树冠在 45° 俯视下往南盖 5～6 米，会盖住通道和刚进来的总监）
  ...cluster('agave', 29.4, 19.6, [
    [0, 0, 1],
    [1.4, 0.8, 0.7],
    [0.4, -1.2, 0.6],
  ]),
  ...cluster('brittlebush', 32.4, 17.2, [
    [0, 0, 0.9],
    [1.2, 1, 0.7],
  ]),
  // 东棕榈台（南段）
  ...cluster(
    'fan-palm',
    34.4,
    35.6,
    [
      [0, 0, 1.1],
      [2.6, 2, 0.8],
      [0.2, 4.6, 0.65],
    ],
    { v0: 1 },
  ),
  ...cluster('palo-verde', 37, 33, [[0, 0, 1.05]]),
  ...cluster('agave', 28.4, 37.6, [
    [0, 0, 0.8],
    [1.3, 0.7, 0.6],
  ]),
  // 西南棕榈台
  ...cluster(
    'fan-palm',
    -2.6,
    34.6,
    [
      [0, 0, 1.15],
      [-2.6, 2.2, 0.8],
      [0.6, 4.4, 0.7],
    ],
    { v0: 2 },
  ),
  ...cluster('smoke-tree', -9, 33, [
    [0, 0, 1.1],
    [3, 2.6, 0.8],
  ]),
  // 南沿的种植台（近处，只放矮的：树冠会盖住草皮角）。第 2 轮：两大一小三簇、2～3 个尺寸，簇和簇之间空着（原来一排一样大的等距排开）
  ...cluster('creosote', 3.2, 39.4, [
    [0, 0, 1.1],
    [2.4, 0.9, 0.8],
    [-1.6, 1.6, 0.65],
    [1.2, 2.8, 0.9],
  ]),
  ...cluster('rocks', 6.6, 41.6, [
    [0, 0, 1.3],
    [1.6, 0.9, 0.8],
  ]),
  ...cluster('agave', 14.2, 40.6, [
    [0, 0, 0.9],
    [1.3, 0.7, 0.6],
  ]),
  ...cluster('brittlebush', 21.6, 39.4, [
    [0, 0, 1.1],
    [1.8, 0.7, 0.8],
    [3.4, 1.8, 1],
    [0.6, 2.4, 0.65],
  ]),
  ...cluster('creosote', 25.8, 42, [
    [0, 0, 1.1],
    [-1.8, 1.4, 0.75],
  ]),
  // 院子里稀的几样：咖啡车西头一棵小龙舌兰、东南草皮角边一块石头
  { a: 'agave', x: 4.2, z: 5.6, s: 0.7 },
  { a: 'rocks', x: 25.2, z: 35.6, s: 0.8, v: 1 },
];

/** 凉棚柱子：6 根，0.36 米见方不让走 */
const posts = [-4.92, 0, 4.92].flatMap((dx) =>
  [-4.85, 4.85].map((dz) => rect(PG.x + dx - 0.18, PG.z + dz - 0.18, PG.x + dx + 0.18, PG.z + dz + 0.18)),
);

/** 坐的位置：长桌两边的长凳、野餐桌两边（没摆人的那头 life 会补人坐） */
const seats: Spot[] = [
  ...ROWS.flatMap((z, i) =>
    TXS.flatMap((x, j): Spot[] => [
      {
        id: `table-${i}${j}n`,
        kind: 'rest',
        at: [x + 1.3, z - BENCH],
        yaw: 0,
        seat: SEAT,
        note: '长桌北凳（面朝镜头）',
      },
      { id: `table-${i}${j}s`, kind: 'rest', at: [x - 1.3, z + BENCH], yaw: PI, seat: SEAT, note: '长桌南凳' },
    ]),
  ),
  ...PICNICS.flatMap(([x, z], i): Spot[] =>
    i === 2
      ? []
      : [{ id: `picnic-${i}`, kind: 'rest', at: [x - 0.4, z - PIC_BENCH], yaw: 0, seat: 0.46, note: '野餐桌' }],
  ),
];

export const food: MapDef = {
  id: 'food',
  name: '餐车院子',
  W: 28,
  D,
  view: { x0: -15, x1: 43, z0: -3, z1: D + 2 },
  portraitZoom: 1.2,
  plates: [
    { id: 'ground', pts: rect(-30, -16, 60, 70), h: 0, top: 'floor', el: 'floor', wall: 'none', smooth: 0 },
    // 院子：暖一点的红砂碎石一整块（clubfood 的 yardGranite）
    {
      id: 'yard',
      pts: rect(HOUSE_X - 2, NORTH_Z, 27, D - 2.4),
      h: 0.01,
      top: 'yardGranite',
      el: 'path',
      wall: 'none',
      smooth: 0,
    },
    // 孩子的草皮角
    {
      id: 'lawn',
      pts: [
        ...blob(LAWN_C[0], LAWN_C[1], 4.6, 2.6, 12, [0.05, -0.08, 0.1, 0, -0.06, 0.08, -0.04, 0.06, 0, -0.1, 0.05, 0]),
      ],
      h: 0.018,
      top: 'turf',
      el: 'turf',
      wall: 'none',
      smooth: 1.2,
    },
    // 塔可车车厢里的过道（0.84，后门的铁台阶上来；车壳在 noWalk 里）
    {
      id: 'taco-floor',
      pts: rect(TACO.ax0, TACO.z0, TACO.ax1, TACO.az1),
      h: 0.84,
      top: 'woodWeathered',
      el: 'none',
      wall: 'none',
      smooth: 0,
      cast: false,
    },
    // 北草台（后巷北边，1.6 米，朝镜头的崖 = 车顶后面一条暗带）
    {
      id: 'north',
      // 第 2 轮：台沿前后错开 ±0.5 米（原来是一条直尺暗带）
      pts: [
        [HOUSE_X, -16],
        [60, -16],
        [60, NORTH_Z + 0.2],
        [31, NORTH_Z - 0.2],
        [26, NORTH_Z - 0.8],
        [20.4, NORTH_Z + 0.2],
        [17.4, NORTH_Z - 0.9],
        [12, NORTH_Z - 0.9],
        // 咖啡车背后往前凸 1 米（车往南挪了）
        [10.4, NORTH_Z + 1.0],
        [5.4, NORTH_Z + 1.0],
        [HOUSE_X, NORTH_Z - 0.2],
      ],
      h: 2.6,
      top: 'turf',
      el: 'turf',
      wall: 'bluff',
      smooth: 1,
    },
    // 东棕榈台：北段、南段（中间 z 22.8…26.4 给球员通道 → 中心球场）
    {
      id: 'east-n',
      pts: [
        [27, NORTH_Z],
        [60, NORTH_Z],
        [60, 22.6],
        [32, 22.8],
        [27.6, 22.6],
        [26.8, 14],
      ],
      h: 1.2,
      top: 'turf',
      el: 'turf',
      wall: 'bluff',
      smooth: 1.1,
    },
    {
      id: 'east-s',
      pts: [
        [27.6, 26.6],
        [32, 26.4],
        [60, 26.6],
        [60, 70],
        [26.8, 70],
        [27.2, 36],
      ],
      h: 1.2,
      top: 'turf',
      el: 'turf',
      wall: 'bluff',
      smooth: 1.1,
    },
    // 西南棕榈台（会所拱廊南边）
    {
      id: 'west-s',
      pts: [
        [-30, 26.8],
        [-4, 26.6],
        [0.8, 27.2],
        [1.2, 34],
        [0.4, 70],
        [-30, 70],
      ],
      h: 1.2,
      top: 'turf',
      el: 'turf',
      wall: 'bluff',
      smooth: 1.1,
    },
    // 南沿的种植台（0.5 米，矮灌木一整条：近处的框，不留一片空沙）
    {
      id: 'south',
      pts: [
        [-30, D - 2],
        [6, D - 2.2],
        [16, D - 1.8],
        [27, D - 2.2],
        [60, D - 2],
        [60, 80],
        [-30, 80],
      ],
      h: 0.5,
      top: 'turf',
      el: 'turf',
      wall: 'bluff',
      smooth: 1.2,
    },
    // 会所东翼（西北的框）：白灰泥墙、陶土瓦顶，南墙朝镜头
    // 第 2 轮：会所东翼只留南边一进（4.8 米深的瓦顶 + 朝镜头的白墙），北边是会所的后花园（1.6 米的草台 + 棕榈，接北草台）——
    // 横屏原来西北是一整块平涂的瓦顶（占屏 15%）
    {
      id: 'house-garden',
      pts: rect(-30, -16, HOUSE_X, HOUSE_Z - 4.8),
      h: 1.6,
      top: 'turf',
      el: 'turf',
      wall: 'bluff',
      smooth: 0,
    },
    {
      id: 'house',
      pts: rect(-30, HOUSE_Z - 4.8, HOUSE_X, HOUSE_Z),
      h: 4.4,
      top: 'roofClay',
      wall: 'stucco',
      smooth: 0,
    },
  ],
  strips: [
    // 球员通道：会所拱廊 → 院子 → 棕榈台的豁口。第 2 轮：偏冷的灰米大石板（不再是比沙亮一点的直尺横带）、两边一道暗边、中段往南缓缓弯一下
    {
      id: 'spine-edge',
      pts: SPINE,
      w: SPINE_W + 0.3,
      mat: 'stepStone',
      el: 'none',
      lift: 0.008,
    },
    {
      id: 'spine',
      pts: SPINE,
      w: SPINE_W,
      mat: 'poolStone',
      el: 'flag',
      main: true,
    },
    // 支路：通道 → 草皮角、奶茶三轮
    stones('to-lawn', [
      [12.4, 26.2],
      [12, 29.8],
      [11.6, 31],
    ]),
    stones('to-boba', [
      [6.2, 26.2],
      [5.6, 28],
    ]),
  ],
  stairs: [
    // 塔可车后门的铁台阶（当一段坡走：0 → 0.84 用 1.6 米，A* 每格高差 ≤ 0.16）
    {
      id: 'taco-steps',
      x0: TACO.dx0,
      x1: TACO.dx1,
      z0: TACO.z0 - 1.6,
      z1: TACO.z0,
      axis: 'z',
      h0: 0,
      h1: 0.84,
      kind: 'stairs',
      tread: 'stepStone',
    },
  ],
  courts: [],
  props: [...trucks, ...westCol, ...eastCol, ...pergola, ...south, ...house, ...frame],
  noWalk: [
    // 塔可车的壳（过道和后门以外）
    rect(TACO.x0, TACO.z0, TACO.dx0, TACO.az0),
    rect(TACO.dx1, TACO.z0, TACO.x1, TACO.az0),
    rect(TACO.x0, TACO.az0, TACO.ax0, TACO.z1),
    rect(TACO.ax0, TACO.az1, TACO.x1, TACO.z1),
    rect(TACO.ax1, TACO.az0, TACO.x1, TACO.az1),
    ...posts,
    // 会所拱廊北边、南边的墙脚（拱廊只留通道那一截）
    rect(-30, HOUSE_Z, -1, SPINE_Z - 2),
    // 南边的灌木带
    rect(-30, D - 2.4, 60, 80),
  ],
  exits: [
    // 西：会所拱廊 → 会所 1F（house 代理的 lobby 东墙门，entry fromFood）
    { to: 'lobby', entry: 'fromFood', at: [-12, SPINE_Z], r: 2 },
    // 东：球员通道 → 中心球场（西口）
    { to: 'court', entry: 'fromFood', at: [40, SPINE_Z], r: 2 },
  ],
  entries: {
    // 第 3 轮：两头的木架廊挪进院子边（东 x 25、西 x 3.6，间距 21.4 米 = 竖屏一屏装得下），落点在架廊里面 1.8 米
    fromHouse: { at: [5.4, SPINE_Z], yaw: PI / 2 },
    fromLobby: { at: [5.4, SPINE_Z], yaw: PI / 2 },
    fromCourt: { at: [23.2, SPINE_Z], yaw: -PI / 2 },
  },
  start: { at: [23.2, SPINE_Z], yaw: -PI / 2 },
  // 第 3 轮：东北那块云影在横屏里读成一块飘着的灰绿平涂，去掉
  clouds: [],
  shot: { port: [14.5, 14], land: [14, 18] },
  spots: [
    { id: 'door-west', kind: 'door', at: [-6, SPINE_Z], yaw: PI / 2, note: '会所拱廊（← 会所 1F）' },
    { id: 'door-east', kind: 'door', at: [34, SPINE_Z], yaw: -PI / 2, note: '球员通道东头（← 中心球场）' },
    // 点餐窗口（排队的队头，往南排）
    {
      id: 'coffee-window',
      kind: 'queue',
      at: [TRUCK.coffee.x - 0.3, TRUCK.coffee.z + 1.9],
      yaw: PI,
      note: '咖啡车窗口',
    },
    { id: 'taco-window', kind: 'queue', at: [TT.x + 0.1, 7.3], yaw: PI, note: '塔可车窗口' },
    {
      id: 'pizza-window',
      kind: 'queue',
      at: at(TRUCK.pizza.x, TRUCK.pizza.z, PIZZA_R, 0.75, 2.0),
      yaw: PI + PIZZA_R,
      note: '披萨车窗口',
    },
    {
      id: 'burger-window',
      kind: 'queue',
      at: at(BURGER.x, BURGER.z, BURGER.r, 0.25, 2.05),
      yaw: PI + BURGER.r,
      note: '汉堡拖车翻板窗',
    },
    { id: 'agua', kind: 'queue', at: at(AGUA.x, AGUA.z, AGUA.r, -0.25, 0.95), yaw: PI + AGUA.r, note: '鲜果水' },
    {
      id: 'paleta',
      kind: 'queue',
      at: at(PALETA.x, PALETA.z, PALETA.r, -0.42, 0.95),
      yaw: PI + PALETA.r,
      note: '冰棍三轮的冷柜前',
    },
    {
      id: 'boba',
      kind: 'queue',
      at: at(BOBA.x, BOBA.z, BOBA.r, -0.08, 1.47),
      yaw: PI + BOBA.r,
      note: '奶茶三轮的台面前',
    },
    {
      id: 'churro',
      kind: 'queue',
      at: at(CHURRO.x, CHURRO.z, CHURRO.r, -0.2, 0.9),
      yaw: PI + CHURRO.r,
      note: '吉事果车的玻璃柜前',
    },
    ...seats,
    {
      id: 'lawn-throw',
      kind: 'play',
      at: [LAWN_C[0] - 4.2, LAWN_C[1] + 0.5],
      yaw: PI / 2,
      note: '草皮角：扔沙包的孩子',
    },
    { id: 'lawn-watch', kind: 'watch', at: [LAWN.x0 - 0.4, LAWN_C[1] - 0.6], yaw: PI / 2, note: '草皮角西沿站着看' },
    { id: 'spine-watch', kind: 'watch', at: [22.4, SPINE_Z + 1.6], yaw: -PI / 2, note: '通道边看球员出场' },
    // 总监的活（chores.ts 认 id 的前缀）
    { id: 'bins', kind: 'work', at: [6.8, SPINE_Z - 1.2], yaw: PI, note: '回收站前（倒垃圾：换袋子）' },
    { id: 'trash-drop', kind: 'work', at: [2.0, 19.6], yaw: PI, note: '会所东南角墙脚的垃圾袋堆（扔垃圾）' },
    {
      id: 'tray-return',
      kind: 'work',
      at: at(5.8, 12.6, PI / 2 - 0.2, 0, 0.9),
      yaw: -PI / 2 - 0.2,
      note: '回收台（放回托盘）',
    },
    ...ROWS.map(
      (z, i): Spot => ({
        id: `tray-${i}`,
        kind: 'work',
        at: [PG.x, z + 1.1],
        yaw: PI,
        note: '长桌之间的过道（收托盘）',
      }),
    ),
    { id: 'tray-picnic', kind: 'work', at: [PICNICS[0][0], PICNICS[0][1] + 1.2], yaw: PI, note: '野餐桌（收托盘）' },
    { id: 'supply', kind: 'work', at: [4.6, 10.4], yaw: PI, note: '补货堆（装箱）' },
    {
      id: 'restock-coffee',
      kind: 'work',
      at: [TRUCK.coffee.x - 0.8, NORTH_Z + 1.4],
      yaw: PI,
      note: '咖啡车背后（补货）',
    },
    { id: 'restock-taco', kind: 'work', at: [TT.x + 1.6, NORTH_Z + 1.4], yaw: PI, note: '塔可车背后（补货）' },
    {
      id: 'restock-pizza',
      kind: 'work',
      at: at(TRUCK.pizza.x, TRUCK.pizza.z, PIZZA_R, 0.4, -2.3),
      yaw: PI,
      note: '披萨车背后（补货）',
    },
    {
      id: 'taco-help',
      kind: 'work',
      at: [TT.x - 1.2, TT.z + 0.75],
      yaw: 0,
      note: '塔可车里窗口后面（高峰帮忙出餐，车地板 0.84）',
    },
  ],
  walks: [
    { name: '东口 → 塔可车窗口', from: [23.2, SPINE_Z], to: [TT.x, 8.2] },
    { name: '东口 → 凉棚中间', from: [23.2, SPINE_Z], to: [PG.x, PG.z + 1.4] },
    { name: '东口 → 后巷（补货）', from: [23.2, SPINE_Z], to: [TT.x + 1.6, NORTH_Z + 1.4] },
    { name: '东口 → 塔可车里', from: [23.2, SPINE_Z], to: [TT.x - 1.2, TT.z + 0.75] },
    { name: '东口 → 草皮角', from: [23.2, SPINE_Z], to: [LAWN.x0 - 0.4, LAWN_C[1] - 0.6] },
    { name: '东口 → 会所（西口）', from: [23.2, SPINE_Z], to: [-12, SPINE_Z], expect: 'lobby' },
    { name: '西口 → 中心球场（东口）', from: [5.4, SPINE_Z], to: [40, SPINE_Z], expect: 'court' },
  ],
};
