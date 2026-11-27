// S2 熟练换工具、换自动化（奶奶星 + 叉车）。lead 写的通用引擎；奖励表在岗位表里（posts-*.ts 的 rewards）。
//
// 输入：事件 core/chore { kind, n }（场景每干完一个单位报一次，演出层 host.chore(kind) 发）
// 输出：事件 s2/unlock { chore, tier, reward }；s2/trained { post }（教出员工）
// 查询（provide）：
//   's2.tier'      (kind) => 0..3          这种活的档
//   's2.postTier'  (post) => 0..3          岗位主活（trainAt.chore，没有就第一种活）的档；S1 用它决定评分多看哪项
//   's2.has'       (rewardId) => boolean   拿到了没有（演出按它换工具、放自动化）
//   's2.staffed'   (post) => boolean       这个岗位有教出来的员工在岗（S4、准则 5 用）
//   's2.canTrain'  (post) => boolean
// 命令：train(g, post) 教一个员工（花一笔培训费，之后每天收盘付工资）
import type { FeatureDef, Game } from './core';
import { type Reward, TIERS } from './posts';
import { POST_DEFS, POST_NAME, type S1State } from './s1-shift';
import { CHORE_NAME, type ChoreKind, type PostId } from './types';

export interface S2State {
  count: Partial<Record<ChoreKind, number>>;
  tier: Partial<Record<ChoreKind, number>>;
  /** 拿到的奖励 id */
  got: string[];
  /** 教出来的员工（每个岗位最多一个） */
  staff: Partial<Record<PostId, { since: number }>>;
}

const st = (g: Game) => g.st<S2State>('s2');

export const TRAIN_FEE = 300;

export function rewardsOf(kind: ChoreKind): readonly [Reward, Reward, Reward] | null {
  for (const def of Object.values(POST_DEFS)) {
    const r = def?.rewards[kind];
    if (r) return r;
  }
  return null;
}

export function postOfChore(kind: ChoreKind): PostId | null {
  for (const def of Object.values(POST_DEFS)) if (def?.chores.includes(kind)) return def.post;
  return null;
}

export function mainChore(post: PostId): ChoreKind | null {
  const def = POST_DEFS[post];
  return def?.trainAt?.chore ?? def?.chores[0] ?? null;
}

export function addChore(g: Game, kind: ChoreKind, n = 1): void {
  const s = st(g);
  const before = s.count[kind] ?? 0;
  const after = before + n;
  s.count[kind] = after;
  const tier = TIERS.filter((t) => after >= t).length;
  const old = s.tier[kind] ?? 0;
  if (tier > old) {
    s.tier[kind] = tier;
    for (let k = old + 1; k <= tier; k++) {
      const rw = rewardsOf(kind)?.[k - 1] ?? null;
      if (rw && !s.got.includes(rw.id)) s.got.push(rw.id);
      g.log({
        f: 's2',
        key: `tier.${kind}`,
        text: `${CHORE_NAME[kind] ?? kind}干熟了（第 ${k} 档）${rw ? `，换来「${rw.name}」` : ''}`,
      });
      g.emit({ f: 's2', type: 'unlock', data: { chore: kind, tier: k, reward: rw } });
    }
  }
}

export function canTrain(g: Game, post: PostId): boolean {
  const def = POST_DEFS[post];
  const s = st(g);
  if (!def?.trainAt || s.staff[post]) return false;
  return (s.tier[def.trainAt.chore] ?? 0) >= def.trainAt.tier && g.s.cash >= TRAIN_FEE;
}

export function train(g: Game, post: PostId): boolean {
  if (!canTrain(g, post)) return false;
  st(g).staff[post] = { since: g.s.clock.day };
  g.earn('s2', `train.${post}`, `培训员工 · ${POST_NAME[post]}`, -TRAIN_FEE);
  g.log({
    f: 's2',
    key: `train.${post}`,
    text: `总监把${POST_NAME[post]}的活教会了一个员工（培训费 ${TRAIN_FEE}），以后这里有人守`,
    cash: -TRAIN_FEE,
  });
  g.emit({ f: 's2', type: 'trained', data: { post } });
  return true;
}

/**
 * 员工替总监顶了一班（他守的岗位的高峰）：按 score（0..1，员工通常 0.5–0.6）记账、占掉这个岗位当天的限额、日志一行。
 * 各岗位的演出在高峰里员工干完时调；返回进账
 */
export function staffShift(g: Game, post: PostId, score = 0.55): number {
  if (!st(g).staff[post]) return 0;
  const def = POST_DEFS[post];
  const s1 = g.st<S1State>('s1');
  if ((s1.today[post] ?? 0) >= (def?.cap ?? 1)) return 0;
  s1.today[post] = (s1.today[post] ?? 0) + 1;
  const coins = Math.round((def?.pay ?? 100) * (0.4 + 0.6 * score));
  g.earn('s2', `staff.${post}`, `员工顶岗 · ${POST_NAME[post]}`, coins);
  g.log({ f: 's2', key: `staff.${post}`, text: `${POST_NAME[post]}的员工顶了一班，进账 ${coins}`, cash: coins });
  g.emit({ f: 's2', type: 'staff-shift', data: { post, score, coins } });
  return coins;
}

export const S2: FeatureDef<S2State> = {
  id: 's2',
  init(g) {
    g.provide('s2.tier', (k: ChoreKind) => st(g).tier[k] ?? 0);
    g.provide('s2.postTier', (p: PostId) => {
      const c = mainChore(p);
      return c ? (st(g).tier[c] ?? 0) : 0;
    });
    g.provide('s2.has', (id: string) => st(g).got.includes(id));
    g.provide('s2.staffed', (p: PostId) => !!st(g).staff[p]);
    g.provide('s2.canTrain', (p: PostId) => canTrain(g, p));
    return { count: {}, tier: {}, got: [], staff: {} };
  },
  on(g, _s, ev) {
    if (ev.f === 'core' && ev.type === 'chore') addChore(g, ev.data?.kind as ChoreKind, (ev.data?.n as number) ?? 1);
  },
  close(g, s) {
    for (const [post, v] of Object.entries(s.staff)) {
      // 从第二天起付：当天教的人当天不付
      if (!v || v.since >= g.s.clock.day) continue;
      const wage = POST_DEFS[post as PostId]?.wage ?? 100;
      g.earn('s2', `wage.${post}`, `工资 · ${POST_NAME[post as PostId]}`, -wage);
    }
  },
};
