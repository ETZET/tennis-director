// 球员门诊（CLINIC）：整个游戏只剩这一个玩法（docs/design/clinic.md）。纯状态机（分图 clubvista 里挂，FeatureId 'clinic'）。
// 照《大脚怪》医生的一天：叫号 → 病人来（他在候诊椅上坐着，头上 "!"）→ 对话 / 看 / 带去房间查 / 问老教练的平板 → 去器材库拿东西 / 穿线机改 /
// 理疗床 / 后院改技术动作 / 手术台 → 他当面一句 + 一张支票（存了才变成钱）→ 第二天道谢（经验上小黑板）或者回来更糟（复诊揭晓，赔钱）。
// 保守治疗的过几天同一个毛病回来，治好的过些天带新毛病来，都记得总监。收盘以后从正门出去 = 回家睡觉 → 第二天早上。
// 急的：被一记大力发球砸成纸片人，卷成一卷扛进来，头上一条在掉的条（打气筒打回来 + 理疗床拍平）。熟了老教练送东西；下班前他问"要我接手吗？"。
// 病例是假医学（用户 2026-12-01 定的十个，docs/lab/2026-12-01-clinic-demo/cases.md），设施跟病例的关系（同一份文件最后一节）：
//   复杂的病第 2 天就来、开局只能保守治 · 手术要先拍片（没片子外科医生不开刀：treat 返回 { need: 'film' }）· 一天最多一台手术、术后在二楼恢复床躺一晚 ·
//   后院一次只上一个人的课（上完他还在后院练 LESSON_HOLD 分钟）、改动作这类根治要来 2–3 次（疗程）· 建了什么房，来什么人。
//
// 文件：clinic-cases.ts（病例表的结构 + 十个病例）· clinic-rules.ts（谜的规矩，对任何病例表都成立的检查）·
//       clinic-day.ts（一天：几位、谁、几点来、睡觉）· clinic-return.ts（回来的人）· clinic-build.ts（楼：房间槽、二楼、开张）。
// 说明：docs/lab/2026-12-01-clinic-demo/sim.md（命令、事件、打法对照）；旧的玩法说明 docs/lab/2026-11-26-stier/clinic-play.md。
//
// 好感在演员表里（不在游戏状态里）：这里只把"该变多少"放进事件的 data.favor，演出层收到事件调 cast.nudge。
//
// 事件（f 'clinic'）：
//   arrive { n, who, case, repeat, queued, call, why, back? }（轮到他了；why = 'first' | 'relapse' | 'new' | 'comeback'）
//   · queue { n, who, case, call, why }（坐在候诊椅上排着）· return { who, case, why: 'relapse' | 'new', back, favor }（回来的人进门；
//     back = { case, cure, day } 上回在这儿看的，演出层写他那句话）· probe { who, probe } · enter { who, step, settled }
//   · give { who, case, give, right, cheque, kind } · home { who } · left { who, queued? } · better { who, case }
//   · comeback { who, case, harm, worse?, giveUp? }（上回给错了，回来复诊；worse = 他现在更怪的样子，looks.ts 画）· lesson { case, who } · tier { tier }
//   · urgent { n, who, kind } · aid { who, item, done } · urgent-done { who, cheque } · urgent-lost { who }
//   · offer { n }（老教练问要不要接手）· handover { n, cheque } · deposit { n, amount } · told
//   · build { slot, kind, price, opens }（下单，那间房换施工摆件）· built { slot, kind }（第二天早上开张；二楼 = { slot: 'floor2', kind: 'floor2' }）
//   · sleep { from, minute } · wake { day, minute }（回家睡觉、第二天醒来）
//   · need { who, need: 'film' | 'bed' | 'yard', until? }（治不了：没片子外科医生不开刀"片子呢？"/ 今天已经做过一台、恢复床有人 / 后院有人在上课）
//   · recover { who }（手术做完，上二楼恢复床躺一晚）· discharge { who }（第二天早上出院）
//   · give 多了 session?: { done, of }（疗程上到第几次）、botched?（那一幕没做成：钱照付，过两天又来）
//   第 3 轮（judge-r1 修改单 SIM-2）：
//   · give 多了 react: 'ease' | 'same' | 'odd'（他身上那条线索当场怎么变：给对 = 消退一点 / 没关系的东西 = 不动 /
//     给了病例"给错了"那一栏的那样 = 露一角那个更怪的样子，odd = 那个样子的键，looks.ts 的 worse 键）。对错本身不进任何给玩家看的字
//   · wait-room { who, case, room, give? }（缺房间：他留一句"等你们有机器了我再来"走掉；一天最多一位；在 give / home 之后发）
//   · return / arrive / queue 的 why 多了 'room'（等的那间房开张了，他真的回来；return 带 room）
//   · arrive 多了 refund（复诊：上回那张退掉的支票的数，复诊纸用）
//   第 4 轮（judge-r2 修改单 SIM-3，sim.md"第 4 轮"）：
//   · return / arrive / queue 去掉了 lasted（不再说"撑了几天"）；又犯的（why 'relapse'）多了 worn（他身上那样用坏的东西，CureDef.worn）
//     和 fed（同一个毛病第几次又犯：1 照常，2 不耐烦——"老这样也不是办法"，这回给保守的支票付一半）；根治没做成回来的没有 fed
//   · gone { who, case }（同一个毛病第三次又犯：他去别家了，以后不再来；天亮排人时发）
//   · give 多了 fed（这一位的 fed）和 half（这张支票只付了一半）
//   · enter 多了 vague（同一对陷阱平板已经指过一次路：这回不指房间，只说"该你拿主意了"；step = null、settled = false）
//   · wait-room 的 room 可以是 'kitchen' / 'quiet'（第 1–2 天安排的"缺房间留话"的病人：Visit.wish）
// 命令（演出层调）：probe、enter（平板）、advise（平板现在会说什么，不改状态）、treat、sendHome、aid、takeOffer / declineOffer、deposit、tell、
//   buildRoom(g, slot, kind)、buildFloor2(g)、sleep(g)
// 查询：visit、waiting、urgent、cheques、lessons、available(g)（圆环里出哪几格查法 / 治法）、rooms(g)（楼的样子）、dayPlan(g)、dayOver(g)、returns(g)
import { CAST } from '../cast';
import { available, type BuildState, initBuild, openBuilt, openRooms, ROOM_DEFS, START_CASH } from './clinic-build';
import {
  type AidStep,
  CASE_BY_ID,
  CASES,
  type CaseCore,
  type CaseDef,
  CURE_BY_ID,
  CURES,
  type CureId,
  type CureKind,
  HOW_NEEDS,
  isRight,
  PROBE_ROOM,
  type ProbeId,
  type RacketFacts,
  type RoomKind,
  racketFor,
  rightCures,
  TEST_IDS,
  URGENT,
  type UrgentKind,
  visitFee,
  WALK_FREE,
} from './clinic-cases';
import {
  type Arrival,
  addWord,
  busyIds,
  ensurePlan,
  GIVE_UP,
  LAST_IN,
  nowAbs,
  OPEN,
  type Plan,
  patientPool,
  type Word,
} from './clinic-day';
import {
  type Back,
  canWaitRoom,
  FED_UP,
  planBotch,
  planComeback,
  planCourse,
  planReturn,
  planRoomWait,
  type ReturnState,
  remember,
  type Why,
  wakeRoomWaits,
} from './clinic-return';
import { type Avail, baseAvail, candidatesIn, plannable, roomWanted } from './clinic-rules';
import type { FeatureDef, Game } from './core';

