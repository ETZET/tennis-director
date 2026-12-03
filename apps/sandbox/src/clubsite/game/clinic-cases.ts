// 球员门诊的病例表（纯数据）。
//
// 分三段：
//   一、**结构**（引擎只认这一段，换病例表不用动引擎）：查法 ProbeId（一样查法 = 一间房 + 一台机器）、治法 CureDef（保守 / 根治、诊费、要哪间房）、
//       一个病例 CaseCore = 主诉、每样查法给的事实、对的治法（保守 / 根治 / 别的保守）、给错了的样子、简单 / 复杂、会不会回来、疗程、建了什么房更常来。
//       谜的规矩（docs/design/clinic.md 第 4.2 节）写成对**任何病例表**都成立的检查：clinic-rules.ts 的 checkTable。
//   二、**内容**：用户 2026-12-01 定的十个病例（五对长得像的）+ 急的"纸片人"（docs/lab/2026-12-01-clinic-demo/cases.md）。
//       假医学（clinic.md 第 4.5 节）：不用真实的医学常识，搞怪、自洽，只靠四条门诊常识串起来（保守的会回来、改动作和手术断根；
//       拍子有点像主人；X 光看得见多出来的东西；给错了不伤人、只会更怪）。
//   三、**旧演出的词**（stages.ts、clubgame/portrait.ts、index.ts 还在用；INTEG 换成 looks.ts 以后删）。
//
// 谜的形状（单测守着，clinic-rules.ts）：主诉 = 一对长得像的（头顶冒烟 / 老听见出界 / 拍子放不下来 / 胳膊画圈 / 打两局就瘫）。
//   - 看（全身像）只看全身读得出的；推近那一处（耳朵、脸、胸口、手肘……）才看得清的是另一样查法 zoom（不用走，但得知道往哪看）。
//   - 第 2 轮（用户定"混着来"）：**简单的病读得出就分得开**——瘫那一对（新球过敏 / 电量不足，两个都简单）原话一样，全身像一眼分得开。
//     **复杂的病（开会、小裁判、肘里的球、拍子认主）和它那一对里的简单邻居是陷阱**：原话一样、全身像一样（只画这一对共有的样子）。
//       出界、画圈：推近一处就分得开（耳朵的梯子 / 脸上的格子眼；手肘的网球 / 脸上转的眼睛），也可以去房间；
//       冒烟、粘手：推近也没用，**要去房间**（冒烟：查拍子 / 后院 / X 光；粘手：查拍子 / 后院）。
//     四组陷阱要去的房间不一样：没有哪一间房能把四组都分开。
//   - X 光只看得见多出来的东西（开会的小人、耳朵里的小裁判、肘里的球），别的片子都是空的。

// ═══ 一、结构（引擎认的） ═══════════════════════════════════════════════════════

/**
 * 能建的房间（clinic-build.ts 管价钱和楼层）：1F 两间空房三选二（影像室 / 小厨房 / 安静室），二楼手术室。
 *   xray 影像室（X 光，手术的前一步）· kitchen 小厨房（自己做吃的保守药，比货架上的管得久）· quiet 安静室（开会 / 鹰眼 / 小裁判最管用的保守）· surgery 手术室
 */
export type RoomKind = 'xray' | 'surgery' | 'kitchen' | 'quiet';
export const ROOM_KINDS: readonly RoomKind[] = ['xray', 'kitchen', 'quiet', 'surgery'];

/**
 * 查法（引擎认得的全部）：对话、看（正面全身像）、推近（全身像里点一处推近看）不用走；看他打球（后院）、跑步机（体能室）、查拍子（穿线间）开局就有；
 * X 光要影像室。每样查法给一条事实（病例表里的键，演出层按键画 / 写字）
 */
