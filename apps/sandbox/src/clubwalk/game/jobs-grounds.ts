// S1 顶岗 + S2 熟练：红土（clubclay）、硬地（clubcourts）、中心球场（clubstadium）、喷泉广场（clubplaza）。子代理 JOBS-A 负责。
// 玩家视角和取舍：docs/lab/2026-11-26-stier/jobs-grounds.md。只开红土（OPEN_GROUND_POSTS），另外三个的场景接口留着。
//
// 第 4 版（review-3 第五节"红土一班" + 第二节第 10 条"动作搬到世界里"）：
//   - 开工前老场地工（雷，演员表的 ray）走过来当面讲三句（host.say），最后一句"剩下的你自己看"；之后不再有任何说明。
//   - 拿起工具 = 开一班：一张夹板纸特写（host.closeup，纸）写今天要做的件数（拖 N 片、扫 N 段线、浇 1 遍），手指签收；
//     顶部窄条是分段条（host.strip segs），做完一件亮一格（场景 probe 的 _drag / _line + damp 到线）。
//   - 活用手势干（场景 clubclay/play.ts：拖垫画路、扫线刷沿线滑、水管按住一块地）；评分照旧看地上干出来的样子。
//   - 一单完 = 完成小块（host.done：名字 + 钱 + 1–3 颗小星）+ 门外等的会员当场说一句（host.say）。没有结果卡、没有星表。
//   - 熟练：到档的东西不盖章，老场地工走来访（头上 "!"，走到跟前），点他 = 当面交给你、说一句能干什么；
//     带轮拖架那次在夹板纸上签个名 = 把名字刷在拖杆上。能教人了也是他来访：夹板纸上写明培训费和工钱，签了就教。
//
// 演出只演、只读状态、只调 clubsite/game 的命令（数都在那边算）：
//   - 高峰开始：叫场景把后场"弄乱"（tune <post>.mess）、约场的会员到门外等（<post>.crowd 1）、有喷灌就转一阵（<post>.spray）；
//     等着的会员头上挂一个"等"（host.attention.mark：人在画面外就是边缘指针）；等过 WAIT_OK 分钟跺脚（<post>.impatient）、标记变红。
//   - 总监在高峰里拿起这个场景的工具（probe()._work）→ startShift；每 SAMPLE_MIN 游戏分钟按 probe() 采样；
//     每项都到 READY → 提前收班（剩下的时间按干完的样子补样，最后一份交 endShift）；到点 S1 先发 s1/shift-due，这时交最后一份。
//     一班里总监在岗位范围内：场景里的人不抢动作键（cast.mute）；人物卡 / 夹板纸开着：这一班的钟停走（pauseShift）。
//   - 教出员工（s2.staffed）→ 场景里站一个员工（<post>.staff 1），高峰里他拖场（staff 2），高峰过 40 分钟记他那一班（S2 的 staffShift，
//     分数 STAFF_SCORE）。总监在高峰里拿起工具 = 接手：员工走开（staff 0），这一班按总监干的算。
//   - 不把答案写出来（review-2 第 0 条）：一项到线 → 场景把这一样收齐、闪一下、门外的会员点头说"漂亮"（<post>.settle）；
//     第一次摸对 / 吃亏 → 会员当场一句（说发生了什么，不教做法）+ 日志"因为……"；卡住 20 秒 → 工具上冒亮点（<post>.hint）。
//   - 高峰过了这里一班也没人顶 → 约场的人走掉（crowd 3）+ 日志一行（missedRush）。
import * as THREE from 'three';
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

/** 演出里的字（以后进 i18n）。人说的话都 ≤ 12 个字（host.say） */
const TXT = {
  rumor: '一早就有人约了红土，不知道场子拖了没有',
  sheet: '今天的活',
  drag: (n: number) => `拖 ${n} 片`,
  line: (n: number) => `扫 ${n} 段线`,
  water: '浇 1 遍',
  sign: '签收',
  shiftName: (rush: number) => (rush === 0 ? '红土 · 早场' : '红土 · 晚场'),
  introLog: '老场地工雷把红土的场子交给了总监',
  trainTitle: '带个徒弟',
  trainWho: '徒弟 · 守早晚两场',
  trainWage: '工钱 · 每天',
  trainFee: `培训 ${TRAIN_FEE}`,
  trainYes: '明早起他守着',
  trainNo: '想好了再找我',
  nameTitle: '带轮拖架',
  nameRow: '拖杆上刷个名字',
  nameSign: '你的名字',
  nameDone: '名字刷上了',
};

