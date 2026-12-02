// 游戏界面第二批小组件（INTEG-2，review-3 第四节；说明：docs/lab/2026-11-26-stier/integ2.md）。和 kit.ts 一家：像素图 + 墨描边 + 奶油纸。
//   kit2.strip(key, spec | null, priority)   顶部窄条：岗位图标 + 步骤名 + 倒计时 / 人名 + 物品 + 缩短的条 / 分段条。同时只画 priority 最高的一条
//   kit2.done(name, amount, { progress?, stars?, icon? })  完成小块：名字 + 金额，金币往右上飞；1.6 秒自己收，不挡操作
//   kit2.say(人或点, '轻点！', 'grr')        人当场说一句：字进底部的深色说话框（左上写谁说的，一次一句），他头上只冒一个表情小泡（地图上同时 ≤ 1 个）
//   kit2.ring(人或点, items, { title })      点人出的图标圆环：一圈细线串起一样大的白盘 + 墨色单色图标，上面一块名字牌，整圈让开人本人；按住看这一格叫什么
//   kit2.cheer({ title, amount, unit, line }) 完成时画面中间弹一下（"他好了 + 支票 + 数"，配他当面一句），1.9 秒自己收，不接点按
// clinic.md 第 8 节第 4、6、7 条（2026-12-01 照大脚怪医生改）。
//   await kit2.closeup(spec)                 手的特写（closeup.ts）：纸 / 机器 / 抽屉 / 台面上勾、签、拿、拧；右下 ✕，要确认时 ✓
// ?kitsheet=1 的组件画廊最上面加了这几样（kit2-gallery.ts）。
import * as THREE from 'three';
import type { Anchor, Play } from '../play';
import { PAL } from '../render/palette';
import { type CloseupResult, type CloseupSpec, closeAllCloseups, closeupOpen, openCloseup } from './closeup';
import { CREAM, hex, INK, INK_SHADOW } from './colors';
import { textCanvas } from './font';
import { iconSpriteOf, miniSpriteOf } from './icons';
import { circleLine, disc, RED, segsCanvas, shrinkBar, signCanvas, tailCanvas } from './kit2-draw';
import {
  clipSay,
  isSign,
  ringAngles,
  ringFit,
  stripLate,
  stripTime,
  TALK_MAX,
  TALK_MIN_SEC,
  TALK_QUEUE,
  talkSec,
} from './kit2-logic';
import { ensurePixelFont, PX_FAMILY, pxFont } from './pxfont';
import { ringGlyphCanvas } from './ring-glyphs';
import { hudScale } from './scale';
import { tame } from './sheet';
import { blit, spriteCanvas } from './sprite';

export type { CloseupItem, CloseupResult, CloseupSpec, CloseupState, CloseupSurface } from './closeup';

/** 顶部窄条的三种（+ 兼容老的左上条） */
export type StripSpec =
  /** 岗位图标 + 这一步的名字 + 倒计时（left / total 秒；剩 ≤ 20% 时间变红） */
  | { kind: 'step'; icon: string; text: string; left: number; total: number }
  /** 人名 + 物品图标 + 缩短的条（left 0..1：还剩多少；≤ 0.2 变红） */
  | { kind: 'who'; name: string; icon: string; left: number }
  /** 分段条：n 格，做完一件亮一格（icon、text 可选） */
  | { kind: 'segs'; n: number; done: number; icon?: string; text?: string }
  /** 老的左上条（attention.bar）转过来的：图标 + 进度条（+ 每项几颗小星） */
  | { kind: 'bar'; icon: string; progress: number; dims?: { icon: string; v: number }[] };

/** 圆环上的一项 */
export interface RingMenuItem {
  id: string;
  icon: string;
  /** 名字（按住才看见） */
  label: string;
  /** 选了：返回一项 = 换掉这一格、圆环留着（"对话" → "看卡"）；返回 'keep' = 圆环留着；不返回 = 收起 */
  pick(): RingMenuItem | 'keep' | undefined;
}

/**
 * 完成时画面中间那一下：标题（"哈罗德 好了"）、一个图标 + 数（支票 +28；unit 不给 = 金币）、他当面一句（引号里）。
 * 只是演：钱、支票照旧由玩法记账
 */
export interface CheerSpec {
  title: string;
  amount?: number;
  /** 数前面的图标（'clinic-cheque'）；不给 = 金币 */
  unit?: string;
  /** 他当面说的一句（*词* 标红一个关键词） */
  line?: string;
  /**
   * 没收钱时代替"图标 + 数"的一张小图（界面图标 id，画 2 倍：门诊第 3 轮 judge-r2，给错 / 让他走时不放"支票 0"，
   * 放他转身走的背影 'cl-away'）。给了 amount 就不画它
   */
  art?: string;
  /** 挂多久（秒，默认 1.9） */
  sec?: number;
}

