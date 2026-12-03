// ════════════════════════════════════════════════════════════════════════════════════════
// 门诊楼 1F（MAP，2026-12-01；设计 docs/design/clinic.md 第 7 节、第 8 节第 3 条，锚点 docs/lab/2026-12-01-clinic-demo/README.md）。
// 照《大脚怪》医院的读法：剖开看下去，墙把每间屋框住，一间屋一台机器，门牌（墙头的图标牌）+ 机器本身说清这间屋干什么；
// 地面大片平静的浅色，四层明暗：地（浅）→ 墙 → 家具（中间调）→ 人。室内图：楼外一圈室外的地（镜头放出去 1.5 米也不露黑）。
//
// 第 3 轮（MAP-3，评判 A："走路占真实时间 41–61%"）：诊室放在正中，常去的屋子贴着它 ——
//   诊室西墙一道门 = 体能室、东墙一道门 = 器材库、北墙一道门 = 走廊（对门就是穿线间）、南墙一道门 = 大堂（开局就站在这道门口）。
//   诊室 → 器材库 → 诊室 一趟从 31 秒降到几秒（docs/lab/2026-12-01-clinic-demo/tools/walktime.mjs）。后门挪到走廊西头。
//
//   x →  2           9          16          23          30
//   z 3  ┌ [空] a ───┬ 穿线间 ───┬ 理疗室 ───┬ [空] b ───┐   北排（门开在走廊上，背靠 2.6 米的外墙：壁灯、挂图挂这里）
//        │ 待建牌    │ 线架 机   │ 黑板 两床 │ 待建牌    │
//   9.6  ├────门─────┴────门─────┴────门─────┴────门─────┤
//  后门 ←  走廊 ─────────────────────────────────────────┤
//   12.8 ├──────────┬──────门───┬──────────┬───┐ 楼梯 ──┤
//        │ 体能室   门  诊室    门  器材库  │   ╞══╡上楼  │   中排；楼梯厅南北都敞着
//        │ 跑步机   │ 身高尺 床 │ A B C 架  │   ╞══╡      │
//   19.4 ├──────────┴────门─────┴──窗口────┘            ┤
//        │ 候诊 ×6   叫号牌 ★开局   发东西的窗口   前台    │   大堂
//   26.2 └──────────────────────────── 正门 ───────────┘ → 回家
//
// 层：地板 0 / 各屋的地 0.01 / 垫子 0.02 / 隔墙 0.6（CLINIC_CUT）/ 外墙 2.6 / 南墙脚 0.45 / 上楼平台 1.8；楼外一圈室外的地（走不进去）。
// ════════════════════════════════════════════════════════════════════════════════════════
import { FOOT_H, flight, floor, T, TI, WALL_H, wall, wallX, wallZ } from './house-kit';
import {
  CLINIC_CUT,
  CLINIC_FLOOR,
  CLINIC_TREAD,
  clinicWalls,
  floorSeams,
  PLAQUE,
  plaque,
  type RoomSlot,
  roomProps,
  rug,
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
/** 走廊、中排、大堂的地（墙的南沿起） */
const ZC0 = ZN + TI;
const ZM0 = ZM + TI;
const ZL0 = ZL + TI;
/** 楼外一圈室外的地有多宽（镜头范围放出去 1.5 米，见 viewPad） */
const APRON = 3.4;
/** 门：正门（南墙）、后门（西墙，走廊西头） */
const FRONT_X = 21.0;
const FRONT_W = 2.4;
const BACK_Z = 11.35;
const BACK_W = 1.6;
/** 北排的门（走廊上，门洞中心 x） */
const SLOT_DOOR = [5.5, 26.5] as const;
const STRING_DOOR = 13.6;
const PHYSIO_DOOR = 19.5;
/** 诊室的四道门：北（走廊）、南（大堂）的 x；西（体能室）、东（器材库）的 z */
const EXAM_N = 14.1;
const EXAM_S = 12.5;
const SIDE_Z = 16.2;
/** 器材库发东西的窗口（大堂这边，南墙上） */
const STORE_WIN = 19.5;
/** 楼梯：沿东墙往北上（脚在南、平台在北），楼梯厅 x 23…30 南北都敞着 */
const UP0 = flight('stair-up', 27.9, 29.7, 14.6, 17.9, 'up');
/** 平台、踏步换成公共区的地砖（house-kit 默认的赤陶砖是一大块饱和橙，和草帽抢"最鲜的暖色"——美术评审 2026-12-01） */
const UP = {
  ...UP0,
  plates: UP0.plates.map((p) => (p.top === 'floorTile' ? { ...p, top: CLINIC_FLOOR, el: 'none' as const } : p)),
  stair: { ...UP0.stair, tread: CLINIC_TREAD },
};
/** 楼梯口（脚下）、封着时的路障 */
const STAIR_FOOT: [number, number] = [28.8, 18.7];
/** 诊室里：身高尺 + 秤（北墙正中）、检查床（西南）、桌子 + 平板（东南） */
const CHART: [number, number] = [12.5, ZM0 + 0.45];
const BED: [number, number] = [10.55, 17.85];
const DESK: [number, number] = [14.45, 17.6];
/** 器材库：三架货架（北墙）、冰柜和打气筒（东墙） */
const SHELF_X = [17.25, 19.45, 21.65] as const;
const FRIDGE: [number, number] = [22.35, 15.0];
const PUMP: [number, number] = [22.5, 16.95];

/** 两间空房间（槽 a、b）：北排西头、东头 */
export const CLINIC_SLOTS: Record<'a' | 'b', RoomSlot> = {
  a: { map: 'clinic', x0: X0, x1: XS[1] - TI / 2, z0: Z0, z1: ZN, doorX: SLOT_DOOR[0], wallZ: ZN },
  b: { map: 'clinic', x0: XS[3] + TI / 2, x1: XE, z0: Z0, z1: ZN, doorX: SLOT_DOOR[1], wallZ: ZN },
};
/** 上楼的出口（rooms.ts 的 setFloor2(true) 才挂上；开局二楼没盖，楼梯口封着、没有这个出口） */
export const STAIRS_EXIT: Exit = {
  to: 'clinic2f',
  entry: 'fromStairs',
  at: UP.top,
  r: 0.6,
  icon: 'stairs-up',
  way: 'up',
};
/** 楼梯口封着时的路障（rooms.ts 用同一个摆法） */
export const STAIR_BARRIER_AT: [number, number] = [STAIR_FOOT[0], STAIR_FOOT[1] - 0.25];

/** 壁灯（clinic2-sconce）：挂在 2.6 米的外墙上；r 朝屋里（北墙 0、西墙 π/2、东墙 −π/2） */
const SCONCE = (x: number, z: number, r = 0): Prop => ({ a: 'clinic2-sconce', x, z, y: 1.7, r, s: 1.25, block: false });
/** 只有光的夜灯（clinic2-glow）：没有高墙可挂的屋子正中（v1 = 大一圈，大堂） */
const GLOW = (x: number, z: number, v = 0): Prop => ({ a: 'clinic2-glow', x, z, v, block: false });
/** 北墙上的挂图（clinic2-poster：0 人体 1 动作 2 球拍 3 洗手 4 风景 5 拉伸） */
const POSTER = (x: number, v: number, y = 0.8): Prop => ({ a: 'clinic2-poster', x, z: Z0, y, v, block: false });

// ── 北排：空 a | 穿线间 | 理疗室 | 空 b ──
const stringer: Prop[] = [
  // 穿线间：北墙西头一架线（一卷卷）、球拍挂图，东北角一只收纳柜；正中穿线机（总监站在机后、脸朝镜头）；
  // 西墙一张避震器 · 握把皮台，东墙送穿架（拍子），门边一块挥拍垫 + 球包
  { a: 'clinic-string-wall', x: 10.1, z: Z0 + 0.2 },
  POSTER(13.0, 2),
  { a: 'clinic2-cabinet', x: 14.75, z: Z0 + 0.3, v: 3 },
  { a: 'house:shop-dropoff-rack', x: XS[2] - 0.45, z: 5.6, r: -PI / 2 },
  { a: 'lobby:stringing-machine', x: 12.5, z: 6.3 },
  { a: 'clinic-string-bench', x: 9.55, z: 6.6, r: PI / 2 },
  { a: 'house:shop-swing-mat', x: 10.6, z: 8.3, s: 0.6, block: false },
  { a: 'kit-bag', x: 10.0, z: 8.6, r: 0.4, v: 2 },
  plaque(STRING_DOOR - 1.25, ZN, PLAQUE.stringer),
];
const physio: Prop[] = [
  // 理疗室：北墙老教练的小黑板 + 拉伸挂图 + 挂着的弹力带；两张理疗床（横着），床间小推车；
  // 东墙泡沫轴架、毛巾架，西南一只放毛巾和喷雾的矮柜（朝镜头：侧着摆只剩一根白条），东南一只冰敷桶
  { a: 'clinic-coach-board', x: 17.7, z: Z0 + 0.05, y: 0.02, block: false },
  POSTER(19.55, 5, 0.75),
  { a: 'clinic-band-hooks', x: 21.4, z: Z0 + 0.05, y: 0.02, block: false },
  { a: 'house:physio-table', x: 17.9, z: 5.3, r: PI / 2 },
  { a: 'house:physio-table', x: 21.0, z: 5.3, r: PI / 2 },
  { a: 'clinic-supply-cart', x: 19.45, z: 5.4 },
  { a: 'house:gym-roller-rack', x: XS[3] - 0.4, z: 4.2, r: -PI / 2, s: 0.85 },
  { a: 'clinic-towel-rack', x: XS[3] - 0.35, z: 6.5, r: -PI / 2, s: 0.85 },
  { a: 'clinic-ice-bucket', x: 22.3, z: 8.2 },
  { a: 'clinic2-cabinet', x: 17.3, z: 8.45, v: 1 },
  plaque(PHYSIO_DOOR - 1.25, ZN, PLAQUE.physio),
];

// ── 走廊：西头后门（门里一块门垫、门外后院一角：一车球），一盆龙舌兰；东头一条长椅、一台饮水机 ──
const hall: Prop[] = [
  { a: 'clinic2-doormat', x: X0 + 0.55, z: BACK_Z, r: PI / 2, y: 0.02, v: 1, block: false },
  { a: 'pot', x: X0 + 0.45, z: ZC0 + 0.4, s: 0.75 },
  { a: 'agave', x: X0 + 0.45, z: ZC0 + 0.4, y: 0.66, s: 0.42, block: false },
  { a: 'bench', x: 23.6, z: ZC0 + 0.45 },
  { a: 'house:gym-water', x: XE - 0.35, z: ZC0 + 0.45, r: -PI / 2 },
  { a: 'ball-cart', x: X0 - T - 0.9, z: BACK_Z + 2.2, s: 0.8, block: false },
];

// ── 中排：体能室 | 诊室 | 器材库 | 楼梯厅 ──
const exam: Prop[] = [
  // 诊室：北墙正中身高尺 + 体重秤（病人站的地方：屋子中间偏北，总监站他东边 / 西边都有地方）；
  // 西北一只矮柜（棉签、手套、利器盒），东北一个洗手台 + 垃圾桶；西南一张检查床（横着、铺卷纸），东南一张桌子、桌上平板（总监站在桌后）；
  // 东南角一盆绿植。中间留空让人站
  { a: 'clinic2-height-chart', x: CHART[0], z: CHART[1] },
  { a: 'clinic2-cabinet', x: 10.05, z: ZM0 + 0.3, v: 0 },
  { a: 'house:up-basin', x: 15.4, z: ZM0 + 0.3, s: 0.8 },
  { a: 'house:up-trash', x: 15.45, z: 14.55, s: 0.65 },
  // 床都横着摆（长边东西向）：45° 下竖着摆的床只看得到一头，读成柜子；横着才看得出是一张床
  { a: 'clinic2-exam-bed', x: BED[0], z: BED[1], r: PI / 2 },
  { a: 'house:desk', x: DESK[0], z: DESK[1], s: 0.85 },
  { a: 'clinic-tablet', x: DESK[0] + 0.4, z: DESK[1] + 0.05, y: 0.66, block: false },
  { a: 'pot', x: 15.45, z: 18.75, s: 0.7 },
  { a: 'agave', x: 15.45, z: 18.75, y: 0.62, s: 0.4, v: 1, block: false },
  plaque(EXAM_S + 1.25, ZL, PLAQUE.exam),
  plaque(11.35, ZM, PLAQUE.exam),
];
const fitness: Prop[] = [
  // 体能室：正中一台跑步机（跑的人脸朝镜头）+ 东边心率监视器，跑步机下一块蓝胶垫；东北一台饮水机；
  // 西墙毛巾架，西南一堆壶铃和跳箱，地上一条敏捷梯，东南测速雷达（读数朝镜头）
  { a: 'house:gym-treadmill', x: 5.0, z: 14.9 },
  { a: 'clinic-hr-monitor', x: 6.25, z: 14.4 },
  { a: 'house:gym-water', x: XS[1] - 0.45, z: ZM0 + 0.35 },
  { a: 'clinic-towel-rack', x: X0 + 0.4, z: 14.3, r: PI / 2, s: 0.85 },
  { a: 'house:gym-kb-plyo', x: 3.4, z: 17.9, s: 0.8 },
  { a: 'clinic-ladder', x: 5.9, z: 17.5, r: PI / 2, s: 0.75, block: false },
  { a: 'clinic-radar', x: 8.1, z: 18.2 },
  plaque(4.0, ZM, PLAQUE.fitness),
];
const store: Prop[] = [
  // 器材库（"药房"）：北墙 A / B / C 三架带号货架（每架三层，见 clinic-space.md 的 SHELF 表），东墙冰柜 + 打气筒（store-pump），
  // 西南两垛整托的货、东南一只放收纳箱的矮柜（原来的橙色手推车和红打气筒挨着，两块橙抢眼）；南墙上开一扇发东西的窗口（对着大堂，管器材的人站在里面、脸朝镜头），窗口外一本器材手册。
  // 诊室东墙的门直通进来：不用绕走廊
  { a: 'clinic-shelf', x: SHELF_X[0], z: ZM0 + 0.3, v: 0 },
  { a: 'clinic-shelf', x: SHELF_X[1], z: ZM0 + 0.3, v: 1 },
  { a: 'clinic-shelf', x: SHELF_X[2], z: ZM0 + 0.3, v: 2 },
  { a: 'clinic-ice-chest', x: FRIDGE[0], z: FRIDGE[1], r: -PI / 2 },
  { a: 'clinic2-pump', x: PUMP[0], z: PUMP[1], r: -PI / 2 },
  { a: 'house:shop-box-stack', x: 16.85, z: 17.9, s: 0.7 },
  { a: 'house:shop-box-stack', x: 17.75, z: 18.25, s: 0.55, r: 0.2 },
  { a: 'clinic2-cabinet', x: 21.95, z: 18.45, v: 3 },
  { a: 'clinic2-dispense-window', x: STORE_WIN, z: ZL + 0.15 },
  { a: 'umpire', x: STORE_WIN + 0.3, z: ZL - 0.75, r: 0, pose: 'idle', v: 1 },
  { a: 'clinic-manual-stand', x: 21.95, z: ZL0 + 0.55 },
  plaque(17.1, ZL, PLAQUE.store),
];
const stairHall: Prop[] = [
  // 楼梯厅：楼梯沿东墙上去（开局封着，脚下一道路障），西边靠隔墙一条长椅、一盆龙舌兰；楼梯扶手头上立一块楼梯牌
  ...stairBarrier(STAIR_BARRIER_AT),
  { a: 'clinic2-plaque', x: UP.stair.x0 - 0.45, z: UP.stair.z1 - 0.2, y: 1.0, v: PLAQUE.stairs, block: false },
  { a: 'bench', x: XS[3] + 0.5, z: 16.0, r: PI / 2 },
  { a: 'pot', x: XS[3] + 0.6, z: ZM0 + 0.6, s: 0.8 },
  { a: 'agave', x: XS[3] + 0.6, z: ZM0 + 0.6, y: 0.7, s: 0.45, v: 1, block: false },
];

// ── 大堂：候诊（6 个座位，靠北墙朝镜头）、叫号牌（诊室门口）、发东西的窗口、前台、正门 ──
const lobby: Prop[] = [
  // 候诊：两组连排椅靠北墙、朝镜头（坐着的人脸朝外），前面一张放杂志的矮桌；第二排朝北（对着叫号牌）；西墙一台饮料柜、西南一只陶罐
  { a: 'clinic-wait-chairs', x: 3.55, z: ZL0 + 0.45 },
  { a: 'clinic-wait-chairs', x: 5.75, z: ZL0 + 0.45 },
  { a: 'lobby:coffee-table', x: 4.65, z: 21.8 },
  { a: 'clinic-wait-chairs', x: 3.55, z: 23.4, r: PI },
  { a: 'clinic-wait-chairs', x: 5.75, z: 23.4, r: PI },
  { a: 'house:shop-drinks-fridge', x: X0 + 0.4, z: 23.4, r: PI / 2, s: 0.85 },
  { a: 'pot', x: X0 + 0.5, z: ZS - 0.5, s: 0.8 },
  { a: 'agave', x: X0 + 0.5, z: ZS - 0.5, y: 0.7, s: 0.45, v: 2, block: false },
  // 叫号牌（红字，候诊的人看得见）立在诊室门口西南：开局一进画面就看见
  // （立在大堂里、离墙 2.6 米：贴着墙立会把诊室里的床挡住）
  { a: 'clinic-call-board', x: 10.0, z: 22.3 },
  // 前台：两张台子拼一条（正门东边，进门右手），台上一块前台牌；台后一盆树
  { a: 'lobby:counter', x: 24.6, z: 22.8 },
  { a: 'lobby:counter', x: 26.6, z: 22.8 },
  { a: 'clinic2-plaque', x: 27.6, z: 22.6, y: 1.0, v: PLAQUE.desk, block: false },
  { a: 'pot', x: 28.6, z: 21.0, s: 0.75 },
  { a: 'agave', x: 28.6, z: 21.0, y: 0.66, s: 0.42, v: 1, block: false },
  // 正门：门里一块门垫（带十字）、两只陶罐 + 龙舌兰夹着门；门外（画面最下）露一截石板路和两盏广场灯
  { a: 'clinic2-doormat', x: FRONT_X, z: ZS - 0.55, y: 0.02, block: false },
  { a: 'pot', x: FRONT_X - 1.8, z: ZS - 0.55 },
  { a: 'agave', x: FRONT_X - 1.8, z: ZS - 0.55, y: 0.85, s: 0.55, v: 2, block: false },
  { a: 'pot', x: FRONT_X + 1.8, z: ZS - 0.55 },
  { a: 'agave', x: FRONT_X + 1.8, z: ZS - 0.55, y: 0.85, s: 0.55, block: false },
  { a: 'plaza-lamp', x: FRONT_X - 3.2, z: ZS + 2.2, block: false },
  { a: 'plaza-lamp', x: FRONT_X + 3.2, z: ZS + 2.2, block: false },
  // 东南角：一条长椅 + 球包（等着的人放的）
  { a: 'bench', x: 27.4, z: ZS - 0.9 },
  { a: 'kit-bag', x: 28.8, z: ZS - 0.7, r: 0.3, v: 1 },
];

// ── 楼外一圈（室外的地，走不进去）：几簇沙漠植物，边上密、门口空 ──
const outside: Prop[] = [
  ...(
    [
      [X0 - T - 1.6, 5.5, 0],
      [X0 - T - 1.2, 18.0, 1],
      [X0 - T - 1.8, 23.5, 2],
      [XE + T + 1.5, 6.5, 1],
      [XE + T + 1.3, 15.0, 0],
      [XE + T + 1.7, 24.5, 2],
      [8.0, ZS + T + 1.6, 1],
      [13.0, ZS + T + 2.0, 0],
    ] as const
  ).flatMap(([x, z, v]): Prop[] => [
    { a: 'pot', x, z, s: 0.8, block: false },
    { a: 'agave', x, z, y: 0.7, s: 0.5, v, block: false },
  ]),
];

/**
 * 夜里的灯：北排每间一盏壁灯挂在北墙上，外墙（西、东）上各两盏；没有高墙的屋子（诊室、器材库、体能室、走廊、大堂中段）
 * 正中一圈只有光的夜灯（剖开的楼看不见天花板上的灯）。白天壁灯是奶白灯罩，天黑换暖黄 + 一圈光（map-clinic-light.ts 的 lamps 开）
 */
const lamps: Prop[] = [
  SCONCE(3.4, Z0),
  SCONCE(15.6, Z0 + 0.05),
  SCONCE(18.75, Z0 + 0.05),
  SCONCE(28.7, Z0),
  SCONCE(X0, 16.6, PI / 2),
  SCONCE(X0, 21.6, PI / 2),
  SCONCE(XE, 11.35, -PI / 2),
  SCONCE(XE, 24.6, -PI / 2),
  GLOW(12.5, 16.0),
  GLOW(19.5, 16.2),
  GLOW(9.0, BACK_Z),
  GLOW(19.5, BACK_Z),
  GLOW(12.5, 23.0, 1),
  GLOW(20.5, 23.2, 1),
  GLOW(25.8, 16.4),
];

/** 走廊 + 大堂 + 楼梯厅：单色奶油 + 很淡的缝（ART-3，用户定；缝在 strips 的 floorSeams） */
const FLOOR_MAIN = CLINIC_FLOOR;
/** 候诊区的薄荷地毯（两排候诊椅 + 矮桌压在上面；ART-3：薄荷只在这一块） */
const RUG = [2.45, ZL0 + 0.15, 6.85, 24.05] as const;

export const clinic: MapDef = {
  id: 'clinic',
  name: '门诊楼 1F',
  W: 32,
  D: 30,
  interior: true,
  viewPad: 1.5,
  plates: clinicWalls([
    // 楼外一圈室外的地（走不进去；镜头放出去的那 1.5 米画的是它，不是黑）
    {
      id: 'outside',
      pts: rect(X0 - T - APRON, Z0 - T - APRON, XE + T + APRON, ZS + T + APRON),
      // 比楼里的地低 2 厘米（同高会和楼里的地打架、闪出一块块）；base 同高 = 不是坑
      h: -0.02,
      base: -0.02,
      // 低彩度的碎石（沙漠地 floor 的橙一大块，和草帽抢"最鲜的暖色"）
      top: 'gravel',
      el: 'none',
      wall: 'none',
      smooth: 0,
      walk: false,
    },
    // 整层的地（走廊、大堂）
    {
      id: 'floor',
      pts: rect(X0 - T, Z0 - T, XE + T, ZS + T),
      h: 0,
      top: FLOOR_MAIN,
      // 不要纹理（一整片平的浅色），格子靠 tileSeams 的细缝：大块地砖
      el: 'none',
      wall: 'none',
      smooth: 0,
    },
    // 每间屋一种地（浅、平静，靠色相分开）：器材库灰沙水泥板、穿线间深色木地板、空房间毛坯水泥、诊室暗一档的蓝砖（ART-3）、体能浅灰石 + 跑步机下一块蓝胶垫、理疗木地板
    floor('f-slot-a', rect(X0, Z0, XS[1], ZN), 'lotPaint'),
    floor('f-string', rect(XS[1], Z0, XS[2], ZN), 'floorWood'),
    floor('f-physio', rect(XS[2], Z0, XS[3], ZN), 'floorOak'),
    floor('f-slot-b', rect(XS[3], Z0, XE, ZN), 'lotPaint'),
    floor('f-fit', rect(X0, ZM, XS[1], ZL), 'steel'),
    floor('f-fit-mat', rect(3.6, 13.6, 7.4, 16.4), 'gymMat', 0.02),
    floor('f-exam', rect(XS[1], ZM, XS[2], ZL), 'clinicExam'),
    floor('f-store', rect(XS[2], ZM, XS[3], ZL), 'kerb'),
    // 候诊区的地毯（ART-3：薄荷只在这一块，一圈深边）
    ...rug('rug-wait', RUG[0], RUG[1], RUG[2], RUG[3]),
    // 门外：正门外、后门外各一截灰石板路（能走：出口在上面；冷灰 = 室外，不和草帽抢暖色）
    floor('out-front', rect(FRONT_X - 2.6, ZS + T, FRONT_X + 2.6, ZS + 2.8), 'stepStone', 0),
    floor('out-back', rect(X0 - T - 2.6, BACK_Z - 1.4, X0 - T, BACK_Z + 1.4), 'stepStone', 0),
    // 楼梯：上楼的平台
    ...UP.plates,
    // 外墙：北墙（高）、西墙（后门）、东墙、南墙脚（矮，正门）
    wall('wall-n', X0 - T, Z0 - T, XE + T, Z0, WALL_H),
    ...wallZ('wall-w', Z0, ZS + T, X0 - T, T, WALL_H, [[BACK_Z, BACK_W]]),
    wall('wall-e', XE, Z0, XE + T, ZS + T, WALL_H),
    ...wallX('wall-s', X0, XE, ZS, T, FOOT_H, [[FRONT_X, FRONT_W]]),
    // 北排的南墙（走廊北沿）：各屋的门
    ...wallX('n-s', X0, XE, ZN, TI, CLINIC_CUT, [
      [SLOT_DOOR[0], 1.6],
      [STRING_DOOR, 1.6],
      [PHYSIO_DOOR, 1.6],
      [SLOT_DOOR[1], 1.6],
    ]),
    // 北排的隔墙
    wall('n1', XS[1] - TI / 2, Z0, XS[1] + TI / 2, ZN),
    wall('n2', XS[2] - TI / 2, Z0, XS[2] + TI / 2, ZN),
    wall('n3', XS[3] - TI / 2, Z0, XS[3] + TI / 2, ZN),
    // 中排：北墙（走廊南沿，诊室一道门；楼梯厅那段敞着，平台背后一小段）、南墙（大堂北沿：诊室的门、器材库的窗口）、隔墙（诊室东西两道门）
    ...wallX('m-n', X0, XS[3] + TI / 2, ZM, TI, CLINIC_CUT, [[EXAM_N, 1.4]]),
    wall('m-n2', UP.stair.x0 - 0.3, ZM, XE, ZM + TI),
    ...wallX('m-s', X0, XS[3] + TI / 2, ZL, TI, CLINIC_CUT, [
      [EXAM_S, 1.4],
      [STORE_WIN, 3.0],
    ]),
    ...wallZ('m1', ZM, ZL, XS[1] - TI / 2, TI, CLINIC_CUT, [[SIDE_Z, 1.4]]),
    ...wallZ('m2', ZM, ZL, XS[2] - TI / 2, TI, CLINIC_CUT, [[SIDE_Z, 1.4]]),
    wall('m3', XS[3] - TI / 2, ZM, XS[3] + TI / 2, ZL + TI),
  ]),
  // 地砖的缝：器材库水泥板 1.5 米；诊室蓝砖 1.2 米（每间地各一种，一眼分开）；
  // 走廊 + 大堂 + 楼梯厅：1.8 米一块的奶油砖，缝只比砖暗 2 个亮度（ART-3；按世界坐标对齐，三块拼起来连着）
  strips: [
    ...tileSeams('seam-store', XS[2] + TI / 2, ZM0, XS[3] - TI / 2, ZL, 1.5, 'lotPaint'),
    ...tileSeams('seam-exam', XS[1] + TI / 2, ZM0, XS[2] - TI / 2, ZL, 1.2, 'clinicExamSeam'),
    ...floorSeams('seam-hall', X0, ZC0, XE, ZM),
    ...floorSeams('seam-lobby', X0, ZL0, XE, ZS),
    ...floorSeams('seam-stair', XS[3] + TI / 2, ZM0, UP.stair.x0 - 0.3, ZL0),
  ],
  stairs: [UP.stair],
  courts: [],
  props: [
    ...roomProps('a', CLINIC_SLOTS.a, 'empty'),
    ...stringer,
    ...physio,
    ...roomProps('b', CLINIC_SLOTS.b, 'empty'),
    ...hall,
    ...fitness,
    ...exam,
    ...store,
    ...stairHall,
    ...lobby,
    ...outside,
    ...lamps,
  ],
  noWalk: [],
  // 楼梯口的出口开局不挂（STAIRS_EXIT，rooms.ts 的 setFloor2(true) 挂上）
  exits: [
    // 正门：出去 = 回家睡觉（不是分图，INTEG 接 hooks.outer）；出口在门外台阶上，离画面下沿 ≥ 2 米（不被右下三键压住）
    { to: 'home', entry: 'fromClinic', at: [FRONT_X, ZS + 1.6], r: 0.9, icon: 'home', way: 'down' },
    { to: 'yard', entry: 'fromClinic', at: [X0 - T - 1.0, BACK_Z], r: 0.8, icon: 'yard', way: 'left' },
  ],
  entries: {
    fromHome: { at: [FRONT_X, ZS - 1.6], yaw: PI },
    fromYard: { at: [X0 + 1.5, BACK_Z], yaw: PI / 2 },
    fromUp: { at: [STAIR_FOOT[0], STAIR_FOOT[1] + 0.6], yaw: 0 },
  },
  start: { at: [EXAM_S, ZL0 + 1.3], yaw: PI },
  clouds: [],
  shot: { port: [12.5, 17], land: [16, 15] },
  spots: [
    // ── 门、开局 ──
    { id: 'door-front', kind: 'door', at: [FRONT_X, ZS - 0.6], yaw: 0, note: '正门（出去 = 回家睡觉）' },
    { id: 'door-back', kind: 'door', at: [X0 + 0.7, BACK_Z], yaw: -PI / 2, note: '后门（走廊西头 → 后院球场）' },
    {
      id: 'start',
      kind: 'work',
      at: [EXAM_S, ZL0 + 1.3],
      yaw: PI,
      note: '开局总监站的地方：诊室南门口（脸朝诊室，叫号牌在左手边）',
    },
    // ── 大堂 ──
    { id: 'desk', kind: 'work', at: [25.6, 22.0], yaw: 0, note: '前台后面（存支票；总监脸朝镜头）' },
    { id: 'call-board', kind: 'work', at: [10.0, 23.3], yaw: PI, note: '叫号牌前（诊室门口西南）' },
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
    {
      id: 'exam-stand',
      kind: 'work',
      at: [CHART[0], CHART[1] + 0.25],
      yaw: 0,
      note: '诊室：北墙正中的体重秤上（病人站着给你看；东西两边各 1.2 米空着站总监）',
    },
    { id: 'exam-tablet', kind: 'work', at: [DESK[0], DESK[1] - 0.85], yaw: 0, note: '诊室：东南的桌后（平板）' },
    {
      id: 'exam-bed',
      kind: 'work',
      at: [BED[0] + 0.25, BED[1] + 0.05],
      yaw: 0,
      note: '诊室：西南的检查床（横着，座高 0.8）',
    },
    // ── 体能室 ──
    { id: 'treadmill', kind: 'work', at: [5.0, 14.9], yaw: 0, note: '体能室：跑步机上（跑带顶 y 0.28，脸朝镜头）' },
    { id: 'treadmill-stand', kind: 'work', at: [6.25, 15.2], yaw: PI, note: '体能室：心率监视器前（总监看屏）' },
    // ── 理疗室（北排） ──
    { id: 'physio-bed-1', kind: 'work', at: [17.9, 5.35], yaw: 0, note: '理疗室：西边那张床（座高 0.75）' },
    { id: 'physio-bed-2', kind: 'work', at: [21.0, 5.35], yaw: 0, note: '理疗室：东边那张床（座高 0.75）' },
    { id: 'blackboard', kind: 'work', at: [17.7, Z0 + 0.9], yaw: PI, note: '理疗室：老教练的小黑板前' },
    { id: 'physio-cart', kind: 'work', at: [19.45, 6.2], yaw: PI, note: '理疗室：小推车前（肌贴、喷雾、纱布）' },
    // ── 穿线间（北排，诊室北门对门） ──
    { id: 'stringer', kind: 'work', at: [12.5, 6.3], yaw: 0, note: '穿线间：穿线机（拍子夹在上面）' },
    {
      id: 'stringer-stand',
      kind: 'work',
      at: [12.5, 5.45],
      yaw: 0,
      note: '穿线间：穿线机后面（总监站着穿线，脸朝镜头）',
    },
    // ── 器材库（诊室东边，门对门） ──
    {
      id: 'store-window',
      kind: 'work',
      at: [STORE_WIN, ZL0 + 0.7],
      yaw: PI,
      note: '器材库：大堂这边的窗口前（总监要东西）',
    },
    { id: 'store-manual', kind: 'work', at: [21.95, ZL0 + 1.15], yaw: PI, note: '器材库：窗口东边的器材手册' },
    {
      id: 'store-shelf-a',
      kind: 'work',
      at: [SHELF_X[0], ZM0 + 1.3],
      yaw: PI,
      note: '器材库：A 架前（线、避震器、手胶）',
    },
    {
      id: 'store-shelf-b',
      kind: 'work',
      at: [SHELF_X[1], ZM0 + 1.3],
      yaw: PI,
      note: '器材库：B 架前（护肘、肌贴、护腕）',
    },
    {
      id: 'store-shelf-c',
      kind: 'work',
      at: [SHELF_X[2], ZM0 + 1.3],
      yaw: PI,
      note: '器材库：C 架前（冰袋、电解质、毛巾）',
    },
    {
      id: 'store-fridge',
      kind: 'work',
      at: [FRIDGE[0] - 0.95, FRIDGE[1]],
      yaw: PI / 2,
      note: '器材库：东墙的冰柜（冰袋）',
    },
    {
      id: 'store-pump',
      kind: 'work',
      at: [PUMP[0] - 0.9, PUMP[1]],
      yaw: PI / 2,
      note: '器材库：东墙的打气筒（冰柜南边；摆件 clinic2-pump 在锚点东边 0.9 米）',
    },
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
    // ── 楼梯 ──
    {
      id: 'stairs',
      kind: 'work',
      at: [STAIR_FOOT[0], STAIR_FOOT[1] + 0.6],
      yaw: PI,
      note: '楼梯口（二楼没盖时有路障）',
    },
  ],
  walks: [
    { name: '开局 → 前台后面', from: [EXAM_S, ZL0 + 1.3], to: [25.6, 22.0] },
    { name: '开局 → 叫号牌前', from: [EXAM_S, ZL0 + 1.3], to: [10.0, 23.3] },
    { name: '开局 → 候诊椅前', from: [EXAM_S, ZL0 + 1.3], to: [4.6, 21.2] },
    { name: '开局 → 诊室体重秤', from: [EXAM_S, ZL0 + 1.3], to: [CHART[0], CHART[1] + 0.25] },
    { name: '开局 → 诊室桌后', from: [EXAM_S, ZL0 + 1.3], to: [DESK[0], DESK[1] - 0.85] },
    { name: '开局 → 检查床边', from: [EXAM_S, ZL0 + 1.3], to: [BED[0] + 0.3, BED[1] - 0.8] },
    { name: '开局 → 跑步机边', from: [EXAM_S, ZL0 + 1.3], to: [6.25, 15.2] },
    { name: '开局 → 理疗小黑板', from: [EXAM_S, ZL0 + 1.3], to: [17.7, Z0 + 0.9] },
    { name: '开局 → 理疗小推车', from: [EXAM_S, ZL0 + 1.3], to: [19.45, 6.2] },
    { name: '开局 → 穿线机后', from: [EXAM_S, ZL0 + 1.3], to: [12.5, 5.45] },
    { name: '开局 → 器材库窗口', from: [EXAM_S, ZL0 + 1.3], to: [STORE_WIN, ZL0 + 0.7] },
    { name: '开局 → 器材手册', from: [EXAM_S, ZL0 + 1.3], to: [21.95, ZL0 + 1.15] },
    { name: '开局 → A 架', from: [EXAM_S, ZL0 + 1.3], to: [SHELF_X[0], ZM0 + 1.3] },
    { name: '开局 → C 架', from: [EXAM_S, ZL0 + 1.3], to: [SHELF_X[2], ZM0 + 1.3] },
    { name: '开局 → 冰柜', from: [EXAM_S, ZL0 + 1.3], to: [FRIDGE[0] - 0.95, FRIDGE[1]] },
    { name: '开局 → 打气筒', from: [EXAM_S, ZL0 + 1.3], to: [PUMP[0] - 0.9, PUMP[1]] },
    { name: '开局 → 空房间 a 待建牌', from: [EXAM_S, ZL0 + 1.3], to: [5.43, Z0 + 3.05] },
    { name: '开局 → 空房间 b 待建牌', from: [EXAM_S, ZL0 + 1.3], to: [26.58, Z0 + 3.05] },
    { name: '开局 → 楼梯口', from: [EXAM_S, ZL0 + 1.3], to: [STAIR_FOOT[0], STAIR_FOOT[1] + 0.6] },
    { name: '走出后门（→ 后院）', from: [EXAM_S, ZL0 + 1.3], to: [X0 - T - 1.0, BACK_Z], expect: 'yard' },
    { name: '走出正门（回家：不是分图，不转场）', from: [EXAM_S, ZL0 + 1.3], to: [FRONT_X, ZS + 0.4] },
  ],
};
