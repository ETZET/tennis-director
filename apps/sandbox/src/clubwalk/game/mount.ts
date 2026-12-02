// 游戏层（大脚怪 S 档玩法）接进大世界：建 Game、按日钟推时间、存档、收盘结算卡、日志按钮、调试钩子，再按顺序挂每个玩法的演出模块。
// 两处挂：walk.ts 在像素界面开着时（?game=0 关，挂全部玩法 PRESENTERS）；整个游戏 clubgame（clubgame/host-vista.ts：九张分图 + 小镇，
// 第 1 波只挂公共设施、不挂玩法）。说明：docs/lab/2026-11-26-stier/README.md、port-vista.md。
import * as THREE from 'three';
import { type CastMount, type SelfRow, setSelfCard } from '../../clubsite/castui';
import { portraitOf } from '../../clubsite/castui/pxcard';
import type { Daylight } from '../../clubsite/daylight';
import { createGame, FEATURES, type Game, type GameState } from '../../clubsite/game';
import type { FeatureDef } from '../../clubsite/game/core';
import { TIERS } from '../../clubsite/game/posts';
import { active as activeShift } from '../../clubsite/game/s1-shift';
import { mainChore, type S2State } from '../../clubsite/game/s2-mastery';
import { has as hasKey, KEYS as KEY_DEFS } from '../../clubsite/game/s3-keys';
import type { S7State } from '../../clubsite/game/s7-wishes';
import { type ChoreKind, POST_SCENE, POSTS } from '../../clubsite/game/types';
import { type Gain, type HudKit, mountKit, type PixelHud } from '../../clubsite/hud';
import { roundBtn } from '../../clubsite/hud/closeup';
import { mountKit2 } from '../../clubsite/hud/kit2';
import { showKit2Gallery } from '../../clubsite/hud/kit2-gallery';
import type { Hud, Play } from '../../clubsite/play';
import type { AssetCtx } from '../../clubsite/render/ctx';
import { mountStage, type StageBackend, type StageMount } from '../../clubsite/stage/stage';
import { CLUB_ANCHORS } from './anchors';
import type { GameHost, Presenter, RegionView } from './host';
import { createAttention } from './integ-attention';
import { invoiceRows, repLine } from './integ-logic';
import { createTapRouter } from './integ-tap';
import { createRumors, createVisits } from './integ-visits';
import { createRing } from './integ2-ring';
import { createHandoff } from './integ3';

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
  /** 挂哪些玩法的演出模块（按顺序）；walk.ts 给 presenters.ts 的 PRESENTERS，分图第 1 波给 []（只有公共设施） */
  presenters: readonly Presenter[];
  // ── 分图（clubgame/host-vista.ts）多给的：都不给 = clubwalk 的样子（一个世界、锚点按世界坐标） ──
  /** 锚点：给了就用它（'<图>:<站位>'、老名字的别名、'town.*'），不给 = CLUB_ANCHORS + anchors() */
  anchor?(name: string): [number, number] | null;
  /** 锚点在哪张图（'club' = clubwalk 的大世界、'town' = 小镇、分图的 id） */
  anchorMap?(name: string): string | null;
  /** 总监现在在哪张图 / 哪个世界 */
  map?(): string;
  /** 换图 / 换世界的回调 */
  onMap?(fn: (id: string) => void): () => void;
  /** 读档 / 新开一局把日钟拨好以后（total = 天光的小时数）：分图让演员表的钟跟上（游戏存档是主钟） */
  clockSet?(total: number): void;
  /** 存档的那一刻（每 5 秒、离开页面）：演员表的共用盒子跟着一起存 */
  save?(): void;
  /** 镜头远近（分图：一屏短边多少米；null = 撤掉 reason 这份）。不给 = 不管（clubwalk 的镜头自己定） */
  camera?(meters: number | null, reason: string): void;
  /** 专门的一幕的后台（INTEG-4：世界那条像素管线 + 换画面的口子）；不给 = host.stage 直接 { ok: false } */
  stage?: StageBackend;
  /** 挂哪些玩法的纯状态（默认 FEATURES：九个；分图把 S6 穿线台换成球员门诊） */
  features?: readonly FeatureDef[];
  /**
   * 收盘时弹不弹那张满屏发票（默认弹）。门诊不弹（clinic.md 第 3 节：收盘不弹满屏数字，前台一句话 + 支票那一叠的厚度），
   * 分图按总监在哪张图给
   */
  settleCard?(): boolean;
}

