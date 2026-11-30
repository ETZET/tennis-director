import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import { createGame, FEATURES, type GameEvent } from './index';
import {
  BOOST_FEE,
  BOTCH_COST,
  BOTCH_WAIT,
  breakThing,
  CANCEL_FEE,
  CASES,
  candidates,
  canHandoff,
  FAULTS,
  FAVOR,
  FEE,
  FIX_GAIN,
  FIXES_OF,
  fixFault,
  fixWait,
  HAND_COST,
  handoff,
  lbsMark,
  lessons,
  lookFault,
  notebook,
  PROBE_MIN,
  PROBES,
  type Probe,
  patientPool,
  prescribe,
  probe,
  probeKey,
  REMEDIES,
  S6,
  type S6State,
  spawnVisit,
  toCourt,
  visit,
  waiting,
} from './s6-clinic';

const mk = (seed = 5) => {
  const g = createGame(seed, FEATURES);
  const evs: GameEvent[] = [];
  g.on('*', (e) => {
    if (e.f === 's6') evs.push(e);
  });
  return { g, evs, s: () => g.st<S6State>('s6') };
};
const bySym = () => {
  const m = new Map<string, typeof CASES>();
  for (const c of CASES) m.set(c.symptom, [...(m.get(c.symptom) ?? []), c]);
  return m;
};

describe('S6 病例表', () => {
  it('每个症状至少三种原因、方子各不相同（症状和原因不是一一对应）', () => {
    for (const [, cs] of bySym()) {
      expect(cs.length).toBeGreaterThanOrEqual(3);
      expect(new Set(cs.map((c) => c.cure)).size).toBe(cs.length);
    }
    const elbow = CASES.filter((c) => c.symptom === 'elbow').map((c) => c.cure);
    expect(new Set(elbow)).toEqual(new Set(['lower', 'grip', 'lesson', 'physio']));
    for (const c of CASES) expect(REMEDIES).toContain(c.cure);
  });
  it('看拍子 + 看挥拍一定分得出来；问 + 看拍子（不用走）只在手肘疼、震手各剩一对陷阱，问出来的和看拍子分的不是同一刀', () => {
    for (const [sym, cs] of bySym()) {
      const full = cs.map((c) => `${probeKey(c, 'racket')}#${probeKey(c, 'swing')}`);
      expect(new Set(full).size, `${sym} racket+swing`).toBe(cs.length);
      const cheap = cs.map((c) => `${probeKey(c, 'ask')}#${probeKey(c, 'racket')}`);
      const trap = sym === 'elbow' || sym === 'buzz';
      expect(new Set(cheap).size, `${sym} ask+racket`).toBe(trap ? cs.length - 1 : cs.length);
    }
    const pair = (a: string, b: string) => {
      const ca = CASES.find((x) => x.id === a);
      const cb = CASES.find((x) => x.id === b);
      return (
        ca && cb && probeKey(ca, 'ask') === probeKey(cb, 'ask') && probeKey(ca, 'racket') === probeKey(cb, 'racket')
      );
    };
    expect(pair('elbow-tight', 'elbow-hurt')).toBe(true);
    expect(pair('buzz-damp', 'buzz-frame')).toBe(true);
  });
  it('只查一样永远分不全：每一样查法在每个症状里都至少有两个病例看着一样', () => {
    for (const [sym, cs] of bySym())
      for (const p of PROBES) {
        const keys = cs.map((c) => probeKey(c, p));
        expect(new Set(keys).size, `${sym} ${p}`).toBeLessThan(cs.length);
      }
  });
  it('看挥拍不通吃：光看挥拍能定方子的病例不到四分之一', () => {
    let alone = 0;
    for (const [, cs] of bySym()) for (const c of cs) if (cs.filter((x) => x.swing === c.swing).length === 1) alone++;
    expect(alone).toBeLessThan(CASES.length / 4);
  });
  it('陷阱：真伤了的拍子和线太紧的一样；对的是不收钱的理疗，错的上课收 60', () => {
    const k = (id: string) => {
      const c = CASES.find((x) => x.id === id);
      return c ? probeKey(c, 'racket') : '';
    };
    expect(k('elbow-hurt')).toBe(k('elbow-tight'));
    expect(FEE.physio).toBe(0);
    expect(FEE.lesson).toBe(60);
  });
  it('candidates：真伤了的陷阱，问和看拍子都分不开，看了挥拍才剩一个', () => {
    const { g } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-hurt' });
    const v = () => visit(g) as NonNullable<ReturnType<typeof visit>>;
    expect(candidates(v()).length).toBe(4);
    probe(g, 'racket');
    expect(
      candidates(v())
        .map((c) => c.id)
        .sort(),
    ).toEqual(['elbow-hurt', 'elbow-tight']);
    probe(g, 'ask');
    expect(candidates(v()).length).toBe(2);
    probe(g, 'swing');
    expect(candidates(v()).map((c) => c.id)).toEqual(['elbow-hurt']);
    expect(lbsMark(v().facts.lbs)).toBe('high');
  });
});

