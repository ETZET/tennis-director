// S6 的病例表和故障表（纯数据）。子代理 CLINIC。
// 设计（docs/lab/2026-11-26-stier/clinic.md，第 3 版）：同一个症状几种原因，每种原因一个对的方子。三种查法（问、看拍子、看挥拍）
// 单看一样永远分不全；"问 + 看拍子"（不用走）分得开出底线和线老断，手肘疼、震手各剩一对分不开的陷阱；"看拍子 + 看挥拍"（要走一趟）一定分得出来
// （单测守着）。陷阱：真伤了的人拍子和"线太紧"的一模一样、问出来也一样；避震器掉了和老擦框的也一样。只有看他挥拍才分得开。
// 每个病例带一条"经验"（lesson）：见分晓以后特奥多拉 / 戴尔说的一句，写在穿线间的小黑板上（S6 的状态里），玩家下次凭它判断。

/** 症状（会员说的） */
export type Symptom = 'elbow' | 'long' | 'buzz' | 'snap';
/** 方子 */
export type Remedy = 'lower' | 'raise' | 'soft' | 'poly' | 'damp' | 'grip' | 'lesson' | 'physio';
export const REMEDIES: readonly Remedy[] = ['lower', 'raise', 'soft', 'poly', 'damp', 'grip', 'lesson', 'physio'];
/** 查法 */
export type Probe = 'ask' | 'racket' | 'swing';
export const PROBES: readonly Probe[] = ['ask', 'racket', 'swing'];

/** 问他：他说的那句（演出层按 id 挑字） */
export type AskClue = 'week' | 'month' | 'recent' | 'sudden' | 'while' | 'practice' | 'fresh';
/** 看他挥拍：看到的样子 */
export type SwingClue = 'shake' | 'clench' | 'float' | 'brush' | 'ok' | 'frame';

/** 拍子上看得到的 */
export interface RacketFacts {
  /** 磅数 */
  lbs: number;
  /** 线：poly 硬线（聚酯）/ multi 软线（多股） */
  str: 'poly' | 'multi';
  /** 线的样子：new 新 · old 打死了 · fray 起毛 · snapMid 断在中间 · snapEdge 断在边上 */
  wear: 'new' | 'old' | 'fray' | 'snapMid' | 'snapEdge';
  /** 握把：合手 / 偏小 */
  grip: 'ok' | 'small';
  /** 避震器在不在 */
  damp: boolean;
  /** 拍框：好的 / 顶上磨花了 */
  frame: 'ok' | 'scuffed';
}

/** 磅数的读法（看拍子的结果里标 ↑ ↓）：≥ 58 偏紧，≤ 47 偏松 */
export const LBS_HIGH = 58;
export const LBS_LOW = 47;
export function lbsMark(lbs: number): 'high' | 'low' | 'ok' {
  return lbs >= LBS_HIGH ? 'high' : lbs <= LBS_LOW ? 'low' : 'ok';
}
/** 拍子看起来的样子（磅数只按偏紧 / 偏松 / 正常算）：比较两把拍子"看着一不一样" */
export function racketLook(r: RacketFacts): string {
  return [lbsMark(r.lbs), r.str, r.wear, r.grip, r.damp ? 'd' : 'nd', r.frame].join('|');
}

export interface CaseDef {
  id: string;
  symptom: Symptom;
  /** 对的方子 */
  cure: Remedy;
  ask: AskClue;
  swing: SwingClue;
  racket: RacketFacts;
  /** 真正的原因（一句，复诊卡、戴尔第二天的回话、日志用） */
  cause: string;
  /** 经验（≤ 14 字，见分晓以后记在穿线台的小黑板上）：看到的事实 → 该怎么开。用病历条上的说法（磅数、指节发白……） */
  lesson: string;
}

const R = (
  lbs: number,
  str: RacketFacts['str'],
  wear: RacketFacts['wear'],
  o: Partial<RacketFacts> = {},
): RacketFacts => ({
  lbs,
  str,
  wear,
  grip: 'ok',
  damp: true,
  frame: 'ok',
  ...o,
});

