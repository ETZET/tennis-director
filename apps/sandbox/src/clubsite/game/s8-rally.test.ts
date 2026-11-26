import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type Game } from './index';
import {
  accept,
  askers,
  BASE_UNTIL,
  CARRY,
  decline,
  gripZone,
  hold,
  judge,
  parts,
  placeSign,
  pledge,
  postNotice,
  type S8State,
  SIGN_GOAL,
  SLOT_IDS,
  setTown,
  sign,
  takeSigns,
  WIT_GOAL,
} from './s8-rally';

const s8 = (g: Game) => g.st<S8State>('s8');
const until = (g: Game) => g.query<() => number | null>('s8.lightsUntil')();

/** 新开一局、开镇子、走到第 1 天 20:00（有人来找）、接下来 */
function started(seed = 3): Game {
  const g = createGame(seed, FEATURES);
  setTown(g, true);
  g.setClock(1, 19 * 60);
  g.setClock(1, 20 * 60 + 1);
  expect(s8(g).phase).toBe('offer');
  expect(accept(g)).toBe(true);
  return g;
}

const members = askers();
/** 握在金色那段正中 */
const firm = (f: number | null) => {
  const [lo, hi] = gripZone(f);
  return (lo + hi) / 2;
};

/** 四件事做到 frac（0..1） */
function doTasks(g: Game, frac: number, notice: 0 | 1 | 2, wit = Math.round(WIT_GOAL * frac)) {
  const nSign = Math.round(SIGN_GOAL * frac);
  for (let i = 0; i < nSign; i++) sign(g, `town:x:${i}`, firm(null), null, `镇民${i}`);
  const nSlots = Math.round(SLOT_IDS.length * frac);
  for (let i = 0; i < nSlots; i++) {
    if (!s8(g).held) takeSigns(g);
    placeSign(g, SLOT_IDS[i]);
  }
  for (let i = 0; i < wit; i++) pledge(g, members[i], 8);
  if (notice) postNotice(g, notice);
}

