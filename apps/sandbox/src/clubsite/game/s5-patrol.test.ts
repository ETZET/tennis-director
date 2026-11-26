import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type Game } from './index';
import {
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
  type S5State,
  seen,
  ticket,
  truth,
  unlocked,
  type Violation,
  view,
} from './s5-patrol';

const CLAY = ['hector', 'carmen', 'bernice', 'al'];

function game(seed = 7, minute = 9 * 60): Game {
  const g = createGame(seed, FEATURES);
  g.setClock(1, minute);
  return g;
}
const s5 = (g: Game) => g.st<S5State>('s5');

/** 把一组人今天的记录改成指定的样子（测试用） */
function force(g: Game, gid: string, plan: Violation[], o: Partial<GroupDay> = {}): GroupDay {
  const gd = groupDay(g, gid) as GroupDay;
  gd.plan = plan;
  gd.booked = !plan.includes('nobook');
  gd.from = gd.booked ? 8 * 60 : 0;
  gd.to = gd.booked ? (plan.includes('overtime') ? 10 * 60 : 22 * 60) : 0;
  gd.members = [];
  gd.personal = {};
  Object.assign(gd, o);
  return gd;
}

describe('S5 场地巡查', () => {
  it('每天的订场记录确定、每天至少一组犯了这个阶段盯的', () => {
    const a = game(11);
    const b = game(11);
    for (const grp of PATROL_GROUPS) expect(groupDay(a, grp.id)?.plan).toEqual(groupDay(b, grp.id)?.plan);
    for (let d = 1; d <= 20; d++) {
      const g = createGame(100 + d, FEATURES);
      g.setClock(1, 9 * 60);
      const n = PATROL_GROUPS.filter((grp) => groupDay(g, grp.id)?.plan.some((v) => focusOf(0).includes(v))).length;
      expect(n).toBeGreaterThanOrEqual(2);
      for (const grp of PATROL_GROUPS) {
        const gd = groupDay(g, grp.id) as GroupDay;
        expect(gd.plan.length).toBeLessThanOrEqual(2);
        if (gd.plan.includes('nobook')) expect(gd.plan).not.toContain('guest');
      }
    }
  });

  it('开对一单：收钱、扣他的好感、关系网也有一点、算进度、长记性', () => {
    const g = game();
    force(g, 'clay', ['nobook']);
    seen(g, 'clay', CLAY);
    expect(truth(g, 'clay')).toEqual(['nobook']);
    const cash0 = g.s.cash;
    const evs: unknown[] = [];
    g.on('s5/ticket', (e) => evs.push(e.data));
    const r = ticket(g, 'clay', ['nobook'], ['ray']);
    expect(r.fair).toBe(true);
    expect(r.fee).toBe(FEE.nobook);
    expect(g.s.cash).toBe(cash0 + FEE.nobook);
    expect(g.s.today.at(-1)?.f).toBe('s5');
    const me = r.effects.find((e) => e.who === 'hector');
    expect(me && me.delta < 0).toBe(true);
    // Héctor 的家人（Carmen 在场上，不重复扣；别的牵连有）
    expect(r.effects.some((e) => e.why === 'tie')).toBe(true);
    expect(r.effects.find((e) => e.who === 'ray')?.delta).toBe(0.1);
    expect(s5(g).progress).toBe(1);
    expect(s5(g).lesson['clay|nobook']).toBe(1 + 3);
    expect(evs).toHaveLength(1);
    expect(g.s.log.some((l) => l.key === 'ticket' && l.who === 'hector')).toBe(true);
    // 每组一天一次
    expect(ticket(g, 'clay', ['nobook']).ok).toBe(false);
    expect(pass(g, 'clay').ok).toBe(false);
  });

  it('开错：不收钱、他大闹；3 张错单董事会来电，扣进度不降级', () => {
    const g = game();
    s5(g).progress = 2;
    let calls = 0;
    g.on('s5/reprimand', () => calls++);
    const cash0 = g.s.cash;
    for (const gid of ['clay', 'member', 'pickle']) {
      force(g, gid, []);
      seen(g, gid, gid === 'clay' ? CLAY : ['marcus', 'hannah', 'brianna', 'raj']);
      const r = ticket(g, gid, ['nobook']);
      expect(r.fair).toBe(false);
      expect(r.effects[0].delta).toBeLessThanOrEqual(-1.5);
    }
    expect(g.s.cash).toBe(cash0);
    expect(calls).toBe(1);
    expect(s5(g).fakes).toBe(0);
    expect(s5(g).progress).toBe(0);
    expect(s5(g).stage).toBe(0);
    expect(FAKES_CALL).toBe(3);
  });

  it('部分对、部分错 = 错单', () => {
    const g = game();
    force(g, 'clay', ['nobook']);
    seen(g, 'clay', CLAY);
    const r = ticket(g, 'clay', ['nobook', 'guest']);
    expect(r.fair).toBe(false);
    expect(r.wrong).toEqual(['guest']);
  });

  it('超时看钟：没到点开超时是错单，过了点是对的', () => {
    const g = game(7, 9 * 60);
    force(g, 'member', ['overtime']);
    seen(g, 'member', ['marcus', 'hannah', 'brianna', 'raj']);
    expect(truth(g, 'member')).toEqual([]);
    g.setClock(1, 10 * 60 + 5);
    expect(truth(g, 'member')).toEqual(['overtime']);
    s5(g).stage = 1;
    expect(view(g, 'member')?.overtime).toBe(true);
    const r = ticket(g, 'member', ['overtime']);
    expect(r.fair).toBe(true);
    expect(r.counts).toBe(true);
  });

  it('放过：他好感 +、排队的人好感 −、明天更容易再犯；没违规的放过什么都不变', () => {
    const g = game();
    force(g, 'pickle', ['guest']);
    seen(g, 'pickle', ['deb', 'curtis', 'tina', 'guest:clubpickle:rally-w2:1']);
    const r = pass(g, 'pickle', ['reg:41']);
    expect(r.items).toEqual(['guest']);
    expect(r.effects.find((e) => e.who === 'deb')?.delta).toBe(0.3);
    expect(r.effects.find((e) => e.who === 'reg:41')?.delta).toBe(-0.3);
    expect(s5(g).repeat['pickle|guest']).toBe(1 + 2);
    force(g, 'clay', []);
    seen(g, 'clay', CLAY);
    const r2 = pass(g, 'clay', ['ray']);
    expect(r2.effects).toEqual([]);
  });

  it('阶段：只有盯的两种算进度；够数升级、平板能查的变多', () => {
    const g = game();
    expect(unlocked(0)).toEqual(['nobook', 'guest']);
    for (let d = 1; d <= 2; d++) {
      g.setClock(d, 9 * 60);
      force(g, 'clay', ['nobook']);
      seen(g, 'clay', CLAY);
      ticket(g, 'clay', ['nobook']);
    }
    expect(s5(g).stage).toBe(1);
    expect(unlocked(1)).toEqual(['nobook', 'guest', 'overtime', 'shoes']);
    // 上一阶段的照样收钱，但不算进度
    g.setClock(3, 9 * 60);
    force(g, 'member', ['guest']);
    seen(g, 'member', ['marcus', 'hannah', 'brianna', 'raj']);
    const r = ticket(g, 'member', ['guest']);
    expect(r.fair).toBe(true);
    expect(r.counts).toBe(false);
    expect(s5(g).progress).toBe(0);
  });

  it('鞋要走近看；个人的违规按人头收', () => {
    const g = game();
    s5(g).stage = 1;
    force(g, 'clay', ['shoes']);
    seen(g, 'clay', CLAY);
    const who = CLAY.find((id) => groupDay(g, 'clay')?.personal[id]?.includes('shoes')) as string;
    expect(who).toBeTruthy();
    expect(view(g, 'clay')?.people.find((p) => p.id === who)?.shoes).toBe(null);
    expect(look(g, 'clay', who)?.shoes).toBe(true);
    expect(view(g, 'clay')?.people.find((p) => p.id === who)?.shoes).toBe(true);
    const r = ticket(g, 'clay', ['shoes']);
    expect(r.charged).toEqual([{ who, items: ['shoes'], fee: FEE.shoes }]);
  });

  it('打一分的时候去查 = 打扰（每组一天一次）', () => {
    const g = game();
    seen(g, 'clay', CLAY);
    const a = open(g, 'clay', true);
    expect(a.effects).toHaveLength(4);
    expect(a.effects.every((e) => e.delta < 0)).toBe(true);
    expect(open(g, 'clay', true).effects).toHaveLength(0);
    expect(open(g, 'member', false).effects).toHaveLength(0);
  });

  it('第二天：日志里有因为所以、被罚的人等着扭头、记录重排', () => {
    const g = game();
    force(g, 'clay', ['nobook']);
    seen(g, 'clay', CLAY);
    ticket(g, 'clay', ['nobook']);
    expect(pendingMarks(g)).toHaveLength(0);
    g.setClock(1, 23 * 60);
    g.setClock(2, 7 * 60);
    expect(g.s.log.some((l) => l.key === 'grudge' && l.who === 'hector')).toBe(true);
    expect(pendingMarks(g).map((m) => m.who)).toContain('hector');
    expect(moodToward(g, 'hector')).toBe('ticketed');
    expect(moodToward(g, 'carmen')).toBe(null);
    expect(groupDay(g, 'clay')?.verdict).toBe(null);
    // 长记性：第二天这组不会再没订场
    expect(groupDay(g, 'clay')?.plan).not.toContain('nobook');
    // 存档往返
    const g2 = createGame(7, FEATURES, JSON.parse(g.save()));
    expect(g2.st<S5State>('s5').marks.length).toBe(s5(g).marks.length);
  });
});
