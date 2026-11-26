// S3 钥匙是"你已经是谁"（证书和许可 / 认识谁 / 去过哪 / 做过什么），不设总等级。子代理 KEYS 负责。
// 说明（玩家视角、取舍、钥匙清单）：docs/lab/2026-11-26-stier/keys.md。
//
// 契约（别的玩法会用）：
//   查询 's3.has' (key: string) => boolean        例如 's3.has'('referee')（S4 赛事日要裁判证）
//   查询 's3.keys' () => string[]                  拿到的钥匙
//   事件 s3/key { key, why }                       拿到一把钥匙
//   命令 grant(g, key, why)                        演出层在条件满足时调；也可以别的玩法直接给（返回 false = 已经有了）
// 这里还有每种钥匙自己的命令（演出层调）：apply（市政厅办证）、meet（去见一个人）、favorSeen（俱乐部里的人好感够了）、
// been（在时间窗里到了某处）、checkDid（S2 熟练够了，收到 core/chore 自己查）；钥匙开出来的东西：placeAd（登广告）、holdMemberDay（办会员日）。
// 锁着的东西在画面上：暗、空、拉着警戒带（演出 clubwalk/game/keys*.ts）。
import type { FeatureDef, Game } from './core';
import type { ChoreKind } from './types';

export type KeyKind = 'cert' | 'who' | 'been' | 'did';
export type KeyId = 'grounds' | 'memberday' | 'liquor' | 'referee' | 'editor' | 'coach' | 'dale' | 'kid';

export interface DidGroup {
  /** 岗位（图标、进度里显示） */
  post: 'clay' | 'courts' | 'pickle' | 'desk' | 'valet';
  chores: readonly ChoreKind[];
}

export interface KeyDef {
  id: KeyId;
  kind: KeyKind;
  /** 钥匙的名字（短） */
  name: string;
  /** 图标（keys-icons.ts 登记） */
  icon: string;
  /** 锁着什么（短） */
  lock: string;
  /** 怎么拿（≤ 14 字） */
  how: string;
  /** 开了以后换来什么（≤ 10 字） */
  gain: string;
  /** 要去镇上（俱乐部单独的页面里拿不到） */
  town: boolean;
  /** 证书：办证费 */
  fee?: number;
  /** 证书：办一次要花的游戏小时（总监那段时间不在俱乐部） */
  hours?: number;
  /** 认识谁（镇上的人）：要见几次（不同的天） */
  visits?: number;
  /** 认识谁（俱乐部的人）：cast id + 好感门槛（0..10） */
  favor?: { who: string; at: number };
  /** 去过哪：时间窗（当天的分钟） */
  window?: readonly [number, number];
  /** 做过什么：每组至少一种活熟练到第 1 档（S2 的 s2.tier） */
  did?: readonly DidGroup[];
}

const CLAY: DidGroup = { post: 'clay', chores: ['clay.drag', 'clay.line', 'clay.water'] };
const COURTS: DidGroup = {
  post: 'courts',
  chores: ['courts.sand', 'courts.squeegee', 'courts.balls', 'courts.machine'],
};
const PICKLE: DidGroup = { post: 'pickle', chores: ['pickle.net', 'pickle.balls', 'pickle.umbrella'] };
const DESK: DidGroup = { post: 'desk', chores: ['desk.checkin', 'desk.towel'] };
const VALET: DidGroup = { post: 'valet', chores: ['valet.key', 'valet.bag'] };

/** 市政厅的办公时间（分钟） */
export const HALL_OPEN: readonly [number, number] = [9 * 60, 17 * 60];

