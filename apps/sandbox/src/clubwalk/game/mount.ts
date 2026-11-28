// 游戏层（大脚怪 S 档玩法）接进大世界：建 Game、按日钟推时间、存档、收盘结算卡、日志按钮、调试钩子，再按顺序挂每个玩法的演出模块。
// walk.ts 在像素界面开着时调 mountGame（?game=0 关）。说明：docs/lab/2026-11-26-stier/README.md。
import type * as THREE from 'three';
import type { Daylight } from '../../clubsite/daylight';
import { createGame, FEATURES, type Game, type GameState } from '../../clubsite/game';
import { active as activeShift } from '../../clubsite/game/s1-shift';
import type { ChoreKind } from '../../clubsite/game/types';
import { type HudKit, mountKit, type PixelHud } from '../../clubsite/hud';
import { mountKit2 } from '../../clubsite/hud/kit2';
import { showKit2Gallery } from '../../clubsite/hud/kit2-gallery';
import type { Hud, Play } from '../../clubsite/play';
import type { AssetCtx } from '../../clubsite/render/ctx';
import type { CastMount } from '../cast';
import { portraitOf } from '../cast/pxcard';
import { CLUB_ANCHORS } from './anchors';
import type { GameHost, Presenter, RegionView } from './host';
import { createAttention } from './integ-attention';
import { invoiceRows, repLine } from './integ-logic';
import { createTapRouter } from './integ-tap';
import { createRumors, createVisits } from './integ-visits';
import { createRing } from './integ2-ring';
import { createHandoff } from './integ3';
import { mountIntegDemo } from './integ3-demo';
import { PRESENTERS } from './presenters';

export interface MountGameOpts {
  play: Play & { hud: Hud };
  hud: PixelHud;
  canvas: HTMLCanvasElement;
  cast: CastMount | null;
  day: Daylight;
  scene: THREE.Scene;
  director: THREE.Object3D;
  params: URLSearchParams;
  assetCtx(variant?: number): AssetCtx;
  makePerson(personId?: string | null, kind?: 'adult' | 'kid' | 'teen'): THREE.Object3D;
  region(id: string): RegionView | null;
  /** 现在接着的区域（mount 时补回调） */
  regionIds(): string[];
  anchors?: () => Record<string, [number, number]>;
  hasTown?: boolean;
}

export interface GameMount {
  readonly game: Game;
  readonly kit: HudKit;
  step(dt: number): void;
  frame(dt: number): void;
  /** walk.ts：一个区域接上了（jobs 有了） */
  attached(id: string): void;
}

const SAVE_KEY = 'td.game.v1';

