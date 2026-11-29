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
import { type MapDef, type Prop, rect, type Spot } from './mapdef';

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

// ── 东翼 · 球员门诊（CLINIC-SPACE，2026-11-29；房间、锚点、交接见 docs/lab/2026-11-26-stier/clinic-space.md）──
// 原来的东墙（x X1…X1+T）留着当大堂和东翼之间的墙：商店街那道门洞照旧（街一直往东通到东翼外墙上新开的拱廊门 → 餐车院子），
// 南头新开一道宽口进候诊。东翼 x X1+T…XE（7.8 米），从北到南：
//   器材库（"药房"，z Z0…ZQ）：北墙 A / B / C 三架带号的货架，窗口开在商店街上（管器材的人在窗口里），门口一本器材手册；
//   商店街（接着往东，到东翼外墙的拱廊门）；
//   诊室走廊（西边 x X1+T…XC，南北向）+ 走廊东边三间：录像分析（"X 光"）| 体能（"心电"）| 理疗（"病床"），门开在走廊上，门牌是立在墙头的图标牌；
//   候诊（南头一整间，和大堂之间一道宽口）。
const XE = 31.4;
const XC = 26.0;
/** 器材库的南墙（窗口）、三间诊室的北墙线（录像 | 体能 | 理疗 | 候诊） */
const ZQ = 10.5;
const RZ = [ZS, 21.8, 28.4, 35.0] as const;
/** 器材库的门、窗口（商店街上）；诊室的门（走廊上，门洞中心 z）；大堂 → 候诊的宽口 */
const EQ_DOOR = 24.5;
const EQ_WIN = 28.2;
const ROOM_DOOR = [18.8, 25.6, 33.9] as const;
const WAIT_Z = 37.6;
const WAIT_W = 3.6;
/** 器材库三架货架每层放什么（1 = 上层、2 = 中层、3 = 下层；货架资产 clinic-shelf 的 v 0/1/2 = A/B/C 照这张表画） */
export const SHELF = {
  A: ['线（一卷卷）', '避震器（小盒）', '手胶（一筒筒）'],
  B: ['护肘', '肌贴（一卷卷）', '护腕 · 绷带'],
  C: ['冰袋', '电解质（瓶 · 粉罐）', '毛巾'],
} as const;
/** 门牌：立在墙头（隔墙顶 CUT_H）的图标牌，朝镜头。v：0 穿线 1 器材 2 录像 3 体能 4 理疗 */
const plaque = (x: number, z: number, v: number): Prop => ({ a: 'clinic-plaque', x, z, y: CUT_H, v, block: false });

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
  // 门诊的穿线间（CLINIC-SPACE）：北墙西头一架线（一卷卷线），试拍墙往东挪；西墙边一张小台（避震器盒、握把皮）；
  // 柜台上老教练的平板；墙头一块门牌（球拍）
  { a: 'clinic-string-wall', x: 10.85, z: Z0 + 0.2 },
  { a: 'house:shop-demo-wall', x: 12.95, z: Z0 + 0.2, s: 0.9 },
  { a: 'lobby:stringing-machine', x: 10.6, z: 9.8 },
  { a: 'clinic-string-bench', x: 10.55, z: 7.3, r: PI / 2 },
  { a: 'house:shop-dropoff-rack', x: AX[2] - 0.35, z: 6.6, r: -PI / 2 },
  { a: 'house:shop-swing-mat', x: 12.4, z: 7.5, s: 0.7, r: PI / 2, block: false },
  { a: 'player', x: 12.4, z: 7.6, r: 0.4, pose: 'ready', prop: 'racket', v: 3 },
  { a: 'house:shop-string-counter', x: 12.2, z: 10 },
  { a: 'clinic-tablet', x: 12.95, z: 9.9, y: 1.0, block: false },
  { a: 'coach', x: 12.6, z: 9.2, r: 0, pose: 'idle', v: 2 },
  plaque(AX[2], ZA - 0.75, 0),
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

