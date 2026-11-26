import { describe, expect, it } from 'vitest';
import { createGame, FEATURES } from './index';
import {
  finishPlan,
  GROUND_POSTS,
  isReady,
  missedRush,
  ontimeOf,
  POSTS_GROUNDS,
  READY,
  rushIndex,
  SAMPLE_MIN,
  STAFF_SCORE,
  samplesLeft,
  staffShift,
} from './posts-grounds';
import { canStart, endShift, sample, startShift } from './s1-shift';
import { train } from './s2-mastery';

const chores = (g: ReturnType<typeof createGame>, kind: string, n: number) => {
  for (let i = 0; i < n; i++) g.emit({ f: 'core', type: 'chore', data: { kind, n: 1 } });
};

describe('场地岗位表（JOBS-A）', () => {
  it('表是自洽的：奖励的活、教人的活都在 chores 里；每项都有 READY；三档奖励', () => {
    for (const p of GROUND_POSTS) {
      const def = POSTS_GROUNDS[p];
      expect(def).toBeTruthy();
      if (!def) continue;
      for (const k of Object.keys(def.rewards)) expect(def.chores).toContain(k);
      if (def.trainAt) expect(def.chores).toContain(def.trainAt.chore);
      for (const d of def.dims) expect(READY[p][d.id]).toBeDefined();
      for (const r of Object.values(def.rewards)) expect(r?.length).toBe(3);
      // 一班 1–3 分钟真实时间（1 真实秒 = 1 游戏分钟）
      expect(def.len).toBeGreaterThanOrEqual(60);
      expect(def.len).toBeLessThanOrEqual(180);
    }
  });

  it('高峰、准时开场、收班补样', () => {
    const clay = POSTS_GROUNDS.clay;
    if (!clay) throw new Error('clay');
    expect(rushIndex(clay, 6 * 60 + 30)).toBe(0);
    expect(rushIndex(clay, 12 * 60)).toBe(-1);
    expect(rushIndex(clay, 16 * 60 + 10)).toBe(1);
    expect(ontimeOf(30, 180, false)).toBe(1);
    expect(ontimeOf(200, 180, true)).toBe(1);
    expect(ontimeOf(180, 180, false)).toBe(0);
    expect(samplesLeft(60, 180)).toBe(120 / SAMPLE_MIN);
    // 干完了：剩下的时段补满 + 再补一样多的"收班那一刻"
    expect(finishPlan(60, 180, 12, true)).toEqual({ fill: 24, final: 36 });
    // 到点收：只补"收班那一刻"
    expect(finishPlan(180, 180, 36, false)).toEqual({ fill: 0, final: 36 });
  });

  it('干完的判断只看已经算分的项（ontime 第 2 档才算）', () => {
    const dims = { smooth: 0.9, lines: 0.9, damp: 0.8, ontime: 0 };
    expect(isReady('clay', dims, 0)).toBe(true);
    expect(isReady('clay', { ...dims, lines: 0.5 }, 0)).toBe(false);
    expect(isReady('plaza', { water: 0.9, seats: 0.7, birds: 0 }, 0)).toBe(true);
  });

  it('红土一班：做得好三星、做差只少拿；每天两班', () => {
    const g = createGame(3, FEATURES);
    g.setClock(1, 6 * 60 + 10);
    expect(startShift(g, 'clay')).toBe(true);
    sample(g, { smooth: 1, lines: 1, damp: 1 });
    const good = endShift(g);
    expect(good?.stars).toBe(3);
    expect(good?.coins).toBe(POSTS_GROUNDS.clay?.pay);
    g.setClock(1, 16 * 60 + 5);
    expect(startShift(g, 'clay')).toBe(true);
    sample(g, { smooth: 0, lines: 0, damp: 0 });
    const bad = endShift(g);
    expect(bad?.stars).toBe(1);
    expect(bad?.coins).toBeGreaterThan(0);
    g.setClock(1, 16 * 60 + 30);
    expect(canStart(g, 'clay').why).toBe('cap');
  });

  it('熟练到第 3 档能教人；员工顶的那一班进账、占限额；高峰没人来记日志', () => {
    const g = createGame(5, FEATURES);
    g.setClock(1, 6 * 60 + 5);
    expect(staffShift(g, 'clay')).toBe(0);
    chores(g, 'clay.drag', 60);
    expect(g.query<(id: string) => boolean>('s2.has')('clay-sprinkler')).toBe(true);
    expect(train(g, 'clay')).toBe(true);
    const def = POSTS_GROUNDS.clay;
    if (!def) throw new Error('clay');
    const coins = staffShift(g, 'clay');
    expect(coins).toBe(Math.round(def.pay * (0.4 + 0.6 * STAFF_SCORE)));
    expect(staffShift(g, 'clay')).toBeGreaterThan(0);
    // 两班满了
    expect(staffShift(g, 'clay')).toBe(0);
    expect(g.s.today.some((l) => l.key === 'staff.clay')).toBe(true);
    missedRush(g, 'plaza');
    expect(g.s.log.some((l) => l.key === 'miss.plaza')).toBe(true);
    // 收盘付工资
    g.setClock(1, 22 * 60 + 1);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'wage.clay')).toBe(true);
  });
});
