// 门诊的一天：4–6 位、简单的复杂的都有、按份量排时刻、到点进门、回家睡觉跳到第二天早上。
import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import {
  buildFloor2,
  buildRoom,
  CASE_BY_ID,
  CLINIC,
  type ClinicState,
  DAY_MAX,
  DAY_MIN,
  DRAW_BONUS,
  dayOver,
  dayPlan,
  drawWeight,
  FIRST_AT,
  LAST_AT,
  LAST_IN,
  patientPool,
  type RoomKind,
  rightCures,
  sleep,
  spawnVisit,
  treat,
  visit,
  WAKE,
  waiting,
  wordOf,
} from './clinic';
import { CLOSE_MIN, createGame, type GameEvent, VISTA_FEATURES } from './index';

const mk = (seed = 5, features = [CLINIC]) => {
  const g = createGame(seed, features);
  const evs: GameEvent[] = [];
  g.on('*', (e) => {
    if (e.f === 'clinic' || e.f === 'core') evs.push(e);
  });
  const s = () => g.st<ClinicState>('clinic');
  s().urgentAt = 0;
  return { g, evs, s };
};

/** 过完一天：每一分钟有人就当场给对（不查、不走路），晚上回家睡觉 */
const liveDay = (g: ReturnType<typeof mk>['g'], day: number) => {
  for (let m = WAKE; m < CLOSE_MIN; m += 5) {
    g.setClock(day, m);
    const v = visit(g);
    if (v) treat(g, rightCures(CASE_BY_ID[v.case])[0]);
  }
  sleep(g);
};

describe('门诊 一天', () => {
  it('一天 ≈ 15 现实分钟（1 秒 = 1 游戏分钟）：8:00 起床 → 22:00 收盘；病人 9:15–16:40 之间来', () => {
    expect((CLOSE_MIN - WAKE) / 60).toBeGreaterThanOrEqual(13);
    expect((CLOSE_MIN - WAKE) / 60).toBeLessThanOrEqual(16);
    expect(FIRST_AT).toBeGreaterThan(9 * 60);
    expect(LAST_AT + 10).toBeLessThan(LAST_IN);
  });
  it('每天 4–6 位，简单的、复杂的都有；复杂的多一位，总数少一位（一位顶两位）；来的时刻按顺序摊开', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { g, s } = mk(seed);
      for (let day = 1; day <= 8; day++) {
        if (day > 1) g.setClock(day, WAKE);
        const p = dayPlan(g);
        expect(p.day).toBe(day);
        expect(p.n, `seed ${seed} day ${day}`).toBeGreaterThanOrEqual(DAY_MIN);
        expect(p.n).toBeLessThanOrEqual(DAY_MAX);
        expect(p.simple).toBeGreaterThanOrEqual(1);
        // 第 1 天全是简单的（6 位）；复杂的从第 2 天起来（开局只能保守治）
        if (day === 1) expect(p.complex).toBe(0);
        else expect(p.complex).toBeGreaterThanOrEqual(1);
        // 没有回来的人、口碑也没动人数的日子：份量正好用完（k 位复杂 → 7 − k 位；第 1 天 6 位）
        if (day > 1 && !p.arrivals.some((a) => a.why !== 'first') && wordOf(s(), day).net === 0)
          expect(p.simple + 2 * p.complex).toBe(7);
        const ms = p.arrivals.map((a) => a.minute);
        expect([...ms].sort((a, b) => a - b)).toEqual(ms);
        expect(ms[0]).toBeGreaterThanOrEqual(FIRST_AT);
        expect(ms.at(-1)).toBeLessThan(LAST_IN);
        // 复杂的那位后面空得多（下一位来得晚）
        const gaps = p.arrivals.slice(0, -1).map((a, i) => ({ c: a.complex, gap: ms[i + 1] - ms[i] }));
        const avg = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / Math.max(1, xs.length);
        const gc = gaps.filter((x) => x.c).map((x) => x.gap);
        const gs = gaps.filter((x) => !x.c).map((x) => x.gap);
        if (gc.length && gs.length) expect(avg(gc)).toBeGreaterThan(avg(gs));
        liveDay(g, day);
        expect(s().plan?.day).toBe(day + 1);
      }
    }
  });
  it('排好的人到点真的进门：一天看完，进门的 = 排的', () => {
    const { g, s } = mk(9);
    const n = dayPlan(g).n;
    liveDay(g, 1);
    const st = s().stats;
    expect(st.first + st.new + st.relapse + st.comeback + st.course).toBe(n);
  });
  it('回来的人也算在一天 4–6 位里（连着过 12 天，每天都给对，回来的人越来越多）', () => {
    const { g, s } = mk(11);
    let back = 0;
    for (let day = 1; day <= 12; day++) {
      if (day > 1) expect(g.s.clock).toEqual({ day, minute: WAKE });
      const p = dayPlan(g);
      expect(p.n).toBeGreaterThanOrEqual(DAY_MIN);
      expect(p.n).toBeLessThanOrEqual(DAY_MAX);
      back += p.arrivals.filter((a) => a.why !== 'first').length;
      liveDay(g, day);
    }
    expect(back).toBeGreaterThan(5);
    expect(s().stats.relapse + s().stats.new + s().stats.course).toBe(back);
  });
  it('病人够用：演员表里能当病人的大人（不是员工）有几十位；10 天里新来的大多是生面孔', () => {
    const pool = patientPool();
    expect(pool.length).toBeGreaterThanOrEqual(60);
    for (const id of pool) {
      const p = CAST.get(id);
      expect(p?.look.body).toBe('adult');
      expect(['staff', 'vendor', 'coach']).not.toContain(p?.role);
    }
    const { g, s } = mk(3);
    for (let day = 1; day <= 10; day++) liveDay(g, day);
    // 第一次来的比"人不够、熟面孔提前来"的多得多
    expect(s().stats.first).toBeGreaterThan(18);
  });
  it('建了什么房，来什么人：盖了手术室，"卡了东西"的（开会、小裁判、肘里的球）来得更常；有了安静室，脑子吵的更常；有了小厨房，电量 / 过热更常', () => {
    const open = (rooms: RoomKind[]) => (id: string) => drawWeight(CASE_BY_ID[id], rooms);
    expect(open([])('meeting')).toBe(1);
    expect(open(['surgery'])('elbowball')).toBe(1 + DRAW_BONUS);
    expect(open(['surgery', 'quiet'])('meeting')).toBe(1 + 2 * DRAW_BONUS);
    expect(open(['quiet'])('hawkeye')).toBe(1 + DRAW_BONUS);
    expect(open(['kitchen'])('battery')).toBe(1 + DRAW_BONUS);
    expect(open(['kitchen'])('overheat')).toBe(1 + DRAW_BONUS);
    expect(open(['surgery'])('honey')).toBe(1);
    // 真的排人时看得出来：同样的种子，开着手术室的门诊里"卡了东西"的多
    const stuck = (rooms: RoomKind[]) => {
      let n = 0;
      let all = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const { g, s } = mk(seed);
        g.s.cash = 1e5;
        if (rooms.includes('surgery')) {
          buildFloor2(g);
          g.setClock(1, 20 * 60);
          sleep(g);
          buildRoom(g, 'c', 'surgery');
        }
        g.setClock(g.s.clock.day, 20 * 60);
        sleep(g);
        for (let d = 0; d < 6; d++) {
          s().plan = null;
          const p = dayPlan(g);
          for (const a of p.arrivals.filter((x) => x.why === 'first')) {
            all++;
            if (['meeting', 'referee', 'elbowball'].includes(a.case)) n++;
          }
          g.setClock(g.s.clock.day, 20 * 60);
          sleep(g);
        }
      }
      return n / all;
    };
    expect(stuck(['surgery'])).toBeGreaterThan(stuck([]) + 0.08);
  });
  it('调试 / 场景脚本：next 设得很大 = 新人不来', () => {
    const { g, s } = mk(5);
    s().next = 1e12;
    g.setClock(1, LAST_IN);
    expect(visit(g)).toBeNull();
    expect(s().stats.first).toBe(0);
  });
});

