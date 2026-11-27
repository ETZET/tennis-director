p='apps/sandbox/src/clubsite/game/s6-clinic.test.ts'
s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert a in s, a[:70]
    s=s.replace(a,b,cnt)
a=s.index("  it('任意两样查法合起来一定分得出来'")
b=s.index("  it('只查一样永远分不全")
s=s[:a]+"""  it('看拍子 + 看挥拍一定分得出来；问 + 看拍子（不用走）每个症状都剩一对分不开的', () => {
    for (const [sym, cs] of bySym()) {
      const full = cs.map((c) => `${probeKey(c, 'racket')}#${probeKey(c, 'swing')}`);
      expect(new Set(full).size, `${sym} racket+swing`).toBe(cs.length);
      const cheap = cs.map((c) => `${probeKey(c, 'ask')}#${probeKey(c, 'racket')}`);
      expect(new Set(cheap).size, `${sym} ask+racket`).toBe(cs.length - 1);
    }
  });
"""+s[b:]
rep("""    probe(g, 'ask');
    expect(candidates(v()).map((c) => c.id)).toEqual(['elbow-hurt']);""","""    probe(g, 'ask');
    expect(candidates(v()).length).toBe(2);
    probe(g, 'swing');
    expect(candidates(v()).map((c) => c.id)).toEqual(['elbow-hurt']);""")
rep("  it('candidates：查到的线索越多，剩下的可能越少，两样就剩一个'","  it('candidates：真伤了的陷阱，问和看拍子都分不开，看了挥拍才剩一个'")
rep("""    expect(s().right).toBe(1);
    expect(s().betterToday).toContain('harold');""","""    expect(s().right).toBe(1);
    expect(s().betterToday).toContain('harold');
    // 学到一条经验，记在本子上；同一条不重复记
    expect(evs.find((e) => e.type === 'lesson')?.data).toMatchObject({ case: 'elbow-tight', from: 'teodora' });
    expect(lessons(g).map((c) => c.id)).toEqual(['elbow-tight']);""")
rep("""    expect(g.s.log.some((l) => l.key === 'dale' && l.text.includes('拍框'))).toBe(true);""","""    expect(g.s.log.some((l) => l.key === 'dale' && l.text.includes('拍框'))).toBe(true);
    expect(evs.find((e) => e.type === 'lesson')?.data).toMatchObject({ case: 'buzz-frame', from: 'dale' });""")
rep("  lbsMark,\n","  lbsMark,\n  lessons,\n")
rep("  PROBES,\n","  PROBE_MIN,\n  PROBES,\n")
rep("  type S6State,","  type Probe,\n  type S6State,")
rep("describe('S6 设施故障'","""describe('S6 打法对照（第二节第 3 条）：三种查法各看 20 个病人', () => {
  /** 一个机器人：每天来一位，按 probes 查，在剩下的可能里随手挑一个开；复诊时三样都查 */
  const run = (probes: Probe[], seed = 3) => {
    const g = createGame(seed, FEATURES);
    const s = g.st<S6State>('s6');
    s.next = { day: 999, minute: 0 };
    s.nextFault = { day: 999, minute: 0 };
    const pool = patientPool();
    let favor = 0;
    let minutes = 0;
    let lost = 0;
    g.on('*', (e) => {
      if (e.f !== 's6') return;
      if (e.type === 'advice' || e.type === 'better') favor += e.data?.favor as number;
      if (e.type === 'comeback') {
        favor += (e.data?.favor as number) + (e.data?.gossip as string[]).length * FAVOR.gossip;
        if (e.data?.giveUp) lost++;
      }
    });
    const treat = (ps: Probe[]) => {
      const v = visit(g);
      if (!v) return;
      for (const p of ps) {
        probe(g, p);
        minutes += PROBE_MIN[p];
      }
      const left = candidates(v);
      const pickOne = left[Math.floor(g.rng('bot')() * left.length) % left.length];
      prescribe(g, pickOne.cure);
    };
    const cash0 = g.s.cash;
    for (let i = 0; i < 24; i++) {
      const d = i + 1;
      g.setClock(d, 9 * 60);
      if (i < 20) {
        spawnVisit(g, { who: pool[i % pool.length], case: CASES[(i * 5) % CASES.length].id });
        treat(probes);
      }
      g.setClock(d, 16 * 60);
      if (visit(g)?.repeat) treat(['ask', 'racket', 'swing']);
      g.setClock(d, 23 * 60);
    }
    return { right: s.right, wrong: s.wrong, cash: g.s.cash - cash0, favor: Math.round(favor * 10) / 10, minutes, lost };
  };
  it('不查 < 只问 < 问 + 看拍子 < 看拍子 + 看挥拍（开对的、钱、好感都分得出高低）；但走一趟的时间是十倍', () => {
    const guess = run([]);
    const ask = run(['ask']);
    const cheap = run(['ask', 'racket']);
    const full = run(['ask', 'racket', 'swing']);
    // 表（写进 clinic.md）
    console.log(JSON.stringify({ guess, ask, cheap, full }));
    expect(full.wrong).toBe(0);
    expect(guess.wrong).toBeGreaterThan(cheap.wrong);
    expect(cheap.wrong).toBeGreaterThan(0);
    expect(full.cash).toBeGreaterThan(cheap.cash);
    expect(cheap.cash).toBeGreaterThan(guess.cash);
    expect(full.favor).toBeGreaterThan(cheap.favor);
    expect(cheap.favor).toBeGreaterThan(guess.favor);
    // 代价：查全要走一趟，花的时间是不走的十倍以上
    expect(full.minutes).toBeGreaterThan(cheap.minutes * 10);
    // 不走也不是白给：钱能拿到查全的六成以上（所以"走不走"是真的取舍）
    expect(cheap.cash / full.cash).toBeGreaterThan(0.6);
  });
});

describe('S6 设施故障'""")
open(p,'w').write(s)

p='apps/sandbox/src/clubsite/game/s6-clinic.ts'
s=open(p).read()
rep("/** 熟练：开对几个升一档 */","""/**
 * 查一样大概花总监多少游戏分钟（演出里的时间，对照测试和文档用）：说话 2、看拍子 3、看挥拍 = 会所到球场走个来回约 95 米 × 2 + 看 3 秒 ≈ 60
 */
export const PROBE_MIN: Record<Probe, number> = { ask: 2, racket: 3, swing: 60 };
/** 熟练：开对几个升一档 */""")
open(p,'w').write(s)
