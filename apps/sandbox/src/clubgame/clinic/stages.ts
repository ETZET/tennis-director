// 门诊的"专门的一幕"（host.stage，INTEG-4）：每个关键的一步一幕，用手做。
//   看 = 他的正面全身像（‹ › 转着看：护肘、指节发白、断线、大汗、脸通红、歪着站）；递东西 = 同一幅像，手里的东西拖到他身上 / 拍子上
//   录像室 = 摄像机取景（拖取景框对准他 → 按红钮录 → 慢放，屏上一行看到的）
//   体能室 = 跑步机 + 心率屏（按住加速，心率线怎么走 → 测满打印）
//   穿线间 = 拍子放在穿线机上：查拍子（点拍面、拍喉、拍柄、拍框，检查单一行行填上）/ 穿线（拧张力、把线卷拖到拍子上）
//   器材库 = 货架正面（点哪一层，那一层的东西拿到手上）
// 都不写结论：屏上、纸上只写看到的事实（"62 磅 · 硬线 · 新的"、"慢放：手腕一甩一甩"），哪个事实指向哪种给法要玩家自己攒。
import * as THREE from 'three';
import {
  type Item,
  type LookTell,
  type RacketFacts,
  SHELF,
  SHELF_ITEMS,
  type SwingClue,
  type UrgentKind,
} from '../../clubsite/game/clinic';
import { roundBtn } from '../../clubsite/hud/closeup';
import type { Clue, Expr, RacketLook } from '../../clubsite/portrait';
import type { StageScene, StageSpec } from '../../clubsite/stage/stage';
import type { AssetCtx } from '../../clubvista/ctx';
import type { GameHost } from '../../clubwalk/game/host';
import { clinicClues, portraitOf, portraitView, portraitZoom, racketOf } from '../portrait';
import { clinicRoom } from '../sets';
import { flatRacket, flatStringsMat, reelMesh } from './flat-racket';
import { mountHand, mountTray } from './hands';
import { ballMesh, boxIn, itemMesh } from './props';
import { FIT_CURVE, racketFacts, SWING_FACT, YOU } from './text';

export interface StageDeps {
  host: GameHost;
  ctx: AssetCtx;
  /** 分图的摆件（vista.kit.makeAsset），建不出来 = null */
  asset(id: string, v?: number): THREE.Object3D | null;
}