export interface Kit2 {
  readonly root: HTMLElement;
  strip(key: string, spec: StripSpec | null, priority?: number): void;
  /** 现在画着的那条的 key（调试、脚本） */
  stripShown(): string | null;
  done(name: string, amount: number, o?: { progress?: number; stars?: number; icon?: string }): void;
  /**
   * 人当场说一句：字进底部的深色说话框（左上写谁说的，setNamer 给的名字；没有名字就不写），一次一句——
   * 上一句挂了不到 TALK_MIN_SEC 秒的话新的排队；他头上冒一个表情小泡指明是谁（地图上同时最多一个）。
   * mood：表情（心情字形 '!' '?' 'grr' 'heart' 'zzz' 'wait'…，或 happy / angry / tired / sad 这几个别名，或任何图标 id）。
   * max 不再截字（框里能放两行，统一 TALK_MAX）
   */
  say(at: Anchor, text: string, mood?: string, o?: { sec?: number; max?: number; dy?: number }): void;
  /** 说话框里写谁说的：人（点）→ 名字（游戏层按演员表给；null = 不写） */
  setNamer(fn: ((at: Anchor) => string | null) | null): void;
  /** 这个人（点）现在有没有一句在说 / 排着（点人时的那句闲话别顶掉玩法刚说的话） */
  saying(at: Anchor): boolean;
  /** 这个人（点）头上那个表情小泡现在在屏幕上占的框（CSS 像素，含尾巴；上一帧的）；没有 = null。头顶的世界符号拿它让开（CAMFIX） */
  sayBox(at: Anchor): { x: number; y: number; w: number; h: number } | null;
  /** 调试 / 脚本：说话框里现在是谁的哪一句、排着几句 */
  talking(): { who: string | null; text: string; queued: number } | null;
  /**
   * 说话框的门（玩法定，门诊第 2 轮）：每一句先问它——返回 null = 不进框（路人、系统提示），数 = 优先级。
   * 优先级高的马上顶掉框里低的那句；排着的按优先级先后。不给门 = 都进框、优先级 0
   */
  setTalkGate(fn: ((at: Anchor, text: string) => number | null) | null): void;
  /** 马上清掉框里的那句和排着的（弹"看完了"时，旧话别挂着） */
  talkClear(): void;
  /** 调试 / 脚本：最近进过说话框的句子（谁、哪句，最多 80 句） */
  talkLog(): { who: string | null; text: string }[];
  /** title：圆环上面那块名字牌（这个人的名字）；不给 = 没有 */
  ring(at: Anchor, items: RingMenuItem[], o?: { onClose?(): void; dy?: number; title?: string }): void;
  /** 完成时画面中间弹一下（clinic.md 第 8 节第 6 条） */
  cheer(spec: CheerSpec): void;
  ringClose(): void;
  ringOpen(): boolean;
  closeup(spec: CloseupSpec): Promise<CloseupResult>;
  /** 收掉开着的特写（当作 ✕）；有没有开着的 */
  closeupClose(): void;
  closeupOpen(): boolean;
  /** 窄条只画 allow(key) 为真的（静场时只给发起者的）；null = 都画 */
  stripAllow(allow: ((key: string) => boolean) | null): void;
  frame(): void;
}

const ramp = (k: keyof typeof PAL, i: 0 | 1 | 2) => PAL[k].ramp[i];
const ink = hex(INK);
const shadow = hex(INK_SHADOW);
const cream = hex(CREAM);
const sp = (n: number) => `calc(var(--s) * ${n}px)`;
const OUT = `text-shadow:1px 0 0 ${ink},-1px 0 0 ${ink},0 1px 0 ${ink},0 -1px 0 ${ink},1px 1px 0 ${ink},-1px 1px 0 ${ink},1px -1px 0 ${ink},-1px -1px 0 ${ink},0 2px 0 ${shadow};`;
const FONT = `"PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif`;
const EDGE = (bg: string, sh = shadow) =>
  `background:${bg};box-shadow:${sp(1)} 0 0 0 ${ink},${sp(-1)} 0 0 0 ${ink},0 ${sp(1)} 0 0 ${ink},0 ${sp(-1)} 0 0 ${ink},0 ${sp(2)} 0 0 ${sh};`;

