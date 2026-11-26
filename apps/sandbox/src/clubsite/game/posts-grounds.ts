// 场地四个岗位（JOBS-A 子代理负责填和调）：红土、硬地（会员场 + 青训）、中心球场、喷泉广场。初值是 lead 给的草稿。
import type { PostDef } from './posts';
import type { PostId } from './types';

const T = (id: string, name: string, icon = 'racket') => ({ id, kind: 'tool' as const, name, icon });

export const POSTS_GROUNDS: Partial<Record<PostId, PostDef>> = {
  clay: {
    post: 'clay',
    rush: [
      [6 * 60, 8 * 60],
      [16 * 60, 17 * 60 + 30],
    ],
    cap: 2,
    len: 60,
    pay: 220,
    dims: [
      { id: 'smooth', icon: 'drag', w: 2 },
      { id: 'lines', icon: 'broom', w: 1 },
      { id: 'damp', icon: 'water', w: 1 },
      { id: 'ontime', icon: 'clock', w: 1, fromTier: 2 },
    ],
    chores: ['clay.drag', 'clay.line', 'clay.water'],
    rewards: {
      'clay.drag': [
        T('wide-mat', '宽拖垫', 'drag'),
        { id: 'groom-cart', kind: 'vehicle', name: '场地小车', icon: 'cart' },
        { id: 'clay-sprinkler', kind: 'auto', name: '定时喷灌', icon: 'water' },
      ],
      'clay.line': [
        T('line-brush', '大扫线刷', 'broom'),
        T('line-roller', '划线滚', 'broom'),
        { id: 'groundsman-shirt', kind: 'outfit', name: '场地工作服', icon: 'shirt' },
      ],
      'clay.water': [
        T('long-hose', '加长水管', 'water'),
        T('fan-nozzle', '扇形喷头', 'water'),
        { id: 'clay-sprinkler-2', kind: 'auto', name: '第二台喷灌', icon: 'water' },
      ],
    },
    trainAt: { chore: 'clay.drag', tier: 3 },
    wage: 120,
  },
  courts: {
    post: 'courts',
    rush: [[15 * 60 + 30, 17 * 60 + 30]],
    cap: 1,
    len: 75,
    pay: 200,
    dims: [
      { id: 'sand', icon: 'broom', w: 1 },
      { id: 'dry', icon: 'water', w: 1 },
      { id: 'balls', icon: 'ball', w: 2 },
    ],
    chores: ['courts.sand', 'courts.squeegee', 'courts.balls', 'courts.machine'],
    rewards: {
      'courts.balls': [
        T('ball-tube', '捡球筒', 'ball'),
        T('ball-cart', '大号捡球车', 'cart'),
        { id: 'ball-machine-2', kind: 'auto', name: '第二台发球机', icon: 'ball' },
      ],
      'courts.sand': [
        T('blower', '吹叶机', 'broom'),
        T('blower-pack', '背式吹风机', 'broom'),
        { id: 'wind-screen', kind: 'auto', name: '南边挡风网', icon: 'net' },
      ],
    },
    trainAt: { chore: 'courts.balls', tier: 3 },
    wage: 100,
  },
  stadium: {
    post: 'stadium',
    rush: [[17 * 60, 19 * 60]],
    cap: 1,
    len: 60,
    pay: 300,
    dims: [
      { id: 'lines', icon: 'broom', w: 1 },
      { id: 'sand', icon: 'broom', w: 1 },
      { id: 'stands', icon: 'cup', w: 1 },
    ],
    chores: ['stadium.sand', 'stadium.line', 'stadium.cups'],
    rewards: {
      'stadium.line': [
        T('line-cart', '划线车', 'broom'),
        T('laser-guide', '激光对线', 'broom'),
        { id: 'stadium-crew', kind: 'perk', name: '散场有人收', icon: 'cup' },
      ],
    },
    trainAt: { chore: 'stadium.line', tier: 3 },
    wage: 130,
  },
  plaza: {
    post: 'plaza',
    rush: [
      [10 * 60, 11 * 60 + 30],
      [14 * 60, 15 * 60 + 30],
    ],
    cap: 2,
    len: 45,
    pay: 120,
    dims: [
      { id: 'water', icon: 'water', w: 2 },
      { id: 'seats', icon: 'bench', w: 1 },
      { id: 'birds', icon: 'bird', w: 1, fromTier: 2 },
    ],
    chores: ['plaza.leaf', 'plaza.flower'],
    rewards: {
      'plaza.leaf': [
        T('long-net', '长柄捞网', 'net'),
        T('leaf-vac', '吸叶机', 'broom'),
        { id: 'fountain-filter', kind: 'auto', name: '喷泉过滤器', icon: 'water' },
      ],
    },
    trainAt: { chore: 'plaza.leaf', tier: 3 },
    wage: 80,
  },
};
