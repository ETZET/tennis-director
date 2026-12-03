// 门诊第 3 轮的新规矩（docs/lab/2026-12-01-clinic-demo/judge-r1.md 的 SIM-2 那一路，sim.md"第 3 轮"）：
// 钱在同一个量级、保守固定 2 天回来、第 1 天有一位要去房间才分得开、平板说该去哪间、缺房间的人留话走掉又回来、给了以后身上的反应。
import { describe, expect, it } from 'vitest';
import {
  advise,
  available,
  baseAvail,
  buildRoom,
  CASE_BY_ID,
  CASES,
  CLINIC,
  type ClinicState,
  CURE_BY_ID,
  CURES,
  chequeOf,
  dayPlan,
  enter,
  FLOOR2_PRICE,
  LONG_DAYS,
  needsRoom,
  plannable,
  probe,
  QUICK_DAYS,
  ROOM_BACK_DAYS,
  ROOM_DEFS,
  reactOf,
  relapseOf,
  returns,
  rightCures,
  roomWanted,
  START_CASH,
  sendHome,
  sleep,
  spawnVisit,
  type Treat,
  treat,
  visit,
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
/** 只看手动叫进来的（新人不来） */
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
const until = (g: ReturnType<typeof mk>['g'], day: number, minute = 17 * 60) => {
  while (g.s.clock.day < day) sleep(g);
  g.setClock(day, minute);
};

describe('门诊 第 3 轮：钱', () => {
  it('一位 100–300：每个病例每一样对的治法（熟练 0 档）都在里面；简单 + 货架上的最少、复杂的 / 根治的多', () => {
    for (const c of CASES)
      for (const x of rightCures(c)) {
        const n = chequeOf(x, 0, c);
        expect(n, `${c.id} ${x}`).toBeGreaterThanOrEqual(100);
        expect(n, `${c.id} ${x}`).toBeLessThanOrEqual(300);
      }
    const simpleShelf = chequeOf('banana', 0, CASE_BY_ID.battery);
    expect(chequeOf('cookie', 0, CASE_BY_ID.referee)).toBeGreaterThan(chequeOf('cookie', 0));
    expect(chequeOf('surgery', 0, CASE_BY_ID.elbowball)).toBe(300);
    expect(chequeOf('lesson', 0, CASE_BY_ID.topspin)).toBeGreaterThan(simpleShelf);
    expect(chequeOf('quiet', 0, CASE_BY_ID.meeting)).toBeGreaterThan(chequeOf('plugs', 0, CASE_BY_ID.meeting));
  });
  it('房间 800–1200、二楼 1500 左右；开局的钱一间都建不起（START_CASH），老存档的钱不动', () => {
    for (const k of ['xray', 'kitchen', 'quiet', 'surgery'] as const) {
      expect(ROOM_DEFS[k].price).toBeGreaterThanOrEqual(600);
      expect(ROOM_DEFS[k].price).toBeLessThanOrEqual(1200);
    }
    expect(FLOOR2_PRICE).toBeGreaterThanOrEqual(1300);
    expect(FLOOR2_PRICE).toBeLessThanOrEqual(1700);
    const { g } = mk();
    expect(g.s.cash).toBe(START_CASH);
    expect(START_CASH).toBeLessThan(Math.min(...Object.values(ROOM_DEFS).map((d) => d.price)));
    expect(buildRoom(g, 'a', 'kitchen')).toEqual({ ok: false, why: 'cash' });
    g.s.cash = 4321;
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    expect(g2.s.cash).toBe(4321);
  });
});

describe('门诊 第 3 轮：保守固定 2 天回来', () => {
  it('货架上的保守都管 2 天（QUICK_DAYS），小厨房 / 安静室管 4 天（LONG_DAYS），理疗床冰敷 1 天', () => {
    for (const c of CASES) {
      if (c.quick) expect(relapseOf(c, c.quick), c.id).toBe(QUICK_DAYS);
      for (const [x, d] of Object.entries(c.alt ?? {})) {
        const how = CURE_BY_ID[x].how;
        if (how === 'kitchen' || how === 'quiet') expect(d, `${c.id} ${x}`).toBe(LONG_DAYS);
      }
    }
    expect(relapseOf(CASE_BY_ID.overheat, 'icepack')).toBe(1);
  });
  it('又犯了回来：return 事件带上回的病例 / 治法 / 哪天（第 4 轮：不带 lasted，改带 worn 和 fed）', () => {
    const { g, evs } = quiet();
    see(g, 'harold', 'topspin', 'top');
    expect(returns(g)).toMatchObject([{ who: 'harold', why: 'relapse', day: 1 + QUICK_DAYS }]);
    until(g, 2, 12 * 60); // 第二天他来道谢（过一遍白天）
    until(g, 1 + QUICK_DAYS);
    const e = evs.find((x) => x.type === 'return' && x.data?.who === 'harold');
    expect(e?.data).toMatchObject({
      why: 'relapse',
      case: 'topspin',
      back: { case: 'topspin', cure: 'top', day: 1 },
      worn: 'top-stuck',
      fed: 1,
    });
    expect(e?.data).not.toHaveProperty('lasted');
  });
});

describe('门诊 第 3 轮：第 1 天至少一位要去房间才分得开', () => {
  it('needsRoom：冒烟、粘手那两对（对话 + 看 + 推近都分不开，开局的房分得开）；出界、画圈、瘫不算', () => {
    const av = baseAvail();
    const pool = plannable(CASES, av);
    const yes = CASES.filter((c) => needsRoom(pool, c, av)).map((c) => c.id);
    expect(yes.sort()).toEqual(['clingy', 'honey', 'meeting', 'overheat']);
  });
  it('20 个种子：第 1 天 4–6 位全是简单的，至少一位要去房间（排在第二位）', () => {
    const av = baseAvail();
    const pool = plannable(CASES, av);
    for (let seed = 1; seed <= 20; seed++) {
      const { g } = mk(seed);
      const p = dayPlan(g);
      expect(p.day).toBe(1);
      expect(p.n).toBeGreaterThanOrEqual(4);
      expect(p.n).toBeLessThanOrEqual(6);
      expect(p.complex).toBe(0);
      const trap = p.arrivals.map((a) => needsRoom(pool, CASE_BY_ID[a.case], av));
      expect(trap.some(Boolean), `seed ${seed}`).toBe(true);
      expect(trap[1], `seed ${seed}`).toBe(true);
    }
  });
  it('平板对这一位：问完就说去哪间开局就有的房（后院），去了才说"该你拿主意了"；什么都不说答案', () => {
    for (const cs of ['overheat', 'honey']) {
      const { g } = quiet();
      g.setClock(1, 9 * 60 + 5);
      spawnVisit(g, { who: 'harold', case: cs });
      probe(g, 'talk');
      // 第 4 轮：先看过（看不用走）才指房间
      expect(enter(g)?.step, cs).toBe('look');
      probe(g, 'look');
      const a = enter(g);
      expect(a?.settled, cs).toBe(false);
      expect(a?.step, cs).toBe('video');
      probe(g, 'zoom');
      expect(enter(g)).toMatchObject({ step: 'video', settled: false });
      probe(g, 'video');
      const b = enter(g);
      expect(b?.settled).toBe(true);
      expect(JSON.stringify(b)).not.toMatch(/icecover|grip|lesson|overheat|honey|meeting|clingy/);
    }
  });
  it('平板只挑开局就有的房（影像室开着也先说后院），能用的房都分不开才说影像室；没建的房永远不说', () => {
    const { g, s } = quiet();
    s().build.slots.a = { show: 'xray', kind: 'xray' };
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'meeting' });
    probe(g, 'talk');
    probe(g, 'look');
    expect(enter(g)?.step).toBe('video');
    const v = visit(g)!;
    // 影像室没建：从不说 xray
    for (const cs of CASES) {
      const vv = { ...v, case: cs.id, entered: [...v.entered] };
      expect(advise(vv, baseAvail()).step).not.toBe('xray');
    }
  });
});

