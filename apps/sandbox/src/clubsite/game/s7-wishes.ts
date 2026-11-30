// S7 好感靠陪他做他想做的事（去某处、看某样、吃某样、认识某人），黄圈不倒退、一天 1–3 件就累、3–7 件到满、最多带 3 个人；
// 叫人出来 = 他离岗，他的摊 / 岗位那段时间关门（准则 2、5）。子代理 WISHES 负责。演出在 clubwalk/game/wishes*.ts。
//
// 契约（S9 等会用）：
//   查询 's7.away'    (personId) => boolean   正被总监叫走（他的岗位 / 摊位这会儿没人）
//   查询 's7.party'   () => string[]          跟着总监的人（最多 3 个）
//   查询 's7.friends' () => string[]          好感满了的人（S8 听证会可以回收）
//   事件 s7/called { who, post, remote }      带走一个人（post = 他丢下的岗位，null = 不是在岗的人；remote = 远远叫来的）
//   事件 s7/wish-done { who, wish, favor, done, goal }
//   事件 s7/full { who }
//   事件 s7/back { who, why }                 他不跟了（累了、跟丢了、收盘、总监让他回去）
//
// 命令（演出层调）：hear 听他说想干什么、invite 带上他、advance / portion 做到一点、dismiss 让他回去、arrived 他回到岗位上了。
// 圈只涨不退：prog 存在状态里，中断了下次接着涨，第二天也接着；11 天没碰过的题换一个。
// 好感本身在演员表里（clubwalk/cast 的 nudge），这里只算"这一件值多少"（gainFor），演出拿去 nudge。
import { CAST } from '../cast';
import type { CastPerson } from '../cast/types';
import type { FeatureDef, Game } from './core';
import { fitOf, WISHES, type WishDef, wishById } from './s7-catalog';
import { CLOSE_MIN, OPEN_MIN } from './types';

export {
  actOf,
  markWish,
  reasonOf,
  taOf,
  WISHES,
  type WishDef,
  type WishKind,
  waitingWord,
  wishById,
  wishKey,
} from './s7-catalog';

/** 最多几个人跟着 */
export const PARTY_MAX = 3;
/** 多少天没碰过的题换一个 */
export const SWAP_DAYS = 11;
/** 叫走在岗的人：每关门 1 分钟扣多少声望（收盘时结），一个人一天最多扣多少 */
export const REP_PER_MIN = 0.03;
export const REP_CAP = 4;
/** 一个客人在关着的摊前放弃走开：再扣多少声望、他的好感掉多少 */
export const REP_PER_LOST = 0.2;
export const FAVOR_PER_LOST = -0.3;

export interface Friend {
  /** 现在想做的事（题库 id）；null = 还没说 / 满了 */
  wish: string | null;
  /** 黄圈 0..1：只涨不退 */
  prog: number;
  /** 这道题哪天出的、哪天最后涨过（11 天没涨换题） */
  since: number;
  touched: number;
  /** 一共做成了几件、几件到满（3–7） */
  done: number;
  goal: number;
  /** 今天做成了几件、今天几件就累（1–3）、按哪天算的 */
  today: number;
  cap: number;
  capDay: number;
  /** 当面见过（远远叫他要先见过） */
  met: boolean;
  full: boolean;
  /** 上一件（不连着出同一道题） */
  last: string | null;
  /** 好朋友主动来打招呼：哪天打过 */
  greet: number;
}

export interface AwayRec {
  /** 叫走那一刻（当天分钟） */
  at: number;
  day: number;
  /** 丢下的岗位（他的身份：塔可车、代客泊车……） */
  post: string;
  scene: string | null;
  /** 不跟了、正往回走（还没到岗，岗位照样空着） */
  leaving?: boolean;
}

