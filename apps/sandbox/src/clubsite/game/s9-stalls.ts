// S9 合伙摊位（意面热线 + 岛上营地）：给摊主入股，每次升级摊位看得出变化；每天的分成进摊位钱柜，钱柜几天就满要走过去收；
// 摊主是有好感的人，被叫走（S7）摊位关门。子代理 STALLS 负责。说明：docs/lab/2026-11-26-stier/stalls.md。
// 契约：查询 's9.open' (stallId) => boolean；事件 s9/invest { stall, tier }、s9/collect { stall, coins }、s9/full { stall }、s9/gift { stall }
//
// 怎么算（纯：演出只调下面的命令、只读状态）：
//   - 两个摊：餐车院子西南的汉堡拖车（达斯蒂）、喷泉广场的饮料车（温德尔）。摊主在岗的钟点 = 演员表里他的 week.hours（没给 = 7–22 点）。
//   - 第一次入股要先准备（意面老板要你穿得像投资人）：达斯蒂要你连着来他摊上买三天（每天第一份算数，一份 6 块）；
//     温德尔要一箱柠檬：餐车院子的补货堆买（40 块），晒到 18 点就坏，要当天端到广场。
//   - 档位 1（入股）… 6，每档每天的分成 SHARE[档]；钱柜装 BOX_DAYS 天的分成，满了就不再进（准则 5：不收就没有，不倒扣）。
//   - 分成在摊位开着的分钟里一点点进钱柜（摊主被叫走 / 不在岗 = 关门 = 不进）。乘子：今天的客流（种子随机 0.9–1.1）、
//     摊主好感（≥ 7 ×1.15，< 4 ×0.8）、分给你的成数（让过几成）、你今天来过（×1.25，营地鸭子"你当天去过才带客"）。
//   - 钱只在你走到钱柜前收的时候进俱乐部的账（g.earn），收盘卡上那一行就是今天收的；没收的、满了漏掉的，收盘卡写一行说明（0 元）。
//   - 升级一天最多一次，而且上次升级以后要先收过一次钱（先看看账再谈下一步）。
//   - 好感：入股 +1、升级 +0.5；钱柜满了一整天以上才去收 −0.5。
//   - 摊主来要成数（一天最多一次），跟你做过的事挂钩，看脾气：达斯蒂会来，温德尔不会。起因：钱柜满了一天多才去收、
//     连着 3 天没来、刚把他从摊上叫走（S7 的 s7/called）、好感 < 4。让一成：好感 +1.5、以后你拿的少 10%；不让：好感 −0.5。
//     好感存在演员表里（clubwalk/cast），这里只返回要改多少，演出调 cast.nudge；读好感走查询 's9.favor'（演出 provide）。
import { NAMED_BY_ID } from '../cast/named';
import type { FeatureDef, Game } from './core';

export type StallId = 'burger' | 'drinks';
export const STALLS: readonly StallId[] = ['burger', 'drinks'];

/** 第一次入股的条件 */
export type Need =
  | { kind: 'treats'; days: number; price: number } // 连着几天来买一份（每天第一份算）
  | { kind: 'gift'; item: 'lemons'; price: number; spoil: number }; // 先送一样东西来（买的价、几点坏）

export interface StallDef {
  id: StallId;
  /** 摊位名（卡上、日志里） */
  name: string;
  /** 摊主（演员表 id） */
  who: string;
  /** 在哪个场景（clubwalk 的区域 id） */
  scene: 'clubfood' | 'clubplaza';
  need: Need;
  /** 天生的客流（同档位下分成的倍数）：汉堡贵，饮料便宜 */
  base: number;
  /** 脾气：会不会来要成数 */
  grumbles: boolean;
}

export const STALL_DEFS: Record<StallId, StallDef> = {
  burger: {
    id: 'burger',
    name: '汉堡拖车',
    who: 'dusty',
    scene: 'clubfood',
    need: { kind: 'treats', days: 3, price: 6 },
    base: 1.15,
    grumbles: true,
  },
  drinks: {
    id: 'drinks',
    name: '饮料车',
    who: 'wendell',
    scene: 'clubplaza',
    need: { kind: 'gift', item: 'lemons', price: 40, spoil: 18 * 60 },
    base: 0.85,
    grumbles: false,
  },
};

