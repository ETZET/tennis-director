// 前台一班的台词（demo 先中文；以后进 i18n 键值表）。人当场说的一句（≤ 16 字，*词* 标红一个）；不写他要什么——要什么从样子看。
import type { Give, LostKind, Need } from '../../clubsite/game/front';

/** 他来柜台前的那一句（对话那一下）：冒汗的和拿空瓶的说的一样（都"刚打完球"），要看 */
export const TALK: Record<Need, string[]> = {
  sign: ['早！今天打两盘', '约了球友八点', '今天风不大，好打'],
  towel: ['刚打完一场，热死了', '早上练了一个钟头'],
  water: ['刚打完一场，热死了', '早上练了一个钟头'],
  bag: ['下午的飞机，先打一场', '刚下车，先报个到'],
  book: ['现在有场吗？', '想打一个钟头'],
  lost: ['我昨天落了东西'],
};
export const LOST_NAME: Record<LostKind, string> = { cap: '帽子', cover: '拍套', band: '护腕' };
export const lostLine = (k: LostKind) => `我昨天落了*${LOST_NAME[k]}*`;

/** 递对了 */
export const THANKS: Record<Give, string> = {
  towel: '正要这个，*毛巾*',
  cup: '*水*！救命了',
  claim: '好，下午来*取*',
  court: '好嘞，我们去了',
  lost: '就是它！',
};

export const TXT = {
  wrong: '……',
  /** 签了到就走（他要的没拿到）：不说要的是什么 */
  signedSad: '……那我进去了',
  signed: '谢了',
  scanner: '嘀',
  letGo: '那我自己签了',
  selfSign: '算了，我自己签',
  /** 前台的老员工：规则只说一次 */
  rule: '来的人要什么，*看*他就知道',
  clerkIdle: '高峰在早上七点',
  noLoose: '架子上没东西要放',
  noBook: '没人要订场呀',
  mentorAsk: '我带个新人顶前台？',
  mentorYes: '明早他就来',
  mentorNo: '那下回再说',
  staffOn: '员工上岗',
  courtFee: '订场',
};

/** 熟练了老员工当面送的东西（一句话说能干什么） */
export const GIFT: Record<string, string> = {
  scanner: '这把*扫码枪*给你',
  'name-memory': '常来的人*记着*点',
  kiosk: '门口装了台*签到机*',
  'towel-cart': '换了辆*大毛巾车*',
  'cold-towel': '柜子里有*冰毛巾*了',
  'towel-rack': '边上放了个*毛巾架*',
};

/** 第二天来找总监的那一句 */
export const NEXT_SAY: Record<string, string> = {
  good: '昨天真快，我叫了*球友*',
  towel: '昨天湿着打了一场',
  water: '昨天渴了一上午',
  bag: '昨天箱子没人*收*',
  book: '昨天没订上*场*',
  lost: '我的东西还没*找着*',
  clash: '昨天那块场*有人*了',
  misfit: '昨天那块场*不对*啊',
  sign: '昨天还是我*自己签*的',
  loose: '我的箱子扔在*柜台边*上',
};

/** 收货单上那一行的称呼（演员表里没有名字的人） */
export const NAMELESS = ['陈先生', '林太太', '老周', '安娜', '小马', '罗先生', '苏女士', '大卫', '方阿姨', '凯文'];

export const RING = { talk: '对话', look: '看', sign: '签', give: '给', go: '让他走', yes: '好', no: '不用' };
export const STATION = { towels: '毛巾', water: '接水', book: '订场', rack: '寄存', lost: '失物' };
