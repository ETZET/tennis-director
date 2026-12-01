// INTEG-2 界面的纯逻辑（kit2-logic.ts）：圆环挑哪几个、一句话切段截断、窄条倒计时、世界符号。
import { describe, expect, it } from 'vitest';
import {
  clipSay,
  isSign,
  pickRing,
  ringAngles,
  ringFit,
  SAY_MAX,
  SAY_ON_SCREEN,
  stripLate,
  stripTime,
  TALK_MIN_SEC,
  talkSec,
} from './kit2-logic';
import { RING_BOX, RING_GLYPHS, ringGlyphAlias, ringGlyphRows } from './ring-glyphs';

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
  it('圆环让开人本人：每个盘离人的框够远，相邻两盘不挤（clinic.md 第 8 节第 4 条）', () => {
    const r = 26;
    for (const n of [1, 2, 3, 4, 5]) {
      const angs = ringAngles(n);
      for (const [w, h] of [
        [0, 0],
        [40, 140],
        [60, 90],
        [30, 200],
      ]) {
        const R = ringFit(angs, w, h, r, 4, 52, 400);
        for (const a of angs) {
          const dx = Math.max(0, Math.abs(Math.cos(a) * R) - w / 2);
          const dy = Math.max(0, Math.abs(Math.sin(a) * R) - h / 2);
          expect(Math.hypot(dx, dy), `${n} 个 ${w}×${h}`).toBeGreaterThanOrEqual(r + 4 - 0.6);
        }
        for (let i = 0; i + 1 < angs.length; i++) {
          const d = Math.hypot(
            Math.cos(angs[i + 1]) * R - Math.cos(angs[i]) * R,
            Math.sin(angs[i + 1]) * R - Math.sin(angs[i]) * R,
          );
          expect(d).toBeGreaterThanOrEqual(2 * r + 6 - 1);
        }
      }
    }
    // 竖着的人：上面那一格推到头顶外面
    expect(ringFit(ringAngles(5), 40, 140, 26)).toBeGreaterThanOrEqual(98);
    // 太大的人：不超过 max
    expect(ringFit(ringAngles(5), 400, 900, 26, 4, 52, 150)).toBe(150);
  });
  it('圆环的图标：一样大的格子，只有墨和空（单色）；门诊的五个都是画好的', () => {
    ringGlyphAlias({ 'cl-talk': 'talk', 'cl-give': 'give', 'cl-home': 'leave' });
    for (const id of [...Object.keys(RING_GLYPHS), 'cl-give', 'cl-home', 'no-such-icon']) {
      const rows = ringGlyphRows(id);
      expect(rows, id).toHaveLength(RING_BOX);
      for (const row of rows) expect(row, id).toMatch(new RegExp(`^[#.]{${RING_BOX}}$`));
    }
    for (const [id, rows] of Object.entries(RING_GLYPHS)) {
      expect(rows.length, id).toBeLessThanOrEqual(RING_BOX - 2);
      for (const row of rows) expect(row.length, id).toBeLessThanOrEqual(RING_BOX - 2);
      // 不是空的
      expect(rows.join('').split('#').length - 1, id).toBeGreaterThan(20);
    }
    // 别名指过去的就是画好的那一个
    expect(ringGlyphRows('cl-home')).toEqual(ringGlyphRows('leave'));
  });
  it('说话：地图上同时最多一个字签，一句至少挂一会儿，挂多久按字数', () => {
    expect(SAY_ON_SCREEN).toBe(1);
    expect(TALK_MIN_SEC).toBeGreaterThanOrEqual(1);
    expect(talkSec('好')).toBeGreaterThanOrEqual(2.4);
    expect(talkSec('这一句特别特别长，一口气说了好多好多的话')).toBeGreaterThan(talkSec('好'));
    expect(talkSec('*冰毛巾*')).toBe(talkSec('冰毛巾'));
    expect(talkSec('随便', 1.5)).toBe(1.5);
  });
});
