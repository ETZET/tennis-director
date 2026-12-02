// ════════════════════════════════════════════════════════════════════════════════════════
// 门诊楼的后院球场（MAP，2026-12-01；clinic.md 第 7 节、第 11 节第 6 条：球场在后院，一张小图，从门诊楼后门出去）。
// 看他打球（录像那一幕搬到这里：三脚架摄像机在场边）+ 改技术动作。室外图，跟着时刻和天气走（夜里四盏场灯）。
//
//   x →  0        3          12          21   24
//   z 0  ▓▓▓▓▓▓▓▓▓▓▓▓ 门诊楼的后墙 ▓▓ 后门 ▓▓▓▓▓▓▓▓▓      ← 朝镜头的墙面是一条暗带（画面上沿的框）
//   4        长椅  球车   ◎发球    ▲三脚架 · 总监
//   7        ┌──────────── 一片硬地网球场（南北向）────┐
//   25       ├──────────────── 网 ───────────────────┤
//   43       └────────────────────────────────────────┘
//   46  ─────────── 矮院墙，墙外沙地、棕榈、龙舌兰 ───────────
//
// 东西两边、南边是矮院墙（1 米，灰泥）+ 墙外一圈沙漠植物（边缘密、中间空：球场是这张图最大的安静面）。
// 发球、录像、站着看的人都挤在北头（离后门几步路，一屏装得下），南半场空着。
// ════════════════════════════════════════════════════════════════════════════════════════
import { cluster, type MapDef, type Prop, rect } from './mapdef';

const PI = Math.PI;
const W = 24;
const D = 46;
/** 球场外圈（含缓冲区）、中线、网 */
const C = { x0: 3, x1: 21, z0: 7, z1: 43 };
const CX = (C.x0 + C.x1) / 2;
const NET = (C.z0 + C.z1) / 2;
/** 门诊楼后墙（北沿）、后门 */
const HOUSE_Z = 2.4;
const DOOR_X = 12;
/** 发球的人、三脚架、总监站着看 */
const SERVE: [number, number] = [14.2, 12.6];
const TRIPOD: [number, number] = [16.6, 11.9];
const COACH: [number, number] = [17.35, 12.45];
const BENCH: [number, number] = [1.6, 14.2];

const north: Prop[] = [
  // 后墙上的后门（会所那种拱门，门外朝南）+ 两扇拱窗、墙脚两只陶罐
  { a: 'back-door', x: DOOR_X, z: HOUSE_Z + 0.02, y: 0, s: 0.8, block: false },
  { a: 'arch-window', x: 5.5, z: HOUSE_Z + 0.05, y: 0.6, block: false },
  { a: 'arch-window', x: 18.5, z: HOUSE_Z + 0.05, y: 0.6, block: false },
  { a: 'pot', x: DOOR_X - 2.0, z: HOUSE_Z + 0.5 },
  { a: 'agave', x: DOOR_X - 2.0, z: HOUSE_Z + 0.5, y: 0.85, s: 0.55, block: false },
  { a: 'pot', x: DOOR_X + 2.0, z: HOUSE_Z + 0.5 },
  { a: 'agave', x: DOOR_X + 2.0, z: HOUSE_Z + 0.5, y: 0.85, s: 0.55, v: 2, block: false },
  { a: 'house:bougainvillea', x: 2.2, z: HOUSE_Z + 0.4, s: 0.7, block: false },
  { a: 'house:bougainvillea', x: 21.8, z: HOUSE_Z + 0.4, s: 0.7, block: false },
];

