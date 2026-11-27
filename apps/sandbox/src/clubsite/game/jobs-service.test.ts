// JOBS-B（服务岗位）的纯逻辑：岗位表、探针算法、奖励 → 场景参数，和第二节第 3 条的对照（三种打法的钱、自己干对教员工）。
import { describe, expect, it } from 'vitest';
import type { Game } from './core';
import { createGame, FEATURES } from './index';
import { TIERS } from './posts';
import {
  deskDims,
  fillOnFinish,
  foodDims,
  guestLine,
  isWaveDone,
  missedRush,
  OPEN_SERVICE_POSTS,
  POSTS_SERVICE,
  pickleDims,
  SAMPLE_MIN,
  SERVICE_POSTS,
  STAFF_SCORE,
  serviceTunes,
  tempLeft,
  WAVE,
} from './posts-service';
import { canStart, endShift, sample, startShift } from './s1-shift';
import { staffShift, train } from './s2-mastery';
import type { ChoreKind, PostId } from './types';

const chore = (g: Game, kind: ChoreKind, n = 1) => g.emit({ f: 'core', type: 'chore', data: { kind, n } });

describe('posts-service 岗位表', () => {
  it('每个奖励都换得成场景参数（前缀是自己的岗位），一班的长度、高峰、限额对得上', () => {
    for (const p of SERVICE_POSTS) {
      const def = POSTS_SERVICE[p];
      if (!def) continue;
      const keys = serviceTunes(p, () => true).map(([k]) => k);
      for (const k of keys) expect(k.startsWith(`${p}.`), k).toBe(true);
      if (OPEN_SERVICE_POSTS.includes(p)) expect(keys.length).toBeGreaterThanOrEqual(Object.keys(def.rewards).length);
      expect(def.chores).toContain(def.trainAt?.chore);
      expect(def.cap).toBeLessThanOrEqual(def.rush.length);
      // 一班到点 len（2 分钟真实时间），高峰 90 分钟里随时能开
      expect(def.len).toBe(120);
      for (const [a, b] of def.rush) expect(b - a).toBe(90);
    }
  });
  it('奖励只抬上限：拿到以后的参数不比没拿到的差', () => {
    const none = Object.fromEntries(serviceTunes('desk', () => false));
    const all = Object.fromEntries(serviceTunes('desk', () => true));
    expect(all['desk.serveDur']).toBeLessThan(none['desk.serveDur']);
    expect(all['desk.armful']).toBeGreaterThan(none['desk.armful']);
    const p0 = Object.fromEntries(serviceTunes('pickle', () => false));
    const p1 = Object.fromEntries(serviceTunes('pickle', () => true));
    expect(p1['pickle.crankSpeed']).toBeGreaterThan(p0['pickle.crankSpeed']);
  });
  it('早上前台和红土撞、傍晚前台和匹克球撞（只能顶一个）', () => {
    const d = POSTS_SERVICE.desk?.rush;
    const p = POSTS_SERVICE.pickle?.rush[1];
    expect(d && p && d[1][0] < p[1] && p[0] < d[1][1]).toBe(true);
    const g = createGame(1, FEATURES);
    g.setClock(1, 7 * 60 + 10);
    expect(startShift(g, 'desk')).toBe(true);
    expect(canStart(g, 'clay').why).toBe('busy');
  });
});

