// ════════════════════════════════════════════════════════════════════════════════════════
// H · 会所 B1 健身房（室内，黑底上浮着的一层楼；第五轮新加）。x 5…23、z 4…42，竖屏镜头跟着人上下走。
//   区和区之间不砌墙，换地面（橡胶垫 / 人造草 / 橡木 / 陶砖）；只有后场三间、团课房（矮玻璃墙）、更衣室是隔开的。从北到南：
//   后场一排（z 4…10.5，门洞朝南）：洗衣房（洗衣 + 烘干、叠衣台、干净毛巾车、脏毛巾滑槽）| 储藏（球筐水桶货架、柴堆 + 酒桶）|
//       机房（配电柜、锅炉、空调主机）| 货梯（↔ 1F 货梯厅）
//   自由重量（西，深色橡胶垫：镜墙、两副深蹲架、哑铃架、卧推凳、杠铃片树）| 器械循环（东：两排器械 + 龙门架）
//   前台大厅（东：毛巾台朝南 + 前台员工、饮水机、长椅、电梯；楼梯从东边上到 1F）
//   功能草道（西边一长条人造草：壶铃架 + 跳箱、战绳、南头的雪橇）
//   团课房（教练台 + 八块瑜伽垫，矮玻璃墙）→ 拉伸 · 理疗（理疗床、冰浴桶、拉伸垫、泡沫轴架）→ 拳击角（台垫、沙袋架、手套架）
//   男 / 女更衣（储物柜、长凳、淋浴 + 厕位）
//   有氧区（南，朝着天窗：三台跑步机一台亮红灯、一组单车、一组划船机；地上两块天光）
//   层：地 0 / 各区地面 0.01 / 天光 0.02 / 隔墙 1.3 / 玻璃矮墙 0.9 / 外墙 2.6 / 南墙脚 0.45 / 上楼平台 1.5。
// ════════════════════════════════════════════════════════════════════════════════════════
import { CUT_H, FOOT_H, flight, floor, T, TI, WALL_H, wall, wallX, wallZ } from './house-kit';
import { type MapDef, type Prop, rect, type V2 } from './mapdef';

const PI = Math.PI;
const X0 = 5;
const X1 = 23;
const Z0 = 4;
const Z1 = 42;
/** 后场一排的南墙、自由重量 / 器械的南沿、前台大厅的南沿（更衣室北墙）、更衣室南墙（有氧区北沿） */
const ZK = 10.5;
const ZW = 19;
const ZL = 27;
const ZC = 35;
/** 西边草道的东沿、团课 / 理疗 / 拳击那一列的东沿 */
const XT = 8.5;
const XS = 14;
/** 上楼的一跑（往北走上到 1F） */
const UP = flight('stair-up', 21.3, 22.8, 21.6, 24.8, 'up');
/** 上楼的触发点：楼梯脚（台阶下端，地面高度）。梯只有 1.5 米宽，导航不总能走上平台，所以走到梯脚就换层（同 2F 的下楼） */
const UP_FOOT: V2 = [22.05, 25.3];
const LIFT: [number, number] = [15.4, 20.0];
const CARGO: [number, number] = [20.75, 5.0];

const back: Prop[] = [
  // 洗衣房
  { a: 'house:gym-washers', x: 7.4, z: Z0 + 0.45 },
  { a: 'house:gym-wash-blink', x: 6.4, z: Z0 + 0.9, y: 1.12, block: false },
  { a: 'house:gym-fold-table', x: 7.4, z: 7.2 },
  { a: 'house:gym-towel-cart', x: 9.2, z: 9.2 },
  { a: 'house:gym-chute', x: X0 + 0.5, z: 9.4, r: PI / 2 },
  { a: 'coach', x: 7.4, z: 6.4, r: 0, pose: 'idle', v: 0 },
  // 储藏
  { a: 'house:gym-store-shelves', x: 12.0, z: Z0 + 0.35 },
  { a: 'house:gym-firewood-kegs', x: 12.0, z: 7.6 },
  // 机房
  { a: 'house:gym-panel', x: 15.2, z: Z0 + 0.25 },
  { a: 'house:gym-boiler', x: 17.4, z: 5.0 },
  { a: 'house:gym-ac', x: 16.0, z: 8.4 },
  // 货梯
  { a: 'house:lift', x: CARGO[0], z: CARGO[1] },
  { a: 'house:shop-box-stack', x: 22.2, z: 8.6, s: 0.6 },
];