export const CASES: readonly CaseDef[] = [
  // ── 手肘疼（四种）：问 = 一礼拜 {紧, 握把, 伤} / 快一月 {手腕}；拍子 = 60 磅往上 {紧, 伤} / 2 号把 / 旧硬线；挥拍 = 甩手腕 {紧, 手腕} / 指节发白 {握把, 伤} ──
  {
    id: 'elbow-tight',
    symptom: 'elbow',
    cure: 'lower',
    ask: 'week',
    swing: 'shake',
    racket: R(63, 'poly', 'new'),
    cause: '线穿得太紧，震到手肘',
    lesson: '60 磅往上又甩手腕：降磅',
  },
  {
    id: 'elbow-grip',
    symptom: 'elbow',
    cure: 'grip',
    ask: 'week',
    swing: 'clench',
    racket: R(54, 'multi', 'new', { grip: 'small' }),
    cause: '握把小了一号，越握越紧',
    lesson: '指节发白、2 号把：加大握把',
  },
  {
    id: 'elbow-wrist',
    symptom: 'elbow',
    cure: 'lesson',
    ask: 'month',
    swing: 'shake',
    racket: R(55, 'poly', 'old'),
    cause: '单反全靠手腕甩，动作的毛病',
    lesson: '五十几磅也甩手腕：去上课',
  },
  // 陷阱：真伤了的拍子也偏紧，和"线太紧"看着一样；对的是不收钱的理疗
  {
    id: 'elbow-hurt',
    symptom: 'elbow',
    cure: 'physio',
    ask: 'week',
    swing: 'clench',
    racket: R(61, 'poly', 'new'),
    cause: '肌腱伤了，拍子帮不上',
    lesson: '60 磅往上、指节发白：看理疗',
  },
  // ── 球老出底线（三种）：问 = 一阵了 {松, 动作} / 最近 {软线}；拍子 = 起毛 {松} / 新软线 {软线, 动作}；挥拍 = 球飘 {松, 动作} / 拍头快 {软线}。问 + 看拍子分得开 ──
  {
    id: 'long-dead',
    symptom: 'long',
    cure: 'raise',
    ask: 'while',
    swing: 'float',
    racket: R(44, 'multi', 'fray'),
    cause: '线松了、起毛，球弹出去没准',
    lesson: '四十几磅、线起毛：加磅',
  },
  {
    id: 'long-soft',
    symptom: 'long',
    cure: 'poly',
    ask: 'recent',
    swing: 'brush',
    racket: R(52, 'multi', 'new'),
    cause: '挥得猛还用软线，球压不住',
    lesson: '拍头快、用软线：换硬线',
  },
  {
    id: 'long-open',
    symptom: 'long',
    cure: 'lesson',
    ask: 'while',
    swing: 'float',
    racket: R(53, 'multi', 'new'),
    cause: '拍面打开托着打，动作的毛病',
    lesson: '线是新的球还飘：去上课',
  },
  // ── 拍子震手（三种）：问 = 突然 {避震器, 擦框} / 一阵了 {旧硬线}；拍子 = 没避震器 {避震器, 擦框} / 旧硬线；挥拍 = 顺 {避震器, 旧硬线} / 擦框 ──
  {
    id: 'buzz-damp',
    symptom: 'buzz',
    cure: 'damp',
    ask: 'sudden',
    swing: 'ok',
    racket: R(55, 'multi', 'new', { damp: false }),
    cause: '避震器掉了',
    lesson: '挥得顺、没避震器：补一个',
  },
  {
    id: 'buzz-dead',
    symptom: 'buzz',
    cure: 'soft',
    ask: 'while',
    swing: 'ok',
    racket: R(49, 'poly', 'old'),
    cause: '硬线打死了，又硬又震',
    lesson: '硬线发灰了：换软线',
  },
  // 避震器也掉了（不相干）：只看拍子会开成"加避震器"
  {
    id: 'buzz-frame',
    symptom: 'buzz',
    cure: 'lesson',
    ask: 'sudden',
    swing: 'frame',
    racket: R(55, 'multi', 'new', { damp: false }),
    cause: '老打在拍框上，不是拍子的事',
    lesson: '老擦拍框的震手：去上课',
  },
  // ── 线老断（三种）：问 = 练得多 {磨断, 擦框} / 刚穿 {紧}；拍子 = 断在中间 / 60 磅往上断在边上 {紧, 擦框}；挥拍 = 拍头快 {磨断, 紧} / 擦框。问 + 看拍子分得开 ──
  {
    id: 'snap-spin',
    symptom: 'snap',
    cure: 'poly',
    ask: 'practice',
    swing: 'brush',
    racket: R(53, 'multi', 'snapMid'),
    cause: '刷上旋太猛，软线磨断了',
    lesson: '软线断在中间：换硬线',
  },
  {
    id: 'snap-tight',
    symptom: 'snap',
    cure: 'lower',
    ask: 'fresh',
    swing: 'brush',
    racket: R(64, 'poly', 'snapEdge'),
    cause: '穿得太紧，线在边上崩了',
    lesson: '60 磅往上断在边上：降磅',
  },
  {
    id: 'snap-frame',
    symptom: 'snap',
    cure: 'lesson',
    ask: 'practice',
    swing: 'frame',
    racket: R(61, 'poly', 'snapEdge'),
    cause: '老打在拍框边上，线磨断的',
    lesson: '擦框的断在边上：去上课',
  },
];

