// 球员门诊（CLINIC-PLAY）：取代穿线台 S6 的纯状态机（分图 clubvista 里挂；clubwalk.html 照旧是 S6）。
// 照《大脚怪》医生的一天：叫号 → 病人来（他在等候区坐着，头上 "!"）→ 对话 / 看 / 带去房间测 / 问老教练的平板 → 去器材库拿东西 / 穿线机改 /
// 理疗床 / 说一句 → 他当面一句 + 一张支票（存了才变成钱）→ 第二天道谢（经验上小黑板）或者回来更糟（复诊揭晓，赔钱）。
// 急的：场边有人中暑 / 抽筋，头上体力条在掉，要赶快拿冰袋 + 电解质。熟了老教练送东西；下班前他问"要我接手吗？"。
// 说明：docs/lab/2026-11-26-stier/clinic-play.md。病例表 clinic-cases.ts。
//
// 好感在演员表里（不在游戏状态里）：这里只把"该变多少"放进事件的 data.favor，演出层收到事件调 cast.nudge。
// 事件（f 'clinic'）：arrive { n, who, case, repeat, call } · queue { who, call } · probe { who, probe } · enter { who, next, settled }
//   · give { who, case, give, right, cheque } · home { who } · left { who, queued? } · better { who, case } · comeback { who, case, harm, giveUp? }
//   · lesson { case, who } · tier { tier } · urgent { n, who, kind } · aid { who, item, done } · urgent-done { who, cheque } · urgent-lost { who }
//   · offer { n }（老教练问要不要接手）· handover { n, cheque } · deposit { n, amount } · told
// 命令（演出层调）：probe、enter（平板）、advise（平板现在会说什么，不改状态）、treat、sendHome、aid、takeOffer / declineOffer、deposit、tell
import { CAST } from '../cast';
import {
  BASE_FEE,
  CASE_BY_ID,
  CASES,
  type CaseDef,
  GIVE_FEE,
  type Give,
  type Item,
  type Probe,
  probeKey,
  type RacketFacts,
  type Symptom,
  TESTS,
  type Test,
  URGENT,
  type UrgentKind,
} from './clinic-cases';
import type { FeatureDef, Game } from './core';

export * from './clinic-cases';

/** 一位病人（这一次来） */
export interface Visit {
  /** 第几位（从 1 数；叫号牌上的号 = CALL0 + n） */
  n: number;
  who: string;
  case: string;
  /** 这一次查得到的拍子（磅数有 ±1 的出入） */
  facts: RacketFacts;
  /** 查过的（对话、看、三个房间） */
  seen: Probe[];
  /** 输进平板的 */
  entered: Probe[];
  /** 复诊（上回给错了，回来更糟） */
  repeat: boolean;
  /** 上回给的、上回查过的（复诊揭晓的那张纸） */
  prev?: Give;
  prevSeen?: Probe[];
  /** 来的时刻（绝对分钟） */
  at: number;
}

/** 坐在等候区排着的（还没轮到） */
export interface Waiting {
  n: number;
  who: string;
  case: string;
  at: number;
  until: number;
}

export interface Outcome {
  who: string;
  case: string;
  give: Give;
  right: boolean;
  /** 支票上的数（错了要退） */
  cheque: number;
  /** 见分晓的时刻（绝对分钟） */
  due: number;
  repeat: boolean;
  seen: Probe[];
}

export interface Urgent {
  n: number;
  who: string;
  kind: UrgentKind;
  since: number;
  until: number;
  got: Item[];
}

export interface Cheque {
  n: number;
  who: string;
  amount: number;
  day: number;
}

export interface ClinicState {
  visit: Visit | null;
  waiting: Waiting[];
  /** 下一位什么时候来（绝对分钟） */
  next: number;
  newToday: number;
  outcomes: Outcome[];
  /** 攒着的支票（存了才变成钱） */
  cheques: Cheque[];
  urgent: Urgent | null;
  /** 今天的急病人什么时候来（绝对分钟；0 = 今天没有） */
  urgentAt: number;
  right: number;
  wrong: number;
  hurt: number;
  /** 小黑板上的经验（病例 id，按学到的先后） */
  lessons: string[];
  /** 熟练档（开对 3 个 → 1：老教练送秒表；7 个 → 2：送工牌、诊费 ×1.5） */
  tier: number;
  /** 规则只说一次（第一次进门诊，老教练当面一句） */
  told: boolean;
  /** 今天问过"要我接手吗"了 */
  offered: number;
  /** 正在问 */
  offer: boolean;
  seq: number;
  recent: string[];
  history: { day: number; who: string; case: string; give: Give | 'hand'; right: boolean | null }[];
}