export function mountGame(o: MountGameOpts): GameMount {
  const { params, day } = o;
  if (params.get('gamereset') === '1') localStorage.removeItem(SAVE_KEY);
  let saved: GameState | null = null;
  try {
    const raw = params.get('gamesave') === '0' ? null : localStorage.getItem(SAVE_KEY);
    saved = raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    saved = null;
  }
  const seed = Number(params.get('gameseed') ?? 20261126);
  const game = createGame(seed, FEATURES, saved);
  // 游戏模式的时间：默认 1 真实秒 = 1 游戏分钟（大脚怪那样：营业 16 小时 ≈ 16 分钟）；?tspeed= 照旧能改
  if (!params.has('tspeed')) day.speed = 60;
  // 读档：日钟对上存档的时刻
  if (saved) {
    const want = (saved.clock.day - 1) * 24 + saved.clock.minute / 60;
    day.total = want;
  } else if (!params.has('hour')) {
    // 新开一局：第 1 天早上 6:30（开门前后），不是日钟默认的正午
    day.total = 6.5;
  }

  // 卡讲的是谁（KitCard.who）：演员表给肖像和场景里的人，像素 HUD 给头顶的草帽色箭头
  const kit = mountKit({
    play: o.play,
    canvas: o.canvas,
    focus: (a) => o.hud.focus(a),
    who: (w) => {
      const id = typeof w === 'string' ? w : (o.cast?.idOf(w) ?? null);
      const p = id ? o.cast?.person(id) : undefined;
      return { anchor: typeof w === 'string' ? (o.cast?.objOf(w) ?? null) : w, portrait: p ? portraitOf(p) : null };
    },
  });
  // 第二批小组件（INTEG-2）：圆环、特写、顶部窄条、完成小块、当场的一句。新界面（瘦身：背包、钱和日钟只在变的时候冒、头顶只用世界符号）
  // 默认开；?gamehud=old 保留老样子对比
  const kit2 = mountKit2({ play: o.play, canvas: o.canvas });
  const slim = params.get('gamehud') !== 'old';
  o.hud.setSlim(slim);
  const steps = new Set<(dt: number) => void>();
  const frames = new Set<(dt: number) => void>();
  const regionFns = new Set<(id: string, v: RegionView) => void>();
  const choreHooked = new Set<string>();

  // 公共设施（INTEG）：点击路由只包一次 play.tapScreen（演员表的点人已经包在里面，排最后）；注意力预算；来访队列；今天的传闻
  const tap = createTapRouter(o.play);
  // 静场（host.hush）：谁要的（reason = 玩法前缀）；静场时只放行发起者的 key（'s8:…'、'visit:s8:…'、'attn:s8:…'）
  const hushers = new Set<string>();
  const hushAllow = (key: string) => {
    for (const r of hushers)
      if (key.startsWith(`${r}:`) || key.startsWith(`visit:${r}:`) || key.startsWith(`attn:${r}:`)) return true;
    return false;
  };
  const attention = createAttention({
    play: o.play,
    kit,
    canvas: o.canvas,
    director: o.director,
    kit2: slim ? kit2 : null,
    isPerson: (obj) => !!o.cast?.idOf(obj),
    allow: () => (hushers.size ? hushAllow : null),
  });
  const visits = createVisits({
    game,
    play: o.play,
    cast: o.cast,
    attention,
    tap,
    signs: slim,
    noActionKey: true,
    held: (v) => hushers.size > 0 && !hushers.has(v.f),
  });
  const rumors = createRumors({ game, cast: o.cast, hud: o.hud, play: o.play, visits, kit2: slim ? kit2 : null });
  const say: GameHost['say'] = (who, text, mood, so) => {
    const obj = typeof who === 'string' ? (o.cast?.objOf(who) ?? null) : who;
    if (obj) kit2.say(obj, text, mood, so);
  };
  // 人物大卡只在圆环里选了"人物卡"才开（rawOpen）；玩法自己调 cast.open：新界面里换成出圆环，
  // 一班进行中（s1 active）一律不开——不管哪个玩法、哪种界面（公共层守，INTEG-2；前台第 3 轮安妮卡的卡自己弹出来的那种）
  let cardBlocked = 0;
  const rawOpen = o.cast ? o.cast.open.bind(o.cast) : (_id: string) => {};
  const ring = createRing({ kit2, cast: o.cast, say, onTap: slim, openCard: rawOpen, hushed: () => hushers.size > 0 });
  if (o.cast) {
    const c = o.cast;
    c.open = (id) => {
      if (activeShift(game) || hushers.size) {
        cardBlocked++;
        return;
      }
      if (slim && c.objOf(id)) ring.ring(id);
      else rawOpen(id);
    };
  }

  // 来访的人：他的圆环里第一格之后放一格 "!"（点了 = 开这次来访）。来访不占动作键，只点他本人或这一格
  ring.ringItem('visit', (w) =>
    w.id && w.id === visits.activeWho()
      ? {
          id: 'visit',
          icon: '!',
          label: TXT.visit,
          priority: 30,
          pick: () => {
            visits.openActive();
          },
        }
      : null,
  );
  // 静场时：别的玩法的转盘不开（kit.wheel → null）
  const rawWheel = kit.wheel.bind(kit);
  kit.wheel = (at, opts, w) => (hushers.size ? Promise.resolve(null) : rawWheel(at, opts, w));
  function hush(on: boolean, reason: string): boolean {
    const was = hushers.size > 0;
    if (on) hushers.add(reason);
    else hushers.delete(reason);
    const now = hushers.size > 0;
    document.body.classList.toggle('game-hush', now);
    kit2.stripAllow(now ? hushAllow : null);
    if (!now || was) return false;
    // 刚静下来：开着的转盘（kit.wheel 的纱：在左上角按下、松开 = 点了外面 = 不选）、钥匙串、圆环、特写、人物卡都收掉
    for (const v of document.querySelectorAll<HTMLElement>('.kit-veil')) {
      const ev = { pointerId: 77, clientX: 1, clientY: 1, bubbles: true };
      v.dispatchEvent(new PointerEvent('pointerdown', ev));
      v.dispatchEvent(new PointerEvent('pointerup', ev));
    }
    for (const v of document.querySelectorAll<HTMLElement>('.s3-veil'))
      v.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    kit2.ringClose();
    kit2.closeupClose();
    o.cast?.close();
    o.hud.bag.close();
    return true;
  }

  // 第三批（INTEG-3）：拖东西到人身上（图标、默认能收的人、静场只放行发起者的）
  const hand = createHandoff({ play: o.play, cast: o.cast, hushed: () => [...hushers][0] ?? null });

  const host: GameHost = {
    handoff: hand.handoff,
    handTargets: hand.handTargets,
    tap,
    hush,
    hushed: () => [...hushers][0] ?? null,
    attention,
    visits,
    rumors,
    kit2,
    ring: (who, items) => {
      if (!hushers.size) ring.ring(who, items);
    },
    ringItem: ring.ringItem,
    closeup: (spec) =>
      hushers.size && !(spec.f && hushers.has(spec.f))
        ? Promise.resolve({ ok: false, checked: [], signed: [], taken: [], knobs: {} })
        : kit2.closeup(spec),
    strip: (key, spec, pr) => kit2.strip(key, spec, pr),
    done: (name, amount, d) => kit2.done(name, amount, d),
    say,
    game,
    play: o.play,
    hud: o.hud,
    kit,
    cast: o.cast,
    day,
    scene: o.scene,
    director: o.director,
    params,
    assetCtx: o.assetCtx,
    makePerson: o.makePerson,
    region: o.region,
    anchor(name) {
      return CLUB_ANCHORS[name] ?? o.anchors?.()[name] ?? null;
    },
    hasTown: !!o.hasTown,
    chore(kind: ChoreKind, n = 1) {
      game.emit({ f: 'core', type: 'chore', data: { kind, n } });
    },
    onStep(fn) {
      steps.add(fn);
      return () => steps.delete(fn);
    },
    onFrame(fn) {
      frames.add(fn);
      return () => frames.delete(fn);
    },
    onRegion(fn) {
      regionFns.add(fn);
      for (const id of o.regionIds()) {
        const v = o.region(id);
        if (v) fn(id, v);
      }
      return () => regionFns.delete(fn);
    },
  };

  // 今天开门时的声望（收盘那句按今天的变化挑；读档接着玩的那天从挂上时算）
  let repAtDawn = game.s.rep;
  game.on('core/dawn', () => {
    // 新界面：声望那句不上发票，挪成第二天的一条传闻（员工头上的 "?"，点他说）；昨天没怎么变的不说
    const c = game.s.lastClose;
    if (slim && c) {
      const d = c.rep - repAtDawn;
      if (Math.abs(d) >= 1) rumors.offer({ f: 'core', line: repLine(c.rep, d, c.day) });
    }
    repAtDawn = game.s.rep;
  });
  // 收盘：结算卡（准则 5：每天收盘结算一次，讲清楚为什么）。声望不写数（review-2 第 0 条）：换成一句世界里的话
  game.on('core/day-end', () => {
    const c = game.s.lastClose;
    if (!c || params.get('settle') === '0') return;
    // 新界面：一张发票，逐项列钱；某一项第一次出现的那天，那一行微微亮一下（不加说明）；不写声望（挪去第二天的传闻）
    if (slim) {
      void kit.sheet({
        title: `第 ${c.day} 天 · 发票`,
        invoice: true,
        rows: invoiceRows(c.lines, c.fresh ?? []).map((r) => ({
          icon: ICON_OF[r.f] ?? 'note',
          text: r.n > 1 ? `${r.text} ×${r.n}` : r.text,
          value: r.amount === 0 ? undefined : r.amount,
          fresh: r.fresh,
        })),
        total: c.total,
      });
      return;
    }
    void kit.sheet({
      title: `第 ${c.day} 天 · 收盘`,
      rows: c.lines
        .map((l) => ({
          icon: ICON_OF[l.f] ?? 'note',
          text: l.text,
          value: l.amount === 0 ? undefined : l.amount > 0 ? `+${l.amount}` : `${l.amount}`,
        }))
        .concat([{ icon: 'talk', text: repLine(c.rep, c.rep - repAtDawn, c.day), value: undefined }]),
      total: c.total,
    });
  });
  // 日志按钮（因果日志，准则 3）
  o.hud.addButton({ id: 'log', icon: 'log', label: '日志', onTap: () => kit.log(game.s.log) });
  // 进度本（新界面，背包里一本空的占位）：以后各玩法的熟练、钥匙、朋友都是条，没碰过的写 ???（review-3 第二节第 8 条）
  if (slim)
    o.hud.addButton({
      id: 'progress',
      icon: 'progress',
      label: TXT.progress,
      onTap: () =>
        void kit.card({
          icon: 'progress',
          title: TXT.progress,
          rows: [
            { icon: 'lock', text: '???' },
            { icon: 'lock', text: '???' },
            { icon: 'lock', text: '???' },
          ],
        }),
    });

  // 游戏层建好之前就接上的区域（开局就在画面里的前台、代客）：现在补挂 onChore（之后接上的走 attached）
  const hookChore = (id: string) => {
    const v = o.region(id);
    if (v?.jobs?.onChore && !choreHooked.has(id)) {
      choreHooked.add(id);
      v.jobs.onChore((kind, n) => host.chore(kind as ChoreKind, n ?? 1));
    }
  };
  for (const id of o.regionIds()) hookChore(id);

  for (const P of PRESENTERS as Presenter[]) {
    try {
      P(host);
    } catch (e) {
      console.error('[game] presenter failed', e);
    }
  }
  // INTEG-3 的前台示范（?gesture=1；红土的在 clubclay/play.ts，同一个开关）
  if (params.get('gesture') === '1') mountIntegDemo(host, hand);
  // 组件画廊（?kitsheet=1）：第二批的几格插在最上面（玩法的图标这时都登记了）
  if (params.get('kitsheet') === '1') showKit2Gallery();

  // 调试钩子（评判脚本、测试用）
  (window as unknown as Record<string, unknown>).__game = {
    game,
    host,
    kit,
    s: () => game.s,
    /** 跳到今天的某个时刻（小时，可以是小数）；往后跳会触发 tick / 收盘 */
    hour: (h: number) => day.setHour(h),
    /** 发事件 */
    emit: (ev: Parameters<Game['emit']>[0]) => game.emit(ev),
    /** 公共设施的调试：注意力预算放行了谁、来访队列、点击路由的顺序、今天的传闻 */
    integ: () => ({ attention: attention.debug(), visits: visits.debug(), taps: tap.list(), rumors: rumors.today() }),
    /** 第三批（INTEG-3）：拖东西的起点、最近递出去的；手里的东西有没有手势；正在拖什么 */
    integ3: () => ({
      ...hand.debug(),
      gesture: !!o.play.gestureFor(),
      dragging: o.play.handoff.ui()?.src.id ?? null,
      over: o.play.handoff.ui()?.over?.id ?? null,
      trail: o.play.ui().trail.length,
      goal: !!o.play.ui().goal,
    }),
    /** 第二批（INTEG-2）：新界面开没开、圆环、顶部窄条现在画的是谁、背包开没开 */
    integ2: () => ({
      slim,
      ring: ring.debug(),
      strip: kit2.stripShown(),
      bag: o.hud.bag.isOpen(),
      cardBlocked,
      hush: [...hushers],
      firstSeen: game.s.seen ?? {},
    }),
    reset: () => {
      localStorage.removeItem(SAVE_KEY);
      location.reload();
    },
  };

  let saveT = 0;
  const syncClock = () => {
    const total = day.total;
    const d = Math.floor(total / 24) + 1;
    const m = (total - (d - 1) * 24) * 60;
    game.setClock(d, m);
  };
  return {
    game,
    kit,
    step(dt) {
      syncClock();
      for (const fn of steps) fn(dt);
      visits.step(dt);
      rumors.step(dt);
      saveT -= dt;
      if (saveT <= 0) {
        saveT = 5;
        if (params.get('gamesave') !== '0') localStorage.setItem(SAVE_KEY, game.save());
      }
    },
    frame(dt) {
      for (const fn of frames) fn(dt);
      attention.frame();
      kit.frame();
      kit2.frame();
    },
    attached(id) {
      const v = o.region(id);
      if (!v) return;
      hookChore(id);
      for (const fn of regionFns) fn(id, v);
    },
  };
}

const TXT = {
  progress: '进度本',
  visit: '来找你',
};

const ICON_OF: Record<string, string> = {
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
