// 门诊楼：建房间扣钱、第二天开张；1F 三选二（影像室 / 小厨房 / 安静室）、二楼手术室；X 光要影像室、手术要手术室（没建 = 圆环里不出那一格）；
// 钱不够建不了（不倒扣）。手术要先拍片、一天一台、术后在二楼恢复床躺一晚（cases.md"病例和设施"第 2、6 条）。
import { describe, expect, it } from 'vitest';
import {
  available,
  buildFloor2,
  buildRoom,
  CASE_BY_ID,
  CLINIC,
  type ClinicState,
  canBuild,
  chequeOf,
  FLOOR2_PRICE,
  isNeed,
  probe,
  ROOM_DEFS,
  returns,
  rooms,
  sleep,
  spawnVisit,
  treat,
  visit,
  WAKE,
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
  s().next = 1e12;
  g.setClock(1, 19 * 60);
  // 这里测楼的规矩，钱给够（开局的钱另测）
  g.s.cash = 5000;
  return { g, evs, s };
};
/** 盖好二楼和手术室（第 3 天早上开张）；cash 补足 */
const withSurgery = (g: ReturnType<typeof mk>['g']) => {
  g.s.cash = 20000;
  buildRoom(g, 'a', 'xray');
  buildFloor2(g);
  sleep(g);
  buildRoom(g, 'c', 'surgery');
  sleep(g);
  g.setClock(3, 10 * 60);
};