export * from './clinic-build';
export * from './clinic-cases';
export * from './clinic-day';
export * from './clinic-return';
export * from './clinic-rules';

/** 一位病人（这一次来） */
export interface Visit {
  /** 第几位（从 1 数；叫号牌上的号 = CALL0 + n） */
  n: number;
  who: string;
  case: string;
  /** 这一次查得到的拍子（磅数有 ±1 的出入；占位表的演出用） */
  facts: RacketFacts;
  /** 查过的（对话、看、几个房间） */
  seen: ProbeId[];
  /** 输进平板的 */
  entered: ProbeId[];
  /** 复诊（上回给错了，回来更糟） */
  repeat: boolean;
  /** 复诊：上回查过的 */
  prevSeen?: ProbeId[];
  /** 来的时刻（绝对分钟） */
  at: number;
  /** 为什么来 */
  why: Why;
  /** 上回在这儿看的（回来的人才有：他记得你） */
  back?: Back;
  /** 复杂的（要去房间） */
  complex: boolean;
  /** why 'room'：他等的那间房 */
  room?: RoomKind;
  /** 复诊：上回那张退掉的支票的数（复诊纸那一行） */
  refund?: number;
  /** 又犯：同一个毛病第几次又犯（1 照常；2 不耐烦，这回给保守的支票付一半） */
  fed?: number;
  /** 又犯：他身上那样用坏的东西（全身像上画；CureDef.worn） */
  worn?: string;
  /** 缺房间留话的病人：给他货架上的弱保守 / 让他走，他留话等这间房（小厨房 / 安静室） */
  wish?: RoomKind;
  /** 谁介绍他来的（口碑：前两天在这儿断了根的人；他进门可以说一句"X 说你们这儿能断根"） */
  via?: string;
}

/** 回来的人身上带的（又犯的次数、用坏的东西、等的房）：Arrival → Waiting → Visit 一路带着 */
type Carry = Pick<Visit, 'fed' | 'worn' | 'wish' | 'via'>;
const carry = (x: Carry): Carry => ({
  ...(x.fed ? { fed: x.fed } : {}),
  ...(x.worn ? { worn: x.worn } : {}),
  ...(x.wish ? { wish: x.wish } : {}),
  ...(x.via ? { via: x.via } : {}),
});

/** 坐在候诊椅上排着的（还没轮到） */
export interface Waiting {
  n: number;
  who: string;
  case: string;
  at: number;
  until: number;
  why?: Why;
  back?: Back;
  repeat?: boolean;
  prevSeen?: ProbeId[];
  room?: RoomKind;
  refund?: number;
  fed?: number;
  worn?: string;
  wish?: RoomKind;
  via?: string;
}

export interface Outcome {
  who: string;
  case: string;
  give: CureId;
  right: boolean;
  /** 支票上的数（错了要退） */
  cheque: number;
  /** 见分晓的时刻（绝对分钟） */
  due: number;
  repeat: boolean;
  seen: ProbeId[];
}

export interface Urgent {
  n: number;
  who: string;
  kind: UrgentKind;
  since: number;
  until: number;
  /** 做到的几步（打气筒、理疗床……） */
  got: AidStep[];
}

/** 疗程（后院改动作）上到第几次 */
export interface Course {
  case: string;
  done: number;
  of: number;
}

export interface Cheque {
  n: number;
  who: string;
  amount: number;
  day: number;
}

export interface ClinicState extends ReturnState {
  visit: Visit | null;
  waiting: Waiting[];
  /** 新人最早什么时候能进门（绝对分钟；0 = 照今天的安排）。调试 / 场景脚本设得很大 = 不再来新人（回来的人照来） */
  next: number;
  /** 见分晓的：给对的第二天道谢；复诊时又给错的两天后来说再也不来（第一次给错的复诊在 returns 里） */
  outcomes: Outcome[];
  /** 攒着的支票（存了才变成钱） */
  cheques: Cheque[];
  urgent: Urgent | null;
  /** 今天的急病人什么时候来（绝对分钟；0 = 今天没有） */
  urgentAt: number;
  right: number;
  wrong: number;
  hurt: number;
  /** 小黑板上的经验（病例 id，按学到的先后） */
  lessons: string[];
  /** 熟练档（开对 3 个 → 1：老教练送秒表；7 个 → 2：送工牌、诊费 ×1.5） */
  tier: number;
  /** 规则只说一次（第一次进门诊，老教练当面一句） */
  told: boolean;
  /** 今天问过"要我接手吗"了 */
  offered: number;
  /** 正在问 */
  offer: boolean;
  seq: number;
  recent: string[];
  history: { day: number; who: string; case: string; give: CureId | 'hand'; right: boolean | null }[];
  /** 今天的安排（clinic-day.ts） */
  plan: Plan | null;
  /** 楼（clinic-build.ts） */
  build: BuildState;
  /** 门诊开张那天（第 1 天只来简单的） */
  firstDay: number;
  /** 疗程：谁上到第几次了 */
  courses: Record<string, Course>;
  /** 做过手术的那天（一天最多一台）；0 = 没做过 */
  surgeryDay: number;
  /** 在二楼恢复床上躺着的（做手术那天晚上） */
  recovering: { who: string; day: number } | null;
  /** 后院什么时候空出来（绝对分钟；上完课他还在后院练一会儿） */
  yardUntil: number;
  /** 计数（打法对照、测试看）：进门的（按为什么来分）、走掉的 */
  stats: Record<Why, number> & { left: number };
  /** 平板给哪几对陷阱指过路（主诉 → 指路那一位的号）：同一对第二次遇到不再指房间（第 4 轮） */
  hinted: Record<string, number>;
  /** 已经安排过"等这间房"的病人的房（小厨房、安静室各一位：clinic-day.ts 的 WISH_ROOMS） */
  wished: RoomKind[];
  /** 口碑（clinic-day.ts 的 wordOf）：最近几天谁断了根、谁去了别家 */
  word: Word[];
}

