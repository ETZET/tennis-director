// S5 场地巡查（交警开罚单的翻版）：拿平板查一组人（订场、客费、超时、鞋、会籍、带狗），开提醒单收钱、扣好感；放过少收钱、排队的人觉得不公平；
// 开错 3 次董事会来电（扣进度不降级）；每个阶段只盯两种违规。子代理 PATROL 负责。说明：docs/lab/2026-11-26-stier/patrol.md。
//
// 契约：事件 s5/ticket { who, violation, items, fair, fee, group }、s5/reprimand { calls }、s5/stage { stage }、s5/disturb { group }、s5/pass { group, who, items }。
// 好感的变化由这里算好（Effect[]），演出层逐条 cast.nudge（好感在演员表的状态里）；日志 g.log 带 who / favor / cash。
//
// 一天的节奏：天亮时给每组人排好今天的订场记录（g.rng('s5:plan')），大多数合规，少数有一两种违规；每组人一天只能下一次结论（开单或放过）。
// 命令（演出层调）：
//   seen(g, gid, members)        这组人进了视野（members = 场上的人，按槽位顺序；第一个是带头 / 订场人）：把个人的违规落到具体的人身上
//   open(g, gid, playing)        点了这组里的一个人、看平板；playing = 正在打一分 → 打扰（每组一天一次）
//   look(g, gid, who)            走近看了这个人（鞋底、狗）
//   view(g, gid)                 平板上显示什么（按阶段解锁）
//   ticket(g, gid, items, witnesses)   开单；witnesses = 场边排队 / 看球的人
//   pass(g, gid, witnesses)      放过
import { CAST } from '../cast';
import type { FeatureDef, Game } from './core';
import { CLOSE_MIN } from './types';

export type Violation = 'nobook' | 'guest' | 'overtime' | 'shoes' | 'expired' | 'dog';
export const VIOLATIONS: readonly Violation[] = ['nobook', 'guest', 'overtime', 'shoes', 'expired', 'dog'];
/** 整组的违规（记在带头 / 订场的人头上）；其余是个人的 */
export const GROUP_LEVEL: readonly Violation[] = ['nobook', 'guest', 'overtime'];
const isGroupLevel = (v: Violation) => GROUP_LEVEL.includes(v);

/** 每一项的罚款（进俱乐部的账）：个人的按人头算 */
export const FEE: Record<Violation, number> = { nobook: 50, guest: 30, overtime: 40, shoes: 20, expired: 60, dog: 25 };

export const V_NAME: Record<Violation, string> = {
  nobook: '没订场占场',
  guest: '客人没登记',
  overtime: '超时不下场',
  shoes: '黑底鞋上场',
  expired: '会籍过期',
  dog: '带狗进场',
};

/** 每个阶段只盯两种（算进度的）；开够 need 张有效单进下一阶段。阶段越高平板能查的越多 */
export const STAGES: readonly { focus: readonly [Violation, Violation]; need: number; name: string }[] = [
  { focus: ['nobook', 'guest'], need: 2, name: '见习巡查' },
  { focus: ['overtime', 'shoes'], need: 3, name: '巡查' },
  { focus: ['expired', 'dog'], need: 4, name: '场地主管' },
];
export const TOP_NAME = '巡查长';
/** 错单攒到几张董事会来电；来电扣多少进度 */
export const FAKES_CALL = 3;
export const CALL_PENALTY = 2;

/** 场上的几组人（场景里谁是这组人由演出层按槽位找：clubwalk/game/patrol-groups.ts） */
export interface PatrolGroup {
  id: string;
  name: string;
  surface: 'clay' | 'hard';
}
export const PATROL_GROUPS: readonly PatrolGroup[] = [
  { id: 'clay', name: '红土场', surface: 'clay' },
  { id: 'member', name: '会员场', surface: 'hard' },
  { id: 'pickle', name: '匹克球场', surface: 'hard' },
];

/** 一次好感变化（演出层 cast.nudge(who, delta, line)） */
export interface Effect {
  who: string;
  delta: number;
  line: string;
  /** 为什么（演出挑气泡、浮动数字的颜色） */
  why: 'ticket' | 'tie' | 'fake' | 'witness' | 'spared' | 'disturb' | 'fair';
}