// ── 数 ────────────────────────────────────────────────────────────────────────
/** 门诊开的时间（9:00 开始叫号，17:00 以后不再来新的；18:00 还没看的走了） */
export const OPEN = 9 * 60;
export const LAST_IN = 17 * 60;
export const GIVE_UP = 18 * 60;
/** 叫号牌上的号从这里接着往上数（叫号牌原来停在 37） */
export const CALL0 = 37;
/** 每天最多几位新病人（复诊另算） */
export const NEW_CAP = 4;
/** 两位之间隔多久来（游戏分钟） */
export const GAP = [60, 110] as const;
/** 等候区最多坐几位、坐多久就走 */
export const QUEUE_MAX = 2;
export const QUEUE_PATIENCE = 40;
/** 好感（演出层按事件的 favor 调 cast.nudge） */
export const FAVOR = { give: 0.3, better: 1.0, comeback: -2.0, harm: -3.0, left: -0.3, home: -0.2, aid: 1.5 };
/** 给错了：他回来更糟（支票退掉）+ 这几天的场退了；把人弄伤了再赔一笔 */
export const CANCEL_FEE = 20;
export const INJURY_FEE = 150;
/** 急的：救下来的支票、没赶上（被人扶走了）声望 −1 */
export const AID_CHEQUE = 60;
/** 老教练接手：剩下的每一位按诊费的一半给你（他自己看，不会错） */
export const HAND_SHARE = 0.5;
/** 下班前问"要我接手吗？"的时刻 */
export const OFFER_AT = 17 * 60 + 30;
/** 熟练：开对几个升一档 */
export const TIER_AT = [3, 7];
/**
 * 查一样 / 给一样大概花总监多少游戏分钟（1 真实秒 = 1 游戏分钟；演出里量的，对照测试和文档用）：对话 2、看 3；带他去房间测
 * （走过去 + 做那一幕）40；平板 5；去器材库拿（窗口 → 手册 → 货架 → 回来）25；穿线机 20；理疗床 10；说一句 2
 */
export const MIN = { talk: 2, look: 3, test: 40, tablet: 5, fetch: 25, stringer: 20, bed: 10, say: 2 };

const nameOf = (id: string) => CAST.get(id)?.nameZh ?? id;
export const nowAbs = (g: Game) => g.s.clock.day * 1440 + g.s.clock.minute;
export const chequeOf = (give: Give, tier: number) => Math.round((BASE_FEE + GIVE_FEE[give]) * (tier >= 2 ? 1.5 : 1));

export const SYM_TEXT: Record<Symptom, string> = {
  elbow: '手肘疼',
  long: '球老出底线',
  buzz: '拍子震手',
  snap: '线老断',
  gas: '打两局就喘',
};
export const GIVE_TEXT: Record<Give, string> = {
  lower: '降磅',
  raise: '加磅',
  soft: '换软线',
  poly: '换硬线',
  damp: '装避震器',
  grip: '缠手胶',
  sleeve: '护肘',
  tape: '肌贴',
  wrap: '护腕',
  ice: '冰袋',
  salts: '电解质',
  towel: '毛巾',
  physio: '理疗床',
  lesson: '去上课',
  rest: '回家歇着',
};

function initState(): ClinicState {
  return {
    visit: null,
    waiting: [],
    // 第 1 天 9:20 来第一位
    next: 1440 + OPEN + 20,
    newToday: 0,
    outcomes: [],
    cheques: [],
    urgent: null,
    urgentAt: 1440 + 13 * 60 + 30,
    right: 0,
    wrong: 0,
    hurt: 0,
    lessons: [],
    tier: 0,
    told: false,
    offered: 0,
    offer: false,
    seq: 0,
    recent: [],
    history: [],
  };
}

const st = (g: Game): ClinicState => g.st<ClinicState>('clinic');

export function caseOf(v: { case: string }): CaseDef {
  return CASE_BY_ID[v.case] ?? CASES[0];
}

