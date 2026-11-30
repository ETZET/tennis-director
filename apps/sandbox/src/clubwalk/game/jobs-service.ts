// S1 顶岗 + S2 熟练：前台（clubdesk）、餐车（clubfood）、匹克球（clubpickle）；代客（clubpark）关着。子代理 JOBS-B 负责。
// 说明、取舍、对照表：docs/lab/2026-11-26-stier/jobs-service.md。照红土那一班的模板（jobs-grounds.md「一班的模板」）。
//
// 演出只做这几件事（数都在 clubsite/game 里算）：
//   - 高峰开始：叫场景来一波活（tune <post>.mess N）：前台 = N 个人从柜台一直排出大门，餐车 = 座位上 N 张饮料单（一次挂三张），
//     匹克球 = 1 号场的网松了 + 一地球。等着的人头上一个沙漏（host.attention.mark）；等过 WAIT_OK 分钟跺脚（<post>.impatient）、沙漏变红。
//   - 总监在高峰里站上岗位（probe()._work：前台 = 柜台转角里，餐车 = 端起第一杯，匹克球 = 拿起摇把 / 捡球器）→ startShift。
//     左上一条只有岗位图标 + 时间（不报星）。每 SAMPLE_MIN 游戏分钟按 probe() 采样；这一波清空（_left = 0）或者每项到线 →
//     提前收班（剩下的时段按干完的样子补样）；到点 S1 先发 s1/shift-due，这时交最后一份。
//     一班里总监在岗位范围内：场景里的人不抢动作键（cast.mute）；人物卡开着：这一班的钟停走。
//   - 收班 → 结果卡：一位客人的一句话当标题，星放小；能教人了多一个"教一个人"。
//   - 活的计数（core/chore）→ 头上冒 +1；熟练到档（s2/unlock）→ kit.stamp + 整张参数表重发（serviceTunes）。
//   - 员工（s2.staffed）：高峰里他在岗位上干（<post>.staff 2，干得粗），高峰过 STAFF_AFTER 分钟记他那一班（staffShift 0.35）。
//     总监在那之前站上岗位 = 接手：员工让开（staff 1），这一班按总监干的算。
//   - 高峰过了一班也没人顶 → 剩下的人走掉（crowd 3）+ 日志一行（missedRush）。
//   - 前台第 2 档"叫得出名字"：见过的会员再到柜台时，签到前给两张相近的脸，点对那个他很高兴（cast.nudge，不飘数）。
// 不用 Math.random（随机只用 game.rng）。
import * as THREE from 'three';
import { portraitCanvas } from '../../clubsite/castui/portrait';
import type { Game } from '../../clubsite/game';
import {
  fillOnFinish,
  GUEST_SAY,
  guestLine,
  holdShiftClock,
  isServicePost,
  isWaveDone,
  missedRush,
  OPEN_SERVICE_POSTS,
  POSTS_SERVICE,
  rushIdx,
  SAMPLE_MIN,
  SERVICE_POSTS,
  type ServicePost,
  STAFF_AFTER,
  STAFF_SCORE,
  serviceTunes,
  WAVE,
} from '../../clubsite/game/posts-service';
import { active, canStart, endShift, type ShiftResult, sample, startShift } from '../../clubsite/game/s1-shift';
import { canTrain, staffShift, TRAIN_FEE, train } from '../../clubsite/game/s2-mastery';
import type { ChoreKind, PostId } from '../../clubsite/game/types';
import { iconRows, registerActionIcon, registerIcons } from '../../clubsite/hud';
import type { CloseupItem } from '../../clubsite/hud/kit2';
import type { Sprite } from '../../clubsite/hud/sprite';
import type { GameHost, RegionView } from './host';

/** 演出里的字（以后进 i18n） */
const TXT = {
  staffOn: '员工上岗',
  /** 来访的老员工（一句话 ≤ 12 字）：问你要不要教个人顶这个岗 */
  mentorAsk: {
    desk: '我带个新人顶前台？',
    food: '我带个新人顶餐车？',
    pickle: '我带个新人顶球场？',
    valet: '我带个新人？',
  },
  mentorYes: '明早他就来',
  mentorNo: '那下回再说',
};

/** 物品图标只在总监离接待位这么近（米）时冒（远处只看得见队伍有多长） */
const NEED_NEAR = 6;

/** 签到的收货单上写的那位的事（只写事实，可以带点梗） */
const GAGS = [
  '带了三只球拍',
  '球鞋左右穿反了',
  '自带小板凳',
  '袜子一红一蓝',
  '帽子上别着羽毛',
  '拎着两升冰咖啡',
  '手胶缠成粉色',
  '揣着一袋橘子',
  '护腕戴了四个',
  '带着奶奶来看球',
  '球包上挂着铃铛',
  '说昨天那球压线了',
];
/** 演员表里没有名字的人：收货单上写个称呼 */
const NAMELESS = ['陈先生', '林太太', '老周', '安娜', '小马', '罗先生', '苏女士', '大卫', '方阿姨', '凯文'];

const TXT_POST: Record<ServicePost, string> = { desk: '前台', food: '餐车', pickle: '匹克球场', valet: '代客' };

/** 等过这么多游戏分钟（从高峰开始算）：跺脚、沙漏变红 */
const WAIT_OK = 30;

/** 场景在 RegionJobs 上多给的几样（鸭子类型：没有就不用） */
interface JobsExt {
  /** 前台：签到的夹板纸、人当场说一句、拖东西（clubdesk/play.ts 的 deskGameJobs） */
  signer?(
    fn:
      | ((
          obj: THREE.Object3D,
          o: { wave: boolean; names: boolean },
        ) => Promise<{ ok: boolean; known?: boolean }> | null)
      | null,
  ): void;
  say?(fn: ((obj: THREE.Object3D, text: string, mood?: string) => void) | null): void;
  front?(n: number): readonly {
    obj: THREE.Object3D;
    need: 'none' | 'towel' | 'water';
    wave: boolean;
    checked: boolean;
    got: boolean;
    serve: boolean;
  }[];
  give?(obj: THREE.Object3D, kind: 'towel' | 'water', from: 'counter' | 'hand'): 'ok' | 'wrong' | '';
  stackAt?(): THREE.Vector3 | null;
  trayAt?(): THREE.Vector3 | null;
  inDesk?(): boolean;
  station?(): readonly [number, number];
  tapGuest?(obj?: THREE.Object3D): void;
  /** 餐车：手里那一杯递给 who；人当场说一句 */
  deliverTo?(who: THREE.Object3D): 'ok' | 'wrong' | '';
  setSay?(fn: ((obj: THREE.Object3D, text: string, mood?: string) => void) | null): void;
  /** 等着的人里该挂沙漏的那个（前台 = 队尾）；没有 = null */
  markAt?(): THREE.Object3D | THREE.Vector3 | null;
  /** 结果卡上说话的那位客人 */
  guest?(): THREE.Object3D | null;
  /** 餐车：挂着的单（谁、热还是冷） */
  orders?(): readonly { obj: THREE.Object3D; kind: 'hot' | 'cold' }[];
  /** 第二天来找总监的人（昨天那位不在附近时，场景放一位站着等的） */
  visitor?(on: boolean): THREE.Object3D | null;
}

