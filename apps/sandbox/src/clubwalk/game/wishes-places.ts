// S7 题库里的地方（place 键）在世界里的哪儿：一片范围（他跟着总监站进去，圈就涨）+ 一个引路的点（屏幕边上的小图标指着它）。
// 值从 clubsite/world.ts 来。摊位、要认识的人没有固定的点：按那个人此刻在哪儿（wishes.ts 里算）。
import type { SceneId } from '../../clubsite/cast/types';
import { COURTS, FOOD_COURT, FOUNTAIN, GOLF_POND, LAWN, PICKLE, PLAZA, POOL_DECK } from '../../clubsite/world';

export type Zone =
  | { kind: 'rect'; x0: number; x1: number; z0: number; z1: number }
  | { kind: 'circle'; x: number; z: number; r: number };

export interface Place {
  zone: Zone;
  /** 引路指着的点 */
  to: [number, number];
}

const court = (id: string) => COURTS.find((c) => c.id === id) ?? COURTS[0];
const stadium = court('stadium_1');
const clay = court('outer_3');

export const PLACES: Record<string, Place> = {
  pool: {
    zone: { kind: 'rect', ...POOL_DECK },
    to: [(POOL_DECK.x0 + POOL_DECK.x1) / 2, POOL_DECK.z0 + 1.5],
  },
  lawn: {
    zone: { kind: 'rect', x0: LAWN.x0 - 1, x1: LAWN.x1 + 1, z0: LAWN.z0 - 1, z1: LAWN.z1 + 1 },
    to: [(LAWN.x0 + LAWN.x1) / 2, (LAWN.z0 + LAWN.z1) / 2],
  },
  golf: {
    zone: { kind: 'circle', x: GOLF_POND.x, z: GOLF_POND.z, r: 14 },
    to: [GOLF_POND.x, GOLF_POND.z - GOLF_POND.rz - 2],
  },
  stadium: {
    // 场地 + 一圈看台（场边、看台、南边长廊上都算"在看"）
    zone: {
      kind: 'rect',
      x0: stadium.x - stadium.hx - 4,
      x1: stadium.x + stadium.hx + 4,
      z0: stadium.z - stadium.hz - 8,
      z1: stadium.z + stadium.hz + 4,
    },
    to: [stadium.x, stadium.z + stadium.hz + 2.5],
  },
  fountain: {
    zone: { kind: 'circle', x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.r + 3 },
    to: [FOUNTAIN.x, FOUNTAIN.z + FOUNTAIN.r + 1.5],
  },
  clay: {
    zone: {
      kind: 'rect',
      x0: clay.x - clay.hx - 3,
      x1: clay.x + clay.hx + 3,
      z0: clay.z - clay.hz - 3,
      z1: clay.z + clay.hz + 3,
    },
    to: [clay.x, clay.z - clay.hz - 1.5],
  },
  pickle: {
    zone: { kind: 'rect', x0: PICKLE.x0 - 2, x1: PICKLE.x1 + 2, z0: PICKLE.z0 - 2, z1: PICKLE.z1 + 3 },
    to: [(PICKLE.x0 + PICKLE.x1) / 2, PICKLE.z1 + 1.5],
  },
};

/** 一个场景大概在哪（摊主 / 要认识的人还没建出来时，先往那儿引） */
export const SCENE_POINT: Partial<Record<SceneId, [number, number]>> = {
  clubfood: [(FOOD_COURT.x0 + FOOD_COURT.x1) / 2, (FOOD_COURT.z0 + FOOD_COURT.z1) / 2],
  clubplaza: [FOUNTAIN.x, FOUNTAIN.z + FOUNTAIN.r + 1.5],
  clubcourts: [court('practice_e').x, court('practice_e').z + court('practice_e').hz + 1],
  clubstadium: [stadium.x, stadium.z + stadium.hz + 2.5],
  clubhouse: [-41, -20],
  clubpool: [(POOL_DECK.x0 + POOL_DECK.x1) / 2, POOL_DECK.z0 + 1.5],
  clubclay: [clay.x, clay.z - clay.hz - 1.5],
  clubpickle: [(PICKLE.x0 + PICKLE.x1) / 2, PICKLE.z1 + 1.5],
  clubgolf: [GOLF_POND.x, GOLF_POND.z - GOLF_POND.rz - 2],
};

/** 广场饮料车附近（Wendell 没建出来时） */
export const PLAZA_CENTER: [number, number] = [(PLAZA.x0 + PLAZA.x1) / 2, (PLAZA.z0 + PLAZA.z1) / 2];

export function inZone(z: Zone, x: number, zz: number): boolean {
  if (z.kind === 'rect') return x >= z.x0 && x <= z.x1 && zz >= z.z0 && zz <= z.z1;
  return Math.hypot(x - z.x, zz - z.z) <= z.r;
}
