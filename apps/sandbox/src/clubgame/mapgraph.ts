// 整个游戏的连接图（内容）：有哪些图、在小地图上排在哪一格、哪两张之间有路、每张图的出口朝哪通到哪。
// 画法在 worldmap.ts（像素小地图）；这里只有数据。设计见 docs/lab/2026-11-07-3d-pixel/clubvista.md「第三轮：连接图」「第五轮」。
// 第五轮（2026-11-28）照 clubplan 批准的拼接（clubgame/plan/atlas.ts）：
//
//   会所B1  会所2F                   练习场 ─────┐
//        ╲   │                       │         │
//   歇脚 ── 会所1F ── 餐车院子 ── 中心球场        │
//             │                      │   ╲     │
//          喷泉广场 ─────────────────┼──── 到达 · 前台
//             │  ╲                   │         │
//           果岭   球场街 ──────── 青训场      小镇
import { KEYS } from '../clubsite/hud/colors';

export type Dir = 'n' | 's' | 'e' | 'w';
/** 牌子上画的小记号 */
export type Mark = 'court' | 'courts' | 'pool' | 'road' | 'fountain' | 'house' | 'flag' | 'wall' | 'blocks';

export interface MapNode {
  id: string;
  /** 小地图上的格子（列 0…4 从西到东，行 0…3 从北到南） */
  col: number;
  row: number;
  /** 底色、记号的色（像素界面的色键） */
  fill: number;
  mark: number;
  kind: Mark;
}

export const NODES: MapNode[] = [
  { id: 'houseb1', col: 0, row: 0, fill: KEYS.S, mark: KEYS.R, kind: 'house' },
  { id: 'house2f', col: 1, row: 0, fill: KEYS.S, mark: KEYS.R, kind: 'house' },
  { id: 'practice', col: 3, row: 0, fill: KEYS.p, mark: KEYS.W, kind: 'wall' },
  { id: 'oasis', col: 0, row: 1, fill: KEYS.A, mark: KEYS.P, kind: 'pool' },
  { id: 'lobby', col: 1, row: 1, fill: KEYS.S, mark: KEYS.R, kind: 'house' },
  { id: 'food', col: 2, row: 1, fill: KEYS.T, mark: KEYS.R, kind: 'blocks' },
  { id: 'court', col: 3, row: 1, fill: KEYS.b, mark: KEYS.W, kind: 'court' },
  { id: 'plaza', col: 1, row: 2, fill: KEYS.T, mark: KEYS.A, kind: 'fountain' },
  { id: 'arrive', col: 4, row: 2, fill: KEYS.T, mark: KEYS.S, kind: 'road' },
  { id: 'golf', col: 1, row: 3, fill: KEYS.p, mark: KEYS.W, kind: 'flag' },
  { id: 'street', col: 2, row: 3, fill: KEYS.R, mark: KEYS.W, kind: 'courts' },
  { id: 'academy', col: 3, row: 3, fill: KEYS.p, mark: KEYS.W, kind: 'courts' },
  { id: 'town', col: 4, row: 3, fill: KEYS.T, mark: KEYS.S, kind: 'road' },
];
/** ?inner=1 时多一块：旧内场（clubwalk 的整座俱乐部，作对照） */
export const INNER_NODE: MapNode = { id: 'club', col: 0, row: 3, fill: KEYS.R, mark: KEYS.W, kind: 'blocks' };

/** 哪两张图之间有路；第三项 'hv' = 不在同一行 / 列：先横着走到对方那一列，再竖着走 */
export const LINKS: [string, string, 'hv'?][] = [
  ['arrive', 'court'],
  ['practice', 'arrive', 'hv'],
  ['arrive', 'plaza'],
  ['arrive', 'town'],
  ['court', 'practice'],
  ['court', 'food'],
  ['court', 'academy'],
  ['food', 'lobby'],
  ['lobby', 'oasis'],
  ['lobby', 'plaza'],
  ['lobby', 'house2f'],
  ['lobby', 'houseb1'],
  ['plaza', 'street'],
  ['plaza', 'golf'],
  ['street', 'academy'],
];
export const INNER_LINKS: [string, string, 'hv'?][] = [['arrive', 'club']];

/** 每张图的出口在哪个方向、通到哪（卡片底下那行：这张图往哪走能去哪）—— 和 map-*.ts 的 exits 在哪条边对上 */
export const EXITS: Record<string, [Dir, string][]> = {
  arrive: [
    ['n', 'court'],
    ['e', 'practice'],
    ['w', 'plaza'],
    ['s', 'town'],
  ],
  court: [
    ['n', 'practice'],
    ['w', 'food'],
    ['w', 'academy'],
    ['s', 'arrive'],
  ],
  food: [
    ['w', 'lobby'],
    ['e', 'court'],
  ],
  oasis: [['n', 'lobby']],
  practice: [
    ['s', 'court'],
    ['e', 'arrive'],
  ],
  plaza: [
    ['e', 'arrive'],
    ['n', 'lobby'],
    ['e', 'street'],
    ['s', 'golf'],
  ],
  lobby: [
    ['s', 'plaza'],
    ['w', 'oasis'],
    ['e', 'food'],
  ],
  street: [
    ['w', 'plaza'],
    ['n', 'academy'],
  ],
  academy: [
    ['s', 'street'],
    ['e', 'court'],
  ],
  golf: [['n', 'plaza']],
  town: [['n', 'arrive']],
  club: [['e', 'arrive']],
};
