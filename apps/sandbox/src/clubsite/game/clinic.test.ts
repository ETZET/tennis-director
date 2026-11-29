import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import {
  AID_CHEQUE,
  advise,
  aid,
  CANCEL_FEE,
  CASES,
  CLINIC,
  type ClinicState,
  candidates,
  chequeOf,
  cheques,
  deposit,
  enter,
  FAVOR,
  GIVE_HOW,
  type Give,
  INJURY_FEE,
  lessons,
  MIN,
  OFFER_AT,
  PROBES,
  type Probe,
  patientPool,
  probe,
  probeKey,
  QUEUE_MAX,
  SHELF,
  SYMPTOMS,
  sendHome,
  spawnUrgent,
  spawnVisit,
  TESTS,
  takeOffer,
  tell,
  treat,
  urgent,
  urgentLeft,
  visit,
  waiting,
} from './clinic';
import { createGame, type GameEvent, VISTA_FEATURES } from './index';

const mk = (seed = 5) => {
  const g = createGame(seed, VISTA_FEATURES);
  const evs: GameEvent[] = [];
  g.on('*', (e) => {
    if (e.f === 'clinic') evs.push(e);
  });
  const s = () => g.st<ClinicState>('clinic');
  // 测试里不要自己来的急病人
  s().urgentAt = 0;
  return { g, evs, s };
};
const bySym = () => {
  const m = new Map<string, (typeof CASES)[number][]>();
  for (const c of CASES) m.set(c.symptom, [...(m.get(c.symptom) ?? []), c]);
  return m;
};
const groups = (cs: readonly (typeof CASES)[number][], ps: readonly Probe[]) => {
  const m = new Map<string, string[]>();
  for (const c of cs) {
    const k = ps.map((p) => probeKey(c, p)).join('/');
    m.set(k, [...(m.get(k) ?? []), c.id]);
  }
  return [...m.values()];
};

describe('门诊 病例表', () => {
  it('五个症状，每个至少三种原因、给法各不相同', () => {
    expect(new Set(CASES.map((c) => c.symptom))).toEqual(new Set(SYMPTOMS));
    for (const [, cs] of bySym()) {
      expect(cs.length).toBeGreaterThanOrEqual(3);
      expect(new Set(cs.map((c) => c.cure)).size).toBe(cs.length);
    }
  });
  it('只查一样永远分不全：每一样查法在每个症状里都至少有两个病例看着一样', () => {
    for (const [, cs] of bySym())
      for (const p of PROBES)
        expect(
          groups(cs, [p]).some((g) => g.length > 1),
          `${cs[0].symptom} ${p}`,
        ).toBe(true);
  });
  it('全测一遍一定分得出来', () => {
    for (const [, cs] of bySym()) expect(groups(cs, PROBES).every((g) => g.length === 1)).toBe(true);
  });
  it('对话 + 看（不用走）：出底线分得开；手肘疼、震手、线老断、喘各剩一对陷阱', () => {
    const traps: Record<string, string[][]> = {};
    for (const [sym, cs] of bySym()) traps[sym] = groups(cs, ['talk', 'look']).filter((g) => g.length > 1);
    expect(traps.long).toEqual([]);
    for (const sym of ['elbow', 'buzz', 'snap', 'gas']) expect(traps[sym].length, sym).toBe(1);
    expect(traps.elbow[0].sort()).toEqual(['elbow-grip', 'elbow-hurt']);
    expect(traps.buzz[0].sort()).toEqual(['buzz-damp', 'buzz-frame']);
    expect(traps.gas[0].sort()).toEqual(['gas-dry', 'gas-unfit']);
  });
  it('每组陷阱要去的房间不一样：手肘 = 查拍子（录像都是指节发白）、震手 = 录像（查拍子都没避震器）、喘 = 体能', () => {
    const splits = (ids: string[], t: Probe) =>
      new Set(ids.map((id) => probeKey(CASES.find((c) => c.id === id)!, t))).size > 1;
    expect(splits(['elbow-grip', 'elbow-hurt'], 'check')).toBe(true);
    expect(splits(['elbow-grip', 'elbow-hurt'], 'video')).toBe(false);
    expect(splits(['buzz-damp', 'buzz-frame'], 'video')).toBe(true);
    expect(splits(['buzz-damp', 'buzz-frame'], 'check')).toBe(false);
    expect(splits(['gas-dry', 'gas-unfit'], 'fit')).toBe(true);
    expect(splits(['gas-dry', 'gas-unfit'], 'video')).toBe(false);
    expect(splits(['gas-dry', 'gas-unfit'], 'check')).toBe(false);
    expect(splits(['snap-spin', 'snap-frame'], 'check') && splits(['snap-spin', 'snap-frame'], 'video')).toBe(true);
  });
  it('货架上的东西都有架子号；每种给法都有一种给的办法', () => {
    expect(Object.values(SHELF).sort()).toEqual(['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3']);
    for (const c of CASES) expect(GIVE_HOW[c.cure]).toBeTruthy();
  });
});

