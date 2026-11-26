// S8 集结任务（选举的翻版）：市政厅夜场灯听证会。子代理 RALLY 负责（山谷的镇子 + 像素界面）。说明：docs/lab/2026-11-26-stier/rally.md。
//
// 起因：球场灯按现在的许可 20:00 就关。第一次关灯那晚（20:00），一个会员来找总监："灯能开晚点吗？"——接下来就开始集结。
// 四件事顺序随意、可以同时做，后天 19:00 市政厅开听证会：
//   1. 签名：找人签（握手那样按住、松在金色那段；握软了、捏疼了，这个人这回就不签）。好感高的人好签（金色那段宽）。
//   2. 立牌子：大门口的一摞牌子一次只拿 5 块，俱乐部 5 个牌位 + 镇上 5 个牌位，立完了回去补。
//   3. 请人出席作证：好感 ≥ 7 的人才答应，答应了欠他个人情（好感 −1）；那晚他真的坐在大厅里。
//   4. 登公告：报社登小广告（便宜、效果一般）或整版（贵）。
// 结果跟着完成度走，不是定死能赢（准则 3，不学大脚怪"永远赢一票"）：街坊里反对的人数开局随机，
// 支持度 − 反对 ≥ 0.55 灯开到 22:00；≥ 0.30 开到 21:00；不够 = 驳回，半年后才能再申请。总监那晚没去，支持度扣一截。
//
// 契约（README「跨玩法的事件和查询」）：
//   事件 s8/offer { asker }（有人来找）、s8/start { hearingDay }、s8/progress { task, n, of }、
//        s8/hearing { result: 'none' | '21' | '22', supporters, attended, favor, score, present, neighbors }
//   查询 's8.lightsUntil' () => minute | null   球场灯最晚开到几点（分钟）：没开过听证会 = 现在的许可 20:00
// 命令（演出层调）：setTown、accept、decline、sign、takeSigns、placeSign、pledge、postNotice、hold
// 纯：不 import three / DOM；随机只用 g.rng；好感在演员表（clubwalk/cast）里，演出层把当时的好感传进来，好感的变化放在事件里由演出层改。
import { CAST } from '../cast';
import type { FeatureDef, Game } from './core';

export type Verdict = 'none' | '21' | '22';
export type RallyTask = 'sign' | 'signs' | 'witness' | 'notice';
export type Phase = 'idle' | 'offer' | 'rally' | 'done' | 'cooldown';

/** 现在的许可：球场灯 20:00 关 */
export const BASE_UNTIL = 20 * 60;
/** 有人来找的时刻：第一次关灯那一刻 */
export const OFFER_AT = BASE_UNTIL;
/** 签名要多少个 */
export const SIGN_GOAL = 12;
/** 一次能拿几块牌子 */
export const CARRY = 5;
/** 牌位（名字；位置由演出层按锚点定：模拟只按名字引用位置） */
export const SLOT_IDS = [
  'club.gate',
  'club.plaza',
  'club.food',
  'club.pickle',
  'club.courts',
  'town.cityhall',
  'town.paper',
  'town.diner',
  'town.sports',
  'town.bank',
] as const;
export type SlotId = (typeof SLOT_IDS)[number];
/** 作证要几个人、好感门槛、答应了欠的人情 */
export const WIT_GOAL = 4;
export const WIT_FAVOR = 7;
export const PLEDGE_COST = 1;
/** 登公告：1 = 小广告，2 = 整版 */
export const NOTICE = [
  { tier: 1, price: 80, k: 0.6 },
  { tier: 2, price: 240, k: 1 },
] as const;
/** 听证会：开始集结后的第几天、几点开、几点散（总监没去就按没去算） */
export const HEARING_AFTER = 2;
export const HEARING_AT = 19 * 60;
export const HEARING_END = 21 * 60;
/** 驳回后多少天才能再申请（半年） */
export const RETRY_DAYS = 180;
/** 不接：几天以后再有人来找 */
export const DECLINE_DAYS = 7;
/** 结果的门槛（支持度 − 反对） */
export const WIN_22 = 0.55;
export const WIN_21 = 0.3;
/** 四件事的权重（加起来 1）；没到场扣多少 */
export const WEIGHT = { sign: 0.3, signs: 0.2, witness: 0.35, notice: 0.15 } as const;
export const ABSENT = 0.15;
/** 灯每晚多开一小时，夜场多收多少（电费已经扣了） */
export const NIGHT_PER_HOUR = 70;

export interface HearingResult {
  day: number;
  result: Verdict;
  /** 支持度 − 反对 */
  score: number;
  support: number;
  oppose: number;
  present: boolean;
  /** 那晚坐在大厅里的人（演员表 id：到场的证人 + 签了名的会员） */
  supporters: string[];
  /** 到场作证的 */
  attended: string[];
  neighbors: number;
  /** 好感的变化（演出层改演员表） */
  favor: { id: string; d: number; line: string }[];
}

