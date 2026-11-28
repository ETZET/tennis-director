// S3 钥匙是"你已经是谁"（证书和许可 / 认识谁 / 去过哪 / 做过什么），不设总等级。子代理 KEYS 负责。
// 说明（玩家视角、取舍、钥匙清单）：docs/lab/2026-11-26-stier/keys.md。
//
// 契约（别的玩法会用）：
//   查询 's3.has' (key: string) => boolean        例如 's3.has'('referee')（S4 赛事日要裁判证）
//   查询 's3.keys' () => string[]                  拿到的钥匙
//   事件 s3/key { key, why }                       拿到一把钥匙
//   事件 s3/away { from, to, lines }               总监离开俱乐部一段（去镇上）回来：错过了哪些高峰
//   命令 grant(g, key, why)                        演出层在条件满足时调；也可以别的玩法直接给（返回 false = 已经有了）
// 每种钥匙自己的命令（演出层调）：
//   证书   apply(g, key, 'wait' | 'later')、pickup(g)   市政厅办证：当场等（钟往前拨），或者递交、明天再来取
//   认识谁 meet(g, key)、fetch(g, item)、buyBalls(g)     见一面 → 他托你一件小事 → 办好了下次带去
//          dawnWithDale(g, favor)                       戴尔：好感够了，清晨陪他在中心球场台阶上坐一会儿
//   去过哪 been(g, key)                                  黄昏在公园看那个孩子打球
//   做过什么 checkDid(g)                                 收到 core/chore 自己查（S2 熟练）
//   不在俱乐部 awayCost(g, from, to)、settleAway(g, from, to)   错过的高峰班（只记哪几个没人顶；不扣、不给玩家估钱）
//   开出来的东西 placeAd(g)、holdMemberDay(g)
// 锁着的东西在画面上：盖着篷布、拉着警戒带（演出 clubwalk/game/keys*.ts）。
import type { FeatureDef, Game } from './core';
import { POST_DEFS, POST_NAME } from './s1-shift';
import { type ChoreKind, CLOSE_MIN, OPEN_MIN, POSTS, type PostId } from './types';

export type KeyKind = 'cert' | 'who' | 'been' | 'did';
export type KeyId = 'grounds' | 'memberday' | 'liquor' | 'referee' | 'editor' | 'coach' | 'dale' | 'kid';
/** 认识谁：人家托你办的事 */
export type ItemId = 'photo' | 'balls';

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
  /** 怎么拿（≤ 14 字）；认识谁 / 去过哪只给一句线索，不写门槛和时间窗 */
  how: string;
  /** 开了以后打开了什么（≤ 14 字，人话，不写数：回报让玩家自己发现，review-2 第 0 条） */
  gain: string;
  /** 要去镇上（俱乐部单独的页面里拿不到） */
  town: boolean;
  /** 证书：办证费 */
  fee?: number;
  /** 证书：当场办要等几个游戏小时（总监那段时间不在俱乐部） */
  hours?: number;
  /** 认识谁（镇上的人）：他托你的事 */
  task?: { item: ItemId; ask: string; who: string };
  /** 认识谁（俱乐部的人）：cast id + 好感门槛（0..10） */
  favor?: { who: string; at: number };
  /** 去过哪 / 陪人的时间窗（当天的分钟） */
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
/** 一桶新球（体育用品店） */
export const BALLS_FEE = 60;

export const KEYS: readonly KeyDef[] = [
  // ── 做过什么 ──
  {
    id: 'grounds',
    gain: '器材间里有台发球机',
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
    gain: '草坪上能办会员日',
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
    gain: '老记分牌重新亮灯',
    kind: 'who',
    name: '戴尔信你',
    icon: 's3-board',
    lock: '1994 年的老记分牌',
    how: '戴尔得信得过你',
    town: false,
    favor: { who: 'dale', at: 8 },
    window: [6 * 60, 8 * 60],
  },
  {
    id: 'editor',
    gain: '广场边的牌子能登广告',
    kind: 'who',
    name: '认识总编',
    icon: 's3-news',
    lock: '广场边的广告牌',
    how: '去报社见见总编',
    town: true,
    task: { item: 'photo', who: '总编', ask: '拍张黄昏的喷泉给我，要有夕阳' },
  },
  {
    id: 'coach',
    gain: '孩子们来青训角练球',
    kind: 'who',
    name: '认识校队教练',
    icon: 's3-junior',
    lock: '青训角',
    how: '去学校见见教练',
    town: true,
    task: { item: 'balls', who: '教练', ask: '带桶新球来，孩子们没球了' },
  },
  // ── 去过哪 ──
  {
    id: 'kid',
    gain: '那孩子来俱乐部打墙',
    kind: 'been',
    name: '看过对墙的孩子',
    icon: 's3-wall',
    lock: '对墙',
    how: '公园里有个孩子',
    town: true,
    window: [17 * 60, 20 * 60],
  },
  // ── 证书 ──
  {
    id: 'liquor',
    gain: '日落吧晚上能开',
    kind: 'cert',
    name: '酒牌',
    icon: 's3-bar',
    lock: '日落吧',
    how: '市政厅办 · 1200',
    town: true,
    fee: 1200,
    hours: 3,
  },
  {
    id: 'referee',
    gain: '能办正式比赛',
    kind: 'cert',
    name: '裁判证',
    icon: 's3-whistle',
    lock: '赛事台',
    how: '市政厅考 · 600',
    town: true,
    fee: 600,
    hours: 4,
  },
];

