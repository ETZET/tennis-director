// 门诊的台词和事实（demo 先中文；以后进 i18n 键值表）。都是人当场说的一句（≤ 16 字）或者机器 / 纸上的事实（不写结论：第 0 条）。
// 病例是假医学（docs/lab/2026-12-01-clinic-demo/cases.md）：字跟着病例表的事实键走（clinic-cases.ts 的 facts），一样的键 = 一样的字
// （陷阱那两对：原话一样、全身像一样，字也一样）。*词* 标红一个关键词。
import type {
  Back,
  CaseCore,
  CureId,
  FitClue,
  Item,
  Probe,
  ProbeId,
  RacketFacts,
  RoomKind,
  RoomTest,
  SwingClue,
  UrgentKind,
} from '../../clubsite/game/clinic';
import { CASE_BY_ID, CURES } from '../../clubsite/game/clinic';

// ── 查到的（按事实键） ─────────────────────────────────────────────────────────────

/** 他的原话（对话；同一个键 = 同一句。第二、五对是陷阱：两个病说的一样） */
export const TALK_LINE: Readonly<Record<string, string>> = {
  smoke: '打着打着，头顶就*冒烟*了',
  out: '我老听见有人喊"*出界！*"',
  morning: '早上起来，拍子就*黏*在手上了',
  circle: '我右胳膊*停不下来*了',
  drain: '打两局，人就*瘫*了',
};
/** 他的原话（对话那一下；病历纸上加引号） */
export function talkLine(c: CaseCore): string {
  return TALK_LINE[c.facts.talk] ?? '……';
}

/** 看（全身像）：看得出的样子（病历、平板的卡上；不写是什么病） */
export const LOOK_FACT: Readonly<Record<string, string>> = {
  smoke: '头顶在*冒烟*',
  listen: '歪着头，手拢在*耳朵*上听',
  stuck: '拍子粘在手上，*甩不掉*',
  circle: '右胳膊一直在*画圈*',
  'nose-fuzz': '鼻子红，身上起了黄色*小绒疹*',
  battery: '胸口一个*电池*在闪红',
  slump: '整个人*瘫*着',
};
/** 推近那一处才看清的 */
export const ZOOM_FACT: Readonly<Record<string, string>> = {
  none: '推近看：没看出别的',
  ladder: '推近耳朵：耳朵口露出一截*小梯子*',
  checker: '推近眼睛：黑白*格子*，一卡一卡',
  bump: '推近手肘：一个*圆包*一跳一跳',
  spin: '推近眼睛：一圈*螺旋*在转',
  ball: '推近手肘：顶出来一颗*网球*',
};
/** 后院看他打球（慢放 / 现场看到的） */
export const VIDEO_FACT: Readonly<Record<string, string>> = {
  sparks: '发球带*火星*，网上烧了个洞',
  freeze: '每一球都站着*想半天*，球从身边过去',
  ears: '每次击球，他都*捂耳朵*',
  replay: '每一球打完，他在空中比划*回放*',
  shakeoff: '打得正常，就是拍子*甩不掉*',
  dragged: '拍子自己挥，*拉着他*满场跑',
  orbit: '每个球都绕着他*飞一圈*才过网',
  droop: '打了两局，人*蔫*下去了',
};
/** 跑步机（体能室的屏上） */
export const FIT_FACT: Readonly<Record<string, string>> = {
  ok: '跑得好好的',
  spinrun: '在跑步机上*转着圈*跑',
  sneeze: '旁边开了一罐新球，他立刻趴下*打喷嚏*',
  lowbatt: '屏上的电量一路掉到 *3%*',
};
/** X 光片上看见的（机器上的事实：多出来的东西；别的都是空片子） */
export const XRAY_FACT: Readonly<Record<string, string>> = {
  clear: '片子上*没东西*',
  meeting: '脑袋里*三个小人*围着一张小桌子',
  referee: '耳道里一把迷你*裁判高椅*，上面坐着人',
  ball: '肘里一颗*网球*',
};
/** 拍子跟着主人怪：查拍子那一幕多一行 */
export const ODD_FACT: Readonly<Record<NonNullable<RacketFacts['odd']>, string>> = {
  burnt: '拍线烤焦了，卷着',
  honey: '手胶在往下滴蜂蜜，一只蜜蜂在转',
  cry: '拍框上有张小脸在哭，线穿不进去',
  fluff: '拍面上全是新球的绒毛',
};