export const KEYS: readonly KeyDef[] = [
  // ── 做过什么 ──
  {
    id: 'grounds',
    gain: '发球机 +60/天',
    kind: 'did',
    name: '场地主管',
    icon: 's3-shed',
    lock: '器材间',
    how: '红土硬地匹克各熟一样',
    town: false,
    did: [CLAY, COURTS, PICKLE],
  },
  {
    id: 'memberday',
    gain: '每周一次 +400',
    kind: 'did',
    name: '会员日',
    icon: 's3-tent',
    lock: '会员日的帐篷',
    how: '前台和代客都干熟',
    town: false,
    did: [DESK, VALET],
  },
  // ── 认识谁 ──
  {
    id: 'dale',
    gain: '声望 +1/天',
    kind: 'who',
    name: '戴尔信你',
    icon: 's3-board',
    lock: '1994 年的老记分牌',
    how: '戴尔好感到 8',
    town: false,
    favor: { who: 'dale', at: 8 },
  },
  {
    id: 'editor',
    gain: '能登广告',
    kind: 'who',
    name: '认识总编',
    icon: 's3-news',
    lock: '大门外的广告牌',
    how: '去报社见总编两回',
    town: true,
    visits: 2,
  },
  {
    id: 'coach',
    gain: '工作日 +120',
    kind: 'who',
    name: '认识校队教练',
    icon: 's3-junior',
    lock: '青训角',
    how: '去学校见教练两回',
    town: true,
    visits: 2,
  },
  // ── 去过哪 ──
  {
    id: 'kid',
    gain: '声望 +1/天',
    kind: 'been',
    name: '看过对墙的孩子',
    icon: 's3-wall',
    lock: '对墙',
    how: '黄昏去公园看他打',
    town: true,
    window: [17 * 60, 20 * 60],
  },
  // ── 证书 ──
  {
    id: 'liquor',
    gain: '每晚 +150',
    kind: 'cert',
    name: '酒牌',
    icon: 's3-bar',
    lock: '草坪日落吧',
    how: '市政厅办 · 400',
    town: true,
    fee: 400,
    hours: 2,
  },
  {
    id: 'referee',
    gain: '能办正式比赛',
    kind: 'cert',
    name: '裁判证',
    icon: 's3-whistle',
    lock: '赛事台',
    how: '市政厅考 · 150',
    town: true,
    fee: 150,
    hours: 3,
  },
];

export const KEY_OF: Record<string, KeyDef> = Object.fromEntries(KEYS.map((k) => [k.id, k]));
export const KIND_ORDER: readonly KeyKind[] = ['cert', 'who', 'been', 'did'];

/** 钥匙开出来的东西每天的进账（收盘结一次） */
export const INCOME = {
  grounds: 60,
  liquor: 150,
  coach: 120,
  ad: 90,
  memberDay: 400,
} as const;
export const AD_FEE = 180;
export const AD_DAYS = 7;
export const MEMBER_DAY_FEE = 150;
/** 会员日：隔几天能再办 */
export const MEMBER_DAY_GAP = 7;
/** 会员日只能上午开（总监那天上午得在俱乐部） */
export const MEMBER_DAY_BEFORE = 12 * 60;

export interface S3State {
  /** 拿到的钥匙：哪天、几点、为什么 */
  got: Partial<Record<KeyId, { day: number; minute: number; why: string }>>;
  /** 认识谁（镇上的人）：见过面的那几天 */
  met: Partial<Record<KeyId, number[]>>;
  /** 广告登到第几天（含） */
  adUntil: number;
  /** 上一次办会员日是第几天（0 = 没办过） */
  memberDay: number;
}

const st = (g: Game) => g.st<S3State>('s3');

export function has(g: Game, key: string): boolean {
  return !!st(g).got[key as KeyId];
}

/** 拿到一把钥匙；已经有了 = false */
export function grant(g: Game, key: string, why: string): boolean {
  const def = KEY_OF[key];
  const s = st(g);
  if (!def || s.got[def.id]) return false;
  s.got[def.id] = { day: g.s.clock.day, minute: Math.round(g.s.clock.minute), why };
  if (def.id === 'referee') g.repDelta(2);
  g.log({ f: 's3', key: `key.${def.id}`, text: `${why}，拿到钥匙「${def.name}」：${def.lock}开了` });
  g.emit({ f: 's3', type: 'key', data: { key: def.id, why } });
  return true;
}

const inWin = (m: number, w: readonly [number, number]) => m >= w[0] && m < w[1];

