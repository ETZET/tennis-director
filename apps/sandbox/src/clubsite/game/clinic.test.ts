import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import {
  AID_CHEQUE,
  advise,
  aid,
  BASE_FEE,
  CANCEL_FEE,
  CASE_BY_ID,
  CASES,
  type ClinicState,
  COMPLAINTS,
  CURE_BY_ID,
  CURE_OF_ITEM,
  chequeOf,
  cheques,
  deposit,
  enter,
  FAVOR,
  isNeed,
  lessons,
  OFFER_AT,
  patientPool,
  probe,
  QUEUE_MAX,
  rightCures,
  SHELF,
  SHELF_ITEMS,
  sendHome,
  spawnUrgent,
  spawnVisit,
  type Treat,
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
const T = (r: ReturnType<typeof treat>) => (isNeed(r) ? null : (r as Treat | null));

describe('门诊 病例表（假医学：五对长得像的）', () => {
  it('五个主诉，每个一对；一对里对的治法各不相同', () => {
    expect(COMPLAINTS).toEqual(['smoke', 'out', 'stuck', 'circle', 'drain']);
    for (const k of COMPLAINTS) {
      const cs = CASES.filter((c) => c.complaint === k);
      expect(cs.length, k).toBe(2);
      const [a, b] = cs.map((c) => rightCures(c).filter((x) => !CURE_BY_ID[x].room));
      expect(
        a.filter((x) => b.includes(x)),
        k,
      ).toEqual([]);
    }
  });
  it('拍子有点像主人（门诊常识 2）：过热的拍线烤焦、蜂蜜的手胶滴蜜、认主的拍子在哭、过敏的拍子全是绒毛；查拍子的事实跟着', () => {
    const odd = Object.fromEntries(CASES.filter((c) => c.racket.odd).map((c) => [c.id, c.racket.odd]));
    expect(odd).toEqual({ overheat: 'burnt', honey: 'honey', clingy: 'cry', fuzz: 'fluff' });
    for (const c of CASES) expect(c.facts.check === 'ok', c.id).toBe(!c.racket.odd);
  });
  it('货架上的东西都有地方（A / B / C 架、冰柜、墙上）；除了打气筒每样都是一种治法', () => {
    expect(SHELF_ITEMS.map((it) => SHELF[it])).toEqual([
      'A1',
      'A2',
      'A3',
      'B1',
      'B2',
      'B3',
      'C1',
      'C2',
      '冰柜',
      '墙上',
    ]);
    for (const it of SHELF_ITEMS) if (it !== 'pump') expect(CURE_OF_ITEM[it], it).toBeTruthy();
    for (const c of CASES) for (const x of rightCures(c)) expect(CURE_BY_ID[x]?.how, `${c.id} ${x}`).toBeTruthy();
  });
});

describe('门诊 平板（老教练的"虚拟医生"）', () => {
  it('只说下一步：先问 → 看（看得出才叫你看）→ 推近 → 该你拿主意了；不说是什么、给什么', () => {
    // 瘫那一对：看全身就分得开 → 问完说"看看他"
    const f = mk();
    spawnVisit(f.g, { who: 'harold', case: 'fuzz' });
    probe(f.g, 'talk');
    expect(enter(f.g)?.step).toBe('look');
    // 出界那一对：全身像一样，推近才分得开 → 第 4 轮：先看过（看不用走），平板才说"推近看看"
    const { g } = mk();
    spawnVisit(g, { who: 'harold', case: 'referee' });
    const v = () => visit(g)!;
    expect(advise(v()).step).toBe('talk');
    probe(g, 'talk');
    expect(advise(v()).fresh).toEqual(['talk']);
    expect(enter(g)?.step).toBe('look');
    probe(g, 'look');
    const a = enter(g);
    expect(a?.step).toBe('zoom');
    expect(a?.settled).toBe(false);
    probe(g, 'zoom');
    const b = enter(g);
    expect(b?.step).toBeNull();
    expect(b?.settled).toBe(true);
    expect(JSON.stringify(b)).not.toMatch(/cookie|surgery|cause|give|referee/); // 平板不说答案
  });
  it('只输进去的才算：去了跑步机没输，平板还是说下一步（画圈的那一对：推近、跑步机、X 光分得开）', () => {
    const { g } = mk();
    spawnVisit(g, { who: 'harold', case: 'elbowball' });
    probe(g, 'talk');
    probe(g, 'look');
    probe(g, 'fit');
    expect(enter(g, ['talk', 'look'])?.step).toBe('zoom');
    expect(enter(g, ['fit'])?.settled).toBe(true);
  });
  it('瘫（两个都简单）：对话 + 看就查够了（平板只说该你拿主意了）', () => {
    for (const cs of ['fuzz', 'battery']) {
      const { g } = mk();
      spawnVisit(g, { who: 'harold', case: cs });
      probe(g, 'talk');
      probe(g, 'look');
      expect(enter(g)?.settled, cs).toBe(true);
    }
  });
  it('冒烟、粘手：推近也分不开，平板说去房间（后院 / 查拍子），去了才查够', () => {
    for (const cs of ['overheat', 'meeting', 'honey', 'clingy']) {
      const { g } = mk();
      spawnVisit(g, { who: 'harold', case: cs });
      probe(g, 'talk');
      // 第 4 轮：问完先说看看他（看过了才指房间）；看过了说去后院（推近分不开，不叫你白推近）
      expect(enter(g)?.step, cs).toBe('look');
      probe(g, 'look');
      const a = enter(g);
      expect(a?.settled, cs).toBe(false);
      expect(a?.step, cs).toBe('video');
      probe(g, 'zoom');
      expect(enter(g)?.settled, cs).toBe(false);
      probe(g, 'video');
      expect(enter(g)?.settled, cs).toBe(true);
    }
  });
});

describe('门诊 一位病人', () => {
  it('到点来一位：演员表里的大人（不是员工）；第 1 天是简单的；叫号牌号接着 37 往上', () => {
    const { g, evs } = mk();
    g.setClock(1, 9 * 60 + 30);
    const v = visit(g);
    expect(v).not.toBeNull();
    expect(patientPool()).toContain(v?.who);
    expect(['staff', 'vendor', 'coach']).not.toContain(CAST.get(v!.who)?.role);
    expect(CASE_BY_ID[v!.case].complex).toBe(false);
    expect(evs.find((e) => e.type === 'arrive')?.data?.call).toBe(38);
  });
  it('正在看一位时再来的坐在候诊椅上（最多 QUEUE_MAX 位），等不及就走（好感 −）；看完一位下一位接上来', () => {
    const { g, s, evs } = mk();
    s().next = 1e9;
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'honey' });
    spawnVisit(g, { who: 'june', case: 'battery' });
    const more = patientPool().filter((id) => id !== 'harold' && id !== 'june');
    for (let i = 1; i < QUEUE_MAX; i++) spawnVisit(g, { who: more[i], case: 'fuzz' });
    expect(waiting(g).length).toBe(QUEUE_MAX);
    expect(spawnVisit(g)).toBeNull();
    treat(g, 'grip');
    expect(visit(g)?.who).toBe('june');
    expect(waiting(g).length).toBe(QUEUE_MAX - 1);
    g.setClock(1, 11 * 60);
    expect(s().waiting.length).toBe(0);
    expect(evs.some((e) => e.type === 'left' && e.data?.queued)).toBe(true);
  });
  it('给对：当下一张支票（诊费 + 东西）、他说好；第二天见分晓（好感 +1、经验上黑板）；支票存了才变成钱', () => {
    const { g, s, evs } = mk();
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'honey' });
    const cash0 = g.s.cash;
    const t = T(treat(g, 'grip'));
    expect(t?.right).toBe(true);
    expect(t?.kind).toBe('root');
    expect(t?.cheque).toBe(chequeOf('grip', 0));
    expect(g.s.cash).toBe(cash0);
    expect(cheques(g).length).toBe(1);
    g.setClock(2, 13 * 60);
    expect(evs.some((e) => e.type === 'better' && e.data?.who === 'harold')).toBe(true);
    expect(lessons(g).map((c) => c.id)).toEqual(['honey']);
    expect(s().right).toBe(1);
    expect(deposit(g)).toBe(chequeOf('grip', 0));
    expect(g.s.cash).toBe(cash0 + chequeOf('grip', 0));
    expect(cheques(g).length).toBe(0);
  });
  it('给错（门诊常识 4：不伤人，只会更怪）：两天后他带着更怪的样子回来复诊（支票退、场退了、声望 −1，不赔医药费）', () => {
    const { g, s, evs } = mk();
    s().next = 1e12; // 只看他（新人不来；回来复诊的照来）
    g.setClock(1, 9 * 60);
    spawnVisit(g, { who: 'harold', case: 'overheat' });
    treat(g, 'banana');
    deposit(g);
    const cash0 = g.s.cash;
    const rep0 = g.s.rep;
    g.setClock(3, 17 * 60);
    const cb = evs.find((e) => e.type === 'comeback');
    expect(cb?.data?.harm).toBe(false);
    expect(cb?.data?.worse).toBe('kettle');
    expect(cb?.data?.favor).toBe(FAVOR.comeback);
    expect(g.s.cash).toBe(cash0 - chequeOf('banana', 0) - CANCEL_FEE);
    expect(g.s.rep).toBe(rep0 - 1);
    const v = visit(g);
    expect(v?.repeat).toBe(true);
    expect(v?.back?.cure).toBe('banana');
    expect(v?.why).toBe('comeback');
    expect(v?.back).toEqual({ case: 'overheat', cure: 'banana', day: 1 });
    expect(s().hurt).toBe(0);
    // 复诊不收钱
    expect(T(treat(g, 'icecover'))?.cheque).toBe(0);
  });
  it('每一对给错的那一样都有"更怪"的样子：水壶头、小裁判戴墨镜、冻成一坨、螺旋桨胳膊、一地绒毛……', () => {
    const worse = (cs: string, give: string) => CASE_BY_ID[cs].worse?.[give];
    expect(worse('overheat', 'banana')).toBe('kettle');
    expect(worse('meeting', 'lesson')).toBe('cloud');
    expect(worse('referee', 'shades')).toBe('refShades');
    expect(worse('hawkeye', 'surgery')).toBe('empty');
    expect(worse('honey', 'icecover')).toBe('frozen');
    expect(worse('clingy', 'grip')).toBe('glued');
    expect(worse('topspin', 'pat')).toBe('float');
    expect(worse('elbowball', 'top')).toBe('propeller');
    expect(worse('fuzz', 'banana')).toBe('fluffFloor');
    expect(worse('battery', 'mask')).toBe('puddle');
  });
  it('让他走：没有支票，好感小小的 −', () => {
    const { g, evs } = mk();
    spawnVisit(g, { who: 'harold', case: 'honey' });
    expect(sendHome(g)).toBe(true);
    expect(cheques(g).length).toBe(0);
    expect(evs.find((e) => e.type === 'home')?.data?.favor).toBe(FAVOR.home);
  });
  it('规则只说一次', () => {
    const { g } = mk();
    expect(tell(g)).toBe(true);
    expect(tell(g)).toBe(false);
  });
  it('熟练：给对三个升一档（老教练送东西），七个两档（诊费 ×1.5）', () => {
    const { g, evs } = mk();
    const ids = patientPool().slice(0, 8);
    for (let i = 0; i < 7; i++) {
      g.setClock(1 + i, 9 * 60 + 5);
      if (visit(g)) sendHome(g);
      spawnVisit(g, { who: ids[i], case: 'honey' });
      treat(g, 'grip');
    }
    g.setClock(10, 12 * 60);
    expect(evs.filter((e) => e.type === 'tier').map((e) => e.data?.tier)).toEqual([1, 2]);
    expect(chequeOf('grip', 2)).toBe(chequeOf('grip', 0) + Math.round(BASE_FEE * 0.5));
  });
  it('下班前老教练问要不要接手：还有人在等才问；接手 = 剩下的每位一半的支票', () => {
    const { g, s, evs } = mk();
    s().next = 1e9;
    g.setClock(1, 17 * 60);
    spawnVisit(g, { who: 'harold', case: 'honey' });
    spawnVisit(g, { who: 'june', case: 'battery' });
    g.setClock(1, OFFER_AT + 1);
    expect(evs.some((e) => e.type === 'offer')).toBe(true);
    expect(s().offer).toBe(true);
    const got = takeOffer(g);
    expect(got).toBe(Math.round(chequeOf('grip', 0) / 2) + Math.round(chequeOf('banana', 0) / 2));
    expect(visit(g)).toBeNull();
    expect(waiting(g).length).toBe(0);
  });
  it('存档往返（状态是普通对象）', () => {
    const { g } = mk();
    spawnVisit(g, { who: 'harold', case: 'fuzz' });
    probe(g, 'talk');
    const g2 = createGame(5, VISTA_FEATURES, JSON.parse(g.save()));
    expect(visit(g2)).toEqual(visit(g));
  });
});

