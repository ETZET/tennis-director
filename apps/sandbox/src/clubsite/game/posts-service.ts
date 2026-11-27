// 服务四个岗位（JOBS-B）：前台、餐车、匹克球、代客。岗位表 + 场景探针的算法 + 奖励换成场景参数的表 + 一班的几条小规矩。
// 纯（同 types.ts 顶上）：场景的 probe() 把自己数出来的原始数（这一波还剩几个人、几个人拿到了毛巾……）交给这里的 *Dims 换成 0..1；
// 演出层（clubwalk/game/jobs-service.ts）按 serviceTunes 把拿到的奖励换成场景参数（RegionJobs.tune）。
// 说明和取舍：docs/lab/2026-11-26-stier/jobs-service.md。照红土那一班的模板（jobs-grounds.md「一班的模板」）。
//
// 一班 = 这一波：高峰一到，场景来一波数得清的活（前台 = 排出大门的 N 个人；餐车 = 座位上 N 张饮料单；匹克球 = 松掉的网 + 一地球），
// 清空就提前收班；没清空到点（len）也收。钱只由 S1 按星算（★ 0.3 / ★★ 0.7 / ★★★ 1.0 倍 pay），一班里干不到 3 件作废。
// 这里不加保底、不计件。
//
// 时段（1 真实秒 = 1 游戏分钟）：早上 7:00 前台、8:30 匹克球、11:30 餐车；傍晚 17:00 前台、18:00 匹克球、18:30 餐车。
// 前台早上和红土（6:00–8:00）撞，傍晚前台和匹克球、红土撞：总监一次只能顶一个（准则 2）。
import type { Game } from './core';
import type { PostDef, Reward } from './posts';
import type { PostId } from './types';

const T = (id: string, name: string, icon: string): Reward => ({ id, kind: 'tool', name, icon });
const H = (h: number, m = 0) => h * 60 + m;

