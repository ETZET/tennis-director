// 游戏界面的小组件（大脚怪 S 档玩法用；说明和样子的规则：docs/lab/2026-11-26-stier/ui.md）。和像素 HUD（index.ts）一家：
// - 全是像素图：图标、星、金币、进度环、条、按钮的边，都是纹素格子按整数倍放大（界面纹素 = hudScale() = 2 CSS 像素）。
// - 字分两种（redo-ui 第 2 条）：数字（+3、+34、07:30）用 5×7 点阵字（本文件的 DIG，0 不带斜杠），和图标同一个网格；
//   话（标题、一行说明）用平滑的系统字：场景上 = 奶油字 + 1 px 墨描边，奶油牌子上 = 墨字。不做阈值切的伪像素字。
// - 颜色全从调色板拿（colors.ts / PAL），暖色都比草帽淡；奶油牌子 = 墨色缺角描边 + 下面一纹素深影（同按钮名小牌子）。
// - 位置：画面中间 60% 只许人头上的小东西（浮动数字、进度环、贴着人的转盘）；卡片、结算卡、日志在拇指区（下半屏；横屏靠右半屏），
//   条在左上日钟下面（宽 ≤ 40%），解锁在右上钱的下面。按钮 ≥ 48 px，只用 Pointer Events。
//
//   const kit = mountKit({ play, canvas });                 // clubwalk/game/mount.ts 建
//   kit.float(人或点, '+3', 'gain', 'heart')                 // 浮动数字（成长第一层）：弹出来往上飘 1.2 秒
//   kit.ring('shift', 人或点, 0.4, 'clock')                  // 头顶小进度环（常驻，同 key 更新；null 去掉）；满了变绿打勾
//   kit.mark('s5:dan', 人, 'ticket', 'loss')                 // 头顶常驻小图标（同 key 更新；null 去掉）；人在画面外就贴着画面边
//   kit.bar({ icon, progress, dims: [{ icon, v }] } | null)  // 左上日钟下面一小条：正在干的一班（进度 + 每项几颗星）
//   await kit.card({ icon, stars, rows, coins, buttons })     // 拇指区底部的一张结果卡（图片优先）；返回点了哪个按钮的 id（点空白收起 = null）
//     按钮可以写代价：{ id, label, icon, gives: [{ icon: 'coin', value: 40 }, { icon: 'heart', value: -3 }] }（第 2 轮加的可选字段）；
//     ≥ 2 个按钮的卡点外面不关（抖一下），纯通知卡点外面就关
//   await kit.wheel(人或点, [{ id, icon, label }], { multi }) // 围着一个点的图标转盘（开方、勾违规）；返回选了的 id[]（点转盘外面 = null）
//     每个盘下面常驻名字（≤ 4 个字）；按住在盘之间滑，按着的盘和它的名字牌变色；在盘上松手 = 选，滑回中间松手 = 不选（转盘还开着）
//   kit.stamp('cart', '场地小车')                             // 解锁：右上角一枚徽章落下 + 一行字（几个连着来就排队）
//   await kit.sheet({ title, rows, total })                  // 收盘结算卡（一行一个图标 + 一句 + 钱，一行行亮出来，总数滚上去）
//   kit.log(lines)                                            // 因果日志（右下"日志"按钮开），按天分组，新的在上
// ?kitsheet=1：所有组件的各种状态摆成一页（组件画廊，评判用）。
import type * as THREE from 'three';
import { Vector3 } from 'three';
import type { Anchor, Play } from '../play';
import { PAL } from '../render/palette';
import { COIN_KEYS, CREAM, hex, INK, INK_SHADOW, PALE_SUN } from './colors';
import { textCanvas } from './font';
import { ICONS, iconRows, iconSpriteOf, MINI, miniSpriteOf, registerIcons } from './icons';
import { signCanvas } from './kit2-draw';
import { isSign } from './kit2-logic';
import { actIcon, costChip, px, SHEET_CSS, tap } from './sheet';
import { blit, rasterize, type Sprite, spriteCanvas } from './sprite';

export type Tone = 'gain' | 'coin' | 'loss' | 'favor' | 'plain';

export interface KitRow {
  icon: string;
  /** 一句（短）；没有就只有图标 */
  text?: string;
  /** 数字（钱、+好感）；正负决定颜色 */
  value?: number | string;
  /** 0..3 星 */
  stars?: number;
  /** 发票上这一项今天第一次出现：那一行微微亮一下，不加说明（INTEG-2，game.firstSeen） */
  fresh?: boolean;
}

export interface KitButton {
  id: string;
  label: string;
  icon?: string;
  primary?: boolean;
  /**
   * 选这个换来 / 付出什么（准则 2）：画在按钮里靠右，小图标 + 点阵数（正绿负红），例如开单 [金币 +40][心 −3]。
   * 有任何一个按钮写了它，按钮就竖着排满宽。（第 2 轮加的可选字段）
   */
  gives?: { icon: string; value: number | string }[];
}

export interface KitCard {
  icon: string;
  title?: string;
  stars?: number;
  rows?: KitRow[];
  coins?: number;
  buttons?: KitButton[];
  /** 自动收起（秒）；不给 = 等点 */
  sec?: number;
  /**
   * 卡讲的是谁（场景里的人 Object3D / 点，或演员表的 personId）：卡头换成他的像素肖像（同人物卡），卡开着时他头顶一个草帽色箭头。
   * （第 4 版加的可选字段；要 mount 时给了 who / focus 才画）
   */
  who?: Anchor | string;
}

export type RingTint = 'gold' | 'cream' | 'green';

export interface WheelOpt {
  id: string;
  icon: string;
  label: string;
}

/** 日志的一行（GameState.log 的 LogLine 直接能传：f、cash、favor 有就画） */
export interface KitLogLine {
  text: string;
  day: number;
  minute: number;
  f?: string;
  cash?: number;
  favor?: number;
}

export interface HudKit {
  float(at: Anchor, text: string, tone?: Tone, icon?: string): void;
  /** tint：环的颜色（cream 默认；gold = 大脚怪那种暖黄的"想做的事"圈；green）。第 3 版加的可选参数 */
  ring(key: string, at: Anchor | null, value?: number, icon?: string, tint?: RingTint): void;
  /**
   * 头顶常驻的小图标（巡查要查的人、摊位满了……）：同 key 更新，at = null 去掉；人走出画面时贴在画面边上。
   * tone 决定小圆牌的底色（plain 奶油、gain 绿、coin 金、loss 红）。（第 2 轮加的）
   */
  mark(key: string, at: Anchor | null, icon?: string, tone?: Tone): void;
  bar(b: { icon: string; progress: number; dims?: { icon: string; v: number }[] } | null): void;
  card(c: KitCard): Promise<string | null>;
  wheel(at: Anchor, opts: WheelOpt[], o?: { multi?: boolean; title?: string }): Promise<string[] | null>;
  stamp(icon: string, text: string): void;
  /** invoice：发票的样子（每行的钱后面一枚金币，第一次出现的行亮一下；INTEG-2） */
  sheet(s: { title: string; rows: KitRow[]; total?: number; invoice?: boolean }): Promise<void>;
  log(lines: KitLogLine[]): void;
  /** 每帧（hud.frame 之后）：跟着世界点挪 */
  frame(): void;
  readonly root: HTMLElement;
}

/** 玩家看得见的字（以后进 i18n） */
const TXT = {
  ok: '好',
  unlock: '解锁',
  log: '日志',
  logEmpty: '还没有事。',
  day: (d: number) => `第 ${d} 天`,
  today: '今天',
  pick: '选好了',
  idle: '今天没人在岗、没有客人，账不动',
};

// 碎心（好感跌了）：心中间一道裂缝，两半错开一格
registerIcons({}, { heartBreak: iconRows('.RR.RR.', 'RWRR.Rr', 'RRR.RRr', '.RR.Rr.', '..R.r..', '...r...') });

const ramp = (k: keyof typeof PAL, i: 0 | 1 | 2) => PAL[k].ramp[i];
/**
 * 浮动数字的颜色（都比草帽淡；绿 = 鼠尾草亮档、金 = 金币、红 = 红衣亮档）。好感和卡、日志里一样：心 + 正绿负红（第 1 轮评判：别用第三种颜色）。
 */
const TONE: Record<Tone, number> = {
  gain: ramp('sage', 0),
  coin: COIN_KEYS.Y,
  loss: ramp('clothRed', 0),
  favor: ramp('sage', 0),
  plain: CREAM,
};
/** 浮动数字默认带的小图标 */
const TONE_ICON: Partial<Record<Tone, string>> = { coin: 'coin', favor: 'heart' };
/** 日志里每个玩法的小图标 */
const F_ICON: Record<string, string> = {
  s1: 'clock',
  s2: 'star',
  s3: 'key',
  s4: 'ball',
  s5: 'ticket',
  s6: 'string',
  s7: 'heart',
  s8: 'sign',
  s9: 'stall',
  core: 'note',
};

const ink = hex(INK);
const shadow = hex(INK_SHADOW);
const cream = hex(CREAM);
/** 奶油牌子的暗边（招牌漆中档） */
const creamMid = hex(ramp('signPaint', 1));
const ironMid = ramp('ironwork', 1);
const GREEN = ramp('sage', 0);
const GREEN_DARK = ramp('sage', 1);
/** 纸上的正负数 */
const POS = ramp('sage', 2);
const NEG = ramp('clothRed', 1);
const sp = (n: number) => `calc(var(--s) * ${n}px)`;
/** 像素牌子：墨色缺角描边（上下左右各一纹素，角上空着）+ 下面一纹素深影 + 底边一纹素暗奶油 */
const PANEL = (bg: string, edge: string) =>
  `background:${bg};box-shadow:inset 0 ${sp(-1)} 0 0 ${edge},${sp(1)} 0 0 0 ${ink},${sp(-1)} 0 0 0 ${ink},0 ${sp(1)} 0 0 ${ink},0 ${sp(-1)} 0 0 ${ink},0 ${sp(2)} 0 0 ${shadow},${sp(1)} ${sp(1)} 0 0 ${shadow},${sp(-1)} ${sp(1)} 0 0 ${shadow};`;
const OUTLINE = `text-shadow:1px 0 0 ${ink},-1px 0 0 ${ink},0 1px 0 ${ink},0 -1px 0 ${ink},1px 1px 0 ${ink},-1px 1px 0 ${ink},1px -1px 0 ${ink},-1px -1px 0 ${ink},0 2px 0 ${shadow};`;

