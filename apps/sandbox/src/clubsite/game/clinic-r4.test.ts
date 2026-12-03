// 门诊第 4 轮的新规矩（docs/lab/2026-12-01-clinic-demo/judge-r2.md 的 SIM-3 那一路，sim.md"第 4 轮"）：
// 保守不能比根治赚（第二次又犯付一半、第三次去别家、回来的人一天最多 2 位、口碑）、又犯的带用坏的东西不带天数、
// 平板同一对只指一次路、小厨房 / 安静室也有人等。
import { describe, expect, it } from 'vitest';
import {
  addWord,
  available,
  baseAvail,
  buildRoom,
  CASE_BY_ID,
  CASES,
  CLINIC,
  type ClinicState,
  CURES,
  chequeOf,
  dayPlan,
  enter,
  FAVOR,
  FED_GONE,
  FED_UP,
  LATE_GONE,
  needsRoom,
  plannable,
  probe,
  RETURN_MAX,
  returns,
  sendHome,
  sleep,
  spawnVisit,
  type Treat,
  treat,
  visit,
  WISH_ROOMS,
  wishable,
  wordOf,
  wornOf,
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
  return { g, evs, s };
};
/** 只看手动叫进来的和约好回来的（新人不来） */
const quiet = (seed = 5) => {
  const m = mk(seed);
  m.s().next = 1e12;
  return m;
};
const see = (g: ReturnType<typeof mk>['g'], who: string, cs: string, give: string) => {
  g.setClock(g.s.clock.day, Math.max(g.s.clock.minute, 9 * 60 + 5));
  spawnVisit(g, { who, case: cs });
  return treat(g, give) as Treat;
};
/** 一天天过到 day 那天的 minute（每天过一遍白天：前一天给对的人第二天来道谢，之前他不算空着） */
const until = (g: ReturnType<typeof mk>['g'], day: number, minute = 17 * 60) => {
  while (g.s.clock.day < day) {
    if (g.s.clock.minute < 12 * 60) g.setClock(g.s.clock.day, 12 * 60);
    sleep(g);
  }
  g.setClock(day, minute);
};