/** 线索（演出层按它画那一幕、挑字） */
export type Clue =
  | { probe: 'talk'; talk: CaseDef['talk']; symptom: Symptom }
  | { probe: 'look'; look: CaseDef['look'] }
  | { probe: 'video'; swing: CaseDef['video'] }
  | { probe: 'fit'; fit: CaseDef['fit'] }
  | { probe: 'check'; facts: RacketFacts };

export function clueOf(v: Visit, p: Probe): Clue {
  const c = caseOf(v);
  switch (p) {
    case 'talk':
      return { probe: 'talk', talk: c.talk, symptom: c.symptom };
    case 'look':
      return { probe: 'look', look: c.look };
    case 'video':
      return { probe: 'video', swing: c.video };
    case 'fit':
      return { probe: 'fit', fit: c.fit };
    case 'check':
      return { probe: 'check', facts: v.facts };
  }
}

/** 按某几样查到的，同一个症状里还剩哪几种可能 */
export function candidatesBy(c: CaseDef, known: readonly Probe[]): CaseDef[] {
  return CASES.filter((x) => x.symptom === c.symptom && known.every((p) => probeKey(x, p) === probeKey(c, p)));
}
export function candidates(v: Visit): CaseDef[] {
  return candidatesBy(caseOf(v), v.seen);
}

/**
 * 老教练的平板（"虚拟医生"）：按输进去的东西，**只说下一步，永远不说是什么问题、给什么**（用户 2026-11-29 定：
 * 说出答案就违反"别把答案写出来"）。剩一种可能了 = settled：平板只说"该你拿主意了"，给什么玩家自己定。不改状态。
 *   next = 'talk'（先问问他）/ 'look'（看看他）/ 一个房间 / null（settled：查够了）
 */
export interface Advice {
  next: Probe | null;
  /** 输进去的东西已经够分出是哪一种了（平板只说"该你拿主意了"） */
  settled: boolean;
  /** 有查过、还没输进去的 */
  fresh: Probe[];
}
export function advise(v: Visit): Advice {
  const c = caseOf(v);
  const fresh = v.seen.filter((p) => !v.entered.includes(p));
  if (!v.entered.includes('talk')) return { next: 'talk', settled: false, fresh };
  const left = candidatesBy(c, v.entered);
  if (left.length <= 1) return { next: null, settled: true, fresh };
  if (!v.entered.includes('look')) return { next: 'look', settled: false, fresh };
  // 第一个能把剩下的分开的房间（分得最开的先）
  let best: Test | null = null;
  let bestN = 0;
  for (const t of TESTS) {
    if (v.entered.includes(t)) continue;
    const n = new Set(left.map((x) => probeKey(x, t))).size;
    if (n > bestN) {
      best = t;
      bestN = n;
    }
  }
  if (best && bestN > 1) return { next: best, settled: false, fresh };
  // 都查过了还分不开（表里不会有）：也只说该你拿主意了
  return { next: null, settled: true, fresh };
}

// ── 病人从哪来 ────────────────────────────────────────────────────────────────

/** 打网球的场景（病人至少有一个"家"在这里） */
const TENNIS_SCENES: readonly string[] = ['clubcourts', 'clubclay', 'clubstadium'];
/** 能来门诊的人：有名有姓、打网球的大人会员 */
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

function pick<T>(g: Game, stream: string, xs: readonly T[]): T {
  return xs[Math.floor(g.rng(stream)() * xs.length) % xs.length];
}

function factsFor(g: Game, c: CaseDef): RacketFacts {
  const r = g.rng('clinic.facts');
  const f: RacketFacts = { ...c.racket };
  const lbs = f.lbs + Math.floor(r() * 3) - 1;
  const mark = (x: number) => (x >= 58 ? 1 : x <= 47 ? -1 : 0);
  if (mark(lbs) === mark(f.lbs)) f.lbs = lbs;
  return f;
}

function busyIds(s: ClinicState): Set<string> {
  return new Set(
    [s.visit?.who, s.urgent?.who, ...s.waiting.map((w) => w.who), ...s.outcomes.map((o) => o.who)].filter(
      (x): x is string => !!x,
    ),
  );
}
function pickPatient(g: Game, s: ClinicState): string | null {
  const busy = busyIds(s);
  const pool = patientPool().filter((id) => !s.recent.includes(id) && !busy.has(id));
  const from = pool.length ? pool : patientPool().filter((id) => !busy.has(id));
  return from.length ? pick(g, 'clinic.who', from) : null;
}

