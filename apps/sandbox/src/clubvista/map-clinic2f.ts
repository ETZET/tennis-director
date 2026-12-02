// ════════════════════════════════════════════════════════════════════════════════════════
// 门诊楼 2F（MAP，2026-12-01；加盖二楼以后才上得来：1F 楼梯口的出口由 rooms.ts 的 setFloor2(true) 挂上）。
// 和 1F 一个画法（室内图，墙把每间屋框住，门牌 + 机器说清这间屋干什么）。从西到东：
//
//   x →  2              10          16          23        27
//   z 3  ┌ 手术室 ─────────┬ 恢复室 ───┬ [空] c ───┬ 楼梯 ──┐
//        │ 无影灯  手术台   │ 一张病床  │ 待建牌    │ ╞══╡下 │
//        │ 器械台  监视器   │ 输液架    │           │ ╞══╡   │
//   10   ├──────────门─────┴────门─────┴────门─────┘  井口  ┤
//        │ 家属等候厅：连排椅（朝镜头）· 地毯 + 两张沙发 · 饮料柜 · 树池  │
//   17   └───────────────────────────────────────────────────┘
//
// 楼梯井往北下到 1F（同会所 2F 的做法：井口就是出口，导航格子走不进井底）。
// 层：楼板 0 / 各屋的地 0.01 / 隔墙 0.6（CLINIC_CUT）/ 外墙 2.6 / 南墙脚 0.45 / 楼梯井 −1.8。
//
// MAP-3（评判 B：2F 上下露黑、大树挡总监）：楼外一圈是一楼的屋顶（碎石屋面，走不上去）—— 北边一条、南边一大片
// （1F 比 2F 深 9 米：家属厅南墙外就是一楼的平屋顶，摆空调外机、天窗、几盆花）；镜头范围四边放 1.5 米（viewPad），上下不再露黑。
// 家属厅两角的大树（棕榈树池）换成矮陶罐；手术室里多一个穿手术服的护士（clinic2-scrubs，演出摆件）。
// ════════════════════════════════════════════════════════════════════════════════════════
import { FOOT_H, flight, floor, T, TI, WALL_H, wall, wallX } from './house-kit';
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
  surgeryLayout,
  tileSeams,
} from './map-clinic-rooms';
import { type Exit, type MapDef, type Prop, rect, type Spot, type V2 } from './mapdef';

const PI = Math.PI;
const X0 = 2;
const XE = 27;
const XS = [X0, 10, 16, 23, XE] as const;
const Z0 = 3;
/** 北排房的南墙（家属厅北沿）、楼的南墙脚：南半边一整间家属等候厅（7 米镜头竖屏一屏 ≈ 21 米深，楼浅了上下露黑） */
const ZR = 10;
const ZS = 17;
const ZC0 = ZR + TI;
const SURG_DOOR = 8.8;
const REC_DOOR = 14.6;
const SLOT_DOOR = 19.5;
/** 下楼的井（往北走下到 1F），井口（南头）= 出口 */
const DOWN0 = flight('stair-down', 24.2, 26.0, 6.2, 9.6, 'down');
/** 井底、踏步换成公共区的地砖（同 1F 的楼梯，美术评审 2026-12-01） */
const DOWN = {
  ...DOWN0,
  plates: DOWN0.plates.map((p) => (p.top === 'floorTile' ? { ...p, top: CLINIC_FLOOR, el: 'none' as const } : p)),
  stair: { ...DOWN0.stair, tread: CLINIC_TREAD },
};
const MOUTH: V2 = [25.1, 10.15];
/** 楼外一圈一楼的屋顶：北边、东西各多宽，南边到哪（一楼的南墙在 2F 坐标 z ≈ 26，这里画到 22 就够一屏） */
const ROOF = 3.4;
const ROOF_S = 22.4;
/** 下楼的出口：剪影 = 往下的台阶，箭头朝井里走（往北 = 画面上） */
const DOWN_EXIT: Exit = { to: 'clinic', entry: 'fromUp', at: MOUTH, r: 0.6, icon: 'stairs-down', way: 'up' };

/** 二楼的空房间（槽 c） */
export const CLINIC2F_SLOT: RoomSlot = {
  map: 'clinic2f',
  x0: XS[2] + TI / 2,
  x1: XS[3] - TI / 2,
  z0: Z0,
  z1: ZR,
  doorX: SLOT_DOOR,
  wallZ: ZR,
};
/** 手术室（固定的一间，不是槽）：摆法和"槽里建手术室"同一套 */
const SURG: RoomSlot = { map: 'clinic2f', x0: X0, x1: XS[1] - TI / 2, z0: Z0, z1: ZR, doorX: SURG_DOOR, wallZ: ZR };
const SG = surgeryLayout(SURG);

