// 门诊的一天（docs/design/clinic.md 第 3 节、第 11 节第 2、7 条）：纯函数，状态在门诊的状态里（ClinicState.plan）。
//
// 一天 ≈ 15 现实分钟（1 现实秒 = 1 游戏分钟）：8:00 起床（WAKE）→ 9:00 开门叫号（OPEN）→ 17:00 以后不再进新的（LAST_IN）→
// 18:00 还在等的走了（GIVE_UP）→ 22:00 收盘（core 的 CLOSE_MIN）。收盘前随时可以从正门出去回家睡觉：sleep(g) 直接跳到第二天 8:00。
//
// 今天来几位、谁、简单 / 复杂：天亮时排好（dayPlan(g) 看得到，演出不用、测试用）。
//   - 一天 DAY_MIN–DAY_MAX（4–6）位：先挑今天要几位复杂的 k（1–3），一位复杂的顶两位简单的（WEIGHT），预算 DAY_BUDGET = 7 →
//     k = 1 → 6 位、k = 2 → 5 位、k = 3 → 4 位；简单的、复杂的都有。
//   - 先排今天到期的回来的人（复诊、同一个毛病又犯了、带新毛病来的；clinic-return.ts），最多 DAY_MAX − 1 位，排不下的推到明天；再用新人补满。
//   - 来的时刻：9:15–16:30 之间按份量摊开（复杂的后面空得多），每位 ±10 分钟。
//   - 新人只从"现在能来的病例"里挑（clinic-rules.ts 的 plannable：简单的要分得开、治得了；复杂的有开局的保守治法就能来）。
//     **第 1 天全是简单的**，复杂的从第 2 天起来（cases.md"病例和设施"第 1 条）。
//     第 1 天至少一位"对话 + 看 + 推近都分不开、要去一间开局就有的房"的（clinic-rules.ts 的 needsRoom：冒烟 / 粘手那一对里简单的那个），
//     排在第二位（第 3 轮，judge-r1"谜太浅"）。
//   - 建了什么房，来什么人（第 4 条）：病例的 draws 里的房间开着一间，挑到它的份量 +DRAW_BONUS（盖了手术室，"卡了东西"的更常来；
//     有了安静室，脑子吵的更常来；有了小厨房，电量 / 过热的更常来）。
//   - 病人：演员表里能当病人的大人（有名有姓打网球的会员 + 所有不是员工的常客 / 路人，patientPool），10 天里人够用。
// 到点了门诊的 tick 让他进门（clinic.ts）；等候区满了他在门外等，等到 17:00 还进不来：新人就不来了，回来的人推到明天。
import { CAST } from '../cast';
import type { ClinicState } from './clinic';
import { available, openRooms } from './clinic-build';
import { CASE_BY_ID, CASES, type CaseDef, type RoomKind } from './clinic-cases';
import { type Back, postpone, type Return, returning, takeDue, type Why } from './clinic-return';
import { baseAvail, needsRoom, plannable } from './clinic-rules';
import type { Game } from './core';

/** 起床（睡一觉跳到第二天的这个时刻） */
export const WAKE = 8 * 60;
/** 门诊开的时间（9:00 开始叫号，17:00 以后不再进新的；18:00 还没看的走了） */
export const OPEN = 9 * 60;
export const LAST_IN = 17 * 60;
export const GIVE_UP = 18 * 60;
/** 今天第一位、最后一位大概什么时候来 */
export const FIRST_AT = OPEN + 15;
export const LAST_AT = LAST_IN - 30;
/** 一天几位 */
export const DAY_MIN = 4;
export const DAY_MAX = 6;
/** 份量：一位复杂的顶两位简单的；一天的预算 */
export const WEIGHT = { simple: 1, complex: 2 } as const;
export const DAY_BUDGET = 7;
/** 建了病例 draws 里的一间房：挑到它的份量多这么多（1 → 1 + DRAW_BONUS） */
export const DRAW_BONUS = 2;
/** 挑病例的份量（建了什么房，来什么人） */
export function drawWeight(c: { draws?: readonly RoomKind[] }, open: readonly RoomKind[]): number {
  return 1 + DRAW_BONUS * (c.draws ?? []).filter((r) => open.includes(r)).length;
}