function schedule(g: Game, s: ClinicState) {
  const r = g.rng('clinic.gap');
  let t = nowAbs(g) + GAP[0] + Math.floor(r() * (GAP[1] - GAP[0]));
  const day = Math.floor(t / 1440);
  const min = t - day * 1440;
  if (min > LAST_IN) t = (day + 1) * 1440 + OPEN + 10 + Math.floor(r() * 50);
  else if (min < OPEN) t = day * 1440 + OPEN + Math.floor(r() * 40);
  s.next = t;
}

function seat(
  g: Game,
  s: ClinicState,
  w: Waiting,
  repeat: boolean,
  prev?: { give: Give; seen: Probe[] },
  queued = false,
) {
  const c = CASE_BY_ID[w.case] ?? CASES[0];
  s.visit = {
    n: w.n,
    who: w.who,
    case: c.id,
    facts: factsFor(g, c),
    seen: [],
    entered: [],
    repeat,
    prev: prev?.give,
    prevSeen: prev?.seen,
    at: nowAbs(g),
  };
  s.recent = [w.who, ...s.recent.filter((x) => x !== w.who)].slice(0, 8);
  g.emit({ f: 'clinic', type: 'arrive', data: { n: w.n, who: w.who, case: c.id, repeat, queued, call: CALL0 + w.n } });
}

/** 来一位（到点 tick 调；测试、调试也能直接调）：没人在看 → 直接轮到他；有人在看 → 坐在等候区排着。返回他，没人能来 = null */
export function spawnVisit(g: Game, o: { who?: string; case?: string } = {}): string | null {
  const s = st(g);
  if (s.visit && s.waiting.length >= QUEUE_MAX) return null;
  const who = o.who ?? pickPatient(g, s);
  if (!who) return null;
  const c = o.case ? CASE_BY_ID[o.case] : pick(g, 'clinic.case', CASES);
  if (!c) return null;
  s.newToday += 1;
  s.seq += 1;
  const now = nowAbs(g);
  const w: Waiting = { n: s.seq, who, case: c.id, at: now, until: now + QUEUE_PATIENCE };
  if (s.visit) {
    s.waiting.push(w);
    g.emit({ f: 'clinic', type: 'queue', data: { n: w.n, who, case: c.id, call: CALL0 + w.n } });
    return who;
  }
  seat(g, s, w, false);
  return who;
}

/** 看完一位：等候区排着的下一位接上来 */
function next(g: Game, s: ClinicState) {
  s.visit = null;
  const w = s.waiting.shift();
  if (w) seat(g, s, w, false, undefined, true);
}

// ── 命令 ────────────────────────────────────────────────────────────────────────

export function visit(g: Game): Visit | null {
  return st(g).visit;
}
export function waiting(g: Game): readonly Waiting[] {
  return st(g).waiting;
}
export function urgent(g: Game): Urgent | null {
  return st(g).urgent;
}
export function cheques(g: Game): readonly Cheque[] {
  return st(g).cheques;
}

/** 查一样（对话、看、一个房间）→ 线索。同一样查第二次不重复记 */
export function probe(g: Game, p: Probe): Clue | null {
  const v = st(g).visit;
  if (!v) return null;
  if (!v.seen.includes(p)) {
    v.seen.push(p);
    g.emit({ f: 'clinic', type: 'probe', data: { who: v.who, probe: p } });
  }
  return clueOf(v, p);
}

/** 把查到的输进平板（items 不给 = 查过的全输）→ 平板说的 */
export function enter(g: Game, items?: readonly Probe[]): Advice | null {
  const v = st(g).visit;
  if (!v) return null;
  for (const p of items ?? v.seen) if (v.seen.includes(p) && !v.entered.includes(p)) v.entered.push(p);
  const a = advise(v);
  g.emit({ f: 'clinic', type: 'enter', data: { who: v.who, next: a.next, settled: a.settled } });
  return a;
}

export interface Treat {
  who: string;
  case: string;
  give: Give;
  right: boolean;
  cheque: number;
  repeat: boolean;
}

