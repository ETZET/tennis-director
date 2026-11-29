// 俱乐部拼接方案的数据：每个地点在插画大地图上的位置和图标、图和图怎么连、路怎么走。
// clubplan.html 从这里画"一整张连着的插画地图"（以后也当游戏里的小地图）；连法改了只改这里。
// 大地图坐标是画布的逻辑像素（MAP.w × MAP.h，北在上、东在右），不是米：重要的地方画大，不按比例。
// 摆法照旧俱乐部的真实总图（clubsite/world.ts）：会所在西北、东边挨着餐车院子、再往东是中心球场；泳池挨着会所；
// 大门和前台在东边、车道往东出山口去小镇；高尔夫是南边一长条；四周是棕榈泉的沙漠和山。
// 分图的出口方向和这张图对不上的，页面下方自动列出来（main.ts 的 exitChecks）。
// ?v=now 画现在 main 上的连法；默认画方案。
// 第五轮（2026-11-28）：方案批准、照着做了 —— 餐车院子是真的分图了（food），NOW_* 跟着改成新连法（加了主代理追加的两条：
// 中心球场 ↔ 青训场的步行桥、练习场 ↔ 到达）；会所 1F / 2F / B1 在地图上还是一栋楼 + 楼层小牌（2F、B1 只和 1F 连）。

export type MapId =
  | 'arrive'
  | 'court'
  | 'practice'
  | 'oasis'
  | 'lobby'
  | 'plaza'
  | 'street'
  | 'academy'
  | 'golf'
  | 'food';
export type BlockId = 'house' | 'town';
export type NodeId = MapId | BlockId;

/** 大地图画布（逻辑像素） */
export const MAP = { w: 1000, h: 860 } as const;

export type Icon =
  | 'stadium'
  | 'practice'
  | 'arrive'
  | 'pool'
  | 'house'
  | 'lobby'
  | 'plaza'
  | 'street'
  | 'academy'
  | 'golf'
  | 'food';
export type Ground = 'paving' | 'lawn' | 'deck' | 'none';

/** 一个地点：图标画在 (x, y)，r = 占地半径（树林绕开、路停在边上）；tier 1 = 大字，2 = 小字 */
export interface Spot {
  x: number;
  y: number;
  r: number;
  name: string;
  tier: 1 | 2;
  icon: Icon;
  ground: Ground;
  /** 名字相对图标中心的位置（默认在下面） */
  label?: [number, number];
}

/** 方案（待批准）的地点 */
export const SPOTS: Partial<Record<NodeId, Spot>> = {
  practice: { x: 700, y: 158, r: 58, name: '练习场', tier: 2, icon: 'practice', ground: 'lawn', label: [96, 4] },
  court: { x: 668, y: 292, r: 82, name: '中心球场', tier: 1, icon: 'stadium', ground: 'paving', label: [30, 88] },
  food: { x: 448, y: 268, r: 58, name: '餐车院子', tier: 2, icon: 'food', ground: 'paving' },
  house: { x: 250, y: 238, r: 84, name: '会所', tier: 1, icon: 'house', ground: 'paving', label: [0, 84] },
  oasis: { x: 118, y: 452, r: 56, name: '歇脚泳池', tier: 2, icon: 'pool', ground: 'deck', label: [0, 60] },
  plaza: { x: 318, y: 492, r: 66, name: '喷泉广场', tier: 1, icon: 'plaza', ground: 'paving', label: [0, 74] },
  academy: { x: 560, y: 512, r: 52, name: '青训场', tier: 2, icon: 'academy', ground: 'lawn', label: [0, 50] },
  street: { x: 606, y: 652, r: 66, name: '球场街', tier: 2, icon: 'street', ground: 'paving', label: [0, 58] },
  arrive: { x: 834, y: 478, r: 70, name: '到达', tier: 2, icon: 'arrive', ground: 'paving', label: [-8, -56] },
  golf: { x: 262, y: 764, r: 60, name: '果岭', tier: 2, icon: 'golf', ground: 'none', label: [-6, 44] },
};

/** 现在 main 上（第五轮）：餐车院子是分图了；会所那块是会所 1F（id 还是 lobby，2F、B1 只和它连） */
export const NOW_SPOTS: Partial<Record<NodeId, Spot>> = {
  ...Object.fromEntries(Object.entries(SPOTS).filter(([k]) => k !== 'house')),
  lobby: { x: 250, y: 238, r: 84, name: '会所', tier: 1, icon: 'house', ground: 'paving', label: [0, 84] },
};