export type ProbeId = 'talk' | 'look' | 'zoom' | 'video' | 'fit' | 'check' | 'xray';
export const PROBE_IDS: readonly ProbeId[] = ['talk', 'look', 'zoom', 'video', 'fit', 'check', 'xray'];
/** 不用走路、不用推近的两样（对话、看全身）："不走路能猜个大概" */
export const WALK_FREE: readonly ProbeId[] = ['talk', 'look'];
/** 再查一样（推近 + 几个房间）：平板说下一步时在这里面挑 */
export type TestId = Exclude<ProbeId, 'talk' | 'look'>;
export const TEST_IDS: readonly TestId[] = ['zoom', 'video', 'fit', 'check', 'xray'];
/** 要带他去房间的几样（谜的规矩 3 只数房间：推近不算一间房） */
export type RoomTest = Exclude<TestId, 'zoom'>;
export const ROOM_TESTS: readonly RoomTest[] = ['video', 'fit', 'check', 'xray'];
/** 查法要的房间：null = 开局就有 */
export const PROBE_ROOM: Readonly<Record<ProbeId, RoomKind | null>> = {
  talk: null,
  look: null,
  zoom: null,
  video: null,
  fit: null,
  check: null,
  xray: 'xray',
};

/** 治法的 id 由病例表的治法表（CURES）定 */
export type CureId = string;
/** 保守（当场好，便宜；病根还在的过几天回来）/ 根治（贵、要时间，不再犯同一个毛病） */
export type CureKind = 'quick' | 'root';
/**
 * 怎么给：穿线机 / 装到拍子上 / 交到他手上 / 理疗床 / 说一句 / 后院改技术动作 / 手术台 /
 * 小厨房做了递给他 / 带他进安静室关一会儿
 */
export type GiveHow = 'stringer' | 'racket' | 'hand' | 'bed' | 'say' | 'yard' | 'surgery' | 'kitchen' | 'quiet';
/** 这样给之前这一位得先查过哪一样（外科医生不看片子不开刀："片子呢？"） */
export const HOW_NEEDS: Readonly<Partial<Record<GiveHow, ProbeId>>> = { surgery: 'xray' };
export interface CureDef {
  id: CureId;
  /** 名字（日志、复诊纸；不上按钮） */
  name: string;
  how: GiveHow;
  kind: CureKind;
  /** 东西 / 手艺的钱（加在诊费上；疗程的每一次都收） */
  fee: number;
  /** 要的房间（没建 = 圆环里不出这一格）；null = 开局就有 */
  room: RoomKind | null;
  /** 货架上的哪一样（递东西的那几样） */
  item?: ShelfItem;
  /** 给错了一定伤人，不管病例表里写没写（假医学：现在没有这样的，门诊常识 4"给错了不伤人"） */
  risky?: boolean;
  /**
   * 用坏了的样子（第 4 轮，judge-r2"规则是读出来的"）：这一样管完了、他同一个毛病又犯了回来时，身上带着的那样用坏的东西
   * （键；ART-3 照它在全身像上画，looks.ts 的 worn）。又犯了的人不再说"撑了几天"，让玩家看他身上的东西自己推。
   * 每一样治法都有（根治没做成又回来的也有：松了的绷带、皱了的动作纸条……）。键的意思见 wornOf
   */
  worn: string;
}