/** 一样查法查到的那一句（按病例的事实键；查拍子另看 racketFacts） */
export function factLine(c: CaseCore, p: ProbeId): string {
  const k = c.facts[p];
  if (p === 'talk') return TALK_LINE[k] ?? k;
  if (p === 'look') return LOOK_FACT[k] ?? k;
  if (p === 'zoom') return ZOOM_FACT[k] ?? k;
  if (p === 'video') return VIDEO_FACT[k] ?? k;
  if (p === 'fit') return FIT_FACT[k] ?? k;
  if (p === 'xray') return XRAY_FACT[k] ?? k;
  const r = CASE_BY_ID[c.id]?.racket.odd;
  return r ? ODD_FACT[r] : '拍子正常';
}

/** 查拍子：一行一个事实（不写"偏紧 / 偏松"）；拍子怪的，怪在哪一处就写在那一行（线、握把、拍框） */
export function racketFacts(f: RacketFacts): { id: string; text: string; bad?: boolean }[] {
  const wear: Record<RacketFacts['wear'], string> = {
    new: '新的',
    old: '发灰了',
    fray: '起毛了',
    snapMid: '断在中间',
    snapEdge: '断在边上',
  };
  const odd = f.odd;
  const str = odd === 'burnt' ? '烤焦了，卷着' : odd === 'fluff' ? '全是新球的绒毛' : wear[f.wear];
  return [
    {
      id: 'strings',
      text: `${f.lbs} 磅 · ${f.str === 'poly' ? '硬线' : '软线'} · ${str}`,
      bad: f.wear === 'snapMid' || f.wear === 'snapEdge' || odd === 'burnt' || odd === 'fluff',
    },
    { id: 'damp', text: f.damp ? '有避震器' : '没有避震器' },
    {
      id: 'handle',
      text: `${f.grip === 'small' ? '2 号把' : '3 号把'}${odd === 'honey' ? ' · 手胶在滴蜂蜜' : ''}`,
      bad: odd === 'honey',
    },
    {
      id: 'frame',
      text: odd === 'cry' ? '拍框上有张小脸在哭' : f.frame === 'scuffed' ? '拍框顶上磨花了' : '拍框干净',
      bad: odd === 'cry',
    },
  ];
}

// ── 人当场说的 ─────────────────────────────────────────────────────────────────

/** 治好了，第二天来道谢的那一句（按病例） */
const THANKS: Readonly<Record<string, string>> = {
  overheat: '发球不冒烟了！谢谢',
  meeting: '脑子里清净了！',
  referee: '耳朵里没人喊了！',
  hawkeye: '眼睛不回放了！',
  honey: '手松开了！谢谢',
  clingy: '我们好好分开了',
  topspin: '胳膊停下来了！',
  elbowball: '肘里不咚了！谢谢',
  fuzz: '闻到新球也没事了！',
  battery: '能打满三盘了！',
};
/** 又犯了（保守的管了几天）回来时的一句；小裁判吃饼干被引出来的，回去还带了个司线员 */
const RELAPSE: Readonly<Record<string, string>> = {
  overheat: '手又*热*起来了',
  meeting: '他们又*开起会*了',
  referee: '他爬回去了，还带了个*司线员*',
  hawkeye: '眼睛又*回放*了',
  clingy: '它不让我走，一放下它就*哭*',
  topspin: '胳膊又*转*起来了',
  elbowball: '肘里又*咚咚*响了',
  fuzz: '一闻新球又*没劲*了',
  battery: '又*没电*了',
};
/** 给错了以后他带着更怪的样子回来复诊（按 worse 键：looks.ts 画那个样子） */
export const WORSE_LINE: Readonly<Record<string, string>> = {
  kettle: '我一开口就*鸣笛*……',
  cloud: '他们吵得更凶了，头上下*雨*了',
  refShades: '他戴上*墨镜*，喊得更神气了',
  empty: '打开什么也*没有*……钱照付？',
  frozen: '蜂蜜*冻*住了，手和拍子冻成一坨',
  glued: '它生气了，*粘*上了总监的手',
  float: '我转得*飘*起来了',
  propeller: '胳膊转成了*螺旋桨*！',
  fluffFloor: '阿嚏！喷了一地*绒毛*',
  puddle: '戴着口罩没电了，蔫成一*摊*',
};