describe('门诊 急的：被发球砸扁的纸片人', () => {
  it('卷成一卷扛进来，条在掉；先打气筒打回来、再理疗床拍平 = 救下来（支票、声望 +1）；次序不对不算', () => {
    const { g, evs } = mk();
    g.setClock(1, 14 * 60);
    const u = spawnUrgent(g, { who: 'harold' });
    expect(u?.kind).toBe('flat');
    expect(urgentLeft(g)).toBe(1);
    g.setClock(1, 14 * 60 + 60);
    expect(urgentLeft(g)).toBeLessThan(1);
    const rep0 = g.s.rep;
    expect(aid(g, 'cookie')?.ok).toBe(false);
    expect(aid(g, 'bed')?.ok).toBe(false); // 还扁着，拍不平
    expect(aid(g, 'pump')).toEqual({ ok: true, done: false });
    expect(aid(g, 'bed')).toEqual({ ok: true, done: true });
    expect(urgent(g)).toBeNull();
    expect(g.s.rep).toBe(rep0 + 1);
    expect(cheques(g).at(-1)?.amount).toBe(AID_CHEQUE);
    expect(evs.some((e) => e.type === 'urgent-done')).toBe(true);
  });
  it('没赶上：被折成纸飞机飞回家（不扣钱、不掉声望、没有支票）', () => {
    const { g, evs } = mk();
    g.setClock(1, 14 * 60);
    spawnUrgent(g, { who: 'harold' });
    const cash0 = g.s.cash;
    const rep0 = g.s.rep;
    g.setClock(1, 17 * 60);
    expect(urgent(g)).toBeNull();
    expect(evs.some((e) => e.type === 'urgent-lost')).toBe(true);
    expect(g.s.rep).toBe(rep0);
    expect(g.s.cash).toBe(cash0);
  });
});
