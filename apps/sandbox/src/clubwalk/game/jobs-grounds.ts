// S1 顶岗 + S2 熟练：红土（clubclay）、硬地（clubcourts）、中心球场（clubstadium）、喷泉广场（clubplaza）。子代理 JOBS-A 负责。
// 玩家视角和取舍：docs/lab/2026-11-26-stier/jobs-grounds.md。
//
// 演出只做这几件事（数都在 clubsite/game 里算）：
//   - 高峰开始：叫场景"弄乱"（tune <post>.mess）、约场的人来等（<post>.crowd 1）、有自动的就转一阵（<post>.spray）；场景没建 → 画面边上一个"等"泡指过去。
//   - 总监在高峰里拿起这个场景的工具（probe()._work）→ startShift；左上一条（kit.bar）；每 SAMPLE_MIN 游戏分钟按 probe() 采样；
//     每项都到 READY → 提前收班（剩下的时间按干完的样子补样）；到点由 S1 自己收。
//   - 收班（s1/shift-end）→ 拇指区结果卡；能教人了，卡上多一个"教一个人"。约场的人进场打球（<post>.crowd 2）。
//   - 活的计数（core/chore）→ 头上冒 +1；熟练到档（s2/unlock）→ kit.stamp + 按拿到的奖励改场景参数（tune）。
//   - 教出员工（s2.staffed）→ 场景里站一个员工（<post>.staff 1），高峰里他干（staff 2），高峰过半记他那一班（staffShift）。
//   - 高峰过了这里一班也没人顶 → 约场的人走掉（crowd 3）+ 日志一行（missedRush）。
import * as THREE from 'three';
import type { Game } from '../../clubsite/game';
import {
  finishPlan,
  GROUND_POSTS,
  type GroundPost,
  isReady,
  missedRush,
  ontimeOf,
  POSTS_GROUNDS,
  READY,
  rushIndex,
  SAMPLE_MIN,
  staffShift,
} from '../../clubsite/game/posts-grounds';
import { active, canStart, endShift, type ShiftResult, sample, startShift } from '../../clubsite/game/s1-shift';
import { canTrain, TRAIN_FEE, train } from '../../clubsite/game/s2-mastery';
import type { ChoreKind, PostId } from '../../clubsite/game/types';
import type { GameHost, RegionView } from './host';
import { registerGroundIcons } from './jobs-grounds-icons';

/** 演出里的字（以后进 i18n） */
const TXT = {
  start: '开工',
  wait: '等场子',
  train: `教一个人 −${TRAIN_FEE}`,
  ok: '好',
  staffOn: '员工上岗',
  ready: '✓',
};

interface PostView {
  region: string;
  /** 画面边上的"等"泡指向哪（场景没建时） */
  anchor: string;
  /** 一班的条 / 结果卡的大图标 */
  icon: string;
  /** 总监在这个范围里（世界坐标，米）才算"在这个岗位上" */
  inside(x: number, z: number): boolean;
  /** 拿到的奖励 → 场景参数（按全部拿到的算一遍） */
  tunes(has: (id: string) => boolean): [string, number][];
}

