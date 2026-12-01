// 球员门诊的病例表（纯数据）。
//
// 分两半：
//   一、**结构**（引擎只认这一半，换病例表不用动引擎）：查法 ProbeId（一样查法 = 一间房 + 一台机器）、治法 CureDef（保守 / 根治、诊费、要哪间房）、
//       一个病例 CaseCore = 原话（主诉）、看得到的样子、每样查法给的事实、对的治法（保守 / 根治）、给错了的后果、简单 / 复杂、会不会回来。
//       谜的规矩（docs/design/clinic.md 第 4.2 节）写成对**任何病例表**都成立的检查：clinic-rules.ts 的 checkTable。
//   二、**占位内容**：CLINIC-PLAY 的 16 个病例（手肘疼、出底线、震手、线老断、喘；docs/lab/2026-11-26-stier/clinic-play.md），
//       和它们的词表（Symptom、Give、Item、TalkClue……）。现在的演出层（clubgame/clinic/）按这些词画图、挑字。
//       **病的内容等用户定**（clinic.md 第 4.5 节：假医学，四种球气 + 卡了东西）：第 2 波 CASES 代理把第二半整个换掉，
//       换成新的 CASES / CURES，第一半和引擎不动；clinic-rules.test.ts 的规矩检查直接复用。
//
// 占位表的设计（单测守着）：每一样查法在每个症状里都至少有两个病例看着一样；对话 + 看（不用走）在手肘疼、震手、线老断、喘各剩一对陷阱，
// 出底线不用走就分得开；每组陷阱要去的房间不一样（手肘 = 查拍子、震手 = 录像、喘 = 体能、线老断 = 查拍子或录像）；全查一遍一定分得出来。
// X 光（影像室建了才有）只在"手肘伤了"上看得出东西（肌腱上一道），那一位也能做手术根治。

// ═══ 一、结构（引擎认的） ═══════════════════════════════════════════════════════

/** 能建的房间（clinic-build.ts 管价钱和楼层）：影像室（X 光）、手术室（二楼） */
export type RoomKind = 'xray' | 'surgery';
export const ROOM_KINDS: readonly RoomKind[] = ['xray', 'surgery'];

/**
 * 查法（引擎认得的全部）：对话、看（正面全身像）不用走；录像（后院 / 录像室）、体能（跑步机）、查拍子（穿线间）开局就有；
 * X 光要影像室。每样查法给一条事实（病例表里的键，演出层按键画 / 写字）
 */
export type ProbeId = 'talk' | 'look' | 'video' | 'fit' | 'check' | 'xray';
export const PROBE_IDS: readonly ProbeId[] = ['talk', 'look', 'video', 'fit', 'check', 'xray'];
/** 不用走路的两样（对话、看）：简单的一位靠它们就够 */
export const WALK_FREE: readonly ProbeId[] = ['talk', 'look'];
/** 要带他去房间的几样 */
export type TestId = Exclude<ProbeId, 'talk' | 'look'>;
export const TEST_IDS: readonly TestId[] = ['video', 'fit', 'check', 'xray'];
/** 查法要的房间：null = 开局就有 */
export const PROBE_ROOM: Readonly<Record<ProbeId, RoomKind | null>> = {
  talk: null,
  look: null,
  video: null,
  fit: null,
  check: null,
  xray: 'xray',
};

/** 治法的 id 由病例表的治法表（CURES）定 */
export type CureId = string;
/** 保守（当场好，便宜；病根还在的过几天回来）/ 根治（贵、要时间，不再犯同一个毛病） */
export type CureKind = 'quick' | 'root';
/** 怎么给：穿线机 / 装到拍子上 / 交到他手上 / 理疗床 / 说一句 / 后院改技术动作 / 手术台 */
export type GiveHow = 'stringer' | 'racket' | 'hand' | 'bed' | 'say' | 'yard' | 'surgery';
export interface CureDef {
  id: CureId;
  how: GiveHow;
  kind: CureKind;
  /** 东西 / 手艺的钱（加在诊费上） */
  fee: number;
  /** 要的房间（没建 = 圆环里不出这一格）；null = 开局就有 */
  room: RoomKind | null;
  /** 给错了一定伤人（手术：做错了是大事故），不管病例表里写没写 */
  risky?: boolean;
}