export interface S8State {
  phase: Phase;
  /** 镇子在（山谷）：只有山谷开这条线（clubwalk 没有市政厅） */
  town: boolean;
  /** 来找总监的人 */
  asker: string | null;
  /** 最早第几天有人来找 */
  offerDay: number;
  startDay: number;
  hearingDay: number;
  /** 反对的街坊（开始集结时定） */
  neighbors: number;
  signed: string[];
  /** 这回不签了的（握软了、捏疼了） */
  refused: string[];
  /** 手里的牌子 */
  held: number;
  placed: SlotId[];
  pledged: string[];
  notice: 0 | 1 | 2;
  result: HearingResult | null;
  /** 球场灯最晚开到（分钟） */
  until: number;
}

const st = (g: Game) => g.st<S8State>('s8');

export const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

/** 能来找总监、能出席作证的会员（演员表里有名有姓的会员） */
export function askers(): string[] {
  return CAST.roster()
    .filter((p) => p.tier === 'named' && p.role === 'member')
    .map((p) => p.id);
}

/** 握手：金色那段 [lo, hi]（0..1 的力度）。好感越高越宽；镇上的生人按 4 算 */
export function gripZone(favor: number | null): [number, number] {
  const f = Math.max(0, Math.min(10, favor ?? 4));
  const w = 0.14 + 0.02 * f;
  const c = 0.7;
  return [c - w / 2, c + w / 2];
}

export function grade(grip: number, favor: number | null): 'ok' | 'soft' | 'hard' {
  const [lo, hi] = gripZone(favor);
  if (grip < lo) return 'soft';
  if (grip > hi) return 'hard';
  return 'ok';
}

/** 四件事各完成了多少（0..1） */
export function parts(s: Pick<S8State, 'signed' | 'placed' | 'notice'>, attended: number) {
  return {
    sign: Math.min(1, s.signed.length / SIGN_GOAL),
    signs: Math.min(1, s.placed.length / SLOT_IDS.length),
    witness: Math.min(1, attended / WIT_GOAL),
    notice: s.notice === 0 ? 0 : NOTICE[s.notice - 1].k,
  };
}

/** 支持度（四件事加权，没到场扣一截）、反对（街坊人数）、结果 */
export function judge(p: ReturnType<typeof parts>, present: boolean, neighbors: number) {
  const support =
    WEIGHT.sign * p.sign +
    WEIGHT.signs * p.signs +
    WEIGHT.witness * p.witness +
    WEIGHT.notice * p.notice -
    (present ? 0 : ABSENT);
  const oppose = 0.06 + 0.025 * neighbors;
  const score = Math.round((support - oppose) * 1000) / 1000;
  const result: Verdict = score >= WIN_22 ? '22' : score >= WIN_21 ? '21' : 'none';
  return { support: Math.round(support * 1000) / 1000, oppose: Math.round(oppose * 1000) / 1000, score, result };
}

const progress = (g: Game, task: RallyTask, n: number, of: number) =>
  g.emit({ f: 's8', type: 'progress', data: { task, n, of } });

/** 演出层挂上时调：这里有镇子（山谷）才开这条线 */
export function setTown(g: Game, on: boolean): void {
  st(g).town = on;
}

/** 换个来找的人（演出层挑总监身边的会员；不在 askers 里也行，要是演员表的人） */
export function setAsker(g: Game, id: string): void {
  const s = st(g);
  if (s.phase === 'offer') s.asker = id;
}

function offer(g: Game): void {
  const s = st(g);
  const list = askers();
  const r = g.rng('s8.asker')();
  s.asker = list.length ? list[Math.floor(r * list.length) % list.length] : null;
  s.phase = 'offer';
  g.emit({ f: 's8', type: 'offer', data: { asker: s.asker } });
}

/** 接下来：开始集结，后天 19:00 听证 */
export function accept(g: Game): boolean {
  const s = st(g);
  if (s.phase !== 'offer') return false;
  const day = g.s.clock.day;
  s.phase = 'rally';
  s.startDay = day;
  s.hearingDay = day + HEARING_AFTER;
  s.neighbors = 4 + Math.floor(g.rng('s8.neighbors')() * 6);
  s.signed = [];
  s.refused = [];
  s.held = 0;
  s.placed = [];
  s.pledged = [];
  s.notice = 0;
  s.result = null;
  const who = s.asker ? (CAST.get(s.asker)?.nameZh ?? s.asker) : '会员';
  g.log({
    f: 's8',
    key: 'start',
    text: `${who}想打夜场，总监答应去市政厅申请：第 ${s.hearingDay} 天 19:00 听证`,
    who: s.asker ?? undefined,
  });
  g.emit({ f: 's8', type: 'start', data: { hearingDay: s.hearingDay, asker: s.asker } });
  return true;
}