/** 一个病例（引擎只读这些字段） */
export interface CaseCore {
  id: string;
  /** 主诉：他来是因为哪一种毛病（一对长得像的共用一个）。同一主诉的病例互相是对手（谜就在这几个里猜） */
  complaint: string;
  /** 每样查法给的事实（键；一样的键 = 查着一样）。对话 = 原话，看 = 全身像，推近 = 推近才看清的，X 光 = 片子上的东西 */
  facts: Readonly<Record<ProbeId, string>>;
  /** 对的治法：保守的一样、根治的一样，至少有一样 */
  quick?: CureId;
  root?: CureId;
  /** 别的保守治法（要别的房间 / 别的东西）→ 管几天（过几天同一个毛病回来） */
  alt?: Readonly<Record<CureId, number>>;
  /** 给错了的后果：给了这几样会把人弄伤（假医学里没有：门诊常识 4） */
  harm?: readonly CureId[];
  /** 给错了某一样以后他回来时的样子（键；looks.ts 画复诊的样子、复诊纸）。不填 = 只是"没好" */
  worse?: Readonly<Record<CureId, string>>;
  /** 简单（对话 + 看，或者再去一间房就分得开；保守 / 根治都便宜）/ 复杂（要 X 光或两三间房；根治要改动作 / 手术；一位顶两位的时间） */
  complex: boolean;
  /** 主保守治法（quick）治好以后过几天同一个毛病回来（不填 = 不回来） */
  relapse?: number;
  /** 根治是后院改动作时要来几次（疗程，2–3）；不填 = 1 次 */
  sessions?: number;
  /** 建了这几间房以后来得更常（"听说你们能开刀"） */
  draws?: readonly RoomKind[];
  /** 真正的原因（一句：复诊揭晓、日志） */
  cause: string;
  /** 经验（≤ 14 字，见分晓以后记在小黑板上） */
  lesson: string;
}

/** 病例对不对：给的是它的保守、根治或别的保守里的一样 */
export const isRight = (c: CaseCore, cure: CureId) => cure === c.quick || cure === c.root || (!!c.alt && cure in c.alt);
/** 病例对的治法（主保守在前，根治，再别的保守） */
export const rightCures = (c: CaseCore): CureId[] =>
  [c.quick, c.root, ...Object.keys(c.alt ?? {})].filter((x): x is CureId => !!x);
/** 这一样（对的保守）管几天：过几天同一个毛病回来；根治、不会回来的 = undefined */
export function relapseOf(c: CaseCore, cure: CureId): number | undefined {
  if (c.alt && cure in c.alt) return c.alt[cure];
  if (cure === c.quick) return c.relapse;
  return undefined;
}

// ═══ 二、内容（用户 2026-12-01 定的十个病例） ═══════════════════════════════════════

/** 器材库里的东西：A 拍子用的、B 戴的、C 吃的、冰柜、墙上（急的才用） */
export type ShelfItem =
  | 'grip'
  | 'cover'
  | 'top'
  | 'plugs'
  | 'shades'
  | 'mask'
  | 'cookie'
  | 'banana'
  | 'icecover'
  | 'pump';
export const SHELF_ITEMS: readonly ShelfItem[] = [
  'grip',
  'cover',
  'top',
  'plugs',
  'shades',
  'mask',
  'cookie',
  'banana',
  'icecover',
  'pump',
];
/** 器材手册上一行一样：东西、在哪、规格（明码：东西本身的事实，不写治什么） */
export const SHELF: Record<ShelfItem, string> = {
  grip: 'A1',
  cover: 'A2',
  top: 'A3',
  plugs: 'B1',
  shades: 'B2',
  mask: 'B3',
  cookie: 'C1',
  banana: 'C2',
  icecover: '冰柜',
  pump: '墙上',
};
export const SPEC: Record<ShelfItem, string> = {
  grip: '0.6 毫米',
  cover: '均码',
  top: '逆时针',
  plugs: '一对',
  shades: '不回放',
  mask: '防绒',
  cookie: '网球纹',
  banana: '220 伏',
  icecover: '−18 ℃',
  pump: '8 个气压',
};

/**
 * 诊费（看了就收，理疗、说一句也收）：简单的 50、复杂的 80（复杂的一位顶两位的时间）。支票 = 诊费 + 东西 / 手艺的钱（CureDef.fee）。
 * 第 3 轮（judge-r1 的修改单"钱放进同一个量级"）：一位 100–300——简单 + 货架上的 / 理疗床 / 一句话 100–120，复杂 + 保守 130–140，
 * 小厨房 / 安静室 130–180，换手胶 120，后院一次课 130–160（疗程每次都收），手术 300；房间 800–1200、二楼 1500（clinic-build.ts）。熟练第 2 档诊费 ×1.5。
 */