/** 一个病例（引擎只读这些字段） */
export interface CaseCore {
  id: string;
  /** 主诉：他原话说的是哪一种毛病。同一主诉的病例互相是对手（谜就在这几个里猜） */
  complaint: string;
  /** 每样查法给的事实（键；一样的键 = 查着一样）。对话 = 原话，看 = 全身像上的样子 */
  facts: Readonly<Record<ProbeId, string>>;
  /** 对的治法：保守的一样、根治的一样，至少有一样 */
  quick?: CureId;
  root?: CureId;
  /** 给错了的后果：给了这几样会把人弄伤（他回来更糟、俱乐部赔一笔）——按钮上不写，吃过一次就记住 */
  harm?: readonly CureId[];
  /** 给错了某一样以后他回来时的样子（键；演出层画复诊纸 / 他飘着进门）。不填 = 只是"没好" */
  worse?: Readonly<Record<CureId, string>>;
  /** 简单（对话 + 看就够）/ 复杂（要去房间；一位顶好几位的时间） */
  complex: boolean;
  /** 保守治好以后过几天同一个毛病回来（不填 = 不回来） */
  relapse?: number;
  /** 真正的原因（一句：复诊揭晓、日志） */
  cause: string;
  /** 经验（≤ 14 字，见分晓以后记在小黑板上） */
  lesson: string;
}

/** 病例对不对：给的是它的保守或根治的那一样 */
export const isRight = (c: CaseCore, cure: CureId) => cure === c.quick || cure === c.root;
/** 病例对的治法（保守在前） */
export const rightCures = (c: CaseCore): CureId[] => [c.quick, c.root].filter((x): x is CureId => !!x);

// ═══ 二、占位内容（CLINIC-PLAY 的 16 个；第 2 波换成假医学） ══════════════════════

/** 症状（病人的原话说的是哪一种）= 占位表的主诉 */
export type Symptom = 'elbow' | 'long' | 'buzz' | 'snap' | 'gas';
export const SYMPTOMS: readonly Symptom[] = ['elbow', 'long', 'buzz', 'snap', 'gas'];
/** 旧演出认得的三个房间（录像 / 体能 / 查拍子）。新代码用 TestId（多一个 xray） */
export type Test = 'video' | 'fit' | 'check';
export const TESTS: readonly Test[] = ['video', 'fit', 'check'];
/** 旧演出认得的五样查法。新代码用 ProbeId（多一个 xray） */
export type Probe = 'talk' | 'look' | Test;
export const PROBES: readonly Probe[] = ['talk', 'look', 'video', 'fit', 'check'];

/** 器材库货架上的东西（器材手册上一行一样：东西、架子号、规格） */
export type Item = 'string' | 'damp' | 'grip' | 'sleeve' | 'tape' | 'wrap' | 'ice' | 'salts' | 'towel';
export const ITEMS: readonly Item[] = ['string', 'damp', 'grip', 'sleeve', 'tape', 'wrap', 'ice', 'salts', 'towel'];
/** 架子号（同 clubvista/map-lobby.ts 的 SHELF：A 线 / 避震器 / 手胶，B 护肘 / 肌贴 / 护腕，C 冰袋 / 电解质 / 毛巾；1 = 上层） */
export const SHELF: Record<Item, string> = {
  string: 'A1',
  damp: 'A2',
  grip: 'A3',
  sleeve: 'B1',
  tape: 'B2',
  wrap: 'B3',
  ice: 'C1',
  salts: 'C2',
  towel: 'C3',
};
/** 手册上的规格（明码：东西本身的事实，不写治什么） */
export const SPEC: Record<Item, string> = {
  string: '12 米',
  damp: '6 个',
  grip: '0.6 毫米',
  sleeve: 'M 号',
  tape: '5 厘米',
  wrap: '7 厘米',
  ice: '2 袋',
  salts: '500 毫升',
  towel: '1 条',
};

