import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import { createGame, FEATURES, type GameEvent } from './index';
import {
  BOTCH_COST,
  breakThing,
  CASES,
  type Clue,
  canHandoff,
  FAULTS,
  FAVOR,
  FEE,
  FIX_GAIN,
  FIXES_OF,
  fixFault,
  handoff,
  lbsMark,
  lookFault,
  patientPool,
  prescribe,
  probe,
  provideS6,
  REMEDIES,
  type S6State,
  spawnVisit,
  toCourt,
  visit,
} from './s6-clinic';

const mk = (seed = 5) => {
  const g = createGame(seed, FEATURES);
  const evs: GameEvent[] = [];
  g.on('*', (e) => {
    if (e.f === 's6') evs.push(e);
  });
  return { g, evs, s: () => g.st<S6State>('s6') };
};
/** 拍子看到的样子 → 一串可比的键（磅数按偏紧/偏松/正常） */
const racketKey = (c: Clue) =>
  c.probe === 'racket'
    ? [lbsMark(c.facts.lbs), c.facts.str, c.facts.wear, c.facts.grip, c.facts.damp, c.facts.frame].join('|')
    : '';

describe('S6 病例表', () => {
  it('每个症状至少两种原因、方子各不相同（症状和原因不是一一对应）', () => {
    const by = new Map<string, Set<string>>();
    for (const c of CASES) {
      if (!by.has(c.symptom)) by.set(c.symptom, new Set());
      by.get(c.symptom)?.add(c.cure);
    }
    for (const [, cures] of by) expect(cures.size).toBeGreaterThanOrEqual(2);
    const elbow = CASES.filter((c) => c.symptom === 'elbow').map((c) => c.cure);
    expect(new Set(elbow)).toEqual(new Set(['lower', 'grip', 'lesson', 'physio']));
    for (const c of CASES) expect(REMEDIES).toContain(c.cure);
  });
  it('问 + 看挥拍一定分得出来（同一个症状里两条线索的组合不重）', () => {
    const seen = new Set<string>();
    for (const c of CASES) {
      const k = `${c.symptom}|${c.ask}|${c.swing}`;
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
    }
  });
  it('只看拍子常常够了，但有的病例故意看起来像别的（真伤了的拍子和线太紧的一样）', () => {
    const keyOf = (id: string) => {
      const c = CASES.find((x) => x.id === id);
      return c
        ? [lbsMark(c.racket.lbs), c.racket.str, c.racket.wear, c.racket.grip, c.racket.damp, c.racket.frame].join('|')
        : '';
    };
    expect(keyOf('elbow-hurt')).toBe(keyOf('elbow-tight'));
    // 别的病例没有干扰项时，拍子各不相同
    const base = new Map<string, string>();
    for (const c of CASES) {
      if (c.id === 'elbow-hurt') continue;
      const k = `${c.symptom}|${keyOf(c.id)}`;
      expect(base.has(k), k).toBe(false);
      base.set(k, c.id);
    }
    // 只问一句分不出来的：同一个症状里问出来一样的至少有一对
    const asks = CASES.map((c) => `${c.symptom}|${c.ask}`);
    expect(new Set(asks).size).toBeLessThan(asks.length);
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
    const a = probe(g, 'ask');
    expect(a).toEqual({ probe: 'ask', ask: c?.ask, symptom: c?.symptom });
    const r = probe(g, 'racket');
    expect(r?.probe).toBe('racket');
    toCourt(g);
    expect(visit(g)?.where).toBe('court');
    const w = probe(g, 'swing');
    expect(w).toEqual({ probe: 'swing', swing: c?.swing });
    // 同一样查两次不重复记
    probe(g, 'ask');
    expect(s().visit?.seen).toEqual(['ask', 'racket', 'swing']);
  });

  it('干扰项：同一个病例多来几次，看拍子有时多出一个不相干的毛病', () => {
    const keys = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const { g } = mk(seed);
      g.setClock(1, 9 * 60);
      spawnVisit(g, { case: 'elbow-grip' });
      keys.add(racketKey(probe(g, 'racket') as Clue));
    }
    expect(keys.size).toBe(2);
  });

  it('开对：当下收钱 + 小好感；第二天见分晓（好感 +1、打得顺几天、日志）；熟练涨', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-tight' });
    probe(g, 'ask');
    const cash0 = g.s.cash;
    const r = prescribe(g, 'lower');
    expect(r).toMatchObject({ right: true, fee: FEE.lower, favor: FAVOR.now });
    expect(g.s.cash).toBe(cash0 + FEE.lower);
    const adv = evs.find((e) => e.type === 'advice');
    expect(adv?.data).toMatchObject({ who: 'harold', case: 'elbow-tight', right: true });
    expect(visit(g)).toBeNull();
    // 当天还不知道
    expect(evs.some((e) => e.type === 'better')).toBe(false);
    g.setClock(2, 12 * 60);
    const b = evs.find((e) => e.type === 'better');
    expect(b?.data).toMatchObject({ who: 'harold', favor: FAVOR.better });
    expect(s().right).toBe(1);
    expect(g.query<(w: string) => boolean>('s6.boost')('harold')).toBe(true);
    expect(g.s.log.some((l) => l.key === 'better' && l.who === 'harold')).toBe(true);
    // 来得勤：打得顺的几天收盘时有时多订一场
    let extra = 0;
    for (let d = 2; d <= 6; d++) {
      g.setClock(d, 23 * 60);
      extra += g.s.lastClose?.lines.filter((l) => l.key === 'boost').length ?? 0;
    }
    expect(extra).toBeGreaterThan(0);
  });

  it('开错：两天后他回来更疼（退钱、好感 −2、关系网传开、声望 −1），成了复诊；复诊不收钱', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-grip' });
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
    expect(g.s.rep).toBe(rep0 - 1);
    const v = visit(g);
    expect(v).toMatchObject({ who: 'harold', case: 'elbow-grip', repeat: true, prev: 'lower' });
    const c2 = g.s.cash;
    const r = prescribe(g, 'grip');
    expect(r).toMatchObject({ right: true, fee: 0 });
    expect(g.s.cash).toBe(c2);
    g.setClock(4, 10 * 60);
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
    const last = evs.filter((e) => e.type === 'comeback').at(-1);
    expect(last?.data).toMatchObject({ who: 'june', giveUp: true, favor: FAVOR.giveUp });
    expect(s().outcomes.length).toBe(0);
  });

  it('交给教练长：不收钱、不涨熟练、不扣好感；每天一个', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'buzz-frame' });
    const cash0 = g.s.cash;
    expect(canHandoff(g)).toBe(true);
    expect(handoff(g)).toBe(true);
    expect(g.s.cash).toBe(cash0);
    expect(s().handed).toBe(1);
    expect(evs.some((e) => e.type === 'handoff')).toBe(true);
    expect(evs.some((e) => e.type === 'advice')).toBe(false);
    spawnVisit(g, { who: 'june', case: 'buzz-frame' });
    expect(canHandoff(g)).toBe(false);
    expect(handoff(g)).toBe(false);
    g.setClock(5, 12 * 60);
    expect(s().right).toBe(0);
    expect(s().outcomes.length).toBe(0);
  });

  it('等到 18 点没人管：他走了（小小的好感 −）', () => {
    const { g, evs } = mk();
    g.setClock(1, 10 * 60);
    expect(visit(g)).not.toBeNull();
    g.setClock(1, 18 * 60 + 1);
    expect(visit(g)).toBeNull();
    expect(evs.find((e) => e.type === 'left')?.data).toMatchObject({ favor: FAVOR.left });
  });

  it('一天最多两位新病人；跨天重新数', () => {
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
    g.setClock(5, 10 * 60);
    expect(s().tier).toBe(1);
    expect(evs.some((e) => e.type === 'tier' && e.data?.tier === 1)).toBe(true);
  });

  it('存档往返（状态是普通对象）；读档后再 provide 查询', () => {
    const { g } = mk();
    g.setClock(1, 10 * 60);
    probe(g, 'ask');
    const g2 = createGame(5, FEATURES, JSON.parse(g.save()));
    expect(visit(g2)).toEqual(visit(g));
    // 读档时 init 不跑：演出层挂载时再 provide 一次
    provideS6(g2);
    expect(g2.query<() => unknown>('s6.visit', () => 'none')()).toEqual(visit(g));
  });
});

