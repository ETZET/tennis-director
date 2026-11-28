// 游戏界面第二批小组件（INTEG-2）的纯逻辑：点人的圆环挑哪几个、怎么摆，当场的一句怎么切段截断，顶部窄条的倒计时，世界符号。
// 不碰 DOM、three、Math.random；单测 kit2-logic.test.ts。clubwalk/game/integ-logic.ts 转出去给游戏层用。

/** 圆环上最多几个图标（review-3 第二节第 2 条） */
export const RING_MAX = 4;
/** "对话"永远在圆环里（第一个），别的按 priority 补满 */
export const RING_TALK = 'talk';

/**
 * 圆环上放哪几个：'talk' 永远第一个（有的话），别的按 priority 从高到低（同级先登记的先），最多 max 个。
 * 返回的顺序就是摆的顺序（从 12 点顺时针）。
 */
export function pickRing<T extends { id: string; priority?: number }>(items: readonly T[], max = RING_MAX): T[] {
  const talk = items.find((x) => x.id === RING_TALK);
  const rest = items
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => x !== talk)
    .sort((a, b) => (b.x.priority ?? 0) - (a.x.priority ?? 0) || a.i - b.i)
    .map(({ x }) => x);
  return (talk ? [talk, ...rest] : rest).slice(0, max);
}

/**
 * 圆环上第 i 个图标的角度（弧度；0 = 右、−π/2 = 正上）：1 个在正上；2 个在左上、右上（都不挡人）；
 * 3 个以上从正上开始顺时针均分（同参考：上、右下、左下）。
 */
export function ringAngles(n: number): number[] {
  if (n <= 0) return [];
  if (n === 1) return [-Math.PI / 2];
  if (n === 2) return [(-Math.PI * 3) / 4, -Math.PI / 4];
  return Array.from({ length: n }, (_, i) => -Math.PI / 2 + (i / n) * Math.PI * 2);
}

/** 当场的一句：最多几个字（review-3 第四节第 8 条）、同屏最多几句 */
export const SAY_MAX = 12;
export const SAY_ON_SCREEN = 2;

/**
 * 一句话切成段：`*词*` 标一个关键词（一次只亮一个，多的星号当普通字）；按字数截到 max（星号不算字），超了末尾 "…"。
 * 例：clipSay('这正是我想要的*冰毛巾*') → [{ t: '这正是我想要的', hot: false }, { t: '冰毛巾', hot: true }]
 */
export function clipSay(text: string, max = SAY_MAX): { t: string; hot: boolean }[] {
  const m = /\*([^*]+)\*/.exec(text);
  const raw: { t: string; hot: boolean }[] = m
    ? [
        { t: text.slice(0, m.index), hot: false },
        { t: m[1], hot: true },
        { t: text.slice(m.index + m[0].length), hot: false },
      ]
    : [{ t: text, hot: false }];
  const total = raw.reduce((a, s) => a + [...s.t].length, 0);
  const cut = total > max;
  let left = cut ? max - 1 : max;
  const out: { t: string; hot: boolean }[] = [];
  for (const s of raw) {
    if (!s.t || left <= 0) continue;
    const take = [...s.t].slice(0, left);
    left -= take.length;
    out.push({ t: take.join(''), hot: s.hot });
  }
  if (cut) {
    const last = out[out.length - 1];
    if (last && !last.hot) last.t += '…';
    else out.push({ t: '…', hot: false });
  }
  return out;
}

/** 窄条上的倒计时：秒 → "m:ss"（负的当 0） */
export function stripTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 倒计时快到了（剩下的 ≤ 20%）：窄条上的时间变红 */
export const stripLate = (left: number, total: number) => total > 0 && left / total <= 0.2;

/**
 * 世界符号（review-3 第二节第 1 条）：头顶只有四类 —— 物品图标（这个人要这样东西 / 有这件活，用物品自己的图标 id）、
 * "!" 有人找你（来访）、"?" 有话说 / 有新内容（传闻）、"$" 有钱可收（画在招牌、钱柜上）。
 */
export const SIGNS = { CALL: '!', TALK: '?', CASH: '$' } as const;
export type SignId = (typeof SIGNS)[keyof typeof SIGNS];
export const isSign = (icon: string): icon is SignId => icon === '!' || icon === '?' || icon === '$';
