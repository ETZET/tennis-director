// S6 的病例表和故障表（纯数据）。子代理 CLINIC。
// 设计（docs/lab/2026-11-26-stier/clinic.md）：同一个症状有几种原因，每种原因一个对的方子；三种查法（问、看拍子、看挥拍）各给一条线索，
// 只看一条常常分不出来，问 + 看挥拍两条一定分得出来（单测守着）。看拍子的结果有时带一个"不相干的毛病"（干扰项）。

/** 症状（会员说的） */
export type Symptom = 'elbow' | 'long' | 'buzz' | 'snap';
/** 方子 */
export type Remedy = 'lower' | 'raise' | 'soft' | 'poly' | 'damp' | 'grip' | 'lesson' | 'physio';
export const REMEDIES: readonly Remedy[] = ['lower', 'raise', 'soft', 'poly', 'damp', 'grip', 'lesson', 'physio'];
/** 查法 */
export type Probe = 'ask' | 'racket' | 'swing';

/** 问他：他说的那句（演出层按 id 挑字和图标） */
export type AskClue = 'week' | 'month' | 'newstr' | 'slow' | 'always' | 'sudden' | 'often';
/** 看他挥拍：看到的样子 */
export type SwingClue = 'ok' | 'grip' | 'wrist' | 'guard' | 'big' | 'open' | 'frame';

/** 拍子上看得到的 */
export interface RacketFacts {
  /** 磅数 */
  lbs: number;
  /** 线：poly 硬线（聚酯）/ multi 软线（多股） */
  str: 'poly' | 'multi';
  /** 线的样子：new 新 · old 打旧了（发死）· fray 起毛 · snapMid 断在中间 · snapEdge 断在边上 */
  wear: 'new' | 'old' | 'fray' | 'snapMid' | 'snapEdge';
  /** 握把：合手 / 偏小 */
  grip: 'ok' | 'small';
  /** 避震器在不在 */
  damp: boolean;
  /** 拍框：好的 / 顶上磨花了（老打到框） */
  frame: 'ok' | 'scuffed';
}

/** 磅数的读法（看拍子的结果里标 ↑ ↓）：≥ 58 偏紧，≤ 47 偏松 */
export const LBS_HIGH = 58;
export const LBS_LOW = 47;
export function lbsMark(lbs: number): 'high' | 'low' | 'ok' {
  return lbs >= LBS_HIGH ? 'high' : lbs <= LBS_LOW ? 'low' : 'ok';
}

export interface CaseDef {
  id: string;
  symptom: Symptom;
  /** 对的方子 */
  cure: Remedy;
  ask: AskClue;
  swing: SwingClue;
  racket: RacketFacts;
  /** 看拍子时可能多出来的不相干的毛病（抽到就盖上去） */
  decoy?: Partial<RacketFacts>;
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
  // ── 手肘疼：线太紧 / 握把太小 / 单反靠手腕 / 真伤了 ──
  { id: 'elbow-tight', symptom: 'elbow', cure: 'lower', ask: 'week', swing: 'ok', racket: R(63, 'poly', 'new') },
  {
    id: 'elbow-grip',
    symptom: 'elbow',
    cure: 'grip',
    ask: 'week',
    swing: 'grip',
    racket: R(54, 'multi', 'new', { grip: 'small' }),
    // 干扰：磅数也偏紧一点 → 只看拍子分不清是磅数还是握把
    decoy: { lbs: 59 },
  },
  {
    id: 'elbow-wrist',
    symptom: 'elbow',
    cure: 'lesson',
    ask: 'month',
    swing: 'wrist',
    racket: R(55, 'poly', 'old'),
    decoy: { lbs: 59 },
  },
  // 真伤：拍子也偏紧（干扰），只看拍子会开成降磅
  { id: 'elbow-hurt', symptom: 'elbow', cure: 'physio', ask: 'month', swing: 'guard', racket: R(60, 'poly', 'new') },
  // ── 球老出底线：线松了发死 / 软线配大挥拍 / 拍面打开 ──
  { id: 'long-dead', symptom: 'long', cure: 'raise', ask: 'slow', swing: 'ok', racket: R(44, 'multi', 'fray') },
  {
    id: 'long-soft',
    symptom: 'long',
    cure: 'poly',
    ask: 'newstr',
    swing: 'big',
    racket: R(52, 'multi', 'new'),
    decoy: { lbs: 47 },
  },
  {
    id: 'long-open',
    symptom: 'long',
    cure: 'lesson',
    ask: 'always',
    swing: 'open',
    racket: R(53, 'poly', 'new'),
    decoy: { wear: 'old' },
  },
  // ── 拍子震手：避震器掉了 / 硬线打死了 / 老打到框 ──
  {
    id: 'buzz-damp',
    symptom: 'buzz',
    cure: 'damp',
    ask: 'sudden',
    swing: 'ok',
    racket: R(55, 'multi', 'new', { damp: false }),
    decoy: { frame: 'scuffed' },
  },
  { id: 'buzz-dead', symptom: 'buzz', cure: 'soft', ask: 'slow', swing: 'ok', racket: R(49, 'poly', 'old') },
  {
    id: 'buzz-frame',
    symptom: 'buzz',
    cure: 'lesson',
    ask: 'always',
    swing: 'frame',
    racket: R(55, 'multi', 'new', { frame: 'scuffed' }),
    decoy: { damp: false },
  },
  // ── 线老断：软线配刷得猛的上旋 / 穿得太紧 ──
  {
    id: 'snap-spin',
    symptom: 'snap',
    cure: 'poly',
    ask: 'often',
    swing: 'big',
    racket: R(53, 'multi', 'snapMid'),
    decoy: { lbs: 58 },
  },
  { id: 'snap-tight', symptom: 'snap', cure: 'lower', ask: 'often', swing: 'ok', racket: R(64, 'poly', 'snapEdge') },
];

export const CASE_BY_ID: Readonly<Record<string, CaseDef>> = Object.fromEntries(CASES.map((c) => [c.id, c]));

/** 方子的价钱（进俱乐部的账；看理疗不收钱，交给教练长也不收） */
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

// ── 设施故障（技术支持的翻版）：一样东西坏了，看一眼才知道是哪种毛病，每种毛病一个修法；修错了更坏 ──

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
  /** 毛病 id（演出层按它挑看到的样子） */
  cause: string;
  fix: FixId;
}

export const FAULTS: readonly FaultDef[] = [
  { thing: 'machine', cause: 'jam', fix: 'clear' }, // 嗡嗡响，不出球
  { thing: 'machine', cause: 'power', fix: 'plug' }, // 一点声都没有
  { thing: 'machine', cause: 'wet', fix: 'swap' }, // 吐一个停一下，球是湿的
  { thing: 'board', cause: 'breaker', fix: 'breaker' }, // 全黑
  { thing: 'board', cause: 'cable', fix: 'cable' }, // 一半亮一半黑
  { thing: 'board', cause: 'wet', fix: 'dry' }, // 数字乱跳，玻璃里有水汽
  { thing: 'mist', cause: 'joint', fix: 'tighten' }, // 接头一直滴
  { thing: 'mist', cause: 'crack', fix: 'tape' }, // 管子侧面呲水
  { thing: 'mist', cause: 'pressure', fix: 'valve' }, // 泵尖叫，喷头喷成水柱
];

/** 每样东西的三个修法（转盘上的三个） */
export const FIXES_OF: Record<FaultThing, readonly FixId[]> = {
  machine: ['clear', 'plug', 'swap'],
  board: ['breaker', 'cable', 'dry'],
  mist: ['tighten', 'tape', 'valve'],
};
