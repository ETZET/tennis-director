import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type Game } from './index';
import {
  answerGrumble,
  BAGS,
  COST,
  capOf,
  collect,
  dailyOf,
  estDaily,
  gift,
  hoursOf,
  isOpen,
  offer,
  type S9State,
  step,
  view,
  visit,
} from './s9-stalls';

/** 新开一局，好感按表给（演出那边是 cast.favor） */
function fresh(favor: Record<string, number> = {}): Game {
  const g = createGame(9, FEATURES);
  g.provide('s9.favor', (who: string) => favor[who] ?? 5);
  return g;
}
const S = (g: Game) => g.st<S9State>('s9');
/** 跳到第 d 天的 h 点（五分钟五分钟喂，像演出那样） */
function goto(g: Game, d: number, h: number) {
  while (g.s.clock.day < d || g.s.clock.minute < h * 60) {
    const c = g.s.clock;
    if (c.day < d && c.minute >= 23 * 60 + 59) g.setClock(c.day + 1, 0);
    else g.setClock(c.day, Math.min(c.minute + 5, c.day < d ? 24 * 60 - 1 : h * 60));
  }
}
/** 入股温德尔的饮料车（先送柠檬） */
function investDrinks(g: Game) {
  gift(g, 'drinks');
  return step(g, 'drinks');
}

