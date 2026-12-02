// ════════════════════════════════════════════════════════════════════════════════════════
// 门诊楼 1F（MAP，2026-12-01；设计 docs/design/clinic.md 第 7 节、第 8 节第 3 条，锚点 docs/lab/2026-12-01-clinic-demo/README.md）。
// 照《大脚怪》医院的读法：剖开看下去，墙把每间屋框住，一间屋一台机器，门牌（墙头的图标牌）+ 机器本身说清这间屋干什么；
// 地面大片平静的浅色，四层明暗：地（浅）→ 墙 → 家具（中间调）→ 人。室内图：黑底上浮着的一层楼（interior）。
//
//   x →  2           9          16          23          30
//   z 3  ┌ 器材库 ────┬ 穿线间 ───┬ [空] a ───┬ [空] b ───┐   北排（门开在走廊上）
//        │ A B C 架   │ 线架 机   │ 待建牌    │ 待建牌    │
//   9.6  ├─窗口──门───┴────门─────┴───门──────┴───门──────┤
//        │ 走廊 ────────────────────────────────────── 后门 → 后院
//   12.8 ├──────────┬──────────┬──────────┬───┐ 楼梯 ──┤
//        │ 诊室     │ 体能室   │ 理疗室   │   ╞══╡上楼  │   中排（门开在大堂上）；楼梯厅南北都敞着
//        │ 身高尺 床│ 跑步机   │ 两张床   │   ╞══╡      │
//   19.4 ├──────门──┴──门──────┴门────────┘            ┤
//        │ 候诊 ×6   叫号牌 前台          正门          │   大堂
//   26.2 └──────────────────────────── 正门 ───────────┘ → 回家
//
// 一屏（竖屏 7 米镜头）大约是一列：北排一间 + 走廊 + 中排一间 + 大堂一截，每屏都有一台"招牌机器"。
// 层：地板 0 / 各屋的地 0.01 / 垫子 0.02 / 隔墙 1.3 / 外墙 2.6 / 南墙脚 0.45 / 上楼平台 1.8。
// ════════════════════════════════════════════════════════════════════════════════════════
import { FOOT_H, flight, floor, T, TI, WALL_H, wall, wallX, wallZ } from './house-kit';
import {
  CLINIC_CHECK,
  CLINIC_CUT,
  CLINIC_FLOOR,
  checker,
  clinicWalls,
  PLAQUE,
  plaque,
  type RoomSlot,
  roomProps,
  stairBarrier,
  tileSeams,
  xraySpots,
} from './map-clinic-rooms';
import { type Exit, type MapDef, type Prop, rect, type Spot } from './mapdef';

const PI = Math.PI;
/** 楼（墙里面）：x X0…XE、z Z0…ZS；四列房的分界 */
const X0 = 2;
const XE = 30;
const XS = [X0, 9, 16, 23, XE] as const;
const Z0 = 3;
const ZS = 26.2;
/** 北排的南墙（走廊北沿）、中排的北墙（走廊南沿）、中排的南墙（大堂北沿） */
const ZN = 9.6;
const ZM = 12.8;
const ZL = 19.4;
/** 走廊、大堂的地（墙的南沿起） */
const ZC0 = ZN + TI;
const ZL0 = ZL + TI;
/** 门：正门（南墙）、后门（东墙，走廊上） */
const FRONT_X = 19.6;
const FRONT_W = 2.4;
const BACK_Z = 11.35;
const BACK_W = 1.6;
/** 北排的门（走廊上，门洞中心 x）、器材库的窗口；中排的门（大堂上） */
const STORE_DOOR = 7.7;
const STORE_WIN = 4.3;
const STRING_DOOR = 14.4;
const SLOT_DOOR = [19.5, 26.5] as const;
const EXAM_DOOR = 8.0;
const FIT_DOOR = 15.2;
const PHYSIO_DOOR = 17.2;
/** 楼梯：沿东墙往北上（脚在南、平台在北），楼梯厅 x 23…30 南北都敞着 */
const UP0 = flight('stair-up', 27.9, 29.7, 14.6, 17.9, 'up');
/** 平台、踏步换成公共区的地砖（house-kit 默认的赤陶砖是一大块饱和橙，和草帽抢"最鲜的暖色"——美术评审 2026-12-01） */
const UP = {
  ...UP0,
  plates: UP0.plates.map((p) => (p.top === 'floorTile' ? { ...p, top: CLINIC_FLOOR, el: 'none' as const } : p)),
  stair: { ...UP0.stair, tread: CLINIC_CHECK },
};
/** 楼梯口（脚下）、封着时的路障 */
const STAIR_FOOT: [number, number] = [28.8, 18.7];

