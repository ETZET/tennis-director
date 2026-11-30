// S5 场地巡查（交警开罚单的翻版）：拿平板查一组人，开提醒单收钱、扣好感；放过少收钱、排队的人觉得不公平；
// 开错 3 次董事会来电（扣进度不降级）；每个阶段只盯两种违规。子代理 PATROL 负责。说明：docs/lab/2026-11-26-stier/patrol.md。
//
// 第 2 版（第 1 轮评判之后）：
//   - 平板只给原始事实（谁订的、登记几个人、几点到几点、现在几点、会籍到哪天），判断留给玩家；每个阶段至少一种要走近看（手环、鞋底、狗）。
//   - 单子对到人：点谁就是给谁开；每一项都要落在他身上，不然是错单。
//   - 取舍是实打实的钱：被罚的会员好感掉到底（或者本来就讲排场、爱抱怨）→ 第二天退掉订场（−40 / −80）；
//     放过的人好感够高、又爱交朋友 → 第二天带朋友来入会（+60）或者买一节课（+30）；放过时有人在排队等这片场 → 声望 −1、排队的人好感 −0.4。
//
// 契约：事件 s5/ticket { who, violation, items, fair, fee, group }、s5/reprimand { calls }、s5/stage、s5/disturb、s5/pass、s5/after { who, kind, amount }。
// 好感的变化由这里算好（Effect[]），演出层逐条 cast.nudge；好感的当前值由演出层传进来（ctx.favor）。
//
// 命令（演出层调）：
//   seen(g, gid, members)              这组人进了视野（members = 场上的人，按槽位顺序；第一个 = 带头 / 订场的人）：落实今天的记录
//   open(g, gid, playing)              看平板；playing = 正在打一分 → 打扰（每组一天一次）
//   look(g, gid, who)                  走近看了他（手环、鞋底、狗）
//   view(g, gid, who?)                 平板上显示什么（原始事实，按阶段解锁）
//   preview(g, gid, who, ctx)          开单 / 放过各会怎样（按钮上的代价）
//   ticket(g, gid, who, items, ctx)    给 who 开单
//   pass(g, gid, who, ctx)             放过这组
import { CAST } from '../cast';
import type { FeatureDef, Game } from './core';
import { CLOSE_MIN } from './types';

export type Violation = 'nobook' | 'guest' | 'overtime' | 'shoes' | 'expired' | 'dog';
export const VIOLATIONS: readonly Violation[] = ['nobook', 'guest', 'overtime', 'shoes', 'expired', 'dog'];
/** 整组的违规（组里谁都能开） */
export const GROUP_LEVEL: readonly Violation[] = ['nobook', 'overtime'];
const isGroupLevel = (v: Violation) => GROUP_LEVEL.includes(v);

/** 每一项的罚款（进俱乐部的账） */
export const FEE: Record<Violation, number> = { nobook: 50, guest: 30, overtime: 40, shoes: 20, expired: 60, dog: 25 };

export const V_NAME: Record<Violation, string> = {
  nobook: '没订场占场',
  guest: '客人没登记',
  overtime: '超时不下场',
  shoes: '黑底鞋上场',
  expired: '会籍过期',
  dog: '带狗进场',
};

/** 每个阶段只盯两种（一种看平板对得出，一种要走近看）；开够 need 张有效单进下一阶段 */
export const STAGES: readonly { focus: readonly [Violation, Violation]; need: number; name: string }[] = [
  { focus: ['nobook', 'guest'], need: 2, name: '见习巡查' },
  { focus: ['overtime', 'shoes'], need: 3, name: '巡查' },
  { focus: ['expired', 'dog'], need: 4, name: '场地主管' },
];
export const TOP_NAME = '巡查长';
export const FAKES_CALL = 3;
export const CALL_PENALTY = 2;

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
  why: 'ticket' | 'tie' | 'fake' | 'witness' | 'spared' | 'disturb';
  /** 牵连：和被罚的人是什么关系（"家人"） */
  rel?: string;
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
  /** 订场记录上的名字（没订 = 别人的名字或者 null） */
  bookedBy: string | null;
  /** 订场时登记了几个人 */
  registered: number;
  /** 没登记的那个人（没手环） */
  unreg: string | null;
  personal: Record<string, Violation[]>;
  /** 会籍到第几天（会员才有） */
  expiry: Record<string, number>;
  looked: string[];
  disturbed: boolean;
  verdict: Verdict | null;
}

export interface Mark {
  who: string;
  day: number;
  kind: 'ticketed' | 'fake' | 'spared';
  items: Violation[];
  shown?: boolean;
  /** 放过时点的那个人（第二天的日志只写他，不把整组人一个个列出来） */
  lead?: boolean;
}

/** 第二天兑现的事（退场、带朋友来） */
export interface After {
  who: string;
  day: number;
  kind: 'cancel' | 'bring' | 'lesson';
  amount: number;
  done?: boolean;
  /** 演出层见到他时演过了 */
  shown?: boolean;
  /** 是排队的人（因为总监放过了别人而退订） */
  queue?: boolean;
  /** 为什么（第一次发生时日志点破、人物卡上记一条认识） */
  why?: Trait;
}

