import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type GameEvent } from './index';
import {
  AD_FEE,
  apply,
  been,
  checkDid,
  favorSeen,
  grant,
  has,
  holdMemberDay,
  INCOME,
  KEYS,
  MEMBER_DAY_FEE,
  meet,
  placeAd,
  progress,
} from './s3-keys';

const chore = (kind: string, n = 1): GameEvent => ({ f: 'core', type: 'chore', data: { kind, n } });

describe('S3 钥匙', () => {
  it('四种钥匙每种至少一把，6–10 把', () => {
    expect(KEYS.length).toBeGreaterThanOrEqual(6);
    expect(KEYS.length).toBeLessThanOrEqual(10);
    for (const k of ['cert', 'who', 'been', 'did']) expect(KEYS.some((d) => d.kind === k)).toBe(true);
    for (const d of KEYS) expect(d.how.length).toBeLessThanOrEqual(14);
  });

  it('grant：查询、事件、日志；第二次给 = false', () => {
    const g = createGame(3, FEATURES);
    const evs: GameEvent[] = [];
    g.on('s3/key', (e) => evs.push(e));
    const q = g.query<(k: string) => boolean>('s3.has');
    expect(q('referee')).toBe(false);
    const rep = g.s.rep;
    expect(grant(g, 'referee', '测试')).toBe(true);
    expect(grant(g, 'referee', '测试')).toBe(false);
    expect(q('referee')).toBe(true);
    expect(g.s.rep).toBe(rep + 2);
    expect(evs).toHaveLength(1);
    expect(evs[0].data?.key).toBe('referee');
    expect(g.s.log.some((l) => l.key === 'key.referee')).toBe(true);
    expect(g.query<() => string[]>('s3.keys')()).toEqual(['referee']);
    expect(grant(g, 'nope', 'x')).toBe(false);
  });

  it('做过什么：红土、硬地、匹克各一样到第 1 档 → 场地主管', () => {
    const g = createGame(1, FEATURES);
    for (let i = 0; i < 5; i++) g.emit(chore('clay.drag'));
    for (let i = 0; i < 5; i++) g.emit(chore('courts.squeegee'));
    expect(has(g, 'grounds')).toBe(false);
    expect(progress(g, 'grounds')).toEqual({ done: 2, of: 3 });
    for (let i = 0; i < 4; i++) g.emit(chore('pickle.net'));
    expect(has(g, 'grounds')).toBe(false);
    g.emit(chore('pickle.net'));
    expect(has(g, 'grounds')).toBe(true);
    expect(checkDid(g)).toEqual([]);
    // 会员日：前台 + 代客
    g.emit(chore('desk.checkin', 5));
    expect(has(g, 'memberday')).toBe(false);
    g.emit(chore('valet.key', 5));
    expect(has(g, 'memberday')).toBe(true);
  });

  it('证书：开门时间、钱、花掉的小时', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 8 * 60);
    expect(apply(g, 'liquor')).toEqual({ ok: false, reason: 'closed' });
    g.setClock(1, 10 * 60);
    expect(apply(g, 'kid')).toEqual({ ok: false, reason: 'kind' });
    g.s.cash = 100;
    expect(apply(g, 'liquor')).toEqual({ ok: false, reason: 'cash' });
    g.s.cash = 1000;
    const r = apply(g, 'liquor');
    expect(r).toEqual({ ok: true, hours: 2, fee: 400 });
    expect(g.s.cash).toBe(600);
    expect(has(g, 'liquor')).toBe(true);
    expect(apply(g, 'liquor')).toEqual({ ok: false, reason: 'have' });
    expect(g.s.today.some((l) => l.key === 'fee.liquor' && l.amount === -400)).toBe(true);
  });

  it('认识谁：镇上的人要不同的两天各见一回；俱乐部的人看好感', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 10 * 60);
    expect(meet(g, 'editor')).toMatchObject({ n: 1, need: 2, got: false });
    expect(meet(g, 'editor')).toMatchObject({ n: 1, again: true, got: false });
    g.setClock(2, 10 * 60);
    expect(meet(g, 'editor')).toMatchObject({ n: 2, got: true });
    expect(has(g, 'editor')).toBe(true);
    expect(favorSeen(g, 'dale', 7.9)).toBe(false);
    expect(progress(g, 'dale', 7.9)).toEqual({ done: 7, of: 8 });
    expect(favorSeen(g, 'dale', 8)).toBe(true);
  });

  it('去过哪：只在黄昏算', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 15 * 60);
    expect(been(g, 'kid')).toBe(false);
    g.setClock(1, 18 * 60);
    expect(been(g, 'kid')).toBe(true);
    expect(has(g, 'kid')).toBe(true);
  });

  it('开出来的东西：广告、会员日、每天收盘的进账', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 9 * 60);
    expect(placeAd(g)).toEqual({ ok: false, reason: 'key' });
    grant(g, 'editor', 't');
    const c0 = g.s.cash;
    expect(placeAd(g).ok).toBe(true);
    expect(g.s.cash).toBe(c0 - AD_FEE);
    expect(placeAd(g)).toEqual({ ok: false, reason: 'running' });
    grant(g, 'memberday', 't');
    expect(holdMemberDay(g).ok).toBe(true);
    expect(holdMemberDay(g)).toEqual({ ok: false, reason: 'soon' });
    grant(g, 'grounds', 't');
    grant(g, 'liquor', 't');
    grant(g, 'coach', 't');
    g.setClock(1, 23 * 60);
    const lines = g.s.lastClose?.lines ?? [];
    const amt = (k: string) => lines.find((l) => l.key === k)?.amount;
    expect(amt('grounds')).toBe(INCOME.grounds);
    expect(amt('liquor')).toBe(INCOME.liquor);
    expect(amt('coach')).toBe(INCOME.coach);
    expect(amt('ad')).toBe(INCOME.ad);
    expect(amt('memberday')).toBe(INCOME.memberDay);
    expect(amt('memberday.cost')).toBe(-MEMBER_DAY_FEE);
    // 第 6 天是周六：青训不开；会员日要隔 7 天
    g.setClock(6, 11 * 60);
    expect(holdMemberDay(g)).toEqual({ ok: false, reason: 'soon' });
    g.setClock(6, 23 * 60);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'coach')).toBe(false);
    g.setClock(8, 13 * 60);
    expect(holdMemberDay(g)).toEqual({ ok: false, reason: 'late' });
    // 广告第 8 天停了
    g.setClock(8, 23 * 60);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'ad')).toBe(false);
  });

  it('存档能往返', () => {
    const g = createGame(1, FEATURES);
    grant(g, 'kid', 't');
    g.setClock(1, 10 * 60);
    meet(g, 'coach');
    const g2 = createGame(1, FEATURES, JSON.parse(g.save()));
    expect(has(g2, 'kid')).toBe(true);
    expect(progress(g2, 'coach')).toEqual({ done: 1, of: 2 });
  });
});