/** 升到第 i 档要的钱（i = 1 是入股） */
export const COST = [0, 500, 300, 450, 600, 800, 1000] as const;
/** 第 i 档每天的分成（档位 1 = 入股以后） */
export const SHARE = [0, 120, 160, 210, 260, 320, 390] as const;
export const MAX_TIER = 6;
/** 钱柜装几天的分成 */
export const BOX_DAYS = 3;
/** 钱柜画几袋（大脚怪的意面热线：最多 10 袋） */
export const BAGS = 10;
/** 你今天来过：分成 ×1.25 */
export const VISIT_BONUS = 1.25;
/** 好感低于这个摊主就来要成数 */
export const GRUMBLE_BELOW = 4;
/** 让一成：分给你的成数最低到 */
export const CUT_MIN = 0.6;
/** 连着几天没来，摊主就来要成数 */
export const ABSENT_DAYS = 3;
export type GrumbleWhy = 'neglect' | 'absent' | 'called' | 'favor';

export interface StallSt {
  tier: number;
  /** 钱柜里的钱（小数；显示取整） */
  box: number;
  /** 分给你的成数（1 = 原样，让过一成 0.9） */
  cut: number;
  /** 上次入股 / 升级是第几天（0 = 没有） */
  stepDay: number;
  /** 上次升级以后收过钱没有 */
  collectedSince: boolean;
  /** 来过摊前的日子（最近 7 个，去重） */
  visits: number[];
  /** 入股前要送的东西送到了 */
  gifted: boolean;
  /** 买过一份的日子（达斯蒂的条件；去重） */
  treatDays: number[];
  /** 柠檬是哪天买的（0 = 没买；当天 spoil 点以前送到才算） */
  lemonDay: number;
  /** 欠着的一次"来要成数"（起因） */
  owed: GrumbleWhy | null;
  /** 钱柜满的那天（null = 没满） */
  fullDay: number | null;
  /** 一共满过几次 */
  fulls: number;
  /** 今天满了以后漏掉的 */
  lost: number;
  /** 今天收了多少 */
  got: number;
  /** 上次来要成数是哪天（0 = 没有） */
  grumbleDay: number;
  /** 今天的客流 0.9..1.1 */
  mood: number;
  /** 一共收了几次、多少钱 */
  collects: number;
  total: number;
}

export interface S9State {
  v: 3;
  stalls: Record<StallId, StallSt>;
}

const freshStall = (): StallSt => ({
  tier: 0,
  box: 0,
  cut: 1,
  stepDay: 0,
  collectedSince: false,
  visits: [],
  gifted: false,
  treatDays: [],
  lemonDay: 0,
  owed: null,
  fullDay: null,
  fulls: 0,
  lost: 0,
  got: 0,
  grumbleDay: 0,
  mood: 1,
  collects: 0,
  total: 0,
});

// ── 读 ─────────────────────────────────────────────────────────────

const st = (g: Game) => {
  const s = g.st<S9State>('s9');
  if (s.v !== 3) migrate(s);
  return s;
};

/** 摊主在岗的钟点（分钟）：演员表的 week.hours，没给 = 7–22 点 */
export function hoursOf(id: StallId): [number, number] {
  const p = NAMED_BY_ID[STALL_DEFS[id].who];
  const h = p?.week?.hours ?? [7, 22];
  return [h[0] * 60, h[1] * 60];
}

export function personName(id: StallId): string {
  const p = NAMED_BY_ID[STALL_DEFS[id].who];
  return p?.nameZh ?? p?.name ?? STALL_DEFS[id].who;
}

/** 摊主被叫走了吗（S7；没有 S7 = 没被叫走） */
export function away(g: Game, id: StallId): boolean {
  const f = g.query<((who: string) => boolean) | undefined>('s7.away', undefined);
  return !!f?.(STALL_DEFS[id].who);
}

/** 摊位此刻开着吗：摊主在岗的钟点里、没被叫走 */
export function isOpen(g: Game, id: StallId, minute = g.s.clock.minute): boolean {
  const [a, b] = hoursOf(id);
  return minute >= a && minute < b && !away(g, id);
}

/** 摊主的好感（演出 provide 's9.favor'；没有 = 演员表的初始好感） */
export function favorOf(g: Game, id: StallId): number {
  const f = g.query<((who: string) => number) | undefined>('s9.favor', undefined);
  const who = STALL_DEFS[id].who;
  return f ? f(who) : (NAMED_BY_ID[who]?.favor0 ?? 5);
}

