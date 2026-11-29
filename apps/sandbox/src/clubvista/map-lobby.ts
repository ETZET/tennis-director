// ════════════════════════════════════════════════════════════════════════════════════════
// F · 会所 1F：大堂 + 商店街（室内：黑底上浮着的一层楼；第五轮照批准的拼接方案从单间扩成一整层，id 还叫 lobby）
//   竖长（18 × 40 米，x 5…23、z 4…44），竖屏镜头跟着人上下走。从北（画面上方）到南：
//   A 排店（z 4…10.8，店面朝南对着商店街，店员站在柜台北边、脸朝镜头）：
//       专卖店（拍子墙、鞋墙、衣架、收银台）| 穿线 · 试拍吧（试拍墙、穿线机、送穿架、试挥垫、穿线柜台）|
//       咖啡吧（后吧 + 咖啡机、吧台 + 糕点柜，台前吧凳）| 便利店（零食架、饮料冷柜、小收银台）
//   商店街（z 10.8…15.2，东西向的浅石板走道）：东墙一道拱廊门 → 餐车院子；西头一条长椅 + 公告板。
//   B 排（z 15.2…21.6，朝南对着南拱廊）：
//       货梯厅（后场：货梯、货箱、手推车、垃圾桶；西墙后门 → 歇脚 · 泳池）| 纪念品店（会徽货架、展示桌、收银台）|
//       运动营养（冷柜墙、奶昔吧台）| 楼梯（上楼一跑 + 下楼一跑的井）+ 电梯门厅（电梯、泳池毛巾格、沙垫）
//   南拱廊（z 21.6…25.4，陶砖地，南沿一排方柱）：连起 B 排的店、楼梯、电梯和大堂。
//   大堂（z 25.4…44）：前台在拱廊柱子正中（背后一道会徽屏墙），西边壁炉 + 长椅（等前台）、西南休息区（红地毯 + 两张沙发），
//       东边奖杯柜、小圆桌、树池；南墙只有墙脚，正中门洞 → 喷泉广场。
//   换层：楼梯走上平台 / 走下井底、走进电梯门 = 圆形转场（同出口）。
//   层：地板 0 / 各店的地板 0.01 / 地毯 · 垫子 0.02 / 隔墙 1.3 / 外墙 · 柱子 2.6 / 南墙脚 0.45 / 上楼平台 1.5 / 下楼井 −1.5。
// ════════════════════════════════════════════════════════════════════════════════════════
import { CUT_H, FOOT_H, flight, floor, pillar, T, TI, WALL_H, wall, wallX, wallZ } from './house-kit';
import { type MapDef, type Prop, rect } from './mapdef';

const PI = Math.PI;
/** 楼层（墙里面）：x X0…X1、z Z0…Z1 */
const X0 = 5;
const X1 = 23;
const Z0 = 4;
const Z1 = 40;
/** A 排店面线、商店街南沿（B 排后墙）、B 排店面线、拱廊南沿（柱子） */
const ZA = 10.8;
const ZS = 15.2;
const ZB = 21.6;
const ZC = 25.4;
/** A 排四间的分界；B 排：货梯厅 | 纪念品 | 穿堂（商店街 ↔ 拱廊）| 运动营养 | 楼梯 + 电梯 */
const AX = [X0, 10, 14.5, 19.5, X1] as const;
const BX = [X0, 8.6, 12, 13.8, 16.6, X1] as const;
/** 门：正门（南墙正中）、拱廊门（东墙，商店街）、后门（西墙，货梯厅） */
const DOOR_X = 14;
const DOOR_W = 2.8;
const EAST_Z = 13;
const EAST_W = 2.4;
const BACK_Z = 19.6;
const BACK_W = 1.6;
/** 楼梯：上楼一跑、下楼一跑（往北走），电梯、货梯（门朝南） */
const UP = flight('stair-up', 16.9, 18.9, 17.6, 20.8, 'up');
const DOWN = flight('stair-down', 19.3, 21.1, 17.6, 20.8, 'down');
const LIFT: [number, number] = [22.2, 16.3];
const CARGO: [number, number] = [6.8, 16.3];