export interface S7State {
  people: Record<string, Friend>;
  /** 跟着的人（按排队的顺序） */
  party: string[];
  /** 被叫走、岗位空着的人 */
  away: Record<string, AwayRec>;
  /** 今天各岗位空了多少分钟（营业时间里）、几个客人扑空走了，收盘结 */
  closed: Record<string, { post: string; min: number; lost: number }>;
  /** 今天谁在哪个关着的岗位前扑过空（一人一天一次） */
  snubbed: Record<string, number>;
  /** 昨天岗位关了的人：哪天要念叨一句（"昨天的客人都跑了"） */
  grumble: Record<string, number>;
  /** 上一次收盘关门的几行（结算卡按它把那一行画成声望） */
  lastClosed: { text: string; rep: number; lost: number; money: number }[];
  /** 陪成过的事（最近的在后，最多 8 条）：别的会员认出总监时说"你就是陪 X …的？" */
  helped?: { who: string; wish: string; day: number }[];
  /** 路上认出总监：哪天、今天几次、今天谁认过 */
  recog?: { day: number; n: number; who: string[] };
}

export interface WishView {
  wish: WishDef | null;
  prog: number;
  done: number;
  goal: number;
  today: number;
  cap: number;
  tired: boolean;
  full: boolean;
  met: boolean;
}

export interface WishDone {
  who: string;
  wish: WishDef;
  /** 这一件值多少好感（演出 nudge） */
  favor: number;
  done: number;
  goal: number;
  full: boolean;
  /** 今天累了（不再跟） */
  tired: boolean;
  /** 下一件（没累、没满） */
  next: WishDef | null;
}

const st = (g: Game) => {
  const s = g.st<S7State>('s7');
  // 老存档里 s7 是 {}（第 0 波的占位）：补齐
  s.people ??= {};
  s.party ??= [];
  s.away ??= {};
  s.closed ??= {};
  s.snubbed ??= {};
  s.grumble ??= {};
  s.lastClosed ??= [];
  s.helped ??= [];
  s.recog ??= { day: 0, n: 0, who: [] };
  return s;
};
const nameOf = (id: string) => CAST.get(id)?.nameZh ?? id;
const r1 = (x: number) => Math.round(x * 10) / 10;

/** 在岗的人：叫走他 = 他的岗位关门 */
export function isWorker(p: CastPerson): boolean {
  return p.role === 'staff' || p.role === 'vendor' || p.role === 'coach';
}

/** 岗位的叫法（"饮料车摊主" → "饮料车"） */
export function postName(p: CastPerson): string {
  return p.title.replace(/摊主$/, '').split(' · ')[0];
}

/** 能不能有"想做的事"：有名字的大人（今天的客人、孩子不算） */
export function eligible(p: CastPerson | undefined): p is CastPerson {
  return !!p && p.tier !== 'crowd' && p.role !== 'kid' && p.age >= 13;
}

function rngOf(g: Game, id: string) {
  return g.rng(`s7:${id}`);
}

export function friendOf(g: Game, p: CastPerson): Friend {
  const s = st(g);
  let f = s.people[p.id];
  if (!f) {
    const r = rngOf(g, p.id);
    f = {
      wish: null,
      prog: 0,
      since: 0,
      touched: 0,
      done: 0,
      goal: 3 + Math.floor(r() * 5),
      today: 0,
      cap: 1,
      capDay: 0,
      met: false,
      full: false,
      last: null,
      greet: 0,
    };
    s.people[p.id] = f;
  }
  return f;
}

/** 今天的限额（1–3 件）：换天第一次碰到他时掷 */
function rollDay(g: Game, p: CastPerson, f: Friend) {
  const day = g.s.clock.day;
  if (f.capDay === day) return;
  f.capDay = day;
  f.today = 0;
  f.cap = 1 + Math.floor(rngOf(g, p.id)() * 3);
}