interface PostView {
  region: string;
  icon: string;
  /** 总监在这个范围里（世界坐标，米）才算"在这个岗位上" */
  inside(x: number, z: number): boolean;
  /** 没有 markAt 时沙漏挂在哪（世界） */
  waitAt: [number, number, number];
}

const VIEWS: Record<ServicePost, PostView> = {
  desk: {
    region: 'clubdesk',
    icon: 'jb-desk',
    // 柜台里、毛巾车、水站、毛巾架一带
    inside: (x, z) => x > 52 && x < 58.6 && z > 6 && z < 12,
    waitAt: [59.0, 0.3, 0.6],
  },
  food: {
    region: 'clubfood',
    icon: 'cup',
    inside: (x, z) => x > -41 && x < -20 && z > -44 && z < -8,
    waitAt: [-31, 0.3, -30],
  },
  pickle: {
    region: 'clubpickle',
    icon: 'jb-pickle',
    inside: (x, z) => x > 35.5 && x < 52.5 && z > -3.5 && z < 15.5,
    waitAt: [37.2, 0.3, 6.0],
  },
  valet: {
    region: 'clubpark',
    icon: 'key',
    inside: (x, z) => x > 60 && x < 72 && z > -6 && z < 4,
    waitAt: [65, 0.3, -1.5],
  },
};

const POST_OF_REGION: Record<string, ServicePost> = Object.fromEntries(
  SERVICE_POSTS.map((p) => [VIEWS[p].region, p]),
) as Record<string, ServicePost>;

/** 活 → 冒 +1 时的小图标 */
const CHORE_ICON: Partial<Record<ChoreKind, string>> = {
  'desk.checkin': 'jb-desk',
  'desk.towel': 'towel',
  'water.refill': 'drop',
  'pickle.net': 'crank',
  'pickle.balls': 'ball',
  'pickle.umbrella': 'umbrella',
  'food.serve': 'cup',
  'food.tray': 'tray',
  'food.trash': 'box',
  'food.stock': 'box',
};

/** 动作键的名字 → 图标（第 1 轮评判："签到的图标和说话一模一样"） */
const ACTION_ICONS: [string, string][] = [
  ['签到', 'jb-desk'],
  ['递毛巾', 'towel'],
  ['放毛巾', 'towel'],
  ['拿毛巾', 'towel'],
  ['等下一位', 'clock'],
  ['换水桶', 'drop'],
  ['取热咖啡', 'jb-hot'],
  ['取冰水', 'jb-cold'],
  ['递过去', 'cup'],
  ['摇网', 'crank'],
  ['拿摇把', 'crank'],
  ['放回摇把', 'crank'],
  ['倒球', 'ball'],
  ['撑伞', 'umbrella'],
];

/**
 * 第一次摸对 / 第一次吃亏：日志一句"因为……"（只记一次）。key 以 tip. 开头。
 * 场景里的人当场已经有反应（皱眉、"……"），这里只把规律记下来。
 */
const TIPS: Record<string, string> = {
  'desk.towel': '因为没把他要的东西递过去，他等了一会儿就那样走了 —— 冒汗的要毛巾，拿着空水瓶的要水',
  'desk.wrong': '因为递错了东西，他看了一眼就没要',
  'desk.quit': '因为柜台前的人等太久没人签，自己在本子上签了名走了',
  'desk.names': '因为认错了人，老会员脸一沉 —— 来过的人记得你有没有记住他',
  'desk.namesOk': '因为叫对了名字，老会员一下子笑开了',
  'food.wrong': '因为送错了冷热，客人看了一眼杯子，摇摇头没要',
  'food.cold': '因为端在手上走了太久，热的凉了、冰的化了',
  'pickle.order': '因为先把网摇紧，排队的人马上就能上场，散球可以边打边收',
};

interface Mem {
  rush: number;
  /** 这个高峰（day*10+i）来过一波 / 收过班 / 员工记过账 / 记过"没人来" */
  messed: number;
  done: number;
  staffPaid: number;
  missed: number;
  crowd: number;
  staff: number;
  impatient: number;
}

interface Shift {
  post: ServicePost;
  lastSample: number;
  probeT: number;
  dims: Record<string, number>;
  rush: number;
  rushStart: number;
  /** 这一班开始时的 quit / dry 之类（第一次吃亏的提示用） */
  seen: Record<string, number>;
}