// ── 东翼 · 球员门诊（CLINIC-SPACE）──
const clinic: Prop[] = [
  // 器材库（"药房"）：北墙 A / B / C 三架货架（每架三层：1 上、2 中、3 下），东墙一只冰柜，中间一张分拣台，西北角一摞箱子；
  // 南墙上的窗口（管器材的人站在窗口里、脸朝街），门口（街上）一本器材手册
  { a: 'clinic-shelf', x: 25.2, z: Z0 + 0.3, v: 0 },
  { a: 'clinic-shelf', x: 27.5, z: Z0 + 0.3, v: 1 },
  { a: 'clinic-shelf', x: 29.8, z: Z0 + 0.3, v: 2 },
  { a: 'clinic-ice-chest', x: XE - 0.35, z: 7.4, r: -PI / 2 },
  // 中间一排大货（备货：一桶桶水、纸箱、一筐筐球；B1 储藏间那种架子），西边留一条从门到货架的过道
  { a: 'house:gym-store-shelves', x: 27.2, z: 7.1 },
  { a: 'house:gym-store-shelves', x: 29.6, z: 7.1 },
  { a: 'house:shop-box-stack', x: XE - 0.6, z: 9.7, s: 0.6 },
  { a: 'clinic-window-counter', x: EQ_WIN, z: ZQ + 0.15 },
  { a: 'umpire', x: EQ_WIN + 0.3, z: ZQ - 0.75, r: 0, pose: 'idle', v: 1 },
  plaque(26.1, ZQ + 0.15, 1),
  { a: 'clinic-manual-stand', x: 25.9, z: ZQ + 1.0 },
  { a: 'player', x: EQ_WIN - 0.4, z: ZQ + 1.2, r: PI, pose: 'idle', v: 2, prop: 'racket' },
  // 走廊（西边）：靠墙三条长椅（等着进诊室的人），北口一盆龙舌兰；每间门边墙头一块门牌
  { a: 'pot', x: X1 + T + 0.45, z: ZS + 0.7, s: 0.8 },
  { a: 'agave', x: X1 + T + 0.45, z: ZS + 0.7, y: 0.7, s: 0.45, block: false },
  { a: 'bench', x: X1 + T + 0.35, z: 22.6, r: PI / 2 },
  { a: 'player', x: X1 + T + 0.4, z: 22.1, r: PI / 2, pose: 'sit', v: 3, block: false },
  { a: 'bench', x: X1 + T + 0.35, z: 29.6, r: PI / 2 },
  { a: 'coach', x: X1 + T + 0.4, z: 30.1, r: PI / 2, pose: 'sit', v: 1, block: false },
  plaque(XC + TI / 2, ROOM_DOOR[0] - 1.0, 2),
  plaque(XC + TI / 2, ROOM_DOOR[1] - 1.0, 3),
  plaque(XC + TI / 2, ROOM_DOOR[2] - 1.0, 4),
  // 录像分析室（"X 光"）：中间一块发球区地胶（一个人在上面挥拍），东南一台三脚架摄像机对着他；东北角录像桌 + 两块显示器（朝镜头）；
  // 西北一盏补光灯，西南一筐球
  { a: 'clinic-serve-mat', x: 28.6, z: 18.9, block: false },
  { a: 'player', x: 28.6, z: 19.6, r: 0, pose: 'ready', prop: 'racket', v: 0 },
  { a: 'clinic-cam-tripod', x: 30.7, z: 19.4, r: -PI / 2 },
  { a: 'coach', x: 30.9, z: 20.5, r: -PI / 2, pose: 'idle', v: 0 },
  { a: 'clinic-video-desk', x: 30.2, z: RZ[0] + TI + 0.4 },
  { a: 'clinic-softbox', x: 26.95, z: 16.2, r: 0.6 },
  { a: 'ball-cart', x: 27.0, z: 21.0, s: 0.8 },
  // 体能室（"心电"）：西北一台跑步机（一个人在跑、脸朝镜头）+ 旁边的心率监视器；东北一张击球网，网前一个人，
  // 背后测速雷达（读数朝镜头）；地上一条敏捷梯
  { a: 'house:gym-treadmill', x: 27.1, z: 23.4 },
  { a: 'player', x: 27.1, z: 23.4, y: 0.28, r: 0, pose: 'walk', v: 1, block: false },
  { a: 'clinic-hr-monitor', x: 28.25, z: 23.1 },
  { a: 'clinic-hit-net', x: 30.3, z: RZ[1] + TI + 0.4 },
  { a: 'player', x: 30.3, z: 24.6, r: PI, pose: 'ready', prop: 'racket', v: 2 },
  { a: 'clinic-radar', x: 29.6, z: 26.2 },
  // 敏捷梯铺在南边（再往南 1.3 米会被隔墙挡住）
  { a: 'clinic-ladder', x: 27.75, z: 26.0, r: PI / 2, s: 0.8, block: false },
  // 理疗室（"病床"）：北墙老教练的小黑板 + 挂着的弹力带；两张理疗床（西边一张上坐着人，理疗师在旁边）；
  // 东墙泡沫轴架、毛巾架，南边一只冰敷桶
  { a: 'clinic-coach-board', x: 27.5, z: RZ[2] + TI + 0.05, y: 0.35, block: false },
  { a: 'clinic-band-hooks', x: 30.1, z: RZ[2] + TI + 0.05, y: 0.3, block: false },
  { a: 'house:physio-table', x: 27.5, z: 31.3 },
  { a: 'player', x: 27.5, z: 31.7, r: 0, pose: 'sit', seat: [0.75, 0.35], v: 3, block: false },
  { a: 'coach', x: 28.4, z: 31.4, r: -PI / 2, pose: 'idle', v: 2 },
  { a: 'house:physio-table', x: 29.9, z: 31.3 },
  { a: 'house:gym-roller-rack', x: XE - 0.25, z: 30.2, r: -PI / 2 },
  { a: 'clinic-towel-rack', x: XE - 0.25, z: 32.8, r: -PI / 2 },
  { a: 'clinic-supply-cart', x: 28.7, z: 33.0 },
  { a: 'clinic-ice-bucket', x: 30.3, z: 33.4 },
  // 候诊（南头）：两排连排椅朝北（对着诊室），北墙一台饮料柜，东墙饮水机，西南一张放杂志的矮桌，东南角一盆树
  { a: 'clinic-wait-chairs', x: 29.2, z: 36.7, r: PI },
  { a: 'clinic-wait-chairs', x: 29.2, z: 38.3, r: PI },
  { a: 'player', x: 28.6, z: 36.65, r: PI, pose: 'sit', seat: [0.45, 0], v: 0, block: false },
  { a: 'player', x: 29.8, z: 38.25, r: PI, pose: 'sip', prop: 'cup', seat: [0.45, 0], v: 1, block: false },
  { a: 'house:shop-drinks-fridge', x: 26.9, z: RZ[3] + TI + 0.4 },
  { a: 'lobby:coffee-table', x: 26.6, z: 38.7 },
  { a: 'house:gym-water', x: XE - 0.35, z: 36.4, r: -PI / 2 },
  { a: 'tree-planter', x: XE - 0.6, z: 39.2, s: 0.6 },
  { a: 'fan-palm', x: XE - 0.6, z: 39.2, y: 0.36, s: 0.45, block: false },
];