/** 两间空房间（槽 a、b）：北排东边两间 */
export const CLINIC_SLOTS: Record<'a' | 'b', RoomSlot> = {
  a: { map: 'clinic', x0: XS[2] + TI / 2, x1: XS[3] - TI / 2, z0: Z0, z1: ZN, doorX: SLOT_DOOR[0], wallZ: ZN },
  b: { map: 'clinic', x0: XS[3] + TI / 2, x1: XE, z0: Z0, z1: ZN, doorX: SLOT_DOOR[1], wallZ: ZN },
};
/** 上楼的出口（rooms.ts 的 setFloor2(true) 才挂上；开局二楼没盖，楼梯口封着、没有这个出口） */
export const STAIRS_EXIT: Exit = { to: 'clinic2f', entry: 'fromStairs', at: UP.top, r: 0.6 };
/** 楼梯口封着时的路障（rooms.ts 用同一个摆法） */
export const STAIR_BARRIER_AT: [number, number] = [STAIR_FOOT[0], STAIR_FOOT[1] - 0.25];

// ── 北排：器材库 | 穿线间 | 空 a | 空 b ──
const store: Prop[] = [
  // 器材库（"药房"）：北墙 A / B / C 三架带号货架（每架三层，见 clinic-space.md 的 SHELF 表），东墙冰柜，中间一垛备货；
  // 南墙上开一扇窗口（柜台在窗口里，管器材的人站在里面、脸朝走廊），门口（走廊上）一本器材手册
  { a: 'clinic-shelf', x: 3.25, z: Z0 + 0.3, v: 0 },
  { a: 'clinic-shelf', x: 5.45, z: Z0 + 0.3, v: 1 },
  { a: 'clinic-shelf', x: 7.65, z: Z0 + 0.3, v: 2 },
  { a: 'clinic-ice-chest', x: XS[1] - 0.5, z: 6.2, r: -PI / 2 },
  // 中间两垛整托的货（仓库的样子：没拆的纸箱、托盘），一辆手推车；不摆收银机、价目牌、彩色商品
  { a: 'house:shop-box-stack', x: 3.1, z: 6.3, s: 0.75 },
  { a: 'house:shop-box-stack', x: 4.9, z: 6.6, s: 0.6, r: 0.2 },
  { a: 'house:shop-hand-truck', x: 6.3, z: 6.7, r: -0.35 },
  // 发东西的窗口（不是收银台）：台面上一只托盘（一卷线 + 一小盒）、一只服务铃，两根立柱撑一块上楣（箱子图标）
  { a: 'clinic2-dispense-window', x: STORE_WIN, z: ZN + 0.15 },
  { a: 'umpire', x: STORE_WIN + 0.3, z: ZN - 0.75, r: 0, pose: 'idle', v: 1 },
  { a: 'clinic-manual-stand', x: 6.25, z: ZC0 + 0.55 },
  plaque(STORE_DOOR - 1.2, ZN, PLAQUE.store),
];
const stringer: Prop[] = [
  // 穿线间：北墙西头一架线（一卷卷）、东头送穿架（拍子）；正中穿线机（总监站在机后、脸朝镜头）；西墙一张避震器 · 握把皮台
  { a: 'clinic-string-wall', x: 10.1, z: Z0 + 0.2 },
  { a: 'house:shop-dropoff-rack', x: XS[2] - 0.45, z: 5.0, r: -PI / 2 },
  { a: 'lobby:stringing-machine', x: 12.5, z: 6.3 },
  { a: 'clinic-string-bench', x: 9.55, z: 6.6, r: PI / 2 },
  { a: 'house:shop-swing-mat', x: 14.2, z: 7.4, s: 0.6, block: false },
  { a: 'kit-bag', x: 14.6, z: 7.6, r: 0.4, v: 2 },
  plaque(STRING_DOOR - 1.25, ZN, PLAQUE.stringer),
];

