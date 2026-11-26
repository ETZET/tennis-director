import { describe, expect, it } from 'vitest';
import { createGame, FEATURES } from './index';
import {
  finishFill,
  GROUND_POSTS,
  isReady,
  missedRush,
  OPEN_GROUND_POSTS,
  POSTS_GROUNDS,
  pauseShift,
  READY,
  rushIndex,
  SAMPLE_MIN,
  STAFF_SCORE,
  samplesLeft,
  waitOf,
} from './posts-grounds';
import { active, canStart, endShift, sample, startShift } from './s1-shift';
import { staffShift, train } from './s2-mastery';

type G = ReturnType<typeof createGame>;
const chores = (g: G, kind: string, n: number) => {
  for (let i = 0; i < n; i++) g.emit({ f: 'core', type: 'chore', data: { kind, n: 1 } });
};

describe('场地岗位表（JOBS-A）', () => {
  it('表是自洽的：奖励的活、教人的活都在 chores 里；每项都有 READY；三档奖励；只开红土', () => {
    for (const p of GROUND_POSTS) {
      const def = POSTS_GROUNDS[p];
      expect(def).toBeTruthy();
      if (!def) continue;
      for (const k of Object.keys(def.rewards)) expect(def.chores).toContain(k);
      if (def.trainAt) expect(def.chores).toContain(def.trainAt.chore);
      for (const d of def.dims) expect(READY[p][d.id]).toBeDefined();
      for (const r of Object.values(def.rewards)) expect(r?.length).toBe(3);
      expect(def.len).toBeGreaterThanOrEqual(60);
      expect(def.len).toBeLessThanOrEqual(120);
    }
    expect(OPEN_GROUND_POSTS).toEqual(['clay']);
  });

  it('高峰、会员等了多久、提前收班补样、人物卡开着钟停走', () => {
    const clay = POSTS_GROUNDS.clay;
    if (!clay) throw new Error('clay');
    expect(rushIndex(clay, 6 * 60 + 30)).toBe(0);
    expect(rushIndex(clay, 12 * 60)).toBe(-1);
    expect(rushIndex(clay, 16 * 60 + 10)).toBe(1);
    expect(waitOf(10)).toBe(1);
    expect(waitOf(105)).toBeCloseTo(0.5);
    expect(waitOf(200)).toBe(0);
    expect(samplesLeft(60, 120)).toBe(60 / SAMPLE_MIN);
    expect(finishFill(60, 120, true)).toBe(24);
    expect(finishFill(120, 120, false)).toBe(0);
    const g = createGame(2, FEATURES);
    g.setClock(1, 6 * 60 + 10);
    startShift(g, 'clay');
    pauseShift(g, 3);
    expect(active(g)?.at).toBe(6 * 60 + 13);
  });

  it('干完的判断只看已经算分的项（"等了多久"第 2 档才算），积水要单独过线', () => {
    const dims = { smooth: 0.9, lines: 0.9, damp: 0.85, puddle: 1, wait: 0 };
    expect(isReady('clay', dims, 0)).toBe(true);
    expect(isReady('clay', { ...dims, lines: 0.5 }, 0)).toBe(false);
    expect(isReady('clay', { ...dims, puddle: 0.4 }, 0)).toBe(false);
    expect(isReady('clay', dims, 2)).toBe(true);
  });

  it('红土一班：做好三星、做差 ★ 少拿很多、不干活作废', () => {
    const g = createGame(3, FEATURES);
    g.setClock(1, 6 * 60 + 10);
    expect(startShift(g, 'clay')).toBe(true);
    chores(g, 'clay.drag', 4);
    const good = endShift(g, { smooth: 1, lines: 1, damp: 1, puddle: 1 });
    expect(good?.stars).toBe(3);
    g.setClock(1, 16 * 60 + 5);
    expect(startShift(g, 'clay')).toBe(true);
    chores(g, 'clay.water', 3);
    sample(g, { smooth: 0, lines: 0, damp: 0.5, puddle: 0.2 });
    const bad = endShift(g, { smooth: 0.05, lines: 0.1, damp: 0.6, puddle: 0.2 });
    expect(bad?.stars).toBe(1);
    expect((bad?.coins ?? 0) * 3).toBeLessThan(good?.coins ?? 0);
    g.setClock(1, 16 * 60 + 30);
    expect(canStart(g, 'clay').why).toBe('cap');
    // 第二天：拿起工具就走开 = 作废
    g.setClock(2, 6 * 60 + 5);
    startShift(g, 'clay');
    expect(endShift(g, { smooth: 0, lines: 0, damp: 0, puddle: 1 })).toBeNull();
  });

  it('熟练到第 3 档能教人；员工那一班钱比总监做好的少；高峰没人来记日志', () => {
    const g = createGame(5, FEATURES);
    g.setClock(1, 6 * 60 + 5);
    chores(g, 'clay.drag', 60);
    expect(g.query<(id: string) => boolean>('s2.has')('clay-sprinkler')).toBe(true);
    expect(train(g, 'clay')).toBe(true);
    const def = POSTS_GROUNDS.clay;
    if (!def) throw new Error('clay');
    const coins = staffShift(g, 'clay', STAFF_SCORE);
    expect(coins).toBeGreaterThan(0);
    expect(coins).toBeLessThan(def.pay * 0.7);
    missedRush(g, 'clay');
    expect(g.s.log.some((l) => l.key === 'miss.clay')).toBe(true);
  });
});