// ── 数 ────────────────────────────────────────────────────────────────────────
/** 叫号牌上的号从这里接着往上数（叫号牌原来停在 37） */
export const CALL0 = 37;
/** 候诊椅最多坐几位、坐多久就走 */
export const QUEUE_MAX = 5;
export const QUEUE_PATIENCE = 60;
/** 好感（演出层按事件的 favor 调 cast.nudge） */
export const FAVOR = {
  give: 0.3,
  better: 1.0,
  comeback: -2.0,
  harm: -3.0,
  left: -0.3,
  home: -0.2,
  aid: 1.5,
  /** 同一个毛病又犯了（上回好了几天） */
  relapse: -0.5,
  /** 第二次又犯（不耐烦了："老这样也不是办法"） */
  fedUp: -1.0,
  /** 治好了，有新毛病还来找你 */
  back: 0.5,
};
/** 给错了：他回来更糟（支票退掉）+ 这几天的场退了；把人弄伤了再赔一笔（第 3 轮跟着诊费放大） */
export const CANCEL_FEE = 50;
export const INJURY_FEE = 300;
/** 急的：救下来的支票、没赶上（被人扶走了）声望 −1 */
export const AID_CHEQUE = 150;
/** 老教练接手：剩下的每一位按诊费的一半给你（他自己看，不会错） */
export const HAND_SHARE = 0.5;
/** 下班前问"要我接手吗？"的时刻 */
export const OFFER_AT = 17 * 60 + 30;
/** 熟练：开对几个升一档 */
export const TIER_AT = [3, 7];
/** 上完一次课他还在后院练多久（游戏分钟）：这段时间后院不能再上别人的课 */
export const LESSON_HOLD = 90;
/**
 * 查一样 / 给一样大概花总监多少游戏分钟（1 真实秒 = 1 游戏分钟；演出里量的，对照测试和文档用）：对话 2、看 3；带他去房间查
 * （走过去 + 做那一幕）40，X 光 45；平板 5；去器材库拿（窗口 → 手册 → 货架 → 回来）25；穿线机 20；理疗床 10；说一句 2；
 * 后院改技术动作（出后门 + 那一幕）45；手术（上二楼 + 外科医生确认 + 那一幕）60
 */
export const MIN = {
  talk: 2,
  look: 3,
  /** 全身像里点一处推近 */
  zoom: 2,
  /** 小厨房现做一样（走过去 + 做）、带他进安静室 */
  kitchen: 20,
  quiet: 8,
  test: 40,
  xray: 45,
  tablet: 5,
  fetch: 25,
  stringer: 20,
  bed: 10,
  say: 2,
  yard: 45,
  surgery: 60,
};

const nameOf = (id: string) => CAST.get(id)?.nameZh ?? id;
/** 支票上的数 = 诊费（简单 50 / 复杂 80：c 不给 = 简单；熟练第 2 档诊费 ×1.5）+ 东西 / 手艺的钱 */
export const chequeOf = (give: CureId, tier: number, c?: { complex: boolean }) =>
  Math.round(visitFee(c ?? { complex: false }) * (tier >= 2 ? 1.5 : 1)) + (CURE_BY_ID[give]?.fee ?? 0);
/** 给了以后他身上那条线索当场怎么变（演出层演身体反应、挑当面那句话的池子；对错不进字） */
export type React = 'ease' | 'same' | 'odd';
/** 给错了会不会伤人：病例表写了，或者这一样本身就危险（手术） */
export const harms = (c: CaseCore, give: CureId) => !!c.harm?.includes(give) || !!CURE_BY_ID[give]?.risky;

/** 日志里的主诉、给法（不进界面） */
export const SYM_TEXT: Readonly<Record<string, string>> = {
  smoke: '头顶冒烟',
  out: '老听见"出界"',
  stuck: '拍子放不下来',
  circle: '胳膊停不下来地画圈',
  drain: '打两局就瘫',
};
export const GIVE_TEXT: Readonly<Record<CureId, string>> = Object.fromEntries(CURES.map((c) => [c.id, c.name]));
const symText = (c: CaseCore) => SYM_TEXT[c.complaint] ?? c.complaint;
const giveText = (g: CureId) => GIVE_TEXT[g] ?? g;

function initState(): ClinicState {
  return {
    visit: null,
    waiting: [],
    next: 0,
    outcomes: [],
    cheques: [],
    urgent: null,
    urgentAt: 1440 + 13 * 60 + 30,
    right: 0,
    wrong: 0,
    hurt: 0,
    lessons: [],
    tier: 0,
    told: false,
    offered: 0,
    offer: false,
    seq: 0,
    recent: [],
    history: [],
    plan: null,
    build: initBuild(),
    firstDay: 1,
    courses: {},
    surgeryDay: 0,
    recovering: null,
    yardUntil: 0,
    returns: [],
    met: {},
    gone: [],
    roomWait: [],
    roomWaitDay: 0,
    fed: {},
    stats: { first: 0, relapse: 0, new: 0, comeback: 0, course: 0, room: 0, left: 0 },
    hinted: {},
    wished: [],
    word: [],
  };
}

const st = (g: Game): ClinicState => g.st<ClinicState>('clinic');

export function caseOf(v: { case: string }): CaseDef {
  return CASE_BY_ID[v.case] ?? CASES[0];
}

/** 查到的一条（演出层按 fact 键画那一幕、挑字；查拍子另给这一次的拍子） */
export interface Clue {
  probe: ProbeId;
  fact: string;
  facts?: RacketFacts;
}
export function clueOf(v: Visit, p: ProbeId): Clue {
  const fact = caseOf(v).facts[p];
  return p === 'check' ? { probe: p, fact, facts: v.facts } : { probe: p, fact };
}

/** 现在能来的病例 + 他自己（他的病不在"能来的"里也算上） */
const poolFor = (c: CaseCore, av: Avail): CaseCore[] => {
  const pool = plannable(CASES, av);
  return pool.includes(c as CaseDef) ? pool : [...pool, c];
};
/** 按某几样查到的，同一个主诉里还剩哪几种可能（av = 现在能用的；不给 = 什么都没建） */
export function candidatesBy(c: CaseCore, known: readonly ProbeId[], av: Avail = baseAvail()): CaseCore[] {
  return candidatesIn(poolFor(c, av), c, known);
}
export function candidates(v: Visit, av: Avail = baseAvail()): CaseCore[] {
  return candidatesBy(caseOf(v), v.seen, av);
}

/**
 * 老教练的平板（"虚拟医生"）：按输进去的东西，**只说下一步，永远不说是什么问题、给什么**（用户 2026-11-29 定：
 * 说出答案就违反"别把答案写出来"）。剩一种可能了 = settled：平板只说"该你拿主意了"，给什么玩家自己定。不改状态。
 *   step = 'talk'（先问问他）/ 'look'（看看他）/ 'zoom'（推近看看）/ 一个房间（只在能用的里挑：影像室没建不会说去照 X 光）/ null（settled：查够了）
 * 第 3 轮（judge-r1"平板马上说该你拿主意了"）：只要还剩不止一种可能、而且有一样能用的查法分得开，就说那一样——
 * 只挑**分得开**的（看全身分不开就不叫你看、推近也分不开就直接说去哪间房：冒烟、粘手那两对说"去后院"），
 * 一样分得开的按 看 → 推近 → 开局就有的房 → 建了的房 的先后（不用走的先，开局的房先）。只说去哪，不说为什么、不说答案。
 */