export const KIT2_CSS = `
.k2-root{--s:2;position:fixed;inset:0;pointer-events:none;z-index:8;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;color:${cream};font:600 13px/1.25 ${FONT};letter-spacing:.5px}
.k2-root [hidden]{display:none!important}
.k2-px{display:block;image-rendering:pixelated;image-rendering:crisp-edges;flex:none}
.k2-t{white-space:nowrap;${OUT}}
/* 顶部窄条：画面最上沿、日钟和钱之间（同 locked 3 地名的位置），宽 ≤ min(56vw, 两角之间)，墨色牌子；
   点日钟亮地名的那 1.6 秒让开（body.pxh-placing） */
.k2-strip{position:absolute;left:50%;top:max(${sp(4)},calc(env(safe-area-inset-top) + ${sp(2)}));transform:translateX(-50%);display:flex;align-items:center;gap:${sp(3)};
  max-width:min(56vw,calc(100vw - 172px));min-height:${sp(14)};padding:${sp(1)} ${sp(4)} ${sp(1)} ${sp(2)};${EDGE('rgba(44,40,72,.9)')}transition:opacity .2s steps(2,end)}
body.pxh-placing .k2-strip{opacity:0}
.k2-strip .k2-t{font:${pxFont()};overflow:hidden;text-overflow:ellipsis;min-width:0;text-shadow:none}
.k2-strip .late{animation:k2-blink .5s steps(1,end) infinite}
.k2-strip .lit{animation:k2-lit .5s steps(3,end)}
.k2-strip .dims{display:flex;align-items:center;gap:${sp(2)}}
.k2-strip .dim{display:flex;align-items:center;gap:0}
@keyframes k2-blink{50%{opacity:.35}}
@keyframes k2-lit{0%{filter:brightness(2)}100%{filter:none}}
.k2-strip.in{animation:k2-drop .24s steps(4,end)}
@keyframes k2-drop{from{translate:0 -30px}to{translate:0 0}}
/* 完成小块：窄条下面，奶油纸；1.6 秒自己收，不接点按 */
.k2-done{position:absolute;left:50%;top:calc(max(${sp(3)},env(safe-area-inset-top)) + 40px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:${sp(2)};
  padding:${sp(3)} ${sp(6)};color:${ink};${EDGE(cream)}animation:k2-done 1.6s steps(16,end) forwards}
.k2-done .nm{font:700 14px/1.2 ${FONT};white-space:nowrap}
.k2-done .row{display:flex;align-items:center;gap:${sp(2)}}
@keyframes k2-done{0%{opacity:0;translate:0 -12px}10%{opacity:1;translate:0 0}82%{opacity:1}100%{opacity:0;translate:0 -6px}}
.k2-coin{position:absolute;left:0;top:0;transition:transform .55s cubic-bezier(.5,-0.4,.7,1),opacity .2s .5s}
/* 说话框（clinic.md 第 8 节第 7 条）：底部一个深色框，左上一块奶油名字牌写谁说的，一次一句；和一幕里的对话框（.stg-line）一个样子。
   不接点按；一幕开着时藏（那一幕有自己的框） */
.k2-talk{position:absolute;left:50%;bottom:max(92px,calc(env(safe-area-inset-bottom) + 84px));transform:translateX(-50%);width:min(360px,calc(100vw - 28px));box-sizing:border-box;
  background:${ink};color:${cream};padding:22px 16px 12px;font:400 20px/28px ${PX_FAMILY};box-shadow:0 4px 0 rgba(23,18,48,.5);pointer-events:none;letter-spacing:0}
.k2-talk.nowho{padding-top:12px}
.k2-talk .who{position:absolute;left:12px;top:-14px;padding:0 8px;background:${cream};color:${ink};font-size:16px;line-height:24px}
.k2-talk b{color:#ff8a6a;font-weight:400}
.k2-talk.in{animation:k2-talkin .18s steps(3,end)}
.k2-talk.out{opacity:0;transition:opacity .3s steps(3,end)}
@keyframes k2-talkin{from{opacity:0;translate:0 10px}to{opacity:1;translate:0 0}}
@media (orientation:landscape) and (max-height:520px){.k2-talk{left:max(12px,env(safe-area-inset-left));bottom:12px;transform:none;width:min(340px,40vw)}}
/* 完成时画面中间弹一下（第 6 条）：奶油纸一块，标题、支票 + 数、他当面一句；不接点按，1.9 秒自己收。
   直接挂在 body 上、压在一幕和特写上面（z 23）：在一幕里做完的（以后的手术、X 光）也看得见 */
.k2-cheer{position:fixed;z-index:23;left:50%;top:36%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:${sp(3)};
  width:max-content;min-width:min(250px,calc(100vw - 40px));max-width:min(330px,calc(100vw - 40px));box-sizing:border-box;padding:${sp(7)} ${sp(9)} ${sp(6)};color:${ink};${EDGE(cream)}pointer-events:none}
.k2-cheer.in{animation:k2-cheerin .32s steps(4,end) both}
.k2-cheer.out{animation:k2-cheerout .3s steps(3,end) forwards}
@keyframes k2-cheerin{0%{opacity:0;scale:.5}60%{opacity:1;scale:1.12}100%{opacity:1;scale:1}}
@keyframes k2-cheerout{to{opacity:0;translate:0 -18px}}
.k2-cheer .ttl{display:flex;align-items:center;gap:${sp(3)};font:${pxFont()};white-space:nowrap}
.k2-cheer .amt{display:flex;align-items:center;gap:${sp(3)}}
.k2-cheer .amt.bump>:first-child{animation:k2-bump .24s steps(3,end)}
@keyframes k2-bump{50%{scale:1.2}}
.k2-cheer .q{font:400 18px/24px ${PX_FAMILY};color:${ink};opacity:.85;text-align:center}
.k2-cheer .q b{color:${hex(RED)};font-weight:400}
/* 一幕开着时（body.game-stage）：只留这一幕自己的东西和关闭键 —— 地图上的说话框、完成那一下、窄条都藏 */
body.game-stage .k2-talk,body.game-stage .k2-strip,body.game-stage .k2-done{visibility:hidden!important}
/* 头上的表情小泡：白底（墨边），只有表情、没有字（字在说话框里）；尾巴尖朝下对着头顶 */
.k2-say{position:absolute;left:0;top:0;will-change:transform}
.k2-say .bub{display:flex;align-items:center;gap:${sp(2)};padding:0 ${sp(3)} 0 ${sp(2)};${EDGE('#fff', 'rgba(23,18,48,.5)')}color:${ink};font:${pxFont()};white-space:nowrap}
.k2-say .bub b{color:${hex(RED)}}
.k2-say .tail{position:absolute;left:${sp(4)};top:100%;margin-top:${sp(1)}}
.k2-say.in .bub{animation:k2-pop .24s steps(3,end)}
.k2-say.out{opacity:0;transition:opacity .3s steps(3,end)}
@keyframes k2-pop{0%{scale:.4}60%{scale:1.15}100%{scale:1}}
/* 圆环：人在圆心，一圈细线串起一样大的白盘（52 px，按区 56 px），盘里墨色单色图标；上面一块墨底名字牌；按住时名字牌换成这一格叫什么 */
.k2-ring{position:absolute;left:0;top:0;width:0;height:0;will-change:transform}
.k2-ring .who{position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;padding:0 ${sp(4)};font:${pxFont()};color:${cream};${EDGE(ink)}}
.k2-ring .line{position:absolute;left:0;top:0;transform:translate(-50%,-50%)}
.k2-ring .opt{position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;display:grid;place-items:center;pointer-events:auto;touch-action:none;cursor:pointer}
.k2-ring .opt>*{grid-area:1/1}
.k2-ring .opt.in{animation:k2-pop .22s steps(3,end) both}
.k2-ring .opt.down>*{transform:translateY(${sp(1)})}
/* 静场（host.hush）：别的玩法自己画的进度环、条、转盘、S9 的泡藏起来（头顶标记走预算：只放行发起者的） */
body.game-hush .kit-ring:not(.kit-mark),body.game-hush .kit-bar,body.game-hush .kit-wheel,body.game-hush .s9-bub,body.game-hush .s9-mood{display:none!important}
.k2-ring .nm{position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;padding:0 ${sp(4)};font:${pxFont()};color:${ink};${EDGE(cream)}}
`;

// ── 像素图 → 页面（界面纹素 = hudScale()） ──
const S = () => hudScale();
export const k2view = (src: HTMLCanvasElement, k = 1, cls = '') => {
  const c = document.createElement('canvas');
  c.className = `k2-px ${cls}`.trim();
  blit(c, src, S() * k);
  return c;
};
// 图标压彩度（同 main 的 sheet.ts tame：界面上的图标不比草帽艳）
const mini = (id: string) => k2view(spriteCanvas(tame(miniSpriteOf(id)), `k2-mini-${id}`, true));
const big = (id: string, k = 1) => k2view(spriteCanvas(tame(iconSpriteOf(id)), `k2-${id}`, true), k);
const txtPlain = (s: string) => {
  const e = document.createElement('span');
  e.textContent = s;
  return e;
};
const txt = (s: string) => {
  const e = document.createElement('span');
  e.className = 'k2-t';
  e.textContent = s;
  return e;
};
const div = (cls: string, ...kids: (Node | null | false | undefined)[]) => {
  const e = document.createElement('div');
  e.className = cls;
  for (const k of kids) if (k) e.appendChild(k);
  return e;
};

