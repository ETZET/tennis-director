// INTEG-2 界面的纯逻辑（kit2-logic.ts）：圆环挑哪几个、一句话切段截断、窄条倒计时、世界符号。
import { describe, expect, it } from 'vitest';
import { clipSay, isSign, pickRing, ringAngles, SAY_MAX, stripLate, stripTime } from './kit2-logic';

describe('INTEG-2 纯逻辑', () => {
  it('圆环：对话永远第一个，别的按优先级（同级先登记的先），最多 4 个', () => {
    const items = [
      { id: 'a', priority: 1 },
      { id: 'b', priority: 5 },
      { id: 'talk' },
      { id: 'c', priority: 5 },
      { id: 'd', priority: 0 },
      { id: 'e', priority: 9 },
    ];
    expect(pickRing(items).map((x) => x.id)).toEqual(['talk', 'e', 'b', 'c']);
    expect(pickRing([{ id: 'x' }]).map((x) => x.id)).toEqual(['x']);
    expect(ringAngles(1)).toEqual([-Math.PI / 2]);
    expect(ringAngles(4)[0]).toBeCloseTo(-Math.PI / 2);
    expect(ringAngles(4)).toHaveLength(4);
    expect(ringAngles(2).every((a) => a < 0)).toBe(true);
  });
  it('一句话：≤ 12 字、一个关键词、超了截断加 …', () => {
    expect(clipSay('这正是我想要的*冰毛巾*')).toEqual([
      { t: '这正是我想要的', hot: false },
      { t: '冰毛巾', hot: true },
    ]);
    const long = clipSay('今天的场地拖得特别平整我很满意');
    expect(long.map((s) => s.t).join('')).toBe('今天的场地拖得特别平整…');
    expect([...long.map((s) => s.t).join('')]).toHaveLength(SAY_MAX);
    expect(clipSay('轻点！')).toEqual([{ t: '轻点！', hot: false }]);
    // 关键词被截在中间：关键词后面另起一段 …
    const hot = clipSay('我想要那个特别特别大的*冰毛巾*');
    expect([...hot.map((s) => s.t).join('')]).toHaveLength(SAY_MAX);
  });
  it('窄条：倒计时、最后 20% 变红', () => {
    expect(stripTime(75)).toBe('1:15');
    expect(stripTime(-3)).toBe('0:00');
    expect(stripLate(20, 100)).toBe(true);
    expect(stripLate(21, 100)).toBe(false);
    expect(stripLate(0, 0)).toBe(false);
  });
  it('世界符号', () => {
    expect(isSign('$')).toBe(true);
    expect(isSign('!')).toBe(true);
    expect(isSign('ticket')).toBe(false);
  });
});
