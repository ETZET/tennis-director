// S6 看症状下判断（医生的翻版）：穿线台（会员拿拍子来说手肘疼……问、看拍子、看他挥拍 → 开方）+ 设施故障（发球机卡球、记分牌不亮、喷雾管漏水）。
// 开对好感涨、他打得更好；开错几天后他回来更疼（好感大跌、关系网传开）；没把握交给教练长（不扣不赚、不涨熟练）。子代理 CLINIC 负责。
// 契约：事件 s6/advice { who, case, right }、s6/comeback { who }、s6/fix { thing, right }
// 另外发：s6/arrive { who, case, repeat }、s6/probe { who, probe }、s6/court { who }、s6/better { who, favor }、s6/handoff { who }、
//        s6/left { who, favor }、s6/tier { tier }、s6/fault { thing }、s6/fault-look { thing, cause }
// 查询：s6.visit() → 现在的病人（没有 = null）、s6.boost(who) → 这几天打得顺（来得勤）、s6.fault() → 现在坏着的东西
//
// 好感在演员表里（clubwalk/cast，不在游戏状态里）：这里只算"该变多少"放进事件的 data.favor / data.gossip，演出层收到事件调 cast.nudge。
// 病人从演员表（clubsite/cast 的 CAST，纯数据）里挑：今天在俱乐部、打网球的有名有姓的会员。
//
// 命令（演出层调）：
//   probe(g, 'ask' | 'racket' | 'swing')   查一样（同一样查第二次不重复记）→ 返回线索
//   toCourt(g)                             问完话他回场上打球（看挥拍要走过去）
//   prescribe(g, remedy)                   开方 → 结果（对错这时就定了，但他要过一两天才知道：对的第二天 s6/better，错的两天后 s6/comeback）
//   handoff(g)                             交给教练长（每天一个）
//   lookFault(g) / fixFault(g, fix)        设施故障：看一眼（知道是哪种毛病）、修
import { CAST } from '../cast';
import type { FeatureDef, Game } from './core';
import {
  type AskClue,
  CASE_BY_ID,
  CASES,
  type CaseDef,
  FAULTS,
  type FaultThing,
  FEE,
  type FixId,
  type Probe,
  type RacketFacts,
  type Remedy,
  type SwingClue,
  type Symptom,
} from './s6-cases';

export * from './s6-cases';

/** 一位病人（这一次来） */
export interface Visit {
  /** 第几位（从 1 数，演出层的 key 用） */
  n: number;
  who: string;
  case: string;
  /** 这一次看到的拍子（可能带干扰项，磅数有 ±1 的出入） */
  facts: RacketFacts;
  /** 查过的 */
  seen: Probe[];
  /** 在哪：窗口前 / 回场上打球了 */
  where: 'window' | 'court';
  /** 复诊（上回开错了，回来更疼） */
  repeat: boolean;
  /** 上回开的方子（复诊时给看） */
  prev?: Remedy;
  /** 什么时候来的（当天分钟） */
  at: number;
}

/** 开过的方子，等着见分晓 */
export interface Outcome {
  who: string;
  case: string;
  remedy: Remedy;
  right: boolean;
  fee: number;
  /** 哪天见分晓（对的：第二天；错的：两天后他回来） */
  day: number;
  minute: number;
  /** 这是复诊开的 */
  repeat: boolean;
}

export interface Fault {
  thing: FaultThing;
  cause: string;
  /** 看过一眼了 */
  looked: boolean;
  /** 修错过几次（每次更坏一点） */
  botched: number;
  since: number;
}

export interface S6State {
  visit: Visit | null;
  /** 下一位什么时候来（天、分钟） */
  next: { day: number; minute: number };
  /** 今天来过几位新病人（不算复诊） */
  newToday: number;
  /** 今天交给教练长几个 */
  handToday: number;
  /** 等着见分晓的 */
  outcomes: Outcome[];
  /** 打得顺的人：到哪天为止（来得勤：收盘时可能多订一场） */
  boosts: Record<string, number>;
  /** 开对 / 开错 / 交出去 的累计 */
  right: number;
  wrong: number;
  handed: number;
  /** 熟练档（开对 3 个 → 1，开对 7 个 → 2） */
  tier: number;
  /** 最近来过的人（不让同一个人连着来） */
  recent: string[];
  /** 病人编号 */
  seq: number;
  fault: Fault | null;
  nextFault: { day: number; minute: number };
  /** 记账：开过的方子（最近 30） */
  history: { day: number; who: string; case: string; remedy: Remedy | 'hand'; right: boolean | null }[];
}

