// S1 顶岗 + S2 熟练：红土（clubclay）、硬地（clubcourts）、中心球场（clubstadium）、喷泉广场（clubplaza）。子代理 JOBS-A 负责。
// 玩家视角和取舍：docs/lab/2026-11-26-stier/jobs-grounds.md。第 2、3 版只开红土（OPEN_GROUND_POSTS），另外三个的场景接口留着。
//
// 演出只做这几件事（数都在 clubsite/game 里算）：
//   - 高峰开始：叫场景把后场"弄乱"（tune <post>.mess）、约场的会员到门外等（<post>.crowd 1）、有喷灌就转一阵（<post>.spray）；
//     等着的会员头上挂一个"等"（host.attention.mark：人在画面外就是边缘指针）；等过 WAIT_OK 分钟跺脚（<post>.impatient）、标记变红。
//   - 总监在高峰里拿起这个场景的工具（probe()._work）→ startShift；左上一条（host.attention.bar，只有岗位 + 时间）；每 SAMPLE_MIN 游戏分钟按 probe() 采样；
//     每项都到 READY → 提前收班（剩下的时间按干完的样子补样，最后一份交 endShift）；到点 S1 先发 s1/shift-due，这时交最后一份。
//     一班里总监在岗位范围内：场景里的人不抢动作键（cast.mute）；人物卡开着：这一班的钟停走（pauseShift）。
//   - 收班（s1/shift-end）→ 拇指区结果卡；能教人了，卡上多一个"教一个人"。约场的人进场打球（<post>.crowd 2）。
//   - 活的计数（core/chore）→ 头上冒 +1；熟练到档（s2/unlock）→ kit.stamp + 按拿到的奖励改场景参数（tune）。
//   - 教出员工（s2.staffed）→ 场景里站一个员工（<post>.staff 1），高峰里他拖场（staff 2），高峰过 40 分钟记他那一班（S2 的 staffShift，
//     分数 STAFF_SCORE）。总监在高峰里拿起工具 = 接手：员工走开（staff 0），这一班按总监干的算。
//   - 不把答案写出来（review-2 第 0 条）：一项到线 → 场景把这一样收齐、闪一下、门外的会员点头（<post>.settle）；
//     第一次摸对 / 吃亏 → 老会员说一句（<post>.react）+ 日志"因为……"；结果卡的标题是会员的一句话；卡住 20 秒 → 工具上冒亮点（<post>.hint）。
//   - 高峰过了这里一班也没人顶 → 约场的人走掉（crowd 3）+ 日志一行（missedRush）。
import * as THREE from 'three';
import type { Game } from '../../clubsite/game';
import {
  finishFill,
  GROUND_POSTS,
  type GroundPost,
  isReady,
  missedRush,
  OPEN_GROUND_POSTS,
  POSTS_GROUNDS,
  pauseShift,
  READY,
  rushIndex,
  SAMPLE_MIN,
  STAFF_SCORE,
  WAIT_OK,
  waitOf,
} from '../../clubsite/game/posts-grounds';
import { active, canStart, endShift, type ShiftResult, sample, startShift } from '../../clubsite/game/s1-shift';
import { canTrain, staffShift, TRAIN_FEE, train } from '../../clubsite/game/s2-mastery';
import type { ChoreKind, PostId } from '../../clubsite/game/types';
import { registerActionIcon } from '../../clubsite/hud';
import type { GameHost, RegionView } from './host';
import { registerGroundIcons } from './jobs-grounds-icons';

/** 演出里的字（以后进 i18n） */
const TXT = {
  start: '开工',
  takeOver: '接手',
  train: `教一个人 −${TRAIN_FEE}`,
  ok: '好',
  staffOn: '员工上岗',
  rumor: '一早就有人约了红土，不知道场子拖了没有',
};

/** 结果卡上会员的一句话（事后的反馈：讲发生了什么，不讲差多少分）。按最差的那一项挑；都好 = 夸 */
const SAY: Record<string, string> = {
  smooth: '底线这儿坑坑洼洼的',
  lines: '线看不清啊',
  damp: '太干了，一跑就起尘',
  puddle: '底线后面一滩水',
  wait: '等了好一阵',
  ok: '还行，能打',
  great: '今天这场子真舒服',
};
/** 第一次摸对 / 第一次吃亏：日志里一句"因为……"（只记一次），门外的会员说一句（场景的 react 3 / 4 / 5） */
const TIPS: Record<string, { text: string; react: number }> = {
  order: { text: '因为先拖平、再扫线，线一遍就干净了', react: 3 },
  cover: { text: '因为扫完线又拖了一遍，线又被土盖住了', react: 4 },
  puddle: { text: '因为水管对着一处浇太久，底线后面积了水', react: 5 },
  even: { text: '因为边走边浇，后场湿得匀、没积水', react: 7 },
};
/** 高峰里在红土上空着手站了这么久（真实秒）：拖垫上冒一小簇亮点（不带字的提示） */
const STUCK_SEC = 20;