/** 按特质 / 喜好加权挑一道题（不连着同一道） */
export function pickWish(g: Game, p: CastPerson, avoid: string | null): WishDef | null {
  const cands = WISHES.map((w) => ({ w, k: w.id === avoid ? 0 : fitOf(w, p) })).filter((c) => c.k > 0);
  if (!cands.length) return null;
  const tot = cands.reduce((a, c) => a + c.k, 0);
  let x = rngOf(g, p.id)() * tot;
  for (const c of cands) {
    x -= c.k;
    if (x <= 0) return c.w;
  }
  return cands[cands.length - 1].w;
}

function setWish(g: Game, p: CastPerson, f: Friend) {
  const w = pickWish(g, p, f.last ?? f.wish);
  f.wish = w?.id ?? null;
  f.prog = 0;
  f.since = g.s.clock.day;
  f.touched = g.s.clock.day;
}

function view(f: Friend): WishView {
  return {
    wish: wishById(f.wish) ?? null,
    prog: f.prog,
    done: f.done,
    goal: f.goal,
    today: f.today,
    cap: f.cap,
    tired: f.today >= f.cap,
    full: f.full,
    met: f.met,
  };
}

/** 当面见过他（总监走到他跟前） */
export function meetPerson(g: Game, p: CastPerson): void {
  if (!eligible(p)) return;
  const f = friendOf(g, p);
  f.met = true;
}

/** 点他：他说想干什么（还没题就出一道；11 天没碰过换一道） */
export function hear(g: Game, p: CastPerson): WishView {
  const f = friendOf(g, p);
  rollDay(g, p, f);
  if (!f.full) {
    const stale = f.wish && g.s.clock.day - f.touched >= SWAP_DAYS;
    if (!f.wish || stale) setWish(g, p, f);
  }
  return view(f);
}

export function peekWish(g: Game, id: string): WishView | null {
  const f = st(g).people[id];
  return f ? view(f) : null;
}

export type InviteWhy = '' | 'party' | 'tired' | 'full' | 'none' | 'unmet' | 'already' | 'night';

export function canInvite(g: Game, p: CastPerson, near: boolean): { ok: boolean; why: InviteWhy } {
  const s = st(g);
  if (!eligible(p)) return { ok: false, why: 'none' };
  const f = friendOf(g, p);
  rollDay(g, p, f);
  if (s.party.includes(p.id)) return { ok: false, why: 'already' };
  if (f.full) return { ok: false, why: 'full' };
  if (!f.wish) return { ok: false, why: 'none' };
  if (f.today >= f.cap) return { ok: false, why: 'tired' };
  const m = g.s.clock.minute;
  if (m < OPEN_MIN || m >= CLOSE_MIN) return { ok: false, why: 'night' };
  if (!near && !f.met) return { ok: false, why: 'unmet' };
  if (s.party.length >= PARTY_MAX) return { ok: false, why: 'party' };
  return { ok: true, why: '' };
}

/** 带上他（near = 当面；否则是远远叫来的）。在岗的人 → 岗位关门（s7.away） */
export function invite(g: Game, p: CastPerson, near: boolean, scene: string | null = null): boolean {
  if (!canInvite(g, p, near).ok) return false;
  const s = st(g);
  const f = friendOf(g, p);
  if (near) f.met = true;
  s.party.push(p.id);
  const post = isWorker(p) ? postName(p) : null;
  if (post) {
    // 刚让他回去、还在路上又叫回来：接着算原来那段关门
    const a0 = s.away[p.id];
    s.away[p.id] = a0 ? { ...a0, leaving: false } : { at: g.s.clock.minute, day: g.s.clock.day, post, scene };
  }
  const w = wishById(f.wish);
  g.log({
    f: 's7',
    key: post ? 'called' : 'invite',
    who: p.id,
    text: post
      ? `总监${near ? '' : '远远'}叫走了${p.nameZh}（${w?.text ?? ''}），${post}没人了`
      : `${p.nameZh}跟着总监去了（${w?.text ?? ''}）`,
  });
  g.emit({ f: 's7', type: 'called', data: { who: p.id, post, remote: !near } });
  return true;
}

