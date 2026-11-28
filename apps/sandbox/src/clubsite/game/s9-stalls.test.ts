import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type Game } from './index';
import {
  answerGrumble,
  BAGS,
  buyLemons,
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
  spoilLemons,
  step,
  treat,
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
/** 入股温德尔的饮料车（先买柠檬、送过去） */
function investDrinks(g: Game) {
  buyLemons(g, 'drinks');
  gift(g, 'drinks');
  return step(g, 'drinks');
}
/** 入股达斯蒂的汉堡车（连着三天来买一份） */
function investBurger(g: Game, d0: number) {
  for (let d = d0; d < d0 + 3; d++) {
    goto(g, d, 12);
    treat(g, 'burger');
  }
  return step(g, 'burger');
}

describe('S9 合伙摊位', () => {
  it('第一次入股要先准备：达斯蒂连着来买三天、温德尔要一箱当天的柠檬', () => {
    const g = fresh();
    goto(g, 1, 12);
    expect(offer(g, 'burger')).toMatchObject({ kind: 'need', have: 0, want: 3 });
    const cash = g.s.cash;
    expect(treat(g, 'burger')).toMatchObject({ ok: true, favor: 0.3 });
    expect(g.s.cash).toBe(cash - 6);
    expect(treat(g, 'burger').ok).toBe(false); // 一天只算一份
    expect(offer(g, 'burger')).toMatchObject({ kind: 'need', have: 1 });
    goto(g, 2, 12);
    treat(g, 'burger');
    goto(g, 3, 12);
    treat(g, 'burger');
    expect(offer(g, 'burger').kind).toBe('invest');

    expect(offer(g, 'drinks')).toMatchObject({ kind: 'need', need: { kind: 'gift' }, have: 0 });
    expect(gift(g, 'drinks').ok).toBe(false); // 没买柠檬
    const c2 = g.s.cash;
    expect(buyLemons(g, 'drinks')).toBe(true);
    expect(g.s.cash).toBe(c2 - 40);
    goto(g, 3, 18.5); // 晒坏了
    expect(gift(g, 'drinks').ok).toBe(false);
    expect(buyLemons(g, 'drinks')).toBe(false); // 18 点以后不卖
    spoilLemons(g, 'drinks');
    goto(g, 4, 9);
    buyLemons(g, 'drinks');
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
    expect(g.s.cash).toBe(cash - COST[1] - 40);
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
    // 别的玩法这几天自己也会动钱（S6 设施坏着收盘扣钱……）：只看摊位的账
    let others = 0;
    const earn = g.earn.bind(g);
    g.earn = (f, key, text, amount) => {
      if (f !== 's9') others += amount;
      earn(f, key, text, amount);
    };
    goto(g, 4, 14);
    expect(g.s.cash).toBe(cash + others); // 没收就不进账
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
    expect(g.s.cash).toBe(cash + others + r.coins);
    expect(view(g, 'drinks').box).toBe(0);
  });

  it('review-3：抽屉里一袋一袋拿（还剩 n 袋拿一袋 = 1/n），最后一袋拿光；满了没收只在第一袋算', () => {
    const g = fresh();
    goto(g, 1, 8);
    investDrinks(g);
    S(g).stalls.drinks.box = 301;
    S(g).stalls.drinks.fullDay = 0;
    goto(g, 2, 8);
    const a = collect(g, 'drinks', 1 / 3);
    const b = collect(g, 'drinks', 1 / 2);
    const c = collect(g, 'drinks', 1);
    expect(a.neglect).toBe(true);
    expect(b.neglect).toBe(false);
    expect(a.coins + b.coins + c.coins).toBeGreaterThanOrEqual(300);
    expect(Math.max(a.coins, b.coins, c.coins) - Math.min(a.coins, b.coins, c.coins)).toBeLessThanOrEqual(2);
    expect(view(g, 'drinks').box).toBe(0);
    expect(collect(g, 'drinks', 0.5).ok).toBe(false);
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

  it('摊主来要成数：跟你做过的事挂钩、看脾气（达斯蒂会来，温德尔不会）', () => {
    const g = fresh();
    investBurger(g, 1);
    investDrinks(g);
    // 什么都没做：不来
    goto(g, 4, 12);
    expect(offer(g, 'burger').kind).not.toBe('grumble');
    // 叫走他（S7）→ 欠一次
    g.emit({ f: 's7', type: 'called', data: { who: 'dusty' } });
    g.emit({ f: 's7', type: 'called', data: { who: 'wendell' } });
    expect(offer(g, 'burger')).toMatchObject({ kind: 'grumble', why: 'called', cut: 1, next: 0.9 });
    expect(offer(g, 'drinks').kind).not.toBe('grumble');
    expect(answerGrumble(g, 'burger', true).favor).toBe(1.5);
    expect(S(g).stalls.burger.cut).toBe(0.9);
    expect(offer(g, 'burger').kind).not.toBe('grumble');
    // 连着几天没来 → 欠一次
    goto(g, 9, 12);
    expect(offer(g, 'burger')).toMatchObject({ kind: 'grumble', why: 'absent' });
    expect(answerGrumble(g, 'burger', false).favor).toBe(-0.5);
    expect(S(g).stalls.burger.cut).toBe(0.9);
    // 钱柜满了一天多才收 → 欠一次（第二天来）
    goto(g, 10, 12);
    expect(collect(g, 'burger').neglect).toBe(true);
    goto(g, 11, 12);
    expect(offer(g, 'burger')).toMatchObject({ kind: 'grumble', why: 'neglect' });
    // 好感太低：每天来
    answerGrumble(g, 'burger', false);
    goto(g, 12, 12);
    visit(g, 'burger');
    S(g).stalls.burger.owed = null;
    g.provide('s9.favor', () => 3);
    expect(offer(g, 'burger')).toMatchObject({ kind: 'grumble', why: 'favor' });
    expect(offer(g, 'drinks').kind).not.toBe('grumble');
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
