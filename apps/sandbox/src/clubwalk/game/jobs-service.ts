// S1 顶岗 + S2 熟练：代客（clubpark）、前台（clubdesk）、匹克球（clubpickle）、餐车（clubfood）。子代理 JOBS-B 负责。
// 说明：docs/lab/2026-11-26-stier/jobs-service.md。
//
// 怎么玩（玩家视角）：
//   - 高峰（岗位表的 rush）一到，那个场景自己"忙起来"：前台队伍排出大门、代客的车堵在车道、拍架插满、塔可车排长队。
//     上方冒一行"前台排队了"，岗位上方挂一个倒计时小环（高峰还剩多少）。
//   - 总监走到岗位上（柜台里、代客台边、匹克球场里、塔可车窗口）或者在那儿干完第一件活 = 开始"一班"（不弹菜单）。
//     左上日钟下面一条：这一班过了多少 + 每一项现在几颗星（场景的 probe 采样）。每干完一件活头上冒 +1。
//   - 一班到点（60 游戏分钟 ≈ 1 分钟）结束：拇指区一张结果卡（星、每一项的星、进账、这样活熟练到哪）。
//   - 活干熟了（5 / 20 / 60 件）：大图标落下来（kit.stamp），场景里的东西跟着变（RegionJobs.tune：扫码枪、自助签到机……）。
//   - 主活第 3 档、钱够：结果卡上多一个"教一个人"：之后岗位上站着一个员工（场景里看得见），每天收盘扣工资。
// 状态都在 clubsite/game（S1、S2）里；这里只读状态、调命令、画界面。不用 Math.random。
import * as THREE from 'three';
import {
  active,
  canStart,
  canTrain,
  inRush,
  mainChore,
  POST_DEFS,
  POST_SCENE,
  type PostId,
  sample,
  startShift,
  TIERS,
  train,
} from '../../clubsite/game';
import { SERVICE_POSTS, SERVICE_TUNES } from '../../clubsite/game/posts-service';
import type { S2State } from '../../clubsite/game/s2-mastery';
import type { ChoreKind } from '../../clubsite/game/types';
import { iconRows, type KitRow, registerIcons } from '../../clubsite/hud';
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
  staffPop: '有人守了',
  capped: '今天顶够了',
};

