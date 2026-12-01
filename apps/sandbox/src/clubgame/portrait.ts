// 玩法和近景人像（clubsite/portrait）之间的一层：按演员表 id 建人像、把门诊 / 前台的线索换成人像的 Clue，
// 加一个调试钩子 window.__portrait.open({...})（截图、盲测、调构图用：直接开一幕，只有这个人）。
import * as THREE from 'three';
import { CAST } from '../clubsite/cast';
import type { CastLook } from '../clubsite/cast/types';
import type { LookTell, RacketFacts, UrgentKind } from '../clubsite/game/clinic-cases';
import type { Guest } from '../clubsite/game/front';
import { GAGS } from '../clubsite/game/front';
import { type Clue, type Expr, makePortrait, PLAIN, type Portrait, type RacketLook } from '../clubsite/portrait';
import type { AssetCtx } from '../clubsite/render/ctx';
import type { StageScene, StageSpec } from '../clubsite/stage/stage';
import { mountZoom, type ZoomCtl } from '../clubsite/stage/zoom';
import type { GameHost } from '../clubwalk/game/host';

/** 演员表里这个人的长相（找不到 = 一个普通的人） */
export const lookOf = (who: string | null | undefined): CastLook => (who ? (CAST.get(who)?.look ?? PLAIN) : PLAIN);

/** 建一个人像（名字 stage-person：脚本、拖东西按名字找） */
export function portraitOf(
  ctx: AssetCtx,
  who: string | null,
  o: { clues?: readonly Clue[]; racket?: RacketLook | null; expr?: Expr; big?: boolean } = {},
): Portrait {
  const p = makePortrait(ctx, lookOf(who), o);
  p.root.name = 'stage-person';
  return p;
}

/** 门诊：看得出的样子 → 线索（复诊 = 一瘸一拐；急的：中暑 = 脸通红、抽筋 = 抓着小腿 + 大汗） */
export function clinicClues(look: LookTell | null, hurt: boolean, urgent?: UrgentKind): Clue[] {
  const c: Clue[] = [];
  if (urgent === 'heat') c.push('red');
  else if (urgent === 'cramp') c.push('cramp', 'sweat');
  else if (look === 'rub') c.push('rub');
  else if (look === 'knuckle') c.push('knuckle');
  else if (look === 'fray' || look === 'snapped') c.push('show');
  else if (look === 'nodamp') c.push('shake');
  else if (look === 'sweat') c.push('sweat');
  else if (look === 'red') c.push('red');
  if (hurt && !urgent) c.push('limp');
  return c;
}
/** 门诊的拍子：RacketFacts → 人像的拍子 */
export const racketOf = (f: RacketFacts): RacketLook => ({ ...f });

/** 前台：客人要什么 → 线索（还有收货单上那一行的梗：球鞋左右穿反了） */
export function frontClues(x: Pick<Guest, 'need' | 'kid' | 'big' | 'gag'>): Clue[] {
  const c: Clue[] = [];
  if (x.need === 'sign') c.push('bag');
  else if (x.need === 'towel') c.push('wet');
  else if (x.need === 'water') c.push('bottle');
  else if (x.need === 'bag') c.push('case');
  else if (x.need === 'book') c.push(x.kid ? 'kid' : 'pal');
  else if (x.need === 'lost') c.push('search');
  if (GAGS[x.gag] === '球鞋左右穿反了') c.push('shoes');
  return c;
}
/** 订场的人手里拎着拍子 */
export const frontRacket = (x: Pick<Guest, 'need'>): RacketLook | null =>
  x.need === 'book' ? { str: 'poly', wear: 'new', grip: 'ok', damp: true, frame: 'ok', color: 'teal' } : null;

/**
 * 全身像的镜头：竖屏宽 1.3 米（人占屏高的三分之二，脸和手上的线索够大），脚落在底下对话框上沿；
 * 身边还有箱子 / 孩子 / 球友的放宽到 1.5 米。俯角很小（几乎平视）
 */
export function portraitView(clues: readonly Clue[] = []): StageSpec['view'] {
  const wide = clues.some((c) => c === 'case' || c === 'kid' || c === 'pal');
  const meters = wide ? 1.5 : 1.3;
  return { target: [wide ? 0.06 : 0, meters * 0.6, 0], meters, pitch: 0.1 };
}

/** 推近：没点中他的身子、但点在离某一处这么近（CSS 像素）以内，也落到那一处（手指比手粗） */
const ZOOM_NEAR = 56;

/** 现在开着的全身像（脚本 / 调试：__portrait.spots() 读每一处在屏幕上哪） */
let liveZoom: { s: StageScene; spots(): { id: string; x: number; y: number }[] } | null = null;

