// JOBS-B（服务四岗）的纯逻辑：岗位表、探针算法、奖励 → 场景参数、顶岗 + 熟练 + 教员工 → 账。
import { describe, expect, it } from 'vitest';
import { createGame, FEATURES } from './index';
import { TIERS } from './posts';
import { deskDims, foodDims, POSTS_SERVICE, pickleDims, SERVICE_TUNES, tempLeft, valetDims } from './posts-service';
import { canStart, endShift, sample, startShift } from './s1-shift';
import { canTrain, train } from './s2-mastery';
import type { ChoreKind, PostId } from './types';

const chore = (g: ReturnType<typeof createGame>, kind: ChoreKind, n = 1) =>
  g.emit({ f: 'core', type: 'chore', data: { kind, n } });

describe('posts-service 岗位表', () => {
  it('每个奖励都换得成场景参数，参数的前缀是自己的岗位', () => {
    for (const def of Object.values(POSTS_SERVICE)) {
      if (!def) continue;
      for (const trio of Object.values(def.rewards)) {
        for (const rw of trio ?? []) {
          const t = SERVICE_TUNES[rw.id];
          expect(t, rw.id).toBeTruthy();
          for (const [k] of t) expect(k.startsWith(`${def.post}.`), `${rw.id} → ${k}`).toBe(true);
        }
      }
      // 能教员工的主活是这个岗位的活；高峰两段，每段只顶一班 → cap 不超过高峰段数
      expect(def.chores).toContain(def.trainAt?.chore);
      expect(def.cap).toBeLessThanOrEqual(def.rush.length);
      // 一班 1–3 分钟真实时间（1 真实秒 = 1 游戏分钟）
      expect(def.len).toBeGreaterThanOrEqual(60);
      expect(def.len).toBeLessThanOrEqual(180);
    }
  });
  it('早上前台和代客的高峰撞在一起（只能顶一个）', () => {
    const d = POSTS_SERVICE.desk?.rush[0];
    const v = POSTS_SERVICE.valet?.rush[0];
    expect(d && v && d[0] < v[1] && v[0] < d[1]).toBe(true);
  });
});

describe('探针算法', () => {
  it('前台：队短、有毛巾有水 = 满分；断货、排长队往下掉', () => {
    const good = deskDims({ tailWait: 4, queue: 1, towels: 3, water: 1, towelWaiting: false, prompt: 1 });
    expect(good.wait).toBe(1);
    expect(good.supplies).toBe(1);
    const bad = deskDims({ tailWait: 60, queue: 9, towels: 0, water: 0, towelWaiting: true, prompt: Number.NaN });
    expect(bad.wait).toBe(0);
    expect(bad.supplies).toBe(0);
    expect(Number.isNaN(bad.names)).toBe(true);
  });
  it('代客、匹克球、餐车：0..1', () => {
    for (const d of [
      valetDims({ keyWait: 12, queue: 1, bumps: 1, pickupWait: 10 }),
      pickleDims({ court1Open: false, queue: 3, balls: 4, shade: 0.5 }),
      foodDims({ tacoQueue: 6, temp: 0.5, dirty: 3, bins: 0.8 }),
    ])
      for (const v of Object.values(d)) expect(v >= 0 && v <= 1).toBe(true);
    expect(pickleDims({ court1Open: false, queue: 3, balls: 0, shade: 1 })['idle-court']).toBe(0);
    expect(valetDims({ keyWait: 0, queue: 0, bumps: 3, pickupWait: 0 }).gentle).toBe(0);
  });
  it('跑腿：越久越不热，保温灯慢一半', () => {
    expect(tempLeft(5, false)).toBe(1);
    expect(tempLeft(20, false)).toBeLessThan(tempLeft(20, true));
    expect(tempLeft(40, false)).toBe(0);
  });
});

describe('顶岗 + 熟练 + 教员工（前台走一遍）', () => {
  it('高峰外不能顶；高峰里顶一班进账；熟练到第 3 档能教员工，收盘扣工资', () => {
    const g = createGame(3, FEATURES);
    g.setClock(1, 6 * 60 + 40);
    expect(canStart(g, 'desk').why).toBe('calm');
    g.setClock(1, 7 * 60 + 5);
    expect(startShift(g, 'desk')).toBe(true);
    sample(g, { wait: 1, supplies: 1 });
    const res = endShift(g);
    expect(res?.stars).toBe(3);
    expect(res?.coins).toBe(POSTS_SERVICE.desk?.pay);
    // 熟练：60 件签到 → 第 3 档，三个奖励都拿到
    expect(canTrain(g, 'desk')).toBe(false);
    chore(g, 'desk.checkin', TIERS[2]);
    expect(g.query<(k: ChoreKind) => number>('s2.tier')('desk.checkin')).toBe(3);
    for (const id of ['scanner', 'name-memory', 'kiosk'])
      expect(g.query<(id: string) => boolean>('s2.has')(id), id).toBe(true);
    // 第 2 档以后评分多看"叫得出名字"
    g.setClock(1, 17 * 60 + 5);
    startShift(g, 'desk');
    sample(g, { wait: 1, supplies: 1, names: 0 });
    const res2 = endShift(g);
    expect(res2 && 'names' in res2.dims).toBe(true);
    expect(res2?.stars).toBeLessThan(3);
    expect(train(g, 'desk')).toBe(true);
    expect(g.query<(p: PostId) => boolean>('s2.staffed')('desk')).toBe(true);
    g.setClock(1, 22 * 60 + 1);
    const lines = g.s.lastClose?.lines ?? [];
    expect(lines.some((l) => l.key === 'wage.desk' && l.amount === -(POSTS_SERVICE.desk?.wage ?? 0))).toBe(true);
    expect(lines.filter((l) => l.key === 'shift.desk')).toHaveLength(2);
  });
});