describe('门诊 平板（老教练的"虚拟医生"）', () => {
  it('只说下一步：先问 → 看 → 分得开的那个房间 → 最后说是什么问题、给什么', () => {
    const { g } = mk();
    spawnVisit(g, { who: 'harold', case: 'elbow-hurt' });
    const v = () => visit(g)!;
    expect(advise(v()).next).toBe('talk');
    probe(g, 'talk');
    expect(advise(v()).fresh).toEqual(['talk']);
    expect(enter(g)?.next).toBe('look');
    probe(g, 'look');
    const a = enter(g);
    expect(a?.next).toBe('check');
    expect(a?.settled).toBe(false);
    probe(g, 'check');
    const b = enter(g);
    expect(b?.next).toBeNull();
    expect(b?.settled).toBe(true);
    expect(JSON.stringify(b)).not.toMatch(/physio|cause|give/); // 平板不说答案
  });
  it('只输进去的才算：查了没输，平板还是说下一步查那个', () => {
    const { g } = mk();
    spawnVisit(g, { who: 'harold', case: 'buzz-frame' });
    probe(g, 'talk');
    probe(g, 'look');
    probe(g, 'video');
    expect(enter(g, ['talk', 'look'])?.next).toBe('video');
    expect(enter(g, ['video'])?.settled).toBe(true);
  });
  it('出底线不用走：对话 + 看就查够了（平板只说该你拿主意了）', () => {
    const { g } = mk();
    spawnVisit(g, { who: 'harold', case: 'long-soft' });
    probe(g, 'talk');
    probe(g, 'look');
    expect(enter(g)?.settled).toBe(true);
  });
});

