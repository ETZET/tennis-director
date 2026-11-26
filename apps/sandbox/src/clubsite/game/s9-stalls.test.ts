import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type Game } from './index';
import {
  answerGrumble,
  BAGS,
  COST,
  capOf,
  collect,
  dailyOf,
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
/** 跳到第 d 天的 h 点（一分钟一分钟喂，像演出那样） */
function goto(g: Game, d: number, h: number) {
  while (g.s.clock.day < d || g.s.clock.minute < h * 60) {
    const c = g.s.clock;
    if (c.day < d && c.minute >= 23 * 60 + 59) g.setClock(c.day + 1, 0);
    else g.setClock(c.day, Math.min(c.minute + 5, c.day < d ? 24 * 60 - 1 : h * 60));
  }
}

describe('S9 合伙摊位', () => {
  it('第一次入股有条件：斯凯 10 点前、达斯蒂好感 ≥ 6、温德尔来过两天', () => {
    const g = fresh({ dusty: 4 });
    goto(g, 1, 7);
    expect(offer(g, 'coffee').kind).toBe('invest');
    goto(g, 1, 10.5);
    expect(offer(g, 'coffee')).toMatchObject({ kind: 'need', want: 600 });
    goto(g, 1, 12);
    expect(offer(g, 'burger')).toMatchObject({ kind: 'need', have: 4, want: 6 });
    g.provide('s9.favor', () => 6.5);
    expect(offer(g, 'burger').kind).toBe('invest');
    expect(offer(g, 'drinks')).toMatchObject({ kind: 'need', have: 0, want: 2 });
    visit(g, 'drinks');
    expect(offer(g, 'drinks')).toMatchObject({ kind: 'need', have: 1 });
    goto(g, 2, 9);
    visit(g, 'drinks');
    expect(offer(g, 'drinks').kind).toBe('invest');
  });

  it('入股扣钱、记账、发事件；摊位只在摊主在岗时开', () => {
    const g = fresh();
    goto(g, 1, 7);
    const evs: unknown[] = [];
    g.on('s9/invest', (e) => evs.push(e.data));
    const cash = g.s.cash;
    const r = step(g, 'coffee');
    expect(r).toMatchObject({ ok: true, favor: 1 });
    expect(g.s.cash).toBe(cash - COST[1]);
    expect(evs).toEqual([{ stall: 'coffee', tier: 1 }]);
    expect(g.s.today.at(-1)?.amount).toBe(-COST[1]);
    expect(hoursOf('coffee')).toEqual([360, 840]);
    expect(isOpen(g, 'coffee')).toBe(true);
    goto(g, 1, 15);
    expect(isOpen(g, 'coffee')).toBe(false);
    expect(offer(g, 'coffee').kind).toBe('closed');
  });

  it('分成进钱柜、几天就满、满了不再进；收钱才进俱乐部的账', () => {
    const g = fresh();
    goto(g, 1, 6.1);
    step(g, 'coffee');
    goto(g, 1, 14);
    const day1 = S(g).stalls.coffee.box;
    // 一天的分成 ≈ dailyOf（客流 0.9–1.1）
    expect(day1).toBeGreaterThan(dailyOf('coffee', 1) * 0.85);
    expect(day1).toBeLessThan(dailyOf('coffee', 1) * 1.15);
    const cash = g.s.cash;
    let full = 0;
    g.on('s9/full', () => full++);
    goto(g, 4, 14);
    expect(g.s.cash).toBe(cash); // 没收就不进账
    const v = view(g, 'coffee');
    expect(v.full).toBe(true);
    expect(v.box).toBe(capOf('coffee', 1));
    expect(v.bags).toBe(BAGS);
    expect(full).toBe(1);
    expect(S(g).stalls.coffee.lost).toBeGreaterThan(0);
    // 收盘卡上有一行说明漏掉了
    goto(g, 4, 22.5);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'lost.coffee')).toBe(true);
    goto(g, 5, 8);
    let got = 0;
    g.on('s9/collect', (e) => {
      got = e.data?.coins as number;
    });
    const r = collect(g, 'coffee');
    expect(r.coins).toBe(capOf('coffee', 1));
    expect(got).toBe(r.coins);
    expect(r.favor).toBe(-0.5); // 满了一天多才来收
    expect(g.s.cash).toBe(cash + r.coins);
    expect(view(g, 'coffee').box).toBe(0);
  });

  it('被叫走（S7）的时候关门、不进钱', () => {
    const g = fresh();
    goto(g, 1, 7);
    step(g, 'coffee');
    let awayNow = true;
    g.provide('s7.away', (who: string) => awayNow && who === 'skye');
    expect(isOpen(g, 'coffee')).toBe(false);
    expect(g.query<(id: string) => boolean>('s9.open')('coffee')).toBe(false);
    const before = S(g).stalls.coffee.box;
    goto(g, 1, 9);
    expect(S(g).stalls.coffee.box).toBe(before);
    awayNow = false;
    goto(g, 1, 11);
    expect(S(g).stalls.coffee.box).toBeGreaterThan(before);
  });

  it('升级一天一次、要先收过一次钱；分成和钱柜跟着档位涨', () => {
    const g = fresh();
    goto(g, 1, 7);
    step(g, 'coffee');
    expect(offer(g, 'coffee')).toEqual({ kind: 'wait', why: 'today' });
    goto(g, 2, 8);
    expect(offer(g, 'coffee')).toEqual({ kind: 'wait', why: 'collect' });
    collect(g, 'coffee');
    const o = offer(g, 'coffee');
    expect(o).toMatchObject({ kind: 'upgrade', tier: 2, thing: 'sign', cost: COST[2] });
    expect(step(g, 'coffee').ok).toBe(true);
    expect(view(g, 'coffee').cap).toBe(capOf('coffee', 2));
    expect(capOf('coffee', 2)).toBeGreaterThan(capOf('coffee', 1));
    // 钱不够就不让
    g.s.cash = 10;
    goto(g, 3, 8);
    collect(g, 'coffee');
    expect(offer(g, 'coffee')).toMatchObject({ kind: 'upgrade', afford: false });
    expect(step(g, 'coffee').ok).toBe(false);
  });

  it('今天来过分成多；好感低时摊主嫌分成少，让一成或不让', () => {
    const a = fresh();
    const b = fresh();
    for (const g of [a, b]) {
      goto(g, 1, 6.1);
      step(g, 'coffee');
    }
    visit(a, 'coffee');
    goto(a, 1, 13);
    goto(b, 1, 13);
    expect(S(a).stalls.coffee.box).toBeGreaterThan(S(b).stalls.coffee.box * 1.2);

    const g = fresh({ skye: 3 });
    goto(g, 1, 7);
    // 入股前不嫌
    expect(offer(g, 'coffee').kind).toBe('invest');
    step(g, 'coffee');
    expect(offer(g, 'coffee')).toMatchObject({ kind: 'grumble', cut: 1, next: 0.9 });
    expect(answerGrumble(g, 'coffee', true).favor).toBe(1.5);
    expect(S(g).stalls.coffee.cut).toBe(0.9);
    // 一天只嫌一次
    expect(offer(g, 'coffee').kind).toBe('wait');
    goto(g, 2, 7);
    expect(offer(g, 'coffee').kind).toBe('grumble');
    expect(answerGrumble(g, 'coffee', false).favor).toBe(-0.5);
    expect(S(g).stalls.coffee.cut).toBe(0.9);
  });

  it('存档能往返，读档后查询照样有', () => {
    const g = fresh();
    goto(g, 1, 7);
    step(g, 'coffee');
    goto(g, 1, 9);
    const g2 = createGame(9, FEATURES, JSON.parse(g.save()));
    expect(S(g2).stalls.coffee.tier).toBe(1);
    g2.setClock(1, 9 * 60 + 1);
    expect(g2.query<(id: string) => boolean>('s9.open')('coffee')).toBe(true);
  });
});