describe('门诊 第 4 轮：保守不能比根治赚', () => {
  it('同一个毛病：第一次又犯照常（fed 1）；第二次又犯不耐烦（fed 2）、再给保守只付一半；第三次又犯去别家（gone），以后不再来', () => {
    expect([FED_UP, FED_GONE]).toEqual([2, 3]);
    const { g, evs, s } = quiet();
    const full = chequeOf('top', 0, CASE_BY_ID.topspin);
    expect(see(g, 'harold', 'topspin', 'top').cheque).toBe(full);
    // 第一次又犯（第 3 天）：照常付
    until(g, 3);
    expect(visit(g)).toMatchObject({ who: 'harold', why: 'relapse', fed: 1, worn: 'top-stuck' });
    expect(evs.find((e) => e.type === 'return' && e.data?.who === 'harold')?.data).toMatchObject({
      fed: 1,
      favor: FAVOR.relapse,
    });
    const t1 = treat(g, 'top') as Treat;
    expect(t1.cheque).toBe(full);
    expect(t1.half).toBeUndefined();
    // 第二次又犯（第 5 天）：不耐烦，保守的只付一半
    until(g, 5);
    expect(visit(g)).toMatchObject({ who: 'harold', why: 'relapse', fed: 2 });
    const r2 = evs.filter((e) => e.type === 'return' && e.data?.who === 'harold')[1];
    expect(r2?.data).toMatchObject({ fed: 2, favor: FAVOR.fedUp, worn: 'top-stuck' });
    const t2 = treat(g, 'top') as Treat;
    expect(t2.cheque).toBe(Math.round(full / 2));
    expect(t2.half).toBe(true);
    expect(evs.filter((e) => e.type === 'give').at(-1)?.data).toMatchObject({ fed: 2, half: true });
    // 第三次又犯（第 7 天早上）：他不来了
    until(g, 7, 9 * 60);
    expect(evs.find((e) => e.type === 'gone')?.data).toEqual({ who: 'harold', case: 'topspin', why: 'fed' });
    expect(s().gone).toContain('harold');
    expect(dayPlan(g).arrivals.some((a) => a.who === 'harold')).toBe(false);
    for (let d = 8; d <= 12; d++) {
      until(g, d, 9 * 60);
      expect(
        dayPlan(g).arrivals.some((a) => a.who === 'harold'),
        `day ${d}`,
      ).toBe(false);
    }
  });
  it('第二次又犯给他断根：照付全价，以后不再数（又犯的次数清掉）', () => {
    const { g, s } = quiet();
    see(g, 'harold', 'topspin', 'top');
    until(g, 3);
    treat(g, 'top');
    until(g, 5);
    expect(visit(g)?.fed).toBe(2);
    const t = treat(g, 'lesson') as Treat;
    expect(t.cheque).toBe(chequeOf('lesson', 0, CASE_BY_ID.topspin));
    expect(t.half).toBeUndefined();
    expect(s().fed.harold).toBeUndefined();
  });
  it('根治没做成回来的不算又犯：没有 fed，身上带的是那一样没做成的样子（松了的绷带 / 皱了的动作纸条）', () => {
    const { g } = quiet();
    see(g, 'harold', 'topspin', 'top');
    until(g, 3);
    const t = treat(g, 'lesson', { ok: false }) as Treat;
    expect(t.botched).toBe(true);
    expect(returns(g).find((x) => x.who === 'harold')).toMatchObject({ why: 'relapse', botch: true });
    until(g, 5);
    expect(visit(g)).toMatchObject({ who: 'harold', why: 'relapse', worn: 'lesson-note' });
    expect(visit(g)?.fed).toBeUndefined();
  });
  it(`又犯 + 新毛病 + 复诊一天最多 ${RETURN_MAX} 位，多的往后排；又犯的连着 ${LATE_GONE} 天约不上就去别家（gone why wait）`, () => {
    const { g, evs, s } = quiet();
    g.setClock(1, 12 * 60);
    for (const who of ['a', 'b', 'c', 'd', 'e'])
      s().returns.push({
        who,
        why: 'relapse',
        day: 2,
        case: 'clingy',
        back: { case: 'clingy', cure: 'cover', day: 1 },
      });
    // 复诊排在最前，也算在两位里
    s().returns.push({
      who: 'f',
      why: 'comeback',
      day: 2,
      case: 'honey',
      back: { case: 'honey', cure: 'icecover', day: 0 },
      out: { cheque: 0, seen: [] },
    });
    sleep(g);
    const p2 = dayPlan(g);
    const back2 = p2.arrivals.filter((a) => a.why !== 'first');
    expect(back2).toHaveLength(RETURN_MAX);
    expect(back2[0].who).toBe('f');
    const late = returns(g).filter((x) => x.day === 3);
    expect(late).toHaveLength(4);
    expect(late.every((x) => x.late === 1)).toBe(true);
    g.setClock(2, 17 * 60); // 两位进门（没人管，18:00 走了）
    sleep(g);
    const p3 = dayPlan(g)
      .arrivals.filter((a) => a.why === 'relapse')
      .map((a) => a.who);
    expect(p3).toHaveLength(RETURN_MAX);
    const gone = evs.filter((e) => e.type === 'gone').map((e) => e.data);
    expect(gone).toHaveLength(2);
    for (const x of gone) expect(x).toMatchObject({ case: 'clingy', why: 'wait' });
    expect([...p3, ...gone.map((x) => x?.who as string)].sort()).toEqual(late.map((x) => x.who).sort());
    // 口碑：今天、明天新来的各少（最多两位）
    expect(wordOf(s(), 3).net).toBe(-2);
    expect(wordOf(s(), 4).net).toBe(-2);
    expect(wordOf(s(), 5).net).toBe(0);
  });
  it('断了根的人带朋友来（口碑 +1，过一两天；arrive 带 via）；一天还是 4–6 位', () => {
    let friend = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { g } = mk(seed);
      g.st<ClinicState>('clinic').next = 1e12;
      see(g, 'harold', 'honey', 'grip');
      expect(wordOf(g.st<ClinicState>('clinic'), 2)).toEqual({ net: 1, from: ['harold'] });
      sleep(g);
      const p = dayPlan(g);
      expect(p.n).toBeGreaterThanOrEqual(4);
      expect(p.n).toBeLessThanOrEqual(6);
      if (p.arrivals.some((a) => a.via === 'harold')) friend++;
    }
    expect(friend).toBeGreaterThan(3);
  });
  it('口碑 ±2 封顶、只留最近几天', () => {
    const s = { word: [] as ClinicState['word'] };
    for (const who of ['a', 'b', 'c']) addWord(s, { day: 5, d: 1, who });
    expect(wordOf(s, 5).net).toBe(0); // 当天断根的明天才带朋友来
    expect(wordOf(s, 6).net).toBe(2);
    expect(wordOf(s, 7).net).toBe(2);
    expect(wordOf(s, 8).net).toBe(0);
    addWord(s, { day: 9, d: -1, who: 'x' });
    expect(s.word).toHaveLength(1);
  });
});