// ── A 排：专卖店 | 穿线 · 试拍吧 | 咖啡吧 | 便利店 ──
const rowA: Prop[] = [
  // 专卖店：拍子墙（北墙）、鞋墙（西墙朝东）、一架衣服、收银台（店员在台后，客人在街上排）
  { a: 'lobby:racket-wall', x: 7.6, z: Z0 + 0.2, s: 0.85 },
  { a: 'house:shop-shoe-wall', x: X0 + 0.3, z: 7.2, r: PI / 2, s: 0.9 },
  { a: 'lobby:clothes-rack', x: 8.4, z: 7.3 },
  { a: 'lobby:counter', x: 7.0, z: 9.9 },
  { a: 'coach', x: 7.2, z: 9.05, r: 0, pose: 'idle', v: 0 },
  { a: 'player', x: 6.9, z: 11.5, r: PI, pose: 'idle', v: 1, prop: 'racket' },
  // 店门口的橱窗模特（球衣 + 拍子）：专卖店的招牌，朝街
  { a: 'lobby:window-display', x: 9.0, z: 9.8 },
  { a: 'player', x: 6.6, z: 6.4, r: PI, pose: 'idle', v: 2 },
  // 穿线 · 试拍吧：试拍墙（北墙）、穿线机、送穿架（东隔墙朝西）、试挥垫上一个人在试拍、穿线柜台（穿线师在台后）
  { a: 'house:shop-demo-wall', x: 12.25, z: Z0 + 0.2, s: 0.9 },
  { a: 'lobby:stringing-machine', x: 10.6, z: 9.8 },
  { a: 'house:shop-dropoff-rack', x: AX[2] - 0.35, z: 6.6, r: -PI / 2 },
  { a: 'house:shop-swing-mat', x: 12.4, z: 7.5, s: 0.7, r: PI / 2, block: false },
  { a: 'player', x: 12.4, z: 7.6, r: 0.4, pose: 'ready', prop: 'racket', v: 3 },
  { a: 'house:shop-string-counter', x: 12.2, z: 10 },
  { a: 'coach', x: 12.6, z: 9.2, r: 0, pose: 'idle', v: 2 },
  // 咖啡吧：后吧 + 咖啡机（北墙）、吧台朝南 + 糕点柜，咖啡师在台后；台前两张吧凳一个人坐着
  { a: 'house:back-bar', x: 17, z: Z0 + 0.3, s: 0.9 },
  { a: 'lobby:cafe-counter', x: 17, z: 9.9 },
  { a: 'lobby:pastry-case', x: 16.35, z: 9.9, y: 1.1, block: false },
  { a: 'umpire', x: 17.4, z: 9.0, r: 0, pose: 'idle', v: 0 },
  { a: 'lobby:bar-stool', x: 16.4, z: 11 },
  { a: 'lobby:bar-stool', x: 17.8, z: 11 },
  { a: 'player', x: 17.8, z: 11, r: PI, pose: 'sip', prop: 'cup', seat: [0.75, 0.3], v: 0, block: false },
  // 咖啡吧往街上摆出一张小圆桌
  { a: 'patio-table', x: 18.8, z: 13.7 },
  { a: 'player', x: 18.1, z: 13.8, r: PI / 2, pose: 'sip', prop: 'cup', seat: [0.47, 0], v: 2, block: false },
  // 便利店：零食架（北墙）、饮料冷柜（东墙朝西）、小收银台
  // 便利店的招牌：北墙一整排亮着的玻璃冷柜（冷光）
  { a: 'house:shop-drinks-fridge', x: 20.6, z: Z0 + 0.4 },
  { a: 'house:shop-drinks-fridge', x: 22.2, z: Z0 + 0.4 },
  { a: 'house:shop-snack-shelves', x: X1 - 0.3, z: 7.4, r: -PI / 2, s: 0.85 },
  { a: 'house:shop-snack-shelves', x: AX[3] + 0.3, z: 7.4, r: PI / 2, s: 0.85 },
  { a: 'lobby:counter', x: 21.2, z: 9.9, s: 0.7 },
  { a: 'umpire', x: 21.4, z: 9.1, r: 0, pose: 'idle', v: 2 },
];

