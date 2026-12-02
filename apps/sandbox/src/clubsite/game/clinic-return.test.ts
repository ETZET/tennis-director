// 回来的人：保守治好的过几天同一个毛病回来；治好的过些天带新毛病来；根治的不回来同一个毛病；都记得总监。
import { describe, expect, it } from 'vitest';
import {
  CASE_BY_ID,
  CLINIC,
  type ClinicState,
  dayPlan,
  isNeed,
  LESSON_HOLD,
  LONG_DAYS,
  NEW_DAYS,
  QUICK_DAYS,
  returns,
  sleep,
  spawnVisit,
  type Treat,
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
  it('保守治好的（拍子认主给拍套）：过 relapse 天同一个毛病回来（why relapse），事件带着上回的病例和给法；他记得你', () => {
    const { g, evs, s } = mk();
    const c = CASE_BY_ID.clingy;
    expect(c.relapse).toBe(2);
    const t = see(g, 'harold', 'clingy', 'cover') as Treat;
    expect(t?.right).toBe(true);
    expect(returns(g)).toEqual([
      {
        who: 'harold',
        why: 'relapse',
        day: 1 + 2,
        case: 'clingy',
        back: { case: 'clingy', cure: 'cover', day: 1 },
      },
    ]);
    expect(s().met.harold).toEqual({ case: 'clingy', cure: 'cover', day: 1 });
    until(g, 2);
    expect(evs.some((e) => e.type === 'return')).toBe(false);
    until(g, 3);
    const r = evs.find((e) => e.type === 'return');
    expect(r?.data).toMatchObject({
      who: 'harold',
      case: 'clingy',
      why: 'relapse',
      back: { case: 'clingy', cure: 'cover', day: 1 },
    });
    expect(evs.find((e) => e.type === 'arrive' && e.data?.who === 'harold' && e.data?.why === 'relapse')).toBeTruthy();
    const v = visit(g);
    expect(v?.who).toBe('harold');
    expect(v?.why).toBe('relapse');
    expect(v?.back?.cure).toBe('cover');
    // 这一次还给保守的：又约下一次
    treat(g, 'cover');
    expect(returns(g).find((x) => x.who === 'harold')?.why).toBe('relapse');
  });
  it('根治的（穿线台换手胶）不回来同一个毛病；有时过 3–6 天带新毛病来（换一种病）', () => {
    let news = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { g, evs } = mk(seed);
      see(g, 'harold', 'honey', 'grip');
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
      expect(e?.data?.case).not.toBe('honey');
      expect(e?.data?.back).toEqual({ case: 'honey', cure: 'grip', day: 1 });
    }
    // NEW_CHANCE = 0.4：30 次里大约 12 次
    expect(news).toBeGreaterThan(5);
    expect(news).toBeLessThan(25);
  });
  it('别的保守治法各管几天：发球过热的冰镇拍套 2 天（demo 里保守固定 2 天）、理疗床冰敷 1 天（当场好、管得短）、小厨房的冰镇柠檬水 4 天（管得久）', () => {
    const days = (give: string, rooms: ('kitchen' | 'quiet')[] = []) => {
      const { g, s } = mk();
      for (const [i, k] of rooms.entries()) s().build.slots[i ? 'b' : 'a'] = { show: k, kind: k };
      const t = see(g, 'harold', 'overheat', give) as Treat;
      expect(t.right).toBe(true);
      const r = returns(g).find((x) => x.who === 'harold');
      return r?.why === 'relapse' ? r.day - 1 : null;
    };
    expect(days('icecover')).toBe(QUICK_DAYS);
    expect(days('icepack')).toBe(1);
    expect(days('lemonade', ['kitchen'])).toBe(LONG_DAYS);
    // 安静室：开会、鹰眼、小裁判的保守里最管用的（比耳塞、墨镜、饼干回来得晚）
    const quiet = (cs: string, shelf: string) => {
      const a = mk();
      a.s().build.slots.a = { show: 'quiet', kind: 'quiet' };
      see(a.g, 'harold', cs, 'quiet');
      const b = mk();
      // 货架上那样（主保守）在没手术室时会让他留话等房（wait-room）；这里只比管几天，今天的名额先占掉
      b.s().roomWaitDay = 1;
      see(b.g, 'harold', cs, shelf);
      return [returns(a.g)[0].day, returns(b.g)[0].day];
    };
    for (const [cs, shelf] of [
      ['meeting', 'plugs'],
      ['hawkeye', 'shades'],
      ['referee', 'cookie'],
    ]) {
      const [q, sh] = quiet(cs, shelf);
      expect(q, cs).toBeGreaterThan(sh);
    }
  });
  it('疗程：后院改动作要来 2–3 次；上完一次约下一次（why course），最后一次才算根治；中间给了别的 = 断了', () => {
    const { g, evs, s } = mk();
    const t = see(g, 'harold', 'hawkeye', 'lesson') as Treat;
    expect(t.right).toBe(true);
    expect(t.session).toEqual({ done: 1, of: 2 });
    expect(returns(g)).toMatchObject([{ who: 'harold', why: 'course', day: 2, case: 'hawkeye' }]);
    expect(s().courses.harold).toEqual({ case: 'hawkeye', done: 1, of: 2 });
    // 还没好：第二天不来道谢
    expect(s().outcomes.some((o) => o.who === 'harold')).toBe(false);
    until(g, 2);
    expect(visit(g)).toMatchObject({ who: 'harold', why: 'course', case: 'hawkeye' });
    const t2 = treat(g, 'lesson') as Treat;
    expect(t2.session).toEqual({ done: 2, of: 2 });
    expect(s().courses.harold).toBeUndefined();
    expect(s().outcomes.some((o) => o.who === 'harold' && o.right)).toBe(true);
    expect(evs.filter((e) => e.type === 'give' && e.data?.session).length).toBe(2);
    // 拍子认主（分手谈话）要 3 次；第 2 次给了拍套 = 疗程断了，拍套照保守算
    const b = mk();
    see(b.g, 'june', 'clingy', 'lesson');
    until(b.g, 2);
    expect(visit(b.g)?.why).toBe('course');
    treat(b.g, 'cover');
    expect(b.s().courses.june).toBeUndefined();
    expect(returns(b.g).find((x) => x.who === 'june')?.why).toBe('relapse');
  });
  it('后院一次只上一个人的课：上完他还在后院练 LESSON_HOLD 分钟，这段时间下一位上不了（need yard），时间到了能上', () => {
    const { g, evs } = mk();
    g.setClock(1, 10 * 60);
    see(g, 'harold', 'topspin', 'lesson');
    const r = see(g, 'june', 'overheat', 'lesson');
    expect(isNeed(r) && r.need).toBe('yard');
    expect(isNeed(r) && r.until).toBe(1440 + 10 * 60 + LESSON_HOLD);
    expect(evs.find((e) => e.type === 'need')?.data?.need).toBe('yard');
    expect(visit(g)?.who).toBe('june');
    g.setClock(1, 10 * 60 + LESSON_HOLD);
    const t = treat(g, 'lesson') as Treat;
    expect(t.right).toBe(true);
  });
  it('给错了：不算"又犯了"，两天后回来复诊（why comeback，排在一早）；复诊又错 = 再也不来', () => {
    const { g, evs, s } = mk();
    see(g, 'harold', 'referee', 'shades');
    expect(returns(g)).toMatchObject([{ who: 'harold', why: 'comeback', day: 3 }]);
    until(g, 3);
    const p = dayPlan(g);
    expect(p.arrivals[0]).toMatchObject({ who: 'harold', why: 'comeback', done: true });
    expect(evs.some((e) => e.type === 'comeback' && e.data?.who === 'harold')).toBe(true);
    expect(visit(g)?.repeat).toBe(true);
    treat(g, 'shades');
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
    // 第 4 轮：又犯 + 新毛病 + 复诊一天最多 2 位（clinic-r4.test.ts 测）；这里用不算在里面的疗程测"一天最多 DAY_MAX − 1 位回来的"
    const { g, s } = mk();
    g.setClock(1, 12 * 60);
    const day = g.s.clock.day;
    for (const who of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
      s().returns.push({
        who,
        why: 'course',
        day: day + 1,
        case: 'clingy',
        back: { case: 'clingy', cure: 'lesson', day },
      });
    sleep(g);
    expect(g.s.clock).toEqual({ day: day + 1, minute: WAKE });
    const p = dayPlan(g);
    expect(p.n).toBeLessThanOrEqual(6);
    expect(p.arrivals.filter((a) => a.why === 'course')).toHaveLength(5);
    expect(returns(g).filter((x) => x.day === day + 2)).toHaveLength(3);
  });
  it('存档往返：约好的回来的人、记得的人都在', () => {
    const { g } = mk();
    see(g, 'harold', 'clingy', 'cover');
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    expect(returns(g2)).toEqual(returns(g));
    expect(g2.st<ClinicState>('clinic').met).toEqual(g.st<ClinicState>('clinic').met);
  });
});