// ── 大堂：前台、壁炉 + 等候长椅、休息区、奖杯柜、小圆桌、树池、橱窗 ──
const outside: Prop[] = [
  // 门外一角：正门外两盏广场灯、东门外一把餐车院子的伞、后门外一张泳池躺椅
  { a: 'plaza-lamp', x: DOOR_X - 3.4, z: Z1 + 2.2, block: false },
  { a: 'plaza-lamp', x: DOOR_X + 3.4, z: Z1 + 2.2, block: false },
  { a: 'patio-umbrella', x: XE + 2.8, z: EAST_Z + 2.0, s: 0.8, block: false },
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
  // 门诊的叫号（CLINIC-SPACE）：前台东头一块红字叫号牌；台前一条排队栏（往南排）；台南两组候诊连排椅（朝北对着前台），中间留出正门 → 前台的路
  { a: 'clinic-call-board', x: DOOR_X + 2.6, z: 27.7 },
  { a: 'clinic-queue-posts', x: DOOR_X - 1.6, z: 30.9 },
  { a: 'clinic-queue-posts', x: DOOR_X + 0.1, z: 30.9 },
  { a: 'clinic-wait-chairs', x: 11.4, z: 33.2, r: PI },
  { a: 'clinic-wait-chairs', x: 11.4, z: 34.8, r: PI },
  { a: 'clinic-wait-chairs', x: 11.6, z: 36.4, r: PI },
  { a: 'clinic-wait-chairs', x: 17.0, z: 33.2, r: PI },
  { a: 'clinic-wait-chairs', x: 17.0, z: 34.8, r: PI },
  { a: 'clinic-wait-chairs', x: 17.0, z: 36.4, r: PI },
  { a: 'player', x: 10.8, z: 33.15, r: PI, pose: 'sit', seat: [0.45, 0], v: 1, prop: 'racket', block: false },
  { a: 'coach', x: 12.0, z: 34.8, r: PI, pose: 'sit', seat: [0.45, 0], v: 3, block: false },
  { a: 'player', x: 16.4, z: 33.15, r: PI, pose: 'sip', prop: 'cup', seat: [0.45, 0], v: 0, block: false },
  { a: 'kid', x: 17.6, z: 34.8, r: PI, pose: 'sit', seat: [0.45, 0], v: 3, block: false },
  { a: 'player', x: 17.0, z: 36.35, r: PI, pose: 'sit', seat: [0.45, 0], v: 2, block: false },
  { a: 'kit-bag', x: 15.6, z: 35.6, r: 0.2, v: 1 },
  // 正门和前台之间一个矮树池岛（两丛龙舌兰，不挡前台；进门的人从两边绕过去）
  { a: 'tree-planter', x: DOOR_X, z: 34.8, s: 0.9 },
  { a: 'agave', x: DOOR_X - 0.2, z: 34.7, y: 0.5, s: 0.75, v: 1, block: false },
  { a: 'agave', x: DOOR_X + 0.35, z: 35.0, y: 0.5, s: 0.5, v: 2, block: false },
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
  W: 36,
  D: 44,
  // 室内图的镜头范围按台面算（cover.ts，CAMFIX 2026-11-29），这个 view 只留着当远镜头时代的记录，不用（东翼加上以后 x1 到 XE）
  view: { x0: X0 - 1.2, x1: XE + 1.2, z0: 1, z1: 45 },
  interior: true,
  plates: [
    // 地板：整层浅石板（安静的大面；大堂、商店街），三个门洞外各伸出一块
    {
      id: 'floor',
      pts: [
        [X0 - T, Z0 - T],
        [XE + T, Z0 - T],
        [XE + T, EAST_Z - EAST_W / 2],
        [XE + 2.4, EAST_Z - EAST_W / 2],
        [XE + 2.4, EAST_Z + EAST_W / 2],
        [XE + T, EAST_Z + EAST_W / 2],
        [XE + T, Z1 + T],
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
    // 东翼 · 门诊的地：器材库水泥、走廊 + 候诊冷灰砖、录像橡木、体能蓝胶垫、理疗木地板（每间一种，一眼分开）
    floor('f-equip', rect(X1 + T, Z0, XE, ZQ), 'floorConcrete'),
    floor('f-hall', rect(X1 + T, ZS, XC, RZ[3]), 'floorCool'),
    floor('f-wait', rect(X1 + T, RZ[3], XE, Z1), 'floorCool'),
    floor('f-video', rect(XC + TI, RZ[0], XE, RZ[1]), 'floorOak'),
    floor('f-fit', rect(XC + TI, RZ[1], XE, RZ[2]), 'gymMat'),
    floor('f-physio', rect(XC + TI, RZ[2], XE, RZ[3]), 'floorWood'),
    // 壁炉前地上一块火光（这一屏唯一最暖的点）
    floor('fire-glow', rect(7.2, ZC + 1.4, 10.8, ZC + 2.4), 'fireGlow', 0.015),
    // 东门、后门里面地上一块照进来的亮光（门外是室外）
    floor('sun-e', rect(XE - 4.1, EAST_Z - 1.1, XE - 1.1, EAST_Z + 1.1), 'curb', 0.015),
    floor('sun-w', rect(X0 + 1.0, BACK_Z - 0.75, X0 + 3.4, BACK_Z + 0.75), 'curb', 0.015),
    // 东门、后门里面一块门垫（同正门外那块）
    floor('mat-e', rect(XE - 1.1, EAST_Z - 0.9, XE, EAST_Z + 0.9), 'rubber', 0.02),
    floor('mat-w', rect(X0, BACK_Z - 0.7, X0 + 1.0, BACK_Z + 0.7), 'rubber', 0.02),
    // 门外露出一角下一张图的地（亮的，室外）：正门外喷泉广场的石板、东门外餐车院子的石板、后门外泳池的池边石
    floor('out-s', rect(DOOR_X - 4.5, Z1 + T, DOOR_X + 4.5, Z1 + 3.4), 'paving', 0),
    floor('out-e', rect(XE + T, EAST_Z - 2.6, XE + 3.6, EAST_Z + 2.6), 'paving', 0),
    floor('out-w', rect(X0 - 3.6, BACK_Z - 2.2, X0 - T, BACK_Z + 2.2), 'poolStone', 0),
    floor('f-mat', rect(DOOR_X - 1, Z1 + 0.2, DOOR_X + 1, Z1 + 1.6), 'rubber', 0.02),
    // 楼梯：上楼的平台、下楼的井（井在台阶跑的北头）
    ...UP.plates,
    ...DOWN.plates,
    // 外墙：北墙（高）、西墙（后门）、东墙（拱廊门）、南墙脚（矮，正门）
    wall('wall-n', X0 - T, Z0 - T, XE + T, Z0, WALL_H),
    ...wallZ('wall-w', Z0, Z1 + T, X0 - T, T, WALL_H, [[BACK_Z, BACK_W]]),
    // 原来的东墙 = 大堂和东翼之间的墙：商店街的门洞照旧、南头一道宽口进候诊
    ...wallZ('wall-e', Z0, Z1 + T, X1, T, WALL_H, [
      [EAST_Z, EAST_W],
      [WAIT_Z, WAIT_W],
    ]),
    ...wallZ('wall-e2', Z0, Z1 + T, XE, T, WALL_H, [[EAST_Z, EAST_W]]),
    ...wallX('wall-s', X0, XE, Z1, T, FOOT_H, [[DOOR_X, DOOR_W]]),
    // 东翼：器材库的南墙（门 + 窗口，窗口里是柜台）、诊室的西墙（每间一道门，开在走廊上）、北墙线（隔墙）
    ...wallX('eq-s', X1 + T, XE, ZQ, TI, CUT_H, [
      [EQ_DOOR, 1.2],
      [EQ_WIN, 3.0],
    ]),
    ...wallZ(
      'cl-w',
      RZ[0],
      RZ[3] + TI,
      XC,
      TI,
      CUT_H,
      ROOM_DOOR.map((z): [number, number] => [z, 1.2]),
    ),
    wall('cl-n0', XC, RZ[0], XE, RZ[0] + TI),
    wall('cl-n1', XC + TI, RZ[1], XE, RZ[1] + TI),
    wall('cl-n2', XC + TI, RZ[2], XE, RZ[2] + TI),
    wall('cl-n3', XC, RZ[3], XE, RZ[3] + TI),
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
  props: [...rowA, ...street, ...rowB, ...arcade, ...lobbyHall, ...clinic, ...outside],
  noWalk: [],
  exits: [
    { to: 'plaza', entry: 'fromLobby', at: [DOOR_X, Z1 + 2], r: 0.9 },
    { to: 'food', entry: 'fromHouse', at: [XE + 2, EAST_Z], r: 0.9 },
    { to: 'oasis', entry: 'fromLobby', at: [X0 - 2, BACK_Z], r: 0.8 },
    { to: 'house2f', entry: 'fromStairs', at: UP.top, r: 0.6 },
    { to: 'houseb1', entry: 'fromStairs', at: DOWN.top, r: 0.6 },
    { to: 'house2f', entry: 'fromLift', at: [LIFT[0], LIFT[1] + 1.05], r: 0.5 },
    { to: 'houseb1', entry: 'fromCargo', at: [CARGO[0], CARGO[1] + 1.05], r: 0.5 },
  ],
  entries: {
    fromPlaza: { at: [DOOR_X, Z1 - 1.6], yaw: PI },
    fromFood: { at: [XE - 1.6, EAST_Z], yaw: -PI / 2 },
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
    { id: 'door-food', kind: 'door', at: [XE + 1, EAST_Z], yaw: -PI / 2, note: '东翼外墙的拱廊门（← 餐车院子）' },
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
    // ── 球员门诊（CLINIC-SPACE）：给玩法的锚点 'lobby:<id>'（表和"专门画的一幕"的说明在 docs/lab/2026-11-26-stier/clinic-space.md）──
    // 门诊的站都用 work（life 不派闲人去站；chores 只认自己的 id），坐的地方用 rest
    { id: 'desk-queue', kind: 'work', at: [13.25, 29.7], yaw: PI, note: '门诊：排队栏的队头（往南排）' },
    { id: 'call-board', kind: 'work', at: [DOOR_X + 2.6, 28.6], yaw: PI, note: '门诊：叫号牌前' },
    { id: 'wait-w', kind: 'rest', at: [11.4, 33.2], yaw: PI, seat: 0.45, note: '门诊：大堂西边的候诊椅' },
    { id: 'wait-e', kind: 'rest', at: [17.6, 33.2], yaw: PI, seat: 0.45, note: '门诊：大堂东边的候诊椅' },
    { id: 'stringer', kind: 'work', at: [10.6, 9.0], yaw: 0, note: '门诊 · 穿线间：穿线机后面' },
    { id: 'string-wall', kind: 'work', at: [10.85, 5.1], yaw: PI, note: '门诊 · 穿线间：线架前（挑线）' },
    { id: 'string-bench', kind: 'work', at: [11.3, 7.3], yaw: -PI / 2, note: '门诊 · 穿线间：避震器 / 握把皮台' },
    { id: 'racket-rack', kind: 'work', at: [13.6, 6.6], yaw: PI / 2, note: '门诊 · 穿线间：送穿架（拍子架）' },
    { id: 'coach-tablet', kind: 'work', at: [12.95, 10.9], yaw: PI, note: '门诊 · 穿线间：柜台上老教练的平板' },
    { id: 'equip-window', kind: 'work', at: [EQ_WIN, ZQ + 1.0], yaw: PI, note: '门诊 · 器材库：窗口前（总监要东西）' },
    {
      id: 'equip-keeper',
      kind: 'work',
      at: [EQ_WIN + 0.3, ZQ - 0.75],
      yaw: 0,
      note: '门诊 · 器材库：管器材的人（窗口里）',
    },
    { id: 'equip-manual', kind: 'work', at: [25.9, ZQ + 1.6], yaw: PI, note: '门诊 · 器材库：门口的器材手册' },
    { id: 'equip-door', kind: 'work', at: [EQ_DOOR, ZQ + 0.9], yaw: PI, note: '门诊 · 器材库：门口' },
    ...(['A', 'B', 'C'] as const).flatMap((c, i) =>
      [1, 2, 3].map(
        (n): Spot => ({
          id: `equip-shelf-${c}${n}`,
          kind: 'work',
          at: [25.2 + 2.3 * i, Z0 + 1.2],
          yaw: PI,
          note: `门诊 · 器材库：${c} 架第 ${n} 层（${SHELF[c][n - 1]}）`,
        }),
      ),
    ),
    { id: 'equip-chest', kind: 'work', at: [XE - 1.1, 7.4], yaw: PI / 2, note: '门诊 · 器材库：冰柜（冰袋）' },
    {
      id: 'video-door',
      kind: 'work',
      at: [XC - 0.7, ROOM_DOOR[0]],
      yaw: -PI / 2,
      note: '门诊 · 录像分析：门口（走廊上）',
    },
    { id: 'video-mat', kind: 'work', at: [28.6, 19.6], yaw: 0, note: '门诊 · 录像分析：发球区上（病人挥拍）' },
    { id: 'video-cam', kind: 'work', at: [30.95, 20.5], yaw: -PI / 2, note: '门诊 · 录像分析：摄像机后面' },
    { id: 'video-screen', kind: 'work', at: [30.2, 17.2], yaw: PI, note: '门诊 · 录像分析：显示器前' },
    { id: 'fit-door', kind: 'work', at: [XC - 0.7, ROOM_DOOR[1]], yaw: -PI / 2, note: '门诊 · 体能：门口（走廊上）' },
    { id: 'fit-treadmill', kind: 'work', at: [27.1, 23.4], yaw: 0, note: '门诊 · 体能：跑步机上（跑带顶 y 0.28）' },
    { id: 'fit-monitor', kind: 'work', at: [28.25, 23.9], yaw: PI, note: '门诊 · 体能：心率监视器前' },
    { id: 'fit-net', kind: 'work', at: [30.3, 24.6], yaw: PI, note: '门诊 · 体能：击球网前（病人打）' },
    { id: 'fit-radar', kind: 'work', at: [29.6, 26.9], yaw: PI, note: '门诊 · 体能：测速雷达后面' },
    {
      id: 'physio-door',
      kind: 'work',
      at: [XC - 0.7, ROOM_DOOR[2]],
      yaw: -PI / 2,
      note: '门诊 · 理疗：门口（走廊上）',
    },
    { id: 'physio-bed-1', kind: 'rest', at: [27.5, 31.7], yaw: 0, seat: 0.75, note: '门诊 · 理疗：西边那张床' },
    { id: 'physio-bed-2', kind: 'rest', at: [29.9, 31.7], yaw: 0, seat: 0.75, note: '门诊 · 理疗：东边那张床' },
    { id: 'physio-therapist', kind: 'work', at: [28.4, 31.4], yaw: -PI / 2, note: '门诊 · 理疗：理疗师' },
    { id: 'physio-board', kind: 'work', at: [27.5, 29.7], yaw: PI, note: '门诊 · 理疗：老教练的小黑板前' },
    { id: 'physio-bands', kind: 'work', at: [30.1, 29.7], yaw: PI, note: '门诊 · 理疗：弹力带' },
    { id: 'physio-towels', kind: 'work', at: [XE - 0.9, 32.8], yaw: PI / 2, note: '门诊 · 理疗：毛巾架' },
    { id: 'physio-ice', kind: 'work', at: [30.3, 32.6], yaw: 0, note: '门诊 · 理疗：冰敷桶' },
    {
      id: 'hall-bench-n',
      kind: 'rest',
      at: [X1 + T + 0.4, 22.6],
      yaw: PI / 2,
      seat: 0.45,
      note: '门诊：走廊北边的长椅',
    },
    {
      id: 'hall-bench-s',
      kind: 'rest',
      at: [X1 + T + 0.4, 29.6],
      yaw: PI / 2,
      seat: 0.45,
      note: '门诊：走廊南边的长椅',
    },
    { id: 'wait-clinic', kind: 'rest', at: [29.2, 36.7], yaw: PI, seat: 0.45, note: '门诊：候诊（南头）的椅子' },
  ],
  walks: [
    { name: '正门 → 前台', from: [DOOR_X, Z1 - 1.6], to: [DOOR_X - 0.6, 29.6] },
    { name: '正门 → 专卖店收银台前', from: [DOOR_X, Z1 - 1.6], to: [7.6, 11.6] },
    { name: '正门 → 咖啡吧前', from: [DOOR_X, Z1 - 1.6], to: [16.6, 11.8] },
    { name: '正门 → 壁炉前', from: [DOOR_X, Z1 - 1.6], to: [9.0, 32.2] },
    { name: '正门 → 拱廊（西口）', from: [DOOR_X, Z1 - 1.6], to: [6.0, 23.6] },
    { name: '东门 → 奶昔吧前', from: [XE - 1.6, EAST_Z], to: [15.8, 22.6] },
    { name: '走出正门', from: [DOOR_X, 32], to: [DOOR_X, Z1 + 2], expect: 'plaza' },
    { name: '走出东门（拱廊）', from: [14, EAST_Z], to: [XE + 2, EAST_Z], expect: 'food' },
    { name: '走出后门', from: [7.6, 23], to: [X0 - 2, BACK_Z], expect: 'oasis' },
    { name: '上楼', from: [DOOR_X, 32], to: UP.top, expect: 'house2f' },
    { name: '下楼', from: [DOOR_X, 32], to: DOWN.top, expect: 'houseb1' },
    { name: '坐电梯', from: [DOOR_X, 32], to: [LIFT[0], LIFT[1] + 1.05], expect: 'house2f' },
    // 门诊（CLINIC-SPACE）：前台 → 各站
    { name: '前台 → 器材库窗口', from: [DOOR_X - 0.6, 29.6], to: [EQ_WIN, ZQ + 1.0] },
    { name: '前台 → 器材库 B 架', from: [DOOR_X - 0.6, 29.6], to: [27.5, Z0 + 1.2] },
    { name: '前台 → 录像分析（发球区）', from: [DOOR_X - 0.6, 29.6], to: [28.6, 20.4] },
    { name: '前台 → 体能（雷达后）', from: [DOOR_X - 0.6, 29.6], to: [29.6, 26.9] },
    { name: '前台 → 理疗（小黑板前）', from: [DOOR_X - 0.6, 29.6], to: [27.5, 29.7] },
    { name: '前台 → 候诊（南头）', from: [DOOR_X - 0.6, 29.6], to: [26.4, 37.6] },
    { name: '前台 → 穿线机', from: [DOOR_X - 0.6, 29.6], to: [10.6, 9.0] },
  ],
};