export interface Advice {
  step: ProbeId | null;
  /** 输进去的东西已经够分出是哪一种了（平板只说"该你拿主意了"） */
  settled: boolean;
  /** 有查过、还没输进去的 */
  fresh: ProbeId[];
  /**
   * 第 4 轮：还分不开，可这一对陷阱平板已经指过一次路了——这回不指，step = null、settled = false（平板只说"该你拿主意了"
   * 或者更含糊的话；上回去的是哪儿，玩家自己记着）
   */
  vague?: boolean;
}
/**
 * 第 4 轮（judge-r2"平板指路只在该说的时候说"）：
 *   - 先对话、再看：对话、看全身都输进去了，平板才会说推近 / 去哪间房（没看就先说"看看他"，看是不用走的）；
 *   - 同一对陷阱（按主诉）平板只指一次路：hinted[主诉] = 那一位的号。别的一位又碰上这一对 → vague（不指）；同一位再输一次照旧指
 */
export type Hinted = Readonly<Record<string, number>>;
/** 平板挑下一步的先后：看 → 推近 → 开局就有的房 → 要建的房 */
const ADVISE_ORDER: readonly ProbeId[] = [
  ...WALK_FREE.filter((p) => p !== 'talk'),
  ...TEST_IDS.filter((t) => PROBE_ROOM[t] === null),
  ...TEST_IDS.filter((t) => PROBE_ROOM[t] !== null),
];
export function advise(v: Visit, av: Avail = baseAvail(), hinted: Hinted = {}): Advice {
  const c = caseOf(v);
  const fresh = v.seen.filter((p) => !v.entered.includes(p));
  const out = (step: ProbeId | null, settled: boolean): Advice => ({ step, settled, fresh });
  if (!v.entered.includes('talk')) return out('talk', false);
  const left = candidatesBy(c, v.entered, av);
  if (left.length <= 1) return out(null, true);
  // 第 4 轮：没看过先看（看全身不用走；看过了平板才说推近 / 去哪间房）
  if (!v.entered.includes('look') && av.probes.includes('look')) return out('look', false);
  // 第 4 轮：同一对陷阱指过一次路了（别的一位），这回不指
  const by = hinted[c.complaint];
  if (by !== undefined && by !== v.n) return { ...out(null, false), vague: true };
  // 分得最开的那一样（一样开的按 ADVISE_ORDER 的先后）
  let best: ProbeId | null = null;
  let bestN = 1;
  for (const p of ADVISE_ORDER) {
    if (v.entered.includes(p) || !av.probes.includes(p)) continue;
    const n = new Set(left.map((x) => x.facts[p])).size;
    if (n > bestN) {
      best = p;
      bestN = n;
    }
  }
  if (best) return out(best, false);
  // 能用的都查过了还分不开（能来的病例不会这样）：也只说该你拿主意了
  return out(null, true);
}

// ── 来人 ────────────────────────────────────────────────────────────────────────

function pick<T>(g: Game, stream: string, xs: readonly T[]): T {
  return xs[Math.floor(g.rng(stream)() * xs.length) % xs.length];
}

function pickPatient(g: Game, s: ClinicState): string | null {
  const busy = busyIds(s);
  const pool = patientPool().filter((id) => !s.recent.includes(id) && !busy.has(id));
  const from = pool.length ? pool : patientPool().filter((id) => !busy.has(id));
  return from.length ? pick(g, 'clinic.who', from) : null;
}

function seat(g: Game, s: ClinicState, w: Waiting, queued = false) {
  const c = caseOf(w);
  const back = w.back;
  s.visit = {
    n: w.n,
    who: w.who,
    case: c.id,
    facts: racketFor(c, g.rng('clinic.facts')),
    seen: [],
    entered: [],
    repeat: !!w.repeat,
    prevSeen: w.prevSeen,
    at: nowAbs(g),
    why: w.why ?? 'first',
    back,
    complex: c.complex,
    ...(w.room ? { room: w.room } : {}),
    ...(w.refund !== undefined ? { refund: w.refund } : {}),
    ...carry(w),
  };
  s.recent = [w.who, ...s.recent.filter((x) => x !== w.who)].slice(0, 8);
  g.emit({
    f: 'clinic',
    type: 'arrive',
    data: {
      n: w.n,
      who: w.who,
      case: c.id,
      repeat: !!w.repeat,
      queued,
      call: CALL0 + w.n,
      why: w.why ?? 'first',
      back,
      room: w.room,
      refund: w.refund,
      fed: w.fed,
      worn: w.worn,
      via: w.via,
    },
  });
}

/** 进门：没人在看 → 直接轮到他；有人在看 → 坐在候诊椅上排着 */
function enqueue(g: Game, s: ClinicState, w: Omit<Waiting, 'n' | 'at' | 'until'>) {
  s.seq += 1;
  const now = nowAbs(g);
  const full: Waiting = { ...w, n: s.seq, at: now, until: now + QUEUE_PATIENCE };
  const why = full.why ?? 'first';
  s.stats[why] = (s.stats[why] ?? 0) + 1;
  if (s.visit) {
    s.waiting.push(full);
    g.emit({
      f: 'clinic',
      type: 'queue',
      data: {
        n: full.n,
        who: full.who,
        case: full.case,
        call: CALL0 + full.n,
        why,
        room: full.room,
        fed: full.fed,
        worn: full.worn,
      },
    });
    return;
  }
  seat(g, s, full);
}

/** 来一位（测试、调试直接调；平时按今天的安排到点进门）。返回他，进不来 = null */
export function spawnVisit(g: Game, o: { who?: string; case?: string } = {}): string | null {
  const s = st(g);
  if (s.visit && s.waiting.length >= QUEUE_MAX) return null;
  const who = o.who ?? pickPatient(g, s);
  if (!who) return null;
  const c = o.case ? CASE_BY_ID[o.case] : pick(g, 'clinic.case', plannable(CASES, available(g)));
  if (!c) return null;
  enqueue(g, s, { who, case: c.id, why: 'first' });
  return who;
}

