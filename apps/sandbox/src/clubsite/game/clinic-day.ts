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
//   - 第 4 轮：又犯 + 新毛病 + 复诊一天最多 RETURN_MAX = 2 位（多的往后排）；同一个毛病第三次又犯的那位今天不来了，去别家（gone）；
//     又犯了一连 LATE_GONE 天约不上的也去别家。口碑（wordOf）：去别家的让新来的少一位、断了根的带朋友来多一位（还是 4–6 位）。
//     小厨房、安静室也有人等（WISH_ROOMS）：第 1 天一位、第 2 天一位"缺房间留话"的病人（Arrival.wish）——他的病开局只有货架上的弱保守，
//     有了那间房才有管得久的保守；给他货架上那样（或者让他走），他留话（wait-room 的 room = 'kitchen' / 'quiet'），房间开张 1–2 天后回来。
// 到点了门诊的 tick 让他进门（clinic.ts）；等候区满了他在门外等，等到 17:00 还进不来：新人就不来了，回来的人推到明天。
import { CAST } from '../cast';
import type { ClinicState } from './clinic';
import { available, openRooms } from './clinic-build';
import { CASE_BY_ID, CASES, type CaseDef, CURE_BY_ID, type RoomKind, wornOf } from './clinic-cases';
import {
  type Back,
  CAPPED,
  FED_GONE,
  fedNext,
  LATE_GONE,
  postpone,
  RETURN_MAX,
  type Return,
  returning,
  takeDue,
  type Why,
} from './clinic-return';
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
/**
 * 小厨房、安静室也有人等（第 4 轮）：门诊开张后第几天（0 = 第 1 天）安排一位等这间房的病人。
 * 那天没排上（没有空的新人位子）就第二天再排，过了 WISH_LAST 天不排了；房间已经开张 / 在施工就不排
 */
export const WISH_ROOMS: readonly { room: RoomKind; from: number }[] = [
  { room: 'kitchen', from: 0 },
  { room: 'quiet', from: 1 },
];
export const WISH_LAST = 3;
/** 这个病能不能当"等这间房"的人：开局有货架上那样主保守，这间房有一样管得久的保守，断根不靠没建的房（不然他等的是影像室） */
export function wishable(c: CaseDef, room: RoomKind): boolean {
  if (!c.quick || CURE_BY_ID[c.quick]?.room) return false;
  if (!Object.keys(c.alt ?? {}).some((x) => CURE_BY_ID[x]?.room === room)) return false;
  const root = c.root ? CURE_BY_ID[c.root] : undefined;
  return !root?.room && root?.how !== 'surgery';
}
/**
 * 口碑（第 4 轮，"保守不能比根治赚"）：只靠支票减半，一直发保守的人钱少不了多少——每天的位子是定的（4–6 位），
 * 去别家的人空出来的位子马上被生面孔补上。所以让人数跟着口碑走（世界的反应，不报数：候诊椅上人多了少了）：
 *   - 有人第三次又犯、去别家了（gone）：今天、明天新来的各少一位（"听说那家老治不好"）；
 *   - 有人在这儿断了根（根治给对、没做成的不算、疗程上完最后一次才算）：第二天、第三天各多一位他介绍来的朋友（arrive 带 via）。
 * 一天合计最多 ±WORD_MAX 位，人数照旧在 DAY_MIN–DAY_MAX 里。记在 ClinicState.word（只留最近几天的）
 */
export const WORD_DAYS = 2;
export const WORD_MAX = 2;
export interface Word {
  /** 哪天发生的 */
  day: number;
  /** +1 断了根（带朋友来）/ −1 去别家 */
  d: 1 | -1;
  who: string;
}
/** 今天的口碑：净多 / 少几位（±WORD_MAX 以内），介绍朋友来的人 */
export function wordOf(s: Pick<ClinicState, 'word'>, day: number): { net: number; from: string[] } {
  const ws = (s.word ?? []).filter((w) =>
    w.d < 0 ? day - w.day < WORD_DAYS && w.day <= day : day - w.day <= WORD_DAYS && w.day < day,
  );
  const net = Math.max(
    -WORD_MAX,
    Math.min(
      WORD_MAX,
      ws.reduce((t, w) => t + w.d, 0),
    ),
  );
  return { net, from: ws.filter((w) => w.d > 0).map((w) => w.who) };
}
/** 记一笔口碑（只留最近几天的） */
export function addWord(s: Pick<ClinicState, 'word'>, w: Word): void {
  s.word = [...(s.word ?? []).filter((x) => w.day - x.day <= WORD_DAYS), w];
}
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
  /** 根治没做成回来的（不算又犯） */
  botch?: boolean;
  /** 又犯：这是同一个毛病第几次又犯（1 照常；2 不耐烦、保守的支票付一半） */
  fed?: number;
  /** 又犯：他身上那样用坏的东西（上回给的那样的 CureDef.worn） */
  worn?: string;
  /** 缺房间留话的病人（第 4 轮）：他的病有了这间房才有好的保守，给他货架上的弱保守 / 让他走，他留话等这间房 */
  wish?: RoomKind;
  /** 口碑（第 4 轮）：谁介绍他来的（前两天在这儿断了根的人） */
  via?: string;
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

