// 新几幕的调试入口（STAGES / STAGES-2）：clubvista.html?stagedemo=xray|surgery|build|lesson|tablet|bank|paper|board|shelf|tray
// 直接开那一幕（占位的参数；shelf = stages.ts 的货架，&shelf=A|B|C；tray = 递东西托盘的样板），
// 收了以后把结果记在 window.__stagedemo.last，过一会儿再开一次（截图、试手感、场景脚本用）。
// 只在 URL 带 stagedemo 时由 clubgame/main.ts 动态 import；游戏里接线归 INTEG（clubgame/clinic/index.ts，清单见 stages.md）。
// 占位的东西（病例还没定）：X 光片上肘里一颗球、骨头发紫；手术里卡着一颗球；图纸两间空房；改动作手肘错位；平板三张卡；
// 存支票四张；复诊纸（上回给了陀螺、现在转得飘起来、退 30）；小黑板四条、最后一条新的。
import * as THREE from 'three';
import type { StageSpec } from '../../clubsite/stage/stage';
import type { AssetCtx } from '../../clubvista/ctx';
import type { GameHost } from '../../clubwalk/game/host';
import { portraitOf, portraitView } from '../portrait';
import { clinicRoom } from '../sets';
import { mountHand, mountTray } from './hands';
import { itemMesh } from './props';
import { bankStage } from './stage-bank';
import { boardStage, COACH_START } from './stage-board';
import { buildStage } from './stage-build';
import { lessonStage } from './stage-lesson';
import { paperStage } from './stage-paper';
import { surgeryStage } from './stage-surgery';
import { tabletStage } from './stage-tablet';
import { xrayStage } from './stage-xray';
import { type StageDeps, shelfStage } from './stages';

type Kind = 'xray' | 'surgery' | 'build' | 'lesson' | 'tablet' | 'bank' | 'paper' | 'board' | 'shelf' | 'tray';
const KINDS: readonly Kind[] = [
  'xray',
  'surgery',
  'build',
  'lesson',
  'tablet',
  'bank',
  'paper',
  'board',
  'shelf',
  'tray',
];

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
      cash: 1000,
      lit: 'slot-a',
      cards: [
        { id: 'xray', label: '影像室', price: 1200, icon: 'xray' },
        { id: 'kitchen', label: '小厨房', price: 800, icon: 'kitchen' },
        { id: 'quiet', label: '安静室', price: 600, icon: 'quiet' },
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
  if (kind === 'bank')
    return bankStage(d, {
      balance: 1240,
      checks: [
        { id: 'c1', who: '哈罗德', amount: 180 },
        { id: 'c2', who: '琼', amount: 120 },
        { id: 'c3', who: '马可', amount: 260 },
        { id: 'c4', who: '莉娜', amount: 150 },
      ],
      deposit: (r) => log({ deposit: r }),
      done: (r) => log({ done: r }),
    });
  if (kind === 'paper')
    return paperStage(d, {
      who: 'joan',
      name: '琼',
      last: [{ id: 'top', label: '陀螺', icon: 'cl-item-top' }],
      now: { text: '我转得飘起来了', face: 'dizzy' },
      refund: 30,
      done: () => log({ paper: 'closed' }),
    });
  // &board=coach：开局老教练写好的几条粉笔小画（ART-3）+ 一条新学到的（带字）
  if (kind === 'board' && /[?&]board=coach/.test(location.search))
    return boardStage(d, {
      // &many=1：学到的一多（6 条），老教练那三条照样钉在最上面
      rows: [
        ...COACH_START,
        ...(/[?&]many=1/.test(location.search)
          ? ['手胶发黑 → 换手胶', '耳朵嗡嗡 → 耳塞', '冒烟 → 冰柜', '画圈 → 拍片子', '瘫着 → 闻闻新球'].map(
              (text, i) => ({ id: `m${i}`, text }),
            )
          : []),
        { id: 'r4', text: '转得飘 → 别给陀螺', icon: 'cl-item-top' },
      ],
      fresh: /[?&]fresh=yard/.test(location.search) ? 'coach-yard' : 'r4',
      done: () => log({ board: 'closed' }),
    });
  if (kind === 'board')
    return boardStage(d, {
      rows: [
        { id: 'r1', text: '手胶发黑 → 换手胶', icon: 'cl-item-grip' },
        { id: 'r2', text: '耳朵嗡嗡 → 耳塞', icon: 'cl-item-plugs' },
        { id: 'r3', text: '冒烟的拍子 → 冰柜', icon: 'cl-item-icecover' },
        { id: 'r4', text: '转得飘 → 别给陀螺', icon: 'cl-item-top' },
      ],
      fresh: 'r4',
      done: () => log({ board: 'closed' }),
    });
  if (kind === 'shelf') {
    const m = /[?&]shelf=([ABC])/.exec(location.search);
    return shelfStage(d, { letter: (m?.[1] ?? 'A') as 'A' | 'B' | 'C', take: (it) => log({ take: it }) });
  }
  if (kind === 'tray') return trayDemo(d, log);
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

/**
 * 托盘的样板（hands.ts 的 mountTray；PLAY 在 stages.ts 的递东西里照这个接）：他的全身像 + 底下托盘里三样东西，
 * 拖一样到他身上任何地方 = 给（东西戴到身上 / 拿在手里），他说一句，一会儿收。
 */
function trayDemo(d: StageDeps, log: (r: unknown) => void): StageSpec {
  return {
    f: 'clinic',
    title: NAME,
    view: portraitView([]),
    bg: 0x2c2848,
    build(s) {
      s.root.add(clinicRoom(d, 'hall'));
      const p = portraitOf(d.ctx, WHO, { racket: { str: 'poly', wear: 'new', grip: 'ok', damp: true, frame: 'ok' } });
      s.spin.add(p.root);
      const rig = mountHand(s, d.ctx);
      const tray = mountTray(s, rig, d.ctx, {
        // &tray=1：只有一样（拿走以后看空托盘，ART-3）
        items: (/[?&]tray=1/.test(location.search) ? ['icecover'] : ['grip', 'top', 'plugs']).map((id) => ({
          id,
          obj: itemMesh(d.ctx, id),
        })),
        onto: p.root,
        give(id, obj) {
          log({ give: id });
          if (!p.wear(id)) p.wear('hand', obj);
          p.expr('happy');
          s.line(NAME, '……');
          setTimeout(() => s.close(true, id), 1400);
          return true;
        },
        miss: (id) => log({ miss: id }),
      });
      (window as unknown as Record<string, unknown>).__tray = {
        slot: (id: string) => tray.where(id),
        target: () => tray.target(),
        ids: () => tray.ids(),
        body: () => {
          const b = new THREE.Box3().setFromObject(p.root);
          return s.project(b.getCenter(new THREE.Vector3()));
        },
      };
      return () => p.root.removeFromParent();
    },
  };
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
