import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import { createGame, FEATURES, type Game } from './index';
import {
  accept,
  askers,
  BASE_UNTIL,
  CARRY,
  decline,
  forecast,
  gripSpec,
  HALL_SEATS,
  hold,
  isPractice,
  NEIGHBORS_MIN,
  NEIGHBORS_SPAN,
  placedWeight,
  placeSign,
  pledge,
  postNotice,
  remark,
  type S8State,
  SIGN_GOAL,
  SLOT_IDS,
  SLOT_TOTAL,
  setTown,
  sign,
  takeSigns,
  tally,
  WIN_21,
  WIN_22,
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
/** 握在这个人金色那段正中 */
const firm = (id: string, f: number | null) => {
  const [lo, hi] = gripSpec(id, f).zone;
  return (lo + hi) / 2;
};

/** 四件事做到 frac（0..1） */
function doTasks(g: Game, frac: number, notice: 0 | 1 | 2, wit = Math.round(WIT_GOAL * frac)) {
  const nSign = Math.round(SIGN_GOAL * frac);
  for (let i = 0; i < nSign; i++) sign(g, `town:x:${i}`, firm(`town:x:${i}`, null), null, `镇民${i}`);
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
    expect(s8(g).hearingDay).toBe(2);
    expect(s8(g).neighbors).toBeGreaterThanOrEqual(NEIGHBORS_MIN);
    expect(s8(g).neighbors).toBeLessThan(NEIGHBORS_MIN + NEIGHBORS_SPAN);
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

  it('握手：金色那段里才签；握软、捏疼这回不签；好感高的那段宽、每个人中心不一样；来找你的人陪练一次', () => {
    const g = started();
    const a = gripSpec(members[5], 2).zone;
    const a9 = gripSpec(members[5], 9).zone;
    expect(a9[1] - a9[0]).toBeGreaterThan(a[1] - a[0]);
    const centers = new Set(['a', 'b', 'c', 'd', 'e'].map((id) => gripSpec(id, 5).zone[0].toFixed(2)));
    expect(centers.size).toBeGreaterThan(2);
    expect(sign(g, 'a', a[0] - 0.05, 2)).toBe('soft');
    expect(sign(g, 'a', firm('a', 2), 2)).toBeNull();
    const b = gripSpec('b', 2).zone;
    expect(sign(g, 'b', b[1] + 0.05, 2)).toBe('hard');
    expect(sign(g, 'c', firm('c', 2), 2)).toBe('ok');
    expect(s8(g).refused).toEqual(['a', 'b']);
    // 练手：来找你的人，握砸了不算
    const asker = s8(g).asker as string;
    expect(isPractice(s8(g), asker)).toBe(true);
    expect(sign(g, asker, 0.01, 6)).toBe('soft');
    expect(s8(g).refused).not.toContain(asker);
    expect(sign(g, asker, firm(asker, 6), 6)).toBe('ok');
    expect(isPractice(s8(g), asker)).toBe(false);
    // 老人要轻、打得好的要重
    const old = CAST.roster().find((p) => p.age >= 62);
    const strong = CAST.roster().find((p) => p.age < 62 && (p.role === 'coach' || p.role === 'pro'));
    if (old && strong) expect(gripSpec(old.id, 5).zone[0]).toBeLessThan(gripSpec(strong.id, 5).zone[0]);
  });

  it('牌子一次只拿 3 块，立完回去补；同一个牌位只立一次；人多的牌位算两块', () => {
    const g = started();
    expect(placeSign(g, 'club.gate')).toBe(false);
    expect(takeSigns(g)).toBe(CARRY);
    expect(takeSigns(g)).toBe(0);
    expect(placeSign(g, 'club.gate')).toBe(true);
    expect(placeSign(g, 'club.gate')).toBe(false);
    expect(takeSigns(g)).toBe(1);
    const p1 = placedWeight(s8(g).placed);
    placeSign(g, 'club.plaza');
    expect(placedWeight(s8(g).placed) - p1).toBeLessThan(p1);
    for (const id of SLOT_IDS.slice(2, 4)) placeSign(g, id);
    expect(s8(g).held).toBe(0);
    expect(takeSigns(g)).toBe(2);
    for (const id of SLOT_IDS.slice(4)) placeSign(g, id);
    expect(s8(g).placed.length).toBe(SLOT_IDS.length);
    expect(placedWeight(s8(g).placed)).toBe(SLOT_TOTAL);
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

  it('结果就是大厅两边的人头：越做越多，左边只会多、右边只会少', () => {
    const base = { witnesses: 0, signers: 0, placedW: 0, notice: 0 as const, present: true, neighbors: 9 };
    expect(tally(base).result).toBe('none');
    expect(tally(base).right).toBe(9);
    const full = tally({ witnesses: 3, signers: 8, placedW: SLOT_TOTAL, notice: 2, present: true, neighbors: 10 });
    expect(full.result).toBe('22');
    expect(full.left).toBe(HALL_SEATS);
    // 单调：多一样东西，结果不会变差
    for (const k of ['witnesses', 'signers', 'placedW'] as const)
      for (let n = 0; n < 8; n++) {
        const a = tally({ ...base, [k]: n });
        const b = tally({ ...base, [k]: n + 1 });
        expect(b.margin).toBeGreaterThanOrEqual(a.margin);
        expect(b.left).toBeGreaterThanOrEqual(a.left);
        expect(b.right).toBeLessThanOrEqual(a.right);
      }
    // 没到场：证人没人请上台、一半回家
    const mid = { witnesses: 2, signers: 6, placedW: 4, notice: 1 as const, present: true, neighbors: 9 };
    expect(tally({ ...mid, present: false }).margin).toBeLessThan(tally(mid).margin);
    expect(tally({ ...mid, present: false }).swayed).toBe(0);
  });

  it('三种做法分得开：只签名驳回、全做但没证人 21 点、重点找证人 22 点（街坊多少都一样）', () => {
    for (let n = NEIGHBORS_MIN; n < NEIGHBORS_MIN + NEIGHBORS_SPAN; n++) {
      const onlySign = tally({ witnesses: 0, signers: SIGN_GOAL, placedW: 0, notice: 0, present: true, neighbors: n });
      const allNoWit = tally({
        witnesses: 0,
        signers: SIGN_GOAL,
        placedW: SLOT_TOTAL,
        notice: 2,
        present: true,
        neighbors: n,
      });
      const witFocus = tally({
        witnesses: WIT_GOAL,
        signers: SIGN_GOAL,
        placedW: 0,
        notice: 1,
        present: true,
        neighbors: n,
      });
      expect([onlySign.result, allNoWit.result, witFocus.result]).toEqual(['none', '21', '22']);
      // 大厅两边的人数和结果一致：驳回 = 左边没比右边多出 WIN_21；21 点 = 多出 WIN_21..WIN_22；22 点 = 多出 ≥ WIN_22
      for (const t of [onlySign, allNoWit, witFocus]) {
        expect(t.left).toBeLessThanOrEqual(HALL_SEATS);
        expect(t.right).toBeGreaterThanOrEqual(0);
        expect(t.left - t.right).toBe(t.margin);
        if (t.result === 'none') expect(t.left - t.right).toBeLessThan(WIN_21);
        if (t.result === '21') expect(t.left - t.right).toBeGreaterThanOrEqual(WIN_21);
        if (t.result === '22') expect(t.left - t.right).toBeGreaterThanOrEqual(WIN_22);
      }
      // 只签名：左边不比右边多；重点找证人：右边几乎走空
      expect(onlySign.left).toBeLessThanOrEqual(onlySign.right);
      expect(witFocus.right).toBeLessThanOrEqual(1);
      expect(allNoWit.walkout).toBeGreaterThan(0);
    }
  });

  it('三种做法真玩一遍（命令走到底）：hold 的结果和左右人数一致', () => {
    const run = (seed: number, plan: 'sign' | 'allNoWit' | 'witFocus') => {
      const g = started(seed);
      for (let i = 0; i < SIGN_GOAL; i++) sign(g, `town:p:${i}`, firm(`town:p:${i}`, null), null);
      if (plan === 'allNoWit') {
        for (const id of SLOT_IDS) {
          if (!s8(g).held) takeSigns(g);
          placeSign(g, id);
        }
        postNotice(g, 2);
      }
      if (plan === 'witFocus') {
        for (let i = 0; i < WIT_GOAL; i++) pledge(g, members[i], 8);
        postNotice(g, 1);
      }
      g.setClock(2, 19 * 60 + 5);
      return hold(g, true);
    };
    for (const seed of [21, 22, 23, 24]) {
      expect(run(seed, 'sign')?.result).toBe('none');
      expect(run(seed, 'allNoWit')?.result).toBe('21');
      const w = run(seed, 'witFocus');
      expect(w?.result).toBe('22');
      expect(w?.left).toBe(SIGN_GOAL + WIT_GOAL + 1);
    }
  });

  it('差一点时委员说一句（差的是证人就说证人）；差得远不说', () => {
    const near = { witnesses: 2, signers: 8, placedW: 0, notice: 0 as const, present: true, neighbors: 10 };
    expect(tally(near).result).toBe('21');
    expect(remark(near)).toBe('witness');
    expect(remark({ ...near, witnesses: 0, signers: 0 })).toBeNull();
    expect(remark({ ...near, witnesses: 3 })).toBeNull();
  });

  it('听证会那晚：上了讲台 → 结果、灯开到几点、到场的人、好感变化；第二天收盘有夜场', () => {
    const g = started(5);
    doTasks(g, 1, 2);
    const evs: unknown[] = [];
    g.on('s8/hearing', (e) => evs.push(e.data));
    g.setClock(2, 19 * 60 + 10);
    const r = hold(g, true);
    expect(r?.result).toBe('22');
    expect(until(g)).toBe(22 * 60);
    expect(r?.attended.length).toBe(WIT_GOAL);
    expect(r?.supporters.slice(0, WIT_GOAL)).toEqual(members.slice(0, WIT_GOAL));
    expect(r?.favor.find((f) => f.id === members[0])?.d).toBeGreaterThan(0);
    expect(evs.length).toBe(1);
    expect(s8(g).phase).toBe('done');
    g.setClock(2, 22 * 60 + 1);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'night' && l.amount > 0)).toBe(true);
  });

  it('总监没去：21:00 自己散会，按没到场算；驳回后半年才能再申请', () => {
    const g = started(6);
    doTasks(g, 0.25, 0, 0);
    g.setClock(2, 21 * 60 + 1);
    const s = s8(g);
    expect(s.result?.present).toBe(false);
    expect(s.result?.result).toBe('none');
    expect(s.phase).toBe('cooldown');
    expect(until(g)).toBe(BASE_UNTIL);
    g.setClock(10, 20 * 60 + 30);
    expect(s8(g).phase).toBe('cooldown');
    g.setClock(2 + 180, 20 * 60 + 30);
    expect(s8(g).phase).toBe('offer');
  });

  it('被 S7 叫走的证人那晚来不了', () => {
    const g = started(7);
    doTasks(g, 1, 2);
    g.provide('s7.away', (id: string) => id === members[0]);
    g.setClock(2, 19 * 60);
    const r = hold(g, true);
    expect(r?.attended).not.toContain(members[0]);
    expect(r?.favor.find((f) => f.id === members[0])?.d).toBeLessThan(0);
  });

  it('估算和开会的结果一致；签满了不再签', () => {
    const g = started(9);
    doTasks(g, 1, 2, WIT_GOAL - 1);
    const f = forecast(g);
    g.setClock(2, 19 * 60 + 5);
    const r = hold(g, true);
    expect(r?.result).toBe(f.result);
    expect([r?.left, r?.right]).toEqual([f.left, f.right]);
    const g2 = started(11);
    for (let i = 0; i < SIGN_GOAL + 2; i++) sign(g2, `town:y:${i}`, firm(`town:y:${i}`, null), null);
    expect(s8(g2).signed.length).toBe(SIGN_GOAL);
  });

  it('S7 陪他做过的事记下来（证人说话用）', () => {
    const g = started(10);
    g.emit({ f: 's7', type: 'wish-done', data: { who: members[1], wish: '去喷泉边喂鸟' } });
    expect(s8(g).memo[members[1]]).toBe('去喷泉边喂鸟');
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