/** 表情的别名 → 字形 / 图标 */
const MOOD_ALIAS: Record<string, string> = {
  happy: 'heart',
  angry: 'grr',
  tired: 'zzz',
  sad: 'wait',
  ask: '?',
  wow: '!',
};

/** 窄条的样子（一张） */
export function buildStrip(s: StripSpec, lit = false): HTMLElement {
  const el = div('k2-strip');
  if (s.kind === 'step') {
    const late = stripLate(s.left, s.total);
    // 只画岗位图标 + 倒计时，不写步骤名（locked 9：图标就是说明；步骤名留给读屏）
    el.setAttribute('aria-label', s.text);
    el.append(mini(s.icon));
    el.appendChild(
      k2view(textCanvas(stripTime(s.left), { color: late ? ramp('clothRed', 0) : CREAM }), 1, late ? 'late' : ''),
    );
  } else if (s.kind === 'who') {
    el.append(txt(s.name), mini(s.icon), k2view(shrinkBar(36, s.left, s.left <= 0.2)));
  } else if (s.kind === 'segs') {
    if (s.icon) el.appendChild(mini(s.icon));
    if (s.text) el.appendChild(txt(s.text));
    el.appendChild(k2view(segsCanvas(s.n, s.done), 1, lit ? 'lit' : ''));
  } else {
    el.append(mini(s.icon), k2view(shrinkBar(40, s.progress, false)));
    if (s.dims?.length) {
      const dims = div('dims');
      for (const d of s.dims) {
        const n = Math.max(0, Math.min(3, Math.round(d.v * 3)));
        const one = div('dim', mini(d.icon));
        for (let k = 0; k < 3; k++) one.appendChild(mini(k < n ? 'pip' : 'pipOff'));
        dims.appendChild(one);
      }
      el.appendChild(dims);
    }
  }
  return el;
}

/** 完成小块的样子 */
export function buildDone(name: string, amount: number, d: { progress?: number; stars?: number; icon?: string } = {}) {
  const el = div('k2-done');
  const nm = div('nm');
  nm.textContent = name;
  el.appendChild(div('row', d.icon ? mini(d.icon) : null, nm));
  const row = div('row');
  if (amount) {
    row.appendChild(mini('coin'));
    row.appendChild(
      k2view(
        textCanvas(amount > 0 ? `+${amount}` : `${amount}`, {
          color: amount > 0 ? ramp('sage', 2) : ramp('clothRed', 1),
          outline: null,
        }),
      ),
    );
  }
  if (d.stars != null) {
    const n = Math.max(0, Math.min(3, d.stars));
    for (let i = 0; i < 3; i++) row.appendChild(mini(i < n ? 'star' : 'starOff'));
  }
  if (row.childElementCount) el.appendChild(row);
  if (d.progress != null) el.appendChild(k2view(shrinkBar(48, d.progress, false)));
  return el;
}

/** 一句话的气泡（表情 + 一句，*词* 标红） */
export function buildSay(text: string, mood?: string, max?: number): HTMLElement {
  const bub = div('bub');
  if (mood) bub.appendChild(mini(MOOD_ALIAS[mood] ?? mood));
  const line = document.createElement('span');
  for (const seg of clipSay(text, max)) {
    if (seg.hot) {
      const b = document.createElement('b');
      b.textContent = seg.t;
      line.appendChild(b);
    } else line.appendChild(document.createTextNode(seg.t));
  }
  bub.appendChild(line);
  return div('k2-say in', bub, k2view(tailCanvas(), 1, 'tail'));
}

/** 圆环的盘：直径（界面纹素；× hudScale() = 52 CSS 像素）、半径（CSS 像素） */
export const RING_D = 26;
export const RING_R = () => (RING_D * S()) / 2;

/** 圆环里的一个盘：白（奶油）盘 + 墨色单色图标；按着 = 反过来（墨盘 + 奶油图标）。每个盘、每个图标一样大 */
export function ringDisc(icon: string, down: boolean): Node[] {
  const plate = down ? disc(RING_D, INK, INK, INK) : disc(RING_D, CREAM, CREAM);
  return [k2view(plate), k2view(ringGlyphCanvas(icon, down ? cream : ink))];
}

/** 圆环的最小半径（CSS 像素）：1 个 52，多个 64；人比这个大时按人的框往外推（ringFit） */
export const ringRadius = (n: number) => (n <= 1 ? 52 : 64);

/** 头上的表情小泡（说话时冒的那一个）：只有表情，没有字（字在底部的说话框里） */
export function buildTag(mood?: string): HTMLElement {
  const bub = div('bub');
  bub.appendChild(mini(mood ? (MOOD_ALIAS[mood] ?? mood) : '…'));
  return div('k2-say in', bub, k2view(tailCanvas(), 1, 'tail'));
}

/** 说话框的内容：左上名字牌（有的话）+ 一句（*词* 标红），最多 TALK_MAX 字 */
export function fillTalk(el: HTMLElement, who: string | null, text: string): void {
  el.replaceChildren();
  el.classList.toggle('nowho', !who);
  if (who) {
    const w = document.createElement('span');
    w.className = 'who';
    w.textContent = who;
    el.appendChild(w);
  }
  for (const seg of clipSay(text, TALK_MAX)) {
    if (seg.hot) {
      const b = document.createElement('b');
      b.textContent = seg.t;
      el.appendChild(b);
    } else el.appendChild(document.createTextNode(seg.t));
  }
}

/** 完成那一下的数（点阵字，3 倍：比钱那一行大得多） */
const cheerNum = (n: number) =>
  k2view(
    textCanvas(n > 0 ? `+${n}` : `${n}`, { color: n >= 0 ? ramp('sage', 2) : ramp('clothRed', 1), outline: null }),
    3,
  );

