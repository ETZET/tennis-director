// 大脚怪 S 档玩法（docs/design/research-sneaky-sasquatch-shortlist.md）的纯数据层：契约。
// 冻结：改字段先改 docs/lab/2026-11-26-stier/README.md「契约」一节，再改这里。
// 纯：不 import three、DOM、画面那几层（check:deps 的 clubgame-is-pure）；只许 import clubsite/cast、clubsite/world.ts 和本目录。
// 状态是能 JSON 往返的普通对象；随机只用 rng.ts（种子 + 计数器在状态里）。

/** 八个岗位（八个场景的活）。S1 顶岗、S2 熟练都按它记 */
export type PostId = 'valet' | 'desk' | 'clay' | 'pickle' | 'plaza' | 'stadium' | 'courts' | 'food';
export const POSTS: readonly PostId[] = ['valet', 'desk', 'clay', 'pickle', 'plaza', 'stadium', 'courts', 'food'];
/** 岗位在哪个场景（clubwalk 的区域 id） */
export const POST_SCENE: Record<PostId, string> = {
  valet: 'clubpark',
  desk: 'clubdesk',
  clay: 'clubclay',
  pickle: 'clubpickle',
  plaza: 'clubplaza',
  stadium: 'clubstadium',
  courts: 'clubcourts',
  food: 'clubfood',
};

/** S1–S9；'clinic' = 球员门诊（分图里取代 S6 穿线台，CLINIC-PLAY 2026-11-29）；'front' = 前台一班的这一波人（分图里，DESK-VISTA 2026-11-29） */
export type FeatureId = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8' | 's9' | 'clinic' | 'front';

/**
 * 活的计数单位（S2 熟练按它数）。场景每干完一个单位报一次（host.chore）。
 * 一个单位 ≈ 一件"按一下就完"的活，或者持续的活干满一段（拖完一条、浇透一片）。
 */
export type ChoreKind =
  | 'valet.key' // 接一把钥匙 / 递一把钥匙
  | 'valet.bag' // 球包车送进门
  | 'desk.checkin' // 签到一个人
  | 'desk.towel' // 递一条毛巾
  | 'water.refill' // 换一个水桶（任何场景）
  | 'clay.drag' // 拖完一条（约 2 米宽的一趟）
  | 'clay.line' // 扫完一段线
  | 'clay.water' // 浇透一片
  | 'pickle.net' // 摇好一张网
  | 'pickle.balls' // 倒一篮散球
  | 'pickle.umbrella' // 撑一把伞
  | 'plaza.leaf' // 捞 / 扫一片叶子
  | 'plaza.flower' // 浇一盆花
  | 'stadium.sand' // 吹掉一片沙
  | 'stadium.line' // 补一段线
  | 'stadium.cups' // 收一摞杯子
  | 'stadium.net' // 赛前摇紧一张网（分图 main 的活，第 1 波加）
  | 'towel.cart' // 补满一辆毛巾车（分图 main 的活：歇脚、到达，第 1 波加）
  | 'courts.sand'
  | 'courts.squeegee'
  | 'courts.balls'
  | 'courts.machine' // 给发球机加一次球
  | 'food.serve' // 出一份餐
  | 'food.tray' // 收一个托盘 / 擦一张桌
  | 'food.trash' // 倒一次垃圾
  | 'food.stock'; // 补一次货

export interface Clock {
  /** 第几天（1 起） */
  day: number;
  /** 当天第几分钟（0..1440；6:00 = 360） */
  minute: number;
}

/** 因果日志一行（准则 3）："因为……所以……" */
export interface LogLine {
  day: number;
  minute: number;
  f: FeatureId | 'core';
  /** 机器读的键（测试、评判脚本按它找） */
  key: string;
  /** 给人看的一句（已经是玩家语言：中文；i18n 以后再拆） */
  text: string;
  /** 牵涉的人（cast 的 id） */
  who?: string;
  /** 俱乐部账的变化 */
  cash?: number;
  /** 好感变化（who 的） */
  favor?: number;
}

/** 今天的账（收盘结算卡一行一条；准则 5：每天收盘结算一次） */
export interface LedgerLine {
  f: FeatureId | 'core';
  key: string;
  text: string;
  amount: number;
}

/** 一行账的身份（发票上"这一项"）：玩法 + 机器键，例如 's1.shift.clay'。firstSeen / lastClose.fresh 用它 */
export const ledgerKey = (l: Pick<LedgerLine, 'f' | 'key'>) => `${l.f}.${l.key}`;

/** 领域事件（同步总线；演出只订阅，不改状态） */
export interface GameEvent {
  f: FeatureId | 'core';
  /** 例如 'shift-end'、'unlock'、'day-end' */
  type: string;
  data?: Record<string, unknown>;
}

export interface GameState {
  v: 1;
  seed: number;
  /** rng 的计数器（按流名） */
  rngN: Record<string, number>;
  clock: Clock;
  /** 俱乐部的账（和总监零用钱 cast.money 分开） */
  cash: number;
  /** 声望 0..100 */
  rep: number;
  /** 因果日志：最近 300 条 */
  log: LogLine[];
  /** 今天的账：收盘时结成一张卡，清空 */
  today: LedgerLine[];
  /**
   * 昨天收盘的结果（结算卡读它）。fresh = 这一天第一次出现在发票上的账目（ledgerKey），发票上那一行微微亮一下
   * （INTEG-2，review-3 第二节第 7 条：奖励项第一次出现时才露名字）。老存档没有 = 当作没有新的
   */
  lastClose: { day: number; lines: LedgerLine[]; total: number; rep: number; fresh?: string[] } | null;
  /** 每个账目（ledgerKey）第一次进账的那天：firstSeen 查它。老存档没有 = 从读档那天起记（INTEG-2 加的可选字段） */
  seen?: Record<string, number>;
  /** 各玩法自己的状态（类型在各自模块里，形状自己定，但要能 JSON 往返） */
  f: Partial<Record<FeatureId, unknown>>;
}

/** 营业时间（分钟）：6:00 开门，22:00 收盘 */
export const OPEN_MIN = 6 * 60;
export const CLOSE_MIN = 22 * 60;

/** 活的中文名（日志、卡片上给人看） */
export const CHORE_NAME: Record<ChoreKind, string> = {
  'valet.key': '接钥匙',
  'valet.bag': '送球包',
  'desk.checkin': '签到',
  'desk.towel': '递毛巾',
  'water.refill': '换水桶',
  'clay.drag': '拖场',
  'clay.line': '扫线',
  'clay.water': '浇水',
  'pickle.net': '摇网',
  'pickle.balls': '捡球',
  'pickle.umbrella': '撑伞',
  'plaza.leaf': '捞叶子',
  'plaza.flower': '浇花',
  'stadium.sand': '吹沙',
  'stadium.line': '补线',
  'stadium.cups': '收杯子',
  'stadium.net': '摇网',
  'towel.cart': '补毛巾',
  'courts.sand': '吹沙',
  'courts.squeegee': '刮水',
  'courts.balls': '捡球',
  'courts.machine': '加球',
  'food.serve': '出餐',
  'food.tray': '收托盘',
  'food.trash': '倒垃圾',
  'food.stock': '补货',
};