const weights: Prop[] = [
  // 自由重量：镜墙（贴后场的墙）、两副深蹲架、卧推凳 + 保护的人、哑铃架、杠铃片树
  { a: 'house:gym-mirror', x: 9.5, z: ZK + 0.2, s: 0.75, block: false },
  { a: 'house:gym-squat-rack', x: 6.9, z: 13.2, s: 0.9 },
  { a: 'player', x: 6.9, z: 13.2, r: 0, pose: 'idle', v: 1 },
  { a: 'house:gym-squat-rack', x: 10.0, z: 13.2, s: 0.9 },
  { a: 'house:gym-bench', x: 12.6, z: 14.2 },
  { a: 'coach', x: 12.6, z: 13.1, r: 0, pose: 'idle', v: 3 },
  { a: 'house:gym-dumbbell-rack', x: 9.0, z: 17.4, s: 0.9 },
  { a: 'house:gym-plate-tree', x: 13.2, z: 17.4 },
  // 器械循环：两排器械 + 龙门架
  { a: 'house:gym-machines', x: 18.4, z: 12.2 },
  { a: 'house:gym-machines', x: 18.4, z: 15.0 },
  { a: 'player', x: 17.0, z: 15.4, r: PI, pose: 'idle', v: 2 },
  { a: 'house:gym-cable', x: 21.4, z: 17.6, s: 0.8 },
];

const lobbyB1: Prop[] = [
  // 前台大厅：毛巾台朝南（前台员工在台后），饮水机，长椅；电梯在西头
  { a: 'house:lift', x: LIFT[0], z: LIFT[1] },
  { a: 'house:gym-desk', x: 18.6, z: 21.4 },
  { a: 'coach', x: 18.4, z: 20.5, r: 0, pose: 'idle', v: 1 },
  { a: 'player', x: 18.9, z: 22.6, r: PI, pose: 'idle', v: 0, prop: 'racket' },
  { a: 'house:gym-water', x: XS + 0.6, z: 24.2 },
  { a: 'bench', x: 18.2, z: 25.6 },
  { a: 'player', x: 17.7, z: 25.7, pose: 'sip', prop: 'cup', v: 1, block: false },
];

const west: Prop[] = [
  // 功能草道
  { a: 'house:gym-kb-plyo', x: 6.75, z: 21.6, r: PI / 2, s: 0.85 },
  { a: 'house:gym-ropes', x: 6.2, z: 28.6, s: 0.8 },
  { a: 'player', x: 6.6, z: 32.6, r: PI, pose: 'idle', v: 3 },
  { a: 'house:gym-sled', x: 6.75, z: 39.4 },
  // 团课房：教练台（北头朝南）+ 瑜伽垫，教练在台上、两个学员
  { a: 'house:gym-stage', x: 11.25, z: ZW + 0.9 },
  { a: 'coach', x: 11.25, z: ZW + 0.9, y: 0.3, r: 0, pose: 'idle', v: 2 },
  { a: 'house:gym-mats', x: 11.25, z: 23.6, s: 0.8, block: false },
  { a: 'player', x: 10.3, z: 23.0, r: PI, pose: 'idle', v: 0, block: false },
  { a: 'kid', x: 12.2, z: 24.0, r: PI, pose: 'idle', v: 2, block: false },
  { a: 'house:gym-class-board', x: XT + 0.15, z: 21.0, r: PI / 2 },
  // 拉伸 · 理疗
  { a: 'house:physio-table', x: 9.9, z: 28.6 },
  { a: 'player', x: 9.9, z: 28.6, r: 0, pose: 'sit', seat: [0.75, 0.3], v: 2, block: false },
  { a: 'coach', x: 10.8, z: 28.8, r: -PI / 2, pose: 'idle', v: 0 },
  { a: 'house:ice-bath', x: 12.9, z: 28.4 },
  { a: 'house:gym-stretch-mats', x: 11.25, z: 31.6, s: 0.85, block: false },
  { a: 'house:gym-roller-rack', x: XS - 0.4, z: 32.4, r: -PI / 2 },
  // 拳击角
  { a: 'house:gym-ring-mat', x: 11.25, z: 37.4, s: 0.8, block: false },
  { a: 'house:gym-bag-rack', x: 11.25, z: 35.4, s: 0.8 },
  { a: 'player', x: 10.6, z: 36.6, r: PI, pose: 'idle', v: 1 },
  { a: 'house:gym-glove-rack', x: XT + 0.3, z: 39.4, r: PI / 2 },
];