describe('S6 穿线台', () => {
  it('到点来一位会员：是演员表里打网球的会员；查的三样各揭示一条线索', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 10 * 60);
    const v = visit(g);
    expect(v).not.toBeNull();
    if (!v) return;
    expect(patientPool()).toContain(v.who);
    expect(CAST.get(v.who)?.role).toBe('member');
    expect(evs.some((e) => e.type === 'arrive')).toBe(true);
    const c = CASES.find((x) => x.id === v.case);
    expect(probe(g, 'ask')).toEqual({ probe: 'ask', ask: c?.ask, symptom: c?.symptom });
    expect(probe(g, 'racket')?.probe).toBe('racket');
    toCourt(g);
    expect(visit(g)?.where).toBe('court');
    expect(probe(g, 'swing')).toEqual({ probe: 'swing', swing: c?.swing });
    probe(g, 'ask');
    expect(s().visit?.seen).toEqual(['ask', 'racket', 'swing']);
    expect(s().looks).toBe(1);
  });

  it('走开去看挥拍：窗口很快又来一位，在那儿等；等不及就走（好感 −0.3）；看完这位他接上来', () => {
    const { g, evs } = mk();
    g.setClock(1, 9 * 60 + 50);
    expect(visit(g)).not.toBeNull();
    probe(g, 'ask');
    toCourt(g);
    g.setClock(1, 10 * 60 + 40);
    const w = waiting(g);
    expect(w).not.toBeNull();
    expect(evs.some((e) => e.type === 'queue')).toBe(true);
    // 看完这位：等着的接上来
    prescribe(g, 'lesson');
    expect(visit(g)?.who).toBe(w?.who);
    expect(waiting(g)).toBeNull();
    // 再来一次：这回走开太久，等着的走了
    const { g: g2, evs: e2 } = mk();
    g2.setClock(1, 9 * 60 + 50);
    probe(g2, 'ask');
    toCourt(g2);
    g2.setClock(1, 10 * 60 + 40);
    expect(waiting(g2)).not.toBeNull();
    g2.setClock(1, 12 * 60);
    expect(waiting(g2)).toBeNull();
    expect(e2.find((e) => e.type === 'left')?.data).toMatchObject({ queued: true, favor: FAVOR.left });
  });

  it('开对：当下收钱 + 小好感；第二天见分晓（好感 +1、又订一场 +15、日志、今天的点赞）；熟练涨', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-tight' });
    probe(g, 'ask');
    const cash0 = g.s.cash;
    const r = prescribe(g, 'lower');
    expect(r).toMatchObject({ right: true, fee: FEE.lower, favor: FAVOR.now });
    expect(g.s.cash).toBe(cash0 + FEE.lower);
    expect(evs.find((e) => e.type === 'advice')?.data).toMatchObject({
      who: 'harold',
      case: 'elbow-tight',
      right: true,
    });
    expect(visit(g)).toBeNull();
    expect(evs.some((e) => e.type === 'better')).toBe(false);
    g.setClock(2, 12 * 60);
    expect(evs.find((e) => e.type === 'better')?.data).toMatchObject({ who: 'harold', favor: FAVOR.better });
    expect(s().right).toBe(1);
    expect(s().betterToday).toContain('harold');
    // 学到一条经验，记在本子上；同一条不重复记
    expect(evs.find((e) => e.type === 'lesson')?.data).toMatchObject({ case: 'elbow-tight', from: 'teodora' });
    expect(lessons(g).map((c) => c.id)).toEqual(['elbow-tight']);
    expect(g.s.today.some((l) => l.key === 'better' && l.amount === BOOST_FEE)).toBe(true);
    expect(g.query<(w: string) => boolean>('s6.boost')('harold')).toBe(true);
    expect(g.s.log.some((l) => l.key === 'better' && l.who === 'harold')).toBe(true);
    let extra = 0;
    for (let d = 3; d <= 6; d++) {
      g.setClock(d, 23 * 60);
      extra += g.s.lastClose?.lines.filter((l) => l.key === 'boost').length ?? 0;
    }
    expect(extra).toBeGreaterThan(0);
  });

  it('开错：两天后他回来更疼（退钱、好感 −2、关系网传开、声望 −1）；复诊带着上回的方子和病历；复诊不收钱', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-grip' });
    probe(g, 'ask');
    probe(g, 'racket');
    prescribe(g, 'lower');
    const rep0 = g.s.rep;
    g.setClock(2, 12 * 60);
    expect(evs.some((e) => e.type === 'comeback')).toBe(false);
    g.setClock(3, 16 * 60);
    const cb = evs.find((e) => e.type === 'comeback');
    expect(cb?.data).toMatchObject({ who: 'harold', favor: FAVOR.comeback });
    const gossip = cb?.data?.gossip as string[];
    expect(gossip.length).toBeGreaterThan(0);
    for (const id of gossip) expect(CAST.get(id)).toBeDefined();
    expect(g.s.today.some((l) => l.key === 'refund' && l.amount === -FEE.lower)).toBe(true);
    expect(g.s.today.some((l) => l.key === 'cancel' && l.amount === -CANCEL_FEE)).toBe(true);
    expect(g.s.rep).toBe(rep0 - 1);
    expect(g.s.log.some((l) => l.key === 'comeback' && l.text.includes('握把小了一号'))).toBe(true);
    const v = visit(g);
    expect(v).toMatchObject({
      who: 'harold',
      case: 'elbow-grip',
      repeat: true,
      prev: 'lower',
      prevSeen: ['ask', 'racket'],
    });
    const c2 = g.s.cash;
    expect(prescribe(g, 'grip')).toMatchObject({ right: true, fee: 0 });
    expect(g.s.cash).toBe(c2);
    g.setClock(4, 12 * 60);
    expect(evs.filter((e) => e.type === 'better').at(-1)?.data).toMatchObject({ favor: FAVOR.betterRepeat });
    expect(s().wrong).toBe(1);
  });

  it('复诊又开错：他不再来（放弃），不再排复诊', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'june', case: 'long-soft' });
    prescribe(g, 'raise');
    g.setClock(3, 16 * 60);
    expect(visit(g)?.repeat).toBe(true);
    prescribe(g, 'lesson');
    g.setClock(5, 16 * 60);
    expect(evs.filter((e) => e.type === 'comeback').at(-1)?.data).toMatchObject({ who: 'june', giveUp: true });
    expect(s().outcomes.filter((o) => o.who === 'june').length).toBe(0);
  });

  it('交给教练长：−20（占他一节课）、不涨熟练、不扣好感；第二天他说出原因；每天一个', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'buzz-frame' });
    const cash0 = g.s.cash;
    expect(canHandoff(g)).toBe(true);
    expect(handoff(g)).toBe(true);
    expect(g.s.cash).toBe(cash0 - HAND_COST);
    expect(evs.some((e) => e.type === 'handoff')).toBe(true);
    expect(evs.some((e) => e.type === 'advice')).toBe(false);
    spawnVisit(g, { who: 'june', case: 'buzz-frame' });
    expect(canHandoff(g)).toBe(false);
    expect(handoff(g)).toBe(false);
    g.setClock(2, 12 * 60);
    expect(evs.find((e) => e.type === 'dale')?.data).toMatchObject({ who: 'harold', case: 'buzz-frame' });
    expect(g.s.log.some((l) => l.key === 'dale' && l.text.includes('拍框'))).toBe(true);
    expect(evs.find((e) => e.type === 'lesson')?.data).toMatchObject({ case: 'buzz-frame', from: 'dale' });
    expect(s().right).toBe(0);
  });

  it('等到 18 点没人管：他走了（小小的好感 −）', () => {
    const { g, evs } = mk();
    g.setClock(1, 10 * 60);
    expect(visit(g)).not.toBeNull();
    g.setClock(1, 18 * 60 + 1);
    expect(visit(g)).toBeNull();
    expect(evs.find((e) => e.type === 'left')?.data).toMatchObject({ favor: FAVOR.left });
  });

  it('一天最多两位新病人', () => {
    const { g, s } = mk(11);
    let arrivals = 0;
    g.on('s6/arrive', () => arrivals++);
    for (let m = 9 * 60; m <= 17 * 60; m += 10) {
      g.setClock(1, m);
      if (visit(g)) handoff(g) || prescribe(g, 'damp');
    }
    expect(arrivals).toBeLessThanOrEqual(2);
    expect(s().newToday).toBeLessThanOrEqual(2);
  });

  it('熟练：开对三个升一档（s6/tier）', () => {
    const { g, s, evs } = mk();
    const ids = ['harold', 'june', 'al'];
    for (let i = 0; i < 3; i++) {
      g.setClock(1 + i, 9 * 60);
      if (visit(g)) handoff(g);
      spawnVisit(g, { who: ids[i], case: 'buzz-damp' });
      prescribe(g, 'damp');
    }
    g.setClock(5, 12 * 60);
    expect(s().tier).toBe(1);
    expect(evs.some((e) => e.type === 'tier' && e.data?.tier === 1)).toBe(true);
  });

  it('存档往返（状态是普通对象），读档后查询还在', () => {
    const { g } = mk();
    g.setClock(1, 10 * 60);
    probe(g, 'ask');
    const g2 = createGame(5, FEATURES, JSON.parse(g.save()));
    expect(visit(g2)).toEqual(visit(g));
    expect(g2.query<() => unknown>('s6.visit', () => 'none')()).toEqual(visit(g));
  });
});

