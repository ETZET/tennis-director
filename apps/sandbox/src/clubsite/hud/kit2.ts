// 游戏界面第二批小组件（INTEG-2，review-3 第四节；说明：docs/lab/2026-11-26-stier/integ2.md）。和 kit.ts 一家：像素图 + 墨描边 + 奶油纸。
//   kit2.strip(key, spec | null, priority)   顶部窄条：岗位图标 + 步骤名 + 倒计时 / 人名 + 物品 + 缩短的条 / 分段条。同时只画 priority 最高的一条
//   kit2.done(name, amount, { progress?, stars?, icon? })  完成小块：名字 + 金额，金币往右上飞；1.6 秒自己收，不挡操作
//   kit2.say(人或点, '轻点！', 'grr')        人当场说一句：白底小气泡 + 表情，≤ 12 字（*词* 亮一个关键词），同屏最多 2 句，不挡操作
//   kit2.ring(人或点, items)                 点人出的图标圆环（≤ 4 个，不写字，按住看名字，盘 56 px），跟着人在屏幕上走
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
import { clipSay, isSign, ringAngles, SAY_ON_SCREEN, stripLate, stripTime } from './kit2-logic';
import { ensurePixelFont, pxFont } from './pxfont';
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

export interface Kit2 {
  readonly root: HTMLElement;
  strip(key: string, spec: StripSpec | null, priority?: number): void;
  /** 现在画着的那条的 key（调试、脚本） */
  stripShown(): string | null;
  done(name: string, amount: number, o?: { progress?: number; stars?: number; icon?: string }): void;
  /** mood：表情（心情字形 '!' '?' 'grr' 'heart' 'zzz' 'wait'…，或 happy / angry / tired / sad 这几个别名，或任何图标 id） */
  say(at: Anchor, text: string, mood?: string, o?: { sec?: number; max?: number; dy?: number }): void;
  /** 这个人（点）头上现在有没有一句还挂着（点人时的那句闲话别顶掉玩法刚说的话） */
  saying(at: Anchor): boolean;
  /** 这个人（点）头上那句话现在在屏幕上占的框（CSS 像素，含尾巴；上一帧的）；没有 = null。头顶的世界符号拿它让开（CAMFIX） */
  sayBox(at: Anchor): { x: number; y: number; w: number; h: number } | null;
  ring(at: Anchor, items: RingMenuItem[], o?: { onClose?(): void; dy?: number }): void;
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
/* 当场的一句：白底小气泡（墨边），表情 + 一句；尾巴尖朝下对着头顶 */
.k2-say{position:absolute;left:0;top:0;will-change:transform}
.k2-say .bub{display:flex;align-items:center;gap:${sp(2)};padding:0 ${sp(3)} 0 ${sp(2)};${EDGE('#fff', 'rgba(23,18,48,.5)')}color:${ink};font:${pxFont()};white-space:nowrap}
.k2-say .bub b{color:${hex(RED)}}
.k2-say .tail{position:absolute;left:${sp(4)};top:100%;margin-top:${sp(1)}}
.k2-say.in .bub{animation:k2-pop .24s steps(3,end)}
.k2-say.out{opacity:0;transition:opacity .3s steps(3,end)}
@keyframes k2-pop{0%{scale:.4}60%{scale:1.15}100%{scale:1}}
/* 圆环：贴着人，一圈细线 + ≤ 4 个奶油圆盘（56 px），按住冒名字 */
.k2-ring{position:absolute;left:0;top:0;width:0;height:0;will-change:transform}
.k2-ring .line{position:absolute;left:0;top:0;transform:translate(-50%,-50%)}
.k2-ring .opt{position:absolute;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;display:grid;place-items:center;pointer-events:auto;touch-action:none;cursor:pointer}
.k2-ring .opt>*{grid-area:1/1}
.k2-ring .opt.in{animation:k2-pop .22s steps(3,end) both}
.k2-ring .opt.down>*{transform:translateY(${sp(1)})}
/* 静场（host.hush）：别的玩法自己画的进度环、条、转盘、S9 的泡藏起来（头顶标记走预算：只放行发起者的） */
body.game-hush .kit-ring:not(.kit-mark),body.game-hush .kit-bar,body.game-hush .kit-wheel,body.game-hush .s9-bub,body.game-hush .s9-mood{display:none!important}
.k2-ring .nm{position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;padding:0 ${sp(3)};font:700 12px/18px ${FONT};color:${ink};${EDGE(cream)}}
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
const big = (id: string) => k2view(spriteCanvas(tame(iconSpriteOf(id)), `k2-${id}`, true));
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

/** 圆环里的一个盘（奶油 / 按着 = 鼠尾草绿）+ 图标 */
export function ringDisc(icon: string, down: boolean): Node[] {
  return [k2view(down ? disc(28, ramp('sage', 0), ramp('sage', 1)) : disc(28, CREAM, ramp('signPaint', 1))), big(icon)];
}

/** 圆环的半径（CSS 像素）：1 个 52，多个 64 */
export const ringRadius = (n: number) => (n <= 1 ? 52 : 64);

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

