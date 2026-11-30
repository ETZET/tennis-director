// S7 "他想做的事"的题库（大脚怪 8.1：吃某类东西几份、去某处待着、看某样东西；这里用俱乐部的地方和人当内容）。
// 纯数据：地方只写名字（place 键），坐标由演出层（clubwalk/game/wishes-places.ts）给；摊主、要认识的人写演员表 id。
// 谁想做什么按特质、喜好、身份加权挑（s7-wishes.ts 的 pickWish），不想做的（讨厌里有）不挑。
import type { CastPerson, Role, SceneId } from '../cast/types';

/** go 去某处待着 / see 去看某样东西 / eat 吃喝几份（要摊主在） / meet 认识一个人（要他在场） */
export type WishKind = 'go' | 'see' | 'eat' | 'meet';

export interface WishDef {
  id: string;
  kind: WishKind;
  /** 他说的那句（≤ 8 字：上方那行字一行放得下） */
  text: string;
  /** 卡上、头顶的图标（wishes-icons.ts 登记的 id） */
  icon: string;
  /** 地方（go / see） */
  place?: string;
  /** 摊主（eat）：他不在 / 被叫走 = 买不到 */
  stall?: string;
  /** 要认识的人（meet） */
  who?: string;
  /** 在哪个场景（他自己就在这里上班的不挑） */
  scene: SceneId;
  /** 圈满要多少：go / see / meet = 秒（他跟着你在那儿待的真实秒），eat = 份 */
  need: number;
  /** eat：每份多少钱（俱乐部的账：招待） */
  cost?: number;
  /** 做的时候他的姿势（clubsite/people 的 pose 名） */
  pose?: string;
  /** 特质加权 */
  traits?: Record<string, number>;
  /** 身份加权 */
  roles?: Partial<Record<Role, number>>;
  /** 喜好里有这些字 → 很想（+3） */
  likes?: RegExp;
  /** 讨厌里有这些字 → 不挑 */
  ban?: RegExp;
}