export const KEY_OF: Record<string, KeyDef> = Object.fromEntries(KEYS.map((k) => [k.id, k]));
export const KIND_ORDER: readonly KeyKind[] = ['cert', 'who', 'been', 'did'];

/** 钥匙开出来的东西每天的进账（收盘结一次） */
export const INCOME = {
  grounds: 90,
  liquor: 200,
  coach: 120,
  ad: 90,
  /** 会员日：来的人的基数；登着广告再加；按天气打折（presenter 开会员日时把天气折成 k 传进来） */
  memberDay: 260,
  memberDayAd: 160,
} as const;
/** 会员日要总监在帐篷主持多少游戏分钟（错过一个高峰） */
export const MEMBER_DAY_HOST = 60;
/** 天气 → 会员日来人的折扣 */
export const MEMBER_DAY_WEATHER: Record<string, number> = { clear: 1, cloudy: 1, overcast: 0.8, dust: 0.5, rain: 0.35 };
/** 拍照的时间窗：黄昏的喷泉 */
export const PHOTO_WIN: readonly [number, number] = [17 * 60, 19 * 60 + 30];
/** 发球机能推去的场 */
export type MachineCourt = 'member' | 'practice';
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
  /** 认识谁（镇上的人）：哪天托你办事 */
  asked: Partial<Record<KeyId, number>>;
  /** 托办的东西拿到了 */
  items: Partial<Record<ItemId, boolean>>;
  /** 递交了、改天来取的证：第几天能取 */
  pending: Partial<Record<KeyId, number>>;
  /** 广告登到第几天（含） */
  adUntil: number;
  /** 上一次办会员日是第几天（0 = 没办过） */
  memberDay: number;
  /** 认识谁：哪天把东西交给他（第二天再去一趟才算认识） */
  handed?: Partial<Record<KeyId, number>>;
  /** 登过几回广告（回报递减） */
  adCount?: number;
  /** 会员日：主持了多少分钟、天气折扣 */
  mdHosted?: number;
  mdK?: number;
  /** 发球机今天推到了哪片场 */
  machine?: { day: number; court: MachineCourt } | null;
}

const st = (g: Game) => g.st<S3State>('s3');
/** 老存档（第 1 版的形状）补字段 */
function norm(s: S3State): S3State {
  s.asked ??= {};
  s.items ??= {};
  s.pending ??= {};
  s.handed ??= {};
  s.adCount ??= 0;
  s.mdHosted ??= 0;
  s.mdK ??= 1;
  s.machine ??= null;
  return s;
}

export function has(g: Game, key: string): boolean {
  return !!st(g).got[key as KeyId];
}

/** 拿到一把钥匙；已经有了 = false */
export function grant(g: Game, key: string, why: string): boolean {
  const def = KEY_OF[key];
  const s = st(g);
  if (!def || s.got[def.id]) return false;
  s.got[def.id] = { day: g.s.clock.day, minute: Math.round(g.s.clock.minute), why };
  delete norm(s).pending[def.id];
  if (def.id === 'referee') g.repDelta(2);
  g.log({ f: 's3', key: `key.${def.id}`, text: `${why}，拿到钥匙「${def.name}」：${def.lock}开了` });
  g.emit({ f: 's3', type: 'key', data: { key: def.id, why } });
  return true;
}

const inWin = (m: number, w: readonly [number, number]) => m >= w[0] && m < w[1];

// ── 不在俱乐部的代价 ──────────────────────────────────────────────────────────