/** 完成那一下的样子（数从 0 开始，mount 里数上去） */
export function buildCheer(c: CheerSpec): { el: HTMLElement; setAmount(n: number): void } {
  const el = div('k2-cheer in');
  const ttl = div('ttl', txtPlain(c.title));
  el.appendChild(ttl);
  let amt: HTMLElement | null = null;
  if (c.amount) {
    // 支票（或金币）图标 2 倍；数从第一步起数（不从 0 起：第一帧截到的"支票 0"像是没收钱）
    const unit = c.unit ?? 'coin';
    amt = div('amt', big(unit, 2), cheerNum(Math.max(1, Math.round(c.amount / 10))));
    el.appendChild(amt);
  } else if (c.art) {
    const a = div('amt art', big(c.art, 2));
    a.dataset.art = c.art;
    el.appendChild(a);
  }
  if (c.line) {
    const q = div('q');
    q.append('“');
    for (const seg of clipSay(c.line, TALK_MAX)) {
      if (seg.hot) {
        const b = document.createElement('b');
        b.textContent = seg.t;
        q.appendChild(b);
      } else q.appendChild(document.createTextNode(seg.t));
    }
    q.append('”');
    el.appendChild(q);
  }
  el.setAttribute('aria-label', [c.title, c.amount ?? '', c.line ?? ''].join(' ').trim());
  return {
    el,
    setAmount(n) {
      if (!amt) return;
      amt.lastElementChild?.replaceWith(cheerNum(n));
      if (n === c.amount) {
        amt.classList.remove('bump');
        void amt.offsetWidth;
        amt.classList.add('bump');
      }
    },
  };
}

/** 世界符号的样子（kit.mark 画 ! ? $ 时用） */
export { signCanvas };

export interface MountKit2Opts {
  play: Play;
  canvas: HTMLCanvasElement;
}

