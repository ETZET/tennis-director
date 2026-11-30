// 前台一班（DESK-VISTA）的纯逻辑：一波人、签 / 递 / 让他走、台面的东西、订场表、失物箱、寄存架、第二天来访，
// 和 review-2 第二节第 3 条的对照（两种做法：每个都看一眼 vs 看得到就办，4 个游戏日）。
import { describe, expect, it } from 'vitest';
import type { Game } from './core';
import * as F from './front';
import { createGame, VISTA_FEATURES } from './index';
import type { ChoreKind } from './types';

const at = (g: Game, day: number, h: number, m = 0) => g.setClock(day, h * 60 + m);
const chore = (g: Game, kind: ChoreKind, n = 1) => g.emit({ f: 'core', type: 'chore', data: { kind, n } });

describe('一波人', () => {
  it('7:00 来一波（早上签到、毛巾、行李、订场各至少一个），走到柜台排进队里', () => {
    const g = createGame(3, VISTA_FEATURES);
    at(g, 1, 7, 0);
    const w = F.wave(g);
    expect(w?.kind).toBe('am');
    const needs = w?.guests.map((x) => x.need) ?? [];
    for (const n of ['sign', 'towel', 'bag', 'book'] as const) expect(needs).toContain(n);
    expect(F.front(g)).toBeNull();
    at(g, 1, 7, F.WALK);
    expect(F.front(g)?.state).toBe('queue');
  });
  it('递对了：他拿着走、顺手签上；递错了："……"，东西还在；签到本上签了别的事的人：签了就走，要的没拿到', () => {
    const g = createGame(4, VISTA_FEATURES);
    at(g, 1, 6, 50);
    F.spawnWave(g, { kind: 'am', needs: ['towel', 'water', 'sign'] });
    at(g, 1, 7, 30);
    const [a, b, c] = F.guests(g);
    expect(F.give(g, a.n, 'cup')).toBe('wrong');
    expect(F.stock(g).cups).toBe(1);
    expect(F.give(g, a.n, 'towel')).toBe('ok');
    expect(a.met && a.signed).toBe(true);
    expect(F.stock(g).towels).toBe(0);
    expect(F.give(g, b.n, 'towel')).toBe('');
    expect(F.sign(g, b.n)).toBe(true);
    expect(b.met).toBe(false);
    expect(F.sign(g, c.n)).toBe(true);
    expect(c.met).toBe(true);
  });
  it('订场：给了空的那块收场费；撞了 / 场不对第二天来说、撞了退场费', () => {
    const g = createGame(5, VISTA_FEATURES);
    at(g, 1, 6, 50);
    F.spawnWave(g, { kind: 'am', needs: ['book', 'book'] });
    at(g, 1, 7, 40);
    const [a, b] = F.guests(g);
    a.kid = false;
    b.kid = false;
    const grid = F.grid(g);
    const free = (['1', '2', '3', '4'] as const).find((c) => !grid[c]);
    const taken = (['1', '2', '3', '4'] as const).find((c) => grid[c]);
    expect(free && taken).toBeTruthy();
    const c0 = g.s.cash;
    expect(F.give(g, a.n, 'court', free)).toBe('ok');
    expect(a.met).toBe(true);
    expect(F.give(g, b.n, 'court', taken)).toBe('ok');
    expect(b.met).toBe(false);
    expect(g.s.cash).toBe(c0 + 2 * F.COURT_FEE);
    // 第二天：撞了的那位来说、退场费
    const visits: string[] = [];
    g.on('front/visit', (e) => visits.push(`${e.data?.who}:${e.data?.what}`));
    at(g, 2, 6, 0);
    expect(visits).toContain(`${b.who}:clash`);
    expect(g.s.lastClose).toBeTruthy();
    expect(g.s.today.some((l) => l.key === 'refund' && l.amount === -F.COURT_FEE)).toBe(true);
  });
  it('找东西：箱子里同一种东西两个颜色，他的那件 = 他衣服的颜色', () => {
    const g = createGame(6, VISTA_FEATURES);
    at(g, 1, 6, 50);
    F.spawnWave(g, { kind: 'am', needs: ['lost'] });
    at(g, 1, 7, 30);
    const x = F.guests(g)[0];
    const mine = F.box(g).find((b) => b.id === x.lost);
    expect(mine?.color).toBe(F.shirtOf(x.who));
    const decoy = F.box(g).find((b) => b.kind === mine?.kind && b.id !== mine?.id);
    expect(decoy && decoy.color !== mine?.color).toBe(true);
    expect(F.give(g, x.n, 'lost', decoy?.id)).toBe('wrong');
    expect(F.give(g, x.n, 'lost', mine?.id)).toBe('ok');
  });
  it('寄行李：寄存牌递过去，箱子放在柜台边；收盘还没进架子的，第二天他来说', () => {
    const g = createGame(7, VISTA_FEATURES);
    at(g, 1, 6, 50);
    F.spawnWave(g, { kind: 'am', needs: ['bag', 'bag'] });
    at(g, 1, 7, 40);
    const [a, b] = F.guests(g);
    expect(F.give(g, a.n, 'claim')).toBe('ok');
    expect(F.give(g, b.n, 'claim')).toBe('ok');
    expect(F.storeBag(g)).toBe(a.n);
    const visits: string[] = [];
    g.on('front/visit', (e) => visits.push(`${e.data?.who}:${e.data?.what}`));
    at(g, 2, 6, 0);
    expect(visits).toEqual([`${b.who}:loose`]);
  });
  it('等烦了自己签了走（不扣钱）；高峰没人管：日志一行（准则 5）', () => {
    const g = createGame(8, VISTA_FEATURES);
    const cash = g.s.cash;
    at(g, 1, 7, 0);
    at(g, 1, 10, 0);
    expect(F.guests(g).every((x) => x.state === 'gone' && x.how === 'self')).toBe(true);
    expect(F.wave(g)?.over).toBe(true);
    expect(g.s.cash).toBe(cash);
    expect(g.s.log.some((l) => l.key === 'miss.desk')).toBe(true);
  });
  it('一班：总监站进柜台开班，这一波办完就收班（S1 的完成小块按星给钱）', () => {
    const g = createGame(9, VISTA_FEATURES);
    at(g, 1, 6, 50);
    F.spawnWave(g, { kind: 'am', needs: ['sign', 'sign', 'sign', 'towel'] });
    at(g, 1, 7, 0);
    expect(F.startShift(g)).toBe(true);
    at(g, 1, 7, 40);
    let ended: Record<string, unknown> | null = null;
    g.on('s1/shift-end', (e) => {
      ended = e.data ?? null;
    });
    for (const x of F.guests(g)) {
      if (x.need === 'towel') F.give(g, x.n, 'towel');
      else F.sign(g, x.n);
    }
    at(g, 1, 7, 41);
    expect(ended).toMatchObject({ post: 'desk', stars: 3 });
  });
  it('熟练：大毛巾车一摞 5 条；自助签到机替只签到的人签；存档能 JSON 往返', () => {
    const g = createGame(10, VISTA_FEATURES);
    chore(g, 'desk.towel', 5);
    chore(g, 'desk.checkin', 60);
    at(g, 1, 6, 50);
    F.spawnWave(g, { kind: 'am', needs: ['towel', 'sign', 'sign'] });
    expect(F.takeTowels(g)).toBe(F.ARMFUL_BIG);
    at(g, 1, 7, 40);
    expect(F.guests(g).filter((x) => x.how === 'kiosk').length).toBe(2);
    const back = createGame(10, VISTA_FEATURES, JSON.parse(g.save()));
    expect(F.guests(back).length).toBe(3);
  });
});