export interface AwayLine {
  post: PostId;
  /** 错过了多少分钟的高峰 */
  minutes: number;
  /** 这段高峰要是有人顶，大约能挣多少（没挣到的） */
  loss: number;
}

/** 一段时间（当天分钟）里哪些岗位的高峰没人顶：没教出员工、重叠 ≥ 20 分钟。纯估计（代价卡用） */
export function awayCost(g: Game, from: number, to: number): AwayLine[] {
  const a = Math.max(from, OPEN_MIN);
  const b = Math.min(to, CLOSE_MIN);
  if (b <= a) return [];
  const staffed = g.query<(p: PostId) => boolean>('s2.staffed', () => false);
  const out: AwayLine[] = [];
  for (const post of POSTS) {
    const def = POST_DEFS[post];
    if (!def || staffed(post)) continue;
    let minutes = 0;
    for (const [r0, r1] of def.rush) minutes += Math.max(0, Math.min(b, r1) - Math.max(a, r0));
    if (minutes < 20) continue;
    out.push({ post, minutes, loss: Math.round((def.pay * Math.min(minutes, def.len)) / def.len / 10) * 10 });
  }
  return out.sort((x, y) => y.loss - x.loss);
}

/**
 * 回到俱乐部：错过的高峰。不额外罚（准则 5：没人就是零、不倒扣）—— 那几个高峰今天就是 0，
 * 收盘卡上留一行 0 注明"总监在镇上"，日志里写哪个高峰没人顶（不估钱：review-2 S3 节，钱由 S1 的结果说话）；发 s3/away（演出画"你不在的时候"卡）。
 */
export function settleAway(g: Game, from: number, to: number): { lines: AwayLine[] } {
  const lines = awayCost(g, from, to);
  for (const l of lines) {
    g.earn('s3', `away.${l.post}`, `${POST_NAME[l.post]}高峰 · 总监在镇上`, 0);
    g.log({ f: 's3', key: `away.${l.post}`, text: `总监在镇上，${POST_NAME[l.post]}高峰没人顶` });
  }
  g.emit({ f: 's3', type: 'away', data: { from, to, lines } });
  return { lines };
}

// ── 证书 ──────────────────────────────────────────────────────────────────────

export type ApplyResult =
  | { ok: true; mode: 'wait' | 'later'; hours: number; fee: number; ready?: number }
  | { ok: false; reason: 'have' | 'closed' | 'cash' | 'kind' | 'late' | 'pending' };

/** 当场等能不能等完（结束时间不能过 17:00） */
export function canWait(g: Game, key: string): boolean {
  const def = KEY_OF[key];
  return !!def?.hours && g.s.clock.minute + def.hours * 60 <= HALL_OPEN[1];
}

/**
 * 市政厅办证（开门时间里、钱够）：
 *   'wait'  当场等：扣钱、拿证；花掉的 hours 由演出把日钟往前拨（这几小时总监不在俱乐部）；办不完 17:00 前的不收
 *   'later' 递交：扣钱，明天 9 点以后再来一趟取（第二趟路）
 */
export function apply(g: Game, key: string, mode: 'wait' | 'later' = 'wait'): ApplyResult {
  const def = KEY_OF[key];
  const s = norm(st(g));
  if (def?.kind !== 'cert') return { ok: false, reason: 'kind' };
  if (has(g, key)) return { ok: false, reason: 'have' };
  if (s.pending[def.id]) return { ok: false, reason: 'pending' };
  if (!inWin(g.s.clock.minute, HALL_OPEN)) return { ok: false, reason: 'closed' };
  if (mode === 'wait' && !canWait(g, key)) return { ok: false, reason: 'late' };
  const fee = def.fee ?? 0;
  if (g.s.cash < fee) return { ok: false, reason: 'cash' };
  g.earn('s3', `fee.${def.id}`, `办证 · ${def.name}`, -fee);
  const hours = def.hours ?? 0;
  if (mode === 'wait') {
    grant(g, def.id, `在市政厅等了 ${hours} 小时、花 ${fee} 块办下${def.name}`);
    return { ok: true, mode, hours, fee };
  }
  const ready = g.s.clock.day + 1;
  s.pending[def.id] = ready;
  g.log({
    f: 's3',
    key: `submit.${def.id}`,
    text: `在市政厅递交了${def.name}的申请（${fee}），第 ${ready} 天再来取`,
    cash: -fee,
  });
  return { ok: true, mode, hours: 0, fee, ready };
}