export function mountKit2(o: MountKit2Opts): Kit2 {
  const { play, canvas } = o;
  ensurePixelFont();
  if (!document.getElementById('k2-css')) {
    const st = document.createElement('style');
    st.id = 'k2-css';
    st.textContent = KIT2_CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'k2-root';
  root.style.setProperty('--s', String(S()));
  document.body.appendChild(root);
  const v3 = new THREE.Vector3();
  /** 世界点 → 屏幕（Object3D：脚底往上 dy 米） */
  const screenOf = (a: Anchor, dy: number): { x: number; y: number } | null => {
    let p: THREE.Vector3 | null = null;
    if (typeof a === 'function') p = a();
    else if ((a as { isObject3D?: boolean }).isObject3D) {
      const ob = a as THREE.Object3D;
      if (!ob.parent || !ob.visible) return null;
      p = ob.getWorldPosition(v3);
      p.y += dy;
    } else p = a as THREE.Vector3;
    if (!p) return null;
    return play.project(p, canvas.clientWidth, canvas.clientHeight);
  };
  const snap = (n: number) => Math.round(n / S()) * S();

  // ── 顶部窄条 ──
  const strips = new Map<string, { spec: StripSpec; pr: number; order: number }>();
  let stripOk: ((key: string) => boolean) | null = null;
  let stripOrder = 0;
  let stripEl: HTMLElement | null = null;
  let stripSig = '';
  let stripWho = '';
  let lastSegs = -1;
  const drawStrip = () => {
    let best: { key: string; spec: StripSpec; pr: number; order: number } | null = null;
    for (const [key, v] of strips)
      if (stripOk && !stripOk(key)) continue;
      else if (!best || v.pr > best.pr || (v.pr === best.pr && v.order < best.order)) best = { key, ...v };
    if (!best) {
      stripEl?.remove();
      stripEl = null;
      stripSig = '';
      stripWho = '';
      return;
    }
    const s = best.spec;
    const sig =
      s.kind === 'step'
        ? `step|${s.icon}|${s.text}|${stripTime(s.left)}|${stripLate(s.left, s.total)}`
        : s.kind === 'who'
          ? `who|${s.name}|${s.icon}|${Math.round(s.left * 34)}`
          : s.kind === 'segs'
            ? `segs|${s.icon ?? ''}|${s.text ?? ''}|${s.n}|${s.done}`
            : `bar|${s.icon}|${Math.round(s.progress * 38)}|${(s.dims ?? []).map((d) => `${d.icon}${Math.round(d.v * 3)}`).join(',')}`;
    const same = best.key === stripWho;
    if (sig === stripSig && stripEl && same) return;
    stripSig = sig;
    const lit = s.kind === 'segs' && same && lastSegs >= 0 && s.done > lastSegs;
    if (s.kind === 'segs') lastSegs = s.done;
    const el = buildStrip(s, lit);
    if (!same) el.classList.add('in');
    stripWho = best.key;
    if (stripEl) stripEl.replaceWith(el);
    else root.appendChild(el);
    stripEl = el;
  };

  // ── 完成小块：金币从小块飞到右上的钱（钱在变的时候自己会冒出来） ──
  let doneEl: HTMLElement | null = null;
  const flyCoins = (from: DOMRect, n: number) => {
    const m = document.querySelector('.pxh-money');
    const r = m?.getBoundingClientRect();
    const tx = r?.width ? r.left + 12 : innerWidth - 44;
    const ty = r?.width ? r.top + r.height / 2 - 8 : 20;
    for (let i = 0; i < n; i++) {
      const c = k2view(spriteCanvas(miniSpriteOf('coin'), 'kit-mini-coin', true), 1, 'k2-coin');
      // 从小块的右上角冒出来，往右上的钱飞（不从字上划过）
      const x0 = from.right - 18 - i * 6;
      const y0 = from.top - 6 - i * 4;
      c.style.transform = `translate(${x0}px, ${y0}px)`;
      root.appendChild(c);
      setTimeout(
        () => {
          c.style.transform = `translate(${tx}px, ${ty}px)`;
          c.style.opacity = '0';
        },
        420 + i * 90,
      );
      setTimeout(() => c.remove(), 1400 + i * 90);
    }
  };

  type Box = { x: number; y: number; w: number; h: number };
  // ── 当场的一句：字进底部的说话框（一次一句），他头上一个表情小泡（同时最多一个） ──
  type Line = { at: Anchor; text: string; mood?: string; sec: number; dy: number; who: string | null; pr: number };
  let namer: ((at: Anchor) => string | null) | null = null;
  let talkGate: ((at: Anchor, text: string) => number | null) | null = null;
  const talkHist: { who: string | null; text: string }[] = [];
  let talkNow: (Line & { t0: number; until: number; tag: HTMLElement; box: Box | null }) | null = null;
  const talkQ: Line[] = [];
  const talkEl = div('k2-talk');
  talkEl.hidden = true;
  root.appendChild(talkEl);
  let talkOutT = 0;
  const showLine = (l: Line) => {
    clearTimeout(talkOutT);
    talkNow?.tag.remove();
    const now = performance.now();
    const tag = buildTag(l.mood);
    tag.setAttribute('aria-label', l.text);
    tag.hidden = true;
    root.appendChild(tag);
    talkNow = { ...l, t0: now, until: now + l.sec * 1000, tag, box: null };
    talkHist.push({ who: l.who, text: l.text });
    if (talkHist.length > 80) talkHist.shift();
    fillTalk(talkEl, l.who, l.text);
    talkEl.hidden = false;
    talkEl.classList.remove('out', 'in');
    void talkEl.offsetWidth;
    talkEl.classList.add('in');
  };
  const endLine = () => {
    if (!talkNow) return;
    talkNow.tag.remove();
    talkNow = null;
    talkEl.classList.add('out');
    talkOutT = window.setTimeout(() => {
      if (!talkNow) talkEl.hidden = true;
    }, 320);
  };

  // ── 圆环 ──
  let ringV: {
    el: HTMLElement;
    at: Anchor;
    dy: number;
    R: number;
    angs: number[];
    slots: { b: HTMLElement }[];
    line: HTMLCanvasElement;
    who: HTMLElement | null;
    nm: HTMLElement;
    /** 人身上包围盒的 8 个角（相对他脚底的世界坐标；开圆环那一刻量的） */
    corners: THREE.Vector3[] | null;
    onClose?: () => void;
    t0: number;
  } | null = null;
  const closeRing = () => {
    if (!ringV) return;
    const v = ringV;
    ringV = null;
    v.el.remove();
    v.onClose?.();
  };
  // 点圆环外面任何地方（场景、HUD）：收起（这一下照常起作用：走路、点别人）
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (ringV && !ringV.el.contains(e.target as Node)) closeRing();
    },
    true,
  );
  /** 量人：包围盒的 8 个角（相对脚底）；量不出来（不是 Object3D、盒子不像人）= null，按 dy 那一点摆 */
  const measure = (a: Anchor): THREE.Vector3[] | null => {
    if (!(a as { isObject3D?: boolean }).isObject3D) return null;
    const ob = a as THREE.Object3D;
    const box = new THREE.Box3().setFromObject(ob);
    if (box.isEmpty()) return null;
    const base = ob.getWorldPosition(new THREE.Vector3());
    const h = box.max.y - base.y;
    if (!(h > 0.4 && h < 3.2)) return null;
    // 太宽的（拿着长东西、带着别的子物体）收到 1.2 米以内，以他为中心
    const half = (lo: number, hi: number, c: number) => [Math.max(lo, c - 0.6), Math.min(hi, c + 0.6)];
    const [x0, x1] = half(box.min.x, box.max.x, base.x);
    const [z0, z1] = half(box.min.z, box.max.z, base.z);
    const out: THREE.Vector3[] = [];
    for (const x of [x0, x1])
      for (const y of [Math.max(box.min.y, base.y), box.max.y])
        for (const z of [z0, z1]) out.push(new THREE.Vector3(x - base.x, y - base.y, z - base.z));
    return out;
  };
  const cv3 = new THREE.Vector3();
  /** 圆环这一帧的人在屏幕上的框（圆心 = 框中间）；人不在了 = null */
  const ringBox = (v: NonNullable<typeof ringV>): Box | null => {
    if (!v.corners) {
      const p = screenOf(v.at, v.dy);
      return p ? { x: p.x, y: p.y, w: 0, h: 0 } : null;
    }
    const ob = v.at as THREE.Object3D;
    if (!ob.parent || !ob.visible) return null;
    const base = ob.getWorldPosition(new THREE.Vector3());
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const c of v.corners) {
      const p = play.project(cv3.copy(base).add(c), canvas.clientWidth, canvas.clientHeight);
      if (!p) return null;
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  };
  /**
   * 圆环别压总监（门诊第 3 轮 judge-r2："让他走"那颗压在总监草帽上）：总监就站在他身边（屏幕上离圆心 ≤ 190 px）时，
   * 总监那一侧空出一段弧，盘排在其余的弧上；还是从最上面那颗起顺时针排（第一格照旧在上头）。1–2 颗不动
   */
  const dirV = new THREE.Vector3();
  const awayFromDirector = (angs: number[], at: Anchor, dy: number): number[] => {
    const n = angs.length;
    if (n < 3) return angs;
    const c = screenOf(at, dy);
    const d = play.director;
    if (!c || !d?.parent) return angs;
    d.getWorldPosition(dirV);
    dirV.y += 1.6;
    const h = play.project(dirV, canvas.clientWidth, canvas.clientHeight);
    const dx = h.x - c.x;
    const dy2 = h.y - c.y;
    if (Math.hypot(dx, dy2) > 190) return angs;
    const ad = Math.atan2(dy2, dx);
    // 总监那一侧空出 100°（离他最近的两颗各在 50° 外），别的盘在剩下的弧上排开
    const gap = (100 * Math.PI) / 180;
    const step = (Math.PI * 2 - gap) / (n - 1);
    const out = Array.from({ length: n }, (_, i) => ad + gap / 2 + i * step);
    // 从最上面那颗起（sin 最小），顺时针
    let top = 0;
    for (let i = 1; i < n; i++) if (Math.sin(out[i]) < Math.sin(out[top])) top = i;
    return out.slice(top).concat(out.slice(0, top));
  };
  /** 按半径摆盘、细线、名字牌 */
  const layRing = (v: NonNullable<typeof ringV>, R: number) => {
    v.R = R;
    v.slots.forEach((s, i) => {
      s.b.style.left = `${Math.round(Math.cos(v.angs[i]) * R)}px`;
      s.b.style.top = `${Math.round(Math.sin(v.angs[i]) * R)}px`;
    });
    blit(v.line, circleLine(Math.round(R / S())), S());
    // 名字牌（按住时的这一格名字也在这儿）：最上面那个盘的上面，再空出 8 px（门诊第 2 轮：别被最上面那格的图标压着）
    const topY = Math.min(...v.angs.map((a) => Math.sin(a) * R)) - RING_R() - 12;
    for (const e of [v.who, v.nm]) {
      if (!e) continue;
      e.style.left = '0px';
      e.style.top = `${Math.round(topY)}px`;
    }
  };

  // ── 完成时画面中间弹一下 ──
  let cheerEl: HTMLElement | null = null;

  const kit2: Kit2 = {
    root,
    strip(key, spec, priority = 0) {
      if (!spec) strips.delete(key);
      else {
        const cur = strips.get(key);
        if (cur) {
          cur.spec = spec;
          cur.pr = priority;
        } else strips.set(key, { spec, pr: priority, order: stripOrder++ });
      }
      drawStrip();
    },
    stripShown: () => (stripEl ? stripWho : null),
    done(name, amount, d = {}) {
      doneEl?.remove();
      const el = buildDone(name, amount, d);
      root.appendChild(el);
      doneEl = el;
      if (amount > 0)
        requestAnimationFrame(() => flyCoins(el.getBoundingClientRect(), Math.min(5, 2 + Math.floor(amount / 40))));
      setTimeout(() => {
        el.remove();
        if (doneEl === el) doneEl = null;
      }, 1650);
    },
    cheer(c) {
      cheerEl?.remove();
      const { el, setAmount } = buildCheer(c);
      el.style.setProperty('--s', String(S()));
      document.body.appendChild(el);
      cheerEl = el;
      const sec = c.sec ?? 1.9;
      // 数从 0 数上去（0.5 秒，10 步），到了跳一下
      const n = c.amount ?? 0;
      if (n) {
        const steps = 10;
        for (let k = 1; k <= steps; k++)
          setTimeout(() => cheerEl === el && setAmount(Math.round((n * k) / steps)), 180 + k * 50);
      }
      setTimeout(() => el.classList.add('out'), sec * 1000 - 300);
      setTimeout(() => {
        el.remove();
        if (cheerEl === el) cheerEl = null;
      }, sec * 1000);
    },
    say(at, text, mood, so = {}) {
      // 门：路人、系统提示不进框（null）；别的带上优先级
      const pr = talkGate ? talkGate(at, text) : 0;
      if (pr === null) return;
      const l: Line = { at, text, mood, sec: talkSec(text, so.sec), dy: so.dy ?? 2.35, who: namer?.(at) ?? null, pr };
      // 同一个人排着的旧话不要了
      for (let i = talkQ.length - 1; i >= 0; i--) if (talkQ[i].at === at) talkQ.splice(i, 1);
      const now = performance.now();
      // 一次一句：上一句挂够了（或者就是他自己的上一句、或者这句更要紧）= 马上换；不然按优先级排队
      if (
        !talkNow ||
        talkNow.at === at ||
        pr > talkNow.pr ||
        (now - talkNow.t0 >= TALK_MIN_SEC * 1000 && pr >= talkNow.pr)
      )
        showLine(l);
      else {
        const i = talkQ.findIndex((q) => q.pr < pr);
        if (i < 0) talkQ.push(l);
        else talkQ.splice(i, 0, l);
        // 排满了：丢最不要紧的（排在最后的）
        while (talkQ.length > TALK_QUEUE) talkQ.pop();
      }
      kit2.frame();
    },
    setNamer(fn) {
      namer = fn;
    },
    setTalkGate(fn) {
      talkGate = fn;
    },
    talkClear() {
      talkQ.length = 0;
      endLine();
    },
    talkLog: () => talkHist.slice(),
    talking: () => (talkNow ? { who: talkNow.who, text: talkNow.text, queued: talkQ.length } : null),
    ring(at, items, ro = {}) {
      closeRing();
      const el = div('k2-ring');
      const angs = awayFromDirector(ringAngles(items.length), at, ro.dy ?? 1.05);
      const line = k2view(circleLine(Math.round(ringRadius(items.length) / S())), 1, 'line');
      el.appendChild(line);
      const slots = items.map((it, i) => {
        const b = div('opt in');
        b.style.animationDelay = `${i * 40}ms`;
        b.setAttribute('role', 'button');
        el.appendChild(b);
        return { b, it };
      });
      const paint = (k: number, down: boolean) => {
        const s = slots[k];
        s.b.replaceChildren(...ringDisc(s.it.icon, down));
        s.b.classList.toggle('down', down);
        s.b.dataset.id = s.it.id;
        s.b.setAttribute('aria-label', s.it.label);
      };
      slots.forEach((_, k) => {
        paint(k, false);
      });
      // 上面一块名字牌（他是谁）；按住 280 ms，名字牌换成这一格叫什么（图标不写字）；在盘之间滑，跟着换；在盘上松手 = 选
      let who: HTMLElement | null = null;
      if (ro.title) {
        who = div('who');
        who.textContent = ro.title;
        el.appendChild(who);
      }
      const nm = div('nm');
      nm.hidden = true;
      el.appendChild(nm);
      let pressed = -1;
      let holdT = 0;
      const showName = (k: number) => {
        if (k < 0) {
          nm.hidden = true;
          if (who) who.hidden = false;
          return;
        }
        nm.textContent = slots[k].it.label;
        nm.hidden = false;
        if (who) who.hidden = true;
      };
      const press = (k: number) => {
        if (k === pressed) return;
        if (pressed >= 0) paint(pressed, false);
        pressed = k;
        if (k >= 0) paint(k, true);
        clearTimeout(holdT);
        if (!nm.hidden) showName(k);
        else if (k >= 0) holdT = window.setTimeout(() => showName(pressed), 280);
      };
      const hitAt = (x: number, y: number) => {
        for (let k = 0; k < slots.length; k++) {
          const r = slots[k].b.getBoundingClientRect();
          if (Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) <= 30) return k;
        }
        return -1;
      };
      let active = -1;
      for (const s of slots) {
        s.b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          active = e.pointerId;
          try {
            s.b.setPointerCapture(e.pointerId);
          } catch {}
          press(hitAt(e.clientX, e.clientY));
        });
        s.b.addEventListener('pointermove', (e) => {
          if (e.pointerId !== active) return;
          press(hitAt(e.clientX, e.clientY));
        });
        const up = (e: PointerEvent, fire: boolean) => {
          if (e.pointerId !== active) return;
          active = -1;
          e.stopPropagation();
          clearTimeout(holdT);
          const k = fire ? hitAt(e.clientX, e.clientY) : -1;
          if (pressed >= 0) paint(pressed, false);
          pressed = -1;
          showName(-1);
          if (k < 0 || !ringV || ringV.el !== el) return;
          ringV.t0 = performance.now();
          const r = slots[k].it.pick();
          if (r && r !== 'keep') {
            slots[k].it = r;
            paint(k, false);
            slots[k].b.style.animationDelay = '0ms';
            slots[k].b.classList.remove('in');
            void slots[k].b.offsetWidth;
            slots[k].b.classList.add('in');
          } else if (!r) closeRing();
        };
        s.b.addEventListener('pointerup', (e) => up(e, true));
        s.b.addEventListener('pointercancel', (e) => up(e, false));
        s.b.addEventListener('contextmenu', (e) => e.preventDefault());
      }
      root.appendChild(el);
      ringV = {
        el,
        at,
        dy: ro.dy ?? 1.05,
        R: 0,
        angs,
        slots,
        line,
        who,
        nm,
        corners: measure(at),
        onClose: ro.onClose,
        t0: performance.now(),
      };
      layRing(ringV, ringRadius(items.length));
      kit2.frame();
    },
    ringClose: closeRing,
    ringOpen: () => !!ringV,
    saying: (at) =>
      (!!talkNow && talkNow.at === at && talkNow.until > performance.now()) || talkQ.some((l) => l.at === at),
    sayBox: (at) => (talkNow && talkNow.at === at && talkNow.until > performance.now() ? talkNow.box : null),
    closeup: (spec) => openCloseup(spec),
    closeupClose: closeAllCloseups,
    closeupOpen,
    stripAllow(allow) {
      stripOk = allow;
      drawStrip();
    },
    frame() {
      const now = performance.now();
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      // 说话框：这一句到时候了 → 排着的下一句；排着的等上一句挂够 TALK_MIN_SEC 就顶上来
      // （排着的比框里那句不要紧：等那句说完）
      if (
        talkNow &&
        talkQ.length &&
        now - talkNow.t0 >= TALK_MIN_SEC * 1000 &&
        (talkQ[0].pr >= talkNow.pr || now > talkNow.until)
      )
        showLine(talkQ.shift() as Line);
      else if (talkNow && now > talkNow.until) endLine();
      // 圆环：人在圆心，半径按人在屏幕上的框推开（整圈让开他本人），名字牌在上面
      let ringRect: Box | null = null;
      if (ringV) {
        const b = ringBox(ringV);
        // 人不在了 / 走出画面：收起；开着 10 秒没碰也收
        if (!b || b.x < -20 || b.y < -20 || b.x > W + 20 || b.y > H + 20 || now - ringV.t0 > 10000) closeRing();
        else {
          const r = RING_R();
          const maxR = Math.max(ringRadius(ringV.slots.length), Math.min(W, H) / 2 - r - 6);
          const R = ringFit(ringV.angs, b.w, b.h, r, 4, ringRadius(ringV.slots.length), maxR);
          if (Math.abs(R - ringV.R) >= S()) layRing(ringV, R);
          const R0 = ringV.R;
          const plate = ringV.who || !ringV.nm.hidden ? 30 : 0;
          const side = R0 + r + 4;
          const up = R0 + r + plate + 16;
          const down = R0 + r + 10;
          const x = W > side * 2 ? Math.max(side, Math.min(W - side, b.x)) : W / 2;
          const y = H > up + down ? Math.max(up, Math.min(H - down, b.y)) : H / 2;
          ringV.el.style.transform = `translate(${snap(x)}px, ${snap(y)}px)`;
          // 脚本读：人在屏幕上的框（x0,y0,w,h），验"整圈让开他本人"
          ringV.el.dataset.person = `${Math.round(b.x - b.w / 2)},${Math.round(b.y - b.h / 2)},${Math.round(b.w)},${Math.round(b.h)}`;
          ringRect = { x: x - R0 - r, y: y - R0 - r - plate - 8, w: (R0 + r) * 2, h: (R0 + r) * 2 + plate + 8 };
        }
      }
      // 头上的表情小泡：只给正在说的那一个；圆环正开在他身上就不冒（名字牌、说话框已经说了是谁）
      if (talkNow) {
        const t = talkNow;
        const onRing = !!ringV && ringV.at === t.at;
        const p = onRing ? null : screenOf(t.at, t.dy);
        t.tag.hidden = !p;
        t.box = null;
        if (p) {
          const r = t.tag.firstElementChild as HTMLElement;
          const w = r.offsetWidth;
          const h = r.offsetHeight + 6 * S();
          // 小泡左下角（尾巴尖）对着头顶；贴着画面边不出去；碰到圆环就挪到圆环上面
          const x = Math.max(4, Math.min(W - w - 4, p.x - 4 * S()));
          let y = p.y - h;
          if (
            ringRect &&
            x < ringRect.x + ringRect.w &&
            ringRect.x < x + w &&
            y < ringRect.y + ringRect.h &&
            ringRect.y < y + h
          )
            y = ringRect.y - h;
          y = Math.max(4, y);
          t.box = { x, y, w, h };
          t.tag.style.transform = `translate(${snap(x)}px, ${snap(y)}px)`;
        }
      }
    },
  };
  return kit2;
}

/** 世界符号：! ? $ 的图标 id（kit.mark 认得）；isSign 判断 */
export { isSign };