/** 老场地工开工前当面讲的三句（之后不再有任何说明） */
const INTRO = ['东边后场，会员在等', '拖垫、刷子、水管都在', '剩下的你自己看'];

/** 一单完：门外等的会员当场一句（讲发生了什么，不讲差多少分）。按最差的那一项挑；都好 = 夸 */
const SAY: Record<string, [string, string]> = {
  smooth: ['底线这儿坑坑洼洼的', 'grr'],
  lines: ['线看不清啊', 'sad'],
  damp: ['太干了，一跑就起尘', 'grr'],
  puddle: ['底线后面一滩水', 'sad'],
  wait: ['等了好一阵', 'wait'],
  ok: ['还行，能打', 'happy'],
  great: ['今天这场子真舒服', 'heart'],
};
/** 第一次摸对 / 第一次吃亏：日志里一句"因为……"（只记一次），门外的会员当场说一句发生了什么（不教做法） */
const TIPS: Record<string, { text: string; react: number; say: string; mood: string }> = {
  order: { text: '因为先拖平、再扫线，线一遍就干净了', react: 3, say: '线一下就亮了！', mood: 'happy' },
  cover: { text: '因为扫完线又拖了一遍，线又被土盖住了', react: 4, say: '线又盖住了', mood: 'sad' },
  puddle: { text: '因为水管对着一处浇太久，底线后面积了水', react: 5, say: '积成一滩了', mood: 'grr' },
  even: { text: '因为边走边浇，后场湿得匀、没积水', react: 7, say: '水匀了！', mood: 'happy' },
};
/** 熟练到档的东西：老场地工交给你时说的一句（能干什么） */
const GIFT: Record<string, string> = {
  'wide-mat': '宽拖垫，一趟拖得多',
  'groom-cart': '带轮的，拖着轻快',
  'clay-sprinkler': '东边埋了个喷头',
  'line-brush': '大刷子，一下就干净',
  'line-roller': '这把推着顺手',
  'groundsman-shirt': '工作服，归你了',
  'long-hose': '水管接长了',
  'fan-nozzle': '扇形喷头，洒得开',
  'clay-sprinkler-2': '西边也埋了一个',
};
/** 高峰里在红土上空着手站了这么久（真实秒）：拖垫上冒一小簇亮点（不带字的提示） */
const STUCK_SEC = 20;
/** 老场地工：演员表的雷（老场地主管、顾问）；歇着的地方（远场卷盘边）、进出的门 */
const ELDER_ID = 'ray';
const ELDER_HOME: [number, number] = [31.9, 23.4];
const ELDER_GATE: [number, number] = [36.6, 21.0];
/** 一句话之间隔多久（真实秒） */
const LINE_SEC = 2.6;

interface PostView {
  region: string;
  /** 等着的会员站哪（头上挂"等"的标记；人在画面外就贴着画面边） */
  waitAt: [number, number];
  /** 一班的条 / 完成小块的图标 */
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
  /** 第几个高峰（0 早、1 晚：完成小块的名字） */
  rushI: number;
  /** 这个高峰几点开始（会员几点到门口：等了多久从这里算） */
  rushStart: number;
  /** 这一班里线最好到过多少（之后掉下去 = 扫完又被拖垫盖了） */
  linesMax: number;
  /** 这一班里已经"收齐"过的项（每项只收一次、只点一次头） */
  settled: Set<string>;
  /** 分段条上一次画的（变了才重画） */
  segs: string;
}

/** 老场地工：走来走去、说话（自己的小状态机；不进演员表的日程） */
interface Elder {
  obj: THREE.Object3D;
  path: [number, number][];
  phase: number;
  /** 一串要说的话（说完调 after） */
  lines: { text: string; mood: string }[];
  lineT: number;
  after: (() => void) | null;
  /** 走到总监跟前要做的（到了调） */
  onReach: (() => void) | null;
  /** 现在要他干嘛：intro 开工前讲三句、visit 来访等着 / 走过来、leave 走掉、off 不在 */
  mode: 'off' | 'intro' | 'visit' | 'leave';
  replanT: number;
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