export interface Verdict {
  kind: 'ticket' | 'pass';
  items: Violation[];
  fair: boolean;
  fee: number;
  who: string | null;
  at: number;
}

export interface GroupDay {
  /** 今天排下的违规种类（个人的在 seen 时落到具体的人；落不下 = 没有） */
  plan: Violation[];
  booked: boolean;
  /** 订场时段（分钟）；没订 = 0 */
  from: number;
  to: number;
  /** 场上的人（第一个 = 带头 / 订场人）；seen 之前是空的 */
  members: string[];
  personal: Record<string, Violation[]>;
  /** 走近看过的人 */
  looked: string[];
  disturbed: boolean;
  verdict: Verdict | null;
}

export interface Mark {
  who: string;
  day: number;
  kind: 'ticketed' | 'fake' | 'spared';
  items: Violation[];
  /** 演出层已经演过"第二天见到总监"的那一下 */
  shown?: boolean;
}

export interface S5State {
  day: number;
  stage: number;
  progress: number;
  fakes: number;
  calls: number;
  total: { tickets: number; fair: number; fakes: number; passes: number; cash: number };
  groups: Record<string, GroupDay>;
  /** `${人或组}|${违规}` → 到第几天之前不会再犯（被罚了长记性） */
  lesson: Record<string, number>;
  /** `${人或组}|${违规}` → 到第几天之前更容易再犯（被放过了） */
  repeat: Record<string, number>;
  /** 第二天的后果（被罚的扭头、被放过的客气）；留最近 40 条 */
  marks: Mark[];
}

const st = (g: Game) => g.st<S5State>('s5');

/** 平常每种违规每组每天的概率 */
const BASE: Record<Violation, number> = {
  nobook: 0.16,
  guest: 0.14,
  overtime: 0.14,
  shoes: 0.14,
  expired: 0.12,
  dog: 0.1,
};
const LESSON_DAYS = 3;
const REPEAT_DAYS = 2;

// ── 查询（纯） ──

export function stageOf(g: Game): number {
  return st(g).stage;
}
export function stageName(stage: number): string {
  return STAGES[stage]?.name ?? TOP_NAME;
}
/** 这个阶段算进度的两种（最高阶段 = 没有） */
export function focusOf(stage: number): readonly Violation[] {
  return STAGES[stage]?.focus ?? [];
}
/** 这个阶段平板能查（能开单）的 */
export function unlocked(stage: number): Violation[] {
  const out: Violation[] = [];
  for (let i = 0; i <= Math.min(stage, STAGES.length - 1); i++) out.push(...STAGES[i].focus);
  return VIOLATIONS.filter((v) => out.includes(v));
}
export function needOf(stage: number): number {
  return STAGES[stage]?.need ?? 0;
}
export function groupDay(g: Game, gid: string): GroupDay | null {
  ensureDay(g);
  return st(g).groups[gid] ?? null;
}
export const nameOf = (id: string | null | undefined): string => {
  if (!id) return '他';
  const p = CAST.get(id);
  return p ? p.name.split(' ')[0] : '客人';
};

/** 这一项现在是不是真的；真的 → 谁该付（个人的按人头） */
export function liable(gd: GroupDay, v: Violation, now: number): string[] {
  const lead = gd.members[0];
  if (isGroupLevel(v)) {
    if (!lead) return [];
    if (v === 'nobook') return gd.booked ? [] : [lead];
    if (v === 'guest') return gd.booked && gd.plan.includes('guest') && gd.members.length > 1 ? [lead] : [];
    return gd.booked && now >= gd.to ? [lead] : [];
  }
  return gd.members.filter((id) => gd.personal[id]?.includes(v));
}

/** 这组人现在有哪些违规（真相；测试和场景脚本用） */
export function truth(g: Game, gid: string): Violation[] {
  const gd = groupDay(g, gid);
  if (!gd) return [];
  const now = g.s.clock.minute;
  // 还没见过这组人：按排下的算（个人的还没落到人身上）
  if (!gd.members.length)
    return VIOLATIONS.filter((v) =>
      v === 'nobook' ? !gd.booked : v === 'overtime' ? gd.booked && now >= gd.to : gd.plan.includes(v),
    );
  return VIOLATIONS.filter((v) => liable(gd, v, now).length > 0);
}