describe('门诊 第 4 轮：又犯的不带天数，带他身上用坏的东西（worn）', () => {
  it('每一样治法都有 worn；保守的那几样各不相同', () => {
    for (const c of CURES) expect(wornOf(c.id), c.id).toBeTruthy();
    const quick = CURES.filter((c) => c.kind === 'quick').map((c) => c.worn);
    expect(new Set(quick).size).toBe(quick.length);
    expect(wornOf('shades')).toBe('shades-cracked');
    expect(wornOf('banana')).toBe('banana-peel');
    expect(wornOf('icecover')).toBe('icecover-puddle');
  });
  it('又犯回来：return / arrive / Visit 带 worn（上回给的那样），事件里没有天数', () => {
    const { g, evs } = quiet();
    see(g, 'harold', 'hawkeye', 'shades');
    until(g, 3);
    for (const t of ['return', 'arrive']) {
      const e = evs.find((x) => x.type === t && x.data?.who === 'harold' && x.data?.why === 'relapse');
      expect(e?.data?.worn, t).toBe('shades-cracked');
      expect(e?.data, t).not.toHaveProperty('lasted');
    }
    expect(visit(g)?.worn).toBe('shades-cracked');
  });
});

describe('门诊 第 4 轮：平板只在该说的时候指路', () => {
  it('对话、看全身都输进去了才指推近 / 房间', () => {
    const { g } = quiet();
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'referee' });
    probe(g, 'talk');
    expect(enter(g)?.step).toBe('look');
    probe(g, 'look');
    expect(enter(g)?.step).toBe('zoom');
  });
  it('同一对陷阱：第一位指路；第二位（别人）碰上同一对只说"该你拿主意了"（vague）；同一位再输一次照旧指；别的一对不受影响', () => {
    const { g, evs, s } = quiet();
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'referee' });
    probe(g, 'talk');
    probe(g, 'look');
    expect(enter(g)?.step).toBe('zoom');
    expect(enter(g)?.step).toBe('zoom'); // 同一位再输一次
    treat(g, 'cookie');
    // 第二位：鹰眼焦虑，同一对（出界）
    spawnVisit(g, { who: 'june', case: 'hawkeye' });
    probe(g, 'talk');
    probe(g, 'look');
    const a = enter(g);
    expect(a).toMatchObject({ step: null, settled: false, vague: true });
    expect(evs.filter((e) => e.type === 'enter').at(-1)?.data).toMatchObject({ step: null, vague: true });
    // 自己去推近了：查够了照常说
    probe(g, 'zoom');
    expect(enter(g)).toMatchObject({ step: null, settled: true });
    expect(enter(g)?.vague).toBeUndefined();
    treat(g, 'shades');
    // 别的一对（冒烟）第一次：照旧指后院
    spawnVisit(g, { who: 'carmen', case: 'overheat' });
    probe(g, 'talk');
    probe(g, 'look');
    expect(enter(g)?.step).toBe('video');
    // 存档往返：指过的记着
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    expect(g2.st<ClinicState>('clinic').hinted).toEqual(s().hinted);
    expect(Object.keys(s().hinted).sort()).toEqual(['out', 'smoke']);
  });
  it('瘫那一对（看全身就分得开）不用指路，不记', () => {
    const { g, s } = quiet();
    spawnVisit(g, { who: 'harold', case: 'fuzz' });
    probe(g, 'talk');
    expect(enter(g)?.step).toBe('look');
    probe(g, 'look');
    expect(enter(g)?.settled).toBe(true);
    expect(s().hinted).toEqual({});
  });
});