describe('门诊 回家睡觉', () => {
  it('从正门出去 = 跳到第二天 8:00：先收盘（还在等的人走了、今天的账结一次），再天亮（排第二天的人）', () => {
    const { g, s, evs } = mk(5);
    s().next = 1e12;
    g.setClock(1, 15 * 60);
    spawnVisit(g, { who: 'harold', case: 'honey' });
    spawnVisit(g, { who: 'june', case: 'battery' });
    expect(waiting(g)).toHaveLength(1);
    expect(dayOver(g)).toBe(false);
    const t = sleep(g);
    expect(t).toEqual({ day: 2, minute: WAKE });
    expect(g.s.clock).toEqual({ day: 2, minute: WAKE });
    expect(visit(g)).toBeNull();
    expect(waiting(g)).toHaveLength(0);
    expect(evs.filter((e) => e.type === 'left')).toHaveLength(2);
    const types = evs.map((e) => e.type);
    expect(types.indexOf('sleep')).toBeLessThan(types.indexOf('day-end'));
    expect(types.indexOf('day-end')).toBeLessThan(types.indexOf('dawn'));
    expect(types.at(-1)).toBe('wake');
    expect(g.s.lastClose?.day).toBe(1);
    expect(s().plan?.day).toBe(2);
  });
  it('过了半夜还没睡：睡到当天 8:00（不跳过一整天）', () => {
    const { g } = mk(5);
    g.setClock(2, 2 * 60);
    expect(sleep(g)).toEqual({ day: 2, minute: WAKE });
  });
  it('17:00 以后没人在看、没人在等 = 今天忙完了；18:00 以后一定忙完了', () => {
    const { g, s } = mk(5);
    s().next = 1e12;
    g.setClock(1, LAST_IN + 5);
    expect(dayOver(g)).toBe(true);
    spawnVisit(g, { who: 'harold', case: 'honey' });
    expect(dayOver(g)).toBe(false);
    g.setClock(1, 18 * 60);
    expect(dayOver(g)).toBe(true);
  });
  it('整个游戏（十个玩法一起）也睡得着', () => {
    const { g } = mk(5, VISTA_FEATURES as (typeof CLINIC)[]);
    g.setClock(1, 12 * 60);
    expect(sleep(g)).toEqual({ day: 2, minute: WAKE });
    expect(dayPlan(g).day).toBe(2);
  });
});