// ── 数 ────────────────────────────────────────────────────────────────────────
/** 穿线台开的时间（穿线师特奥多拉的班：9:00–17:00）；过了 18:00 还没看的病人走了 */
export const OPEN = 9 * 60;
export const LAST_IN = 17 * 60;
export const GIVE_UP = 18 * 60;
/** 每天最多几位新病人（复诊另算） */
export const NEW_CAP = 2;
/** 交给教练长：每天一个 */
export const HAND_CAP = 1;
/** 好感：开方当下（他觉得你上心）、见分晓、复诊、关系网 */
export const FAVOR = {
  now: 0.3,
  better: 1.0,
  betterRepeat: 0.6,
  comeback: -2.0,
  gossip: -0.3,
  left: -0.3,
  giveUp: -1.0,
};
/** 打得顺几天（收盘时 60% 多订一场 +15） */
export const BOOST_DAYS = 5;
export const BOOST_FEE = 15;
/** 设施：修对 +20（课照常）+ 声望 1；修错 −40；收盘还坏着 −30 */
export const FIX_GAIN = 20;
export const BOTCH_COST = 40;
export const DOWN_COST = 30;
/** 熟练：开对几个升一档 */
export const TIER_AT = [3, 7];
/** 熟练档 2：穿线费 ×1.5 */
export const feeOf = (remedy: Remedy, tier: number) => Math.round(FEE[remedy] * (tier >= 2 ? 1.5 : 1));

const st = (g: Game) => g.st<S6State>('s6');
const nowAbs = (g: Game) => g.s.clock.day * 1440 + g.s.clock.minute;
const absOf = (t: { day: number; minute: number }) => t.day * 1440 + t.minute;
const nameOf = (id: string) => CAST.get(id)?.nameZh ?? id;

const SYM_TEXT: Record<Symptom, string> = { elbow: '手肘疼', long: '球老出底线', buzz: '拍子震手', snap: '线老断' };
const REM_TEXT: Record<Remedy, string> = {
  lower: '降磅',
  raise: '加磅',
  soft: '换软线',
  poly: '换硬线',
  damp: '加避震器',
  grip: '加大握把',
  lesson: '去上课',
  physio: '去看理疗',
};
const THING_TEXT: Record<FaultThing, string> = { machine: '发球机', board: '记分牌', mist: '喷雾管' };

/** 线索（演出层按 id 挑字和图标） */
export type Clue =
  | { probe: 'ask'; ask: AskClue; symptom: Symptom }
  | { probe: 'racket'; facts: RacketFacts }
  | { probe: 'swing'; swing: SwingClue };

export function caseOf(v: Visit): CaseDef {
  return CASE_BY_ID[v.case] ?? CASES[0];
}

export function clueOf(v: Visit, p: Probe): Clue {
  const c = caseOf(v);
  if (p === 'ask') return { probe: 'ask', ask: c.ask, symptom: c.symptom };
  if (p === 'racket') return { probe: 'racket', facts: v.facts };
  return { probe: 'swing', swing: c.swing };
}

// ── 病人从哪来 ──────────────────────────────────────────────────────────────────

/** 打网球的场景（病人至少有一个"家"在这里；看挥拍去这几处） */
export const TENNIS_SCENES: readonly string[] = ['clubcourts', 'clubclay', 'clubstadium'];

/** 能来穿线台的人：有名有姓、打网球的大人会员 */
export function patientPool(): string[] {
  return CAST.roster()
    .filter(
      (p) =>
        p.tier === 'named' &&
        p.role === 'member' &&
        p.look.body === 'adult' &&
        p.attrs.ntrp >= 2.5 &&
        p.homes.some((h) => TENNIS_SCENES.includes(h.scene)),
    )
    .map((p) => p.id);
}

