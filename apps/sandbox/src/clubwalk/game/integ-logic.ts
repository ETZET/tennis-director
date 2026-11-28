// 公共设施（INTEG）的纯逻辑：注意力预算怎么挑、来访队列什么时候放行、今天的传闻挑哪几条、收盘那句世界里的话。
// 不碰 three、DOM、Math.random，单测在 integ-logic.test.ts。演出那半在 integ-attention.ts / integ-visits.ts / integ-rumors.ts。

// ── 注意力预算 ──────────────────────────────────────────────────────────────────

/** 同一时间画面上最多几个：头顶标记、左上的条、边缘指针（review-2 第二节第 1 条） */
export const ATTENTION_LIMITS = { marks: 3, bars: 1, pointers: 2 } as const;

/** 一条申请，已经投到屏幕上（CSS 像素）；screen = null 是这帧算不出位置（人不在场景里） */
export interface AttnReq {
  key: string;
  kind: 'mark' | 'pointer';
  priority: number;
  /** 离总监多远（米）：同优先级近的先 */
  dist: number;
  screen: { x: number; y: number } | null;
  /** 申请的先后（同优先级同距离时先来的先） */
  order: number;
}

/** 头顶标记算"在画面里"的范围：和 kit.mark 贴边的范围一样（出了这个框 kit 就把它贴到画面边上） */
export function onScreen(p: { x: number; y: number }, vw: number, vh: number): boolean {
  return p.x >= 22 && p.x <= vw - 22 && p.y >= 64 && p.y <= vh - 70;
}

const byRank = (a: AttnReq, b: AttnReq) => b.priority - a.priority || a.dist - b.dist || a.order - b.order;

/**
 * 这一帧放行谁：mark 在画面里 → 抢头顶的 3 个位置；mark 在画面外 → 和 pointer 一起抢边缘的 2 个位置；
 * pointer 指的东西已经在画面里 → 不用指（不画）。返回 key → 'head' | 'edge'，没放行的不在里面。
 */
export function pickAttention(
  reqs: readonly AttnReq[],
  vw: number,
  vh: number,
  lim: { marks: number; pointers: number } = ATTENTION_LIMITS,
): Map<string, 'head' | 'edge'> {
  const heads: AttnReq[] = [];
  const edges: AttnReq[] = [];
  for (const r of reqs) {
    if (!r.screen) continue;
    const inside = onScreen(r.screen, vw, vh);
    if (r.kind === 'mark') (inside ? heads : edges).push(r);
    else if (!inside) edges.push(r);
  }
  heads.sort(byRank);
  edges.sort(byRank);
  const out = new Map<string, 'head' | 'edge'>();
  for (const r of heads.slice(0, lim.marks)) out.set(r.key, 'head');
  for (const r of edges.slice(0, lim.pointers)) out.set(r.key, 'edge');
  return out;
}

/** 左上的条：优先级最高的一个（同级先来的） */
export function pickBar<T extends { key: string; priority: number; order: number }>(bars: readonly T[]): T | null {
  let best: T | null = null;
  for (const b of bars)
    if (!best || b.priority > best.priority || (b.priority === best.priority && b.order < best.order)) best = b;
  return best;
}

// ── 来访队列 ────────────────────────────────────────────────────────────────────

/** 两个来访之间至少隔多少游戏分钟（准则 4：事件是偶发的） */
export const VISIT_GAP = 20;

export interface VisitSlot {
  id: string;
  /** 进队列的时刻（绝对游戏分钟：(day - 1) * 1440 + minute） */
  at: number;
  /** 过了这个绝对分钟就作废（不给 = 不过期） */
  until: number | null;
}

export interface VisitGate {
  /** 现在放行的那个 */
  active: string | null;
  /** 上一个来访结束的时刻（绝对分钟；没有 = −∞） */
  lastEnd: number;
}

/** 绝对游戏分钟 */
export const absMin = (day: number, minute: number) => (day - 1) * 1440 + minute;

/**
 * 推一步：去掉过期的；没人在放行、离上一个结束已经 ≥ VISIT_GAP、总监不在一班里 → 放行队列里第一个"现在找得到人"的。
 * 返回新的 gate 和这一步作废的 id（过期的；正在放行的过期了也算，并记一次结束）。
 */
export function stepVisits(
  q: readonly VisitSlot[],
  g: VisitGate,
  now: number,
  o: { inShift: boolean; ready(id: string): boolean },
): { gate: VisitGate; expired: string[]; start: string | null } {
  const expired: string[] = [];
  let gate = g;
  for (const v of q) if (v.until != null && now > v.until) expired.push(v.id);
  if (gate.active && expired.includes(gate.active)) gate = { active: null, lastEnd: now };
  let start: string | null = null;
  if (!gate.active && !o.inShift && now - gate.lastEnd >= VISIT_GAP) {
    const next = q.find((v) => !expired.includes(v.id) && o.ready(v.id));
    if (next) {
      start = next.id;
      gate = { ...gate, active: next.id };
    }
  }
  return { gate, expired, start };
}