// ── 商店街：西头长椅 + 公告板、东头拱廊门边一对陶罐 ──
const street: Prop[] = [
  { a: 'lobby:notice-board', x: X0 + 0.1, z: 13, y: 0.3, r: PI / 2, s: 0.8 },
  { a: 'bench', x: 6.1, z: 13, r: PI / 2 },
  { a: 'player', x: 6.15, z: 12.5, r: PI / 2, pose: 'sit', v: 0, block: false },
  { a: 'pot', x: X1 - 0.5, z: 11.4 },
  { a: 'agave', x: X1 - 0.5, z: 11.4, y: 0.85, s: 0.55, block: false },
  { a: 'pot', x: X1 - 0.5, z: 14.7, s: 0.75 },
  { a: 'player', x: 14.6, z: 12.6, r: -PI / 2, pose: 'walk', v: 2 },
];

// ── B 排：货梯厅 | 纪念品店 | 运动营养 | 楼梯 + 电梯门厅 ──
const rowB: Prop[] = [
  // 货梯厅（后场，水泥地）：货梯（北墙）、刚送来的货箱、手推车、后门边一排垃圾桶
  { a: 'house:lift', x: CARGO[0], z: CARGO[1] },
  { a: 'house:shop-box-stack', x: 8.0, z: 18.0, s: 0.75 },
  { a: 'house:shop-hand-truck', x: 7.9, z: 19.6, r: -0.4 },
  { a: 'house:shop-trash-bins', x: X0 + 0.4, z: 17.4, r: PI / 2, s: 0.8 },
  // 纪念品店：两架会徽货架（北墙）、展示桌、收银台；客人在拱廊里看橱窗
  { a: 'house:shop-merch-shelves', x: 9.4, z: ZS + 0.6 },
  { a: 'house:shop-merch-shelves', x: 11.2, z: ZS + 0.6 },
  { a: 'lobby:display-table', x: 10.3, z: 18.1 },
  { a: 'lobby:counter', x: 10.3, z: 20.8, s: 0.8 },
  { a: 'coach', x: 10.3, z: 20.0, r: 0, pose: 'idle', v: 3 },
  { a: 'player', x: 10.5, z: 22.4, r: PI, pose: 'idle', v: 0 },
  // 运动营养：冷柜墙（北墙）、补剂架（西隔墙朝东）、奶昔吧台朝南（拱廊里的人排着买）
  { a: 'house:shop-fridge-wall', x: 15.2, z: ZS + 0.7 },
  { a: 'house:shop-smoothie-bar', x: 15.2, z: 20.8 },
  { a: 'umpire', x: 15.4, z: 20.0, r: 0, pose: 'idle', v: 1 },
  { a: 'player', x: 14.9, z: 22.4, r: PI, pose: 'idle', v: 3 },
  { a: 'kid', x: 15.5, z: 23.2, r: PI, pose: 'idle', v: 1 },
  // 穿堂（商店街 ↔ 南拱廊）：一个人正穿过去
  { a: 'player', x: 12.9, z: 18.6, r: PI, pose: 'walk', v: 0 },
  // 电梯门厅：电梯（门朝南）、泳池毛巾格（东墙朝西）、门口一块沙垫
  { a: 'house:lift', x: LIFT[0], z: LIFT[1] },
  { a: 'house:shop-towel-shelf', x: X1 - 0.25, z: 23.5, r: -PI / 2 },
  { a: 'house:shop-sand-mat', x: LIFT[0], z: 20.9, y: 0.02, block: false },
];

// ── 南拱廊：柱子上两丛三角梅、柱间两只陶罐 ──
const arcade: Prop[] = [
  { a: 'house:bougainvillea', x: 6.95, z: ZC + 0.45, s: 0.62, block: false },
  { a: 'house:bougainvillea', x: 21.05, z: ZC + 0.45, s: 0.62, block: false },
  { a: 'pot', x: 12.1, z: 24.6, s: 0.8 },
  { a: 'player', x: 9.2, z: 23.4, r: -PI / 2, pose: 'walk', v: 1 },
];