const court: Prop[] = [
  { a: 'net', x: CX, z: NET, r: PI / 2 },
  // 北头：发球的人站的地方旁边一车球；东边三脚架摄像机转过去对着他；西边场外一条长椅 + 球包 + 饮水站
  { a: 'ball-cart', x: 11.2, z: 11.2, s: 0.85 },
  { a: 'clinic-cam-tripod', x: TRIPOD[0], z: TRIPOD[1], r: -PI / 2 - 0.25 },
  { a: 'bench', x: BENCH[0], z: BENCH[1], r: PI / 2 },
  { a: 'kit-bag', x: BENCH[0] + 0.2, z: BENCH[1] + 1.4, r: 0.4, v: 0 },
  { a: 'water-station', x: 1.4, z: 9.6, r: PI / 2 },
  // 长椅这一簇再满一点（边上密）：一把场边伞、一辆毛巾车
  { a: 'court-umbrella', x: 1.5, z: 12.2 },
  { a: 'towel-cart', x: 1.5, z: 16.6, r: PI / 2 },
  // 网边一框练习球（网前那一屏原来只有场地和网）
  { a: 'practice:hopper', x: CX + 2.4, z: NET - 1.3, r: 0.5 },
  // 四角场灯（夜里亮）
  { a: 'court-light', x: C.x0 - 1.2, z: C.z0 + 1.5, r: Math.atan2(CX - C.x0, NET - C.z0) },
  { a: 'court-light', x: C.x1 + 1.2, z: C.z0 + 1.5, r: Math.atan2(CX - C.x1, NET - C.z0) },
  { a: 'court-light', x: C.x0 - 1.2, z: C.z1 - 1.5, r: Math.atan2(CX - C.x0, NET - C.z1) },
  { a: 'court-light', x: C.x1 + 1.2, z: C.z1 - 1.5, r: Math.atan2(CX - C.x1, NET - C.z1) },
];

/** 院墙外一圈沙漠植物（边缘最密）：东西两边棕榈 + 龙舌兰 + 灌木成簇，南边一排 */
const frame: Prop[] = [
  ...cluster('fan-palm', -2.4, 10, [
    [0, 0, 1.1],
    [-1.6, 2.2, 0.8],
    [0.4, 4.6, 0.95],
  ]),
  ...cluster('creosote', -2.0, 20, [
    [0, 0, 1],
    [-1.2, 1.6, 0.8],
    [0.3, 3.4, 1.1],
    [-0.8, 5.6, 0.9],
  ]),
  ...cluster('fan-palm', -2.6, 31, [
    [0, 0, 1],
    [-0.8, 3.2, 1.2],
  ]),
  ...cluster('agave', -1.6, 38, [
    [0, 0, 0.9],
    [-1.4, 1.2, 0.7],
    [0.2, 2.6, 0.8],
  ]),
  ...cluster('fan-palm', 26.4, 9, [
    [0, 0, 1.0],
    [1.2, 2.8, 1.15],
  ]),
  ...cluster('brittlebush', 26.0, 17, [
    [0, 0, 1],
    [1.1, 1.3, 0.8],
    [-0.2, 2.7, 0.9],
  ]),
  ...cluster('palo-verde', 27.0, 26, [[0, 0, 1]]),
  ...cluster('creosote', 26.2, 33, [
    [0, 0, 1],
    [1.3, 1.5, 0.8],
    [0, 3.2, 1],
  ]),
  ...cluster('fan-palm', 26.6, 41, [[0, 0, 1.1]]),
  ...cluster('agave', 5, 48.2, [
    [0, 0, 0.8],
    [1.6, 0.6, 0.6],
    [3.4, 0.2, 0.9],
  ]),
  ...cluster('brittlebush', 13, 48.6, [
    [0, 0, 0.9],
    [1.4, 0.4, 0.7],
  ]),
  ...cluster('agave', 19.5, 48.2, [
    [0, 0, 0.7],
    [1.5, 0.5, 0.9],
  ]),
];

