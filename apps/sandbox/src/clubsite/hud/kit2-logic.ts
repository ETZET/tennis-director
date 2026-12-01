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

/**
 * 圆环的半径（CSS 像素），让开人本人（clinic.md 第 8 节第 4 条）：人在屏幕上占一个框（宽 w、高 h，圆心在框中间），
 * 每个盘（半径 r）离框至少 gap；相邻两盘不挤（圆心隔 ≥ 2r + 6）；不小于 min、不大于 max。
 * 例：竖着的人 40×140、盘半径 26 → 上面那一格要在头顶外面，半径 ≈ 100。
 */
export function ringFit(
  angles: readonly number[],
  w: number,
  h: number,
  r: number,
  gap = 4,
  min = 52,
  max = 160,
): number {
  let R = min;
  const need = r + gap;
  for (const a of angles) {
    const c = Math.abs(Math.cos(a));
    const s = Math.abs(Math.sin(a));
    // 沿这个方向往外推到盘离框够远（二分：距离随 t 单调不减）
    let lo = 0;
    let hi = 400;
    for (let k = 0; k < 28; k++) {
      const t = (lo + hi) / 2;
      const dx = Math.max(0, t * c - w / 2);
      const dy = Math.max(0, t * s - h / 2);
      if (Math.hypot(dx, dy) >= need) hi = t;
      else lo = t;
    }
    R = Math.max(R, hi);
  }
  // 相邻两盘：弦长 2R·sin(Δ/2) ≥ 2r + 6
  const sorted = [...angles].sort((p, q) => p - q);
  for (let i = 0; i + 1 < sorted.length; i++) {
    const d = sorted[i + 1] - sorted[i];
    if (d > 1e-6) R = Math.max(R, (r + 3) / Math.sin(d / 2));
  }
  return Math.round(Math.min(max, R));
}

/** 当场的一句：最多几个字（review-3 第四节第 8 条）；地图上同时飘的字签最多几条（clinic.md 第 8 节第 7 条：≤ 1，字进底部的说话框） */
export const SAY_MAX = 12;
export const SAY_ON_SCREEN = 1;
/** 底部说话框里一句最多几个字（两行） */
export const TALK_MAX = 28;
/** 说话框一次一句：一句至少挂多久（秒）才让下一句顶上来；排队的最多几句（多的丢最早的） */
export const TALK_MIN_SEC = 1.2;
export const TALK_QUEUE = 2;
/** 一句挂多久（秒）：给了就用给的，没给按字数（读得完） */
export const talkSec = (text: string, sec?: number) =>
  sec ?? Math.min(5, Math.max(2.4, 1 + [...text.replace(/\*/g, '')].length * 0.16));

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