/** 这一件值多少好感：剩下几件把好感平摊到 10；最后一件补满 */
export function gainFor(favorNow: number, done: number, goal: number): number {
  const left = Math.max(1, goal - done);
  const room = Math.max(0, 10 - favorNow);
  if (left <= 1) return r1(room);
  return r1(Math.min(room, Math.max(0.5, room / left)));
}

function complete(g: Game, id: string, f: Friend, favorNow: number): WishDone {
  const s = st(g);
  const wish = wishById(f.wish) as WishDef;
  const favor = gainFor(favorNow, f.done, f.goal);
  f.done += 1;
  f.today += 1;
  f.last = f.wish;
  f.wish = null;
  f.prog = 0;
  const hp = s.helped as NonNullable<S7State['helped']>;
  hp.push({ who: id, wish: wish.id, day: g.s.clock.day });
  if (hp.length > 8) hp.splice(0, hp.length - 8);
  const full = f.done >= f.goal;
  if (full) f.full = true;
  const tired = !full && f.today >= f.cap;
  g.log({
    f: 's7',
    key: 'wish-done',
    who: id,
    favor,
    text: `陪${nameOf(id)}做成了一件事：${wish.text.replace(/^想/, '')}（${f.done}/${f.goal}）`,
  });
  g.emit({ f: 's7', type: 'wish-done', data: { who: id, wish: wish.id, favor, done: f.done, goal: f.goal } });
  if (full) {
    g.log({ f: 's7', key: 'full', who: id, text: `${nameOf(id)}和总监成了好朋友` });
    g.emit({ f: 's7', type: 'full', data: { who: id } });
  }
  let next: WishDef | null = null;
  if (!full && !tired) {
    const p = CAST.get(id);
    if (p) {
      setWish(g, p, f);
      next = wishById(f.wish) ?? null;
    }
  }
  if ((full || tired || !next) && s.party.includes(id)) dismiss(g, id, full ? 'full' : 'tired');
  return { who: id, wish, favor, done: f.done, goal: f.goal, full, tired, next };
}

/**
 * 做到一点：go / see / meet 的 units = 秒（演出判断他跟着总监在那个地方），eat 走 portion。
 * 圈满 → 做成（返回 WishDone）；没满 = null。只给跟着的人涨。
 */
export function advance(g: Game, id: string, units: number, favorNow: number): WishDone | null {
  const s = st(g);
  const f = s.people[id];
  if (!f || !s.party.includes(id) || units <= 0) return null;
  const w = wishById(f.wish);
  if (!w) return null;
  f.prog = Math.min(1, f.prog + units / w.need);
  f.touched = g.s.clock.day;
  if (f.prog >= 1 - 1e-9) return complete(g, id, f, favorNow);
  return null;
}

/** 吃喝一份：俱乐部付钱（招待），圈涨 1 / need。摊主不在 / 被叫走 = 买不到（返回 'closed'） */
export function portion(g: Game, id: string, favorNow: number): WishDone | null | 'closed' {
  const s = st(g);
  const f = s.people[id];
  const w = wishById(f?.wish);
  if (!f || !w || w.kind !== 'eat' || !s.party.includes(id)) return null;
  if (w.stall && s.away[w.stall]) return 'closed';
  // 摊主递过东西：算见过面（以后能远远叫他）
  const vendor = w.stall ? CAST.get(w.stall) : undefined;
  if (vendor) meetPerson(g, vendor);
  const cost = w.cost ?? 0;
  if (cost) g.earn('s7', `treat.${w.id}`, `招待 · ${nameOf(id)}`, -cost);
  return advance(g, id, 1, favorNow);
}

export type BackWhy = 'tired' | 'full' | 'lost' | 'close' | 'sent' | 'reload';