export const POSTS_SERVICE: Partial<Record<PostId, PostDef>> = {
  desk: {
    post: 'desk',
    rush: [
      [H(7), H(8, 30)],
      [H(17), H(18, 30)],
    ],
    cap: 2,
    len: 120,
    pay: 160,
    dims: [
      // 这一波的人里，你亲手签上的（等烦了自己在本子上签了走的不算）
      { id: 'served', icon: 'jb-desk', w: 2 },
      // 拿到毛巾走的
      { id: 'towel', icon: 'towel', w: 1 },
      // 去水站没碰上空桶的（坏事单独一项：1 = 没人碰上）
      { id: 'water', icon: 'drop', w: 1 },
      // 叫得出名字：老会员到柜台，认对了他是谁（熟练第 2 档起）
      { id: 'names', icon: 'heart', w: 1, fromTier: 2 },
    ],
    chores: ['desk.checkin', 'desk.towel', 'water.refill'],
    rewards: {
      'desk.checkin': [
        T('scanner', '扫码枪', 'scanner'),
        { id: 'name-memory', kind: 'perk', name: '叫得出名字', icon: 'heart' },
        { id: 'kiosk', kind: 'auto', name: '自助签到机', icon: 'kiosk' },
      ],
      'desk.towel': [
        T('towel-cart', '大毛巾车', 'towel'),
        T('cold-towel', '冰毛巾柜', 'towel'),
        { id: 'towel-rack', kind: 'auto', name: '自取毛巾架', icon: 'towel' },
      ],
    },
    trainAt: { chore: 'desk.checkin', tier: 3 },
    wage: 100,
  },
  valet: {
    post: 'valet',
    rush: [
      [H(7, 30), H(9)],
      [H(16, 30), H(18)],
    ],
    cap: 2,
    len: 120,
    pay: 150,
    dims: [
      { id: 'served', icon: 'key', w: 2 },
      { id: 'wait', icon: 'clock', w: 1 },
      { id: 'gentle', icon: 'car', w: 1 },
    ],
    chores: ['valet.key', 'valet.bag'],
    rewards: {
      'valet.key': [
        T('key-board', '大钥匙板', 'key'),
        { id: 'valet-memory', kind: 'perk', name: '记得谁的车', icon: 'key' },
        { id: 'valet-caller', kind: 'auto', name: '取车叫号机', icon: 'key' },
      ],
      'valet.bag': [
        T('bag-trolley', '快轮球包车', 'cart'),
        { id: 'bellhop', kind: 'perk', name: '门童自己送包', icon: 'cart' },
        { id: 'shuttle-cart', kind: 'vehicle', name: '接驳球车', icon: 'cart' },
      ],
    },
    trainAt: { chore: 'valet.key', tier: 3 },
    wage: 110,
  },
  pickle: {
    post: 'pickle',
    rush: [
      [H(8, 30), H(10)],
      [H(18), H(19, 30)],
    ],
    cap: 2,
    len: 120,
    pay: 130,
    dims: [
      // 1 号场的网绷紧了
      { id: 'net', icon: 'net', w: 2 },
      // 1 号场的散球收了
      { id: 'balls', icon: 'ball', w: 1 },
      // 看台的伞撑开了（熟练第 2 档起）
      { id: 'shade', icon: 'umbrella', w: 1, fromTier: 2 },
    ],
    chores: ['pickle.net', 'pickle.balls', 'pickle.umbrella', 'water.refill'],
    rewards: {
      'pickle.net': [
        T('net-crank', '快摇把', 'crank'),
        T('net-tensioner', '棘轮绞盘', 'crank'),
        { id: 'rack-board', kind: 'auto', name: '排队叫号牌', icon: 'net' },
      ],
      'pickle.balls': [
        T('ball-roller', '宽口捡球器', 'ball'),
        { id: 'ball-boy', kind: 'perk', name: '球童来帮忙', icon: 'ball' },
        { id: 'side-net', kind: 'auto', name: '挡球网', icon: 'net' },
      ],
    },
    trainAt: { chore: 'pickle.net', tier: 3 },
    wage: 90,
  },
  food: {
    post: 'food',
    rush: [
      [H(11, 30), H(13)],
      [H(18, 30), H(20)],
    ],
    cap: 2,
    len: 120,
    pay: 170,
    dims: [
      // 这一波的单里，送对了的（送错了、等不及不要了的不算）
      { id: 'served', icon: 'cup', w: 2 },
      // 送到时还热 / 还冰（只平均送对了的）
      { id: 'temp', icon: 'jb-hot', w: 1 },
      // 桌上的脏托盘、满了的垃圾桶（熟练第 2 档起）
      { id: 'tidy', icon: 'tray', w: 1, fromTier: 2 },
    ],
    chores: ['food.serve', 'food.tray', 'food.trash', 'food.stock'],
    rewards: {
      'food.serve': [
        T('heat-lamp', '保温灯', 'jb-hot'),
        T('ice-bucket', '冰桶', 'jb-cold'),
        { id: 'drink-fridge', kind: 'auto', name: '自取冷柜', icon: 'jb-cold' },
      ],
      'food.tray': [
        T('tray-cart', '托盘推车', 'tray'),
        T('wide-tray', '大托盘', 'tray'),
        { id: 'bird-net', kind: 'auto', name: '防鸟网', icon: 'bird' },
      ],
    },
    trainAt: { chore: 'food.serve', tier: 3 },
    wage: 110,
  },
};

/** 服务岗位（演出按这个顺序） */
export const SERVICE_POSTS = ['desk', 'food', 'pickle', 'valet'] as const;
export type ServicePost = (typeof SERVICE_POSTS)[number];
/** 现在开放的。代客关着：第 2 版来不及照模板重做"一波车"，高峰不触发、不能开班（场景照原来的日常演） */
export const OPEN_SERVICE_POSTS: readonly ServicePost[] = ['desk', 'food', 'pickle'];

/** 一波有多少（前台 = 人，餐车 = 单）。第 0 档认真做 ≈ 90 秒清完，熟练以后 ≤ 60 秒 */
export const WAVE: Record<ServicePost, number> = { desk: 10, food: 6, pickle: 1, valet: 6 };

/** 一班里每隔几游戏分钟采一次样 */
export const SAMPLE_MIN = 5;
/** 员工那一班按这个分数记账（干得粗：前台只签到不递毛巾不换水；餐车只送冷的；匹克球只摇网不捡球） */
export const STAFF_SCORE = 0.35;
/** 高峰开始多久员工那一班记账（总监在这之前走上岗位 = 接手） */
export const STAFF_AFTER = 40;

