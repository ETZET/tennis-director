// ════════════════════════════════════════════════════════════════════════════════════════
// G · 会所 2F 会员层（室内，黑底上浮着的一层楼；第五轮新加）。和 1F 一样宽（x 5…23），竖屏镜头跟着人上下走。从北到南：
//   北排（z 4…11.5，三间关着门的房，门洞朝南开在走廊上）：
//       总监办公室 · 董事会（拱窗下监控墙、红木办公桌 + 高背椅、桌上一摞钱袋、西北角保险柜、南半边董事会长桌）|
//       宴会厅（北头小台子 + 讲台，两张铺桌布的长桌，门边叠着的椅子）|
//       后厨（灶台 + 油烟罩、备餐台上一摞脏锅、出菜架、垃圾桶、货梯）
//   会员休息室 + 酒吧（z 11.5…29.5，一整间）：西边壁炉 + 红地毯 + 两张沙发 + 墙上的球赛电视；东边后吧酒柜 + 吧台（酒保朝南）+ 吧凳 + 高脚桌；
//       中间楼梯井（往北下到 1F）；西南角卫生间（隔间 + 洗手台），东南角钟楼二层（电梯 + 钟绳）。
//   露台（z 29.5…37，陶砖，南沿女儿墙 + 花槽）：两把撑开的伞 + 一把收着的、两张躺椅；
//       女儿墙外往下 4.5 米看得到中心球场的一角（蓝场 + 白线）——"站在楼上看球"。
//   层：楼板 0 / 房间地板 0.01 / 隔墙 1.3 / 外墙 2.6 / 女儿墙 1.0 / 楼梯井 −1.5 / 中心球场 −4.5。
// ════════════════════════════════════════════════════════════════════════════════════════
import { CUT_H, flight, floor, T, TI, WALL_H, wall, wallX, wallZ } from './house-kit';
import { type MapDef, type Prop, rect, type V2 } from './mapdef';

const PI = Math.PI;
const X0 = 5;
const X1 = 23;
const Z0 = 4;
/** 北排房的南墙（走廊）、室内的南墙（通露台的玻璃门）、露台的女儿墙 */
const ZR = 11.5;
const ZI = 29.5;
const ZT = 37;
/** 北排三间的分界 */
const RX = [X0, 11, 18, X1] as const;
/** 下楼的井（往北走下到 1F） */
const DOWN = flight('stair-down', 17.5, 19, 17.6, 20.8, 'down');
/** 下楼的触发点：井口（台阶上端，地面高度）。井只有 1.5 米宽，导航格子走不进井底，所以走到口上就换层 */
const DOWN_MOUTH: V2 = [18.25, 21.3];
const LIFT: [number, number] = [21.3, 25.6];
const CARGO: [number, number] = [22.1, 9.3];
/** 中心球场（往下 4.5 米，露台外面） */
const COURT_H = -1.2;

const office: Prop[] = [
  // 北墙：两扇拱窗夹着监控墙；西北角保险柜；办公桌朝南（总监的位子在桌北边），桌上一摞钱袋；一个文件柜
  { a: 'arch-window', x: 6.0, z: Z0 + 0.16, y: 0.4, block: false },
  { a: 'house:up-cctv-wall', x: 8.0, z: Z0 + 0.1, y: 0.75, s: 1.3, block: false },
  { a: 'arch-window', x: 10.0, z: Z0 + 0.16, y: 0.4, block: false },
  { a: 'house:up-safe', x: X0 + 0.45, z: 7.4, r: PI / 2 },
  // 地毯上一张大办公桌朝门（总监的位子在桌北边），桌上一摞钱袋；门边一盆树
  { a: 'lobby:rug', x: 8.0, z: 7.9, y: 0.02, s: 0.75, block: false },
  { a: 'house:desk', x: 8.0, z: 7.4, s: 1.2 },
  { a: 'house:up-money-bags', x: 8.66, z: 7.58, y: 0.91, block: false },
  { a: 'pot', x: 10.4, z: 9.6, s: 0.8 },
  { a: 'agave', x: 10.4, z: 9.6, y: 0.7, s: 0.45, block: false },
];