export const CASE_BY_ID: Readonly<Record<string, CaseDef>> = Object.fromEntries(CASES.map((c) => [c.id, c]));

/** 方子的价钱（进俱乐部的账；看理疗不收钱） */
export const FEE: Record<Remedy, number> = {
  lower: 45,
  raise: 45,
  soft: 45,
  poly: 45,
  damp: 8,
  grip: 20,
  lesson: 60,
  physio: 0,
};

/** 一个病例某一样查法看到的（比较用的键） */
export function probeKey(c: CaseDef, p: Probe): string {
  return p === 'ask' ? c.ask : p === 'swing' ? c.swing : racketLook(c.racket);
}

// ── 设施故障（技术支持的翻版）：一样东西坏了，看一眼只知道个大概（两种毛病看着一样），细看才分得清；修错了更坏 ──

export type FaultThing = 'machine' | 'board' | 'mist';
export type FixId =
  | 'clear'
  | 'plug'
  | 'swap' // 发球机：掏卡住的球、插好电源、换干球
  | 'breaker'
  | 'cable'
  | 'dry' // 记分牌：推上电闸、插紧线、拔电晾干
  | 'tighten'
  | 'tape'
  | 'valve'; // 喷雾管：拧紧接头、缠胶带、关小阀门

export interface FaultDef {
  thing: FaultThing;
  /** 毛病 id（细看才知道） */
  cause: string;
  /** 看一眼看到的样子（两种毛病共用一个） */
  sign: string;
  fix: FixId;
  /** 修对以后记在小黑板上的一句（看到的现象 → 修法） */
  lesson: string;
}

export const FAULTS: readonly FaultDef[] = [
  { thing: 'machine', cause: 'jam', sign: 'hum', fix: 'clear', lesson: '嗡嗡响、轮子不转：掏球' }, // 嗡嗡响不出球 → 细看：嘴里卡着一个球
  { thing: 'machine', cause: 'wet', sign: 'hum', fix: 'swap', lesson: '球摸着潮：换一筐干的' }, // 嗡嗡响不出球 → 细看：筐里的球是湿的
  { thing: 'machine', cause: 'power', sign: 'dead', fix: 'plug', lesson: '一点声音没有：插电源' }, // 一点声都没有 → 细看：插头松了
  { thing: 'board', cause: 'breaker', sign: 'black', fix: 'breaker', lesson: '电箱开关朝下：推上去' }, // 整块全黑 → 细看：电闸跳了
  { thing: 'board', cause: 'cable', sign: 'black', fix: 'cable', lesson: '拍一下就闪：插紧线' }, // 整块全黑 → 细看：背后的线松了
  { thing: 'board', cause: 'wet', sign: 'flicker', fix: 'dry', lesson: '玻璃起雾：拔电晾干' }, // 数字乱跳 → 细看：玻璃里有水汽
  { thing: 'mist', cause: 'joint', sign: 'puddle', fix: 'tighten', lesson: '接头一圈渗水：拧紧' }, // 地上一摊水 → 细看：接头在滴
  { thing: 'mist', cause: 'crack', sign: 'puddle', fix: 'tape', lesson: '管子中间滋水：缠胶带' }, // 地上一摊水 → 细看：管子侧面裂了
  { thing: 'mist', cause: 'pressure', sign: 'shriek', fix: 'valve', lesson: '指针在红区：关小阀门' }, // 泵在尖叫 → 细看：压力表顶到头
];

/** 每样东西的三个修法（转盘上的三个） */
export const FIXES_OF: Record<FaultThing, readonly FixId[]> = {
  machine: ['clear', 'plug', 'swap'],
  board: ['breaker', 'cable', 'dry'],
  mist: ['tighten', 'tape', 'valve'],
};