export const TXT = {
  repeat: '还是不行……更怪了',
  /** 第一次进门诊，老教练当面一句（规则只说一次） */
  rule: '拿不准就问*平板*',
  keeper: '去拿你要的',
  keeperFirst: '先到窗口说一声',
  ok: ['好多了！', '我试试看', '谢谢！', '这就对了'],
  physio: '躺一会儿舒服多了',
  lesson: '好，我去后院上课',
  rest: '那我回家歇两天',
  stringer: '拍子给你，我等着',
  /** 治好了第二天道谢 */
  thanks: (c: { id: string }) => THANKS[c.id] ?? '打得顺多了',
  better: '打得顺多了',
  /** 又犯了 / 带新毛病来 / 上下一次课：他进门那一句（上回在这儿看的 back） */
  back: (why: 'relapse' | 'new' | 'course', c: { id: string }, back?: Back) =>
    why === 'relapse'
      ? (RELAPSE[c.id] ?? '又犯了')
      : why === 'course'
        ? '我来上*下一次*课'
        : back
          ? '又是我，这回是*别的*毛病'
          : '我又来了',
  /** 治不了（纯层的 need）：外科医生、老教练当面一句 */
  need: { film: '*片子*呢？', bed: '今天开过一台了，*恢复床*有人', yard: '后院有人在*上课*' },
  /** 手术做完：上二楼恢复床躺一晚；第二天出院 */
  recover: '我在二楼*躺一晚*',
  discharge: '睡了一觉，好了！',
  urgent: { flat: '（卷成一卷，*扁*的）', heat: '头好烫……', cramp: '腿抽筋了！' } as Record<UrgentKind, string>,
  aidOk: '噗——',
  aidDone: '鼓回来了，谢谢！',
  aidLost: '他折成纸飞机飞回家了',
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

// ── 名字（东西、查法、给法；不写治什么） ─────────────────────────────────────────

export const ITEM_NAME: Record<Item, string> = {
  grip: '手胶',
  cover: '拍套',
  top: '陀螺',
  plugs: '耳塞',
  shades: '墨镜',
  mask: '口罩',
  cookie: '饼干',
  banana: '闪电香蕉',
  icecover: '冰镇拍套',
  pump: '打气筒',
  // 旧货架上的（旧的货架那一幕还在用）
  string: '线',
  damp: '避震器',
  sleeve: '护肘',
  tape: '肌贴',
  wrap: '护腕',
  ice: '冰袋',
  salts: '电解质',
  towel: '毛巾',
};

export const PROBE_NAME: Record<ProbeId, string> = {
  talk: '他的原话',
  look: '看到的样子',
  zoom: '推近看到的',
  video: '看他打球',
  fit: '跑步机的屏',
  check: '拍子检查单',
  xray: 'X 光片',
};

/** 平板说的下一步（只说去哪查，不说是什么、给什么） */
export function tabletNext(p: ProbeId): string {
  const t: Record<ProbeId, string> = {
    talk: '先问问他哪儿不对',
    look: '先好好*看看*他',
    zoom: '凑近点，*推近*看看',
    video: '带他去*后院*打几球',
    fit: '带他去*体能室*跑一跑',
    check: '去*穿线间*查查拍子',
    xray: '去*影像室*照一张',
  };
  return t[p];
}

/** 查够了：平板只说这一句，不说是什么、给什么（用户 2026-11-29 定） */
export const TABLET_SETTLED = '查得差不多了，该你拿主意了';

/** 给法的名字（完成小块、复诊纸上的"上回：…"） */
export const GIVE_NAME: Readonly<Record<CureId, string>> = Object.fromEntries(CURES.map((c) => [c.id, c.name]));

export const TEST_NAME: Record<RoomTest, string> = { video: '后院', fit: '体能', check: '查拍子', xray: 'X 光' };
export const RING = {
  talk: '对话',
  look: '看',
  test: '测',
  give: '给',
  home: '让他走',
  bed: '理疗床',
  icepack: '冰敷',
  pat: '拍背',
  lesson: '上课',
  say: '说一句',
  surgery: '手术',
  quiet: '安静室',
  yes: '好',
  no: '不用',
};

/** 完成那一下的标题（lead 定：一律"看完了"，给对给错都一样——第 0 条） */
export const CHEER_TITLE = '看完了';

/** 房间的名字（扩建图纸上的卡；不写治什么） */
export const ROOM_NAME: Record<RoomKind | 'floor2', string> = {
  xray: '影像室',
  kitchen: '小厨房',
  quiet: '安静室',
  surgery: '手术室',
  floor2: '加盖二楼',
};

/** 小厨房现做的三样（递东西时手里那样东西的样子借货架上的） */
export const KITCHEN_ITEM: Record<string, Item> = { lemonade: 'icecover', homebanana: 'banana', homecookie: 'cookie' };
export const KITCHEN_NAME: Record<string, string> = {
  lemonade: '冰镇柠檬水',
  homebanana: '现做闪电香蕉',
  homecookie: '现烤饼干',
};

/** 总监当面说的那一句（治法"说一句"） */
export const SAY_LINE = '晚上别抱手机，*抱着拍子*睡';

/** 外科医生、回家的转场 */
export const SURGEON = {
  ask: '开吗？',
  empty: '打开……什么也*没有*',
  done: '取出来了',
  botched: '没取干净',
};
/** 回家睡觉的黑幕上那一行（只写第几天，不写玩法） */
export const dayTitle = (day: number) => `第 ${day} 天`;

// ── 旧几幕还在用的（stages.ts 的录像、跑步机；INTEG 换成新事实以后删） ──
/** @deprecated 旧录像那一幕：慢放看到的 */
export const SWING_FACT: Record<SwingClue, string> = {
  shake: '慢放：*手腕*一甩一甩',
  clench: '慢放：握拍的*指节*发白',
  float: '慢放：拍面朝天，球往上*飘*',
  brush: '慢放：拍头甩得*飞快*',
  ok: '慢放：挥得很*顺*',
  frame: '慢放：球擦在*拍框*上',
};
/** @deprecated 旧跑步机那一幕：心率屏上的读数 */
export const FIT_CURVE = {
  steady: { peak: 134, kind: 'steady' as const },
  drift: { peak: 168, kind: 'drift' as const },
  spike: { peak: 184, kind: 'spike' as const },
};
/** @deprecated 旧录像那一幕只认 SwingClue：新的事实（VIDEO_FACT）它画不出来，先都当"挥得顺"（INTEG 换成后院那一幕） */
export const oldSwing = (_c: CaseCore): SwingClue => 'ok';
/** @deprecated 旧跑步机那一幕只认 FitClue（心率线的走法）；屏上那句用 FIT_FACT */
export const oldFit = (c: CaseCore): FitClue =>
  c.facts.fit === 'ok' ? 'steady' : c.facts.fit === 'spinrun' ? 'spike' : 'drift';
/** @deprecated 旧圆环用的五样（Probe）：同 PROBE_NAME */
export const OLD_PROBE_NAME: Record<Probe, string> = PROBE_NAME;
/** 后院看他打球那一句（按 video 事实键） */
export const videoFact = (c: CaseCore) => VIDEO_FACT[c.facts.video] ?? '挥得很顺';