const CSS = `
.kit-root{--s:2;position:fixed;inset:0;pointer-events:none;z-index:7;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
  color:${cream};font:600 13px/1.3 "PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif;letter-spacing:.5px}
.kit-root [hidden]{display:none!important}
.kit-root *,.kit-root *::before{box-sizing:border-box}
.kit-px{display:block;image-rendering:pixelated;image-rendering:crisp-edges;flex:none}
.kit-t{white-space:nowrap;${OUTLINE}}
.kit-ti{color:${ink};font-weight:700}
.kit-root button{border:0;margin:0;padding:0;background:none;font:inherit;color:inherit;cursor:pointer;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent}
.kit-veil{position:absolute;inset:0;pointer-events:auto;touch-action:none}
.kit-veil.dim{background:rgba(23,18,48,.28)}

/* 浮动数字、进度环：跟着世界点，transform 定位 */
.kit-float,.kit-ring{position:absolute;left:0;top:0;will-change:transform}
.kit-float{display:flex;align-items:center;gap:${sp(1)}}
.kit-float.pop>*{animation:kit-pop .24s steps(3,end)}
@keyframes kit-pop{0%{transform:scale(.4)}60%{transform:scale(1.25)}100%{transform:scale(1)}}
/* 跟着世界点的东西用 transform 定位，弹一下用独立的 scale（不和定位打架） */
.kit-ring.full{animation:kit-pops .3s steps(3,end)}
@keyframes kit-pops{0%{scale:.4}60%{scale:1.25}100%{scale:1}}
.kit-mark.edge{opacity:.85}
/* 世界符号（! ? $，INTEG-2）：不套小圆牌，一跳一跳 */
.kit-mark.sign{animation:kit-bob .9s steps(2,end) infinite}
@keyframes kit-bob{50%{translate:0 calc(var(--s) * -1px)}}

/* 一班的条：左上日钟下面，没有底板（图标、条、星都自带描边）。第一行 = 岗位 + 进度，下面评分项两个一行（宽 ≤ 40%） */
.kit-bar{position:absolute;left:max(8px,env(safe-area-inset-left));top:calc(max(6px,env(safe-area-inset-top)) + var(--s) * 52px);
  display:grid;grid-template-columns:auto auto;justify-items:start;align-items:center;gap:${sp(1)} ${sp(5)}}
.kit-bar .hdr{grid-column:1/-1;display:flex;align-items:center;gap:${sp(2)}}
.kit-bar .dim{display:flex;align-items:center;gap:${sp(1)}}
.kit-bar .pips{display:flex;gap:0}
.kit-bar .pips .on{animation:kit-pop .3s steps(3,end)}

/* 奶油牌子（卡、结算卡、日志、转盘的小牌子） */
.kit-panel{${PANEL(cream, creamMid)}}
.kit-sign{${PANEL(cream, creamMid)}padding:${sp(1)} ${sp(4)};white-space:nowrap}

/* 纸卡（结果卡、结算卡、日志）：外壳是 sheet.ts 的 .pxs-sheet（和人物卡、看板同一张纸、同一套升起 / 收起 / 关），这里只排里面 */
.kit-shade{z-index:21}
/* 纯通知的卡：遮罩不接点按（场景、右下按钮照常能点），只有卡本身接 */
.kit-shade.thru{pointer-events:none;touch-action:auto}
.pxs-kit.thru{pointer-events:auto}
.pxs-kit{display:flex;flex-direction:column;color:${ink};font:500 14px/1.35 "PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif;letter-spacing:.5px}
.pxs-kit .pxs-body{display:flex;flex-direction:column;gap:${sp(4)};min-height:0;flex:1 1 auto}
.pxs-kit.kit-sheet{max-height:min(66vh,580px)}
@media (orientation:landscape){.pxs-kit.side-l{right:auto;left:max(calc(var(--s) * 4px),env(safe-area-inset-left))}.pxs-kit.kit-sheet{max-height:calc(100vh - 40px)}}
/* 要你选的卡点外面不关：抖一下（独立的 translate，不和纸卡的定位 transform 打架） */
.pxs-kit.shake{animation:kit-shake .3s steps(6,end)}
@keyframes kit-shake{20%,60%{translate:-6px 0}40%,80%{translate:6px 0}}
.pxs-kit .hd{display:flex;align-items:center;gap:${sp(5)}}
.pxs-kit .hd .ttl{display:flex;flex-direction:column;gap:${sp(2)};min-width:0}
/* 卡讲的是谁：像素肖像从卡顶探出来（同人物卡的 .pxc-pic） */
.pxs-kit .kit-pic{flex:none;margin-top:calc(var(--s) * -16px);box-shadow:2px 0 0 0 ${ink},-2px 0 0 0 ${ink},0 2px 0 0 ${ink},0 -2px 0 0 ${ink},0 4px 0 0 ${shadow}}
.kit-stars{display:flex;gap:${sp(1)}}
.kit-stars .on{animation:kit-pop .3s steps(3,end)}
.kit-chips{display:flex;flex-wrap:wrap;gap:${sp(3)} ${sp(8)}}
.kit-chip{display:flex;align-items:center;gap:${sp(2)}}
.kit-rows{display:flex;flex-direction:column;gap:${sp(2)}}
.kit-row{display:flex;align-items:center;gap:${sp(3)};min-height:${sp(12)}}
.kit-row .txt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kit-row .v{margin-left:auto}
.kit-coins{display:flex;align-items:center;gap:${sp(3)}}
.kit-foot{display:flex;align-items:center;gap:${sp(4)}}
.kit-foot .sp,.kit-coins .sp{flex:1}
.pxs-kit .tot .pxs-name{font-size:18px}
/* 纸卡上的按钮：人物卡同款的凸起小按钮（.pxs-big），横着排：小图标 + 名字，代价靠右 */
.kit-btns.row{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:${sp(4)}}
.kit-btns.col{display:flex;flex-direction:column;gap:${sp(3)}}
.pxs-kit .kit-pb{flex-direction:row;justify-content:center;gap:${sp(3)};min-height:52px;padding:0 ${sp(5)};font:700 14px/1.2 "PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif;color:${ink}}
.kit-btns.col .kit-pb{justify-content:flex-start}
.pxs-kit .kit-pb .lb{display:flex;align-items:center;gap:${sp(2)}}
.pxs-kit .kit-pb.pri{background:${creamMid}}
.kit-pb .gv{margin-left:auto;display:flex;align-items:center;gap:${sp(4)}}
.kit-pb .gv>div{display:flex;align-items:center;gap:${sp(1)}}
.kit-pb .gvt{font-size:12px;font-weight:700}
/* 旧的深色按钮（转盘多选的"选好了"） */
.kit-btn{min-width:56px;min-height:48px;padding:0 ${sp(6)};display:flex;align-items:center;justify-content:center;gap:${sp(2)};
  ${PANEL(ink, hex(INK_SHADOW))}color:${cream};font-weight:700;font-size:14px}
.kit-btn.down{transform:translateY(${sp(1)})}
/* 结算卡、日志：中间一段能滚（行不被压扁） */
.pxs-kit .list{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;display:flex;flex-direction:column;gap:${sp(2)};min-height:0;flex:1 1 auto}
.pxs-kit .list>*{flex-shrink:0}
.kit-row.lg{align-items:flex-start;padding:${sp(1)} 0}
.kit-row.lg>.kit-px,.kit-row.lg>.tm{margin-top:${sp(1)}}
.kit-row.lg .txt{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.kit-row .vals{display:flex;flex-direction:column;align-items:flex-end;gap:${sp(1)};margin-left:auto}
.kit-row .vals>div{display:flex;align-items:center;gap:${sp(1)}}
.kit-row.wait{opacity:0}
.kit-row.show{animation:kit-in .18s steps(3,end)}
/* 发票上第一次出现的一项：那一行底下微微亮两下（淡日黄），不加说明（INTEG-2） */
.kit-row.fresh{position:relative;isolation:isolate}
.kit-row.fresh::before{content:"";position:absolute;inset:0 ${sp(-2)};background:${hex(PALE_SUN)};opacity:0;z-index:-1;animation:kit-fresh 1.6s steps(8,end) var(--fd,.6s) both}
@keyframes kit-fresh{0%{opacity:0}25%{opacity:.6}50%{opacity:.15}75%{opacity:.5}100%{opacity:0}}
.kit-row .vc{display:flex;align-items:center;gap:${sp(1)};margin-left:auto}
@keyframes kit-in{0%{opacity:0;transform:translateX(-8px)}100%{opacity:1;transform:none}}
.pxs-kit .dayhd{display:flex;align-items:center;gap:${sp(3)};margin-top:${sp(2)}}
.pxs-kit .dayhd .pxs-rule{flex:1}
.pxs-kit .sub{opacity:.6;font-size:12px;font-weight:600}
.pxs-kit .tm{width:${sp(24)};display:flex}

/* 转盘：贴着人，一圈奶油圆盘 */
.kit-wheel{position:absolute;left:0;top:0;width:0;height:0}
.kit-wheel .opt{position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;display:grid;place-items:center;pointer-events:none}
.kit-wheel .opt>*{grid-area:1/1}
.kit-wheel .opt.in{animation:kit-pop .24s steps(3,end) both}
.kit-wheel .opt.down>*{transform:translateY(${sp(1)})}
/* 按着一个盘时：别的盘压暗一点 */
.kit-wheel.pressing .opt:not(.down){filter:brightness(.78)}
.kit-wheel .opt .tick{align-self:start;justify-self:end;margin:2px 0 0 0}
.kit-wheel .lbl{position:absolute;left:0;top:0;transform:translate(-50%,-100%);pointer-events:none}
.kit-wheel .lbl .kit-ti{font-size:13px}
.kit-wheel .nm{position:absolute;transform:translateX(-50%);pointer-events:none;white-space:nowrap;padding:0 4px;font:700 11px/16px "PingFang SC","Hiragino Sans GB","Noto Sans SC",system-ui,sans-serif;letter-spacing:0;
  color:${ink};background:${cream};box-shadow:1px 0 0 0 ${ink},-1px 0 0 0 ${ink},0 1px 0 0 ${ink},0 -1px 0 0 ${ink},0 2px 0 0 ${shadow}}
.kit-wheel .nm.down{background:${ink};color:${cream}}
.kit-wheel.pressing .nm:not(.down){opacity:.7}
.kit-wheel .okb{position:absolute;left:0;top:0;transform:translate(-50%,0);white-space:nowrap}

/* 解锁：上方一枚徽章落下来 */
.kit-stamp{position:absolute;right:max(6px,env(safe-area-inset-right));top:calc(max(6px,env(safe-area-inset-top)) + var(--s) * 20px);display:flex;flex-direction:column;align-items:flex-end;gap:0}
.kit-stamp .badge{display:grid;place-items:center}
.kit-stamp .badge>*{grid-area:1/1}
.kit-stamp .rays{animation:kit-blink .4s steps(2,end) infinite}
@keyframes kit-blink{50%{opacity:.35}}
.kit-stamp .cap{display:flex;align-items:center;gap:${sp(3)};max-width:calc(100vw - 20px);margin-right:${sp(2)}}
.kit-stamp .cap .kit-t{white-space:normal;text-align:right}
.kit-stamp .kit-t{font-size:15px}

/* 组件画廊（?kitsheet=1） */
.kit-gal{position:fixed;inset:0;z-index:60;overflow-y:auto;pointer-events:auto;padding:8px 10px 60px;touch-action:pan-y;
  background:linear-gradient(rgba(23,18,48,.18),rgba(23,18,48,.18))}
.kit-gal section{margin:0 0 14px}
.kit-gal h3{margin:0 0 6px;display:inline-block;font:700 13px/1.3 "PingFang SC",system-ui,sans-serif;color:${ink};${PANEL(cream, creamMid)}padding:2px 8px}
.kit-gal .stage{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:14px 18px;padding:10px 8px;min-height:40px}
.kit-gal .sw{display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;padding:10px 10px}
.kit-gal .sw.light{background:${hex(ramp('concrete', 0))}}
.kit-gal .sw.court{background:${hex(ramp('cliffLip', 1))}}
.kit-gal .sw.dark{background:${hex(ramp('underside', 1))}}
.kit-gal .st{position:static!important;transform:none!important;animation:none}
.kit-gal .kit-row.fresh::before{animation-iteration-count:infinite;animation-duration:2.4s}
.kit-gal .pxs-sheet{position:relative!important;left:auto!important;right:auto!important;bottom:auto!important;transform:none!important;animation:none!important;width:100%!important;max-width:420px!important;margin:30px 0 10px}
.kit-gal .cell{display:flex;flex-direction:column;align-items:center;gap:3px}
.kit-gal .cap{font:600 10px/1.2 system-ui,sans-serif;color:${cream};${OUTLINE}}
.kit-gal .wst{position:relative;height:330px;flex:1 1 100%;touch-action:none}
.kit-gal .kit-stamp.st{align-items:center}
`;