describe('门诊 第 4 轮：小厨房、安静室也有人等', () => {
  it('wishable：小厨房 = 发球过热 / 电量不足，安静室 = 鹰眼焦虑（断根要手术的不算：他们等的是影像室）', () => {
    const ids = (room: 'kitchen' | 'quiet') =>
      CASES.filter((c) => wishable(c, room))
        .map((c) => c.id)
        .sort();
    expect(ids('kitchen')).toEqual(['battery', 'overheat']);
    expect(ids('quiet')).toEqual(['hawkeye']);
    expect(WISH_ROOMS.map((w) => w.room)).toEqual(['kitchen', 'quiet']);
  });
  it('20 个种子：第 1 天一位等小厨房（排第三，不是要去房间的那位，第二位照旧要去房间），第 2 天一位等安静室', () => {
    const av = baseAvail();
    const pool = plannable(CASES, av);
    for (let seed = 1; seed <= 20; seed++) {
      const { g } = mk(seed);
      const p1 = dayPlan(g);
      const w1 = p1.arrivals.filter((a) => a.wish);
      expect(
        w1.map((a) => a.wish),
        `seed ${seed}`,
      ).toEqual(['kitchen']);
      expect(p1.arrivals[2].wish, `seed ${seed}`).toBe('kitchen');
      expect(wishable(CASE_BY_ID[w1[0].case], 'kitchen')).toBe(true);
      expect(needsRoom(pool, CASE_BY_ID[p1.arrivals[1].case], av), `seed ${seed}`).toBe(true);
      until(g, 2, 8 * 60 + 30);
      const w2 = dayPlan(g).arrivals.filter((a) => a.wish);
      expect(
        w2.map((a) => [a.wish, a.case]),
        `seed ${seed}`,
      ).toEqual([['quiet', 'hawkeye']]);
      until(g, 3, 8 * 60 + 30);
      expect(dayPlan(g).arrivals.some((a) => a.wish)).toBe(false);
    }
  });
  it('给他货架上的那样（或者让他走）：他留话等小厨房（wait-room room kitchen）；小厨房开张 1–2 天后回来，能现做', () => {
    const { g, evs } = quiet();
    g.setClock(1, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'battery' });
    visit(g)!.wish = 'kitchen';
    const t = treat(g, 'banana') as Treat;
    expect(t).toMatchObject({ right: true, waitRoom: 'kitchen' });
    expect(evs.find((e) => e.type === 'wait-room')?.data).toEqual({
      who: 'harold',
      case: 'battery',
      room: 'kitchen',
      give: 'banana',
    });
    expect(returns(g).some((x) => x.who === 'harold')).toBe(false);
    g.s.cash = 5000;
    expect(buildRoom(g, 'a', 'kitchen').ok).toBe(true);
    sleep(g); // 第 2 天开张
    const r = returns(g).find((x) => x.who === 'harold');
    expect(r).toMatchObject({ why: 'room', room: 'kitchen', case: 'battery' });
    expect(r!.day - 2).toBeGreaterThanOrEqual(1);
    expect(r!.day - 2).toBeLessThanOrEqual(2);
    until(g, r!.day);
    expect(visit(g)).toMatchObject({ who: 'harold', why: 'room', room: 'kitchen' });
    expect(available(g).cures).toContain('homebanana');
  });
  it('让他走也留话（等安静室）；给的是断根的就不留话', () => {
    const { g, evs } = quiet();
    spawnVisit(g, { who: 'harold', case: 'hawkeye' });
    visit(g)!.wish = 'quiet';
    sendHome(g);
    expect(evs.find((e) => e.type === 'wait-room')?.data).toMatchObject({ who: 'harold', room: 'quiet' });
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'june', case: 'hawkeye' });
    visit(g)!.wish = 'quiet';
    expect((treat(g, 'lesson') as Treat).waitRoom).toBeUndefined();
  });
  it('小厨房已经在施工 / 开着：第 1 天不排等小厨房的', () => {
    const { g, s } = mk(3);
    s().build.slots.a = { show: 'building', kind: 'kitchen', opens: 2 };
    expect(dayPlan(g).arrivals.some((a) => a.wish === 'kitchen')).toBe(false);
  });
  it('跑 10 天、每位都给货架上的那样：第 1、2 天各有一位留话等小厨房 / 安静室；一天最多一位留话', () => {
    for (const seed of [3, 7, 11]) {
      const { g } = mk(seed);
      const got: [number, string][] = [];
      g.on('clinic/wait-room', (e) => got.push([g.s.clock.day, e.data?.room as string]));
      for (let day = 1; day <= 10; day++) {
        for (let m = 9 * 60; m < 18 * 60; m += 5) {
          g.setClock(day, m);
          const v = visit(g);
          if (v) treat(g, CASE_BY_ID[v.case].quick ?? CASE_BY_ID[v.case].root ?? '');
        }
        sleep(g);
      }
      expect(
        got.filter(([, r]) => r === 'kitchen').map(([d]) => d),
        `seed ${seed}`,
      ).toEqual([1]);
      expect(
        got.filter(([, r]) => r === 'quiet').map(([d]) => d),
        `seed ${seed}`,
      ).toEqual([2]);
      expect(new Set(got.map(([d]) => d)).size, `seed ${seed}`).toBe(got.length);
    }
  });
  it('存档往返：fed、hinted、wished、word 都在', () => {
    const { g, s } = quiet();
    see(g, 'harold', 'topspin', 'top');
    until(g, 3);
    expect(s().fed.harold).toEqual({ case: 'topspin', n: 1 });
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    const s2 = g2.st<ClinicState>('clinic');
    expect(s2.fed).toEqual(s().fed);
    expect(s2.wished).toEqual(s().wished);
    expect(s2.word).toEqual(s().word);
    expect(s2.hinted).toEqual(s().hinted);
  });
});
