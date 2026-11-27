import { describe, expect, it } from 'vitest';
import { createGame, FEATURES, type GameEvent } from './index';
import {
  AD_FEE,
  adIncome,
  apply,
  awayCost,
  BALLS_FEE,
  barOpenToday,
  been,
  buyBalls,
  checkDid,
  dawnWithDale,
  deployMachine,
  fetch,
  grant,
  has,
  holdMemberDay,
  hostMemberDay,
  INCOME,
  KEYS,
  MEMBER_DAY_FEE,
  MEMBER_DAY_WEATHER,
  machineToday,
  meet,
  memberDayIncome,
  photoNow,
  pickup,
  placeAd,
  progress,
  readyToPick,
  settleAway,
  wanted,
} from './s3-keys';

const chore = (kind: string, n = 1): GameEvent => ({ f: 'core', type: 'chore', data: { kind, n } });

describe('S3 钥匙', () => {
  it('四种钥匙每种至少一把，6–10 把；字短', () => {
    expect(KEYS.length).toBeGreaterThanOrEqual(6);
    expect(KEYS.length).toBeLessThanOrEqual(10);
    for (const k of ['cert', 'who', 'been', 'did']) expect(KEYS.some((d) => d.kind === k)).toBe(true);
    for (const d of KEYS) {
      expect(d.how.length).toBeLessThanOrEqual(14);
      expect(d.gain.length).toBeLessThanOrEqual(14);
    }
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
    g.emit(chore('desk.checkin', 5));
    expect(has(g, 'memberday')).toBe(false);
    g.emit(chore('valet.key', 5));
    expect(has(g, 'memberday')).toBe(true);
  });

  it('证书当场等：开门时间、钱、17 点前办得完', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 8 * 60);
    expect(apply(g, 'liquor', 'wait')).toEqual({ ok: false, reason: 'closed' });
    g.setClock(1, 14 * 60 + 30);
    expect(apply(g, 'liquor', 'wait')).toEqual({ ok: false, reason: 'late' }); // 等 3 小时 → 17:30
    g.setClock(1, 10 * 60);
    expect(apply(g, 'kid')).toEqual({ ok: false, reason: 'kind' });
    g.s.cash = 100;
    expect(apply(g, 'liquor', 'wait')).toEqual({ ok: false, reason: 'cash' });
    g.s.cash = 2000;
    expect(apply(g, 'liquor', 'wait')).toEqual({ ok: true, mode: 'wait', hours: 3, fee: 1200 });
    expect(g.s.cash).toBe(800);
    expect(has(g, 'liquor')).toBe(true);
    expect(apply(g, 'liquor')).toEqual({ ok: false, reason: 'have' });
  });

  it('证书递交：今天交钱，明天再跑一趟取', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 16 * 60);
    const r = apply(g, 'referee', 'later');
    expect(r).toMatchObject({ ok: true, mode: 'later', ready: 2 });
    expect(has(g, 'referee')).toBe(false);
    expect(apply(g, 'referee', 'later')).toEqual({ ok: false, reason: 'pending' });
    expect(readyToPick(g)).toEqual([]);
    expect(progress(g, 'referee')).toEqual({ done: 1, of: 2 });
    g.setClock(2, 8 * 60);
    expect(readyToPick(g)).toEqual(['referee']);
    expect(pickup(g)).toEqual([]); // 还没开门
    g.setClock(2, 9 * 60 + 5);
    expect(pickup(g)).toEqual(['referee']);
    expect(has(g, 'referee')).toBe(true);
  });

  it('不在俱乐部：错过的高峰（没员工的岗位）扣声望、记日志', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 7 * 60);
    const est = awayCost(g, 7 * 60 + 30, 10 * 60);
    expect(est.length).toBeGreaterThan(0);
    expect(est.every((l) => l.loss > 0 && l.minutes >= 20)).toBe(true);
    expect(est.some((l) => l.post === 'valet')).toBe(true);
    expect(awayCost(g, 23 * 60, 24 * 60)).toEqual([]);
    const evs: GameEvent[] = [];
    g.on('s3/away', (e) => evs.push(e));
    const rep = g.s.rep;
    const cash = g.s.cash;
    const r = settleAway(g, 7 * 60 + 30, 10 * 60);
    expect(r.lines.length).toBe(est.length);
    // 准则 5：不倒扣 —— 声望、钱都不动；收盘卡上一行 0 注明"总监在镇上"
    expect(g.s.rep).toBe(rep);
    expect(g.s.cash).toBe(cash);
    expect(
      g.s.today.filter((l) => l.key.startsWith('away.')).every((l) => l.amount === 0 && l.text.includes('总监在镇上')),
    ).toBe(true);
    expect(evs).toHaveLength(1);
    expect(g.s.log.some((l) => l.key.startsWith('away.') && l.text.includes('没人顶') && !/\d/.test(l.text))).toBe(
      true,
    );
  });

  it('认识谁（镇上）：见面托事 → 黄昏才拍得到 → 交了 → 隔天再去 = 认识', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 10 * 60);
    expect(wanted(g, 'photo')).toBe(false);
    expect(fetch(g, 'photo')).toBe(false); // 还没人托
    expect(meet(g, 'editor')).toMatchObject({ stage: 'asked', item: 'photo' });
    expect(wanted(g, 'photo')).toBe(true);
    expect(meet(g, 'editor')).toMatchObject({ stage: 'waiting' });
    expect(progress(g, 'editor')).toEqual({ done: 1, of: 4 });
    expect(photoNow(g)).toBe(false);
    expect(fetch(g, 'photo')).toBe(false); // 上午拍不到黄昏的喷泉
    g.setClock(1, 18 * 60);
    expect(fetch(g, 'photo')).toBe(true);
    expect(progress(g, 'editor')).toEqual({ done: 2, of: 4 });
    expect(meet(g, 'editor')).toEqual({ stage: 'handed', who: '总编' });
    expect(meet(g, 'editor')).toEqual({ stage: 'tomorrow', who: '总编' });
    expect(progress(g, 'editor')).toEqual({ done: 3, of: 4 });
    expect(has(g, 'editor')).toBe(false);
    g.setClock(2, 10 * 60);
    expect(meet(g, 'editor')).toEqual({ stage: 'got' });
    expect(has(g, 'editor')).toBe(true);
    // 教练：买球要钱
    expect(buyBalls(g)).toEqual({ ok: false, reason: 'not-wanted' });
    meet(g, 'coach');
    const c0 = g.s.cash;
    expect(buyBalls(g)).toEqual({ ok: true });
    expect(g.s.cash).toBe(c0 - BALLS_FEE);
    expect(meet(g, 'coach')).toMatchObject({ stage: 'handed' });
    g.setClock(3, 10 * 60);
    expect(meet(g, 'coach')).toEqual({ stage: 'got' });
  });

  it('戴尔：好感够了，还要清晨陪他坐坐', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 6 * 60 + 30);
    expect(dawnWithDale(g, 7)).toEqual({ ok: false, reason: 'favor' });
    expect(progress(g, 'dale', 7.5)).toEqual({ done: 7, of: 9 });
    g.setClock(1, 9 * 60);
    expect(dawnWithDale(g, 8)).toEqual({ ok: false, reason: 'time' });
    g.setClock(2, 6 * 60 + 10);
    expect(dawnWithDale(g, 8.2)).toEqual({ ok: true });
    expect(has(g, 'dale')).toBe(true);
  });

  it('去过哪：只在黄昏算', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 15 * 60);
    expect(been(g, 'kid')).toBe(false);
    g.setClock(1, 18 * 60);
    expect(been(g, 'kid')).toBe(true);
  });

  it('开出来的东西：广告、会员日（那晚吧台不开）、每天收盘的进账', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 9 * 60);
    expect(placeAd(g)).toEqual({ ok: false, reason: 'key' });
    grant(g, 'editor', 't');
    const c0 = g.s.cash;
    expect(placeAd(g).ok).toBe(true);
    expect(g.s.cash).toBe(c0 - AD_FEE);
    expect(placeAd(g)).toEqual({ ok: false, reason: 'running' });
    grant(g, 'memberday', 't');
    grant(g, 'grounds', 't');
    grant(g, 'liquor', 't');
    grant(g, 'coach', 't');
    expect(barOpenToday(g)).toBe(true);
    expect(holdMemberDay(g, 1).ok).toBe(true);
    expect(barOpenToday(g)).toBe(false);
    expect(holdMemberDay(g)).toEqual({ ok: false, reason: 'soon' });
    // 总监主持满一个钟头
    expect(hostMemberDay(g, 30)).toBe(false);
    expect(hostMemberDay(g, 30)).toBe(true);
    // 发球机：推到会员场才有进账；一天一次
    expect(deployMachine(g, 'member')).toBe(true);
    expect(deployMachine(g, 'practice')).toBe(false);
    expect(machineToday(g)).toBe('member');
    g.setClock(1, 23 * 60);
    const lines = g.s.lastClose?.lines ?? [];
    const amt = (k: string) => lines.find((l) => l.key === k)?.amount;
    expect(amt('grounds')).toBe(INCOME.grounds);
    expect(amt('liquor')).toBeUndefined(); // 会员日那晚吧台不开
    expect(amt('coach')).toBe(INCOME.coach);
    expect(amt('ad')).toBe(INCOME.ad);
    expect(amt('memberday')).toBe(INCOME.memberDay + INCOME.memberDayAd); // 登着广告、晴天、主持满了
    expect(amt('memberday.cost')).toBe(-MEMBER_DAY_FEE);
    g.setClock(2, 23 * 60);
    expect(g.s.lastClose?.lines.find((l) => l.key === 'liquor')?.amount).toBe(INCOME.liquor);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'grounds')).toBe(false); // 发球机没推出去
    g.setClock(6, 23 * 60);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'coach')).toBe(false); // 周六
    g.setClock(8, 13 * 60);
    expect(holdMemberDay(g)).toEqual({ ok: false, reason: 'late' });
    g.setClock(8, 23 * 60);
    expect(g.s.lastClose?.lines.some((l) => l.key === 'ad')).toBe(false);
  });

  it('会员日看天气、没主持满只来三成，可能亏；广告越登越不灵', () => {
    const g = createGame(1, FEATURES);
    g.setClock(1, 9 * 60);
    grant(g, 'memberday', 't');
    expect(holdMemberDay(g, MEMBER_DAY_WEATHER.rain).ok).toBe(true);
    hostMemberDay(g, 60);
    expect(memberDayIncome(g)).toBeLessThan(MEMBER_DAY_FEE); // 雨天亏
    const g2 = createGame(1, FEATURES);
    g2.setClock(1, 9 * 60);
    grant(g2, 'memberday', 't');
    holdMemberDay(g2, 1);
    hostMemberDay(g2, 20);
    expect(memberDayIncome(g2)).toBe(Math.round((INCOME.memberDay * 0.3) / 10) * 10); // 中途走了
    expect(adIncome(1)).toBe(INCOME.ad);
    expect(adIncome(2)).toBeLessThan(adIncome(1));
    expect(adIncome(9)).toBeGreaterThan(0);
  });

  it('存档能往返（读档后查询还在）', () => {
    const g = createGame(1, FEATURES);
    grant(g, 'kid', 't');
    g.setClock(1, 10 * 60);
    meet(g, 'coach');
    const g2 = createGame(1, FEATURES, JSON.parse(g.save()));
    expect(has(g2, 'kid')).toBe(true);
    expect(g2.query<(k: string) => boolean>('s3.has')('kid')).toBe(true);
    expect(progress(g2, 'coach')).toEqual({ done: 1, of: 4 });
  });
});
