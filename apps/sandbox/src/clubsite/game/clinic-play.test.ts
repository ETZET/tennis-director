// 打法对照（docs/lab/2026-12-01-clinic-demo/sim.md 的表从这里来）：5 个种子 × 10 天，机器人照 clinic-play.md 那张表的打法看病。
// 跑出表：pnpm vitest run apps/sandbox/src/clubsite/game/clinic-play.test.ts（PLAYTABLE=1 打印 markdown 表）
import { describe, expect, it } from 'vitest';
import {
  advise,
  available,
  buildFloor2,
  buildRoom,
  CASE_BY_ID,
  CLINIC,
  type ClinicState,
  CURE_BY_ID,
  type CureId,
  candidates,
  deposit,
  FLOOR2_PRICE,
  type GiveHow,
  MIN,
  type ProbeId,
  probe,
  ROOM_DEFS,
  rooms,
  sleep,
  TEST_IDS,
  treat,
  visit,
  WAKE,
} from './clinic';
import { CLOSE_MIN, createGame } from './index';

/**
 * 打法 = 对话以后再查哪几样、给哪一样：
 *   direct 直接给（只对话）· look 只看（对话 + 看）· all 都测（能去的房间全去）· smart 看情况（还分不开才去平板说的那间）——
 *   这四种给的时候都先挑保守的（便宜、快）；build = 看情况 + 能治根就治根 + 第一天晚上建影像室、加盖二楼，攒够了建手术室。
 *   （不扩建时"能治根就治根"和看情况一样：占位表里能治根的只有改技术动作，它本来就是那几位唯一对的；手术要手术室。）
 * 给的时候在剩下还说得通的原因里随手挑一个（没学过经验的新手）。急病人关掉（另测）。
 */
type Style = 'direct' | 'look' | 'all' | 'smart' | 'build';
const STYLE_NAME: Record<Style, string> = {
  direct: '直接给（只对话）',
  look: '只看（对话 + 看）',
  all: '都测（能去的房间全去）',
  smart: '看情况（分不开才去平板说的那间）',
  build: '看情况 + 治根 + 扩建（影像室、二楼、手术室）',
};

const HOW_MIN: Record<GiveHow, number> = {
  stringer: MIN.stringer,
  racket: MIN.fetch,
  hand: MIN.fetch,
  bed: MIN.bed,
  say: MIN.say,
  yard: MIN.yard,
  surgery: MIN.surgery,
};

function runStyle(style: Style, seed: number, days = 10) {
  const g = createGame(seed, [CLINIC]);
  const s = g.st<ClinicState>('clinic');
  s.urgentAt = 0;
  let favor = 0;
  let busy = 0;
  let built = 0;
  g.on('core/dawn', () => {
    s.urgentAt = 0;
  });
  g.on('*', (e) => {
    if (e.f !== 'clinic') return;
    const f = e.data?.favor;
    if (typeof f === 'number' && e.type !== 'give') favor += f;
    if (e.type === 'give') favor += f as number;
    if (e.type === 'build') built += e.data?.price as number;
  });
  const pick = g.rng('bot');
  const cash0 = g.s.cash;
  let job: { until: number; then: () => void } | null = null;
  let now = 0;
  const wait = (min: number, then: () => void) => {
    busy += min;
    job = { until: now + min, then };
  };
  const cureFor = (ids: readonly CureId[]): CureId => {
    const av = available(g).cures;
    const c = CASE_BY_ID[ids[Math.floor(pick() * ids.length) % ids.length]];
    const quick = c.quick && av.includes(c.quick) ? c.quick : undefined;
    const root = c.root && av.includes(c.root) ? c.root : undefined;
    return (style === 'build' ? (root ?? quick) : (quick ?? root)) ?? 'rest';
  };
  const treatNow = (n: number) => {
    const av = available(g);
    const plan: ProbeId[] = ['talk'];
    if (style !== 'direct') plan.push('look');
    if (style === 'all') plan.push(...TEST_IDS.filter((t) => av.probes.includes(t)));
    const cost = (p: ProbeId) =>
      p === 'talk' ? MIN.talk : p === 'look' ? MIN.look : p === 'xray' ? MIN.xray : MIN.test;
    const stepAt = (i: number): void => {
      const v = visit(g);
      if (!v || v.n !== n) return;
      if (i < plan.length) {
        const p = plan[i];
        wait(cost(p), () => {
          if (visit(g)?.n !== n) return;
          probe(g, p);
          stepAt(i + 1);
        });
        return;
      }
      if (style === 'smart' || style === 'build') {
        const a = advise({ ...v, entered: [...v.seen] }, available(g));
        if (!a.settled && a.step && a.step !== 'talk' && a.step !== 'look') {
          const p = a.step;
          wait(cost(p), () => {
            if (visit(g)?.n !== n) return;
            probe(g, p);
            stepAt(i);
          });
          return;
        }
      }
      const gv = cureFor(candidates(v, available(g)).map((c) => c.id));
      wait(HOW_MIN[CURE_BY_ID[gv]?.how ?? 'say'], () => {
        if (visit(g)?.n !== n) return;
        treat(g, gv);
      });
    };
    stepAt(0);
  };
  const tryBuild = () => {
    const b = rooms(g);
    if (b.slots.a.show === 'empty' && g.s.cash >= ROOM_DEFS.xray.price) buildRoom(g, 'a', 'xray');
    if (b.floor2 === 'none' && g.s.cash >= FLOOR2_PRICE) buildFloor2(g);
    if (b.floor2 === 'open' && b.slots.c.show === 'empty' && g.s.cash >= ROOM_DEFS.surgery.price)
      buildRoom(g, 'c', 'surgery');
  };
  for (let day = 1; day <= days; day++) {
    for (let m = WAKE; m < CLOSE_MIN; m++) {
      now = day * 1440 + m;
      g.setClock(day, m);
      if (style === 'build' && m === 18 * 60) {
        deposit(g);
        tryBuild();
      }
      if (job && now >= (job as { until: number }).until) {
        const j: { then: () => void } = job;
        job = null;
        j.then();
      }
      if (job) continue;
      const v = visit(g);
      if (!v || v.seen.length) continue;
      treatNow(v.n);
    }
    deposit(g);
    job = null;
    sleep(g);
  }
  const st = s.stats;
  return {
    came: st.first + st.relapse + st.new + st.comeback,
    first: st.first,
    relapse: st.relapse,
    back: st.new,
    comeback: st.comeback,
    lost: st.left,
    right: s.right,
    wrong: s.wrong,
    hurt: s.hurt,
    cash: g.s.cash - cash0,
    built,
    favor: Math.round(favor * 10) / 10,
    busy,
  };
}