/**
 * 旧演出认得的十五种给法：穿线机上改（降磅 / 加磅 / 换软线 / 换硬线）、装到拍子上（避震器、手胶）、交到他手上（货架上的东西）、
 * 去理疗床、改技术动作（lesson，后院，根治）、回家歇着。新代码用 CureId（治法表里还有 surgery）
 */
export type Give =
  | 'lower'
  | 'raise'
  | 'soft'
  | 'poly'
  | 'damp'
  | 'grip'
  | 'sleeve'
  | 'tape'
  | 'wrap'
  | 'ice'
  | 'salts'
  | 'towel'
  | 'physio'
  | 'lesson'
  | 'rest';
export const GIVES: readonly Give[] = [
  'lower',
  'raise',
  'soft',
  'poly',
  'damp',
  'grip',
  'sleeve',
  'tape',
  'wrap',
  'ice',
  'salts',
  'towel',
  'physio',
  'lesson',
  'rest',
];
export const isGive = (x: string): x is Give => (GIVES as readonly string[]).includes(x);
export const GIVE_HOW: Record<Give, GiveHow> = {
  lower: 'stringer',
  raise: 'stringer',
  soft: 'stringer',
  poly: 'stringer',
  damp: 'racket',
  grip: 'racket',
  sleeve: 'hand',
  tape: 'hand',
  wrap: 'hand',
  ice: 'hand',
  salts: 'hand',
  towel: 'hand',
  physio: 'bed',
  // 改技术动作：后院球场那一幕（慢放里拖他的关节），根治
  lesson: 'yard',
  rest: 'say',
};
/** 货架上的东西 → 给法（线卷不是一种给法：线在穿线间的线架上换） */
export const GIVE_OF_ITEM: Partial<Record<Item, Give>> = {
  damp: 'damp',
  grip: 'grip',
  sleeve: 'sleeve',
  tape: 'tape',
  wrap: 'wrap',
  ice: 'ice',
  salts: 'salts',
  towel: 'towel',
};

/** 对话：他的原话里说的时间（演出层按 id 挑字） */
export type TalkClue = 'week' | 'month' | 'recent' | 'sudden' | 'while' | 'practice' | 'fresh' | 'today';
/** 看（正面全身像）：看得出的样子 */
export type LookTell = 'rub' | 'knuckle' | 'fray' | 'none' | 'nodamp' | 'snapped' | 'sweat' | 'red';
/** 录像：慢放看到的挥拍 */
export type SwingClue = 'shake' | 'clench' | 'float' | 'brush' | 'ok' | 'frame';
/** 体能：跑步机 + 心率线 */
export type FitClue = 'steady' | 'drift' | 'spike';
/** X 光：片子上看到的（占位：只有"手肘伤了"看得出东西） */
export type XrayClue = 'clear' | 'tendon';

/** 拍子上查得到的（穿线间：磅数、线、线的样子、握把、避震器、拍框） */
export interface RacketFacts {
  lbs: number;
  str: 'poly' | 'multi';
  wear: 'new' | 'old' | 'fray' | 'snapMid' | 'snapEdge';
  grip: 'ok' | 'small';
  damp: boolean;
  frame: 'ok' | 'scuffed';
}

/** 磅数的读法：≥ 58 偏紧，≤ 47 偏松（只用来比较两把拍子"查着一不一样"，不写在任何界面上） */
export const LBS_HIGH = 58;
export const LBS_LOW = 47;
const lbsMark = (lbs: number) => (lbs >= LBS_HIGH ? 'high' : lbs <= LBS_LOW ? 'low' : 'ok');
export function racketLook(r: RacketFacts): string {
  return [lbsMark(r.lbs), r.str, r.wear, r.grip, r.damp ? 'd' : 'nd', r.frame].join('|');
}