export function presentJobsService(host: GameHost): void {
  registerServiceIcons();
  for (const [l, i] of ACTION_ICONS) registerActionIcon(l, i);
  const g = host.game;
  const { kit } = host;
  const has = (id: string) => g.query<(id: string) => boolean>('s2.has', () => false)(id);
  const staffed = (p: ServicePost) => g.query<(p: PostId) => boolean>('s2.staffed', () => false)(p);
  const tierOf = (p: ServicePost) => g.query<(p: PostId) => number>('s2.postTier', () => 0)(p);
  const isOpen = (p: ServicePost) => OPEN_SERVICE_POSTS.includes(p);
  const rng = g.rng('jobs-service');
  /** 场景里的人当场说一句 → host.say（白底小气泡，直接看得见） */
  const sayFn = (obj: THREE.Object3D, text: string, mood?: string) => host.say(obj, text, mood);

  const mem = Object.fromEntries(
    SERVICE_POSTS.map((p) => [
      p,
      { rush: -1, messed: -1, done: -1, staffPaid: -1, missed: -1, crowd: -1, staff: -1, impatient: -1 } as Mem,
    ]),
  ) as Record<ServicePost, Mem>;
  const rushKey = (i: number) => g.s.clock.day * 10 + i;
  let shift: Shift | null = null;

  const view = (p: ServicePost): RegionView | null => host.region(VIEWS[p].region);
  const jobsOf = (p: ServicePost) => (view(p)?.jobs ?? null) as (RegionView['jobs'] & JobsExt) | null;
  const tune = (p: ServicePost, key: string, v: number) => view(p)?.jobs?.tune?.(key, v);
  const applyTunes = (p: ServicePost) => {
    for (const [k, v] of serviceTunes(p, has)) tune(p, k, v);
  };
  const setOnce = (p: ServicePost, field: 'crowd' | 'staff' | 'impatient', v: number) => {
    if (mem[p][field] === v) return;
    mem[p][field] = v;
    tune(p, `${p}.${field}`, v);
  };
  /** 头顶标记、左上的条都走注意力预算（host.attention）：等着的人 = 招揽（0），一班里的条 = 正在做的事（10） */
  const mark = (key: string, at: THREE.Object3D | THREE.Vector3 | null, icon?: string, tone?: 'loss' | 'plain') =>
    host.attention.mark(key, at, icon, { tone, priority: key.startsWith('js:order') ? 5 : 0 });
  /** 顶部窄条：这一波一共几件、做完几件（分段条，做完一件亮一格） */
  const strip = (p: ServicePost | null, left = Number.NaN) => {
    if (!p) {
      host.strip('js:shift', null);
      return;
    }
    const n = WAVE[p];
    const done = Number.isFinite(left) ? Math.max(0, Math.min(n, n - left)) : 0;
    host.strip('js:shift', { kind: 'segs', n, done, icon: VIEWS[p].icon }, 10);
  };
  const waitVec = new Map<ServicePost, THREE.Vector3>();

  const tipped = new Set<string>();
  const tip = (id: string) => {
    const key = `tip.${id}`;
    if (tipped.has(key) || g.s.log.some((l) => l.key === key)) return;
    tipped.add(key);
    const text = TIPS[id];
    if (text) g.log({ f: 's1', key, text });
  };

  /** 一个高峰过去了：没人顶 → 剩下的人走掉 + 日志 */
  const endRush = (p: ServicePost, key: number) => {
    const m = mem[p];
    if (m.done === key || active(g)?.post === p || m.missed === key) return;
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
    remember(p, jobsOf(p)?.markAt?.() ?? jobsOf(p)?.guest?.() ?? null, 'missed');
    setOnce(p, 'crowd', 3);
  };

  /** 按钟和游戏状态把一个岗位的场景摆对（每 0.25 秒） */
  const sync = (p: ServicePost) => {
    const def = POSTS_SERVICE[p];
    if (!def || !isOpen(p)) return;
    const m = mem[p];
    const minute = g.s.clock.minute;
    const ri = rushIdx(def, minute);
    const mine = active(g)?.post === p;
    tune(p, `${p}.rush`, ri >= 0 ? 1 : 0);
    if (m.rush !== ri) {
      if (m.rush >= 0) endRush(p, rushKey(m.rush));
      m.rush = ri;
    }
    const key = ri >= 0 ? rushKey(ri) : -1;
    const v = view(p);
    // 高峰开始（或者场景在高峰里才接上）：来一波
    if (ri >= 0 && m.messed !== key && m.done !== key && v?.jobs) {
      m.messed = key;
      tune(p, `${p}.mess`, WAVE[p]);
      m.crowd = -1;
    }
    // 员工：总监接手时让开；高峰里还没记账就在干
    const st = staffed(p);
    const working = ri >= 0 && m.staffPaid !== key && m.done !== key;
    setOnce(p, 'staff', !st ? 0 : mine || !working ? 1 : 2);
    if (st && !mine && working && minute - def.rush[ri][0] >= STAFF_AFTER) {
      m.staffPaid = key;
      m.done = key;
      staffShift(g, p, STAFF_SCORE);
    }
    // 等着的人
    const today = g.st<{ today: Record<string, number> }>('s1').today[p] ?? 0;
    const waiting = mine || (ri >= 0 && m.done !== key && today < def.cap);
    const pr = v?.visible ? v.jobs?.probe?.() : undefined;
    const left = pr && Number.isFinite(pr._left) ? pr._left : 1;
    let crowd = m.crowd === 3 ? 3 : 0;
    if (waiting && left > 0) crowd = 1;
    else if (ri >= 0 && m.done === key) crowd = 2;
    setOnce(p, 'crowd', crowd);
    const since = mine && shift ? shift.rushStart : ri >= 0 ? def.rush[ri][0] : minute;
    const late = crowd === 1 && minute - since > WAIT_OK;
    setOnce(p, 'impatient', late ? 1 : 0);
    // 沙漏：餐车的单自己挂冷热的泡（见 tickOrders），不另挂
    if (crowd === 1 && p !== 'food') {
      let at: THREE.Object3D | THREE.Vector3 | null = jobsOf(p)?.markAt?.() ?? null;
      if (!at) {
        let a = waitVec.get(p);
        if (!a) {
          a = new THREE.Vector3(...VIEWS[p].waitAt);
          waitVec.set(p, a);
        }
        at = a;
      }
      // 远处只看得见队伍（物品图标走近了才冒，见 tickNeeds）；队伍在画面外时边上一个指针（前台 = 签到本）
      if (p === 'desk') {
        mark(`js:${p}`, null);
        host.attention.pointer(`js:${p}`, at, 'jb-sign', 0);
      } else mark(`js:${p}`, at, 'jb-hourglass', late ? 'loss' : 'plain');
    } else {
      mark(`js:${p}`, null);
      host.attention.pointer(`js:${p}`, null);
    }
  };

  /**
   * 前台：队伍最前面三位头上冒他要的东西（毛巾 / 水杯 / 签到本），总监走到接待位 NEED_NEAR 米以内才冒 —— 这就是派活。
   * 拿到了 / 签完了就撤。柜台前那位排第一（priority 20），后面两位 10
   */
  const NEED_ICON = { towel: 'towel', water: 'cup', none: 'jb-sign' } as const;
  const tickNeeds = () => {
    const jobs = isOpen('desk') && view('desk')?.visible ? jobsOf('desk') : null;
    const st = jobs?.station?.();
    const me = host.director.position;
    const near = !!st && Math.hypot(me.x - st[0], me.z - st[1]) <= NEED_NEAR;
    const front = near ? (jobs?.front?.(3) ?? []) : [];
    for (let i = 0; i < 3; i++) {
      const m = front[i];
      const want = m?.wave && !m.got && !(m.need === 'none' && m.checked);
      host.attention.mark(`js:need${i}`, want && m ? m.obj : null, m ? NEED_ICON[m.need] : undefined, {
        priority: m?.serve ? 20 : 10,
      });
    }
  };

  /** 餐车：每张挂着的单一个泡（冒热气的杯子 / 带冰块的杯子），等久了泡变红 */
  const orderKeys = new Set<string>();
  const tickOrders = () => {
    const os = isOpen('food') && view('food')?.visible ? (jobsOf('food')?.orders?.() ?? []) : [];
    const late = mem.food.impatient === 1;
    const now = new Set<string>();
    os.slice(0, 3).forEach((o, i) => {
      const k = `js:order${i}`;
      now.add(k);
      mark(k, o.obj, o.kind === 'hot' ? 'jb-hot' : 'jb-cold', late ? 'loss' : 'plain');
    });
    for (const k of orderKeys) if (!now.has(k)) mark(k, null);
    orderKeys.clear();
    for (const k of now) orderKeys.add(k);
  };

  /** 现在每项的数：场景的 probe（"叫得出名字"那一项演出自己数） */
  const dimsNow = (p: ServicePost): { dims: Record<string, number>; pr: Record<string, number> } => {
    const def = POSTS_SERVICE[p];
    const pr = view(p)?.jobs?.probe?.() ?? {};
    const dims: Record<string, number> = {};
    for (const d of def?.dims ?? []) {
      if (d.id === 'names') dims.names = names.tries ? names.right / names.tries : 1;
      else dims[d.id] = Math.max(0, Math.min(1, pr[d.id] ?? 0));
    }
    return { dims, pr };
  };

  const tryStart = () => {
    if (active(g)) return;
    const me = host.director.position;
    for (const p of OPEN_SERVICE_POSTS) {
      const def = POSTS_SERVICE[p];
      const v = view(p);
      if (!def || !v?.visible || !v.jobs?.probe) continue;
      if (!VIEWS[p].inside(me.x, me.z)) continue;
      if (!canStart(g, p).ok) continue;
      const ri = rushIdx(def, g.s.clock.minute);
      if (mem[p].done === rushKey(ri)) continue;
      if ((v.jobs.probe()._work ?? 0) < 1) continue;
      const takeOver = staffed(p);
      if (!startShift(g, p)) continue;
      names.tries = 0;
      names.right = 0;
      shift = {
        post: p,
        lastSample: g.s.clock.minute,
        probeT: 0,
        dims: {},
        rush: rushKey(ri),
        rushStart: def.rush[ri][0],
        seen: {},
      };
      if (takeOver) setOnce(p, 'staff', 1);
      strip(p, v.jobs.probe()._left);
      return;
    }
  };

  /** 干完了：剩下的时段按干完的样子补满，最后一份交给 S1（收班那一刻占六成） */
  const finish = (p: ServicePost, dims: Record<string, number>, elapsed: number) => {
    const def = POSTS_SERVICE[p];
    if (!active(g) || !def || !shift) return;
    for (let i = fillOnFinish(elapsed, def.len, true); i > 0; i--) sample(g, dims);
    mem[p].done = shift.rush;
    endShift(g, dims);
  };

  g.on('s1/shift-due', (ev) => {
    const p = ev.data?.post as PostId;
    if (!shift || shift.post !== p) return;
    mem[shift.post].done = shift.rush;
    endShift(g, dimsNow(shift.post).dims);
  });
  // 没干活（S1 作废）：条收起。不写"没干活"：等的人还在等
  g.on('s1/shift-void', (ev) => {
    const p = ev.data?.post as PostId;
    if (!isServicePost(p)) return;
    strip(null);
    shift = null;
  });

  const tickShift = (dt: number) => {
    const run = active(g);
    if (!shift || !run || run.post !== shift.post) return;
    const p = shift.post;
    const def = POSTS_SERVICE[p];
    if (!def) return;
    // 人物卡开着：这一班的钟停走
    if (document.querySelector('.pxs-shade:not([hidden]) .pxs-card')) holdShiftClock(g, (dt * host.day.speed) / 60);
    shift.probeT -= dt;
    if (shift.probeT > 0) return;
    shift.probeT = 0.5;
    const elapsed = g.s.clock.minute - run.at;
    const { dims, pr } = dimsNow(p);
    shift.dims = dims;
    // 顶上一条分段条：这一波办完几个亮几格（自己出力的计数）；做得怎么样看队伍和人的脸色，不报分（review-2 第 0 条）
    strip(p, pr._left);
    // 第一次吃亏（场景里的人当场有反应；日志记规律）
    if (p === 'desk') {
      if ((pr._quit ?? 0) > 0) tip('desk.quit');
      if ((pr._unmet ?? 0) > 0) tip('desk.towel');
      if ((pr._wrong ?? 0) > 0) tip('desk.wrong');
    }
    if (p === 'food') {
      if ((pr._wrong ?? 0) > 0) tip('food.wrong');
      if ((pr._cold ?? 0) > 0) tip('food.cold');
    }
    if (p === 'pickle' && (dims.net ?? 0) >= 0.95 && (dims.balls ?? 0) < 0.5) tip('pickle.order');
    while (g.s.clock.minute - shift.lastSample >= SAMPLE_MIN) {
      shift.lastSample += SAMPLE_MIN;
      sample(g, dims);
    }
    if (isWaveDone(p, dims, pr, tierOf(p))) finish(p, dims, elapsed);
  };

  /** 收班：完成小块（岗位 + 进账 + 小星，只在终点给一次）+ 这一波里一位客人当场说一句；能教人了，老员工过一会儿走来问你 */
  const finishShow = (game: Game, p: ServicePost, res: ShiftResult) => {
    host.done(TXT_POST[p], res.coins, { stars: res.stars, icon: VIEWS[p].icon });
    const who = jobsOf(p)?.guest?.() ?? null;
    if (who?.visible)
      host.say(who, guestLine(p, res.stars, res.dims), res.stars >= 3 ? 'happy' : res.stars <= 1 ? 'sad' : undefined);
    if (canTrain(game, p)) offerMentor(p);
  };

  // ── 教一个人：同岗的老员工当面来问（走来访，"!"；不占动作键），按钮上只写培训费 ──
  const MENTOR_AT: Record<ServicePost, [number, number, number]> = {
    desk: [57.9, 0, 11.5],
    food: [-29.0, 0, -27.5],
    pickle: [38.0, 0, 7.5],
    valet: [64, 0, -1],
  };
  const mentorObj = new Map<ServicePost, THREE.Object3D>();
  const mentorOffered = new Set<string>();
  const mentorOut = (p: ServicePost) => {
    const o = mentorObj.get(p);
    if (!o) return;
    mentorObj.delete(p);
    setTimeout(() => o.removeFromParent(), 2600);
  };
  function offerMentor(p: ServicePost) {
    const key = `${p}:${g.s.clock.day}`;
    if (mentorOffered.has(key)) return;
    mentorOffered.add(key);
    let obj = mentorObj.get(p);
    if (!obj) {
      try {
        obj = host.makePerson(null, 'adult');
      } catch (e) {
        console.warn('[jobs-service] mentor', e);
        return;
      }
      obj.name = `js:mentor:${p}`;
      const [x, y, z] = MENTOR_AT[p];
      obj.position.set(x, y, z);
      obj.rotation.y = -Math.PI * 0.75;
      obj.userData.pose?.('idle');
      host.scene.add(obj);
      mentorObj.set(p, obj);
    }
    const who = obj;
    host.visits.push({
      id: `s1svc:mentor:${p}:${g.s.clock.day}`,
      who,
      f: 's1',
      icon: 'roster',
      expires: 240,
      open: () => {
        host.say(who, TXT.mentorAsk[p], '?');
        void kit
          .card({
            icon: 'roster',
            who,
            buttons: [
              { id: 'train', label: '', icon: 'roster', gives: [{ icon: 'coin', value: -TRAIN_FEE }] },
              { id: 'no', label: '', icon: 'cross' },
            ],
          })
          .then((pick) => {
            const ok = pick === 'train' && train(g, p);
            host.say(who, ok ? TXT.mentorYes : TXT.mentorNo, ok ? 'happy' : undefined);
            if (ok) {
              kit.stamp('roster', TXT.staffOn);
              sync(p);
            }
            mentorOut(p);
          });
      },
    });
  }

  g.on('s1/shift-end', (ev) => {
    const res = ev.data as unknown as ShiftResult;
    if (!isServicePost(res.post)) return;
    const p = res.post;
    // 第二天的后果：做得很好 / 很差，那位客人第二天来找总监说一句
    // （★★★ 来道谢；不到 ★★★ 而有一项明显没做好 —— 低于 0.6 —— 来抱怨那一项）
    const worst = Object.entries(res.dims).sort((a, b) => a[1] - b[1])[0];
    if (res.stars === 3) remember(p, jobsOf(p)?.guest?.() ?? null, 'good');
    else if (worst && worst[1] < 0.6) remember(p, jobsOf(p)?.guest?.() ?? null, worst[0]);
    strip(null);
    if (shift?.post === p) mem[p].done = shift.rush;
    shift = null;
    sync(p);
    finishShow(g, p, res);
  });

  // 熟练：每个单位冒 +1；到档盖章（kit 自己排队）、换参数
  g.on('core/chore', (ev) => {
    const kind = ev.data?.kind as ChoreKind;
    const icon = CHORE_ICON[kind];
    if (!icon) return;
    // 换水桶两个岗位都有：只在服务岗位附近冒
    const me = host.director.position;
    if (kind === 'water.refill' && !SERVICE_POSTS.some((p) => VIEWS[p].inside(me.x, me.z))) return;
    kit.float(host.director, '+1', 'gain', icon);
  });
  g.on('s2/unlock', (ev) => {
    const kind = ev.data?.chore as ChoreKind;
    const rw = ev.data?.reward as { icon: string; name: string } | null;
    const p = SERVICE_POSTS.find((q) => POSTS_SERVICE[q]?.chores.includes(kind));
    if (!p) return;
    if (rw) kit.stamp(rw.icon, rw.name);
    applyTunes(p);
  });
  g.on('s2/trained', (ev) => {
    const p = ev.data?.post as PostId;
    if (isServicePost(p)) sync(p);
  });

  // ── 签到 = 夹板纸上签一下（host.closeup，像快递的收货单）：这一波签过的一行行往下，最后一行是柜台前这位 + 一条签名线 ──
  // 叫得出名字（前台第 2 档）：见过的会员再来，纸上他那一行不写名字，下面两张相近的脸 + 名字，勾一个再签
  const names = { tries: 0, right: 0 };
  /** 见过的人：总监在柜台给他签过到，就在演员表里记一条认识（人物卡第二层也看得到）；只有见过的才认得 */
  const SEEN_ICON = 'jb-desk';
  /** 这一波收货单上已经签了的（谁 · 什么事） */
  let sheet: { wave: number; rows: { name: string; gag: string }[] } = { wave: -1, rows: [] };
  const gagOf = new WeakMap<THREE.Object3D, { name: string; gag: string }>();
  const lineOf = (obj: THREE.Object3D) => {
    let l = gagOf.get(obj);
    if (!l) {
      const id = host.cast?.idOf(obj) ?? null;
      const name = id
        ? host.cast?.nameOf(id) || NAMELESS[Math.floor(rng() * NAMELESS.length)]
        : NAMELESS[Math.floor(rng() * NAMELESS.length)];
      l = { name, gag: GAGS[Math.floor(rng() * GAGS.length)] };
      gagOf.set(obj, l);
    }
    return l;
  };
  /** 两张相近的脸（叫得出名字）：附近的人里长得最像的那个当诱饵；没有 = null（照常签） */
  const decoyFor = (id: string): string | null => {
    const cast = host.cast;
    const me = cast?.person(id);
    if (!cast || !me) return null;
    let best: { id: string; s: number } | null = null;
    for (const b of cast.bound()) {
      if (b.id === id || b.kind === 'director') continue;
      const q = cast.person(b.id);
      if (!q) continue;
      const a = me.look;
      const c = q.look;
      const s =
        (a.skin === c.skin ? 2 : 0) +
        (a.hair === c.hair ? 1 : 0) +
        (a.hairStyle === c.hairStyle ? 1 : 0) +
        (a.shirt === c.shirt ? 1 : 0) +
        (a.hat === c.hat ? 0.5 : 0) +
        rng() * 0.3;
      if (!best || s > best.s) best = { id: b.id, s };
    }
    return best?.id ?? null;
  };
  const signer = (obj: THREE.Object3D, o: { wave: boolean; names: boolean }) => {
    const cast = host.cast;
    const id = cast?.idOf(obj) ?? null;
    const wave = g.s.clock.day * 10 + mem.desk.rush;
    if (sheet.wave !== wave) sheet = { wave, rows: [] };
    const me = lineOf(obj);
    const items: CloseupItem[] = [];
    // 收货单：上面几行是这一波签过的（只留最近三行），签过的打勾
    for (const r of sheet.rows.slice(-3))
      items.push({ kind: 'row', icon: 'jb-sign', text: `${r.name} · ${r.gag}`, value: '✓' });
    if (sheet.rows.length) items.push({ kind: 'rule' });
    // 叫得出名字：他来过（演员表里有"在前台签过到"）→ 他那一行不写名字，下面两张脸勾一个
    const seen = !!id && !!cast?.learned(id).some((e) => e.icon === SEEN_ICON);
    const decoy = o.names && seen && id ? decoyFor(id) : null;
    let opts: string[] = [];
    if (decoy && id && cast) {
      opts = rng() < 0.5 ? [id, decoy] : [decoy, id];
      items.push({ kind: 'row', text: `??? · ${me.gag}` });
      for (const oid of opts) {
        const pp = cast.person(oid);
        if (pp) faceIcon(oid, pp.look, pp.age);
        items.push({ kind: 'check', id: oid, icon: `jb-face-${oid}`, text: cast.nameOf(oid) });
      }
    } else items.push({ kind: 'row', text: `${me.name} · ${me.gag}` });
    items.push({ kind: 'sign', id: 'sig' });
    return host
      .closeup({ f: 's1', surface: 'paper', icon: 'jb-sign', items, auto: true })
      .then((r): { ok: boolean; known?: boolean } => {
        if (!r.ok || !r.signed.includes('sig')) return { ok: false };
        sheet.rows.push(me);
        if (!opts.length) {
          if (id && cast && !seen) cast.learn(id, SEEN_ICON, '在前台签过到');
          return { ok: true };
        }
        // 勾了一个、勾对了 = 认得；没勾 / 勾错 / 两个都勾 = 认错（他当场一句）
        const ok = r.checked.length === 1 && r.checked[0] === id;
        names.tries++;
        if (ok) names.right++;
        if (cast && id) {
          cast.nudge(id, ok ? 0.4 : -0.3, ok ? '总监叫出了我的名字' : '总监把我认成了别人');
          if (!ok) cast.learn(id, 'heart', '记性：认错了他，他会不高兴');
        }
        tip(ok ? 'desk.namesOk' : 'desk.names');
        return { ok: true, known: ok };
      });
  };

  // ── 递东西 = 拖（review-3 第十条）：柜台上那叠毛巾 / 托盘上的水杯 / 手里那一样，按住拖到客人身上 ──
  // 拖到他身上：要的对，他接过去说一句；不对，他"……"不要（东西回到原处）。递得着柜台前那位和后面一位（≤ 3.2 米）
  const HAND_REACH = 3.2;
  const deskJobs = () => (isOpen('desk') && view('desk')?.visible ? jobsOf('desk') : null);
  const giveTo = (obj: THREE.Object3D, kind: 'towel' | 'water', from: 'counter' | 'hand'): boolean => {
    const r = deskJobs()?.give?.(obj, kind, from) ?? '';
    if (r === 'ok') return true;
    // 不在队里的人：看一眼，不要
    if (r === '') host.say(obj, '……', '?');
    return false;
  };
  host.handTargets((thing) => {
    if (thing !== 'towel' && thing !== 'water') return [];
    return (deskJobs()?.front?.(2) ?? []).map((m, i) => ({ id: `desk:q${i}`, obj: m.obj }));
  });
  for (const [kind, icon] of [
    ['towel', 'towel'],
    ['water', 'cup'],
  ] as const) {
    host.handoff({
      id: `js:desk-${kind}`,
      thing: kind,
      icon,
      at: () => (kind === 'towel' ? deskJobs()?.stackAt?.() : deskJobs()?.trayAt?.()) ?? null,
      px: 40,
      reach: HAND_REACH,
      // 站在柜台里、空着手（手里有东西时拖手里那一样）
      can: (st) => !st.held && !st.busy && !!deskJobs()?.inDesk?.(),
      give: (to) => giveTo(to.obj, kind, 'counter'),
    });
    host.handoff({
      id: `js:desk-held-${kind}`,
      thing: kind,
      icon,
      held: kind === 'towel' ? 'tw1-' : 'cup1-',
      reach: HAND_REACH,
      give: (to) => giveTo(to.obj, kind, 'hand'),
    });
  }
  // 餐车：端着的那一杯拖到点了单的客人身上
  const foodJobs = () => (isOpen('food') && view('food')?.visible ? jobsOf('food') : null);
  host.handTargets((thing) =>
    thing === 'cup' ? (foodJobs()?.orders?.() ?? []).map((o, i) => ({ id: `food:o${i}`, obj: o.obj })) : [],
  );
  host.handoff({
    id: 'js:food-cup',
    thing: 'cup',
    icon: 'cup',
    held: 'food-cup',
    // 客人坐在长凳上、隔着桌子：走到他那张桌边（≤ 3.2 米）再拖；远处的人不出圈（座位上人多，全出圈就乱了）
    reach: HAND_REACH,
    give: (to) => {
      const r = foodJobs()?.deliverTo?.(to.obj) ?? '';
      if (r === 'ok') return true;
      if (r === '') host.say(to.obj, '……', '?');
      return false;
    },
  });

  // ── 餐车：端着一杯点一位点了单的客人 = 走到他桌边递给他（对不对看他的反应） ──
  const fv = new THREE.Vector3();
  let foodWho: THREE.Object3D | null = null;
  host.tap.register({
    id: 'js:food-guest',
    priority: 25,
    hit(x, y, w, h) {
      const jobs = foodJobs();
      if (!jobs?.orders || !jobs.deliverTo || host.play.isBusy()) return null;
      if (!(host.play.held()?.id ?? '').startsWith('food-cup')) return null;
      for (const o of jobs.orders()) {
        if (!o.obj.visible) continue;
        o.obj.getWorldPosition(fv);
        const a = host.play.project(fv, w, h);
        fv.y += 1.5;
        const b = host.play.project(fv, w, h);
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const L = vx * vx + vy * vy || 1;
        const k = THREE.MathUtils.clamp(((x - a.x) * vx + (y - a.y) * vy) / L, 0, 1);
        if (Math.hypot(x - (a.x + vx * k), y - (a.y + vy * k)) < 28) {
          const who = o.obj;
          // reach.at() 在命中之后马上问：先记下点的是谁
          foodWho = who;
          return () => {
            const r = jobs.deliverTo?.(who) ?? '';
            if (r === '') host.say(who, '……', '?');
          };
        }
      }
      return null;
    },
    reach: {
      at: () => (foodWho ?? host.director).getWorldPosition(fv),
      // 隔着桌子；他在座位上挪一下也还够得着
      radius: 2.8,
    },
  });

  // 餐车高峰里点咖啡车 / 鲜果水窗口 = 走过去取一杯（窗口一带也是 S9 摊位钱柜的点击区，高峰里先给取饮料）
  const wv = new THREE.Vector3();
  let winKind: 'hot' | 'cold' = 'hot';
  const winOf = (k: 'hot' | 'cold') => host.play.get(`clubfood:food-fetch-${k}`) ?? host.play.get(`food-fetch-${k}`);
  host.tap.register({
    id: 'js:food-window',
    priority: 22,
    hit(x, y, w, h) {
      if (!foodJobs()?.orders?.().length || host.play.held() || host.play.isBusy()) return null;
      for (const k of ['hot', 'cold'] as const) {
        const it = winOf(k);
        if (!it) continue;
        const p = host.play.project(it.at(), w, h);
        if (Math.hypot(p.x - x, p.y - y) < 36) {
          winKind = k;
          return () => {
            const i = winOf(k);
            if (i?.onUse && (i.canUse?.(host.play.state()) ?? true)) i.onUse(host.play);
          };
        }
      }
      return null;
    },
    reach: {
      at: () => winOf(winKind)?.at() ?? wv.copy(host.director.position),
      radius: 1.6,
      stand: () => winOf(winKind)?.stand?.() ?? null,
    },
  });

  // ── 点柜台前那位（或后面一位）= 走进柜台、对他动手（手里有东西 = 递给他；要签到 = 开收货单）──
  const STAND = new THREE.Vector3();
  const hv = new THREE.Vector3();
  host.tap.register({
    id: 'js:desk-guest',
    priority: 25,
    hit(x, y, w, h) {
      const jobs = deskJobs();
      if (!jobs?.front || !jobs.tapGuest || host.play.isBusy()) return null;
      // 手里是一摞毛巾 / 一托盘水（要放回柜台）：点到的是柜台，不是他
      const held = host.play.held()?.id ?? '';
      if (held && !held.startsWith('tw1-') && !held.startsWith('cup1-')) return null;
      for (const m of jobs.front(2)) {
        if (!m.obj.visible) continue;
        // 只有柜台前那位；后面那位只在手里有东西时（递给他）
        if (!m.serve && !held) continue;
        m.obj.getWorldPosition(hv);
        const a = host.play.project(hv, w, h);
        hv.y += 1.7;
        const b = host.play.project(hv, w, h);
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const L = vx * vx + vy * vy || 1;
        const k = THREE.MathUtils.clamp(((x - a.x) * vx + (y - a.y) * vy) / L, 0, 1);
        if (Math.hypot(x - (a.x + vx * k), y - (a.y + vy * k)) < 28) {
          const obj = m.obj;
          return () => jobs.tapGuest?.(obj);
        }
      }
      return null;
    },
    reach: {
      at: () => {
        const st = deskJobs()?.station?.() ?? [0, 0];
        return STAND.set(st[0], 0, st[1]);
      },
      radius: 0.8,
      stand: () => deskJobs()?.station?.() ?? null,
    },
  });

  // 一班里总监在岗位上：场景里的人不抢动作键、点屏幕不选人
  host.cast?.mute(() => {
    const me = host.director.position;
    if (shift) return VIEWS[shift.post].inside(me.x, me.z);
    // 高峰里站在岗位上（还没开班：签到前那一下别让给"和 X 说话"）
    return OPEN_SERVICE_POSTS.some((p) => {
      const def = POSTS_SERVICE[p];
      return !!def && rushIdx(def, g.s.clock.minute) >= 0 && VIEWS[p].inside(me.x, me.z);
    });
  });

  // 场景接上（第一次走近）：补上奖励的参数、员工、这个高峰的样子
  host.onRegion((id) => {
    const p = POST_OF_REGION[id];
    if (!p || !isOpen(p)) return;
    applyTunes(p);
    if (p === 'desk') {
      jobsOf(p)?.signer?.(signer);
      jobsOf(p)?.say?.(sayFn);
    }
    if (p === 'food') jobsOf(p)?.setSay?.(sayFn);
    mem[p].crowd = -1;
    mem[p].staff = -1;
    mem[p].impatient = -1;
    sync(p);
  });

  // ── 第二天的后果（走来访队列）：昨天那位客人来找总监说一句；好感悄悄变、人物卡上记一条认识 ──
  const tomorrow = new Map<ServicePost, { who: string; what: string; day: number }>();
  function remember(p: ServicePost, obj: THREE.Object3D | THREE.Vector3 | null, what: string) {
    const id = obj && 'isObject3D' in obj ? (host.cast?.idOf(obj) ?? null) : null;
    if (!id) return;
    tomorrow.set(p, { who: id, what, day: g.s.clock.day });
  }
  const NEXT_SAY: Record<ServicePost, Record<string, string>> = {
    // 当场一句（host.say ≤ 12 字）
    desk: {
      good: '昨天真快，我叫了*球友*',
      served: '昨天还是我*自己签*的',
      towel: '昨天湿着打了一场',
      water: '昨天渴了一下午',
      names: '你昨天*认错*我了',
      needs: '昨天要的到底没*拿到*',
      missed: '昨天前台*没人*啊',
    },
    food: {
      good: '昨天那杯正是*时候*',
      served: '昨天那杯一直没来',
      temp: '昨天那杯端来都*温*了',
      tidy: '昨天桌上全是*盘子*',
      missed: '昨天餐车*没人*管',
    },
    pickle: {
      good: '昨天那网绷得*真好*',
      net: '昨天那网*软塌塌*的',
      balls: '昨天一地的*球*',
      shade: '昨天看台*晒*死了',
      missed: '昨天球场*没人*管',
    },
    valet: { good: '谢谢', missed: '昨天门口*堵*了好久' },
  };
  /** 天亮以后把昨天记下的来访放进队列（场景接上了才放：他得站在那儿） */
  const due = new Map<ServicePost, { who: string; what: string; day: number }>();
  let visitorObj: THREE.Object3D | null = null;
  g.on('core/dawn', () => {
    for (const [p, t] of tomorrow) if (t.day === g.s.clock.day - 1) due.set(p, t);
  });
  const pushDue = () => {
    for (const [p, t] of due) {
      const jobs = jobsOf(p);
      if (!jobs || !view(p)?.visible) continue;
      due.delete(p);
      const line = NEXT_SAY[p][t.what] ?? NEXT_SAY[p].missed;
      const good = t.what === 'good';
      // 场景放一位站着等（昨天那一波里的人；路过的客人在演员表里第二天换了人，所以不按 id 等他自己出现）
      const obj = jobs.visitor?.(true) ?? null;
      visitorObj = obj;
      const who: string | THREE.Object3D = obj ?? t.who;
      host.visits.push({
        id: `s1svc:${p}:${g.s.clock.day}`,
        who,
        f: 's1',
        icon: good ? 'heart' : VIEWS[p].icon,
        expires: 240,
        open: () => {
          const cast = host.cast;
          const id = typeof who === 'string' ? who : (cast?.idOf(who) ?? null);
          if (cast && id) {
            cast.nudge(id, good ? 0.4 : -0.4, line);
            cast.learn(id, VIEWS[p].icon, good ? `记得你${TXT_POST[p]}办得好` : `在意${TXT_POST[p]}：${line}`);
          }
          // 不出卡：他当场说一句（表情），说完走开
          host.say(who, line, good ? 'happy' : 'sad', { sec: 3.2 });
          setTimeout(() => jobs.visitor?.(false), 3200);
        },
      });
    }
  };

  // 今天的传闻（一句人话，不带数字、不指路）：天亮时报一条，挂上时报一次
  const RUMOR: string[] = [
    '早上前台又要排到大门外了',
    '中午餐车那边总有人喊着要冰水',
    '匹克球那张网一打就松',
    '听说有老会员嫌前台记不住人',
  ];
  const tellRumor = () => host.rumors.offer({ f: 's2', line: RUMOR[(g.s.clock.day - 1) % RUMOR.length] });
  tellRumor();
  g.on('core/dawn', tellRumor);

  let syncT = 0;
  host.onStep((dt) => {
    syncT -= dt;
    if (syncT <= 0) {
      syncT = 0.25;
      for (const p of OPEN_SERVICE_POSTS) sync(p);
      tickOrders();
      tickNeeds();
      tryStart();
      if (due.size) pushDue();
    }
    tickShift(dt);
  });

  // 调试钩子（试玩脚本用）
  (window as unknown as Record<string, unknown>).__jobsService = {
    shift: () => shift && { post: shift.post, dims: shift.dims },
    mem: () => mem,
    names: () => ({ ...names }),
    visitorObj: () => visitorObj,
    say: GUEST_SAY,
  };
}

