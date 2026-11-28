// 游戏层的核心：状态容器、时钟推进（tick / 收盘 / 天亮）、账、因果日志、事件总线、跨玩法查询。纯（见 types.ts 顶上）。
//
// 用法（演出层 clubwalk/game/mount.ts 已经接好）：
//   const g = createGame(seed, FEATURES);        // FEATURES = features.ts 的九个
//   g.setClock(day, minute);                      // 每个模拟步按日钟喂进来；过了的分钟 → tick，过 22:00 → 收盘，换天 → 天亮
//   g.on('s1/shift-end', (ev) => …);              // 演出订阅；'*' = 全部
//   g.query<(p: PostId) => boolean>('s2.staffed')(p)   // 跨玩法查询（谁 provide 谁负责）
//
// 写玩法模块（features 里的 FeatureDef）：
//   init(g)           → 自己的初始状态（能 JSON 往返）；存在 g.s.f[id]，用 g.st(id) 取。读档时也会调（为了 provide），
//                       返回值丢掉：init 里只 provide、建初始状态，别 emit / log / earn
//   tick(g, s, min)   时间过了 min 分钟（营业时间外也调；自己判断 g.s.clock）
//   on(g, s, ev)      别的玩法 / 演出发来的事件（同步，按 FEATURES 顺序）
//   close(g, s)       收盘（22:00）：把今天的东西 g.earn(...) 进今天的账
//   dawn(g, s)        天亮（换天以后第一次 setClock）：日限额清零……
//   命令：演出层直接调模块导出的纯函数（例如 startShift(g, 'clay')），函数里改 g.st(id)、g.emit(...)、g.earn(...)、g.log(...)。

import { rngNext } from './rng';
import {
  CLOSE_MIN,
  type FeatureId,
  type GameEvent,
  type GameState,
  type LedgerLine,
  type LogLine,
  ledgerKey,
} from './types';

export interface FeatureDef<S = unknown> {
  id: FeatureId;
  init(g: Game): S;
  tick?(g: Game, s: S, minutes: number): void;
  on?(g: Game, s: S, ev: GameEvent): void;
  close?(g: Game, s: S): void;
  dawn?(g: Game, s: S): void;
}

export type Listener = (ev: GameEvent, g: Game) => void;

export interface Game {
  readonly s: GameState;
  /** 某个玩法的状态 */
  st<S>(f: FeatureId): S;
  /** 发事件：先给各玩法的 on（按顺序），再给演出的监听（'f/type' 或 '*'） */
  emit(ev: GameEvent): void;
  on(type: string, fn: Listener): () => void;
  /** 进今天的账（俱乐部的钱马上变；收盘卡按 today 列） */
  earn(f: FeatureId | 'core', key: string, text: string, amount: number): void;
  /** 声望变化（夹在 0..100） */
  repDelta(d: number): void;
  /** 因果日志 */
  log(l: Omit<LogLine, 'day' | 'minute'>): void;
  /** 确定性的随机流：[0, 1) */
  rng(stream: string): () => number;
  /** 喂时钟（演出层按日钟调）：往前走 → tick；跨过 22:00 → 收盘；换天 → 天亮。往回跳（调试）只改钟 */
  setClock(day: number, minute: number): void;
  /** 跨玩法查询：provide 的那个玩法负责；没人 provide → 用 fallback */
  provide(name: string, fn: unknown): void;
  query<T>(name: string, fallback?: T): T;
  /**
   * 某个账目（玩法 + 机器键）第一次进账的那天（收盘时记，跟着存档）；还没出现过 = null。
   * 发票上第一次出现的那一行微微亮一下（lastClose.fresh），玩家就是这样学到"准时有奖"的（review-3 第二节第 7 条）
   */
  firstSeen(f: FeatureId | 'core', key: string): number | null;
  /** 存档（JSON） */
  save(): string;
  readonly features: readonly FeatureDef[];
}

/**
 * 声望的用处：俱乐部的口碑决定来的人多不多，顶岗的进账按它乘（声望 0 → ×0.7，40 → ×1.0，100 → ×1.45）。
 * 各玩法扣声望 = 以后少挣钱，收盘卡上写出来
 */
export function repMult(rep: number): number {
  return Math.round((0.7 + 0.0075 * Math.max(0, Math.min(100, rep))) * 100) / 100;
}