/** 占位表的一个病例：结构那一半 + 演出层画图用的那几样（旧词表） */
export interface CaseDef extends CaseCore {
  symptom: Symptom;
  /** 旧演出用：对的给法（保守的那一样，没有就是根治的那一样） */
  cure: Give;
  talk: TalkClue;
  look: LookTell;
  video: SwingClue;
  fit: FitClue;
  xray: XrayClue;
  racket: RacketFacts;
}

// ── 钱：每一位一张支票（诊费 + 东西的钱），要拿去存了才变成俱乐部的钱 ──
/** 诊费（看了就收，理疗、回家歇着也收） */
export const BASE_FEE = 20;
/** 东西 / 手艺的钱（改技术动作贵：开贵的是个诱惑） */
export const GIVE_FEE: Record<Give, number> = {
  lower: 45,
  raise: 45,
  soft: 45,
  poly: 45,
  damp: 8,
  grip: 20,
  sleeve: 25,
  tape: 15,
  wrap: 12,
  ice: 10,
  salts: 12,
  towel: 5,
  physio: 0,
  lesson: 60,
  rest: 0,
};

/** 治法表（占位）：旧的十五样 + 手术（手术室，二楼）。改技术动作、手术是根治，别的是保守 */
export const CURES: readonly CureDef[] = [
  ...GIVES.map(
    (id): CureDef => ({
      id,
      how: GIVE_HOW[id],
      kind: id === 'lesson' ? 'root' : 'quick',
      fee: GIVE_FEE[id],
      room: null,
    }),
  ),
  { id: 'surgery', how: 'surgery', kind: 'root', fee: 400, room: 'surgery', risky: true },
];
export const CURE_BY_ID: Readonly<Record<CureId, CureDef>> = Object.fromEntries(CURES.map((c) => [c.id, c]));

interface Old {
  id: string;
  symptom: Symptom;
  cure: Give;
  /** 另一样对的根治（占位只有"手肘伤了"：手术） */
  root?: CureId;
  talk: TalkClue;
  look: LookTell;
  video: SwingClue;
  fit: FitClue;
  xray?: XrayClue;
  racket: RacketFacts;
  cause: string;
  lesson: string;
  harm?: readonly CureId[];
  complex: boolean;
  relapse?: number;
}
/** 旧写法 → 病例（事实表、保守 / 根治从旧字段算出来） */
function old(o: Old): CaseDef {
  const kind = CURE_BY_ID[o.cure].kind;
  const xray = o.xray ?? 'clear';
  return {
    ...o,
    xray,
    complaint: o.symptom,
    facts: { talk: o.talk, look: o.look, video: o.video, fit: o.fit, check: racketLook(o.racket), xray },
    quick: kind === 'quick' ? o.cure : undefined,
    root: kind === 'root' ? o.cure : o.root,
  };
}

const R = (
  lbs: number,
  str: RacketFacts['str'],
  wear: RacketFacts['wear'],
  o: Partial<RacketFacts> = {},
): RacketFacts => ({ lbs, str, wear, grip: 'ok', damp: true, frame: 'ok', ...o });
/** 喘的那几位：拍子、挥拍都正常 */
const FINE = R(55, 'multi', 'new');

