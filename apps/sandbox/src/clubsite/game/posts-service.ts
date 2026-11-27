// 服务四个岗位（JOBS-B）：代客（停车场）、前台、匹克球、餐车院子。岗位表 + 场景探针的算法 + 奖励换成场景参数的表。
// 纯（同 types.ts 顶上）：场景的 probe() 把自己数出来的原始数（队尾等了几秒、台面几条毛巾……）交给这里的 *Dims 换成 0..1；
// 演出层（clubwalk/game/jobs-service.ts）按 SERVICE_TUNES 把拿到的奖励换成场景参数（RegionJobs.tune）。
// 说明和取舍：docs/lab/2026-11-26-stier/jobs-service.md。
//
// 时段（1 真实秒 = 1 游戏分钟）：早上 7:00 前台先排队，7:30 代客的车开始堵，8:30 匹克球拍架插满，11:30 午饭餐车排长队；
// 傍晚 16:30 代客、17:00 前台、18:00 匹克球、18:30 餐车。早上前台和代客撞在一起、傍晚四个接连撞：总监一次只能顶一个（准则 2）。
// 一班 = 整个高峰（90 分钟 ≈ 1.5 分钟真实时间；来晚了就到高峰结束为止）。
//
// 钱（第 2 轮评判："干得好不好和钱几乎没关系"）：一班的钱 = S1 按星给的 pay（★ 0.3、★★ 0.7、★★★ 1.0；一班里干不到 3 件作废）
//   + 计件（这一班里你亲手干完的每一件活 PIECE 元）× 星级加成（★ ×1、★★ ×1.25、★★★ ×1.5）。站着不动 = 没有这一班。
// 评分的第一项 served = 你亲手服务的 ÷ 这一班里需要服务的（场景数；没人来不采样）。
import type { Game } from './core';
import type { PostDef, Reward } from './posts';
import type { ChoreKind, PostId } from './types';

const T = (id: string, name: string, icon: string): Reward => ({ id, kind: 'tool', name, icon });
const H = (h: number, m = 0) => h * 60 + m;