/**
 * 全身像里"点他身上哪儿就推到哪儿"（ZOOM-CLUES；2026-12-01 clinic.md 第 8 节第 5 条去掉放大镜点）：
 * 手、肘、膝、脚、口袋、拍面（拿着拍子的）、背（转过去才有）。身上不画任何点、不提示该看哪（第 0 条：别把答案写出来）——
 * 点在他身上 = 推到离手指最近的那一处；点在他身边 ZOOM_NEAR 像素内 = 一样；点空白 = 什么都不做。推近以后点哪儿都 / ✕ = 拉回全身。
 * 只动镜头，不记任何东西（onZoom = 推近了哪一处，门诊拿来记一样查法）；门诊、前台的"看"都接这个
 */
export function portraitZoom(s: StageScene, p: Portrait, onZoom?: (id: string) => void): ZoomCtl {
  const q = new THREE.Quaternion();
  const spots = p.spots.map((sp) => ({
    id: sp.id,
    at: () => p.root.localToWorld(sp.at()),
    meters: sp.meters * p.root.scale.x,
    pitch: sp.pitch,
    facing: sp.facing
      ? () => (sp.facing as () => THREE.Vector3)().applyQuaternion(p.root.getWorldQuaternion(q))
      : undefined,
  }));
  const z = mountZoom(s, spots);
  // 放大镜点不画（mountZoom 照样建着，藏起来；调试 __portrait.open({ hints: true }) 能打开看）
  z.hints(false);
  const cam = new THREE.Vector3();
  /** 现在看得见的几处在屏幕上哪（背上那一处只在转过去以后才算） */
  const onScreen = () => {
    const yaw = s.view.yaw ?? 0;
    cam.set(Math.sin(yaw), 0, Math.cos(yaw));
    const out: { id: string; x: number; y: number }[] = [];
    for (const sp of spots) {
      if (sp.facing && sp.facing().dot(cam) <= 0.25) continue;
      const v = s.project(sp.at());
      out.push({ id: sp.id, x: v.x, y: v.y });
    }
    return out;
  };
  // mountZoom 的"点空白"只认放大镜点；换成：点在他身上（或身边）= 最近的那一处
  s.onBlank = (x, y) => {
    if (z.zoomed()) {
      z.zoom(null);
      return;
    }
    const onBody = !!s.pick(x, y, [p.root]);
    let best: string | null = null;
    let bd = onBody ? Number.POSITIVE_INFINITY : ZOOM_NEAR;
    for (const v of onScreen()) {
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < bd) {
        bd = d;
        best = v.id;
      }
    }
    if (best) {
      z.zoom(best);
      // 门诊：推近任何一处 = 查了一样"推近"（CL.probe(g, 'zoom')，INTEG 接）
      onZoom?.(best);
    }
  };
  liveZoom = { s, spots: onScreen };
  return z;
}

/** 调试：window.__portrait.open({ who, clues, racket, expr, yaw, meters, y }) 开一幕只有这个人（不写名牌、不写字） */
export function mountPortraitPreview(host: GameHost, ctx: AssetCtx, backdrop: () => THREE.Object3D | null) {
  (window as unknown as Record<string, unknown>).__portrait = {
    open(o: {
      who?: string;
      clues?: Clue[];
      racket?: RacketLook | null;
      expr?: Expr;
      yaw?: number;
      meters?: number;
      y?: number;
      big?: boolean;
      bg?: number;
      title?: string;
      line?: string;
      /** 开了直接推到这一处（截图） */
      zoom?: string;
      /** true = 画出放大镜点（只给调试看：游戏里不画，第 8 节第 5 条） */
      hints?: boolean;
    }): void {
      const spec: StageSpec = {
        f: 'clinic',
        title: o.title,
        arrows: true,
        spinDrag: true,
        bg: o.bg ?? 0x2c2848,
        view: o.meters
          ? { target: [0, o.y ?? o.meters * 0.6, 0], meters: o.meters, pitch: 0.1 }
          : portraitView(o.clues),
        build(s) {
          const bd = backdrop();
          if (bd) s.root.add(bd);
          const p = portraitOf(ctx, o.who ?? null, { clues: o.clues, racket: o.racket, expr: o.expr, big: o.big });
          s.spin.add(p.root);
          if (o.yaw) s.turn(o.yaw);
          if (o.line) s.line(o.title ?? null, o.line);
          const z = portraitZoom(s, p);
          if (o.hints === true) z.hints(true);
          if (o.zoom) {
            const id = o.zoom;
            // 等转到位、人站定再推（截图用：不走动画）
            setTimeout(() => z.zoom(id, true), o.yaw ? 450 : 60);
          }
          return () => p.root.removeFromParent();
        },
      };
      void host.stage(spec);
    },
    close() {
      document.querySelector<HTMLElement>('.stg-btns button')?.click();
    },
    /** 开着的全身像里每一处（手、肘……）在屏幕上哪（脚本点他身上用；没开着 = []） */
    spots(): { id: string; x: number; y: number }[] {
      return liveZoom?.s.root.parent ? liveZoom.spots() : [];
    },
  };
}