/** 给他（东西 / 穿线机 / 理疗床 / 一句话）：对错这时就定了，他要过一两天才知道；当下他说一句好话、一张支票 */
export function treat(g: Game, give: Give): Treat | null {
  const s = st(g);
  const v = s.visit;
  if (!v) return null;
  const c = caseOf(v);
  const right = give === c.cure;
  // 复诊不收钱（上回的退了）
  const cheque = v.repeat ? 0 : chequeOf(give, s.tier);
  const day = g.s.clock.day;
  if (cheque) s.cheques.push({ n: v.n, who: v.who, amount: cheque, day });
  // 对的：第二天上午见分晓；错的：两天后回来（复诊又错了：他不再来）
  const due = right
    ? (day + 1) * 1440 + OPEN + 15 + ((v.n * 53) % 150)
    : (day + 2) * 1440 + OPEN + 25 + ((v.n * 37) % 240);
  s.outcomes.push({ who: v.who, case: c.id, give, right, cheque, due, repeat: v.repeat, seen: [...v.seen] });
  s.history = [...s.history, { day, who: v.who, case: c.id, give, right }].slice(-30);
  g.log({
    f: 'clinic',
    key: 'give',
    text: `${nameOf(v.who)}说${SYM_TEXT[c.symptom]}，给了"${GIVE_TEXT[give]}"`,
    who: v.who,
    favor: FAVOR.give,
  });
  g.emit({ f: 'clinic', type: 'give', data: { who: v.who, case: c.id, give, right, cheque, favor: FAVOR.give } });
  const out = { who: v.who, case: c.id, give, right, cheque, repeat: v.repeat };
  next(g, s);
  return out;
}

/** 让他走（不给东西）：没有支票，他有点失望 */
export function sendHome(g: Game): boolean {
  const s = st(g);
  const v = s.visit;
  if (!v) return false;
  g.log({ f: 'clinic', key: 'home', text: `${nameOf(v.who)}没拿到什么就回去了`, who: v.who, favor: FAVOR.home });
  g.emit({ f: 'clinic', type: 'home', data: { who: v.who, favor: FAVOR.home } });
  next(g, s);
  return true;
}

/** 规则只说一次：第一次进门诊，老教练当面一句（演出层说完调它） */
export function tell(g: Game): boolean {
  const s = st(g);
  if (s.told) return false;
  s.told = true;
  g.emit({ f: 'clinic', type: 'told' });
  return true;
}

/** 急的：给他一样（冰袋 / 电解质）。两样都给到 = 救下来，一张支票 */
export function aid(g: Game, item: Item): { done: boolean; ok: boolean } | null {
  const s = st(g);
  const u = s.urgent;
  if (!u) return null;
  const need = URGENT[u.kind].needs;
  const ok = need.includes(item) && !u.got.includes(item);
  if (ok) u.got.push(item);
  const done = need.every((x) => u.got.includes(x));
  g.emit({ f: 'clinic', type: 'aid', data: { who: u.who, item, ok, done } });
  if (done) {
    const cheque = AID_CHEQUE;
    s.cheques.push({ n: u.n, who: u.who, amount: cheque, day: g.s.clock.day });
    g.repDelta(1);
    g.log({
      f: 'clinic',
      key: 'aid',
      text: `${nameOf(u.who)}在场边${u.kind === 'heat' ? '中暑' : '抽筋'}，救下来了`,
      who: u.who,
      favor: FAVOR.aid,
    });
    g.emit({ f: 'clinic', type: 'urgent-done', data: { who: u.who, cheque, favor: FAVOR.aid } });
    s.urgent = null;
  }
  return { done, ok };
}

/** 急病人来一位（tick 到点调；测试、调试也能直接调） */
export function spawnUrgent(g: Game, o: { who?: string; kind?: UrgentKind } = {}): Urgent | null {
  const s = st(g);
  if (s.urgent) return null;
  const who = o.who ?? pickPatient(g, s);
  if (!who) return null;
  const kind = o.kind ?? (g.rng('clinic.urgent')() < 0.5 ? 'heat' : 'cramp');
  const now = nowAbs(g);
  s.seq += 1;
  s.urgent = { n: s.seq, who, kind, since: now, until: now + URGENT[kind].minutes, got: [] };
  g.emit({ f: 'clinic', type: 'urgent', data: { n: s.seq, who, kind } });
  return s.urgent;
}

/** 体力条还剩多少（1 满 → 0 空） */
export function urgentLeft(g: Game): number {
  const u = st(g).urgent;
  if (!u) return 0;
  return Math.max(0, Math.min(1, (u.until - nowAbs(g)) / (u.until - u.since)));
}