// ── 大堂：前台、壁炉 + 等候长椅、休息区、奖杯柜、小圆桌、树池、橱窗 ──
const outside: Prop[] = [
  // 门外一角：正门外两盏广场灯、东门外一把餐车院子的伞、后门外一张泳池躺椅
  { a: 'plaza-lamp', x: DOOR_X - 3.4, z: Z1 + 2.2, block: false },
  { a: 'plaza-lamp', x: DOOR_X + 3.4, z: Z1 + 2.2, block: false },
  { a: 'patio-umbrella', x: X1 + 2.8, z: EAST_Z + 2.0, s: 0.8, block: false },
  { a: 'deck-lounger', x: X0 - 2.6, z: BACK_Z - 1.6, r: PI / 2, s: 0.85, block: false },
];

const lobbyHall: Prop[] = [
  // 大堂北沿一道墙（拱廊在墙后）：西段壁炉（这一屏最暖的焦点）| 正中前台的会徽屏墙 | 东段奖杯柜
  { a: 'lobby:fireplace', x: 9.0, z: ZC + 0.8, s: 1.5, v: 0 },
  { a: 'lobby:club-sign', x: DOOR_X, z: ZC + 0.62, y: 1.25, s: 0.75, block: false },
  { a: 'lobby:trophy-case', x: 19.0, z: ZC + 0.6, s: 1.0 },
  // 前台：两张台子拼一条，前台员工在台后，一个会员在台前问事
  { a: 'lobby:counter', x: DOOR_X - 1, z: 28.2 },
  { a: 'lobby:counter', x: DOOR_X + 1, z: 28.2 },
  { a: 'coach', x: DOOR_X - 0.6, z: 27.3, r: 0, pose: 'idle', v: 1 },
  { a: 'player', x: DOOR_X + 0.7, z: 29.4, r: PI, pose: 'idle', v: 2, prop: 'racket' },
  // 壁炉前：红地毯 + 茶几 + 两张对着的沙发（侧对镜头）
  { a: 'lobby:rug', x: 9.0, z: 30.4, y: 0.02, s: 0.6, block: false },
  { a: 'lobby:coffee-table', x: 9.0, z: 30.0 },
  { a: 'lobby:sofa', x: 6.9, z: 30.0, r: PI / 2 },
  { a: 'lobby:sofa', x: 11.1, z: 30.0, r: -PI / 2 },
  { a: 'player', x: 7.05, z: 29.5, r: PI / 2, pose: 'sip', prop: 'cup', seat: [0.45, 0], v: 3, block: false },
  { a: 'player', x: 10.95, z: 30.6, r: -PI / 2, pose: 'sit', seat: [0.45, 0], v: 0, block: false },
  // 奖杯柜前：小圆桌两个会员边喝边聊
  { a: 'patio-table', x: 19.0, z: 29.8 },
  { a: 'player', x: 18.3, z: 29.9, r: PI / 2, pose: 'sip', prop: 'cup', seat: [0.47, 0], v: 1, block: false },
  { a: 'coach', x: 19.7, z: 29.9, r: -PI / 2, pose: 'sit', seat: [0.47, 0], block: false },
  // 西墙：等前台的长椅（孩子晃腿、家长喝东西）；东墙：树池里一棵小棕榈
  // 正门里：西边一条长椅（孩子晃腿、家长喝东西），东边树池里一棵小棕榈
  { a: 'bench', x: 9.6, z: 36.6 },
  { a: 'kid', x: 9.1, z: 36.7, pose: 'sit', v: 1, block: false },
  { a: 'player', x: 10.1, z: 36.7, pose: 'sip', prop: 'cup', v: 3, block: false },
  { a: 'kit-bag', x: 7.8, z: 37.2, r: 0.3, v: 0 },
  { a: 'tree-planter', x: 19.0, z: 36.4, s: 0.75 },
  { a: 'fan-palm', x: 19.0, z: 36.4, y: 0.45, s: 0.55, v: 1, block: false },
  // 正门里两边：陶罐 + 龙舌兰（墙角两只小陶罐）
  { a: 'pot', x: 11.9, z: Z1 - 0.9 },
  { a: 'agave', x: 11.9, z: Z1 - 0.9, y: 0.85, s: 0.55, v: 2, block: false },
  { a: 'pot', x: 16.1, z: Z1 - 0.9 },
  { a: 'agave', x: 16.1, z: Z1 - 0.9, y: 0.85, s: 0.55, block: false },
  { a: 'pot', x: 5.7, z: Z1 - 0.9 },
  { a: 'pot', x: 22.3, z: Z1 - 0.9, s: 0.7 },
];