/** 他不跟了。在岗的人：还要走回去（away 留着，到岗了 arrived） */
export function dismiss(g: Game, id: string, why: BackWhy): void {
  const s = st(g);
  const i = s.party.indexOf(id);
  if (i < 0) return;
  s.party.splice(i, 1);
  const a = s.away[id];
  if (a) a.leaving = true;
  if (why === 'lost' || why === 'sent')
    g.log({
      f: 's7',
      key: `back.${why}`,
      who: id,
      text: why === 'lost' ? `${nameOf(id)}跟丢了，自己回去了` : `总监让${nameOf(id)}先回去了`,
    });
  g.emit({ f: 's7', type: 'back', data: { who: id, why } });
}

/** 一个扑空的客人大概少花多少、关门每分钟大概少做多少生意（只给人看：钱归 S9 的分成，这里不扣） */
export const SPEND_PER_LOST = 6;
export const BUSINESS_PER_MIN = 0.4;
export function lostBusiness(min: number, lost: number): number {
  return Math.round(min * BUSINESS_PER_MIN + lost * SPEND_PER_LOST);
}

/** 关门扣的声望：每分钟 REP_PER_MIN + 每个扑空的客人 REP_PER_LOST，一人一天最多 REP_CAP */
export function closeRep(min: number, lost: number): number {
  return r1(Math.min(REP_CAP, min * REP_PER_MIN + lost * REP_PER_LOST));
}

/** 关门的分钟数：[at, 现在] 和营业时间的交集 */
function closedMinutes(a: AwayRec, day: number, now: number): number {
  if (a.day !== day) return 0;
  return Math.max(0, Math.round(Math.min(now, CLOSE_MIN) - Math.max(a.at, OPEN_MIN)));
}

function settleAway(g: Game, id: string) {
  const s = st(g);
  const a = s.away[id];
  if (!a) return;
  delete s.away[id];
  const min = closedMinutes(a, g.s.clock.day, g.s.clock.minute);
  if (min <= 0) return;
  const c = (s.closed[id] ??= { post: a.post, min: 0, lost: 0 });
  c.min += min;
}

/**
 * 一个客人在关着的岗位前等不下去走了（演出：岗位旁边的人冒"算了"）。一人一天只算一次；
 * 返回这个人掉多少好感（演出 nudge；0 = 今天已经算过 / 岗位没关）
 */
export function gaveUp(g: Game, customer: string, worker: string): number {
  const s = st(g);
  const a = s.away[worker];
  if (!a || s.snubbed[customer] === g.s.clock.day) return 0;
  s.snubbed[customer] = g.s.clock.day;
  const c = (s.closed[worker] ??= { post: a.post, min: 0, lost: 0 });
  c.lost += 1;
  g.log({ f: 's7', key: 'lost', who: customer, text: `${nameOf(customer)}在${a.post}前等不到人，走了` });
  return FAVOR_PER_LOST;
}

/** 昨天岗位关了的人今天念叨一句：该说了没有（说了就记下） */
export function grumbleDue(g: Game, id: string): boolean {
  const s = st(g);
  if (s.grumble[id] !== g.s.clock.day) return false;
  delete s.grumble[id];
  return true;
}

/** 他回到岗位上了（演出：走回去、站回原位的那一刻） */
export function arrived(g: Game, id: string): void {
  const s = st(g);
  if (s.party.includes(id)) return;
  settleAway(g, id);
}

/** 好朋友主动打招呼：今天打过没有（打了就记下） */
export function greet(g: Game, id: string): boolean {
  const f = st(g).people[id];
  if (!f?.full || f.greet === g.s.clock.day) return false;
  f.greet = g.s.clock.day;
  return true;
}

/** 读档（演出层开局调）：存档里跟着的人、空着的岗位都没有画面了 → 当他们回去了 */
export function reloadParty(g: Game): void {
  const s = st(g);
  for (const id of s.party.slice()) dismiss(g, id, 'reload');
  for (const id of Object.keys(s.away)) settleAway(g, id);
}