describe('S8 听证会集结', () => {
  it('第一次关灯那晚有人来找；没有镇子不开这条线', () => {
    const g0 = createGame(1, FEATURES);
    g0.setClock(1, 20 * 60 + 5);
    expect(s8(g0).phase).toBe('idle');
    expect(until(g0)).toBe(BASE_UNTIL);
    const g = createGame(1, FEATURES);
    setTown(g, true);
    const seen: string[] = [];
    g.on('s8/offer', () => seen.push('offer'));
    g.on('s8/start', () => seen.push('start'));
    g.setClock(1, 19 * 60);
    expect(s8(g).phase).toBe('idle');
    g.setClock(1, 20 * 60);
    expect(s8(g).phase).toBe('offer');
    expect(members).toContain(s8(g).asker);
    accept(g);
    expect(seen).toEqual(['offer', 'start']);
    expect(s8(g).hearingDay).toBe(3);
    expect(s8(g).neighbors).toBeGreaterThanOrEqual(4);
    expect(s8(g).neighbors).toBeLessThanOrEqual(9);
  });

  it('不接：一周后才再来找', () => {
    const g = createGame(2, FEATURES);
    setTown(g, true);
    g.setClock(1, 20 * 60);
    expect(decline(g)).toBe(true);
    g.setClock(2, 20 * 60 + 30);
    expect(s8(g).phase).toBe('idle');
    g.setClock(8, 20 * 60 + 30);
    expect(s8(g).phase).toBe('offer');
  });

  it('握手：金色那段里才签；握软、捏疼这回不签；好感高的金色那段宽', () => {
    const g = started();
    const [lo, hi] = gripZone(2);
    const [lo9, hi9] = gripZone(9);
    expect(hi9 - lo9).toBeGreaterThan(hi - lo);
    expect(sign(g, 'a', lo - 0.05, 2)).toBe('soft');
    expect(sign(g, 'a', firm(2), 2)).toBeNull();
    expect(sign(g, 'b', hi + 0.05, 2)).toBe('hard');
    expect(sign(g, 'c', firm(2), 2)).toBe('ok');
    expect(s8(g).signed).toEqual(['c']);
    expect(s8(g).refused).toEqual(['a', 'b']);
  });

  it('牌子一次只拿 5 块，立完回去补；同一个牌位只立一次', () => {
    const g = started();
    expect(placeSign(g, 'club.gate')).toBe(false);
    expect(takeSigns(g)).toBe(CARRY);
    expect(takeSigns(g)).toBe(0);
    expect(placeSign(g, 'club.gate')).toBe(true);
    expect(placeSign(g, 'club.gate')).toBe(false);
    expect(takeSigns(g)).toBe(1);
    for (const id of SLOT_IDS.slice(1, 5)) placeSign(g, id);
    expect(s8(g).held).toBe(1);
    expect(takeSigns(g)).toBe(4);
    for (const id of SLOT_IDS.slice(5)) placeSign(g, id);
    expect(s8(g).placed.length).toBe(SLOT_IDS.length);
    expect(takeSigns(g)).toBe(0);
  });

  it('作证要好感 ≥ 7；登公告花钱、只升不降', () => {
    const g = started();
    expect(pledge(g, members[0], 6.9)).toBe('no');
    expect(pledge(g, members[0], 7)).toBe('yes');
    expect(pledge(g, members[0], 9)).toBeNull();
    const cash = g.s.cash;
    expect(postNotice(g, 1)).toBe(true);
    expect(postNotice(g, 1)).toBe(false);
    expect(postNotice(g, 2)).toBe(true);
    expect(cash - g.s.cash).toBe(240);
  });

  it('结果跟着完成度走：全做完 22 点，做一半看街坊，啥也不做驳回', () => {
    const full = judge({ sign: 1, signs: 1, witness: 1, notice: 1 }, true, 9);
    expect(full.result).toBe('22');
    const none = judge({ sign: 0, signs: 0, witness: 0, notice: 0 }, true, 4);
    expect(none.result).toBe('none');
    const half = { sign: 0.5, signs: 0.5, witness: 0.5, notice: 0.6 };
    expect(judge(half, true, 4).result).toBe('21');
    expect(judge(half, true, 9).result).toBe('none');
    // 没到场扣一截
    expect(judge(half, false, 4).score).toBeLessThan(judge(half, true, 4).score);
    // 越做越高（单调）
    let last = -1;
    for (let k = 0; k <= 10; k++) {
      const p = parts({ signed: Array(Math.round(1.2 * k)).fill('x'), placed: SLOT_IDS.slice(0, k), notice: 0 }, 0);
      const sc = judge(p, true, 6).score;
      expect(sc).toBeGreaterThanOrEqual(last);
      last = sc;
    }
  });

  it('听证会那晚：上了讲台 → 结果、灯开到几点、到场的人、好感变化；第二天收盘有夜场', () => {
    const g = started(5);
    doTasks(g, 1, 2);
    const evs: unknown[] = [];
    g.on('s8/hearing', (e) => evs.push(e.data));
    g.setClock(3, 19 * 60 + 10);
    const r = hold(g, true);
    expect(r?.result).toBe('22');
    expect(until(g)).toBe(22 * 60);
    expect(r?.attended.length).toBe(WIT_GOAL);
    expect(r?.supporters.slice(0, WIT_GOAL)).toEqual(members.slice(0, WIT_GOAL));
    expect(r?.favor.find((f) => f.id === members[0])?.d).toBeGreaterThan(0);
    expect(evs.length).toBe(1);
    expect(s8(g).phase).toBe('done');
    g.setClock(3, 22 * 60 + 1);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'night' && l.amount > 0)).toBe(true);
  });

  it('总监没去：21:00 自己散会，按没到场算；驳回后半年才能再申请', () => {
    const g = started(6);
    doTasks(g, 0.25, 0, 0);
    g.setClock(3, 21 * 60 + 1);
    const s = s8(g);
    expect(s.result?.present).toBe(false);
    expect(s.result?.result).toBe('none');
    expect(s.phase).toBe('cooldown');
    expect(until(g)).toBe(BASE_UNTIL);
    g.setClock(10, 20 * 60 + 30);
    expect(s8(g).phase).toBe('cooldown');
    g.setClock(3 + 180, 20 * 60 + 30);
    expect(s8(g).phase).toBe('offer');
  });

  it('被 S7 叫走的证人那晚来不了', () => {
    const g = started(7);
    doTasks(g, 1, 2);
    g.provide('s7.away', (id: string) => id === members[0]);
    g.setClock(3, 19 * 60);
    const r = hold(g, true);
    expect(r?.attended).not.toContain(members[0]);
    expect(r?.favor.find((f) => f.id === members[0])?.d).toBeLessThan(0);
  });

  it('存档往返：读档以后查询还在', () => {
    const g = started(8);
    doTasks(g, 0.5, 1);
    const g2 = createGame(8, FEATURES, JSON.parse(g.save()));
    expect(g2.st<S8State>('s8').placed).toEqual(s8(g).placed);
    g2.setClock(1, 20 * 60 + 30);
    expect(g2.query<() => number>('s8.lightsUntil')()).toBe(BASE_UNTIL);
  });
});