export const WISHES: readonly WishDef[] = [
  // ── 去某处待着 ──
  {
    id: 'pool',
    kind: 'go',
    text: '想去泳池边躺会儿',
    icon: 's7.pool',
    place: 'pool',
    scene: 'clubpool',
    need: 40,
    traits: { sporty: 1, tired: 1.5, cheerful: 0.5, snowbird: 1, vip: 0.5 },
    likes: /池|水|游|西瓜/,
    ban: /冷水|游泳/,
  },
  {
    id: 'lawn',
    kind: 'go',
    text: '想在大树下歇会儿',
    icon: 's7.tree',
    place: 'lawn',
    scene: 'clubcourts',
    need: 40,
    traits: { tired: 1.5, oldinjury: 1.5, shy: 0.5, oldguard: 0.5 },
    likes: /树|阴凉|安静/,
  },
  {
    id: 'golf',
    kind: 'go',
    text: '想去高尔夫池塘',
    icon: 's7.flag',
    place: 'golf',
    scene: 'clubgolf',
    need: 45,
    traits: { vip: 1.5, oldguard: 0.5, local: 0.5, focused: 0.5 },
    likes: /果岭|高尔夫|草/,
  },
  // ── 去看某样东西 ──
  {
    id: 'stadium',
    kind: 'see',
    text: '想看一场中心球场',
    icon: 's7.stadium',
    place: 'stadium',
    scene: 'clubstadium',
    need: 45,
    pose: 'clap',
    traits: { competitive: 1.5, star: 1, oldguard: 1, mentor: 0.5, curious: 0.5 },
    roles: { pro: 1, coach: 1, member: 0.5 },
    likes: /看台|比分|球/,
    ban: /看台|观众/,
  },
  {
    id: 'birds',
    kind: 'see',
    text: '想看喷泉边的鸟',
    icon: 's7.bird',
    place: 'fountain',
    scene: 'clubplaza',
    need: 35,
    traits: { shy: 1, cheerful: 0.5, local: 0.5, tired: 0.5, curious: 0.5 },
    likes: /鸟|喷泉|安静/,
  },
  {
    id: 'clay',
    kind: 'see',
    text: '想看红土场打球',
    icon: 's7.clay',
    place: 'clay',
    scene: 'clubclay',
    need: 40,
    pose: 'clap',
    traits: { oldguard: 1.5, local: 1, competitive: 0.5 },
    likes: /红土/,
    ban: /红土/,
  },
  {
    id: 'pickle',
    kind: 'see',
    text: '想看匹克球双打',
    icon: 's7.paddle',
    place: 'pickle',
    scene: 'clubpickle',
    need: 35,
    pose: 'clap',
    traits: { cheerful: 1, chatty: 0.5, curious: 1 },
    roles: { guest: 0.5, parent: 0.5 },
  },
  // ── 吃喝几份（摊主要在） ──
  {
    id: 'taco',
    kind: 'eat',
    text: '想吃鱼塔可',
    icon: 's7.taco',
    stall: 'yusuf',
    scene: 'clubfood',
    need: 3,
    cost: 6,
    pose: 'eat',
    traits: { foodie: 2, generous: 0.5, local: 0.5 },
    likes: /塔可|鱼|辣/,
  },
  {
    id: 'pizza',
    kind: 'eat',
    text: '想吃窑烤披萨',
    icon: 's7.pizza',
    stall: 'bao',
    scene: 'clubfood',
    need: 2,
    cost: 7,
    pose: 'eat',
    traits: { foodie: 2, generous: 0.5 },
    likes: /披萨|面/,
  },
  {
    id: 'burger',
    kind: 'eat',
    text: '想吃汉堡',
    icon: 's7.burger',
    stall: 'dusty',
    scene: 'clubfood',
    need: 2,
    cost: 8,
    pose: 'eat',
    traits: { foodie: 1.5, sporty: 0.5 },
    likes: /汉堡|牛|洋葱/,
    ban: /汉堡|油/,
  },
  {
    id: 'churro',
    kind: 'eat',
    text: '想吃吉事果',
    icon: 's7.churro',
    stall: 'frankie',
    scene: 'clubfood',
    need: 3,
    cost: 3,
    pose: 'eat',
    traits: { foodie: 1, cheerful: 0.5 },
    likes: /甜|糖|肉桂/,
    ban: /甜|糖/,
  },
  {
    id: 'paleta',
    kind: 'eat',
    text: '想吃芒果冰棍',
    icon: 's7.paleta',
    stall: 'ernesto',
    scene: 'clubfood',
    need: 2,
    cost: 3,
    pose: 'eat',
    traits: { cheerful: 0.5, sporty: 0.5, frugal: 1 },
    likes: /冰棍|芒果|冰/,
  },
  {
    id: 'agua',
    kind: 'eat',
    text: '想喝洛神花冰水',
    icon: 's7.agua',
    stall: 'priya',
    scene: 'clubfood',
    need: 2,
    cost: 4,
    pose: 'sip',
    traits: { sporty: 1, frugal: 0.5 },
    likes: /洛神|西瓜|果/,
  },
  {
    id: 'boba',
    kind: 'eat',
    text: '想喝珍珠奶茶',
    icon: 's7.boba',
    stall: 'mei',
    scene: 'clubfood',
    need: 2,
    cost: 5,
    pose: 'sip',
    traits: { cheerful: 0.5, curious: 0.5 },
    likes: /奶茶|珍珠|甜/,
    ban: /甜|糖/,
  },
  {
    id: 'coffee',
    kind: 'eat',
    text: '想喝手冲咖啡',
    icon: 's7.coffee',
    stall: 'skye',
    scene: 'clubfood',
    need: 2,
    cost: 5,
    pose: 'sip',
    traits: { earlybird: 1.5, focused: 0.5, tired: 1 },
    likes: /咖啡|手冲|燕麦/,
  },
  {
    id: 'lemonade',
    kind: 'eat',
    text: '想喝冰柠檬水',
    icon: 's7.lemon',
    stall: 'wendell',
    scene: 'clubplaza',
    need: 2,
    cost: 4,
    pose: 'sip',
    traits: { cheerful: 0.5, sporty: 0.5, local: 0.5 },
    likes: /柠檬|冰/,
  },
  // ── 认识一个人 ──
  {
    id: 'meet-jess',
    kind: 'meet',
    text: '想认识杰丝教练',
    icon: 's7.whistle',
    who: 'jess',
    scene: 'clubcourts',
    need: 20,
    traits: { competitive: 1, curious: 1, hardworking: 0.5 },
    roles: { member: 0.5, parent: 1 },
  },
  {
    id: 'meet-walt',
    kind: 'meet',
    text: '想认识沃尔特教练',
    icon: 's7.whistle',
    who: 'walt',
    scene: 'clubcourts',
    need: 20,
    traits: { oldguard: 1, snowbird: 1.5, mentor: 0.5 },
    roles: { member: 0.5 },
  },
  {
    id: 'meet-dale',
    kind: 'meet',
    text: '想和戴尔聊聊老事',
    icon: 's7.whistle',
    who: 'dale',
    scene: 'clubstadium',
    need: 20,
    traits: { oldguard: 2, local: 0.5 },
    likes: /1994|老/,
  },
  {
    id: 'meet-nadia',
    kind: 'meet',
    text: '想见见娜佳',
    icon: 's7.star',
    who: 'nadia',
    scene: 'clubhouse',
    need: 20,
    traits: { competitive: 1, star: 0.5, curious: 0.5 },
    roles: { pro: 1, member: 0.3 },
  },
];