/** 像素圆盘（直径 d 纹素）：fill 底、1 纹素墨边、右下一圈暗档（立体），下面一纹素深影 */
function discCanvas(d: number, fill: number, shade: number, edge = INK): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = d;
  c.height = d + 1;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = d / 2;
  for (let y = 0; y <= d; y++)
    for (let x = 0; x < d; x++) {
      const q = Math.hypot(x + 0.5 - r, y + 0.5 - r);
      if (q <= r) {
        const sh = Math.hypot(x + 0.5 - r + 1, y + 0.5 - r + 1) > r - 1;
        g.fillStyle = hex(q > r - 1 ? edge : sh ? shade : fill);
        g.fillRect(x, y, 1, 1);
      } else if (Math.hypot(x + 0.5 - r, y - 0.5 - r) <= r) {
        g.fillStyle = hex(INK_SHADOW);
        g.fillRect(x, y, 1, 1);
      }
    }
  return c;
}

/** 头顶的进度环（17 纹素）：外墨边、2 纹素的带（空 = 招牌漆暗档的淡紫，0 的时候不是一整圈深墨；满的那段 = 奶油，整圈满 = 绿）、内墨边、奶油的心 + 小图标 */
/** 环的颜色：[走过的那段, 没走的那段, 满了整圈]。没走的那段都是浅色（0 的时候不是一圈黑） */
const RING_TINT: Record<RingTint, [number, number, number]> = {
  cream: [CREAM, ramp('signPaint', 2), ramp('sage', 0)],
  gold: [PALE_SUN, ramp('dryTuft', 1), PALE_SUN],
  green: [ramp('sage', 0), ramp('signPaint', 2), ramp('sage', 0)],
};
function ringCanvas(v: number, glyph: Sprite | null, tint: RingTint = 'cream'): HTMLCanvasElement {
  const [cDone, cTodo, cFull] = RING_TINT[tint];
  const d = 17;
  const c = document.createElement('canvas');
  c.width = d;
  c.height = d + 1;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = d / 2;
  const full = v >= 1;
  for (let y = 0; y <= d; y++)
    for (let x = 0; x < d; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const q = Math.hypot(dx, dy);
      let col: number | null = null;
      if (q <= r) {
        if (q > r - 1 || (q > 3.6 && q <= 4.6)) col = INK;
        else if (q > 4.6) {
          // 从 12 点顺时针
          let a = Math.atan2(dx, -dy) / (Math.PI * 2);
          if (a < 0) a += 1;
          col = full ? cFull : a < v ? cDone : cTodo;
        } else col = CREAM;
      } else if (Math.hypot(dx, dy - 1) <= r) col = INK_SHADOW;
      if (col !== null) {
        g.fillStyle = hex(col);
        g.fillRect(x, y, 1, 1);
      }
    }
  if (glyph) {
    const { w, h, px } = rasterize(glyph, false);
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    (tmp.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(px, w, h), 0, 0);
    g.drawImage(tmp, Math.floor((d - w) / 2), Math.floor((d - h) / 2));
  }
  return c;
}

/**
 * 头顶的小圆徽章（15 纹素，第 3 版）：奶油底、墨边，里面一圈 1 纹素的色调边（好 / 坏），中间小图标保留原色；
 * 右上角一个 5 纹素的色调小角标（和心情泡的水滴形分开）。
 */
function markCanvas(glyph: Sprite, tone: number): HTMLCanvasElement {
  const d = 15;
  const out = document.createElement('canvas');
  out.width = d + 2;
  out.height = d + 3;
  const g = out.getContext('2d') as CanvasRenderingContext2D;
  const put = (x: number, y: number, c: number) => {
    g.fillStyle = hex(c);
    g.fillRect(x, y, 1, 1);
  };
  const r = d / 2;
  const oy = 2;
  for (let y = 0; y <= d; y++)
    for (let x = 0; x < d; x++) {
      const q = Math.hypot(x + 0.5 - r, y + 0.5 - r);
      if (q <= r) put(x, y + oy, q > r - 1 ? INK : q > r - 2 ? tone : CREAM);
      else if (Math.hypot(x + 0.5 - r, y - 0.5 - r) <= r) put(x, y + oy, INK_SHADOW);
    }
  const { w, h, px } = rasterize(glyph, false);
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  (tmp.getContext('2d') as CanvasRenderingContext2D).putImageData(new ImageData(px, w, h), 0, 0);
  g.drawImage(tmp, Math.floor((d - w) / 2), Math.floor((d - h) / 2) + oy);
  // 右上角标：5×5，墨边、色调心
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 5; x++) {
      const corner = (x === 0 || x === 4) && (y === 0 || y === 4);
      if (corner) continue;
      put(d - 3 + x, y, x === 0 || x === 4 || y === 0 || y === 4 ? INK : tone);
    }
  return out;
}

/** 一班的进度条（w × 6 纹素）：墨边缺角、空 = 铁艺中档、满的 = 奶油（顶上一行白）、整条满 = 绿；下面一纹素深影 */
function trackCanvas(w: number, v: number): HTMLCanvasElement {
  const h = 6;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const put = (x: number, y: number, col: number) => {
    g.fillStyle = hex(col);
    g.fillRect(x, y, 1, 1);
  };
  const inner = w - 2;
  const fill = Math.round(Math.max(0, Math.min(1, v)) * inner);
  const full = v >= 1;
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w; x++) {
      const corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 2);
      if (corner) continue;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 2) put(x, y, INK);
      else if (x - 1 < fill) put(x, y, full ? (y === 1 ? CREAM : GREEN) : y === 1 ? ramp('clothWhite', 0) : CREAM);
      else put(x, y, y === 1 ? INK : ironMid);
    }
  for (let x = 1; x < w - 1; x++) put(x, h - 1, INK_SHADOW);
  return c;
}

/** 点阵数字（钱、+3、07:30）：和 HUD 的钱、纸卡的 costChip 同一套（font.ts 的 5×7），场景上带 1 纹素墨描边 + 深影 */
function dotCanvas(text: string, color: number, outline = true): HTMLCanvasElement {
  return textCanvas(text, outline ? { color } : { color, outline: null });
}
const DOT = /^[0-9+\-,.:/%·]+$/;
/** 一句话末尾的 ★★☆ → 拿出来画成像素星（第 1 轮评判：系统字的星是第三种星） */
function splitStars(text: string): { text: string; stars?: number } {
  const m = /\s*([★☆]+)\s*$/.exec(text);
  if (!m) return { text };
  return { text: text.slice(0, m.index), stars: [...m[1]].filter((c) => c === '★').length };
}
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
/** 纸上的数的颜色：正 = 鼠尾草中档、负 = 红衣中档（纸上不描边，要深一档才看得清），0 / 字 = 墨 */
function valueTone(v: number | string): number {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v).replace(/,/g, ''));
  if (Number.isNaN(n) || n === 0) return INK;
  return n > 0 ? POS : NEG;
}
/**
 * 一项代价（按钮上、人物卡的游戏行上都用这一个）：小图标 + 点阵数（costChip，正绿负红），或者一两个字（"明天"、"半天"），墨字。
 * 代价图标的约定：coin 钱、heart 好感、clock 花时间、director 占用总监、risk 以后的风险、stall / net / … 那样东西。
 */
/** 按钮上能写的代价：总监当下确定要付的钱、时间、占用总监（review-2 第 0 条：后果不预先写） */
export const PAID_NOW = new Set(['coin', 'clock', 'director']);
const paidNow = (g: { icon: string }) => PAID_NOW.has(g.icon);

export function giveChip(g: { icon: string; value: number | string }): HTMLElement {
  const d = document.createElement('div');
  d.className = 'kit-give';
  d.style.cssText = 'display:flex;align-items:center;gap:2px';
  d.appendChild(px(spriteCanvas(miniSpriteOf(g.icon), `kit-mini-${g.icon}`, true)));
  if (typeof g.value === 'string' && !DOT.test(g.value)) {
    const t = document.createElement('span');
    t.className = 'gvt';
    t.style.cssText = 'font-size:12px;font-weight:700';
    t.textContent = g.value;
    d.appendChild(t);
  } else {
    const s = typeof g.value === 'number' ? signed(g.value) : g.value;
    d.appendChild(px(costChip(null, s, valueTone(g.value))));
  }
  return d;
}

export interface MountKitOpts {
  play: Play;
  canvas: HTMLCanvasElement;
  scale?: number;
  /** KitCard.who → 头顶箭头要指的点 + 卡头的像素肖像（32×32）；clubwalk/game/mount.ts 用演员表给 */
  who?: (w: Anchor | string) => { anchor: Anchor | null; portrait: HTMLCanvasElement | null } | null;
  /** 头顶的草帽色箭头（像素 HUD 的 focus） */
  focus?: (a: Anchor | null) => void;
}

