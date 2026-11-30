// 前台一班（DESK-VISTA，2026-11-29）：分图 clubvista 的到达图露天前台，照球员门诊的套路（docs/lab/2026-11-26-stier/desk-vista.md）。
// 一份工作 = 一个地方几个站：柜台（签到本、预约电脑 + 场地牌挂板、台面上的毛巾 / 水杯 / 寄存牌）、毛巾车、水站、行李寄存架、失物招领箱。
// 早高峰（7:00）/ 傍晚（17:00）一波客人从公交、停车场过来排到柜台前，各有各的事；人带着一句话来，要什么从他的样子看（不写在头上）。
// 递对了他一句、递错了"……"；一班完 S1 的完成小块；第二天给错场、没拿到东西的人来说（走来访队列）。
//
// 一班还是 S1 的 'desk'（posts-service.ts 的表：时段、限额、120 分钟、按星给钱），熟练还是 S2 的签到 / 递毛巾 / 换水桶三样；
// 这里管这一波的人、台面的东西、订场表、失物箱、寄存架、第二天来访。纯（同 types.ts 顶上）。
//
// 事件（f 'front'）：wave { id, kind, n } · served { n, who, need, how, met, item? } · wrong { n, who, need, item }
//   · left { n, who, need, how } · booked { n, who, court, hour, clash } · stored { n } · stock { towels, cups }
//   · wave-end { id, stars? } · visit { who, what }（天亮把昨天记下的放出来）· told
// 命令（演出层调）：startShift、sign、give、letGo、takeTowels、fillCups、storeBag、named、tell、probe、seenVisit；
// 查询：front(g)（柜台前那位）、guests(g)、grid(g)、box(g)、stock(g)
import { CAST } from '../cast';
import type { Cloth } from '../cast/types';
import type { FeatureDef, Game } from './core';
import {
  deskDims,
  fillOnFinish,
  missedRush,
  POSTS_SERVICE,
  SAMPLE_MIN,
  STAFF_AFTER,
  STAFF_SCORE,
} from './posts-service';
import { active, endShift, startShift as s1Start, sample } from './s1-shift';
import { staffShift } from './s2-mastery';

/** 客人来柜台要办的事（他自己不说全，要看） */
export type Need = 'sign' | 'towel' | 'water' | 'bag' | 'book' | 'lost';
export const NEEDS: readonly Need[] = ['sign', 'towel', 'water', 'bag', 'book', 'lost'];
/** 递得出去的东西：台面上的毛巾、水杯、寄存牌；手里的场地牌、失物 */
export type Give = 'towel' | 'cup' | 'claim' | 'court' | 'lost';
/** 场地牌：四块大场 + 儿童场 */
export type CourtId = '1' | '2' | '3' | '4' | 'K';
export const COURT_IDS: readonly CourtId[] = ['1', '2', '3', '4', 'K'];
/** 失物箱里的东西 */
export type LostKind = 'cap' | 'cover' | 'band';
export const LOST_KINDS: readonly LostKind[] = ['cap', 'cover', 'band'];

export interface LostItem {
  id: number;
  kind: LostKind;
  color: Cloth;
  /** 谁的（这一波里来找的那位的 n）；没人来找 = null（诱饵） */
  owner: number | null;
}

export interface Guest {
  n: number;
  /** 演员表 id（有名有姓的会员） */
  who: string;
  need: Need;
  /** 订场：带着孩子（要儿童场）；不带 = 两个大人（要大场） */
  kid?: boolean;
  /** 寄行李：大箱子 / 小旅行包 */
  big?: boolean;
  /** 找东西：失物箱里他那一件的 id */
  lost?: number;
  /** 收货单上那一行的梗（GAGS 的下标） */
  gag: number;
  /** 排到队里的那一刻（绝对分钟）；之前在路上 */
  at: number;
  /** 等到这一刻还没人管：自己在本子上签了名走（绝对分钟） */
  until: number;
  state: 'coming' | 'queue' | 'done' | 'gone';
  /** 总监亲手签上的（签到本、递了东西顺手签上） */
  signed: boolean;
  /** 他要的办成了（签到的人 = 签上了） */
  met: boolean;
  /** 递错了几回 */
  wrong: number;
  /** 怎么走的：sign 签了到 · give 递对了 · self 自己签了走 · let 让他走 · kiosk 自助机 · staff 员工 */
  how?: 'sign' | 'give' | 'self' | 'let' | 'kiosk' | 'staff';
  /** 订场：给的那块 */
  court?: CourtId;
  /** 查过的（对话、看） */
  seen: ('talk' | 'look')[];
}