describe('门诊 一位病人', () => {
  it('到点来一位：演员表里打网球的会员；叫号牌号接着 37 往上', () => {
    const { g, evs } = mk();
    g.setClock(1, 9 * 60 + 30);
    const v = visit(g);
    expect(v).not.toBeNull();
    expect(patientPool()).toContain(v?.who);
    expect(CAST.get(v!.who)?.role).toBe('member');
    expect(evs.find((e) => e.type === 'arrive')?.data?.call).toBe(38);
  });
  it('正在看一位时再来的坐在等候区（最多两位），等不及就走（好感 −）；看完一位下一位接上来', () => {
    const { g, s, evs } = mk();
    s().next = 1e9;
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'long-soft' });
    spawnVisit(g, { who: 'june', case: 'buzz-damp' });
    spawnVisit(g, { who: 'carmen', case: 'gas-dry' });
    expect(waiting(g).length).toBe(QUEUE_MAX);
    expect(spawnVisit(g)).toBeNull();
    treat(g, 'poly');
    expect(visit(g)?.who).toBe('june');
    expect(waiting(g).length).toBe(1);
    g.setClock(1, 11 * 60);
    expect(s().waiting.length).toBe(0);
    expect(evs.some((e) => e.type === 'left' && e.data?.queued)).toBe(true);
  });
  it('给对：当下一张支票（诊费 + 东西）、他说好；第二天见分晓（好感 +1、经验上黑板）；支票存了才变成钱', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-tight' });
    const cash0 = g.s.cash;
    const t = treat(g, 'lower');
    expect(t?.right).toBe(true);
    expect(t?.cheque).toBe(chequeOf('lower', 0));
    expect(g.s.cash).toBe(cash0);
    expect(cheques(g).length).toBe(1);
    g.setClock(2, 13 * 60);
    expect(evs.some((e) => e.type === 'better' && e.data?.who === 'harold')).toBe(true);
    expect(lessons(g).map((c) => c.id)).toEqual(['elbow-tight']);
    expect(s().right).toBe(1);
    expect(deposit(g)).toBe(chequeOf('lower', 0));
    expect(g.s.cash).toBe(cash0 + chequeOf('lower', 0));
    expect(cheques(g).length).toBe(0);
  });
  it('给错：两天后他回来更糟（支票退、场退了、声望 −1）；复诊带着上回给的；把人弄伤了（真伤了还让他去上课）再赔一笔', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-hurt' });
    treat(g, 'lesson');
    deposit(g);
    const cash0 = g.s.cash;
    const rep0 = g.s.rep;
    g.setClock(3, 16 * 60);
    const cb = evs.find((e) => e.type === 'comeback');
    expect(cb?.data?.harm).toBe(true);
    expect(cb?.data?.favor).toBe(FAVOR.harm);
    expect(g.s.cash).toBe(cash0 - chequeOf('lesson', 0) - CANCEL_FEE - INJURY_FEE);
    expect(g.s.rep).toBe(rep0 - 1);
    const v = visit(g);
    expect(v?.repeat).toBe(true);
    expect(v?.prev).toBe('lesson');
    expect(s().hurt).toBe(1);
    // 复诊不收钱
    expect(treat(g, 'physio')?.cheque).toBe(0);
  });
  it('让他走：没有支票，好感小小的 −', () => {
    const { g, evs } = mk();
    spawnVisit(g, { who: 'harold', case: 'long-soft' });
    expect(sendHome(g)).toBe(true);
    expect(cheques(g).length).toBe(0);
    expect(evs.find((e) => e.type === 'home')?.data?.favor).toBe(FAVOR.home);
  });
  it('规则只说一次', () => {
    const { g } = mk();
    expect(tell(g)).toBe(true);
    expect(tell(g)).toBe(false);
  });
  it('熟练：给对三个升一档（老教练送东西），七个两档（支票 ×1.5）', () => {
    const { g, evs } = mk();
    const ids = patientPool().slice(0, 8);
    for (let i = 0; i < 7; i++) {
      g.setClock(1 + i, 9 * 60 + 5);
      if (visit(g)) sendHome(g);
      spawnVisit(g, { who: ids[i], case: 'buzz-damp' });
      treat(g, 'damp');
    }
    g.setClock(10, 12 * 60);
    expect(evs.filter((e) => e.type === 'tier').map((e) => e.data?.tier)).toEqual([1, 2]);
    expect(chequeOf('damp', 2)).toBe(Math.round(chequeOf('damp', 0) * 1.5));
  });
  it('下班前老教练问要不要接手：还有人在等才问；接手 = 剩下的每位一半的支票', () => {
    const { g, s, evs } = mk();
    s().next = 1e9;
    g.setClock(1, 17 * 60);
    spawnVisit(g, { who: 'harold', case: 'long-soft' });
    spawnVisit(g, { who: 'june', case: 'buzz-damp' });
    g.setClock(1, OFFER_AT + 1);
    expect(evs.some((e) => e.type === 'offer')).toBe(true);
    expect(s().offer).toBe(true);
    const got = takeOffer(g);
    expect(got).toBe(Math.round(chequeOf('poly', 0) / 2) + Math.round(chequeOf('damp', 0) / 2));
    expect(visit(g)).toBeNull();
    expect(waiting(g).length).toBe(0);
  });
  it('存档往返（状态是普通对象）', () => {
    const { g } = mk();
    spawnVisit(g, { who: 'harold', case: 'gas-dry' });
    probe(g, 'talk');
    const g2 = createGame(5, VISTA_FEATURES, JSON.parse(g.save()));
    expect(visit(g2)).toEqual(visit(g));
  });
});