/** 上回给错了的人回来复诊：支票退、场退了、伤了赔一笔、声望 −1（老规矩）。返回要不要让他进门（复诊又错了 = 不再来） */
function comeBack(
  g: Game,
  s: ClinicState,
  o: { who: string; case: string; give: CureId; cheque: number; repeat: boolean },
) {
  const c = caseOf(o);
  s.wrong += 1;
  const harm = harms(c, o.give);
  learn(g, s, c, o.who);
  if (o.cheque) g.earn('clinic', 'refund', `${nameOf(o.who)}回来更厉害了，退支票`, -o.cheque);
  g.earn('clinic', 'cancel', `${nameOf(o.who)}打不了，这几天的场退了`, -CANCEL_FEE);
  if (harm) {
    s.hurt += 1;
    g.earn('clinic', 'injury', `${nameOf(o.who)}伤得更重了，医药费我们出`, -INJURY_FEE);
  }
  g.repDelta(-1);
  const favor = harm ? FAVOR.harm : FAVOR.comeback;
  if (o.repeat) {
    if (!s.gone.includes(o.who)) s.gone.push(o.who);
    g.log({
      f: 'clinic',
      key: 'giveup',
      text: `${nameOf(o.who)}又不行了，说再也不来门诊（是${c.cause}）`,
      who: o.who,
      favor,
    });
    g.emit({
      f: 'clinic',
      type: 'comeback',
      data: { who: o.who, case: o.case, harm, worse: c.worse?.[o.give], favor, giveUp: true },
    });
    return false;
  }
  g.log({
    f: 'clinic',
    key: 'comeback',
    text: `${nameOf(o.who)}回来了：${symText(c)}更厉害了（上回给的"${giveText(o.give)}"，其实是${c.cause}）`,
    who: o.who,
    favor,
  });
  g.emit({ f: 'clinic', type: 'comeback', data: { who: o.who, case: o.case, harm, worse: c.worse?.[o.give], favor } });
  return true;
}

/** 今天安排里的一位到点进门 */
function admit(g: Game, s: ClinicState, a: Arrival) {
  a.done = true;
  if (a.why === 'comeback' && a.back) {
    const refund = a.out?.cheque ?? 0;
    comeBack(g, s, { who: a.who, case: a.case, give: a.back.cure, cheque: refund, repeat: false });
    enqueue(g, s, {
      who: a.who,
      case: a.case,
      why: 'comeback',
      back: a.back,
      repeat: true,
      prevSeen: a.out?.seen,
      refund,
    });
    return;
  }
  if (a.why === 'relapse' || a.why === 'new' || a.why === 'course' || a.why === 'room') {
    const fedUp = (a.fed ?? 0) >= FED_UP;
    const favor = a.why === 'relapse' ? (fedUp ? FAVOR.fedUp : FAVOR.relapse) : a.why === 'new' ? FAVOR.back : 0;
    const c = caseOf(a);
    // 又犯：记下这是第几次（断根 / 换了病 / 给错了 treat 里清掉）
    if (a.fed) s.fed[a.who] = { case: a.case, n: a.fed };
    const key = { relapse: fedUp ? 'fed-up' : 'relapse', course: 'course', new: 'back', room: 'room-back' }[a.why];
    const text = {
      relapse: fedUp
        ? `${nameOf(a.who)}又来了：${symText(c)}又犯了，说老这样也不是办法`
        : `${nameOf(a.who)}又来了：${symText(c)}又犯了（上回给的"${giveText(a.back?.cure ?? '')}"没管住）`,
      course: `${nameOf(a.who)}来上下一次课（${symText(c)}）`,
      new: `${nameOf(a.who)}又来了，这回是${symText(c)}（上回来过，记得你）`,
      room: `${nameOf(a.who)}听说${ROOM_DEFS[a.room ?? 'xray'].name}开张了，真的回来了（${symText(c)}）`,
    }[a.why];
    g.log({ f: 'clinic', key, text, who: a.who, favor });
    g.emit({
      f: 'clinic',
      type: 'return',
      data: {
        who: a.who,
        case: a.case,
        why: a.why,
        back: a.back,
        room: a.room,
        favor,
        ...(a.fed ? { fed: a.fed } : {}),
        ...(a.worn ? { worn: a.worn } : {}),
      },
    });
  }
  enqueue(g, s, { who: a.who, case: a.case, why: a.why, back: a.back, room: a.room, ...carry(a) });
}

/** 看完一位：候诊椅上排着的下一位接上来 */
function next(g: Game, s: ClinicState) {
  s.visit = null;
  const w = s.waiting.shift();
  if (w) seat(g, s, w, true);
}

// ── 命令 ────────────────────────────────────────────────────────────────────────

export function visit(g: Game): Visit | null {
  return st(g).visit;
}
export function waiting(g: Game): readonly Waiting[] {
  return st(g).waiting;
}
export function urgent(g: Game): Urgent | null {
  return st(g).urgent;
}
export function cheques(g: Game): readonly Cheque[] {
  return st(g).cheques;
}

/** 查一样（对话、看、一个房间）→ 线索。同一样查第二次不重复记；要的房间没建 = null */
export function probe(g: Game, p: ProbeId): Clue | null {
  const v = st(g).visit;
  if (!v || !available(g).probes.includes(p)) return null;
  if (!v.seen.includes(p)) {
    v.seen.push(p);
    g.emit({ f: 'clinic', type: 'probe', data: { who: v.who, probe: p } });
  }
  return clueOf(v, p);
}

/** 把查到的输进平板（items 不给 = 查过的全输）→ 平板说的 */
export function enter(g: Game, items?: readonly ProbeId[]): Advice | null {
  const v = st(g).visit;
  if (!v) return null;
  for (const p of items ?? v.seen) if (v.seen.includes(p) && !v.entered.includes(p)) v.entered.push(p);
  const s = st(g);
  s.hinted ??= {};
  const a = advise(v, available(g), s.hinted);
  // 指了推近 / 去哪间房：这一对记下（以后别的一位碰上这一对，平板不再指）
  if (a.step && !WALK_FREE.includes(a.step)) s.hinted[caseOf(v).complaint] ??= v.n;
  g.emit({
    f: 'clinic',
    type: 'enter',
    data: { who: v.who, step: a.step, settled: a.settled, ...(a.vague ? { vague: true } : {}) },
  });
  return a;
}

export interface Treat {
  who: string;
  case: string;
  give: CureId;
  right: boolean;
  cheque: number;
  repeat: boolean;
  kind: CureKind;
  /** 疗程：这是第几次（of 次里）；不是疗程 = 没有 */
  session?: { done: number; of: number };
  /** 那一幕没做成（手术 / 改动作）：钱照付，过两天同一个毛病回来 */
  botched?: boolean;
  /** 他身上那条线索当场怎么变：给对 = ease（消退一点）/ 没关系的东西 = same / 给了病例"给错了"那一栏的那样 = odd（露一角更怪的样子） */
  react: React;
  /** react 'odd'：露出来的那个更怪的样子（病例 worse 的键，looks.ts 画） */
  odd?: string;
  /** 缺房间：他留话走掉，等这间房开张再来（同一个结果里也照样给了、收了钱） */
  waitRoom?: RoomKind;
  /** 第二次又犯了还给保守的：支票只付了一半（第 4 轮） */
  half?: boolean;
}

/** 给了以后他身上那条线索当场怎么变（见 Treat.react） */
export function reactOf(c: CaseCore, give: CureId, botched = false): { react: React; odd?: string } {
  if (isRight(c, give)) return { react: botched ? 'same' : 'ease' };
  const odd = c.worse?.[give];
  return odd ? { react: 'odd', odd } : { react: 'same' };
}