/** 玩家要自己摸出来的性子：后果第一次发生时点破（日志一句"因为……" + 人物卡 cast.learn） */
export type Trait = 'proud' | 'grudge' | 'sore' | 'fair' | 'social' | 'spender' | 'focused';
export const TRAIT_LEARN: Record<Trait, { icon: string; line: string }> = {
  proud: { icon: 's5-cancel', line: '爱面子' },
  grudge: { icon: 'grr', line: '记仇' },
  sore: { icon: 'grr', line: '心里有气' },
  fair: { icon: 'grr', line: '看不得不公平' },
  social: { icon: 'heart', line: '爱交朋友' },
  spender: { icon: 'coin', line: '舍得花钱' },
  focused: { icon: 'clock', line: '打球专注' },
};

export interface S5State {
  day: number;
  stage: number;
  progress: number;
  fakes: number;
  calls: number;
  total: { tickets: number; fair: number; fakes: number; passes: number; cash: number };
  groups: Record<string, GroupDay>;
  lesson: Record<string, number>;
  repeat: Record<string, number>;
  marks: Mark[];
  after: After[];
  /** 已经点破过的"他 | 性子"（只点破一次） */
  learned: string[];
  /** 谁哪天带过生意来（隔 BRING_GAP 天才会再带） */
  brought: Record<string, number>;
  /** 老场地经理当面交代过规矩、交了平板的那天（没交代过 = 0）：之前不开巡查（review-3 第五节 S5、第二节第 8 条） */
  briefed?: number;
  /** 交过巡场报告的那天（一天一张） */
  reported?: number;
}

export interface PatrolCtx {
  /** 排队等这片场的人（看得见你放没放过） */
  witnesses?: readonly string[];
  /** 好感的当前值（演员表的；不给 = 5） */
  favor?: (id: string) => number;
}

const st = (g: Game) => g.st<S5State>('s5');

const BASE: Record<Violation, number> = {
  nobook: 0.16,
  guest: 0.16,
  overtime: 0.14,
  shoes: 0.14,
  expired: 0.12,
  dog: 0.1,
};
const LESSON_DAYS = 3;
const REPEAT_DAYS = 2;
/** 好感变化的基数 */
const D_TICKET = 0.35;
const D_TICKET_ITEM = 0.15;
const D_SPARED = 0.4;
const D_QUEUE = -0.4;
const D_FAKE = -1.5;
/** 被罚后好感低于这个（或者讲排场、爱抱怨）的会员第二天退场 */
const CANCEL_BELOW = 4;
/** 放过以后好感到这个、又爱交朋友 / 舍得花钱的人第二天带朋友来 / 买课 */
const BRING_AT = 5.4;
const BRING_GAP = 3;
/** 排队的会员被你的"放过"气到好感低于这个 → 明天退订（不来了） */
const QUEUE_CANCEL_BELOW = 3;
const QUEUE_CANCEL = 40;

// ── 查询（纯） ──

export function stageName(stage: number): string {
  return STAGES[stage]?.name ?? TOP_NAME;
}
export function focusOf(stage: number): readonly Violation[] {
  return STAGES[stage]?.focus ?? [];
}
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
/** 写日志用的名字：演出层 provide 了 'cast.name'（中文界面中文名）就用它，不然用演员表的名 */
const nameIn = (g: Game, id: string | null | undefined): string =>
  (id ? g.query<((x: string) => string) | null>('cast.name', null)?.(id) : null) ?? nameOf(id);

/** 这一项现在是不是真的；真的 → 谁身上有（整组的 = 组里每个人） */
export function liable(gd: GroupDay, v: Violation, now: number): string[] {
  if (!gd.members.length) return [];
  if (v === 'nobook') return gd.booked ? [] : [...gd.members];
  if (v === 'overtime') return gd.booked && now >= gd.to ? [...gd.members] : [];
  if (v === 'guest') return gd.booked && gd.unreg ? [gd.unreg] : [];
  return gd.members.filter((id) => gd.personal[id]?.includes(v));
}

/** 这组人现在有哪些违规（真相；测试和场景脚本用） */
export function truth(g: Game, gid: string): Violation[] {
  const gd = groupDay(g, gid);
  if (!gd) return [];
  const now = g.s.clock.minute;
  if (!gd.members.length)
    return VIOLATIONS.filter((v) =>
      v === 'nobook' ? !gd.booked : v === 'overtime' ? gd.booked && now >= gd.to : gd.plan.includes(v),
    );
  return VIOLATIONS.filter((v) => liable(gd, v, now).length > 0);
}
/** who 身上现在有哪些（场景脚本、测试用） */
export function truthOf(g: Game, gid: string, who: string): Violation[] {
  const gd = groupDay(g, gid);
  if (!gd) return [];
  return VIOLATIONS.filter((v) => liable(gd, v, g.s.clock.minute).includes(who));
}

