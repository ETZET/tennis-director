import { describe, expect, it } from 'vitest';
import { createGame, FEATURES } from './index';
import { canStart, endShift, sample, startShift } from './s1-shift';

describe('clubsite/game core', () => {
  it('收盘结算一次、存档能往返、随机确定', () => {
    const g = createGame(7, FEATURES);
    const r1 = g.rng('x')();
    g.setClock(1, 7 * 60);
    expect(canStart(g, 'clay').ok).toBe(true);
    expect(startShift(g, 'clay')).toBe(true);
    for (let i = 0; i < 4; i++) g.emit({ f: 'core', type: 'chore', data: { kind: 'clay.drag' } });
    sample(g, { smooth: 1, lines: 1, damp: 1 });
    const res = endShift(g);
    expect(res?.stars).toBe(3);
    let closes = 0;
    g.on('core/day-end', () => closes++);
    g.setClock(1, 23 * 60);
    g.setClock(2, 7 * 60);
    expect(closes).toBe(1);
    expect(g.s.lastClose?.total).toBeGreaterThan(0);
    const g2 = createGame(7, FEATURES, JSON.parse(g.save()));
    expect(g2.s.clock.day).toBe(2);
    // 读档以后 init 里 provide 的查询还在
    expect(typeof g2.query('s2.tier')).toBe('function');
    const g3 = createGame(7, FEATURES);
    expect(g3.rng('x')()).toBe(r1);
  });
  it('没干活的一班作废、做差真的少拿', () => {
    const g = createGame(3, FEATURES);
    g.setClock(1, 7 * 60);
    startShift(g, 'clay');
    sample(g, { smooth: 1, lines: 1, damp: 1 });
    expect(endShift(g)).toBeNull();
    startShift(g, 'clay');
    for (let i = 0; i < 3; i++) g.emit({ f: 'core', type: 'chore', data: { kind: 'clay.line' } });
    const bad = endShift(g, { smooth: 0.1, lines: 0.3, damp: 0.1 });
    g.setClock(1, 16 * 60 + 10);
    startShift(g, 'clay');
    for (let i = 0; i < 6; i++) g.emit({ f: 'core', type: 'chore', data: { kind: 'clay.drag' } });
    const good = endShift(g, { smooth: 1, lines: 1, damp: 1 });
    expect(bad?.stars).toBe(1);
    expect(good?.stars).toBe(3);
    expect((good?.coins ?? 0) / (bad?.coins ?? 1)).toBeGreaterThan(3);
  });
  it('熟练到门槛给奖励、岗位档位影响评分项', () => {
    const g = createGame(1, FEATURES);
    for (let i = 0; i < 20; i++) g.emit({ f: 'core', type: 'chore', data: { kind: 'clay.drag' } });
    expect(g.query<(k: string) => number>('s2.tier')('clay.drag')).toBe(2);
    expect(g.query<(id: string) => boolean>('s2.has')('groom-cart')).toBe(true);
  });
});