// ── 对照（review-2 第二节第 3 条）：每个都看一眼 vs 看得到就办 ──────────────────────────
//
// 时间按演出里量的（游戏分钟 ≈ 真实秒）：对话 1、看（全身像那一幕）3、签 2、递（柜台那一幕）2、毛巾车拿一摞 5、
// 水站接一托盘 6、预约电脑 + 挂板拿牌 5、失物箱 4、寄存架放一件 3（波后）。
// 看得到就办：世界里看得出的只有拖着的箱子、跟着的孩子 / 球友；冒汗的和拿空瓶的都像"刚打完球"，台面上有什么先递什么；
// 来找东西的人看着和来签到的一样，签了就走。每个都看一眼：每位先对话 + 看，看完不会递错。
const COST = { talk: 1, look: 3, sign: 2, give: 2, towels: 5, cups: 6, court: 5, lost: 4, store: 3 };

function playWave(g: Game, day: number, h: number, style: 'look' | 'quick', needs?: F.Need[], offs?: number[]) {
  at(g, day, h - 1, 59);
  if (needs) F.spawnWave(g, { kind: h < 12 ? 'am' : 'pm', needs, offs });
  at(g, day, h, 0);
  F.startShift(g);
  let t = h * 60;
  let coins = 0;
  const off = g.on('s1/shift-end', (e) => {
    coins += (e.data?.coins as number) ?? 0;
  });
  const fees0 = g.s.today.filter((l) => l.key === 'court').reduce((a, l) => a + l.amount, 0);
  const spend = (m: number) => {
    t += m;
    at(g, day, Math.floor(t / 60), t % 60);
  };
  for (let guard = 0; guard < 400 && !F.wave(g)?.over; guard++) {
    const x = F.front(g);
    if (!x) {
      spend(1);
      continue;
    }
    const n = x.n;
    const alive = () => F.guest(g, n)?.state === 'queue';
    const giveIt = (item: F.Give, arg?: string | number) => {
      spend(COST.give);
      return alive() ? F.give(g, n, item, arg) : '';
    };
    const fetch = (item: 'towel' | 'cup') => {
      if (item === 'towel' && F.stock(g).towels <= 0) {
        spend(COST.towels);
        F.takeTowels(g);
      }
      if (item === 'cup' && F.stock(g).cups <= 0) {
        spend(COST.cups);
        F.fillCups(g);
      }
    };
    let need: F.Need | 'hot' | 'plain';
    if (style === 'look') {
      spend(COST.talk + COST.look);
      if (!alive()) continue;
      need = x.need;
    } else {
      // 世界里看得出的：箱子、孩子 / 球友；冒汗 / 空瓶都像刚打完球；找东西的看着像来签到的
      need =
        x.need === 'bag' || x.need === 'book' ? x.need : x.need === 'towel' || x.need === 'water' ? 'hot' : 'plain';
    }
    if (need === 'sign' || need === 'plain') {
      spend(COST.sign);
      if (alive()) F.sign(g, n);
    } else if (need === 'towel' || need === 'water') {
      const it = need === 'towel' ? 'towel' : 'cup';
      fetch(it);
      giveIt(it);
    } else if (need === 'hot') {
      // 台面上有什么先递什么；不对再换另一样
      const first = F.stock(g).towels > 0 ? 'towel' : F.stock(g).cups > 0 ? 'cup' : 'towel';
      fetch(first);
      if (giveIt(first) === 'wrong') {
        const other = first === 'towel' ? 'cup' : 'towel';
        fetch(other);
        giveIt(other);
      }
    } else if (need === 'bag') giveIt('claim');
    else if (need === 'book') {
      spend(COST.court);
      const grid = F.grid(g);
      const c = x.kid ? 'K' : (['1', '2', '3', '4'] as const).find((k) => !grid[k]);
      giveIt('court', c);
    } else if (need === 'lost') {
      spend(COST.lost);
      giveIt('lost', x.lost);
    }
  }
  // 波后：柜台边的箱子放进架子
  while (F.storeBag(g) != null) spend(COST.store);
  off();
  const fees = g.s.today.filter((l) => l.key === 'court').reduce((a, l) => a + l.amount, 0) - fees0;
  const gs = F.guests(g);
  return {
    coins: coins + fees,
    met: gs.filter((x) => x.need !== 'sign' && x.met).length,
    left: gs.filter((x) => x.how === 'self').length,
    wrong: gs.reduce((a, x) => a + x.wrong, 0),
  };
}