export interface TabletPerson {
  id: string;
  /** 黑底鞋：true / 没有：false / 还没走近看：null；阶段没解锁 = undefined */
  shoes?: boolean | null;
  /** 会籍过期（阶段没解锁 = undefined；不是会员的人 = false） */
  expired?: boolean;
  /** 带狗：走近看过才确定（null = 还没看） */
  dog?: boolean | null;
  /** 今天的客人（不是会员） */
  guest: boolean;
}

export interface TabletView {
  gid: string;
  name: string;
  stage: number;
  progress: number;
  need: number;
  unlocked: Violation[];
  booked: boolean;
  from: number;
  to: number;
  now: number;
  /** 订场时登记了几个人 / 场上几个人 */
  registered: number;
  heads: number;
  overtime?: boolean;
  people: TabletPerson[];
  verdict: Verdict | null;
}

/** 平板上显示什么（只给这个阶段解锁了的） */
export function view(g: Game, gid: string): TabletView | null {
  const s = st(g);
  const gd = groupDay(g, gid);
  const grp = PATROL_GROUPS.find((x) => x.id === gid);
  if (!gd || !grp) return null;
  const now = g.s.clock.minute;
  const un = unlocked(s.stage);
  const heads = gd.members.length;
  const registered = gd.booked ? heads - (liable(gd, 'guest', now).length ? 1 : 0) : 0;
  return {
    gid,
    name: grp.name,
    stage: s.stage,
    progress: s.progress,
    need: needOf(s.stage),
    unlocked: un,
    booked: gd.booked,
    from: gd.from,
    to: gd.to,
    now,
    registered,
    heads,
    overtime: un.includes('overtime') && gd.booked ? now >= gd.to : undefined,
    people: gd.members.map((id) => {
      const seen = gd.looked.includes(id);
      const has = (v: Violation) => !!gd.personal[id]?.includes(v);
      const kind = CAST.get(id)?.member.kind;
      return {
        id,
        guest: kind === 'day' || kind === 'none' || kind === undefined,
        shoes: un.includes('shoes') ? (seen ? has('shoes') : null) : undefined,
        expired: un.includes('expired') ? has('expired') : undefined,
        dog: un.includes('dog') ? (seen ? has('dog') : null) : undefined,
      };
    }),
    verdict: gd.verdict,
  };
}

// ── 每天的订场记录 ──

function ensureDay(g: Game): void {
  const s = st(g);
  if (s.day !== g.s.clock.day) planDay(g, s, g.s.clock.day);
}

const active = (m: Record<string, number>, key: string, day: number) => (m[key] ?? 0) >= day;

function planDay(g: Game, s: S5State, day: number): void {
  s.day = day;
  s.groups = {};
  const r = g.rng('s5:plan');
  const focus = focusOf(s.stage);
  for (const grp of PATROL_GROUPS) {
    let kinds: Violation[] = [];
    for (const v of VIOLATIONS) {
      const key = `${grp.id}|${v}`;
      const roll = r();
      if (isGroupLevel(v) && active(s.lesson, key, day)) continue;
      let p = BASE[v];
      if (focus.includes(v)) p *= 1.7;
      if (active(s.repeat, key, day)) p *= 2.2;
      if (roll < p) kinds.push(v);
    }
    if (kinds.includes('nobook')) kinds = kinds.filter((v) => v !== 'guest' && v !== 'overtime');
    kinds = kinds.slice(0, 2);
    s.groups[grp.id] = makeGroup(r, kinds);
  }
  // 每天至少有一组（第一阶段两组）犯了这个阶段盯的那两种之一（不然这一天没东西可学）
  const want = s.stage === 0 ? 2 : 1;
  const hasFocus = (gid: string) => s.groups[gid].plan.some((v) => focus.includes(v));
  for (let k = 0; k < 4 && focus.length; k++) {
    const ids = PATROL_GROUPS.map((x) => x.id);
    if (ids.filter(hasFocus).length >= want) break;
    const free = ids.filter((id) => !hasFocus(id));
    const gid = free[Math.floor(r() * free.length)];
    const ok = focus.filter((v) => !(isGroupLevel(v) && active(s.lesson, `${gid}|${v}`, day)));
    const v = ok[Math.floor(r() * ok.length)];
    if (!v) continue;
    let kinds = s.groups[gid].plan.filter((x) => x !== v);
    if (v === 'nobook') kinds = kinds.filter((x) => x !== 'guest' && x !== 'overtime');
    if (v === 'guest' || v === 'overtime') kinds = kinds.filter((x) => x !== 'nobook');
    s.groups[gid] = makeGroup(r, [v, ...kinds].slice(0, 2));
  }
}