describe('S9 合伙摊位', () => {
  it('第一次入股要先准备：达斯蒂好感 ≥ 6、温德尔要一箱柠檬', () => {
    const g = fresh({ dusty: 4 });
    goto(g, 1, 12);
    expect(offer(g, 'burger')).toMatchObject({ kind: 'need', have: 4, want: 6 });
    g.provide('s9.favor', () => 6.5);
    expect(offer(g, 'burger').kind).toBe('invest');
    expect(offer(g, 'drinks')).toMatchObject({ kind: 'need', need: { kind: 'gift' }, have: 0 });
    expect(gift(g, 'drinks')).toMatchObject({ ok: true, favor: 0.5 });
    expect(gift(g, 'drinks').ok).toBe(false);
    expect(offer(g, 'drinks').kind).toBe('invest');
  });

  it('入股扣钱、记账、发事件；摊位只在摊主在岗时开', () => {
    const g = fresh();
    goto(g, 1, 12);
    const evs: unknown[] = [];
    g.on('s9/invest', (e) => evs.push(e.data));
    const cash = g.s.cash;
    expect(investDrinks(g)).toMatchObject({ ok: true, favor: 1 });
    expect(g.s.cash).toBe(cash - COST[1]);
    expect(evs).toEqual([{ stall: 'drinks', tier: 1 }]);
    expect(g.s.today.at(-1)?.amount).toBe(-COST[1]);
    expect(hoursOf('burger')).toEqual([660, 1260]);
    goto(g, 2, 9);
    expect(isOpen(g, 'burger')).toBe(false);
    expect(offer(g, 'burger').kind).toBe('closed');
  });

  it('分成进钱柜、几天就满、满了不再进；收钱才进俱乐部的账', () => {
    const g = fresh();
    goto(g, 1, 7);
    investDrinks(g);
    goto(g, 1, 22);
    const day1 = S(g).stalls.drinks.box;
    // 一天的分成 ≈ dailyOf（7 点开门，从 7 点起算整天；客流 0.9–1.1）
    expect(day1).toBeGreaterThan(dailyOf('drinks', 1) * 0.85);
    expect(day1).toBeLessThan(dailyOf('drinks', 1) * 1.15);
    const cash = g.s.cash;
    let full = 0;
    g.on('s9/full', () => full++);
    goto(g, 4, 14);
    expect(g.s.cash).toBe(cash); // 没收就不进账
    const v = view(g, 'drinks');
    expect(v.full).toBe(true);
    expect(v.box).toBe(capOf('drinks', 1));
    expect(v.bags).toBe(BAGS);
    expect(full).toBe(1);
    expect(S(g).stalls.drinks.lost).toBeGreaterThan(0);
    goto(g, 4, 22.5);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'lost.drinks')).toBe(true);
    goto(g, 5, 8);
    let got = 0;
    g.on('s9/collect', (e) => {
      got = e.data?.coins as number;
    });
    const r = collect(g, 'drinks');
    expect(r.coins).toBe(capOf('drinks', 1));
    expect(got).toBe(r.coins);
    expect(r).toMatchObject({ favor: -0.5, neglect: true }); // 满了一天多才来收
    expect(g.s.cash).toBe(cash + r.coins);
    expect(view(g, 'drinks').box).toBe(0);
  });

  it('被叫走（S7）的时候关门、不进钱', () => {
    const g = fresh();
    goto(g, 1, 8);
    investDrinks(g);
    let awayNow = true;
    g.provide('s7.away', (who: string) => awayNow && who === 'wendell');
    expect(isOpen(g, 'drinks')).toBe(false);
    expect(g.query<(id: string) => boolean>('s9.open')('drinks')).toBe(false);
    const before = S(g).stalls.drinks.box;
    goto(g, 1, 10);
    expect(S(g).stalls.drinks.box).toBe(before);
    awayNow = false;
    goto(g, 1, 12);
    expect(S(g).stalls.drinks.box).toBeGreaterThan(before);
  });

  it('升级一天一次、要先收过一次钱；分成和钱柜跟着档位涨', () => {
    const g = fresh();
    goto(g, 1, 8);
    investDrinks(g);
    expect(offer(g, 'drinks')).toEqual({ kind: 'wait', why: 'today' });
    goto(g, 2, 8);
    expect(offer(g, 'drinks')).toEqual({ kind: 'wait', why: 'collect' });
    collect(g, 'drinks');
    expect(offer(g, 'drinks')).toMatchObject({ kind: 'upgrade', tier: 2, cost: COST[2] });
    expect(step(g, 'drinks').ok).toBe(true);
    expect(view(g, 'drinks').cap).toBe(capOf('drinks', 2));
    g.s.cash = 10;
    goto(g, 3, 8);
    collect(g, 'drinks');
    expect(offer(g, 'drinks')).toMatchObject({ kind: 'upgrade', afford: false });
    expect(step(g, 'drinks').ok).toBe(false);
  });

  it('卡上的数 = 照现在的乘子算的；今天来过分成多', () => {
    const a = fresh({ wendell: 7.5 });
    const b = fresh({ wendell: 7.5 });
    for (const g of [a, b]) {
      goto(g, 1, 8);
      investDrinks(g);
    }
    expect(estDaily(a, 'drinks', 1)).toBe(Math.round(dailyOf('drinks', 1) * 1.15));
    visit(a, 'drinks');
    expect(estDaily(a, 'drinks', 1)).toBe(Math.round(dailyOf('drinks', 1) * 1.15 * 1.25));
    goto(a, 1, 13);
    goto(b, 1, 13);
    expect(S(a).stalls.drinks.box).toBeGreaterThan(S(b).stalls.drinks.box * 1.2);
  });

  it('摊主来要成数：升到第 3 档的第二天来一次；好感低每天来；让一成或不让', () => {
    const g = fresh();
    goto(g, 1, 8);
    investDrinks(g);
    for (const d of [2, 3]) {
      goto(g, d, 8);
      collect(g, 'drinks');
      expect(step(g, 'drinks').ok).toBe(true);
    }
    // 升到第 3 档当天不来
    expect(offer(g, 'drinks').kind).toBe('wait');
    goto(g, 4, 8);
    expect(offer(g, 'drinks')).toMatchObject({ kind: 'grumble', why: 'big', cut: 1, next: 0.9 });
    expect(answerGrumble(g, 'drinks', true).favor).toBe(1.5);
    expect(S(g).stalls.drinks.cut).toBe(0.9);
    expect(offer(g, 'drinks').kind).not.toBe('grumble');
    goto(g, 5, 8);
    expect(offer(g, 'drinks').kind).not.toBe('grumble');
    // 好感掉到 4 以下：每天来
    g.provide('s9.favor', () => 3);
    expect(offer(g, 'drinks')).toMatchObject({ kind: 'grumble', why: 'favor' });
    expect(answerGrumble(g, 'drinks', false).favor).toBe(-0.5);
    expect(S(g).stalls.drinks.cut).toBe(0.9);
  });

  it('存档能往返，读档后查询照样有', () => {
    const g = fresh();
    goto(g, 1, 8);
    investDrinks(g);
    goto(g, 1, 9);
    const g2 = createGame(9, FEATURES, JSON.parse(g.save()));
    expect(S(g2).stalls.drinks.tier).toBe(1);
    g2.setClock(1, 9 * 60 + 1);
    expect(g2.query<(id: string) => boolean>('s9.open')('drinks')).toBe(true);
  });
});