const surgery: Prop[] = [
  // 手术室：正中手术台（长边南北，头在北），西北一盏落地无影灯把两只灯头伸到台子上方，东边心率监视器 + 器械台；西北角一个洗手台
  { a: 'clinic2-surgery-table', x: SG.table[0], z: SG.table[1] },
  { a: 'clinic2-surgery-lamp', x: SG.lamp[0], z: SG.lamp[1] },
  { a: 'clinic2-instrument-tray', x: SG.tray[0], z: SG.tray[1] },
  { a: 'clinic-hr-monitor', x: SG.table[0] + 1.6, z: Z0 + 0.5 },
  { a: 'house:up-basin', x: X0 + 0.9, z: Z0 + 0.3 },
  { a: 'clinic2-poster', x: X0 + 0.9, z: Z0, y: 1.2, v: 3, block: false },
  { a: 'clinic-supply-cart', x: XS[1] - 0.8, z: Z0 + 1.2, r: -PI / 2 },
  // 西南一只放钢托盘和手术巾的矮柜（朝镜头）；台子西边站一个穿手术服的护士（脸朝台子；外科医生站东边，锚点 surgery-surgeon）
  { a: 'clinic2-cabinet', x: 3.0, z: 8.45, v: 2 },
  { a: 'clinic2-scrubs', x: SG.table[0] - 0.95, z: SG.table[1] + 0.35, r: PI / 2, pose: 'idle', v: 0 },
  plaque(SURG_DOOR - 1.25, ZR, PLAQUE.surgery),
];
const recover: Prop[] = [
  // 恢复室：一张病床（床头靠北墙）+ 输液架，北墙一扇拱窗，床边一把椅子（陪的人坐），东南一盆树
  { a: 'arch-window', x: 13.0, z: Z0 + 0.16, y: 0.4, block: false },
  { a: 'clinic2-poster', x: 10.9, z: Z0, y: 0.8, v: 4, block: false },
  { a: 'clinic2-cabinet', x: 14.9, z: 8.45, v: 1 },
  { a: 'clinic2-hospital-bed', x: 12.6, z: Z0 + 1.6, r: PI / 2 },
  { a: 'clinic-wait-chairs', x: 12.6, z: Z0 + 3.4, s: 0.7 },
  { a: 'clinic-hr-monitor', x: 14.8, z: Z0 + 0.6, s: 0.85 },
  { a: 'pot', x: XS[1] + 0.6, z: Z0 + 0.5, s: 0.8 },
  { a: 'agave', x: XS[1] + 0.6, z: Z0 + 0.5, y: 0.7, s: 0.45, v: 1, block: false },
  plaque(REC_DOOR - 1.25, ZR, PLAQUE.recover),
];
const hall: Prop[] = [
  // 家属等候厅：手术室门外一排连排椅（靠北墙、朝镜头：等手术的家属），中间一块地毯 + 两张沙发 + 茶几，
  // 东边一台饮料柜、一台饮水机，四角陶罐 / 树池；楼梯井口边一块楼梯牌
  { a: 'pot', x: X0 + 0.45, z: ZC0 + 0.5, s: 0.8 },
  { a: 'agave', x: X0 + 0.45, z: ZC0 + 0.5, y: 0.7, s: 0.45, block: false },
  { a: 'clinic-wait-chairs', x: 4.3, z: ZC0 + 0.45 },
  { a: 'clinic-wait-chairs', x: 6.5, z: ZC0 + 0.45 },
  { a: 'player', x: 4.9, z: ZC0 + 0.5, pose: 'sit', seat: [0.45, 0], v: 2, block: false },
  { a: 'lobby:rug', x: 12.8, z: 14.6, y: 0.02, s: 0.6, block: false },
  { a: 'lobby:coffee-table', x: 12.8, z: 14.3 },
  { a: 'lobby:sofa', x: 10.8, z: 14.3, r: PI / 2 },
  { a: 'lobby:sofa', x: 14.8, z: 14.3, r: -PI / 2 },
  { a: 'house:shop-drinks-fridge', x: 21.6, z: ZC0 + 0.4, s: 0.85 },
  { a: 'house:gym-water', x: 20.5, z: ZC0 + 0.4, s: 0.85 },
  // 两角原来是棕榈树池（评判 B：大树挡总监）→ 矮陶罐 + 龙舌兰，贴着南墙脚
  { a: 'pot', x: X0 + 0.6, z: ZS - 0.55, s: 0.8 },
  { a: 'agave', x: X0 + 0.6, z: ZS - 0.55, y: 0.7, s: 0.45, block: false },
  { a: 'pot', x: XE - 0.6, z: ZS - 0.55, s: 0.8 },
  { a: 'agave', x: XE - 0.6, z: ZS - 0.55, y: 0.7, s: 0.45, v: 1, block: false },
  { a: 'pot', x: 18.0, z: ZS - 0.6 },
  { a: 'agave', x: 18.0, z: ZS - 0.6, y: 0.85, s: 0.55, v: 2, block: false },
  // 东边一条长椅（等的家属）+ 一只球包
  { a: 'bench', x: 21.0, z: ZS - 0.9 },
  { a: 'kit-bag', x: 22.4, z: ZS - 0.7, r: 0.3, v: 1 },
  { a: 'clinic2-plaque', x: DOWN.stair.x0 - 0.5, z: DOWN.stair.z1 + 0.1, y: 1.0, v: PLAQUE.stairs, block: false },
];

