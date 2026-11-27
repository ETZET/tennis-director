// S1 顶岗 + S2 熟练：代客（clubpark）、前台（clubdesk）、匹克球（clubpickle）、餐车（clubfood）。子代理 JOBS-B 负责。
// 说明：docs/lab/2026-11-26-stier/jobs-service.md。
//
// 怎么玩（玩家视角）：
//   - 高峰（岗位表的 rush）一到，那个场景自己"忙起来"：前台队伍排出大门、代客的车堵在车道、拍架插满、塔可车排长队。
//     上方冒一行"前台排队了"，岗位门口挂一个倒计时环（高峰还剩多少）；环挂在"进柜台 / 上车帮忙"那个点上，点环 = 走过去按。
//   - 走到岗位上（柜台里、代客台边、匹克球场里、塔可车窗口）或者在那儿干完第一件活 = 开始"一班"（不弹菜单）。一班 = 整个高峰。
//     左上日钟下面一条：这一班过了多少 + 每一项现在几颗星。每干完一件活头上冒 +1。岗位上人不抢动作键（cast.mute）。
//   - 高峰结束收班：拇指区一张结果卡（星、每一项的星、计件、熟练到哪、进账）。钱 = S1 按星给的（★ 0.3、★★ 0.7、★★★ 1.0）
//     + 计件（posts-service 的 PIECE × 星级加成）。一班里干不到 3 件 = 作废（S1），没有卡也没有钱。
//   - 高峰没人管（你没顶、也没员工）：结算卡上一行"没人管 · N 人等烦了"，声望掉一点。
//   - 活干熟了（5 / 20 / 60 件）：徽章落下来（kit.stamp），场景里的东西跟着变（RegionJobs.tune）。
//   - 主活第 3 档、钱够：结果卡上多一个"教一个人"。之后你没顶的高峰员工替你顶（S2 staffShift + 员工计件，比你少），
//     你也照样能自己顶（员工让开）。
// 状态都在 clubsite/game（S1、S2、posts-service 的命令）里；这里只读状态、调命令、画界面。不用 Math.random。
import * as THREE from 'three';
import {
  active,
  canStart,
  canTrain,
  endShift,
  inRush,
  mainChore,
  POST_DEFS,
  POST_SCENE,
  type PostId,
  sample,
  staffShift,
  startShift,
  TIERS,
  train,
} from '../../clubsite/game';
import { missedRush, payPieces, pieceCoins, SERVICE_POSTS, SERVICE_TUNES } from '../../clubsite/game/posts-service';
import type { S2State } from '../../clubsite/game/s2-mastery';
import type { ChoreKind } from '../../clubsite/game/types';
import { iconRows, type KitRow, registerActionIcon, registerIcons } from '../../clubsite/hud';
import type { GameHost } from './host';

/** 玩家看得见的字（以后进 i18n） */
const TXT = {
  name: { desk: '前台', valet: '代客', pickle: '匹克球', food: '餐车' } as Record<string, string>,
  rush: { desk: '前台排队了', valet: '门口堵车了', pickle: '拍架插满了', food: '午饭排长队' } as Record<string, string>,
  rushEve: { desk: '晚场签到排队', valet: '傍晚取车高峰', pickle: '晚场拍架满了', food: '晚饭排长队' } as Record<
    string,
    string
  >,
  onShift: '上岗',
  train: '教一个人',
  ok: '好',
  trained: '员工上岗',
  pieces: (n: number) => `${n} 件`,
  gaveUp: '放弃',
};

/** 岗位：环挂在哪（世界 x, y, z：进岗位的那个点）、岗位中心和"岗位范围"半径（一班里在这个范围里人不抢动作键）、岗位图标 */
const POST_AT: Record<string, { ring: [number, number, number]; at: [number, number]; r: number; icon: string }> = {
  desk: { ring: [56.85, 1.0, 9.75], at: [56.0, 8.8], r: 3.6, icon: 'jb-desk' },
  valet: { ring: [65.6, 1.2, -2.6], at: [65.0, -1.5], r: 6, icon: 'key' },
  pickle: { ring: [44.9, 1.4, 6.2], at: [45.5, 4.0], r: 8, icon: 'jb-pickle' },
  food: { ring: [-30.4, 1.4, -38.6], at: [-31.0, -36.0], r: 6, icon: 'tray' },
};

