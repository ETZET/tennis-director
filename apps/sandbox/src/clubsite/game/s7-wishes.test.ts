import { describe, expect, it } from 'vitest';
import { CAST } from '../cast';
import type { CastPerson } from '../cast/types';
import { createGame, FEATURES, type Game } from './index';
import { actOf, fitOf, markWish, reasonOf, WISHES, waitingWord, wishKey } from './s7-catalog';
import {
  advance,
  arrived,
  canInvite,
  closeRep,
  dismiss,
  gainFor,
  gaveUp,
  greet,
  grumbleDue,
  hear,
  invite,
  meetPerson,
  PARTY_MAX,
  peekWish,
  portion,
  recognize,
  reloadParty,
  type S7State,
  SWAP_DAYS,
} from './s7-wishes';

const P = (id: string) => CAST.get(id) as CastPerson;
const s7 = (g: Game) => g.st<S7State>('s7');
const at = (g: Game, day: number, h: number) => g.setClock(day, h * 60);
/** 一个会员（有题、不在岗） */
const member = () => CAST.roster().find((p) => p.tier === 'named' && p.role === 'member' && p.age >= 18) as CastPerson;

describe('S7 他想做的事', () => {
  it('题库：每道题都有人想、句子不长、摊主不想吃自己的', () => {
    for (const w of WISHES) {
      expect(w.text.length).toBeLessThanOrEqual(8);
      expect(CAST.roster().some((p) => fitOf(w, p) > 0)).toBe(true);
      if (w.stall) expect(CAST.get(w.stall)).toBeTruthy();
      if (w.who) expect(CAST.get(w.who)).toBeTruthy();
    }
    expect(fitOf(WISHES.find((w) => w.id === 'taco')!, P('yusuf'))).toBe(0);
    // 每道题都有"为什么"那一句（不是光一句题目），按时间段换说法；岗位前等着的人按岗位叫
    for (const p of CAST.roster())
      for (const w of WISHES) {
        if (!fitOf(w, p)) continue;
        for (const m of [8 * 60, 15 * 60]) {
          const r = reasonOf(p, w, m);
          expect(r).not.toBe(w.text);
          expect(r.length).toBeLessThanOrEqual(18);
        }
      }
    expect(reasonOf(P('wendell'), WISHES[0], 8 * 60)).toMatch(/^刚开张/);
    expect(reasonOf(P('wendell'), WISHES[0], 15 * 60)).toMatch(/^卖了一上午/);
    expect(waitingWord(P('wendell'))).toBe('摊前在等');
    expect(waitingWord(P('rosa'))).toBe('场上在等');
  });

  it('点他：出一道题；3–7 件到满；同种子同结果', () => {
    const g1 = createGame(5, FEATURES);
    const g2 = createGame(5, FEATURES);
    at(g1, 1, 9);
    at(g2, 1, 9);
    const m = member();
    const v1 = hear(g1, m);
    const v2 = hear(g2, m);
    expect(v1.wish?.id).toBeTruthy();
    expect(v1.wish?.id).toBe(v2.wish?.id);
    expect(v1.goal).toBeGreaterThanOrEqual(3);
    expect(v1.goal).toBeLessThanOrEqual(7);
    expect(v1.cap).toBeGreaterThanOrEqual(1);
    expect(v1.cap).toBeLessThanOrEqual(3);
    // 再点一次：同一道题
    expect(hear(g1, m).wish?.id).toBe(v1.wish?.id);
  });

  it('黄圈只涨不退：中断了接着涨，第二天也接着', () => {
    const g = createGame(3, FEATURES);
    at(g, 1, 9);
    const m = member();
    const v = hear(g, m);
    expect(invite(g, m, true)).toBe(true);
    const w = v.wish!;
    const unit = w.kind === 'eat' ? 1 : w.need / 4;
    if (w.kind === 'eat') expect(portion(g, m.id, 5)).toBe(null);
    else expect(advance(g, m.id, unit, 5)).toBe(null);
    const p1 = peekWish(g, m.id)!.prog;
    expect(p1).toBeGreaterThan(0);
    dismiss(g, m.id, 'sent');
    // 不跟着就不涨，也不退
    expect(advance(g, m.id, 999, 5)).toBe(null);
    expect(peekWish(g, m.id)!.prog).toBe(p1);
    at(g, 1, 23);
    at(g, 2, 9);
    expect(hear(g, m).prog).toBe(p1);
    expect(hear(g, m).wish?.id).toBe(w.id);
  });

  it('做成一件：好感一截、换下一件；一天到限额就累；做满到 10', () => {
    const g = createGame(11, FEATURES);
    const m = member();
    let favor = m.favor0;
    let fulls = 0;
    let dones = 0;
    g.on('s7/full', () => fulls++);
    g.on('s7/wish-done', () => dones++);
    for (let day = 1; day <= 12 && !peekWish(g, m.id)?.full; day++) {
      at(g, day, 8);
      for (let k = 0; k < 4; k++) {
        const v = hear(g, m);
        if (!canInvite(g, m, true).ok) break;
        invite(g, m, true);
        let r = null;
        for (let i = 0; i < 20 && !r; i++) r = advance(g, m.id, 1000, favor);
        expect(r).toBeTruthy();
        favor = Math.min(10, favor + (r?.favor ?? 0));
        expect(r?.wish.id).toBe(v.wish?.id);
        if (r?.tired || r?.full) {
          expect(s7(g).party).not.toContain(m.id);
          break;
        }
        expect(r?.next).toBeTruthy();
      }
      const today = peekWish(g, m.id)!;
      expect(today.today).toBeLessThanOrEqual(3);
      at(g, day, 23);
    }
    const f = peekWish(g, m.id)!;
    expect(f.full).toBe(true);
    expect(fulls).toBe(1);
    expect(dones).toBe(f.goal);
    expect(favor).toBeCloseTo(10, 5);
    expect(canInvite(g, m, true).why).toBe('full');
    expect(gainFor(4, 0, 4)).toBe(1.5);
    expect(gainFor(8.7, 3, 4)).toBe(1.3);
  });

  it('最多 3 个人跟着；远远叫要先见过面；晚上不叫', () => {
    const g = createGame(2, FEATURES);
    at(g, 1, 10);
    const ppl = CAST.roster()
      .filter((p) => p.tier !== 'crowd' && p.role === 'member' && p.age >= 18)
      .slice(0, 6);
    let n = 0;
    for (const p of ppl) {
      hear(g, p);
      if (invite(g, p, true)) n++;
    }
    expect(n).toBe(PARTY_MAX);
    const x = ppl[5];
    expect(canInvite(g, x, true).why).toBe('party');
    dismiss(g, s7(g).party[0], 'sent');
    const y = CAST.roster().find((p) => p.tier === 'named' && p.role === 'vendor') as CastPerson;
    hear(g, y);
    expect(canInvite(g, y, false).why).toBe('unmet');
    meetPerson(g, y);
    expect(canInvite(g, y, false).ok).toBe(true);
    at(g, 1, 22.5);
    expect(canInvite(g, y, true).why).toBe('night');
  });

  it('叫走摊主：摊位关门（s7.away），收盘按营业时间结关门的分钟、扣声望、没进账', () => {
    const g = createGame(4, FEATURES);
    at(g, 1, 12);
    const y = P('yusuf');
    hear(g, y);
    meetPerson(g, y);
    const called: unknown[] = [];
    g.on('s7/called', (ev) => called.push(ev.data));
    expect(invite(g, y, false, 'clubfood')).toBe(true);
    expect(called[0]).toEqual({ who: 'yusuf', post: '塔可车', remote: true });
    const awayQ = g.query<(id: string) => boolean>('s7.away');
    expect(awayQ('yusuf')).toBe(true);
    at(g, 1, 12.5);
    // 摊前等着的两个客人放弃走了（一人一天只算一次）；岗位没关的人前面不算
    const m = member();
    expect(gaveUp(g, m.id, 'yusuf')).toBeLessThan(0);
    expect(gaveUp(g, m.id, 'yusuf')).toBe(0);
    expect(gaveUp(g, 'reg:1', 'yusuf')).toBeLessThan(0);
    expect(gaveUp(g, 'reg:2', 'bao')).toBe(0);
    dismiss(g, 'yusuf', 'sent');
    // 往回走的路上岗位还空着
    expect(awayQ('yusuf')).toBe(true);
    at(g, 1, 12 + 40 / 60);
    arrived(g, 'yusuf');
    expect(awayQ('yusuf')).toBe(false);
    const rep0 = g.s.rep;
    at(g, 1, 23);
    const line = g.s.lastClose?.lines.find((l) => l.key === 'closed.yusuf');
    expect(line?.amount).toBe(0);
    expect(line?.text).toContain('40 分钟');
    // 40 分钟 × 0.03 + 2 个扑空 × 0.2
    expect(closeRep(40, 2)).toBe(1.6);
    expect(g.s.rep).toBeCloseTo(rep0 - 1.6, 5);
    expect(s7(g).lastClosed).toEqual([{ text: '塔可车关了 40 分钟', rep: 1.6, lost: 2, money: 28 }]);
    expect(g.s.log.some((l) => l.key === 'closed' && l.who === 'yusuf' && l.text.includes('2 个客人'))).toBe(true);
    // 第二天摊主念叨一句，只一次
    expect(grumbleDue(g, 'yusuf')).toBe(false);
    at(g, 2, 9);
    expect(grumbleDue(g, 'yusuf')).toBe(true);
    expect(grumbleDue(g, 'yusuf')).toBe(false);
  });

  it('叫走的人到收盘还没回来：收盘结到 22:00；会员不算关门', () => {
    const g = createGame(4, FEATURES);
    at(g, 1, 21);
    const w = P('wendell');
    hear(g, w);
    invite(g, w, true, 'clubplaza');
    const m = member();
    hear(g, m);
    invite(g, m, true);
    expect(g.query<(id: string) => boolean>('s7.away')(m.id)).toBe(false);
    at(g, 1, 23);
    const line = g.s.lastClose?.lines.find((l) => l.key === 'closed.wendell');
    expect(line?.text).toContain('60 分钟');
    expect(s7(g).party).toEqual([]);
    expect(s7(g).away).toEqual({});
  });

  it('吃的：每份付钱；摊主被叫走就买不到', () => {
    const g = createGame(9, FEATURES);
    at(g, 1, 12);
    const m = member();
    // 找一个想吃塔可的人：直接把题设成塔可
    hear(g, m);
    s7(g).people[m.id].wish = 'taco';
    invite(g, m, true);
    const cash0 = g.s.cash;
    expect(portion(g, m.id, 5)).toBe(null);
    expect(g.s.cash).toBe(cash0 - 6);
    // 摊主递过东西 = 见过面
    expect(s7(g).people.yusuf?.met).toBe(true);
    const y = P('yusuf');
    hear(g, y);
    invite(g, y, true);
    expect(portion(g, m.id, 5)).toBe('closed');
    expect(g.s.cash).toBe(cash0 - 6);
    dismiss(g, 'yusuf', 'sent');
    arrived(g, 'yusuf');
    expect(portion(g, m.id, 5)).toBe(null);
    // 收盘：同一个人的几份并成一行
    at(g, 1, 23);
    const treats = g.s.lastClose?.lines.filter((l) => l.key === 'treat') ?? [];
    expect(treats.length).toBe(1);
    expect(treats[0].amount).toBe(-12);
  });

  it('11 天没碰过的题换一道；好朋友一天打一次招呼；读档把跟着的人送回去', () => {
    const g = createGame(6, FEATURES);
    at(g, 1, 9);
    const m = member();
    const w0 = hear(g, m).wish?.id;
    at(g, 1, 23);
    at(g, 1 + SWAP_DAYS, 9);
    const w1 = hear(g, m).wish?.id;
    expect(w1).toBeTruthy();
    expect(w1).not.toBe(w0);
    s7(g).people[m.id].full = true;
    expect(greet(g, m.id)).toBe(true);
    expect(greet(g, m.id)).toBe(false);
    const y = P('yusuf');
    hear(g, y);
    invite(g, y, true);
    const g2 = createGame(6, FEATURES, JSON.parse(g.save()));
    reloadParty(g2);
    expect(s7(g2).party).toEqual([]);
    expect(s7(g2).away).toEqual({});
  });

  it('review-3：想做的事是他头上的一句（关键词标红、≤ 12 字）；陪成两件以后路上有人认出总监（一天最多两个）', () => {
    for (const w of WISHES) {
      const k = wishKey(w);
      expect(k, w.id).toBeTruthy();
      expect(w.text).toContain(k as string);
      expect(markWish(w)).toContain(`*${k}*`);
      expect(markWish(w).replace(/\*/g, '').length).toBeLessThanOrEqual(12);
      expect(actOf(w).length).toBeLessThanOrEqual(3);
    }
    const g = createGame(8, FEATURES);
    at(g, 1, 9);
    const ms = CAST.roster().filter((p) => p.tier === 'named' && p.role === 'member' && p.age >= 18);
    const [a, b, c, d, e] = ms;
    // 陪成一件：还没人认得
    hear(g, a);
    invite(g, a, true);
    s7(g).people[a.id].prog = 0.99;
    s7(g).people[a.id].cap = 3;
    expect(advance(g, a.id, 999, 5)).toBeTruthy();
    expect(recognize(g, c.id)).toBe(null);
    hear(g, b);
    invite(g, b, true);
    s7(g).people[b.id].prog = 0.99;
    expect(advance(g, b.id, 999, 5)).toBeTruthy();
    dismiss(g, a.id, 'sent');
    dismiss(g, b.id, 'sent');
    // 两件了：路人认出，说的是最近一件别人的；被陪的人自己不说；同一个人一天只认一次；一天最多两个
    const r = recognize(g, c.id);
    expect(r?.who).toBe(b.id);
    expect(recognize(g, c.id)).toBe(null);
    expect(recognize(g, b.id)?.who).toBe(a.id);
    expect(recognize(g, d.id)).toBe(null);
    // 第二天又能认
    at(g, 1, 23);
    at(g, 2, 9);
    expect(recognize(g, e.id)).toBeTruthy();
    // 存档往返
    const g2 = createGame(8, FEATURES, JSON.parse(g.save()));
    expect(s7(g2).helped?.length).toBe(2);
  });
});