export const BASE_FEE = 50;
export const COMPLEX_FEE = 80;
/** 这一位的诊费 */
export const visitFee = (c: { complex: boolean }) => (c.complex ? COMPLEX_FEE : BASE_FEE);
/**
 * demo 里保守治疗管几天（第 3 轮：固定 2 天回来"又犯"，3 天的 demo 里碰得到）；小厨房 / 安静室的"管得久"= 4 天；
 * 理疗床冰敷当场好、管得短 = 1 天
 */
export const QUICK_DAYS = 2;
export const LONG_DAYS = 4;
export const SHORT_DAYS = 1;

/** 治法表（CURES 的 id 就是给法） */
export const CURES: readonly CureDef[] = [
  // A 架：拍子用的
  { id: 'grip', name: '换新手胶', how: 'stringer', kind: 'root', fee: 70, room: null, item: 'grip', worn: 'grip-peel' },
  { id: 'cover', name: '新拍套', how: 'racket', kind: 'quick', fee: 50, room: null, item: 'cover', worn: 'cover-flat' },
  { id: 'top', name: '倒转陀螺', how: 'hand', kind: 'quick', fee: 50, room: null, item: 'top', worn: 'top-stuck' },
  // B 架：戴的
  { id: 'plugs', name: '耳塞', how: 'hand', kind: 'quick', fee: 50, room: null, item: 'plugs', worn: 'plugs-wet' },
  {
    id: 'shades',
    name: '不回放墨镜',
    how: 'hand',
    kind: 'quick',
    fee: 60,
    room: null,
    item: 'shades',
    worn: 'shades-cracked',
  },
  { id: 'mask', name: '防绒口罩', how: 'hand', kind: 'quick', fee: 50, room: null, item: 'mask', worn: 'mask-fuzzed' },
  // C 架：吃的
  {
    id: 'cookie',
    name: '饼干',
    how: 'hand',
    kind: 'quick',
    fee: 50,
    room: null,
    item: 'cookie',
    worn: 'cookie-crumbs',
  },
  {
    id: 'banana',
    name: '闪电香蕉',
    how: 'hand',
    kind: 'quick',
    fee: 50,
    room: null,
    item: 'banana',
    worn: 'banana-peel',
  },
  // 冰柜
  {
    id: 'icecover',
    name: '冰镇拍套',
    how: 'hand',
    kind: 'quick',
    fee: 60,
    room: null,
    item: 'icecover',
    worn: 'icecover-puddle',
  },
  // 理疗床
  { id: 'icepack', name: '理疗床冰敷', how: 'bed', kind: 'quick', fee: 50, room: null, worn: 'icepack-soft' },
  { id: 'pat', name: '倒着拍拍背', how: 'bed', kind: 'quick', fee: 50, room: null, worn: 'pat-handprint' },
  // 后院改动作（疗程：每一次都收）、说一句、手术
  { id: 'lesson', name: '后院上课', how: 'yard', kind: 'root', fee: 80, room: null, worn: 'lesson-note' },
  { id: 'bedtime', name: '"抱着拍子睡"', how: 'say', kind: 'root', fee: 50, room: null, worn: 'phone-cheek' },
  { id: 'surgery', name: '手术', how: 'surgery', kind: 'root', fee: 220, room: 'surgery', worn: 'bandage-loose' },
  // 小厨房（自己做，比货架上的管得久，不用货架上那一样）
  { id: 'lemonade', name: '冰镇柠檬水', how: 'kitchen', kind: 'quick', fee: 80, room: 'kitchen', worn: 'lemon-cup' },
  {
    id: 'homebanana',
    name: '现做闪电香蕉',
    how: 'kitchen',
    kind: 'quick',
    fee: 80,
    room: 'kitchen',
    worn: 'foil-peel',
  },
  { id: 'homecookie', name: '现烤饼干', how: 'kitchen', kind: 'quick', fee: 80, room: 'kitchen', worn: 'cookie-bag' },
  // 安静室（关一会儿：小人睡着了、裁判下班了）
  { id: 'quiet', name: '安静室', how: 'quiet', kind: 'quick', fee: 100, room: 'quiet', worn: 'quiet-tag' },
];
export const CURE_BY_ID: Readonly<Record<CureId, CureDef>> = Object.fromEntries(CURES.map((c) => [c.id, c]));
/**
 * 又犯了回来时他身上那样用坏的东西（键，见 CureDef.worn；ART-3 画、PLAY-3 接 return / arrive 事件的 worn）：
 *   cover-flat 瘪了的拍套 · top-stuck 倒着转不动的陀螺 · plugs-wet 湿了的耳塞 · shades-cracked 裂了的不回放墨镜 ·
 *   mask-fuzzed 绒毛钻透、起了球的口罩 · cookie-crumbs 掉了一半的饼干渣 · banana-peel 口袋上挂的香蕉皮 ·
 *   icecover-puddle 化成一滩水的冰镇拍套 · icepack-soft 化软了的冰袋 · pat-handprint 背上淡了的倒着的手印 ·
 *   lemon-cup 喝空了、吸管咬扁的柠檬水杯 · foil-peel 锡纸包着的香蕉皮 · cookie-bag 空了的饼干纸袋 · quiet-tag 歪了的安静室"嘘"挂牌；
 *   根治没做成又回来的：grip-peel 翘起来的新手胶 · lesson-note 皱了的动作纸条 · phone-cheek 脸上压出的手机印 · bandage-loose 松了的绷带
 */