describe('S6 打法对照：不查直接开 / 只看拍子 / 看拍子再看挥拍，各看 20 个病人', () => {
  /**
   * 一个机器人按分钟过日子（只开 S6）：病人照常按点来，他说完话（问）拍子放在架上、人回场上热身。
   * 打法 = 说完话以后再查哪几样：[] 直接开 / ['racket'] 看一眼拍子 / ['racket', 'swing'] 再走一趟去场边看挥拍。
   * 开方时在剩下还说得通的原因里随手挑一个（一个没学过经验的新手）。复诊也照同一个打法。
   * 时间（游戏分钟，演出里大概的数）：说话 2、看拍子 3、会所到场边单程 WALK、看挥拍 3。
   */
  const WALK = 25;
  const run = (extra: (Probe | 'smart')[], seed = 3) => {
    const g = createGame(seed, [S6]);
    const s = g.st<S6State>('s6');
    s.nextFault = { day: 999, minute: 0 };
    let favor = 0;
    let lost = 0;
    let came = 0;
    let busyMin = 0;
    g.on('*', (e) => {
      if (e.f !== 's6') return;
      if (e.type === 'arrive' && !e.data?.repeat && !e.data?.queued) came++;
      if (e.type === 'queue') came++;
      if (e.type === 'advice' || e.type === 'better') favor += e.data?.favor as number;
      if (e.type === 'left') {
        favor += e.data?.favor as number;
        lost++;
      }
      if (e.type === 'comeback')
        favor += (e.data?.favor as number) + ((e.data?.gossip as string[] | undefined)?.length ?? 0) * FAVOR.gossip;
    });
    let at = 'room' as 'room' | 'court';
    let job = null as { until: number; then: () => void } | null;
    const pick = g.rng('bot');
    const cash0 = g.s.cash;
    let now = 0;
    const wait = (min: number, then: () => void) => {
      busyMin += min;
      job = { until: now + min, then };
    };
    const treat = (n: number) => {
      const same = () => visit(g)?.n === n;
      const rx = () => {
        const v = visit(g);
        if (!v || v.n !== n) return;
        const left = candidates(v);
        prescribe(g, left[Math.floor(pick() * left.length) % left.length].cure);
      };
      probe(g, 'ask');
      wait(PROBE_MIN.ask, () => {
        if (!same()) return;
        toCourt(g);
        const afterRacket = () => {
          const v = visit(g);
          const sure = extra.includes('smart') && v && candidates(v).length === 1;
          if (!extra.includes('swing') || sure) return rx();
          at = 'court';
          wait(WALK + PROBE_MIN.swing, () => {
            if (!same()) return;
            probe(g, 'swing');
            rx();
          });
        };
        if (extra.includes('racket'))
          wait(PROBE_MIN.racket, () => {
            if (!same()) return;
            probe(g, 'racket');
            afterRacket();
          });
        else afterRacket();
      });
    };
    for (let day = 1; day <= 40; day++) {
      for (let m = 6 * 60; m < 23 * 60; m++) {
        now = day * 1440 + m;
        g.setClock(day, m);
        if (came >= 20) s.newToday = 99;
        if (job && now >= job.until) {
          const j: { then: () => void } = job;
          job = null;
          j.then();
        }
        if (job) continue;
        const v = visit(g);
        if (!v || v.seen.includes('ask')) continue;
        if (at === 'court') {
          at = 'room';
          wait(WALK, () => {});
          continue;
        }
        treat(v.n);
      }
      if (came >= 20 && !s.visit && !s.waiting && !s.outcomes.length) break;
    }
    return {
      came,
      lost,
      right: s.right,
      wrong: s.wrong,
      cash: g.s.cash - cash0,
      favor: Math.round(favor * 10) / 10,
      busy: busyMin,
    };
  };
  const avg = (extra: (Probe | 'smart')[]) => {
    const rs = [3, 7, 11, 19, 23].map((seed) => run(extra, seed));
    const k = (f: (r: (typeof rs)[number]) => number) =>
      Math.round((rs.reduce((a, r) => a + f(r), 0) / rs.length) * 10) / 10;
    return {
      came: k((r) => r.came),
      lost: k((r) => r.lost),
      right: k((r) => r.right),
      wrong: k((r) => r.wrong),
      cash: k((r) => r.cash),
      favor: k((r) => r.favor),
      busy: k((r) => r.busy),
    };
  };
  it('查得越多开得越准、钱和好感越高；走一趟看挥拍的代价是总监的时间和窗口等不及走掉的人', () => {
    const guess = avg([]);
    const one = avg(['racket']);
    const two = avg(['racket', 'swing']);
    // 看情况：看完拍子还拿不准（陷阱）才走一趟——这是玩家攒了经验以后会摸出来的打法
    const smart = avg(['racket', 'swing', 'smart']);
    // 表（写进 clinic.md）
    console.log(JSON.stringify({ guess, one, two, smart }));
    for (const r of [guess, one, two]) expect(r.came).toBe(20);
    // 开错：直接开 > 只看拍子 > 两样都查（= 0：看拍子 + 看挥拍一定分得出来）
    expect(guess.wrong).toBeGreaterThan(one.wrong + 2);
    expect(one.wrong).toBeGreaterThan(two.wrong);
    expect(two.wrong).toBe(0);
    // 收益分得出高低
    expect(one.cash).toBeGreaterThan(guess.cash);
    expect(two.favor).toBeGreaterThan(one.favor);
    expect(one.favor).toBeGreaterThan(guess.favor);
    // 代价：两样都查，总监花的时间是只看拍子的三倍以上，还有窗口等不及走掉的人；不走的几乎没人走
    expect(two.busy).toBeGreaterThan(one.busy * 3);
    expect(two.lost).toBeGreaterThan(one.lost + 1);
    // "走不走"是真的两难（第二节第 3 条：收益比在 0.7–1.4）：只看拍子钱多，两样都查好感高
    expect(two.cash / one.cash).toBeGreaterThan(0.7);
    expect(two.cash / one.cash).toBeLessThan(1.4);
    expect(one.cash).toBeGreaterThan(two.cash);
    // 看情况走（攒了经验的玩家）：钱和好感都最好——这条规律要玩家自己摸出来
    expect(smart.cash).toBeGreaterThan(one.cash);
    expect(smart.favor).toBeGreaterThan(two.favor);
  });
});