// ── 走廊：西头一盆龙舌兰，空房间之间一条长椅，后门边一台饮水机 ──
const hall: Prop[] = [
  { a: 'pot', x: X0 + 0.45, z: ZC0 + 0.5, s: 0.8 },
  { a: 'agave', x: X0 + 0.45, z: ZC0 + 0.5, y: 0.7, s: 0.45, block: false },
  { a: 'bench', x: 22.3, z: ZC0 + 0.45 },
  { a: 'house:gym-water', x: XE - 0.35, z: ZC0 + 0.45, r: -PI / 2 },
  // 后门外：后院球场的一角（亮的硬地 + 一车球），门里一块门垫
  { a: 'ball-cart', x: XE + 1.9, z: BACK_Z - 1.6, s: 0.8, block: false },
];

// ── 中排：诊室 | 体能室 | 理疗室 | 楼梯厅 ──
const exam: Prop[] = [
  // 诊室：北墙西头身高尺 + 体重秤（病人站的地方），东头一张检查床（靠背翘起、铺卷纸）；正中一张桌子，桌上平板（总监坐 / 站在桌后），
  // 西墙一个洗手台
  { a: 'clinic2-height-chart', x: 3.0, z: ZM + TI + 0.45 },
  // 床都横着摆（长边东西向）：45° 下竖着摆的床只看得到一头，读成柜子；横着才看得出是一张床
  { a: 'clinic2-exam-bed', x: 7.35, z: 14.05, r: PI / 2 },
  { a: 'house:desk', x: 5.5, z: 15.7, s: 0.85 },
  { a: 'clinic-tablet', x: 5.9, z: 15.75, y: 0.66, block: false },
  { a: 'house:up-basin', x: 4.7, z: ZM + TI + 0.3, s: 0.85 },
  plaque(EXAM_DOOR - 1.25, ZL, PLAQUE.exam),
];
const fitness: Prop[] = [
  // 体能室：正中一台跑步机（跑的人脸朝镜头）+ 东边心率监视器；东北一台饮水机；地上一条敏捷梯；西墙一台饮水机
  { a: 'house:gym-treadmill', x: 11.6, z: 14.9 },
  { a: 'clinic-hr-monitor', x: 12.85, z: 14.4 },
  { a: 'house:gym-water', x: 15.3, z: ZM + TI + 0.35 },
  { a: 'clinic-ladder', x: 12.6, z: 17.4, r: PI / 2, s: 0.75, block: false },
  { a: 'clinic-towel-rack', x: XS[1] + 0.4, z: 14.2, r: PI / 2, s: 0.85 },
  // 南边：测速雷达（读数朝镜头）、一堆壶铃和跳箱
  { a: 'clinic-radar', x: 14.6, z: 16.6 },
  { a: 'house:gym-kb-plyo', x: 10.3, z: 17.1, s: 0.8 },
  plaque(FIT_DOOR - 1.25, ZL, PLAQUE.fitness),
];
const physio: Prop[] = [
  // 理疗室：北墙老教练的小黑板 + 挂着的弹力带；两张理疗床（床头朝北），床间小推车；东墙毛巾架，西南一只冰敷桶
  { a: 'clinic-coach-board', x: 17.7, z: ZM + TI + 0.05, y: 0.02, block: false },
  { a: 'clinic-band-hooks', x: 21.4, z: ZM + TI + 0.05, y: 0.02, block: false },
  { a: 'house:physio-table', x: 17.9, z: 15.4, r: PI / 2 },
  { a: 'house:physio-table', x: 21.0, z: 15.4, r: PI / 2 },
  { a: 'clinic-supply-cart', x: 19.45, z: 15.5 },
  { a: 'clinic-ice-bucket', x: 22.4, z: 17.2 },
  { a: 'house:gym-roller-rack', x: XS[3] - 0.4, z: 14.4, r: -PI / 2, s: 0.85 },
  { a: 'clinic-towel-rack', x: XS[3] - 0.35, z: 16.7, r: -PI / 2, s: 0.85 },
  plaque(PHYSIO_DOOR + 1.25, ZL, PLAQUE.physio),
];
const stairHall: Prop[] = [
  // 楼梯厅：楼梯沿东墙上去（开局封着，脚下一道路障），西边靠隔墙一条长椅、一盆树；楼梯扶手头上立一块楼梯牌
  ...stairBarrier(STAIR_BARRIER_AT),
  { a: 'clinic2-plaque', x: UP.stair.x0 - 0.45, z: UP.stair.z1 - 0.2, y: 1.0, v: PLAQUE.stairs, block: false },
  { a: 'bench', x: XS[3] + 0.5, z: 16.0, r: PI / 2 },
  { a: 'pot', x: XS[3] + 0.6, z: ZM + TI + 0.6, s: 0.8 },
  { a: 'agave', x: XS[3] + 0.6, z: ZM + TI + 0.6, y: 0.7, s: 0.45, v: 1, block: false },
];