/** 缺的那间房（这个病要靠它查清 / 断根）；这一位现在留不留话走掉（一天最多一位）。不留 = null */
function waitRoomFor(g: Game, s: ClinicState, v: Visit): RoomKind | null {
  if (v.repeat || !canWaitRoom(s, v.who, g.s.clock.day)) return null;
  // 第 4 轮：安排好的"等小厨房 / 安静室"的那位（那间房还没开张）
  if (v.wish && !openRooms(g).includes(v.wish)) return v.wish;
  const c = caseOf(v);
  return roomWanted(poolFor(c, available(g)), c, openRooms(g));
}
/** 他留一句"等你们有机器了我再来"走掉（在 give / home 事件之后发） */
function leaveForRoom(g: Game, s: ClinicState, v: Visit, room: RoomKind, give?: CureId) {
  const day = g.s.clock.day;
  planRoomWait(s, { who: v.who, case: v.case, room, back: { case: v.case, cure: give ?? '', day } }, day);
  g.log({
    f: 'clinic',
    key: 'wait-room',
    text: `${nameOf(v.who)}说等我们有了${ROOM_DEFS[room].name}再来`,
    who: v.who,
  });
  g.emit({ f: 'clinic', type: 'wait-room', data: { who: v.who, case: v.case, room, give } });
}
/** 治不了：没片子外科医生不开刀（"片子呢？"）/ 今天已经做过一台（恢复床有人）/ 后院有人在上课（until = 什么时候空出来） */
export interface Need {
  need: 'film' | 'bed' | 'yard';
  who: string;
  until?: number;
}
export type TreatResult = Treat | Need;
export const isNeed = (r: TreatResult | null): r is Need => !!r && 'need' in r;

function needs(g: Game, v: Visit, need: Need['need'], until?: number): Need {
  g.emit({ f: 'clinic', type: 'need', data: { who: v.who, need, until } });
  return { need, who: v.who, until };
}

/**
 * 给他（东西 / 穿线机 / 理疗床 / 后院改动作 / 手术 / 小厨房 / 安静室 / 一句话）：对错这时就定了，他要过一两天才知道；当下他说一句好话、一张支票。
 * 要的房间没建 = null。手术没拍片 / 今天做过了、后院有人 = Need（什么都没变）。
 * 给对了：约他以后回来（clinic-return.ts）；疗程没上完 = 约下一次课；给错了：两天后回来复诊（复诊时又错 = 他再也不来）。
 * o.ok === false：那一幕（手术、改动作）没做成——钱照付，过两天同一个毛病回来（给错了的照给错了算）
 */
export function treat(g: Game, give: CureId, o: { ok?: boolean } = {}): TreatResult | null {
  const s = st(g);
  const v = s.visit;
  if (!v || !available(g).cures.includes(give)) return null;
  const def = CURE_BY_ID[give];
  const now = nowAbs(g);
  const day = g.s.clock.day;
  // 外科医生不看片子不开刀（HOW_NEEDS）；一天一台（恢复床只有一张）
  const pre = HOW_NEEDS[def.how];
  if (pre && !v.seen.includes(pre)) return needs(g, v, 'film');
  if (def.how === 'surgery' && s.surgeryDay === day) return needs(g, v, 'bed');
  // 后院一次只上一个人的课
  if (def.how === 'yard' && s.yardUntil > now) return needs(g, v, 'yard', s.yardUntil);
  const c = caseOf(v);
  const right = isRight(c, give);
  // 复诊不收钱（上回的退了）；第二次又犯了、这回还给保守的：他只付一半（第 4 轮：保守不能比根治赚；给他断根照付全价）
  const full = v.repeat ? 0 : chequeOf(give, s.tier, c);
  const half = (v.fed ?? 0) >= FED_UP && def.kind === 'quick' && full > 0;
  const cheque = half ? Math.round(full / 2) : full;
  // 又犯的次数：还是保守治好的接着数；断根了、给错了、换了病就清掉
  if (!(right && def.kind === 'quick')) delete s.fed[v.who];
  if (cheque) s.cheques.push({ n: v.n, who: v.who, amount: cheque, day });
  const seen = [...v.seen];
  remember(s, v.who, { case: c.id, cure: give, day });
  if (def.how === 'surgery') {
    s.surgeryDay = day;
    s.recovering = { who: v.who, day };
    g.emit({ f: 'clinic', type: 'recover', data: { who: v.who } });
  }
  if (def.how === 'yard') s.yardUntil = now + LESSON_HOLD;
  const botched = o.ok === false && def.kind === 'root';
  let session: Treat['session'];
  // 疗程只在后院上同一个病的课时接着上；给了别的 = 断了（白练）
  const course = s.courses[v.who];
  if (course && (def.how !== 'yard' || course.case !== c.id || !right || botched)) delete s.courses[v.who];
  // 缺房间：给的是货架上那样主保守（quick），可病根要一间还没开的房——他留话走掉，那间房开张以后再来（不按"又犯了"回来）。
  // 给的是别的保守（小厨房、安静室这些管得久的）他就满意了，照常过几天又犯
  const waitRoom = right && !botched && give === c.quick ? waitRoomFor(g, s, v) : null;
  const finish = () => {
    s.outcomes.push({
      who: v.who,
      case: c.id,
      give,
      right: true,
      cheque,
      due: (day + 1) * 1440 + OPEN + 15 + ((v.n * 53) % 150),
      repeat: v.repeat,
      seen,
    });
    if (!waitRoom) planReturn(g, s, v.who, c, give);
    // 口碑：断了根，过一两天他介绍朋友来（clinic-day.ts 的 wordOf）
    if (def.kind === 'root') addWord(s, { day, d: 1, who: v.who });
  };
  if (right && botched) {
    planBotch(g, s, v.who, c, give);
  } else if (right) {
    const of = def.how === 'yard' ? (c.sessions ?? 1) : 1;
    if (of > 1) {
      const cur = s.courses[v.who] ?? { case: c.id, done: 0, of };
      cur.done += 1;
      session = { done: cur.done, of };
      if (cur.done < of) {
        s.courses[v.who] = cur;
        planCourse(g, s, v.who, c, give);
      } else {
        delete s.courses[v.who];
        finish();
      }
    } else finish();
  } else if (v.repeat) {
    s.outcomes.push({
      who: v.who,
      case: c.id,
      give,
      right,
      cheque,
      due: (day + 2) * 1440 + OPEN + 25 + ((v.n * 37) % 240),
      repeat: true,
      seen,
    });
  } else {
    planComeback(s, {
      who: v.who,
      why: 'comeback',
      day: day + 2,
      case: c.id,
      back: { case: c.id, cure: give, day },
      out: { cheque, seen },
    });
  }
  s.history = [...s.history, { day, who: v.who, case: c.id, give, right }].slice(-30);
  const note = `${session ? `（第 ${session.done}/${session.of} 次课）` : ''}${botched ? '（没做成）' : ''}`;
  g.log({
    f: 'clinic',
    key: 'give',
    text: `${nameOf(v.who)}说${symText(c)}，给了"${giveText(give)}"${note}`,
    who: v.who,
    favor: FAVOR.give,
  });
  const kind = def.kind;
  const { react, odd } = reactOf(c, give, botched);
  g.emit({
    f: 'clinic',
    type: 'give',
    data: {
      who: v.who,
      case: c.id,
      give,
      right,
      cheque,
      kind,
      session,
      botched,
      react,
      odd,
      favor: FAVOR.give,
      ...(v.fed ? { fed: v.fed } : {}),
      ...(half ? { half: true } : {}),
    },
  });
  if (waitRoom) leaveForRoom(g, s, v, waitRoom, give);
  const out: Treat = {
    who: v.who,
    case: c.id,
    give,
    right,
    cheque,
    repeat: v.repeat,
    kind,
    session,
    botched,
    react,
    ...(odd ? { odd } : {}),
    ...(waitRoom ? { waitRoom } : {}),
    ...(half ? { half: true } : {}),
  };
  next(g, s);
  return out;
}