/** 今天这个钟点他在不在俱乐部（每周的安排；没写 = 都在） */
export function aroundNow(id: string, day: number, minute: number): boolean {
  const p = CAST.get(id);
  if (!p?.week) return true;
  const dow = (day - 1) % 7;
  const h = minute / 60;
  return p.week.days.includes(dow) && h >= p.week.hours[0] - 1 && h < p.week.hours[1];
}

function pick<T>(g: Game, stream: string, xs: readonly T[]): T {
  return xs[Math.floor(g.rng(stream)() * xs.length) % xs.length];
}

function factsFor(g: Game, c: CaseDef): RacketFacts {
  const r = g.rng('s6.facts');
  const f: RacketFacts = { ...c.racket, ...(c.decoy && r() < 0.45 ? c.decoy : {}) };
  // 磅数 ±1 的出入（不跨过偏紧 / 偏松的线）
  const j = Math.floor(r() * 3) - 1;
  const lbs = f.lbs + j;
  const mark = (x: number) => (x >= 58 ? 1 : x <= 47 ? -1 : 0);
  if (mark(lbs) === mark(f.lbs)) f.lbs = lbs;
  return f;
}

function scheduleNext(g: Game, s: S6State, fromAbs: number) {
  const gap = 150 + Math.floor(g.rng('s6.gap')() * 120);
  let t = fromAbs + gap;
  const day = Math.floor(t / 1440);
  const min = t - day * 1440;
  if (min > LAST_IN) t = (day + 1) * 1440 + OPEN + 30 + Math.floor(g.rng('s6.gap')() * 90);
  else if (min < OPEN) t = day * 1440 + OPEN + Math.floor(g.rng('s6.gap')() * 60);
  s.next = { day: Math.floor(t / 1440), minute: t % 1440 };
}

function arrive(g: Game, s: S6State, who: string, c: CaseDef, repeat: boolean, facts?: RacketFacts, prev?: Remedy) {
  s.seq += 1;
  s.visit = {
    n: s.seq,
    who,
    case: c.id,
    facts: facts ?? factsFor(g, c),
    seen: [],
    where: 'window',
    repeat,
    prev,
    at: g.s.clock.minute,
  };
  s.recent = [who, ...s.recent.filter((x) => x !== who)].slice(0, 6);
  g.emit({ f: 's6', type: 'arrive', data: { who, case: c.id, repeat } });
}

/** 新来一位（tick 到点调；测试和调试也能直接调）。返回来的人，没人能来 = null */
export function spawnVisit(g: Game, opts: { who?: string; case?: string } = {}): string | null {
  const s = st(g);
  if (s.visit) return null;
  const { day, minute } = g.s.clock;
  let who = opts.who;
  if (!who) {
    const pool = patientPool().filter((id) => !s.recent.includes(id) && !s.outcomes.some((o) => o.who === id));
    const here = pool.filter((id) => aroundNow(id, day, minute));
    const from = here.length ? here : pool;
    if (!from.length) return null;
    who = pick(g, 's6.who', from);
  }
  const c = opts.case ? CASE_BY_ID[opts.case] : pick(g, 's6.case', CASES);
  if (!c) return null;
  s.newToday += 1;
  arrive(g, s, who, c, false);
  return who;
}

// ── 命令 ────────────────────────────────────────────────────────────────────────

export function visit(g: Game): Visit | null {
  return st(g).visit;
}

/** 查一样 → 线索（没有病人 = null） */
export function probe(g: Game, p: Probe): Clue | null {
  const v = st(g).visit;
  if (!v) return null;
  if (!v.seen.includes(p)) {
    v.seen.push(p);
    g.emit({ f: 's6', type: 'probe', data: { who: v.who, probe: p } });
  }
  return clueOf(v, p);
}

/** 问完话他回场上打球去了（看挥拍要走过去） */
export function toCourt(g: Game): void {
  const v = st(g).visit;
  if (!v || v.where === 'court') return;
  v.where = 'court';
  g.emit({ f: 's6', type: 'court', data: { who: v.who } });
}

