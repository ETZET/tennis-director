// S1 顶岗：每个场景的活打包成"一班"（大脚怪的职业模板：一单几分钟、计时 + 质量分、做差只少拿、每天限额）。
// lead 写的通用引擎；岗位表在 posts-grounds.ts / posts-service.ts；演出（什么时候开一班、怎么采样评分、界面）在 clubwalk/game/jobs-*.ts。
//
// 命令（演出层调）：
//   canStart(g, post)            现在能不能开一班（高峰里、今天没满、没有别的班在跑）→ { ok, why }
//   startShift(g, post)          开一班 → 事件 s1/shift-start
//   sample(g, dims)              一班里定时采样（0..1，每项一个数）；多次采样取平均
//   endShift(g)                  结束 → 事件 s1/shift-end { post, score, stars, coins, dims }；钱进今天的账；日志一行
//   active(g)                    正在跑的那一班（没有 = null）
// 到点（len 分钟）自动结束；离开高峰不打断已经开始的班。
import { type FeatureDef, type Game, repMult } from './core';
import type { PostDef } from './posts';
import { POSTS_GROUNDS } from './posts-grounds';
import { POSTS_SERVICE } from './posts-service';
import type { PostId } from './types';

export const POST_DEFS: Partial<Record<PostId, PostDef>> = { ...POSTS_GROUNDS, ...POSTS_SERVICE };

export interface ShiftRun {
  post: PostId;
  /** 开始的那一刻（当天分钟） */
  at: number;
  /** 每项的采样和、次数 */
  sum: Record<string, number>;
  n: Record<string, number>;
  /** 这一班里总监干了几个单位的活（这个岗位的 chores，从 core/chore 数） */
  work?: number;
}

/** 少于这么多个单位的活 = 没干活：这一班作废（没有结果卡、没有钱，准则 5） */
export const MIN_WORK = 3;
/** 星 → 钱的倍数（第 1 轮评判：做差要真的少拿）。★★★ 分数 ≥ 0.95 再加一成 */
export const STAR_PAY = [0.3, 0.7, 1.0] as const;

export interface ShiftResult {
  day: number;
  post: PostId;
  score: number;
  stars: 1 | 2 | 3;
  coins: number;
  dims: Record<string, number>;
  /** 这一班干了几个单位的活 */
  work: number;
}

export interface S1State {
  run: ShiftRun | null;
  /** 今天每个岗位顶了几班 */
  today: Partial<Record<PostId, number>>;
  /** 最近的结果（最多 40） */
  history: ShiftResult[];
}

const st = (g: Game) => g.st<S1State>('s1');

/** S2 的档位（没有 S2 时都算 0） */
const tierOf = (g: Game, post: PostId) => g.query<(p: PostId) => number>('s2.postTier', () => 0)(post);

export function inRush(def: PostDef, minute: number): boolean {
  return def.rush.some(([a, b]) => minute >= a && minute < b);
}

export function canStart(g: Game, post: PostId): { ok: boolean; why: 'busy' | 'cap' | 'calm' | 'none' | '' } {
  const def = POST_DEFS[post];
  if (!def) return { ok: false, why: 'none' };
  const s = st(g);
  if (s.run) return { ok: false, why: 'busy' };
  if ((s.today[post] ?? 0) >= def.cap) return { ok: false, why: 'cap' };
  if (!inRush(def, g.s.clock.minute)) return { ok: false, why: 'calm' };
  return { ok: true, why: '' };
}

export function startShift(g: Game, post: PostId): boolean {
  if (!canStart(g, post).ok) return false;
  const s = st(g);
  s.run = { post, at: g.s.clock.minute, sum: {}, n: {}, work: 0 };
  g.emit({ f: 's1', type: 'shift-start', data: { post } });
  return true;
}

export function active(g: Game): ShiftRun | null {
  return st(g).run;
}

export function sample(g: Game, dims: Record<string, number>): void {
  const r = st(g).run;
  if (!r) return;
  for (const [k, v] of Object.entries(dims)) {
    if (!Number.isFinite(v)) continue;
    r.sum[k] = (r.sum[k] ?? 0) + Math.max(0, Math.min(1, v));
    r.n[k] = (r.n[k] ?? 0) + 1;
  }
}