/** 一楼的屋顶（走不上去）：空调外机、天窗、几盆花；北边一条只露个边 */
const roof: Prop[] = [
  { a: 'house:gym-ac', x: 5.0, z: ZS + T + 1.2, s: 0.9, block: false },
  { a: 'house:gym-ac', x: 6.8, z: ZS + T + 1.2, s: 0.9, block: false },
  { a: 'house:skylight', x: 13.5, z: ZS + T + 2.4, block: false },
  { a: 'house:skylight', x: 19.5, z: ZS + T + 2.4, block: false },
  ...(
    [
      [X0 - T - 1.4, 6.0, 0],
      [XE + T + 1.4, 13.5, 1],
      [10.0, ROOF_S - 1.0, 2],
      [24.5, ROOF_S - 1.2, 0],
    ] as const
  ).flatMap(([x, z, v]): Prop[] => [
    { a: 'pot', x, z, s: 0.8, block: false },
    { a: 'agave', x, z, y: 0.7, s: 0.5, v, block: false },
  ]),
];

/**
 * 夜里的灯：三间屋各一盏壁灯挂在北墙上，家属厅东西外墙各一盏；没有高墙可挂的地方（家属厅中段、手术台上）一圈只有光的夜灯
 */
const SCONCE = (x: number, z: number, r = 0): Prop => ({ a: 'clinic2-sconce', x, z, y: 1.7, r, s: 1.25, block: false });
const GLOW = (x: number, z: number, v = 0): Prop => ({ a: 'clinic2-glow', x, z, v, block: false });
const lamps: Prop[] = [
  SCONCE(8.4, Z0),
  SCONCE(15.3, Z0),
  SCONCE(21.6, Z0),
  SCONCE(X0, 13.4, PI / 2),
  SCONCE(XE, 14.6, -PI / 2),
  GLOW(SG.table[0], SG.table[1] + 0.6),
  GLOW(8.0, 13.6, 1),
  GLOW(17.0, 13.6, 1),
];