const CSS = `
.cl-vf{position:absolute;inset:9% 7% 22%;pointer-events:none}
.cl-vf i{position:absolute;width:34px;height:34px;border:4px solid #fff6e6}
.cl-vf i.a{left:0;top:0;border-right:0;border-bottom:0}.cl-vf i.b{right:0;top:0;border-left:0;border-bottom:0}
.cl-vf i.c{left:0;bottom:0;border-right:0;border-top:0}.cl-vf i.d{right:0;bottom:0;border-left:0;border-top:0}
.cl-vf .rec{position:absolute;left:12px;top:12px;font:400 20px/24px "TD Pixel 12",system-ui;color:#ff6a5a;display:none}
.cl-vf.on .rec{display:block;animation:cl-blink .6s steps(1) infinite}
.cl-vf .bat{position:absolute;right:14px;top:14px;width:34px;height:16px;border:3px solid #fff6e6;display:flex;gap:2px;padding:2px;box-sizing:border-box}
.cl-vf .bat::after{content:"";position:absolute;right:-7px;top:3px;width:4px;height:6px;background:#fff6e6}
.cl-vf .bat b{flex:1;background:#8ce070}
.cl-vf .tc{position:absolute;left:14px;bottom:12px;font:400 18px/22px "TD Pixel 12",system-ui;color:#fff6e6;letter-spacing:1px}
.cl-vf.on .tc{color:#ff8a7a}
.cl-vf .cross{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;
  background:linear-gradient(#fff6e6,#fff6e6) center/2px 22px no-repeat,linear-gradient(#fff6e6,#fff6e6) center/22px 2px no-repeat;opacity:.75}
.cl-vf .tick{position:absolute;background:#fff6e6;opacity:.55}
.cl-vf .tick.t1,.cl-vf .tick.t2{top:0;width:2px;height:12px}.cl-vf .tick.t1{left:33.3%}.cl-vf .tick.t2{left:66.6%}
.cl-vf .tick.t3,.cl-vf .tick.t4{left:0;width:12px;height:2px}.cl-vf .tick.t3{top:33.3%}.cl-vf .tick.t4{top:66.6%}
.cl-vf .slow{position:absolute;right:14px;bottom:12px;font:400 18px/22px "TD Pixel 12",system-ui;color:#ffd860;display:none}
.cl-vf.play .slow{display:block}
@keyframes cl-blink{50%{opacity:0}}
.cl-aim{position:absolute;width:128px;height:190px;border:4px dashed #ffd860;box-shadow:0 0 0 2px #171230;touch-action:none;cursor:grab}
.cl-aim.ok{border-style:solid;border-color:#8ce070}
.cl-recbtn{position:absolute;left:50%;bottom:max(96px,calc(env(safe-area-inset-bottom) + 88px));width:84px;height:84px;margin-left:-42px;border-radius:42px;border:0;padding:0;
  background:#d8404e;box-shadow:0 0 0 6px #fff6e6,0 0 0 9px #171230,0 7px 0 rgba(23,18,48,.5);cursor:pointer;touch-action:manipulation}
.cl-recbtn.off{background:#7a6a8a}
.cl-recbtn.down{transform:translateY(3px)}
.cl-hl{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border:4px solid #ff6a5a;box-shadow:0 0 0 2px #171230;pointer-events:none}
.cl-mon{position:absolute;left:50%;top:max(64px,calc(env(safe-area-inset-top) + 56px));transform:translateX(-50%);width:min(330px,calc(100vw - 40px));padding:10px;
  background:#3a3a5e;border:4px solid #171230;box-shadow:0 5px 0 rgba(23,18,48,.5);pointer-events:none}
.cl-mon canvas{display:block;width:100%;height:110px;image-rendering:pixelated;background:#1b2a2a;box-shadow:inset 0 0 0 3px #12201f}
.cl-mon::before,.cl-mon::after{content:"";position:absolute;top:4px;width:6px;height:6px;border-radius:3px;background:#8a88b0}
.cl-mon::before{left:4px}.cl-mon::after{right:4px}
.cl-mon .scale{position:absolute;left:14px;top:12px;height:110px;display:flex;flex-direction:column;justify-content:space-between;font:400 12px/12px "TD Pixel 12",system-ui;color:#5a9a8a;pointer-events:none}
.cl-mon .keys{display:flex;gap:6px;margin-top:8px}
.cl-mon .keys i{width:22px;height:10px;background:#5a5a86;border:2px solid #171230}
.cl-mon .keys i:first-child{background:#58b058}.cl-mon .keys i:last-child{margin-left:auto;background:#d8404e}
.cl-mon .row{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font:400 20px/24px "TD Pixel 12",system-ui;color:#8cf0a0}
.cl-mon .bar{height:12px;margin-top:8px;background:#1b2a2a;border:2px solid #171230}
.cl-mon .bar b{display:block;height:100%;width:0;background:#ffd860}
.cl-print{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(210px,calc(env(safe-area-inset-bottom) + 200px));width:200px;padding:8px 10px;background:#fff6e6;
  border:3px solid #171230;font:400 18px/24px "TD Pixel 12",system-ui;color:#171230;animation:cl-print .5s steps(5) both;pointer-events:none}
@keyframes cl-print{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}
.cl-hold{position:absolute;left:50%;bottom:max(96px,calc(env(safe-area-inset-bottom) + 88px));width:96px;height:96px;margin-left:-48px;border-radius:48px;border:0;padding:0;
  background:#58b058;box-shadow:0 0 0 6px #fff6e6,0 0 0 9px #171230,0 7px 0 rgba(23,18,48,.5);color:#fff6e6;font:700 40px/1 system-ui;touch-action:none;cursor:pointer}
.cl-hold.down{transform:translateY(3px);background:#8ce070}
.cl-sheet{position:absolute;left:50%;top:max(60px,calc(env(safe-area-inset-top) + 52px));transform:translateX(-50%);width:min(300px,calc(100vw - 40px));padding:12px 14px;
  background:#fff6e6;border:4px solid #8a5a3a;box-shadow:0 5px 0 rgba(23,18,48,.5);font:400 20px/30px "TD Pixel 12",system-ui;color:#171230;pointer-events:none}
.cl-sheet .r{display:flex;gap:8px;align-items:center;min-height:30px}
.cl-sheet .r i{width:20px;height:20px;border:3px solid #171230;flex:none;font-style:normal;line-height:14px;text-align:center;color:#2e9a5a;font-size:18px}
.cl-sheet .r.q{color:#9a96b4}
.cl-sheet .r.bad{color:#d8404e}
.cl-knob{position:absolute;left:max(16px,env(safe-area-inset-left));bottom:max(110px,calc(env(safe-area-inset-bottom) + 100px));width:96px;height:132px;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:6px;background:#3a3a5e;border:4px solid #171230;box-shadow:0 5px 0 rgba(23,18,48,.5);touch-action:none;cursor:ns-resize}
.cl-knob .dial{width:64px;height:64px;border-radius:32px;background:#d0cadc;border:4px solid #171230;position:relative}
.cl-knob .dial b{position:absolute;left:26px;top:4px;width:6px;height:22px;background:#d8404e;transform-origin:3px 26px}
.cl-knob .v{font:400 22px/24px "TD Pixel 12",system-ui;color:#fff6e6}
.stg .cl-say-ok{position:absolute;left:auto;top:auto;right:max(78px,calc(env(safe-area-inset-right) + 68px));bottom:max(12px,env(safe-area-inset-bottom))}
`;
let cssDone = false;
function css() {
  if (cssDone) return;
  cssDone = true;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
}
const el = (cls: string, parent: HTMLElement, tag = 'div') => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
};
/** 按钮：按下变 down、松手 = fn（手指挪开 14 px 不算） */
function press(b: HTMLElement, fn: () => void) {
  let id = -1;
  let x0 = 0;
  let y0 = 0;
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    id = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    b.classList.add('down');
  });
  b.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    b.classList.remove('down');
    if (id === e.pointerId && Math.hypot(e.clientX - x0, e.clientY - y0) < 14) fn();
    id = -1;
  });
  b.addEventListener('pointercancel', () => {
    id = -1;
    b.classList.remove('down');
  });
}

