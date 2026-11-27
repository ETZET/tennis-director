// 学到的认识（learnAbout）：纯、同图标换句、最多 LEARNED_KEEP 条、过夜和 JSON 往返都留着。
import { describe, expect, it } from 'vitest';
import { buildCast } from './casting';
import { initState, LEARNED_KEEP, learnAbout, memOf, tick } from './state';

const cast = buildCast(1, []);

describe('学到的认识', () => {
  it('第一次学到是 fresh，同图标再学换掉那句', () => {
    const s0 = initState(cast, 1);
    const a = learnAbout(s0, 'p1', 'face', '爱面子');
    expect(a.fresh).toBe(true);
    expect(s0.people.p1).toBeUndefined();
    const b = learnAbout(a.state, 'p1', 'face', '当众被罚会退场');
    expect(b.fresh).toBe(false);
    expect(memOf(b.state, 'p1').learned).toEqual([{ icon: 'face', text: '当众被罚会退场', day: 1 }]);
    // 一模一样再学一次：状态不变
    expect(learnAbout(b.state, 'p1', 'face', '当众被罚会退场').state).toBe(b.state);
  });
  it('最多留几条，挤掉最早的；过夜和存档都在', () => {
    let s = initState(cast, 1);
    for (let i = 0; i < LEARNED_KEEP + 2; i++) s = learnAbout(s, 'p1', `i${i}`, `t${i}`).state;
    const l = memOf(s, 'p1').learned ?? [];
    expect(l.length).toBe(LEARNED_KEEP);
    expect(l[0].icon).toBe('i2');
    const night = tick(s, 24 * 60);
    expect(memOf(night, 'p1').learned).toEqual(l);
    expect(memOf(JSON.parse(JSON.stringify(night)), 'p1').learned).toEqual(l);
  });
});