const banquet: Prop[] = [
  { a: 'house:up-stage', x: 14.5, z: 5.2 },
  { a: 'house:up-banquet-tables', x: 14.5, z: 8.6, s: 0.92 },
  { a: 'house:up-chair-stacks', x: 17.0, z: 10.6, s: 0.8 },
];

const kitchen: Prop[] = [
  { a: 'house:up-cook-line', x: 20.3, z: Z0 + 0.45 },
  { a: 'house:up-hood', x: 20.3, z: Z0 + 0.4, y: 1.9, block: false },
  { a: 'umpire', x: 20.0, z: 5.6, r: PI, pose: 'idle', v: 2 },
  { a: 'house:prep-table', x: 20.0, z: 7.6 },
  { a: 'house:up-dirty-pans', x: 19.5, z: 7.6, y: 0.9, block: false },
  { a: 'house:up-pass', x: RX[2] + 0.35, z: 8.6, r: PI / 2, s: 0.8 },
  { a: 'house:up-trash', x: 22.6, z: 6.6 },
  { a: 'house:lift', x: CARGO[0], z: CARGO[1] },
];

const lounge: Prop[] = [
  // 西墙：壁炉（朝东，烧着）、壁炉北边墙上的球赛电视
  { a: 'lobby:fireplace', x: X0 + 0.4, z: 18.4, r: PI / 2, v: 0 },
  { a: 'lobby:match-tv', x: X0 + 0.1, z: 14.0, y: 1.3, r: PI / 2, block: false },
  // 壁炉前：红地毯 + 茶几 + 两张沙发（一张朝北对着壁炉，一张侧着）
  { a: 'lobby:rug', x: 9.2, z: 18.4, y: 0.02, block: false },
  { a: 'lobby:coffee-table', x: 9.2, z: 18.4 },
  { a: 'lobby:sofa', x: 9.2, z: 16.3, r: 0 },
  { a: 'lobby:sofa', x: 11.6, z: 18.6, r: -PI / 2 },
  { a: 'player', x: 8.6, z: 16.4, r: 0, pose: 'sip', prop: 'cup', seat: [0.45, 0], v: 1, block: false },
  { a: 'coach', x: 11.45, z: 18.0, r: -PI / 2, pose: 'sit', seat: [0.45, 0], v: 2, block: false },
  { a: 'house:up-empty-cups', x: 9.4, z: 18.4, y: 0.42, block: false },
  // 南半：两张小圆桌（会员坐着聊天）
  { a: 'house:cafe-table', x: 8.4, z: 23.0 },
  { a: 'player', x: 7.75, z: 23.0, r: PI / 2, pose: 'sit', seat: [0.47, 0], v: 2, block: false },
  { a: 'house:cafe-table', x: 12.6, z: 24.4 },
  { a: 'player', x: 13.25, z: 24.4, r: -PI / 2, pose: 'sip', prop: 'cup', seat: [0.47, 0], v: 0, block: false },
  { a: 'tree-planter', x: 14.6, z: 13.2, s: 0.6 },
  { a: 'fan-palm', x: 14.6, z: 13.2, y: 0.36, s: 0.45, block: false },
];

const bar: Prop[] = [
  // 后吧酒柜贴着后厨的墙，酒保在吧台北边、脸朝镜头；吧台前三张吧凳两个人；两张高脚桌
  { a: 'house:up-back-bar', x: 20.6, z: ZR + 0.55 },
  { a: 'house:up-bar-counter', x: 20.6, z: 14.4 },
  { a: 'umpire', x: 20.9, z: 13.4, r: 0, pose: 'idle', v: 3 },
  { a: 'lobby:bar-stool', x: 19.8, z: 15.5 },
  { a: 'lobby:bar-stool', x: 21.0, z: 15.5 },
  { a: 'lobby:bar-stool', x: 22.2, z: 15.5 },
  { a: 'player', x: 19.8, z: 15.5, r: PI, pose: 'sip', prop: 'cup', seat: [0.75, 0.3], v: 3, block: false },
  { a: 'coach', x: 22.2, z: 15.5, r: PI, pose: 'sit', seat: [0.75, 0.3], v: 0, block: false },
  { a: 'house:up-high-table', x: 21.6, z: 19.6 },
  { a: 'house:up-empty-cups', x: 21.6, z: 19.6, y: 1.05, block: false },
  { a: 'house:up-high-table', x: 16.0, z: 14.2 },
  { a: 'player', x: 16.6, z: 14.4, r: -PI / 2, pose: 'idle', prop: 'cup', v: 1 },
];

