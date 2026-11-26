// 服务四个岗位（JOBS-B 子代理负责填和调）：代客（停车场）、前台、匹克球、餐车院子。初值是 lead 给的草稿。
import type { PostDef } from './posts';
import type { PostId } from './types';

const T = (id: string, name: string, icon = 'racket') => ({ id, kind: 'tool' as const, name, icon });

export const POSTS_SERVICE: Partial<Record<PostId, PostDef>> = {
  valet: {
    post: 'valet',
    rush: [
      [7 * 60 + 30, 9 * 60],
      [17 * 60, 18 * 60 + 30],
    ],
    cap: 2,
    len: 60,
    pay: 180,
    dims: [
      { id: 'wait', icon: 'clock', w: 2 },
      { id: 'gentle', icon: 'car', w: 1 },
      { id: 'right-key', icon: 'key', w: 1, fromTier: 2 },
    ],
    chores: ['valet.key', 'valet.bag'],
    rewards: {
      'valet.key': [
        T('key-board', '大钥匙板', 'key'),
        { id: 'shuttle-cart', kind: 'vehicle', name: '接驳球车', icon: 'cart' },
        { id: 'valet-podium-2', kind: 'perk', name: '第二个代客岗', icon: 'key' },
      ],
    },
    trainAt: { chore: 'valet.key', tier: 3 },
    wage: 110,
  },
  desk: {
    post: 'desk',
    rush: [
      [7 * 60, 9 * 60],
      [17 * 60, 18 * 60 + 30],
    ],
    cap: 2,
    len: 60,
    pay: 160,
    dims: [
      { id: 'wait', icon: 'clock', w: 2 },
      { id: 'supplies', icon: 'towel', w: 1 },
      { id: 'names', icon: 'heart', w: 1, fromTier: 2 },
    ],
    chores: ['desk.checkin', 'desk.towel', 'water.refill'],
    rewards: {
      'desk.checkin': [
        T('scanner', '扫码枪', 'key'),
        { id: 'name-memory', kind: 'perk', name: '叫得出名字', icon: 'heart' },
        { id: 'kiosk', kind: 'auto', name: '自助签到机', icon: 'key' },
      ],
      'desk.towel': [
        T('towel-cart', '大毛巾车', 'towel'),
        T('cold-towel', '冰毛巾柜', 'towel'),
        { id: 'towel-rack', kind: 'auto', name: '自取毛巾架', icon: 'towel' },
      ],
    },
    trainAt: { chore: 'desk.checkin', tier: 3 },
    wage: 100,
  },
  pickle: {
    post: 'pickle',
    rush: [
      [8 * 60, 10 * 60],
      [18 * 60, 20 * 60],
    ],
    cap: 2,
    len: 60,
    pay: 140,
    dims: [
      { id: 'idle-court', icon: 'net', w: 2 },
      { id: 'balls', icon: 'ball', w: 1 },
      { id: 'shade', icon: 'umbrella', w: 1, fromTier: 2 },
    ],
    chores: ['pickle.net', 'pickle.balls', 'pickle.umbrella', 'water.refill'],
    rewards: {
      'pickle.net': [
        T('net-crank', '快摇把', 'crank'),
        T('net-tensioner', '张力表', 'crank'),
        { id: 'rack-board', kind: 'auto', name: '排队叫号牌', icon: 'net' },
      ],
      'pickle.balls': [
        T('ball-roller', '滚筒捡球器', 'ball'),
        T('ball-hopper', '大球篮', 'ball'),
        { id: 'ball-boy', kind: 'perk', name: '球童来帮忙', icon: 'ball' },
      ],
    },
    trainAt: { chore: 'pickle.net', tier: 3 },
    wage: 90,
  },
  food: {
    post: 'food',
    rush: [
      [11 * 60 + 30, 13 * 60 + 30],
      [18 * 60, 19 * 60 + 30],
    ],
    cap: 2,
    len: 60,
    pay: 200,
    dims: [
      { id: 'speed', icon: 'clock', w: 2 },
      { id: 'temp', icon: 'cup', w: 1 },
      { id: 'tidy', icon: 'tray', w: 1, fromTier: 2 },
    ],
    chores: ['food.serve', 'food.tray', 'food.trash', 'food.stock'],
    rewards: {
      'food.serve': [
        T('heat-lamp', '保温灯', 'cup'),
        T('order-pad', '点单板', 'tray'),
        { id: 'second-window', kind: 'perk', name: '多开一个窗口', icon: 'tray' },
      ],
      'food.trash': [
        T('trash-cart', '垃圾推车', 'cart'),
        T('compactor', '压缩桶', 'cart'),
        { id: 'bird-net', kind: 'auto', name: '防鸟网', icon: 'bird' },
      ],
    },
    trainAt: { chore: 'food.serve', tier: 3 },
    wage: 110,
  },
};
