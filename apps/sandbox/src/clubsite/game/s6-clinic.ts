// S6 看症状下判断（医生的翻版）：穿线台（会员拿拍子来说手肘疼……问、看拍子、看他挥拍 → 开方）+ 设施故障（发球机、记分牌、喷雾管）。
// 开对好感涨、他打得更好；开错几天后他回来更疼（好感大跌、关系网传开）；没把握交给教练长（这单不赚、还占他一节课，第二天他告诉你是什么毛病）。
// 子代理 CLINIC 负责。
// 契约：事件 s6/advice { who, case, right }、s6/comeback { who }、s6/fix { thing, right }
// 另外发：s6/arrive { who, case, repeat }、s6/queue { who }（你走开时又来一位，在窗口等）、s6/probe { who, probe }、s6/court { who }、
//        s6/better { who, favor }、s6/handoff { who }、s6/dale { who, case }（戴尔第二天的回话）、s6/left { who, favor, queued? }、
//        s6/tier { tier }、s6/lesson { case, who, from } | { fault, from: 'self' }（小黑板上多了一条）、s6/fault { thing }、
//        s6/fault-look { thing, cause, deep }
// 查询：s6.visit()、s6.waiting()、s6.boost(who)、s6.fault()、notebook(g)（小黑板）
//
// 第 3 版（review-2 第 0 条"别把答案写出来"）：结论不替玩家下。线索只给事实（磅数、握把几号、他说的话、挥拍的样子），
// 哪条线索指向哪个方子要玩家自己试；见分晓以后（开对、开错、戴尔回话、修好故障）才在小黑板上记一条经验，下回凭它判断。
//
// 好感在演员表里（clubwalk/cast，不在游戏状态里）：这里只算"该变多少"放进事件的 data.favor / data.gossip，演出层收到事件调 cast.nudge。
// 病人从演员表（clubsite/cast 的 CAST，纯数据）里挑：今天在俱乐部、打网球的有名有姓的会员。
//
// 命令（演出层调）：
//   probe(g, 'ask' | 'racket' | 'swing')   查一样（同一样查第二次不重复记）→ 返回线索
//   toCourt(g)                             问完话他回场上打球（看挥拍要走过去；这一走，窗口可能又来人）
//   prescribe(g, remedy)                   开方 → 对错这时就定了，但他要过一两天才知道：对的第二天 s6/better，错的两天后 s6/comeback
//   handoff(g)                             交给教练长（每天一个，−20：占了他一节课）
//   lookFault(g, deep) / fixFault(g, fix)  设施故障：看一眼（大概）/ 细看（是哪种毛病）、修（修错了要等一阵才能再修）
import { CAST } from '../cast';
import type { FeatureDef, Game } from './core';
import {
  type AskClue,
  CASE_BY_ID,
  CASES,
  type CaseDef,
  FAULTS,
  type FaultDef,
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
  /** 这一次看到的拍子（磅数有 ±1 的出入） */
  facts: RacketFacts;
  /** 查过的 */
  seen: Probe[];
  /** 在哪：窗口前 / 回场上打球了 */
  where: 'window' | 'court';
  /** 复诊（上回开错了，回来更疼） */
  repeat: boolean;
  /** 上回开的方子、上回查过的（复诊卡给看） */
  prev?: Remedy;
  prevSeen?: Probe[];
  /** 什么时候来的（当天分钟） */
  at: number;
}

/** 你走开时又来的一位：在窗口等，等到 until（绝对分钟）就走 */
export interface Waiting {
  who: string;
  case: string;
  at: number;
  until: number;
}

/** 开过的方子（或交给戴尔的），等着见分晓 */
export interface Outcome {
  who: string;
  case: string;
  remedy: Remedy | 'hand';
  /** 交给戴尔 = null */
  right: boolean | null;
  fee: number;
  /** 哪天见分晓 */
  day: number;
  minute: number;
  repeat: boolean;
  /** 开方时查过哪几样（复诊卡把上回的病历条摆出来） */
  seen: Probe[];
}

export interface Fault {
  thing: FaultThing;
  cause: string;
  /** 0 没看、1 看了一眼（大概）、2 细看过（知道是哪种毛病） */
  looked: number;
  /** 修错过几次（每次更坏一点） */
  botched: number;
  /** 修错以后零件得等：到这个绝对分钟才能再修（0 = 能修） */
  lockUntil: number;
  since: number;
}

