// 会所三层（lobby = 1F、house2f、houseb1）共用的室内小工具：墙、地板、柱子、楼梯井。只是 MapDef 数据的简写，不碰画面。
// 约定（三层一样）：北墙（画面上沿）整高 2.6，是最大的立面；东西外墙整高但细（侧着看只是一条）；
// 房间之间的隔墙切到 1.3（剖开的墙：顶上一条 wallCut 梅紫 = "这里是切开的墙"，看得见隔壁）；南墙只留 0.45 的墙脚。

import { type ElKey, type Plate, rect, type Stair, type V2 } from './mapdef';
import type { Pal } from './palette';

export const WALL_H = 2.6;
export const CUT_H = 1.3;
export const FOOT_H = 0.45;
/** 外墙厚、隔墙厚 */
export const T = 0.6;
export const TI = 0.3;

/** 一段墙（轴对齐矩形） */
export const wall = (id: string, x0: number, z0: number, x1: number, z1: number, h = CUT_H): Plate => ({
  id,
  pts: rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)),
  h,
  top: 'wallCut',
  wall: 'stucco',
  smooth: 0,
});

/** 一段东西向的墙，中间按 gaps（[中心 x, 宽]）开门洞 */
export function wallX(
  id: string,
  x0: number,
  x1: number,
  z: number,
  th: number,
  h: number,
  gaps: [number, number][] = [],
) {
  const out: Plate[] = [];
  let a = x0;
  const gs = [...gaps].sort((p, q) => p[0] - q[0]);
  gs.forEach(([c, w], i) => {
    if (c - w / 2 > a + 0.05) out.push(wall(`${id}${i}`, a, z, c - w / 2, z + th, h));
    a = c + w / 2;
  });
  if (x1 > a + 0.05) out.push(wall(`${id}${gs.length}`, a, z, x1, z + th, h));
  return out;
}

/** 一段南北向的墙，中间按 gaps（[中心 z, 宽]）开门洞 */
export function wallZ(
  id: string,
  z0: number,
  z1: number,
  x: number,
  th: number,
  h: number,
  gaps: [number, number][] = [],
) {
  const out: Plate[] = [];
  let a = z0;
  const gs = [...gaps].sort((p, q) => p[0] - q[0]);
  gs.forEach(([c, w], i) => {
    if (c - w / 2 > a + 0.05) out.push(wall(`${id}${i}`, x, a, x + th, c - w / 2, h));
    a = c + w / 2;
  });
  if (z1 > a + 0.05) out.push(wall(`${id}${gs.length}`, x, a, x + th, z1, h));
  return out;
}

/** 一块地板（同高的铺地，不画壁）：h 0.01 起一层层叠（后画的盖住先画的） */
const FLOOR_EL: Partial<Record<keyof Pal, ElKey>> = {
  floorOak: 'oak',
  floorWood: 'plank',
  floorTile: 'tile',
  floorCool: 'tileCool',
  floorConcrete: 'concrete',
};
export const floor = (id: string, pts: V2[], top: keyof Pal, h = 0.01): Plate => ({
  id,
  pts,
  h,
  top,
  el: FLOOR_EL[top] ?? 'none',
  wall: 'none',
  smooth: 0,
});

/** 方柱（拱廊的柱子）：0.5 见方，整高 */
export const pillar = (id: string, x: number, z: number, w = 0.5, h = WALL_H): Plate => ({
  id,
  pts: rect(x - w / 2, z - w / 2, x + w / 2, z + w / 2),
  h,
  top: 'wallCut',
  wall: 'stucco',
  smooth: 0,
});

/**
 * 楼梯（往北走是往上 / 往下）：一跑 x0…x1、z0（北头）…z1（南头）。up = 上楼：北头高 rise、南头接地；
 * 下楼：挖一个楼梯井（plate 低 rise），北头低、南头接地。北头再留一块平台（深 land 米），出口圆就放在平台上。
 * 两边一道矮栏墙（上楼：两侧的梯帮；下楼：井口三面的栏杆），台阶的立面用深一档的水泥（朝镜头的冷暗条 = 一级级台阶）。
 * 返回 plates（平台 / 井 + 栏墙）+ stair；top = 平台中心（出口圆）。
 */
export function flight(
  id: string,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  dir: 'up' | 'down',
  rise = 1.8,
  land = 1.1,
): { plates: Plate[]; stair: Stair; top: V2 } {
  const h = dir === 'up' ? rise : -rise;
  // 栏墙 0.3 米厚：导航格子 0.25 米，薄了会从格子缝里漏过去（寻路以为能穿，走过去被卡住）
  const r = 0.3;
  const plates: Plate[] =
    dir === 'up'
      ? [
          {
            id: `${id}-landing`,
            // 往台阶里多伸 0.3 米（台阶的坡道盖住这一截）：导航格子 0.25 米，平台和坡道之间不留一条接地的缝
            pts: rect(x0, z0 - land, x1, z0 + 0.3),
            h,
            top: 'floorTile',
            el: 'tile',
            wall: 'stucco',
            smooth: 0,
          },
          wall(`${id}-rail-w`, x0 - r, z0 - land, x0, z1, 1.0),
          wall(`${id}-rail-e`, x1, z0 - land, x1 + r, z1, 1.0),
        ]
      : [
          {
            id: `${id}-well`,
            pts: rect(x0, z0 - land, x1, z1),
            h,
            top: 'floorTile',
            el: 'tile',
            wall: 'stucco',
            smooth: 0,
          },
          wall(`${id}-rail-w`, x0 - r, z0 - land - r, x0, z1, 0.9),
          wall(`${id}-rail-e`, x1, z0 - land - r, x1 + r, z1, 0.9),
          wall(`${id}-rail-n`, x0, z0 - land - r, x1, z0 - land, 0.9),
        ];
  return {
    plates,
    stair: { id, x0, x1, z0, z1, axis: 'z', h0: h, h1: 0, kind: 'stairs', tread: 'floorTile', riser: 'floorConcrete' },
    top: [(x0 + x1) / 2, z0 - land / 2],
  };
}