const VIEWS: Record<GroundPost, PostView> = {
  clay: {
    region: 'clubclay',
    anchor: 'clay.far',
    icon: 'drag',
    inside: (x, z) => x > -0.5 && x < 36 && z > 15 && z < 35,
    tunes: (has) => [
      ['clay.matWidth', has('wide-mat') ? 3.4 : 2.4],
      ['clay.dragSpeed', has('groom-cart') ? 2.2 : 1.4],
      ['clay.brushR', has('line-brush') ? 0.55 : 0.32],
      ['clay.brushSpeed', has('line-roller') ? 2.6 : 1.8],
      ['clay.hoseLen', has('long-hose') ? 28 : 18],
      ['clay.sprayK', has('fan-nozzle') ? 1.8 : 1.25],
      ['clay.sprinklers', (has('clay-sprinkler') ? 1 : 0) + (has('clay-sprinkler-2') ? 1 : 0)],
    ],
  },
  courts: {
    region: 'clubcourts',
    anchor: 'courts.junior.e',
    icon: 'ball',
    // 会员场（outer_1）+ 两片青训场
    inside: (x, z) => (x > -34 && x < 0 && z > 15 && z < 35) || (x > -34 && x < 34 && z > -3 && z < 15),
    tunes: (has) => [
      ['courts.pickerCap', has('ball-tube') ? 90 : 60],
      ['courts.pickerSpeed', has('ball-cart') ? 2.2 : 0],
      ['courts.autoFeed', has('ball-machine-2') ? 1 : 0],
      ['courts.blowK', (has('blower') ? 1.5 : 1) * (has('blower-pack') ? 1.3 : 1)],
      ['courts.windScreen', has('wind-screen') ? 1 : 0],
    ],
  },
  stadium: {
    region: 'clubstadium',
    anchor: 'stadium',
    icon: 'broom',
    inside: (x, z) => x > -26 && x < 26 && z > -40 && z < -8,
    tunes: (has) => [
      ['stadium.lineW', has('line-cart') ? 1.8 : 1],
      ['stadium.markerSpeed', has('laser-guide') ? 2.3 : 0],
      ['stadium.crew', has('stadium-crew') ? 1 : 0],
    ],
  },
  plaza: {
    region: 'clubplaza',
    anchor: 'plaza',
    icon: 'net',
    inside: (x, z) => x > 28 && x < 60 && z > -40 && z < -6,
    tunes: (has) => [
      ['plaza.skimK', has('long-net') ? 1.8 : 1],
      ['plaza.sweepK', has('leaf-vac') ? 2 : 1],
      ['plaza.filter', has('fountain-filter') ? 1 : 0],
    ],
  },
};

const POST_OF_REGION: Record<string, GroundPost> = Object.fromEntries(
  GROUND_POSTS.map((p) => [VIEWS[p].region, p]),
) as Record<string, GroundPost>;

/** 活 → 冒 +1 时的小图标 */
const CHORE_ICON: Partial<Record<ChoreKind, string>> = {
  'clay.drag': 'drag',
  'clay.line': 'broom',
  'clay.water': 'water',
  'courts.balls': 'ball',
  'courts.sand': 'broom',
  'courts.squeegee': 'water',
  'courts.machine': 'ball',
  'stadium.line': 'broom',
  'stadium.sand': 'broom',
  'stadium.cups': 'cup',
  'plaza.leaf': 'net',
  'plaza.flower': 'water',
};

const isGround = (p: PostId | undefined | null): p is GroundPost =>
  !!p && (GROUND_POSTS as readonly string[]).includes(p);

