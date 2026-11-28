import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type Game } from './index';
import {
  brief,
  briefed,
  FAKES_CALL,
  FEE,
  focusOf,
  type GroupDay,
  groupDay,
  look,
  moodToward,
  open,
  PATROL_GROUPS,
  pass,
  pendingMarks,
  preview,
  REPORT_PAY,
  record,
  report,
  reportedToday,
  riskOf,
  type S5State,
  seen,
  stakeOf,
  ticket,
  truth,
  truthOf,
  unlocked,
  type Violation,
  view,
} from './s5-patrol';

const CLAY = ['hector', 'carmen', 'bernice', 'al'];
const MEMBER = ['marcus', 'hannah', 'brianna', 'raj'];

function game(seed = 7, minute = 9 * 60): Game {
  const g = createGame(seed, FEATURES);
  g.setClock(1, minute);
  return g;
}
const s5 = (g: Game) => g.st<S5State>('s5');

/** 把一组人今天的记录改成指定的样子再 seen（测试用） */
function force(g: Game, gid: string, plan: Violation[], members: string[], o: Partial<GroupDay> = {}): GroupDay {
  const gd = groupDay(g, gid) as GroupDay;
  gd.plan = plan;
  gd.booked = !plan.includes('nobook');
  gd.from = gd.booked ? 8 * 60 : 0;
  gd.to = gd.booked ? (plan.includes('overtime') ? 10 * 60 : 22 * 60) : 0;
  gd.members = [];
  gd.personal = {};
  gd.unreg = null;
  seen(g, gid, members);
  Object.assign(gd, o);
  return gd;
}
const fav =
  (m: Record<string, number> = {}) =>
  (id: string) =>
    m[id] ?? 5;