const corners: Prop[] = [
  // 西南角卫生间：两个隔间（北墙）+ 洗手台（东墙朝西）+ 一辆没推回去的拖把车
  { a: 'house:up-stalls', x: 6.6, z: 25.9 },
  { a: 'house:up-basin', x: 8.5, z: 28.2, r: -PI / 2, s: 0.85 },
  { a: 'house:up-mop-cart', x: 10.0, z: 28.6, r: 0.3 },
  // 东南角钟楼二层：电梯（门朝南）+ 钟绳
  { a: 'house:lift', x: LIFT[0], z: LIFT[1] },
  { a: 'house:up-bell-rope', x: 19.9, z: 27.8, block: false },
];

const terrace: Prop[] = [
  // 玻璃门两边两扇拱窗（室内 → 露台）
  { a: 'arch-window', x: 12.0, z: ZI + 0.16, y: 0.0, block: false },
  { a: 'arch-window', x: 16.0, z: ZI + 0.16, y: 0.0, block: false },
  // 两张撑伞的小圆桌、一把收着的伞（热天该撑开）、两张躺椅
  { a: 'house:cafe-table', x: 8.4, z: 32.4 },
  { a: 'house:up-umbrella', x: 8.4, z: 32.4, block: false },
  { a: 'player', x: 7.75, z: 32.4, r: PI / 2, pose: 'sip', prop: 'cup', seat: [0.47, 0], v: 3, block: false },
  { a: 'house:cafe-table', x: 13.4, z: 33.2 },
  { a: 'house:up-umbrella', x: 13.4, z: 33.2, v: 1, block: false },
  { a: 'house:cafe-table', x: 17.6, z: 32.2 },
  { a: 'house:up-umbrella-closed', x: 17.6, z: 32.2, block: false },
  { a: 'house:up-lounger', x: 20.4, z: 33.6 },
  { a: 'house:up-lounger', x: 21.8, z: 33.6 },
  { a: 'player', x: 21.8, z: 33.7, r: PI, pose: 'sit', seat: [0.45, 0], v: 2, block: false },
  // 女儿墙顶上的花槽
  { a: 'house:up-planter', x: 7.4, z: ZT + 0.2, y: 1.0, block: false },
  { a: 'house:up-planter', x: 20.6, z: ZT + 0.2, y: 1.0, block: false },
  // 楼下中心球场那一角：网 + 两个人在打
  { a: 'net', x: 14, z: 44.6, y: COURT_H, r: PI / 2, block: false },
  { a: 'player', x: 6.5, z: 43.1, y: COURT_H, r: PI / 2, pose: 'ready', prop: 'racket', v: 0, block: false },
  { a: 'player', x: 22.5, z: 46.1, y: COURT_H, r: -PI / 2, pose: 'ready', prop: 'racket', v: 1, block: false },
];