/**
 * 让他走（不给东西）：没有支票，他有点失望。他的病要一间还没开的房（缺房间）、今天还没人留过话：
 * 他留一句"等你们有机器了我再来"走掉（wait-room，在 home 之后发），那间房开张以后再来
 */
export function sendHome(g: Game): boolean {
  const s = st(g);
  const v = s.visit;
  if (!v) return false;
  const room = waitRoomFor(g, s, v);
  g.log({ f: 'clinic', key: 'home', text: `${nameOf(v.who)}没拿到什么就回去了`, who: v.who, favor: FAVOR.home });
  g.emit({ f: 'clinic', type: 'home', data: { who: v.who, favor: FAVOR.home, waitRoom: room ?? undefined } });
  if (room) leaveForRoom(g, s, v, room);
  next(g, s);
  return true;
}

/** 规则只说一次：第一次进门诊，老教练当面一句（演出层说完调它） */
export function tell(g: Game): boolean {
  const s = st(g);
  if (s.told) return false;
  s.told = true;
  g.emit({ f: 'clinic', type: 'told' });
  return true;
}

/** 急的：做一步（打气筒打气 / 理疗床拍平；旧的：冰袋 / 电解质）。都做到 = 救下来，一张支票。按先后的（纸片人：先打气再拍平）次序不对 = 不算 */
export function aid(g: Game, item: AidStep): { done: boolean; ok: boolean } | null {
  const s = st(g);
  const u = s.urgent;
  if (!u) return null;
  const def = URGENT[u.kind];
  const need = def.needs;
  const want = need.find((x) => !u.got.includes(x));
  const ok = need.includes(item) && !u.got.includes(item) && (!def.ordered || item === want);
  if (ok) u.got.push(item);
  const done = need.every((x) => u.got.includes(x));
  g.emit({ f: 'clinic', type: 'aid', data: { who: u.who, item, ok, done } });
  if (done) {
    const cheque = AID_CHEQUE;
    s.cheques.push({ n: u.n, who: u.who, amount: cheque, day: g.s.clock.day });
    g.repDelta(1);
    g.log({
      f: 'clinic',
      key: 'aid',
      text: `${nameOf(u.who)}${URGENT_TEXT[u.kind]}，救下来了`,
      who: u.who,
      favor: FAVOR.aid,
    });
    g.emit({ f: 'clinic', type: 'urgent-done', data: { who: u.who, cheque, favor: FAVOR.aid } });
    s.urgent = null;
  }
  return { done, ok };
}

/** 急的是怎么了（日志） */
const URGENT_TEXT: Record<UrgentKind, string> = {
  flat: '被一记大力发球砸成了纸片人',
  heat: '在场边中暑',
  cramp: '在场边抽筋',
};

/** 急病人来一位（tick 到点调；测试、调试也能直接调） */
export function spawnUrgent(g: Game, o: { who?: string; kind?: UrgentKind } = {}): Urgent | null {
  const s = st(g);
  if (s.urgent) return null;
  const who = o.who ?? pickPatient(g, s);
  if (!who) return null;
  const kind = o.kind ?? 'flat';
  const now = nowAbs(g);
  s.seq += 1;
  s.urgent = { n: s.seq, who, kind, since: now, until: now + URGENT[kind].minutes, got: [] };
  g.emit({ f: 'clinic', type: 'urgent', data: { n: s.seq, who, kind } });
  return s.urgent;
}

/** 体力条还剩多少（1 满 → 0 空） */
export function urgentLeft(g: Game): number {
  const u = st(g).urgent;
  if (!u) return 0;
  return Math.max(0, Math.min(1, (u.until - nowAbs(g)) / (u.until - u.since)));
}

/** 老教练接手：剩下的（正在看的 + 候诊的）都交给他，每位按诊费的一半给你一张支票 */
export function takeOffer(g: Game): number {
  const s = st(g);
  s.offer = false;
  const all = [...(s.visit ? [s.visit] : []), ...s.waiting];
  let total = 0;
  for (const w of all) {
    const c = caseOf(w);
    const amount = Math.round(chequeOf(rightCures(c)[0] ?? '', s.tier, c) * HAND_SHARE);
    total += amount;
    s.cheques.push({ n: w.n, who: w.who, amount, day: g.s.clock.day });
    s.history = [
      ...s.history,
      { day: g.s.clock.day, who: w.who, case: c.id, give: 'hand' as const, right: null },
    ].slice(-30);
  }
  s.visit = null;
  s.waiting = [];
  g.log({ f: 'clinic', key: 'handover', text: `下班前老教练接手了剩下的 ${all.length} 位` });
  g.emit({ f: 'clinic', type: 'handover', data: { n: all.length, cheque: total } });
  return total;
}
export function declineOffer(g: Game): void {
  st(g).offer = false;
}

/** 存支票（前台）：攒着的（或者 n 这几张）变成俱乐部的钱。返回存了多少 */
export function deposit(g: Game, ns?: readonly number[]): number {
  const s = st(g);
  const take = s.cheques.filter((c) => !ns || ns.includes(c.n));
  if (!take.length) return 0;
  s.cheques = s.cheques.filter((c) => !take.includes(c));
  let sum = 0;
  for (const c of take) {
    sum += c.amount;
    g.earn('clinic', 'cheque', '门诊的支票', c.amount);
  }
  g.emit({ f: 'clinic', type: 'deposit', data: { n: take.length, amount: sum } });
  return sum;
}

// ── 小黑板 ──────────────────────────────────────────────────────────────────────