describe('S6 设施故障', () => {
  it('每样东西三种毛病、三个修法一一对应；看一眼时两种毛病看着一样', () => {
    for (const thing of ['machine', 'board', 'mist'] as const) {
      const fs = FAULTS.filter((f) => f.thing === thing);
      expect(fs.length).toBe(3);
      expect(new Set(fs.map((f) => f.fix))).toEqual(new Set(FIXES_OF[thing]));
      expect(new Set(fs.map((f) => f.sign)).size).toBe(2);
    }
  });
  it('第 1 天中午坏一样；看一眼只知道大概，细看才知道毛病；修对 +20、声望 +1', () => {
    const { g, evs } = mk();
    g.setClock(1, 12 * 60 + 30);
    const f = g.st<S6State>('s6').fault;
    expect(f).not.toBeNull();
    if (!f) return;
    expect(lookFault(g)?.cause).toBeNull();
    expect(lookFault(g, true)?.cause).toBe(f.cause);
    expect(evs.filter((e) => e.type === 'fault-look').length).toBe(2);
    const right = FAULTS.find((d) => d.thing === f.thing && d.cause === f.cause)?.fix;
    const cash0 = g.s.cash;
    const rep0 = g.s.rep;
    expect(right ? fixFault(g, right) : null).toMatchObject({ right: true, cash: FIX_GAIN });
    expect(g.s.cash).toBe(cash0 + FIX_GAIN);
    expect(g.s.rep).toBe(rep0 + 1);
    expect(g.st<S6State>('s6').fault).toBeNull();
  });
  it('修错了更坏：−40、还坏着、要等一阵才能再修；收盘还没修 = 那节课没开，不扣钱（准则 5）', () => {
    const { g } = mk();
    g.setClock(1, 8 * 60);
    breakThing(g, 'machine', 'jam');
    const cash0 = g.s.cash;
    expect(fixFault(g, 'swap')).toMatchObject({ right: false, cash: -BOTCH_COST, botched: 1 });
    expect(g.s.cash).toBe(cash0 - BOTCH_COST);
    expect(fixWait(g)).toBe(BOTCH_WAIT);
    expect(fixFault(g, 'clear')).toBeNull();
    // 修错了小黑板上什么也不记；修对了才记一条（看到的现象 → 修法）
    expect(notebook(g).length).toBe(0);
    g.setClock(1, 8 * 60 + BOTCH_WAIT + 1);
    expect(fixWait(g)).toBe(0);
    expect(fixFault(g, 'clear')).toMatchObject({ right: true });
    expect(notebook(g)).toEqual([{ kind: 'fault', fault: FAULTS[0] }]);
    breakThing(g, 'board');
    const beforeClose = g.s.cash;
    g.setClock(1, 22 * 60 + 1);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'down')).toBe(false);
    expect(g.s.lastClose?.lines.some((l) => l.amount < 0 && l.key.startsWith('down'))).toBe(false);
    expect(g.s.cash).toBeGreaterThanOrEqual(beforeClose);
  });
});