function makeGroup(r: () => number, kinds: Violation[]): GroupDay {
  const booked = !kinds.includes('nobook');
  let from = 0;
  let to = 0;
  if (booked) {
    from = 7 * 60 + Math.floor(r() * 4) * 30;
    // 超时的那组订的是上午两三个钟头；别的组订到收盘
    to = kinds.includes('overtime') ? from + 120 + Math.floor(r() * 4) * 30 : CLOSE_MIN;
  }
  return { plan: kinds, booked, from, to, members: [], personal: {}, looked: [], disturbed: false, verdict: null };
}

const ADULT_MEMBER = new Set(['founder', 'annual', 'monthly', 'family', 'junior']);
const DARK_SHOES = new Set(['black', 'charcoal', 'navy', 'gray', 'brown']);

function eligible(v: Violation, id: string): number {
  const p = CAST.get(id);
  if (v === 'expired') return p && ADULT_MEMBER.has(p.member.kind) ? 1 : 0;
  if (v === 'dog') return p && p.look.body === 'adult' ? 1 : 0;
  if (v === 'shoes') return p && DARK_SHOES.has(p.look.shoes) ? 1.5 : 1;
  return 1;
}

/** 这组人进了视野：个人的违规落到具体的人身上（每天第一次；之后只补新来的人不动） */
export function seen(g: Game, gid: string, members: readonly string[]): GroupDay | null {
  const s = st(g);
  const gd = groupDay(g, gid);
  if (!gd || gd.members.length || !members.length) return gd;
  gd.members = [...new Set(members)];
  const r = g.rng('s5:who');
  for (const v of gd.plan) {
    if (isGroupLevel(v)) continue;
    const cands: { id: string; w: number }[] = [];
    for (const id of gd.members) {
      if (active(s.lesson, `${id}|${v}`, s.day)) continue;
      let w = eligible(v, id);
      if (active(s.repeat, `${id}|${v}`, s.day)) w *= 3;
      if (w > 0) cands.push({ id, w });
    }
    const roll = r();
    if (!cands.length) continue;
    const sum = cands.reduce((a, c) => a + c.w, 0);
    let acc = 0;
    let pick = cands[cands.length - 1].id;
    for (const c of cands) {
      acc += c.w / sum;
      if (roll < acc) {
        pick = c.id;
        break;
      }
    }
    (gd.personal[pick] ??= []).push(v);
  }
  return gd;
}

/** 看平板。playing = 这组人正在打一分（打扰：每人好感 −，专注的人更多；每组一天一次） */
export function open(g: Game, gid: string, playing: boolean): { effects: Effect[] } {
  const gd = groupDay(g, gid);
  const effects: Effect[] = [];
  if (!gd || gd.verdict || !gd.members.length) return { effects };
  if (playing && !gd.disturbed) {
    gd.disturbed = true;
    for (const id of gd.members) {
      const p = CAST.get(id);
      const busy = p?.traits.some((t) => t === 'focused' || t === 'competitive');
      effects.push({ who: id, delta: busy ? -0.6 : -0.3, line: '打球打到一半，总监来查场', why: 'disturb' });
    }
    g.log({
      f: 's5',
      key: 'disturb',
      text: `总监在${nameOf(gd.members[0])}他们打一分的时候去查场，打断了比赛，几个人都不高兴`,
      who: gd.members[0],
      favor: effects[0]?.delta,
    });
    g.emit({ f: 's5', type: 'disturb', data: { group: gid } });
  }
  return { effects };
}

/** 走近看了一个人：鞋底、狗 */
export function look(g: Game, gid: string, who: string): { shoes: boolean; dog: boolean } | null {
  const gd = groupDay(g, gid);
  if (!gd?.members.includes(who)) return null;
  if (!gd.looked.includes(who)) gd.looked.push(who);
  const has = (v: Violation) => !!gd.personal[who]?.includes(v);
  return { shoes: has('shoes'), dog: has('dog') };
}

