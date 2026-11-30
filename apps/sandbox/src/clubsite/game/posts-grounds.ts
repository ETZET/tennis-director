// 场地四个岗位（JOBS-A）：红土（clubclay）、硬地会员场 + 青训（clubcourts）、中心球场（clubstadium）、喷泉广场（clubplaza）。
// 纯：岗位表 + 几个场地岗位自己的纯函数（演出层 clubwalk/game/jobs-grounds.ts 调）。说明：docs/lab/2026-11-26-stier/jobs-grounds.md。
//
// 一班怎么算（S1 的引擎，这里只给数）：
//   - 高峰（rush）里总监拿起这个场景的工具 = 开一班；一班 len 游戏分钟（1 真实秒 = 1 游戏分钟）。
//   - 演出每 SAMPLE_MIN 游戏分钟按场景的 probe() 采一次样；活干完（每项都到 READY）就提前收班，剩下的时间按"干完的样子"补样，
//     最后一份交给 endShift（S1：收班那一刻占六成、平均占四成）—— 干得快 = 好的那段长。
//   - 熟练到第 2 档以后多看一项（fromTier：红土的"会员等了多久"）。
// 员工（S2 的 train）：这个岗位的高峰过半时，员工顶的那一班按 STAFF_SCORE 记账（S2 的 staffShift），占掉这个岗位当天的限额。
// 第 2 版只开红土（OPEN_GROUND_POSTS）；另外三个的表留着，高峰不触发、不能开班。
import type { Game } from './core';
import type { PostDef, Reward } from './posts';
import type { PostId } from './types';

const T = (id: string, name: string, icon = 'racket'): Reward => ({ id, kind: 'tool', name, icon });