  // ── 熟练的东西由老场地工当面交：交到手里以前场景里的工具不变 ──
  /** 交到手里的奖励（存档读回来的、挂上之前拿到的都算交过了） */
  const delivered = new Set<string>();
  const clayRewards = (): string[] =>
    Object.values(POSTS_GROUNDS.clay?.rewards ?? {}).flatMap((r) => r.map((x) => x.id));
  for (const id of clayRewards()) if (has(id)) delivered.add(id);
  const got = (id: string) => has(id) && (delivered.has(id) || !clayRewards().includes(id));
  /** 拿到了、还没交的 */
  const pending: string[] = [];

  const view = (p: GroundPost): RegionView | null => host.region(VIEWS[p].region);
  const tune = (p: GroundPost, key: string, v: number) => view(p)?.jobs?.tune?.(key, v);
  const applyTunes = (p: GroundPost) => {
    for (const [k, v] of VIEWS[p].tunes(got)) tune(p, k, v);
    if (p === 'clay') tune(p, 'clay.nameplate', namedCart ? 1 : 0);
  };
  const setOnce = (p: GroundPost, field: 'crowd' | 'staff' | 'impatient', key: string, v: number) => {
    if (mem[p][field] === v) return;
    mem[p][field] = v;
    tune(p, `${p}.${key}`, v);
  };
  /** 门外等的会员（i 0 / 1）；不在场上 = null */
  const member = (i: number): THREE.Object3D | null => {
    const o = host.scene.getObjectByName(`crew:member${i}`);
    return o?.visible ? o : null;
  };
  const memberSay = (text: string, mood: string, i = 0) => {
    const m = member(i) ?? member(1 - i);
    if (m) host.say(m, text, mood);
  };
  const waitMark = new Map<GroundPost, THREE.Vector3>();
  /** 头顶标记走注意力预算（host.attention）：等着的会员 = 要你回应（10） */
  const mark = (key: string, at: THREE.Vector3 | null, icon?: string, tone?: 'loss' | 'plain') =>
    host.attention.mark(key, at, icon, { tone, priority: 10 });
  const STRIP = 'jg:shift';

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
    memberSay('不等了', 'grr');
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

  /** 夹板纸上的件数：拖几片、扫几段线、浇一遍（场景 probe 的 _drag / _line；浇水 = damp 到线） */
  const pieces = (p: GroundPost) => {
    const pr = view(p)?.jobs?.probe?.() ?? {};
    const dragN = pr._dragN ?? 4;
    const lineN = pr._lineN ?? 5;
    const water = (pr.damp ?? 0) >= (READY[p].damp ?? 0.8) ? 1 : 0;
    return { dragN, lineN, n: dragN + lineN + 1, done: (pr._drag ?? 0) + (pr._line ?? 0) + water };
  };
  /** 顶部分段条：做完一件亮一格（自己出力的计数） */
  const showStrip = (p: GroundPost) => {
    if (!shift) return;
    const pc = pieces(p);
    const k = `${pc.done}/${pc.n}`;
    if (k === shift.segs) return;
    shift.segs = k;
    host.strip(STRIP, { kind: 'segs', n: pc.n, done: pc.done, icon: VIEWS[p].icon }, 10);
  };

  // ── 夹板纸（开工那一刻）：开着的时候这一班的钟停走 ──
  let sheetOpen = false;
  let sheetWaiting: GroundPost | null = null;
  const openSheet = async (p: GroundPost) => {
    const pc = pieces(p);
    sheetOpen = true;
    try {
      await host.closeup({
        f: 's1',
        surface: 'paper',
        title: TXT.sheet,
        icon: VIEWS[p].icon,
        items: [
          { kind: 'row', icon: 'drag', text: TXT.drag(pc.dragN) },
          { kind: 'row', icon: 'broom', text: TXT.line(pc.lineN) },
          { kind: 'row', icon: 'water', text: TXT.water },
          { kind: 'rule' },
          { kind: 'sign', id: 'ok', text: TXT.sign },
        ],
        auto: true,
      });
    } finally {
      sheetOpen = false;
    }
  };

