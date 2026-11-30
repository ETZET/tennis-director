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

/**
 * 全身像里"点他身上那一处推近看"（ZOOM-CLUES）：手、肘、膝、脚、口袋、拍面（拿着拍子的）、背（转过去才有）。
 * 只动镜头，不记任何东西；门诊、前台的"看"都接这个
 */
export function portraitZoom(s: StageScene, p: Portrait): ZoomCtl {
  const q = new THREE.Quaternion();
  return mountZoom(
    s,
    p.spots.map((sp) => ({
      id: sp.id,
      at: () => p.root.localToWorld(sp.at()),
      meters: sp.meters * p.root.scale.x,
      pitch: sp.pitch,
      facing: sp.facing
        ? () => (sp.facing as () => THREE.Vector3)().applyQuaternion(p.root.getWorldQuaternion(q))
        : undefined,
    })),
  );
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
      /** false = 不画放大镜点（盲测截图） */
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
          if (o.hints === false) z.hints(false);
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
  };
}