describe('S6 设施故障', () => {
  it('每样东西三种毛病、三个修法一一对应', () => {
    for (const thing of ['machine', 'board', 'mist'] as const) {
      const fs = FAULTS.filter((f) => f.thing === thing);
      expect(fs.length).toBe(3);
      expect(new Set(fs.map((f) => f.fix))).toEqual(new Set(FIXES_OF[thing]));
    }
  });
  it('第 1 天中午坏一样；看一眼知道毛病；修对 +20、声望 +1', () => {
    const { g, evs } = mk();
    g.setClock(1, 12 * 60 + 30);
    const f = g.st<S6State>('s6').fault;
    expect(f).not.toBeNull();
    if (!f) return;
    expect(f.looked).toBe(false);
    lookFault(g);
    expect(evs.find((e) => e.type === 'fault-look')?.data).toMatchObject({ thing: f.thing, cause: f.cause });
    const right = FAULTS.find((d) => d.thing === f.thing && d.cause === f.cause)?.fix;
    const cash0 = g.s.cash;
    const rep0 = g.s.rep;
    const r = right ? fixFault(g, right) : null;
    expect(r).toMatchObject({ right: true, cash: FIX_GAIN });
    expect(g.s.cash).toBe(cash0 + FIX_GAIN);
    expect(g.s.rep).toBe(rep0 + 1);
    expect(g.st<S6State>('s6').fault).toBeNull();
    expect(evs.find((e) => e.type === 'fix')?.data).toMatchObject({ right: true });
  });
  it('修错了更坏：−40、还坏着；收盘还没修 −30', () => {
    const { g } = mk();
    g.setClock(1, 8 * 60);
    breakThing(g, 'machine', 'jam');
    const cash0 = g.s.cash;
    const r = fixFault(g, 'plug');
    expect(r).toMatchObject({ right: false, cash: -BOTCH_COST, botched: 1 });
    expect(g.st<S6State>('s6').fault?.botched).toBe(1);
    expect(g.s.cash).toBe(cash0 - BOTCH_COST);
    g.setClock(1, 22 * 60 + 1);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'down')).toBe(true);
    expect(g.st<S6State>('s6').fault).toBeNull();
  });
});