/** 4 个游戏日、每天两波（早上照表、傍晚照表；big = 傍晚换成人多的一波：一车 12 位一起到） */
function play4(style: 'look' | 'quick', o: { big?: boolean; seed?: number } = {}) {
  const g = createGame(o.seed ?? 31, VISTA_FEATURES);
  const sum = { coins: 0, met: 0, left: 0, wrong: 0 };
  for (let day = 1; day <= 4; day++) {
    for (const h of [7, 17]) {
      // 人多的一波：一辆接驳车十二个人一起下来
      const big = o.big && h === 17;
      const needs: F.Need[] | undefined = big
        ? ['sign', 'towel', 'water', 'towel', 'sign', 'book', 'water', 'sign', 'lost', 'towel', 'sign', 'water']
        : undefined;
      const r = playWave(g, day, h, style, needs, big ? [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5] : undefined);
      sum.coins += r.coins;
      sum.met += r.met;
      sum.left += r.left;
      sum.wrong += r.wrong;
    }
    at(g, day, 23, 0);
  }
  // 第二天退的场费
  return sum;
}

describe('对照：每个都看一眼 vs 看得到就办（4 个游戏日、每天两波）', () => {
  const look = play4('look');
  const quick = play4('quick');
  const lookBig = play4('look', { big: true });
  const quickBig = play4('quick', { big: true });
  it('收益比在 0.7–1.4 之间；照表的波（有找东西的、冒汗的和拿空瓶的分不清）看一眼的好，人多的波看得到就办的好', () => {
    for (const [a, b] of [
      [look.coins, quick.coins],
      [lookBig.coins, quickBig.coins],
    ]) {
      expect(a / b).toBeGreaterThan(0.7);
      expect(a / b).toBeLessThan(1.4);
    }
    expect(look.coins).toBeGreaterThan(quick.coins);
    expect(quickBig.coins).toBeGreaterThan(lookBig.coins);
    expect(look.wrong).toBe(0);
    expect(quick.met).toBeLessThan(look.met);
  });
  it('表（写进 desk-vista.md）', () => {
    expect({ look, quick, lookBig, quickBig }).toMatchInlineSnapshot(`
      {
        "look": {
          "coins": 1237,
          "left": 0,
          "met": 40,
          "wrong": 0,
        },
        "lookBig": {
          "coins": 984,
          "left": 12,
          "met": 43,
          "wrong": 0,
        },
        "quick": {
          "coins": 1048,
          "left": 0,
          "met": 32,
          "wrong": 5,
        },
        "quickBig": {
          "coins": 1142,
          "left": 0,
          "met": 44,
          "wrong": 13,
        },
      }
    `);
  });
});