  /** 这一班收了 / 作废了，夹板纸还开着（没签）：收掉 */
  const closeSheet = () => {
    sheetWaiting = null;
    if (sheetOpen) host.kit2.closeupClose();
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
        rushI: ri,
        rushStart: def.rush[ri][0],
        linesMax: 0,
        settled: new Set(),
        segs: '',
      };
      if (takeOver) setOnce(p, 'staff', 'staff', 0);
      const dims = dimsNow(p);
      shift.dims = dims;
      sample(g, dims);
      showStrip(p);
      // 老场地工正在讲：讲完再给夹板纸
      if (elder?.mode === 'intro') sheetWaiting = p;
      else void openSheet(p);
      return;
    }
  };

  /** 第一次摸对 / 吃亏：日志一句"因为……"（存档里有就不再说），门外的会员当场说一句发生了什么 */
  const tipped = new Set<string>();
  const tip = (p: GroundPost, id: string) => {
    const key = `tip.${p}.${id}`;
    const t = TIPS[id];
    if (!t || g.s.log.some((l) => l.key === key) || tipped.has(key)) return;
    tipped.add(key);
    g.log({ f: 's1', key, text: t.text });
    tune(p, `${p}.react`, t.react);
    memberSay(t.say, t.mood);
  };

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
  // 没干活（S1 作废）：条收起；不写"没干活"：门外的会员白等了，摇头说一句
  g.on('s1/shift-void', (ev) => {
    const p = ev.data?.post as PostId;
    if (!isGround(p)) return;
    host.strip(STRIP, null);
    shift = null;
    closeSheet();
    tune(p, `${p}.react`, 6);
    memberSay('白等了', 'sad');
  });

  const tickShift = (dt: number) => {
    const run = active(g);
    if (!shift || !run || run.post !== shift.post) return;
    const p = shift.post;
    const def = POSTS_GROUNDS[p];
    if (!def) return;
    // 人物卡、夹板纸开着（或者等着老场地工讲完再给夹板纸）：这一班的钟停走
    if (sheetOpen || sheetWaiting || document.querySelector('.pxs-shade:not([hidden]) .pxs-card'))
      pauseShift(g, (dt * host.day.speed) / 60);
    shift.probeT -= dt;
    if (shift.probeT > 0) return;
    shift.probeT = 0.5;
    const elapsed = g.s.clock.minute - run.at;
    const dims = dimsNow(p);
    shift.dims = dims;
    showStrip(p);
    // 一项刚到线：不冒勾。场景把这一块收齐、闪一下，门外的会员点头说一句（tune settle）
    const tier = tierOf(p);
    const SETTLE = ['smooth', 'lines', 'damp'];
    for (const d of def.dims) {
      const si = SETTLE.indexOf(d.id);
      if (si < 0) continue;
      const ok = (dims[d.id] ?? 0) >= (READY[p][d.id] ?? 0.85);
      if (ok && !shift.okDims.has(d.id) && !shift.settled.has(d.id)) {
        shift.settled.add(d.id);
        tune(p, `${p}.settle`, si);
        // 第一次摸对：先拖平、后扫线；边走边浇、没积水（各自那一句顶掉"漂亮"）
        const first =
          d.id === 'lines' && shift.okDims.has('smooth')
            ? 'order'
            : d.id === 'damp' && (dims.puddle ?? 1) >= 1
              ? 'even'
              : '';
        if (!first || g.s.log.some((l) => l.key === `tip.${p}.${first}`) || tipped.has(`tip.${p}.${first}`))
          memberSay('漂亮', 'heart', 1);
        if (first) tip(p, first);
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

  // 收班：完成小块（名字 + 钱 + 小星）+ 门外等的会员当场一句；约场的人进场打球
  g.on('s1/shift-end', (ev) => {
    const res = ev.data as unknown as ShiftResult;
    if (!isGround(res.post)) return;
    const p = res.post;
    host.strip(STRIP, null);
    closeSheet();
    const m = mem[p];
    const rushI = shift?.post === p ? shift.rushI : Math.max(0, m.rush);
    if (shift?.post === p) m.done = shift.rush;
    shift = null;
    m.playUntil = g.s.clock.minute + 90;
    // 先说（会员还在门口），再进场
    const worst = Object.entries(res.dims).sort((a, b) => a[1] - b[1])[0];
    const key = res.stars === 3 ? 'great' : worst && worst[1] < 0.75 && SAY[worst[0]] ? worst[0] : 'ok';
    memberSay(SAY[key][0], SAY[key][1]);
    sync(p);
    host.done(TXT.shiftName(rushI), res.coins, { stars: res.stars, icon: VIEWS[p].icon });
    queueVisits();
  });

  // 熟练：每个单位冒 +1（自己出力的计数）；到档的东西等老场地工来交
  g.on('core/chore', (ev) => {
    const icon = CHORE_ICON[ev.data?.kind as ChoreKind];
    if (icon) kit.float(host.director, '+1', 'gain', icon);
  });
  g.on('s2/unlock', (ev) => {
    const kind = ev.data?.chore as ChoreKind;
    const rw = ev.data?.reward as { id: string; icon: string; name: string } | null;
    const p = GROUND_POSTS.find((q) => POSTS_GROUNDS[q]?.chores.includes(kind));
    if (!p) return;
    if (p === 'clay' && rw && !delivered.has(rw.id) && !pending.includes(rw.id)) pending.push(rw.id);
    applyTunes(p);
    queueVisits();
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
    queueVisits();
  });

  // ── 老场地工（雷）：开工前讲三句；熟练的东西、带徒弟都是他来访 ──
  let elder: Elder | null = null;
  let namedCart = false;
  const introDone = () => g.s.log.some((l) => l.key === 'tip.clay.intro');
  const ensureElder = (): Elder | null => {
    if (elder) return elder;
    let obj: THREE.Object3D;
    try {
      obj = host.makePerson(ELDER_ID, 'adult');
    } catch (e) {
      console.warn('[jobs-grounds] makePerson', e);
      return null;
    }
    obj.name = 'jg:elder';
    obj.visible = false;
    host.scene.add(obj);
    elder = { obj, path: [], phase: 0, lines: [], lineT: 0, after: null, onReach: null, mode: 'off', replanT: 0 };
    return elder;
  };
  const elderAt = (e: Elder, [x, z]: [number, number]) => {
    e.obj.position.set(x, host.play.nav.height(x, z) ?? 0, z);
    e.obj.visible = true;
  };
  const planTo = (e: Elder, x: number, z: number) => {
    const p = e.obj.position;
    e.path = host.play.nav.findPath(p.x, p.z, x, z) ?? [[x, z]];
  };
  /** 走到总监跟前 1.6 米（隔 1 秒重新对准一次） */
  const approachDirector = (e: Elder, dt: number) => {
    const d = host.director.position;
    const p = e.obj.position;
    const dist = Math.hypot(d.x - p.x, d.z - p.z);
    if (dist < 1.9) {
      e.path = [];
      const reach = e.onReach;
      e.onReach = null;
      reach?.();
      return;
    }
    e.replanT -= dt;
    if (e.replanT <= 0 || !e.path.length) {
      e.replanT = 1;
      const k = (dist - 1.6) / dist;
      planTo(e, p.x + (d.x - p.x) * k, p.z + (d.z - p.z) * k);
    }
  };
  const speak = (e: Elder, lines: { text: string; mood: string }[], after: (() => void) | null) => {
    e.lines = [...lines];
    e.lineT = 0;
    e.after = after;
  };
  const leave = (e: Elder) => {
    e.mode = 'leave';
    e.onReach = null;
    planTo(e, ELDER_GATE[0], ELDER_GATE[1]);
  };
  const stepElder = (dt: number) => {
    const e = elder;
    if (!e?.obj.visible) return;
    const d = host.director.position;
    // 走路
    let moved = 0;
    let stepL = 1.35 * dt;
    while (stepL > 1e-6 && e.path.length) {
      const [tx, tz] = e.path[0];
      const p = e.obj.position;
      const l = Math.hypot(tx - p.x, tz - p.z);
      const k = Math.min(1, stepL / Math.max(l, 1e-6));
      if (l > 1e-4) e.obj.rotation.y = Math.atan2(tx - p.x, tz - p.z);
      p.x += (tx - p.x) * k;
      p.z += (tz - p.z) * k;
      p.y = host.play.nav.height(p.x, p.z) ?? p.y;
      moved += Math.min(l, stepL);
      stepL -= Math.min(l, stepL);
      if (k >= 1) e.path.shift();
    }
    const ud = e.obj.userData;
    if (moved > 1e-4) {
      e.phase = (e.phase + moved / 1.2) % 1;
      ud.pose?.('walk', e.phase);
    } else {
      e.phase = (e.phase + dt / 3) % 1;
      ud.pose?.('idle', e.phase);
      // 站着说话 / 等着的时候看着总监
      if (e.mode !== 'leave') e.obj.rotation.y = Math.atan2(d.x - e.obj.position.x, d.z - e.obj.position.z);
    }
    ud.update?.(dt);
    // 说话：一句一句（host.say，白气泡直接看得见）
    if (e.lines.length || e.after) {
      e.lineT -= dt;
      if (e.lineT <= 0) {
        const ln = e.lines.shift();
        if (ln) {
          host.say(e.obj, ln.text, ln.mood, { sec: LINE_SEC + 0.2 });
          e.lineT = LINE_SEC;
        } else {
          const fn = e.after;
          e.after = null;
          fn?.();
        }
      }
    }
    if (e.mode === 'intro' || e.mode === 'visit') {
      if (e.onReach) approachDirector(e, dt);
    } else if (e.mode === 'leave' && !e.path.length) {
      e.obj.visible = false;
      e.mode = 'off';
    }
  };

  /** 开工前：高峰里总监第一次进到红土，老场地工从卷盘边走过来讲三句 */
  const tryIntro = () => {
    if (introDone() || !isOpen('clay')) return;
    if (elder && elder.mode !== 'off') return;
    const def = POSTS_GROUNDS.clay;
    const v = view('clay');
    if (!def || !v?.visible || rushIndex(def, g.s.clock.minute) < 0) return;
    const me = host.director.position;
    if (!VIEWS.clay.inside(me.x, me.z)) return;
    const e = ensureElder();
    if (!e) return;
    elderAt(e, ELDER_HOME);
    e.mode = 'intro';
    e.onReach = () => {
      speak(
        e,
        INTRO.map((text, i) => ({ text, mood: i === INTRO.length - 1 ? 'happy' : '!' })),
        () => {
          g.log({ f: 's1', key: 'tip.clay.intro', text: TXT.introLog });
          leave(e);
          if (sheetWaiting) {
            const p = sheetWaiting;
            sheetWaiting = null;
            if (shift?.post === p) void openSheet(p);
          }
        },
      );
    };
  };

  // ── 来访：交东西 / 带徒弟 ──
  let trainOffered = -1;
  const deliver = async (e: Elder) => {
    const ids = pending.splice(0);
    const lines: { text: string; mood: string }[] = [];
    for (const id of ids) {
      if (id === 'groom-cart') {
        // 带轮拖架：在夹板纸上签个名 = 把名字刷在拖杆上
        const r = await host.closeup({
          f: 's1',
          surface: 'paper',
          title: TXT.nameTitle,
          icon: 'cart',
          items: [
            { kind: 'row', icon: 'drag', text: TXT.nameRow },
            { kind: 'sign', id: 'name', text: TXT.nameSign },
          ],
          auto: true,
        });
        if (r.signed.includes('name')) namedCart = true;
      }
      delivered.add(id);
      lines.push({ text: GIFT[id] ?? '这个给你', mood: 'happy' });
      if (id === 'groom-cart' && namedCart) lines.push({ text: TXT.nameDone, mood: 'heart' });
    }
    applyTunes('clay');
    handing = false;
    speak(e, lines, () => {
      leave(e);
      queueVisits();
    });
  };
  const offerTrain = async (e: Elder) => {
    const def = POSTS_GROUNDS.clay;
    trainOffered = g.s.clock.day;
    const r = await host.closeup({
      f: 's1',
      surface: 'paper',
      title: TXT.trainTitle,
      icon: 'roster',
      items: [
        { kind: 'row', icon: 'roster', text: TXT.trainWho },
        { kind: 'row', icon: 'coin', text: TXT.trainWage, value: def?.wage ?? 0 },
        { kind: 'rule' },
        { kind: 'sign', id: 'train', text: TXT.trainFee },
      ],
      auto: true,
    });
    const yes = r.signed.includes('train') && train(g, 'clay');
    handing = false;
    speak(e, [{ text: yes ? TXT.trainYes : TXT.trainNo, mood: yes ? 'happy' : '?' }], () => leave(e));
    if (yes) sync('clay');
  };
  /**
   * 有要交的东西 / 能带徒弟了：老场地工来找总监（来访的样子：头上 "!"，走到跟前，点他 = 当面交）。
   * 不排进 host.visits 的队：那个队一次只放一个，没听的传闻（员工头上 "?"）会把他一直挡在后面。
   * 他自己守来访的两条规矩：一班进行中不过来（站在卷盘边等）、只在点他本人（头顶 36 px 内）时开，不占动作键
   */
  let calling: 'gift' | 'train' | null = null;
  /** 正在交（夹板纸开着，还没开口）：别走 */
  let handing = false;
  const queueVisits = () => {
    if (!isOpen('clay') || !introDone() || calling) return;
    const gift = pending.length > 0;
    const teach = !gift && trainOffered !== g.s.clock.day && canTrain(g, 'clay') && !staffed('clay');
    if (!gift && !teach) return;
    const e = ensureElder();
    if (!e || e.mode === 'intro') return;
    if (!e.obj.visible || e.mode === 'leave' || e.mode === 'off') elderAt(e, ELDER_HOME);
    e.mode = 'visit';
    e.path = [];
    e.onReach = null;
    calling = gift ? 'gift' : 'train';
  };
  const ELDER_MARK = 'jg:elder';
  const openCall = () => {
    const e = elder;
    const kind = calling;
    if (!e || !kind) return;
    calling = null;
    handing = true;
    host.attention.mark(ELDER_MARK, null);
    e.onReach = null;
    e.path = [];
    void (kind === 'gift' ? deliver(e) : offerTrain(e));
  };
  const headAt = new THREE.Vector3();
  host.tap.register({
    id: ELDER_MARK,
    priority: 90,
    hit(x, y, w, h) {
      const e = elder;
      if (!calling || !e?.obj.visible || active(g) || host.play.isBusy()) return null;
      e.obj.getWorldPosition(headAt);
      headAt.y += 2.1;
      const sp = host.play.project(headAt, w, h);
      return Math.hypot(sp.x - x, sp.y - y) <= 36 ? openCall : null;
    },
  });
  /** 他在等：头上 "!"（注意力预算，在画面外是边缘指针）；总监在红土附近、没在顶班 = 走到跟前 */
  const stepVisit = () => {
    const e = elder;
    if (e?.mode !== 'visit') return;
    if (!calling) {
      if (!handing && !e.lines.length && !e.after) leave(e);
      return;
    }
    const busy = !!active(g);
    host.attention.mark(ELDER_MARK, busy ? null : e.obj, '!', { priority: 50, tone: 'plain' });
    const d = host.director.position;
    const near = Math.hypot(d.x - e.obj.position.x, d.z - e.obj.position.z) < 30;
    if (busy || !near) {
      e.onReach = null;
      e.path = [];
    } else if (!e.onReach) e.onReach = () => {};
  };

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
    if (!p || shift || elder?.mode === 'intro' || !v?.visible || (v.jobs?.probe?.()._work ?? 0) > 0) {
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
    stepElder(dt);
    syncT -= dt;
    if (syncT <= 0) {
      syncT = 0.25;
      for (const p of OPEN_GROUND_POSTS) sync(p);
      tryIntro();
      stepVisit();
      tryStart();
    }
    tickShift(dt);
  });
  queueVisits();

  // 调试 / 场景脚本：window.__jobsGrounds
  (window as unknown as Record<string, unknown>).__jobsGrounds = {
    mem,
    shift: () => shift,
    probe: (p: GroundPost) => view(p)?.jobs?.probe?.() ?? null,
    dims: (p: GroundPost) => dimsNow(p),
    pieces: (p: GroundPost) => pieces(p),
    elder: () =>
      elder && {
        mode: elder.mode,
        at: [+elder.obj.position.x.toFixed(1), +elder.obj.position.z.toFixed(1)],
        visible: elder.obj.visible,
        talking: elder.lines.length > 0 || !!elder.after,
      },
    pending: () => [...pending],
    calling: () => calling,
    delivered: () => [...delivered],
    sheetOpen: () => sheetOpen,
    tune,
  };
}