// ── 大堂：候诊（6 个座位，靠北墙朝镜头）、叫号牌、前台、正门 ──
const lobby: Prop[] = [
  // 候诊：两组连排椅靠北墙、朝镜头（坐着的人脸朝外），前面一张放杂志的矮桌，西墙一台饮料柜、西南一只陶罐
  { a: 'clinic-wait-chairs', x: 3.55, z: ZL0 + 0.45 },
  { a: 'clinic-wait-chairs', x: 5.75, z: ZL0 + 0.45 },
  { a: 'lobby:coffee-table', x: 4.65, z: 21.8 },
  // 第二排候诊椅朝北（对着叫号牌），中间留一条进诊室的路
  { a: 'clinic-wait-chairs', x: 3.55, z: 23.4, r: PI },
  { a: 'clinic-wait-chairs', x: 5.75, z: 23.4, r: PI },
  { a: 'house:shop-drinks-fridge', x: X0 + 0.4, z: 23.4, r: PI / 2, s: 0.85 },
  { a: 'pot', x: X0 + 0.5, z: ZS - 0.5, s: 0.8 },
  { a: 'agave', x: X0 + 0.5, z: ZS - 0.5, y: 0.7, s: 0.45, v: 2, block: false },
  // 叫号牌（红字，候诊的人看得见）立在前台西头；前台两张台子拼一条，后面一面会徽屏墙
  { a: 'clinic-call-board', x: 9.9, z: ZL0 + 0.55 },
  { a: 'lobby:counter', x: 11.9, z: 22.3 },
  { a: 'lobby:counter', x: 13.9, z: 22.3 },
  { a: 'lobby:club-sign', x: 12.9, z: ZL0 + 0.1, y: 1.0, s: 0.6, block: false },
  { a: 'clinic2-plaque', x: 14.9, z: 22.1, y: 1.0, v: PLAQUE.desk, block: false },
  // 正门：两只陶罐 + 龙舌兰夹着门，门里一块门垫；门外（画面最下）露一截石板路和两盏广场灯
  { a: 'pot', x: FRONT_X - 1.8, z: ZS - 0.55 },
  { a: 'agave', x: FRONT_X - 1.8, z: ZS - 0.55, y: 0.85, s: 0.55, v: 2, block: false },
  { a: 'pot', x: FRONT_X + 1.8, z: ZS - 0.55 },
  { a: 'agave', x: FRONT_X + 1.8, z: ZS - 0.55, y: 0.85, s: 0.55, block: false },
  { a: 'plaza-lamp', x: FRONT_X - 3.2, z: ZS + 2.2, block: false },
  { a: 'plaza-lamp', x: FRONT_X + 3.2, z: ZS + 2.2, block: false },
  // 大堂东头：一条长椅 + 球包（等着的人放的）
  // 大堂东头：一小块休息角（地毯 + 茶几 + 两张沙发，侧对镜头），墙角一棵树、一条长椅 + 球包
  { a: 'lobby:rug', x: 26.6, z: 22.6, y: 0.02, s: 0.5, block: false },
  { a: 'lobby:coffee-table', x: 26.6, z: 22.4 },
  { a: 'lobby:sofa', x: 24.8, z: 22.4, r: PI / 2 },
  { a: 'lobby:sofa', x: 28.4, z: 22.4, r: -PI / 2 },
  { a: 'tree-planter', x: XE - 0.7, z: ZS - 0.7, s: 0.6 },
  { a: 'fan-palm', x: XE - 0.7, z: ZS - 0.7, y: 0.36, s: 0.5, v: 1, block: false },
  { a: 'bench', x: 25.6, z: ZS - 0.9 },
  { a: 'kit-bag', x: 27.0, z: ZS - 0.7, r: 0.3, v: 1 },
];