export interface GameMount {
  readonly game: Game;
  readonly kit: HudKit;
  /** 每个模拟步。away = 总监在别的世界（clubgame 的小镇）：钟、玩法的 onStep、存档照走，来访、传闻不走（他们是分图上的人） */
  step(dt: number, away?: boolean): void;
  frame(dt: number): void;
  /** walk.ts：一个区域接上了（jobs 有了） */
  attached(id: string): void;
  /** 公共设施（分图挂上以后接"找你的人"、调试） */
  readonly host: GameHost;
  /** 马上存一次（换世界、离开页面） */
  save(): void;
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
  const game = createGame(seed, o.features ?? FEATURES, saved);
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
  o.clockSet?.(day.total);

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
  // 第二批小组件（INTEG-2）：圆环、特写、顶部窄条、当场的一句。第 0 波合 main 以后界面以 main 的 locked 为准：
  // 右下三键 [名册][地图][动作键]、日钟和钱常驻（没有背包、没有 ?gamehud=old）；这些叠在上面
  const kit2 = mountKit2({ play: o.play, canvas: o.canvas });
  document.body.classList.add('game-on');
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
    kit2,
    hud: o.hud,
    isPerson: (obj) => !!o.cast?.idOf(obj),
    allow: () => (hushers.size ? hushAllow : null),
  });
  const visits = createVisits({
    game,
    play: o.play,
    cast: o.cast,
    attention,
    tap,
    signs: true,
    noActionKey: true,
    held: (v) => hushers.size > 0 && !hushers.has(v.f),
  });
  const rumors = createRumors({ game, cast: o.cast, hud: o.hud, play: o.play, visits, kit2 });
  const say: GameHost['say'] = (who, text, mood, so) => {
    const obj = typeof who === 'string' ? (o.cast?.objOf(who) ?? null) : who;
    if (obj) kit2.say(obj, text, mood, so);
  };
  // 人物大卡只在圆环里选了"人物卡"才开（rawOpen）；玩法自己调 cast.open：新界面里换成出圆环，
  // 一班进行中（s1 active）一律不开——不管哪个玩法、哪种界面（公共层守，INTEG-2；前台第 3 轮安妮卡的卡自己弹出来的那种）
  let cardBlocked = 0;
  const rawOpen = o.cast ? o.cast.open.bind(o.cast) : (_id: string) => {};
  const ring = createRing({ kit2, cast: o.cast, say, openCard: rawOpen, hushed: () => hushers.size > 0 });
  if (o.cast) {
    const c = o.cast;
    c.open = (id) => {
      if (activeShift(game) || hushers.size) {
        cardBlocked++;
        return;
      }
      if (c.objOf(id)) ring.ring(id);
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
    // 三键不藏（locked 1），只是名册、地图按了没反应、压暗
    o.hud.lock(now);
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
    stageM?.close();
    o.cast?.close();
    document.body.classList.remove('pxh-map');
    return true;
  }

  // 第三批（INTEG-3）：拖东西到人身上（图标、默认能收的人、静场只放行发起者的）
  const hand = createHandoff({ play: o.play, cast: o.cast, hushed: () => [...hushers][0] ?? null });

  // 完成小块（host.done）→ main 的 hud.gain：钱下面一行"岗位图标 + 金币 +n + 小星"，总监头上冒一枚金币（locked 10）。接口不变
  let doneN = 0;
  const doneAt = new THREE.Vector3();
  function done(
    name: string,
    amount: number,
    d: { progress?: number; stars?: number; icon?: string; unit?: string } = {},
  ) {
    doneN++;
    const items: Gain[] = [];
    const unit = d.unit ?? 'coin';
    if (d.icon) items.push({ icon: d.icon, text: '' });
    if (amount) items.push({ icon: unit, text: amount > 0 ? `+${amount}` : `${amount}` });
    if (d.stars != null) {
      const n = Math.max(0, Math.min(3, Math.round(d.stars)));
      for (let k = 0; k < 3; k++) items.push({ icon: k < n ? 'star' : 'starOff', text: '' });
    }
    if (!items.length) items.push({ icon: 'check', text: '' });
    o.director.getWorldPosition(doneAt);
    doneAt.y += 2.2;
    o.hud.gain(items, null, amount > 0 && unit === 'coin' ? doneAt : null);
    o.hud.root.querySelector('.pxh-cpop')?.setAttribute('aria-label', `${name} ${amount || ''}`.trim());
  }

  // 第四批（INTEG-4）：专门的一幕（整屏 3D 小场景；世界那条管线的渲染器、同一块画布）
  let stageM: StageMount | null = null;
  const stageOf = () => {
    if (!o.stage) return null;
    stageM ??= mountStage(o.stage, { button: (kind, fn) => roundBtn(kind, fn) });
    return stageM;
  };

  const host: GameHost = {
    stage(spec) {
      const m = stageOf();
      if (!m || (hushers.size && !(spec.f && hushers.has(spec.f)))) return Promise.resolve({ ok: false });
      kit2.ringClose();
      return m.open(spec);
    },
    staged: () => !!stageM?.isOpen(),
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
    done: (name, amount, d) => done(name, amount, d),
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
      if (o.anchor) return o.anchor(name);
      return CLUB_ANCHORS[name] ?? o.anchors?.()[name] ?? null;
    },
    anchorMap(name) {
      if (o.anchorMap) return o.anchorMap(name);
      if (CLUB_ANCHORS[name]) return 'club';
      return o.anchors?.()[name] ? 'town' : null;
    },
    map: () => o.map?.() ?? 'club',
    camera(meters, reason) {
      o.camera?.(meters, reason);
    },
    onMap(fn) {
      return o.onMap ? o.onMap(fn) : () => {};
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
    if (c) {
      const d = c.rep - repAtDawn;
      if (Math.abs(d) >= 1) rumors.offer({ f: 'core', line: repLine(c.rep, d, c.day) });
    }
    repAtDawn = game.s.rep;
  });
  // 收盘：结算卡（准则 5：每天收盘结算一次，讲清楚为什么）。声望不写数（review-2 第 0 条）：换成一句世界里的话
  game.on('core/day-end', () => {
    const c = game.s.lastClose;
    if (!c || params.get('settle') === '0' || o.settleCard?.() === false) return;
    // 一张发票（同 main 的半屏纸卡）：逐项列钱；某一项第一次出现的那天，那一行微微亮一下（不加说明）；不写声望（挪去第二天的传闻）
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
  });
  // 总监自己的人物卡（名册看板第一格）：第一层进度本、第二层因果日志（准则 3）。背包里的这两本书搬到这里（port-vista 3.3）
  setSelfCard({
    name: TXT.me,
    progress: () => progressRows(game),
    log: () => game.s.log.map((l) => ({ day: l.day, minute: l.minute, icon: ICON_OF[l.f] ?? 'note', text: l.text })),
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

  for (const P of o.presenters) {
    try {
      P(host);
    } catch (e) {
      console.error('[game] presenter failed', e);
    }
  }
  // INTEG-3 的前台毛巾示范已经由 JOBS-B 做成正式的（jobs-service.ts：柜台上的毛巾 / 水杯、手里那一样拖到客人身上）；红土的在 clubclay/play.ts（?gesture=1）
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
    /** 第四批（INTEG-4）：专门的一幕（开着没、名牌、几个能点 / 能拖的、spin 角度、底下那句话）；where(名字) = 里面某个东西在屏幕上哪 */
    stage: () => stageM?.debug() ?? { open: false },
    stageWhere: (name: string) => stageM?.where(name) ?? null,
    /** 第二批（INTEG-2）：圆环、顶部窄条现在画的是谁、完成了几块（钱下面那一行） */
    integ2: () => ({
      ring: ring.debug(),
      strip: kit2.stripShown(),
      done: doneN,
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
  const saveNow = () => {
    if (params.get('gamesave') === '0') return;
    localStorage.setItem(SAVE_KEY, game.save());
    o.save?.();
  };
  // 离开页面（刷新、切走）也存一次：刷新以后钟、钱、好感对得上（不丢最后那几秒）
  addEventListener('pagehide', () => {
    syncClock();
    saveNow();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow();
  });
  const syncClock = () => {
    const total = day.total;
    const d = Math.floor(total / 24) + 1;
    const m = (total - (d - 1) * 24) * 60;
    game.setClock(d, m);
  };
  return {
    game,
    kit,
    host,
    save: () => {
      syncClock();
      saveNow();
    },
    step(dt, away = false) {
      syncClock();
      for (const fn of steps) fn(dt);
      if (!away) {
        visits.step(dt);
        rumors.step(dt);
      }
      saveT -= dt;
      if (saveT <= 0) {
        saveT = 5;
        saveNow();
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
  me: '你',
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
  clinic: 'string',
  core: 'note',
};

const POST_LABEL: Record<string, string> = {
  valet: '代客',
  desk: '前台',
  clay: '红土',
  pickle: '匹克球',
  plaza: '广场',
  stadium: '中心场',
  courts: '会员场',
  food: '餐车',
};

/**
 * 进度本（总监人物卡第一层）：每个岗位的熟练（主活干了多少，到第 3 档满）、拿到的钥匙、陪成过事的朋友。
 * 全是不带数的条；没碰过的写 ???（review-3 第二节第 8 条），不写还差什么
 */
function progressRows(g: Game): SelfRow[] {
  const s2 = g.st<S2State>('s2');
  const top = TIERS[TIERS.length - 1];
  const rows: SelfRow[] = POSTS.map((post) => {
    const ch = mainChore(post);
    const n = ch ? (s2?.count?.[ch] ?? 0) : 0;
    return { icon: `pl:${POST_SCENE[post]}`, label: POST_LABEL[post] ?? post, v: n > 0 ? Math.min(1, n / top) : null };
  });
  const keys = KEY_DEFS.filter((k) => hasKey(g, k.id)).length;
  rows.push({ icon: 'key', label: '钥匙', v: keys ? keys / KEY_DEFS.length : null });
  const s7 = g.st<S7State>('s7');
  const friends = Object.values(s7?.people ?? {}).filter((f) => f.done > 0).length;
  rows.push({ icon: 'heart', label: '朋友', v: friends ? Math.min(1, friends / 8) : null });
  return rows;
}