/** 他的前科（以前被罚 / 被放过 / 被冤枉了几次） */
export function record(g: Game, who: string): { ticketed: number; spared: number; fake: number } {
  const r = { ticketed: 0, spared: 0, fake: 0 };
  for (const m of st(g).marks) if (m.who === who) r[m.kind]++;
  return r;
}

export interface TabletPerson {
  id: string;
  /** 今天的客人（没有会籍） */
  guest: boolean;
  /** 手环（登记过的人都戴）：走近看过 → true / false；没看 = null */
  band: boolean | null;
  /** 鞋底黑：看过 → true / false；没看 = null；阶段没解锁 = undefined */
  shoes?: boolean | null;
  /** 会籍到第几天（会员；阶段没解锁 = undefined；不是会员 = null） */
  expiry?: number | null;
  /** 狗是他的：看过 → true / false；没看 = null；阶段没解锁 = undefined */
  dog?: boolean | null;
  looked: boolean;
}

export interface TabletView {
  gid: string;
  name: string;
  stage: number;
  progress: number;
  need: number;
  unlocked: Violation[];
  /** 订场记录：谁订的（可能不在场上）、登记几个人、时段；没人订 = bookedBy null 且 booked false */
  booked: boolean;
  bookedBy: string | null;
  registered: number;
  from: number;
  to: number;
  /** 现在几点、第几天（原始事实；第 2 阶段起平板上才有钟） */
  now: number;
  day: number;
  people: TabletPerson[];
  verdict: Verdict | null;
}

/** 平板上显示什么：原始事实，不下结论 */
export function view(g: Game, gid: string): TabletView | null {
  const s = st(g);
  const gd = groupDay(g, gid);
  const grp = PATROL_GROUPS.find((x) => x.id === gid);
  if (!gd || !grp) return null;
  const un = unlocked(s.stage);
  return {
    gid,
    name: grp.name,
    stage: s.stage,
    progress: s.progress,
    need: needOf(s.stage),
    unlocked: un,
    booked: gd.booked,
    bookedBy: gd.bookedBy,
    registered: gd.registered,
    from: gd.from,
    to: gd.to,
    now: g.s.clock.minute,
    day: g.s.clock.day,
    people: gd.members.map((id) => {
      const seen = gd.looked.includes(id);
      const has = (v: Violation) => !!gd.personal[id]?.includes(v);
      return {
        id,
        guest: !isMember(id),
        looked: seen,
        band: seen ? hasBand(gd, id) : null,
        shoes: un.includes('shoes') ? (seen ? has('shoes') : null) : undefined,
        expiry: un.includes('expired') ? (gd.expiry[id] ?? null) : undefined,
        dog: un.includes('dog') ? (seen ? has('dog') : null) : undefined,
      };
    }),
    verdict: gd.verdict,
  };
}

const hasBand = (gd: GroupDay, id: string) => gd.booked && id !== gd.unreg;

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
      if (active(s.lesson, key, day)) continue;
      let p = BASE[v];
      if (focus.includes(v)) p *= 1.7;
      if (active(s.repeat, key, day)) p *= 2.2;
      if (roll < p) kinds.push(v);
    }
    if (kinds.includes('nobook')) kinds = kinds.filter((v) => v !== 'guest' && v !== 'overtime');
    kinds = kinds.slice(0, 2);
    s.groups[grp.id] = makeGroup(r, kinds);
  }
  // 每天至少有一组（第一阶段两组）犯了这个阶段盯的那两种之一
  const want = s.stage === 0 ? 2 : 1;
  const hasFocus = (gid: string) => s.groups[gid].plan.some((v) => focus.includes(v));
  for (let k = 0; k < 4 && focus.length; k++) {
    const ids = PATROL_GROUPS.map((x) => x.id);
    if (ids.filter(hasFocus).length >= want) break;
    const free = ids.filter((id) => !hasFocus(id));
    const gid = free[Math.floor(r() * free.length)];
    const ok = focus.filter((v) => !active(s.lesson, `${gid}|${v}`, day));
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
    to = kinds.includes('overtime') ? from + 120 + Math.floor(r() * 4) * 30 : CLOSE_MIN;
  }
  return {
    plan: kinds,
    booked,
    from,
    to,
    members: [],
    bookedBy: null,
    registered: 0,
    unreg: null,
    personal: {},
    expiry: {},
    looked: [],
    disturbed: false,
    verdict: null,
  };
}

const MEMBER_KINDS = new Set(['founder', 'annual', 'monthly', 'family', 'junior']);
const isMember = (id: string) => MEMBER_KINDS.has(CAST.get(id)?.member.kind ?? 'none');
const DARK_SHOES = new Set(['black', 'charcoal', 'navy', 'gray', 'brown']);