const SEEDS = [3, 7, 11, 19, 23];
function avgStyle(style: Style, days = 10) {
  const rs = SEEDS.map((seed) => runStyle(style, seed, days));
  const keys = Object.keys(rs[0]) as (keyof (typeof rs)[number])[];
  const out = {} as Record<keyof (typeof rs)[number], number>;
  for (const k of keys) out[k] = Math.round((rs.reduce((a, r) => a + r[k], 0) / rs.length) * 10) / 10;
  return out;
}

describe('门诊 打法对照：5 个种子 × 10 天', () => {
  it('查得越多给得越准；都测的代价是总监的时间和等不及走掉的人；看情况最好；扩建能用上 X 光和手术', () => {
    const r = {} as Record<Style, ReturnType<typeof avgStyle>>;
    for (const st of Object.keys(STYLE_NAME) as Style[]) r[st] = avgStyle(st);
    if (process.env.PLAYTABLE) {
      const head =
        '| 打法 | 进门 | 其中：第一次 / 又犯了 / 带新毛病 / 复诊 | 走掉 | 给对 | 给错 | 弄伤 | 钱（含扩建） | 扩建花的 | 好感合计 | 总监花的分钟 |';
      const rows = (Object.keys(STYLE_NAME) as Style[]).map((k) => {
        const x = r[k];
        return `| ${STYLE_NAME[k]} | ${x.came} | ${x.first} / ${x.relapse} / ${x.back} / ${x.comeback} | ${x.lost} | ${x.right} | ${x.wrong} | ${x.hurt} | ${x.cash} | ${x.built} | ${x.favor} | ${x.busy} |`;
      });
      console.log([head, `|${' --- |'.repeat(12)}`, ...rows].join('\n'));
    }
    const { direct, look, all, smart, build } = r;
    // 一天 4–6 位：10 天 40–60 位（回来的人也在里面）
    for (const x of Object.values(r)) {
      expect(x.came).toBeGreaterThanOrEqual(40);
      expect(x.came).toBeLessThanOrEqual(60);
    }
    // 给错：直接给 > 只看 > 都测 = 看情况 = 0（全查一遍一定分得出来）
    expect(direct.wrong).toBeGreaterThan(look.wrong + 2);
    expect(look.wrong).toBeGreaterThan(all.wrong);
    expect(all.wrong).toBe(0);
    expect(smart.wrong).toBe(0);
    // 给错的回来复诊
    expect(direct.comeback).toBeGreaterThan(look.comeback);
    // 收益分得出高低
    expect(look.cash).toBeGreaterThan(direct.cash);
    expect(look.favor).toBeGreaterThan(direct.favor);
    // 都测的代价：时间是只看的两倍以上、等不及走掉的人多
    expect(all.busy).toBeGreaterThan(look.busy * 2);
    expect(all.lost).toBeGreaterThan(look.lost);
    // 看情况：钱、好感都比只看和都测好
    expect(smart.cash).toBeGreaterThan(look.cash);
    expect(smart.cash).toBeGreaterThan(all.cash);
    expect(smart.favor).toBeGreaterThan(all.favor);
    // 保守的过几天又犯（回来再付一次钱）；扩建以后能治根（手术），又犯的少了，但要花时间、花钱建
    expect(smart.relapse).toBeGreaterThan(0);
    expect(build.relapse).toBeLessThan(smart.relapse);
    expect(build.busy).toBeGreaterThan(smart.busy);
    expect(build.built).toBeGreaterThan(0);
    expect(build.wrong).toBe(0);
  });
});
