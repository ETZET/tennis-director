// 打法对照（docs/lab/2026-12-01-clinic-demo/sim.md 的表从这里来）：5 个种子 × 10 天，机器人照 clinic-play.md 那张表的打法看病。
// 跑出表：PLAYTABLE=1 pnpm vitest run apps/sandbox/src/clubsite/game/clinic-play.test.ts --silent=false（打印 markdown 表）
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
  isNeed,
  MIN,
  type ProbeId,
  probe,
  ROOM_DEFS,
  type RoomKind,
  relapseOf,
  rightCures,
  rooms,
  sleep,
  TEST_IDS,
  treat,
  visit,
  WAKE,
  waiting,
} from './clinic';
import { CLOSE_MIN, createGame } from './index';

/**
 * 打法 = 对话以后再查哪几样、给哪一样：
 *   direct 直接给（只对话）· look 只看（对话 + 看全身）· all 都测（推近 + 能去的房间全去）· smart 看情况（还分不开才去平板说的那一处）——
 *   这四种给的时候都先挑保守的（便宜、快）。
 *   root 看情况 + 能断根就断根（后院上课、换手胶、一句话；不扩建）。
 *   surgeon 开刀派：看情况 + 第一天晚上建影像室、加盖二楼，攒够了建手术室；卡了东西的拍片 + 开刀，别的能断根就断根。
 *   nurture 养人派：看情况 + 第一天晚上建小厨房、安静室；给保守的里管得最久的那样（小厨房、安静室的）。
 *   quick 只发保守（第 4 轮）：看情况 + 算上走路（×1.3，和正常玩一个速度）+ 不扩建，能给保守就给保守（smart 也是能保守就保守，只是不算走路）。
 *   normal 正常玩：看情况 + 算上走路（×1.3）+ 攒够就建；平常给保守的，同一个毛病又犯了回来的（身上带着用坏的东西）、候诊椅上没人等时就断根，
 *     手术室开了"卡了东西"的就开刀。
 * 给的时候在剩下还说得通的原因里随手挑一个（没学过经验的新手）。急病人关掉（另测）。
 * 治不了（纯层的 need）：没片子 → 先去拍（45 分钟）再开；今天开过一台 / 后院有人 → 改给保守的。
 * 机器人问平板时不带 hinted（第 4 轮平板同一对只指一次路）：算作玩家记住了上回去的是哪儿。
 */
type Style = 'direct' | 'look' | 'all' | 'smart' | 'root' | 'surgeon' | 'nurture' | 'quick' | 'normal';
const STYLE_NAME: Record<Style, string> = {
  direct: '直接给（只对话）',
  look: '只看（对话 + 看全身）',
  all: '都测（推近 + 能去的房间全去）',
  smart: '看情况（分不开才去平板说的那一处；能保守就保守）',
  root: '看情况 + 能断根就断根（不扩建）',
  surgeon: '开刀派：影像室 + 二楼 + 手术室',
  nurture: '养人派：小厨房 + 安静室',
  quick: '只发保守：看情况 + 算上走路（×1.3）+ 不扩建',
  normal: '正常玩：看情况 + 算上走路（×1.3）+ 又犯了的断根 + 攒够就建（影像室 → 二楼 → 手术室）',
};

const HOW_MIN: Record<GiveHow, number> = {
  stringer: MIN.stringer,
  racket: MIN.fetch,
  hand: MIN.fetch,
  bed: MIN.bed,
  say: MIN.say,
  yard: MIN.yard,
  surgery: MIN.surgery,
  kitchen: MIN.kitchen,
  quiet: MIN.quiet,
};