function eligible(v: Violation, id: string): number {
  const p = CAST.get(id);
  if (v === 'expired') return isMember(id) ? 1 : 0;
  if (v === 'dog') return p && p.look.body === 'adult' ? 1 : 0;
  if (v === 'shoes') return p && DARK_SHOES.has(p.look.shoes) ? 1.5 : 1;
  return 1;
}

function pick(r: () => number, cands: { id: string; w: number }[]): string | null {
  const roll = r();
  if (!cands.length) return null;
  const sum = cands.reduce((a, c) => a + c.w, 0);
  let acc = 0;
  for (const c of cands) {
    acc += c.w / sum;
    if (roll < acc) return c.id;
  }
  return cands[cands.length - 1].id;
}

/** 这组人进了视野：落实今天的记录（订场人、登记人数、谁没登记、个人的违规、会籍到期日）。每天第一次 */
export function seen(g: Game, gid: string, members: readonly string[]): GroupDay | null {
  const s = st(g);
  const gd = groupDay(g, gid);
  if (!gd || gd.members.length || !members.length) return gd;
  gd.members = [...new Set(members)];
  const r = g.rng('s5:who');
  const lead = gd.members[0];
  if (gd.booked) {
    gd.bookedBy = lead;
    gd.registered = gd.members.length;
    if (gd.plan.includes('guest') && gd.members.length > 1) {
      // 没登记的：先挑今天的客人，没有就挑除了订场人以外的人
      const rest = gd.members.slice(1);
      const guests = rest.filter((id) => !isMember(id));
      const id = pick(
        r,
        (guests.length ? guests : rest)
          .filter((x) => !active(s.lesson, `${x}|guest`, s.day))
          .map((x) => ({ id: x, w: 1 })),
      );
      if (id) {
        gd.unreg = id;
        gd.registered -= 1;
      } else gd.plan = gd.plan.filter((v) => v !== 'guest');
    }
  } else {
    // 没订场：平板上要么空着，要么是别人的名字（订了另一个时段 / 另一片场）—— 对一对场上的脸才知道
    const roll = r();
    if (roll < 0.5) {
      const others = CAST.roster().filter(
        (p) => p.role === 'member' && p.tier === 'named' && !gd.members.includes(p.id),
      );
      const o = others[Math.floor(r() * others.length)];
      gd.bookedBy = o?.id ?? null;
      gd.registered = 2;
    }
  }
  for (const v of gd.plan) {
    if (isGroupLevel(v) || v === 'guest') continue;
    const cands: { id: string; w: number }[] = [];
    for (const id of gd.members) {
      if (active(s.lesson, `${id}|${v}`, s.day)) continue;
      let w = eligible(v, id);
      if (active(s.repeat, `${id}|${v}`, s.day)) w *= 3;
      if (w > 0) cands.push({ id, w });
    }
    const id = pick(r, cands);
    if (id) (gd.personal[id] ??= []).push(v);
  }
  for (const id of gd.members) {
    if (!isMember(id)) continue;
    const roll = r();
    gd.expiry[id] = gd.personal[id]?.includes('expired')
      ? s.day - 1 - Math.floor(roll * 5)
      : s.day + 6 + Math.floor(roll * 40);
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
      text: `总监在${nameIn(g, gd.members[0])}他们打一分的时候去查场，打断了比赛`,
      who: gd.members[0],
    });
    // 专注 / 好胜的人被打断最不高兴：第一次点破
    for (const id of gd.members) {
      const t = CAST.get(id)?.traits ?? [];
      if (t.includes('focused') || t.includes('competitive'))
        learn(g, id, 'focused', `因为${nameIn(g, id)}打球专注，被打断的时候脸色最难看`);
    }
    g.emit({ f: 's5', type: 'disturb', data: { group: gid } });
  }
  return { effects };
}

export interface LookFacts {
  band: boolean;
  shoes: boolean;
  dog: boolean;
}
/** 走近看了一个人：手环、鞋底、狗 */
export function look(g: Game, gid: string, who: string): LookFacts | null {
  const gd = groupDay(g, gid);
  if (!gd?.members.includes(who)) return null;
  if (!gd.looked.includes(who)) gd.looked.push(who);
  const has = (v: Violation) => !!gd.personal[who]?.includes(v);
  return { band: hasBand(gd, who), shoes: has('shoes'), dog: has('dog') };
}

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

/** 他对俱乐部值多少：被罚狠了会退掉的订场（会员才有）、被放过会带来的生意 */
export function stakeOf(id: string): { cancel: number; bring: number; bringKind: 'bring' | 'lesson' | null } {
  const p = CAST.get(id);
  if (!p) return { cancel: 0, bring: 0, bringKind: null };
  const member = isMember(id);
  const big = p.member.kind === 'founder' || p.traits.includes('vip') || p.attrs.spend >= 70;
  const cancel = member ? (big ? 80 : 40) : 0;
  if (p.attrs.social >= 55) return { cancel, bring: 60, bringKind: 'bring' };
  if (p.attrs.spend >= 55) return { cancel, bring: 30, bringKind: 'lesson' };
  return { cancel, bring: 0, bringKind: null };
}
const touchy = (id: string) => {
  const t = CAST.get(id)?.traits ?? [];
  return t.includes('vip') || t.includes('grumpy');
};