/** 今天要来的一位 */
export interface Arrival {
  /** 什么时候来（绝对分钟） */
  at: number;
  who: string;
  case: string;
  why: Why;
  complex: boolean;
  /** 上回在这儿看的（回来的人才有） */
  back?: Back;
  /** 复诊：上回那张支票、上回查过的 */
  out?: Return['out'];
  /** why 'room'：他等的那间房 */
  room?: RoomKind;
  /** 约好的（回来的人、复诊）：今天没来成推到明天；新人没来成就不来了 */
  booked: boolean;
  /** 进门了 */
  done: boolean;
}
export interface Plan {
  day: number;
  /** 今天挑的复杂的几位（目标） */
  k: number;
  arrivals: Arrival[];
}

export const nowAbs = (g: Game) => g.s.clock.day * 1440 + g.s.clock.minute;

// ── 病人从哪来 ────────────────────────────────────────────────────────────────

/** 打网球的场景（有名有姓的病人至少有一个"家"在这里） */
const TENNIS_SCENES: readonly string[] = ['clubcourts', 'clubclay', 'clubstadium'];
/** 不来看病的（在俱乐部上班的人） */
const STAFF_ROLES: readonly string[] = ['staff', 'vendor', 'coach'];
/**
 * 能来门诊的人：有名有姓、打网球的大人会员，加上演员表里所有常客 / 路人里的大人（不是员工）。
 * lead 2026-12-01：第 1 波只有 15 位，10 天里几乎全是熟面孔；放宽到 regular / crowd
 */
export function patientPool(): string[] {
  return CAST.roster()
    .filter((p) => {
      if (p.look.body !== 'adult' || STAFF_ROLES.includes(p.role)) return false;
      if (p.tier === 'named')
        return p.role === 'member' && p.attrs.ntrp >= 2.5 && p.homes.some((h) => TENNIS_SCENES.includes(h.scene));
      return true;
    })
    .map((p) => p.id);
}

/** 现在门诊里 / 等着见分晓的人（今天不能再当新人来） */
export function busyIds(s: ClinicState): Set<string> {
  return new Set(
    [
      s.visit?.who,
      s.urgent?.who,
      s.recovering?.who,
      ...s.waiting.map((w) => w.who),
      ...s.outcomes.map((o) => o.who),
    ].filter((x): x is string => !!x),
  );
}

const pickOf = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
/** 按份量挑一个 */
function pickWeighted<T>(r: () => number, xs: readonly T[], w: (x: T) => number): T {
  const ws = xs.map(w);
  let x = r() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < xs.length; i++) {
    x -= ws[i];
    if (x < 0) return xs[i];
  }
  return xs[xs.length - 1];
}

/** 今天的安排（没排就现在排；天亮时门诊的 dawn 已经排好） */
export function ensurePlan(g: Game, s: ClinicState): Plan {
  if (!s.plan || s.plan.day !== g.s.clock.day) s.plan = buildPlan(g, s);
  return s.plan;
}

