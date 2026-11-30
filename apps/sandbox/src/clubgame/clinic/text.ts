// 门诊的台词和事实（demo 先中文；以后进 i18n 键值表）。都是人当场说的一句（≤ 16 字）或者机器 / 纸上的事实（不写结论）。
import type { Give, Item, Probe, RacketFacts, SwingClue, Symptom, TalkClue, Test } from '../../clubsite/game/clinic';

/** 他的原话：症状 + 时间（对话那一下；病历纸上加引号） */
export function talkLine(sym: Symptom, t: TalkClue): string {
  const when: Record<TalkClue, string> = {
    week: '一个礼拜了',
    month: '快一个月了',
    recent: '最近才这样',
    sudden: '前天突然的',
    while: '有一阵了',
    practice: '最近练得多',
    fresh: '刚穿的就断',
    today: '今天特别厉害',
  };
  const head: Record<Symptom, string> = {
    elbow: '手肘疼得要命',
    long: '球老出底线',
    buzz: '拍子震手',
    snap: '线老断',
    gas: '打两局就喘',
  };
  return `${head[sym]}，${when[t]}`;
}

export const TXT = {
  repeat: '还是不行……更厉害了',
  /** 第一次进门诊，老教练当面一句（规则只说一次） */
  rule: '拿不准就问*平板*',
  keeper: '去拿你要的',
  keeperFirst: '先到窗口说一声',
  ok: ['好多了！', '我试试看', '谢谢！', '这就对了'],
  physio: '躺一会儿舒服多了',
  lesson: '好，我去报名上课',
  rest: '那我回家歇两天',
  stringer: '拍子给你，我等着',
  thanks: (sym: Symptom) =>
    ({
      elbow: '手肘不疼了！谢谢',
      long: '球不出底线了！',
      buzz: '不震手了，谢谢！',
      snap: '线没再断！谢谢',
      gas: '能打满三盘了！',
    })[sym],
  better: '打得顺多了',
  urgent: { heat: '头好烫……', cramp: '腿抽筋了！' },
  aidOk: '好凉……',
  aidDone: '缓过来了，谢谢！',
  aidLost: '我扶他回去歇着',
  /** 老教练 */
  tier1: '常见的你自己看着办',
  tier2: '门诊交给你了',
  offer: '要我接手吗？',
  offerYes: '交给我，你歇着',
  bankAsk: '要存支票吗？',
  bankDone: '存好了',
  wrongItem: '这个不是给我的吧',
  noData: '没有新东西要输',
};

/** 录像：慢放看到的（机器上的事实） */
export const SWING_FACT: Record<SwingClue, string> = {
  shake: '慢放：*手腕*一甩一甩',
  clench: '慢放：握拍的*指节*发白',
  float: '慢放：拍面朝天，球往上*飘*',
  brush: '慢放：拍头甩得*飞快*',
  ok: '慢放：挥得很*顺*',
  frame: '慢放：球擦在*拍框*上',
};
/** 体能：心率屏上的读数（目标值、怎么走） */
export const FIT_CURVE = {
  steady: { peak: 134, kind: 'steady' as const },
  drift: { peak: 168, kind: 'drift' as const },
  spike: { peak: 184, kind: 'spike' as const },
};

/** 查拍子：一行一个事实（不写"偏紧 / 偏松"） */
export function racketFacts(f: RacketFacts): { id: string; text: string; bad?: boolean }[] {
  const wear: Record<RacketFacts['wear'], string> = {
    new: '新的',
    old: '发灰了',
    fray: '起毛了',
    snapMid: '断在中间',
    snapEdge: '断在边上',
  };
  return [
    {
      id: 'strings',
      text: `${f.lbs} 磅 · ${f.str === 'poly' ? '硬线' : '软线'} · ${wear[f.wear]}`,
      bad: f.wear === 'snapMid' || f.wear === 'snapEdge',
    },
    { id: 'damp', text: f.damp ? '有避震器' : '没有避震器' },
    { id: 'handle', text: f.grip === 'small' ? '2 号把' : '3 号把' },
    { id: 'frame', text: f.frame === 'scuffed' ? '拍框顶上磨花了' : '拍框干净' },
  ];
}

export const ITEM_NAME: Record<Item, string> = {
  string: '线',
  damp: '避震器',
  grip: '手胶',
  sleeve: '护肘',
  tape: '肌贴',
  wrap: '护腕',
  ice: '冰袋',
  salts: '电解质',
  towel: '毛巾',
};

export const PROBE_NAME: Record<Probe, string> = {
  talk: '他的原话',
  look: '看到的样子',
  video: '一段录像',
  fit: '心率单',
  check: '拍子检查单',
};

/** 平板说的下一步 */
export function tabletNext(p: Probe): string {
  const t: Record<Probe, string> = {
    talk: '先问问他哪儿不对',
    look: '先好好*看看*他',
    video: '带他去*录像室*看挥拍',
    fit: '带他去*体能室*跑一跑',
    check: '去*穿线间*查查拍子',
  };
  return t[p];
}

/** 查够了：平板只说这一句，不说是什么、给什么（用户 2026-11-29 定） */
export const TABLET_SETTLED = '查得差不多了，该你拿主意了';

export const GIVE_NAME: Record<Give, string> = {
  lower: '降磅',
  raise: '加磅',
  soft: '换软线',
  poly: '换硬线',
  damp: '装避震器',
  grip: '缠手胶',
  sleeve: '戴护肘',
  tape: '贴肌贴',
  wrap: '戴护腕',
  ice: '冰袋',
  salts: '电解质',
  towel: '毛巾',
  physio: '去理疗床',
  lesson: '去上课',
  rest: '回家歇着',
};

export const TEST_NAME: Record<Test, string> = { video: '录像', fit: '体能', check: '查拍子' };
export const RING = {
  talk: '对话',
  look: '看',
  test: '测',
  give: '给',
  home: '让他走',
  string: '穿线',
  bed: '理疗床',
  lesson: '上课',
  rest: '回家',
  yes: '好',
  no: '不用',
};