/** 递交过、今天能取的证 */
export function readyToPick(g: Game): KeyId[] {
  const s = norm(st(g));
  return (Object.keys(s.pending) as KeyId[]).filter((k) => (s.pending[k] ?? Infinity) <= g.s.clock.day);
}

/** 取证（开门时间里）：返回取到的 */
export function pickup(g: Game): KeyId[] {
  if (!inWin(g.s.clock.minute, HALL_OPEN)) return [];
  const out: KeyId[] = [];
  for (const k of readyToPick(g)) if (grant(g, k, `第二趟去市政厅，取回${KEY_OF[k].name}`)) out.push(k);
  return out;
}

export function pendingOf(g: Game): Partial<Record<KeyId, number>> {
  return norm(st(g)).pending;
}

// ── 认识谁 ────────────────────────────────────────────────────────────────────

export type MeetResult =
  | { stage: 'asked'; item: ItemId; ask: string }
  | { stage: 'waiting'; item: ItemId; ask: string }
  | { stage: 'handed'; who: string }
  | { stage: 'tomorrow'; who: string }
  | { stage: 'got' }
  | { stage: 'none' };

/** 去见镇上的人：第一回他托你一件事；事办好了（fetch）再来 = 认识了 */
export function meet(g: Game, key: string): MeetResult {
  const def = KEY_OF[key];
  const s = norm(st(g));
  if (!def?.task || has(g, key)) return { stage: 'none' };
  const { item, ask, who } = def.task;
  if (s.asked[def.id] == null) {
    s.asked[def.id] = g.s.clock.day;
    g.log({ f: 's3', key: `ask.${def.id}`, text: `见了${who}，${who}说：${ask}` });
    return { stage: 'asked', item, ask };
  }
  const handed = s.handed?.[def.id];
  if (handed != null) {
    if (handed >= g.s.clock.day) return { stage: 'tomorrow', who };
    grant(g, def.id, `隔天又去见了${who}一回，算是认识了`);
    return { stage: 'got' };
  }
  if (!s.items[item]) return { stage: 'waiting', item, ask };
  delete s.items[item];
  (s.handed ??= {})[def.id] = g.s.clock.day;
  g.log({
    f: 's3',
    key: `hand.${def.id}`,
    text: `把${item === 'photo' ? '照片' : '新球'}交给了${who}，${who}说${item === 'photo' ? '明天见报' : '明天来看孩子们练'}`,
  });
  return { stage: 'handed', who };
}

/** 托的事在不在办（演出层决定显不显示"拍照""买球"） */
export function wanted(g: Game, item: ItemId): boolean {
  const s = norm(st(g));
  return KEYS.some((d) => d.task?.item === item && s.asked[d.id] != null && !has(g, d.id)) && !s.items[item];
}

export function holding(g: Game, item: ItemId): boolean {
  return !!norm(st(g)).items[item];
}

/** 现在能拍到总编要的那张（黄昏的喷泉） */
export function photoNow(g: Game): boolean {
  return inWin(g.s.clock.minute, PHOTO_WIN);
}

/** 托的事办好了（拍到照片：只有黄昏能拍） */
export function fetch(g: Game, item: ItemId): boolean {
  if (!wanted(g, item)) return false;
  if (item === 'photo' && !photoNow(g)) return false;
  norm(st(g)).items[item] = true;
  g.log({
    f: 's3',
    key: `item.${item}`,
    text: item === 'photo' ? '黄昏在喷泉边拍了张照片，夕阳正落在棕榈后面' : '买了一桶新球',
  });
  return true;
}

/** 体育用品店买一桶新球（教练托的） */
export function buyBalls(g: Game): { ok: boolean; reason?: 'not-wanted' | 'cash' } {
  if (!wanted(g, 'balls')) return { ok: false, reason: 'not-wanted' };
  if (g.s.cash < BALLS_FEE) return { ok: false, reason: 'cash' };
  g.earn('s3', 'balls', '一桶新球（给校队教练）', -BALLS_FEE);
  fetch(g, 'balls');
  return { ok: true };
}

/** 戴尔：好感够了，清晨在中心球场台阶上陪他坐一会儿 */
export function dawnWithDale(g: Game, favor: number): { ok: boolean; reason?: 'favor' | 'time' | 'have' } {
  const def = KEY_OF.dale;
  if (has(g, 'dale')) return { ok: false, reason: 'have' };
  if (favor < (def.favor?.at ?? 8)) return { ok: false, reason: 'favor' };
  if (!def.window || !inWin(g.s.clock.minute, def.window)) return { ok: false, reason: 'time' };
  grant(g, 'dale', '天刚亮，陪戴尔在中心球场的台阶上坐了一会儿，他讲完了 1994 年那场比赛');
  return { ok: true };
}