/** 老教练接手：剩下的（正在看的 + 等候区的）都交给他，每位按诊费的一半给你一张支票 */
export function takeOffer(g: Game): number {
  const s = st(g);
  s.offer = false;
  const all = [...(s.visit ? [s.visit] : []), ...s.waiting];
  let total = 0;
  for (const w of all) {
    const c = CASE_BY_ID[w.case] ?? CASES[0];
    const amount = Math.round(chequeOf(c.cure, s.tier) * HAND_SHARE);
    total += amount;
    s.cheques.push({ n: w.n, who: w.who, amount, day: g.s.clock.day });
    s.history = [
      ...s.history,
      { day: g.s.clock.day, who: w.who, case: c.id, give: 'hand' as const, right: null },
    ].slice(-30);
  }
  s.visit = null;
  s.waiting = [];
  g.log({ f: 'clinic', key: 'handover', text: `下班前老教练接手了剩下的 ${all.length} 位` });
  g.emit({ f: 'clinic', type: 'handover', data: { n: all.length, cheque: total } });
  return total;
}
export function declineOffer(g: Game): void {
  st(g).offer = false;
}

/** 存支票（会所前台）：攒着的（或者 n 这几张）变成俱乐部的钱。返回存了多少 */
export function deposit(g: Game, ns?: readonly number[]): number {
  const s = st(g);
  const take = s.cheques.filter((c) => !ns || ns.includes(c.n));
  if (!take.length) return 0;
  s.cheques = s.cheques.filter((c) => !take.includes(c));
  let sum = 0;
  for (const c of take) {
    sum += c.amount;
    g.earn('clinic', 'cheque', '门诊的支票', c.amount);
  }
  g.emit({ f: 'clinic', type: 'deposit', data: { n: take.length, amount: sum } });
  return sum;
}

// ── 小黑板 ──────────────────────────────────────────────────────────────────────

function learn(g: Game, s: ClinicState, c: CaseDef, who: string) {
  if (s.lessons.includes(c.id)) return;
  s.lessons.push(c.id);
  g.emit({ f: 'clinic', type: 'lesson', data: { case: c.id, who } });
}
/** 小黑板上的经验（新的在前） */
export function lessons(g: Game): CaseDef[] {
  return [...st(g).lessons]
    .reverse()
    .map((id) => CASE_BY_ID[id])
    .filter((c): c is CaseDef => !!c);
}

// ── 时间 ────────────────────────────────────────────────────────────────────────

function settle(g: Game, s: ClinicState) {
  const now = nowAbs(g);
  const m = g.s.clock.minute;
  for (const o of [...s.outcomes]) {
    if (o.due > now) continue;
    const c = CASE_BY_ID[o.case] ?? CASES[0];
    if (o.right) {
      s.outcomes = s.outcomes.filter((x) => x !== o);
      s.right += 1;
      g.log({
        f: 'clinic',
        key: 'better',
        text: `${nameOf(o.who)}：${SYM_TEXT[c.symptom]}好了，"${GIVE_TEXT[o.give]}"给对了`,
        who: o.who,
        favor: FAVOR.better,
      });
      g.emit({ f: 'clinic', type: 'better', data: { who: o.who, case: o.case, favor: FAVOR.better } });
      learn(g, s, c, o.who);
      const tier = TIER_AT.filter((n) => s.right >= n).length;
      if (tier > s.tier) {
        s.tier = tier;
        g.emit({ f: 'clinic', type: 'tier', data: { tier } });
      }
      continue;
    }
    // 给错了：他回来更糟（门诊开着、没在看别人的时候）
    if (s.visit || m < OPEN || m > LAST_IN) continue;
    s.outcomes = s.outcomes.filter((x) => x !== o);
    s.wrong += 1;
    const harm = !!c.harm?.includes(o.give);
    learn(g, s, c, o.who);
    if (o.cheque) g.earn('clinic', 'refund', `${nameOf(o.who)}回来更厉害了，退支票`, -o.cheque);
    g.earn('clinic', 'cancel', `${nameOf(o.who)}打不了，这几天的场退了`, -CANCEL_FEE);
    if (harm) {
      s.hurt += 1;
      g.earn('clinic', 'injury', `${nameOf(o.who)}伤得更重了，医药费我们出`, -INJURY_FEE);
    }
    g.repDelta(-1);
    const favor = harm ? FAVOR.harm : FAVOR.comeback;
    if (o.repeat) {
      g.log({
        f: 'clinic',
        key: 'giveup',
        text: `${nameOf(o.who)}又不行了，说再也不来门诊（是${c.cause}）`,
        who: o.who,
        favor,
      });
      g.emit({ f: 'clinic', type: 'comeback', data: { who: o.who, case: o.case, harm, favor, giveUp: true } });
      continue;
    }
    g.log({
      f: 'clinic',
      key: 'comeback',
      text: `${nameOf(o.who)}回来了：${SYM_TEXT[c.symptom]}更厉害了（上回给的"${GIVE_TEXT[o.give]}"，其实是${c.cause}）`,
      who: o.who,
      favor,
    });
    g.emit({ f: 'clinic', type: 'comeback', data: { who: o.who, case: o.case, harm, favor } });
    s.seq += 1;
    seat(g, s, { n: s.seq, who: o.who, case: c.id, at: now, until: now + QUEUE_PATIENCE }, true, {
      give: o.give,
      seen: o.seen,
    });
  }
}