export const capOf = (id: StallId, tier: number) =>
  tier <= 0 ? 0 : Math.round(BOX_DAYS * SHARE[tier] * STALL_DEFS[id].base);
export const dailyOf = (id: StallId, tier: number) => Math.round(SHARE[Math.max(0, tier)] * STALL_DEFS[id].base);

/** 好感 → 分成乘子 */
export const favorMul = (f: number) => (f >= 7 ? 1.15 : f < GRUMBLE_BELOW ? 0.8 : 1);

/** 现在的乘子（卡上、收钱的浮字照它写；客流不算：那是每天随机的） */
export function mults(g: Game, id: StallId): { visit: number; favor: number; cut: number } {
  const s = st(g).stalls[id];
  return {
    visit: s.visits.includes(g.s.clock.day) ? VISIT_BONUS : 1,
    favor: favorMul(favorOf(g, id)),
    cut: s.cut,
  };
}

/** 照现在的乘子，第 tier 档一天大约分多少（卡上的数就是这个） */
export function estDaily(g: Game, id: StallId, tier: number): number {
  const m = mults(g, id);
  return Math.round(dailyOf(id, tier) * m.visit * m.favor * m.cut);
}

export interface StallView {
  id: StallId;
  tier: number;
  open: boolean;
  box: number;
  cap: number;
  /** 0..1 */
  fill: number;
  /** 画几袋（0..BAGS） */
  bags: number;
  full: boolean;
  /** 今天来过 */
  visited: boolean;
  gifted: boolean;
}

export function view(g: Game, id: StallId): StallView {
  const s = st(g).stalls[id];
  const cap = capOf(id, s.tier);
  const fill = cap > 0 ? Math.min(1, s.box / cap) : 0;
  return {
    id,
    tier: s.tier,
    open: isOpen(g, id),
    box: Math.floor(s.box),
    cap,
    fill,
    bags: s.box >= cap && cap > 0 ? BAGS : Math.min(BAGS - 1, Math.round(fill * BAGS)),
    full: cap > 0 && s.box >= cap,
    visited: s.visits.includes(g.s.clock.day),
    gifted: s.gifted,
  };
}

// ── 和摊主谈：这一步是什么 ─────────────────────────────────────────

export type Offer =
  | { kind: 'closed' }
  | { kind: 'need'; need: Need; have: number; want: number }
  | { kind: 'invest'; cost: number; daily: number; est: number; cap: number; afford: boolean }
  | {
      kind: 'upgrade';
      tier: number;
      cost: number;
      from: number;
      to: number;
      /** 照现在的乘子：这一档、下一档大约每天多少 */
      estFrom: number;
      est: number;
      afford: boolean;
    }
  | { kind: 'wait'; why: 'today' | 'collect' }
  | { kind: 'max' }
  | { kind: 'grumble'; cut: number; next: number; why: GrumbleWhy };

/** 摊主这会儿要不要来要成数（为什么）：脾气好的不来；欠着一次（你做过的事）或者好感太低 */
function grumbleWhy(g: Game, id: StallId): GrumbleWhy | null {
  const s = st(g).stalls[id];
  if (!STALL_DEFS[id].grumbles) return null;
  if (s.tier < 1 || s.grumbleDay === g.s.clock.day || s.cut <= CUT_MIN + 1e-9) return null;
  if (s.owed) return s.owed;
  if (favorOf(g, id) < GRUMBLE_BELOW) return 'favor';
  return null;
}

/** 入股条件的进度：have / want */
export function needProgress(g: Game, id: StallId): { have: number; want: number } {
  const s = st(g).stalls[id];
  const n = STALL_DEFS[id].need;
  if (n.kind === 'treats') return { have: s.treatDays.length, want: n.days };
  return { have: s.gifted ? 1 : 0, want: 1 };
}

/** 今天还能买一份（达斯蒂的条件，每天第一份算） */
export const canTreat = (g: Game, id: StallId) =>
  STALL_DEFS[id].need.kind === 'treats' &&
  st(g).stalls[id].tier === 0 &&
  !st(g).stalls[id].treatDays.includes(g.s.clock.day);

/** 手里的柠檬还新鲜吗（今天买的、还没到坏的钟点） */
export function lemonsFresh(g: Game, id: StallId): boolean {
  const s = st(g).stalls[id];
  const n = STALL_DEFS[id].need;
  return n.kind === 'gift' && s.lemonDay === g.s.clock.day && g.s.clock.minute < n.spoil;
}