export function presentJobsGrounds(host: GameHost): void {
  registerGroundIcons();
  const g = host.game;
  const { kit, play } = host;
  const has = (id: string) => g.query<(id: string) => boolean>('s2.has', () => false)(id);
  const staffed = (p: GroundPost) => g.query<(p: PostId) => boolean>('s2.staffed', () => false)(p);
  const tierOf = (p: GroundPost) => g.query<(p: PostId) => number>('s2.postTier', () => 0)(p);

  /** 每个岗位演出这边记的事（不存档：从钟和游戏状态能推回来） */
  interface Mem {
    rush: number;
    /** 这个高峰（day*10+i）弄乱过 / 收过班 / 员工记过账 / 记过"没人来" */
    messed: number;
    done: number;
    staffPaid: number;
    missed: number;
    /** 约场的人打到几点（当天分钟） */
    playUntil: number;
    crowd: number;
    staff: number;
  }
  const mem = Object.fromEntries(
    GROUND_POSTS.map((p) => [
      p,
      { rush: -1, messed: -1, done: -1, staffPaid: -1, missed: -1, playUntil: -1, crowd: -1, staff: -1 },
    ]),
  ) as Record<GroundPost, Mem>;
  const rushKey = (i: number) => g.s.clock.day * 10 + i;

  const view = (p: GroundPost): RegionView | null => host.region(VIEWS[p].region);
  const tune = (p: GroundPost, key: string, v: number) => view(p)?.jobs?.tune?.(key, v);
  const applyTunes = (p: GroundPost) => {
    for (const [k, v] of VIEWS[p].tunes(has)) tune(p, k, v);
  };
  const setCrowd = (p: GroundPost, c: number) => {
    if (mem[p].crowd === c) return;
    mem[p].crowd = c;
    tune(p, `${p}.crowd`, c);
  };
  const setStaff = (p: GroundPost, s: number) => {
    if (mem[p].staff === s) return;
    mem[p].staff = s;
    tune(p, `${p}.staff`, s);
  };

  /** 按钟和游戏状态把一个岗位的场景摆对（每 0.25 秒） */
  const sync = (p: GroundPost) => {
    const def = POSTS_GROUNDS[p];
    if (!def) return;
    const m = mem[p];
    const minute = g.s.clock.minute;
    const ri = rushIndex(def, minute);
    const run = active(g);
    const mine = run?.post === p;
    // 高峰换了：上一个高峰收尾
    if (m.rush !== ri) {
      if (m.rush >= 0) endRush(p, rushKey(m.rush));
      m.rush = ri;
    }
    const key = ri >= 0 ? rushKey(ri) : -1;
    const v = view(p);
    // 高峰开始（或者场景在高峰里才接上）：弄乱、喷灌转一阵
    if (ri >= 0 && m.messed !== key && m.done !== key && v?.jobs) {
      m.messed = key;
      tune(p, `${p}.mess`, 1);
      tune(p, `${p}.spray`, 1);
    }
    // 员工
    const st = staffed(p);
    setStaff(p, st ? (ri >= 0 && m.staffPaid !== key ? 2 : 1) : 0);
    if (st && ri >= 0 && m.staffPaid !== key && minute - def.rush[ri][0] >= 40) {
      m.staffPaid = key;
      m.done = key;
      if (staffShift(g, p) > 0) m.playUntil = minute + 90;
    }
    // 约场的人
    let crowd = 0;
    if (minute < m.playUntil) crowd = 2;
    else if (
      mine ||
      (ri >= 0 && m.done !== key && (g.st<{ today: Record<string, number> }>('s1').today[p] ?? 0) < def.cap)
    )
      crowd = 1;
    else if (m.crowd === 3) crowd = 3;
    setCrowd(p, crowd);
    // 场景还没建：画面边上一个"等"泡指过去
    const want = crowd === 1 && !v?.visible;
    const a = host.anchor(VIEWS[p].anchor);
    if (want && a) play.bubble(`jg:${p}`, new THREE.Vector3(a[0], 1.6, a[1]), TXT.wait, 0);
    else play.bubble(`jg:${p}`, null);
  };

  /** 一个高峰过去了：没人顶 → 约场的人走掉 + 日志 */
  const endRush = (p: GroundPost, key: number) => {
    const m = mem[p];
    const run = active(g);
    if (m.done === key || run?.post === p || m.missed === key) return;
    // 员工在岗：高峰过半前没记上（场景没看着、或者钟跳过去了）→ 现在补记
    if (staffed(p)) {
      if (m.staffPaid !== key) {
        m.staffPaid = key;
        m.done = key;
        staffShift(g, p);
      }
      return;
    }
    m.missed = key;
    missedRush(g, p);
    setCrowd(p, 3);
  };

  // ── 一班 ──
  let shift: {
    post: GroundPost;
    lastSample: number;
    probeT: number;
    dims: Record<string, number>;
    okDims: Set<string>;
    rush: number;
  } | null = null;

  const dimsNow = (p: GroundPost, elapsed: number): Record<string, number> => {
    const def = POSTS_GROUNDS[p];
    const pr = view(p)?.jobs?.probe?.() ?? {};
    const out: Record<string, number> = {};
    for (const d of def?.dims ?? []) if (d.id !== 'ontime') out[d.id] = Math.max(0, Math.min(1, pr[d.id] ?? 0));
    if (def?.dims.some((d) => d.id === 'ontime'))
      out.ontime = ontimeOf(elapsed, def.len, isReady(p, { ...out, ontime: 1 }, tierOf(p)));
    return out;
  };

  const showBar = (p: GroundPost, elapsed: number, dims: Record<string, number>) => {
    const def = POSTS_GROUNDS[p];
    if (!def) return;
    const tier = tierOf(p);
    kit.bar({
      icon: VIEWS[p].icon,
      progress: Math.min(1, elapsed / def.len),
      dims: def.dims.filter((d) => (d.fromTier ?? 0) <= tier).map((d) => ({ icon: d.icon, v: dims[d.id] ?? 0 })),
    });
  };

  const tryStart = () => {
    if (active(g)) return;
    const me = host.director.position;
    for (const p of GROUND_POSTS) {
      if (staffed(p)) continue;
      const v = view(p);
      if (!v?.visible || !v.jobs?.probe) continue;
      if (!VIEWS[p].inside(me.x, me.z)) continue;
      if (!canStart(g, p).ok) continue;
      if ((v.jobs.probe()._work ?? 0) < 1) continue;
      if (!startShift(g, p)) continue;
      const ri = rushIndex(POSTS_GROUNDS[p] as NonNullable<(typeof POSTS_GROUNDS)[GroundPost]>, g.s.clock.minute);
      shift = { post: p, lastSample: g.s.clock.minute, probeT: 0, dims: {}, okDims: new Set(), rush: rushKey(ri) };
      kit.float(host.director, TXT.start, 'plain', VIEWS[p].icon);
      const dims = dimsNow(p, 0);
      shift.dims = dims;
      sample(g, dims);
      showBar(p, 0, dims);
      return;
    }
  };

  /** 收班：补样（一半过程一半结果，finishPlan），再交给 S1 结算 */
  const finish = (p: GroundPost, dims: Record<string, number>, elapsed: number, early: boolean) => {
    const run = active(g);
    const def = POSTS_GROUNDS[p];
    if (!run || !def || !shift) return;
    const sampled = Math.max(0, ...Object.values(run.n));
    const plan = finishPlan(elapsed, def.len, sampled, early);
    for (let i = plan.fill + plan.final; i > 0; i--) sample(g, dims);
    mem[p].done = shift.rush;
    endShift(g);
  };

  const tickShift = (dt: number) => {
    const run = active(g);
    if (!shift || !run || run.post !== shift.post) return;
    const p = shift.post;
    const def = POSTS_GROUNDS[p];
    if (!def) return;
    // 快到点了（S1 下一步就会自己收）：先按收班那一刻补样
    const el = g.s.clock.minute - run.at;
    if (el >= def.len - 1.5) {
      finish(p, dimsNow(p, el), el, false);
      return;
    }
    shift.probeT -= dt;
    if (shift.probeT > 0) return;
    shift.probeT = 0.5;
    const elapsed = g.s.clock.minute - run.at;
    const dims = dimsNow(p, elapsed);
    shift.dims = dims;
    showBar(p, elapsed, dims);
    // 一项刚到线：头上冒个勾
    const tier = tierOf(p);
    for (const d of def.dims) {
      if ((d.fromTier ?? 0) > tier || d.id === 'ontime') continue;
      const ok = (dims[d.id] ?? 0) >= (READY[p][d.id] ?? 0.85);
      if (ok && !shift.okDims.has(d.id)) kit.float(host.director, TXT.ready, 'gain', d.icon);
      if (ok) shift.okDims.add(d.id);
      else shift.okDims.delete(d.id);
    }
    while (g.s.clock.minute - shift.lastSample >= SAMPLE_MIN) {
      shift.lastSample += SAMPLE_MIN;
      sample(g, dims);
    }
    if (isReady(p, dims, tier)) finish(p, dims, elapsed, true);
  };

  // 收班：结果卡（拇指区）；能教人了多一个按钮
  g.on('s1/shift-end', (ev) => {
    const res = ev.data as unknown as ShiftResult;
    if (!isGround(res.post)) return;
    const p = res.post;
    kit.bar(null);
    const m = mem[p];
    if (shift?.post === p) m.done = shift.rush;
    shift = null;
    m.playUntil = g.s.clock.minute + 90;
    sync(p);
    void showCard(g, p, res);
  });

  const showCard = async (game: Game, p: GroundPost, res: ShiftResult) => {
    const def = POSTS_GROUNDS[p];
    if (!def) return;
    const trainable = canTrain(game, p);
    const pick = await kit.card({
      icon: VIEWS[p].icon,
      stars: res.stars,
      rows: def.dims
        .filter((d) => d.id in res.dims)
        .map((d) => ({ icon: d.icon, stars: Math.max(0, Math.min(3, Math.round((res.dims[d.id] ?? 0) * 3))) })),
      coins: res.coins,
      buttons: trainable
        ? [
            { id: 'train', label: TXT.train, icon: 'roster' },
            { id: 'ok', label: TXT.ok, primary: true },
          ]
        : undefined,
    });
    if (pick === 'train' && train(game, p)) {
      stamp('roster', TXT.staffOn);
      sync(p);
    }
  };

  /** 盖章排队：同时解锁好几样（一次跨两档）一个一个落，不叠在一起 */
  let stampAt = 0;
  const stamp = (icon: string, text: string) => {
    const now = performance.now();
    const at = Math.max(now, stampAt);
    stampAt = at + 1900;
    if (at <= now) kit.stamp(icon, text);
    else setTimeout(() => kit.stamp(icon, text), at - now);
  };

  // 熟练：每个单位冒 +1；到档盖章、换参数
  g.on('core/chore', (ev) => {
    const kind = ev.data?.kind as ChoreKind;
    const icon = CHORE_ICON[kind];
    if (!icon) return;
    kit.float(host.director, '+1', 'gain', icon);
  });
  g.on('s2/unlock', (ev) => {
    const kind = ev.data?.chore as ChoreKind;
    const rw = ev.data?.reward as { icon: string; name: string } | null;
    const p = GROUND_POSTS.find((q) => POSTS_GROUNDS[q]?.chores.includes(kind));
    if (!p) return;
    if (rw) stamp(rw.icon, rw.name);
    applyTunes(p);
  });
  g.on('s2/trained', (ev) => {
    const p = ev.data?.post as PostId;
    if (isGround(p)) sync(p);
  });
  g.on('core/dawn', () => {
    for (const p of GROUND_POSTS) mem[p].playUntil = -1;
  });

  // 场景接上（第一次走近）：补上奖励的参数、员工、这个高峰的样子
  host.onRegion((id) => {
    const p = POST_OF_REGION[id];
    if (!p) return;
    applyTunes(p);
    mem[p].crowd = -1;
    mem[p].staff = -1;
    sync(p);
  });

  let syncT = 0;
  host.onStep((dt) => {
    syncT -= dt;
    if (syncT <= 0) {
      syncT = 0.25;
      for (const p of GROUND_POSTS) sync(p);
      tryStart();
    }
    tickShift(dt);
  });

  // 调试 / 场景脚本：window.__jobsGrounds
  (window as unknown as Record<string, unknown>).__jobsGrounds = {
    mem,
    shift: () => shift,
    probe: (p: GroundPost) => view(p)?.jobs?.probe?.() ?? null,
    dims: (p: GroundPost) => dimsNow(p, 0),
    tune,
  };
}