/** 一班的分数（0..1）：按岗位表的权重；还没解锁（fromTier）的项不算；没采到的项按 0.6 */
export function scoreOf(
  g: Game,
  r: ShiftRun,
  fin?: Record<string, number>,
): { score: number; dims: Record<string, number> } {
  const def = POST_DEFS[r.post];
  if (!def) return { score: 0.6, dims: {} };
  const tier = tierOf(g, r.post);
  let ws = 0;
  let acc = 0;
  const dims: Record<string, number> = {};
  for (const d of def.dims) {
    if ((d.fromTier ?? 0) > tier) continue;
    // 收班那一刻占六成、这一班的平均占四成（看你把它做成什么样，不只看开局的样子）；都没采到 = 0.3
    const avg = r.n[d.id] ? r.sum[d.id] / r.n[d.id] : null;
    const end = fin && Number.isFinite(fin[d.id]) ? Math.max(0, Math.min(1, fin[d.id])) : null;
    const v = end != null && avg != null ? 0.6 * end + 0.4 * avg : (end ?? avg ?? 0.3);
    dims[d.id] = v;
    acc += v * d.w;
    ws += d.w;
  }
  return { score: ws ? acc / ws : 0.3, dims };
}

/** 结束这一班。last = 收班那一刻最后一次采样（可选；到点自动收班前会先发 s1/shift-due，演出可以在那时 sample） */
export function endShift(g: Game, last?: Record<string, number>): ShiftResult | null {
  const s = st(g);
  const r = s.run;
  if (!r) return null;
  const def = POST_DEFS[r.post];
  const work = r.work ?? 0;
  s.run = null;
  if (work < MIN_WORK) {
    // 没干活：作废，不算今天的一班（高峰还在的话可以再开）
    g.log({ f: 's1', key: `void.${r.post}`, text: `${POST_NAME[r.post]}这一班总监没怎么干活，不算一班` });
    g.emit({ f: 's1', type: 'shift-void', data: { post: r.post, work } });
    return null;
  }
  const { score, dims } = scoreOf(g, r, last);
  const stars: 1 | 2 | 3 = score >= 0.85 ? 3 : score >= 0.6 ? 2 : 1;
  // 声望（口碑）乘进去：扣过的声望在这里变成少挣的钱
  const coins = Math.round(
    (def?.pay ?? 100) * STAR_PAY[stars - 1] * (stars === 3 && score >= 0.95 ? 1.1 : 1) * repMult(g.s.rep),
  );
  s.today[r.post] = (s.today[r.post] ?? 0) + 1;
  const res: ShiftResult = { day: g.s.clock.day, post: r.post, score, stars, coins, dims, work };
  s.history.push(res);
  if (s.history.length > 40) s.history.splice(0, s.history.length - 40);
  g.earn('s1', `shift.${r.post}`, `顶岗 · ${POST_NAME[r.post]} ${'★'.repeat(stars)}`, coins);
  g.log({
    f: 's1',
    key: `shift.${r.post}`,
    text: `总监顶了一班${POST_NAME[r.post]}（${'★'.repeat(stars)}），俱乐部进账 ${coins}`,
    cash: coins,
  });
  g.emit({ f: 's1', type: 'shift-end', data: { ...res } });
  return res;
}

export const POST_NAME: Record<PostId, string> = {
  valet: '代客',
  desk: '前台',
  clay: '红土',
  pickle: '匹克球',
  plaza: '广场',
  stadium: '中心球场',
  courts: '青训场',
  food: '餐车',
};

export const S1: FeatureDef<S1State> = {
  id: 's1',
  init: () => ({ run: null, today: {}, history: [] }),
  on(g, s, ev) {
    // 一班里数总监干的活（这个岗位的 chores）
    if (ev.f !== 'core' || ev.type !== 'chore' || !s.run) return;
    const kind = ev.data?.kind as string;
    if (POST_DEFS[s.run.post]?.chores.includes(kind as never))
      s.run.work = (s.run.work ?? 0) + ((ev.data?.n as number) ?? 1);
  },
  tick(g, s) {
    const r = s.run;
    if (!r) return;
    const def = POST_DEFS[r.post];
    if (g.s.clock.minute - r.at >= (def?.len ?? 60)) {
      // 先发 shift-due（同步）：演出这时 sample 最后一次，再收班
      g.emit({ f: 's1', type: 'shift-due', data: { post: r.post } });
      if (s.run) endShift(g);
    }
  },
  close(g, s) {
    if (s.run) {
      g.emit({ f: 's1', type: 'shift-due', data: { post: s.run.post } });
      if (s.run) endShift(g);
    }
  },
  dawn(_g, s) {
    s.today = {};
    s.run = null;
  },
};