/**
 * 夜里的灯（clinic2-wall-lamp：白天奶白灯罩，天黑换暖黄 + 往屋里 1.2 米打一圈 3.2 米的光，map-clinic-light.ts 的 lamps 开）：
 * 北排每间一盏立在北墙墙头，中排每间一盏立在北隔墙墙头，走廊两盏、大堂三盏立在隔墙墙头（门洞让开）
 */
const LAMP = (x: number, z: number, y: number): Prop => ({ a: 'clinic2-wall-lamp', x, z, y, block: false });
const lamps: Prop[] = [
  ...[5.5, 12.5, 19.5, 26.5].map((x) => LAMP(x, Z0 - 0.3, WALL_H)),
  ...[5.5, 12.5, 19.5].map((x) => LAMP(x, ZM + TI / 2, CLINIC_CUT)),
  LAMP(11.0, ZN + TI / 2, CLINIC_CUT),
  LAMP(23.0, ZN + TI / 2, CLINIC_CUT),
  ...[4.6, 11.0, 21.0].map((x) => LAMP(x, ZL + TI / 2, CLINIC_CUT)),
];

/** 走廊 + 大堂 + 楼梯厅：一整片很浅的奶白大块水磨石（最安静的大面；比奶油色的 lobbyLime 大石板干净、像医院） */
const FLOOR_MAIN = CLINIC_FLOOR;

