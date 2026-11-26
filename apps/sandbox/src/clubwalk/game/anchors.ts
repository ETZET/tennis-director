// 俱乐部里有名字的点（世界坐标，米）：游戏层的演出模块按名字找地方。值从 clubsite/world.ts 来；要加点就在这里加（lead 合并时看冲突）。
// 山谷镇上的点由 valley 的钩子给（WalkHooks.anchors），名字以 'town.' 开头。
import { COURTS, DESK, FOOD_COURT, FOUNTAIN, GATE, PICKLE, POOL_DECK } from '../../clubsite/world';

const court = (id: string): [number, number] => {
  const c = COURTS.find((k) => k.id === id);
  return c ? [c.x, c.z] : [0, 0];
};

export const CLUB_ANCHORS: Record<string, [number, number]> = {
  gate: [GATE.x - 2, 0],
  /** 代客岗亭附近（停车场的落客区，大门外） */
  'valet.podium': [66, 2],
  desk: [DESK.x - 3, DESK.z],
  'pickle.1': court('pickle_1'),
  'pickle.2': court('pickle_2'),
  'pickle.gate': [(PICKLE.x0 + PICKLE.x1) / 2, PICKLE.z1 + 1],
  /** 近场红土（有人打球的那片） */
  'clay.near': court('outer_3'),
  /** 远场红土（总监维护的那片） */
  'clay.far': court('outer_2'),
  'courts.member': court('outer_1'),
  'courts.junior.w': court('practice_w'),
  'courts.junior.e': court('practice_e'),
  stadium: court('stadium_1'),
  plaza: [FOUNTAIN.x, FOUNTAIN.z + FOUNTAIN.r + 1.5],
  food: [(FOOD_COURT.x0 + FOOD_COURT.x1) / 2, (FOOD_COURT.z0 + FOOD_COURT.z1) / 2],
  pool: [(POOL_DECK.x0 + POOL_DECK.x1) / 2, POOL_DECK.z0 + 1],
  clubhouse: [-41, -20],
};