/** 走到摊位找摊主谈：这一步是什么（演出据此画卡、冒泡；不改状态） */
export function offer(g: Game, id: StallId): Offer {
  if (!isOpen(g, id)) return { kind: 'closed' };
  const s = st(g).stalls[id];
  const day = g.s.clock.day;
  const why = grumbleWhy(g, id);
  if (why) return { kind: 'grumble', cut: s.cut, next: Math.max(CUT_MIN, round2(s.cut - 0.1)), why };
  if (s.tier === 0) {
    const n = STALL_DEFS[id].need;
    const { have, want } = needProgress(g, id);
    if (have < want) return { kind: 'need', need: n, have, want };
    return {
      kind: 'invest',
      cost: COST[1],
      daily: dailyOf(id, 1),
      est: estDaily(g, id, 1),
      cap: capOf(id, 1),
      afford: g.s.cash >= COST[1],
    };
  }
  if (s.tier >= MAX_TIER) return { kind: 'max' };
  if (s.stepDay >= day) return { kind: 'wait', why: 'today' };
  if (!s.collectedSince) return { kind: 'wait', why: 'collect' };
  const t = s.tier + 1;
  return {
    kind: 'upgrade',
    tier: t,
    cost: COST[t],
    from: dailyOf(id, s.tier),
    to: dailyOf(id, t),
    estFrom: estDaily(g, id, s.tier),
    est: estDaily(g, id, t),
    afford: g.s.cash >= COST[t],
  };
}

const round2 = (x: number) => Math.round(x * 100) / 100;

// ── 命令 ───────────────────────────────────────────────────────────

/** 结果：好感要改多少（演出调 cast.nudge），记忆里留哪句 */
export interface Res {
  ok: boolean;
  favor: number;
  memo?: string;
}

/** 在他摊上买一份（达斯蒂的条件：每天第一份算一天）；钱从俱乐部的账出 */
export function treat(g: Game, id: StallId): Res {
  const n = STALL_DEFS[id].need;
  if (n.kind !== 'treats' || !canTreat(g, id) || !isOpen(g, id)) return { ok: false, favor: 0 };
  const s = st(g).stalls[id];
  s.treatDays.push(g.s.clock.day);
  g.earn('s9', `treat.${id}`, `在${STALL_DEFS[id].name}买了一份`, -n.price);
  g.log({
    f: 's9',
    key: 'treat',
    text: `总监在${personName(id)}的${STALL_DEFS[id].name}买了一份`,
    who: STALL_DEFS[id].who,
    cash: -n.price,
    favor: 0.3,
  });
  return { ok: true, favor: 0.3, memo: s.treatDays.length > 1 ? '总监又来买了一份' : '总监来买了一份' };
}

/** 买一箱柠檬（温德尔的条件）：从补货堆买，当天 spoil 点以前送到 */
export function buyLemons(g: Game, id: StallId): boolean {
  const n = STALL_DEFS[id].need;
  const s = st(g).stalls[id];
  if (n.kind !== 'gift' || s.gifted || s.tier > 0 || g.s.clock.minute >= n.spoil) return false;
  s.lemonDay = g.s.clock.day;
  g.earn('s9', `lemons.${id}`, '补货堆买了一箱柠檬', -n.price);
  g.log({ f: 's9', key: 'lemons', text: `总监买了一箱柠檬给${personName(id)}（晒到 18 点就坏）`, cash: -n.price });
  return true;
}

/** 柠檬晒坏了（演出在过了钟点时调：手里的那箱扔掉） */
export function spoilLemons(g: Game, id: StallId): void {
  const s = st(g).stalls[id];
  if (!s.lemonDay) return;
  s.lemonDay = 0;
  g.log({ f: 's9', key: 'lemons.spoil', text: '那箱柠檬在太阳底下晒坏了，没送到' });
}

/** 入股前送东西（温德尔的一箱柠檬，要新鲜的） */
export function gift(g: Game, id: StallId): Res {
  const s = st(g).stalls[id];
  const n = STALL_DEFS[id].need;
  if (n.kind !== 'gift' || s.gifted || s.tier > 0 || !lemonsFresh(g, id)) return { ok: false, favor: 0 };
  s.gifted = true;
  s.lemonDay = 0;
  g.log({
    f: 's9',
    key: 'gift',
    text: `总监搬了一箱柠檬给${personName(id)}，他愿意谈入股了`,
    who: STALL_DEFS[id].who,
    favor: 0.5,
  });
  g.emit({ f: 's9', type: 'gift', data: { stall: id } });
  return { ok: true, favor: 0.5, memo: '总监给我搬来一箱柠檬' };
}