export const clinic2f: MapDef = {
  id: 'clinic2f',
  name: '门诊楼 2F',
  W: 29,
  D: 20,
  interior: true,
  viewPad: 1.5,
  plates: clinicWalls([
    // 楼外一楼的平屋顶（碎石屋面，走不上去）；比楼板低 2 厘米（同高会打架）
    {
      id: 'roof',
      pts: rect(X0 - T - ROOF, Z0 - T - ROOF, XE + T + ROOF, ROOF_S),
      h: -0.02,
      base: -0.02,
      top: 'stepStone',
      el: 'none',
      wall: 'none',
      smooth: 0,
      walk: false,
    },
    // 屋顶南沿一道矮女儿墙（画面最下一条：屋顶到这儿为止）
    wall('parapet', X0 - T - ROOF, ROOF_S - 0.4, XE + T + ROOF, ROOF_S, FOOT_H),
    {
      id: 'floor',
      pts: rect(X0 - T, Z0 - T, XE + T, ZS + T),
      h: 0,
      // 同 1F 的走廊、大堂：单色奶油 + 很淡的缝（ART-3；缝在 strips 的 floorSeams）
      top: CLINIC_FLOOR,
      el: 'none',
      wall: 'none',
      smooth: 0,
    },
    // 手术室偏冷的浅青砖、恢复室浅蓝砖、空房间毛坯水泥
    floor('f-surg', rect(X0, Z0, XS[1], ZR), 'steel'),
    floor('f-rec', rect(XS[1], Z0, XS[2], ZR), 'silverBlue'),
    floor('f-slot-c', rect(XS[2], Z0, XS[3], ZR), 'lotPaint'),
    ...DOWN.plates,
    wall('wall-n', X0 - T, Z0 - T, XE + T, Z0, WALL_H),
    wall('wall-w', X0 - T, Z0, X0, ZS + T, WALL_H),
    wall('wall-e', XE, Z0, XE + T, ZS + T, WALL_H),
    ...wallX('wall-s', X0, XE, ZS, T, FOOT_H),
    ...wallX('r-s', X0, XS[3] + TI / 2, ZR, TI, CLINIC_CUT, [
      [SURG_DOOR, 1.6],
      [REC_DOOR, 1.4],
      [SLOT_DOOR, 1.6],
    ]),
    wall('r1', XS[1] - TI / 2, Z0, XS[1] + TI / 2, ZR),
    wall('r2', XS[2] - TI / 2, Z0, XS[2] + TI / 2, ZR),
    wall('r3', XS[3] - TI / 2, Z0, XS[3] + TI / 2, ZR + TI),
  ]),
  // 地砖的缝：恢复室浅蓝砖 1.2 米（手术室一整片钢灰，不画缝；家属厅是棋盘格，在 plates 里）
  strips: [
    ...tileSeams('seam-rec', XS[1] + TI / 2, Z0, XS[2] - TI / 2, ZR, 1.2, 'steel'),
    ...floorSeams('seam-lounge', X0, ZC0, XE, ZS),
  ],
  stairs: [DOWN.stair],
  courts: [],
  props: [...surgery, ...recover, ...roomProps('c', CLINIC2F_SLOT, 'empty'), ...hall, ...roof, ...lamps],
  noWalk: [],
  exits: [DOWN_EXIT],
  entries: {
    fromStairs: { at: [MOUTH[0], MOUTH[1] + 1.6], yaw: 0 },
  },
  start: { at: [MOUTH[0], MOUTH[1] + 1.6], yaw: 0 },
  clouds: [],
  shot: { port: [12, 8], land: [14, 8] },
  spots: [
    { id: 'stairs-top', kind: 'door', at: [MOUTH[0], MOUTH[1] + 1.6], yaw: 0, note: '楼梯上来（井口南边）' },
    {
      id: 'surgery-table',
      kind: 'work',
      at: [SG.table[0], SG.table[1]],
      yaw: 0,
      note: '手术室：手术台（病人躺，台面 0.9）',
    },
    {
      id: 'surgery-surgeon',
      kind: 'work',
      at: [SG.table[0] + 0.85, SG.table[1] + 0.2],
      yaw: -PI / 2,
      note: '手术室：外科医生站在台子东边（脸朝西对着台子）',
    },
    { id: 'surgery-lamp', kind: 'work', at: [SG.lamp[0] + 0.2, SG.lamp[1] + 0.9], yaw: PI, note: '手术室：无影灯边' },
    { id: 'recover-bed', kind: 'work', at: [12.6, Z0 + 1.7], yaw: 0, note: '恢复室：病床（横着，躺，床面 0.6）' },
    ...((): Spot[] => {
      const s = CLINIC2F_SLOT;
      const cx = (s.x0 + s.x1) / 2;
      return [
        { id: 'slot-c', kind: 'work', at: [cx, s.z0 + 3.0], yaw: PI, note: '二楼空房间 c 的中心' },
        { id: 'slot-c-sign', kind: 'work', at: [cx, s.z0 + 3.05], yaw: PI, note: '二楼空房间 c："待建"牌前' },
      ];
    })(),
  ],
  walks: [
    { name: '楼梯口 → 手术台边', from: [MOUTH[0], MOUTH[1] + 1.6], to: [SG.table[0] + 0.85, SG.table[1] + 0.2] },
    { name: '楼梯口 → 无影灯边', from: [MOUTH[0], MOUTH[1] + 1.6], to: [SG.lamp[0] + 0.2, SG.lamp[1] + 0.9] },
    { name: '楼梯口 → 恢复室床边', from: [MOUTH[0], MOUTH[1] + 1.6], to: [12.6, Z0 + 2.6] },
    { name: '楼梯口 → 空房间 c 待建牌', from: [MOUTH[0], MOUTH[1] + 1.6], to: [19.5, Z0 + 3.05] },
    { name: '楼梯口 → 家属厅沙发边', from: [MOUTH[0], MOUTH[1] + 1.6], to: [12.8, 15.6] },
    { name: '下楼（→ 1F）', from: [12, 12], to: MOUTH, expect: 'clinic' },
  ],
};