export const yard: MapDef = {
  id: 'yard',
  name: '后院球场',
  W,
  D,
  view: { x0: -1, x1: W + 1, z0: -1, z1: D + 1.5 },
  plates: [
    { id: 'ground', pts: rect(-30, -20, 60, 80), h: 0, top: 'floor', el: 'floor', wall: 'none', smooth: 0 },
    // 院子里一圈压实的灰沙（场边走人），和墙外的沙地分开
    { id: 'apron', pts: rect(0, HOUSE_Z, W, D), h: 0.01, top: 'gravel', el: 'none', wall: 'none', smooth: 0 },
    // 后门外一块石板（门 → 场边）
    {
      id: 'stoop',
      pts: rect(DOOR_X - 1.6, HOUSE_Z, DOOR_X + 1.6, HOUSE_Z + 2.2),
      h: 0.02,
      top: 'paving',
      el: 'flag',
      wall: 'none',
      smooth: 0,
    },
    // 门诊楼的后墙：整高的灰泥墙，朝镜头的墙面是画面上沿的暗带
    {
      id: 'house',
      pts: rect(-30, -20, 60, HOUSE_Z),
      h: 3.6,
      top: 'roofClay',
      el: 'none',
      wall: 'stucco',
      smooth: 0,
      walk: false,
    },
    // 矮院墙（东西南三面，1 米）
    { id: 'wall-w', pts: rect(-0.6, HOUSE_Z, 0, D + 0.6), h: 1.0, top: 'wallCut', wall: 'stucco', smooth: 0 },
    { id: 'wall-e', pts: rect(W, HOUSE_Z, W + 0.6, D + 0.6), h: 1.0, top: 'wallCut', wall: 'stucco', smooth: 0 },
    { id: 'wall-s', pts: rect(0, D, W, D + 0.6), h: 1.0, top: 'wallCut', wall: 'stucco', smooth: 0 },
  ],
  strips: [],
  stairs: [],
  // 场面：自家用了很多年的硬地（磨损的刷漆斑，palette.ts 的 yardIn / yardOut；美术评审 2026-12-01：原来网前那屏平静 98%、眯眼对比 0）
  courts: [{ id: 'yard', ...C, h: 0.03, axis: 'z', look: 'center', inMat: 'yardIn', outMat: 'yardOut' }],
  props: [...north, ...court, ...frame],
  noWalk: [],
  // 后门本身就是门（墙上的拱门）：出来的地方就站在门口（入口离出口 < 0.5 米，exit-gates.ts 就不在门外再立一道出口门；
  // 刚到时站在出口圈里不会马上又转回去：world.ts 要先走出 r + 1.5 米再回来才算）
  exits: [{ to: 'clinic', entry: 'fromYard', at: [DOOR_X, HOUSE_Z + 0.7], r: 0.9, icon: 'clinic', way: 'up' }],
  entries: {
    fromClinic: { at: [DOOR_X, HOUSE_Z + 0.75], yaw: 0 },
  },
  start: { at: [DOOR_X, HOUSE_Z + 2.0], yaw: 0 },
  // 云影只落在南边墙外的沙地上（球场是最大的安静面，不压影子）
  clouds: [[18, 50, 5, 2.4]],
  shot: { port: [14, 14], land: [12, 20] },
  spots: [
    { id: 'door-back', kind: 'door', at: [DOOR_X, HOUSE_Z + 1.2], yaw: 0, note: '后门（← 门诊楼 1F）' },
    { id: 'court', kind: 'work', at: [CX, NET], yaw: 0, note: '球场正中（网）' },
    { id: 'serve-spot', kind: 'work', at: SERVE, yaw: 0, note: '他发球 / 挥拍的地方（北底线后，脸朝镜头）' },
    { id: 'tripod', kind: 'work', at: TRIPOD, yaw: -PI / 2, note: '场边三脚架摄像机（对着发球的人）' },
    { id: 'coach-spot', kind: 'work', at: COACH, yaw: -PI / 2, note: '总监站着看（摄像机后面）' },
    { id: 'bench', kind: 'rest', at: [BENCH[0] + 0.25, BENCH[1]], yaw: PI / 2, seat: 0.45, note: '场边长椅' },
  ],
  walks: [
    { name: '后门 → 摄像机后面', from: [DOOR_X, HOUSE_Z + 2.0], to: COACH },
    { name: '后门 → 发球的地方', from: [DOOR_X, HOUSE_Z + 2.0], to: SERVE },
    { name: '后门 → 长椅', from: [DOOR_X, HOUSE_Z + 2.0], to: [BENCH[0] + 0.7, BENCH[1]] },
    { name: '后门 → 网前', from: [DOOR_X, HOUSE_Z + 2.0], to: [CX + 2, NET - 1] },
    { name: '回门诊楼', from: [CX, 16], to: [DOOR_X, HOUSE_Z + 0.3], expect: 'clinic' },
  ],
};