/**
 * 他不来了，去别家看（第 4 轮）：同一个毛病第三次又犯（why 'fed'），或者又犯了一连两天约不上（why 'wait'：回来的人一天最多
 * RETURN_MAX 位，他往后排了 LATE_GONE 次）。记进 gone（以后不再排他）、口碑 −1；事件 gone { who, case, why }（天亮排人的时候发；
 * 演出层可以让前台 / 候诊的人嘀咕一句"他去城那头的诊所了"）
 */
function goElsewhere(g: Game, s: ClinicState, x: Return, why: 'fed' | 'wait') {
  if (!s.gone.includes(x.who)) s.gone.push(x.who);
  delete s.fed[x.who];
  addWord(s, { day: g.s.clock.day, d: -1, who: x.who });
  const c = CASE_BY_ID[x.case ?? ''];
  const name = CAST.get(x.who)?.nameZh ?? x.who;
  g.log({
    f: 'clinic',
    key: 'gone',
    text: `${name}的${c?.name ?? '老毛病'}又犯了，${why === 'fed' ? '这回' : '约不上，'}去别家看了`,
    who: x.who,
  });
  g.emit({ f: 'clinic', type: 'gone', data: { who: x.who, case: x.case, why } });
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
        s.returns.push({
          who: a.who,
          why: a.why,
          day,
          case: a.case,
          back: a.back,
          out: a.out,
          room: a.room,
          ...(a.botch ? { botch: true } : {}),
        });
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

  /** 回来的人排进今天（又犯的带 fed、worn） */
  const pushReturn = (x: Return, c: CaseDef) => {
    const fed = fedNext(s, x);
    const worn = x.why === 'relapse' ? wornOf(x.back.cure) : undefined;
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
      ...(x.botch ? { botch: true } : {}),
      ...(fed ? { fed } : {}),
      ...(worn ? { worn } : {}),
      booked: true,
    });
  };
  /** 今天已经排了几位"又犯 + 新毛病 + 复诊" */
  const capped = () => list.filter((a) => CAPPED.includes(a.why)).length;

  // 回来的人（最多 DAY_MAX − 1 位，给新人留一格；又犯 + 新毛病 + 复诊最多 RETURN_MAX 位）
  for (const x of takeDue(s, day)) {
    // 同一个毛病第三次又犯：他不来了，去别家
    if (fedNext(s, x) >= FED_GONE) {
      goElsewhere(g, s, x, 'fed');
      continue;
    }
    if (list.length >= DAY_MAX - 1 || taken.has(x.who) || (CAPPED.includes(x.why) && capped() >= RETURN_MAX)) {
      // 又犯了约不上：往后排一天；第 LATE_GONE 次还约不上，他等不及去别家
      if (fedNext(s, x) > 0 && (x.late ?? 0) + 1 >= LATE_GONE) goElsewhere(g, s, x, 'wait');
      else postpone(s, x, day);
      continue;
    }
    const c = x.why === 'new' ? pickCase(null, x.back.case) : CASE_BY_ID[x.case ?? ''];
    if (!c) continue;
    pushReturn(x, c);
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
  // 口碑（第 4 轮）：去别家的人让新来的少一位，断了根的人带朋友来多一位（还是 4–6 位）
  const vias: string[] = [];
  {
    const w = wordOf(s, day);
    for (let i = 0; i < -w.net && list.length + freshC + freshS > DAY_MIN && freshS > (sR === 0 ? 1 : 0); i++) freshS--;
    for (let i = 0; i < w.net && list.length + freshC + freshS < DAY_MAX; i++) {
      freshS++;
      vias.push(w.from[i % w.from.length]);
    }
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
  // 小厨房、安静室也有人等：今天该排的那一间（房间开着 / 在施工就不排）
  let wish: RoomKind | null = null;
  {
    const since = day - (s.firstDay ?? 1);
    const pending = new Set(
      (['a', 'b', 'c'] as const).map((k) => s.build.slots[k]).flatMap((x) => (x.kind ? [x.kind] : [])),
    );
    const w = WISH_ROOMS.find(
      (x) => since >= x.from && since <= WISH_LAST && !(s.wished ?? []).includes(x.room) && !pending.has(x.room),
    );
    if (w && pool.some((c) => wishable(c, w.room))) wish = w.room;
  }

  for (const complex of [...Array(freshC).fill(true), ...Array(freshS).fill(false)] as boolean[]) {
    const w = pickWho();
    if (!w) {
      // 人不够（演员表里能来的都在忙 / 约好了改天来）：约好改天来的人提前今天来（又犯 + 新毛病 + 复诊照样最多 RETURN_MAX 位）
      const x = s.returns.find(
        (q) =>
          q.why !== 'comeback' &&
          !taken.has(q.who) &&
          !s.gone.includes(q.who) &&
          (!CAPPED.includes(q.why) || capped() < RETURN_MAX) &&
          fedNext(s, q) < FED_GONE,
      );
      const c =
        x &&
        (x.why === 'new' ? (pickCase(complex, x.back.case) ?? pickCase(null, x.back.case)) : CASE_BY_ID[x.case ?? '']);
      if (!x || !c) continue;
      s.returns = s.returns.filter((q) => q !== x);
      pushReturn(x, c);
      continue;
    }
    // 先排第 1 天要去房间的那位，再排等房的那位（他的病不当"要去房间"的那位：第 1 天挑电量不足，不挑发球过热）
    const forTrap = wantTrap && !complex;
    // 等房的病都是简单的：只占简单的位子（没有简单的新人位子就明天再排）
    const forWish = !forTrap && !complex && wish !== null;
    const room = wish;
    const c =
      (forTrap ? pickCase(false, undefined, trap) : undefined) ??
      (forWish && room
        ? (pickCase(null, undefined, (x) => wishable(x, room) && !(first && trap(x))) ??
          pickCase(null, undefined, (x) => wishable(x, room)))
        : undefined) ??
      pickCase(complex) ??
      pickCase(null);
    if (!c) continue;
    if (trap(c)) wantTrap = false;
    const wished = forWish && room && wishable(c, room) ? room : undefined;
    if (wished) {
      s.wished = [...(s.wished ?? []), wished];
      wish = null;
    }
    used.add(c.id);
    taken.add(w.who);
    const via = !complex && !w.back ? vias.pop() : undefined;
    list.push({
      who: w.who,
      case: c.id,
      why: w.back ? 'new' : 'first',
      complex: c.complex,
      back: w.back,
      ...(wished ? { wish: wished } : {}),
      ...(via ? { via } : {}),
      booked: false,
    });
  }

  // 打乱（复诊的排最前：他一早就来要个说法），按份量摊到 9:15–16:30
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  list.sort((a, b) => Number(b.why === 'comeback') - Number(a.why === 'comeback'));
  // 等房的那位先拿出来，排好别人再放回去
  const wi = list.findIndex((a) => a.wish);
  const wisher = wi >= 0 ? list.splice(wi, 1)[0] : null;
  // 第 1 天：要去房间的那位排第二（第一位先学会对话 + 看，第二位就碰上"光看分不开"）
  if (first && list.length > 1) {
    const i = list.findIndex((a) => trap(CASE_BY_ID[a.case]));
    if (i >= 0 && i !== 1) list.splice(1, 0, ...list.splice(i, 1));
  }
  // 等房的那位来得早（第 1 天排第三，前两位学对话 + 看、去房间；以后排在复诊的后面第一位）：
  // 一天最多一位留话走掉，让他先占上，别被当天别的缺影像室的人抢了
  if (wisher)
    list.splice(first ? Math.min(2, list.length) : list.filter((a) => a.why === 'comeback').length, 0, wisher);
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
