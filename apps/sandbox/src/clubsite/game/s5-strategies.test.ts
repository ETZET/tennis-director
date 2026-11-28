// S5 巡查：三种打法的对照（review-2 第二节第 3 条）。三个机器人各玩 4 个游戏日（20 个种子取平均）：
//   一直开单：有违规就给违规最多的那个人开；一直放过：有违规就放过；看人下菜：认得每个人的性子（玩家攒下的认识），
//   挑组里开单最不亏的那个人开，或者在放过更划算时放过。三个机器人看到的都是真相（查证那一半另有测试），比的只是"开还是放、开谁"。
// 收益 = 巡查进出的钱（罚款 − 退场 + 带朋友 / 买课）+ 声望 × REP_VALUE。
// 声望 1 点 ≈ 岗位工钱 0.75%（core.repMult），一天几班 ≈ 300 → 每天 ≈ 2.3，按还要玩一阵折成 15。
import { describe, expect, it } from 'vitest';
import { createGame, FEATURES } from './index';
import {
  type Effect,
  FEE,
  groupDay,
  liable,
  pass,
  riskOf,
  type S5State,
  seen,
  ticket,
  unlocked,
  type Violation,
} from './s5-patrol';

const REP_VALUE = 15;
const DAYS = 4;
const SEEDS = 20;
/** 场景里每组是谁、谁在排队（和 clubwalk/game/patrol-groups.ts 对上：红土没人排队） */
const GROUPS: Record<string, { members: string[]; queue: string[] }> = {
  clay: { members: ['hector', 'carmen', 'bernice', 'al'], queue: [] },
  member: { members: ['marcus', 'hannah', 'brianna', 'raj'], queue: ['reg:24', 'reg:81', 'reg:33'] },
  pickle: { members: ['deb', 'curtis', 'tina', 'reg:59'], queue: ['reg:41'] },
};

type Bot = 'ticket' | 'pass' | 'read';
interface Score {
  value: number;
  cash: number;
  rep: number;
  tickets: number;
  passes: number;
  cancels: number;
  brings: number;
}

function play(bot: Bot, seed: number, only?: string): Score {
  const g = createGame(seed, FEATURES);
  const fav = new Map<string, number>();
  const favor = (id: string) => fav.get(id) ?? 5;
  const apply = (es: readonly Effect[]) => {
    for (const e of es) fav.set(e.who, Math.max(0, Math.min(10, favor(e.who) + e.delta)));
  };
  let cancels = 0;
  let brings = 0;
  g.on('s5/after', (e) => {
    if ((e.data as { kind: string }).kind === 'cancel') cancels++;
    else brings++;
  });
  g.setClock(1, 8 * 60);
  const cash0 = g.s.cash;
  const rep0 = g.s.rep;
  let tickets = 0;
  let passes = 0;
  const gids = only ? [only] : Object.keys(GROUPS);
  for (let d = 1; d <= DAYS; d++) {
    g.setClock(d, 8 * 60);
    for (const gid of gids) seen(g, gid, GROUPS[gid].members);
    g.setClock(d, 13 * 60);
    for (const gid of gids) {
      const gd = groupDay(g, gid);
      if (!gd) continue;
      const now = g.s.clock.minute;
      const un = unlocked(g.st<S5State>('s5').stage);
      const off = gd.members
        .map((id) => ({ id, items: un.filter((v) => liable(gd, v, now).includes(id)) as Violation[] }))
        .filter((p) => p.items.length);
      const ctx = { witnesses: GROUPS[gid].queue, favor };
      if (!off.length) {
        pass(g, gid, gd.members[0], ctx);
        continue;
      }
      let target = [...off].sort((a, b) => b.items.length - a.items.length)[0];
      let doTicket = bot === 'ticket';
      if (bot === 'read') {
        const worth = (p: (typeof off)[number]) =>
          p.items.reduce((a, v) => a + FEE[v], 0) - riskOf(p.id, favor(p.id), g).cancel;
        target = [...off].sort((a, b) => worth(b) - worth(a))[0];
        const spare =
          Math.max(0, ...off.map((p) => riskOf(p.id, favor(p.id), g).bring)) - (ctx.witnesses.length ? REP_VALUE : 0);
        doTicket = worth(target) >= spare;
      }
      if (doTicket) {
        tickets++;
        apply(ticket(g, gid, target.id, target.items, ctx).effects);
      } else {
        passes++;
        apply(pass(g, gid, target.id, ctx).effects);
      }
    }
    g.setClock(d, 23 * 60);
  }
  g.setClock(DAYS + 1, 7 * 60);
  const cash = g.s.cash - cash0;
  const rep = g.s.rep - rep0;
  return { value: cash + rep * REP_VALUE, cash, rep, tickets, passes, cancels, brings };
}

function avg(bot: Bot, only?: string): Score {
  const t: Score = { value: 0, cash: 0, rep: 0, tickets: 0, passes: 0, cancels: 0, brings: 0 };
  for (let s = 1; s <= SEEDS; s++) {
    const r = play(bot, s, only);
    for (const k of Object.keys(t) as (keyof Score)[]) t[k] += r[k] / SEEDS;
  }
  return t;
}

describe('S5 三种打法的对照（各 4 个游戏日）', () => {
  const A = avg('ticket');
  const B = avg('pass');
  const C = avg('read');

  it('一直开单和一直放过差不多（收益比 0.7–1.4），看人下菜明显最好', () => {
    const row = (n: string, s: Score) =>
      `${n} 收益 ${s.value.toFixed(0)} · 钱 ${s.cash.toFixed(0)} · 声望 ${s.rep.toFixed(1)} · 开 ${s.tickets.toFixed(1)} 放 ${s.passes.toFixed(1)} · 退场 ${s.cancels.toFixed(1)} 带人 ${s.brings.toFixed(1)}`;
    console.log([row('一直开单', A), row('一直放过', B), row('看人下菜', C)].join('\n'));
    const ratio = A.value / B.value;
    expect(ratio).toBeGreaterThanOrEqual(0.7);
    expect(ratio).toBeLessThanOrEqual(1.4);
    expect(C.value).toBeGreaterThan(1.25 * Math.max(A.value, B.value));
  });

  it('各有各的场面：红土（四个创始会员、没人排队）放过更好；会员场（三个人排队）开单更好', () => {
    const clayT = avg('ticket', 'clay');
    const clayP = avg('pass', 'clay');
    const memT = avg('ticket', 'member');
    const memP = avg('pass', 'member');
    console.log(
      `红土 开单 ${clayT.value.toFixed(0)} / 放过 ${clayP.value.toFixed(0)}；会员场 开单 ${memT.value.toFixed(0)} / 放过 ${memP.value.toFixed(0)}`,
    );
    expect(clayP.value).toBeGreaterThan(clayT.value);
    expect(memT.value).toBeGreaterThan(memP.value);
  });
});