export const house2f: MapDef = {
  id: 'house2f',
  name: '会所 2F',
  W: 28,
  D: 44,
  // 室内图的镜头范围按台面算（cover.ts，CAMFIX 2026-11-29），这个 view 只留着当远镜头时代的记录，不用
  view: { x0: X0 - 1.2, x1: X1 + 1.2, z0: 1, z1: 46 },
  interior: true,
  plates: [
    // 楼下：中心球场那一角的地（不能走，往下 4.5 米）
    {
      id: 'below',
      pts: rect(-6, ZT - 3, 34, 58),
      h: COURT_H,
      top: 'paving',
      el: 'flag',
      wall: 'none',
      smooth: 0,
      walk: false,
    },
    // 楼板：室内 + 露台
    {
      id: 'floor',
      pts: rect(X0 - T, Z0 - T, X1 + T, ZT + 0.5),
      h: 0,
      // 楼的外立面一直落到楼下的地面（露台底下那一截白灰泥墙 = "这是二楼"）
      base: COURT_H,
      top: 'lobbyLime',
      el: 'flag',
      wall: 'stucco',
      cast: false,
      smooth: 0,
    },
    floor('f-office', rect(RX[0], Z0, RX[1], ZR), 'floorOak'),
    floor('f-banquet', rect(RX[1], Z0, RX[2], ZR), 'floorWood'),
    floor('f-kitchen', rect(RX[2], Z0, RX[3], ZR), 'floorConcrete'),
    floor('f-bar', rect(15.2, ZR, X1, 22), 'floorTile'),
    floor('f-wc', rect(X0, 24.6, 9.6, ZI), 'floorCool'),
    floor('f-belfry', rect(19.2, 24.2, X1, ZI), 'floorTile'),
    floor('f-terrace', rect(X0 - T, ZI, X1 + T, ZT + 0.5), 'floorTile'),
    ...DOWN.plates,
    // 外墙：北（高）、东西（高，到露台为止；露台两边矮）、女儿墙
    wall('wall-n', X0 - T, Z0 - T, X1 + T, Z0, WALL_H),
    wall('wall-w', X0 - T, Z0, X0, ZI, WALL_H),
    wall('wall-e', X1, Z0, X1 + T, ZI, WALL_H),
    wall('para-w', X0 - T, ZI, X0, ZT, 1.0),
    wall('para-e', X1, ZI, X1 + T, ZT, 1.0),
    wall('para-s', X0 - T, ZT, X1 + T, ZT + 0.5, 1.0),
    // 北排三间：隔墙、朝走廊的墙（各一道门洞）
    wall('r1', RX[1] - TI / 2, Z0, RX[1] + TI / 2, ZR),
    wall('r2', RX[2] - TI / 2, Z0, RX[2] + TI / 2, ZR),
    ...wallX('r-front', X0, X1, ZR - TI, TI, CUT_H, [
      [10.0, 1.4],
      [14.5, 2.4],
      [19.0, 1.2],
    ]),
    // 卫生间（西南角，门朝东）、钟楼二层（东南角，门朝西）
    ...wallX('wc-n', X0, 9.6, 24.3, TI, CUT_H),
    ...wallZ('wc-e', 24.3, ZI, 9.6, TI, CUT_H, [[26.2, 1.2]]),
    ...wallX('bel-n', 19.2, X1, 23.9, TI, CUT_H),
    ...wallZ('bel-w', 23.9, ZI, 19.2 - TI, TI, CUT_H, [[27.6, 1.2]]),
    // 通露台：一排玻璃门（矮墙脚 + 三个门洞）
    ...wallX('glass', X0, X1, ZI - TI, TI, 0.45, [
      [10.4, 2.4],
      [14, 2.4],
      [17.6, 1.8],
    ]),
  ],
  strips: [],
  stairs: [DOWN.stair],
  courts: [
    { id: 'center', x0: -4.3, x1: 32.3, z0: ZT - 1.2, z1: ZT + 17.1, h: COURT_H + 0.01, axis: 'x', look: 'center' },
  ],
  props: [...office, ...banquet, ...kitchen, ...lounge, ...bar, ...corners, ...terrace],
  noWalk: [],
  exits: [
    { to: 'lobby', entry: 'fromUp', at: DOWN_MOUTH, r: 0.7 },
    { to: 'lobby', entry: 'fromLift', at: [LIFT[0], LIFT[1] + 1.05], r: 0.5 },
    { to: 'lobby', entry: 'fromCargo', at: [CARGO[0], CARGO[1] + 1.05], r: 0.5 },
  ],
  entries: {
    fromStairs: { at: [18.2, 22.6], yaw: 0 },
    fromLift: { at: [LIFT[0] - 0.4, LIFT[1] + 2.7], yaw: 0 },
    fromCargo: { at: [20.0, 10.6], yaw: PI / 2 },
  },
  start: { at: [18.2, 22.6], yaw: 0 },
  clouds: [],
  shot: { port: [14, 22], land: [14, 20] },
  spots: [
    { id: 'door-stairs', kind: 'door', at: [18.2, 22.6], yaw: 0, note: '楼梯口（↔ 1F）' },
    { id: 'door-lift', kind: 'door', at: [LIFT[0], LIFT[1] + 1.6], yaw: 0, note: '电梯（↔ 1F）' },
    { id: 'desk', kind: 'work', at: [8.0, 6.4], yaw: 0, note: '总监的办公桌（桌后）' },
    { id: 'safe', kind: 'work', at: [6.2, 7.4], yaw: -PI / 2, note: '保险柜前（钱袋进柜）' },
    { id: 'banquet-chairs', kind: 'work', at: [16.2, 10.6], yaw: PI / 2, note: '叠着的椅子（布置宴会厅）' },
    { id: 'kitchen-pans', kind: 'work', at: [19.5, 8.5], yaw: PI, note: '备餐台的脏锅' },
    { id: 'cook', kind: 'work', at: [20.0, 5.6], yaw: PI, note: '灶台前（厨师）' },
    { id: 'bartender', kind: 'work', at: [20.9, 13.4], yaw: 0, note: '吧台后面（酒保）' },
    { id: 'bar-q', kind: 'queue', at: [18.8, 16.2], yaw: PI, note: '吧台前排队' },
    { id: 'bar-stool', kind: 'rest', at: [21.0, 15.5], yaw: PI, seat: 0.75, note: '吧凳' },
    { id: 'cups-lounge', kind: 'work', at: [9.4, 19.4], yaw: PI, note: '茶几上的空杯（该收）' },
    { id: 'cups-bar', kind: 'work', at: [21.6, 20.4], yaw: PI, note: '高脚桌上的空杯（该收）' },
    { id: 'sofa-n', kind: 'rest', at: [9.8, 16.4], yaw: 0, seat: 0.45, note: '壁炉前的沙发' },
    { id: 'fireplace', kind: 'watch', at: [6.8, 18.4], yaw: -PI / 2, note: '烤火' },
    { id: 'tv', kind: 'watch', at: [7.0, 14.0], yaw: -PI / 2, note: '看球赛电视' },
    { id: 'wc-mop', kind: 'work', at: [10.0, 27.8], yaw: PI, note: '卫生间门口的拖把车' },
    { id: 'bell', kind: 'work', at: [19.9, 28.4], yaw: PI, note: '拉钟' },
    { id: 'umbrella', kind: 'work', at: [17.6, 33.1], yaw: PI, note: '收着的伞（热天撑开）' },
    { id: 'terrace-rail', kind: 'watch', at: [14, 36.2], yaw: 0, note: '女儿墙边看楼下的中心球场' },
    { id: 'terrace-table', kind: 'rest', at: [13.4, 34.0], yaw: PI, seat: 0.47, note: '露台伞桌' },
    { id: 'lounger', kind: 'rest', at: [20.4, 33.6], yaw: PI, seat: 0.45, note: '露台躺椅' },
  ],
  walks: [
    { name: '楼梯口 → 总监办公桌', from: [18.2, 22.6], to: [8.0, 6.4] },
    { name: '楼梯口 → 露台女儿墙', from: [18.2, 22.6], to: [14, 36.2] },
    { name: '楼梯口 → 吧台前', from: [18.2, 22.6], to: [18.8, 16.4] },
    { name: '楼梯口 → 宴会厅', from: [18.2, 22.6], to: [14.5, 6.6] },
    { name: '楼梯口 → 后厨', from: [18.2, 22.6], to: [20.0, 8.8] },
    { name: '下楼', from: [14, 26], to: DOWN_MOUTH, expect: 'lobby' },
    { name: '坐电梯下楼', from: [14, 26], to: [LIFT[0], LIFT[1] + 1.05], expect: 'lobby' },
  ],
};