/** 这个人有狗（演出层在他脚边放一条狗；不管阶段） */
export function dogOwner(g: Game, gid: string): string | null {
  const gd = groupDay(g, gid);
  if (!gd) return null;
  return gd.members.find((id) => gd.personal[id]?.includes('dog')) ?? null;
}

const traitK = (id: string): number => {
  const t = CAST.get(id)?.traits ?? [];
  let k = 1;
  if (t.includes('grumpy')) k *= 1.3;
  if (t.includes('vip')) k *= 1.2;
  if (t.includes('cheerful')) k *= 0.6;
  return k;
};
const r1 = (x: number) => Math.round(x * 10) / 10;

/** 关系网：家人、搭档、朋友（最多 3 个）也有一点 */
function tieEffects(who: string, skip: Set<string>, line: string): Effect[] {
  const out: Effect[] = [];
  const ties = CAST.get(who)?.ties ?? [];
  const D: Partial<Record<string, number>> = { family: -0.2, partner: -0.15, friend: -0.1 };
  for (const t of ties) {
    const d = D[t.kind];
    if (d === undefined || skip.has(t.with)) continue;
    skip.add(t.with);
    out.push({ who: t.with, delta: d, line, why: 'tie' });
    if (out.length >= 3) break;
  }
  return out;
}

export interface TicketResult {
  ok: boolean;
  fair: boolean;
  fee: number;
  /** 被罚的人（个人的按人头） */
  charged: { who: string; items: Violation[]; fee: number }[];
  /** 开错的那几项 */
  wrong: Violation[];
  effects: Effect[];
  /** 这张单算不算进度 */
  counts: boolean;
  stageUp: boolean;
  call: boolean;
  /** 开单的对象（演出层冒气泡的那个人） */
  who: string | null;
}