export function mountKit(o: MountKitOpts): HudKit {
  const { play, canvas } = o;
  const S = o.scale ?? 2;
  // 纸卡和人物卡同一套样式（sheet.ts）：这里也确保它进了 <head>
  if (!document.getElementById('pxs-css')) {
    const st = document.createElement('style');
    st.id = 'pxs-css';
    st.textContent = SHEET_CSS;
    document.head.appendChild(st);
  }
  if (!document.getElementById('kit-css')) {
    const st = document.createElement('style');
    st.id = 'kit-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'kit-root';
  root.style.setProperty('--s', String(S));
  document.body.appendChild(root);

  // ── 像素图 → 页面 ──
  /** canvas（1 纹素 = 1 像素）→ 页面上的一份，k 倍纹素 */
  const view = (src: HTMLCanvasElement, k = 1, cls = '') => {
    const c = document.createElement('canvas');
    c.className = `kit-px ${cls}`.trim();
    blit(c, src, S * k);
    return c;
  };
  /** 大图标（≤ 18 纹素 + 墨描边 + 深影） */
  const iconEl = (id: string, k = 1) => view(spriteCanvas(iconSpriteOf(id), `kit-${id}`, true), k);
  /** 小图标（≤ 9 纹素 + 墨描边 + 深影） */
  const miniEl = (id: string, k = 1, cls = '') => view(spriteCanvas(miniSpriteOf(id), `kit-mini-${id}`, true), k, cls);
  /** 点阵数字（5×7，带墨描边 + 深影） */
  const digits = (s: string, color: number = CREAM, k = 1) => view(dotCanvas(s, color), k);
  /** 话：场景上 = 奶油 + 墨描边；牌子上 = 墨字 */
  const say = (s: string, onPanel = false, color?: number) => {
    const e = document.createElement('span');
    e.className = onPanel ? 'kit-ti' : 'kit-t';
    if (color !== undefined) e.style.color = hex(color);
    e.textContent = s;
    return e;
  };
  /** 一个数：能用点阵就点阵，不能（汉字）就用话 */
  const num = (s: string, color: number, k = 1) => (DOT.test(s) ? digits(s, color, k) : say(s, false, color));
  const starsEl = (n: number, of = 3, small = false) => {
    const e = document.createElement('div');
    e.className = 'kit-stars';
    for (let i = 0; i < of; i++) e.appendChild(miniEl(i < n ? (small ? 'pip' : 'star') : small ? 'pipOff' : 'starOff'));
    return e;
  };
  const div = (cls: string, ...kids: (Node | null | false | undefined)[]) => {
    const e = document.createElement('div');
    e.className = cls;
    for (const k of kids) if (k) e.appendChild(k);
    return e;
  };
  const giveEl = giveChip;

  const tapper = (el: HTMLElement, onTap: () => void, onDown?: () => void, onOut?: () => void) => {
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      el.classList.add('down');
      onDown?.();
    });
    el.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      if (!el.classList.contains('down')) return;
      el.classList.remove('down');
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      if (hit && (hit === el || el.contains(hit))) onTap();
      else onOut?.();
    });
    el.addEventListener('pointercancel', () => {
      el.classList.remove('down');
      onOut?.();
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  const anchorPos = (a: Anchor): { x: number; y: number } | null => {
    let v: THREE.Vector3 | null = null;
    if (typeof a === 'function') v = a();
    else if ((a as { isObject3D?: boolean }).isObject3D) {
      const ob = a as THREE.Object3D;
      v = ob.getWorldPosition(new (ob.position.constructor as typeof THREE.Vector3)());
      v.y += 2.1;
    } else v = (a as THREE.Vector3).clone();
    if (!v) return null;
    return play.project(v, canvas.clientWidth, canvas.clientHeight);
  };
  /** 对齐到纹素（不糊） */
  const snap = (n: number) => Math.round(n / S) * S;

  // ── 浮动数字 ──
  const buildFloat = (text: string, tone: Tone, icon?: string) => {
    const el = div('kit-float pop');
    // 好感不飘数（review-2 第 0 条，用户 2026-11-27）：只一颗心（涨）或碎心（跌），传进来的数不画
    if (tone === 'favor') {
      const down = text.trim().startsWith('-') || text.trim().startsWith('−');
      el.appendChild(miniEl(down ? 'heartBreak' : (icon ?? 'heart')));
      return el;
    }
    const ic = icon ?? TONE_ICON[tone];
    if (ic) el.appendChild(miniEl(ic));
    const col = tone === 'gain' ? (text.trim().startsWith('-') ? TONE.loss : TONE.gain) : TONE[tone];
    el.appendChild(num(text, col));
    return el;
  };
  const floats: { el: HTMLElement; at: Anchor; t0: number; lane: number }[] = [];

  // ── 进度环 ──
  const rings = new Map<
    string,
    { el: HTMLCanvasElement; at: Anchor; v: number; icon?: string; tint?: RingTint; drawn: string }
  >();
  const drawRing = (el: HTMLCanvasElement, v: number, icon?: string, tint?: RingTint) => {
    const full = v >= 1;
    const glyph = full ? MINI.check : icon ? miniSpriteOf(icon) : null;
    blit(el, ringCanvas(v, glyph, tint), S);
  };

  // ── 头顶常驻小图标 ──
  const marks = new Map<string, { el: HTMLCanvasElement; at: Anchor; icon: string; tone: Tone; drawn: string }>();
  /** 小徽章的色调边：奶油 = 墨中档（没有好坏），绿、金、红 */
  const MARK_TONE: Record<Tone, number> = {
    plain: ironMid,
    gain: GREEN_DARK,
    favor: GREEN_DARK,
    coin: COIN_KEYS.y,
    loss: ramp('clothRed', 1),
  };
  /** 头顶已经占了多高（每个人头上一层：进度环或小徽章，徽章在有环时挪到环左边），浮动数字从上面冒 */
  const headStack = (at: Anchor) => {
    for (const r of rings.values()) if (r.at === at) return 36;
    for (const m of marks.values()) if (m.at === at) return 36;
    return 0;
  };

  // ── 条 ──
  let barEl: HTMLElement | null = null;
  let barKey = '';
  let barStars: number[] = [];
  const buildBar = (
    b: { icon: string; progress: number; dims?: { icon: string; v: number }[] },
    prev: number[] = [],
  ) => {
    const el = div('kit-bar');
    el.appendChild(div('hdr', miniEl(b.icon), view(trackCanvas(40, b.progress))));
    const now: number[] = [];
    (b.dims ?? []).forEach((d, i) => {
      const n = Math.max(0, Math.min(3, Math.round(d.v * 3)));
      now.push(n);
      const pips = div('pips');
      for (let k = 0; k < 3; k++) {
        const p = miniEl(k < n ? 'pip' : 'pipOff');
        // 新亮的那颗星弹一下
        if (k < n && k >= (prev[i] ?? n)) p.classList.add('on');
        pips.appendChild(p);
      }
      el.appendChild(div('dim', miniEl(d.icon), pips));
    });
    return { el, now };
  };

  // ── 纸卡（结果卡、结算卡、日志）：和人物卡、看板同一张纸 —— sheet.ts 的 .pxs-sheet（奶油纸、1 纹素墨边、下面一纹素深影、
  //    从底下升起、往下滑收起、右上探出"关"的小纸条），点按一律 sheet.ts 的 tap()（挡幽灵点击），数字和代价一律 costChip 的点阵 ──
  /** 纸上的数（点阵、不描边）：正绿负红，0 / 字 = 墨 */
  const paperNum = (v: number | string, k = 1, color?: number) => {
    const s = typeof v === 'number' ? signed(v) : v;
    const c = px(costChip(null, s, color ?? valueTone(v)), k);
    c.classList.add('v');
    return c;
  };
  /** 一张纸卡的外壳：close 给了就有右上"关"的小纸条 */
  const paperEl = (panel: string, close: (() => void) | null) => {
    const el = div(`pxs-sheet pxs-${panel} pxs-kit`);
    el.dataset.panel = panel;
    const body = div('pxs-body');
    el.appendChild(body);
    if (close) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'pxs-btn pxs-x';
      x.setAttribute('aria-label', 'close');
      const xt = div('pxs-tab');
      xt.appendChild(px(actIcon('close')));
      x.appendChild(xt);
      tap(x, () => close());
      el.appendChild(x);
    }
    return { el, body };
  };
  /** 纸卡上的按钮（同人物卡的凸起小按钮 .pxs-big）：小图标 + 名字 + 代价（小图标 + 点阵数，或一两个字） */
  const paperBtn = (b: KitButton, onTap: () => void) => {
    const be = document.createElement('button');
    be.type = 'button';
    be.className = `pxs-btn pxs-big kit-pb${b.primary ? ' pri' : ''}`;
    be.setAttribute('aria-label', b.label);
    const head = div('lb');
    if (b.icon) head.appendChild(miniEl(b.icon));
    const t = document.createElement('span');
    t.textContent = b.label;
    head.appendChild(t);
    be.appendChild(head);
    // 只画总监当下确定要付的：钱、时间、占用总监（review-2 第 0 条）；别的（好感、声望、风险……）接口照收，不画
    const gv = (b.gives ?? []).filter(paidNow);
    if (gv.length) be.appendChild(div('gv', ...gv.map(giveEl)));
    tap(be, onTap);
    return be;
  };
  /** 卡讲的是谁：像素肖像（从卡顶探出来，同人物卡）；没有就是大图标 */
  const whoPic = (w: Anchor | string | undefined) => {
    if (!w || !o.who) return null;
    try {
      return o.who(w)?.portrait ?? null;
    } catch {
      return null;
    }
  };

  // ── 结果卡 ──
  const buildCard = (c: KitCard, finish: (id: string | null) => void, animate = true) => {
    const btns = c.buttons ?? [];
    const choose = btns.length >= 2;
    const { el, body } = paperEl('kitcard', choose ? null : () => finish(null));
    el.classList.add('kit-card');
    // 头：肖像（讲的是谁）或大图标 + 标题 + 大星
    const pic = whoPic(c.who);
    const hd = div('hd', pic ? px(pic, 1, 'kit-pic') : iconEl(c.icon, 1));
    const ttl = div('ttl');
    if (c.title) {
      const n = div('pxs-name');
      n.textContent = c.title;
      ttl.appendChild(n);
    }
    let bigStars: HTMLCanvasElement[] = [];
    if (c.stars != null) {
      const st = div('kit-stars');
      for (let i = 0; i < 3; i++) {
        const lit = i < c.stars && !animate;
        const s = view(spriteCanvas(lit ? ICONS.star : starOffBig(), lit ? 'kit-star' : 'kit-star-off', true));
        st.appendChild(s);
        bigStars.push(s);
      }
      ttl.appendChild(st);
    }
    hd.appendChild(ttl);
    body.appendChild(hd);
    // 评分项：没有话的 = 一格一格（图标 + 星）；有话的 = 一行一行
    const chips = (c.rows ?? []).filter((r) => !r.text);
    const lines = (c.rows ?? []).filter((r) => r.text);
    if (chips.length) {
      const box = div('kit-chips');
      for (const r of chips) {
        const ch = div('kit-chip', miniEl(r.icon));
        if (r.stars != null) ch.appendChild(starsEl(r.stars));
        if (r.value != null) ch.appendChild(paperNum(r.value));
        box.appendChild(ch);
      }
      body.appendChild(box);
    }
    if (lines.length) {
      const box = div('kit-rows');
      for (const r of lines) box.appendChild(rowEl(r));
      body.appendChild(box);
    }
    // 底：金币 + 数（2 倍点阵）……按钮。两个以内、没写代价 = 一排等宽；三个以上或写了代价 = 竖着排满宽，代价靠右。
    // 写了代价的卡不画总金币（不然读起来像钱已经到手了）
    const col = btns.length >= 3 || btns.some((b) => b.gives?.some(paidNow));
    const hasGives = btns.some((b) => b.gives?.some(paidNow));
    let coinNum: HTMLCanvasElement | null = null;
    let coinRow: HTMLElement | null = null;
    if (c.coins != null && !hasGives) {
      if (chips.length || lines.length) body.appendChild(div('pxs-rule'));
      coinNum = px(costChip('coin', signed(animate ? 0 : c.coins)), 2);
      coinRow = div('kit-coins', coinNum);
    }
    const bs = div(`kit-btns ${col ? 'col' : 'row'}`);
    for (const b of btns) bs.appendChild(paperBtn(b, () => finish(b.id)));
    if (col) {
      if (coinRow) body.appendChild(coinRow);
      if (btns.length) body.appendChild(bs);
    } else if (coinRow || btns.length) {
      body.appendChild(div('kit-foot', coinRow, div('sp'), btns.length ? bs : null));
    }
    // 演：大星一颗颗亮，金币滚上去
    if (animate) {
      const n = Math.max(0, Math.min(3, c.stars ?? 0));
      bigStars = bigStars.slice(0, n);
      bigStars.forEach((s, i) => {
        setTimeout(
          () => {
            blit(s, spriteCanvas(ICONS.star, 'kit-star', true), S);
            s.classList.add('on');
          },
          260 + i * 240,
        );
      });
      if (coinNum && c.coins) countUp(coinNum, c.coins, 260 + n * 240, 520, (v) => costChip('coin', signed(v)), 2);
    }
    return el;
  };
  /** 没拿到的大星：同形，暗紫灰 */
  let offBig: Sprite | null = null;
  const starOffBig = (): Sprite => {
    if (!offBig) offBig = { rows: ICONS.star.rows.map((r) => r.replace(/[YyW]/g, 's')) };
    return offBig;
  };
  /** 数字从 0 滚到 to */
  const countUp = (
    el: HTMLCanvasElement,
    to: number,
    delay: number,
    ms: number,
    draw: (v: number) => HTMLCanvasElement,
    k = 1,
  ) => {
    const t0 = performance.now() + delay;
    let last = Number.NaN;
    const tick = () => {
      if (!el.isConnected && performance.now() > t0) return;
      const k01 = Math.max(0, Math.min(1, (performance.now() - t0) / ms));
      const v = Math.round(to * (1 - (1 - k01) ** 2));
      if (v !== last) {
        last = v;
        blit(el, draw(v), S * k);
      }
      if (k01 < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  /** 纸上的一行：小图标 + 一句（墨字）+ 星 + 数（coin = 数后面一枚金币：发票） */
  const rowEl = (r: KitRow, coin = false) => {
    const row = div(`kit-row${r.fresh ? ' fresh' : ''}`, miniEl(r.icon));
    const sp2 = r.text ? splitStars(r.text) : { text: '' };
    if (sp2.text) {
      const t = div('pxs-line txt');
      t.textContent = sp2.text;
      row.appendChild(t);
    }
    const st = r.stars ?? sp2.stars;
    if (st != null) row.appendChild(starsEl(st));
    if (r.value != null) {
      if (coin) {
        const n = paperNum(r.value);
        n.classList.remove('v');
        row.appendChild(div('vc', n, miniEl('coin')));
      } else row.appendChild(paperNum(r.value));
    }
    return row;
  };

  // ── 转盘 ──
  // 手势（第 1 轮评判）：按下 = 手指下面的盘沉下去、换色，名字牌贴在这个盘外侧；按住在盘之间滑，名字牌跟着走。
  // 在盘上松手 = 选（多选 = 勾上 / 取消）；滑回中间松手 = 什么都不选，转盘还开着；在转盘外面点一下 = 关掉（null）。
  const buildWheel = (
    opts: WheelOpt[],
    w: { multi?: boolean; title?: string },
    finish: (v: string[] | null) => void,
    pre: string[] = [],
  ) => {
    const el = div('kit-wheel');
    const n = opts.length;
    const angle = (i: number) => (n === 2 ? (i === 0 ? Math.PI : 0) : -Math.PI / 2 + (i / n) * Math.PI * 2);
    /** 名字牌的上边离盘心多远（盘 56 见方，下沿 +28；牌子贴着盘的下沿） */
    const NM_DY = 27;
    // 盘下面常驻的名字（≤ 4 个字）：估一个宽（汉字 11 px、别的 7 px，左右各 4 px 底 + 1 px 墨边），量半径用
    const names = opts.map((op) => [...op.label].slice(0, 4).join(''));
    const nameW = names.map((t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 0xff ? 11 : 7), 10));
    // 半径：从"相邻圆心隔 78 px"起，一档档加大，直到每个盘（56 见方）和每个名字牌（NM_DY 往下 18 高）两两不叠、留 2 px；
    // 至少 66 px（让开中间的人）
    const fits = (r: number) => {
      const bx: [number, number, number, number][] = [];
      for (let i = 0; i < n; i++) {
        const x = Math.round(Math.cos(angle(i)) * r);
        const y = Math.round(Math.sin(angle(i)) * r);
        bx.push([x - 28, y - 28, x + 28, y + 28]);
        bx.push([x - nameW[i] / 2, y + NM_DY, x + nameW[i] / 2, y + NM_DY + 18]);
      }
      for (let a = 0; a < bx.length; a++)
        for (let b = a + 1; b < bx.length; b++) {
          if (b === a + 1 && a % 2 === 0) continue; // 自己的盘和自己的名字本来就挨着
          const p = bx[a];
          const q = bx[b];
          if (p[0] < q[2] + 2 && q[0] < p[2] + 2 && p[1] < q[3] + 2 && q[1] < p[3] + 2) return false;
        }
      return true;
    };
    let R = Math.max(66, n >= 3 ? Math.ceil(78 / (2 * Math.sin(Math.PI / n))) : 66);
    while (R < 200 && !fits(R)) R += 2;
    const on = new Set<string>(pre);
    const lbl = div('lbl kit-sign');
    const lblTxt = say(w.title ?? '', true);
    lbl.appendChild(lblTxt);
    /** 转盘上方的小牌子只写标题；每个盘的名字常驻在盘下面（不用按住才看到），按着的那个名字牌反色 */
    const showLabel = (_i: number) => {
      lblTxt.textContent = w.title ?? '';
      lbl.hidden = !w.title;
      lbl.style.left = '0px';
      lbl.style.top = `${-R - 34}px`;
      lbl.style.transform = 'translate(-50%,-100%)';
    };
    const DISC = {
      idle: () => discCanvas(26, CREAM, ramp('signPaint', 1)),
      // 按着：鼠尾草绿、大一纹素（28），一眼看得出是哪个
      press: () => discCanvas(28, GREEN, GREEN_DARK),
      sel: () => discCanvas(26, GREEN, GREEN_DARK),
    };
    const items = opts.map((op, i) => {
      const a = angle(i);
      const b = div('opt in');
      b.style.animationDelay = `${i * 40}ms`;
      b.setAttribute('aria-label', op.label);
      b.style.left = `${Math.round(Math.cos(a) * R)}px`;
      b.style.top = `${Math.round(Math.sin(a) * R)}px`;
      el.appendChild(b);
      // 盘下面常驻的名字（≤ 4 个字，再长截掉）：小字、奶油底墨边
      const nm = div('nm');
      nm.textContent = names[i];
      nm.style.left = b.style.left;
      nm.style.top = `${Math.round(Math.sin(a) * R) + NM_DY}px`;
      el.appendChild(nm);
      return { op, b, nm, x: Math.cos(a) * R, y: Math.sin(a) * R };
    });
    let pressed = -1;
    const paint = (i: number) => {
      const it = items[i];
      const sel = on.has(it.op.id);
      const down = pressed === i;
      it.b.classList.toggle('down', down);
      it.nm.classList.toggle('down', down);
      it.b.replaceChildren(view(down ? DISC.press() : sel ? DISC.sel() : DISC.idle()), iconEl(it.op.icon));
      if (sel) it.b.appendChild(miniEl('check', 1, 'tick'));
    };
    items.forEach((_, i) => {
      paint(i);
    });
    const press = (i: number) => {
      if (i === pressed) return;
      const old = pressed;
      pressed = i;
      el.classList.toggle('pressing', i >= 0);
      if (old >= 0) paint(old);
      if (i >= 0) paint(i);
      showLabel(i);
    };
    let okB: HTMLButtonElement | null = null;
    const refreshOk = () => {
      if (!okB) return;
      const t = document.createElement('span');
      t.textContent = on.size ? `${TXT.pick} ${on.size}` : TXT.pick;
      t.style.color = cream;
      okB.replaceChildren(miniEl('check'), t);
    };
    if (w.multi) {
      okB = document.createElement('button');
      okB.type = 'button';
      okB.className = 'kit-btn pri okb';
      okB.style.transform = `translate(-50%, ${R + 54}px)`;
      refreshOk();
      tapper(okB, () => finish([...on]));
      el.appendChild(okB);
    }
    el.appendChild(lbl);
    showLabel(-1);
    /** 手指落在哪：第几个盘 / 中间 / 转盘外面 / 盘之间 */
    const hit = (ev: PointerEvent): number | 'center' | 'out' | 'gap' => {
      const r = el.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      let best = -1;
      let bd = 34;
      items.forEach((it, i) => {
        const d = Math.hypot(x - it.x, y - it.y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0) return best;
      const d0 = Math.hypot(x, y);
      if (d0 < R - 26) return 'center';
      if (d0 > R + 40) return 'out';
      return 'gap';
    };
    /** 把手势接到一块"垫子"上（场景里 = 整屏的透明遮罩；画廊里 = 那一格） */
    const bind = (pad: HTMLElement) => {
      let down: number | 'center' | 'out' | 'gap' | null = null;
      let id = -1;
      pad.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        id = ev.pointerId;
        try {
          pad.setPointerCapture(id);
        } catch {}
        down = hit(ev);
        press(typeof down === 'number' ? down : -1);
      });
      pad.addEventListener('pointermove', (ev) => {
        if (down === null || ev.pointerId !== id) return;
        const h = hit(ev);
        press(typeof h === 'number' ? h : -1);
      });
      pad.addEventListener('pointerup', (ev) => {
        ev.stopPropagation();
        if (down === null || ev.pointerId !== id) return;
        const started = down;
        down = null;
        const h = hit(ev);
        press(-1);
        if (typeof h === 'number') {
          const op = items[h].op;
          if (!w.multi) return finish([op.id]);
          if (on.has(op.id)) on.delete(op.id);
          else on.add(op.id);
          paint(h);
          refreshOk();
          return;
        }
        // 点了转盘外面（从外面按下、在外面松开）= 关掉；从盘上滑出去松手 = 不选
        if (h === 'out' && started === 'out') finish(null);
      });
      pad.addEventListener('pointercancel', () => {
        down = null;
        press(-1);
      });
    };
    return { el, R, bind };
  };

  // ── 解锁 ──
  const buildStamp = (icon: string, text: string) => {
    const el = div('kit-stamp');
    const badge = div('badge');
    badge.append(view(raysCanvas(), 1, 'rays'), view(discCanvas(30, CREAM, ramp('signPaint', 1))), iconEl(icon));
    el.appendChild(badge);
    el.appendChild(div('cap', miniEl('star'), say(`${TXT.unlock} · ${text}`), miniEl('star')));
    return el;
  };
  const stampQ: { icon: string; text: string }[] = [];
  let stampBusy = false;
  const nextStamp = () => {
    const s = stampQ.shift();
    if (!s) {
      stampBusy = false;
      return;
    }
    stampBusy = true;
    const el = buildStamp(s.icon, s.text);
    // 右上角钱的下面（不进画面中间、不压左上的条，横屏也不挡总监）；落下的那一下钱跳一下
    root.appendChild(el);
    setTimeout(bumpMoney, 290);
    el.animate(
      [
        { transform: 'translateY(-60px)', opacity: 0 },
        { transform: 'translateY(6px)', opacity: 1, offset: 0.12 },
        { transform: 'translateY(-4px)', offset: 0.17 },
        { transform: 'translateY(0)', offset: 0.21 },
        { transform: 'translateY(0)', opacity: 1, offset: 0.86 },
        { transform: 'translateY(-12px)', opacity: 0 },
      ],
      { duration: 2400, easing: 'steps(24, end)' },
    ).onfinish = () => {
      el.remove();
      nextStamp();
    };
  };

  // ── 收盘结算卡、日志（同一张纸，中间一段能滚） ──
  const buildSettle = (
    sh: { title: string; rows: KitRow[]; total?: number; invoice?: boolean },
    close: () => void,
    animate = true,
  ) => {
    const { el, body } = paperEl('kitsettle', close);
    el.classList.add('kit-sheet');
    if (sh.invoice) el.classList.add('kit-invoice');
    const n = div('pxs-name');
    n.textContent = sh.title;
    body.appendChild(div('hd', iconEl(sh.invoice ? 'note' : 'moon'), n));
    const list = div('list');
    const rows = sh.rows.map((r) => rowEl(r, !!sh.invoice));
    // 第一次出现的行：等它亮出来以后再亮一下
    rows.forEach((r, i) => {
      if (r.classList.contains('fresh'))
        r.style.setProperty('--fd', `${animate ? 0.4 + Math.min(14, i) * 0.09 : 0.2}s`);
    });
    // 空的一天：讲清楚为什么是 0（准则 5：没人在岗、没客人就不动）
    if (!rows.length) rows.push(rowEl({ icon: 'note', text: TXT.idle }));
    for (const r of rows) list.appendChild(r);
    body.appendChild(list);
    if (sh.total != null) {
      const total = sh.total;
      body.appendChild(div('pxs-rule'));
      const coinNum = px(costChip(sh.invoice ? null : 'coin', signed(animate ? 0 : total), total < 0 ? NEG : INK), 2);
      const today = div('pxs-name');
      today.textContent = TXT.today;
      body.appendChild(div('kit-coins tot', today, div('sp'), coinNum, sh.invoice ? miniEl('coin', 2) : null));
      if (animate && total)
        countUp(
          coinNum,
          total,
          180 + Math.min(14, rows.length) * 90,
          600,
          (v) => costChip(sh.invoice ? null : 'coin', signed(v), v < 0 ? NEG : INK),
          2,
        );
    }
    if (animate)
      rows.forEach((r, i) => {
        if (i >= 14) return;
        r.classList.add('wait');
        setTimeout(
          () => {
            r.classList.remove('wait');
            r.classList.add('show');
          },
          180 + i * 90,
        );
      });
    return el;
  };
  const hhmm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
  const buildLog = (lines: KitLogLine[], close: () => void) => {
    const { el, body } = paperEl('kitlog', close);
    el.classList.add('kit-sheet');
    const n = div('pxs-name');
    n.textContent = TXT.log;
    body.appendChild(div('hd', iconEl('log'), n));
    const list = div('list');
    let day = -1;
    const pick = lines.slice(-40).reverse();
    for (const l of pick) {
      if (l.day !== day) {
        day = l.day;
        const dl = div('pxs-line sub');
        dl.textContent = TXT.day(day);
        list.appendChild(div('dayhd', dl, div('pxs-rule')));
      }
      const row = div(
        'kit-row lg',
        div('tm', px(costChip(null, hhmm(l.minute), ramp('signPaint', 2)))),
        miniEl(F_ICON[l.f ?? 'core'] ?? 'note'),
      );
      const sp2 = splitStars(l.text);
      const t = div('pxs-line txt');
      t.textContent = sp2.text;
      row.appendChild(t);
      if (sp2.stars != null) row.appendChild(starsEl(sp2.stars));
      const vals = div('vals');
      if (l.cash) vals.appendChild(div('', miniEl('coin'), paperNum(l.cash)));
      // 好感只画心 / 碎心，不写数（review-2 第 0 条）
      if (l.favor) vals.appendChild(div('', miniEl(l.favor > 0 ? 'heart' : 'heartBreak')));
      if (vals.childElementCount) row.appendChild(vals);
      list.appendChild(row);
    }
    if (!pick.length) {
      const e = div('pxs-line sub');
      e.textContent = TXT.logEmpty;
      list.appendChild(e);
    }
    body.appendChild(list);
    return el;
  };

  /** 底部卡同一时间只有一张：新的来了，旧的先收（结算卡排在结果卡后面） */
  const modalQ: (() => void)[] = [];
  let modalBusy = false;
  const runModal = (open: (done: () => void) => void) => {
    const go = () => {
      modalBusy = true;
      open(() => {
        modalBusy = false;
        const n = modalQ.shift();
        if (n) n();
      });
    };
    if (modalBusy) modalQ.push(go);
    else go();
  };

  /**
   * 把一张纸卡放上屏幕（同 sheet.ts 的 createSheet：全屏透明的一层接住卡外面的点按，不穿透到场景；往下滑收起）。
   * dismiss = 点外面 / 往下滑能收（纯通知卡）；不能收的（要你选的）点外面抖一下。横屏贴右下角 360 宽，总监正好在那儿就贴左下。
   */
  const present = (el: HTMLElement, dismiss: boolean, onDismiss: () => void): { remove(): void } => {
    const shade = div('pxs-shade kit-shade');
    shade.style.setProperty('--s', String(S));
    shade.appendChild(el);
    document.body.appendChild(shade);
    sideFor(el);
    let offDoc: (() => void) | null = null;
    if (dismiss) {
      // 纯通知的卡（收盘、日志、只有一个按钮的）：不挡场景、不挡右下的按钮和动作键 —— 遮罩不接点按，卡落在右下按钮的上面
      // （横屏放左下）；点卡外面任何地方（HUD 按钮、场景里走路）都照常起作用，同时把卡收起
      shade.classList.add('thru');
      el.classList.add('thru');
      const dock = document.querySelector('.pxh-dock');
      const landscape = window.innerWidth > window.innerHeight && window.innerHeight <= 520;
      if (landscape) el.classList.add('side-l');
      else if (dock) {
        const top = dock.getBoundingClientRect().top;
        if (top > 0) el.style.bottom = `${Math.round(window.innerHeight - top + 4 * S)}px`;
      }
      const onDoc = (e: PointerEvent) => {
        if (el.contains(e.target as Node)) return;
        lastOutside = { t: performance.now(), panel: el.dataset.panel ?? '' };
        onDismiss();
      };
      document.addEventListener('pointerdown', onDoc, true);
      offDoc = () => document.removeEventListener('pointerdown', onDoc, true);
    } else
      shade.addEventListener('pointerdown', (e) => {
        if (e.target !== shade) return;
        e.stopPropagation();
        e.preventDefault();
        el.classList.remove('shake');
        void el.offsetWidth;
        el.classList.add('shake');
      });
    // 往下滑收起（列表没滚到顶时，在列表里往下拖是滚动，不算）
    let sy: { x: number; y: number; id: number } | null = null;
    el.addEventListener('pointerdown', (e) => {
      const list = el.querySelector('.list');
      sy =
        list?.contains(e.target as Node) && list.scrollTop > 0 ? null : { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    el.addEventListener('pointerup', (e) => {
      if (!sy || sy.id !== e.pointerId) return;
      const dy = e.clientY - sy.y;
      const dx = e.clientX - sy.x;
      sy = null;
      if (dismiss && dy > 70 && Math.abs(dx) < 50) onDismiss();
    });
    return {
      remove() {
        offDoc?.();
        shade.remove();
      },
    };
  };
  /** 上一次"点卡外面收起"的时刻：点日志按钮收起日志时，这一下不要马上又把日志打开 */
  let lastOutside = { t: 0, panel: '' };
  /** 横屏：卡默认贴右下角；总监正好在卡要放的地方（画面右边 400 px 以内）就贴左下 */
  const sideFor = (el: HTMLElement) => {
    try {
      const st = play.state();
      const p = play.project(new Vector3(st.x, st.y + 1, st.z), canvas.clientWidth, canvas.clientHeight);
      el.classList.toggle('side-l', p.x > canvas.clientWidth - 400);
    } catch {}
  };
  /** 解锁盖章时右上的钱跳一下（分量） */
  const bumpMoney = () => {
    const m = document.querySelector<HTMLElement>('.pxh-money');
    m?.animate(
      [
        { transform: 'translateY(0)' },
        { transform: `translateY(${-3 * S}px)`, offset: 0.3 },
        { transform: 'translateY(0)', offset: 0.6 },
        { transform: `translateY(${-S}px)`, offset: 0.8 },
        { transform: 'translateY(0)' },
      ],
      { duration: 420, easing: 'steps(6, end)' },
    );
  };

  const kit: HudKit = {
    root,
    float(at, text, tone = 'gain', icon) {
      const el = buildFloat(text, tone, icon);
      root.appendChild(el);
      // 同一个点连着冒：一条条往上错开，不叠在一起
      const now = performance.now();
      const busy = floats.filter((f) => f.at === at && now - f.t0 < 450).map((f) => f.lane);
      let lane = 0;
      while (busy.includes(lane)) lane++;
      floats.push({ el, at, t0: now, lane });
      kit.frame();
    },
    ring(key, at, v = 0, icon, tint) {
      const r = rings.get(key);
      if (!at) {
        r?.el.remove();
        rings.delete(key);
        return;
      }
      if (r) {
        r.at = at;
        r.v = v;
        if (icon !== undefined) r.icon = icon;
        if (tint !== undefined) r.tint = tint;
        return;
      }
      const el = document.createElement('canvas');
      el.className = 'kit-ring kit-px';
      root.appendChild(el);
      rings.set(key, { el, at, v, icon, tint, drawn: '' });
    },
    mark(key, at, icon = 'note', tone = 'plain') {
      const m = marks.get(key);
      if (!at) {
        m?.el.remove();
        marks.delete(key);
        return;
      }
      if (m) {
        m.at = at;
        m.icon = icon;
        m.tone = tone;
        return;
      }
      const el = document.createElement('canvas');
      el.className = 'kit-ring kit-px kit-mark';
      root.appendChild(el);
      marks.set(key, { el, at, icon, tone, drawn: '' });
    },
    bar(b) {
      if (!b) {
        barEl?.remove();
        barEl = null;
        barKey = '';
        barStars = [];
        return;
      }
      const key = `${b.icon}|${Math.round(b.progress * 32)}|${(b.dims ?? []).map((d) => `${d.icon}${Math.round(d.v * 3)}`).join(',')}`;
      if (key === barKey && barEl) return;
      barKey = key;
      const { el, now } = buildBar(b, barStars);
      barStars = now;
      if (barEl) barEl.replaceWith(el);
      else root.appendChild(el);
      barEl = el;
    },
    card(c) {
      return new Promise((res) => {
        runModal((done) => {
          const choose = (c.buttons?.length ?? 0) >= 2;
          let fin = false;
          let shade: { remove(): void } | null = null;
          // 卡讲的是谁：那个人头顶一个草帽色箭头（hud.focus），关卡时收
          const who = c.who && o.who ? o.who(c.who) : null;
          if (who?.anchor) o.focus?.(who.anchor);
          const finish = (id: string | null) => {
            if (fin) return;
            fin = true;
            shade?.remove();
            if (who?.anchor) o.focus?.(null);
            done();
            res(id);
          };
          const el = buildCard(c, finish);
          el.classList.add('kit-rise');
          // 要你选的卡（≥ 2 个按钮）点外面不关，抖一下；纯通知卡点外面 / 往下滑就收
          shade = present(el, !choose, () => finish(null));
          if (c.sec) setTimeout(() => finish(null), c.sec * 1000);
        });
      });
    },
    wheel(at, opts, w = {}) {
      return new Promise((res) => {
        const veil = div('kit-veil');
        let fin = false;
        const finish = (v: string[] | null) => {
          if (fin) return;
          fin = true;
          veil.remove();
          el.remove();
          res(v);
        };
        const { el, R, bind } = buildWheel(opts, w, finish);
        // 钉在人身上；整个转盘留在屏幕里
        const p = anchorPos(at) ?? { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
        const m = R + 34;
        const x = Math.max(m, Math.min(canvas.clientWidth - m, p.x));
        const y = Math.max(m + 40, Math.min(canvas.clientHeight - m - (w.multi ? 86 : 20), p.y));
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        bind(veil);
        root.append(veil, el);
      });
    },
    stamp(icon, text) {
      stampQ.push({ icon, text });
      if (!stampBusy) nextStamp();
    },
    sheet(sh) {
      return new Promise((res) => {
        runModal((done) => {
          let shade: { remove(): void } | null = null;
          let fin = false;
          const close = () => {
            if (fin) return;
            fin = true;
            shade?.remove();
            done();
            res();
          };
          const el = buildSettle(sh, close);
          shade = present(el, true, close);
        });
      });
    },
    log(lines) {
      // 日志开着时点日志按钮：按下那一下已经把它收起了，抬手这一下不再打开
      if (lastOutside.panel === 'kitlog' && performance.now() - lastOutside.t < 600 && !modalBusy) return;
      runModal((done) => {
        let shade: { remove(): void } | null = null;
        let fin = false;
        const close = () => {
          if (fin) return;
          fin = true;
          shade?.remove();
          done();
        };
        const el = buildLog(lines, close);
        shade = present(el, true, close);
      });
    },
    frame() {
      const now = performance.now();
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        const k = (now - f.t0) / 1200;
        const p = anchorPos(f.at);
        if (k >= 1 || !p) {
          f.el.remove();
          floats.splice(i, 1);
          continue;
        }
        // 先快后慢往上飘（按纹素跳），最后 30% 淡掉；起点在头顶进度环上面
        const rise = 40 * (1 - (1 - k) ** 2);
        const x = snap(p.x);
        // 头顶有进度环 / 小圆牌就从它们上面冒
        const y = snap(p.y - 6 - headStack(f.at) - f.lane * 22 - rise);
        f.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        f.el.style.opacity = String(k < 0.7 ? 1 : Math.round((1 - (k - 0.7) / 0.3) * 4) / 4);
      }
      const vw = canvas.clientWidth;
      const vh = canvas.clientHeight;
      for (const m of marks.values()) {
        const p = anchorPos(m.at);
        if (!p) {
          m.el.hidden = true;
          continue;
        }
        m.el.hidden = false;
        // 每个人头上只一层：有进度环就挪到环的左边，不往上叠
        let dx = 0;
        for (const r of rings.values()) if (r.at === m.at) dx = -38;
        // 画面外：贴着画面边（留出角上的界面）
        const x = Math.max(22, Math.min(vw - 22, p.x + dx));
        const y = Math.max(64, Math.min(vh - 70, p.y - 2));
        const edge = x !== p.x + dx || y !== p.y - 2;
        m.el.classList.toggle('edge', edge);
        m.el.style.transform = `translate(${snap(x)}px, ${snap(y)}px) translate(-50%, -100%)`;
        const key = `${m.icon}|${m.tone}`;
        if (key !== m.drawn) {
          // 世界符号（! ? $）画大一号、不套小圆牌（INTEG-2：头顶只有物品图标 / ! / ? / $ 四类）
          const sign = isSign(m.icon);
          blit(
            m.el,
            sign ? signCanvas(m.icon as '!' | '?' | '$') : markCanvas(miniSpriteOf(m.icon), MARK_TONE[m.tone]),
            S,
          );
          m.el.classList.toggle('sign', sign);
          m.drawn = key;
          m.el.classList.remove('full');
          void m.el.offsetWidth;
          m.el.classList.add('full');
        }
      }
      for (const r of rings.values()) {
        const p = anchorPos(r.at);
        if (!p) {
          r.el.hidden = true;
          continue;
        }
        r.el.hidden = false;
        r.el.style.transform = `translate(${snap(p.x)}px, ${snap(p.y - 2)}px) translate(-50%, -100%)`;
        const key = `${Math.min(1, Math.max(0, r.v)).toFixed(2)}|${r.icon ?? ''}|${r.tint ?? ''}`;
        if (key !== r.drawn) {
          const wasFull = r.drawn.startsWith('1.00');
          drawRing(r.el, r.v, r.icon, r.tint);
          r.drawn = key;
          if (r.v >= 1 && !wasFull) {
            r.el.classList.remove('full');
            void r.el.offsetWidth;
            r.el.classList.add('full');
          }
        }
      }
    },
  };

  if (new URLSearchParams(location.search).get('kitsheet') === '1')
    showGallery({
      div,
      say,
      iconEl,
      miniEl,
      buildFloat,
      buildBar,
      buildCard,
      buildWheel,
      buildStamp,
      buildSettle,
      buildLog,
      view,
    });
  return kit;
}

/** 解锁徽章后面一圈闪的光（40 纹素）：八条短光芒，淡干草黄 */
function raysCanvas(): HTMLCanvasElement {
  const d = 44;
  const c = document.createElement('canvas');
  c.width = d;
  c.height = d;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r0 = 17.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 ? 3 : 5;
    for (let t = 0; t < len; t++) {
      const x = Math.round(d / 2 - 0.5 + Math.cos(a) * (r0 + t));
      const y = Math.round(d / 2 - 0.5 + Math.sin(a) * (r0 + t));
      g.fillStyle = hex(INK);
      g.fillRect(x - 1, y - 1, 3, 3);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 ? 3 : 5;
    for (let t = 0; t < len; t++) {
      const x = Math.round(d / 2 - 0.5 + Math.cos(a) * (r0 + t));
      const y = Math.round(d / 2 - 0.5 + Math.sin(a) * (r0 + t));
      g.fillStyle = hex(PALE_SUN);
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// ── 组件画廊（?kitsheet=1）：每个组件的各种状态摆成能滚的一页，评判和截图用 ──
interface GalleryParts {
  div(cls: string, ...kids: (Node | null | false | undefined)[]): HTMLElement;
  say(s: string, onPanel?: boolean, color?: number): HTMLElement;
  iconEl(id: string, k?: number): HTMLCanvasElement;
  miniEl(id: string, k?: number, cls?: string): HTMLCanvasElement;
  view(src: HTMLCanvasElement, k?: number, cls?: string): HTMLCanvasElement;
  buildFloat(text: string, tone: Tone, icon?: string): HTMLElement;
  buildBar(b: { icon: string; progress: number; dims?: { icon: string; v: number }[] }): { el: HTMLElement };
  buildCard(c: KitCard, finish: (id: string | null) => void, animate?: boolean): HTMLElement;
  buildWheel(
    opts: WheelOpt[],
    w: { multi?: boolean; title?: string },
    finish: (v: string[] | null) => void,
    pre?: string[],
  ): { el: HTMLElement; R: number; bind(pad: HTMLElement): void };
  buildStamp(icon: string, text: string): HTMLElement;
  buildSettle(
    sh: { title: string; rows: KitRow[]; total?: number; invoice?: boolean },
    close: () => void,
    animate?: boolean,
  ): HTMLElement;
  buildLog(lines: KitLogLine[], close: () => void): HTMLElement;
}

function showGallery(p: GalleryParts) {
  const gal = p.div('kit-gal kit-root');
  gal.style.position = 'fixed';
  gal.style.pointerEvents = 'auto';
  gal.style.setProperty('--s', '2');
  const sec = (id: string, title: string, ...kids: HTMLElement[]) => {
    const s = document.createElement('section');
    s.id = `kit-s-${id}`;
    const h = document.createElement('h3');
    h.textContent = title;
    s.append(h, ...kids);
    gal.appendChild(s);
    return s;
  };
  const st = (el: HTMLElement) => {
    el.classList.add('st');
    return el;
  };
  const cell = (el: HTMLElement, cap: string) => p.div('cell', el, p.div('cap', document.createTextNode(cap)));
  const noop = () => {};

  // 浮动数字：四种色调 + 话，三种地面
  const floats = () => [
    cell(st(p.buildFloat('+2', 'gain')), 'gain'),
    cell(st(p.buildFloat('+12', 'coin')), 'coin'),
    cell(st(p.buildFloat('-5', 'loss')), 'loss'),
    cell(st(p.buildFloat('+1', 'favor')), 'favor'),
    cell(st(p.buildFloat('+3', 'gain', 'drag')), 'gain+图标'),
    cell(st(p.buildFloat('干净', 'plain', 'broom')), 'plain 话'),
  ];
  sec(
    'float',
    '浮动数字 float',
    p.div('sw light', ...floats()),
    p.div('sw court', ...floats()),
    p.div('sw dark', ...floats()),
  );
  // 进度环
  const ringCell = (v: number, icon: string | null, tint?: RingTint) => {
    const c = document.createElement('canvas');
    c.className = 'kit-px';
    blit(c, ringCanvas(v, v >= 1 ? MINI.check : icon ? miniSpriteOf(icon) : null, tint), 2);
    return cell(c, `${v}${icon ? ` ${icon}` : ''}${tint ? ` ${tint}` : ''}`);
  };
  sec(
    'ring',
    '进度环 ring',
    p.div(
      'sw light',
      ringCell(0, 'clock'),
      ringCell(0.5, 'clock'),
      ringCell(0.83, 'water'),
      ringCell(1, 'clock'),
      ringCell(0.3, null),
    ),
    p.div('sw dark', ringCell(0, 'clock'), ringCell(0.5, 'drag'), ringCell(1, null)),
    p.div(
      'sw court',
      ringCell(0, 'heart', 'gold'),
      ringCell(0.4, 'heart', 'gold'),
      ringCell(1, 'heart', 'gold'),
      ringCell(0.6, 'ball', 'green'),
    ),
  );
  const markCell = (icon: string, tone: Tone) => {
    const c = document.createElement('canvas');
    c.className = 'kit-px';
    const tones: Record<Tone, number> = {
      plain: ramp('ironwork', 1),
      gain: ramp('sage', 1),
      favor: ramp('sage', 1),
      coin: COIN_KEYS.y,
      loss: ramp('clothRed', 1),
    };
    blit(c, markCanvas(miniSpriteOf(icon), tones[tone]), 2);
    return cell(c, `${icon} ${tone}`);
  };
  sec(
    'mark',
    '头顶小圆牌 mark',
    p.div(
      'sw light',
      markCell('ticket', 'loss'),
      markCell('coin', 'coin'),
      markCell('heart', 'gain'),
      markCell('zzz', 'plain'),
    ),
    p.div('sw dark', markCell('ticket', 'loss'), markCell('stall', 'coin'), markCell('grr', 'plain')),
  );

  // 一班的条
  sec(
    'bar',
    '一班的条 bar',
    p.div(
      'stage',
      st(
        p.buildBar({
          icon: 'drag',
          progress: 0.35,
          dims: [
            { icon: 'drag', v: 0.66 },
            { icon: 'broom', v: 0.33 },
            { icon: 'water', v: 1 },
          ],
        }).el,
      ),
    ),
    p.div(
      'stage',
      st(
        p.buildBar({
          icon: 'key',
          progress: 1,
          dims: [
            { icon: 'clock', v: 1 },
            { icon: 'car', v: 0.66 },
          ],
        }).el,
      ),
    ),
  );
  // 结果卡
  sec(
    'card',
    '结果卡 card',
    p.div(
      'stage',
      st(
        p.buildCard(
          {
            icon: 'drag',
            title: '红土 · 开场前',
            stars: 2,
            rows: [
              { icon: 'drag', stars: 3 },
              { icon: 'broom', stars: 2 },
              { icon: 'water', stars: 1 },
            ],
            coins: 34,
            buttons: [
              { id: 'again', label: '再来', icon: 'clock' },
              { id: 'ok', label: '好', icon: 'check', primary: true },
            ],
          },
          noop,
          false,
        ),
      ),
    ),
    p.div(
      'stage',
      st(
        p.buildCard(
          {
            icon: 'clock',
            title: '叫 Rosa 出来陪你？',
            buttons: [
              { id: 'no', label: '算了', icon: 'cross' },
              {
                id: 'yes',
                label: '叫她',
                icon: 'heart',
                primary: true,
                gives: [
                  { icon: 'heart', value: 2 },
                  { icon: 'stall', value: -15 },
                  { icon: 'director', value: '半天' },
                ],
              },
            ],
          },
          noop,
          false,
        ),
      ),
    ),
    p.div(
      'stage',
      st(
        p.buildCard(
          {
            icon: 'string',
            title: 'Harper 的拍子',
            rows: [
              { icon: 'heart', text: '他说手肘不疼了', value: 3 },
              { icon: 'coin', text: '穿线费', value: 25 },
              { icon: 'clock', text: '三天后来复查' },
            ],
            buttons: [{ id: 'ok', label: '好', primary: true }],
          },
          noop,
          false,
        ),
      ),
    ),
    p.div(
      'stage',
      st(
        p.buildCard(
          {
            icon: 'ticket',
            title: '开单还是放过？',
            rows: [{ icon: 'net', text: '没订场占着 3 号场' }],
            buttons: [
              {
                id: 'let',
                label: '放过',
                icon: 'cross',
                gives: [
                  { icon: 'heart', value: -2 },
                  { icon: 'risk', value: '再犯' },
                ],
              },
              { id: 'warn', label: '口头提醒', icon: 'talk', gives: [{ icon: 'clock', value: '5分钟' }] },
              {
                id: 'fine',
                label: '开单',
                icon: 'ticket',
                primary: true,
                gives: [
                  { icon: 'coin', value: 40 },
                  { icon: 'heart', value: -3 },
                ],
              },
            ],
          },
          noop,
          false,
        ),
      ),
    ),
  );
  // 转盘
  const person = () => {
    const c = p.div('');
    c.style.cssText =
      'position:absolute;left:50%;top:50%;width:20px;height:34px;margin:-26px 0 0 -10px;background:#6e4682;border:2px solid #2c2848';
    return c;
  };
  const wheelStage = (multi: boolean, opts: WheelOpt[], pre: string[], title: string) => {
    const s = p.div('wst');
    s.appendChild(person());
    const { el, bind } = p.buildWheel(opts, { multi, title }, noop, pre);
    el.style.left = '50%';
    el.style.top = multi ? '42%' : '50%';
    s.appendChild(el);
    bind(s);
    return s;
  };
  sec(
    'wheel',
    '转盘 wheel（左：单选，右：多选）',
    p.div(
      'stage',
      wheelStage(
        false,
        [
          { id: 'lb', icon: 'string', label: '降磅数' },
          { id: 'soft', icon: 'heart', label: '换软线' },
          { id: 'damp', icon: 'towel', label: '加避震器' },
          { id: 'coach', icon: 'clock', label: '去上课' },
        ],
        [],
        '开方',
      ),
      wheelStage(
        true,
        [
          { id: 'court', icon: 'net', label: '没订场占场' },
          { id: 'guest', icon: 'ticket', label: '客人没登记' },
          { id: 'over', icon: 'clock', label: '超时' },
          { id: 'shoe', icon: 'shirt', label: '黑底鞋' },
          { id: 'card', icon: 'lock', label: '会籍过期' },
          { id: 'dog', icon: 'bird', label: '带狗' },
        ],
        ['court', 'over'],
        '勾违规',
      ),
    ),
  );
  // 九个盘（S6 开方）：名字常驻、不叠
  sec(
    'wheel9',
    '转盘 九个盘',
    p.div(
      'stage',
      wheelStage(
        false,
        [
          { id: 'lb', icon: 'string', label: '降磅数' },
          { id: 'soft', icon: 'heart', label: '换软线' },
          { id: 'damp', icon: 'towel', label: '加避震器' },
          { id: 'grip', icon: 'hand', label: '大一号握把' },
          { id: 'coach', icon: 'director', label: '去上课' },
          { id: 'doc', icon: 'risk', label: '看医生' },
          { id: 'new', icon: 'racket', label: '换拍子' },
          { id: 'ball', icon: 'ball', label: '换新球' },
          { id: 'no', icon: 'cross', label: '不改' },
        ],
        [],
        '开方',
      ),
    ),
  );
  // 解锁
  sec(
    'stamp',
    '解锁 stamp',
    p.div('stage', st(p.buildStamp('cart', '场地小车'))),
    p.div('stage', st(p.buildStamp('water', '定时喷灌'))),
  );
  // 结算卡
  sec(
    'sheet',
    '收盘结算卡 sheet',
    p.div(
      'stage',
      st(
        p.buildSettle(
          {
            title: '第 3 天 · 收盘',
            rows: [
              { icon: 'drag', text: '红土一班 ★★', value: '+34' },
              { icon: 'key', text: '代客早高峰', value: '+52' },
              { icon: 'ticket', text: '巡查开了两张单', value: '+80' },
              { icon: 'stall', text: '塔可车分成', value: '+18' },
              { icon: 'shirt', text: '小林的工资', value: '-30' },
              { icon: 'water', text: '喷灌的水费', value: '-6' },
            ],
            total: 148,
          },
          noop,
          false,
        ),
      ),
    ),
    p.div('stage', st(p.buildSettle({ title: '第 1 天 · 收盘', rows: [], total: 0 }, noop, false))),
    // 发票（INTEG-2）：钱后面一枚金币；"准时开场"第一次出现，那一行亮一下（画廊里一直亮着循环）
    p.div(
      'stage',
      st(
        p.buildSettle(
          {
            title: '第 4 天 · 发票',
            invoice: true,
            rows: [
              { icon: 'drag', text: '顶岗 · 红土 ★★', value: 34 },
              { icon: 'clock', text: '准时开场', value: 12, fresh: true },
              { icon: 'ticket', text: '巡查 ×2', value: 80 },
              { icon: 'shirt', text: '工资 · 前台', value: -30 },
            ],
            total: 96,
          },
          noop,
          false,
        ),
      ),
    ),
  );
  // 日志
  sec(
    'log',
    '日志 log',
    p.div(
      'stage',
      st(
        p.buildLog(
          [
            { day: 2, minute: 7 * 60 + 40, f: 's1', text: '红土一班两颗星', cash: 34 },
            { day: 2, minute: 12 * 60 + 5, f: 's7', text: '陪 Harper 去泳池躺了一会儿', favor: 2 },
            { day: 3, minute: 8 * 60, f: 's5', text: '给 Dan 开了单：没订场占着 3 号场', cash: 40, favor: -3 },
            { day: 3, minute: 9 * 60 + 30, f: 's2', text: '拖场熟练到第 1 档：宽拖垫' },
            { day: 3, minute: 15 * 60 + 12, f: 's9', text: '塔可车的钱柜满了' },
            {
              day: 3,
              minute: 16 * 60 + 40,
              f: 's6',
              text: '穿线机坏了，Mia 的拍子没穿完，她很不高兴，说下周再来看看，要是还不行就换一家',
              cash: -12,
              favor: -2,
            },
          ],
          noop,
        ),
      ),
    ),
  );
  // 图标
  const icons = p.div('sw dark');
  for (const id of Object.keys(ICONS)) icons.appendChild(cell(p.iconEl(id), id));
  const minis = p.div('sw light');
  for (const id of Object.keys(MINI)) minis.appendChild(cell(p.miniEl(id), id));
  sec('icons', '图标 ICONS / MINI', icons, minis);
  document.body.appendChild(gal);
}