const BY_ID = new Map(WISHES.map((w) => [w.id, w]));
export const wishById = (id: string | null | undefined): WishDef | undefined => (id ? BY_ID.get(id) : undefined);

/** 他有多想（0 = 不挑）：底子 1 + 特质 + 身份；喜好对上 +3；讨厌对上 = 0；自己的摊、自己、自己上班的场景不挑 */
export function fitOf(w: WishDef, p: CastPerson): number {
  if (w.stall === p.id || w.who === p.id) return 0;
  if (p.homes.some((h) => h.scene === w.scene) && (p.role === 'staff' || p.role === 'vendor' || p.role === 'coach'))
    return 0;
  if (w.ban && p.dislikes.some((d) => w.ban?.test(d))) return 0;
  let k = 1;
  for (const t of p.traits) k += w.traits?.[t] ?? 0;
  k += w.roles?.[p.role] ?? 0;
  if (w.likes && p.likes.some((l) => w.likes?.test(l))) k += 3;
  return k;
}

/** 他 / 她（演员表没有性别字段：按故事里"她""他"哪个先出现；没有就"他"） */
export function taOf(p: CastPerson): '他' | '她' {
  const i = p.bio.indexOf('她');
  const j = p.bio.indexOf('他');
  return i >= 0 && (j < 0 || i < j) ? '她' : '他';
}

/** 一天里的哪段（说话用） */
/** 干了多久（说话用）：10 点前"刚开张"，下午"一上午"，傍晚以后"一天" */
function workedFor(minute: number, verb: '卖' | '忙' | '教'): string {
  if (minute < 10 * 60) return verb === '卖' ? '刚开张' : verb === '忙' ? '刚上班' : '刚上完一节';
  return `${verb}了${minute < 12 * 60 ? '一早上' : minute < 17 * 60 ? '一上午' : '一天'}`;
}

/** 岗位前等着的人怎么叫：摊主 = 摊前，场地 / 球场的人 = 场上，前台、会所 = 柜台 */
export function waitingWord(p: CastPerson): string {
  if (p.role === 'vendor') return '摊前在等';
  const scene = p.homes[0]?.scene;
  if (scene === 'clubdesk' || scene === 'clubhouse' || scene === 'clubpark') return '柜台在等';
  if (p.role === 'coach' || /场|球|裁判|维护/.test(p.title)) return '场上在等';
  return '这边在等';
}

