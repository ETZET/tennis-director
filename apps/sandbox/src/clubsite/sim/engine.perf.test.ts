// 引擎的计时测试：单独跑（根目录 `pnpm test` 的第二步，vitest.perf.config.ts），
// 不和别的几十个测试文件一起抢 CPU——一起跑时 CI 的小机器量出来 1.2–1.4 秒，单独跑才量的是引擎本身。
import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import { startDay } from './engine';
import { PLACES, POST_OF_SLOT } from './places';
import { runDay } from './report';
import type { SimConfig, Weather } from './types';

const cfg: SimConfig = { seed: 1, places: PLACES, cast: CAST, posts: POST_OF_SLOT };
const FAIR: Weather = { high: 24, rain: false, wind: false };

describe('性能', () => {
  it('引擎一整天（最忙的周六）< 1 秒；排一天的日程 < 80 毫秒（机器忙的时候量几次取最快的）', () => {
    let day = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 3 && day >= 1000; i++) day = Math.min(day, runDay(cfg, 6, { weather: FAIR, check: false }).ms);
    expect(day).toBeLessThan(1000);
    let plan = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 4; i++) {
      const t0 = performance.now();
      startDay(cfg, 6, FAIR);
      plan = Math.min(plan, performance.now() - t0);
    }
    expect(plan).toBeLessThan(80);
  });
});