export const lobby: MapDef = {
  id: 'lobby',
  name: '会所 1F',
  W: 28,
  D: 44,
  // 室内图的镜头范围按台面算（cover.ts，CAMFIX 2026-11-29），这个 view 只留着当远镜头时代的记录，不用
  view: { x0: X0 - 1.2, x1: X1 + 1.2, z0: 1, z1: 45 },
  interior: true,
  plates: [
    // 地板：整层浅石板（安静的大面；大堂、商店街），三个门洞外各伸出一块
    {
      id: 'floor',
      pts: [
        [X0 - T, Z0 - T],
        [X1 + T, Z0 - T],
        [X1 + T, EAST_Z - EAST_W / 2],
        [X1 + 2.4, EAST_Z - EAST_W / 2],
        [X1 + 2.4, EAST_Z + EAST_W / 2],
        [X1 + T, EAST_Z + EAST_W / 2],
        [X1 + T, Z1 + T],
        [DOOR_X + DOOR_W / 2, Z1 + T],
        [DOOR_X + DOOR_W / 2, Z1 + 2.4],
        [DOOR_X - DOOR_W / 2, Z1 + 2.4],
        [DOOR_X - DOOR_W / 2, Z1 + T],
        [X0 - T, Z1 + T],
        [X0 - T, BACK_Z + BACK_W / 2],
        [X0 - 2.4, BACK_Z + BACK_W / 2],
        [X0 - 2.4, BACK_Z - BACK_W / 2],
        [X0 - T, BACK_Z - BACK_W / 2],
      ],
      h: 0,
      top: 'paving',
      el: 'flag',
      wall: 'none',
      smooth: 0,
    },
    // 每间店自己的地板（店和走道一眼分开）：木地板 = 卖东西的店，陶砖 = 吃喝 / 拱廊，冷灰 = 后场
    floor('f-pro', rect(AX[0], Z0, AX[1], ZA), 'floorWood'),
    floor('f-string', rect(AX[1], Z0, AX[2], ZA), 'floorOak'),
    floor('f-cafe', rect(AX[2], Z0, AX[3], ZA), 'floorTile'),
    floor('f-kiosk', rect(AX[3], Z0, AX[4], ZA), 'floorCool'),
    floor('f-service', rect(BX[0], ZS, BX[1], ZB), 'floorConcrete'),
    floor('f-merch', rect(BX[1], ZS, BX[2], ZB), 'floorWood'),
    floor('f-nutri', rect(BX[3], ZS, BX[4], ZB), 'floorCool'),
    floor('f-core', rect(BX[4], ZS, BX[5], ZB), 'floorTile'),
    floor('f-arcade', rect(X0, ZB, X1, ZC + 0.3), 'floorTile'),
    // 大堂：灰青水磨石（冷一档，和商店街的暖石板、拱廊的陶砖分开）
    { id: 'f-lobby', pts: rect(X0, ZC + 0.3, X1, Z1), h: 0.01, top: 'lobbyLime', el: 'flag', wall: 'none', smooth: 0 },
    // 壁炉前地上一块火光（这一屏唯一最暖的点）
    floor('fire-glow', rect(7.2, ZC + 1.4, 10.8, ZC + 2.4), 'fireGlow', 0.015),
    // 东门、后门里面地上一块照进来的亮光（门外是室外）
    floor('sun-e', rect(X1 - 4.1, EAST_Z - 1.1, X1 - 1.1, EAST_Z + 1.1), 'curb', 0.015),
    floor('sun-w', rect(X0 + 1.0, BACK_Z - 0.75, X0 + 3.4, BACK_Z + 0.75), 'curb', 0.015),
    // 东门、后门里面一块门垫（同正门外那块）
    floor('mat-e', rect(X1 - 1.1, EAST_Z - 0.9, X1, EAST_Z + 0.9), 'rubber', 0.02),
    floor('mat-w', rect(X0, BACK_Z - 0.7, X0 + 1.0, BACK_Z + 0.7), 'rubber', 0.02),
    // 门外露出一角下一张图的地（亮的，室外）：正门外喷泉广场的石板、东门外餐车院子的石板、后门外泳池的池边石
    floor('out-s', rect(DOOR_X - 4.5, Z1 + T, DOOR_X + 4.5, Z1 + 3.4), 'paving', 0),
    floor('out-e', rect(X1 + T, EAST_Z - 2.6, X1 + 3.6, EAST_Z + 2.6), 'paving', 0),
    floor('out-w', rect(X0 - 3.6, BACK_Z - 2.2, X0 - T, BACK_Z + 2.2), 'poolStone', 0),
    floor('f-mat', rect(DOOR_X - 1, Z1 + 0.2, DOOR_X + 1, Z1 + 1.6), 'rubber', 0.02),
    // 楼梯：上楼的平台、下楼的井（井在台阶跑的北头）
    ...UP.plates,
    ...DOWN.plates,
    // 外墙：北墙（高）、西墙（后门）、东墙（拱廊门）、南墙脚（矮，正门）
    wall('wall-n', X0 - T, Z0 - T, X1 + T, Z0, WALL_H),
    ...wallZ('wall-w', Z0, Z1 + T, X0 - T, T, WALL_H, [[BACK_Z, BACK_W]]),
    ...wallZ('wall-e', Z0, Z1 + T, X1, T, WALL_H, [[EAST_Z, EAST_W]]),
    ...wallX('wall-s', X0, X1, Z1, T, FOOT_H, [[DOOR_X, DOOR_W]]),
    // A 排的隔墙（店面朝南敞着）
    wall('a1', AX[1] - TI / 2, Z0, AX[1] + TI / 2, ZA - 0.6),
    wall('a2', AX[2] - TI / 2, Z0, AX[2] + TI / 2, ZA - 0.6),
    wall('a3', AX[3] - TI / 2, Z0, AX[3] + TI / 2, ZA - 0.6),
    // B 排：后墙（商店街南沿）、隔墙、货梯厅的门墙（后场关着门，只留一道门洞）
    ...wallX('b-back', X0, X1, ZS, TI, CUT_H, [[(BX[2] + BX[3]) / 2, BX[3] - BX[2] - TI]]),
    wall('b1', BX[1] - TI / 2, ZS, BX[1] + TI / 2, ZB),
    wall('b2', BX[2] - TI / 2, ZS, BX[2] + TI / 2, ZB - 0.6),
    wall('b3', BX[3] - TI / 2, ZS, BX[3] + TI / 2, ZB - 0.6),
    wall('b4', BX[4] - TI / 2, ZS, BX[4] + TI / 2, ZB - 0.6),
    ...wallX('b-svc', X0, BX[1], ZB - TI, TI, CUT_H, [[7.6, 1.4]]),
    // 南拱廊的柱子 + 前台背后的会徽屏墙
    // 大堂北沿：壁炉墙 | 前台屏墙 | 奖杯墙（三段之间、两头各留一道口进拱廊），墙头两根方柱
    wall('fire-wall', 6.8, ZC - 0.2, 11.2, ZC + 0.3, 2.2),
    wall('screen', 12.6, ZC - 0.2, 15.4, ZC + 0.3, 2.2),
    wall('trophy-wall', 16.8, ZC - 0.2, 21.2, ZC + 0.3, 2.2),
    pillar('col-1', 6.8, ZC + 0.05),
    pillar('col-2', 11.2, ZC + 0.05),
    pillar('col-3', 16.8, ZC + 0.05),
    pillar('col-4', 21.2, ZC + 0.05),
  ],
  strips: [],
  stairs: [UP.stair, DOWN.stair],
  courts: [],
  props: [...rowA, ...street, ...rowB, ...arcade, ...lobbyHall, ...outside],
  noWalk: [],
  exits: [
    { to: 'plaza', entry: 'fromLobby', at: [DOOR_X, Z1 + 2], r: 0.9 },
    { to: 'food', entry: 'fromHouse', at: [X1 + 2, EAST_Z], r: 0.9 },
    { to: 'oasis', entry: 'fromLobby', at: [X0 - 2, BACK_Z], r: 0.8 },
    { to: 'house2f', entry: 'fromStairs', at: UP.top, r: 0.6 },
    { to: 'houseb1', entry: 'fromStairs', at: DOWN.top, r: 0.6 },
    { to: 'house2f', entry: 'fromLift', at: [LIFT[0], LIFT[1] + 1.05], r: 0.5 },
    { to: 'houseb1', entry: 'fromCargo', at: [CARGO[0], CARGO[1] + 1.05], r: 0.5 },
  ],
  entries: {
    fromPlaza: { at: [DOOR_X, Z1 - 1.6], yaw: PI },
    fromFood: { at: [X1 - 1.6, EAST_Z], yaw: -PI / 2 },
    fromOasis: { at: [X0 + 1.4, BACK_Z], yaw: PI / 2 },
    // 从 2F 下来：站在上楼那一跑的脚下；从 B1 上来：站在下楼那一跑的口上
    fromUp: { at: [18.6, 22.4], yaw: 0 },
    fromDown: { at: [20.4, 22.4], yaw: 0 },
    fromLift: { at: [LIFT[0], LIFT[1] + 2.7], yaw: 0 },
    fromCargo: { at: [CARGO[0], CARGO[1] + 2.6], yaw: 0 },
  },
  start: { at: [DOOR_X, Z1 - 1.6], yaw: PI },
  clouds: [],
  shot: { port: [DOOR_X, 22], land: [DOOR_X, 24] },
  spots: [
    { id: 'door-plaza', kind: 'door', at: [DOOR_X, Z1 + 1], yaw: PI, note: '正门（← 喷泉广场）' },
    { id: 'door-food', kind: 'door', at: [X1 + 1, EAST_Z], yaw: -PI / 2, note: '东墙拱廊门（← 餐车院子）' },
    { id: 'door-oasis', kind: 'door', at: [X0 - 1, BACK_Z], yaw: PI / 2, note: '后门（← 歇脚 · 泳池）' },
    { id: 'reception', kind: 'work', at: [DOOR_X + 0.6, 27.3], yaw: 0, note: '前台后面（前台员工 / 总监）' },
    { id: 'reception-q', kind: 'queue', at: [DOOR_X - 0.6, 29.4], yaw: PI, note: '前台前排队，往南排' },
    { id: 'wait-bench', kind: 'rest', at: [9.6, 36.7], yaw: 0, seat: 0.45, note: '正门里的长椅（等前台）' },
    { id: 'racket-wall', kind: 'watch', at: [7.6, 5.6], yaw: PI, note: '专卖店：看拍子墙' },
    { id: 'shoe-wall', kind: 'watch', at: [6.4, 8.2], yaw: -PI / 2, note: '专卖店：挑鞋' },
    { id: 'till', kind: 'work', at: [6.6, 9.05], yaw: 0, note: '专卖店收银台后面' },
    { id: 'till-q', kind: 'queue', at: [7.0, 11.4], yaw: PI, note: '专卖店收银台前排队' },
    { id: 'stringing', kind: 'work', at: [11.7, 9.2], yaw: 0, note: '穿线柜台后面' },
    { id: 'demo-swing', kind: 'watch', at: [12.4, 7.6], yaw: 0, note: '试挥垫上试拍' },
    { id: 'cafe-bar', kind: 'work', at: [17.4, 9.0], yaw: 0, note: '咖啡吧台后面' },
    { id: 'cafe-q', kind: 'queue', at: [16.6, 11.6], yaw: PI, note: '咖啡吧台前排队' },
    { id: 'cafe-stool', kind: 'rest', at: [16.4, 11], yaw: PI, seat: 0.75, note: '吧凳' },
    { id: 'kiosk-till', kind: 'work', at: [21.4, 9.1], yaw: 0, note: '便利店收银台后面' },
    { id: 'street-bench', kind: 'rest', at: [6.15, 13.5], yaw: PI / 2, seat: 0.45, note: '商店街西头长椅' },
    { id: 'notice', kind: 'watch', at: [6.6, 14.3], yaw: -PI / 2, note: '看公告板' },
    { id: 'merch-till', kind: 'work', at: [10.3, 20.0], yaw: 0, note: '纪念品店收银台后面' },
    { id: 'merch-window', kind: 'watch', at: [11.4, 22.4], yaw: PI, note: '拱廊里看纪念品店' },
    { id: 'smoothie', kind: 'work', at: [15.4, 20.0], yaw: 0, note: '奶昔吧台后面' },
    { id: 'smoothie-q', kind: 'queue', at: [14.9, 22.4], yaw: PI, note: '奶昔吧台前排队' },
    { id: 'lift-wait', kind: 'watch', at: [21.6, 19.6], yaw: PI, note: '等电梯' },
    { id: 'cargo-boxes', kind: 'work', at: [8.0, 19.2], yaw: PI, note: '货梯厅：送来的货箱' },
    { id: 'sofa-w', kind: 'rest', at: [7.05, 30.3], yaw: PI / 2, seat: 0.45, note: '西沙发（壁炉前）' },
    { id: 'sofa-e', kind: 'rest', at: [10.95, 29.3], yaw: -PI / 2, seat: 0.45, note: '东沙发（壁炉前）' },
    { id: 'chat-table', kind: 'rest', at: [19.7, 29.9], yaw: -PI / 2, seat: 0.47, note: '奖杯柜前的小圆桌' },
    { id: 'trophy', kind: 'watch', at: [19.0, 27.0], yaw: PI, note: '看奖杯柜' },
    { id: 'fire', kind: 'watch', at: [9.0, 27.4], yaw: PI, note: '烤火' },
  ],
  walks: [
    { name: '正门 → 前台', from: [DOOR_X, Z1 - 1.6], to: [DOOR_X - 0.6, 29.6] },
    { name: '正门 → 专卖店收银台前', from: [DOOR_X, Z1 - 1.6], to: [7.6, 11.6] },
    { name: '正门 → 咖啡吧前', from: [DOOR_X, Z1 - 1.6], to: [16.6, 11.8] },
    { name: '正门 → 壁炉前', from: [DOOR_X, Z1 - 1.6], to: [9.0, 32.2] },
    { name: '正门 → 拱廊（西口）', from: [DOOR_X, Z1 - 1.6], to: [6.0, 23.6] },
    { name: '东门 → 奶昔吧前', from: [X1 - 1.6, EAST_Z], to: [15.8, 22.6] },
    { name: '走出正门', from: [DOOR_X, 32], to: [DOOR_X, Z1 + 2], expect: 'plaza' },
    { name: '走出东门（拱廊）', from: [14, EAST_Z], to: [X1 + 2, EAST_Z], expect: 'food' },
    { name: '走出后门', from: [7.6, 23], to: [X0 - 2, BACK_Z], expect: 'oasis' },
    { name: '上楼', from: [DOOR_X, 32], to: UP.top, expect: 'house2f' },
    { name: '下楼', from: [DOOR_X, 32], to: DOWN.top, expect: 'houseb1' },
    { name: '坐电梯', from: [DOOR_X, 32], to: [LIFT[0], LIFT[1] + 1.05], expect: 'house2f' },
  ],
};