// ── 看 / 递东西 / 说一句：正面全身像 ────────────────────────────────────────────────

/**
 * 给完以后他身上怎么变（门诊第 2 轮：反馈靠身体不靠字，第 0 条）：
 *   ease   线索当场消退一点（冒烟变小、画圈慢下来、身上那几样缩一圈），表情松下来
 *   same   线索不动，表情犹豫
 *   odd    线索不动，再冒出一点"给错了"那一栏的怪样子（复诊时的样子，先冒出来一小半），身子抖一下
 * 照纯层（SIM-2）treat 结果的 react：ease / same / odd（odd 的样子 = 病例 worse 那一栏）
 */
export type React = 'ease' | 'same' | 'odd';
export interface ReactOut {
  /** 他当面那一句（两池里挑的：对的安心、错的犹豫） */
  line: string;
  react: React;
}
/** 换成另一身样子（急的打完气鼓回来 / 给错了冒出来的样子） */
export interface LookSwap {
  clues: readonly Clue[];
  expr?: Expr;
}

export interface PortraitOpts {
  who: string;
  name: string;
  /** 旧的线索（占位病例）；给了 clues 就不看它 */
  look?: LookTell | null;
  facts: RacketFacts;
  hurt: boolean;
  /** 线索（looks.ts 的 portraitFor：病例 → 线索、拍子、表情）；给了就用它 */
  clues?: readonly Clue[];
  /** 他手里那把（portraitFor 给的；null = 空手）；不给 = 按 facts */
  racket?: RacketLook | null;
  expr?: Expr;
  /** 推近了某一处（门诊：CL.probe(g, 'zoom')） */
  onZoom?(id: string): void;
  /** 底下那句（他刚说过的话） */
  line?: string | null;
  /** 急的：中暑 / 抽筋（看得出的样子换成那一种） */
  urgent?: UrgentKind;
  /**
   * 递东西：手里那样东西放在画面下方的托盘上（hands.ts 的 mountTray），拖到他身上（落点算他整个身体）= give() → 他身上的反应 + 一句；
   * 递出去以后不管怎样 1.8 秒后收场（第 1 轮有一遍一直不关，钟走过半夜）
   */
  give?: { item: Item; give(): ReactOut };
  /** 说一句：先切到当面，底下是你要说的那句（他在听）；按 ✓ 才算说了 = commit() → 他的反应 + 一句，收场 */
  say?: { line: string; commit(): ReactOut };
  /** 反应要换的样子：ease（急的鼓回来）、odd（给错了冒出来的样子）；不给 = ease 缩线索、odd 只换表情 */
  swap?: { ease?: LookSwap | null; odd?: LookSwap | null };
}

/** 递出去 / 说完以后多久收场（秒） */
export const REACT_HOLD = 1.8;