export const wornOf = (cure: CureId): string | undefined => CURE_BY_ID[cure]?.worn;
/** 货架上的东西 → 给法 */
export const CURE_OF_ITEM: Partial<Record<ShelfItem, CureId>> = Object.fromEntries(
  CURES.filter((c) => c.item).map((c) => [c.item, c.id]),
);

/** 拍子的怪样子（拍子有点像主人：门诊常识 2）：拍线烤焦卷着 / 手胶滴蜂蜜 + 一只蜜蜂 / 拍子在哭 / 全是新球绒毛 */
export type RacketOdd = 'burnt' | 'honey' | 'cry' | 'fluff';

/** 拍子上查得到的（穿线间：磅数、线、线的样子、握把、避震器、拍框、怪样子） */
export interface RacketFacts {
  lbs: number;
  str: 'poly' | 'multi';
  wear: 'new' | 'old' | 'fray' | 'snapMid' | 'snapEdge';
  grip: 'ok' | 'small';
  damp: boolean;
  frame: 'ok' | 'scuffed';
  /** 拍子跟着主人怪（没有 = 正常的拍子） */
  odd?: RacketOdd;
}

/** 一个病例：结构那一段 + 名字和他的拍子 */
export interface CaseDef extends CaseCore {
  /** 病名（日志、cases-art.md；不上界面：第 0 条） */
  name: string;
  /** 他的拍子（查拍子那一幕、全身像手里那把） */
  racket: RacketFacts;
}

/** 拍子都差不多（门诊的病不在磅数上），怪不怪看 odd */
const R = (odd?: RacketOdd, o: Partial<RacketFacts> = {}): RacketFacts => ({
  lbs: 54,
  str: 'multi',
  wear: 'new',
  grip: 'ok',
  damp: true,
  frame: 'ok',
  ...(odd ? { odd } : {}),
  ...o,
});

/**
 * 十个病例（五对）。facts 的键（演出层按键画 / 写字，looks.ts 和 text.ts 有对照）：
 *   talk 原话 · look 全身像读得出的 · zoom 推近才看清的（none = 推近也没多看出什么）· video 后院看他打球 ·
 *   fit 跑步机 · check 查拍子 · xray 片子（clear = 没东西）
 */