export interface Wave {
  /** day × 10 + 第几个高峰 */
  id: number;
  kind: 'am' | 'pm';
  guests: Guest[];
  /** 高峰开始（绝对分钟） */
  at: number;
  /** 采样到哪了（绝对分钟） */
  sampled: number;
  /** 总监开过这一波的班（S1） */
  shift: boolean;
  /** 员工记过账 */
  staffed: boolean;
  over: boolean;
}

export interface Booking {
  n: number;
  who: string;
  court: CourtId;
  hour: number;
  /** 这一块这个钟头已经有人订了（撞了） */
  clash: boolean;
  /** 场不对（大人拿了儿童场 / 带孩子的拿了大场） */
  misfit: boolean;
}

export interface Visitor {
  who: string;
  /** good · towel · water · bag · book · lost · clash · misfit · sign（昨天自己签的）· loose（箱子扔在柜台边） */
  what: string;
  day: number;
}

export interface FrontState {
  wave: Wave | null;
  /** 今天开过的高峰（wave id） */
  done: number[];
  /** 台面上的东西 */
  stock: { towels: number; cups: number };
  /** 订场表：今天每块场被别人订了的钟头 */
  courts: Record<CourtId, number[]>;
  ours: Booking[];
  box: LostItem[];
  /** 寄存架：今天存了几件 */
  rack: number;
  /** 收了寄存牌、箱子还放在柜台边上的（客人的 n） */
  loose: { n: number; who: string; big: boolean }[];
  /** 明天来找总监的；天亮挪到 due */
  next: Visitor[];
  due: Visitor[];
  /** 叫得出名字（S2 第 2 档）：认了几回、认对几回（这一波） */
  names: { tries: number; right: number };
  /** 规则只说一次（前台的老员工当面一句） */
  told: boolean;
  seq: number;
  lostSeq: number;
  /** 冰毛巾柜：下一条毛巾自己补上的时刻 */
  coldAt: number;
  history: { day: number; need: Need; how: Guest['how']; met: boolean; wrong: number }[];
}

// ── 数 ────────────────────────────────────────────────────────────────────────
/** 从公交站 / 停车场走到柜台前大约多久（游戏分钟 ≈ 真实秒）：演出按它提前放人下车 */
export const WALK = 18;
/** 排进队里以后等多久没人管就自己签了走 */
export const PATIENCE = 75;
/** 一摞毛巾几条（大毛巾车 5）、一托盘几杯 */
export const ARMFUL = 3;
export const ARMFUL_BIG = 5;
export const TRAY = 3;
/** 一开始台面上：一条毛巾、一杯水（上一波留下的样子） */
export const STOCK0 = { towels: 1, cups: 1 };
/** 冰毛巾柜：台面上的毛巾每隔这么久自己补一条 */
export const COLD_EVERY = 10;
/** 场费（订到场的那一刻收；撞了第二天退） */
export const COURT_FEE = 20;
/** 自助签到机：只来签到的人排了这么久就自己去机器上签 */
export const KIOSK_AFTER = 3;
/** 好感（演出层按事件的 favor 调 cast.nudge） */
export const FAVOR = { met: 0.3, wrong: -0.1, unmet: -0.4, self: -0.3, clash: -0.8, good: 0.4 };
/** 两波的组成（早上一定有签到、毛巾、行李、订场各一个；傍晚刚打完球的多、不寄行李） */
export const WAVES: Record<'am' | 'pm', { needs: Need[]; offs: number[] }> = {
  // 早上：头两位一起下公交，后面隔一刻钟左右一位（一位办十来秒就跟得上；慢了后面的人就等烦了）
  am: { needs: ['sign', 'sign', 'towel', 'water', 'bag', 'book', 'lost'], offs: [0, 2, 16, 30, 44, 58, 72] },
  pm: { needs: ['sign', 'towel', 'towel', 'water', 'book', 'lost'], offs: [0, 2, 16, 30, 44, 58] },
};
/** 收货单上那位的事（只写事实，带点梗） */
export const GAGS = [
  '带了三只球拍',
  '球鞋左右穿反了',
  '自带小板凳',
  '袜子一红一蓝',
  '帽子上别着羽毛',
  '拎着两升冰咖啡',
  '手胶缠成粉色',
  '揣着一袋橘子',
  '护腕戴了四个',
  '带着奶奶来看球',
  '球包上挂着铃铛',
  '说昨天那球压线了',
];