/** 不接：来找的人有点失望（好感由演出层扣），过几天再说 */
export function decline(g: Game): boolean {
  const s = st(g);
  if (s.phase !== 'offer') return false;
  s.phase = 'idle';
  s.offerDay = g.s.clock.day + DECLINE_DAYS;
  const who = s.asker ? (CAST.get(s.asker)?.nameZh ?? s.asker) : '会员';
  g.log({
    f: 's8',
    key: 'decline',
    text: `总监没接${who}的夜场请求：灯照旧 20:00 关`,
    who: s.asker ?? undefined,
    favor: -0.5,
  });
  return true;
}

export function canSign(g: Game, id: string): boolean {
  const s = st(g);
  return s.phase === 'rally' && !s.signed.includes(id) && !s.refused.includes(id);
}

/**
 * 签名：grip = 玩家按住松手时的力度（0..1，演出层按按住的时长算）；favor = 这个人现在的好感（镇上的生人给 null）。
 * 金色那段里 = 签了；软了 / 捏疼了 = 这回不签。返回结果（不能签 = null）
 */
export function sign(
  g: Game,
  id: string,
  grip: number,
  favor: number | null,
  name?: string,
): 'ok' | 'soft' | 'hard' | null {
  if (!canSign(g, id)) return null;
  const s = st(g);
  const r = grade(grip, favor);
  const who = name ?? CAST.get(id)?.nameZh ?? id;
  if (r === 'ok') {
    s.signed.push(id);
    g.log({
      f: 's8',
      key: 'sign',
      text: `${who}在请愿书上签了名（${s.signed.length}/${SIGN_GOAL}）`,
      who: CAST.get(id) ? id : undefined,
    });
    progress(g, 'sign', s.signed.length, SIGN_GOAL);
  } else {
    s.refused.push(id);
    g.log({
      f: 's8',
      key: 'refuse',
      text: `和${who}握手${r === 'soft' ? '软绵绵的' : '捏得太狠'}，这回没签`,
      who: CAST.get(id) ? id : undefined,
    });
  }
  return r;
}

/** 还没立的牌位数 */
export const slotsLeft = (s: S8State) => SLOT_IDS.length - s.placed.length;

/** 在大门口拿牌子：补到一次能拿的上限（不多于还没立的牌位）；返回拿了几块 */
export function takeSigns(g: Game): number {
  const s = st(g);
  if (s.phase !== 'rally') return 0;
  const want = Math.min(CARRY, slotsLeft(s)) - s.held;
  if (want <= 0) return 0;
  s.held += want;
  return want;
}

export function canPlace(g: Game, slot: SlotId): boolean {
  const s = st(g);
  return s.phase === 'rally' && s.held > 0 && !s.placed.includes(slot);
}

export function placeSign(g: Game, slot: SlotId): boolean {
  if (!canPlace(g, slot)) return false;
  const s = st(g);
  s.held -= 1;
  s.placed.push(slot);
  g.log({
    f: 's8',
    key: 'signs',
    text: `在${slot.startsWith('town') ? '镇上' : '俱乐部'}立了一块"夜场灯"牌子（${s.placed.length}/${SLOT_IDS.length}）`,
  });
  progress(g, 'signs', s.placed.length, SLOT_IDS.length);
  return true;
}

/**
 * 请他出席作证：好感 ≥ 7 才答应；答应了欠他个人情（好感 −1，事件里给演出层改）。
 * 返回 'yes' | 'no'（好感不够） | null（不能问：没在集结、已经答应过）
 */
export function pledge(g: Game, id: string, favor: number): 'yes' | 'no' | null {
  const s = st(g);
  if (s.phase !== 'rally' || s.pledged.includes(id)) return null;
  const who = CAST.get(id)?.nameZh ?? id;
  if (favor < WIT_FAVOR) return 'no';
  s.pledged.push(id);
  g.log({ f: 's8', key: 'witness', text: `${who}答应听证会那晚来作证（欠他个人情）`, who: id, favor: -PLEDGE_COST });
  progress(g, 'witness', s.pledged.length, WIT_GOAL);
  return 'yes';
}

/** 登公告（报社）：1 小广告、2 整版；只升不降，补差价 */
export function postNotice(g: Game, tier: 1 | 2): boolean {
  const s = st(g);
  if (s.phase !== 'rally' || tier <= s.notice) return false;
  const price = NOTICE[tier - 1].price - (s.notice ? NOTICE[s.notice - 1].price : 0);
  if (g.s.cash < price) return false;
  s.notice = tier;
  g.earn('s8', `notice.${tier}`, tier === 2 ? '报纸整版 · 听证公告' : '报纸小广告 · 听证公告', -price);
  g.log({
    f: 's8',
    key: 'notice',
    text: `在报社登了${tier === 2 ? '整版' : '小广告'}：街坊都知道后天开听证会了`,
    cash: -price,
  });
  progress(g, 'notice', tier, 2);
  return true;
}

