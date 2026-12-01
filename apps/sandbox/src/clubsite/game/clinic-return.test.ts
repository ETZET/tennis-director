// 回来的人：保守治好的过几天同一个毛病回来；治好的过些天带新毛病来；根治的不回来同一个毛病；都记得总监。
import { describe, expect, it } from 'vitest';
import {
  CASE_BY_ID,
  CLINIC,
  type ClinicState,
  dayPlan,
  NEW_DAYS,
  returns,
  sleep,
  spawnVisit,
  treat,
  visit,
  WAKE,
} from './clinic';
import { createGame, type GameEvent } from './index';

const mk = (seed = 5) => {
  const g = createGame(seed, [CLINIC]);
  const evs: GameEvent[] = [];
  g.on('*', (e) => {
    if (e.f === 'clinic') evs.push(e);
  });
  const s = () => g.st<ClinicState>('clinic');
  s().urgentAt = 0;
  // 只看安排好的回来的人：新人不来
  s().next = 1e12;
  return { g, evs, s };
};
/** 看一位：手动叫进来，给 give */
const see = (g: ReturnType<typeof mk>['g'], who: string, cs: string, give: string) => {
  g.setClock(g.s.clock.day, Math.max(g.s.clock.minute, 9 * 60 + 5));
  spawnVisit(g, { who, case: cs });
  return treat(g, give);
};
/** 一天天睡过去，直到 day 那天 17:00（回来的人进门了） */
const until = (g: ReturnType<typeof mk>['g'], day: number) => {
  while (g.s.clock.day < day) sleep(g);
  g.setClock(day, 17 * 60);
};

describe('门诊 回来的人', () => {
  it('保守治好的（避震器）：过 relapse 天同一个毛病回来（why relapse），事件带着上回的病例和给法；他记得你', () => {
    const { g, evs, s } = mk();
    const c = CASE_BY_ID['buzz-damp'];
    expect(c.relapse).toBe(4);
    const t = see(g, 'harold', 'buzz-damp', 'damp');
    expect(t?.right).toBe(true);
    expect(returns(g)).toEqual([
      {
        who: 'harold',
        why: 'relapse',
        day: 1 + 4,
        case: 'buzz-damp',
        back: { case: 'buzz-damp', cure: 'damp', day: 1 },
      },
    ]);
    expect(s().met.harold).toEqual({ case: 'buzz-damp', cure: 'damp', day: 1 });
    until(g, 4);
    expect(evs.some((e) => e.type === 'return')).toBe(false);
    until(g, 5);
    const r = evs.find((e) => e.type === 'return');
    expect(r?.data).toMatchObject({
      who: 'harold',
      case: 'buzz-damp',
      why: 'relapse',
      back: { case: 'buzz-damp', cure: 'damp', day: 1 },
    });
    expect(evs.find((e) => e.type === 'arrive' && e.data?.who === 'harold' && e.data?.why === 'relapse')).toBeTruthy();
    const v = visit(g);
    expect(v?.who).toBe('harold');
    expect(v?.why).toBe('relapse');
    expect(v?.back?.cure).toBe('damp');
    // 这一次给根治的（改技术动作不对他的病）……给保守的又会约下一次
    treat(g, 'damp');
    expect(returns(g).find((x) => x.who === 'harold')?.why).toBe('relapse');
  });
  it('根治的（改技术动作、手术）不回来同一个毛病；有时过 3–6 天带新毛病来（换一种病）', () => {
    let news = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { g, evs } = mk(seed);
      see(g, 'harold', 'elbow-wrist', 'lesson');
      const rs = returns(g);
      expect(rs.every((x) => x.why !== 'relapse')).toBe(true);
      if (!rs.length) continue;
      news++;
      const r = rs[0];
      expect(r.why).toBe('new');
      expect(r.day - 1).toBeGreaterThanOrEqual(NEW_DAYS[0]);
      expect(r.day - 1).toBeLessThanOrEqual(NEW_DAYS[1]);
      until(g, r.day);
      const e = evs.find((x) => x.type === 'return');
      expect(e?.data?.why).toBe('new');
      expect(e?.data?.case).not.toBe('elbow-wrist');
      expect(e?.data?.back).toEqual({ case: 'elbow-wrist', cure: 'lesson', day: 1 });
    }
    // NEW_CHANCE = 0.4：30 次里大约 12 次
    expect(news).toBeGreaterThan(5);
    expect(news).toBeLessThan(25);
  });
  it('保守治好、病根不会回来的（换硬线）：不会同一个毛病回来', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { g } = mk(seed);
      see(g, 'harold', 'long-soft', 'poly');
      expect(returns(g).every((x) => x.why === 'new')).toBe(true);
    }
  });
  it('给错了：不算"又犯了"，两天后回来复诊（why comeback，排在一早）；复诊又错 = 再也不来', () => {
    const { g, evs, s } = mk();
    see(g, 'harold', 'elbow-tight', 'grip');
    expect(returns(g)).toMatchObject([{ who: 'harold', why: 'comeback', day: 3 }]);
    until(g, 3);
    const p = dayPlan(g);
    expect(p.arrivals[0]).toMatchObject({ who: 'harold', why: 'comeback', done: true });
    expect(evs.some((e) => e.type === 'comeback' && e.data?.who === 'harold')).toBe(true);
    expect(visit(g)?.repeat).toBe(true);
    treat(g, 'grip');
    sleep(g);
    sleep(g);
    g.setClock(g.s.clock.day, 16 * 60);
    expect(evs.some((e) => e.type === 'comeback' && e.data?.giveUp)).toBe(true);
    expect(s().gone).toContain('harold');
    // 以后排人不再排他
    for (let i = 0; i < 6; i++) {
      sleep(g);
      expect(dayPlan(g).arrivals.some((a) => a.who === 'harold')).toBe(false);
    }
  });
  it('一天排不下的回来的人推到明天（一天最多 6 位）', () => {
    const { g, s } = mk();
    g.setClock(1, 12 * 60);
    const day = g.s.clock.day;
    for (const who of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
      s().returns.push({
        who,
        why: 'relapse',
        day: day + 1,
        case: 'buzz-damp',
        back: { case: 'buzz-damp', cure: 'damp', day },
      });
    sleep(g);
    expect(g.s.clock).toEqual({ day: day + 1, minute: WAKE });
    const p = dayPlan(g);
    expect(p.n).toBeLessThanOrEqual(6);
    expect(p.arrivals.filter((a) => a.why === 'relapse')).toHaveLength(5);
    expect(returns(g).filter((x) => x.day === day + 2)).toHaveLength(3);
  });
  it('存档往返：约好的回来的人、记得的人都在', () => {
    const { g } = mk();
    see(g, 'harold', 'buzz-damp', 'damp');
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    expect(returns(g2)).toEqual(returns(g));
    expect(g2.st<ClinicState>('clinic').met).toEqual(g.st<ClinicState>('clinic').met);
  });
});