  // ── 当场的一句 ──
  const says: {
    el: HTMLElement;
    at: Anchor;
    until: number;
    dy: number;
    box?: { x: number; y: number; w: number; h: number } | null;
  }[] = [];

  // ── 圆环 ──
  let ringV: { el: HTMLElement; at: Anchor; dy: number; R: number; onClose?: () => void; t0: number } | null = null;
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
    say(at, text, mood, so = {}) {
      // 同一个人新说一句：顶掉他自己的上一句；同屏最多 SAY_ON_SCREEN 句（顶掉最早的）
      for (let i = says.length - 1; i >= 0; i--)
        if (says[i].at === at) {
          says[i].el.remove();
          says.splice(i, 1);
        }
      while (says.length >= SAY_ON_SCREEN) says.shift()?.el.remove();
      const el = buildSay(text, mood, so.max);
      root.appendChild(el);
      says.push({ el, at, until: performance.now() + (so.sec ?? 2.8) * 1000, dy: so.dy ?? 2.35 });
      kit2.frame();
    },
    ring(at, items, ro = {}) {
      closeRing();
      const el = div('k2-ring');
      const angs = ringAngles(items.length);
      const R = ringRadius(items.length);
      el.appendChild(k2view(circleLine(Math.round(R / S())), 1, 'line'));
      const slots = items.map((it, i) => {
        const b = div('opt in');
        b.style.animationDelay = `${i * 40}ms`;
        b.style.left = `${Math.round(Math.cos(angs[i]) * R)}px`;
        b.style.top = `${Math.round(Math.sin(angs[i]) * R)}px`;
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
      // 名字牌：按住 280 ms 才冒（图标不写字）；在盘之间滑，名字跟着走；在盘上松手 = 选
      const nm = div('nm');
      nm.hidden = true;
      el.appendChild(nm);
      let pressed = -1;
      let holdT = 0;
      const showName = (k: number) => {
        if (k < 0) {
          nm.hidden = true;
          return;
        }
        const s = slots[k];
        nm.textContent = s.it.label;
        nm.hidden = false;
        nm.style.left = s.b.style.left;
        nm.style.top = `${Number.parseFloat(s.b.style.top) - 32}px`;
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
          nm.hidden = true;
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
      ringV = { el, at, dy: ro.dy ?? 1.05, R, onClose: ro.onClose, t0: performance.now() };
      kit2.frame();
    },
    ringClose: closeRing,
    ringOpen: () => !!ringV,
    saying: (at) => says.some((x) => x.at === at && x.until > performance.now()),
    sayBox(at) {
      const s = says.find((x) => x.at === at && x.until > performance.now());
      return s?.box ?? null;
    },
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
      for (let i = says.length - 1; i >= 0; i--)
        if (now > says[i].until + 320) {
          says[i].el.remove();
          says.splice(i, 1);
        }
      // 先说的先放；后说的和前面的叠上了就往上挪（几个人挤在一起时一句一行）。圆环开着：它那一圈也算占了（话不盖住圆盘）
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      if (ringV) {
        const r = ringV.el.getBoundingClientRect();
        const R = ringV.R + 30;
        placed.push({ x: r.left - R, y: r.top - R, w: R * 2, h: R * 2 });
      }
      for (const s of says) {
        if (now > s.until) s.el.classList.add('out');
        const p = screenOf(s.at, s.dy);
        s.el.hidden = !p;
        s.box = null;
        if (!p) continue;
        const r = s.el.firstElementChild as HTMLElement;
        const w = r.offsetWidth;
        const h = r.offsetHeight + 6 * S();
        // 气泡左下角（尾巴尖）对着头顶；贴着画面边不出去
        const x = Math.max(4, Math.min(W - w - 4, p.x - 4 * S()));
        let y = p.y - h;
        for (let k = 0; k < 4; k++) {
          const hit = placed.find((q) => x < q.x + q.w && q.x < x + w && y < q.y + q.h && q.y < y + h);
          if (!hit) break;
          y = hit.y - h;
        }
        y = Math.max(4, y);
        placed.push({ x, y, w, h });
        s.box = { x, y, w, h };
        s.el.style.transform = `translate(${snap(x)}px, ${snap(y)}px)`;
      }
      if (ringV) {
        const p = screenOf(ringV.at, ringV.dy);
        // 人不在了 / 走出画面：收起；开着 10 秒没碰也收
        if (!p || p.x < -20 || p.y < -20 || p.x > W + 20 || p.y > H + 20 || now - ringV.t0 > 10000) closeRing();
        else {
          const m = ringV.R + 32;
          const x = Math.max(m, Math.min(W - m, p.x));
          const y = Math.max(m + 8, Math.min(H - m - 8, p.y));
          ringV.el.style.transform = `translate(${snap(x)}px, ${snap(y)}px)`;
        }
      }
    },
  };
  return kit2;
}

/** 世界符号：! ? $ 的图标 id（kit.mark 认得）；isSign 判断 */
export { isSign };
