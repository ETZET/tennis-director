// 游戏层（大脚怪 S 档玩法）接进大世界：建 Game、按日钟推时间、存档、收盘结算卡、日志按钮、调试钩子，再按顺序挂每个玩法的演出模块。
// walk.ts 在像素界面开着时调 mountGame（?game=0 关）。说明：docs/lab/2026-11-26-stier/README.md。
import type * as THREE from 'three';
import type { Daylight } from '../../clubsite/daylight';
import { createGame, FEATURES, type Game, type GameState } from '../../clubsite/game';
import type { ChoreKind } from '../../clubsite/game/types';
import { type HudKit, mountKit, type PixelHud } from '../../clubsite/hud';
import type { Hud, Play } from '../../clubsite/play';
import type { AssetCtx } from '../../clubsite/render/ctx';
import type { CastMount } from '../cast';
import { portraitOf } from '../cast/pxcard';
import { CLUB_ANCHORS } from './anchors';
import type { GameHost, Presenter, RegionView } from './host';
import { createAttention } from './integ-attention';
import { repLine } from './integ-logic';
import { createTapRouter } from './integ-tap';
import { createRumors, createVisits } from './integ-visits';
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
  const steps = new Set<(dt: number) => void>();
  const frames = new Set<(dt: number) => void>();
  const regionFns = new Set<(id: string, v: RegionView) => void>();
  const choreHooked = new Set<string>();

  // 公共设施（INTEG）：点击路由只包一次 play.tapScreen（演员表的点人已经包在里面，排最后）；注意力预算；来访队列；今天的传闻
  const tap = createTapRouter(o.play);
  const attention = createAttention({ play: o.play, kit, canvas: o.canvas, director: o.director });
  const visits = createVisits({ game, play: o.play, cast: o.cast, attention, tap });
  const rumors = createRumors({ game, cast: o.cast, hud: o.hud, play: o.play, visits });

  const host: GameHost = {
    tap,
    attention,
    visits,
    rumors,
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
    repAtDawn = game.s.rep;
  });
  // 收盘：结算卡（准则 5：每天收盘结算一次，讲清楚为什么）。声望不写数（review-2 第 0 条）：换成一句世界里的话
  game.on('core/day-end', () => {
    const c = game.s.lastClose;
    if (!c || params.get('settle') === '0') return;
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
    },
    attached(id) {
      const v = o.region(id);
      if (!v) return;
      hookChore(id);
      for (const fn of regionFns) fn(id, v);
    },
  };
}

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
