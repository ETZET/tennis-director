// 新几幕的调试入口（STAGES）：clubvista.html?stagedemo=xray|surgery|build|lesson|tablet 直接开那一幕（占位的参数），
// 收了以后把结果记在 window.__stagedemo.last，过一会儿再开一次（截图、试手感、场景脚本用）。
// 只在 URL 带 stagedemo 时由 clubgame/main.ts 动态 import；游戏里接线归 INTEG（clubgame/clinic/index.ts，清单见 stages.md）。
// 占位的东西（病例还没定）：X 光片上肘里一颗球、骨头发紫；手术里卡着一颗球；图纸两间空房；改动作手肘错位；平板三张卡。
import type * as THREE from 'three';
import type { StageSpec } from '../../clubsite/stage/stage';
import type { AssetCtx } from '../../clubvista/ctx';
import type { GameHost } from '../../clubwalk/game/host';
import { buildStage } from './stage-build';
import { lessonStage } from './stage-lesson';
import { surgeryStage } from './stage-surgery';
import { tabletStage } from './stage-tablet';
import { xrayStage } from './stage-xray';
import type { StageDeps } from './stages';

type Kind = 'xray' | 'surgery' | 'build' | 'lesson' | 'tablet';
const KINDS: readonly Kind[] = ['xray', 'surgery', 'build', 'lesson', 'tablet'];

interface G {
  host?: GameHost;
  vista?: {
    kit: { ctxFor(v: number): unknown; makeAsset(id: string, v: number): { kind: string; obj: THREE.Object3D } };
  };
}

/** 占位的一位病人（演员表里有名有姓的会员） */
const WHO = 'harold';
const NAME = '哈罗德';

function spec(kind: Kind, d: StageDeps, log: (r: unknown) => void): StageSpec {
  if (kind === 'xray')
    return xrayStage(d, {
      who: WHO,
      name: NAME,
      kv: [72, 98],
      body: { boneAt: { elbow: '#c8a0ff' }, things: [{ at: 'elbow', dx: -2, dy: 4, shape: 'ball' }] },
      shot: (r) => log({ shot: { ok: r.ok, why: r.why, region: r.region, kv: r.kv } }),
    });
  if (kind === 'surgery')
    return surgeryStage(d, {
      who: WHO,
      name: NAME,
      things: [{ shape: 'ball' }, { shape: 'whistle' }, { shape: 'figure' }],
      done: (r) => log(r),
    });
  if (kind === 'build')
    return buildStage(d, {
      cash: 1800,
      lit: 'slot-a',
      cards: [
        { id: 'xray', label: '影像室', price: 1200, icon: 'xray' },
        { id: 'surgery', label: '手术室', price: 2600, icon: 'surgery' },
        { id: 'diet', label: '营养室', price: 900, icon: 'diet' },
      ],
      pay: (id) => {
        log({ pay: id });
        return true;
      },
    });
  if (kind === 'lesson')
    return lessonStage(d, {
      who: WHO,
      name: NAME,
      fault: { joint: 'wrist', off: [-0.1, -0.16] },
      done: (r) => log(r),
    });
  return tabletStage(d, {
    cards: [
      { id: 'talk', label: '他的原话', icon: 'cl-d-talk' },
      { id: 'look', label: '看到的样子', icon: 'cl-d-look' },
      { id: 'xray', label: 'X 光片', icon: 'cl-d-video' },
    ],
    enter: (ids) => {
      log({ entered: ids });
      return ids.length >= 3 ? '查得差不多了，该你拿主意了' : '带他去*录像室*看挥拍';
    },
  });
}

export function mountStageDemo(): void {
  const m = /[?&]stagedemo=([a-z]+)/.exec(location.search);
  const kind = (m?.[1] ?? 'xray') as Kind;
  if (!KINDS.includes(kind)) return;
  const W = window as unknown as { __game?: G; __stagedemo?: unknown };
  const box: { kind: Kind; last: unknown; log: unknown[]; open(k?: Kind): void; opened: number } = {
    kind,
    last: null,
    log: [],
    opened: 0,
    open: (k = kind) => void run(k),
  };
  W.__stagedemo = box;
  const ready = () => {
    const g = W.__game;
    return g?.host?.stage && g.vista?.kit ? g : null;
  };
  async function run(k: Kind) {
    const g = ready();
    if (!g?.host || !g.vista) return;
    const vista = g.vista;
    const d: StageDeps = {
      host: g.host,
      ctx: vista.kit.ctxFor(0) as AssetCtx,
      asset(id, v = 0) {
        try {
          const r = vista.kit.makeAsset(id, v);
          return r.kind === 'placeholder' ? null : r.obj;
        } catch {
          return null;
        }
      },
    };
    box.opened++;
    const r = await g.host.stage(spec(k, d, (x) => box.log.push(x)));
    box.last = r.data ?? { ok: r.ok };
    console.info('[stagedemo]', k, r.ok, r.data);
    // 收了一会儿再开（反复试）；?stagedemo=…&again=0 不再开
    if (!/[?&]again=0/.test(location.search)) setTimeout(() => void run(k), 1500);
  }
  const wait = () => {
    if (ready()) setTimeout(() => void run(kind), 1200);
    else setTimeout(wait, 300);
  };
  wait();
}