/** 开单：任何一项不是真的 = 错单（他拒付、大闹） */
export function ticket(
  g: Game,
  gid: string,
  items: readonly Violation[],
  witnesses: readonly string[] = [],
): TicketResult {
  const s = st(g);
  const gd = groupDay(g, gid);
  const none: TicketResult = {
    ok: false,
    fair: false,
    fee: 0,
    charged: [],
    wrong: [],
    effects: [],
    counts: false,
    stageUp: false,
    call: false,
    who: null,
  };
  const list = VIOLATIONS.filter((v) => items.includes(v));
  if (!gd || gd.verdict || !gd.members.length || !list.length) return none;
  const now = g.s.clock.minute;
  const lead = gd.members[0];
  const wrong = list.filter((v) => liable(gd, v, now).length === 0);
  const effects: Effect[] = [];
  const skip = new Set<string>([...gd.members, ...witnesses]);
  s.total.tickets++;
  if (wrong.length) {
    // 开错了：对象 = 错的那一项该落到的人（整组的 → 带头的；个人的 → 看过的最后一个人，没看过 → 带头的）
    const who = isGroupLevel(wrong[0]) ? lead : (gd.looked[gd.looked.length - 1] ?? lead);
    s.fakes++;
    s.total.fakes++;
    effects.push({ who, delta: -1.5 * traitK(who), line: `总监冤枉我${V_NAME[wrong[0]]}`, why: 'fake' });
    effects.push(...tieEffects(who, skip, `总监冤枉了${nameOf(who)}`));
    for (const w of witnesses) effects.push({ who: w, delta: -0.1, line: '看见总监乱开单', why: 'witness' });
    gd.verdict = { kind: 'ticket', items: list, fair: false, fee: 0, who, at: now };
    s.marks.push({ who, day: s.day, kind: 'fake', items: wrong });
    trimMarks(s);
    for (const e of effects) e.delta = r1(e.delta);
    g.log({
      f: 's5',
      key: 'fake',
      text: `总监给${nameOf(who)}开错了单（${wrong.map((v) => V_NAME[v]).join('、')}），他当场大闹、拒付（错单 ${s.fakes}/${FAKES_CALL}）`,
      who,
      favor: effects[0].delta,
    });
    let call = false;
    if (s.fakes >= FAKES_CALL) {
      call = true;
      s.fakes = 0;
      s.calls++;
      s.progress = Math.max(0, s.progress - CALL_PENALTY);
      g.log({
        f: 's5',
        key: 'reprimand',
        text: `因为攒了 ${FAKES_CALL} 张错单，董事会打来电话训了总监一顿，巡查进度 −${CALL_PENALTY}`,
      });
      g.emit({ f: 's5', type: 'reprimand', data: { calls: s.calls } });
    }
    g.emit({
      f: 's5',
      type: 'ticket',
      data: { who, violation: wrong[0], items: list, fair: false, fee: 0, group: gid },
    });
    return { ...none, ok: true, wrong, effects, call, who };
  }
  // 有效单：整组的记在带头的头上，个人的按人头
  const byWho = new Map<string, Violation[]>();
  for (const v of list) for (const id of liable(gd, v, now)) byWho.set(id, [...(byWho.get(id) ?? []), v]);
  const charged = [...byWho].map(([who, vs]) => ({ who, items: vs, fee: vs.reduce((a, v) => a + FEE[v], 0) }));
  const fee = charged.reduce((a, c) => a + c.fee, 0);
  for (const c of charged) {
    effects.push({
      who: c.who,
      delta: -(0.3 + 0.15 * c.items.length) * traitK(c.who),
      line: `总监罚了我（${c.items.map((v) => V_NAME[v]).join('、')}）`,
      why: 'ticket',
    });
  }
  for (const c of charged) effects.push(...tieEffects(c.who, skip, `总监罚了${nameOf(c.who)}`));
  for (const w of witnesses) effects.push({ who: w, delta: 0.1, line: '总监秉公开了单', why: 'witness' });
  for (const e of effects) e.delta = r1(e.delta);
  const who = charged[0]?.who ?? lead;
  gd.verdict = { kind: 'ticket', items: list, fair: true, fee, who, at: now };
  s.total.fair++;
  s.total.cash += fee;
  // 长记性：被罚的那几项这几天不会再犯
  for (const c of charged)
    for (const v of c.items) s.lesson[`${isGroupLevel(v) ? gid : c.who}|${v}`] = s.day + LESSON_DAYS;
  for (const c of charged) s.marks.push({ who: c.who, day: s.day, kind: 'ticketed', items: c.items });
  trimMarks(s);
  const focus = focusOf(s.stage);
  const counts = list.some((v) => focus.includes(v));
  let stageUp = false;
  if (counts) {
    s.progress++;
    if (s.progress >= needOf(s.stage)) {
      s.stage++;
      s.progress = 0;
      stageUp = true;
    }
  }
  g.earn('s5', `ticket.${gid}`, `巡查 · ${nameOf(who)}（${list.map((v) => V_NAME[v]).join('、')}）`, fee);
  const ties = effects.filter((e) => e.why === 'tie').length;
  g.log({
    f: 's5',
    key: 'ticket',
    text: `因为${nameOf(who)}${list.map((v) => V_NAME[v]).join('、')}，总监开了提醒单（+${fee}），${nameOf(who)}好感 ${effects[0].delta}${ties ? `，他的家人朋友也不太高兴` : ''}`,
    who,
    cash: fee,
    favor: effects[0].delta,
  });
  if (stageUp) {
    const f = focusOf(s.stage);
    g.log({
      f: 's5',
      key: 'stage',
      text: f.length
        ? `巡查升到「${stageName(s.stage)}」：平板能查${f.map((v) => V_NAME[v]).join('和')}了`
        : `巡查升到「${TOP_NAME}」：六种都能查`,
    });
    g.emit({ f: 's5', type: 'stage', data: { stage: s.stage } });
  }
  g.emit({ f: 's5', type: 'ticket', data: { who, violation: list[0], items: list, fair: true, fee, group: gid } });
  return { ok: true, fair: true, fee, charged, wrong: [], effects, counts, stageUp, call: false, who };
}

export interface PassResult {
  ok: boolean;
  /** 放过的是真违规（平板能查到的那些） */
  items: Violation[];
  effects: Effect[];
  who: string | null;
}