export const CASES: readonly CaseDef[] = [
  // ── 第一对：头顶冒烟（陷阱：原话一样、全身一样、推近也一样；查拍子 / 后院 / X 光分得开） ──
  {
    id: 'overheat',
    name: '发球过热',
    complaint: 'smoke',
    facts: {
      talk: 'smoke',
      look: 'smoke',
      zoom: 'none',
      video: 'sparks',
      fit: 'ok',
      check: 'burnt',
      xray: 'clear',
    },
    quick: 'icecover',
    alt: { icepack: SHORT_DAYS, lemonade: LONG_DAYS },
    root: 'lesson',
    relapse: QUICK_DAYS,
    sessions: 2,
    worse: { banana: 'kettle' },
    complex: false,
    draws: ['kitchen'],
    racket: R('burnt', { str: 'poly' }),
    cause: '发球的劲儿刹不住，把手烧热了',
    lesson: '冒烟、手发红：先冰一冰',
  },
  {
    id: 'meeting',
    name: '脑子里在开会',
    complaint: 'smoke',
    facts: {
      talk: 'smoke',
      look: 'smoke',
      zoom: 'none',
      video: 'freeze',
      fit: 'ok',
      check: 'ok',
      xray: 'meeting',
    },
    quick: 'plugs',
    alt: { quiet: LONG_DAYS },
    root: 'surgery',
    relapse: QUICK_DAYS,
    worse: { lesson: 'cloud' },
    complex: true,
    draws: ['surgery', 'quiet'],
    racket: R(),
    cause: '脑袋里坐了三个小人在开会',
    lesson: '冒烟、耳朵里吵：塞耳塞',
  },
  // ── 第二对：老听见"出界！"（陷阱：原话一样、全身一样；推近耳朵 / 脸、后院、X 光分得开） ──
  {
    id: 'referee',
    name: '耳朵里住了个小裁判',
    complaint: 'out',
    facts: { talk: 'out', look: 'listen', zoom: 'ladder', video: 'ears', fit: 'ok', check: 'ok', xray: 'referee' },
    quick: 'cookie',
    alt: { homecookie: LONG_DAYS, quiet: LONG_DAYS },
    root: 'surgery',
    relapse: QUICK_DAYS,
    worse: { shades: 'refShades' },
    complex: true,
    draws: ['surgery', 'quiet'],
    racket: R(),
    cause: '耳道里搭了把裁判椅，住了个小裁判',
    lesson: '耳朵口有梯子：饼干引出来',
  },
  {
    id: 'hawkeye',
    name: '鹰眼焦虑',
    complaint: 'out',
    facts: {
      talk: 'out',
      look: 'listen',
      zoom: 'checker',
      video: 'replay',
      fit: 'ok',
      check: 'ok',
      xray: 'clear',
    },
    quick: 'shades',
    alt: { quiet: LONG_DAYS },
    root: 'lesson',
    relapse: QUICK_DAYS,
    sessions: 2,
    worse: { surgery: 'empty' },
    complex: false,
    draws: ['quiet'],
    racket: R(),
    cause: '回放看多了，眼睛自己在回放',
    lesson: '格子眼：不回放墨镜',
  },
  // ── 第三对：拍子放不下来（陷阱：原话一样、全身一样、推近也一样；查拍子 / 后院分得开：拍子有点像主人） ──
  {
    id: 'honey',
    name: '蜂蜜手胶',
    complaint: 'stuck',
    facts: {
      talk: 'morning',
      look: 'stuck',
      zoom: 'none',
      video: 'shakeoff',
      fit: 'ok',
      check: 'honey',
      xray: 'clear',
    },
    root: 'grip',
    worse: { icecover: 'frozen' },
    complex: false,
    racket: R('honey'),
    cause: '手胶在往外冒蜂蜜',
    lesson: '手指缝亮晶晶：换手胶',
  },
  {
    id: 'clingy',
    name: '拍子认主',
    complaint: 'stuck',
    facts: {
      talk: 'morning',
      look: 'stuck',
      zoom: 'none',
      video: 'dragged',
      fit: 'ok',
      check: 'crying',
      xray: 'clear',
    },
    quick: 'cover',
    root: 'lesson',
    relapse: QUICK_DAYS,
    sessions: 3,
    worse: { grip: 'glued' },
    complex: true,
    racket: R('cry'),
    cause: '拍子舍不得他',
    lesson: '拍框上有脸：给它个拍套',
  },
  // ── 第四对：右胳膊停不下来地画圈（陷阱：原话一样、全身一样；推近手肘 / 脸、跑步机、X 光分得开） ──
  {
    id: 'topspin',
    name: '上旋过量',
    complaint: 'circle',
    facts: {
      talk: 'circle',
      look: 'circle',
      zoom: 'spin',
      video: 'orbit',
      fit: 'spinrun',
      check: 'ok',
      xray: 'clear',
    },
    quick: 'top',
    root: 'lesson',
    relapse: QUICK_DAYS,
    sessions: 2,
    worse: { pat: 'float' },
    complex: false,
    racket: R(undefined, { str: 'poly' }),
    cause: '上旋拉得太多，胳膊自己转起来了',
    lesson: '眼睛跟着转：倒转陀螺',
  },
  {
    id: 'elbowball',
    name: '肘里卡了颗球',
    complaint: 'circle',
    facts: {
      talk: 'circle',
      look: 'circle',
      zoom: 'ball',
      video: 'orbit',
      fit: 'ok',
      check: 'ok',
      xray: 'ball',
    },
    quick: 'pat',
    root: 'surgery',
    relapse: QUICK_DAYS,
    worse: { top: 'propeller' },
    complex: true,
    draws: ['surgery'],
    racket: R(),
    cause: '一颗网球钻进手肘里还在弹',
    lesson: '手肘一跳一跳：倒着拍背',
  },
  // ── 第五对：打两局就瘫（两个都简单：原话一样，全身像一眼分得开——红鼻头 + 绒疹 / 胸口的电池） ──
  {
    id: 'fuzz',
    name: '新球过敏',
    complaint: 'drain',
    facts: {
      talk: 'drain',
      look: 'nose-fuzz',
      zoom: 'none',
      video: 'droop',
      fit: 'sneeze',
      check: 'fluff',
      xray: 'clear',
    },
    quick: 'mask',
    root: 'lesson',
    relapse: QUICK_DAYS,
    sessions: 3,
    worse: { banana: 'fluffFloor' },
    complex: false,
    racket: R('fluff'),
    cause: '一闻新球的绒毛就没劲',
    lesson: '鼻子红、起黄疹：戴口罩',
  },
  {
    id: 'battery',
    name: '电量不足',
    complaint: 'drain',
    facts: {
      talk: 'drain',
      look: 'battery',
      zoom: 'none',
      video: 'droop',
      fit: 'lowbatt',
      check: 'ok',
      xray: 'clear',
    },
    quick: 'banana',
    alt: { homebanana: LONG_DAYS },
    root: 'bedtime',
    relapse: QUICK_DAYS,
    worse: { mask: 'puddle' },
    complex: false,
    draws: ['kitchen'],
    racket: R(),
    cause: '晚上抱着手机睡，没充上电',
    lesson: '胸口闪红灯：闪电香蕉',
  },
];