export type ApplyResult =
  | { ok: true; hours: number; fee: number }
  | { ok: false; reason: 'have' | 'closed' | 'cash' | 'kind' };

/** 市政厅办证：开门时间里、钱够 → 扣钱、拿证。花掉的时间（hours）由演出把日钟往前拨（总监不在俱乐部） */
export function apply(g: Game, key: string): ApplyResult {
  const def = KEY_OF[key];
  if (def?.kind !== 'cert') return { ok: false, reason: 'kind' };
  if (has(g, key)) return { ok: false, reason: 'have' };
  if (!inWin(g.s.clock.minute, HALL_OPEN)) return { ok: false, reason: 'closed' };
  const fee = def.fee ?? 0;
  if (g.s.cash < fee) return { ok: false, reason: 'cash' };
  g.earn('s3', `fee.${def.id}`, `办证 · ${def.name}`, -fee);
  grant(g, def.id, `在市政厅花了 ${def.hours ?? 0} 小时、${fee} 块办下${def.name}`);
  return { ok: true, hours: def.hours ?? 0, fee };
}

/** 去见一个镇上的人（一天只算一次）。返回见了几回、要几回、这回拿没拿到钥匙 */
export function meet(g: Game, key: string): { n: number; need: number; again: boolean; got: boolean } {
  const def = KEY_OF[key];
  const s = st(g);
  if (!def?.visits) return { n: 0, need: 0, again: false, got: false };
  const days = (s.met[def.id] ??= []);
  const day = g.s.clock.day;
  const again = days.includes(day);
  if (again) return { n: days.length, need: def.visits, again, got: false };
  days.push(day);
  const n = days.length;
  let got = false;
  if (n >= def.visits) got = grant(g, def.id, `见了 ${n} 回，算是认识了`);
  else g.log({ f: 's3', key: `meet.${def.id}`, text: `去见了一回（${n}/${def.visits}），改天再来` });
  return { n, need: def.visits, again, got };
}

/** 俱乐部里的人好感够了（演出层读 cast.favor 喂进来） */
export function favorSeen(g: Game, key: string, favor: number): boolean {
  const def = KEY_OF[key];
  if (!def?.favor || favor < def.favor.at) return false;
  return grant(g, def.id, `${def.favor.who === 'dale' ? '戴尔' : def.favor.who}信得过你了`);
}

/** 在时间窗里到了那个地方（演出层判断"到了"）；窗外 = false */
export function been(g: Game, key: string): boolean {
  const def = KEY_OF[key];
  if (!def?.window || !inWin(g.s.clock.minute, def.window)) return false;
  return grant(g, def.id, '黄昏在公园看了他打球');
}

/** 一组活熟没熟（任一种到第 1 档） */
export function groupDone(g: Game, grp: DidGroup): boolean {
  const tier = g.query<(k: ChoreKind) => number>('s2.tier', () => 0);
  return grp.chores.some((k) => tier(k) >= 1);
}

/** 做过什么的钥匙：够了就给（收到 core/chore 时自己查） */
export function checkDid(g: Game): KeyId[] {
  const out: KeyId[] = [];
  for (const def of KEYS) {
    if (!def.did || has(g, def.id)) continue;
    if (def.did.every((grp) => groupDone(g, grp)) && grant(g, def.id, '这几样活都亲手干熟了')) out.push(def.id);
  }
  return out;
}

/** 界面用：这把钥匙进行到哪了（done / of） */
export function progress(g: Game, key: string, favor?: number): { done: number; of: number } {
  const def = KEY_OF[key];
  if (!def) return { done: 0, of: 1 };
  if (has(g, key)) {
    const of = def.did?.length ?? def.visits ?? def.favor?.at ?? 1;
    return { done: of, of };
  }
  if (def.did) return { done: def.did.filter((grp) => groupDone(g, grp)).length, of: def.did.length };
  if (def.visits) return { done: st(g).met[def.id]?.length ?? 0, of: def.visits };
  if (def.favor) return { done: Math.min(def.favor.at, Math.floor(favor ?? 0)), of: def.favor.at };
  return { done: 0, of: 1 };
}