export function portraitStage(d: StageDeps, o: PortraitOpts): StageSpec {
  css();
  const clues = o.clues ? [...o.clues] : clinicClues(o.look ?? null, o.hurt, o.urgent);
  // 拿着东西 / 要说一句时不转人（‹ › 和空白处横拖都关掉：评判 A 小东西没抓住，一拖变成转人）
  const acting = !!o.give || !!o.say;
  return {
    f: 'clinic',
    title: o.name,
    arrows: !acting,
    spinDrag: !acting,
    view: portraitView(clues),
    bg: 0x2c2848,
    build(s) {
      // 背景：门诊走廊的一角（sets.ts，按人像镜头摆：门牌、钟、告示板在人头两边）
      s.root.add(clinicRoom(d, 'hall'));
      // 近景人像（clubsite/portrait）：同一个人的长相，身上 / 手里看得出的样子
      const racket = o.racket !== undefined ? o.racket : racketOf(o.facts);
      let p = portraitOf(d.ctx, o.who, { clues, racket, expr: o.expr });
      let fig = p.root;
      s.spin.add(fig);
      if (o.line) s.line(o.name, o.line);
      // 总监的手（stages.md 第 6 条）：点哪儿手伸食指到哪儿；递东西时捏着那样东西
      const rig = mountHand(s, d.ctx);
      // 看：点他身上那一处（手、肘、耳朵、脸、胸口、拍面、背……）推近看；递东西 / 说一句那一幕不推
      if (!acting) portraitZoom(s, p, o.onZoom);

      // ── 反应（给完 / 说完）：身上的线索怎么变 ──
      const rx = { slow: 1, slowTo: 1, shrink: 1, shrinkTo: 1, wob: 0 };
      /** 身上的线索（odd.ts 里名字 tell-* 的那几组，只要最外层的） */
      const tells = (root: THREE.Object3D) => {
        const out: THREE.Object3D[] = [];
        root.traverse((q) => {
          if (q.name.startsWith('tell-') && !out.some((t) => isUnder(q, t))) out.push(q);
        });
        return out;
      };
      let shrinkSet: THREE.Object3D[] = [];
      const base = new Map<THREE.Object3D, number>();
      /** 人像每帧自己走的那个钟：包一层，反应时放慢（画圈慢下来、烟冒得慢） */
      const wrapClock = (f: THREE.Object3D) => {
        const u0 = f.userData.update as ((dt: number, t: number) => void) | undefined;
        if (!u0) return;
        f.userData.update = (dt: number, t: number) => u0(dt * rx.slow, t);
      };
      wrapClock(fig);
      const swapTo = (L: LookSwap, small: boolean) => {
        const old = fig;
        const keep = new Set<string>();
        old.traverse((q) => {
          if (q.name.startsWith('tell-')) keep.add(q.name);
        });
        const np = portraitOf(d.ctx, o.who, { clues: L.clues, racket, expr: L.expr });
        np.root.rotation.copy(old.rotation);
        np.root.position.copy(old.position);
        old.removeFromParent();
        s.spin.add(np.root);
        p = np;
        fig = np.root;
        wrapClock(fig);
        // 新冒出来的那几样先只冒一小半
        if (small) {
          shrinkSet = tells(fig).filter((t) => !keep.has(t.name));
          for (const t of shrinkSet) base.set(t, t.scale.x);
          rx.shrink = 0.2;
          rx.shrinkTo = 0.6;
        }
      };
      const react = (r: React) => {
        if (r === 'ease') {
          const sw = o.swap?.ease;
          if (sw) swapTo(sw, false);
          else {
            shrinkSet = tells(fig);
            for (const t of shrinkSet) base.set(t, t.scale.x);
            rx.shrinkTo = 0.45;
            rx.slowTo = 0.35;
          }
          p.expr('happy');
        } else if (r === 'odd') {
          const sw = o.swap?.odd;
          if (sw) swapTo(sw, true);
          rx.wob = 1;
          p.expr('blank');
        } else p.expr('blank');
        s.root.userData.reacted = r;
      };
      /** 收场：不管 give / commit 里出了什么事，REACT_HOLD 秒后一定关 */
      let closing = false;
      const finish = (fn: () => ReactOut | null) => {
        if (closing) return;
        closing = true;
        try {
          const out = fn();
          if (out) {
            react(out.react);
            s.line(o.name, out.line);
          }
        } catch (e) {
          console.error('[clinic] give', e);
        } finally {
          setTimeout(() => s.close(true, 'given'), REACT_HOLD * 1000);
        }
      };
      // 脚本读：反应到哪了（放慢多少、线索缩到多少、是哪一种）
      s.root.userData.react = {
        slow: () => rx.slow,
        shrink: () => rx.shrink,
        kind: () => (s.root.userData.reacted as React | undefined) ?? null,
        tells: () => tells(fig).map((t) => t.name),
      };
      if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__react = s.root.userData.react;

      if (o.give) {
        const g = o.give;
        // 递东西（STAGES-2 的托盘，hands.ts 的 mountTray）：东西放在画面下方托盘的一格里（一格一个按区，按住拖不会转人），
        // 拖出来松手落在他整个身体的框里（包围盒投到屏上 + 28 px）就算给；落在别处滑回托盘
        const tray = mountTray(s, rig, d.ctx, {
          items: [{ id: g.item, obj: itemMesh(d.ctx, g.item) }],
          onto: p.racket ? [fig, p.racket] : fig,
          give(id, obj) {
            finish(() => {
              // 东西到他身上：装到拍子上（手胶、拍套）/ 戴上 / 拿在手里
              try {
                if ((id === 'damp' || id === 'grip' || id === 'cover') && p.racket) {
                  obj.scale.setScalar(0.5);
                  obj.position.set(0, id === 'damp' ? 0.33 : 0.02, 0.03);
                  p.racket.add(obj);
                } else if (!p.wear(id)) p.wear('hand', obj);
              } catch (e) {
                console.error('[clinic] wear', e);
              }
              return g.give();
            });
            return true;
          },
        });
        // 脚本读：那样东西在屏幕上哪、落点框
        (window as unknown as Record<string, unknown>).__tray = {
          slot: (id: string) => tray.where(id),
          target: () => tray.target(),
          ids: () => tray.ids(),
        };
      }

      if (o.say) {
        const sy = o.say;
        // 你要说的那句在底下；他在听
        s.line(YOU, sy.line);
        p.expr('blank');
        const ok = roundBtn('ok', () => {
          ok.remove();
          finish(() => sy.commit());
        });
        ok.classList.add('cl-say-ok');
        s.el.appendChild(ok);
      }

      // 每帧：缩线索、放慢、抖一下
      let wobT = 0;
      s.root.userData.tick = (dt: number) => {
        const k = 1 - Math.exp(-dt / 0.35);
        rx.slow += (rx.slowTo - rx.slow) * k;
        rx.shrink += (rx.shrinkTo - rx.shrink) * k;
        for (const t of shrinkSet) t.scale.setScalar((base.get(t) ?? 1) * rx.shrink);
        if (rx.wob > 0) {
          wobT += dt;
          rx.wob = Math.max(0, 1 - wobT / 0.9);
          fig.rotation.z = Math.sin(wobT * 38) * 0.04 * rx.wob;
        }
      };
      return () => fig.removeFromParent();
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

/** q 在 t 底下（t 是 q 的祖先） */
function isUnder(q: THREE.Object3D, t: THREE.Object3D): boolean {
  let x = q.parent;
  while (x) {
    if (x === t) return true;
    x = x.parent;
  }
  return false;
}

// ── 录像室：摄像机取景 ──────────────────────────────────────────────────────────

/** 录像室、体能室里他手里那把（挥拍看的是动作，不看拍子） */
const SWING_RACKET = { str: 'poly', wear: 'new', grip: 'ok', damp: true, frame: 'ok' } as const;

export function videoStage(
  d: StageDeps,
  o: { who: string; name: string; swing: SwingClue; done(): void; fact?: string },
): StageSpec {
  css();
  const SWING_POSE = 'forehand';
  return {
    f: 'clinic',
    title: '录像',
    view: { target: [0, 0.95, 0], meters: 3.0, pitch: 0.2 },
    bg: 0x1e1a38,
    build(s) {
      s.root.add(clinicRoom(d, 'video'));
      mountHand(s, d.ctx, { rest: [0.84, 0.94] });
      // 发球区的白线
      const line = d.asset('clinic-serve-mat', 0);
      if (line) {
        line.position.set(0, 0.0, -0.4);
        s.root.add(line);
      }
      const fig = portraitOf(d.ctx, o.who, { racket: SWING_RACKET, expr: 'calm' }).root;
      fig.userData.setProp?.('racket');
      fig.userData.stageAnim = false;
      fig.rotation.y = 0.5;
      s.root.add(fig);
      const bk = ballMesh(d.ctx);
      s.root.add(bk);

      const vf = el('cl-vf', s.el);
      for (const c of ['a', 'b', 'c', 'd']) el(c, vf, 'i');
      const rec = el('rec', vf);
      rec.textContent = '● REC';
      // 取景器上的东西（摄像机屏幕的样子）：电量、时间码、中心十字、三分线的小刻度、慢放时的 ×0.3
      const bat = el('bat', vf);
      for (let i = 0; i < 3; i++) el('', bat, 'b');
      const tc = el('tc', vf);
      tc.textContent = '00:00:00';
      el('cross', vf);
      for (const q of ['t1', 't2', 't3', 't4']) el(`tick ${q}`, vf);
      const slow = el('slow', vf);
      slow.textContent = '×0.3';
      const aim = el('cl-aim', s.el);
      aim.style.left = '24px';
      aim.style.top = '150px';
      const btn = el('cl-recbtn off', s.el, 'button') as HTMLButtonElement;
      btn.type = 'button';
      btn.setAttribute('aria-label', 'record');
      const hl = el('cl-hl', s.el);
      hl.style.display = 'none';

      let phase: 'aim' | 'rec' | 'play' | 'done' = 'aim';
      let ok = false;
      let t = 0;
      let ph = 0;
      // 取景框：按住拖
      let drag: { id: number; dx: number; dy: number } | null = null;
      aim.addEventListener('pointerdown', (e) => {
        if (phase !== 'aim') return;
        e.stopPropagation();
        const r = aim.getBoundingClientRect();
        drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
        try {
          aim.setPointerCapture(e.pointerId);
        } catch {}
      });
      aim.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        aim.style.left = `${e.clientX - drag.dx}px`;
        aim.style.top = `${e.clientY - drag.dy}px`;
      });
      const up = (e: PointerEvent) => {
        if (drag && e.pointerId === drag.id) drag = null;
      };
      aim.addEventListener('pointerup', up);
      aim.addEventListener('pointercancel', up);
      press(btn, () => {
        if (phase !== 'aim' || !ok) return;
        phase = 'rec';
        t = 0;
        vf.classList.add('on');
        btn.style.display = 'none';
        aim.style.display = 'none';
      });
      // 调试 / 脚本：对准了没有、录到哪一步
      s.root.userData.video = { phase: () => phase, ok: () => ok, aim: () => aim.getBoundingClientRect() };
      // 每帧：挥拍（录的时候正常速度、慢放 0.3 倍）、球、对准没有、红框跟着要看的地方
      const hand = () => fig.getObjectByName('racket') ?? fig;
      s.root.userData.tick = (dt: number) => {
        t += dt;
        const speed = phase === 'play' ? 0.3 : 1;
        ph = (ph + (dt * speed) / 1.1) % 1;
        fig.userData.pose?.(SWING_POSE, ph);
        // 球：从右边飞过来，0.55 碰拍，往左上（飘）/ 歪出去（擦框）/ 平着出去
        const k = ph;
        const hit = 0.55;
        if (k < hit) bk.position.set(1.4 - (k / hit) * 1.5, 0.95 + Math.sin((k / hit) * Math.PI) * 0.25, 0.4);
        else {
          const q = (k - hit) / (1 - hit);
          const dy = o.swing === 'float' ? 1.2 : o.swing === 'frame' ? -0.4 : 0.3;
          const dx = o.swing === 'frame' ? -0.5 : -1.6;
          bk.position.set(-0.1 + dx * q, 0.95 + dy * q, 0.4 + (o.swing === 'frame' ? 1.0 * q : 0));
        }
        // 对准：取景框里装得下他（臀部到头顶的投影）
        if (phase === 'aim') {
          const r = aim.getBoundingClientRect();
          // 他的身子正中（胸口）落在框里就算对准了
          const c = s.project(new THREE.Vector3(0, 1.0, 0));
          ok = c.x > r.left + 8 && c.x < r.right - 8 && c.y > r.top + 8 && c.y < r.bottom - 8;
          aim.classList.toggle('ok', ok);
          btn.classList.toggle('off', !ok);
        }
        if (phase === 'rec') {
          const fr = Math.floor(t * 30);
          tc.textContent = `00:0${Math.floor(fr / 30)}:${String(fr % 30).padStart(2, '0')}`;
        }
        if (phase === 'rec' && t > 2.6) {
          phase = 'play';
          t = 0;
          vf.classList.remove('on');
          vf.classList.add('play');
          o.done();
          s.line(null, o.fact ?? SWING_FACT[o.swing]);
        }
        if (phase === 'play') {
          // 红框：手腕、指节 = 拍柄那儿；拍头快、拍面朝天 = 拍头；擦框 = 球；挥得顺 = 不框
          if (o.swing === 'ok') hl.style.display = 'none';
          else {
            const target =
              o.swing === 'frame'
                ? bk.getWorldPosition(new THREE.Vector3())
                : o.swing === 'shake' || o.swing === 'clench'
                  ? hand().getWorldPosition(new THREE.Vector3())
                  : hand().localToWorld(
                      (hand().userData.head as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, -0.5, 0),
                    );
            const p = s.project(target);
            hl.style.display = '';
            hl.style.left = `${p.x}px`;
            hl.style.top = `${p.y}px`;
          }
        }
      };
      return () => fig.removeFromParent();
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

// ── 体能室：跑步机 + 心率屏 ──────────────────────────────────────────────────────

export function fitStage(
  d: StageDeps,
  o: { who: string; name: string; fit: keyof typeof FIT_CURVE; done(): void; fact(bpm: number): string },
): StageSpec {
  css();
  return {
    f: 'clinic',
    title: '体能',
    view: { target: [0, 1.22, 0.1], meters: 2.8, pitch: 0.22 },
    bg: 0x1e1a38,
    build(s) {
      s.root.add(clinicRoom(d, 'fit'));
      mountHand(s, d.ctx, { rest: [0.84, 0.94] });
      // 跑步机侧过来、略朝里转（控制台斜着朝镜头，看得见屏和按钮），人在跑带上朝右跑；旁边立着世界里那台心率监视器
      const TURN = 1.95;
      const rig = new THREE.Group();
      rig.rotation.y = TURN;
      rig.position.set(0.05, 0, -0.1);
      s.root.add(rig);
      const tm = d.asset('stage-treadmill', 0) ?? d.asset('house:gym-treadmill', 0);
      let beltY = 0.28;
      if (tm) {
        tm.position.z = 0.1;
        rig.add(tm);
        beltY = (tm.userData.beltY as number | undefined) ?? 0.28;
      } else beltY = 0;
      const hrMon = d.asset('clinic-hr-monitor', 0);
      if (hrMon) {
        hrMon.position.set(-1.05, 0, -0.55);
        hrMon.rotation.y = 0.35;
        s.root.add(hrMon);
      }
      const fig = portraitOf(d.ctx, o.who, { racket: SWING_RACKET, expr: 'tired' }).root;
      fig.userData.setProp?.(null);
      fig.userData.stageAnim = false;
      fig.position.y = beltY;
      rig.add(fig);
      const mon = el('cl-mon', s.el);
      const cv = document.createElement('canvas');
      cv.width = 150;
      cv.height = 55;
      mon.appendChild(cv);
      const row = el('row', mon);
      const bpmEl = el('', row, 'span');
      const heart = el('', row, 'span');
      heart.textContent = '♥';
      heart.style.color = '#ff6a5a';
      const bar = el('bar', mon);
      const fill = el('', bar, 'b');
      // 监视器外壳上的东西：左边一列刻度（180 / 120 / 60）、底下一排实体键（绿的开、红的停）
      const scale = el('scale', mon);
      for (const n of ['180', '120', '60']) el('', scale, 'span').textContent = n;
      const keys = el('keys', mon);
      for (let i = 0; i < 4; i++) el('', keys, 'i');
      const btn = el('cl-hold', s.el, 'button') as HTMLButtonElement;
      btn.type = 'button';
      btn.textContent = '▲';
      btn.setAttribute('aria-label', 'faster');
      let held = false;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        held = true;
        btn.classList.add('down');
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {}
      });
      const rel = (e: PointerEvent) => {
        e.stopPropagation();
        held = false;
        btn.classList.remove('down');
      };
      btn.addEventListener('pointerup', rel);
      btn.addEventListener('pointercancel', rel);
      const g = cv.getContext('2d');
      const pts: number[] = [];
      const curve = FIT_CURVE[o.fit];
      let speed = 0;
      let hr = 76;
      let prog = 0;
      let run = 0;
      let ph = 0;
      let printed = false;
      let beat = 0;
      fig.userData.fit = { speed: () => speed, prog: () => prog, hr: () => Math.round(hr) };
      s.root.userData.tick = (dt: number) => {
        speed = Math.max(0, Math.min(1, speed + (held ? 0.9 : -0.35) * dt));
        if (speed > 0.45) run += dt;
        // 目标心率：稳的 = 跟着速度到 134 稳住；漂的 = 跑着跑着一直往上走；蹿的 = 一跑就顶到 180 多
        const base = 74 + speed * 60;
        const target =
          curve.kind === 'steady'
            ? Math.min(curve.peak, base)
            : curve.kind === 'drift'
              ? base + Math.min(curve.peak - 134, run * 7)
              : speed > 0.4
                ? curve.peak
                : base;
        hr += (target - hr) * Math.min(1, dt * (curve.kind === 'spike' ? 2.4 : 0.9));
        if (speed > 0.45 && !printed) prog = Math.min(1, prog + dt / 6);
        ph = (ph + dt * (0.6 + speed * 1.6)) % 1;
        (tm?.userData.run as ((m: number) => void) | undefined)?.(dt * speed * 3);
        fig.userData.pose?.(speed > 0.05 ? 'walk' : 'idle', speed > 0.05 ? ph : 0.3);
        beat += dt * (hr / 60);
        pts.push(hr + (beat % 1 < 0.12 ? 16 : 0));
        if (pts.length > 150) pts.shift();
        if (g) {
          g.fillStyle = '#1b2a2a';
          g.fillRect(0, 0, 150, 55);
          g.fillStyle = '#244040';
          for (let y = 5; y < 55; y += 10) g.fillRect(0, y, 150, 1);
          g.fillStyle = '#8cf0a0';
          pts.forEach((v, i) => {
            const y = Math.round(54 - ((v - 60) / 140) * 54);
            g.fillRect(i, Math.max(0, Math.min(54, y)), 1, 2);
          });
        }
        bpmEl.textContent = `${Math.round(hr)}`;
        fill.style.width = `${Math.round(prog * 100)}%`;
        if (prog >= 1 && !printed) {
          printed = true;
          o.done();
          const p = el('cl-print', s.el);
          p.textContent = o.fact(Math.round(hr));
          s.line(null, null);
        }
      };
      return () => fig.removeFromParent();
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}

// ── 穿线间：拍子放在穿线机上（查拍子 / 穿线） ────────────────────────────────────

function machineScene(d: StageDeps, s: StageScene, facts: RacketFacts) {
  s.root.add(clinicRoom(d, 'string'));
  mountHand(s, d.ctx, { rest: [0.84, 0.94] });
  const m = d.asset('stage-stringer', 0) ?? d.asset('lobby:stringing-machine', 0);
  let top = 0.95;
  if (m) {
    s.root.add(m);
    top = (m.userData.bed as number | undefined) ?? boxIn(m, s.root).max.y;
  }
  // 拍子平躺在穿线机的托上：拍头中心在转台正上方，拍柄朝后
  const r = flatRacket(d.ctx, facts);
  r.position.set(0, top, 0);
  s.root.add(r);
  return { racket: r, top };
}

export function checkStage(d: StageDeps, o: { facts: RacketFacts; done(): void }): StageSpec {
  css();
  return {
    f: 'clinic',
    title: '查拍子',
    view: { target: [0, 0.9, -0.06], meters: 0.86, pitch: 0.85 },
    bg: 0x2c2848,
    build(s) {
      const { racket } = machineScene(d, s, o.facts);
      const sheet = el('cl-sheet', s.el);
      const rows = racketFacts(o.facts);
      const got = new Set<string>();
      const rowEl = new Map<string, HTMLElement>();
      for (const r of rows) {
        const e = el('r q', sheet);
        el('', e, 'i');
        const t = el('', e, 'span');
        t.textContent = '？';
        rowEl.set(r.id, e);
      }
      const mark = (id: string) => {
        if (got.has(id)) return;
        const r = rows.find((x) => x.id === id);
        const e = rowEl.get(id);
        if (!r || !e) return;
        got.add(id);
        e.className = `r${r.bad ? ' bad' : ''}`;
        (e.firstChild as HTMLElement).textContent = '✓';
        (e.lastChild as HTMLElement).textContent = r.text;
        if (got.size === rows.length) {
          o.done();
          s.line(null, '拿到了*拍子检查单*');
        }
      };
      for (const id of ['strings', 'handle', 'frame', 'damp']) {
        const p = racket.getObjectByName(id);
        if (p) s.tap(p, () => mark(id));
      }
      // 没有避震器：拍喉那块空着，点拍喉（拍框的下半段）也算看过了
      if (!o.facts.damp) {
        const fr = racket.getObjectByName('frame');
        if (fr)
          s.tap(fr, () => {
            mark('frame');
            mark('damp');
          });
      }
      return undefined;
    },
  };
}

export function stringerStage(
  d: StageDeps,
  o: { facts: RacketFacts; done(give: 'lower' | 'raise' | 'soft' | 'poly' | null): void },
): StageSpec {
  css();
  let last: 'lower' | 'raise' | 'soft' | 'poly' | null = null;
  return {
    f: 'clinic',
    title: '穿线',
    confirm: true,
    view: { target: [0, 0.9, 0.08], meters: 1.3, pitch: 0.85 },
    bg: 0x2c2848,
    build(s) {
      const { racket, top } = machineScene(d, s, o.facts);
      // 两卷线：左边软线（奶白）、右边硬线（深灰）
      const spool = (it: 'soft' | 'poly', x: number) => {
        const g = reelMesh(d.ctx, it === 'soft');
        g.position.set(x, top - 0.02, 0.3);
        g.name = `spool-${it}`;
        s.root.add(g);
        s.drag(g, {
          onto: [racket],
          drop: (_x, _y, over) => {
            if (!over) return;
            last = it;
            const strings = racket.getObjectByName('strings');
            const sm = flatStringsMat(d.ctx, it === 'soft');
            strings?.traverse((m) => {
              const mesh = m as THREE.Mesh;
              if (mesh.isMesh) mesh.material = sm;
            });
            s.line(null, it === 'soft' ? '换上了*软线*' : '换上了*硬线*');
          },
        });
      };
      spool('soft', -0.42);
      spool('poly', 0.42);
      // 张力旋钮：上下拖（往上紧、往下松），只写相对的磅数
      const knob = el('cl-knob', s.el);
      const dial = el('dial', knob);
      const hand = el('', dial, 'b');
      const val = el('v', knob);
      let delta = 0;
      const show = () => {
        hand.style.transform = `rotate(${delta * 20}deg)`;
        val.textContent = delta === 0 ? '±0' : `${delta > 0 ? '+' : ''}${delta} 磅`;
      };
      show();
      let k0: { id: number; y: number; d: number } | null = null;
      knob.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        k0 = { id: e.pointerId, y: e.clientY, d: delta };
        try {
          knob.setPointerCapture(e.pointerId);
        } catch {}
      });
      knob.addEventListener('pointermove', (e) => {
        if (!k0 || e.pointerId !== k0.id) return;
        const nd = Math.max(-6, Math.min(6, k0.d + Math.round((k0.y - e.clientY) / 16)));
        if (nd !== delta) {
          delta = nd;
          last = delta < 0 ? 'lower' : delta > 0 ? 'raise' : last === 'lower' || last === 'raise' ? null : last;
          show();
        }
      });
      const kup = (e: PointerEvent) => {
        if (k0 && e.pointerId === k0.id) k0 = null;
      };
      knob.addEventListener('pointerup', kup);
      knob.addEventListener('pointercancel', kup);
      (s.root.userData as Record<string, unknown>).stringer = { last: () => last, delta: () => delta };
      return () => o.done(last);
    },
  };
}

// ── 器材库：货架正面 ──────────────────────────────────────────────────────────────

/** 一架三层放什么（纯层的 SHELF：A1…C2；C3 空着） */
function shelfRow(letter: 'A' | 'B' | 'C'): (Item | null)[] {
  return [1, 2, 3].map((i) => SHELF_ITEMS.find((it) => SHELF[it] === `${letter}${i}`) ?? null);
}

export function shelfStage(d: StageDeps, o: { letter: 'A' | 'B' | 'C'; take(it: Item): void }): StageSpec {
  css();
  const row = shelfRow(o.letter);
  return {
    f: 'clinic',
    title: `${o.letter} 架`,
    // 横屏（短边 = 高）：一屏高 2.05 米切掉货架顶，拉远到 2.45 米、往下看一点（STAGES-2 记的）
    view:
      innerWidth > innerHeight
        ? { target: [0, 1.02, 0], meters: 2.45, pitch: 0.12 }
        : { target: [0, 1.12, 0], meters: 2.05, pitch: 0.12 },
    bg: 0x2c2848,
    build(s) {
      s.root.add(clinicRoom(d, 'store'));
      const v = o.letter === 'A' ? 0 : o.letter === 'B' ? 1 : 2;
      const sh = d.asset('stage-shelf', v) ?? d.asset('clinic-shelf', v);
      if (sh) s.root.add(sh);
      // 三层（底面高度，米）：1 上 1.40、2 中 0.76、3 下 0.13；每层 0.6 米高
      const T = 0.09 * Math.SQRT2;
      const lv = [11 * T, 6 * T, 1 * T];
      // 那一层上摆着的东西（新的十样：手胶、拍套、陀螺 / 耳塞、墨镜、口罩 / 饼干、闪电香蕉）
      lv.forEach((y, i) => {
        const it = row[i];
        if (!it) return;
        const m = itemMesh(d.ctx, it);
        m.scale.setScalar(1.3);
        m.position.set(0.05, y + 0.05, 0.12);
        m.name = `on-${it}`;
        s.root.add(m);
      });
      // 总监的手伸进那一层拿（stages.md 第 6 条：三个按区，握拳）
      const rig = mountHand(s, d.ctx, { rest: [0.84, 0.95] });
      let taken = false;
      lv.forEach((y, i) => {
        const mk = new THREE.Object3D();
        mk.name = `level-${i + 1}`;
        mk.position.set(0.2, y + 0.25, 0.25);
        s.root.add(mk);
        rig.zone({
          name: `level-${i + 1}`,
          at: mk,
          size: [260, 90],
          pose: 'grab',
          enabled: () => !taken,
          tap: () => {
            const it = row[i];
            if (!it || taken) return;
            taken = true;
            s.root.getObjectByName(`on-${it}`)?.removeFromParent();
            const m = itemMesh(d.ctx, it);
            m.scale.setScalar(1.6);
            m.position.set(0, lv[i] + 0.1, 0.45);
            m.name = 'taken';
            s.root.add(m);
            const v3 = new THREE.Vector3();
            rig.lock(() => ({ ...s.project(m.getWorldPosition(v3)), pose: 'grab' }));
            let k = 0;
            s.root.userData.tick = (dt: number) => {
              k = Math.min(1, k + dt * 2.2);
              m.position.y = lv[i] + 0.1 + (0.35 - lv[i]) * k;
              m.position.z = 0.45 + 0.5 * k;
              if (k >= 1 && !s.root.userData.gone) {
                s.root.userData.gone = true;
                o.take(it);
                setTimeout(() => s.close(true, it), 350);
              }
            };
          },
        });
      });
      return undefined;
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