export const nowAbs = (g: Game) => g.s.clock.day * 1440 + g.s.clock.minute;
const st = (g: Game) => g.st<FrontState>('front');
const has = (g: Game, id: string) => g.query<(r: string) => boolean>('s2.has', () => false)(id);
const nameOf = (id: string) => CAST.get(id)?.name ?? id;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function initFront(): FrontState {
  return {
    wave: null,
    done: [],
    stock: { ...STOCK0 },
    courts: { '1': [], '2': [], '3': [], '4': [], K: [] },
    ours: [],
    box: [],
    rack: 0,
    loose: [],
    next: [],
    due: [],
    names: { tries: 0, right: 0 },
    told: false,
    seq: 0,
    lostSeq: 0,
    coldAt: 0,
    history: [],
  };
}

// ── 谁来 ──────────────────────────────────────────────────────────────────────
/** 能来前台的人：有名有姓的大人会员 */
export function guestPool(): string[] {
  return CAST.roster()
    .filter((p) => p.tier === 'named' && p.role === 'member' && p.look.body === 'adult')
    .map((p) => p.id);
}
/** 他身上衣服的颜色（失物的颜色按它挑：看他就知道哪一件是他的） */
export function shirtOf(who: string): Cloth {
  return (CAST.get(who)?.look.shirt ?? 'white') as Cloth;
}
const COLOR_POOL: readonly Cloth[] = [
  'red',
  'blue',
  'yellow',
  'green',
  'orange',
  'purple',
  'pink',
  'teal',
  'navy',
  'white',
];