describe('S5 场地巡查', () => {
  it('每天的订场记录确定、第一阶段每天至少两组犯了盯的', () => {
    const a = game(11);
    const b = game(11);
    for (const grp of PATROL_GROUPS) expect(groupDay(a, grp.id)?.plan).toEqual(groupDay(b, grp.id)?.plan);
    for (let d = 1; d <= 20; d++) {
      const g = createGame(100 + d, FEATURES);
      g.setClock(1, 9 * 60);
      const n = PATROL_GROUPS.filter((grp) => groupDay(g, grp.id)?.plan.some((v) => focusOf(0).includes(v))).length;
      expect(n).toBeGreaterThanOrEqual(2);
    }
  });

  it('平板只给原始事实：订场人、登记人数、手环要走近看', () => {
    const g = game();
    force(g, 'clay', ['guest'], CLAY);
    const v = view(g, 'clay');
    expect(v?.bookedBy).toBe('hector');
    expect(v?.registered).toBe(3);
    const unreg = groupDay(g, 'clay')?.unreg as string;
    expect(unreg).not.toBe('hector');
    expect(v?.people.every((p) => p.band === null)).toBe(true);
    expect(look(g, 'clay', unreg)?.band).toBe(false);
    expect(look(g, 'clay', 'hector')?.band).toBe(true);
    expect(view(g, 'clay')?.people.find((p) => p.id === unreg)?.band).toBe(false);
  });

  it('单子对到人：给没登记的那个开对；给订场人开客费是错单', () => {
    const g = game();
    force(g, 'clay', ['guest'], CLAY);
    const unreg = groupDay(g, 'clay')?.unreg as string;
    expect(truthOf(g, 'clay', 'hector')).toEqual([]);
    expect(truthOf(g, 'clay', unreg)).toEqual(['guest']);
    const r = ticket(g, 'clay', 'hector', ['guest']);
    expect(r.fair).toBe(false);
    const g2 = game();
    force(g2, 'clay', ['guest'], CLAY);
    const u2 = groupDay(g2, 'clay')?.unreg as string;
    const cash0 = g2.s.cash;
    const r2 = ticket(g2, 'clay', u2, ['guest']);
    expect(r2.fair).toBe(true);
    expect(g2.s.cash).toBe(cash0 + FEE.guest);
  });

  it('没订场：组里谁都能开；收钱、扣他的好感、关系网也有一点、算进度、长记性；场边没有 +', () => {
    const g = game();
    force(g, 'member', ['nobook'], MEMBER);
    const cash0 = g.s.cash;
    const evs: unknown[] = [];
    g.on('s5/ticket', (e) => evs.push(e.data));
    const r = ticket(g, 'member', 'hannah', ['nobook'], { witnesses: ['reg:24'], favor: fav() });
    expect(r.fair).toBe(true);
    expect(g.s.cash).toBe(cash0 + FEE.nobook);
    expect(r.effects[0]).toMatchObject({ who: 'hannah', why: 'ticket' });
    expect(r.effects.some((e) => e.why === 'witness')).toBe(false);
    expect(s5(g).progress).toBe(1);
    expect(s5(g).lesson['member|nobook']).toBe(1 + 3);
    expect(evs).toHaveLength(1);
    expect(ticket(g, 'member', 'marcus', ['nobook']).ok).toBe(false);
    expect(pass(g, 'member', 'marcus').ok).toBe(false);
  });

  it('开单的实打实代价：讲排场 / 爱抱怨或者好感见底的会员明天退场，客人不会', () => {
    expect(stakeOf('hector').cancel).toBe(80);
    const g = game();
    force(g, 'clay', ['nobook'], CLAY);
    expect(riskOf('hector', 5).cancel).toBe(80);
    const r = ticket(g, 'clay', 'hector', ['nobook'], { favor: fav() });
    expect(r.cancel).toBe(80);
    const cash1 = g.s.cash;
    g.setClock(1, 23 * 60);
    g.setClock(2, 7 * 60);
    expect(g.s.cash).toBe(cash1 - 80);
    expect(g.s.log.some((l) => l.key === 'cancel' && l.who === 'hector')).toBe(true);
    // 好感高、性子好的会员不退
    const g2 = game();
    force(g2, 'member', ['nobook'], MEMBER);
    expect(ticket(g2, 'member', 'hannah', ['nobook'], { favor: fav({ hannah: 8 }) }).cancel).toBe(0);
  });

  it('开错：不收钱、他大闹、声望 −1；3 张错单董事会来电，扣进度不降级', () => {
    const g = game();
    s5(g).progress = 1;
    let calls = 0;
    g.on('s5/reprimand', () => calls++);
    const cash0 = g.s.cash;
    const rep0 = g.s.rep;
    for (const [gid, ms] of [
      ['clay', CLAY],
      ['member', MEMBER],
      ['pickle', ['deb', 'curtis', 'tina', 'reg:59']],
    ] as const) {
      force(g, gid, [], [...ms]);
      const r = ticket(g, gid, ms[1], ['nobook']);
      expect(r.fair).toBe(false);
      expect(r.effects[0].delta).toBeLessThanOrEqual(-0.9);
    }
    expect(g.s.cash).toBe(cash0);
    expect(g.s.rep).toBe(rep0 - 3);
    expect(calls).toBe(1);
    expect(s5(g).fakes).toBe(0);
    expect(s5(g).progress).toBe(0);
    expect(s5(g).stage).toBe(0);
    expect(FAKES_CALL).toBe(3);
  });

  it('超时看钟：没到点开超时是错单，过了点是对的', () => {
    const g = game(7, 9 * 60);
    force(g, 'member', ['overtime'], MEMBER);
    expect(truth(g, 'member')).toEqual([]);
    g.setClock(1, 10 * 60 + 5);
    expect(truth(g, 'member')).toEqual(['overtime']);
    s5(g).stage = 1;
    const v = view(g, 'member');
    expect(v?.to).toBe(600);
    expect(v?.now).toBeGreaterThan(600);
    const r = ticket(g, 'member', 'raj', ['overtime']);
    expect(r.fair).toBe(true);
    expect(r.counts).toBe(true);
  });

  it('按钮上只有罚款的范围：不看组、不看人，什么后果都不写', () => {
    const g = game();
    expect(preview(g)).toEqual({ ticket: { feeMin: FEE.guest, feeMax: FEE.nobook } });
    s5(g).stage = 2;
    expect(preview(g).ticket).toEqual({ feeMin: FEE.shoes, feeMax: FEE.expired });
  });

  it('排队的会员被气到底：明天退订', () => {
    const g = game();
    force(g, 'member', ['nobook'], MEMBER);
    const r = pass(g, 'member', 'marcus', { witnesses: ['reg:24'], favor: fav({ 'reg:24': 2.5, marcus: 4 }) });
    expect(r.queueCancel).toEqual(['reg:24']);
    const cash1 = g.s.cash;
    g.setClock(1, 23 * 60);
    g.setClock(2, 7 * 60);
    expect(g.s.cash).toBeLessThan(cash1);
    expect(g.s.log.some((l) => l.key === 'cancel' && l.who === 'reg:24')).toBe(true);
    expect(g.s.log.some((l) => l.key === 'learn' && l.who === 'reg:24' && l.text.startsWith('因为'))).toBe(true);
  });

  it('规律第一次发生时点破一次（日志"因为……" + s5/learn），第二次只记账', () => {
    const g = game();
    const learned: { who: string; line: string }[] = [];
    g.on('s5/learn', (e) => learned.push(e.data as { who: string; line: string }));
    force(g, 'clay', ['nobook'], CLAY);
    ticket(g, 'clay', 'hector', ['nobook'], { favor: fav() });
    g.setClock(1, 23 * 60);
    g.setClock(2, 9 * 60);
    expect(learned).toEqual([expect.objectContaining({ who: 'hector', line: '记仇' })]);
    force(g, 'clay', ['nobook'], CLAY);
    s5(g).lesson = {};
    ticket(g, 'clay', 'hector', ['nobook'], { favor: fav() });
    g.setClock(2, 23 * 60);
    g.setClock(3, 9 * 60);
    expect(learned).toHaveLength(1);
    expect(g.s.log.filter((l) => l.key === 'cancel' && l.who === 'hector')).toHaveLength(2);
    expect(g.s.log.filter((l) => l.key === 'learn' && l.who === 'hector')).toHaveLength(1);
  });

  it('日志和结果里不报好感、声望的数（第 0 条）', () => {
    const g = game();
    force(g, 'pickle', ['nobook'], ['deb', 'curtis', 'tina', 'reg:59']);
    pass(g, 'pickle', 'deb', { witnesses: ['reg:41'], favor: fav({ deb: 6 }) });
    force(g, 'clay', ['nobook'], CLAY);
    ticket(g, 'clay', 'carmen', ['nobook'], { favor: fav() });
    force(g, 'member', [], MEMBER);
    ticket(g, 'member', 'raj', ['nobook']);
    g.setClock(1, 23 * 60);
    g.setClock(2, 9 * 60);
    for (const l of g.s.log) {
      if (l.f !== 's5') continue;
      expect(l.text).not.toMatch(/声望|好感|[+−-]\d+\.\d/);
      expect(l.favor).toBeUndefined();
    }
  });

  it('放过：他好感 +；排队的人好感 −、声望 −1；好感够高又爱交朋友的明天带朋友来；没违规的放过什么都不变', () => {
    const g = game();
    force(g, 'pickle', ['nobook'], ['deb', 'curtis', 'tina', 'reg:59']);
    const rep0 = g.s.rep;
    expect(riskOf('deb', 6).bring).toBe(60);
    const r = pass(g, 'pickle', 'deb', { witnesses: ['reg:41', 'reg:42'], favor: fav({ deb: 6 }) });
    expect(r.items).toEqual(['nobook']);
    expect(r.effects.find((e) => e.who === 'deb')?.delta).toBe(0.4);
    expect(r.effects.find((e) => e.who === 'reg:41')?.delta).toBe(-0.4);
    expect(g.s.rep).toBe(rep0 - 1);
    expect(r.bring).toBe(60);
    expect(s5(g).repeat['pickle|nobook']).toBe(1 + 2);
    force(g, 'clay', [], CLAY);
    const r2 = pass(g, 'clay', 'hector', { witnesses: ['ray'] });
    expect(r2.effects).toEqual([]);
    expect(r2.rep).toBe(0);
    const cash1 = g.s.cash;
    g.setClock(1, 23 * 60);
    g.setClock(2, 7 * 60);
    expect(g.s.cash).toBe(cash1 + 60);
    expect(g.s.log.some((l) => l.key === 'bring' && l.who === 'deb')).toBe(true);
    expect(record(g, 'deb').spared).toBe(1);
  });

  it('阶段：只有盯的两种算进度；够数升级、平板能查的变多', () => {
    const g = game();
    expect(unlocked(0)).toEqual(['nobook', 'guest']);
    for (let d = 1; d <= 2; d++) {
      g.setClock(d, 9 * 60);
      force(g, 'clay', ['nobook'], CLAY);
      ticket(g, 'clay', 'al', ['nobook']);
    }
    expect(s5(g).stage).toBe(1);
    expect(unlocked(1)).toEqual(['nobook', 'guest', 'overtime', 'shoes']);
    g.setClock(3, 9 * 60);
    force(g, 'member', ['nobook'], MEMBER);
    const r = ticket(g, 'member', 'raj', ['nobook']);
    expect(r.fair).toBe(true);
    expect(r.counts).toBe(false);
    expect(s5(g).progress).toBe(0);
  });

  it('鞋要走近看；会籍到期日是原始事实', () => {
    const g = game();
    s5(g).stage = 2;
    force(g, 'clay', ['shoes', 'expired'], CLAY);
    const gd = groupDay(g, 'clay') as GroupDay;
    const shoe = CLAY.find((id) => gd.personal[id]?.includes('shoes')) as string;
    const exp = CLAY.find((id) => gd.personal[id]?.includes('expired')) as string;
    expect(view(g, 'clay')?.people.find((p) => p.id === shoe)?.shoes).toBe(null);
    expect(look(g, 'clay', shoe)?.shoes).toBe(true);
    expect(view(g, 'clay')?.people.find((p) => p.id === shoe)?.shoes).toBe(true);
    const ex = view(g, 'clay')?.people.find((p) => p.id === exp)?.expiry as number;
    expect(ex).toBeLessThan(1);
    for (const p of view(g, 'clay')?.people ?? []) if (p.id !== exp) expect(p.expiry).toBeGreaterThan(1);
    expect(ticket(g, 'clay', shoe, ['shoes']).fair).toBe(true);
  });

  it('打一分的时候去查 = 打扰（每组一天一次）', () => {
    const g = game();
    seen(g, 'clay', CLAY);
    const a = open(g, 'clay', true);
    expect(a.effects).toHaveLength(4);
    expect(open(g, 'clay', true).effects).toHaveLength(0);
    expect(open(g, 'member', false).effects).toHaveLength(0);
  });

  it('第二天：日志里有因为所以、被罚的人等着扭头、记录重排、存档往返', () => {
    const g = game();
    force(g, 'clay', ['nobook'], CLAY);
    ticket(g, 'clay', 'hector', ['nobook']);
    expect(pendingMarks(g)).toHaveLength(0);
    g.setClock(1, 23 * 60);
    g.setClock(2, 7 * 60);
    expect(g.s.log.some((l) => l.key === 'grudge' && l.who === 'hector')).toBe(true);
    expect(pendingMarks(g).map((m) => m.who)).toContain('hector');
    expect(moodToward(g, 'hector')).toBe('ticketed');
    expect(moodToward(g, 'carmen')).toBe(null);
    expect(groupDay(g, 'clay')?.verdict).toBe(null);
    expect(groupDay(g, 'clay')?.plan).not.toContain('nobook');
    const g2 = createGame(7, FEATURES, JSON.parse(g.save()));
    expect(g2.st<S5State>('s5').marks.length).toBe(s5(g).marks.length);
  });

  it('老场地经理只交代一次（记那天、进日志、能存档往返）', () => {
    const g = game(3);
    expect(briefed(g)).toBe(false);
    expect(brief(g)).toBe(true);
    expect(brief(g)).toBe(false);
    expect(briefed(g)).toBe(true);
    const back = JSON.parse(JSON.stringify(s5(g))) as S5State;
    expect(back.briefed).toBe(1);
    expect(g.s.log.filter((l) => l.key === 'brief').length).toBe(1);
  });

  it('巡场报告：全对给钱、勾错一项不给、空着交不算；一天一张', () => {
    const g = game(5);
    force(g, 'clay', ['guest'], CLAY, { unreg: 'al' });
    force(g, 'member', [], MEMBER);
    const cash0 = g.s.cash;
    const ok = report(g, ['guest']);
    expect(ok).toMatchObject({ ok: true, right: ['guest'], wrong: [], paid: REPORT_PAY });
    expect(g.s.cash - cash0).toBe(REPORT_PAY);
    expect(reportedToday(g)).toBe(true);
    expect(report(g, ['guest']).ok).toBe(false);

    const h = game(5);
    force(h, 'clay', ['guest'], CLAY, { unreg: 'al' });
    force(h, 'member', [], MEMBER);
    const c1 = h.s.cash;
    const bad = report(h, ['guest', 'nobook']);
    expect(bad.wrong).toEqual(['nobook']);
    expect(bad.paid).toBe(0);
    expect(h.s.cash).toBe(c1);

    const e = game(5);
    const c2 = e.s.cash;
    expect(report(e, [])).toMatchObject({ ok: true, paid: 0 });
    expect(e.s.cash).toBe(c2);
  });
});