interface PostView {
  region: string;
  /** 等着的会员站哪（头上挂"等"的标记；人在画面外就贴着画面边） */
  waitAt: [number, number];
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
    waitAt: [35.5, 19.6],
    icon: 'drag',
    inside: (x, z) => x > -0.5 && x < 36 && z > 15 && z < 35,
    tunes: (has) => [
      ['clay.matWidth', has('wide-mat') ? 3.4 : 2.4],
      ['clay.dragSpeed', has('groom-cart') ? 2.2 : 1.4],
      ['clay.brushR', has('line-brush') ? 0.55 : 0.32],
      ['clay.brushSpeed', has('line-roller') ? 2.6 : 1.8],
      ['clay.hoseLen', has('long-hose') ? 28 : 18],
      ['clay.sprayK', has('fan-nozzle') ? 1.8 : 1.25],
      ['clay.waterSpeed', has('fan-nozzle') ? 2.0 : 1.4],
      ['clay.sprinklers', (has('clay-sprinkler') ? 1 : 0) + (has('clay-sprinkler-2') ? 1 : 0)],
    ],
  },
  courts: {
    region: 'clubcourts',
    waitAt: [17, 6],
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
    waitAt: [0, -21],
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
    waitAt: [44, -13],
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
  impatient: number;
}

interface Shift {
  post: GroundPost;
  lastSample: number;
  probeT: number;
  dims: Record<string, number>;
  okDims: Set<string>;
  rush: number;
  /** 这个高峰几点开始（会员几点到门口：等了多久从这里算） */
  rushStart: number;
  /** 这一班里线最好到过多少（之后掉下去 = 扫完又被拖垫盖了） */
  linesMax: number;
  /** 这一班里已经"收齐"过的项（每项只收一次、只点一次头） */
  settled: Set<string>;
}