const CHORE_ICON: Partial<Record<ChoreKind, string>> = {
  'desk.checkin': 'jb-desk',
  'desk.towel': 'towel',
  'water.refill': 'drop',
  'valet.key': 'key',
  'valet.bag': 'cart',
  'pickle.net': 'crank',
  'pickle.balls': 'ball',
  'pickle.umbrella': 'umbrella',
  'food.serve': 'tray',
  'food.tray': 'tray',
  'food.trash': 'box',
  'food.stock': 'box',
};

/** 动作键的名字 → 图标（第 2 轮评判："签到的图标和说话一模一样"） */
const ACTION_ICONS: [string, string][] = [
  ['签到', 'jb-desk'],
  ['递毛巾', 'towel'],
  ['等下一位', 'clock'],
  ['换水桶', 'drop'],
  ['进柜台', 'jb-desk'],
  ['出柜台', 'jb-desk'],
  ['上车帮忙', 'tray'],
  ['下塔可车', 'tray'],
  ['出餐', 'tray'],
  ['取热咖啡', 'cup'],
  ['取冰水', 'cup'],
  ['递过去', 'cup'],
  ['接钥匙', 'key'],
  ['挂钥匙', 'key'],
  ['摘钥匙', 'key'],
  ['递钥匙', 'key'],
  ['摇网', 'crank'],
  ['拿摇把', 'crank'],
  ['放回摇把', 'crank'],
  ['倒球', 'ball'],
  ['撑伞', 'umbrella'],
];

/** 采样间隔（真实秒） */
const SAMPLE_EVERY = 2;
/** 总监离岗位多远（米）算"人不在"：采样按 0.2 记（准则 5：没人管就往下掉） */
const AWAY_M = 26;

