// JOBS-B（服务四岗）的纯逻辑：岗位表、探针算法、奖励 → 场景参数、顶岗 + 熟练 + 教员工 → 账。
import { describe, expect, it } from 'vitest';
import { createGame, FEATURES } from './index';
import { TIERS } from './posts';
import {
  deskDims,
  foodDims,
  missedRush,
  POSTS_SERVICE,
  payPieces,
  pickleDims,
  pieceCoins,
  SERVICE_TUNES,
  tempLeft,
  valetDims,
} from './posts-service';
import { canStart, endShift, sample, startShift } from './s1-shift';
import { train } from './s2-mastery';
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
      // 一班 = 整个高峰
      for (const [a, b] of def.rush) expect(b - a).toBe(def.len);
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
    expect(
      Number.isNaN(deskDims({ tailWait: 0, queue: 0, towels: 3, water: 1, towelWaiting: false, prompt: 1 }).wait),
    ).toBe(true);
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

describe('钱：按星 + 计件', () => {
  it('计件 × 星级加成；没干活 = 0', () => {
    expect(pieceCoins({}, 3).coins).toBe(0);
    const a = pieceCoins({ 'desk.checkin': 20, 'desk.towel': 10 }, 1);
    const b = pieceCoins({ 'desk.checkin': 20, 'desk.towel': 10 }, 3);
    expect(a.n).toBe(30);
    expect(b.coins).toBeGreaterThan(a.coins);
  });
  it('没人管的高峰：声望掉、结算一行', () => {
    const g = createGame(5, FEATURES);
    const rep = g.s.rep;
    missedRush(g, 'desk', 6);
    expect(g.s.rep).toBeLessThan(rep);
    expect(g.s.today.some((l) => l.key === 'missed.desk')).toBe(true);
  });
});

describe('顶岗 + 熟练 + 教员工（前台走一遍）', () => {
  it('高峰外不能顶；干不到 3 件作废；高峰里干活的一班进账 + 计件；第 3 档能教员工，第二天起扣工资', () => {
    const g = createGame(3, FEATURES);
    g.setClock(1, 6 * 60 + 40);
    expect(canStart(g, 'desk').why).toBe('calm');
    g.setClock(1, 7 * 60 + 5);
    // 站着不动：作废
    expect(startShift(g, 'desk')).toBe(true);
    sample(g, { served: 0 });
    expect(endShift(g)).toBeNull();
    // 认真干：12 个签到
    expect(startShift(g, 'desk')).toBe(true);
    chore(g, 'desk.checkin', 12);
    sample(g, { served: 1, wait: 1, supplies: 1 });
    const res = endShift(g, { served: 1, wait: 1, supplies: 1 });
    expect(res?.stars).toBe(3);
    expect(res?.coins).toBeGreaterThanOrEqual(POSTS_SERVICE.desk?.pay ?? 0);
    const paid = payPieces(g, 'desk', { 'desk.checkin': 12 }, 3);
    expect(paid).toBeGreaterThan(0);
    // 熟练：60 件签到 → 第 3 档，三个奖励都拿到
    chore(g, 'desk.checkin', TIERS[2]);
    expect(g.query<(k: ChoreKind) => number>('s2.tier')('desk.checkin')).toBe(3);
    for (const id of ['scanner', 'name-memory', 'kiosk'])
      expect(g.query<(id: string) => boolean>('s2.has')(id), id).toBe(true);
    // 只签不服务好：星少
    g.setClock(1, 17 * 60 + 5);
    startShift(g, 'desk');
    chore(g, 'desk.checkin', 4);
    const res2 = endShift(g, { served: 0.2, wait: 0.3, supplies: 1, names: 0 });
    expect(res2 && 'names' in res2.dims).toBe(true);
    expect(res2?.stars).toBe(1);
    expect(train(g, 'desk')).toBe(true);
    expect(g.query<(p: PostId) => boolean>('s2.staffed')('desk')).toBe(true);
    g.setClock(1, 22 * 60 + 1);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'wage.desk')).toBe(false);
    expect(g.s.lastClose?.lines.filter((l) => l.key === 'shift.desk')).toHaveLength(2);
    g.setClock(2, 22 * 60 + 1);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'wage.desk')).toBe(true);
  });
});