/** 排今天：回来的人先，新人补满 4–6 位（见文件头） */
export function buildPlan(g: Game, s: ClinicState): Plan {
  const day = g.s.clock.day;
  const r = g.rng('clinic.plan');
  // 昨天没来成的回来的人：推到今天
  if (s.plan && s.plan.day < day)
    for (const a of s.plan.arrivals)
      if (!a.done && a.booked && a.why !== 'first' && a.back)
        s.returns.push({ who: a.who, why: a.why, day, case: a.case, back: a.back, out: a.out, room: a.room });
  // 第 1 天（门诊开张那天）只来简单的；复杂的从第 2 天起
  const first = day <= (s.firstDay ?? 1);
  const av = available(g);
  const can = plannable(CASES, av);
  const pool = can.filter((c) => !first || !c.complex);
  // 第 1 天至少一位"对话 + 看 + 推近都分不开、要去一间开局就有的房"的（第 3 轮：冒烟 / 粘手那一对里简单的那个）
  const trap = (c: CaseDef) => needsRoom(can, c, baseAvail()) && needsRoom(can, c, av);
  let wantTrap = first && pool.some(trap);
  const open = openRooms(g);
  const taken = busyIds(s);
  const used = new Set<string>();
  const list: Omit<Arrival, 'at' | 'done'>[] = [];
  const pickCase = (complex: boolean | null, not?: string, only?: (c: CaseDef) => boolean): CaseDef | undefined => {
    const fit = pool.filter((c) => c.id !== not && (complex === null || c.complex === complex) && (!only || only(c)));
    const fresh = fit.filter((c) => !used.has(c.id));
    const from = fresh.length ? fresh : fit;
    return from.length ? pickWeighted(r, from, (c) => drawWeight(c, open)) : undefined;
  };

  // 回来的人（最多 DAY_MAX − 1 位，给新人留一格）
  for (const x of takeDue(s, day)) {
    if (list.length >= DAY_MAX - 1 || taken.has(x.who)) {
      postpone(s, x, day);
      continue;
    }
    const c = x.why === 'new' ? pickCase(null, x.back.case) : CASE_BY_ID[x.case ?? ''];
    if (!c) continue;
    used.add(c.id);
    taken.add(x.who);
    list.push({
      who: x.who,
      case: c.id,
      why: x.why,
      complex: c.complex,
      back: x.back,
      out: x.out,
      room: x.room,
      booked: true,
    });
  }

  // 今天几位、几位复杂的（第 1 天 0 位复杂的）
  const k = first ? 0 : 1 + Math.floor(r() * 3);
  const n = Math.max(DAY_MIN, Math.min(DAY_MAX, k + Math.floor((DAY_BUDGET - k * WEIGHT.complex) / WEIGHT.simple)));
  const kR = list.filter((a) => a.complex).length;
  const sR = list.length - kR;
  let freshC = Math.max(0, k - kR);
  let freshS = Math.max(0, n - k - sR);
  while (list.length + freshC + freshS > DAY_MAX) {
    if (freshS > (sR === 0 ? 1 : 0)) freshS--;
    else if (freshC > (kR === 0 ? 1 : 0)) freshC--;
    else break;
  }

  // 新人：没来过的优先；来过的人自己又来 = 带新毛病来（他记得你）
  const everyone = patientPool();
  const pickWho = (): { who: string; back?: Back } | null => {
    const free = everyone.filter((id) => !taken.has(id) && !returning(s, id) && !s.gone.includes(id));
    const fresh = free.filter((id) => !s.recent.includes(id) && !(id in s.met));
    const from = fresh.length ? fresh : free.filter((id) => !s.recent.includes(id));
    const all = from.length ? from : free;
    if (!all.length) return null;
    const who = pickOf(r, all);
    return { who, back: s.met[who] };
  };
  for (const complex of [...Array(freshC).fill(true), ...Array(freshS).fill(false)] as boolean[]) {
    const w = pickWho();
    if (!w) {
      // 人不够（演员表里能来的都在忙 / 约好了改天来）：约好改天来的人提前今天来
      const x = s.returns.find((q) => q.why !== 'comeback' && !taken.has(q.who) && !s.gone.includes(q.who));
      const c =
        x &&
        (x.why === 'new' ? (pickCase(complex, x.back.case) ?? pickCase(null, x.back.case)) : CASE_BY_ID[x.case ?? '']);
      if (!x || !c) continue;
      s.returns = s.returns.filter((q) => q !== x);
      used.add(c.id);
      taken.add(x.who);
      list.push({
        who: x.who,
        case: c.id,
        why: x.why,
        complex: c.complex,
        back: x.back,
        out: x.out,
        room: x.room,
        booked: true,
      });
      continue;
    }
    const c =
      (wantTrap && !complex ? pickCase(false, undefined, trap) : undefined) ?? pickCase(complex) ?? pickCase(null);
    if (!c) continue;
    if (trap(c)) wantTrap = false;
    used.add(c.id);
    taken.add(w.who);
    list.push({
      who: w.who,
      case: c.id,
      why: w.back ? 'new' : 'first',
      complex: c.complex,
      back: w.back,
      booked: false,
    });
  }

  // 打乱（复诊的排最前：他一早就来要个说法），按份量摊到 9:15–16:30
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  list.sort((a, b) => Number(b.why === 'comeback') - Number(a.why === 'comeback'));
  // 第 1 天：要去房间的那位排第二（第一位先学会对话 + 看，第二位就碰上"光看分不开"）
  if (first && list.length > 1) {
    const i = list.findIndex((a) => trap(CASE_BY_ID[a.case]));
    if (i >= 0 && i !== 1) list.splice(1, 0, ...list.splice(i, 1));
  }
  const w = (a: { complex: boolean }) => (a.complex ? WEIGHT.complex : WEIGHT.simple);
  const total = list.reduce((t, a) => t + w(a), 0) || 1;
  let cum = 0;
  const arrivals: Arrival[] = list.map((a) => {
    const at = day * 1440 + FIRST_AT + Math.round((cum / total) * (LAST_AT - FIRST_AT)) + Math.floor(r() * 10);
    cum += w(a);
    return { ...a, at, done: false };
  });
  return { day, k, arrivals };
}