describe('门诊 急的', () => {
  it('场边有人中暑：体力条在掉；冰袋 + 电解质都给到 = 救下来（支票、声望 +1）', () => {
    const { g, evs } = mk();
    g.setClock(1, 14 * 60);
    spawnUrgent(g, { who: 'harold', kind: 'heat' });
    expect(urgentLeft(g)).toBe(1);
    g.setClock(1, 14 * 60 + 60);
    expect(urgentLeft(g)).toBeLessThan(1);
    const rep0 = g.s.rep;
    expect(aid(g, 'towel')?.ok).toBe(false);
    expect(aid(g, 'ice')?.done).toBe(false);
    expect(aid(g, 'salts')?.done).toBe(true);
    expect(urgent(g)).toBeNull();
    expect(g.s.rep).toBe(rep0 + 1);
    expect(cheques(g).at(-1)?.amount).toBe(AID_CHEQUE);
    expect(evs.some((e) => e.type === 'urgent-done')).toBe(true);
  });
  it('条掉光了没人管：被扶回家（声望 −1，没有支票，不倒扣钱）', () => {
    const { g, evs } = mk();
    g.setClock(1, 14 * 60);
    spawnUrgent(g, { who: 'harold', kind: 'cramp' });
    const cash0 = g.s.cash;
    const rep0 = g.s.rep;
    g.setClock(1, 17 * 60);
    expect(urgent(g)).toBeNull();
    expect(evs.some((e) => e.type === 'urgent-lost')).toBe(true);
    expect(g.s.rep).toBe(rep0 - 1);
    expect(g.s.cash).toBe(cash0);
  });
});