/** 入股 / 升级一档（offer 是 invest / upgrade 且钱够） */
export function step(g: Game, id: StallId): Res {
  const o = offer(g, id);
  if ((o.kind !== 'invest' && o.kind !== 'upgrade') || !o.afford) return { ok: false, favor: 0 };
  const s = st(g).stalls[id];
  const d = STALL_DEFS[id];
  const t = s.tier + 1;
  const who = personName(id);
  g.earn('s9', `invest.${id}`, t === 1 ? `入股 · ${d.name}` : `升级 · ${d.name}`, -COST[t]);
  s.tier = t;
  s.stepDay = g.s.clock.day;
  s.collectedSince = false;
  // 钱柜换大了：重新算满没满
  if (s.box < capOf(id, t)) s.fullDay = null;
  const favor = t === 1 ? 1 : 0.5;
  g.log({
    f: 's9',
    key: t === 1 ? 'invest' : 'upgrade',
    text:
      t === 1
        ? `总监给${who}的${d.name}入了股（${COST[t]}），以后每天分成进摊位的钱柜`
        : `${who}的${d.name}升了一档（${COST[t]}）`,
    who: d.who,
    cash: -COST[t],
    favor,
  });
  g.emit({ f: 's9', type: 'invest', data: { stall: id, tier: t } });
  return { ok: true, favor, memo: t === 1 ? `总监入股了${d.name}` : `总监又投了${d.name}一笔` };
}

/** 收钱柜（要走到跟前）；返回收了多少 */
/**
 * 收钱：share = 这一下拿走钱柜里的几成（抽屉里一袋一袋拿：还剩 n 袋时拿一袋 = 1/n；最后一袋 = 1 拿光）。
 * 满了一天以上才来收（neglect）只在这次开柜的第一袋算
 */
export function collect(g: Game, id: StallId, share = 1): Res & { coins: number; neglect: boolean } {
  const s = st(g).stalls[id];
  const all = Math.floor(s.box);
  const coins = share >= 1 ? all : Math.min(all, Math.max(1, Math.floor(s.box * Math.max(0, share))));
  if (s.tier < 1 || coins < 1) return { ok: false, favor: 0, coins: 0, neglect: false };
  const d = STALL_DEFS[id];
  const day = g.s.clock.day;
  // 满了一整天以上才来收：摊主觉得你不上心
  const neglect = s.fullDay != null && day - s.fullDay >= 1;
  s.box -= coins;
  s.fullDay = null;
  s.collectedSince = true;
  if (neglect && STALL_DEFS[id].grumbles) s.owed = 'neglect';
  s.got += coins;
  if (share >= 1) s.collects += 1;
  s.total += coins;
  g.earn('s9', `collect.${id}`, `${d.name}分成`, coins);
  const favor = neglect ? -0.5 : 0;
  g.log({
    f: 's9',
    key: 'collect',
    text: neglect
      ? `${d.name}的钱柜满了好几天才去收（${coins}），${personName(id)}有点不高兴`
      : `去${d.name}收了钱柜（${coins}）`,
    who: d.who,
    cash: coins,
    favor: favor || undefined,
  });
  g.emit({ f: 's9', type: 'collect', data: { stall: id, coins } });
  return { ok: true, favor, coins, neglect, memo: neglect ? '钱柜满了好几天才来收' : undefined };
}

/** 摊主来要成数：give = 让一成 */
export function answerGrumble(g: Game, id: StallId, give: boolean): Res {
  const o = offer(g, id);
  if (o.kind !== 'grumble') return { ok: false, favor: 0 };
  const s = st(g).stalls[id];
  s.grumbleDay = g.s.clock.day;
  s.owed = null;
  const d = STALL_DEFS[id];
  const who = personName(id);
  if (give) {
    s.cut = o.next;
    g.log({
      f: 's9',
      key: 'grumble.give',
      text: `${who}来要成数，总监让了一成（以后拿 ${Math.round(s.cut * 100)}%）`,
      who: d.who,
      favor: 1.5,
    });
    return { ok: true, favor: 1.5, memo: '总监让了一成分成' };
  }
  g.log({ f: 's9', key: 'grumble.keep', text: `${who}来要成数，总监没让`, who: d.who, favor: -0.5 });
  return { ok: true, favor: -0.5, memo: '要多分一点，总监没答应' };
}