/**
 * 每项到多少算"干完了"。前台、餐车看"这一波清空了"（probe 的 _left = 0），这里的线只给匹克球用。
 */
export const READY: Record<ServicePost, Record<string, number>> = {
  desk: {},
  food: {},
  pickle: { net: 0.95, balls: 0.85, shade: 0.9 },
  valet: {},
};

export function isServicePost(p: PostId | null | undefined): p is ServicePost {
  return !!p && (SERVICE_POSTS as readonly string[]).includes(p);
}

/** minute 落在第几个高峰里（不在 = -1） */
export function rushIdx(def: PostDef, minute: number): number {
  return def.rush.findIndex(([a, b]) => minute >= a && minute < b);
}

/**
 * 这一班干完了没有：有 _left 的（一波）看清空没有；没有的看每一项到线没有（tier 没到的项不看）。
 * 一波里一件都没干成（全走光了）也算清空：收班，分数自然低。
 */
export function isWaveDone(
  post: ServicePost,
  dims: Record<string, number>,
  probe: Record<string, number>,
  tier: number,
) {
  if (Number.isFinite(probe._left)) return probe._left <= 0;
  const def = POSTS_SERVICE[post];
  if (!def) return false;
  return def.dims.every((d) => (d.fromTier ?? 0) > tier || (dims[d.id] ?? 0) >= (READY[post][d.id] ?? 0.85));
}

/** 这一班还剩几次采样 */
export function samplesLeft(elapsed: number, len: number): number {
  return Math.max(0, Math.floor((len - elapsed) / SAMPLE_MIN));
}

/** 提前干完：剩下的时段按干完的样子补样，算两倍（那段时间客人在享受你弄好的东西）；到点收班 = 0 */
export function fillOnFinish(elapsed: number, len: number, early: boolean): number {
  return early ? 2 * samplesLeft(elapsed, len) : 0;
}

/** 人物卡开着的时候这一班的钟停走：开始的时刻往后挪 minutes（纯命令，演出层每步调） */
export function holdShiftClock(g: Game, minutes: number): void {
  const r = g.st<{ run: { at: number } | null }>('s1')?.run;
  if (r && minutes > 0) r.at += minutes;
}

/**
 * 高峰过去了这个岗位一班也没人顶（总监没来、也没员工）：日志一行（准则 3：选择留下痕迹；准则 5：没人在岗是零，不倒扣、不掉声望）。
 */
export function missedRush(g: Game, post: ServicePost): void {
  g.log({ f: 's1', key: `miss.${post}`, text: MISS_TEXT[post] });
  g.emit({ f: 's1', type: 'rush-missed', data: { post } });
}

const MISS_TEXT: Record<ServicePost, string> = {
  desk: '前台的高峰没人守，排队的会员等烦了，自己在本子上签了名走了',
  food: '午饭时座位上要喝的没人送，客人自己去排队，有人等不及走了',
  pickle: '匹克球 1 号场的网松着没人摇，排队的人打不上，回去了',
  valet: '代客的高峰没人帮忙，车在门口堵了一阵',
};

// ── 场景探针：原始数 → 0..1（场景的 probe() 调；纯，有单测） ──────────────────────

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** a 以内满分，b 以外 0，中间线性 */
const falloff = (v: number, a: number, b: number) => clamp01(1 - (v - a) / (b - a));

/** 前台这一波：一共几个人、你亲手签上的、拿到毛巾走的、碰上空水桶的 */
export function deskDims(r: { wave: number; signed: number; towels: number; dry: number }): Record<string, number> {
  if (r.wave <= 0) return { served: 0, towel: 0, water: 1 };
  return {
    served: clamp01(r.signed / r.wave),
    towel: clamp01(r.towels / r.wave),
    water: clamp01(1 - r.dry / Math.max(3, r.wave * 0.5)),
  };
}

/** 餐车这一波：一共几张单、送对了几张、送对的那几杯的冷热（平均，没有 = NaN）、脏托盘、最满的垃圾桶 */
export function foodDims(r: { wave: number; right: number; temp: number; dirty: number; bins: number }) {
  return {
    served: r.wave > 0 ? clamp01(r.right / r.wave) : 0,
    temp: Number.isFinite(r.temp) ? clamp01(r.temp) : 0,
    tidy: 0.6 * falloff(r.dirty, 1, 6) + 0.4 * falloff(r.bins, 0.6, 1),
  };
}