/** 会所三层（地图上只画一栋楼 + 旁边一张楼层小牌） */
export const HOUSE_FLOORS: { tag: string; title: string }[] = [
  { tag: '2F', title: '会员层' },
  { tag: '1F', title: '大堂 + 商店街' },
  { tag: 'B1', title: '健身房' },
];

/** 图里的小地点（小字 + 小图标；归哪个地点、相对位置） */
export const SUBSPOTS: { of: NodeId; name: string; dx: number; dy: number; icon: 'bus' | 'lot' | 'desk' | 'stand' }[] =
  [
    { of: 'arrive', name: '前台', dx: 0, dy: 34, icon: 'desk' },
    { of: 'arrive', name: '停车场', dx: -36, dy: 146, icon: 'lot' },
    { of: 'arrive', name: '公交站', dx: 40, dy: 168, icon: 'bus' },
  ];

/** 一条连接：status：same = 不变，new = 新加，moved = 改了目的地 */
export interface Link {
  a: NodeId;
  b: NodeId;
  how: string;
  status: 'same' | 'new' | 'moved';
}

/** 方案（待批准） */
export const PLAN_LINKS: Link[] = [
  { a: 'arrive', b: 'court', how: '走路', status: 'same' },
  { a: 'court', b: 'practice', how: '走路', status: 'same' },
  { a: 'arrive', b: 'plaza', how: '走路', status: 'same' },
  { a: 'plaza', b: 'street', how: '走路', status: 'same' },
  { a: 'street', b: 'academy', how: '走路', status: 'same' },
  { a: 'plaza', b: 'golf', how: '走路', status: 'same' },
  { a: 'court', b: 'food', how: '球员通道', status: 'moved' },
  { a: 'food', b: 'house', how: '会所拱廊', status: 'new' },
  { a: 'plaza', b: 'house', how: '会所正门', status: 'moved' },
  { a: 'house', b: 'oasis', how: '后门 → 泳池', status: 'moved' },
  { a: 'arrive', b: 'town', how: '公交 / 开车', status: 'new' },
  // 主代理追加（减少来回跑）
  { a: 'court', b: 'academy', how: '步行桥', status: 'new' },
  { a: 'practice', b: 'arrive', how: '小木桥', status: 'new' },
];

/** 现在 main 上的连法（第五轮：照批准的方案 + 主代理追加的两条） */
export const NOW_LINKS: Link[] = [
  { a: 'arrive', b: 'court', how: '走路', status: 'same' },
  { a: 'court', b: 'practice', how: '走路', status: 'same' },
  { a: 'arrive', b: 'plaza', how: '走路', status: 'same' },
  { a: 'plaza', b: 'street', how: '走路', status: 'same' },
  { a: 'street', b: 'academy', how: '走路', status: 'same' },
  { a: 'plaza', b: 'golf', how: '走路', status: 'same' },
  { a: 'court', b: 'food', how: '球员通道', status: 'new' },
  { a: 'food', b: 'lobby', how: '会所拱廊', status: 'new' },
  { a: 'plaza', b: 'lobby', how: '会所正门', status: 'same' },
  { a: 'lobby', b: 'oasis', how: '后门 → 泳池', status: 'same' },
  { a: 'arrive', b: 'town', how: '公交 / 开车', status: 'new' },
  { a: 'court', b: 'academy', how: '步行桥', status: 'new' },
  { a: 'practice', b: 'arrive', how: '小木桥', status: 'new' },
];

/**
 * 路怎么走：键是 "a-b"（和连接表同向），值是中间的拐点（逻辑像素）。两头是地点中心（图标盖住路头）。
 * 小镇在图外：路伸出图边。
 */