export const POSTS_SERVICE: Partial<Record<PostId, PostDef>> = {
  desk: {
    post: 'desk',
    rush: [
      [H(7), H(8, 30)],
      [H(17), H(18, 30)],
    ],
    cap: 2,
    len: 90,
    pay: 140,
    dims: [
      // 来到柜台的人里你亲手签了几成
      { id: 'served', icon: 'jb-desk', w: 3 },
      // 队尾等了多久（出租车的星级：让人干等就掉星；队里没人不采样）
      { id: 'wait', icon: 'clock', w: 1 },
      // 台面上的毛巾、水站的水断没断
      { id: 'supplies', icon: 'towel', w: 1 },
      // 叫得出名字：会员一走到柜台就签上（"叫得出名字"那一档开始算）
      { id: 'names', icon: 'heart', w: 1, fromTier: 2 },
    ],
    chores: ['desk.checkin', 'desk.towel', 'water.refill'],
    rewards: {
      'desk.checkin': [
        T('scanner', '扫码枪', 'scanner'),
        { id: 'name-memory', kind: 'perk', name: '叫得出名字', icon: 'heart' },
        { id: 'kiosk', kind: 'auto', name: '自助签到机', icon: 'kiosk' },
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
  valet: {
    post: 'valet',
    rush: [
      [H(7, 30), H(9)],
      [H(16, 30), H(18)],
    ],
    cap: 2,
    len: 90,
    pay: 150,
    dims: [
      // 拿着钥匙等人接、来取车的人里，你亲手接 / 递了几成（你在岗时代客退到一边）
      { id: 'served', icon: 'key', w: 3 },
      // 会员拿着钥匙在车边干等多久
      { id: 'wait', icon: 'clock', w: 1 },
      // 推球包车稳不稳：推着车撞上人、车就掉（出租车的急刹、撞东西）
      { id: 'gentle', icon: 'car', w: 1 },
      // 递对钥匙：取车的会员一到代客台，钥匙就递到他手里
      { id: 'right-key', icon: 'key', w: 1, fromTier: 2 },
    ],
    chores: ['valet.key', 'valet.bag'],
    rewards: {
      'valet.key': [
        T('key-board', '大钥匙板', 'key'),
        { id: 'valet-memory', kind: 'perk', name: '记得谁的车', icon: 'key' },
        { id: 'valet-caller', kind: 'auto', name: '取车叫号机', icon: 'key' },
      ],
      'valet.bag': [
        T('bag-trolley', '快轮球包车', 'cart'),
        { id: 'bellhop', kind: 'perk', name: '门童自己送包', icon: 'cart' },
        { id: 'shuttle-cart', kind: 'vehicle', name: '接驳球车', icon: 'cart' },
      ],
    },
    trainAt: { chore: 'valet.key', tier: 3 },
    wage: 110,
  },
  pickle: {
    post: 'pickle',
    rush: [
      [H(8, 30), H(10)],
      [H(18), H(19, 30)],
    ],
    cap: 2,
    len: 90,
    pay: 120,
    dims: [
      // 有人排队、1 号场却停着的分钟
      { id: 'idle-court', icon: 'net', w: 2 },
      // 场上的散球
      { id: 'balls', icon: 'ball', w: 1 },
      // 观众有没有伞
      { id: 'shade', icon: 'umbrella', w: 1, fromTier: 2 },
    ],
    chores: ['pickle.net', 'pickle.balls', 'pickle.umbrella', 'water.refill'],
    rewards: {
      'pickle.net': [
        T('net-crank', '快摇把', 'crank'),
        T('net-tensioner', '棘轮绞盘', 'crank'),
        { id: 'rack-board', kind: 'auto', name: '排队叫号牌', icon: 'net' },
      ],
      'pickle.balls': [
        T('ball-roller', '宽口捡球器', 'ball'),
        { id: 'ball-boy', kind: 'perk', name: '球童来帮忙', icon: 'ball' },
        { id: 'side-net', kind: 'auto', name: '挡球网', icon: 'net' },
      ],
    },
    trainAt: { chore: 'pickle.net', tier: 3 },
    wage: 90,
  },
  food: {
    post: 'food',
    rush: [
      [H(11, 30), H(13)],
      [H(18, 30), H(20)],
    ],
    cap: 2,
    len: 90,
    pay: 170,
    dims: [
      // 塔可车这一班卖出的里，你在窗口里帮着出了几成
      { id: 'served', icon: 'tray', w: 2 },
      // 塔可车的队有多长（队里没人不采样）
      { id: 'speed', icon: 'clock', w: 1 },
      // R Corp 的跑腿：座位上要的热咖啡、冰鲜果水，送到时还热 / 还冰（只算送到的；没送到的单另记"放弃"）
      { id: 'temp', icon: 'cup', w: 1 },
      // 桌上的脏托盘、满了的垃圾桶
      { id: 'tidy', icon: 'tray', w: 1, fromTier: 2 },
    ],
    chores: ['food.serve', 'food.tray', 'food.trash', 'food.stock'],
    rewards: {
      'food.serve': [
        T('heat-lamp', '保温灯', 'cup'),
        T('order-pad', '点单板', 'tray'),
        { id: 'second-window', kind: 'auto', name: '多开一个窗口', icon: 'tray' },
      ],
      'food.tray': [
        T('tray-cart', '托盘推车', 'tray'),
        T('wide-tray', '大托盘', 'tray'),
        { id: 'bird-net', kind: 'auto', name: '防鸟网', icon: 'bird' },
      ],
    },
    trainAt: { chore: 'food.serve', tier: 3 },
    wage: 110,
  },
};

// ── 钱：计件 + 星级加成（演出层在一班结束时调 payPieces；员工顶的高峰调 payStaff） ──────────────

/** 每件活多少钱（只在一班里、你亲手干的才算） */
export const PIECE: Partial<Record<ChoreKind, number>> = {
  'desk.checkin': 3,
  'desk.towel': 2,
  'water.refill': 3,
  'valet.key': 8,
  'valet.bag': 3,
  'pickle.net': 14,
  'pickle.balls': 6,
  'pickle.umbrella': 5,
  'food.serve': 4,
  'food.tray': 2,
  'food.trash': 4,
  'food.stock': 4,
};
/** 星级加成 */
export const STAR_BONUS = [1, 1, 1.25, 1.5] as const;
const POST_ZH: Record<string, string> = { desk: '前台', valet: '代客', pickle: '匹克球', food: '餐车' };

/** 这一班的件数（chore → 件数，S2 的计数前后相减）→ 钱 */
export function pieceCoins(pieces: Partial<Record<ChoreKind, number>>, stars: number): { n: number; coins: number } {
  let n = 0;
  let raw = 0;
  for (const [k, v] of Object.entries(pieces)) {
    if (!v || v <= 0) continue;
    n += v;
    raw += v * (PIECE[k as ChoreKind] ?? 0);
  }
  return { n, coins: Math.round(raw * (STAR_BONUS[stars] ?? 1)) };
}

/** 命令：一班结束，计件的钱进今天的账（一行）、日志一行；返回进账 */
export function payPieces(g: Game, post: PostId, pieces: Partial<Record<ChoreKind, number>>, stars: number): number {
  const { n, coins } = pieceCoins(pieces, stars);
  if (!n) return 0;
  g.earn('s1', `piece.${post}`, `计件 · ${POST_ZH[post] ?? post} ${n} 件 ×${STAR_BONUS[stars] ?? 1}`, coins);
  g.log({
    f: 's1',
    key: `piece.${post}`,
    text: `${POST_ZH[post] ?? post}这一班亲手干了 ${n} 件，计件 ${coins}`,
    cash: coins,
  });
  return coins;
}

/** 命令：高峰过去了没人管（你没顶、也没员工）：会员等烦了走掉几个，声望掉一点；结算卡、日志写出来 */
export function missedRush(g: Game, post: PostId, left: number): void {
  const n = Math.max(1, Math.round(left));
  g.repDelta(-Math.min(3, 1 + Math.floor(n / 4)));
  g.earn('s1', `missed.${post}`, `${POST_ZH[post] ?? post}没人管 · ${n} 人等烦了`, 0);
  g.log({ f: 's1', key: `missed.${post}`, text: `${POST_ZH[post] ?? post}的高峰没人管，${n} 个人等烦了走了` });
}

// ── 场景探针：原始数 → 0..1（场景的 probe() 调；纯，有单测） ──────────────────────

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** a 以内满分，b 以外 0，中间线性 */
const falloff = (v: number, a: number, b: number) => clamp01(1 - (v - a) / (b - a));

/** 前台：队里站着最久的人等了几秒、队多长、台面毛巾、水位、有没有人在等毛巾、最近几次签到是不是"一到就签" */
export function deskDims(r: {
  tailWait: number;
  queue: number;
  towels: number;
  water: number;
  towelWaiting: boolean;
  /** 最近签到里一到柜台 3 秒内就签上的比例（没有签到 = NaN：不采样） */
  prompt: number;
}): Record<string, number> {
  const wait = r.queue > 0 ? 0.6 * falloff(r.tailWait, 10, 50) + 0.4 * falloff(r.queue, 3, 9) : Number.NaN;
  let supplies = 1;
  if (r.towels <= 0) supplies -= 0.4;
  if (r.towelWaiting) supplies -= 0.3;
  if (r.water <= 0.01) supplies -= 0.4;
  else if (r.water < 0.34) supplies -= 0.15;
  return { wait, supplies: clamp01(supplies), names: r.prompt };
}

/** 代客：会员拿着钥匙等了几秒、车道上排着的车、推车撞上东西的次数（这一段时间里）、取车的人等了几秒 */
export function valetDims(r: {
  keyWait: number;
  queue: number;
  bumps: number;
  pickupWait: number;
}): Record<string, number> {
  return {
    wait: r.keyWait > 0 || r.queue > 0 ? 0.65 * falloff(r.keyWait, 4, 30) + 0.35 * falloff(r.queue, 0, 3) : Number.NaN,
    gentle: falloff(r.bumps, 0, 3),
    'right-key': falloff(r.pickupWait, 6, 30),
  };
}

/** 匹克球：1 号场开没开、排队几个、场上散球、伞撑没撑 */
export function pickleDims(r: {
  court1Open: boolean;
  queue: number;
  balls: number;
  shade: number;
}): Record<string, number> {
  // 没人排队、场也停着：不采样（没人等就不算你耽误了谁）
  const idle = r.court1Open ? 1 : r.queue >= 2 ? 0 : r.queue === 1 ? 0.5 : Number.NaN;
  return { 'idle-court': idle, balls: falloff(r.balls, 0, 8), shade: clamp01(r.shade) };
}

/** 餐车：塔可车的队、跑腿送到时的冷热（0..1，没有 = NaN）、脏托盘、最满的垃圾桶 */
export function foodDims(r: { tacoQueue: number; temp: number; dirty: number; bins: number }): Record<string, number> {
  return {
    speed: r.tacoQueue > 0 ? falloff(r.tacoQueue, 3, 10) : Number.NaN,
    temp: r.temp,
    tidy: 0.6 * falloff(r.dirty, 1, 6) + 0.4 * falloff(r.bins, 0.6, 1),
  };
}

/** 跑腿（R Corp）：拿起来以后过了几秒，还剩几分热 / 冰（保温灯慢一半） */
export function tempLeft(sec: number, lamp: boolean): number {
  return falloff(sec, lamp ? 16 : 8, lamp ? 50 : 30);
}

// ── 奖励 → 场景参数（RegionJobs.tune 的键；演出层在区域接上、拿到奖励时调） ──────────────

export const SERVICE_TUNES: Record<string, readonly (readonly [string, number])[]> = {
  // 前台
  scanner: [['desk.serveDur', 0.45]],
  'name-memory': [['desk.names', 1]],
  kiosk: [['desk.kiosk', 1]],
  'towel-cart': [['desk.armful', 5]],
  'cold-towel': [['desk.coldTowel', 1]],
  'towel-rack': [['desk.rack', 1]],
  // 代客
  'key-board': [['valet.keyBoard', 1]],
  'valet-memory': [['valet.memory', 1]],
  'valet-caller': [['valet.caller', 1]],
  'bag-trolley': [['valet.trolleySpeed', 2.6]],
  'shuttle-cart': [['valet.cart', 1]],
  bellhop: [['valet.bellhop', 1]],
  // 匹克球
  'net-crank': [['pickle.crankSpeed', 1.8]],
  'net-tensioner': [['pickle.crankSpeed', 3]],
  'rack-board': [['pickle.rackBoard', 1]],
  'ball-roller': [['pickle.pickerWidth', 1.6]],
  'ball-boy': [['pickle.ballBoy', 1]],
  'side-net': [['pickle.sideNet', 1]],
  // 餐车
  'heat-lamp': [['food.heatLamp', 1]],
  'order-pad': [['food.orderPad', 1]],
  'second-window': [['food.window2', 1]],
  'tray-cart': [['food.trayMax', 6]],
  'wide-tray': [['food.trayMax', 8]],
  'bird-net': [['food.birdNet', 1]],
};

/** 岗位所在的场景、每个场景自己的参数前缀 */
export const SERVICE_POSTS: readonly PostId[] = ['desk', 'valet', 'pickle', 'food'];