export interface Advice {
  who: string;
  case: string;
  remedy: Remedy;
  right: boolean;
  fee: number;
  /** 开方当下的好感（他觉得你上心；对错还不知道） */
  favor: number;
  repeat: boolean;
}

export function prescribe(g: Game, remedy: Remedy): Advice | null {
  const s = st(g);
  const v = s.visit;
  if (!v) return null;
  const c = caseOf(v);
  const right = remedy === c.cure;
  // 复诊不收钱（上回的退了）
  const fee = v.repeat ? 0 : feeOf(remedy, s.tier);
  if (fee) g.earn('s6', 'string', `穿线台 · ${nameOf(v.who)} ${REM_TEXT[remedy]}`, fee);
  const { day } = g.s.clock;
  // 对的：第二天见分晓；错的：两天后回来（复诊又开错了：他不再来，直接去别处）
  const later = right
    ? { day: day + 1, minute: OPEN + 20 + ((v.n * 53) % 150) }
    : { day: day + 2, minute: OPEN + 30 + ((v.n * 37) % 240) };
  s.outcomes.push({
    who: v.who,
    case: c.id,
    remedy,
    right,
    fee,
    day: later.day,
    minute: later.minute,
    repeat: v.repeat,
  });
  s.history = [...s.history, { day, who: v.who, case: c.id, remedy, right }].slice(-30);
  g.log({
    f: 's6',
    key: 'advice',
    text: `${nameOf(v.who)}说${SYM_TEXT[c.symptom]}，开了"${REM_TEXT[remedy]}"`,
    who: v.who,
    cash: fee || undefined,
    favor: FAVOR.now,
  });
  g.emit({ f: 's6', type: 'advice', data: { who: v.who, case: c.id, right, remedy, fee, favor: FAVOR.now } });
  s.visit = null;
  scheduleNext(g, s, nowAbs(g));
  return { who: v.who, case: c.id, remedy, right, fee, favor: FAVOR.now, repeat: v.repeat };
}

export function canHandoff(g: Game): boolean {
  const s = st(g);
  return !!s.visit && s.handToday < HAND_CAP;
}

/** 交给教练长：不扣好感、这单不赚、熟练不涨 */
export function handoff(g: Game): boolean {
  const s = st(g);
  const v = s.visit;
  if (!v || s.handToday >= HAND_CAP) return false;
  s.handToday += 1;
  s.handed += 1;
  const c = caseOf(v);
  s.history = [
    ...s.history,
    { day: g.s.clock.day, who: v.who, case: c.id, remedy: 'hand' as const, right: null },
  ].slice(-30);
  g.log({ f: 's6', key: 'handoff', text: `${nameOf(v.who)}的${SYM_TEXT[c.symptom]}交给了教练长戴尔`, who: v.who });
  g.emit({ f: 's6', type: 'handoff', data: { who: v.who, case: c.id } });
  s.visit = null;
  scheduleNext(g, s, nowAbs(g));
  return true;
}

// ── 设施故障 ──────────────────────────────────────────────────────────────────

export function fault(g: Game): Fault | null {
  return st(g).fault;
}

/** 坏一样（tick 到点调；测试和调试也能直接调） */
export function breakThing(g: Game, thing?: FaultThing, cause?: string): Fault | null {
  const s = st(g);
  if (s.fault) return null;
  const pool = FAULTS.filter((f) => (!thing || f.thing === thing) && (!cause || f.cause === cause));
  if (!pool.length) return null;
  const f = pick(g, 's6.fault', pool);
  s.fault = { thing: f.thing, cause: f.cause, looked: false, botched: 0, since: g.s.clock.minute };
  g.log({ f: 's6', key: 'fault', text: `${THING_TEXT[f.thing]}坏了` });
  g.emit({ f: 's6', type: 'fault', data: { thing: f.thing } });
  return s.fault;
}