/**
 * 他为什么想做这件事（一句，≤ 16 字）：按身份、特质、喜好写。点他时上方那行字、带上他时他说的就是这句。
 * 例：温德尔（摊主）"卖了一上午，想看红土场打球"；吃货"饿了，想吃鱼塔可"
 */
export function reasonOf(p: CastPerson, w: WishDef, minute: number): string {
  const verb = w.text.replace(/^想/, '');
  const has = (t: string) => p.traits.includes(t);
  const liked = w.likes ? p.likes.find((l) => w.likes?.test(l)) : undefined;
  if (p.role === 'vendor') return `${workedFor(minute, '卖')}，想${verb}`;
  if (p.role === 'staff') return `${workedFor(minute, '忙')}，想${verb}`;
  if (p.role === 'coach') return `${workedFor(minute, '教')}，想${verb}`;
  if (w.kind === 'eat' && has('foodie')) return `饿了，想${verb}`;
  if (liked && liked.length <= 5) return `说起${liked}……想${verb}`;
  if (has('tired') || has('oldinjury')) return `有点累，想${verb}`;
  if (has('oldguard') && w.kind !== 'eat') return `跟以前一样，想${verb}`;
  if (has('sporty') && w.kind === 'eat') return `练完渴了，想${verb}`;
  if (has('shy')) return `不麻烦的话……想${verb}`;
  if (has('curious')) return `第一次来，想${verb}`;
  // 没有对得上的：按题的种类给一句（每道题都有"为什么"）
  if (w.kind === 'eat') return minute < 11 * 60 ? `还没吃早饭，想${verb}` : `到点了，想${verb}`;
  if (w.kind === 'meet') return `老听人说起，想${verb}`;
  if (w.kind === 'see') return `听说今天热闹，想${verb}`;
  return minute < 12 * 60 ? `趁早上凉快，想${verb}` : `天这么好，想${verb}`;
}

/** 他说想做的事时标红的那个词（review-3 第二节：一句话亮一个关键词）；每道题的 text 里都有它（单测查） */
const WISH_KEY: Record<string, string> = {
  pool: '泳池',
  lawn: '大树',
  golf: '高尔夫',
  stadium: '中心球场',
  birds: '鸟',
  clay: '红土场',
  pickle: '匹克球',
  taco: '鱼塔可',
  pizza: '窑烤披萨',
  burger: '汉堡',
  churro: '吉事果',
  paleta: '芒果冰棍',
  agua: '洛神花冰水',
  boba: '珍珠奶茶',
  coffee: '手冲咖啡',
  lemonade: '冰柠檬水',
  'meet-jess': '杰丝',
  'meet-walt': '沃尔特',
  'meet-dale': '戴尔',
  'meet-nadia': '娜佳',
};
export const wishKey = (w: WishDef): string | null => WISH_KEY[w.id] ?? null;

/** 他头上冒的那句（≤ 12 字）：题本身，关键词用 *词* 标红（"想喝*冰柠檬水*"） */
export function markWish(w: WishDef): string {
  const k = wishKey(w);
  return k && w.text.includes(k) ? w.text.replace(k, `*${k}*`) : w.text;
}

/** 别人认出总监时说的"陪 X 干了什么"（≤ 3 个字） */
export function actOf(w: WishDef): string {
  if (w.kind === 'eat') return w.pose === 'sip' ? '喝东西' : '吃东西';
  if (w.kind === 'meet') return '见人';
  if (w.place === 'fountain') return '看鸟';
  if (w.kind === 'see') return '看球';
  if (w.place === 'pool') return '去泳池';
  if (w.place === 'golf') return '去果岭';
  return '乘凉';
}