export const CASE_BY_ID: Readonly<Record<string, CaseDef>> = Object.fromEntries(CASES.map((c) => [c.id, c]));
/** 主诉（一对长得像的）的 id，按表里的先后 */
export const COMPLAINTS: readonly string[] = [...new Set(CASES.map((c) => c.complaint))];

/** 一个病例某一样查法看到的（比较用的键） */
export function probeKey(c: CaseCore, p: ProbeId): string {
  return c.facts[p];
}

/** 这一次来查得到的拍子（磅数有 ±1 的出入）。演出层画拍子用 */
export function racketFor(c: CaseDef, r: () => number): RacketFacts {
  return { ...c.racket, lbs: c.racket.lbs + Math.floor(r() * 3) - 1 };
}

// ── 急的：被一记大力发球砸成纸片人，卷成一卷扛进来（头上一条在掉的条）：拿打气筒打回来 + 理疗床上拍一拍抖平 ──
/** 急的那几步：货架上的东西或者理疗床 */
export type AidStep = Item | 'bed';
export interface UrgentDef {
  kind: UrgentKind;
  /** 要做的几步（都做到才算；flat 按先后：先打气再拍平） */
  needs: readonly AidStep[];
  /** 条从满到空多少游戏分钟（≈ 真实秒） */
  minutes: number;
  /** 要按先后做 */
  ordered?: boolean;
}
export const URGENT: Record<UrgentKind, UrgentDef> = {
  flat: { kind: 'flat', needs: ['pump', 'bed'], minutes: 150, ordered: true },
  // 旧的两种（INTEG 换掉旧演出以后删）：现在不会来
  heat: { kind: 'heat', needs: ['ice', 'salts'], minutes: 150 },
  cramp: { kind: 'cramp', needs: ['salts', 'ice'], minutes: 150 },
};