/** 看一眼：知道是哪种毛病 */
export function lookFault(g: Game): Fault | null {
  const f = st(g).fault;
  if (!f) return null;
  if (!f.looked) {
    f.looked = true;
    g.emit({ f: 's6', type: 'fault-look', data: { thing: f.thing, cause: f.cause } });
  }
  return f;
}

export interface FixResult {
  thing: FaultThing;
  right: boolean;
  /** 账的变化（修对 +20，修错 −40） */
  cash: number;
  botched: number;
}

export function fixFault(g: Game, fix: FixId): FixResult | null {
  const s = st(g);
  const f = s.fault;
  if (!f) return null;
  const def = FAULTS.find((d) => d.thing === f.thing && d.cause === f.cause);
  const right = def?.fix === fix;
  let cash: number;
  if (right) {
    cash = FIX_GAIN;
    g.earn('s6', 'fix', `${THING_TEXT[f.thing]}修好了，课照常`, cash);
    g.repDelta(1);
    g.log({ f: 's6', key: 'fix', text: `${THING_TEXT[f.thing]}修好了`, cash });
    s.fault = null;
  } else {
    f.botched += 1;
    cash = -BOTCH_COST;
    g.earn('s6', 'botch', `${THING_TEXT[f.thing]}修错了，零件钱`, cash);
    g.log({ f: 's6', key: 'botch', text: `${THING_TEXT[f.thing]}修错了，更坏了`, cash });
  }
  g.emit({ f: 's6', type: 'fix', data: { thing: f.thing, right, fix, cash } });
  return { thing: f.thing, right, cash, botched: f.botched };
}

// ── 时间 ────────────────────────────────────────────────────────────────────────

function gossipOf(who: string): string[] {
  const p = CAST.get(who);
  if (!p) return [];
  return p.ties.filter((t) => t.kind === 'friend' || t.kind === 'partner' || t.kind === 'family').map((t) => t.with);
}

function settleOutcomes(g: Game, s: S6State) {
  const now = nowAbs(g);
  for (const o of [...s.outcomes]) {
    if (absOf(o) > now) continue;
    if (o.right) {
      s.outcomes = s.outcomes.filter((x) => x !== o);
      const c = CASE_BY_ID[o.case];
      const favor = o.repeat ? FAVOR.betterRepeat : FAVOR.better;
      s.right += 1;
      s.boosts[o.who] = g.s.clock.day + BOOST_DAYS;
      g.log({
        f: 's6',
        key: 'better',
        text: `${nameOf(o.who)}：${c ? SYM_TEXT[c.symptom] : '毛病'}好了，"${REM_TEXT[o.remedy]}"开对了`,
        who: o.who,
        favor,
      });
      g.emit({ f: 's6', type: 'better', data: { who: o.who, case: o.case, favor } });
      const tier = TIER_AT.filter((n) => s.right >= n).length;
      if (tier > s.tier) {
        s.tier = tier;
        g.emit({ f: 's6', type: 'tier', data: { tier } });
      }
      continue;
    }
    // 开错了：他回来更疼（穿线台开着的时候）。正在看别人 → 等这位看完
    const m = g.s.clock.minute;
    if (s.visit || m < OPEN || m > LAST_IN) continue;
    s.outcomes = s.outcomes.filter((x) => x !== o);
    s.wrong += 1;
    const c = CASE_BY_ID[o.case] ?? CASES[0];
    const gossip = gossipOf(o.who);
    if (o.fee) g.earn('s6', 'refund', `${nameOf(o.who)}回来更疼，退钱`, -o.fee);
    g.repDelta(-1);
    if (o.repeat) {
      // 复诊又开错：他不再信你，去别处了
      g.log({
        f: 's6',
        key: 'giveup',
        text: `${nameOf(o.who)}又疼了，说再也不来穿线台`,
        who: o.who,
        favor: FAVOR.giveUp,
      });
      g.emit({
        f: 's6',
        type: 'comeback',
        data: { who: o.who, case: o.case, favor: FAVOR.giveUp, gossip, giveUp: true },
      });
      continue;
    }
    g.log({
      f: 's6',
      key: 'comeback',
      text: `${nameOf(o.who)}回来了：${SYM_TEXT[c.symptom]}更厉害了（上回开的"${REM_TEXT[o.remedy]}"）`,
      who: o.who,
      cash: o.fee ? -o.fee : undefined,
      favor: FAVOR.comeback,
    });
    g.emit({ f: 's6', type: 'comeback', data: { who: o.who, case: o.case, favor: FAVOR.comeback, gossip } });
    arrive(g, s, o.who, c, true, undefined, o.remedy);
  }
}