// ── 去过哪 ────────────────────────────────────────────────────────────────────

/** 在时间窗里到了那个地方（演出层判断"到了"、天气）；窗外 = false */
export function been(g: Game, key: string): boolean {
  const def = KEY_OF[key];
  if (!def?.window || !inWin(g.s.clock.minute, def.window)) return false;
  return grant(g, def.id, '黄昏在公园看了他对墙打球，他答应来俱乐部');
}

// ── 做过什么 ──────────────────────────────────────────────────────────────────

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
  const s = norm(st(g));
  if (!def) return { done: 0, of: 1 };
  const of = def.did?.length ?? (def.task ? 4 : def.favor ? def.favor.at + 1 : def.kind === 'cert' ? 2 : 1);
  if (has(g, key)) return { done: of, of };
  if (def.did) return { done: def.did.filter((grp) => groupDone(g, grp)).length, of };
  if (def.task) {
    if (s.handed?.[def.id] != null) return { done: 3, of };
    return { done: (s.asked[def.id] != null ? 1 : 0) + (s.items[def.task.item] ? 1 : 0), of };
  }
  if (def.favor) return { done: Math.min(def.favor.at, Math.floor(favor ?? 0)), of };
  if (def.kind === 'cert') return { done: s.pending[def.id] ? 1 : 0, of };
  return { done: 0, of };
}

// ── 开出来的东西 ──────────────────────────────────────────────────────────────

/** 登广告（认识总编以后，在车道边的广告牌）：一笔钱，登 7 天，每天收盘多一点散客 */
export function placeAd(g: Game): { ok: boolean; reason?: 'key' | 'running' | 'cash' } {
  const s = st(g);
  const day = g.s.clock.day;
  if (!has(g, 'editor')) return { ok: false, reason: 'key' };
  if (s.adUntil >= day) return { ok: false, reason: 'running' };
  if (g.s.cash < AD_FEE) return { ok: false, reason: 'cash' };
  s.adUntil = day + AD_DAYS - 1;
  s.adCount = (s.adCount ?? 0) + 1;
  g.earn('s3', 'ad.fee', '登广告（报社）', -AD_FEE);
  g.log({
    f: 's3',
    key: 'ad',
    text: `在《沙漠太阳报》登了 ${AD_DAYS} 天广告（${AD_FEE}），广场边的牌子也换上了`,
    cash: -AD_FEE,
  });
  return { ok: true };
}

export function adRunning(g: Game): boolean {
  return st(g).adUntil >= g.s.clock.day;
}

/** 第 n 回登广告每天多来的散客（看的人越来越不新鲜：每回少 25%，最少 30%） */
export function adIncome(n: number): number {
  return Math.round((INCOME.ad * Math.max(0.3, 1 - 0.25 * (n - 1))) / 5) * 5;
}

/** 下一回登广告每天能多来多少 */
export function adNext(g: Game): number {
  return adIncome((norm(st(g)).adCount ?? 0) + 1);
}

/**
 * 办会员日（会员日钥匙；一周一次；上午开）：先花一笔（蛋糕、奖品），收盘时会员带朋友来的进账 + 声望。
 * 代价：会员日占着会员和晚上的人手 —— 那晚日落吧不开（有酒牌的话少一晚的进账）。
 */
export function holdMemberDay(g: Game, weatherK = 1): { ok: boolean; reason?: 'key' | 'soon' | 'late' | 'cash' } {
  const s = norm(st(g));
  const day = g.s.clock.day;
  if (!has(g, 'memberday')) return { ok: false, reason: 'key' };
  if (s.memberDay === day || (s.memberDay > 0 && day - s.memberDay < MEMBER_DAY_GAP))
    return { ok: false, reason: 'soon' };
  if (g.s.clock.minute >= MEMBER_DAY_BEFORE) return { ok: false, reason: 'late' };
  if (g.s.cash < MEMBER_DAY_FEE) return { ok: false, reason: 'cash' };
  s.memberDay = day;
  s.mdHosted = 0;
  s.mdK = weatherK;
  g.earn('s3', 'memberday.cost', '会员日 · 蛋糕和奖品', -MEMBER_DAY_FEE);
  g.log({
    f: 's3',
    key: 'memberday',
    text: `今天办会员日（${MEMBER_DAY_FEE}），帐篷支起来了${has(g, 'liquor') ? '；今晚日落吧不开' : ''}`,
    cash: -MEMBER_DAY_FEE,
  });
  return { ok: true };
}