describe('门诊 第 3 轮：缺房间要感觉得到（wait-room）', () => {
  it('roomWanted：开会、小裁判、肘里的球断根要手术 → 先缺影像室，有了影像室缺手术室；别的不缺', () => {
    for (const id of ['meeting', 'referee', 'elbowball']) {
      expect(roomWanted(CASES, CASE_BY_ID[id], []), id).toBe('xray');
      expect(roomWanted(CASES, CASE_BY_ID[id], ['xray']), id).toBe('surgery');
      expect(roomWanted(CASES, CASE_BY_ID[id], ['xray', 'surgery']), id).toBeNull();
    }
    for (const id of ['overheat', 'hawkeye', 'honey', 'clingy', 'topspin', 'fuzz', 'battery'])
      expect(roomWanted(CASES, CASE_BY_ID[id], []), id).toBeNull();
  });
  it('小裁判给了饼干（货架上的主保守）、影像室没建：他留话走掉（wait-room，在 give 之后），不按"又犯了"回来', () => {
    const { g, evs } = quiet();
    g.setClock(2, 10 * 60);
    const t = see(g, 'harold', 'referee', 'cookie');
    expect(t.right).toBe(true);
    expect(t.waitRoom).toBe('xray');
    const i = evs.findIndex((e) => e.type === 'wait-room');
    expect(evs[i]?.data).toEqual({ who: 'harold', case: 'referee', room: 'xray', give: 'cookie' });
    expect(i).toBeGreaterThan(evs.findIndex((e) => e.type === 'give'));
    expect(returns(g).some((x) => x.who === 'harold')).toBe(false);
    // 第二天照样道谢（饼干管用）
    until(g, 3, 12 * 60);
    expect(evs.some((e) => e.type === 'better' && e.data?.who === 'harold')).toBe(true);
    // 一直不建：一直不来（也不当新人排）
    for (let d = 4; d <= 8; d++) {
      until(g, d, 9 * 60);
      expect(dayPlan(g).arrivals.some((a) => a.who === 'harold')).toBe(false);
    }
  });
  it('一天最多一位：同一天第二位缺房间的照常保守治、过 2 天又犯；第二天又能有一位', () => {
    const { g, evs } = quiet();
    g.setClock(2, 10 * 60);
    see(g, 'harold', 'referee', 'cookie');
    const t = see(g, 'june', 'elbowball', 'pat');
    expect(t.waitRoom).toBeUndefined();
    expect(returns(g).find((x) => x.who === 'june')).toMatchObject({ why: 'relapse', day: 2 + QUICK_DAYS });
    expect(evs.filter((e) => e.type === 'wait-room')).toHaveLength(1);
    until(g, 3, 10 * 60);
    expect(see(g, 'carmen', 'meeting', 'plugs').waitRoom).toBe('xray');
  });
  it('给的是管得久的（安静室）他就满意了：不留话，照常 4 天后又犯；给错了照旧复诊', () => {
    const { g, s } = quiet();
    s().build.slots.a = { show: 'quiet', kind: 'quiet' };
    g.setClock(2, 10 * 60);
    const t = see(g, 'harold', 'referee', 'quiet');
    expect(t.waitRoom).toBeUndefined();
    expect(returns(g).find((x) => x.who === 'harold')).toMatchObject({ why: 'relapse', day: 2 + LONG_DAYS });
    const w = see(g, 'june', 'meeting', 'cookie');
    expect(w.right).toBe(false);
    expect(w.waitRoom).toBeUndefined();
    expect(returns(g).find((x) => x.who === 'june')?.why).toBe('comeback');
  });
  it('没给东西就让他走（sendHome）也会留话；影像室开张以后 1–2 天他真的回来（why room，同一个病），这回能拍片', () => {
    const { g, evs } = quiet();
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbowball' });
    sendHome(g);
    expect(evs.find((e) => e.type === 'home')?.data?.waitRoom).toBe('xray');
    expect(evs.find((e) => e.type === 'wait-room')?.data).toMatchObject({ who: 'harold', room: 'xray' });
    // 存档往返：等房的人还在
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    expect(g2.st<ClinicState>('clinic').roomWait).toEqual(g.st<ClinicState>('clinic').roomWait);
    g.s.cash = 5000;
    expect(buildRoom(g, 'a', 'xray').ok).toBe(true);
    sleep(g); // 第 3 天早上开张
    expect(available(g).probes).toContain('xray');
    const r = returns(g).find((x) => x.who === 'harold');
    expect(r).toMatchObject({ why: 'room', case: 'elbowball', room: 'xray' });
    expect(r!.day - 3).toBeGreaterThanOrEqual(ROOM_BACK_DAYS[0]);
    expect(r!.day - 3).toBeLessThanOrEqual(ROOM_BACK_DAYS[1]);
    until(g, r!.day);
    const e = evs.find((x) => x.type === 'return' && x.data?.who === 'harold');
    expect(e?.data).toMatchObject({ why: 'room', case: 'elbowball', room: 'xray' });
    expect(visit(g)).toMatchObject({ who: 'harold', why: 'room', case: 'elbowball', room: 'xray' });
    expect(probe(g, 'xray')?.fact).toBe('ball');
  });
  it('跑 3 个种子 × 10 天、什么都不建：每天最多一位留话走掉', () => {
    for (const seed of [3, 7, 11]) {
      const { g } = mk(seed);
      const days: number[] = [];
      g.on('clinic/wait-room', () => days.push(g.s.clock.day));
      for (let day = 1; day <= 10; day++) {
        for (let m = 9 * 60; m < 18 * 60; m += 5) {
          g.setClock(day, m);
          const v = visit(g);
          if (v) treat(g, CASE_BY_ID[v.case].quick ?? rightCures(CASE_BY_ID[v.case])[0]);
        }
        sleep(g);
      }
      expect(days.length, `seed ${seed}`).toBeGreaterThan(0);
      expect(new Set(days).size, `seed ${seed}`).toBe(days.length);
    }
  });
});

