import { describe, expect, it } from 'vitest';
import { pickWays, WAY_MAX } from './waysign-logic';

const W = 390;
const H = 844;
const c = (id: string, x: number, y: number, d: number, near = true) => ({ id, x, y, d, near });

describe('出口小箭头挑哪几个（pickWays）', () => {
  it('近镜头：画面里的先（近的先），最多 2 个', () => {
    const list = [c('a', 100, 300, 6), c('b', 200, 500, 3), c('c', 300, 200, 5), c('off', -40, 400, 1)];
    const got = pickWays(list, W, H, false).map((x) => x.id);
    expect(got).toEqual(['b', 'c']);
    expect(got.length).toBeLessThanOrEqual(WAY_MAX);
  });
  it('近镜头：画面里只有一个 → 补最近的一个画面外的（要够近）', () => {
    const list = [
      c('in', 100, 300, 6),
      c('offFar', 500, 400, 2, false),
      c('off2', -50, 300, 8),
      c('off1', 200, 900, 4),
    ];
    expect(pickWays(list, W, H, false).map((x) => x.id)).toEqual(['in', 'off1']);
  });
  it('近镜头：画面里没有 → 只出一个画面外的', () => {
    const list = [c('o1', -50, 300, 8), c('o2', 200, 900, 4), c('o3', 500, 100, 6)];
    expect(pickWays(list, W, H, false).map((x) => x.id)).toEqual(['o2']);
  });
  it('远镜头照旧：够近的都出', () => {
    const list = [c('a', 100, 300, 6), c('b', -40, 400, 1), c('c', 500, 400, 3), c('far', 10, 10, 20, false)];
    expect(pickWays(list, W, H, true).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