describe('探针算法', () => {
  it('前台：这一波签完、毛巾、水都好 = 1；没人签、没毛巾、水桶空 = 0', () => {
    expect(deskDims({ wave: 10, signed: 10, towels: 10, dry: 0 })).toEqual({ served: 1, towel: 1, water: 1 });
    const bad = deskDims({ wave: 10, signed: 0, towels: 0, dry: 9 });
    expect(bad.served).toBe(0);
    expect(bad.towel).toBe(0);
    expect(bad.water).toBe(0);
  });
  it('餐车、匹克球：0..1；跑腿越久越不热，保温灯慢一半', () => {
    for (const d of [
      foodDims({ wave: 6, right: 3, temp: 0.5, dirty: 3, bins: 0.8 }),
      pickleDims({ tension: 0.6, balls: 4, balls0: 12, shade: 0.5 }),
    ])
      for (const v of Object.values(d)) expect(v >= 0 && v <= 1).toBe(true);
    expect(pickleDims({ tension: 0.3, balls: 12, balls0: 12, shade: 0 })).toEqual({ net: 0, balls: 0, shade: 0 });
    expect(tempLeft(5, false)).toBe(1);
    expect(tempLeft(20, false)).toBeLessThan(tempLeft(20, true));
    expect(tempLeft(40, false)).toBe(0);
  });
  it('一波清空（_left = 0）就收班；匹克球看每项到线', () => {
    expect(isWaveDone('desk', {}, { _left: 0 }, 0)).toBe(true);
    expect(isWaveDone('desk', {}, { _left: 2 }, 0)).toBe(false);
    expect(isWaveDone('pickle', { net: 1, balls: 0.9, shade: 0 }, {}, 0)).toBe(true);
    expect(isWaveDone('pickle', { net: 1, balls: 0.9, shade: 0 }, {}, 2)).toBe(false);
  });
  it('结果卡的一句话：★★★ 夸，不然说最差的那一项', () => {
    expect(guestLine('desk', 3, { served: 1 })).toContain('舒服');
    expect(guestLine('desk', 1, { served: 1, towel: 0.1, water: 1 })).toContain('毛巾');
  });
  it('没人管的高峰：日志一行，不扣钱、不掉声望（准则 5）', () => {
    const g = createGame(5, FEATURES);
    const rep = g.s.rep;
    const cash = g.s.cash;
    missedRush(g, 'desk');
    expect(g.s.rep).toBe(rep);
    expect(g.s.cash).toBe(cash);
    expect(g.s.log.some((l) => l.key === 'miss.desk')).toBe(true);
  });
});

// ── 对照（review-2 第二节第 3 条）：三种打法的钱；自己干对教员工 ──────────────────────

/**
 * 按一种打法顶一班前台：一波 10 个人，dims 从开工到收班按 k 次采样线性长到 final，干了 work 件活；
 * 提前清空（early）时剩下的时段按 final 补样（两倍）。返回进账（作废 = 0）。
 */
function deskShift(
  g: Game,
  final: Record<string, number>,
  work: Partial<Record<ChoreKind, number>>,
  minutesUsed: number,
  early: boolean,
): number {
  if (!startShift(g, 'desk')) return 0;
  // 叫得出名字（第 2 档起算）：这里不测认人，按演出的规矩没认过人 = 1
  final = { ...final, names: 1 };
  const n = Math.max(1, Math.floor(minutesUsed / SAMPLE_MIN));
  for (const [k, v] of Object.entries(work)) chore(g, k as ChoreKind, v);
  // 签到、毛巾随着队伍往前一个个长上去；水是坏事项：没碰上空桶就一直是 1
  for (let i = 1; i <= n; i++) {
    const s: Record<string, number> = {};
    for (const [k, v] of Object.entries(final)) s[k] = k === 'water' ? v : (v * i) / n;
    sample(g, s);
  }
  for (let i = fillOnFinish(minutesUsed, POSTS_SERVICE.desk?.len ?? 120, early); i > 0; i--) sample(g, final);
  return endShift(g, final)?.coins ?? 0;
}

/** 三种打法（一波 10 个人，第 0 档的工具） */
const STYLES = {
  // 熟手：第 2 档的工具（扫码枪、大毛巾车），60 秒清空
  fast: {
    final: deskDims({ wave: WAVE.desk, signed: 10, towels: 10, dry: 0 }),
    work: { 'desk.checkin': 10, 'desk.towel': 10, 'water.refill': 1 } as Partial<Record<ChoreKind, number>>,
    min: 60,
    early: true,
  },
  // 认真干：一个个签、毛巾车来回两三趟、水桶见底就换 → 90 秒左右清空
  careful: {
    final: deskDims({ wave: WAVE.desk, signed: 10, towels: 9, dry: 0 }),
    work: { 'desk.checkin': 10, 'desk.towel': 9, 'water.refill': 1 } as Partial<Record<ChoreKind, number>>,
    min: 90,
    early: true,
  },
  // 站着不动：站在柜台里一下不按（开了班，没干活）
  idle: { final: deskDims({ wave: WAVE.desk, signed: 0, towels: 0, dry: 0 }), work: {}, min: 120, early: false },
  // 乱干：只按签到，不管毛巾和水（台面没毛巾，人湿着走；水桶一杯就空）
  sloppy: {
    final: deskDims({ wave: WAVE.desk, signed: 10, towels: 0, dry: 9 }),
    work: { 'desk.checkin': 10 } as Partial<Record<ChoreKind, number>>,
    min: 75,
    early: true,
  },
};