export function newState(seed: number): GameState {
  return {
    v: 1,
    seed: seed >>> 0,
    rngN: {},
    clock: { day: 1, minute: 6 * 60 },
    cash: 5000,
    rep: 40,
    log: [],
    today: [],
    lastClose: null,
    f: {},
  };
}

export function createGame(seed: number, features: readonly FeatureDef[], saved?: GameState | null): Game {
  const s: GameState = saved && saved.v === 1 ? saved : newState(seed);
  const listeners = new Map<string, Set<Listener>>();
  const queries = new Map<string, unknown>();
  let closedDay = 0;

  const g: Game = {
    s,
    features,
    st<S>(f: FeatureId) {
      return s.f[f] as S;
    },
    emit(ev) {
      for (const F of features) F.on?.(g, s.f[F.id], ev);
      const k = `${ev.f}/${ev.type}`;
      for (const fn of listeners.get(k) ?? []) fn(ev, g);
      for (const fn of listeners.get('*') ?? []) fn(ev, g);
    },
    on(type, fn) {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(fn);
      return () => set.delete(fn);
    },
    earn(f, key, text, amount) {
      const line: LedgerLine = { f, key, text, amount };
      s.today.push(line);
      s.cash += amount;
    },
    repDelta(d) {
      s.rep = Math.max(0, Math.min(100, s.rep + d));
    },
    log(l) {
      s.log.push({ ...l, day: s.clock.day, minute: Math.round(s.clock.minute) });
      if (s.log.length > 300) s.log.splice(0, s.log.length - 300);
      g.emit({ f: 'core', type: 'log', data: { line: s.log[s.log.length - 1] } });
    },
    rng(stream) {
      return () => rngNext(s, stream);
    },
    setClock(day, minute) {
      const c = s.clock;
      if (day < c.day || (day === c.day && minute < c.minute)) {
        // 往回跳（调试）：只改钟
        s.clock = { day, minute };
        return;
      }
      // 换天：先把旧的一天收盘（没收过的话），再天亮
      while (c.day < day) {
        if (closedDay < c.day) close();
        c.day += 1;
        c.minute = 0;
        for (const F of features) F.dawn?.(g, s.f[F.id]);
        g.emit({ f: 'core', type: 'dawn', data: { day: c.day } });
      }
      const dm = minute - c.minute;
      if (dm <= 0) return;
      const before = c.minute;
      c.minute = minute;
      for (const F of features) F.tick?.(g, s.f[F.id], dm);
      if (before < CLOSE_MIN && minute >= CLOSE_MIN && closedDay < c.day) close();
    },
    provide(name, fn) {
      queries.set(name, fn);
    },
    query<T>(name: string, fallback?: T) {
      return (queries.has(name) ? queries.get(name) : fallback) as T;
    },
    firstSeen(f, key) {
      return s.seen?.[ledgerKey({ f, key })] ?? null;
    },
    save() {
      return JSON.stringify(s);
    },
  };

  function close() {
    for (const F of features) F.close?.(g, s.f[F.id]);
    const total = s.today.reduce((a, l) => a + l.amount, 0);
    // 第一次出现的账目：记下那天（同一天出现几次也只算一个）
    const seen = (s.seen ??= {});
    const fresh: string[] = [];
    for (const l of s.today) {
      const k = ledgerKey(l);
      if (k in seen) continue;
      seen[k] = s.clock.day;
      fresh.push(k);
    }
    s.lastClose = { day: s.clock.day, lines: s.today.slice(), total, rep: s.rep, fresh };
    s.today = [];
    closedDay = s.clock.day;
    g.emit({ f: 'core', type: 'day-end', data: { day: s.clock.day, total } });
  }

  // init 每次都调（读档也调）：玩法在 init 里 provide 的查询读档后还在；读档时 init 的返回值丢掉、它抽过的随机数退回去
  const rngSnap = saved ? { ...s.rngN } : null;
  for (const F of features) {
    const fresh = F.init(g);
    if (!(F.id in s.f)) s.f[F.id] = fresh;
  }
  if (rngSnap) for (const k of Object.keys(rngSnap)) s.rngN[k] = rngSnap[k];
  return g;
}