const lockers: Prop[] = [
  // 男更衣（西）、女更衣（东）：北墙储物柜、中间长凳、南墙淋浴 + 厕位
  { a: 'house:gym-lockers', x: 16.25, z: ZL + 0.45, s: 0.9 },
  { a: 'house:locker-bench', x: 16.25, z: 30.4, r: PI / 2, s: 0.6 },
  { a: 'house:gym-wet', x: 16.25, z: 33.9, r: PI, s: 0.9 },
  { a: 'house:gym-lockers', x: 20.75, z: ZL + 0.45, s: 0.9 },
  { a: 'house:locker-bench', x: 20.75, z: 30.4, r: PI / 2, s: 0.6 },
  { a: 'house:gym-wet', x: 20.75, z: 33.9, r: PI, s: 0.9 },
];

const cardio: Prop[] = [
  // 有氧区：三台跑步机朝南（一台亮红灯）、一组单车、一组划船机
  { a: 'house:gym-treadmill', x: 15.4, z: 38.0 },
  { a: 'player', x: 15.4, z: 38.0, y: 0.3, r: 0, pose: 'walk', v: 2, block: false },
  { a: 'house:gym-treadmill', x: 16.7, z: 38.0 },
  { a: 'house:gym-treadmill-fault', x: 18.0, z: 38.0 },
  { a: 'house:gym-bikes', x: 21.0, z: 37.0, s: 0.9 },
  { a: 'house:gym-rowers', x: 21.0, z: 40.2, r: PI / 2, s: 0.85 },
];