function learn(g: Game, s: ClinicState, c: CaseCore, who: string) {
  if (s.lessons.includes(c.id)) return;
  s.lessons.push(c.id);
  g.emit({ f: 'clinic', type: 'lesson', data: { case: c.id, who } });
}
/** 小黑板上的经验（新的在前） */
export function lessons(g: Game): CaseDef[] {
  return [...st(g).lessons]
    .reverse()
    .map((id) => CASE_BY_ID[id])
    .filter((c): c is CaseDef => !!c);
}

// ── 时间 ────────────────────────────────────────────────────────────────────────

function settle(g: Game, s: ClinicState) {
  const now = nowAbs(g);
  const m = g.s.clock.minute;
  for (const o of [...s.outcomes]) {
    if (o.due > now) continue;
    const c = caseOf(o);
    if (o.right) {
      s.outcomes = s.outcomes.filter((x) => x !== o);
      s.right += 1;
      g.log({
        f: 'clinic',
        key: 'better',
        text: `${nameOf(o.who)}：${symText(c)}好了，"${giveText(o.give)}"给对了`,
        who: o.who,
        favor: FAVOR.better,
      });
      g.emit({ f: 'clinic', type: 'better', data: { who: o.who, case: o.case, favor: FAVOR.better } });
      learn(g, s, c, o.who);
      const tier = TIER_AT.filter((n) => s.right >= n).length;
      if (tier > s.tier) {
        s.tier = tier;
        g.emit({ f: 'clinic', type: 'tier', data: { tier } });
      }
      continue;
    }
    // 复诊时又给错了：他来说一声再也不来（门诊开着的时候）
    if (m < OPEN || m > LAST_IN) continue;
    s.outcomes = s.outcomes.filter((x) => x !== o);
    comeBack(g, s, o);
  }
}

/** 等不及的走（force = 关门了，都走） */
function tickQueue(g: Game, s: ClinicState, force = false) {
  const now = nowAbs(g);
  const m = g.s.clock.minute;
  for (const w of [...s.waiting])
    if (force || now >= w.until || m >= GIVE_UP) {
      s.waiting = s.waiting.filter((x) => x !== w);
      s.stats.left += 1;
      delete s.courses[w.who];
      g.log({
        f: 'clinic',
        key: 'left',
        text: `${nameOf(w.who)}在候诊椅上等不及，走了`,
        who: w.who,
        favor: FAVOR.left,
      });
      g.emit({ f: 'clinic', type: 'left', data: { who: w.who, favor: FAVOR.left, queued: true } });
    }
  const v = s.visit;
  if (v && (force || m >= GIVE_UP)) {
    s.stats.left += 1;
    delete s.courses[v.who];
    g.log({ f: 'clinic', key: 'left', text: `${nameOf(v.who)}等到下班没人管，走了`, who: v.who, favor: FAVOR.left });
    g.emit({ f: 'clinic', type: 'left', data: { who: v.who, favor: FAVOR.left } });
    next(g, s);
  }
}

/** 今天安排里到点的进门（候诊椅坐满了就在门外等；调试设了 next 的，新人不进） */
function admitDue(g: Game, s: ClinicState) {
  const now = nowAbs(g);
  const m = g.s.clock.minute;
  if (m < OPEN || m > LAST_IN) return;
  for (const a of ensurePlan(g, s).arrivals) {
    if (a.done || a.at > now) continue;
    if (!a.booked && now < s.next) continue;
    if (s.visit && s.waiting.length >= QUEUE_MAX) break;
    admit(g, s, a);
  }
}

export const CLINIC: FeatureDef<ClinicState> = {
  id: 'clinic',
  init(g) {
    provideClinic(g);
    const fresh = initState();
    fresh.firstDay = g.s.clock.day;
    // 老存档：缺的字段补上（楼、回来的人、今天的安排……）
    const old = g.s.f.clinic as Record<string, unknown> | undefined;
    if (old) {
      for (const [k, v] of Object.entries(fresh)) if (old[k] === undefined) old[k] = v;
    } else {
      // 新开一局：门诊的开局钱（clinic-build.ts 的 START_CASH；core 的 5000 是旧玩法的）
      g.s.cash = START_CASH;
    }
    return fresh;
  },
  tick(g) {
    const s = st(g);
    const now = nowAbs(g);
    const m = g.s.clock.minute;
    ensurePlan(g, s);
    settle(g, s);
    tickQueue(g, s);
    admitDue(g, s);
    // 急的：今天的那一位
    if (s.urgentAt && now >= s.urgentAt && !s.urgent) {
      s.urgentAt = 0;
      if (m >= OPEN && m <= LAST_IN) spawnUrgent(g);
    }
    if (s.urgent && now >= s.urgent.until) {
      const u = s.urgent;
      s.urgent = null;
      // 纸片人没赶上：被折成纸飞机飞回家（不扣钱、不掉声望）；旧的两种掉声望
      if (u.kind !== 'flat') g.repDelta(-1);
      g.log({
        f: 'clinic',
        key: 'urgent-lost',
        text:
          u.kind === 'flat'
            ? `${nameOf(u.who)}没等到打气，被折成纸飞机飞回家了`
            : `${nameOf(u.who)}${URGENT_TEXT[u.kind]}，没人管，被扶回家了`,
        who: u.who,
      });
      g.emit({ f: 'clinic', type: 'urgent-lost', data: { who: u.who } });
    }
    // 下班前老教练问要不要接手（还有人在等的话）
    const day = g.s.clock.day;
    if (m >= OFFER_AT && m < GIVE_UP && s.offered < day && (s.visit || s.waiting.length)) {
      s.offered = day;
      s.offer = true;
      g.emit({ f: 'clinic', type: 'offer', data: { n: (s.visit ? 1 : 0) + s.waiting.length } });
    }
  },
  close(g) {
    const s = st(g);
    s.offer = false;
    // 关门：还在的都走了（早早回家睡觉也一样）
    tickQueue(g, s, true);
  },
  dawn(g) {
    const s = st(g);
    const day = g.s.clock.day;
    // 昨天下单的房间、二楼今天开张
    openBuilt(g);
    // 等这几间房的人：约他过一两天回来
    wakeRoomWaits(g, s, openRooms(g));
    // 昨晚在恢复床上躺着的出院
    if (s.recovering && s.recovering.day < day) {
      g.emit({ f: 'clinic', type: 'discharge', data: { who: s.recovering.who } });
      s.recovering = null;
    }
    // 隔天一位急的（下午 1–4 点之间）
    const r = g.rng('clinic.urgent-at');
    s.urgentAt = r() < 0.5 ? day * 1440 + 13 * 60 + Math.floor(r() * 180) : 0;
    // 排今天的人
    ensurePlan(g, s);
  },
};

/** 查询（别的玩法用）：init 里 provide */
export function provideClinic(g: Game): void {
  g.provide('clinic.visit', () => st(g).visit);
  g.provide('clinic.urgent', () => st(g).urgent);
  g.provide('clinic.available', () => available(g));
}