const REL: Record<string, string> = { family: '家人', partner: '搭档', friend: '朋友' };
/** 关系网：家人、搭档、朋友（最多 3 个）也有一点 */
function tieEffects(who: string, skip: Set<string>, line: string): Effect[] {
  const out: Effect[] = [];
  const D: Partial<Record<string, number>> = { family: -0.2, partner: -0.15, friend: -0.1 };
  for (const t of CAST.get(who)?.ties ?? []) {
    const d = D[t.kind];
    if (d === undefined || skip.has(t.with)) continue;
    skip.add(t.with);
    out.push({ who: t.with, delta: d, line, why: 'tie', rel: REL[t.kind] });
    if (out.length >= 3) break;
  }
  return out;
}

/**
 * 他这个人的"风险"（只看他是谁、好感多少，不看他今天有没有违规）。不上界面（第 0 条：后果不写出来），只给对照测试和"看人下菜"的机器人用：
 *   cancel = 假如给他开一张单（一项），明天他会退掉订场的钱；bring = 假如放过他，明天他带来的生意
 */
export function riskOf(
  id: string,
  favor = 5,
  g?: Game,
): { cancel: number; bring: number; bringKind: 'bring' | 'lesson' | null } {
  const st0 = stakeOf(id);
  const dT = -r1((D_TICKET + D_TICKET_ITEM) * traitK(id));
  const cancel = st0.cancel && (favor + dT < CANCEL_BELOW || touchy(id)) ? st0.cancel : 0;
  const cool = g ? canBring(st(g), id, g.s.clock.day) : true;
  const bring = st0.bring && cool && favor + D_SPARED >= BRING_AT ? st0.bring : 0;
  return { cancel, bring, bringKind: bring ? st0.bringKind : null };
}
const canBring = (s: S5State, id: string, day: number) => day - ((s.brought ??= {})[id] ?? -99) >= BRING_GAP;

export interface Preview {
  /** 开单键上只写罚款（总监定的数）：这个阶段能开的项里最少、最多 */
  ticket: { feeMin: number; feeMax: number };
}
/** 按钮上写什么：只有罚款的范围（第 0 条：好感、声望、明天的钱一律不写）。和这组今天有没有违规无关 */
export function preview(g: Game): Preview {
  const fees = unlocked(st(g).stage).map((v) => FEE[v]);
  return { ticket: { feeMin: Math.min(...fees), feeMax: Math.max(...fees) } };
}

/** 退场的原因（会员才退）：讲排场 → 爱面子；爱抱怨 → 记仇；好感见底 → 心里有气 */
function cancelWhy(id: string): Trait {
  const t = CAST.get(id)?.traits ?? [];
  if (t.includes('vip')) return 'proud';
  if (t.includes('grumpy')) return 'grudge';
  return 'sore';
}

export interface TicketResult {
  ok: boolean;
  fair: boolean;
  fee: number;
  items: Violation[];
  wrong: Violation[];
  effects: Effect[];
  counts: boolean;
  stageUp: boolean;
  call: boolean;
  who: string | null;
  /** 明天他会退掉订场（−钱） */
  cancel: number;
}