/** 岗位：在哪个场景、头顶的环挂在哪（世界 x, z）、岗位图标 */
const POST_AT: Record<string, { at: [number, number]; icon: string }> = {
  desk: { at: [56.4, 9.0], icon: 'jb-desk' },
  valet: { at: [64.6, 1.0], icon: 'key' },
  pickle: { at: [44.9, 7.5], icon: 'jb-pickle' },
  food: { at: [-30.5, -30.5], icon: 'tray' },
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

/** 采样间隔（真实秒） */
const SAMPLE_EVERY = 2;
/** 总监离岗位多远（米）算"人不在"：采样按 0.25 记（准则 5：没人管就往下掉） */
const AWAY_M = 26;

export function presentJobsService(host: GameHost): void {
  const { game: g, kit, hud } = host;
  registerServiceIcons();
  const mine = new Set<PostId>(SERVICE_POSTS);
  const sceneOf = (p: PostId) => POST_SCENE[p];
  const postOfScene = new Map(SERVICE_POSTS.map((p) => [sceneOf(p), p] as const));
  const s2 = () => g.st<S2State>('s2');
  const staffed = (p: PostId) => !!s2().staff[p];
  const has = (id: string) => s2().got.includes(id);

  // ── 场景参数：区域接上时补一遍、拿到奖励时调一次、高峰 / 员工变了调一次 ──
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
  const rushOf = (p: PostId) => {
    const def = POST_DEFS[p];
    return !!def && inRush(def, minute());
  };
  /** 一个高峰只顶一班（第几天、第几个高峰）：同一个高峰里干完一班接着干活不再开第二班 */
  const winKey = (p: PostId) => {
    const def = POST_DEFS[p];
    const wi = def ? def.rush.findIndex(([a, b]) => minute() >= a && minute() < b) : -1;
    return `${g.s.clock.day}:${p}:${wi}`;
  };
  const doneWin = new Set<string>();
  // 区域在游戏层建好之前就接上了的（开局就在画面里的前台、代客）：mount.ts 只在 attached() 里挂 onChore，这些漏了 —— 这里补挂
  //（只在登记 onRegion 的那一下补；以后接上的由 mount 挂，不重复）
  let early = true;
  host.onRegion((id, v) => {
    const p = postOfScene.get(id);
    if (!p) return;
    if (early) v.jobs?.onChore?.((kind, n) => host.chore(kind as ChoreKind, n ?? 1));
    for (const k of [...sent.keys()]) if (k.startsWith(`${p}|`)) sent.delete(k);
    rewardTunes(p, true);
    tuneScene(p, `${p}.staff`, staffed(p) ? 1 : 0, true);
    tuneScene(p, `${p}.rush`, rushOf(p) ? 1 : 0, true);
    tuneScene(p, `${p}.day`, g.s.clock.day, true);
  });
  early = false;
  const probeOf = (p: PostId): Record<string, number> | null => {
    const rv = host.region(sceneOf(p));
    if (!rv?.visible || !rv.jobs?.probe) return null;
    return rv.jobs.probe();
  };
  const atVec = (p: PostId, dy = 2.7) => {
    const [x, z] = POST_AT[p].at;
    return new THREE.Vector3(x, dy, z);
  };
  const dirDist = (p: PostId) => {
    const [x, z] = POST_AT[p].at;
    const d = host.director.position;
    return Math.hypot(d.x - x, d.z - z);
  };

  // ── 一班：开始 ──
  const startableNow = (p: PostId) => rushOf(p) && !staffed(p) && !doneWin.has(winKey(p)) && canStart(g, p).ok;
  const tryStart = (p: PostId) => {
    if (!startableNow(p)) return false;
    doneWin.add(winKey(p));
    return startShift(g, p);
  };
  g.on('s1/shift-start', (ev) => {
    const p = ev.data?.post as PostId;
    if (!mine.has(p)) return;
    kit.float(host.director, TXT.onShift, 'plain', POST_AT[p].icon);
    kit.ring(`jb:${p}`, null);
    sampleT = 0;
    lastDims = {};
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

  // ── 熟练：解锁的大图标、场景跟着变 ──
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

  // ── 一班：结束 → 结果卡 ──
  g.on('s1/shift-end', (ev) => {
    const p = ev.data?.post as PostId;
    if (!mine.has(p)) return;
    kit.bar(null);
    const def = POST_DEFS[p];
    if (!def) return;
    const dims = (ev.data?.dims ?? {}) as Record<string, number>;
    const rows: KitRow[] = def.dims
      .filter((d) => d.id in dims)
      .map((d) => ({ icon: d.icon, stars: Math.max(0, Math.min(3, Math.round(dims[d.id] * 3))) }));
    // 熟练到哪：主活的图标 + 件数 / 下一档
    const mc = mainChore(p);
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
        stars: ev.data?.stars as number,
        rows,
        coins: ev.data?.coins as number,
        buttons: can
          ? [
              { id: 'train', label: `${TXT.train}`, icon: 'roster', primary: true },
              { id: 'ok', label: TXT.ok },
            ]
          : undefined,
        sec: can ? undefined : 6,
      })
      .then((id) => {
        if (id === 'train') train(g, p);
      });
  });

  // ── 每步：高峰的提示环、走到岗位上 = 上岗、一班里采样 + 左上的条 ──
  const wasRush = new Map<PostId, boolean>();
  let sampleT = 0;
  let lastDims: Record<string, number> = {};
  let tickT = 0;
  host.onStep((dt) => {
    tickT -= dt;
    sampleT -= dt;
    if (tickT > 0) return;
    tickT = 0.25;
    const run = active(g);
    for (const p of SERVICE_POSTS) {
      const rush = rushOf(p);
      const st = staffed(p);
      tuneScene(p, `${p}.rush`, rush ? 1 : 0);
      tuneScene(p, `${p}.staff`, st ? 1 : 0);
      tuneScene(p, `${p}.day`, g.s.clock.day);
      const startable = startableNow(p);
      // 高峰开始：上方一行（只在还能顶的时候）
      if (rush && !wasRush.get(p) && startable)
        hud.pop(minute() < 14 * 60 ? TXT.rush[p] : TXT.rushEve[p], POST_AT[p].icon as never, 2.4);
      wasRush.set(p, rush);
      // 岗位上方的倒计时环：高峰还剩多少
      if (startable && run?.post !== p) {
        const def = POST_DEFS[p];
        const w = def?.rush.find(([a, b]) => minute() >= a && minute() < b);
        const left = w ? (w[1] - minute()) / (w[1] - w[0]) : 0;
        kit.ring(`jb:${p}`, atVec(p), left, 'clock');
      } else kit.ring(`jb:${p}`, null);
      // 走到岗位上 = 上岗
      if (startable && !run) {
        const pr = probeOf(p);
        if (pr && (pr.here ?? 0) >= 1) tryStart(p);
      }
    }
    // 一班里：采样 + 条
    const cur = active(g);
    if (!cur || !mine.has(cur.post)) return;
    const p = cur.post;
    const def = POST_DEFS[p];
    if (!def) return;
    if (sampleT <= 0) {
      sampleT = SAMPLE_EVERY;
      const pr = probeOf(p);
      const away = !pr || dirDist(p) > AWAY_M;
      const dims: Record<string, number> = {};
      for (const d of def.dims) {
        const v = away ? 0.25 : pr?.[d.id];
        if (v !== undefined && Number.isFinite(v)) dims[d.id] = v;
      }
      sample(g, dims);
      lastDims = { ...lastDims, ...dims };
    }
    const tier = g.query<(q: PostId) => number>('s2.postTier', () => 0)(p);
    kit.bar({
      icon: POST_AT[p].icon,
      progress: Math.max(0, Math.min(1, (minute() - cur.at) / def.len)),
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
