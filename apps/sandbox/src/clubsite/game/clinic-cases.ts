// 球员门诊的病例表（纯数据）。CLINIC-PLAY，取代穿线台 S6（docs/lab/2026-11-26-stier/clinic-play.md）。
// 照《大脚怪》医生的一天（docs/design/research-sneaky-sasquatch-interaction.md 丙篇）：病人来说一句原话 → 你看（正面全身像）、
// 带他去房间测（录像分析 / 体能 / 穿线间查拍子）→ 拿对东西给他（器材库的货架、穿线机、理疗床、一句话）→ 他当面一句 → 一张支票。
//
// 从 S6 的 13 个病例扩出来（手肘疼、出底线、震手、线老断 —— 原来的线索照旧，只是"问"变成"对话"、"看拍子"变成去穿线间"查拍子"、
// "看挥拍"变成去录像室"录像"），加一组"打两局就喘"（体能室测心率才分得开）。"看"是新的：病人的正面全身像上看得出的东西
// （揉手肘、指节发白、线起毛、断线、没有避震器、大汗、脸通红……）。
//
// 设计（单测守着，clinic.test.ts）：
//   - 每一样查法在每个症状里都至少有两个病例看着一样（单查一样永远分不全）；
//   - 对话 + 看（不用走）在手肘疼、震手、线老断、喘各剩一对分不开的陷阱；出底线不用走就分得开；
//   - 每组陷阱要去的房间不一样：手肘疼 = 穿线间查拍子（录像看着一样：都指节发白）、震手 = 录像室、喘 = 体能室、线老断 = 查拍子或录像都行；
//   - 全测一遍一定分得出来。
// 每个病例带一条经验（lesson）：见分晓以后老教练说的一句，写在理疗室的小黑板上（S6 的小黑板），玩家下次凭它判断。

/** 症状（病人的原话说的是哪一种） */
export type Symptom = 'elbow' | 'long' | 'buzz' | 'snap' | 'gas';
export const SYMPTOMS: readonly Symptom[] = ['elbow', 'long', 'buzz', 'snap', 'gas'];
/** 带他去房间测：录像分析室（挥拍）/ 体能室（跑步机 + 心率）/ 穿线间（拍子放台上查） */
export type Test = 'video' | 'fit' | 'check';
export const TESTS: readonly Test[] = ['video', 'fit', 'check'];
/** 查法：对话、看（正面全身像），加三个房间 */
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

/** 给法：穿线机上改（降磅 / 加磅 / 换软线 / 换硬线）、装到拍子上（避震器、手胶）、交到他手上（货架上的东西）、去理疗床、说一句 */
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
export type GiveHow = 'stringer' | 'racket' | 'hand' | 'bed' | 'say';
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
  lesson: 'say',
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

export interface CaseDef {
  id: string;
  symptom: Symptom;
  /** 对的给法 */
  cure: Give;
  talk: TalkClue;
  look: LookTell;
  video: SwingClue;
  fit: FitClue;
  racket: RacketFacts;
  /** 真正的原因（一句：复诊揭晓、老教练第二天的回话、日志、平板最后说的） */
  cause: string;
  /** 经验（≤ 14 字，见分晓以后记在小黑板上）：看到的事实 → 该怎么给 */
  lesson: string;
  /** 给了会把人弄伤的给法（他回来更糟、俱乐部赔一笔）——按钮上不写，吃过一次就记住 */
  harm?: readonly Give[];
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
  //    陷阱 {握把, 伤}：录像都是指节发白 → 分不开；查拍子 = 2 号把 / 61 磅 → 分开 ──
  {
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
  },
  {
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
  },
  {
    id: 'elbow-wrist',
    symptom: 'elbow',
    cure: 'lesson',
    talk: 'month',
    look: 'rub',
    video: 'shake',
    fit: 'steady',
    racket: R(55, 'poly', 'old'),
    cause: '单反全靠手腕甩，动作的毛病',
    lesson: '疼了快一个月：去上课',
  },
  // 陷阱：真伤了的人也指节发白、拍子也偏紧；对的是理疗（不收器材钱），开成上课、加磅、硬线会伤得更重
  {
    id: 'elbow-hurt',
    symptom: 'elbow',
    cure: 'physio',
    talk: 'week',
    look: 'knuckle',
    video: 'clench',
    fit: 'steady',
    racket: R(61, 'poly', 'new'),
    cause: '肌腱伤了，拍子帮不上',
    lesson: '指节发白、3 号把：去理疗床',
    harm: ['lesson', 'raise', 'poly'],
  },
  // ── 球老出底线（三种）：对话 + 看就分得开（不用走） ──
  {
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
  },
  {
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
  },
  {
    id: 'long-open',
    symptom: 'long',
    cure: 'lesson',
    talk: 'while',
    look: 'none',
    video: 'float',
    fit: 'steady',
    racket: R(53, 'multi', 'new'),
    cause: '拍面打开托着打，动作的毛病',
    lesson: '线是新的球还飘：去上课',
  },
  // ── 拍子震手（三种）：陷阱 {避震器掉了, 老擦框}：对话、看、查拍子都一样（都没有避震器）；录像 = 挥得顺 / 擦框 → 分开 ──
  {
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
  },
  {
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
  },
  {
    id: 'buzz-frame',
    symptom: 'buzz',
    cure: 'lesson',
    talk: 'sudden',
    look: 'nodamp',
    video: 'frame',
    fit: 'steady',
    racket: R(55, 'multi', 'new', { damp: false }),
    cause: '老打在拍框上，不是拍子的事',
    lesson: '录像里老擦框：去上课',
  },
  // ── 线老断（三种）：看都是断线；陷阱 {软线磨断, 擦框}：查拍子（断在中间 / 断在边上）、录像（拍头快 / 擦框）都分得开 ──
  {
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
  },
  {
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
  },
  {
    id: 'snap-frame',
    symptom: 'snap',
    cure: 'lesson',
    talk: 'practice',
    look: 'snapped',
    video: 'frame',
    fit: 'steady',
    racket: R(61, 'poly', 'snapEdge'),
    cause: '老打在拍框边上，线磨断的',
    lesson: '擦框的断在边上：去上课',
  },
  // ── 打两局就喘（三种）：陷阱 {脱水, 体能差}：对话（一直这样）、看（大汗）一样；体能室的心率线 = 一直往上漂 / 一跑就蹿上去 → 分开 ──
  {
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
  },
  {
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
  },
  {
    id: 'gas-unfit',
    symptom: 'gas',
    cure: 'lesson',
    talk: 'while',
    look: 'sweat',
    video: 'ok',
    fit: 'spike',
    racket: FINE,
    cause: '底子薄，一跑心率就顶上去',
    lesson: '一跑心率就冲上去：去上体能课',
  },
];

export const CASE_BY_ID: Readonly<Record<string, CaseDef>> = Object.fromEntries(CASES.map((c) => [c.id, c]));

/** 一个病例某一样查法看到的（比较用的键） */
export function probeKey(c: CaseDef, p: Probe): string {
  switch (p) {
    case 'talk':
      return c.talk;
    case 'look':
      return c.look;
    case 'video':
      return c.video;
    case 'fit':
      return c.fit;
    case 'check':
      return racketLook(c.racket);
  }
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

// ── 钱：每一位一张支票（诊费 + 东西的钱），要拿去存了才变成俱乐部的钱 ──
/** 诊费（看了就收，理疗、回家歇着也收） */
export const BASE_FEE = 20;
/** 东西 / 手艺的钱（上课最贵：开贵的是个诱惑） */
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