export const CASES: readonly CaseDef[] = [
  // ── 手肘疼（四种）：对话 = 一礼拜 {紧, 握把, 伤} / 快一月 {手腕}；看 = 揉手肘 {紧, 手腕} / 指节发白 {握把, 伤}；
  //    陷阱 {握把, 伤}：录像都是指节发白 → 分不开；查拍子 = 2 号把 / 61 磅 → 分开；X 光也分得开（伤了的肌腱上一道） ──
  old({
    id: 'elbow-tight',
    symptom: 'elbow',
    cure: 'lower',
    talk: 'week',
    look: 'rub',
    video: 'shake',
    fit: 'steady',
    racket: R(63, 'poly', 'new'),
    cause: '线穿得太紧，震到手肘',
    lesson: '60 磅往上又揉手肘：降磅',
    complex: false,
  }),
  old({
    id: 'elbow-grip',
    symptom: 'elbow',
    cure: 'grip',
    talk: 'week',
    look: 'knuckle',
    video: 'clench',
    fit: 'steady',
    racket: R(54, 'multi', 'new', { grip: 'small' }),
    cause: '握把小了一号，越握越紧',
    lesson: '指节发白、2 号把：缠手胶',
    complex: true,
  }),
  old({
    id: 'elbow-wrist',
    symptom: 'elbow',
    cure: 'lesson',
    talk: 'month',
    look: 'rub',
    video: 'shake',
    fit: 'steady',
    racket: R(55, 'poly', 'old'),
    cause: '单反全靠手腕甩，动作的毛病',
    lesson: '疼了快一个月：去改动作',
    complex: false,
  }),
  // 陷阱：真伤了的人也指节发白、拍子也偏紧；保守 = 理疗床（过几天又疼），根治 = 手术（要手术室）；
  // 开成改动作、加磅、硬线会伤得更重
  old({
    id: 'elbow-hurt',
    symptom: 'elbow',
    cure: 'physio',
    root: 'surgery',
    talk: 'week',
    look: 'knuckle',
    video: 'clench',
    fit: 'steady',
    xray: 'tendon',
    racket: R(61, 'poly', 'new'),
    cause: '肌腱伤了，拍子帮不上',
    lesson: '指节发白、3 号把：去理疗床',
    harm: ['lesson', 'raise', 'poly'],
    complex: true,
    relapse: 3,
  }),
  // ── 球老出底线（三种）：对话 + 看就分得开（不用走） ──
  old({
    id: 'long-dead',
    symptom: 'long',
    cure: 'raise',
    talk: 'while',
    look: 'fray',
    video: 'float',
    fit: 'steady',
    racket: R(44, 'multi', 'fray'),
    cause: '线松了、起毛，球弹出去没准',
    lesson: '线起毛、四十几磅：加磅',
    complex: false,
  }),
  old({
    id: 'long-soft',
    symptom: 'long',
    cure: 'poly',
    talk: 'recent',
    look: 'none',
    video: 'brush',
    fit: 'steady',
    racket: R(52, 'multi', 'new'),
    cause: '挥得猛还用软线，球压不住',
    lesson: '最近才出底线：换硬线',
    complex: false,
  }),
  old({
    id: 'long-open',
    symptom: 'long',
    cure: 'lesson',
    talk: 'while',
    look: 'none',
    video: 'float',
    fit: 'steady',
    racket: R(53, 'multi', 'new'),
    cause: '拍面打开托着打，动作的毛病',
    lesson: '线是新的球还飘：去改动作',
    complex: false,
  }),
  // ── 拍子震手（三种）：陷阱 {避震器掉了, 老擦框}：对话、看、查拍子都一样（都没有避震器）；录像 = 挥得顺 / 擦框 → 分开 ──
  old({
    id: 'buzz-damp',
    symptom: 'buzz',
    cure: 'damp',
    talk: 'sudden',
    look: 'nodamp',
    video: 'ok',
    fit: 'steady',
    racket: R(55, 'multi', 'new', { damp: false }),
    cause: '避震器掉了',
    lesson: '挥得顺、没避震器：补一个',
    complex: true,
    relapse: 4,
  }),
  old({
    id: 'buzz-dead',
    symptom: 'buzz',
    cure: 'soft',
    talk: 'while',
    look: 'none',
    video: 'ok',
    fit: 'steady',
    racket: R(49, 'poly', 'old'),
    cause: '硬线打死了，又硬又震',
    lesson: '硬线发灰了：换软线',
    complex: false,
  }),
  old({
    id: 'buzz-frame',
    symptom: 'buzz',
    cure: 'lesson',
    talk: 'sudden',
    look: 'nodamp',
    video: 'frame',
    fit: 'steady',
    racket: R(55, 'multi', 'new', { damp: false }),
    cause: '老打在拍框上，不是拍子的事',
    lesson: '录像里老擦框：去改动作',
    complex: true,
  }),
  // ── 线老断（三种）：看都是断线；陷阱 {软线磨断, 擦框}：查拍子（断在中间 / 断在边上）、录像（拍头快 / 擦框）都分得开 ──
  old({
    id: 'snap-spin',
    symptom: 'snap',
    cure: 'poly',
    talk: 'practice',
    look: 'snapped',
    video: 'brush',
    fit: 'steady',
    racket: R(53, 'multi', 'snapMid'),
    cause: '刷上旋太猛，软线磨断了',
    lesson: '软线断在中间：换硬线',
    complex: true,
  }),
  old({
    id: 'snap-tight',
    symptom: 'snap',
    cure: 'lower',
    talk: 'fresh',
    look: 'snapped',
    video: 'brush',
    fit: 'steady',
    racket: R(64, 'poly', 'snapEdge'),
    cause: '穿得太紧，线在边上崩了',
    lesson: '刚穿就断：降磅',
    complex: false,
  }),
  old({
    id: 'snap-frame',
    symptom: 'snap',
    cure: 'lesson',
    talk: 'practice',
    look: 'snapped',
    video: 'frame',
    fit: 'steady',
    racket: R(61, 'poly', 'snapEdge'),
    cause: '老打在拍框边上，线磨断的',
    lesson: '擦框的断在边上：去改动作',
    complex: true,
  }),
  // ── 打两局就喘（三种）：陷阱 {脱水, 体能差}：对话（一直这样）、看（大汗）一样；体能室的心率线 = 一直往上漂 / 一跑就蹿上去 → 分开 ──
  old({
    id: 'gas-dry',
    symptom: 'gas',
    cure: 'salts',
    talk: 'while',
    look: 'sweat',
    video: 'ok',
    fit: 'drift',
    racket: FINE,
    cause: '出汗太多，光喝水补不回来',
    lesson: '大汗、心率一直往上漂：电解质',
    complex: true,
    relapse: 3,
  }),
  old({
    id: 'gas-heat',
    symptom: 'gas',
    cure: 'ice',
    talk: 'today',
    look: 'red',
    video: 'ok',
    fit: 'drift',
    racket: FINE,
    cause: '今天热着了，身上散不出热',
    lesson: '脸通红：先冰袋',
    harm: ['lesson'],
    complex: false,
  }),
  old({
    id: 'gas-unfit',
    symptom: 'gas',
    cure: 'lesson',
    talk: 'while',
    look: 'sweat',
    video: 'ok',
    fit: 'spike',
    racket: FINE,
    cause: '底子薄，一跑心率就顶上去',
    lesson: '一跑心率就冲上去：去练动作和体能',
    complex: true,
  }),
];