export const houseb1: MapDef = {
  id: 'houseb1',
  name: '会所 B1',
  W: 28,
  D: 46,
  // 室内图的镜头范围按台面算（cover.ts，CAMFIX 2026-11-29），这个 view 只留着当远镜头时代的记录，不用
  view: { x0: X0 - 1.2, x1: X1 + 1.2, z0: 1, z1: 47 },
  interior: true,
  plates: [
    {
      id: 'floor',
      pts: rect(X0 - T, Z0 - T, X1 + T, Z1 + T),
      h: 0,
      top: 'gymMat',
      el: 'none',
      wall: 'none',
      smooth: 0,
    },
    // 各区的地面
    floor('f-back', rect(X0, Z0, X1, ZK), 'floorConcrete'),
    // 重量、器械、前台、理疗、拳击、有氧都是同一块蓝胶垫（安静的冷色大面）；例外只有：草道（绿）、团课房（橡木）、更衣室（陶砖）
    floor('f-turf', rect(X0, ZW, XT, Z1), 'practiceIn'),
    floor('f-studio', rect(XT, ZW, XS, 26), 'floorOak'),
    floor('f-lockers', rect(XS, ZL, X1, ZC), 'poolStone'),
    // 区和区之间一条浅色地线（重量 | 器械、重量/器械 | 南半、有氧的北沿）
    floor('ln-1', rect(XS - 0.06, ZK, XS + 0.06, ZW), 'floorLine', 0.015),
    floor('ln-2', rect(X0, ZW - 0.06, X1, ZW + 0.06), 'floorLine', 0.015),
    floor('ln-3', rect(XT, 33.6 - 0.06, XS, 33.6 + 0.06), 'floorLine', 0.015),
    // 地上两块天光（天窗照下来）
    floor('sun-1', rect(15.0, 39.2, 18.6, 41.2), 'floorTile', 0.02),
    floor('sun-2', rect(19.6, 38.6, 22.4, 40.2), 'floorTile', 0.02),
    ...UP.plates,
    // 外墙
    wall('wall-n', X0 - T, Z0 - T, X1 + T, Z0, WALL_H),
    wall('wall-w', X0 - T, Z0, X0, Z1 + T, WALL_H),
    wall('wall-e', X1, Z0, X1 + T, Z1 + T, WALL_H),
    wall('wall-s', X0, Z1, X1, Z1 + T, FOOT_H),
    // 后场三间 + 货梯：隔墙、南墙（各一道门洞）
    wall('k1', 10 - TI / 2, Z0, 10 + TI / 2, ZK),
    wall('k2', 14 - TI / 2, Z0, 14 + TI / 2, ZK),
    wall('k3', 18.5 - TI / 2, Z0, 18.5 + TI / 2, ZK),
    ...wallX('k-front', X0, X1, ZK - TI, TI, CUT_H, [
      [8.8, 1.3],
      [12.8, 1.3],
      [16.2, 1.3],
      [20.75, 2.4],
    ]),
    // 团课房的矮玻璃墙（东、南两面；北头的门洞对着大厅）
    ...wallZ('studio-e', ZW + 1.6, 26, XS - TI, TI, 0.9),
    ...wallX('studio-s', XT, XS, 26 - TI, TI, 0.9, [[11.25, 1.6]]),
    // 更衣室：北墙（大厅的南沿，两道门洞）、中间隔墙、南墙
    ...wallX('lk-n', XS, X1, ZL - TI, TI, CUT_H, [
      [14.9, 1.2],
      [22.1, 1.2],
    ]),
    wall('lk-mid', 18.5 - TI / 2, ZL, 18.5 + TI / 2, ZC),
    ...wallX('lk-s', XS, X1, ZC - TI, TI, CUT_H),
  ],
  strips: [],
  stairs: [UP.stair],
  courts: [],
  props: [...back, ...weights, ...lobbyB1, ...west, ...lockers, ...cardio],
  noWalk: [],
  exits: [
    { to: 'lobby', entry: 'fromDown', at: UP_FOOT, r: 0.7 },
    { to: 'lobby', entry: 'fromLift', at: [LIFT[0], LIFT[1] + 1.05], r: 0.5 },
    { to: 'lobby', entry: 'fromCargo', at: [CARGO[0], CARGO[1] + 1.05], r: 0.5 },
  ],
  entries: {
    fromStairs: { at: [22.0, 26.4], yaw: 0 },
    fromLift: { at: [LIFT[0] + 0.6, LIFT[1] + 2.6], yaw: 0 },
    fromCargo: { at: [CARGO[0], CARGO[1] + 2.9], yaw: 0 },
  },
  start: { at: [22.0, 26.4], yaw: 0 },
  clouds: [],
  shot: { port: [14, 24], land: [14, 23] },
  spots: [
    { id: 'door-stairs', kind: 'door', at: [22.0, 26.4], yaw: 0, note: '楼梯口（↔ 1F）' },
    { id: 'door-lift', kind: 'door', at: [LIFT[0], LIFT[1] + 1.6], yaw: 0, note: '电梯（↔ 1F）' },
    { id: 'gym-desk', kind: 'work', at: [18.4, 20.5], yaw: 0, note: '毛巾台后面（前台）' },
    { id: 'gym-desk-q', kind: 'queue', at: [18.9, 22.6], yaw: PI, note: '毛巾台前排队' },
    { id: 'towels-gym', kind: 'work', at: [17.4, 22.4], yaw: PI, note: '毛巾台东头的脏毛巾筐（该送洗）' },
    { id: 'water-gym', kind: 'work', at: [XS + 1.3, 24.2], yaw: -PI / 2, note: '饮水机（桶空了）' },
    { id: 'rack-plates', kind: 'work', at: [13.2, 18.4], yaw: PI, note: '杠铃片丢在地上（挂回片树）' },
    { id: 'rack-dumbbells', kind: 'work', at: [9.0, 18.5], yaw: PI, note: '哑铃散了（放回架子）' },
    { id: 'treadmill-fix', kind: 'work', at: [18.0, 39.4], yaw: PI, note: '跑步机亮红灯（修）' },
    { id: 'sled', kind: 'work', at: [6.75, 40.6], yaw: PI, note: '雪橇推回北头' },
    { id: 'laundry', kind: 'work', at: [6.4, 6.0], yaw: PI, note: '洗衣机闪灯（换烘干）' },
    { id: 'bench-b1', kind: 'rest', at: [18.7, 25.7], yaw: 0, seat: 0.45, note: '大厅长椅' },
    { id: 'studio-stage', kind: 'work', at: [11.25, ZW + 0.9], yaw: 0, note: '教练台' },
    { id: 'ice-bath', kind: 'work', at: [12.9, 29.6], yaw: PI, note: '冰浴桶（冰化了）' },
  ],
  walks: [
    { name: '楼梯口 → 毛巾台前', from: [22.0, 26.4], to: [18.9, 22.8] },
    { name: '楼梯口 → 杠铃片树', from: [22.0, 26.4], to: [13.2, 18.6] },
    { name: '楼梯口 → 跑步机', from: [22.0, 26.4], to: [18.0, 39.6] },
    { name: '楼梯口 → 拳击角', from: [22.0, 26.4], to: [11.25, 39.6] },
    { name: '楼梯口 → 洗衣房', from: [22.0, 26.4], to: [6.4, 6.2] },
    { name: '楼梯口 → 草道南头', from: [22.0, 26.4], to: [6.75, 40.8] },
    { name: '上楼', from: [18, 24], to: UP_FOOT, expect: 'lobby' },
    { name: '坐电梯上楼', from: [18, 24], to: [LIFT[0], LIFT[1] + 1.05], expect: 'lobby' },
  ],
};