/** 总监走到摊前（开着的时候）：记今天来过；返回是不是今天第一次 */
export function visit(g: Game, id: StallId): boolean {
  const s = st(g).stalls[id];
  const day = g.s.clock.day;
  if (s.visits.includes(day)) return false;
  s.visits.push(day);
  if (s.visits.length > 7) s.visits.splice(0, s.visits.length - 7);
  return true;
}

/** 分成进钱柜：从 from 分钟到 to 分钟（同一天） */
function accrue(g: Game, id: StallId, from: number, to: number) {
  const s = st(g).stalls[id];
  if (s.tier < 1) return;
  const [a, b] = hoursOf(id);
  const lo = Math.max(from, a);
  const hi = Math.min(to, b);
  if (hi <= lo || away(g, id)) return;
  const cap = capOf(id, s.tier);
  const m = mults(g, id);
  const perMin = (dailyOf(id, s.tier) * s.mood * m.favor * m.cut * m.visit) / (b - a);
  const add = perMin * (hi - lo);
  const room = cap - s.box;
  if (add <= room) {
    s.box += add;
    return;
  }
  s.box = cap;
  s.lost += add - Math.max(0, room);
  if (s.fullDay == null) {
    s.fullDay = g.s.clock.day;
    s.fulls += 1;
    g.log({
      f: 's9',
      key: 'full',
      text: `${STALL_DEFS[id].name}的钱柜满了，再不收就不进钱了`,
      who: STALL_DEFS[id].who,
    });
    g.emit({ f: 's9', type: 'full', data: { stall: id } });
  }
}

export function provideS9(g: Game): void {
  g.provide('s9.open', (id: string) => (id in STALL_DEFS ? isOpen(g, id as StallId) : false));
}

/** 旧存档（第 1、2 版）补成现在的形状 */
function migrate(s: S9State): void {
  const any = s as unknown as { v: number; stalls: Record<string, Partial<StallSt>> };
  for (const id of STALLS) any.stalls[id] = { ...freshStall(), ...(any.stalls[id] ?? {}) };
  delete any.stalls.coffee;
  any.v = 3;
}

/** 摊主被总监叫走（S7）：脾气坏的记一笔 */
function onCalled(g: Game, who: unknown) {
  for (const id of STALLS) {
    const s = st(g).stalls[id];
    if (STALL_DEFS[id].who === who && s.tier >= 1 && STALL_DEFS[id].grumbles) s.owed = 'called';
  }
}

export const S9: FeatureDef<S9State> = {
  id: 's9',
  init(g) {
    provideS9(g);
    return { v: 3, stalls: { burger: freshStall(), drinks: freshStall() } };
  },
  tick(g, s, minutes) {
    if (!g.query('s9.open', undefined)) provideS9(g);
    if (s.v !== 3) migrate(s);
    const now = g.s.clock.minute;
    for (const id of STALLS) if (s.stalls[id]) accrue(g, id, now - minutes, now);
  },
  close(g, s) {
    for (const id of STALLS) {
      const x = s.stalls[id];
      if (!x || x.tier < 1) continue;
      const name = STALL_DEFS[id].name;
      if (x.lost >= 1) g.earn('s9', `lost.${id}`, `${name}钱柜满了：${Math.round(x.lost)} 没进账`, 0);
      else if (x.box >= 1) g.earn('s9', `box.${id}`, `${name}钱柜里 ${Math.floor(x.box)} 还没收`, 0);
    }
  },
  on(g, s, ev) {
    if (ev.f === 's7' && ev.type === 'called' && s?.stalls) onCalled(g, ev.data?.who);
  },
  dawn(g, s) {
    if (s.v !== 3) migrate(s);
    const r = g.rng('s9.mood');
    const day = g.s.clock.day;
    for (const id of STALLS) {
      const x = s.stalls[id];
      if (!x) continue;
      // 连着几天没来：脾气坏的记一笔
      const last = Math.max(x.stepDay, ...x.visits, 0);
      if (STALL_DEFS[id].grumbles && x.tier >= 1 && !x.owed && day - last > ABSENT_DAYS) x.owed = 'absent';
      x.lost = 0;
      x.got = 0;
      x.mood = round2(0.9 + 0.2 * r());
    }
  },
};