/** 陪成几件以后别的会员会在路上认出总监（review-3 S7："好感攒多了"） */
export const RECOG_AFTER = 2;
/** 一天最多几个人认出总监 */
export const RECOG_PER_DAY = 2;

/**
 * 路上的会员认出总监：陪成过 RECOG_AFTER 件以上、他不是被陪的那个、今天还没认过、今天还没满 RECOG_PER_DAY 个。
 * 认了就记下，返回他要说的那件事（最近一件别人的）；不认 = null
 */
export function recognize(g: Game, passer: string): { who: string; wish: WishDef } | null {
  const s = st(g);
  const hp = s.helped ?? [];
  if (hp.length < RECOG_AFTER || s.party.includes(passer)) return null;
  const r = s.recog as NonNullable<S7State['recog']>;
  const day = g.s.clock.day;
  if (r.day !== day) {
    r.day = day;
    r.n = 0;
    r.who = [];
  }
  if (r.n >= RECOG_PER_DAY || r.who.includes(passer)) return null;
  for (let i = hp.length - 1; i >= 0; i--) {
    const h = hp[i];
    const w = wishById(h.wish);
    if (h.who === passer || !w) continue;
    r.n += 1;
    r.who.push(passer);
    return { who: h.who, wish: w };
  }
  return null;
}

export const away = (g: Game, id: string): boolean => !!st(g).away[id];
export const party = (g: Game): readonly string[] => st(g).party;

/** 查询（init 里 provide；core 读档时也调 init） */
function provideS7(g: Game): void {
  g.provide('s7.away', (id: string) => !!st(g).away[id]);
  g.provide('s7.party', () => st(g).party.slice());
  g.provide('s7.friends', () =>
    Object.entries(st(g).people)
      .filter(([, f]) => f.full)
      .map(([id]) => id),
  );
}

export const S7: FeatureDef<S7State> = {
  id: 's7',
  init(g) {
    provideS7(g);
    return {
      people: {},
      party: [],
      away: {},
      closed: {},
      snubbed: {},
      grumble: {},
      lastClosed: [],
      helped: [],
      recog: { day: 0, n: 0, who: [] },
    };
  },
  close(g, s) {
    // 招待：同一个人的几份并成一行（结算卡上一人一行）
    const merged = new Map<string, number>();
    g.s.today = g.s.today.filter((l) => {
      if (l.f !== 's7' || !l.key.startsWith('treat.')) return true;
      merged.set(l.text, (merged.get(l.text) ?? 0) + l.amount);
      return false;
    });
    for (const [text, amount] of merged) g.s.today.push({ f: 's7', key: 'treat', text, amount });
    // 收盘：跟着的人都回去；空着的岗位按营业时间结关门的分钟数
    for (const id of s.party.slice()) dismiss(g, id, 'close');
    for (const id of Object.keys(s.away)) settleAway(g, id);
    s.lastClosed = [];
    for (const [id, c] of Object.entries(s.closed)) {
      if (c.min < 1 && !c.lost) continue;
      const rep = closeRep(c.min, c.lost);
      const text = `${c.post}关了 ${c.min} 分钟`;
      g.earn('s7', `closed.${id}`, text, 0);
      if (rep > 0) g.repDelta(-rep);
      s.lastClosed.push({ text, rep, lost: c.lost, money: lostBusiness(c.min, c.lost) });
      s.grumble[id] = g.s.clock.day + 1;
      g.log({
        f: 's7',
        key: 'closed',
        who: id,
        text: `${nameOf(id)}被叫走，${c.post}关了 ${c.min} 分钟，没进账${c.lost ? `，${c.lost} 个客人扑空走了` : ''}（声望 −${rep}）`,
      });
    }
    s.closed = {};
  },
  dawn(_g, s) {
    s.party = [];
    s.away = {};
    s.closed = {};
    s.snubbed = {};
  },
};