describe('门诊 第 3 轮：给了以后身上的反应（react）', () => {
  it('给对 = ease；给了"给错了"那一栏的 = odd（带那个更怪的样子）；没关系的 = same；那一幕没做成 = same', () => {
    expect(reactOf(CASE_BY_ID.referee, 'cookie')).toEqual({ react: 'ease' });
    expect(reactOf(CASE_BY_ID.referee, 'shades')).toEqual({ react: 'odd', odd: 'refShades' });
    expect(reactOf(CASE_BY_ID.referee, 'banana')).toEqual({ react: 'same' });
    expect(reactOf(CASE_BY_ID.topspin, 'lesson', true)).toEqual({ react: 'same' });
    // 每个病例"给错了"那一栏的都是 odd
    for (const c of CASES) for (const [x, k] of Object.entries(c.worse ?? {})) expect(reactOf(c, x).odd).toBe(k);
  });
  it('give 事件和结果都带 react / odd；不带任何给玩家看的"对 / 错"字', () => {
    const { g, evs } = quiet();
    g.setClock(1, 10 * 60);
    const a = see(g, 'harold', 'honey', 'icecover');
    expect(a).toMatchObject({ right: false, react: 'odd', odd: 'frozen' });
    expect(evs.find((e) => e.type === 'give')?.data).toMatchObject({ react: 'odd', odd: 'frozen' });
    const b = see(g, 'june', 'battery', 'banana');
    expect(b.react).toBe('ease');
    expect(b.odd).toBeUndefined();
    const c = see(g, 'carmen', 'fuzz', 'top');
    expect(c.react).toBe('same');
    for (const e of evs.filter((x) => x.type === 'give'))
      expect(JSON.stringify(e.data)).not.toMatch(/对了|错了|给对|给错/);
  });
});

it('治法表：每一样都有钱（fee ≥ 40）', () => {
  for (const c of CURES) expect(c.fee, c.id).toBeGreaterThanOrEqual(40);
});