// ═══ 三、旧演出的词（stages.ts、clubgame/portrait.ts、clubgame/clinic/index.ts 还在用；INTEG 换成 looks.ts 以后删） ═══

/** @deprecated 急的种类：现在只来 flat（纸片人）；heat / cramp 是旧演出认得的 */
export type UrgentKind = 'flat' | 'heat' | 'cramp';
/** @deprecated 旧货架上的九样（旧的货架那一幕还摆着它们） */
export type OldItem = 'string' | 'damp' | 'grip' | 'sleeve' | 'tape' | 'wrap' | 'ice' | 'salts' | 'towel';
/** 东西：新货架上的（ShelfItem）+ 旧演出认得的 */
export type Item = ShelfItem | OldItem;
/** 器材手册上列的（新货架上的；打气筒在墙上） */
export const ITEMS: readonly ShelfItem[] = SHELF_ITEMS;
/** @deprecated 同 CURE_OF_ITEM（旧演出的名字） */
export const GIVE_OF_ITEM: Partial<Record<Item, CureId>> = CURE_OF_ITEM;
/** @deprecated 给法 = 治法 id */
export type Give = CureId;
export const GIVES: readonly CureId[] = CURES.map((c) => c.id);
export const isGive = (x: string): x is Give => x in CURE_BY_ID;
export const GIVE_HOW: Readonly<Record<CureId, GiveHow>> = Object.fromEntries(CURES.map((c) => [c.id, c.how]));
export const GIVE_FEE: Readonly<Record<CureId, number>> = Object.fromEntries(CURES.map((c) => [c.id, c.fee]));
/** @deprecated 旧演出认得的三个房间（录像 / 体能 / 查拍子）。新代码用 RoomTest */
export type Test = 'video' | 'fit' | 'check';
export const TESTS: readonly Test[] = ['video', 'fit', 'check'];
/** @deprecated 旧演出认得的五样查法。新代码用 ProbeId */
export type Probe = 'talk' | 'look' | Test;
export const PROBES: readonly Probe[] = ['talk', 'look', 'video', 'fit', 'check'];
/** @deprecated 旧全身像的线索（clubgame/portrait.ts 的 clinicClues 认得的）；新的看 looks.ts */
export type LookTell = 'rub' | 'knuckle' | 'fray' | 'none' | 'nodamp' | 'snapped' | 'sweat' | 'red';
/** @deprecated 旧录像那一幕认得的挥拍 */
export type SwingClue = 'shake' | 'clench' | 'float' | 'brush' | 'ok' | 'frame';
/** @deprecated 旧跑步机那一幕认得的心率线 */
export type FitClue = 'steady' | 'drift' | 'spike';