/** 把一个人的肖像（32×32）裁成脸（14×14）登记成图标（卡上按钮用；同一个人只登记一次） */
const faced = new Set<string>();
function faceIcon(id: string, look: Parameters<typeof portraitCanvas>[1], age: number) {
  if (faced.has(id)) return;
  faced.add(id);
  const c = portraitCanvas(id, look, age, true);
  const cx = c.getContext('2d');
  if (!cx) return;
  const data = cx.getImageData(0, 0, c.width, c.height).data;
  const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const keys: Record<string, number> = {};
  const byColor = new Map<number, string>();
  const rows: string[] = [];
  // 头大约在 x 9..23、y 3..17（portrait.ts 的胸像）
  const X0 = 9;
  const Y0 = 3;
  const N = 14;
  for (let y = Y0; y < Y0 + N; y++) {
    let r = '';
    for (let x = X0; x < X0 + N; x++) {
      const i = (y * c.width + x) * 4;
      if (data[i + 3] < 128) {
        r += '.';
        continue;
      }
      const col = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      let ch = byColor.get(col);
      if (!ch) {
        ch = CH[byColor.size % CH.length];
        byColor.set(col, ch);
        keys[ch] = col;
      }
      r += ch;
    }
    rows.push(r);
  }
  const sp: Sprite = { rows, keys };
  registerIcons({ [`jb-face-${id}`]: sp }, { [`jb-face-${id}`]: sp });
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
    // 冒热气的杯子（暖色）
    'jb-hot': S(
      '..W..W..W...',
      '...W..W..W..',
      '..W..W..W...',
      '............',
      '.RRRRRRRR...',
      '.RWWWWWWRRR.',
      '.RRRRRRRR.R.',
      '.RRRRRRRR.R.',
      '.rrrrrrrrRR.',
      '..rrrrrr....',
      '.uuuuuuuuu..',
    ),
    // 带冰块的杯子（冷色）
    'jb-cold': S(
      '..B......B..',
      '..BWWWWWWB..',
      '..BWsWWsWB..',
      '..BbWWWWbB..',
      '..BbbWsbbB..',
      '..BbbbbbbB..',
      '..BbsbbbbB..',
      '..BbbbbbbB..',
      '...BbbbbB...',
      '...nnnnnn...',
    ),
    // 签到本（夹板 + 一张纸 + 几行字）：柜台前那位只要签到
    'jb-sign': S(
      '....SSSS....',
      '.TTTSssSTTT.',
      '.TWWWWWWWWT.',
      '.TWnnnnnWWT.',
      '.TWWWWWWWWT.',
      '.TWnnnnWWWT.',
      '.TWWWWWWWWT.',
      '.TWnnnnnnWT.',
      '.TWWWWWWWWT.',
      '.TWWWWWnnWT.',
      '.TWWWWWWWWT.',
      '.TTTTTTTTTT.',
      '..tttttttt..',
    ),
    'jb-hourglass': S(
      'TTTTTTTTTT',
      '.W......W.',
      '.WYYYYYYW.',
      '..WYYYYW..',
      '...WYYW...',
      '....WW....',
      '...W..W...',
      '..W.YY.W..',
      '.WYYYYYYW.',
      'TTTTTTTTTT',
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
    cup: S('..........', '.TTTTTT...', '.TWWWWTTT.', '.TTTTTT.T.', '.TTTTTTTT.', '.tttttt...', '..uuuu....'),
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