/** 匹克球：1 号场的网有多紧（0..1，0.65 以下停用）、场上散球几个（这一波开头几个）、伞撑开多少 */
export function pickleDims(r: { tension: number; balls: number; balls0: number; shade: number }) {
  return {
    net: clamp01((r.tension - 0.3) / 0.7),
    balls: r.balls0 > 0 ? clamp01(1 - r.balls / r.balls0) : r.balls > 0 ? 0 : 1,
    shade: clamp01(r.shade),
  };
}

/** 端着的一杯：拿起来以后过了几秒，还剩几分热 / 冰（保温灯 / 冰桶慢一半） */
export function tempLeft(sec: number, slow: boolean): number {
  return falloff(sec, slow ? 16 : 8, slow ? 50 : 30);
}

// ── 奖励 → 场景参数（演出层在区域接上、拿到奖励时整张重发一遍：幂等） ──────────────

/** 按拿到的奖励算这个岗位全部的场景参数（没拿到的给默认值）。奖励只抬高上限、缩短时间，不让分数变低 */
export function serviceTunes(post: ServicePost, has: (id: string) => boolean): [string, number][] {
  switch (post) {
    case 'desk':
      return [
        ['desk.serveDur', has('scanner') ? 0.45 : 1],
        ['desk.names', has('name-memory') ? 1 : 0],
        ['desk.kiosk', has('kiosk') ? 1 : 0],
        ['desk.armful', has('towel-cart') ? 5 : 3],
        ['desk.coldTowel', has('cold-towel') ? 1 : 0],
        ['desk.rack', has('towel-rack') ? 1 : 0],
      ];
    case 'food':
      return [
        ['food.heatLamp', has('heat-lamp') ? 1 : 0],
        ['food.iceBucket', has('ice-bucket') ? 1 : 0],
        ['food.fridge', has('drink-fridge') ? 1 : 0],
        ['food.trayMax', has('wide-tray') ? 8 : has('tray-cart') ? 6 : 4],
        ['food.birdNet', has('bird-net') ? 1 : 0],
      ];
    case 'pickle':
      return [
        ['pickle.crankSpeed', has('net-tensioner') ? 3 : has('net-crank') ? 1.8 : 1],
        ['pickle.rackBoard', has('rack-board') ? 1 : 0],
        ['pickle.pickerWidth', has('ball-roller') ? 1.6 : 1],
        ['pickle.ballBoy', has('ball-boy') ? 1 : 0],
        ['pickle.sideNet', has('side-net') ? 1 : 0],
      ];
    case 'valet':
      return [];
  }
}

// ── 结果卡上客人的一句话（讲发生了什么，不讲差多少分）。按最差的那一项挑；都好 = 夸 ──────────────

export const GUEST_SAY: Record<ServicePost, Record<string, string>> = {
  desk: {
    served: '排了半天，最后自己签的',
    towel: '毛巾呢？我湿着去打的',
    water: '水桶空的，渴了一场',
    names: '我来了三年了……',
    ok: '还行，进去了',
    great: '一进门就办好了，舒服',
  },
  food: {
    served: '我要的那杯一直没来',
    temp: '端来都温了',
    tidy: '桌上全是别人的盘子',
    ok: '喝上了',
    great: '刚好是我想要的那口',
  },
  pickle: {
    net: '网软塌塌的，球都不过',
    balls: '场上一地球，差点崴脚',
    shade: '看台晒得坐不住',
    ok: '能打了',
    great: '网绷得真好，打得痛快',
  },
  valet: {
    served: '车钥匙半天没人接',
    wait: '在门口站了好久',
    gentle: '我的包被撞了一下',
    ok: '还行',
    great: '一下车就有人接',
  },
};

/** 按这一班的结果挑一句：★★★ = 夸；最差的那一项 < 0.7 = 说它；不然 = 还行 */
export function guestLine(post: ServicePost, stars: number, dims: Record<string, number>): string {
  const say = GUEST_SAY[post];
  if (stars >= 3) return say.great;
  const worst = Object.entries(dims)
    .filter(([k]) => k in say)
    .sort((a, b) => a[1] - b[1])[0];
  return worst && worst[1] < 0.7 ? say[worst[0]] : say.ok;
}