function giveUpWaiting(g: Game, s: S6State) {
  const v = s.visit;
  if (!v) return;
  s.visit = null;
  g.log({ f: 's6', key: 'left', text: `${nameOf(v.who)}等不到人，拿着拍子走了`, who: v.who, favor: FAVOR.left });
  g.emit({ f: 's6', type: 'left', data: { who: v.who, favor: FAVOR.left } });
  scheduleNext(g, s, nowAbs(g));
}

function initState(): S6State {
  return {
    visit: null,
    // 第 1 天 10 点前后来第一位
    next: { day: 1, minute: 9 * 60 + 40 },
    newToday: 0,
    handToday: 0,
    outcomes: [],
    boosts: {},
    right: 0,
    wrong: 0,
    handed: 0,
    tier: 0,
    recent: [],
    seq: 0,
    fault: null,
    // 第 1 天中午坏第一样
    nextFault: { day: 1, minute: 12 * 60 + 10 },
    history: [],
  };
}

export const S6: FeatureDef<S6State> = {
  id: 's6',
  init(g) {
    provideS6(g);
    return initState();
  },
  tick(g, s) {
    const { day, minute } = g.s.clock;
    settleOutcomes(g, s);
    const now = nowAbs(g);
    // 等太久的病人走了
    if (s.visit && minute >= GIVE_UP) giveUpWaiting(g, s);
    // 新病人
    if (!s.visit && now >= absOf(s.next) && minute >= OPEN && minute <= LAST_IN) {
      if (s.newToday < NEW_CAP) spawnVisit(g);
      else s.next = { day: day + 1, minute: OPEN + 30 };
    }
    // 设施故障
    if (!s.fault && now >= absOf(s.nextFault) && minute >= 8 * 60 && minute <= 19 * 60) {
      breakThing(g);
      // 下一次：一两天后
      const r = g.rng('s6.fault-at');
      s.nextFault = { day: day + 1 + (r() < 0.35 ? 1 : 0), minute: 9 * 60 + Math.floor(r() * 8 * 60) };
    }
  },
  close(g, s) {
    // 收盘还在等的病人：走了
    if (s.visit) giveUpWaiting(g, s);
    // 打得顺的人：来得勤（收盘时 60% 多订了一场）
    const day = g.s.clock.day;
    for (const [who, until] of Object.entries(s.boosts)) {
      if (until < day) {
        delete s.boosts[who];
        continue;
      }
      if (g.rng('s6.boost')() < 0.6) {
        g.earn('s6', 'boost', `${nameOf(who)}打得顺，又订了一场`, BOOST_FEE);
        g.log({ f: 's6', key: 'boost', text: `${nameOf(who)}拍子顺手了，今天又来打了一场`, who, cash: BOOST_FEE });
      }
    }
    if (s.fault) {
      const f = s.fault;
      g.earn('s6', 'down', `${THING_TEXT[f.thing]}坏了半天，课停了`, -DOWN_COST);
      g.log({ f: 's6', key: 'down', text: `${THING_TEXT[f.thing]}一直没修，晚上请人修了`, cash: -DOWN_COST });
      s.fault = null;
    }
  },
  dawn(_g, s) {
    s.newToday = 0;
    s.handToday = 0;
  },
};

/** 查询（别的玩法用）。init 里调一次；读档时 init 不跑，演出层挂载时再调一次 */
export function provideS6(g: Game): void {
  g.provide('s6.visit', () => st(g).visit);
  g.provide('s6.boost', (who: string) => (st(g).boosts[who] ?? 0) >= g.s.clock.day);
  g.provide('s6.fault', () => st(g).fault);
}

export { REM_TEXT, SYM_TEXT, THING_TEXT };