export interface S6State {
  visit: Visit | null;
  waiting: Waiting | null;
  /** 下一位什么时候来（天、分钟） */
  next: { day: number; minute: number };
  /** 今天来过几位新病人（不算复诊） */
  newToday: number;
  /** 今天交给教练长几个 */
  handToday: number;
  outcomes: Outcome[];
  /** 打得顺的人：到哪天为止（来得勤：收盘时可能多订一场） */
  boosts: Record<string, number>;
  /** 今天见分晓说"好了"的人（演出层给他头顶一个点赞） */
  betterToday: string[];
  right: number;
  wrong: number;
  handed: number;
  /** 看过几次拍子 */
  looks: number;
  /** 攒下的经验（病例 id，按学到的先后）：穿线台的本子上看得到 */
  lessons: string[];
  /** 熟练档（开对 3 个 → 1，开对 7 个 → 2） */
  tier: number;
  recent: string[];
  seq: number;
  fault: Fault | null;
  nextFault: { day: number; minute: number };
  history: { day: number; who: string; case: string; remedy: Remedy | 'hand'; right: boolean | null }[];
}

// ── 数 ────────────────────────────────────────────────────────────────────────
/** 穿线台开的时间（穿线师特奥多拉的班：9:00–17:00）；过了 18:00 还没看的病人走了 */
export const OPEN = 9 * 60;
export const LAST_IN = 17 * 60;
export const GIVE_UP = 18 * 60;
/** 每天最多几位新病人（复诊另算） */
export const NEW_CAP = 2;
/** 交给教练长：每天一个，占他一节课 */
export const HAND_CAP = 1;
export const HAND_COST = 20;
/** 你走开以后，下一位最快多久来（游戏分钟）、在窗口等多久 */
export const AWAY_SOON = [20, 45] as const;
export const QUEUE_PATIENCE = 60;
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
/** 打得顺几天（见分晓那天订一场 +15，之后收盘时 60% 再订一场） */
export const BOOST_DAYS = 5;
export const BOOST_FEE = 15;
/** 开错了他回来更疼：这几天订的场退了 */
export const CANCEL_FEE = 30;
/** 设施：修对 +20（课照常）+ 声望 1；修错 −40、零件等 30 分钟；收盘还坏着 −30 */
export const FIX_GAIN = 20;
export const BOTCH_COST = 40;
export const BOTCH_WAIT = 30;
export const DOWN_COST = 30;
/**
 * 查一样大概花总监多少游戏分钟（演出里的时间，对照测试和文档用）：说话 2、看拍子 3、看挥拍 = 会所到球场走个来回约 95 米 × 2 + 看 3 秒 ≈ 60
 */
export const PROBE_MIN: Record<Probe, number> = { ask: 2, racket: 3, swing: 60 };
/** 熟练：开对几个升一档 */
export const TIER_AT = [3, 7];
/** 熟练档 2：穿线费 ×1.5 */
export const feeOf = (remedy: Remedy, tier: number) => Math.round(FEE[remedy] * (tier >= 2 ? 1.5 : 1));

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

function initState(): S6State {
  return {
    visit: null,
    waiting: null,
    // 第 1 天 10 点前后来第一位
    next: { day: 1, minute: 9 * 60 + 40 },
    newToday: 0,
    handToday: 0,
    outcomes: [],
    boosts: {},
    betterToday: [],
    right: 0,
    wrong: 0,
    handed: 0,
    looks: 0,
    lessons: [],
    tier: 0,
    recent: [],
    seq: 0,
    fault: null,
    // 第 1 天中午坏第一样
    nextFault: { day: 1, minute: 12 * 60 + 10 },
    history: [],
  };
}

/** 取状态；旧存档（第 1 版）缺的字段补上 */
const st = (g: Game): S6State => {
  const s = g.st<S6State>('s6');
  if (s.waiting === undefined) {
    const d = initState();
    for (const k of Object.keys(d) as (keyof S6State)[])
      if (!(k in s)) (s as unknown as Record<string, unknown>)[k] = d[k];
  }
  return s;
};

/** 线索（演出层按 id 挑字和图标） */
export type Clue =
  | { probe: 'ask'; ask: AskClue; symptom: Symptom }
  | { probe: 'racket'; facts: RacketFacts }
  | { probe: 'swing'; swing: SwingClue };

export function caseOf(v: { case: string }): CaseDef {
  return CASE_BY_ID[v.case] ?? CASES[0];
}