/** 登广告（认识总编以后，在大门外的广告牌）：一笔钱，登 7 天，每天收盘多一点散客 */
export function placeAd(g: Game): { ok: boolean; reason?: 'key' | 'running' | 'cash' } {
  const s = st(g);
  const day = g.s.clock.day;
  if (!has(g, 'editor')) return { ok: false, reason: 'key' };
  if (s.adUntil >= day) return { ok: false, reason: 'running' };
  if (g.s.cash < AD_FEE) return { ok: false, reason: 'cash' };
  s.adUntil = day + AD_DAYS - 1;
  g.earn('s3', 'ad.fee', '登广告（报社）', -AD_FEE);
  g.log({
    f: 's3',
    key: 'ad',
    text: `在《沙漠太阳报》登了 ${AD_DAYS} 天广告（${AD_FEE}），大门外的牌子也换上了`,
    cash: -AD_FEE,
  });
  return { ok: true };
}

export function adRunning(g: Game): boolean {
  return st(g).adUntil >= g.s.clock.day;
}

/** 办会员日（会员日钥匙；一周一次；上午开）：先花一笔（蛋糕、奖品），收盘时会员带朋友来的进账 + 声望 */
export function holdMemberDay(g: Game): { ok: boolean; reason?: 'key' | 'soon' | 'late' | 'cash' } {
  const s = st(g);
  const day = g.s.clock.day;
  if (!has(g, 'memberday')) return { ok: false, reason: 'key' };
  if (s.memberDay === day || (s.memberDay > 0 && day - s.memberDay < MEMBER_DAY_GAP))
    return { ok: false, reason: 'soon' };
  if (g.s.clock.minute >= MEMBER_DAY_BEFORE) return { ok: false, reason: 'late' };
  if (g.s.cash < MEMBER_DAY_FEE) return { ok: false, reason: 'cash' };
  s.memberDay = day;
  g.earn('s3', 'memberday.cost', '会员日 · 蛋糕和奖品', -MEMBER_DAY_FEE);
  g.log({ f: 's3', key: 'memberday', text: `今天办会员日（${MEMBER_DAY_FEE}），帐篷支起来了`, cash: -MEMBER_DAY_FEE });
  return { ok: true };
}

export function memberDayToday(g: Game): boolean {
  return st(g).memberDay === g.s.clock.day;
}

/** 下一次能办会员日是第几天 */
export function memberDayNext(g: Game): number {
  const m = st(g).memberDay;
  return m > 0 ? m + MEMBER_DAY_GAP : g.s.clock.day;
}

/** 周末（第 1 天是周一）：青训只在工作日 */
export const isWeekday = (day: number) => (day - 1) % 7 < 5;

export const S3: FeatureDef<S3State> = {
  id: 's3',
  init(g) {
    g.provide('s3.has', (k: string) => has(g, k));
    g.provide('s3.keys', () => Object.keys(st(g).got));
    return { got: {}, met: {}, adUntil: 0, memberDay: 0 };
  },
  on(g, _s, ev) {
    if (ev.f === 'core' && ev.type === 'chore') checkDid(g);
  },
  close(g, s) {
    const day = g.s.clock.day;
    if (s.got.grounds) g.earn('s3', 'grounds', '器材间 · 发球机出租', INCOME.grounds);
    if (s.got.liquor) g.earn('s3', 'liquor', '日落吧', INCOME.liquor);
    if (s.got.coach && isWeekday(day)) g.earn('s3', 'coach', '青训角 · 课费', INCOME.coach);
    if (s.adUntil >= day) g.earn('s3', 'ad', '广告带来的散客', INCOME.ad);
    if (s.memberDay === day) {
      g.earn('s3', 'memberday', '会员日 · 带朋友来', INCOME.memberDay);
      g.repDelta(2);
    }
    if (s.got.dale) g.repDelta(1);
    if (s.got.kid) g.repDelta(1);
  },
};