function tickQueue(g: Game, s: ClinicState) {
  const now = nowAbs(g);
  const m = g.s.clock.minute;
  for (const w of [...s.waiting])
    if (now >= w.until || m >= GIVE_UP) {
      s.waiting = s.waiting.filter((x) => x !== w);
      g.log({ f: 'clinic', key: 'left', text: `${nameOf(w.who)}在等候区等不及，走了`, who: w.who, favor: FAVOR.left });
      g.emit({ f: 'clinic', type: 'left', data: { who: w.who, favor: FAVOR.left, queued: true } });
    }
  const v = s.visit;
  if (v && m >= GIVE_UP) {
    g.log({ f: 'clinic', key: 'left', text: `${nameOf(v.who)}等到下班没人管，走了`, who: v.who, favor: FAVOR.left });
    g.emit({ f: 'clinic', type: 'left', data: { who: v.who, favor: FAVOR.left } });
    next(g, s);
  }
}

export const CLINIC: FeatureDef<ClinicState> = {
  id: 'clinic',
  init(g) {
    provideClinic(g);
    return initState();
  },
  tick(g) {
    const s = st(g);
    const now = nowAbs(g);
    const m = g.s.clock.minute;
    settle(g, s);
    tickQueue(g, s);
    // 新病人
    if (now >= s.next && m >= OPEN && m <= LAST_IN) {
      if (s.newToday < NEW_CAP && !(s.visit && s.waiting.length >= QUEUE_MAX)) spawnVisit(g);
      schedule(g, s);
    }
    // 急的：今天的那一位
    if (s.urgentAt && now >= s.urgentAt && !s.urgent) {
      s.urgentAt = 0;
      if (m >= OPEN && m <= LAST_IN) spawnUrgent(g);
    }
    if (s.urgent && now >= s.urgent.until) {
      const u = s.urgent;
      s.urgent = null;
      g.repDelta(-1);
      g.log({
        f: 'clinic',
        key: 'urgent-lost',
        text: `${nameOf(u.who)}在场边${u.kind === 'heat' ? '中暑' : '抽筋'}，没人管，被扶回家了`,
        who: u.who,
      });
      g.emit({ f: 'clinic', type: 'urgent-lost', data: { who: u.who } });
    }
    // 下班前老教练问要不要接手（还有人在等的话）
    const day = g.s.clock.day;
    if (m >= OFFER_AT && m < GIVE_UP && s.offered < day && (s.visit || s.waiting.length)) {
      s.offered = day;
      s.offer = true;
      g.emit({ f: 'clinic', type: 'offer', data: { n: (s.visit ? 1 : 0) + s.waiting.length } });
    }
  },
  close(g) {
    const s = st(g);
    s.offer = false;
    tickQueue(g, s);
  },
  dawn(g) {
    const s = st(g);
    s.newToday = 0;
    const day = g.s.clock.day;
    // 隔天一位急的（下午 1–4 点之间）
    const r = g.rng('clinic.urgent-at');
    s.urgentAt = r() < 0.5 ? day * 1440 + 13 * 60 + Math.floor(r() * 180) : 0;
  },
};

/** 查询（别的玩法用）：init 里 provide */
export function provideClinic(g: Game): void {
  g.provide('clinic.visit', () => st(g).visit);
  g.provide('clinic.urgent', () => st(g).urgent);
}