export const POSTS_GROUNDS: Partial<Record<PostId, PostDef>> = {
  clay: {
    post: 'clay',
    rush: [
      [6 * 60, 8 * 60],
      [16 * 60, 17 * 60 + 30],
    ],
    cap: 2,
    len: 120,
    pay: 260,
    dims: [
      { id: 'smooth', icon: 'drag', w: 2 },
      { id: 'lines', icon: 'broom', w: 1 },
      { id: 'damp', icon: 'water', w: 1 },
      { id: 'puddle', icon: 'puddle', w: 1 },
      { id: 'wait', icon: 'clock', w: 1, fromTier: 2 },
    ],
    chores: ['clay.drag', 'clay.line', 'clay.water'],
    rewards: {
      'clay.drag': [
        T('wide-mat', '宽拖垫', 'drag'),
        T('groom-cart', '带轮拖架', 'cart'),
        { id: 'clay-sprinkler', kind: 'auto', name: '定时喷灌', icon: 'sprinkler' },
      ],
      'clay.line': [
        T('line-brush', '大扫线刷', 'broom'),
        T('line-roller', '快手扫线', 'broom'),
        { id: 'groundsman-shirt', kind: 'outfit', name: '场地工作服', icon: 'shirt' },
      ],
      'clay.water': [
        T('long-hose', '加长水管', 'water'),
        T('fan-nozzle', '扇形喷头', 'water'),
        { id: 'clay-sprinkler-2', kind: 'auto', name: '第二台喷灌', icon: 'sprinkler' },
      ],
    },
    trainAt: { chore: 'clay.drag', tier: 3 },
    wage: 120,
  },
  courts: {
    post: 'courts',
    rush: [[15 * 60 + 30, 17 * 60 + 30]],
    cap: 1,
    len: 120,
    pay: 220,
    dims: [
      { id: 'sand', icon: 'broom', w: 1 },
      { id: 'dry', icon: 'water', w: 1 },
      { id: 'balls', icon: 'ball', w: 2 },
    ],
    chores: ['courts.balls', 'courts.sand', 'courts.squeegee', 'courts.machine'],
    rewards: {
      'courts.balls': [
        T('ball-tube', '大捡球器', 'ball'),
        T('ball-cart', '快步捡球', 'cart'),
        { id: 'ball-machine-2', kind: 'auto', name: '自动续球', icon: 'ball' },
      ],
      'courts.sand': [
        T('blower', '大口吹叶机', 'broom'),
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
    len: 120,
    pay: 320,
    dims: [
      { id: 'lines', icon: 'broom', w: 1 },
      { id: 'sand', icon: 'broom', w: 1 },
      { id: 'stands', icon: 'cup', w: 1 },
    ],
    chores: ['stadium.line', 'stadium.sand', 'stadium.cups'],
    rewards: {
      'stadium.line': [
        T('line-cart', '宽嘴划线车', 'broom'),
        T('laser-guide', '快推划线车', 'broom'),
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
    len: 90,
    pay: 140,
    dims: [
      { id: 'water', icon: 'water', w: 2 },
      { id: 'seats', icon: 'bench', w: 1 },
      { id: 'birds', icon: 'bird', w: 1, fromTier: 2 },
    ],
    chores: ['plaza.leaf', 'plaza.flower'],
    rewards: {
      'plaza.leaf': [
        T('long-net', '长柄捞网', 'net'),
        T('leaf-vac', '快手扫叶', 'broom'),
        { id: 'fountain-filter', kind: 'auto', name: '喷泉过滤器', icon: 'water' },
      ],
    },
    trainAt: { chore: 'plaza.leaf', tier: 3 },
    wage: 80,
  },
};

/** 场地岗位（演出按这个顺序） */
export const GROUND_POSTS = ['clay', 'courts', 'stadium', 'plaza'] as const;
export type GroundPost = (typeof GROUND_POSTS)[number];
/** 现在开放的（第 2 版：只有红土；另外三个高峰不触发、不能开班，等做到能玩再开） */
export const OPEN_GROUND_POSTS: readonly GroundPost[] = ['clay'];

/** 一班里每隔几游戏分钟采一次样 */
export const SAMPLE_MIN = 5;

/** 每项到多少算"干完了"（都到了就提前收班） */
export const READY: Record<GroundPost, Record<string, number>> = {
  clay: { smooth: 0.85, lines: 0.85, damp: 0.8, puddle: 0.7, wait: 0 },
  courts: { sand: 0.85, dry: 0.85, balls: 0.8 },
  stadium: { lines: 0.85, sand: 0.85, stands: 0.85 },
  plaza: { water: 0.85, seats: 0.6, birds: 0 },
};

/**
 * 员工顶的那一班按这个分数记账（只拖不扫线不浇水；总监做得好是 0.85 以上）。
 * 第 4 版 0.35 → 0.45（每班 159 → 174）：合并前台 / 餐车第 3 轮后餐车改了工钱，"熟了就该教人"那个取舍没了；
 * 改在红土这边，把"教了人、总监去顶熟的岗"抬回到比自己干红土多一点（见 jobs-grounds.test.ts 的对照）
 */
export const STAFF_SCORE = 0.45;

/** 红土的"会员等了多久"：高峰开始（会员到门口）后 WAIT_OK 游戏分钟内场子好了 = 1，再往后 WAIT_SPAN 分钟线性掉到 0 */
export const WAIT_OK = 60;
export const WAIT_SPAN = 90;

/** minute 落在第几个高峰里（不在 = -1） */
export function rushIndex(def: PostDef, minute: number): number {
  return def.rush.findIndex(([a, b]) => minute >= a && minute < b);
}

/** 会员在门外等了 waited 游戏分钟（从高峰开始算）：60 分钟内 = 1，之后 90 分钟掉到 0 */
export function waitOf(waited: number): number {
  return Math.max(0, Math.min(1, 1 - (waited - WAIT_OK) / WAIT_SPAN));
}

/** 这一班还剩几次采样（提前干完时按"干完的样子"补这几次） */
export function samplesLeft(elapsed: number, len: number): number {
  return Math.max(0, Math.floor((len - elapsed) / SAMPLE_MIN));
}

/**
 * 收班时补几次样：干完了（early）把剩下的时段按干完的样子补上 —— 算两倍（那段时间会员在好场子上打球）；到点收班 = 0。
 * 收班那一刻那份交给 endShift(g, last)。第 0 档认真做 ≈ 90 秒干完是 ★★，熟练以后 60 秒以内是 ★★★。
 */
export function finishFill(elapsed: number, len: number, early: boolean): number {
  return early ? 2 * samplesLeft(elapsed, len) : 0;
}

interface RunLike {
  at: number;
}
/** 人物卡开着的时候这一班的钟停走：开始的时刻往后挪 minutes（纯命令，演出层每步调） */
export function pauseShift(g: Game, minutes: number): void {
  const r = g.st<{ run: RunLike | null }>('s1')?.run;
  if (r && minutes > 0) r.at += minutes;
}

/** 都到 READY 了没有（只看已经算分的项：tier 没到的不看） */
export function isReady(post: GroundPost, dims: Record<string, number>, tier: number): boolean {
  const def = POSTS_GROUNDS[post];
  if (!def) return false;
  return def.dims.every((d) => (d.fromTier ?? 0) > tier || (dims[d.id] ?? 0) >= (READY[post][d.id] ?? 0.85));
}

/**
 * 高峰过去了这个岗位一班也没人顶（没员工、总监也没来）：日志一行（准则 3：选择留下痕迹；准则 5：没人在岗是零，不倒扣）。
 */
export function missedRush(g: Game, post: GroundPost): void {
  g.log({ f: 's1', key: `miss.${post}`, text: MISS_TEXT[post] });
  g.emit({ f: 's1', type: 'rush-missed', data: { post } });
}

const MISS_TEXT: Record<GroundPost, string> = {
  clay: '早场的红土没人拖，约了场的会员在门口等了一阵走了',
  courts: '青训课的球没人捡，教练只好提前下课',
  stadium: '表演赛前场子没人收拾，开场推迟了',
  plaza: '广场没人打扫，长椅上的人皱着眉走了',
};