/** 放过：真有违规 → 他欠总监一个人情（好感 +），场边排队的人觉得不公平（好感 −），明天更容易再犯；没违规 = 什么都不变 */
export function pass(g: Game, gid: string, witnesses: readonly string[] = []): PassResult {
  const s = st(g);
  const gd = groupDay(g, gid);
  if (!gd || gd.verdict || !gd.members.length) return { ok: false, items: [], effects: [], who: null };
  const now = g.s.clock.minute;
  const un = unlocked(s.stage);
  const items = un.filter((v) => liable(gd, v, now).length > 0);
  const effects: Effect[] = [];
  const offenders = new Set<string>();
  for (const v of items) for (const id of liable(gd, v, now)) offenders.add(id);
  for (const id of offenders) effects.push({ who: id, delta: 0.3, line: '总监放了我一马', why: 'spared' });
  if (items.length)
    for (const w of witnesses)
      effects.push({ who: w, delta: -0.3, line: '总监放过了违规的人，不公平', why: 'witness' });
  const who = [...offenders][0] ?? gd.members[0];
  gd.verdict = { kind: 'pass', items, fair: true, fee: 0, who, at: now };
  s.total.passes++;
  for (const v of items) {
    if (isGroupLevel(v)) s.repeat[`${gid}|${v}`] = s.day + REPEAT_DAYS;
    else for (const id of liable(gd, v, now)) s.repeat[`${id}|${v}`] = s.day + REPEAT_DAYS;
  }
  for (const id of offenders) s.marks.push({ who: id, day: s.day, kind: 'spared', items });
  trimMarks(s);
  if (items.length) {
    g.log({
      f: 's5',
      key: 'pass',
      text: `总监放过了${nameOf(who)}（${items.map((v) => V_NAME[v]).join('、')}），${witnesses.length ? '场边等着的人觉得不公平' : '没人看见'}；明天他们多半还这样`,
      who,
      favor: 0.3,
    });
  } else {
    g.log({
      f: 's5',
      key: 'clear',
      text: `总监查了${PATROL_GROUPS.find((x) => x.id === gid)?.name ?? ''}，${nameOf(who)}他们没毛病`,
    });
  }
  g.emit({ f: 's5', type: 'pass', data: { group: gid, who, items } });
  return { ok: true, items, effects, who };
}

function trimMarks(s: S5State) {
  if (s.marks.length > 40) s.marks.splice(0, s.marks.length - 40);
}

/** 第二天要演的后果（被罚的扭头、被放过的客气）：前几天的、还没演过的 */
export function pendingMarks(g: Game): Mark[] {
  const s = st(g);
  const d = g.s.clock.day;
  return s.marks.filter((m) => !m.shown && m.day < d && d - m.day <= 4);
}
export function markShown(_g: Game, m: Mark): void {
  m.shown = true;
}

/** 他这几天对总监的态度（被罚 / 被冤枉 → 扭头，被放过 → 客气）：前两天里最近的一条；今天的不算 */
export function moodToward(g: Game, who: string): Mark['kind'] | null {
  const d = g.s.clock.day;
  for (let i = st(g).marks.length - 1; i >= 0; i--) {
    const m = st(g).marks[i];
    if (m.who === who && m.day < d && d - m.day <= 2) return m.kind;
  }
  return null;
}

export const S5: FeatureDef<S5State> = {
  id: 's5',
  init: () => ({
    // 0 = 还没排：第一次用到时按今天排（ensureDay）
    day: 0,
    stage: 0,
    progress: 0,
    fakes: 0,
    calls: 0,
    total: { tickets: 0, fair: 0, fakes: 0, passes: 0, cash: 0 },
    groups: {},
    lesson: {},
    repeat: {},
    marks: [],
  }),
  dawn(g, s) {
    // 昨天的结论 → 今天的因果日志（"因为……所以……"）
    const y = g.s.clock.day - 1;
    for (const m of s.marks) {
      if (m.day !== y) continue;
      const nm = nameOf(m.who);
      const what = m.items.map((v) => V_NAME[v]).join('、');
      if (m.kind === 'ticketed')
        g.log({ f: 's5', key: 'grudge', text: `因为昨天被总监罚了（${what}），${nm}今天见了总监就扭头`, who: m.who });
      else if (m.kind === 'fake')
        g.log({ f: 's5', key: 'grudge', text: `因为昨天被总监冤枉（${what}），${nm}今天还在跟人说这事`, who: m.who });
      else if (what)
        g.log({
          f: 's5',
          key: 'spared',
          text: `因为昨天总监放了一马（${what}），${nm}今天对总监很客气——但多半还会再犯`,
          who: m.who,
        });
    }
    planDay(g, s, g.s.clock.day);
  },
};