export function presentJobsService(host: GameHost): void {
  const { game: g, kit, hud } = host;
  registerServiceIcons();
  for (const [l, i] of ACTION_ICONS) registerActionIcon(l, i);
  const mine = new Set<PostId>(SERVICE_POSTS);
  const sceneOf = (p: PostId) => POST_SCENE[p];
  const postOfScene = new Map(SERVICE_POSTS.map((p) => [sceneOf(p), p] as const));
  const s2 = () => g.st<S2State>('s2');
  const staffed = (p: PostId) => !!s2().staff[p];
  const has = (id: string) => s2().got.includes(id);

  // ── 场景参数：区域接上时补一遍、拿到奖励时调一次、高峰 / 员工 / 一班变了调一次 ──
  const sent = new Map<string, number>();
  const tuneScene = (p: PostId, key: string, v: number, force = false) => {
    const rv = host.region(sceneOf(p));
    const k = `${p}|${key}`;
    if (!force && sent.get(k) === v) return;
    if (!rv?.jobs?.tune) return;
    rv.jobs.tune(key, v);
    sent.set(k, v);
  };
  const rewardTunes = (p: PostId, force: boolean) => {
    const def = POST_DEFS[p];
    if (!def) return;
    for (const trio of Object.values(def.rewards)) {
      if (!trio) continue;
      for (const rw of trio) if (has(rw.id)) for (const [k, v] of SERVICE_TUNES[rw.id] ?? []) tuneScene(p, k, v, force);
    }
  };
  const minute = () => g.s.clock.minute;
  /** 现在在第几个高峰（-1 = 不在） */
  const winOf = (p: PostId) => {
    const def = POST_DEFS[p];
    if (!def || !inRush(def, minute())) return -1;
    return def.rush.findIndex(([a, b]) => minute() >= a && minute() < b);
  };
  const rushOf = (p: PostId) => winOf(p) >= 0;
  /** 一个高峰只顶一班（第几天、第几个高峰）：记下顶过的（你或员工） */
  const winKey = (p: PostId, wi = winOf(p)) => `${g.s.clock.day}:${p}:${wi}`;
  const doneWin = new Set<string>();
  const shiftOf = (p: PostId) => (active(g)?.post === p ? 1 : 0);
  host.onRegion((id) => {
    const p = postOfScene.get(id);
    if (!p) return;
    for (const k of [...sent.keys()]) if (k.startsWith(`${p}|`)) sent.delete(k);
    rewardTunes(p, true);
    tuneScene(p, `${p}.staff`, staffed(p) ? 1 : 0, true);
    tuneScene(p, `${p}.rush`, rushOf(p) ? 1 : 0, true);
    tuneScene(p, `${p}.day`, g.s.clock.day, true);
    tuneScene(p, `${p}.shift`, shiftOf(p), true);
  });
  const probeOf = (p: PostId): Record<string, number> | null => {
    const rv = host.region(sceneOf(p));
    if (!rv?.visible || !rv.jobs?.probe) return null;
    return rv.jobs.probe();
  };
  const ringVec = (p: PostId) => new THREE.Vector3(...POST_AT[p].ring);
  const dirDist = (p: PostId) => {
    const [x, z] = POST_AT[p].at;
    const d = host.director.position;
    return Math.hypot(d.x - x, d.z - z);
  };

  // ── 岗位上人不抢动作键（第 2 轮评判：签到位上连按 30 下开了 17 次人物卡） ──
  let muted = false;
  host.cast?.mute(() => muted);

  // ── 一班：开始 ──
  const startableNow = (p: PostId) => rushOf(p) && !doneWin.has(winKey(p)) && canStart(g, p).ok;
  /** 这一班开始时各样活的件数（计件 = 收班时的减开始时的）、这一班到哪个钟点收（高峰结束）、在哪个高峰 */
  let startCounts: Partial<Record<ChoreKind, number>> = {};
  let endAt = 0;
  let runWin = '';
  const tryStart = (p: PostId) => {
    if (!startableNow(p)) return false;
    const def = POST_DEFS[p];
    const wi = winOf(p);
    runWin = winKey(p, wi);
    doneWin.add(runWin);
    startCounts = {};
    for (const c of def?.chores ?? []) startCounts[c] = s2().count[c] ?? 0;
    endAt = def?.rush[wi]?.[1] ?? minute() + (def?.len ?? 90);
    return startShift(g, p);
  };
  g.on('s1/shift-start', (ev) => {
    const p = ev.data?.post as PostId;
    if (!mine.has(p)) return;
    kit.float(host.director, TXT.onShift, 'plain', POST_AT[p].icon);
    kit.ring(`jb:${p}`, null);
    tuneScene(p, `${p}.shift`, 1, true);
    sampleT = 0;
    lastDims = {};
  });
  // 作废（干不到 3 件）：这个高峰还能再开
  g.on('s1/shift-void', (ev) => {
    const p = ev.data?.post as PostId;
    if (!mine.has(p)) return;
    kit.bar(null);
    kit.ring('jb:order', null);
    tuneScene(p, `${p}.shift`, 0, true);
    doneWin.delete(runWin);
  });

  // ── 活：浮动 +1；高峰里第一件活 = 上岗 ──
  g.on('core/chore', (ev) => {
    const kind = ev.data?.kind as ChoreKind;
    const icon = CHORE_ICON[kind];
    if (!icon) return;
    const def = SERVICE_POSTS.map((p) => POST_DEFS[p]).find(
      (d) => d?.chores.includes(kind) && (kind !== 'water.refill' || dirDist(d.post) < AWAY_M),
    );
    if (!def) return;
    const n = (ev.data?.n as number) ?? 1;
    kit.float(host.director, `+${n}`, 'gain', icon);
    if (!active(g)) tryStart(def.post);
  });

  // ── 熟练：解锁的徽章、场景跟着变 ──
  g.on('s2/unlock', (ev) => {
    const kind = ev.data?.chore as ChoreKind;
    const rw = ev.data?.reward as { id: string; name: string; icon: string } | null;
    const def = SERVICE_POSTS.map((p) => POST_DEFS[p]).find((d) => d?.chores.includes(kind));
    if (!def || !rw) return;
    kit.stamp(rw.icon, rw.name);
    for (const [k, v] of SERVICE_TUNES[rw.id] ?? []) tuneScene(def.post, k, v, true);
  });
  g.on('s2/trained', (ev) => {
    const p = ev.data?.post as PostId;
    if (!mine.has(p)) return;
    kit.stamp('roster', TXT.trained);
    tuneScene(p, `${p}.staff`, 1, true);
  });

  // ── 一班：到点（引擎的 len）前自己收，交上收班那一刻的样子；收班 → 计件 → 结果卡 ──
  const sampleNow = (p: PostId) => {
    const def = POST_DEFS[p];
    if (!def) return {};
    const pr = probeOf(p);
    const away = !pr || dirDist(p) > AWAY_M;
    const dims: Record<string, number> = {};
    for (const d of def.dims) {
      const v = away ? 0.2 : pr?.[d.id];
      if (v !== undefined && Number.isFinite(v)) dims[d.id] = v;
    }
    return dims;
  };
  g.on('s1/shift-due', (ev) => {
    const p = ev.data?.post as PostId;
    if (mine.has(p)) endShift(g, sampleNow(p));
  });
  g.on('s1/shift-end', (ev) => {
    const p = ev.data?.post as PostId;
    if (!mine.has(p)) return;
    kit.bar(null);
    kit.ring('jb:order', null);
    tuneScene(p, `${p}.shift`, 0, true);
    const def = POST_DEFS[p];
    if (!def) return;
    const stars = ev.data?.stars as number;
    // 计件：这一班里亲手干完的
    const pieces: Partial<Record<ChoreKind, number>> = {};
    for (const c of def.chores) pieces[c] = (s2().count[c] ?? 0) - (startCounts[c] ?? s2().count[c] ?? 0);
    const pc = pieceCoins(pieces, stars);
    payPieces(g, p, pieces, stars);
    const dims = (ev.data?.dims ?? {}) as Record<string, number>;
    const rows: KitRow[] = def.dims
      .filter((d) => d.id in dims)
      .map((d) => ({ icon: d.icon, stars: Math.max(0, Math.min(3, Math.round(dims[d.id] * 3))) }));
    const mc = mainChore(p);
    rows.push({ icon: CHORE_ICON[mc ?? 'desk.checkin'] ?? 'coin', text: TXT.pieces(pc.n), value: pc.coins });
    const gaveUp = probeOf(p)?.gaveUp ?? 0;
    if (gaveUp > 0) rows.push({ icon: 'cup', text: `${TXT.gaveUp} ${gaveUp}` });
    // 熟练到哪：主活的件数 / 下一档
    if (mc) {
      const n = s2().count[mc] ?? 0;
      const next = TIERS.find((t) => n < t);
      rows.push({ icon: CHORE_ICON[mc] ?? 'racket', text: next ? `${n}/${next}` : `${n}` });
    }
    const can = canTrain(g, p);
    void kit
      .card({
        icon: POST_AT[p].icon,
        title: TXT.name[p],
        stars,
        rows,
        coins: (ev.data?.coins as number) + pc.coins,
        buttons: can
          ? [
              { id: 'train', label: TXT.train, icon: 'roster', primary: true, gives: [{ icon: 'coin', value: -300 }] },
              { id: 'ok', label: TXT.ok },
            ]
          : undefined,
        sec: can ? undefined : 7,
      })
      .then((id) => {
        if (id === 'train') train(g, p);
      });
  });

  // ── 每步：高峰的提示环、走到岗位上 = 上岗、高峰结束收班、员工顶的班、没人管 ──
  const wasRush = new Map<PostId, number>();
  let sampleT = 0;
  let lastDims: Record<string, number> = {};
  let tickT = 0;
  const rushEnded = (p: PostId, wi: number) => {
    const key = winKey(p, wi);
    if (doneWin.has(key)) return;
    doneWin.add(key);
    if (staffed(p)) {
      // 员工顶了这个高峰（S2：pay × (0.4 + 0.6 × 0.55)，比你 ★★★ 少，扣了工资还是正的）
      staffShift(g, p, 0.55);
    } else missedRush(g, p, probeOf(p)?.left ?? 4);
  };
  host.onStep((dt) => {
    tickT -= dt;
    sampleT -= dt;
    if (tickT > 0) return;
    tickT = 0.25;
    let run = active(g);
    // 一班 = 整个高峰：高峰结束就收班（来晚了也一样）
    if (run && mine.has(run.post) && endAt > 0 && minute() >= endAt) {
      endShift(g, sampleNow(run.post));
      run = active(g);
    }
    let mute = false;
    for (const p of SERVICE_POSTS) {
      const wi = winOf(p);
      const rush = wi >= 0;
      tuneScene(p, `${p}.rush`, rush ? 1 : 0);
      tuneScene(p, `${p}.staff`, staffed(p) ? 1 : 0);
      tuneScene(p, `${p}.day`, g.s.clock.day);
      const startable = startableNow(p);
      // 高峰开始：上方一行
      const was = wasRush.get(p) ?? -1;
      if (rush && was < 0 && startable)
        hud.pop(minute() < 14 * 60 ? TXT.rush[p] : TXT.rushEve[p], POST_AT[p].icon as never, 2.4);
      // 高峰结束：没顶的 → 员工顶 / 没人管
      if (!rush && was >= 0 && run?.post !== p) rushEnded(p, was);
      wasRush.set(p, wi);
      // 岗位门口的倒计时环：高峰还剩多少
      if (startable && run?.post !== p) {
        const w = POST_DEFS[p]?.rush[wi];
        const left = w ? (w[1] - minute()) / (w[1] - w[0]) : 0;
        kit.ring(`jb:${p}`, ringVec(p), left, 'clock', left < 0.3 ? 'gold' : 'cream');
      } else kit.ring(`jb:${p}`, null);
      const pr = probeOf(p);
      // 安静区：站在岗位上（柜台里、塔可车里……，高峰过了也一样：收班那一下别把动作键让给"和 X 说话"），
      // 或者一班里在岗位范围里（去毛巾车、换水桶、去窗口取咖啡也算）
      if ((pr && (pr.here ?? 0) >= 1) || (run?.post === p && dirDist(p) < POST_AT[p].r)) mute = true;
      // 走到岗位上 = 上岗
      if (startable && !run && pr && (pr.here ?? 0) >= 1) tryStart(p);
    }
    muted = mute;
    // 一班里：采样 + 条
    const cur = active(g);
    if (!cur || !mine.has(cur.post)) return;
    const p = cur.post;
    const def = POST_DEFS[p];
    if (!def) return;
    if (sampleT <= 0) {
      sampleT = SAMPLE_EVERY;
      const dims = sampleNow(p);
      sample(g, dims);
      lastDims = { ...lastDims, ...dims };
    }
    // 餐车的跑腿：客人头上一个倒计时环（快到点变金色）
    if (p === 'food') {
      const pr = probeOf('food');
      if (pr?.order)
        kit.ring(
          'jb:order',
          new THREE.Vector3(pr.orderX, 2.3, pr.orderZ),
          pr.orderLeft,
          'cup',
          pr.orderLeft < 0.35 ? 'gold' : 'cream',
        );
      else kit.ring('jb:order', null);
    }
    const tier = g.query<(q: PostId) => number>('s2.postTier', () => 0)(p);
    kit.bar({
      icon: POST_AT[p].icon,
      progress: Math.max(0, Math.min(1, (minute() - cur.at) / Math.max(1, endAt - cur.at))),
      dims: def.dims.filter((d) => (d.fromTier ?? 0) <= tier).map((d) => ({ icon: d.icon, v: lastDims[d.id] ?? 0.6 })),
    });
  });
}