function pick<T>(r: () => number, xs: readonly T[]): T {
  return xs[Math.floor(r() * xs.length) % xs.length];
}
function shuffle<T>(r: () => number, xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

/** 来一波（高峰开始时 tick 调；测试 / 调试也能直接调）。needs 给了 = 照这个顺序来 */
export function spawnWave(
  g: Game,
  o: { kind?: 'am' | 'pm'; needs?: Need[]; who?: string[]; offs?: number[] } = {},
): Wave | null {
  const s = st(g);
  if (s.wave && !s.wave.over) return null;
  const now = nowAbs(g);
  const kind = o.kind ?? (g.s.clock.minute < 12 * 60 ? 'am' : 'pm');
  const r = g.rng('front.wave');
  const plan = WAVES[kind];
  const needs = o.needs ?? shuffle(r, plan.needs.slice());
  const pool = shuffle(r, guestPool());
  const id = g.s.clock.day * 10 + (kind === 'am' ? 0 : 1);
  const w: Wave = { id, kind, guests: [], at: now, sampled: now, shift: false, staffed: false, over: false };
  needs.forEach((need, i) => {
    const who = o.who?.[i] ?? pool[i % Math.max(1, pool.length)] ?? 'hector';
    s.seq += 1;
    const at = now + WALK + ((o.offs ?? plan.offs)[i] ?? i * 3);
    const gst: Guest = {
      n: s.seq,
      who,
      need,
      gag: Math.floor(r() * GAGS.length),
      at,
      until: at + PATIENCE,
      state: 'coming',
      signed: false,
      met: false,
      wrong: 0,
      seen: [],
    };
    if (need === 'book') gst.kid = r() < 0.5;
    if (need === 'bag') gst.big = r() < 0.6;
    if (need === 'lost') {
      const kind = pick(r, LOST_KINDS);
      s.lostSeq += 1;
      const mine: LostItem = { id: s.lostSeq, kind, color: shirtOf(who), owner: gst.n };
      // 同一种东西另一个颜色（诱饵）：要看他身上的颜色才认得出
      const other = COLOR_POOL.filter((c) => c !== mine.color);
      s.lostSeq += 1;
      const decoy: LostItem = { id: s.lostSeq, kind, color: pick(r, other), owner: null };
      s.box = s.box.filter((x) => x.owner == null).slice(-3);
      s.box.push(mine, decoy);
      gst.lost = mine.id;
    }
    w.guests.push(gst);
  });
  // 箱子里再垫两件别的（没人认领的）
  while (s.box.length < 5) {
    s.lostSeq += 1;
    s.box.push({ id: s.lostSeq, kind: pick(r, LOST_KINDS), color: pick(r, COLOR_POOL), owner: null });
  }
  s.box = shuffle(r, s.box);
  s.wave = w;
  s.names = { tries: 0, right: 0 };
  s.done.push(id);
  g.emit({ f: 'front', type: 'wave', data: { id, kind, n: w.guests.length } });
  return w;
}

// ── 查询 ──────────────────────────────────────────────────────────────────────
export function wave(g: Game): Wave | null {
  return st(g).wave;
}
export function guests(g: Game): readonly Guest[] {
  return st(g).wave?.guests ?? [];
}
/** 排着的（到了队里、还没办完），按来的先后 */
export function queue(g: Game): Guest[] {
  return guests(g)
    .filter((x) => x.state === 'queue')
    .sort((a, b) => a.at - b.at || a.n - b.n);
}
/** 柜台前那位 */
export function front(g: Game): Guest | null {
  return queue(g)[0] ?? null;
}
export function guest(g: Game, n: number): Guest | null {
  return guests(g).find((x) => x.n === n) ?? null;
}
export function stock(g: Game): { towels: number; cups: number } {
  return st(g).stock;
}
export function box(g: Game): readonly LostItem[] {
  return st(g).box;
}
/** 订场表：这一个钟头每块场有没有人（别人订的 + 我们给出去的） */
export function grid(g: Game, hour = Math.floor(g.s.clock.minute / 60)): Record<CourtId, boolean> {
  const s = st(g);
  const out = {} as Record<CourtId, boolean>;
  for (const c of COURT_IDS)
    out[c] = s.courts[c].includes(hour) || s.ours.some((b) => b.court === c && b.hour === hour);
  return out;
}
/** 这一刻手里该有的认识：这位要的到底是什么（调试 / 测试；演出不许拿它画东西） */
export function rightGive(gst: Guest): Give | null {
  return gst.need === 'towel'
    ? 'towel'
    : gst.need === 'water'
      ? 'cup'
      : gst.need === 'bag'
        ? 'claim'
        : gst.need === 'book'
          ? 'court'
          : gst.need === 'lost'
            ? 'lost'
            : null;
}

// ── 命令 ──────────────────────────────────────────────────────────────────────

/** 总监站进柜台（高峰里、这一波还在）：开 S1 的一班 */
export function startShift(g: Game): boolean {
  const w = st(g).wave;
  if (!w || w.over || w.shift) return false;
  if (!s1Start(g, 'desk')) return false;
  w.shift = true;
  w.sampled = nowAbs(g);
  return true;
}

/** 对话 / 看（只记一笔，查得多少不影响钱） */
export function probe(g: Game, n: number, p: 'talk' | 'look'): void {
  const x = guest(g, n);
  if (x && !x.seen.includes(p)) x.seen.push(p);
}

function finish(g: Game, x: Guest, how: NonNullable<Guest['how']>, met: boolean) {
  x.state = how === 'self' || how === 'let' ? 'gone' : 'done';
  x.how = how;
  x.met = met;
  if (how === 'sign' || how === 'give') x.signed = true;
  st(g).history.push({ day: g.s.clock.day, need: x.need, how, met, wrong: x.wrong });
  if (st(g).history.length > 60) st(g).history.splice(0, st(g).history.length - 60);
  const favor = met ? FAVOR.met : how === 'self' ? FAVOR.self : FAVOR.unmet;
  if (x.state === 'gone') g.emit({ f: 'front', type: 'left', data: { n: x.n, who: x.who, need: x.need, how, favor } });
  else g.emit({ f: 'front', type: 'served', data: { n: x.n, who: x.who, need: x.need, how, met, favor } });
}

/** 签到本上签一下：签到的人办完了；别的人签了也就走了（他要的没拿到，第二天来说） */
export function sign(g: Game, n: number): boolean {
  const x = guest(g, n);
  if (x?.state !== 'queue') return false;
  finish(g, x, 'sign', x.need === 'sign');
  g.emit({ f: 'core', type: 'chore', data: { kind: 'desk.checkin', n: 1 } });
  return true;
}

/**
 * 把一样东西拖到他身上。对了 = 他拿着走（顺手签上）；不对 = 他"……"不要（东西回到台面 / 手里）。
 * arg：场地牌 = 哪一块；失物 = 哪一件的 id
 */
export function give(g: Game, n: number, item: Give, arg?: string | number): 'ok' | 'wrong' | '' {
  const s = st(g);
  const x = guest(g, n);
  if (x?.state !== 'queue') return '';
  if (item === 'towel' && s.stock.towels <= 0) return '';
  if (item === 'cup' && s.stock.cups <= 0) return '';
  let ok = rightGive(x) === item;
  if (ok && item === 'lost') ok = s.box.find((b) => b.id === Number(arg))?.owner === x.n;
  if (item === 'court') {
    // 场地牌：谁拿到都收场费；撞了、场不对第二天见分晓（这时候他拿着牌就走了）
    const court = String(arg) as CourtId;
    if (!COURT_IDS.includes(court) || x.need !== 'book') {
      x.wrong += 1;
      g.emit({ f: 'front', type: 'wrong', data: { n, who: x.who, need: x.need, item, favor: FAVOR.wrong } });
      return 'wrong';
    }
    const hour = Math.floor(g.s.clock.minute / 60);
    const clash = grid(g, hour)[court];
    const misfit = (court === 'K') !== !!x.kid;
    s.ours.push({ n, who: x.who, court, hour, clash, misfit });
    x.court = court;
    g.earn('front', 'court', `订场 · ${court === 'K' ? '儿童场' : `${court} 号场`}`, COURT_FEE);
    g.emit({ f: 'front', type: 'booked', data: { n, who: x.who, court, hour, clash, misfit } });
    finish(g, x, 'give', !clash && !misfit);
    return 'ok';
  }
  if (!ok) {
    x.wrong += 1;
    g.emit({ f: 'front', type: 'wrong', data: { n, who: x.who, need: x.need, item, favor: FAVOR.wrong } });
    return 'wrong';
  }
  if (item === 'towel') {
    s.stock.towels -= 1;
    g.emit({ f: 'core', type: 'chore', data: { kind: 'desk.towel', n: 1 } });
  }
  if (item === 'cup') s.stock.cups -= 1;
  if (item === 'lost') s.box = s.box.filter((b) => b.id !== Number(arg));
  if (item === 'claim') s.loose.push({ n, who: x.who, big: !!x.big });
  if (item === 'towel' || item === 'cup') g.emit({ f: 'front', type: 'stock', data: { ...s.stock } });
  finish(g, x, 'give', true);
  return 'ok';
}

/** 让他走：他自己在本子上签了名走（他要的没办） */
export function letGo(g: Game, n: number): boolean {
  const x = guest(g, n);
  if (x?.state !== 'queue') return false;
  finish(g, x, 'let', false);
  return true;
}

/** 毛巾车上拿一摞（台面补满到一摞） */
export function takeTowels(g: Game): number {
  const s = st(g);
  const cap = has(g, 'towel-cart') ? ARMFUL_BIG : ARMFUL;
  s.stock.towels = Math.max(s.stock.towels, cap);
  g.emit({ f: 'front', type: 'stock', data: { ...s.stock } });
  return s.stock.towels;
}

/** 水站接满一托盘 */
export function fillCups(g: Game): number {
  const s = st(g);
  s.stock.cups = Math.max(s.stock.cups, TRAY);
  g.emit({ f: 'core', type: 'chore', data: { kind: 'water.refill', n: 1 } });
  g.emit({ f: 'front', type: 'stock', data: { ...s.stock } });
  return s.stock.cups;
}

/** 柜台边上的一件行李放进寄存架（送进去一件 = 一单位"送球包"的活，和 main 的拎行李一样数） */
export function storeBag(g: Game): number | null {
  const s = st(g);
  const b = s.loose.shift();
  if (!b) return null;
  s.rack += 1;
  g.emit({ f: 'core', type: 'chore', data: { kind: 'valet.bag', n: 1 } });
  g.emit({ f: 'front', type: 'stored', data: { n: b.n, rack: s.rack } });
  return b.n;
}

/** 叫得出名字（S2 第 2 档）：认对 / 认错一回 */
export function named(g: Game, ok: boolean): void {
  const s = st(g);
  s.names.tries += 1;
  if (ok) s.names.right += 1;
}

/** 规则只说一次：返回这一下是不是第一次 */
export function tell(g: Game): boolean {
  const s = st(g);
  if (s.told) return false;
  s.told = true;
  g.emit({ f: 'front', type: 'told' });
  return true;
}

/** 演出层放过的来访（第二天来说话的那位）：从 due 里去掉 */
export function seenVisit(g: Game, who: string): void {
  const s = st(g);
  s.due = s.due.filter((v) => v.who !== who);
}

// ── 一班的分数（S1 的 deskDims） ─────────────────────────────────────────────────
export function dimsOf(g: Game, w: Wave): Record<string, number> {
  const gs = w.guests;
  const needed = gs.filter((x) => x.need !== 'sign');
  const d = deskDims({
    wave: gs.length,
    signed: gs.filter((x) => x.signed || x.how === 'kiosk').length,
    needed: needed.length,
    met: needed.filter((x) => x.met).length,
  });
  const nm = st(g).names;
  return { ...d, names: nm.tries ? nm.right / nm.tries : 1 };
}

/** 这一波完了：收班（提前清空的按样子补样）、记明天谁来 */
function closeWave(g: Game, s: FrontState, w: Wave) {
  w.over = true;
  const run = active(g);
  let stars: number | undefined;
  if (w.shift && run?.post === 'desk') {
    const final = dimsOf(g, w);
    const elapsed = g.s.clock.minute - run.at;
    for (let i = fillOnFinish(elapsed, POSTS_SERVICE.desk?.len ?? 120, true); i > 0; i--) sample(g, final);
    stars = endShift(g, final)?.stars;
  } else if (!w.shift && !w.staffed) missedRush(g, 'desk');
  // 明天来找总监的：撞了场的先、场不对的、要的没拿到的；都好（★★★）来一位道谢。一波最多两位
  const day = g.s.clock.day;
  const add: Visitor[] = [];
  for (const b of s.ours.filter((b) => w.guests.some((x) => x.n === b.n)))
    if (b.clash || b.misfit) add.push({ who: b.who, what: b.clash ? 'clash' : 'misfit', day });
  for (const x of w.guests)
    if (x.need !== 'sign' && !x.met && x.need !== 'book') add.push({ who: x.who, what: x.need, day });
    else if (x.need === 'book' && !x.court && !x.met) add.push({ who: x.who, what: 'book', day });
  for (const x of w.guests) if (x.need === 'sign' && x.how === 'self') add.push({ who: x.who, what: 'sign', day });
  if (!add.length && (stars ?? 0) >= 3) {
    const happy = w.guests.find((x) => x.met && x.need !== 'sign') ?? w.guests[0];
    if (happy) add.push({ who: happy.who, what: 'good', day });
  }
  s.next.push(...add.slice(0, 2));
  g.emit({ f: 'front', type: 'wave-end', data: { id: w.id, stars: stars ?? null } });
}

// ── 时间 ────────────────────────────────────────────────────────────────────────
function rushOf(minute: number): number {
  const r = POSTS_SERVICE.desk?.rush ?? [];
  return r.findIndex(([a, b]) => minute >= a && minute < b);
}

/** 订场表：今天别人订了的钟头（每块大场一半的钟头有人、儿童场三成；每个钟头至少空一块大场、儿童场早上空着） */
function bookDay(g: Game, s: FrontState) {
  const r = g.rng('front.courts');
  for (const c of COURT_IDS) s.courts[c] = [];
  for (let h = 6; h < 22; h++) {
    const adult = (['1', '2', '3', '4'] as CourtId[]).filter(() => r() < 0.5);
    if (adult.length === 4) adult.pop();
    if (adult.length === 0) adult.push(pick(r, ['1', '2', '3', '4'] as CourtId[]));
    for (const c of adult) s.courts[c].push(h);
    if (r() < 0.3 && h !== 7 && h !== 17) s.courts.K.push(h);
  }
}

export const FRONT: FeatureDef<FrontState> = {
  id: 'front',
  init(g) {
    g.provide('front.front', () => front(g));
    const s = initFront();
    bookDay(g, s);
    // 失物箱里一开始就有几件（前些天落下的，没人认领）
    const r = g.rng('front.box');
    for (let i = 0; i < 3; i++) {
      s.lostSeq += 1;
      s.box.push({ id: s.lostSeq, kind: pick(r, LOST_KINDS), color: pick(r, COLOR_POOL), owner: null });
    }
    return s;
  },
  tick(g, s) {
    const now = nowAbs(g);
    const m = g.s.clock.minute;
    // 高峰开始：来一波（每个高峰一波）
    const ri = rushOf(m);
    const wid = g.s.clock.day * 10 + ri;
    if (ri >= 0 && !s.done.includes(wid) && !(s.wave && !s.wave.over)) spawnWave(g, { kind: ri === 0 ? 'am' : 'pm' });
    const w = s.wave;
    if (!w || w.over) return;
    // 到队里了
    for (const x of w.guests) if (x.state === 'coming' && now >= x.at) x.state = 'queue';
    // 自助签到机（第 3 档）：只来签到的人排了一会儿，自己去机器上签（柜台前那位不算）
    if (has(g, 'kiosk')) {
      const head = front(g);
      for (const x of queue(g))
        if (x !== head && x.need === 'sign' && now - x.at >= KIOSK_AFTER) finish(g, x, 'kiosk', true);
    }
    // 冰毛巾柜（第 2 档）：台面上的毛巾隔一会儿自己补一条
    if (has(g, 'cold-towel') && now >= s.coldAt) {
      s.coldAt = now + COLD_EVERY;
      const cap = has(g, 'towel-cart') ? ARMFUL_BIG : ARMFUL;
      if (s.stock.towels < cap) {
        s.stock.towels += 1;
        g.emit({ f: 'front', type: 'stock', data: { ...s.stock } });
      }
    }
    // 员工（S2 教出来的）：高峰开始 STAFF_AFTER 分钟总监还没来，他接这一波（只签到、递不了东西）
    if (!w.shift && !w.staffed && g.query<(p: string) => boolean>('s2.staffed', () => false)('desk')) {
      if (now - w.at >= STAFF_AFTER) {
        w.staffed = true;
        staffShift(g, 'desk', STAFF_SCORE);
        for (const x of w.guests)
          if (x.state === 'queue' || x.state === 'coming') {
            x.state = 'done';
            x.how = 'staff';
            x.met = x.need === 'sign';
            g.emit({
              f: 'front',
              type: 'served',
              data: { n: x.n, who: x.who, need: x.need, how: 'staff', met: x.met },
            });
          }
      }
    }
    // 等烦了：自己在本子上签了名走（他要的东西没拿到）；有自取毛巾架（第 3 档）要毛巾的路过自己拿一条
    for (const x of queue(g))
      if (now >= x.until) {
        const rack = x.need === 'towel' && has(g, 'towel-rack');
        finish(g, x, 'self', x.need === 'sign' || rack);
      }
    // 一班里定时采样
    const run = active(g);
    if (w.shift && run?.post === 'desk')
      while (now - w.sampled >= SAMPLE_MIN) {
        w.sampled += SAMPLE_MIN;
        sample(g, dimsOf(g, w));
      }
    // 一波都走了 = 收班
    if (w.guests.every((x) => x.state === 'done' || x.state === 'gone')) closeWave(g, s, w);
  },
  on(g, s, ev) {
    // S1 到点收班前（shift-due）：交最后一份；剩下的人自己签了走
    if (ev.f === 's1' && ev.type === 'shift-due' && ev.data?.post === 'desk') {
      const w = s.wave;
      if (w && !w.over) sample(g, dimsOf(g, w));
    }
  },
  close(g, s) {
    // 收盘：箱子还放在柜台边上的，明天来说
    for (const b of s.loose) s.next.push({ who: b.who, what: 'loose', day: g.s.clock.day });
    s.loose = [];
    const w = s.wave;
    if (w && !w.over) {
      for (const x of w.guests)
        if (x.state === 'queue' || x.state === 'coming') finish(g, x, 'self', x.need === 'sign');
      closeWave(g, s, w);
    }
  },
  dawn(g, s) {
    const day = g.s.clock.day;
    s.done = [];
    s.rack = 0;
    s.stock = { ...STOCK0 };
    // 昨天撞了场的：退场费
    for (const b of s.ours) if (b.clash) g.earn('front', 'refund', `${nameOf(b.who)}昨天的场撞了，退场费`, -COURT_FEE);
    s.ours = [];
    s.due = s.next.filter((v) => v.day === day - 1);
    s.next = s.next.filter((v) => v.day >= day);
    for (const v of s.due) g.emit({ f: 'front', type: 'visit', data: { who: v.who, what: v.what } });
    bookDay(g, s);
  },
};

/** 一句话的分数（测试、调试）：这一波现在的 0..1 */
export function waveScore(g: Game): number {
  const w = st(g).wave;
  if (!w) return 0;
  const d = dimsOf(g, w);
  return clamp01((2 * d.served + 2 * d.needs) / 4);
}