export function clueOf(v: Visit, p: Probe): Clue {
  const c = caseOf(v);
  if (p === 'ask') return { probe: 'ask', ask: c.ask, symptom: c.symptom };
  if (p === 'racket') return { probe: 'racket', facts: v.facts };
  return { probe: 'swing', swing: c.swing };
}

/** 同一个症状里，按已经查到的线索还剩哪几种可能（调试、单测、以后给"熟练"用） */
export function candidates(v: Visit): CaseDef[] {
  const c = caseOf(v);
  return CASES.filter(
    (x) =>
      x.symptom === c.symptom &&
      (!v.seen.includes('ask') || x.ask === c.ask) &&
      (!v.seen.includes('swing') || x.swing === c.swing) &&
      (!v.seen.includes('racket') || racketSame(x.racket, v.facts)),
  );
}
function racketSame(a: RacketFacts, b: RacketFacts) {
  const m = (x: number) => (x >= 58 ? 1 : x <= 47 ? -1 : 0);
  return (
    m(a.lbs) === m(b.lbs) &&
    a.str === b.str &&
    a.wear === b.wear &&
    a.grip === b.grip &&
    a.damp === b.damp &&
    a.frame === b.frame
  );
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
  const f: RacketFacts = { ...c.racket };
  // 磅数 ±1 的出入（不跨过偏紧 / 偏松的线）
  const lbs = f.lbs + Math.floor(r() * 3) - 1;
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

function arrive(
  g: Game,
  s: S6State,
  who: string,
  c: CaseDef,
  repeat: boolean,
  prev?: { remedy: Remedy; seen: Probe[] },
  queued = false,
) {
  s.seq += 1;
  s.visit = {
    n: s.seq,
    who,
    case: c.id,
    facts: factsFor(g, c),
    seen: [],
    where: 'window',
    repeat,
    prev: prev?.remedy,
    prevSeen: prev?.seen,
    at: g.s.clock.minute,
  };
  s.recent = [who, ...s.recent.filter((x) => x !== who)].slice(0, 6);
  g.emit({ f: 's6', type: 'arrive', data: { who, case: c.id, repeat, queued } });
}

function pickPatient(g: Game, s: S6State): string | null {
  const { day, minute } = g.s.clock;
  const busy = new Set([s.visit?.who, s.waiting?.who, ...s.outcomes.map((o) => o.who)]);
  const pool = patientPool().filter((id) => !s.recent.includes(id) && !busy.has(id));
  const here = pool.filter((id) => aroundNow(id, day, minute));
  const from = here.length ? here : pool;
  return from.length ? pick(g, 's6.who', from) : null;
}

/** 新来一位（tick 到点调；测试和调试也能直接调）。正在看别人 → 排在窗口等。返回来的人，没人能来 = null */
export function spawnVisit(g: Game, opts: { who?: string; case?: string } = {}): string | null {
  const s = st(g);
  if (s.visit && s.waiting) return null;
  const who = opts.who ?? pickPatient(g, s);
  if (!who) return null;
  const c = opts.case ? CASE_BY_ID[opts.case] : pick(g, 's6.case', CASES);
  if (!c) return null;
  s.newToday += 1;
  if (s.visit) {
    const now = nowAbs(g);
    s.waiting = { who, case: c.id, at: now, until: now + QUEUE_PATIENCE };
    g.log({ f: 's6', key: 'queue', text: `${nameOf(who)}拿着拍子在穿线窗口等`, who });
    g.emit({ f: 's6', type: 'queue', data: { who, case: c.id } });
    return who;
  }
  arrive(g, s, who, c, false);
  return who;
}

/** 看完一位：窗口等着的那位接上来；没人等就排下一位 */
function done(g: Game, s: S6State) {
  s.visit = null;
  const w = s.waiting;
  if (w) {
    s.waiting = null;
    arrive(g, s, w.who, CASE_BY_ID[w.case] ?? CASES[0], false, undefined, true);
    return;
  }
  scheduleNext(g, s, nowAbs(g));
}

// ── 命令 ────────────────────────────────────────────────────────────────────────

export function visit(g: Game): Visit | null {
  return st(g).visit;
}
export function waiting(g: Game): Waiting | null {
  return st(g).waiting;
}

/** 查一样 → 线索（没有病人 = null） */
export function probe(g: Game, p: Probe): Clue | null {
  const s = st(g);
  const v = s.visit;
  if (!v) return null;
  if (!v.seen.includes(p)) {
    v.seen.push(p);
    if (p === 'racket') s.looks += 1;
    g.emit({ f: 's6', type: 'probe', data: { who: v.who, probe: p } });
  }
  return clueOf(v, p);
}

/** 问完话他回场上打球去了（看挥拍要走过去）。你一走开，窗口很快可能又来一位 */
export function toCourt(g: Game): void {
  const s = st(g);
  const v = s.visit;
  if (!v || v.where === 'court') return;
  v.where = 'court';
  if (s.newToday < NEW_CAP && !s.waiting) {
    const soon = nowAbs(g) + AWAY_SOON[0] + Math.floor(g.rng('s6.soon')() * (AWAY_SOON[1] - AWAY_SOON[0]));
    if (soon < absOf(s.next)) s.next = { day: Math.floor(soon / 1440), minute: soon % 1440 };
  }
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
  // 对的：第二天上午见分晓；错的：两天后回来（复诊又开错了：他不再来）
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
    seen: [...v.seen],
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
  done(g, s);
  return { who: v.who, case: c.id, remedy, right, fee, favor: FAVOR.now, repeat: v.repeat };
}

export function canHandoff(g: Game): boolean {
  const s = st(g);
  return !!s.visit && s.handToday < HAND_CAP;
}

/** 交给教练长：不扣好感、这单不赚、熟练不涨，还占了戴尔一节课（−20）；第二天他告诉你是什么毛病 */
export function handoff(g: Game): boolean {
  const s = st(g);
  const v = s.visit;
  if (!v || s.handToday >= HAND_CAP) return false;
  s.handToday += 1;
  s.handed += 1;
  const c = caseOf(v);
  const { day } = g.s.clock;
  g.earn('s6', 'hand', `戴尔接了${nameOf(v.who)}，少上一节课`, -HAND_COST);
  s.outcomes.push({
    who: v.who,
    case: c.id,
    remedy: 'hand',
    right: null,
    fee: 0,
    day: day + 1,
    minute: OPEN + 10,
    repeat: v.repeat,
    seen: [...v.seen],
  });
  s.history = [...s.history, { day, who: v.who, case: c.id, remedy: 'hand' as const, right: null }].slice(-30);
  g.log({
    f: 's6',
    key: 'handoff',
    text: `${nameOf(v.who)}的${SYM_TEXT[c.symptom]}交给了教练长戴尔`,
    who: v.who,
    cash: -HAND_COST,
  });
  g.emit({ f: 's6', type: 'handoff', data: { who: v.who, case: c.id } });
  done(g, s);
  return true;
}

// ── 设施故障 ──────────────────────────────────────────────────────────────────

export function fault(g: Game): Fault | null {
  return st(g).fault;
}
export function faultDef(f: Fault): FaultDef | undefined {
  return FAULTS.find((d) => d.thing === f.thing && d.cause === f.cause);
}

/** 坏一样（tick 到点调；测试和调试也能直接调） */
export function breakThing(g: Game, thing?: FaultThing, cause?: string): Fault | null {
  const s = st(g);
  if (s.fault) return null;
  const pool = FAULTS.filter((f) => (!thing || f.thing === thing) && (!cause || f.cause === cause));
  if (!pool.length) return null;
  const f = pick(g, 's6.fault', pool);
  s.fault = { thing: f.thing, cause: f.cause, looked: 0, botched: 0, lockUntil: 0, since: g.s.clock.minute };
  g.log({ f: 's6', key: 'fault', text: `${THING_TEXT[f.thing]}坏了` });
  g.emit({ f: 's6', type: 'fault', data: { thing: f.thing } });
  return s.fault;
}

/** 看一眼（deep = false：大概的样子，两种毛病看着一样）/ 细看（deep：是哪种毛病）→ 返回看到的 sign 或 cause */
export function lookFault(g: Game, deep = false): { sign: string; cause: string | null } | null {
  const f = st(g).fault;
  if (!f) return null;
  const lv = deep ? 2 : 1;
  if (f.looked < lv) {
    f.looked = lv;
    g.emit({ f: 's6', type: 'fault-look', data: { thing: f.thing, cause: deep ? f.cause : null, deep } });
  }
  return { sign: faultDef(f)?.sign ?? '', cause: f.looked >= 2 ? f.cause : null };
}

/** 修错以后还要等几分钟才能再修（0 = 能修） */
export function fixWait(g: Game): number {
  const f = st(g).fault;
  return f ? Math.max(0, f.lockUntil - nowAbs(g)) : 0;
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
  if (!f || fixWait(g) > 0) return null;
  const right = faultDef(f)?.fix === fix;
  let cash: number;
  if (right) {
    cash = FIX_GAIN;
    g.earn('s6', 'fix', `${THING_TEXT[f.thing]}修好了，课照常`, cash);
    g.repDelta(1);
    g.log({ f: 's6', key: 'fix', text: `${THING_TEXT[f.thing]}修好了`, cash });
    s.fault = null;
  } else {
    f.botched += 1;
    f.lockUntil = nowAbs(g) + BOTCH_WAIT;
    cash = -BOTCH_COST;
    g.earn('s6', 'botch', `${THING_TEXT[f.thing]}修错了，零件钱`, cash);
    g.log({ f: 's6', key: 'botch', text: `${THING_TEXT[f.thing]}修错了，更坏了，零件要等一会儿`, cash });
  }
  g.emit({ f: 's6', type: 'fix', data: { thing: f.thing, right, fix, cash } });
  // 修好了：这样毛病怎么修记在小黑板上（下回看见同样的现象就知道）
  const note = faultNote(f);
  if (right && !s.lessons.includes(note)) {
    s.lessons.push(note);
    g.emit({ f: 's6', type: 'lesson', data: { fault: note, from: 'self' } });
  }
  return { thing: f.thing, right, cash, botched: f.botched };
}

/** 见分晓以后学到一条经验（学过的不重复记）→ 事件 s6/lesson { case, who, from } */
function learn(g: Game, s: S6State, c: CaseDef, who: string, from: 'teodora' | 'dale') {
  if (s.lessons.includes(c.id)) return;
  s.lessons.push(c.id);
  g.emit({ f: 's6', type: 'lesson', data: { case: c.id, who, from } });
}
const faultNote = (f: { thing: FaultThing; cause: string }) => `f:${f.thing}:${f.cause}`;
/** 小黑板上的病例经验（新的在前） */
export function lessons(g: Game): CaseDef[] {
  return [...st(g).lessons]
    .reverse()
    .map((id) => CASE_BY_ID[id])
    .filter((c): c is CaseDef => !!c);
}
/** 小黑板上的一条：病例的经验，或者修好过的故障（修法靠试和记） */
export type Note = { kind: 'case'; case: CaseDef } | { kind: 'fault'; fault: FaultDef };
/** 小黑板（新的在前） */
export function notebook(g: Game): Note[] {
  const out: Note[] = [];
  for (const id of [...st(g).lessons].reverse()) {
    const c = CASE_BY_ID[id];
    if (c) out.push({ kind: 'case', case: c });
    const f = FAULTS.find((d) => faultNote(d) === id);
    if (f) out.push({ kind: 'fault', fault: f });
  }
  return out;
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
    const c = CASE_BY_ID[o.case] ?? CASES[0];
    if (o.right === null) {
      // 交给戴尔的：第二天他来告诉你是什么毛病
      s.outcomes = s.outcomes.filter((x) => x !== o);
      g.log({ f: 's6', key: 'dale', text: `戴尔：${nameOf(o.who)}是${c.cause}，${REM_TEXT[c.cure]}就好` });
      g.emit({ f: 's6', type: 'dale', data: { who: o.who, case: o.case } });
      learn(g, s, c, o.who, 'dale');
      continue;
    }
    if (o.right) {
      s.outcomes = s.outcomes.filter((x) => x !== o);
      const favor = o.repeat ? FAVOR.betterRepeat : FAVOR.better;
      s.right += 1;
      s.boosts[o.who] = g.s.clock.day + BOOST_DAYS;
      s.betterToday = [...s.betterToday.filter((x) => x !== o.who), o.who];
      g.earn('s6', 'better', `${nameOf(o.who)}${SYM_TEXT[c.symptom]}好了，又来订场`, BOOST_FEE);
      g.log({
        f: 's6',
        key: 'better',
        text: `${nameOf(o.who)}：${SYM_TEXT[c.symptom]}好了，"${REM_TEXT[o.remedy as Remedy]}"开对了`,
        who: o.who,
        favor,
        cash: BOOST_FEE,
      });
      g.emit({ f: 's6', type: 'better', data: { who: o.who, case: o.case, favor } });
      learn(g, s, c, o.who, 'teodora');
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
    const gossip = gossipOf(o.who);
    learn(g, s, c, o.who, 'teodora');
    if (o.fee) g.earn('s6', 'refund', `${nameOf(o.who)}回来更疼，退钱`, -o.fee);
    g.earn('s6', 'cancel', `${nameOf(o.who)}疼得打不了，这几天的场退了`, -CANCEL_FEE);
    g.repDelta(-1);
    if (o.repeat) {
      // 复诊又开错：他不再信你，去别处了
      g.log({
        f: 's6',
        key: 'giveup',
        text: `${nameOf(o.who)}又疼了，说再也不来穿线台（是${c.cause}）`,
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
      text: `${nameOf(o.who)}回来了：${SYM_TEXT[c.symptom]}更厉害了（上回开的"${REM_TEXT[o.remedy as Remedy]}"，其实是${c.cause}）`,
      who: o.who,
      cash: o.fee ? -o.fee : undefined,
      favor: FAVOR.comeback,
    });
    g.emit({ f: 's6', type: 'comeback', data: { who: o.who, case: o.case, favor: FAVOR.comeback, gossip } });
    arrive(g, s, o.who, c, true, { remedy: o.remedy as Remedy, seen: o.seen });
  }
}

function giveUpWaiting(g: Game, s: S6State) {
  const v = s.visit;
  if (!v) return;
  g.log({ f: 's6', key: 'left', text: `${nameOf(v.who)}等不到人，拿着拍子走了`, who: v.who, favor: FAVOR.left });
  g.emit({ f: 's6', type: 'left', data: { who: v.who, favor: FAVOR.left } });
  done(g, s);
}
function queueLeaves(g: Game, s: S6State) {
  const w = s.waiting;
  if (!w) return;
  s.waiting = null;
  g.log({ f: 's6', key: 'left', text: `${nameOf(w.who)}在窗口等不及，走了`, who: w.who, favor: FAVOR.left });
  g.emit({ f: 's6', type: 'left', data: { who: w.who, favor: FAVOR.left, queued: true } });
}

export const S6: FeatureDef<S6State> = {
  id: 's6',
  init(g) {
    provideS6(g);
    return initState();
  },
  tick(g, s0) {
    const s = st(g);
    void s0;
    const { day, minute } = g.s.clock;
    settleOutcomes(g, s);
    const now = nowAbs(g);
    // 窗口等着的那位等不及了
    if (s.waiting && (now >= s.waiting.until || minute >= GIVE_UP)) queueLeaves(g, s);
    // 等太久的病人走了
    if (s.visit && minute >= GIVE_UP) giveUpWaiting(g, s);
    // 新病人（正在看别人就排在窗口）
    if (!s.waiting && now >= absOf(s.next) && minute >= OPEN && minute <= LAST_IN) {
      if (s.newToday < NEW_CAP) {
        spawnVisit(g);
        if (s.visit && !s.waiting) scheduleNext(g, s, now);
      } else s.next = { day: day + 1, minute: OPEN + 30 };
    }
    // 设施故障
    if (!s.fault && now >= absOf(s.nextFault) && minute >= 8 * 60 && minute <= 19 * 60) {
      breakThing(g);
      const r = g.rng('s6.fault-at');
      s.nextFault = { day: day + 1 + (r() < 0.35 ? 1 : 0), minute: 9 * 60 + Math.floor(r() * 8 * 60) };
    }
  },
  close(g) {
    const s = st(g);
    // 收盘还在等的病人：走了
    if (s.waiting) queueLeaves(g, s);
    if (s.visit) giveUpWaiting(g, s);
    // 打得顺的人：来得勤（收盘时 60% 多订了一场；见分晓那天已经订过）
    const day = g.s.clock.day;
    for (const [who, until] of Object.entries(s.boosts)) {
      if (until < day) {
        delete s.boosts[who];
        continue;
      }
      if (s.betterToday.includes(who)) continue;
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
  dawn(g) {
    const s = st(g);
    s.newToday = 0;
    s.handToday = 0;
    s.betterToday = [];
  },
};

/** 查询（别的玩法用）：init 里 provide（读档时 core 也调 init） */
export function provideS6(g: Game): void {
  g.provide('s6.visit', () => st(g).visit);
  g.provide('s6.waiting', () => st(g).waiting);
  g.provide('s6.boost', (who: string) => (st(g).boosts[who] ?? 0) >= g.s.clock.day);
  g.provide('s6.fault', () => st(g).fault);
}

export { REM_TEXT, SYM_TEXT, THING_TEXT };