/** 给 who 开单：每一项都要落在他身上，有一项不是 = 错单（他拒付、大闹） */
export function ticket(
  g: Game,
  gid: string,
  who: string,
  items: readonly Violation[],
  ctx: PatrolCtx = {},
): TicketResult {
  const s = st(g);
  const gd = groupDay(g, gid);
  const none: TicketResult = {
    ok: false,
    fair: false,
    fee: 0,
    items: [],
    wrong: [],
    effects: [],
    counts: false,
    stageUp: false,
    call: false,
    who: null,
    cancel: 0,
  };
  const list = VIOLATIONS.filter((v) => items.includes(v));
  if (!gd || gd.verdict || !gd.members.includes(who) || !list.length) return none;
  const now = g.s.clock.minute;
  const wrong = list.filter((v) => !liable(gd, v, now).includes(who));
  const witnesses = ctx.witnesses ?? [];
  const effects: Effect[] = [];
  const skip = new Set<string>([...gd.members, ...witnesses]);
  s.total.tickets++;
  if (wrong.length) {
    s.fakes++;
    s.total.fakes++;
    effects.push({ who, delta: D_FAKE * traitK(who), line: `总监冤枉我${V_NAME[wrong[0]]}`, why: 'fake' });
    effects.push(...tieEffects(who, skip, `总监冤枉了${nameIn(g, who)}`));
    for (const w of witnesses) effects.push({ who: w, delta: -0.1, line: '看见总监乱开单', why: 'witness' });
    for (const e of effects) e.delta = r1(e.delta);
    gd.verdict = { kind: 'ticket', items: list, fair: false, fee: 0, who, at: now };
    s.marks.push({ who, day: s.day, kind: 'fake', items: wrong });
    trim(s);
    g.repDelta(-1);
    g.log({
      f: 's5',
      key: 'fake',
      text: `总监给${nameIn(g, who)}开错了单（${wrong.map((v) => V_NAME[v]).join('、')}），${nameIn(g, who)}当场大闹、拒付，跑去投诉（错单 ${s.fakes}/${FAKES_CALL}）`,
      who,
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
    return { ...none, ok: true, items: list, wrong, effects, call, who };
  }
  const fee = list.reduce((a, v) => a + FEE[v], 0);
  const fav = ctx.favor?.(who) ?? 5;
  const d0 = r1(-(D_TICKET + D_TICKET_ITEM * list.length) * traitK(who));
  effects.push({ who, delta: d0, line: `总监罚了我（${list.map((v) => V_NAME[v]).join('、')}）`, why: 'ticket' });
  effects.push(...tieEffects(who, skip, `总监罚了${nameIn(g, who)}`));
  for (const e of effects) e.delta = r1(e.delta);
  // 实打实的代价：被罚的会员好感掉到底（或者讲排场、爱抱怨）→ 明天退掉订场
  const stake = stakeOf(who);
  const cancel = stake.cancel && (fav + d0 < CANCEL_BELOW || touchy(who)) ? stake.cancel : 0;
  if (cancel) s.after.push({ who, day: s.day + 1, kind: 'cancel', amount: cancel, why: cancelWhy(who) });
  gd.verdict = { kind: 'ticket', items: list, fair: true, fee, who, at: now };
  s.total.fair++;
  s.total.cash += fee;
  for (const v of list) s.lesson[`${isGroupLevel(v) ? gid : who}|${v}`] = s.day + LESSON_DAYS;
  s.marks.push({ who, day: s.day, kind: 'ticketed', items: list });
  trim(s);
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
  g.earn('s5', `ticket.${gid}`, `巡查 · ${nameIn(g, who)}（${list.map((v) => V_NAME[v]).join('、')}）`, fee);
  const ties = effects.filter((e) => e.why === 'tie');
  g.log({
    f: 's5',
    key: 'ticket',
    text: `因为${nameIn(g, who)}${list.map((v) => V_NAME[v]).join('、')}，总监开了提醒单${
      ties.length ? `，${ties.map((e) => `${nameIn(g, e.who)}（${e.rel}）`).join('、')}也不高兴` : ''
    }`,
    who,
    cash: fee,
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
  return { ok: true, fair: true, fee, items: list, wrong: [], effects, counts, stageUp, call: false, who, cancel };
}

export interface PassResult {
  ok: boolean;
  items: Violation[];
  effects: Effect[];
  who: string | null;
  offenders: string[];
  rep: number;
  /** 明天他带来的生意 */
  bring: number;
  bringKind: 'bring' | 'lesson' | null;
  /** 排队的人里明天退订的 */
  queueCancel: string[];
}

/** 放过这组：真有违规 → 违规的人好感 +（欠你人情，好感够高的明天带生意来）；排队等这片场的人好感 −、声望 −1；明天更容易再犯 */
export function pass(g: Game, gid: string, who: string, ctx: PatrolCtx = {}): PassResult {
  const s = st(g);
  const gd = groupDay(g, gid);
  const no: PassResult = {
    ok: false,
    items: [],
    effects: [],
    who: null,
    offenders: [],
    rep: 0,
    bring: 0,
    bringKind: null,
    queueCancel: [],
  };
  if (!gd || gd.verdict || !gd.members.length) return no;
  const now = g.s.clock.minute;
  const items = unlocked(s.stage).filter((v) => liable(gd, v, now).length > 0);
  const offenders = [...new Set(items.flatMap((v) => liable(gd, v, now)))];
  const effects: Effect[] = offenders.map((id) => ({
    who: id,
    delta: D_SPARED,
    line: '总监放了我一马',
    why: 'spared',
  }));
  const witnesses = items.length ? (ctx.witnesses ?? []) : [];
  for (const w of witnesses)
    effects.push({ who: w, delta: D_QUEUE, line: '总监放过了违规的人，不公平', why: 'witness' });
  const rep = witnesses.length ? -1 : 0;
  if (rep) g.repDelta(rep);
  // 排队的会员被气到底：明天不来了（退订）
  const queueCancel: string[] = [];
  for (const id of witnesses)
    if (isMember(id) && (ctx.favor?.(id) ?? 5) + D_QUEUE < QUEUE_CANCEL_BELOW) {
      queueCancel.push(id);
      s.after.push({ who: id, day: s.day + 1, kind: 'cancel', amount: QUEUE_CANCEL, queue: true, why: 'fair' });
    }
  // 实打实的回报：好感够高、爱交朋友 / 舍得花钱的人明天带生意来（只算点的这个人）
  const focus = offenders.includes(who) ? who : offenders[0];
  let bring = 0;
  let bringKind: PassResult['bringKind'] = null;
  if (focus) {
    const stake = stakeOf(focus);
    if (stake.bring && canBring(s, focus, s.day) && (ctx.favor?.(focus) ?? 5) + D_SPARED >= BRING_AT) {
      bring = stake.bring;
      bringKind = stake.bringKind;
      s.brought[focus] = s.day + 1;
      s.after.push({
        who: focus,
        day: s.day + 1,
        kind: bringKind ?? 'bring',
        amount: bring,
        why: bringKind === 'lesson' ? 'spender' : 'social',
      });
    }
  }
  gd.verdict = { kind: 'pass', items, fair: true, fee: 0, who: focus ?? who, at: now };
  s.total.passes++;
  for (const v of items) {
    if (isGroupLevel(v)) s.repeat[`${gid}|${v}`] = s.day + REPEAT_DAYS;
    else for (const id of liable(gd, v, now)) s.repeat[`${id}|${v}`] = s.day + REPEAT_DAYS;
  }
  for (const id of offenders) s.marks.push({ who: id, day: s.day, kind: 'spared', items, lead: id === focus });
  trim(s);
  const nm = nameIn(g, focus ?? who);
  if (items.length) {
    g.log({
      f: 's5',
      key: 'pass',
      text: `总监放过了${nm}（${items.map((v) => V_NAME[v]).join('、')}）${
        witnesses.length ? `，排队等场的 ${witnesses.length} 个人在嘀咕` : ''
      }`,
      who: focus,
    });
  } else {
    g.log({
      f: 's5',
      key: 'clear',
      text: `总监查了${PATROL_GROUPS.find((x) => x.id === gid)?.name ?? ''}，${nm}他们没毛病`,
    });
  }
  g.emit({ f: 's5', type: 'pass', data: { group: gid, who: focus ?? who, items } });
  return { ok: true, items, effects, who: focus ?? who, offenders, rep, bring, bringKind, queueCancel };
}

/** 第一次吃到某种后果：日志一句"因为……"点破，事件 s5/learn 让演出层在人物卡上记一条认识（cast.learn）。以后同样的事只记账 */
function learn(g: Game, who: string, trait: Trait, why: string): boolean {
  const s = st(g);
  s.learned ??= [];
  const key = `${who}|${trait}`;
  if (s.learned.includes(key)) return false;
  s.learned.push(key);
  g.log({ f: 's5', key: 'learn', text: why, who });
  g.emit({ f: 's5', type: 'learn', data: { who, trait, ...TRAIT_LEARN[trait] } });
  return true;
}
/** 老场地经理开工前当面交代（三句话、交平板）：记一下那天，以后不再交代 */
export function brief(g: Game): boolean {
  const s = st(g);
  if (s.briefed) return false;
  s.briefed = Math.max(1, g.s.clock.day);
  g.log({ f: 's5', key: 'brief', text: '老场地经理把巡查平板交给了总监：场上的人归总监查了' });
  return true;
}
export const briefed = (g: Game): boolean => !!st(g).briefed;

/** 巡场报告每报对一项给多少（事先不说；第一次进账时发票上才露名字） */
export const REPORT_PAY = 10;
/** 今天场上真的出过的事（有人上过场的组：现在为真的违规 + 已经开对的单） */
export function happened(g: Game): Violation[] {
  const out = new Set<Violation>();
  for (const grp of PATROL_GROUPS) {
    const gd = groupDay(g, grp.id);
    if (!gd?.members.length) continue;
    for (const v of truth(g, grp.id)) out.add(v);
    if (gd.verdict?.kind === 'ticket' && gd.verdict.fair) for (const v of gd.verdict.items) out.add(v);
  }
  return VIOLATIONS.filter((v) => out.has(v));
}
export const reportedToday = (g: Game): boolean => {
  ensureDay(g);
  return st(g).reported === st(g).day;
};
/**
 * 交巡场报告（保安那一半）：勾今天场上出过哪几种事。全对 → 每项 REPORT_PAY；勾了一项没出过的 → 一分不给；什么都不勾（空班）→ 什么都不算。
 * 一天一张。钱进账目 'bonus.report'（稳定的 key：发票上第一次出现时亮一下）
 */
export function report(
  g: Game,
  items: readonly Violation[],
): { ok: boolean; right: Violation[]; wrong: Violation[]; paid: number } {
  ensureDay(g);
  const s = st(g);
  if (s.reported === s.day) return { ok: false, right: [], wrong: [], paid: 0 };
  s.reported = s.day;
  const real = happened(g);
  const list = VIOLATIONS.filter((v) => items.includes(v));
  const right = list.filter((v) => real.includes(v));
  const wrong = list.filter((v) => !real.includes(v));
  const paid = wrong.length ? 0 : right.length * REPORT_PAY;
  if (paid) g.earn('s5', 'bonus.report', '巡场报告', paid);
  if (list.length)
    g.log({
      f: 's5',
      key: 'report',
      text: wrong.length
        ? `总监交了巡场报告，里面写了没发生的事（${wrong.map((v) => V_NAME[v]).join('、')}），这张没给钱`
        : `总监交了巡场报告（${right.map((v) => V_NAME[v]).join('、')}）`,
      cash: paid || undefined,
    });
  return { ok: true, right, wrong, paid };
}

/** 玩家已经知道他的这个性子了吗（演出层：认识过的人，来找你时说得更直） */
export function known(g: Game, who: string, trait: Trait): boolean {
  return (st(g).learned ?? []).includes(`${who}|${trait}`);
}

function trim(s: S5State) {
  if (s.marks.length > 60) s.marks.splice(0, s.marks.length - 60);
  if (s.after.length > 40) s.after.splice(0, s.after.length - 40);
}

/** 第二天要演的后果：前几天的、还没演过的 */
export function pendingMarks(g: Game): Mark[] {
  const d = g.s.clock.day;
  return st(g).marks.filter((m) => !m.shown && m.day < d && d - m.day <= 4);
}
export function markShown(_g: Game, m: Mark): void {
  m.shown = true;
}
/** 已经兑现、还没当面演过的（退场、带朋友来） */
export function pendingAfter(g: Game): After[] {
  return st(g).after.filter((a) => a.done && !a.shown && g.s.clock.day - a.day <= 2);
}
export function afterShown(_g: Game, a: After): void {
  a.shown = true;
}

/** 他这几天对总监的态度（被罚 / 被冤枉 → 扭头，被放过 → 客气）：前两天里最近的一条；今天的不算 */
export function moodToward(g: Game, who: string): Mark['kind'] | null {
  const d = g.s.clock.day;
  const ms = st(g).marks;
  for (let i = ms.length - 1; i >= 0; i--) {
    const m = ms[i];
    if (m.who === who && m.day < d && d - m.day <= 2) return m.kind;
  }
  return null;
}

/** 点破的那一句 */
const WHY_LINE: Record<Trait, (n: string) => string> = {
  proud: (n) => `因为${n}爱面子，当众被罚，就退了今天的场`,
  grudge: (n) => `因为${n}记仇，被罚了第二天就不来了`,
  sore: (n) => `因为${n}心里本来就有气，再被罚一次，干脆不来了`,
  fair: (n) => `因为${n}看不得不公平：排了半天队，总监却放过了占场的人`,
  social: (n) => `因为${n}爱交朋友：总监放了一马，就拉了个朋友来入会`,
  spender: (n) => `因为${n}舍得花钱：总监放了一马，就买了一节课`,
  focused: (n) => `因为${n}打球专注，被打断的时候脸色最难看`,
};

export const S5: FeatureDef<S5State> = {
  id: 's5',
  init: () => ({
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
    after: [],
    learned: [],
    brought: {},
    briefed: 0,
  }),
  dawn(g, s) {
    s.after ??= [];
    const day = g.s.clock.day;
    s.learned ??= [];
    s.brought ??= {};
    // 昨天的结论 → 今天的因果日志（只讲发生了什么，不报好感的数）
    for (const m of s.marks) {
      if (m.day !== day - 1) continue;
      const nm = nameIn(g, m.who);
      const what = m.items.map((v) => V_NAME[v]).join('、');
      if (m.kind === 'ticketed')
        g.log({ f: 's5', key: 'grudge', text: `${nm}昨天被总监罚了（${what}），今天见了总监就扭头`, who: m.who });
      else if (m.kind === 'fake')
        g.log({ f: 's5', key: 'grudge', text: `${nm}昨天被总监冤枉（${what}），今天还在跟人说这事`, who: m.who });
      else if (what && m.lead)
        g.log({ f: 's5', key: 'spared', text: `${nm}昨天被总监放了一马（${what}），今天对总监很客气`, who: m.who });
    }
    // 兑现：退场、带朋友来、买课（进今天的账）；第一次因为这种性子出事 → 点破
    for (const a of s.after) {
      if (a.done || a.day > day) continue;
      a.done = true;
      const nm = nameIn(g, a.who);
      if (a.kind === 'cancel') {
        g.earn('s5', 'cancel', `${nm}退了订场`, -a.amount);
        g.log({ f: 's5', key: 'cancel', text: `${nm}退掉了今天的订场`, who: a.who, cash: -a.amount });
        if (a.why) learn(g, a.who, a.why, WHY_LINE[a.why](nm));
      } else {
        const what = a.kind === 'bring' ? '带了个朋友来入会' : '买了一节课';
        g.earn('s5', a.kind, `${nm}${what}`, a.amount);
        g.log({ f: 's5', key: a.kind, text: `${nm}${what}`, who: a.who, cash: a.amount });
        if (a.why) learn(g, a.who, a.why, WHY_LINE[a.why](nm));
      }
      g.emit({ f: 's5', type: 'after', data: { who: a.who, kind: a.kind, amount: a.amount, why: a.why ?? null } });
    }
    planDay(g, s, day);
  },
};