export interface DayPlanView {
  day: number;
  /** 今天几位（回来的人也算） */
  n: number;
  simple: number;
  complex: number;
  arrivals: readonly (Arrival & { minute: number })[];
  /** 今天的急病人什么时候来（绝对分钟；0 = 今天没有 / 已经来过） */
  urgentAt: number;
}
/** 今天的安排（演出不用，测试、调试用） */
export function dayPlan(g: Game): DayPlanView {
  const s = g.st<ClinicState>('clinic');
  const p = ensurePlan(g, s);
  const complex = p.arrivals.filter((a) => a.complex).length;
  return {
    day: p.day,
    n: p.arrivals.length,
    simple: p.arrivals.length - complex,
    complex,
    arrivals: p.arrivals.map((a) => ({ ...a, minute: a.at - p.day * 1440 })),
    urgentAt: s.urgentAt,
  };
}

/** 今天的门诊忙完了没有（17:00 以后没人在看、没人在等、该来的都来了；或者过了 18:00）。正门的"回家睡觉"可以按它提醒 */
export function dayOver(g: Game): boolean {
  const s = g.st<ClinicState>('clinic');
  const m = g.s.clock.minute;
  if (m >= GIVE_UP) return true;
  if (m < LAST_IN) return false;
  return !s.visit && !s.waiting.length;
}

/**
 * 回家睡觉（正门出口）：直接跳到第二天 8:00。中间按 core 的规矩先收盘（还在等的人走了，今天的账结一次）、再天亮
 * （开张、排明天的人）。还没到 8:00 就睡（半夜过了 0 点）= 睡到当天 8:00。返回醒来的时刻（演出层把日钟拨过去）
 */
export function sleep(g: Game): { day: number; minute: number } {
  const c = g.s.clock;
  const day = c.minute < WAKE ? c.day : c.day + 1;
  g.emit({ f: 'clinic', type: 'sleep', data: { from: c.day, minute: c.minute } });
  g.setClock(day, WAKE);
  g.emit({ f: 'clinic', type: 'wake', data: { day, minute: WAKE } });
  return { day, minute: WAKE };
}