describe('对照：三种打法（前台，4 个游戏日，每天两班）', () => {
  const play4 = (style: keyof typeof STYLES) => {
    const g = createGame(11, FEATURES);
    let coins = 0;
    for (let day = 1; day <= 4; day++) {
      for (const at of [7 * 60 + 5, 17 * 60 + 5]) {
        g.setClock(day, at);
        const s = STYLES[style];
        coins += deskShift(g, s.final, s.work, s.min, s.early);
      }
      g.setClock(day, 23 * 60);
    }
    return coins;
  };
  const fast = play4('fast');
  const careful = play4('careful');
  const idle = play4('idle');
  const sloppy = play4('sloppy');
  it('熟手 > 认真干 > 乱干 > 站着不动 = 0，差得开', () => {
    expect(idle).toBe(0);
    expect(sloppy).toBeGreaterThan(0);
    expect(careful).toBeGreaterThan(sloppy * 2);
    expect(fast).toBeGreaterThan(careful);
  });
  it('表（写进 jobs-service.md）', () => {
    expect({ fast, careful, sloppy, idle }).toMatchInlineSnapshot(`
      {
        "careful": 1280,
        "fast": 1408,
        "idle": 0,
        "sloppy": 384,
      }
    `);
  });
});

describe('对照：自己顶前台 vs 教一个员工、自己去顶撞在一起的岗位（4 个游戏日）', () => {
  /**
   * A：每天两班前台都自己顶（认真，★★★）。
   * B：第 1 天顶完就教人（−300）；第 2 天起员工顶前台（0.35 分，干得粗），总监去顶撞在一起的红土早班、匹克球晚班。
   * other：总监在别的岗位上做到什么分数（刚去不熟 = 0.7 ★★；熟了 = 1 ★★★）
   */
  const run = (style: 'self' | 'train', days: number, other: number, desk: 'careful' | 'fast' = 'careful') => {
    const g = createGame(21, FEATURES);
    // 前台主活先干到第 3 档（能教人的门槛）
    chore(g, 'desk.checkin', TIERS[2]);
    const cash0 = g.s.cash;
    const c = STYLES[desk];
    const otherShift = (post: PostId, kind: ChoreKind) => {
      if (!startShift(g, post)) return;
      chore(g, kind, 6);
      const def = (POSTS_SERVICE as Record<string, { dims: { id: string }[] } | undefined>)[post];
      const dims = Object.fromEntries(
        (def?.dims ?? [{ id: 'smooth' }, { id: 'lines' }, { id: 'damp' }]).map((d) => [d.id, other]),
      );
      sample(g, dims);
      endShift(g, dims);
    };
    for (let day = 1; day <= days; day++) {
      const staffDay = style === 'train' && day > 1;
      // 早上 7:05：前台（红土 6:00–8:00 撞在一起）
      g.setClock(day, 7 * 60 + 5);
      if (staffDay) {
        staffShift(g, 'desk', STAFF_SCORE);
        otherShift('clay', 'clay.drag');
      } else deskShift(g, c.final, c.work, c.min, c.early);
      // 傍晚 17:05：前台（匹克球 18:00–19:30 撞在一起）
      g.setClock(day, 17 * 60 + 5);
      if (staffDay) staffShift(g, 'desk', STAFF_SCORE);
      else deskShift(g, c.final, c.work, c.min, c.early);
      if (staffDay) {
        g.setClock(day, 18 * 60 + 5);
        otherShift('pickle', 'pickle.net');
      }
      if (style === 'train' && day === 1) expect(train(g, 'desk')).toBe(true);
      g.setClock(day, 23 * 60);
    }
    return g.s.cash - cash0;
  };
  // 前台做得一般（认真，★★）/ 做得熟（★★★）× 别的岗位刚去（★★）/ 干熟了（★★★）
  const self4 = run('self', 4, 0.7);
  const train4 = run('train', 4, 0.7);
  const selfFast4 = run('self', 4, 0.7, 'fast');
  const train4good = run('train', 4, 1);
  it('收益比在 0.7–1.4 之间；前台做得熟时自己干好，别的岗位干熟了教人好', () => {
    for (const [a, b] of [
      [train4, self4],
      [train4, selfFast4],
      [train4good, selfFast4],
    ]) {
      expect(a / b).toBeGreaterThan(0.7);
      expect(a / b).toBeLessThan(1.4);
    }
    expect(selfFast4).toBeGreaterThan(train4);
    expect(train4good).toBeGreaterThan(self4);
  });
  it('表（写进 jobs-service.md）', () => {
    expect({ self4, train4, selfFast4, train4good }).toMatchInlineSnapshot(`
      {
        "self4": 1280,
        "selfFast4": 1408,
        "train4": 1043,
        "train4good": 1463,
      }
    `);
  });
});