export const ROUTES: Record<string, [number, number][]> = {
  'arrive-court': [[760, 384]],
  'court-practice': [],
  // 长廊：到达往西过干河床的桥，从中心球场和青训场中间穿过去，到喷泉广场
  'arrive-plaza': [
    [742, 430],
    [640, 414],
    [520, 408],
    [410, 426],
  ],
  'plaza-street': [[452, 600]],
  'street-academy': [],
  'plaza-golf': [[300, 660]],
  'court-food': [],
  'food-house': [],
  'plaza-house': [[282, 380]],
  'house-oasis': [[150, 350]],
  'arrive-town': [
    [846, 560],
    [858, 640],
    [930, 652],
    [1010, 652],
  ],
  // 第五轮新加：中心球场西南角的步行桥跨过干河床 → 青训场（先往西出去，再往南过河）
  'court-academy': [
    [598, 322],
    [566, 392],
    [596, 452],
    [640, 492],
  ],
  // 练习场东边过桥 → 绕过中心球场东边 → 到达前台东边（先往东出去）
  'practice-arrive': [
    [778, 172],
    [818, 236],
    [820, 330],
    [900, 420],
  ],
  // 现在 main 上（键和 NOW_LINKS 同向）
  'food-lobby': [],
  // 会所 1F 的后门在西墙（先往西出去，再往南到泳池）
  'lobby-oasis': [
    [168, 262],
    [140, 350],
  ],
  'plaza-lobby': [[282, 380]],
};

/** 开车的路（画成车道：蓝灰路面 + 黄中线）；其余是走路的土路 */
export const CAR_LINKS = new Set(['arrive-town']);

/** 图外的地点：路伸出图边的地方写"→ 小镇" */
export const OFFMAP: Partial<Record<NodeId, { x: number; y: number; name: string }>> = {
  town: { x: 1010, y: 652, name: '小镇' },
};

/**
 * 分图出口改了目的地的（方案）：A 的哪个旧出口现在通 B。
 * 中心球场原来去"歇脚"的东口改去餐车院子；喷泉广场、歇脚原来去大堂的门改去会所。
 */
export const EXIT_ALIAS: Partial<Record<NodeId, Partial<Record<NodeId, string>>>> = {
  plaza: { house: 'lobby' },
  oasis: { house: 'lobby' },
  food: { house: 'lobby' },
};

/** 干河床（灰蓝卵石）：从北边山里下来，绕过中心球场西南，贴着到达的台地往东出图（到达分图里就是这条） */
export const WASH: [number, number][] = [
  [548, 70],
  [556, 170],
  [544, 300],
  [570, 380],
  [660, 432],
  [748, 470],
  [770, 540],
  [840, 566],
  [920, 556],
  [1012, 566],
];

/** 台地（平顶 + 朝南的崖壁）：大地形，把区域隔开 */
export const MESAS: [number, number][][] = [
  // 西南：泳池和果岭之间
  [
    [24, 560],
    [120, 548],
    [196, 590],
    [190, 660],
    [110, 690],
    [24, 680],
  ],
  // 东北：练习场东边，山脚下
  [
    [858, 150],
    [940, 140],
    [992, 160],
    [992, 300],
    [930, 318],
    [870, 280],
  ],
];

/** 方案里每张已有分图要改的地方（地图下面的清单） */
export const CHANGES: { id: NodeId; text: string }[] = [
  { id: 'court', text: '东出口从"歇脚"改去"餐车院子"（球员通道）' },
  { id: 'oasis', text: '不再连中心球场；从会所后门进（旧总图里泳池挨着会所）' },
  { id: 'lobby', text: '并进会所 1F（大堂往里接商店街，加楼梯 / 电梯）' },
  { id: 'plaza', text: '北边正门改通会所 1F；那辆餐车和奶茶亭挪去餐车院子' },
  { id: 'arrive', text: '南边马路加去小镇的路口（公交站已有）' },
  { id: 'academy', text: '东南加一座步行桥过干河床 → 中心球场（主代理追加）' },
  { id: 'practice', text: '东边加一座小木桥 → 到达（主代理追加）' },
];

/** 要用户定的 */
export const ASKS: string[] = [
  '泳池改成从会所后门进，可以吗？（还是保留从中心球场过去）',
  '会所 1F 商店街做全十间，还是先挑几间（专卖店、穿线、咖啡、便利店）？',
  '高尔夫现在只有推杆果岭；旧的整条球道要不要补回来？（方案里没放）',
];

/** 名字（连接表、清单用） */
export const NODE_NAME: Record<NodeId, string> = {
  arrive: '到达',
  court: '中心球场',
  practice: '练习场',
  oasis: '歇脚泳池',
  lobby: '会所大堂',
  plaza: '喷泉广场',
  street: '球场街',
  academy: '青训场',
  golf: '果岭',
  food: '餐车院子',
  house: '会所三层（新）',
  town: '小镇和山谷',
};