/** 来访结束（点了他、或者撤掉）：从这一刻开始算间隔 */
export function endVisit(g: VisitGate, id: string, now: number): VisitGate {
  return g.active === id ? { active: null, lastEnd: now } : g;
}

// ── 今天的传闻 ──────────────────────────────────────────────────────────────────

export interface RumorOffer {
  f: string;
  line: string;
  who?: string;
}

/**
 * 天亮时各玩法报的传闻：每个玩法只留第一条，挑 1–3 条。挑法：按种子（每天不一样）洗一遍玩法，取前 n 条，
 * n = 1 + (r1 < 0.5 ? 1 : 0) + (r2 < 0.3 ? 1 : 0)，不超过报上来的条数。rnd 给 [0,1) 的数（game.rng）。
 */
export function pickRumors(offers: readonly RumorOffer[], rnd: () => number): RumorOffer[] {
  const seen = new Set<string>();
  const one: RumorOffer[] = [];
  for (const o of offers) {
    if (seen.has(o.f) || !o.line) continue;
    seen.add(o.f);
    one.push(o);
  }
  for (let i = one.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [one[i], one[j]] = [one[j], one[i]];
  }
  const n = 1 + (rnd() < 0.5 ? 1 : 0) + (rnd() < 0.3 ? 1 : 0);
  return one.slice(0, Math.min(n, one.length));
}

// ── 收盘那句世界里的话（不写声望的数） ────────────────────────────────────────────

const REP_LINES = {
  up: ['今天有人慕名而来', '有人在打听会籍', '门口有人说起这里'],
  down: ['有人在门口嘀咕昨天的事', '有人路过没进来', '停车场有人摇头'],
  high: ['场边坐满了熟面孔', '有人带朋友来看看'],
  low: ['今天门口冷清', '场边空了几张椅子'],
  flat: ['和往常一样的一天', '老面孔照常来了'],
} as const;

/**
 * 按今天声望的变化和高低挑一句：涨了 ≥ 1 → up；跌了 ≥ 1 → down；没怎么动 → 按高低（≥ 60 high、< 30 low、其余 flat）。
 * salt 让同一种情形每天换一句（用天数）。返回的句子里没有数字。
 */
export function repLine(rep: number, delta: number, salt: number): string {
  const k = delta >= 1 ? 'up' : delta <= -1 ? 'down' : rep >= 60 ? 'high' : rep < 30 ? 'low' : 'flat';
  const list = REP_LINES[k];
  return list[((salt % list.length) + list.length) % list.length];
}

/** 字里有没有数字（阿拉伯数字或 ×1.00 这种）：整合脚本和单测用来查"数字报幕" */
export const hasNumber = (s: string) => /[0-9０-９]/.test(s);

// ── INTEG-2（说明：docs/lab/2026-11-26-stier/integ2.md）：圆环、一句话、窄条、世界符号的纯逻辑在 clubsite/hud/kit2-logic.ts（界面层也要用），
// 这里转出去；发票合行在下面 ──────────────────────────────────────────────────────────────────────────────
export {
  clipSay,
  isSign,
  pickRing,
  RING_MAX,
  RING_TALK,
  ringAngles,
  SAY_MAX,
  SAY_ON_SCREEN,
  SIGNS,
  type SignId,
  stripLate,
  stripTime,
} from '../../clubsite/hud/kit2-logic';

/** 发票的一行：同一个账目、同一句话的合成一行（"巡查 ×2"），钱加起来；fresh = 这个账目今天第一次出现 */
export interface InvoiceRow {
  f: string;
  key: string;
  text: string;
  amount: number;
  n: number;
  fresh: boolean;
}

/** 收盘的账 → 发票的行（按第一次出现的顺序）。fresh 给 lastClose.fresh（ledgerKey 的列表） */
export function invoiceRows(
  lines: readonly { f: string; key: string; text: string; amount: number }[],
  fresh: readonly string[] = [],
): InvoiceRow[] {
  const rows: InvoiceRow[] = [];
  const at = new Map<string, InvoiceRow>();
  for (const l of lines) {
    const k = `${l.f}.${l.key}|${l.text}`;
    const r = at.get(k);
    if (r) {
      r.amount += l.amount;
      r.n++;
      continue;
    }
    const row = { f: l.f, key: l.key, text: l.text, amount: l.amount, n: 1, fresh: fresh.includes(`${l.f}.${l.key}`) };
    at.set(k, row);
    rows.push(row);
  }
  return rows;
}