export function memberDayToday(g: Game): boolean {
  return st(g).memberDay === g.s.clock.day;
}

/** 总监在帐篷主持（演出每步喂分钟）：返回主持满了没有 */
export function hostMemberDay(g: Game, minutes: number): boolean {
  const s = norm(st(g));
  if (!memberDayToday(g)) return false;
  const before = s.mdHosted ?? 0;
  s.mdHosted = Math.min(MEMBER_DAY_HOST, before + minutes);
  if (before < MEMBER_DAY_HOST && s.mdHosted >= MEMBER_DAY_HOST)
    g.log({ f: 's3', key: 'memberday.hosted', text: '总监在帐篷主持了一个钟头：抽奖、切蛋糕、给新会员签名' });
  return s.mdHosted >= MEMBER_DAY_HOST;
}

export function memberDayHosted(g: Game): number {
  return norm(st(g)).mdHosted ?? 0;
}

/** 会员日收盘的进账：基数 +（登着广告）× 天气；没主持满只来三成 */
export function memberDayIncome(g: Game): number {
  const s = norm(st(g));
  const base = INCOME.memberDay + (adRunning(g) ? INCOME.memberDayAd : 0);
  const hosted = (s.mdHosted ?? 0) >= MEMBER_DAY_HOST ? 1 : 0.3;
  return Math.round((base * (s.mdK ?? 1) * hosted) / 10) * 10;
}

/** 发球机推到一片场（场地主管；一天一次，第二天早上回器材间） */
export function deployMachine(g: Game, court: MachineCourt): boolean {
  const s = norm(st(g));
  if (!has(g, 'grounds') || s.machine?.day === g.s.clock.day) return false;
  s.machine = { day: g.s.clock.day, court };
  g.log({
    f: 's3',
    key: 'machine',
    text: `总监把发球机推到了${court === 'member' ? '会员场' : '练习场'}，会员排着队练`,
  });
  return true;
}

export function machineToday(g: Game): MachineCourt | null {
  const m = norm(st(g)).machine;
  return m && m.day === g.s.clock.day ? m.court : null;
}

/** 日落吧今晚开不开（有酒牌、不是会员日） */
export function barOpenToday(g: Game): boolean {
  return has(g, 'liquor') && !memberDayToday(g);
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
    return {
      got: {},
      asked: {},
      items: {},
      pending: {},
      adUntil: 0,
      memberDay: 0,
      handed: {},
      adCount: 0,
      mdHosted: 0,
      mdK: 1,
      machine: null,
    };
  },
  on(g, _s, ev) {
    if (ev.f === 'core' && ev.type === 'chore') checkDid(g);
  },
  close(g, s) {
    const day = g.s.clock.day;
    norm(s);
    if (s.got.grounds && s.machine?.day === day) g.earn('s3', 'grounds', '发球机 · 会员租着练', INCOME.grounds);
    if (s.got.liquor) {
      if (s.memberDay === day) g.log({ f: 's3', key: 'liquor.closed', text: '会员日占着草坪和人手，日落吧今晚没开' });
      else g.earn('s3', 'liquor', '日落吧', INCOME.liquor);
    }
    if (s.got.coach && isWeekday(day)) g.earn('s3', 'coach', '青训角 · 课费', INCOME.coach);
    if (s.adUntil >= day) g.earn('s3', 'ad', '广告带来的散客', adIncome(s.adCount ?? 1));
    if (s.memberDay === day) {
      g.earn('s3', 'memberday', '会员日 · 带朋友来', memberDayIncome(g));
      const hosted = (s.mdHosted ?? 0) >= MEMBER_DAY_HOST;
      if (hosted) g.repDelta(2);
      // 日志点破"因为……"（不写数）：玩家下回自己会看天、会守着帐篷
      if ((s.mdK ?? 1) < 1)
        g.log({ f: 's3', key: 'memberday.weather', text: '天不好，会员日来的人不多，帐篷底下空了一半' });
      if (!hosted) g.log({ f: 's3', key: 'memberday.unhosted', text: '总监没在帐篷主持，会员们转了一圈就走了' });
    }
    if (s.got.dale) g.repDelta(1);
    if (s.got.kid) g.repDelta(1);
  },
};