/** 听证会开着（那天 18:00 起布置大厅，19:00 开，21:00 散） */
export function hearingOpen(g: Game): boolean {
  const s = st(g);
  const c = g.s.clock;
  return s.phase === 'rally' && c.day === s.hearingDay && c.minute >= HEARING_AT - 60 && c.minute < HEARING_END;
}

/** 那晚谁来：答应过的证人（被 S7 叫走的来不了）+ 签了名的会员 */
export function turnout(g: Game): { attended: string[]; supporters: string[] } {
  const s = st(g);
  const away = g.query<(id: string) => boolean>('s7.away', () => false);
  const attended = s.pledged.filter((id) => !away(id));
  const rest = s.signed.filter((id) => !!CAST.get(id) && !attended.includes(id) && !away(id));
  return { attended, supporters: [...attended, ...rest] };
}

/** 开听证会（present = 总监上了讲台）：定结果、灯开到几点、好感的变化；发 s8/hearing */
export function hold(g: Game, present: boolean): HearingResult | null {
  const s = st(g);
  if (s.phase !== 'rally') return null;
  const day = g.s.clock.day;
  const { attended, supporters } = turnout(g);
  const j = judge(parts(s, attended.length), present, s.neighbors);
  const favor: HearingResult['favor'] = [];
  const won = j.result !== 'none';
  for (const id of s.pledged)
    favor.push(
      attended.includes(id)
        ? { id, d: won ? 1.5 : 0.3, line: won ? '一起在听证会上赢了夜场灯' : '听证会上替俱乐部说了话，没批' }
        : { id, d: -0.3, line: '答应作证，那晚没去成' },
    );
  if (s.asker && !s.pledged.includes(s.asker))
    favor.push({ id: s.asker, d: won ? 1 : -0.5, line: won ? '夜场灯批下来了' : '夜场灯没批' });
  const res: HearingResult = { day, ...j, present, supporters, attended, neighbors: s.neighbors, favor };
  s.result = res;
  if (won) {
    s.phase = 'done';
    s.until = j.result === '22' ? 22 * 60 : 21 * 60;
    g.repDelta(j.result === '22' ? 3 : 2);
  } else {
    s.phase = 'cooldown';
    s.offerDay = day + RETRY_DAYS;
  }
  g.log({
    f: 's8',
    key: `hearing.${j.result}`,
    text: won
      ? `听证会批了：球场灯开到 ${j.result}:00（到场 ${supporters.length} 人，作证 ${attended.length} 人，反对 ${s.neighbors} 户）`
      : `听证会驳回了夜场灯：支持不够（作证 ${attended.length} 人，反对 ${s.neighbors} 户），半年后才能再申请`,
  });
  g.emit({ f: 's8', type: 'hearing', data: { ...res } });
  return res;
}

/** 查询（读档时 init 不跑，演出层挂上时也调一次） */
export function wire(g: Game): void {
  g.provide('s8.lightsUntil', () => st(g).until);
}

export const S8: FeatureDef<S8State> = {
  id: 's8',
  init(g) {
    wire(g);
    return {
      phase: 'idle',
      town: false,
      asker: null,
      offerDay: 1,
      startDay: 0,
      hearingDay: 0,
      neighbors: 0,
      signed: [],
      refused: [],
      held: 0,
      placed: [],
      pledged: [],
      notice: 0,
      result: null,
      until: BASE_UNTIL,
    };
  },
  tick(g, s) {
    // 读档的状态（init 没跑）：查询照样给
    if (!g.query('s8.lightsUntil', null)) wire(g);
    if (!s.town) return;
    const c = g.s.clock;
    if (
      (s.phase === 'idle' || s.phase === 'cooldown') &&
      c.day >= s.offerDay &&
      c.minute >= OFFER_AT &&
      c.minute < 22 * 60
    )
      offer(g);
    if (s.phase === 'rally' && (c.day > s.hearingDay || (c.day === s.hearingDay && c.minute >= HEARING_END)))
      hold(g, false);
  },
  close(g, s) {
    if (s.until <= BASE_UNTIL || !s.result || s.result.day > g.s.clock.day) return;
    // 当天批下来的那晚已经亮过了；夜场按多开的小时收
    const h = (s.until - BASE_UNTIL) / 60;
    g.earn('s8', 'night', `夜场 · 灯开到 ${hhmm(s.until)}`, h * NIGHT_PER_HOUR);
  },
};
