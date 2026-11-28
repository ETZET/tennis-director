// 发票上"第一次出现的账目"（INTEG-2）：收盘时记下每个账目第一次进账的那天，lastClose.fresh 列出这一天新出现的。
import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, ledgerKey } from './index';

describe('clubsite/game firstSeen', () => {
  it('第一次出现的那天记下、第二天同一项不再算新的、跟着存档', () => {
    const g = createGame(11, FEATURES);
    g.setClock(1, 8 * 60);
    expect(g.firstSeen('core', 'bonus.early')).toBe(null);
    g.earn('core', 'bonus.early', '准时开场', 12);
    g.earn('core', 'bonus.early', '准时开场', 12);
    g.earn('core', 'tips', '小费', 3);
    g.setClock(1, 23 * 60);
    // 各玩法收盘时也会进自己的账（s6 的设备……）：这里只看测试塞的 core 那几项
    const core = () => (g.s.lastClose?.fresh ?? []).filter((k) => k.startsWith('core.'));
    expect(core()).toEqual(['core.bonus.early', 'core.tips']);
    expect(g.firstSeen('core', 'bonus.early')).toBe(1);

    g.setClock(2, 8 * 60);
    g.earn('core', 'bonus.early', '准时开场', 12);
    g.earn('core', 'late', '迟到', -5);
    g.setClock(2, 23 * 60);
    expect(core()).toEqual(['core.late']);
    expect(g.firstSeen('core', 'bonus.early')).toBe(1);
    expect(g.firstSeen('core', 'late')).toBe(2);

    const g2 = createGame(11, FEATURES, JSON.parse(g.save()));
    expect(g2.firstSeen('core', 'late')).toBe(2);
    expect(ledgerKey({ f: 's1', key: 'shift.clay' })).toBe('s1.shift.clay');
  });
  it('老存档没有 seen：照样能收盘', () => {
    const g = createGame(5, FEATURES);
    const old = JSON.parse(g.save());
    delete old.seen;
    const g2 = createGame(5, FEATURES, old);
    g2.setClock(1, 9 * 60);
    g2.earn('core', 'x', 'x', 1);
    g2.setClock(1, 23 * 60);
    expect(g2.s.lastClose?.fresh).toContain('core.x');
  });
});