export function presentJobsGrounds(host: GameHost): void {
  registerGroundIcons();
  // 拿着水管时动作键是"浇水"（水滴），拿/放键别也是水滴
  for (const t of ['放下 水管', '收水管', '放下 拖垫', '放下 扫线刷']) registerActionIcon(t, 'hand');
  const g = host.game;
  const { kit } = host;
  const has = (id: string) => g.query<(id: string) => boolean>('s2.has', () => false)(id);
  const staffed = (p: GroundPost) => g.query<(p: PostId) => boolean>('s2.staffed', () => false)(p);
  const tierOf = (p: GroundPost) => g.query<(p: PostId) => number>('s2.postTier', () => 0)(p);
  const isOpen = (p: GroundPost) => OPEN_GROUND_POSTS.includes(p);

  /** 每个岗位演出这边记的事（不存档：从钟和游戏状态能推回来） */
  const mem = Object.fromEntries(
    GROUND_POSTS.map((p) => [
      p,
      {
        rush: -1,
        messed: -1,
        done: -1,
        staffPaid: -1,
        missed: -1,
        playUntil: -1,
        crowd: -1,
        staff: -1,
        impatient: -1,
      } as Mem,
    ]),
  ) as Record<GroundPost, Mem>;
  const rushKey = (i: number) => g.s.clock.day * 10 + i;
  let shift: Shift | null = null;

  const view = (p: GroundPost): RegionView | null => host.region(VIEWS[p].region);
  const tune = (p: GroundPost, key: string, v: number) => view(p)?.jobs?.tune?.(key, v);
  const applyTunes = (p: GroundPost) => {
    for (const [k, v] of VIEWS[p].tunes(has)) tune(p, k, v);
  };
  const setOnce = (p: GroundPost, field: 'crowd' | 'staff' | 'impatient', key: string, v: number) => {
    if (mem[p][field] === v) return;
    mem[p][field] = v;
    tune(p, `${p}.${key}`, v);
  };
  const waitMark = new Map<GroundPost, THREE.Vector3>();
  /** 头顶标记、左上的条都走注意力预算（host.attention）：等着的会员 = 要你回应（10），正在干的一班 = 10 */
  const mark = (key: string, at: THREE.Vector3 | null, icon?: string, tone?: 'loss' | 'plain') =>
    host.attention.mark(key, at, icon, { tone, priority: 10 });
  const BAR = 'jg:shift';

  /** 一个高峰过去了：没人顶 → 约场的人走掉 + 日志 */
  const endRush = (p: GroundPost, key: number) => {
    const m = mem[p];
    const run = active(g);
    if (m.done === key || run?.post === p || m.missed === key) return;
    // 员工在岗：高峰过 40 分钟前没记上（钟跳过去了）→ 现在补记
    if (staffed(p)) {
      if (m.staffPaid !== key) {
        m.staffPaid = key;
        m.done = key;
        staffShift(g, p, STAFF_SCORE);
      }
      return;
    }
    m.missed = key;
    missedRush(g, p);
    setOnce(p, 'crowd', 'crowd', 3);
  };

  /** 按钟和游戏状态把一个岗位的场景摆对（每 0.25 秒） */
  const sync = (p: GroundPost) => {
    const def = POSTS_GROUNDS[p];
    if (!def || !isOpen(p)) return;
    const m = mem[p];
    const minute = g.s.clock.minute;
    const ri = rushIndex(def, minute);
    const mine = active(g)?.post === p;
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
    // 员工：总监接手时走开；高峰里还没记账就在拖场
    const st = staffed(p);
    const working = ri >= 0 && m.staffPaid !== key && m.done !== key;
    setOnce(p, 'staff', 'staff', !st || mine ? 0 : working ? 2 : 1);
    if (st && !mine && working && minute - def.rush[ri][0] >= 40) {
      m.staffPaid = key;
      m.done = key;
      if (staffShift(g, p, STAFF_SCORE) > 0) m.playUntil = minute + 90;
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
    setOnce(p, 'crowd', 'crowd', crowd);
    // 等着的会员：头上一个"等"（注意力预算：在画面外是边缘指针）；等久了跺脚、标记变红
    const since = mine && shift ? shift.rushStart : ri >= 0 ? def.rush[ri][0] : minute;
    const late = crowd === 1 && minute - since > WAIT_OK;
    setOnce(p, 'impatient', 'impatient', late ? 1 : 0);
    if (crowd === 1) {
      let a = waitMark.get(p);
      if (!a) {
        a = new THREE.Vector3(VIEWS[p].waitAt[0], 0.3, VIEWS[p].waitAt[1]);
        waitMark.set(p, a);
      }
      mark(`jg:${p}`, a, 'hourglass', late ? 'loss' : 'plain');
    } else mark(`jg:${p}`, null);
  };

  /** 现在每项的数：场景的 probe + "会员等了多久"（从高峰开始算） */
  const dimsNow = (p: GroundPost): Record<string, number> => {
    const def = POSTS_GROUNDS[p];
    const pr = view(p)?.jobs?.probe?.() ?? {};
    const out: Record<string, number> = {};
    for (const d of def?.dims ?? []) if (d.id !== 'wait') out[d.id] = Math.max(0, Math.min(1, pr[d.id] ?? 0));
    if (def?.dims.some((d) => d.id === 'wait'))
      out.wait = waitOf(g.s.clock.minute - (shift?.post === p ? shift.rushStart : g.s.clock.minute));
    return out;
  };

  /** 条上只有岗位和时间：做得怎么样看场子和门外的人，不报分（review-2 第 0 条） */
  const showBar = (p: GroundPost, elapsed: number) => {
    const def = POSTS_GROUNDS[p];
    if (def) host.attention.bar(BAR, { icon: VIEWS[p].icon, progress: Math.min(1, elapsed / def.len) }, 10);
  };

  const tryStart = () => {
    if (active(g)) return;
    const me = host.director.position;
    for (const p of OPEN_GROUND_POSTS) {
      const def = POSTS_GROUNDS[p];
      const v = view(p);
      if (!def || !v?.visible || !v.jobs?.probe) continue;
      if (!VIEWS[p].inside(me.x, me.z)) continue;
      if (!canStart(g, p).ok) continue;
      const ri = rushIndex(def, g.s.clock.minute);
      // 员工已经顶过这个高峰了
      if (mem[p].done === rushKey(ri)) continue;
      if ((v.jobs.probe()._work ?? 0) < 1) continue;
      const takeOver = staffed(p);
      if (!startShift(g, p)) continue;
      shift = {
        post: p,
        lastSample: g.s.clock.minute,
        probeT: 0,
        dims: {},
        okDims: new Set(),
        rush: rushKey(ri),
        rushStart: def.rush[ri][0],
        linesMax: 0,
        settled: new Set(),
      };
      kit.float(host.director, takeOver ? TXT.takeOver : TXT.start, 'plain', VIEWS[p].icon);
      if (takeOver) setOnce(p, 'staff', 'staff', 0);
      const dims = dimsNow(p);
      shift.dims = dims;
      sample(g, dims);
      showBar(p, 0);
      return;
    }
  };

  /** 第一次摸对 / 吃亏：日志一句"因为……"（存档里有就不再说），门外的会员说一句 */
  const tip = (p: GroundPost, id: string) => {
    const key = `tip.${p}.${id}`;
    const t = TIPS[id];
    if (!t || g.s.log.some((l) => l.key === key) || tipped.has(key)) return;
    tipped.add(key);
    g.log({ f: 's1', key, text: t.text });
    tune(p, `${p}.react`, t.react);
  };
  const tipped = new Set<string>();

  /** 干完了：剩下的时段按干完的样子补满，最后一份交给 S1（收班那一刻占六成） */
  const finish = (p: GroundPost, dims: Record<string, number>, elapsed: number) => {
    const def = POSTS_GROUNDS[p];
    if (!active(g) || !def || !shift) return;
    for (let i = finishFill(elapsed, def.len, true); i > 0; i--) sample(g, dims);
    mem[p].done = shift.rush;
    endShift(g, dims);
  };

  // 到点：S1 收班前先发 shift-due，这时交最后一份
  g.on('s1/shift-due', (ev) => {
    const p = ev.data?.post as PostId;
    if (!shift || shift.post !== p) return;
    mem[shift.post].done = shift.rush;
    endShift(g, dimsNow(shift.post));
  });
  // 没干活（S1 作废）：条收起，头上冒一句
  g.on('s1/shift-void', (ev) => {
    const p = ev.data?.post as PostId;
    if (!isGround(p)) return;
    host.attention.bar(BAR, null);
    shift = null;
    // 不写"没干活"：门外的会员白等了
    tune(p, `${p}.react`, 6);
  });

  const tickShift = (dt: number) => {
    const run = active(g);
    if (!shift || !run || run.post !== shift.post) return;
    const p = shift.post;
    const def = POSTS_GROUNDS[p];
    if (!def) return;
    // 人物卡开着：这一班的钟停走
    if (document.querySelector('.pxs-shade:not([hidden]) .pxs-card')) pauseShift(g, (dt * host.day.speed) / 60);
    shift.probeT -= dt;
    if (shift.probeT > 0) return;
    shift.probeT = 0.5;
    const elapsed = g.s.clock.minute - run.at;
    const dims = dimsNow(p);
    shift.dims = dims;
    showBar(p, elapsed);
    // 一项刚到线：不冒勾。场景把这一块收齐、闪一下，门外的会员点头（tune settle）
    const tier = tierOf(p);
    const SETTLE = ['smooth', 'lines', 'damp'];
    for (const d of def.dims) {
      const si = SETTLE.indexOf(d.id);
      if (si < 0) continue;
      const ok = (dims[d.id] ?? 0) >= (READY[p][d.id] ?? 0.85);
      if (ok && !shift.okDims.has(d.id) && !shift.settled.has(d.id)) {
        shift.settled.add(d.id);
        tune(p, `${p}.settle`, si);
        // 第一次摸对：先拖平、后扫线；边走边浇、没积水
        if (d.id === 'lines' && shift.okDims.has('smooth')) tip(p, 'order');
        if (d.id === 'damp' && (dims.puddle ?? 1) >= 1) tip(p, 'even');
      }
      if (ok) shift.okDims.add(d.id);
      else shift.okDims.delete(d.id);
    }
    // 第一次吃亏：扫过的线又被拖垫盖了；水浇在一处积了水
    shift.linesMax = Math.max(shift.linesMax, dims.lines ?? 0);
    if (shift.linesMax > 0.5 && (dims.lines ?? 0) < shift.linesMax - 0.3) tip(p, 'cover');
    if ((dims.puddle ?? 1) < 0.85) tip(p, 'puddle');
    while (g.s.clock.minute - shift.lastSample >= SAMPLE_MIN) {
      shift.lastSample += SAMPLE_MIN;
      sample(g, dims);
    }
    if (isReady(p, dims, tier)) finish(p, dims, elapsed);
  };

  const showCard = async (game: Game, p: GroundPost, res: ShiftResult) => {
    const def = POSTS_GROUNDS[p];
    if (!def) return;
    const trainable = canTrain(game, p);
    // 主角是等场子的会员的一句话；星放小：总的和每项的都是一格小图标 + 小星
    const worst = Object.entries(res.dims).sort((a, b) => a[1] - b[1])[0];
    const line = res.stars === 3 ? SAY.great : worst && worst[1] < 0.75 ? (SAY[worst[0]] ?? SAY.ok) : SAY.ok;
    const member = host.scene.getObjectByName('crew:member0');
    const pick = await kit.card({
      icon: VIEWS[p].icon,
      title: line,
      who: member?.visible ? member : undefined,
      rows: [
        { icon: VIEWS[p].icon, stars: res.stars },
        ...def.dims
          .filter((d) => d.id in res.dims)
          .map((d) => ({ icon: d.icon, stars: Math.max(0, Math.min(3, Math.round((res.dims[d.id] ?? 0) * 3))) })),
      ],
      coins: res.coins,
      buttons: trainable
        ? [
            { id: 'train', label: TXT.train, icon: 'roster' },
            { id: 'ok', label: TXT.ok, primary: true },
          ]
        : undefined,
    });
    if (pick === 'train' && train(game, p)) {
      kit.stamp('roster', TXT.staffOn);
      sync(p);
    }
  };

  // 收班：结果卡（拇指区）；能教人了多一个按钮
  g.on('s1/shift-end', (ev) => {
    const res = ev.data as unknown as ShiftResult;
    if (!isGround(res.post)) return;
    const p = res.post;
    host.attention.bar(BAR, null);
    const m = mem[p];
    if (shift?.post === p) m.done = shift.rush;
    shift = null;
    m.playUntil = g.s.clock.minute + 90;
    sync(p);
    void showCard(g, p, res);
  });

  // 熟练：每个单位冒 +1；到档盖章（kit 自己排队）、换参数
  g.on('core/chore', (ev) => {
    const icon = CHORE_ICON[ev.data?.kind as ChoreKind];
    if (icon) kit.float(host.director, '+1', 'gain', icon);
  });
  g.on('s2/unlock', (ev) => {
    const kind = ev.data?.chore as ChoreKind;
    const rw = ev.data?.reward as { icon: string; name: string } | null;
    const p = GROUND_POSTS.find((q) => POSTS_GROUNDS[q]?.chores.includes(kind));
    if (!p) return;
    if (rw) kit.stamp(rw.icon, rw.name);
    applyTunes(p);
  });
  g.on('s2/trained', (ev) => {
    const p = ev.data?.post as PostId;
    if (isGround(p)) sync(p);
  });
  // 今天的传闻（host.rumors）：红土开着的话，员工随口一句"早上有人约了红土"。不指路、不带数
  const rumor = () => {
    if (OPEN_GROUND_POSTS.includes('clay')) host.rumors.offer({ f: 's1', line: TXT.rumor });
  };
  rumor();
  g.on('core/dawn', rumor);
  g.on('core/dawn', () => {
    for (const p of GROUND_POSTS) mem[p].playUntil = -1;
  });

  // 一班里总监在岗位上：场景里的人不抢动作键、点屏幕不选人
  host.cast?.mute(() => !!shift && VIEWS[shift.post].inside(host.director.position.x, host.director.position.z));

  // 场景接上（第一次走近）：补上奖励的参数、员工、这个高峰的样子
  host.onRegion((id) => {
    const p = POST_OF_REGION[id];
    if (!p) return;
    applyTunes(p);
    mem[p].crowd = -1;
    mem[p].staff = -1;
    mem[p].impatient = -1;
    sync(p);
  });

  /** 高峰里在岗位上空着手站久了：工具上闪一下（不写字） */
  let stuck = 0;
  const stuckHint = (dt: number) => {
    const p = OPEN_GROUND_POSTS.find((q) => {
      const def = POSTS_GROUNDS[q];
      const me = host.director.position;
      return (
        !!def &&
        VIEWS[q].inside(me.x, me.z) &&
        canStart(g, q).ok &&
        mem[q].done !== rushKey(rushIndex(def, g.s.clock.minute))
      );
    });
    const v = p ? view(p) : null;
    if (!p || shift || !v?.visible || (v.jobs?.probe?.()._work ?? 0) > 0) {
      stuck = 0;
      return;
    }
    stuck += dt;
    if (stuck >= STUCK_SEC) {
      stuck = STUCK_SEC - 6;
      tune(p, `${p}.hint`, 0);
    }
  };

  let syncT = 0;
  host.onStep((dt) => {
    stuckHint(dt);
    syncT -= dt;
    if (syncT <= 0) {
      syncT = 0.25;
      for (const p of OPEN_GROUND_POSTS) sync(p);
      tryStart();
    }
    tickShift(dt);
  });

  // 调试 / 场景脚本：window.__jobsGrounds
  (window as unknown as Record<string, unknown>).__jobsGrounds = {
    mem,
    shift: () => shift,
    probe: (p: GroundPost) => view(p)?.jobs?.probe?.() ?? null,
    dims: (p: GroundPost) => dimsNow(p),
    tune,
  };
}
