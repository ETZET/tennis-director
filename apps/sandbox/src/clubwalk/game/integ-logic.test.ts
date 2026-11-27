import { describe, expect, it } from 'vitest';
import {
  type AttnReq,
  absMin,
  endVisit,
  hasNumber,
  pickAttention,
  pickBar,
  pickRumors,
  repLine,
  stepVisits,
  VISIT_GAP,
  type VisitSlot,
} from './integ-logic';

const VW = 390;
const VH = 844;
let ord = 0;
const req = (key: string, kind: 'mark' | 'pointer', priority: number, dist: number, x = 200, y = 400): AttnReq => ({
  key,
  kind,
  priority,
  dist,
  screen: { x, y },
  order: ord++,
});

describe('注意力预算', () => {
  it('头顶最多 3 个：按优先级，再按离总监的距离', () => {
    const r = pickAttention(
      [
        req('a', 'mark', 1, 5),
        req('b', 'mark', 5, 30),
        req('c', 'mark', 1, 2),
        req('d', 'mark', 1, 9),
        req('e', 'mark', 0, 1),
      ],
      VW,
      VH,
    );
    expect([...r.entries()].filter(([, v]) => v === 'head').map(([k]) => k)).toEqual(['b', 'c', 'a']);
  });
  it('画面外的 mark 和 pointer 一起抢 2 个边缘位置；pointer 指的东西在画面里就不画', () => {
    const r = pickAttention(
      [
        req('far1', 'mark', 2, 50, -100, 400),
        req('far2', 'mark', 1, 40, 600, 400),
        req('ptr', 'pointer', 3, 80, 200, 2000),
        req('ptrIn', 'pointer', 9, 3, 200, 400),
      ],
      VW,
      VH,
    );
    expect(r.get('ptr')).toBe('edge');
    expect(r.get('far1')).toBe('edge');
    expect(r.has('far2')).toBe(false);
    expect(r.has('ptrIn')).toBe(false);
  });
  it('算不出位置的不放行', () => {
    const r = pickAttention([{ ...req('x', 'mark', 9, 1), screen: null }], VW, VH);
    expect(r.size).toBe(0);
  });
  it('条只放一个：优先级高的，同级先来的', () => {
    expect(
      pickBar([
        { key: 'a', priority: 1, order: 2 },
        { key: 'b', priority: 1, order: 1 },
      ])?.key,
    ).toBe('b');
    expect(
      pickBar([
        { key: 'a', priority: 2, order: 2 },
        { key: 'b', priority: 1, order: 1 },
      ])?.key,
    ).toBe('a');
    expect(pickBar([])).toBeNull();
  });
});

describe('来访队列', () => {
  const q: VisitSlot[] = [
    { id: 'v1', at: 0, until: null },
    { id: 'v2', at: 0, until: 100 },
  ];
  const yes = { inShift: false, ready: () => true };
  it('一次一个，间隔 ≥ 20 游戏分钟', () => {
    let s = stepVisits(q, { active: null, lastEnd: -Infinity }, 10, yes);
    expect(s.start).toBe('v1');
    // 有人在放行：不放第二个
    s = stepVisits(q, s.gate, 11, yes);
    expect(s.start).toBeNull();
    let g = endVisit(s.gate, 'v1', 30);
    const rest = q.slice(1);
    expect(stepVisits(rest, g, 30 + VISIT_GAP - 1, yes).start).toBeNull();
    const s2 = stepVisits(rest, g, 30 + VISIT_GAP, yes);
    expect(s2.start).toBe('v2');
    g = s2.gate;
    expect(g.active).toBe('v2');
  });
  it('一班进行中不放行', () => {
    expect(
      stepVisits(q, { active: null, lastEnd: -Infinity }, 10, { inShift: true, ready: () => true }).start,
    ).toBeNull();
  });
  it('找不到人的先等着，放后面找得到的', () => {
    const s = stepVisits(q, { active: null, lastEnd: -Infinity }, 10, { inShift: false, ready: (id) => id === 'v2' });
    expect(s.start).toBe('v2');
  });
  it('过期的作废；正在放行的过期了也记一次结束', () => {
    const s = stepVisits(q, { active: 'v2', lastEnd: -Infinity }, 101, yes);
    expect(s.expired).toEqual(['v2']);
    expect(s.gate.lastEnd).toBe(101);
    expect(s.start).toBeNull();
  });
  it('绝对分钟', () => {
    expect(absMin(2, 60)).toBe(1500);
  });
});

describe('今天的传闻', () => {
  const seq = (xs: number[]) => {
    let i = 0;
    return () => xs[i++ % xs.length];
  };
  it('每个玩法只留一条，挑 1–3 条', () => {
    const offers = [
      { f: 's3', line: 'a' },
      { f: 's3', line: 'b' },
      { f: 's5', line: 'c' },
      { f: 's9', line: 'd' },
      { f: 's7', line: 'e' },
    ];
    for (let k = 0; k < 50; k++) {
      const r = pickRumors(offers, seq([((k * 37) % 100) / 100, ((k * 61) % 100) / 100, ((k * 13) % 100) / 100]));
      expect(r.length).toBeGreaterThanOrEqual(1);
      expect(r.length).toBeLessThanOrEqual(3);
      expect(new Set(r.map((x) => x.f)).size).toBe(r.length);
      expect(r.some((x) => x.line === 'b')).toBe(false);
    }
  });
  it('没人报就没有', () => {
    expect(pickRumors([], () => 0.1)).toEqual([]);
  });
});

describe('收盘那句', () => {
  it('不出现数字，按变化和高低挑', () => {
    for (const [rep, d] of [
      [40, 3],
      [40, -2],
      [80, 0],
      [10, 0],
      [45, 0.2],
    ])
      for (let s = 0; s < 5; s++) expect(hasNumber(repLine(rep, d, s))).toBe(false);
    expect(repLine(40, 3, 0)).toBe('今天有人慕名而来');
    expect(repLine(40, -2, 0)).toBe('有人在门口嘀咕昨天的事');
  });
});