describe('门诊 楼', () => {
  it('开局：三个槽都空着、二楼没盖；X 光、手术、小厨房、安静室都不能用（查 / 给都不行）', () => {
    const { g } = mk();
    const b = rooms(g);
    expect(b.slots).toEqual({ a: { show: 'empty' }, b: { show: 'empty' }, c: { show: 'empty' } });
    expect(b.floor2).toBe('none');
    expect(available(g).probes).not.toContain('xray');
    for (const x of ['surgery', 'lemonade', 'homebanana', 'homecookie', 'quiet'])
      expect(available(g).cures).not.toContain(x);
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbowball' });
    expect(probe(g, 'xray')).toBeNull();
    expect(treat(g, 'surgery')).toBeNull();
    expect(visit(g)?.who).toBe('harold');
  });
  it('建影像室：当场扣钱（进今天的账）、那间房施工中；第二天早上开张（built），X 光能查了：肘里一颗球', () => {
    const { g, evs } = mk();
    const cash0 = g.s.cash;
    const r = buildRoom(g, 'a', 'xray');
    expect(r).toEqual({ ok: true, price: ROOM_DEFS.xray.price, opens: 2 });
    expect(g.s.cash).toBe(cash0 - ROOM_DEFS.xray.price);
    expect(g.s.today.some((l) => l.key === 'build.xray' && l.amount === -ROOM_DEFS.xray.price)).toBe(true);
    expect(rooms(g).slots.a).toEqual({ show: 'building', kind: 'xray', opens: 2 });
    expect(evs.find((e) => e.type === 'build')?.data).toEqual({
      slot: 'a',
      kind: 'xray',
      price: ROOM_DEFS.xray.price,
      opens: 2,
    });
    expect(available(g).probes).not.toContain('xray');
    sleep(g);
    expect(g.s.clock).toEqual({ day: 2, minute: WAKE });
    expect(evs.find((e) => e.type === 'built')?.data).toEqual({ slot: 'a', kind: 'xray' });
    expect(rooms(g).slots.a.show).toBe('xray');
    expect(available(g).probes).toContain('xray');
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbowball' });
    expect(probe(g, 'xray')?.fact).toBe('ball');
  });
  it('1F 三选二：影像室、小厨房、安静室都能建在 a / b，建了两间第三间就没地方了；价钱各不一样', () => {
    const { g } = mk();
    g.s.cash = 10000;
    expect(new Set([ROOM_DEFS.xray.price, ROOM_DEFS.kitchen.price, ROOM_DEFS.quiet.price]).size).toBe(3);
    for (const k of ['xray', 'kitchen', 'quiet'] as const) expect(canBuild(g, 'a', k).ok).toBe(true);
    expect(buildRoom(g, 'a', 'kitchen').ok).toBe(true);
    expect(buildRoom(g, 'b', 'quiet').ok).toBe(true);
    expect(canBuild(g, 'a', 'xray')).toEqual({ ok: false, why: 'taken' });
    expect(canBuild(g, 'b', 'xray')).toEqual({ ok: false, why: 'taken' });
    expect(buildRoom(g, 'c', 'xray')).toEqual({ ok: false, why: 'floor' });
    sleep(g);
    expect(available(g).cures).toEqual(expect.arrayContaining(['lemonade', 'homebanana', 'homecookie', 'quiet']));
    expect(available(g).probes).not.toContain('xray');
  });
  it('钱不够建不了：钱不动、房间还空着（不破产、不倒扣）', () => {
    const { g, evs } = mk();
    g.s.cash = 100;
    expect(buildRoom(g, 'a', 'xray')).toEqual({ ok: false, why: 'cash' });
    expect(buildFloor2(g)).toEqual({ ok: false, why: 'cash' });
    expect(g.s.cash).toBe(100);
    expect(rooms(g).slots.a.show).toBe('empty');
    expect(rooms(g).floor2).toBe('none');
    expect(evs.some((e) => e.type === 'build')).toBe(false);
  });
  it('一间房只能建一样；手术室只在二楼、1F 的房不能建在二楼；二楼没盖好建不了 c', () => {
    const { g } = mk();
    expect(buildRoom(g, 'a', 'surgery')).toEqual({ ok: false, why: 'kind' });
    expect(buildRoom(g, 'c', 'surgery')).toEqual({ ok: false, why: 'floor' });
    expect(buildRoom(g, 'a', 'xray').ok).toBe(true);
    expect(buildRoom(g, 'a', 'xray')).toEqual({ ok: false, why: 'taken' });
    expect(canBuild(g, 'b', 'xray').ok).toBe(true);
  });
  it('加盖二楼：扣钱，第二天开放（built floor2）；再建手术室，又过一天开张，手术能做了', () => {
    const { g, evs } = mk();
    const cash0 = g.s.cash;
    expect(buildFloor2(g)).toEqual({ ok: true, price: FLOOR2_PRICE, opens: 2 });
    expect(buildFloor2(g)).toEqual({ ok: false, why: 'taken' });
    expect(rooms(g).floor2).toBe('building');
    expect(buildRoom(g, 'c', 'surgery')).toEqual({ ok: false, why: 'floor' });
    sleep(g);
    expect(rooms(g).floor2).toBe('open');
    expect(evs.find((e) => e.type === 'built')?.data).toEqual({ slot: 'floor2', kind: 'floor2' });
    expect(buildRoom(g, 'c', 'kitchen')).toEqual({ ok: false, why: 'kind' });
    expect(buildRoom(g, 'c', 'surgery').ok).toBe(true);
    expect(g.s.cash).toBe(cash0 - FLOOR2_PRICE - ROOM_DEFS.surgery.price);
    expect(available(g).cures).not.toContain('surgery');
    sleep(g);
    expect(rooms(g).slots.c.show).toBe('surgery');
    expect(available(g).cures).toContain('surgery');
  });
  it('手术要先拍片：没有这一位的 X 光片，外科医生不开刀（need film + 事件），什么都没变；拍了片就能做', () => {
    const { g, evs } = mk();
    withSurgery(g);
    spawnVisit(g, { who: 'harold', case: 'elbowball' });
    const cash = g.s.cash;
    const r = treat(g, 'surgery');
    expect(isNeed(r) && r.need).toBe('film');
    expect(evs.find((e) => e.type === 'need')?.data).toEqual({ who: 'harold', need: 'film', until: undefined });
    expect(visit(g)?.who).toBe('harold');
    expect(g.s.cash).toBe(cash);
    expect(evs.some((e) => e.type === 'give')).toBe(false);
    probe(g, 'xray');
    const t = treat(g, 'surgery');
    expect(!isNeed(t) && t?.right).toBe(true);
    expect(!isNeed(t) && t?.cheque).toBe(chequeOf('surgery', 0, CASE_BY_ID.elbowball));
    expect(evs.find((e) => e.type === 'give')?.data?.kind).toBe('root');
    // 根治：不会同一个毛病回来
    expect(returns(g).some((x) => x.who === 'harold' && x.why === 'relapse')).toBe(false);
  });
  it('一天最多一台手术；术后在二楼恢复床躺一晚（recover），第二天早上出院（discharge），那晚他不会当新人来', () => {
    const { g, evs, s } = mk();
    withSurgery(g);
    spawnVisit(g, { who: 'harold', case: 'elbowball' });
    probe(g, 'xray');
    treat(g, 'surgery');
    expect(evs.find((e) => e.type === 'recover')?.data).toEqual({ who: 'harold' });
    expect(s().recovering).toEqual({ who: 'harold', day: 3 });
    // 第二台：今天不行（恢复床有人）
    spawnVisit(g, { who: 'june', case: 'meeting' });
    probe(g, 'xray');
    const r = treat(g, 'surgery');
    expect(isNeed(r) && r.need).toBe('bed');
    expect(visit(g)?.who).toBe('june');
    sleep(g);
    expect(evs.find((e) => e.type === 'discharge')?.data).toEqual({ who: 'harold' });
    expect(s().recovering).toBeNull();
    // 第二天又能做一台（昨天没做成的他今天再来）
    g.setClock(4, 10 * 60);
    spawnVisit(g, { who: 'june', case: 'meeting' });
    probe(g, 'xray');
    const t = treat(g, 'surgery');
    expect(!isNeed(t) && t?.right).toBe(true);
  });
  it('鹰眼焦虑开刀（片子上什么都没有）：给错了，钱照收，两天后带着"打开什么也没有"回来复诊；不伤人', () => {
    const { g, evs } = mk();
    withSurgery(g);
    spawnVisit(g, { who: 'carmen', case: 'hawkeye' });
    expect(probe(g, 'xray')?.fact).toBe('clear');
    const t = treat(g, 'surgery');
    expect(!isNeed(t) && t?.right).toBe(false);
    expect(!isNeed(t) && t?.cheque).toBe(chequeOf('surgery', 0));
    sleep(g);
    sleep(g);
    g.setClock(5, 12 * 60);
    const cb = evs.find((e) => e.type === 'comeback' && e.data?.who === 'carmen');
    expect(cb?.data?.harm).toBe(false);
    expect(cb?.data?.worse).toBe('empty');
  });
  it('那一幕没做成（ok: false）：钱照付，过两天同一个毛病回来', () => {
    const { g } = mk();
    withSurgery(g);
    spawnVisit(g, { who: 'harold', case: 'referee' });
    probe(g, 'xray');
    const t = treat(g, 'surgery', { ok: false });
    expect(!isNeed(t) && t?.botched).toBe(true);
    expect(returns(g).find((x) => x.who === 'harold')).toMatchObject({ why: 'relapse', day: 5, case: 'referee' });
  });
  it('存档往返：楼的样子、恢复床都在', () => {
    const { g } = mk();
    buildRoom(g, 'b', 'quiet');
    buildFloor2(g);
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    expect(rooms(g2)).toEqual(rooms(g));
  });
});