export const clinic: MapDef = {
  id: 'clinic',
  name: '门诊楼 1F',
  W: 32,
  D: 30,
  interior: true,
  plates: clinicWalls([
    // 整层的地（走廊、大堂）；正门、后门外各伸出一块
    {
      id: 'floor',
      pts: [
        [X0 - T, Z0 - T],
        [XE + T, Z0 - T],
        [XE + T, BACK_Z - BACK_W / 2],
        [XE + 2.6, BACK_Z - BACK_W / 2],
        [XE + 2.6, BACK_Z + BACK_W / 2],
        [XE + T, BACK_Z + BACK_W / 2],
        [XE + T, ZS + T],
        [FRONT_X + FRONT_W / 2, ZS + T],
        [FRONT_X + FRONT_W / 2, ZS + 2.6],
        [FRONT_X - FRONT_W / 2, ZS + 2.6],
        [FRONT_X - FRONT_W / 2, ZS + T],
        [X0 - T, ZS + T],
      ],
      h: 0,
      top: FLOOR_MAIN,
      // 不要纹理（一整片平的浅色），格子靠 tileSeams 的细缝：大块地砖
      el: 'none',
      wall: 'none',
      smooth: 0,
    },
    // 每间屋一种地（浅、平静，靠色相分开）：器材库灰沙水泥板、穿线间深色木地板、空房间毛坯水泥、诊室浅蓝砖、体能浅灰石 + 跑步机下一块蓝胶垫、理疗木地板
    floor('f-store', rect(X0, Z0, XS[1], ZN), 'kerb'),
    floor('f-string', rect(XS[1], Z0, XS[2], ZN), 'floorWood'),
    floor('f-slot-a', rect(XS[2], Z0, XS[3], ZN), 'lotPaint'),
    floor('f-slot-b', rect(XS[3], Z0, XE, ZN), 'lotPaint'),
    floor('f-exam', rect(X0, ZM, XS[1], ZL), 'silverBlue'),
    floor('f-fit', rect(XS[1], ZM, XS[2], ZL), 'steel'),
    floor('f-fit-mat', rect(10.2, 13.6, 14.0, 16.4), 'gymMat', 0.02),
    floor('f-physio', rect(XS[2], ZM, XS[3], ZL), 'floorOak'),
    // 公共区的棋盘格（走廊、大堂、楼梯厅；格子按世界坐标对齐，三块拼起来是连着的）
    ...checker('chk-hall', X0, ZC0, XE, ZM),
    ...checker('chk-lobby', X0, ZL0, XE, ZS),
    ...checker('chk-stair', XS[3] + TI / 2, ZM + TI, UP.stair.x0 - 0.3, ZL0),
    // 门垫：正门里、后门里；后门外露一角后院球场的硬地（亮的，室外）
    floor('mat-front', rect(FRONT_X - 0.8, ZS - 0.9, FRONT_X + 0.8, ZS - 0.1), 'rubber', 0.02),
    floor('mat-back', rect(XE - 1.0, BACK_Z - 0.7, XE, BACK_Z + 0.7), 'rubber', 0.02),
    floor('out-back', rect(XE + T, BACK_Z - 2.4, XE + 3.4, BACK_Z + 2.4), 'surround', 0),
    floor('out-front', rect(FRONT_X - 4.5, ZS + T, FRONT_X + 4.5, ZS + 3.2), 'paving', 0),
    // 楼梯：上楼的平台
    ...UP.plates,
    // 外墙：北墙（高）、西墙、东墙（后门）、南墙脚（矮，正门）
    wall('wall-n', X0 - T, Z0 - T, XE + T, Z0, WALL_H),
    wall('wall-w', X0 - T, Z0, X0, ZS + T, WALL_H),
    ...wallZ('wall-e', Z0, ZS + T, XE, T, WALL_H, [[BACK_Z, BACK_W]]),
    ...wallX('wall-s', X0, XE, ZS, T, FOOT_H, [[FRONT_X, FRONT_W]]),
    // 北排的南墙（走廊北沿）：器材库的窗口 + 门、各屋的门
    ...wallX('n-s', X0, XE, ZN, TI, CLINIC_CUT, [
      [STORE_WIN, 3.0],
      [STORE_DOOR, 1.4],
      [STRING_DOOR, 1.6],
      [SLOT_DOOR[0], 1.6],
      [SLOT_DOOR[1], 1.6],
    ]),
    // 北排的隔墙
    wall('n1', XS[1] - TI / 2, Z0, XS[1] + TI / 2, ZN),
    wall('n2', XS[2] - TI / 2, Z0, XS[2] + TI / 2, ZN),
    wall('n3', XS[3] - TI / 2, Z0, XS[3] + TI / 2, ZN),
    // 中排：北墙（走廊南沿，楼梯厅那段敞着；平台背后一小段）、南墙（大堂北沿，楼梯厅那段敞着）、隔墙
    wall('m-n', X0, ZM, XS[3] + TI / 2, ZM + TI),
    wall('m-n2', UP.stair.x0 - 0.3, ZM, XE, ZM + TI),
    ...wallX('m-s', X0, XS[3] + TI / 2, ZL, TI, CLINIC_CUT, [
      [EXAM_DOOR, 1.4],
      [FIT_DOOR, 1.4],
      [PHYSIO_DOOR, 1.4],
    ]),
    wall('m1', XS[1] - TI / 2, ZM, XS[1] + TI / 2, ZL),
    wall('m2', XS[2] - TI / 2, ZM, XS[2] + TI / 2, ZL),
    wall('m3', XS[3] - TI / 2, ZM, XS[3] + TI / 2, ZL + TI),
  ]),
  // 地砖的缝：器材库水泥板 1.5 米；诊室浅蓝砖 1.2 米（每间地各一种，一眼分开）；走廊 + 大堂 + 楼梯厅是棋盘格（plates 里），不再画缝
  strips: [
    ...tileSeams('seam-store', X0, Z0, XS[1] - TI / 2, ZN, 1.5, 'lotPaint'),
    ...tileSeams('seam-exam', X0, ZM + TI, XS[1] - TI / 2, ZL, 1.2, 'steel'),
  ],
  stairs: [UP.stair],
  courts: [],
  props: [
    ...store,
    ...stringer,
    ...roomProps('a', CLINIC_SLOTS.a, 'empty'),
    ...roomProps('b', CLINIC_SLOTS.b, 'empty'),
    ...hall,
    ...exam,
    ...fitness,
    ...physio,
    ...stairHall,
    ...lobby,
    ...lamps,
  ],
  noWalk: [],
  // 楼梯口的出口开局不挂（STAIRS_EXIT，rooms.ts 的 setFloor2(true) 挂上）
  exits: [
    // 正门：出去 = 回家睡觉（不是分图，INTEG 接 hooks.outer）
    { to: 'home', entry: 'fromClinic', at: [FRONT_X, ZS + 2], r: 0.9 },
    { to: 'yard', entry: 'fromClinic', at: [XE + 2, BACK_Z], r: 0.8 },
  ],
  entries: {
    fromHome: { at: [FRONT_X, ZS - 1.6], yaw: PI },
    fromYard: { at: [XE - 1.5, BACK_Z], yaw: -PI / 2 },
    fromUp: { at: [STAIR_FOOT[0], STAIR_FOOT[1] + 0.6], yaw: 0 },
  },
  start: { at: [FRONT_X, ZS - 1.8], yaw: PI },
  clouds: [],
  shot: { port: [12, 16], land: [16, 15] },
  spots: [
    // ── 门、开局 ──
    { id: 'door-front', kind: 'door', at: [FRONT_X, ZS - 0.6], yaw: 0, note: '正门（出去 = 回家睡觉）' },
    { id: 'door-back', kind: 'door', at: [XE - 0.7, BACK_Z], yaw: PI / 2, note: '后门（→ 后院球场）' },
    { id: 'start', kind: 'work', at: [FRONT_X, ZS - 1.8], yaw: PI, note: '开局总监站的地方（正门里）' },
    // ── 大堂 ──
    { id: 'desk', kind: 'work', at: [12.9, 21.5], yaw: 0, note: '前台后面（存支票；总监脸朝镜头）' },
    { id: 'call-board', kind: 'work', at: [9.9, 21.6], yaw: PI, note: '叫号牌前' },
    ...[2.92, 3.55, 4.18, 5.12, 5.75, 6.38].map(
      (x, i): Spot => ({
        id: `wait-${i + 1}`,
        kind: 'rest',
        at: [x, ZL0 + 0.5],
        yaw: 0,
        seat: 0.45,
        note: `候诊椅 ${i + 1}（靠北墙、朝镜头）`,
      }),
    ),
    // ── 诊室 ──
    { id: 'exam-stand', kind: 'work', at: [3.0, ZM + TI + 0.7], yaw: 0, note: '诊室：体重秤上（病人站着给你看）' },
    { id: 'exam-tablet', kind: 'work', at: [5.5, 14.85], yaw: 0, note: '诊室：桌后（平板）' },
    { id: 'exam-bed', kind: 'work', at: [7.6, 14.1], yaw: 0, note: '诊室：检查床（横着，座高 0.8）' },
    // ── 体能室 ──
    { id: 'treadmill', kind: 'work', at: [11.6, 14.9], yaw: 0, note: '体能室：跑步机上（跑带顶 y 0.28，脸朝镜头）' },
    { id: 'treadmill-stand', kind: 'work', at: [12.85, 15.2], yaw: PI, note: '体能室：心率监视器前（总监看屏）' },
    // ── 理疗室 ──
    { id: 'physio-bed-1', kind: 'work', at: [17.9, 15.45], yaw: 0, note: '理疗室：西边那张床（座高 0.75）' },
    { id: 'physio-bed-2', kind: 'work', at: [21.0, 15.45], yaw: 0, note: '理疗室：东边那张床（座高 0.75）' },
    { id: 'blackboard', kind: 'work', at: [17.7, ZM + TI + 0.9], yaw: PI, note: '理疗室：老教练的小黑板前' },
    { id: 'physio-cart', kind: 'work', at: [19.45, 16.3], yaw: PI, note: '理疗室：小推车前（肌贴、喷雾、纱布）' },
    // ── 北排 ──
    { id: 'stringer', kind: 'work', at: [12.5, 6.3], yaw: 0, note: '穿线间：穿线机（拍子夹在上面）' },
    {
      id: 'stringer-stand',
      kind: 'work',
      at: [12.5, 5.45],
      yaw: 0,
      note: '穿线间：穿线机后面（总监站着穿线，脸朝镜头）',
    },
    {
      id: 'store-window',
      kind: 'work',
      at: [STORE_WIN, ZC0 + 0.7],
      yaw: PI,
      note: '器材库：走廊上的窗口前（总监要东西）',
    },
    { id: 'store-manual', kind: 'work', at: [6.25, ZC0 + 1.15], yaw: PI, note: '器材库：门口的器材手册' },
    { id: 'store-shelf-a', kind: 'work', at: [3.25, Z0 + 1.3], yaw: PI, note: '器材库：A 架前（线、避震器、手胶）' },
    { id: 'store-shelf-b', kind: 'work', at: [5.45, Z0 + 1.3], yaw: PI, note: '器材库：B 架前（护肘、肌贴、护腕）' },
    { id: 'store-shelf-c', kind: 'work', at: [7.65, Z0 + 1.3], yaw: PI, note: '器材库：C 架前（冰袋、电解质、毛巾）' },
    { id: 'store-fridge', kind: 'work', at: [XS[1] - 1.45, 6.2], yaw: PI / 2, note: '器材库：冰柜（冰袋）' },
    // ── 空房间（槽 a、b）：房间正中、"待建"牌前 ──
    ...(['a', 'b'] as const).flatMap((k): Spot[] => {
      const s = CLINIC_SLOTS[k];
      const cx = (s.x0 + s.x1) / 2;
      return [
        { id: `slot-${k}`, kind: 'work', at: [cx, s.z0 + 3.0], yaw: PI, note: `空房间 ${k} 的中心` },
        { id: `slot-${k}-sign`, kind: 'work', at: [cx, s.z0 + 3.05], yaw: PI, note: `空房间 ${k}："待建"牌前` },
      ];
    }),
    // ── 影像室（建了以后才有东西；建在哪间槽，rooms.ts 就把这三个挪到哪间；开局先指着槽 a） ──
    ...xraySpots(CLINIC_SLOTS.a),
    // ── 楼梯、后门 ──
    {
      id: 'stairs',
      kind: 'work',
      at: [STAIR_FOOT[0], STAIR_FOOT[1] + 0.6],
      yaw: PI,
      note: '楼梯口（二楼没盖时有路障）',
    },
  ],
  walks: [
    { name: '正门 → 前台后面', from: [FRONT_X, ZS - 1.8], to: [12.9, 21.5] },
    { name: '正门 → 叫号牌前', from: [FRONT_X, ZS - 1.8], to: [9.9, 21.6] },
    { name: '正门 → 候诊椅前', from: [FRONT_X, ZS - 1.8], to: [4.6, 21.2] },
    { name: '正门 → 诊室体重秤', from: [FRONT_X, ZS - 1.8], to: [3.0, ZM + TI + 0.7] },
    { name: '正门 → 诊室桌后', from: [FRONT_X, ZS - 1.8], to: [5.5, 14.85] },
    { name: '正门 → 检查床边', from: [FRONT_X, ZS - 1.8], to: [7.4, 15.0] },
    { name: '正门 → 跑步机边', from: [FRONT_X, ZS - 1.8], to: [12.85, 15.2] },
    { name: '正门 → 理疗小黑板', from: [FRONT_X, ZS - 1.8], to: [17.7, ZM + TI + 0.9] },
    { name: '正门 → 理疗小推车', from: [FRONT_X, ZS - 1.8], to: [19.45, 16.3] },
    { name: '正门 → 穿线机后', from: [FRONT_X, ZS - 1.8], to: [12.5, 5.45] },
    { name: '正门 → 器材库窗口', from: [FRONT_X, ZS - 1.8], to: [STORE_WIN, ZC0 + 0.7] },
    { name: '正门 → 器材手册', from: [FRONT_X, ZS - 1.8], to: [6.25, ZC0 + 1.15] },
    { name: '正门 → A 架', from: [FRONT_X, ZS - 1.8], to: [3.25, Z0 + 1.3] },
    { name: '正门 → C 架', from: [FRONT_X, ZS - 1.8], to: [7.65, Z0 + 1.3] },
    { name: '正门 → 冰柜', from: [FRONT_X, ZS - 1.8], to: [XS[1] - 1.45, 6.2] },
    { name: '正门 → 空房间 a 待建牌', from: [FRONT_X, ZS - 1.8], to: [19.5, Z0 + 3.05] },
    { name: '正门 → 空房间 b 待建牌', from: [FRONT_X, ZS - 1.8], to: [26.5, Z0 + 3.05] },
    { name: '正门 → 楼梯口', from: [FRONT_X, ZS - 1.8], to: [STAIR_FOOT[0], STAIR_FOOT[1] + 0.6] },
    { name: '走出后门（→ 后院）', from: [FRONT_X, ZS - 1.8], to: [XE + 2, BACK_Z], expect: 'yard' },
    { name: '走出正门（回家：不是分图，不转场）', from: [12.9, 23.4], to: [FRONT_X, ZS + 0.4] },
  ],
};