/** 这几个岗位用到、ICONS 里还没有的图标（UI 代理以后在 icons.ts 里画了同名的，就用那边的） */
function registerServiceIcons() {
  const S = iconRows;
  registerIcons({
    'jb-desk': S(
      '.....YY.....',
      '....YYyy....',
      '...YYYyyo...',
      '..YYYYyyoo..',
      '.oooooooooo.',
      'BBBBBBBBBBBB',
      'BbbbbbbbbbbB',
      'BbbbbbbbbbbB',
      'nnnnnnnnnnnn',
    ),
    'jb-pickle': S(
      '...GGGG...',
      '..GGgGGG..',
      '.GGGGGgGG.',
      '.GgGGGGGG.',
      '.GGGGgGGg.',
      '..GGGGGg..',
      '...gggg...',
      '....Tt....',
      '....Tt....',
      '....uu....',
    ),
    clock: S(
      '...WWWWWW...',
      '..WWWWWWWW..',
      '.WWWWnWWWWw.',
      'WWWWWnWWWWWw',
      'WWWWWnWWWWWw',
      'WWWWWnnnnWWw',
      'WWWWWWWWWWWw',
      'WWWWWWWWWWWw',
      '.WWWWWWWWWw.',
      '..wWWWWWWw..',
      '...wwwwww...',
    ),
    towel: S(
      '..ZZZZZZZZZZ..',
      '.ZZBBZZZZBBZz.',
      'ZZZBBZZZZBBZzz',
      'ZZZBBZZZZBBZzz',
      'zZZBBZZZZBBZzz',
      '.zzbbzzzzbbzz.',
      '..zzzzzzzzzz..',
    ),
    car: S(
      '...RRRRRRR......',
      '..RAAARAAARR....',
      '.RRAAARAAARRRRR.',
      'RRRRRRRRRRRRRRRR',
      'RRRRRRRRRRRRRRRr',
      'rrrrrrrrrrrrrrrr',
      '.ddd.......ddd..',
      'dSSSd.....dSSSd.',
      '.ddd.......ddd..',
    ),
    net: S(
      'S............S',
      'SWWWWWWWWWWWWS',
      'Sw.w.w.w.w.w.S',
      'S.w.w.w.w.w.wS',
      'Sw.w.w.w.w.w.S',
      'S.w.w.w.w.w.wS',
      'SWWWWWWWWWWWWS',
      'S............S',
      'd............d',
    ),
    umbrella: S(
      '......RR......',
      '....RRRRRR....',
      '..RRWRRRRWRR..',
      '.RRWWRRRRWWRR.',
      'RRRRRRRRRRRRRr',
      'rr.rr.Tt.rr.rr',
      '......Tt......',
      '......Tt......',
      '......Tt......',
      '.....TTt......',
    ),
    tray: S('..TTTTTTTTTT..', '.TtWWWWWWWWtT.', 'TtWWRRWWGGWWtT', 'TtWWRRWWGGWWtT', 'TtttttttttttTt', '.uuuuuuuuuuuu.'),
    crank: S(
      '....SSSS....',
      '...Ss..sS...',
      '...S....S...',
      '...Ss..sS...',
      '....SSSS....',
      '.....Ss.....',
      '.....Ss.....',
      '.....SsTTTT.',
      '.....Ss.TTt.',
      '.....Ss.....',
      '.....dd.....',
    ),
    cup: S(
      '..W.W.....',
      '...W.W....',
      '..........',
      '.TTTTTT...',
      '.TWWWWTTT.',
      '.TTTTTT.T.',
      '.TTTTTTTT.',
      '.tttttt...',
      '..uuuu....',
    ),
    bird: S(
      '...nnn......',
      '..nWnnn.....',
      '.Yynnnnn....',
      '...nnnnnnn..',
      '....nnnnnnnn',
      '.....bbbb...',
      '......Y.Y...',
    ),
    scanner: S(
      '.dddddddd...',
      'dSSSSSSSSd..',
      'dSRRSSSSSSd.',
      'dSSSSSSSSSSd',
      '.ddddSSSSdd.',
      '.....dSSd...',
      '.....dSSd...',
      '.....dSSd...',
      '.....dddd...',
    ),
    kiosk: S(
      '.SSSSSSSS.',
      '.SAAAAAASs',
      '.SAWWAAASs',
      '.SAAAAAASs',
      '.SAAAAAASs',
      '.SSSSSSSSs',
      '.SBBBBBBSs',
      '.SSSSSSSSs',
      '...SSSs...',
      '...SSSs...',
      '...SSSs...',
      '.SSSSSSSs.',
    ),
  });
}
