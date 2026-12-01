// 门诊楼：建房间扣钱、第二天开张；二楼；X 光要影像室、手术要手术室（没建 = 圆环里不出那一格）；钱不够建不了（不倒扣）。
import { describe, expect, it } from 'vitest';
import {
  available,
  buildFloor2,
  buildRoom,
  CLINIC,
  type ClinicState,
  canBuild,
  chequeOf,
  FLOOR2_PRICE,
  INJURY_FEE,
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
  return { g, evs, s };
};

describe('门诊 楼', () => {
  it('开局：三个槽都空着、二楼没盖；X 光、手术都不能用（查 / 给都不行）', () => {
    const { g } = mk();
    const b = rooms(g);
    expect(b.slots).toEqual({ a: { show: 'empty' }, b: { show: 'empty' }, c: { show: 'empty' } });
    expect(b.floor2).toBe('none');
    expect(available(g).probes).not.toContain('xray');
    expect(available(g).cures).not.toContain('surgery');
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-hurt' });
    expect(probe(g, 'xray')).toBeNull();
    expect(treat(g, 'surgery')).toBeNull();
    expect(visit(g)?.who).toBe('harold');
  });
  it('建影像室：当场扣钱（进今天的账）、那间房施工中；第二天早上开张（built），X 光能查了', () => {
    const { g, evs } = mk();
    const cash0 = g.s.cash;
    const r = buildRoom(g, 'a', 'xray');
    expect(r).toEqual({ ok: true, price: ROOM_DEFS.xray.price, opens: 2 });
    expect(g.s.cash).toBe(cash0 - ROOM_DEFS.xray.price);
    expect(g.s.today.some((l) => l.key === 'build.xray' && l.amount === -ROOM_DEFS.xray.price)).toBe(true);
    expect(rooms(g).slots.a).toEqual({ show: 'building', kind: 'xray', opens: 2 });
    expect(evs.find((e) => e.type === 'build')?.data).toEqual({ slot: 'a', kind: 'xray', price: 1500, opens: 2 });
    // 当天还不能用
    expect(available(g).probes).not.toContain('xray');
    sleep(g);
    expect(g.s.clock).toEqual({ day: 2, minute: WAKE });
    expect(evs.find((e) => e.type === 'built')?.data).toEqual({ slot: 'a', kind: 'xray' });
    expect(rooms(g).slots.a.show).toBe('xray');
    expect(available(g).probes).toContain('xray');
    g.setClock(2, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-hurt' });
    expect(probe(g, 'xray')?.fact).toBe('tendon');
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
  it('一间房只能建一样；手术室只在二楼；二楼没盖好建不了 c', () => {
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
    // 二楼还在盖：c 建不了
    expect(buildRoom(g, 'c', 'surgery')).toEqual({ ok: false, why: 'floor' });
    sleep(g);
    expect(rooms(g).floor2).toBe('open');
    expect(evs.find((e) => e.type === 'built')?.data).toEqual({ slot: 'floor2', kind: 'floor2' });
    expect(buildRoom(g, 'c', 'surgery').ok).toBe(true);
    expect(g.s.cash).toBe(cash0 - FLOOR2_PRICE - ROOM_DEFS.surgery.price);
    expect(available(g).cures).not.toContain('surgery');
    sleep(g);
    expect(rooms(g).slots.c.show).toBe('surgery');
    expect(available(g).cures).toContain('surgery');
  });
  it('手术：伤了的手肘做对了是根治（贵，不会同一个毛病回来）；做错了是大事故（赔钱）', () => {
    const { g, evs } = mk();
    buildFloor2(g);
    sleep(g);
    buildRoom(g, 'c', 'surgery');
    sleep(g);
    g.setClock(3, 10 * 60);
    spawnVisit(g, { who: 'harold', case: 'elbow-hurt' });
    const t = treat(g, 'surgery');
    expect(t?.right).toBe(true);
    expect(t?.cheque).toBe(chequeOf('surgery', 0));
    expect(evs.find((e) => e.type === 'give')?.data?.kind).toBe('root');
    expect(returns(g).some((r) => r.who === 'harold' && r.why === 'relapse')).toBe(false);
    // 理疗床（保守）的会又犯
    spawnVisit(g, { who: 'june', case: 'elbow-hurt' });
    treat(g, 'physio');
    expect(returns(g).find((r) => r.who === 'june')?.why).toBe('relapse');
    // 给线太紧的人开了刀：两天后复诊，伤得更重
    spawnVisit(g, { who: 'carmen', case: 'elbow-tight' });
    treat(g, 'surgery');
    const cash = g.s.cash;
    sleep(g);
    sleep(g);
    g.setClock(5, 17 * 60);
    const cb = evs.find((e) => e.type === 'comeback' && e.data?.who === 'carmen');
    expect(cb?.data?.harm).toBe(true);
    expect(g.s.cash).toBeLessThan(cash - INJURY_FEE);
  });
  it('存档往返：楼的样子都在', () => {
    const { g } = mk();
    buildRoom(g, 'b', 'xray');
    buildFloor2(g);
    const g2 = createGame(5, [CLINIC], JSON.parse(g.save()));
    expect(rooms(g2)).toEqual(rooms(g));
  });
});