export const CASE_BY_ID: Readonly<Record<string, CaseDef>> = Object.fromEntries(CASES.map((c) => [c.id, c]));

/** 一个病例某一样查法看到的（比较用的键） */
export function probeKey(c: CaseCore, p: ProbeId): string {
  return c.facts[p];
}

/** 这一次来查得到的拍子（磅数有 ±1 的出入，不越过偏紧 / 偏松的线）。换病例表时跟着换（演出层画拍子用） */
export function racketFor(c: CaseDef, r: () => number): RacketFacts {
  const f: RacketFacts = { ...c.racket };
  const lbs = f.lbs + Math.floor(r() * 3) - 1;
  if (lbsMark(lbs) === lbsMark(f.lbs)) f.lbs = lbs;
  return f;
}

// ── 急的：场边有人中暑 / 抽筋（头上一条在掉的体力条）：拿冰袋 + 电解质，赶在条掉光以前 ──
export type UrgentKind = 'heat' | 'cramp';
export interface UrgentDef {
  kind: UrgentKind;
  /** 要给的两样（都给到才算） */
  needs: readonly Item[];
  /** 条从满到空多少游戏分钟（≈ 真实秒） */
  minutes: number;
}
export const URGENT: Record<UrgentKind, UrgentDef> = {
  heat: { kind: 'heat', needs: ['ice', 'salts'], minutes: 150 },
  cramp: { kind: 'cramp', needs: ['salts', 'ice'], minutes: 150 },
};