describe('门诊 打法对照：直接给 / 只看 / 都测 / 看情况，各看 20 位病人', () => {
  /**
   * 一个机器人按分钟过日子（只开门诊）：病人照常按点来、坐在等候区排着，等不及就走。
   * 打法 = 对话以后再查哪几样：direct 直接给 / look 再看一眼（正面全身像）/ all 看了再把三个房间都测一遍 /
   * smart 看了以后还分不开才去平板说的那个房间（攒了经验的玩家）。给的时候在剩下还说得通的原因里随手挑一个（没学过经验的新手）。
   * 时间（游戏分钟 ≈ 真实秒）：见 MIN。急病人关掉（另测）。
   */
  const run = (style: 'direct' | 'look' | 'all' | 'smart', seed = 3) => {
    const g = createGame(seed, [CLINIC]);
    const s = g.st<ClinicState>('clinic');
    s.urgentAt = 0;
    let favor = 0;
    let lost = 0;
    let came = 0;
    let busy = 0;
    g.on('*', (e) => {
      if (e.f !== 'clinic') return;
      if ((e.type === 'arrive' && !e.data?.repeat && !e.data?.queued) || e.type === 'queue') came++;
      if (e.type === 'give' || e.type === 'better' || e.type === 'comeback' || e.type === 'home')
        favor += (e.data?.favor as number) ?? 0;
      if (e.type === 'left') {
        favor += e.data?.favor as number;
        lost++;
      }
    });
    const pick = g.rng('bot');
    const cash0 = g.s.cash;
    let job: { until: number; then: () => void } | null = null;
    let now = 0;
    const wait = (min: number, then: () => void) => {
      busy += min;
      job = { until: now + min, then };
    };
    const giveCost = (gv: Give) => {
      const how = GIVE_HOW[gv];
      return how === 'hand' || how === 'racket'
        ? MIN.fetch
        : how === 'stringer'
          ? MIN.stringer
          : how === 'bed'
            ? MIN.bed
            : MIN.say;
    };
    const treatNow = (n: number) => {
      const plan: Probe[] = ['talk'];
      if (style !== 'direct') plan.push('look');
      if (style === 'all') plan.push(...TESTS);
      const stepAt = (i: number): void => {
        const v = visit(g);
        if (!v || v.n !== n) return;
        if (i < plan.length) {
          const p = plan[i];
          wait(p === 'talk' ? MIN.talk : p === 'look' ? MIN.look : MIN.test, () => {
            if (visit(g)?.n !== n) return;
            probe(g, p);
            stepAt(i + 1);
          });
          return;
        }
        if (style === 'smart') {
          const left = candidates(v);
          if (left.length > 1) {
            const a = advise({ ...v, entered: [...v.seen] });
            if (a.next && a.next !== 'talk' && a.next !== 'look') {
              wait(MIN.test, () => {
                if (visit(g)?.n !== n) return;
                probe(g, a.next as Probe);
                stepAt(i);
              });
              return;
            }
          }
        }
        const left = candidates(v);
        const gv = left[Math.floor(pick() * left.length) % left.length].cure;
        wait(giveCost(gv), () => {
          if (visit(g)?.n !== n) return;
          treat(g, gv);
        });
      };
      stepAt(0);
    };
    for (let day = 1; day <= 40; day++) {
      for (let m = 6 * 60; m < 23 * 60; m++) {
        now = day * 1440 + m;
        g.setClock(day, m);
        if (came >= 20) s.newToday = 99;
        if (job && now >= (job as { until: number }).until) {
          const j: { then: () => void } = job;
          job = null;
          j.then();
        }
        if (job) continue;
        const v = visit(g);
        if (!v || v.seen.length) continue;
        treatNow(v.n);
      }
      deposit(g);
      if (came >= 20 && !s.visit && !s.waiting.length && !s.outcomes.length) break;
    }
    return {
      came,
      lost,
      right: s.right,
      wrong: s.wrong,
      hurt: s.hurt,
      cash: g.s.cash - cash0,
      favor: Math.round(favor * 10) / 10,
      busy,
    };
  };
  const avg = (style: Parameters<typeof run>[0]) => {
    const rs = [3, 7, 11, 19, 23].map((seed) => run(style, seed));
    const k = (f: (r: (typeof rs)[number]) => number) =>
      Math.round((rs.reduce((a, r) => a + f(r), 0) / rs.length) * 10) / 10;
    return {
      came: k((r) => r.came),
      lost: k((r) => r.lost),
      right: k((r) => r.right),
      wrong: k((r) => r.wrong),
      hurt: k((r) => r.hurt),
      cash: k((r) => r.cash),
      favor: k((r) => r.favor),
      busy: k((r) => r.busy),
    };
  };
  it('查得越多给得越准；都测的代价是总监的时间和等不及走掉的人；看情况（攒了经验）最好', () => {
    const direct = avg('direct');
    const look = avg('look');
    const all = avg('all');
    const smart = avg('smart');
    // 表（写进 clinic-play.md）
    console.log(JSON.stringify({ direct, look, all, smart }));
    for (const r of [direct, look, all, smart]) expect(r.came).toBe(20);
    // 给错：直接给 > 只看 > 都测（= 0：全测一遍一定分得出来）
    expect(direct.wrong).toBeGreaterThan(look.wrong + 2);
    expect(look.wrong).toBeGreaterThan(all.wrong);
    expect(all.wrong).toBe(0);
    expect(smart.wrong).toBe(0);
    // 收益分得出高低
    expect(look.cash).toBeGreaterThan(direct.cash);
    expect(all.favor).toBeGreaterThan(look.favor);
    expect(look.favor).toBeGreaterThan(direct.favor);
    // 代价：都测的时间是只看的三倍以上，等不及走掉的人多
    expect(all.busy).toBeGreaterThan(look.busy * 3);
    expect(all.lost).toBeGreaterThan(look.lost + 1);
    // "测不测"是真的两难（第二节第 3 条：收益比在 0.7–1.4）：只看钱多，都测好感高
    expect(all.cash / look.cash).toBeGreaterThan(0.7);
    expect(all.cash / look.cash).toBeLessThan(1.4);
    expect(look.cash).toBeGreaterThan(all.cash);
    // 看情况（攒了经验的玩家）：钱和好感都最好——这条规律要玩家自己摸出来
    expect(smart.cash).toBeGreaterThan(look.cash);
    expect(smart.favor).toBeGreaterThan(all.favor);
  });
});