function runStyle(style: Style, seed: number, days = 10) {
  const g = createGame(seed, [CLINIC]);
  const s = g.st<ClinicState>('clinic');
  s.urgentAt = 0;
  let favor = 0;
  let busy = 0;
  let built = 0;
  let ops = 0;
  let lessons = 0;
  let waits = 0;
  let gone = 0;
  let halves = 0;
  let chequeSum = 0;
  let paid = 0;
  const buildDays: number[] = [];
  const needs: Record<string, number> = { film: 0, bed: 0, yard: 0 };
  g.on('core/dawn', () => {
    s.urgentAt = 0;
  });
  g.on('*', (e) => {
    if (e.f !== 'clinic') return;
    const f = e.data?.favor;
    if (typeof f === 'number') favor += f;
    if (e.type === 'build') {
      built += e.data?.price as number;
      buildDays.push(g.s.clock.day);
    }
    if (e.type === 'wait-room') waits++;
    if (e.type === 'gone') gone++;
    if (e.type === 'give' && e.data?.half) halves++;
    if (e.type === 'give' && (e.data?.cheque as number) > 0) {
      chequeSum += e.data?.cheque as number;
      paid++;
    }
    if (e.type === 'give' && e.data?.give === 'surgery') ops++;
    if (e.type === 'give' && e.data?.give === 'lesson') lessons++;
    if (e.type === 'need') needs[e.data?.need as string]++;
  });
  const pick = g.rng('bot');
  const cash0 = g.s.cash;
  let job: { until: number; then: () => void } | null = null;
  let now = 0;
  /** 正常玩、只发保守：每一步算上走路（judge-r1 量的走路占 41–61% → 第 3 轮按 ×2；judge-r2 量的约 21–22% → 第 4 轮按 ×1.3；SLOW=2 可以重跑） */
  const SLOW = style === 'normal' || style === 'quick' ? Number(process.env.SLOW ?? 1.3) : 1;
  const wait = (min: number, then: () => void) => {
    busy += min * SLOW;
    job = { until: now + min * SLOW, then };
  };
  const rootStyle = style === 'root' || style === 'surgeon';
  /** 正常玩：同一个毛病又犯了回来的就断根 */
  const rootFirstNow = () => rootStyle || (style === 'normal' && (visit(g)?.fed ?? 0) >= 1 && waiting(g).length === 0);
  /** 给哪一样：quick（保守）/ root（断根）/ 管得最久的保守；except = 刚才治不了的那几样 */
  const cureFor = (ids: readonly string[], except: readonly CureId[] = []): CureId => {
    const av = available(g).cures.filter((x) => !except.includes(x));
    const c = CASE_BY_ID[ids[Math.floor(pick() * ids.length) % ids.length]];
    const ok = rightCures(c).filter((x) => av.includes(x));
    const quicks = ok.filter((x) => CURE_BY_ID[x].kind === 'quick');
    const roots = ok.filter((x) => CURE_BY_ID[x].kind === 'root');
    if (style === 'nurture') {
      const best = [...quicks].sort((a, b) => (relapseOf(c, b) ?? 0) - (relapseOf(c, a) ?? 0))[0];
      return best ?? roots[0] ?? '';
    }
    const quick = c.quick && quicks.includes(c.quick) ? c.quick : quicks[0];
    // 正常玩：平常给保守的，手术室开了"卡了东西"的就开刀
    if (style === 'normal' && roots.includes('surgery')) return 'surgery';
    return (rootFirstNow() ? (roots[0] ?? quick) : (quick ?? roots[0])) ?? '';
  };
  const cost = (p: ProbeId) =>
    p === 'talk' ? MIN.talk : p === 'look' ? MIN.look : p === 'zoom' ? MIN.zoom : p === 'xray' ? MIN.xray : MIN.test;
  const treatNow = (n: number) => {
    const av = available(g);
    const plan: ProbeId[] = ['talk'];
    if (style !== 'direct') plan.push('look');
    if (style === 'all') plan.push(...TEST_IDS.filter((t) => av.probes.includes(t)));
    const give = (ids: string[], except: CureId[] = []) => {
      const gv = cureFor(ids, except);
      if (!gv) return;
      wait(HOW_MIN[CURE_BY_ID[gv]?.how ?? 'say'], () => {
        if (visit(g)?.n !== n) return;
        const r = treat(g, gv);
        if (!isNeed(r)) return;
        // 没片子：先去拍再开；开过一台 / 后院有人：改给别的
        if (r.need === 'film')
          wait(MIN.xray, () => {
            if (visit(g)?.n !== n) return;
            probe(g, 'xray');
            const again = treat(g, gv);
            if (isNeed(again)) give(ids, [gv]);
          });
        else give(ids, [...except, gv]);
      });
    };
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
      if (style !== 'direct' && style !== 'look' && style !== 'all') {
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
      give(candidates(v, available(g)).map((c) => c.id));
    };
    stepAt(0);
  };
  const want: Record<Style, RoomKind[]> = {
    direct: [],
    look: [],
    all: [],
    smart: [],
    root: [],
    surgeon: ['xray', 'surgery'],
    nurture: ['kitchen', 'quiet'],
    quick: [],
    normal: ['xray', 'surgery'],
  };
  const tryBuild = () => {
    const b = rooms(g);
    const w = want[style];
    const ground = w.filter((k) => k !== 'surgery');
    for (const [i, k] of ground.entries()) {
      const slot = i ? 'b' : 'a';
      if (b.slots[slot].show === 'empty' && g.s.cash >= ROOM_DEFS[k].price) buildRoom(g, slot, k);
    }
    if (w.includes('surgery')) {
      if (b.floor2 === 'none' && g.s.cash >= FLOOR2_PRICE) buildFloor2(g);
      if (b.floor2 === 'open' && b.slots.c.show === 'empty' && g.s.cash >= ROOM_DEFS.surgery.price)
        buildRoom(g, 'c', 'surgery');
    }
  };
  for (let day = 1; day <= days; day++) {
    for (let m = WAKE; m < CLOSE_MIN; m++) {
      now = day * 1440 + m;
      g.setClock(day, m);
      if (m === 18 * 60 && want[style].length) {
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
  const out = {
    came: st.first + st.relapse + st.new + st.comeback + st.course + st.room,
    first: st.first,
    relapse: st.relapse,
    back: st.new,
    comeback: st.comeback,
    course: st.course,
    room: st.room,
    waits,
    /** 第 4 轮：同一个毛病第三次又犯去别家的、第二次又犯只付一半的 */
    gone,
    halves,
    /** 10 天挣的（存进来的支票，不算扩建） */
    earned: g.s.cash - cash0 + built,
    /** 一张支票平均多少、一天挣多少（存进来的支票，不算扩建） */
    perVisit: paid ? Math.round(chequeSum / paid) : 0,
    perDay: Math.round((g.s.cash - cash0 + built) / days),
    /** 扩建平均隔几天（两次以上才算） */
    gap: buildDays.length > 1 ? (buildDays[buildDays.length - 1] - buildDays[0]) / (buildDays.length - 1) : 0,
    lost: st.left,
    right: s.right,
    wrong: s.wrong,
    ops,
    lessons,
    film: needs.film,
    cash: g.s.cash - cash0,
    built,
    favor: Math.round(favor * 10) / 10,
    busy,
    /** 10 天末还约着、到期没排上的又犯 / 新毛病 / 复诊（往后排的） */
    backlog:
      s.returns.filter((x) => x.day <= days + 2 && x.why !== 'course').length +
      (s.plan?.arrivals.filter((a) => a.booked).length ?? 0),
  };
  return { out, buildDays };
}

const SEEDS = [3, 7, 11, 19, 23];
function avgStyle(style: Style, days = 10) {
  const rs = SEEDS.map((seed) => runStyle(style, seed, days));
  type Nums = (typeof rs)[number]['out'];
  const keys = Object.keys(rs[0].out) as (keyof Nums)[];
  const out = {} as Record<keyof Nums, number> & { buildDays: string };
  for (const k of keys) out[k] = Math.round((rs.reduce((a, r) => a + r.out[k], 0) / rs.length) * 10) / 10;
  // 扩建在第几天（每个种子一串：收盘前 18:00 下单的那天）
  out.buildDays = rs.map((r) => r.buildDays.join('·') || '—').join(' / ');
  return out;
}

describe('门诊 打法对照：5 个种子 × 10 天', () => {
  it('查得越多给得越准；都测的代价是总监的时间和等不及走掉的人；开刀派断根、养人派回来得晚；保守不能比根治赚', () => {
    const r = {} as Record<Style, ReturnType<typeof avgStyle>>;
    for (const st of Object.keys(STYLE_NAME) as Style[]) r[st] = avgStyle(st);
    if (process.env.PLAYTABLE) {
      const head =
        '| 打法 | 进门 | 其中：第一次 / 又犯了 / 带新毛病 / 复诊 / 上课 / 等房回来 | 留话走掉 | 付一半 / 去别家 / 积压 | 走掉 | 给对 | 给错 | 手术 / 上课 | 一张支票 | 一天挣 | 10 天挣 | 钱（含扩建） | 扩建花的 | 好感合计 | 总监花的分钟 |';
      const rows = (Object.keys(STYLE_NAME) as Style[]).map((k) => {
        const x = r[k];
        return `| ${STYLE_NAME[k]} | ${x.came} | ${x.first} / ${x.relapse} / ${x.back} / ${x.comeback} / ${x.course} / ${x.room} | ${x.waits} | ${x.halves} / ${x.gone} / ${x.backlog} | ${x.lost} | ${x.right} | ${x.wrong} | ${x.ops} / ${x.lessons} | ${x.perVisit} | ${x.perDay} | ${x.earned} | ${x.cash} | ${x.built} | ${x.favor} | ${x.busy} |`;
      });
      console.log([head, `|${' --- |'.repeat(17)}`, ...rows].join('\n'));
      console.log(
        (['surgeon', 'nurture', 'normal'] as Style[])
          .map((k) => `${STYLE_NAME[k]} 扩建在第几天：${r[k].buildDays}`)
          .join('\n'),
      );
    }
    const { direct, look, all, smart, root, surgeon, nurture, quick, normal } = r;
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
    expect(direct.comeback).toBeGreaterThan(look.comeback);
    expect(look.favor).toBeGreaterThan(direct.favor);
    // 都测的代价：时间是看情况的 1.5 倍以上、等不及走掉的人多
    expect(all.busy).toBeGreaterThan(smart.busy * 1.5);
    expect(all.lost).toBeGreaterThan(smart.lost);
    // 看情况：钱比都测好
    expect(smart.cash).toBeGreaterThan(all.cash);
    // 保守的过几天又犯（回来再付一次钱）；能断根就断根的又犯得少（疗程要来几次）
    expect(smart.relapse).toBeGreaterThan(root.relapse);
    expect(root.course).toBeGreaterThan(0);
    // 开刀派：建了影像室、二楼、手术室，做了手术；又犯的比看情况少
    expect(surgeon.built).toBe(ROOM_DEFS.xray.price + FLOOR2_PRICE + ROOM_DEFS.surgery.price);
    expect(surgeon.ops).toBeGreaterThan(0);
    expect(surgeon.relapse).toBeLessThan(smart.relapse);
    // 养人派：开局就建得起，保守的管得久，不开刀。第 4 轮又犯的一天最多排 2 位（看情况、养人派都排满了），
    // 改比"去别家"的：管得久的去别家的少、钱多
    expect(nurture.built).toBe(ROOM_DEFS.kitchen.price + ROOM_DEFS.quiet.price);
    expect(nurture.ops).toBe(0);
    expect(nurture.relapse).toBeLessThanOrEqual(smart.relapse + 1);
    expect(nurture.gone).toBeLessThan(smart.gone);
    expect(nurture.earned).toBeGreaterThan(smart.earned);
    // 第 4 轮：保守不能比根治赚。只发保守的十天挣的，明显少于能断根就断根（同样不算走路）和正常玩（同样算走路 ×1.3）
    expect(smart.earned).toBeLessThan(root.earned * 0.8);
    expect(quick.earned).toBeLessThan(normal.earned * 0.85);
    // 为什么：第二次又犯只付一半、第三次 / 约不上的去别家（口碑：新来的少了）；断根的去别家的少，还带朋友来
    expect(smart.halves).toBeGreaterThan(root.halves);
    expect(smart.gone).toBeGreaterThan(root.gone * 3);
    expect(quick.gone).toBeGreaterThan(normal.gone);
    expect(root.came).toBeGreaterThan(smart.came);
    // 第 3 轮：钱在同一个量级——一张支票 100–300；正常玩（算上走路）2–3 天扩建一次，三次扩建（影像室 → 二楼 → 手术室）都在 10 天里
    for (const [k, x] of Object.entries(r)) {
      expect(x.perVisit, k).toBeGreaterThanOrEqual(100);
      expect(x.perVisit, k).toBeLessThanOrEqual(300);
      // 缺房间留话走掉：一天最多一位
      expect(x.waits, k).toBeLessThanOrEqual(10);
    }
    expect(normal.built).toBe(ROOM_DEFS.xray.price + FLOOR2_PRICE + ROOM_DEFS.surgery.price);
    // 第 4 轮按 judge-r2 量的走路（×1.3，第 3 轮 ×2）算，钱来得快一点：1.5–2 天扩建一次
    expect(normal.gap).toBeGreaterThanOrEqual(1.5);
    expect(normal.gap).toBeLessThanOrEqual(3);
    // 留话走掉的人，房开了真的回来
    expect(normal.room).toBeGreaterThan(0);
    expect(surgeon.room).toBeGreaterThan(0);
    // 不扩建的总有人留话走掉（缺房间感觉得到）；养人派（安静室管得久）留话的少
    expect(smart.waits).toBeGreaterThan(nurture.waits);
  });
});
