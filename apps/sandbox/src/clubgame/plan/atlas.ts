// 俱乐部拼接方案的数据：每张分图摆在总图的哪里（米，北 = −z），图和图怎么连。
// clubplan.html 从这里画平面图；以后 clubgame 的小地图、转场也照这份走。
// - 已有的分图：形状从 clubvista/map-*.ts 现读，这里只给摆放的原点。
// - 新做的块（餐车院子、会所三层、小镇）：餐车院子从 clubfood/layout.ts 读、会所从 clubhouse/layout.ts 读（旧场景的世界坐标，平移过来）。
// ?v=now 画现在 main 上的连法；默认画方案。

export type MapId = 'arrive' | 'court' | 'practice' | 'oasis' | 'lobby' | 'plaza' | 'street' | 'academy' | 'golf';
export type BlockId = 'food' | 'house' | 'town';
export type NodeId = MapId | BlockId;

/** 分图在总图上的原点（分图自己的 (0,0) 放到这里） */
export const PLACE: Record<MapId, { ox: number; oz: number }> = {
  practice: { ox: 0, oz: 0 },
  court: { ox: 0, oz: 76 },
  arrive: { ox: 0, oz: 160 },
  oasis: { ox: 210, oz: 0 },
  academy: { ox: 210, oz: 64 },
  street: { ox: 210, oz: 146 },
  plaza: { ox: 140, oz: 160 },
  golf: { ox: 140, oz: 226 },
  lobby: { ox: 140, oz: 40 },
};

/** 每张分图画出来的范围（分图本地坐标）：地图两边各有 ~12 米的边框（崖、林子），出口在边框上 */
export const FRAME = { x0: -13, x1: 41 } as const;

/** 新做的块：总图上的范围 */
export const BLOCKS: Record<BlockId, { x0: number; x1: number; z0: number; z1: number; name: string }> = {
  food: { x0: 70, x1: 122, z0: 76, z1: 132, name: '餐车院子（新 · 搬 clubfood）' },
  house: { x0: 136, x1: 196, z0: 0, z1: 152, name: '会所三层（新 · 搬旧会所）' },
  town: { x0: -6, x1: 122, z0: 224, z1: 330, name: '小镇和山谷（已有 valley · 新接）' },
};

/** 会所三层在 house 块里各自的原点（旧会所世界坐标 x −64…−38、z −42…−8 平移过来），从上到下 2F、1F、B1 */
export const HOUSE_FLOORS: { level: 2 | 1 | -1; tag: string; title: string; dz: number }[] = [
  { level: 2, tag: '2F', title: '会员层', dz: 0 },
  { level: 1, tag: '1F', title: '大堂 + 商店街', dz: 50 },
  { level: -1, tag: 'B1', title: '健身房', dz: 100 },
];
/** 旧会所世界坐标 → house 块：x 平移、z 平移（再加各层的 dz）；B1 伸到 x −63.2…−40、z −42.2…−1 */
export const HOUSE_SHIFT = { dx: 217, dz: 48.4 } as const;

/** 餐车院子：旧世界坐标（clubfood 的 FOOD_COURT x −46…−21.4、z −42.4…−9.4）→ 总图 */
export const FOOD_SHIFT = { dx: 129.7, dz: 130.4 } as const;

/** 一条连接：从哪张图的哪个出口到哪，怎么过去；status：same = 不变，new = 新加，moved = 改了目的地 */
export interface Link {
  a: NodeId;
  b: NodeId;
  /** a 那头的出口在 a 本地坐标的位置（分图用 exits 里的 at；块用块内坐标）；不给 = 用块的边中点 */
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
];

/** 现在 main 上的连法（对照用） */
export const NOW_LINKS: Link[] = [
  { a: 'arrive', b: 'court', how: '走路', status: 'same' },
  { a: 'court', b: 'practice', how: '走路', status: 'same' },
  { a: 'arrive', b: 'plaza', how: '走路', status: 'same' },
  { a: 'plaza', b: 'street', how: '走路', status: 'same' },
  { a: 'street', b: 'academy', how: '走路', status: 'same' },
  { a: 'plaza', b: 'golf', how: '走路', status: 'same' },
  { a: 'court', b: 'oasis', how: '走路', status: 'same' },
  { a: 'oasis', b: 'lobby', how: '走路', status: 'same' },
  { a: 'plaza', b: 'lobby', how: '走路', status: 'same' },
];

/** 方案里每张已有分图要改的地方（平面图下面的清单） */
export const CHANGES: { id: NodeId; text: string }[] = [
  { id: 'court', text: '东出口从"歇脚"改去"餐车院子"（球员通道）' },
  { id: 'oasis', text: '不再连中心球场；从会所后门进（旧总图里泳池挨着会所）' },
  { id: 'lobby', text: '并进会所 1F（大堂往里接商店街，加楼梯 / 电梯）' },
  { id: 'plaza', text: '北边正门改通会所 1F；那辆餐车和奶茶亭挪去餐车院子' },
  { id: 'arrive', text: '南边马路加去小镇的路口（公交站已有）' },
];

/** 要用户定的 */
export const ASKS: string[] = [
  '泳池改成从会所后门进，可以吗？（还是保留从中心球场过去）',
  '会所 1F 商店街做全十间，还是先挑几间（专卖店、穿线、咖啡、便利店）？',
  '高尔夫现在只有推杆果岭；旧的整条球道要不要补回来？（方案里没放）',
];
