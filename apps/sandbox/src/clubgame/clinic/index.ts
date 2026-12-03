// 球员门诊的演出（游戏流程 demo 第 2 波 INTEG，docs/lab/2026-12-01-clinic-demo/integ.md）：门诊楼 1F（clinic）、二楼（clinic2f）、
// 后院球场（yard）三张图里，照《大脚怪》医生的一天一位一位地看病人。状态全在纯层 clubsite/game/clinic*.ts，这里只演、只读、只调它的命令。
//
// 一天：叫号牌跳号 → 病人按 dayPlan 一位位从正门进来，坐候诊椅（按座位号坐）→ 轮到了走进诊室站在体重秤上，头上 "!" →
//   点他 = 一圈五个：对话 / 看 / 测 / 给 / 让他走
//   对话：他一句原话（回来的人先提上回；给错了回来复诊的先递一张复诊纸）
//   看：他的正面全身像（looks.ts 的 portraitFor；点他身上哪儿推近哪儿 = 查了"推近"）
//   测：后院（看他打球，镜头拉远）/ 体能室跑步机 / 穿线间查拍子 / 影像室 X 光（建了才有）→ 他走过去、你走到机器跟前 → 那一幕
//   平板（诊室桌上，老教练的"虚拟医生"）：把查到的一叠拖到屏上 → 它只说下一步
//   给：手里拿着东西 = 递东西那一幕；空手 = 理疗床（冰敷 / 拍背）/ 后院上课（改动作）/ 说一句 / 手术（二楼）/ 安静室
//       东西从器材库拿（A / B / C 货架、冰柜、墙上的打气筒），小厨房建了就在那儿现做
//   完成：画面中间弹一下"看完了 + 支票"（第 0 条：给对给错都一样，给错了他几天后拿复诊纸回来）
// 收盘：前台存支票；从正门出去 = 回家睡觉（黑幕 + 第 N 天）→ 第二天早上在 start 醒来。
// 扩建：点空房间的"待建"牌 / 楼梯口的牌子 → 图纸那一幕 → 付钱 → 第二天早上开张（clubvista/rooms.ts 换摆件）。
// 手术：二楼手术室，外科医生当面问 ✓ ✗；没片子她问"片子呢？"；做完他在恢复床上躺一晚，第二天早上出院。
// 急的：被发球砸扁的纸片人躺在理疗床上，头上一条在掉的条：器材库墙上的打气筒 → 递给他 → 理疗床拍平。
import * as THREE from 'three';
import * as CL from '../../clubsite/game/clinic';
import { registerRingGlyphs } from '../../clubsite/hud/ring-glyphs';
import type { Anchor, Interactable } from '../../clubsite/play';
import type { BuiltMap } from '../../clubvista/build';
import type { AssetCtx } from '../../clubvista/ctx';
import { CLINIC_SLOTS } from '../../clubvista/map-clinic';
import { CLINIC2F_SLOT } from '../../clubvista/map-clinic2f';
import { setFloor2, setRoom } from '../../clubvista/rooms';
import type { VistaApi } from '../../clubvista/world';
import type { GameHost, Presenter, RingItem } from '../../clubwalk/game/host';
import { mountPortraitPreview } from '../portrait';
import { clinicRoom } from '../sets';
import { SK_OUT } from './board-sketch';
import { DATA_ICON, GIVE_ICON, ITEM_ICON, registerClinicPlayIcons } from './icons';
import { lessonFor, portraitFor, surgeryFor, URGENT_LOOK, xrayFor } from './looks';
import { itemMesh } from './props';
import { bankStage } from './stage-bank';
import { boardStage, COACH_START } from './stage-board';
import { type BuildCard, buildStage, type Plan } from './stage-build';
import type { Joint, LessonResult } from './stage-lesson';
import { lessonStage } from './stage-lesson';
import { paperStage } from './stage-paper';
import { type SurgeryResult, surgeryStage } from './stage-surgery';
import { tabletStage } from './stage-tablet';
import { type XrayShot, xrayStage } from './stage-xray';
import {
  checkStage,
  fitStage,
  type LookSwap,
  portraitStage,
  type React,
  type ReactOut,
  type StageDeps,
  shelfStage,
  videoStage,
} from './stages';
import {
  CHEER_TITLE,
  COACH_TEXT,
  dayTitle,
  FIT_FACT,
  GIVE_NAME,
  ITEM_NAME,
  KITCHEN_ITEM,
  KITCHEN_NAME,
  oldFit,
  oldSwing,
  PROBE_NAME,
  RING,
  ROOM_NAME,
  reactLine,
  SAY_LINE,
  SURGEON,
  TABLET_SETTLED,
  TABLET_VAGUE,
  TEST_NAME,
  TXT,
  tabletNext,
  talkLine,
  videoFact,
  WORSE_LINE,
} from './text';

type V2 = [number, number];
/** 小黑板上放得下多高（stage-board 的画布 215 格高、上面空 6、下面留 2）、最多几行 */
const BOARD_ROOM = 215 - 6 - 2;
const BOARD_MAX = 6;
/** 没收钱的"看完了"卡上那张小图：他转身走的背影（icons.ts） */
const AWAY_ART = 'cl-away';
type MapId = 'clinic' | 'clinic2f' | 'yard';
const MAP_IDS: readonly MapId[] = ['clinic', 'clinic2f', 'yard'];
type Mode = 'walk' | 'sit' | 'stand' | 'lie';
interface Rest {
  yaw: number;
  /** 坐（座高） */
  seat?: number;
  /** 躺（床面高） */
  lie?: number;
  /** 站在高一点的地方（跑步机的跑带） */
  y?: number;
}
interface Pt {
  key: string;
  who: string;
  obj: THREE.Object3D;
  /** 在哪张图（三张图叠在同一块坐标上，只画当前那张：人挂在那张图的根上） */
  map: MapId;
  /** 路（本图坐标） */
  path: V2[];
  speed: number;
  after?: () => void;
  mode: Mode;
  rest?: Rest;
  ph: number;
  limp: boolean;
}

/** 从一张图走到另一张：从哪道门出去、在那张图哪道门进来（后院 ↔ 二楼经过 1F） */
const LINK: Record<string, { out: string; in: string }> = {
  'clinic>yard': { out: 'door-back', in: 'door-back' },
  'yard>clinic': { out: 'door-back', in: 'door-back' },
  'clinic>clinic2f': { out: 'stairs', in: 'stairs-top' },
  'clinic2f>clinic': { out: 'stairs-top', in: 'stairs' },
};

/** 圆环里门诊自己的单色图标（clinic.md 第 8 节第 4 条：一样大的白盘 + 墨色剪影；'#' 墨） */
const GLYPHS: Record<string, readonly string[]> = {
  /** X 光：一张深色片子，挖出白的头骨、脊柱、肋骨 */
  'cl-r-xray': [
    '################',
    '################',
    '#####......#####',
    '####........####',
    '#####......#####',
    '#######..#######',
    '###..........###',
    '#######..#######',
    '###..........###',
    '#######..#######',
    '###..........###',
    '#######..#######',
    '################',
    '################',
  ],
  /** 手术：一把手术刀（刀片 + 柄） */
  'cl-r-surgery': [
    '.............###',
    '............####',
    '...........####.',
    '..........####..',
    '.........####...',
    '........###.....',
    '.......##.......',
    '......####......',
    '.....####.......',
    '....####........',
    '...####.........',
    '..####..........',
    '.####...........',
    '.###............',
  ],
  /** 上课（后院改动作）：一支拍子 */
  'cl-r-lesson': [
    '.....######.....',
    '...##########...',
    '..####....####..',
    '.###........###.',
    '.###........###.',
    '.###........###.',
    '..####....####..',
    '...##########...',
    '.....######.....',
    '.......##.......',
    '.......##.......',
    '......####......',
    '......####......',
    '......####......',
  ],
  /** 小厨房：一口锅冒着热气 */
  'cl-r-kitchen': [
    '..#...#...#.....',
    '...#...#...#....',
    '..#...#...#.....',
    '...#...#...#....',
    '................',
    '..############..',
    '################',
    '..############..',
    '..############..',
    '..############..',
    '..############..',
    '...##########...',
  ],
};

/** 扩建图纸：门诊楼 1F 的平面（照 clubvista/map-clinic.ts 第 3 轮：北排 空 a · 穿线间 · 理疗室 · 空 b；中排 体能室 · 诊室 · 器材库 · 楼梯；南边大堂） */
const PLAN_CLINIC: Plan = {
  cols: 4,
  rows: 3.6,
  rooms: [
    { id: 'slot-a', x: 0, y: 0, w: 1, h: 1, kind: 'slot' },
    { id: 'string', x: 1, y: 0, w: 1, h: 1, mark: 'string' },
    { id: 'physio', x: 2, y: 0, w: 1, h: 1, mark: 'physio' },
    { id: 'slot-b', x: 3, y: 0, w: 1, h: 1, kind: 'slot' },
    { id: 'hall', x: 0, y: 1, w: 4, h: 0.5, kind: 'hall' },
    { id: 'fit', x: 0, y: 1.5, w: 1, h: 1, mark: 'fit' },
    { id: 'exam', x: 1, y: 1.5, w: 1, h: 1, mark: 'exam' },
    { id: 'store', x: 2, y: 1.5, w: 1, h: 1, mark: 'store' },
    { id: 'stairs', x: 3, y: 1.5, w: 1, h: 1, kind: 'hall' },
    { id: 'lobby', x: 0, y: 2.5, w: 4, h: 1.1, kind: 'hall', mark: 'desk' },
  ],
};
/** 二楼：手术室、恢复室、一间空的（槽 c）、家属厅 */
const PLAN_2F: Plan = {
  cols: 4,
  rows: 2.6,
  rooms: [
    { id: 'surgery', x: 0, y: 0, w: 1.4, h: 1, mark: 'physio' },
    { id: 'recover', x: 1.4, y: 0, w: 1.2, h: 1, mark: 'exam' },
    { id: 'slot-c', x: 2.6, y: 0, w: 1.4, h: 1, kind: 'slot' },
    { id: 'hall', x: 0, y: 1, w: 4, h: 1.6, kind: 'hall' },
  ],
};
/** 加盖二楼：楼顶一整块 */
const PLAN_ROOF: Plan = {
  cols: 4,
  rows: 2.6,
  rooms: [{ id: 'roof', x: 0.2, y: 0.2, w: 3.6, h: 2.2, kind: 'slot' }],
};

export interface ClinicHooks {
  /** 正门出去（clubgame/host-vista.ts 的 hooks.outer，{ to: 'home' }）：回家睡觉 */
  onHome(fn: (entry: string) => void): void;
}

export function presentClinic(vista: VistaApi, hooks?: ClinicHooks): Presenter {
  return (host) => mountClinic(host, vista, hooks);
}

function mountClinic(host: GameHost, vista: VistaApi, hooks?: ClinicHooks) {
  const B = {} as Record<MapId, BuiltMap>;
  for (const id of MAP_IDS) {
    const b = vista.built.find((m) => m.def.id === id);
    if (!b) return;
    B[id] = b;
  }
  registerClinicPlayIcons();
  registerRingGlyphs(GLYPHS);
  const g = host.game;
  const play = host.play;
  const ctx = vista.kit.ctxFor(0) as AssetCtx;
  const deps: StageDeps = {
    host,
    ctx,
    asset(id, v = 0) {
      try {
        const r = vista.kit.makeAsset(id, v);
        return r.kind === 'placeholder' ? null : r.obj;
      } catch {
        return null;
      }
    },
  };
  mountPortraitPreview(host, ctx, () => clinicRoom(deps, 'hall'));
  const st = () => g.st<CL.ClinicState>('clinic');
  const here = (): string => host.map();
  const isMap = (id: string): id is MapId => (MAP_IDS as readonly string[]).includes(id);
  const nameZh = (id: string) => host.cast?.nameOf(id) ?? id;
  const sayLong = (at: Anchor, text: string, mood?: string) => host.kit2.say(at, text, mood, { sec: 3.6, max: 16 });
  const later = (fn: () => void, ms = 0) => setTimeout(fn, ms);

  // ── 地方：锚点每次现查（rooms.ts 建了影像室会把 xray-* 挪到那间屋、建好的房多一个 slot-<槽>-use） ──
  const spot = (map: MapId, id: string): V2 | null => {
    const s = B[map].def.spots?.find((q) => q.id === id);
    return s ? [s.at[0], s.at[1]] : null;
  };
  const spotYaw = (map: MapId, id: string) => B[map].def.spots?.find((q) => q.id === id)?.yaw ?? 0;
  const sp = (map: MapId, id: string, dflt: V2): V2 => spot(map, id) ?? dflt;
  const W = (map: MapId, p: V2, y = 0) => new THREE.Vector3(p[0] + B[map].ox, B[map].groundAt(p[0], p[1]) + y, p[1]);
  const C = {
    door: () => sp('clinic', 'door-front', [19.6, 25.6]),
    exam: () => sp('clinic', 'exam-stand', [3, 13.8]),
    tablet: () => sp('clinic', 'exam-tablet', [5.5, 14.85]),
    desk: () => sp('clinic', 'desk', [12.9, 21.5]),
    board: () => sp('clinic', 'blackboard', [17.7, 13.9]),
    dale: (): V2 => {
      const b = sp('clinic', 'blackboard', [17.7, 13.9]);
      return [b[0] + 1.1, b[1] + 0.4];
    },
    tread: () => sp('clinic', 'treadmill', [11.6, 14.9]),
    treadStand: () => sp('clinic', 'treadmill-stand', [12.85, 15.2]),
    bed1: () => sp('clinic', 'physio-bed-1', [17.9, 15.45]),
    bed2: () => sp('clinic', 'physio-bed-2', [21, 15.45]),
    stringer: () => sp('clinic', 'stringer', [12.5, 6.3]),
    storeWin: () => sp('clinic', 'store-window', [4.3, 10.75]),
    manual: () => sp('clinic', 'store-manual', [6.25, 11.2]),
    shelf: (L: 'A' | 'B' | 'C') => sp('clinic', `store-shelf-${L.toLowerCase()}`, [3.25, 4.3]),
    fridge: () => sp('clinic', 'store-fridge', [7.55, 6.2]),
    /** 打气筒前站的地方（MAP-3 的锚点 store-pump；摆件 clinic2-pump 在它东边 0.9 米的墙上） */
    pump: () => sp('clinic', 'store-pump', [24.6, 15.4]),
    stairs: () => sp('clinic', 'stairs', [28.8, 19.3]),
    wait: (i: number) => sp('clinic', `wait-${i + 1}`, [2.92 + i * 0.63, 20.2]),
    /** 诊室门口（大堂这一侧）：开局 / 醒来站这儿，病人进门时门里亮一下。MAP-3 把 start 放在诊室南门口了 */
    examDoor: () => spot('clinic', 'exam-door') ?? sp('clinic', 'start', [8.0, 20.6]),
  };

  // ── 场景里的东西（摆好的资产，按 id 找；钩子：叫号牌 setNumber、平板 setAlert、摄像机 setRec、小黑板 setNew）──
  const placed = (map: MapId, a: string) => B[map].placed.find((p) => p.prop.a === a)?.obj ?? null;
  const callBoard = placed('clinic', 'clinic-call-board');
  const tabletObj = placed('clinic', 'clinic-tablet');
  const camObj = placed('yard', 'clinic-cam-tripod');
  const boardObj = placed('clinic', 'clinic-coach-board');
  const hook = (o: THREE.Object3D | null, k: string, ...a: unknown[]) =>
    (o?.userData[k] as ((...x: unknown[]) => void) | undefined)?.(...a);

  // ── 人 ──
  const pts = new Map<string, Pt>();
  const make = (who: string) => {
    const o = host.makePerson(who, 'adult');
    o.name = `clinic:${who}`;
    o.userData.setProp?.('racket');
    o.userData.pose?.('idle', 0);
    return o;
  };
  /** 挡路：只挡同一张图上的总监（三张图叠在一块坐标上） */
  const blockOf = (p: Pt) =>
    play.addBlocker(() => {
      if (p.map !== here() || !p.obj.parent || pts.get(p.key) !== p) return null;
      if (p.mode === 'lie' || p.mode === 'sit') return null;
      return { x: p.obj.position.x + B[p.map].ox, z: p.obj.position.z, r: 0.3 };
    });
  const unblock = new Map<string, () => void>();
  function place(p: Pt, at: V2, rest?: Rest) {
    p.obj.position.set(at[0], B[p.map].groundAt(at[0], at[1]), at[1]);
    p.path = [];
    p.rest = rest;
    settle(p);
  }
  function settle(p: Pt) {
    const r = p.rest;
    p.obj.userData.setSeat?.(null, 0);
    if (r?.lie != null) {
      p.mode = 'lie';
      p.obj.userData.setSeat?.(r.lie, 0);
      p.obj.userData.pose?.('lie');
    } else if (r?.seat != null) {
      p.mode = 'sit';
      p.obj.userData.setSeat?.(r.seat, 0);
      p.obj.userData.pose?.('sit');
    } else {
      p.mode = 'stand';
      p.obj.userData.pose?.('idle');
      if (r?.y) p.obj.position.y = B[p.map].groundAt(p.obj.position.x, p.obj.position.z) + r.y;
    }
    if (r) p.obj.rotation.y = r.yaw;
    p.obj.rotation.z = p.limp && p.mode === 'stand' ? 0.1 : 0;
  }
  /** 换到另一张图（挂到那张图的根上） */
  function moveMap(p: Pt, map: MapId, at: V2, rest?: Rest) {
    p.map = map;
    B[map].root.add(p.obj);
    place(p, at, rest);
  }
  /** 本图里走到 to：总监在这张图上 = 沿寻路网格走；不在 = 直接到 */
  function walk(p: Pt, to: V2, rest?: Rest, after?: () => void) {
    p.rest = rest;
    p.after = after;
    if (p.map !== here()) {
      place(p, to, rest);
      p.after = undefined;
      after?.();
      return;
    }
    const a = p.obj.position;
    const ox = B[p.map].ox;
    // 终点常在椅子、床上（导航里是挡着的）：先走到它旁边能站的地方，最后一步坐上去
    let path = play.nav.findPath(a.x + ox, a.z, to[0] + ox, to[1]);
    if (!path) {
      const q = play.nav.nearestFree(to[0] + ox, to[1], 1.6);
      path = q ? play.nav.findPath(a.x + ox, a.z, q[0], q[1]) : null;
    }
    p.path = path ? [...path.map(([x, z]) => [x - ox, z] as V2), to] : [to];
    p.mode = 'walk';
    p.obj.userData.setSeat?.(null, 0);
    p.obj.userData.pose?.('walk', 0);
  }
  /** 走到某张图的某处（跨图：走到门口 → 到那张图的门口 → 接着走） */
  function goVia(p: Pt, map: MapId, to: V2, rest?: Rest, after?: () => void) {
    if (p.map === map) {
      walk(p, to, rest, after);
      return;
    }
    // 后院 ↔ 二楼：经过 1F
    const hop: MapId = LINK[`${p.map}>${map}`] ? map : 'clinic';
    const ln = LINK[`${p.map}>${hop}`];
    if (!ln) {
      moveMap(p, map, to, rest);
      after?.();
      return;
    }
    const out = spot(p.map, ln.out) ?? to;
    walk(p, out, undefined, () => {
      const inn = spot(hop, ln.in) ?? to;
      moveMap(p, hop, inn);
      goVia(p, map, to, rest, after);
    });
  }
  function spawn(key: string, who: string, map: MapId, at: V2, rest?: Rest, limp = false): Pt {
    drop(key);
    const obj = make(who);
    B[map].root.add(obj);
    const p: Pt = { key, who, obj, map, path: [], speed: limp ? 1.1 : 1.8, mode: 'stand', ph: 0, limp };
    pts.set(key, p);
    place(p, at, rest);
    unblock.set(key, blockOf(p));
    return p;
  }
  function drop(key: string) {
    const p = pts.get(key);
    if (!p) return;
    unblock.get(key)?.();
    unblock.delete(key);
    p.obj.removeFromParent();
    pts.delete(key);
    host.attention.mark(`clinic:${key}`, null);
  }
  /** 改名（同一个人换了身份：在看的 → 走的、做完手术的 → 恢复床上的） */
  function rekey(p: Pt, nk: string) {
    const off = unblock.get(p.key);
    unblock.delete(p.key);
    pts.delete(p.key);
    p.key = nk;
    pts.set(nk, p);
    if (off) unblock.set(nk, off);
  }
  /** 走出正门、消失 */
  function leave(key: string) {
    const p = pts.get(key);
    if (!p) return;
    host.attention.mark(`clinic:${key}`, null);
    goVia(p, 'clinic', C.door(), undefined, () => drop(key));
  }
  const ptOf = (n: number) => pts.get(`pt:${n}`) ?? null;
  /** 看完了、还站着说那一句的（sync 先别让他走，leaveVisit 带他走） */
  const keep = new Set<string>();

  // ── 老教练（戴尔）：理疗室小黑板旁边；外科医生：二楼手术台边 ──
  function staff(id: string, map: MapId, at: V2, yaw: number, prop: string | null = null) {
    let o: THREE.Object3D | null = null;
    try {
      o = host.makePerson(id, 'adult');
    } catch {
      return null;
    }
    o.name = `clinic:${id}`;
    o.position.set(at[0], B[map].groundAt(at[0], at[1]), at[1]);
    o.rotation.y = yaw;
    o.userData.setProp?.(prop);
    o.userData.pose?.('idle');
    B[map].root.add(o);
    return o;
  }
  const dale = staff('dale', 'clinic', C.dale(), 0);
  const surgeonAt = sp('clinic2f', 'surgery-surgeon', [7, 6]);
  /**
   * 外科医生（格洛丽亚）在手术台边：穿手术服那一身（MAP-3 的 clinic2-scrubs：绿帽、手术绿上衣 / 长裤、白鞋、浅蓝口罩）。
   * 只在 surgery-surgeon 这儿这样穿（她在别处还是演员表的那身）；名字照旧叫 clinic:gloria（名字牌、说话框写她），
   * 记上 castId，演员表扫场景时不把她绑成随机客人、换装。肤色按她的演员表长相挑深浅两档。建不出来 = 照旧穿她自己的
   */
  const surgeon = (() => {
    const yaw = spotYaw('clinic2f', 'surgery-surgeon');
    const skin = host.cast?.person('gloria')?.look.skin;
    const o = deps.asset('clinic2-scrubs', skin === 'brown' || skin === 'deep' || skin === 'olive' ? 1 : 0);
    if (!o) return staff('gloria', 'clinic2f', surgeonAt, yaw);
    o.name = 'clinic:gloria';
    o.userData.castId = 'gloria';
    o.userData.castDressed = 'gloria';
    o.position.set(surgeonAt[0], B.clinic2f.groundAt(surgeonAt[0], surgeonAt[1]), surgeonAt[1]);
    o.rotation.y = yaw;
    o.userData.pose?.('idle');
    B.clinic2f.root.add(o);
    return o;
  })();
  // 前台（第 2 轮）：柜台后面站一个人（健身房前台布莱斯借来），存支票、收盘那句话由他说（说话框左上写得出是谁）
  const clerk = staff('bryce', 'clinic', C.desk(), spotYaw('clinic', 'desk'));
  // 每句都有说话的人（第 2 轮）：老教练、外科医生的话从他们本人嘴里出（说话框左上写名字），不再借总监的嘴
  const daleSay = (text: string) => {
    if (dale) sayLong(dale, text, 's6-lesson');
  };
  const surgeonSay = (text: string) => {
    if (surgeon) sayLong(surgeon, text, '?');
  };
  const clerkSay = (text: string, mood = 'clinic-cheque') => {
    if (clerk) sayLong(clerk, text, mood);
  };
  /** 系统提示（拿到了片子、平板没新东西）：不进说话框，钱下面一行图标小提示 */
  const hint = (name: string, icon: string) => host.done(name, 0, { icon });

  // ── 楼：按纯层的 rooms(g) 摆房间（开局、读档、下单、开张都调一次） ──
  function applyRooms() {
    const r = CL.rooms(g);
    setRoom('clinic', 'a', r.slots.a.show);
    setRoom('clinic', 'b', r.slots.b.show);
    setRoom('clinic2f', 'c', r.slots.c.show);
    setFloor2(r.floor2 === 'open');
    refreshThings();
  }
  /** 建好的那间是哪个槽（kind 开着的） */
  const slotOf = (kind: CL.RoomKind): CL.Slot | null => {
    const r = CL.rooms(g);
    return CL.SLOTS.find((s) => r.slots[s].show === kind) ?? null;
  };
  const slotMap = (s: CL.Slot): MapId => (s === 'c' ? 'clinic2f' : 'clinic');

  // ── 同步：纯层的状态 → 场景里的人 ──
  /** 候诊椅：谁坐几号（按进门的先后挑空着的最小号，走了就空出来；不叠人） */
  const seatOf = new Map<number, number>();
  function seatFor(n: number) {
    const had = seatOf.get(n);
    if (had != null) return had;
    const used = new Set(seatOf.values());
    let i = 0;
    while (used.has(i) && i < 5) i++;
    seatOf.set(n, i);
    return i;
  }
  const seatRest = (i: number): Rest => ({ yaw: spotYaw('clinic', `wait-${i + 1}`), seat: 0.45 });
  const examRest = (): Rest => ({ yaw: spotYaw('clinic', 'exam-stand') });
  function sync() {
    const s = st();
    const want = new Set<string>();
    const v = s.visit;
    if (v) {
      const k = `pt:${v.n}`;
      want.add(k);
      if (!pts.has(k)) {
        const from = pts.get(`q:${v.n}`);
        const p = spawn(
          k,
          v.who,
          'clinic',
          from ? [from.obj.position.x, from.obj.position.z] : C.door(),
          undefined,
          v.repeat,
        );
        drop(`q:${v.n}`);
        seatOf.delete(v.n);
        walk(p, C.exam(), examRest());
        hook(callBoard, 'setNumber', CL.CALL0 + v.n);
        callFx();
      }
    }
    for (const w of s.waiting) {
      const k = `q:${w.n}`;
      want.add(k);
      if (!pts.has(k)) {
        const p = spawn(k, w.who, 'clinic', C.door());
        const i = seatFor(w.n);
        walk(p, C.wait(i), seatRest(i));
      }
    }
    for (const n of [...seatOf.keys()]) if (!s.waiting.some((w) => w.n === n)) seatOf.delete(n);
    const u = s.urgent;
    if (u) {
      const k = `ug:${u.n}`;
      want.add(k);
      if (!pts.has(k)) {
        // 卷成一卷扛进来，放在理疗室东边那张床上
        const p = spawn(k, u.who, 'clinic', C.bed2(), { yaw: spotYaw('clinic', 'physio-bed-2'), lie: 0.75 });
        p.obj.userData.setProp?.(null);
        if (here() === 'clinic') sayLong(p.obj, TXT.urgent[u.kind], 'zzz');
      }
      // 纸片人：打气以前世界里画成扁的一张纸（脚那头卷成一卷），打完气鼓回来
      const up = pts.get(k);
      if (up) setFlat(up, u.kind === 'flat' && !u.got.includes('pump'));
    }
    const rc = s.recovering;
    if (rc) {
      const k = `rc:${rc.who}`;
      want.add(k);
      if (!pts.has(k)) {
        const p = spawn(k, rc.who, 'clinic2f', sp('clinic2f', 'recover-bed', [12.6, 4.7]), {
          yaw: spotYaw('clinic2f', 'recover-bed'),
          lie: 0.6,
        });
        p.obj.userData.setProp?.(null);
      }
    }
    for (const k of [...pts.keys()]) {
      if (want.has(k) || keep.has(k) || k.startsWith('ty:') || k.startsWith('out:') || k.startsWith('sit:')) continue;
      // 不在名单上了：看完 / 等不及 / 交给老教练了 → 走出去
      const p = pts.get(k);
      if (!p) continue;
      setFlat(p, false);
      rekey(p, `out:${k}`);
      leave(p.key);
    }
  }

  // ── 急的纸片人：世界里扁的（第 2 轮：lead 复验时世界里画的是普通人）──
  const paperOf = new WeakMap<THREE.Object3D, THREE.Object3D>();
  /** 一张纸：奶白的纸身子（印着他衣服颜色的一块）、圆脑袋、脚那头卷成一卷；躺在床面上（床长边沿 z） */
  function paperDoll(who: string): THREE.Object3D {
    const g = new THREE.Group();
    g.name = 'clinic-paper';
    const look = host.cast?.person(who)?.look as { shirt?: string } | undefined;
    const paper = ctx.mat('clothWhite', { ramp: [0xfffaf0, 0xf0e6d6, 0xa89cae], lightUp: 1, bands: [-2, -1.5] });
    const ink = ctx.mat('clothWhite', { ramp: [0x8a7aa8, 0x6a5a88, 0x3c3460], bands: [-2, -1.5] });
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const me = new THREE.Mesh(geo, m);
      me.position.set(x, y, z);
      ctx.mats.prepare(me, { cast: false });
      g.add(me);
      return me;
    };
    // 纸身子（扁）+ 衣服那一块 + 脑袋
    add(new THREE.BoxGeometry(0.5, 0.02, 1.0), paper, 0, 0, -0.15);
    add(new THREE.BoxGeometry(0.4, 0.025, 0.42), ink, 0, 0.004, -0.2);
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 12), paper, 0, 0.004, -0.78);
    // 脚那头卷成一卷
    add(new THREE.CylinderGeometry(0.11, 0.11, 0.52, 10).rotateZ(Math.PI / 2), paper, 0, 0.1, 0.42);
    g.userData.shirt = look?.shirt ?? null;
    return g;
  }
  function setFlat(p: Pt, flat: boolean) {
    let paper = paperOf.get(p.obj);
    if (flat && !paper) {
      paper = paperDoll(p.who);
      paperOf.set(p.obj, paper);
      // 床面高（照 lie 的座高）：纸贴在床上
      paper.position.y = (p.rest?.lie ?? 0.75) + 0.03;
      p.obj.add(paper);
    }
    if (!paper) return;
    paper.visible = flat;
    for (const c of p.obj.children) if (c !== paper) c.visible = !flat;
    p.obj.userData.flat = flat;
  }

  // ── 头顶标记、窄条、钩子（每帧）──
  const onHere = (p: Pt | null | undefined): p is Pt => !!p && p.map === here();
  function marks() {
    const s = st();
    // 一幕开着、圆环开着（第 2 轮：圈开着时藏掉 "!"）都不冒
    const idle = !host.staged() && !host.kit2.ringOpen();
    const v = s.visit;
    const vp = v ? ptOf(v.n) : null;
    host.attention.mark('clinic:visit', idle && onHere(vp) && vp.mode !== 'walk' ? vp.obj : null, '!', {
      priority: 40,
    });
    const u = s.urgent;
    const up = u ? pts.get(`ug:${u.n}`) : null;
    host.attention.mark('clinic:urgent', idle && onHere(up) ? up.obj : null, '!', { priority: 45 });
    host.strip(
      'clinic:urgent',
      u ? { kind: 'who', name: nameZh(u.who), icon: 'cl-item-pump', left: CL.urgentLeft(g) } : null,
      20,
    );
    // 平板有新东西要输：屏上那条亮黄 + 右上红点
    const fresh = v ? CL.advise(v, CL.available(g)).fresh.length > 0 : false;
    hook(tabletObj, 'setAlert', fresh);
    hook(boardObj, 'setNew', boardUnread());
    host.attention.mark('clinic:offer', idle && here() === 'clinic' && s.offer && dale ? dale : null, '!', {
      priority: 42,
    });
    // 手术：他躺上手术台了，外科医生头上 "!"
    host.attention.mark(
      'clinic:surgeon',
      idle && here() === 'clinic2f' && pending?.kind === 'surgery' && surgeon ? surgeon : null,
      '!',
      { priority: 41 },
    );
  }
  let boardRead = st().lessons.length;
  const boardUnread = () => st().lessons.length > boardRead;

  // ── 点人 = 圆环 ──
  host.tap.register({
    id: 'clinic:who',
    priority: 40,
    hit(x, y, w, h) {
      if (!isMap(here()) || host.staged()) return null;
      const near = (o: THREE.Object3D | null) => {
        if (!o?.parent) return false;
        const q = o.getWorldPosition(new THREE.Vector3());
        const f = play.project(q, w, h);
        const t = play.project(q.clone().setY(q.y + 1.7), w, h);
        return x > f.x - 30 && x < f.x + 30 && y > t.y - 24 && y < f.y + 14;
      };
      const s = st();
      const v = s.visit;
      const vp = v ? ptOf(v.n) : null;
      if (onHere(vp) && near(vp.obj)) return () => goBeside(vp.obj, () => tapVisit());
      const u = s.urgent;
      const up = u ? pts.get(`ug:${u.n}`) : null;
      if (onHere(up) && near(up.obj)) return () => goBeside(up.obj, () => urgentRing(up));
      for (const [k, p] of pts)
        if (k.startsWith('ty:') && onHere(p) && near(p.obj)) return () => goTo(p.obj, () => thank(k));
      if (here() === 'clinic2f' && surgeon && near(surgeon)) return () => goTo(surgeon, surgeonRing);
      if (here() === 'clinic' && dale) {
        if (s.offer && near(dale)) return () => goTo(dale, offerRing);
        if (near(dale)) return () => daleSay(st().tier ? TXT.tier1 : TXT.rule);
      }
      return null;
    },
  });
  /** 点了远处的人：总监先走到他跟前（2.2 米内）再做 */
  function goTo(o: THREE.Object3D, fn: () => void) {
    const go = once(fn);
    if (!play.approach({ at: () => o.getWorldPosition(new THREE.Vector3()), radius: 2.2 }, go)) go();
    else watchArrive(go, () => o.getWorldPosition(new THREE.Vector3()));
  }
  /** 只做一次 */
  function once(fn: () => void): (() => void) & { done(): boolean } {
    let fired = false;
    const f = () => {
      if (fired) return;
      fired = true;
      fn();
    };
    return Object.assign(f, { done: () => fired });
  }
  /**
   * 走过去的保险：寻路停下了（站住 0.75 秒）、离他 3.2 米内，"到了"那一下却没来（终点被挪到够不着的地方）——照样接着做。
   * 中途手指按住别处走开了（停在远处）= 不做
   */
  function watchArrive(go: (() => void) & { done(): boolean }, at: () => THREE.Vector3) {
    let n = 0;
    let still = 0;
    const id = setInterval(() => {
      n++;
      if (go.done() || n > 60 || host.staged()) {
        clearInterval(id);
        return;
      }
      const ps = play.state();
      still = ps.speed < 0.05 ? still + 1 : 0;
      const q = at();
      if (still >= 3 && Math.hypot(ps.x - q.x, ps.z - q.z) < 3.2) {
        clearInterval(id);
        go();
      }
    }, 250);
  }
  /**
   * 点病人 / 急的：总监走到他东边或西边约 1.6 米（第 3 轮；第 2 轮 1.2 米）（挑离自己近、走得到的那边）再出圆环，不站正南挡住他（第 2 轮）。
   * 站的点先找好（导航上空着、走得到），到了一定接着做：lead 复验时急的那位躺在床上，"走到够得着"的点落在床里，
   * 寻路挪到了南墙外的走廊上，到了也不算够着，圆环一直不出
   */
  /** 点病人时站他侧边多远（米） */
  const SIDE_M = 1.6;
  function goBeside(o: THREE.Object3D, fn: () => void) {
    const q = o.getWorldPosition(new THREE.Vector3());
    const me = play.state();
    const dx = me.x - q.x;
    const dz = me.z - q.z;
    const face = once(() => {
      play.face(q.x, q.z);
      fn();
    });
    // 已经在他身边、不挡着他（在他东西两侧，或者在他北边）
    if (Math.hypot(dx, dz) < 2.3 && (Math.abs(dx) >= 1.1 || dz < -0.2)) return face();
    const N = play.nav;
    const order = dx <= 0 ? [-1, 1] : [1, -1];
    for (const sx of order)
      for (const oz of [0, 0.5, -0.5]) {
        // 第 3 轮：侧边站 1.6 米（1.2 米时圆环那一圈的盘压在总监草帽上；kit2 的圆环也会转开总监那一侧）
        const f = N.nearestFree(q.x + sx * SIDE_M, q.z + oz, 0.5);
        if (!f || Math.hypot(f[0] - q.x, f[1] - q.z) > SIDE_M + 0.7 || Math.abs(f[0] - q.x) < 0.9) continue;
        if (!N.findPath(me.x, me.z, f[0], f[1])) continue;
        const at = new THREE.Vector3(f[0], q.y, f[1]);
        if (play.approach({ at: () => at, radius: 0.45, stand: () => [f[0], f[1]] }, face)) {
          watchArrive(face, () => q);
          return;
        }
      }
    // 两边都站不了：走到够得着
    goTo(o, fn);
  }
  function approach(map: MapId, at: V2, fn: () => void, radius = 1.4) {
    if (here() !== map) return;
    if (!play.approach({ at: () => W(map, at, 1), radius }, fn)) fn();
  }

  const item = (id: string, icon: string, label: string, pick: RingItem['pick'], priority = 10): RingItem => ({
    id,
    icon,
    label,
    priority,
    pick,
  });
  /** 点在看的那位：他在后院 / 手术台上等你 = 直接接着做；不然出圆环 */
  function tapVisit() {
    const v = CL.visit(g);
    if (!v) return;
    if (pending?.n === v.n && pending.kind === 'video' && here() === 'yard') return void runTest('video');
    if (pending?.n === v.n && pending.kind === 'lesson' && here() === 'yard') return void runLesson();
    if (pending?.n === v.n && pending.kind === 'surgery' && here() === 'clinic2f') return surgeonRing();
    openRing();
  }
  function openRing() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    host.ring(p.obj, [
      item('talk', 'talk', RING.talk, () => {
        void talk();
        return 'keep';
      }),
      item('clinic:look', 'look', RING.look, () => {
        later(() => void look());
        return undefined;
      }),
      item('clinic:test', 'test', RING.test, () => {
        later(testRing);
        return undefined;
      }),
      item('clinic:give', held() ? (ITEM_ICON[held()?.item ?? ''] ?? 'give') : 'give', RING.give, () => {
        later(give);
        return undefined;
      }),
      item('clinic:home', 'leave', RING.home, () => {
        const n = v.n;
        if (CL.sendHome(g)) {
          // 让他走 = 没收钱：同一张"看完了"，放他转身走的小图（第 3 轮）
          host.kit2.talkClear();
          host.kit2.cheer({ title: CHEER_TITLE, art: AWAY_ART, line: TXT.goHome });
          leaveVisit(n);
        }
        return undefined;
      }),
    ]);
  }
  function leaveVisit(n: number) {
    keep.delete(`pt:${n}`);
    const p = pts.get(`pt:${n}`);
    if (!p) return;
    rekey(p, `out:pt:${n}`);
    host.attention.mark('clinic:visit', null);
    if (pending?.n === n) pending = null;
    leave(p.key);
    later(sync, 50);
  }

  /** 对话：他一句原话；回来的人先提上回；给错了回来复诊的先递一张复诊纸 */
  async function talk() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    const c = CL.caseOf(v);
    const first = !v.seen.includes('talk');
    if (v.repeat && first && v.back) {
      // 复诊纸（STAGES-2 的那一幕）：上回给了什么（红笔划掉）、他现在怎么样、退的支票（撕成两半）（第 0 条：只写纸上的事实）
      host.kit2.ringClose();
      const worse = v.back.cure ? c.worse?.[v.back.cure] : undefined;
      await host.stage(
        paperStage(deps, {
          who: v.who,
          name: nameZh(v.who),
          last: v.back.cure
            ? [{ id: v.back.cure, label: GIVE_NAME[v.back.cure] ?? '—', icon: GIVE_ICON[v.back.cure] ?? 'give' }]
            : [],
          now: worse
            ? { text: WORSE_LINE[worse].replaceAll('*', ''), face: 'dizzy' }
            : { text: TXT.repeat, face: 'sad' },
          refund: v.refund ?? (v.back.cure ? CL.chequeOf(v.back.cure, st().tier, c) : 0),
        }),
      );
      CL.probe(g, 'talk');
      sayLong(p.obj, worse ? WORSE_LINE[worse] : TXT.repeat, 'sad');
      later(() => sayLong(p.obj, talkLine(c), 'sad'), 3800);
      later(() => openRing(), 400);
      return;
    }
    CL.probe(g, 'talk');
    // 又犯了（第 3 轮 judge-r2）：不说天数、不说上回给的东西叫什么（"上回的不回放墨镜撑了 2 天"把规则念出来了）——
    // 身上带着用坏的那样东西（全身像上的 worn），嘴上只一句不带信息的"又来了……"；第二次又犯（fed 2）说不耐烦的话
    if (first && v.why === 'relapse') {
      const fed = fedOf(v);
      sayLong(p.obj, fed >= 2 ? TXT.relapseFed : TXT.relapse, fed >= 2 ? 'grr' : 'sad');
      if (fed >= 2) p.obj.userData.pose?.('tap');
      later(() => sayLong(p.obj, talkLine(c), 'sad'), 3800);
      return;
    }
    // 朋友介绍来的（SIM-3 的口碑）：第一句先说谁让他来的
    if (first && v.via && v.why === 'first') {
      sayLong(p.obj, TXT.via(nameZh(v.via)), 'happy');
      later(() => sayLong(p.obj, talkLine(c), c.complaint === 'drain' ? 'tired' : 'sad'), 3800);
      return;
    }
    // 回来的人（带新毛病 / 上下一次课 / 等的那间房开张了）：第一句先提上回（他记得你）
    if (first && (v.why === 'new' || v.why === 'course' || v.why === 'room')) {
      sayLong(p.obj, TXT.back(v.why, c, v.back, v.room), v.why === 'new' || v.why === 'room' ? 'happy' : 'sad');
      if (v.why !== 'course') later(() => sayLong(p.obj, talkLine(c), 'sad'), 3800);
      return;
    }
    sayLong(p.obj, talkLine(c), c.complaint === 'drain' ? 'tired' : 'sad');
  }

  /**
   * 全身像的样子：病例的线索；给错了回来复诊的带上 worse 的样子；又犯了的身上带着用坏的那样东西（SIM-3 事件的 worn 键 →
   * ART-3 looks.ts 的 worn：裂墨镜、口袋上的香蕉皮、化了的冰镇拍套……；给对了线索消退，用坏的那样东西照旧在他身上）
   */
  const lookOf = (v: CL.Visit) => {
    const c = CL.caseOf(v);
    const worse = v.repeat && v.back ? c.worse?.[v.back.cure] : null;
    const worn = wornOf(v);
    return portraitFor(c.id, { worse, worn, racket: v.facts });
  };
  /** 看：他的正面全身像（点他身上哪儿推近哪儿 = 查了"推近"） */
  async function look() {
    const v = CL.visit(g);
    if (!v) return;
    const c = CL.caseOf(v);
    CL.probe(g, 'look');
    const L = lookOf(v);
    await host.stage(
      portraitStage(deps, {
        who: v.who,
        name: nameZh(v.who),
        facts: v.facts,
        hurt: false,
        clues: L.clues,
        racket: L.racket,
        expr: L.expr,
        line: v.seen.includes('talk') ? talkLine(c) : null,
        onZoom: () => {
          if (CL.visit(g)?.n === v.n) CL.probe(g, 'zoom');
        },
      }),
    );
  }

  // ── 回头客（SIM-3）：第几次又犯（Visit.fed：1 = 第一次又犯照常；2 = 不耐烦、保守的付一半）、身上用坏的那样东西（Visit.worn） ──
  const fedOf = (v: CL.Visit): number => v.fed ?? 0;
  const wornOf = (v: CL.Visit): string | null => v.worn ?? null;

  // ── 测：带他去房间 / 后院 ──
  type PendKind = CL.RoomTest | 'lesson' | 'surgery';
  let pending: { n: number; kind: PendKind } | null = null;
  function testRing() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    const av = CL.available(g);
    const items: RingItem[] = [
      item('clinic:t-video', 'camera', TEST_NAME.video, () => {
        later(() => startTest('video'));
        return undefined;
      }),
      item('clinic:t-fit', 'pulse', TEST_NAME.fit, () => {
        later(() => startTest('fit'));
        return undefined;
      }),
      item('clinic:t-check', 'cl-check', TEST_NAME.check, () => {
        later(() => startTest('check'));
        return undefined;
      }),
    ];
    if (av.probes.includes('xray'))
      items.push(
        item('clinic:t-xray', 'cl-r-xray', TEST_NAME.xray, () => {
          later(() => startTest('xray'));
          return undefined;
        }),
      );
    host.ring(p.obj, items);
  }
  /** 那间房他站 / 坐哪、总监站哪 */
  function roomOf(t: CL.RoomTest): { map: MapId; pt: V2; rest: Rest; machine: V2 } | null {
    if (t === 'video')
      return {
        map: 'yard',
        pt: sp('yard', 'serve-spot', [9, 6]),
        rest: { yaw: spotYaw('yard', 'serve-spot') },
        machine: sp('yard', 'tripod', [14, 8]),
      };
    if (t === 'fit') return { map: 'clinic', pt: C.tread(), rest: { yaw: 0, y: 0.28 }, machine: C.treadStand() };
    if (t === 'check') {
      const s = C.stringer();
      return { map: 'clinic', pt: [s[0] - 1.1, s[1] + 1.0], rest: { yaw: Math.PI / 2 }, machine: s };
    }
    const bed = spot('clinic', 'xray-bed');
    const panel = spot('clinic', 'xray-panel');
    if (!bed || !panel) return null;
    return { map: 'clinic', pt: bed, rest: { yaw: spotYaw('clinic', 'xray-bed'), seat: 0.75 }, machine: panel };
  }
  function startTest(t: CL.RoomTest) {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    const r = roomOf(t);
    if (!v || !p || !r) return;
    pending = { n: v.n, kind: t };
    goVia(p, r.map, r.pt, r.rest);
    // 后院：总监自己走出后门去（点后院的三脚架 / 点他接着做）
    if (r.map === here()) approach(r.map, r.machine, () => void runTest(t), 1.6);
  }
  /** 测完回诊室的体重秤上站着 */
  function backToExam(n: number) {
    const p = ptOf(n);
    if (p && CL.visit(g)?.n === n) goVia(p, 'clinic', C.exam(), examRest());
  }
  /** 每一样查到的东西（X 光片画布：平板卡上以后可以画缩略图） */
  const films = new Map<number, HTMLCanvasElement>();
  async function runTest(t: CL.RoomTest) {
    const v = CL.visit(g);
    if (!v || pending?.n !== v.n || pending.kind !== t) return;
    const c = CL.caseOf(v);
    const name = nameZh(v.who);
    let got = false;
    const done = () => {
      got = true;
      CL.probe(g, t);
    };
    if (t === 'video') {
      hook(camObj, 'setRec', true);
      await host.stage(videoStage(deps, { who: v.who, name, swing: oldSwing(c), done, fact: videoFact(c) }));
      hook(camObj, 'setRec', false);
    } else if (t === 'fit') {
      await host.stage(
        fitStage(deps, { who: v.who, name, fit: oldFit(c), done, fact: () => FIT_FACT[c.facts.fit] ?? '' }),
      );
    } else if (t === 'check') {
      await host.stage(checkStage(deps, { facts: v.facts, done }));
    } else {
      const xr = xrayFor(c.id);
      await host.stage(
        xrayStage(deps, {
          who: v.who,
          name,
          kv: xr.kv,
          body: xr.body,
          done: (r: XrayShot) => {
            films.set(v.n, r.film);
            done();
          },
        }),
      );
    }
    if (!got) return; // ✕ 了：他还在那儿等着，再点一次机器接着来
    pending = null;
    backToExam(v.n);
    // 系统提示不进说话框（第 2 轮）：钱下面一行图标小提示
    hint(PROBE_NAME[t], DATA_ICON[t] ?? 'note');
  }

  // ── 老教练的平板（诊室桌上）：一叠查到的拖到屏上，它只说下一步 ──
  async function openTablet() {
    const v = CL.visit(g);
    if (!v) {
      hint(TXT.noData, 'cl-tablet');
      return;
    }
    const av = CL.available(g);
    const a0 = CL.advise(v, av);
    const card = (p: CL.ProbeId) => ({ id: p, label: PROBE_NAME[p], icon: DATA_ICON[p] });
    await host.stage(
      tabletStage(deps, {
        cards: a0.fresh.map(card),
        entered: v.entered.map(card),
        enter: (ids) => {
          const a = CL.enter(g, ids as CL.ProbeId[]) ?? CL.advise(v, CL.available(g));
          // 陷阱那一对：纯层（SIM-2）的 advise 问完就把 step 定在分得开的那间房（后院 / 体能室 / 穿线间 / 影像室），平板照它说去哪
          // 只说下一步；查够了只说"该你拿主意了"，不说是什么、给什么（用户 2026-11-29 定）
          // 同一对陷阱第二回（SIM-3 的 vague）：不指路，只说一句更含糊的（上回去的是哪儿，玩家自己记着）
          return a.settled ? TABLET_SETTLED : a.step ? tabletNext(a.step) : a.vague ? TABLET_VAGUE : TABLET_SETTLED;
        },
      }),
    );
  }

  // ── 手里的东西：货架上的 / 冰柜里的 / 墙上的打气筒 / 小厨房现做的 ──
  interface Held {
    item: CL.Item;
    /** 给法（小厨房现做的那三样不是货架上的东西） */
    cure: CL.CureId | null;
  }
  const held = (): Held | null => {
    const h = play.held();
    if (!h) return null;
    if (h.id.startsWith('clinic:item:')) {
      const it = h.id.slice(12) as CL.Item;
      return { item: it, cure: CL.GIVE_OF_ITEM[it] ?? null };
    }
    if (h.id.startsWith('clinic:cook:')) {
      const cure = h.id.slice(12);
      return { item: KITCHEN_ITEM[cure] ?? 'cookie', cure };
    }
    return null;
  };
  function holdThing(id: string, name: string, it: CL.Item) {
    const cur = play.held();
    if (cur) {
      play.take();
      cur.remove();
    }
    const obj = itemMesh(ctx, it);
    obj.scale.setScalar(0.9);
    const pi = play.addItem({ id, name, obj, droppable: true });
    play.give(pi);
  }
  const holdItem = (it: CL.Item) => holdThing(`clinic:item:${it}`, ITEM_NAME[it], it);
  function usedItem() {
    const h = play.held();
    if (h && (h.id.startsWith('clinic:item:') || h.id.startsWith('clinic:cook:'))) {
      play.take();
      h.remove();
    }
  }

  // ── 给 ──
  function give() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    const h = held();
    if (h?.cure) {
      void giveStage(v, h);
      return;
    }
    const av = CL.available(g);
    const items: RingItem[] = [
      item('clinic:g-bed', 'cl-bed', RING.bed, () => {
        later(bedRing);
        return undefined;
      }),
      item('clinic:g-lesson', 'cl-r-lesson', RING.lesson, () => {
        later(() => startLesson());
        return undefined;
      }),
      item('clinic:g-say', 'cl-say', RING.say, () => {
        later(() => void sayCure());
        return undefined;
      }),
    ];
    if (av.cures.includes('surgery'))
      items.push(
        item('clinic:g-surgery', 'cl-r-surgery', RING.surgery, () => {
          later(() => startSurgery());
          return undefined;
        }),
      );
    if (av.cures.includes('quiet'))
      items.push(
        item('clinic:g-quiet', 'rest', RING.quiet, () => {
          later(() => toRoom('quiet'));
          return undefined;
        }),
      );
    host.ring(p.obj, items);
  }
  /** 理疗床：冰敷 / 拍背（两样都是保守的） */
  function bedRing() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    host.ring(p.obj, [
      item('clinic:b-ice', 'cl-icepack', RING.icepack, () => {
        later(() => toBed('icepack'));
        return undefined;
      }),
      item('clinic:b-pat', 'cl-pat', RING.pat, () => {
        later(() => toBed('pat'));
        return undefined;
      }),
    ]);
  }
  /**
   * 给对给错他身上怎么变（第 2 轮：反馈靠身体不靠字）：照纯层 treat 结果的 react——
   * ease（线索消退一点）/ same（线索不动）/ odd（冒出一点"给错了"那一栏的怪样子）
   */
  const reactOf = (r: CL.Treat): React => r.react;
  /** 他当面那一句：两池（ease 安心、same / odd 犹豫），按人和给法挑，不按来访序号轮着取 */
  const lineFor = (v: CL.Visit, cure: CL.CureId, react: React) => reactLine(react === 'ease', `${v.who}:${cure}`);
  /** 给错了冒出来的样子（复诊时那一身：looks.ts 的 WORSE_LOOK；纯层 treat 的 odd 就是这个键） */
  const worseSwap = (v: CL.Visit, cure: CL.CureId): LookSwap | null => {
    const w = CL.caseOf(v).worse?.[cure];
    if (!w) return null;
    const L = portraitFor(CL.caseOf(v).id, { worse: w, worn: wornOf(v), racket: v.facts });
    return { clues: L.clues, expr: L.expr };
  };
  /** 纯层 treat：need（没片子 / 恢复床有人 / 后院有人）= null（纯层发 need 事件，那边说话） */
  function treatNow(cure: CL.CureId, ok?: boolean): { r: CL.Treat; react: React; line: string; n: number } | null {
    const v = CL.visit(g);
    if (!v) return null;
    const r = CL.treat(g, cure, ok === undefined ? {} : { ok });
    if (!r || CL.isNeed(r)) return null;
    const react = reactOf(r);
    return { r, react, line: lineFor(v, cure, react), n: v.n };
  }
  /**
   * 给了以后：完成那一下（"看完了 + 支票"，他当面一句；框里的旧话先清掉）、他走。stay = 他还要去别处（理疗床、后院、恢复床）
   */
  function cheerGiven(n: number, r: CL.Treat, line: string, stay = false) {
    host.kit2.talkClear();
    // UI 第 1 条：一个 cheer（标题一律"看完了"，第 0 条），他那句只在 cheer 里出一次
    // 收了钱 = 支票 + 数；没收钱（回头客、给了没关系的东西）= 他转身走的小图（第 3 轮：不放"支票 0"）
    host.kit2.cheer({
      title: CHEER_TITLE,
      ...(r.cheque > 0 ? { amount: r.cheque, unit: 'clinic-cheque' } : { art: AWAY_ART }),
      line,
    });
    if (!stay) {
      keep.add(`pt:${n}`);
      later(() => leaveVisit(n), 1600);
    } else later(sync, 50);
  }
  /** treat + 完成那一下（line 不给 = 按对错从两池里挑） */
  function given(
    n: number,
    cure: CL.CureId,
    line: string | null,
    o: { ok?: boolean; stay?: boolean } = {},
  ): CL.Treat | null {
    const t = treatNow(cure, o.ok);
    if (!t || t.n !== n) return null;
    cheerGiven(n, t.r, line ?? t.line, o.stay);
    return t.r;
  }
  /** 递东西那一幕：东西放在画面下方的托盘上，拖到他身上 = 给了（纯层这一下就算），他身上当场反应，一会儿收场 */
  async function giveStage(v: CL.Visit, h: Held) {
    const cure = h.cure;
    if (!cure) return;
    let done: { r: CL.Treat; line: string } | null = null;
    const L = lookOf(v);
    await host.stage(
      portraitStage(deps, {
        who: v.who,
        name: nameZh(v.who),
        facts: v.facts,
        hurt: false,
        clues: L.clues,
        racket: L.racket,
        expr: L.expr,
        swap: { odd: worseSwap(v, cure) },
        give: {
          item: h.item,
          give: (): ReactOut => {
            const t = CL.visit(g)?.n === v.n ? treatNow(cure) : null;
            if (!t) return { line: '……', react: 'same' };
            done = { r: t.r, line: t.line };
            return { line: t.line, react: t.react };
          },
        },
      }),
    );
    const d = done as { r: CL.Treat; line: string } | null;
    if (!d) return;
    usedItem();
    cheerGiven(v.n, d.r, d.line);
  }
  /** 理疗床：他躺上去（理疗师在旁边），一会儿自己走 */
  function toBed(cure: 'icepack' | 'pat') {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    const n = v.n;
    if (!given(n, cure, null, { stay: true })) return;
    rekey(p, `sit:${n}`);
    host.attention.mark('clinic:visit', null);
    goVia(p, 'clinic', C.bed1(), { yaw: spotYaw('clinic', 'physio-bed-1'), lie: 0.75 }, () =>
      later(() => {
        const q = pts.get(`sit:${n}`);
        if (q) {
          rekey(q, `out:sit:${n}`);
          leave(q.key);
        }
      }, 9000),
    );
  }
  /**
   * 说一句（"抱着拍子睡"）：先切到当面——他看着你，底下是你要说的那句；按 ✓ 才算说了（纯层这一下才 treat），
   * 他身上当场反应 + 一句，收场。✕ = 没说
   */
  async function sayCure() {
    const v = CL.visit(g);
    if (!v) return;
    let done: { r: CL.Treat; line: string } | null = null;
    const L = lookOf(v);
    await host.stage(
      portraitStage(deps, {
        who: v.who,
        name: nameZh(v.who),
        facts: v.facts,
        hurt: false,
        clues: L.clues,
        racket: L.racket,
        expr: L.expr,
        swap: { odd: worseSwap(v, 'bedtime') },
        say: {
          line: SAY_LINE,
          commit: (): ReactOut => {
            const t = CL.visit(g)?.n === v.n ? treatNow('bedtime') : null;
            if (!t) return { line: '……', react: 'same' };
            done = { r: t.r, line: t.line };
            return { line: t.line, react: t.react };
          },
        },
      }),
    );
    const d = done as { r: CL.Treat; line: string } | null;
    if (d) cheerGiven(v.n, d.r, d.line);
  }
  /** 安静室：他进去坐一会儿，自己走 */
  function toRoom(kind: 'quiet') {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    const s = slotOf(kind);
    if (!v || !p || !s) return;
    const n = v.n;
    const use = spot(slotMap(s), `slot-${s}-use`);
    if (!given(n, kind, null, { stay: true })) return;
    rekey(p, `sit:${n}`);
    host.attention.mark('clinic:visit', null);
    if (use)
      goVia(p, slotMap(s), use, { yaw: spotYaw(slotMap(s), `slot-${s}-use`), seat: 0.4 }, () =>
        later(() => {
          const q = pts.get(`sit:${n}`);
          if (q) {
            rekey(q, `out:sit:${n}`);
            leave(q.key);
          }
        }, 8000),
      );
    else {
      rekey(p, `out:sit:${n}`);
      leave(p.key);
    }
  }

  // ── 后院上课（改技术动作）──
  function startLesson() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    // 后院一次只上一个人的课：有人在练，老教练当面一句（纯层的 need 事件说），不白跑
    if (st().yardUntil > CL.nowAbs(g)) {
      CL.treat(g, 'lesson');
      return;
    }
    pending = { n: v.n, kind: 'lesson' };
    goVia(p, 'yard', sp('yard', 'serve-spot', [9, 6]), { yaw: spotYaw('yard', 'serve-spot') });
    sayLong(p.obj, TXT.lesson, 'happy');
  }
  /** 没有病例给的歪法（给错了也照样上一课）：腕往下垂一点 */
  const FAULT0: { joint: Joint; off: [number, number] } = { joint: 'wrist', off: [-0.06, -0.1] };
  async function runLesson() {
    const v = CL.visit(g);
    if (!v || pending?.n !== v.n || pending.kind !== 'lesson') return;
    const c = CL.caseOf(v);
    const fault = lessonFor(c.id)?.fault ?? FAULT0;
    let res: LessonResult | null = null;
    const r = await host.stage(
      lessonStage(deps, {
        who: v.who,
        name: nameZh(v.who),
        fault,
        done: (x) => {
          res = x;
        },
      }),
    );
    const got = res as LessonResult | null;
    if (!r.ok || !got) return; // ✕：他还在场上等着
    pending = null;
    // 改好了没有（调用方判，stages.md）：歪的那个关节回到标准 4 厘米以内，别的没被拖歪
    const others = (Object.keys(got.err) as Joint[]).filter((j) => j !== fault.joint);
    const ok = got.err[fault.joint] < 0.05 && others.every((j) => got.err[j] < 0.08);
    const t = given(v.n, 'lesson', null, { ok, stay: true });
    // 上完一次他还在后院练一会儿（LESSON_HOLD），坐到场边长椅上，然后走
    const p = ptOf(v.n);
    if (t && p) {
      rekey(p, `sit:${v.n}`);
      host.attention.mark('clinic:visit', null);
      const n = v.n;
      walk(p, sp('yard', 'bench', [3, 10]), { yaw: spotYaw('yard', 'bench'), seat: 0.45 }, () =>
        later(() => {
          const q = pts.get(`sit:${n}`);
          if (q) {
            rekey(q, `out:sit:${n}`);
            leave(q.key);
          }
        }, 12000),
      );
    }
  }

  // ── 手术（二楼）──
  function startSurgery() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    pending = { n: v.n, kind: 'surgery' };
    const tbl = sp('clinic2f', 'surgery-table', [6, 6]);
    goVia(p, 'clinic2f', tbl, { yaw: spotYaw('clinic2f', 'surgery-table'), lie: 0.9 });
    p.obj.userData.setProp?.(null);
  }
  /** 外科医生当面问一句 ✓ ✗（没在等手术的 = 她只说一句） */
  function surgeonRing() {
    if (!surgeon) return;
    const v = CL.visit(g);
    if (!v || pending?.n !== v.n || pending.kind !== 'surgery') {
      surgeonSay('……');
      return;
    }
    surgeonSay(SURGEON.ask);
    host.ring(surgeon, [
      item('clinic:s-yes', 'yes', RING.yes, () => {
        later(() => void runSurgery());
        return undefined;
      }),
      item('clinic:s-no', 'no', RING.no, () => {
        // 不开了：他回诊室
        pending = null;
        backToExam(v.n);
        return undefined;
      }),
    ]);
  }
  async function runSurgery() {
    const v = CL.visit(g);
    if (!v || pending?.n !== v.n || pending.kind !== 'surgery') return;
    // 外科医生不看片子不开刀、一天一台：先问纯层（treat 这时只返回 need、什么都不变；need 事件里她说"片子呢？"）
    if (!v.seen.includes('xray') || st().surgeryDay === g.s.clock.day) {
      const r = CL.treat(g, 'surgery');
      if (CL.isNeed(r)) {
        pending = null;
        backToExam(v.n);
        return;
      }
    }
    const c = CL.caseOf(v);
    const sf = surgeryFor(c.id);
    let ok = true;
    if (sf) {
      let res: SurgeryResult | null = null;
      const r = await host.stage(
        surgeryStage(deps, {
          who: v.who,
          name: nameZh(v.who),
          things: sf.things,
          hard: sf.hard,
          done: (x) => {
            res = x;
          },
        }),
      );
      const got = res as SurgeryResult | null;
      if (!got && !r.ok) return; // 中途 ✕：他还躺着，再问她一次
      ok = got ? got.ok : r.ok;
      surgeonSay(ok ? SURGEON.done : SURGEON.botched);
    } else {
      // 打开什么也没有（鹰眼焦虑那种）：不开那一幕，纯层照样算给错了
      surgeonSay(SURGEON.empty);
    }
    pending = null;
    const p = ptOf(v.n);
    if (!given(v.n, 'surgery', TXT.recover, { ok, stay: true })) return;
    // 做完：上恢复床躺一晚（纯层的 recover；sync 按 st().recovering 摆）
    if (p) {
      rekey(p, `rc:${v.who}`);
      host.attention.mark('clinic:visit', null);
      goVia(p, 'clinic2f', sp('clinic2f', 'recover-bed', [12.6, 4.7]), {
        yaw: spotYaw('clinic2f', 'recover-bed'),
        lie: 0.6,
      });
    }
  }

  // ── 器材库：窗口、手册、货架、冰柜、打气筒；小厨房 ──
  let greeted = -1;
  const storeKey = () => (CL.visit(g)?.n ?? 0) * 1000 + (CL.urgent(g)?.n ?? 0);
  const keeperObj = (): Anchor => {
    let best: THREE.Object3D | null = null;
    let bd = 2.2;
    const w = C.storeWin();
    const at = new THREE.Vector3(w[0], 0, w[1] - 1);
    B.clinic.root.traverse((o) => {
      if (!o.userData.pose || o.name.startsWith('clinic:')) return;
      const q = o.getWorldPosition(new THREE.Vector3());
      const dd = Math.hypot(q.x - at.x, q.z - at.z);
      if (dd < bd) {
        bd = dd;
        best = o;
      }
    });
    return best ?? W('clinic', C.storeWin(), 1.6);
  };
  function windowTalk() {
    greeted = storeKey();
    // 只有真有人站在窗口里才说（没人 = 不说：说话框里每句都要有说话的人）
    const k = keeperObj();
    if ((k as THREE.Object3D).isObject3D) {
      keeperSet.add(k as THREE.Object3D);
      sayLong(k, TXT.keeper, 'cup');
    }
  }
  /** 窗口里管器材的人（说话框的门放行他） */
  const keeperSet = new WeakSet<THREE.Object3D>();
  async function openManual() {
    await host.closeup({
      f: 'clinic',
      surface: 'paper',
      title: '器材手册',
      icon: 'note',
      items: CL.ITEMS.map((it) => ({
        kind: 'row' as const,
        icon: ITEM_ICON[it],
        text: ITEM_NAME[it],
        value: `${CL.SHELF[it]} · ${CL.SPEC[it]}`,
      })),
    });
  }
  async function openShelf(letter: 'A' | 'B' | 'C') {
    await host.stage(shelfStage(deps, { letter, take: (it) => holdItem(it) }));
  }
  /** 小厨房：台子上点一下 = 三样里挑一样现做，拿在手上（圆环挂在台子那儿的一个空点上） */
  const kitchenMark = new THREE.Object3D();
  kitchenMark.name = 'clinic:kitchen-mark';
  function kitchenRing() {
    const s = slotOf('kitchen');
    if (!s) return;
    const cures = CL.CURES.filter((c) => c.how === 'kitchen');
    const m = slotMap(s);
    const p = spot(m, `slot-${s}-use`) ?? spot(m, `slot-${s}`) ?? [20, 6];
    kitchenMark.position.set(p[0], B[m].groundAt(p[0], p[1]) + 0.2, p[1]);
    B[m].root.add(kitchenMark);
    host.ring(
      kitchenMark,
      cures.map((c) =>
        item(
          `clinic:k-${c.id}`,
          ITEM_ICON[KITCHEN_ITEM[c.id] ?? 'cookie'] ?? 'give',
          KITCHEN_NAME[c.id] ?? c.name,
          () => {
            holdThing(`clinic:cook:${c.id}`, KITCHEN_NAME[c.id] ?? c.name, KITCHEN_ITEM[c.id] ?? 'cookie');
            return undefined;
          },
        ),
      ),
    );
  }

  // ── 小黑板（理疗室北墙：老教练的经验）──
  async function openBoard() {
    const ls = CL.lessons(g);
    // 新的那条（上次看了以后才学到的）：手当场写、钉一枚黄图钉
    const fresh = st().lessons.length > boardRead ? ls[ls.length - 1]?.id : undefined;
    boardRead = st().lessons.length;
    // 开局就有老教练写好的三条（ART-3 的 COACH_START：粉笔小画；字是 COACH_TEXT），钉在最上面不滚走；学到的接在后面，
    // 板上放不下时只留最近学的几条（按 stage-board 的行高算），新学的那条黄图钉
    const coach = COACH_START.map((r) => ({ ...r, text: COACH_TEXT[r.id] ?? r.text }));
    const room = BOARD_ROOM - coach.length * (SK_OUT.h + 3);
    const keepN = Math.max(0, Math.min(BOARD_MAX - coach.length, Math.floor(room / 17)));
    const learned = ls.map((c) => ({ id: c.id, text: c.lesson, icon: GIVE_ICON[CL.rightCures(c)[0]] ?? 'give' }));
    await host.stage(
      boardStage(deps, {
        rows: [...coach, ...learned.slice(Math.max(0, learned.length - keepN))],
        ...(fresh ? { fresh } : {}),
      }),
    );
  }

  // ── 存支票（前台）：STAGES-2 的存支票那一幕（柜台上那一叠拖进存款机的槽；张数 = 今天治了几位），也替代收盘发票 ──
  async function bank() {
    const cs = CL.cheques(g);
    let sum = 0;
    await host.stage(
      bankStage(deps, {
        checks: cs.map((c) => ({ id: String(c.n), who: nameZh(c.who), amount: c.amount })),
        balance: g.s.cash,
        // 支票进槽那一下：真去存（之后 ✕ 收也算存了）
        deposit: () => {
          sum = CL.deposit(
            g,
            cs.map((c) => c.n),
          );
        },
      }),
    );
    if (sum) clerkSay(`${TXT.bankDone}：${sum}`, 'coin');
  }

  // ── 扩建：待建牌 / 楼梯口的牌子 → 图纸那一幕 ──
  const ROOM_ICON: Record<CL.RoomKind | 'floor2', string> = {
    xray: 'xray',
    kitchen: 'cl-kitchen',
    quiet: 'cl-quiet',
    surgery: 'surgery',
    floor2: 'floor2',
  };
  async function openBuild(slot: CL.Slot | 'floor2') {
    if (slot === 'floor2') {
      if (CL.rooms(g).floor2 !== 'none') return;
      await host.stage(
        buildStage(deps, {
          plan: PLAN_ROOF,
          lit: 'roof',
          cash: g.s.cash,
          cards: [{ id: 'floor2', label: ROOM_NAME.floor2, price: CL.FLOOR2_PRICE, icon: ROOM_ICON.floor2 }],
          pay: () => CL.buildFloor2(g).ok,
        }),
      );
      return;
    }
    if (CL.rooms(g).slots[slot].show !== 'empty') return;
    const floor = CL.SLOT_FLOOR[slot];
    // 卡：这一层能建、还没建过的（1F 三选二：建过的那种不再出）
    const built = new Set(CL.SLOTS.map((s) => CL.rooms(g).slots[s].kind).filter((k): k is CL.RoomKind => !!k));
    const cards: BuildCard[] = CL.ROOM_KINDS.filter((k) => CL.ROOM_DEFS[k].floors.includes(floor) && !built.has(k)).map(
      (k) => ({ id: k, label: ROOM_NAME[k], price: CL.ROOM_DEFS[k].price, icon: ROOM_ICON[k] }),
    );
    if (!cards.length) return;
    await host.stage(
      buildStage(deps, {
        plan: slot === 'c' ? PLAN_2F : PLAN_CLINIC,
        lit: `slot-${slot}`,
        cash: g.s.cash,
        cards,
        pay: (k) => CL.buildRoom(g, slot, k as CL.RoomKind).ok,
      }),
    );
    // 付了钱那间房马上换成脚手架（rooms.ts 按房间的矩形清挡路、摆新的）：总监站在房里会被围在脚手架里走不出来 —— 请他站到门外
    if (CL.rooms(g).slots[slot].show !== 'empty') {
      const s = slot === 'c' ? CLINIC2F_SLOT : CLINIC_SLOTS[slot];
      const m = slotMap(slot);
      const ps = play.state();
      const lx = ps.x - B[m].ox;
      if (here() === m && lx > s.x0 && lx < s.x1 && ps.z > s.z0 && ps.z < s.z1)
        play.teleport(s.doorX + B[m].ox, s.wallZ + 0.9, Math.PI);
    }
  }

  // ── 急的（纸片人）：打气筒 → 理疗床 ──
  function urgentRing(p: Pt) {
    const h = held();
    const u = CL.urgent(g);
    if (!u) return;
    host.ring(p.obj, [
      item('clinic:u-give', h ? (ITEM_ICON[h.item] ?? 'give') : 'give', RING.give, () => {
        later(() => {
          const uu = CL.urgent(g);
          if (!uu) return;
          if (!h) {
            sayLong(p.obj, TXT.urgent[uu.kind], 'zzz');
            return;
          }
          void aidStage(h.item);
        });
        return undefined;
      }),
      item('clinic:u-bed', 'cl-pat', RING.bed, () => {
        later(() => aidDone(p, CL.aid(g, 'bed')));
        return undefined;
      }),
      item('clinic:u-look', 'look', RING.look, () => {
        later(async () => {
          const uu = CL.urgent(g);
          if (!uu) return;
          await host.stage(
            portraitStage(deps, {
              who: uu.who,
              name: nameZh(uu.who),
              facts: CL.CASES[0].racket,
              hurt: false,
              clues: URGENT_LOOK.clues,
              racket: null,
              expr: URGENT_LOOK.expr,
            }),
          );
        });
        return undefined;
      }),
    ]);
  }
  function aidDone(p: Pt, r: { done: boolean; ok: boolean } | null) {
    if (!r) return;
    if (!r.ok) {
      sayLong(p.obj, TXT.wrongItem, '?');
      return;
    }
    if (r.done) aidCheer();
    else sayLong(p.obj, TXT.aidOk, 'happy');
  }
  /** 救下来了：同样"看完了"那一下（UI 第 2 条），他当面一句；框里的旧话先清掉 */
  function aidCheer() {
    host.kit2.talkClear();
    host.kit2.cheer({ title: CHEER_TITLE, amount: CL.AID_CHEQUE, unit: 'clinic-cheque', line: TXT.aidDone });
  }
  async function aidStage(it: CL.Item) {
    const u = CL.urgent(g);
    if (!u) return;
    let r: { done: boolean; ok: boolean } | null = null;
    await host.stage(
      portraitStage(deps, {
        who: u.who,
        name: nameZh(u.who),
        facts: CL.CASES[0].racket,
        hurt: false,
        clues: URGENT_LOOK.clues,
        racket: null,
        expr: URGENT_LOOK.expr,
        // 打对了（打气筒）：当场鼓回来（纸片人换回一个人）；不对的东西：不动
        swap: { ease: { clues: [], expr: 'blank' } },
        give: {
          item: it,
          give: (): ReactOut => {
            r = CL.aid(g, it);
            const line = r?.done ? TXT.aidDone : r?.ok ? TXT.aidOk : TXT.wrongItem;
            return { line, react: r?.ok ? 'ease' : 'same' };
          },
        },
      }),
    );
    const res = r as { done: boolean; ok: boolean } | null;
    if (!res) return;
    if (res.ok) usedItem();
    if (res.done) aidCheer();
  }

  // ── 去别家了（SIM-3 的 gone）：从正门往总监那边走几步、朝他摆摆手（举手那个姿势一下一下），转身走（不说话、不弹字）──
  let goneN = 0;
  /** 等着演的（gone 在睡觉时天亮排人那一下发：醒来以后再演） */
  const goneQ: string[] = [];
  /** 老教练还没说过的（"X 去别家了"） */
  const rumors: string[] = [];
  function flushGone() {
    for (const [i, w] of goneQ.splice(0).entries()) later(() => goneWave(w), 600 + i * 2600);
  }
  function goneWave(who: string) {
    if (!who || here() !== 'clinic') return;
    const key = `out:gone:${who}`;
    if (pts.has(key)) return;
    const door = C.door();
    // key 以 out: 开头：sync 不管他、不叫号、点不着；这里自己带他走
    const p = spawn(key, who, 'clinic', door);
    goneN++;
    // 往总监那边走，停在离他 2.5 米（正门常在屏幕外、压在右下的键底下：走到总监跟前才看得见他摆手），脸朝总监
    const me = play.state();
    const mx = me.x - B.clinic.ox;
    const dd = Math.hypot(mx - door[0], me.z - door[1]) || 1;
    const k = Math.max(0, dd - 2.5) / dd;
    const f = play.nav.nearestFree(door[0] + (mx - door[0]) * k + B.clinic.ox, door[1] + (me.z - door[1]) * k, 1.5);
    const inn: V2 = f ? [f[0] - B.clinic.ox, f[1]] : [door[0], door[1] - 4];
    const yaw = Math.atan2(mx - inn[0], me.z - inn[1]);
    walk(p, inn, { yaw }, () => {
      let k = 0;
      const id = setInterval(() => {
        if (pts.get(key) !== p) {
          clearInterval(id);
          return;
        }
        p.obj.userData.pose?.(k % 2 ? 'idle' : 'call');
        if (++k >= 6) {
          clearInterval(id);
          leave(key);
        }
      }, 320);
    });
  }

  // ── 第二天道谢 / 经验 ──
  const thanks = new Map<string, { who: string; case: string }>();
  function thank(key: string) {
    const t = thanks.get(key);
    const p = pts.get(key);
    if (!t || !p) return;
    thanks.delete(key);
    host.visits.cancel(`clinic:${key}`);
    const c = CL.CASE_BY_ID[t.case];
    sayLong(p.obj, c ? TXT.thanks(c) : TXT.better, 'happy');
    if (c) later(() => daleSay(c.lesson), 1800);
    later(() => leave(key), 2400);
  }

  // ── 老教练：熟了送东西、下班前问要不要接手 ──
  function offerRing() {
    if (!dale) return;
    daleSay(TXT.offer);
    host.ring(dale, [
      item('clinic:yes', 'yes', RING.yes, () => {
        const got = CL.takeOffer(g);
        daleSay(TXT.offerYes);
        if (got) host.done('老教练接手', got, { icon: 's6-dale', unit: 'clinic-cheque' });
        later(sync, 50);
        return undefined;
      }),
      item('clinic:no', 'no', RING.no, () => {
        CL.declineOffer(g);
        return undefined;
      }),
    ]);
  }

  // ── 世界里能点的东西（按图登记：三张图叠在同一块坐标上，只登记总监在的那张）──
  interface Thing extends Interactable {
    map: MapId;
    /** 现在有没有（没建的房、已经建了的牌子） */
    when?(): boolean;
  }
  const at = (map: MapId, f: () => V2 | null, y: number) => () => {
    const p = f();
    return p ? W(map, p, y) : W(map, [0, 0], -50);
  };
  const slotSign = (s: CL.Slot): Thing => ({
    id: `clinic:sign-${s}`,
    map: slotMap(s),
    at: at(slotMap(s), () => spot(slotMap(s), `slot-${s}-sign`), 1.0),
    radius: 1.4,
    label: '待建',
    priority: 3,
    // 只认短按（第 3 轮）：按住走路经过它、松得快一点不算点开图纸
    shortTap: true,
    when: () => CL.rooms(g).slots[s].show === 'empty' && (s !== 'c' || CL.rooms(g).floor2 === 'open'),
    onTap: () => void openBuild(s),
    onUse: () => void openBuild(s),
  });
  const things: Thing[] = [
    {
      id: 'clinic:tablet',
      map: 'clinic',
      at: at('clinic', C.tablet, 1.0),
      radius: 1.3,
      label: '平板',
      priority: 3,
      shortTap: true,
      onTap: () => void openTablet(),
      onUse: () => void openTablet(),
    },
    {
      id: 'clinic:window',
      map: 'clinic',
      at: at('clinic', C.storeWin, 1.0),
      radius: 1.3,
      label: '要东西',
      priority: 3,
      onTap: () => void windowTalk(),
      onUse: () => void windowTalk(),
    },
    {
      id: 'clinic:manual',
      map: 'clinic',
      at: at('clinic', C.manual, 1.0),
      radius: 1.2,
      label: '手册',
      priority: 3,
      onTap: () => void openManual(),
      onUse: () => void openManual(),
    },
    ...(['A', 'B', 'C'] as const).map(
      (L): Thing => ({
        id: `clinic:shelf-${L}`,
        map: 'clinic',
        // 点货架的上半截（MAP-3 以后站的地方就在货架正南：点下层会点在总监身上）
        at: at(
          'clinic',
          () => {
            const s = C.shelf(L);
            return [s[0], s[1] - 0.9];
          },
          1.3,
        ),
        stand: () => C.shelf(L),
        radius: 1.3,
        label: `${L} 架`,
        priority: 3,
        onTap: () => void openShelf(L),
        onUse: () => void openShelf(L),
      }),
    ),
    {
      id: 'clinic:fridge',
      map: 'clinic',
      at: at(
        'clinic',
        // 冰柜门面（站的地方往东 0.5 米）：MAP-3 以后冰柜挨着 C 架，按得太靠里，站在冰柜前动作键会挑成 C 架
        () => {
          const f = C.fridge();
          return [f[0] + 0.5, f[1]];
        },
        1.1,
      ),
      stand: () => C.fridge(),
      radius: 1.6,
      label: '冰柜',
      priority: 3,
      onTap: () => void holdItem('icecover'),
      onUse: () => void holdItem('icecover'),
    },
    {
      id: 'clinic:pump',
      map: 'clinic',
      // 打气筒的把手那头（站的地方往东 0.5 米、1 米高）：挂在器材库东墙上，室内镜头夹着它常在屏幕右边沿上，
      // 点的那一点往里收一点；站到跟前动作键就是它
      at: () => {
        const p = C.pump();
        return W('clinic', [p[0] + 0.5, p[1]], 1.0);
      },
      stand: () => C.pump(),
      radius: 1.6,
      label: '打气筒',
      priority: 3,
      onTap: () => void holdItem('pump'),
      onUse: () => void holdItem('pump'),
    },
    {
      id: 'clinic:board',
      map: 'clinic',
      at: at('clinic', C.board, 1.3),
      radius: 1.3,
      label: '黑板',
      priority: 3,
      onTap: () => void openBoard(),
      onUse: () => void openBoard(),
    },
    {
      id: 'clinic:bank',
      map: 'clinic',
      at: () => W('clinic', C.desk(), 1.0).add(new THREE.Vector3(0, 0, 1.0)),
      stand: () => {
        const d = C.desk();
        return [d[0], d[1] + 1.6];
      },
      radius: 1.8,
      label: '存支票',
      priority: 3,
      onTap: () => void bank(),
      onUse: () => void bank(),
    },
    {
      id: 'clinic:treadmill',
      map: 'clinic',
      at: at('clinic', C.treadStand, 0.9),
      radius: 1.6,
      priority: 3,
      label: '跑步机',
      when: () => true,
      canUse: () => pending?.kind === 'fit',
      onTap: () => void (pending?.kind === 'fit' && runTest('fit')),
      onUse: () => void runTest('fit'),
    },
    {
      id: 'clinic:stringer',
      map: 'clinic',
      at: at('clinic', C.stringer, 1.0),
      radius: 1.4,
      priority: 3,
      label: '查拍子',
      canUse: () => pending?.kind === 'check',
      onTap: () => void (pending?.kind === 'check' && runTest('check')),
      onUse: () => void runTest('check'),
    },
    {
      id: 'clinic:xray',
      map: 'clinic',
      at: at('clinic', () => spot('clinic', 'xray-panel'), 1.0),
      radius: 1.4,
      priority: 3,
      label: 'X 光',
      when: () => !!slotOf('xray'),
      canUse: () => pending?.kind === 'xray',
      onTap: () => void (pending?.kind === 'xray' && runTest('xray')),
      onUse: () => void runTest('xray'),
    },
    {
      id: 'clinic:kitchen',
      map: 'clinic',
      at: () => {
        const s = slotOf('kitchen');
        const p = s ? (spot(slotMap(s), `slot-${s}-use`) ?? spot(slotMap(s), `slot-${s}`)) : null;
        return p ? W('clinic', p, 1.0) : W('clinic', [0, 0], -50);
      },
      radius: 1.6,
      priority: 3,
      label: '小厨房',
      when: () => !!slotOf('kitchen') && slotOf('kitchen') !== 'c',
      onTap: () => void kitchenRing(),
      onUse: () => void kitchenRing(),
    },
    slotSign('a'),
    slotSign('b'),
    slotSign('c'),
    {
      id: 'clinic:floor2',
      map: 'clinic',
      at: at('clinic', C.stairs, 1.0),
      radius: 1.4,
      priority: 3,
      label: '加盖二楼',
      shortTap: true,
      when: () => CL.rooms(g).floor2 === 'none',
      onTap: () => void openBuild('floor2'),
      onUse: () => void openBuild('floor2'),
    },
    {
      id: 'clinic:cam',
      map: 'yard',
      at: at('yard', () => spot('yard', 'tripod'), 1.2),
      radius: 1.4,
      priority: 3,
      label: '录像',
      canUse: () => pending?.kind === 'video',
      onTap: () => void (pending?.kind === 'video' && runTest('video')),
      onUse: () => void runTest('video'),
    },
  ];
  for (const t of things) t.noMark = true;
  let added: (() => void)[] = [];
  function refreshThings() {
    for (const off of added) off();
    added = [];
    const id = here();
    added = things.filter((t) => t.map === id && (t.when?.() ?? true)).map((t) => play.add(t));
  }
  function onMap(id: string) {
    refreshThings();
    // 门诊楼里：右下没活时动作键整个藏掉（第 3 轮；clubsite/hud/style.ts 的 body.pxh-act-hide）
    document.body.classList.toggle('pxh-act-hide', isMap(id));
    if (!isMap(id)) return;
    // 进图时：场景里的人按纯层的状态摆好（不在的时候来的、走的）
    for (const k of [...pts.keys()]) if (k.startsWith('out:')) drop(k);
    sync();
    for (const p of pts.values()) if (p.mode === 'walk' && p.path.length) finishWalk(p);
    // 后院：看他打球 / 上课时镜头拉远（约 11 米，用户 2026-11-29：看整片场的活拉远）
    host.camera(id === 'yard' ? 11 : null, 'clinic:yard');
  }
  host.onMap(onMap);

  // ── 回家睡觉：正门出去 → 黑幕 + "第 N 天" → 纯层 sleep → 日钟马上拨过去（sim.md 第 6 条）→ 第二天早上在 start 醒来 ──
  let sleeping = false;
  const veil = document.createElement('div');
  veil.className = 'cl-night';
  veil.innerHTML = '<b></b>';
  const veilCss = document.createElement('style');
  veilCss.textContent =
    '.cl-night{position:fixed;inset:0;z-index:60;background:#0b0a12;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .45s steps(5,end)}' +
    '.cl-night.on{opacity:1;pointer-events:auto}' +
    '.cl-night b{font:400 32px/40px "TD Pixel 12",system-ui;color:#fff6e6;letter-spacing:2px;opacity:0;transition:opacity .3s steps(3,end)}' +
    '.cl-night.txt b{opacity:1}';
  document.head.appendChild(veilCss);
  document.body.appendChild(veil);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function goHome() {
    if (sleeping) return;
    sleeping = true;
    usedItem();
    host.kit2.ringClose();
    veil.classList.add('on');
    await wait(500);
    // 睡一觉：纯层先收盘（还在的人走了、今天的账结一次）、再天亮（开张、排今天的人）
    const r = CL.sleep(g);
    // 马上把日钟拨到它返回的时刻：不然下一帧按旧日钟喂 setClock 会被当成"往回跳"、再天亮一次
    host.day.total = (r.day - 1) * 24 + r.minute / 60;
    pending = null;
    for (const k of [...pts.keys()]) if (!k.startsWith('rc:')) drop(k);
    seatOf.clear();
    vista.enter('clinic', '');
    toStart();
    applyRooms();
    sync();
    (veil.firstElementChild as HTMLElement).textContent = dayTitle(r.day);
    veil.classList.add('txt');
    await wait(1400);
    veil.classList.remove('txt');
    await wait(300);
    veil.classList.remove('on');
    await wait(450);
    sleeping = false;
    flushGone();
  }
  hooks?.onHome(() => void goHome());

  // ── 事件 ──
  const nudge = (who: unknown, favor: unknown, line: string) => {
    if (typeof who === 'string' && typeof favor === 'number' && favor) host.cast?.nudge(who, favor, line);
  };
  g.on('*', (e) => {
    if (e.f !== 'clinic') return;
    const d = e.data ?? {};
    switch (e.type) {
      case 'left':
      case 'handover':
      case 'urgent':
      case 'aid':
      case 'urgent-done':
      case 'urgent-lost':
        later(sync, 0);
        break;
      case 'build':
      case 'built':
      case 'wake':
        later(applyRooms, 0);
        break;
      case 'wait-room': {
        // 缺房间（SIM-2 / SIM-3）：他留一句走掉（他可能已经在往外走：找得到就让他说）。手术室 / 影像室说"等你们……了我再来"，
        // 小厨房 / 安静室说"要是有个……的地方就好了"
        const who = d.who as string;
        const p = [...pts.values()].find((q) => q.who === who);
        const room = d.room as string;
        if (p) later(() => sayLong(p.obj, TXT.waitFor(room), 'wait'), 1900);
        break;
      }
      case 'arrive':
      case 'queue':
        later(sync, 0);
        break;
      case 'gone': {
        // 去别家了（SIM-3：第三次又犯 / 一连两天约不上；天亮排人时发）：世界里演他在大堂门口摆摆手走开（醒来以后），
        // 老教练下回见到总监时说一句传闻式的话；不弹字、不写数
        const who = d.who as string;
        if (typeof who === 'string') {
          goneQ.push(who);
          rumors.push(who);
          if (!sleeping) flushGone();
        }
        break;
      }
      case 'need': {
        // 治不了：没片子 / 今天开过一台了 → 外科医生；后院有人在上课 → 老教练
        const need = d.need as 'film' | 'bed' | 'yard';
        if (need === 'yard') daleSay(TXT.need.yard);
        else surgeonSay(TXT.need[need]);
        break;
      }
      case 'discharge': {
        // 昨晚在恢复床上躺着的：早上出院，下楼走
        const k = `rc:${d.who as string}`;
        const p = pts.get(k);
        if (p) {
          if (p.map === here()) sayLong(p.obj, TXT.discharge, 'happy');
          rekey(p, `out:${k}`);
          leave(p.key);
        }
        break;
      }
      case 'better': {
        const who = d.who as string;
        const key = `ty:${who}`;
        thanks.set(key, { who, case: d.case as string });
        // 他来道谢：从正门走进来，在大堂候诊那儿等你（"!"，来访）
        const p = spawn(key, who, 'clinic', C.door());
        const w = C.wait(5);
        walk(p, [w[0] + 2.2, w[1] + 1.3], { yaw: Math.PI });
        host.visits.push({
          id: `clinic:${key}`,
          who: p.obj,
          f: 'clinic',
          icon: '!',
          expires: 240,
          open: () => thank(key),
        });
        break;
      }
      case 'tier': {
        const tier = d.tier as number;
        host.visits.push({
          id: `clinic:tier:${tier}`,
          who: dale ?? host.director,
          f: 'clinic',
          icon: '!',
          expires: 600,
          open: () => {
            daleSay(tier >= 2 ? TXT.tier2 : TXT.tier1);
            host.done(tier >= 2 ? '老教练的工牌' : '老教练的秒表', 0, { icon: tier >= 2 ? 'cl-badge' : 'cl-watch' });
          },
        });
        break;
      }
    }
    if (
      e.type === 'give' ||
      e.type === 'better' ||
      e.type === 'comeback' ||
      e.type === 'left' ||
      e.type === 'home' ||
      e.type === 'urgent-done' ||
      e.type === 'return'
    )
      nudge(d.who, d.favor, e.type);
  });

  // ── 说话框（第 2 轮）：门诊三张图上只有门诊里的人说话进框——病人 / 复诊的 / 外科医生 > 老教练、前台、管器材的 > 路人（不进框）。
  //    地上一点、东西、总监自己（没有说话的人）也不进框；系统提示走 hint()。别的图照旧（优先级 0）
  host.kit2.setTalkGate((at) => {
    if (!isMap(here())) return 0;
    const o = at as THREE.Object3D;
    if (!o?.isObject3D) return null;
    if (o === surgeon) return 3;
    for (const p of pts.values()) if (p.obj === o) return 3;
    if (o === dale || o === clerk || keeperSet.has(o)) return 2;
    return null;
  });

  // ── 叫号（第 2 轮）：病人进门时一声铃 + 诊室门口的地亮一下 + 叫号牌跳一下（屏上看得见）──
  let actx: AudioContext | null = null;
  function bell() {
    if (host.params.get('mute') === '1') return;
    try {
      actx ??= new AudioContext();
      if (actx.state === 'suspended') void actx.resume();
      const t = actx.currentTime;
      // 叮——咚（两声三角波）
      for (const [f, d] of [
        [1318.5, 0],
        [987.8, 0.18],
      ] as const) {
        const osc = actx.createOscillator();
        const gn = actx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        gn.gain.setValueAtTime(0.0001, t + d);
        gn.gain.exponentialRampToValueAtTime(0.16, t + d + 0.01);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.7);
        osc.connect(gn).connect(actx.destination);
        osc.start(t + d);
        osc.stop(t + d + 0.75);
      }
    } catch {
      // 没有声音（没有 AudioContext）：只亮
    }
  }
  // 门里那一块地亮黄（实心、一闪一闪：像素画里不用半透明）
  const doorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.4).rotateX(-Math.PI / 2),
    ctx.mat('clothWhite', { ramp: [0xfff4a8, 0xffe070, 0xffcf48], lightUp: 1, bands: [-2, -1.5], edge: 0 }),
  );
  ctx.mats.prepare(doorGlow, { cast: false });
  doorGlow.name = 'clinic-door-glow';
  doorGlow.visible = false;
  B.clinic.root.add(doorGlow);
  let callT = -1;
  let callN = 0;
  const boardScale = callBoard?.scale.x ?? 1;
  function callFx() {
    bell();
    callT = 0;
    callN++;
    // 门口那一块：诊室门（大堂这一侧，门洞往北一点 = 门里）
    const d = C.examDoor();
    // 门里（诊室这一侧）：门口外站着总监，亮在他脚下会被他挡住
    doorGlow.position.set(d[0], B.clinic.groundAt(d[0], d[1] - 2.0) + 0.015, d[1] - 2.0);
  }
  /** 每帧：门口亮三下（2 秒）、叫号牌跳一下 */
  function callTick(dt: number) {
    if (callT < 0) return;
    callT += dt;
    const k = callT / 2;
    // 亮三下（每下 0.4 秒亮、0.27 秒灭）
    doorGlow.visible = k < 1 && callT % 0.67 < 0.4;
    if (callBoard)
      callBoard.scale.setScalar(boardScale * (callT < 0.5 ? 1 + Math.sin((callT / 0.5) * Math.PI) * 0.15 : 1));
    if (k >= 1) callT = -1;
  }

  // ── 开局 / 醒来站在诊室门口（第 2 轮）：MAP-3 把 start 挪到诊室门口以后这段不动（start 离诊室门 4 米内就照它）──
  function toStart() {
    if (here() !== 'clinic' || host.params.has('at')) return;
    const s0 = spot('clinic', 'start');
    const d = C.examDoor();
    if (s0 && Math.hypot(s0[0] - d[0], s0[1] - d[1]) < 4) return;
    play.teleport(d[0] + B.clinic.ox, d[1], Math.PI);
  }

  // ── 钟（第 2 轮）：开着一幕 / 特写时钟停；22:00 还没回家 = 自动收盘睡觉 ──
  let frozenSpeed: number | null = null;
  function clockTick() {
    const busy = isMap(here()) && (host.staged() || host.kit2.closeupOpen());
    if (busy && frozenSpeed === null) {
      frozenSpeed = host.day.speed;
      host.day.speed = 0;
    } else if (!busy && frozenSpeed !== null) {
      host.day.speed = frozenSpeed;
      frozenSpeed = null;
    }
  }
  /** 22:00 还在门诊楼里（或者过了半夜）：自己回家睡觉 */
  const LATE = 22 * 60;
  function lateCheck() {
    if (sleeping || !isMap(here()) || host.staged() || host.kit2.closeupOpen()) return;
    const m = g.s.clock.minute;
    if (m >= LATE || m < 5 * 60) void goHome();
  }

  // ── 收盘（第 2 轮，clinic.md 第 3 节）：不弹满屏发票。门诊关门时前台说一句；柜台上那一叠支票有多厚 = 还没存的有几张 ──
  let closeSaid = -1;
  function closeCheck() {
    const day = g.s.clock.day;
    if (closeSaid === day || !CL.dayOver(g)) return;
    closeSaid = day;
    if (here() !== 'clinic') return;
    const n = CL.cheques(g).filter((c) => c.day === day).length;
    clerkSay(n ? TXT.closeSome(n) : TXT.closeNone);
  }
  const stack = new THREE.Group();
  stack.name = 'clinic-cheque-stack';
  B.clinic.root.add(stack);
  const chequeMat = ctx.mat('clothWhite', { ramp: [0xf6fff0, 0xd8ecd0, 0x7a9a86], bands: [-2, -1.5], edge: 0.6 });
  let stackN = -1;
  let stackY: number | null = null;
  /** 柜台上的支票一叠：一张 1.2 厘米（夸张一点，三四张就看得出厚），最多 30 张 */
  function stackTick() {
    const n = Math.min(30, CL.cheques(g).length);
    if (n === stackN) return;
    stackN = n;
    if (stackY === null) {
      const counter = placed('clinic', 'lobby:counter');
      stackY = counter ? new THREE.Box3().setFromObject(counter).max.y : 1.0;
    }
    stack.clear();
    const d = C.desk();
    stack.position.set(d[0] + 0.45, stackY + 0.002, d[1] + 0.75);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.011, 0.13), chequeMat);
      m.position.set(((i * 37) % 5) * 0.006 - 0.012, i * 0.012 + 0.0055, ((i * 13) % 3) * 0.006 - 0.006);
      m.rotation.y = (((i * 29) % 7) - 3) * 0.04;
      ctx.mats.prepare(m, { cast: false });
      stack.add(m);
    }
  }

  // ── 每个模拟步：走路（固定步长，帧慢了也照样走到）；每帧：姿势、标记 ──
  function finishWalk(p: Pt) {
    const to = p.path[p.path.length - 1];
    place(p, to, p.rest);
    const fn = p.after;
    p.after = undefined;
    fn?.();
  }
  let t0 = 0;
  let ruleT = 0;
  host.onStep((dt) => {
    for (const p of [...pts.values()]) {
      if (p.mode !== 'walk' || !p.path.length) continue;
      // 不在总监这张图上的：直接到（跨图的路接着走）
      if (p.map !== here()) {
        finishWalk(p);
        continue;
      }
      const [tx, tz] = p.path[0];
      const o = p.obj.position;
      const dx = tx - o.x;
      const dz = tz - o.z;
      const dd = Math.hypot(dx, dz);
      const step = p.speed * dt;
      p.ph = (p.ph + dt / 0.9) % 1;
      if (dd <= step) {
        o.x = tx;
        o.z = tz;
        p.path.shift();
        if (!p.path.length) {
          place(p, [tx, tz], p.rest);
          const fn = p.after;
          p.after = undefined;
          fn?.();
        }
        continue;
      }
      o.x += (dx / dd) * step;
      o.z += (dz / dd) * step;
      o.y = B[p.map].groundAt(o.x, o.z);
      p.obj.rotation.y = Math.atan2(dx, dz);
    }
    lateCheck();
    ruleT -= dt;
    if (ruleT <= 0) {
      ruleT = 0.5;
      closeCheck();
      stackTick();
      const s = play.state();
      // 有病人（或急的）时走到器材库窗口 / 门口跟前：管器材的人自己招呼一句"去拿你要的"
      if (here() === 'clinic' && (CL.visit(g) || CL.urgent(g)) && greeted !== storeKey()) {
        const w = C.storeWin();
        if (Math.hypot(s.x - w[0], s.z - w[1]) < 2.2) windowTalk();
      }
      // 去别家的人（SIM-3 的 gone）：第一次走到老教练跟前，他说一句传闻（一次一位）
      if (
        dale &&
        rumors.length &&
        here() === 'clinic' &&
        !host.staged() &&
        Math.hypot(s.x - dale.position.x - B.clinic.ox, s.z - dale.position.z) < 6
      ) {
        const w = rumors.shift() as string;
        daleSay(TXT.goneRumor(nameZh(w)));
      }
      // 规则只说一次：第一次走到老教练跟前（8 米内），他当面一句
      if (
        dale &&
        here() === 'clinic' &&
        !st().told &&
        Math.hypot(s.x - dale.position.x, s.z - dale.position.z) < 8 &&
        CL.tell(g)
      )
        sayLong(dale, TXT.rule, 's6-lesson');
      // 演员表换天时会清掉人身上的 castId、重新随机选角换装：门诊的人一直是他自己
      for (const p of pts.values()) {
        const ud = p.obj.userData;
        if (ud.castId !== p.who) {
          ud.castId = p.who;
          ud.castDressed = p.who;
        }
      }
      // 老教练、外科医生（手术服）、前台也一样
      for (const [o, id] of [
        [dale, 'dale'],
        [surgeon, 'gloria'],
        [clerk, 'bryce'],
      ] as const)
        if (o && o.userData.castId !== id) {
          o.userData.castId = id;
          o.userData.castDressed = id;
        }
    }
  });
  host.onFrame((dt) => {
    t0 += dt;
    clockTick();
    callTick(dt);
    for (const p of pts.values()) {
      if (p.map !== here()) continue;
      if (p.mode === 'walk' && p.path.length) {
        p.obj.rotation.z = p.limp ? Math.sin(p.ph * Math.PI * 2) * 0.12 : 0;
        p.obj.userData.pose?.('walk', p.ph);
      } else p.obj.userData.update?.(dt, t0);
    }
    dale?.userData.update?.(dt, t0);
    surgeon?.userData.update?.(dt, t0);
    marks();
  });

  // ── 开局 / 读档：楼按存档摆、人按状态摆；新开一局第 1 天从早上 8 点起（WAKE，不是 6:30） ──
  if (!host.params.has('hour') && g.s.clock.day === 1 && g.s.clock.minute < CL.WAKE) host.day.setHour(CL.WAKE / 60);
  applyRooms();
  onMap(here());
  toStart();

  // 调试钩子（场景脚本用）：病人、东西在屏幕上哪、手里拿着什么；跳天、直接建房
  const scr = (v: THREE.Vector3) => play.project(v, innerWidth, innerHeight);
  const objOf = (name: string): THREE.Object3D | null => {
    const s = st();
    if (name === 'visit') return s.visit ? (ptOf(s.visit.n)?.obj ?? null) : null;
    if (name === 'urgent') return s.urgent ? (pts.get(`ug:${s.urgent.n}`)?.obj ?? null) : null;
    if (name === 'dale') return dale;
    if (name === 'surgeon') return surgeon;
    return pts.get(name)?.obj ?? null;
  };
  (window as unknown as Record<string, unknown>).__clinic = {
    s: () => st(),
    spawn: (who: string, cs: string) => CL.spawnVisit(g, { who, case: cs }),
    urgent: (who: string) => CL.spawnUrgent(g, { who, kind: 'flat' }),
    held: () => held(),
    hold: (it: CL.Item) => holdItem(it),
    /** 某个人 / 东西在屏幕上哪（visit / urgent / dale / surgeon / 人的 key / 互动点 id）；不在这张图上 = null */
    where(name: string) {
      const o = objOf(name);
      if (o) {
        const p = [...pts.values()].find((q) => q.obj === o);
        if (p && p.map !== here()) return null;
        const q = o.getWorldPosition(new THREE.Vector3());
        return { ...scr(q.clone().setY(q.y + 1.0)), walking: p?.mode === 'walk', map: p?.map ?? here() };
      }
      const t = things.find((x) => x.id === name);
      return t && t.map === here() ? scr(t.at()) : null;
    },
    /** 某个人 / 互动点的世界坐标 [x, z]（脚本点地面走过去用） */
    target(name: string): V2 | null {
      const o = objOf(name);
      if (o) {
        const q = o.getWorldPosition(new THREE.Vector3());
        return [q.x, q.z];
      }
      const t = things.find((x) => x.id === name);
      if (!t) return null;
      // 给了"站哪"的（货架、冰柜、前台）：走到站的地方，不是东西本身（东西在墙边、柜台后面，走不到）
      const s = t.stand?.();
      if (s) return [s[0] + B[t.map].ox, s[1]];
      const q = t.at();
      return [q.x, q.z];
    },
    /** 锚点在屏幕上哪（'<图>:<站位>'，只在总监在的那张图上） */
    spot(name: string) {
      const [m, id] = name.split(':');
      if (!isMap(m) || m !== here()) return null;
      const p = spot(m, id);
      return p ? scr(W(m, p, 0)) : null;
    },
    /** 这张图上点得到的东西和人在屏幕上哪（脚本按住走路时手指让开它们，免得按住变成点了它） */
    hot() {
      const out: { x: number; y: number }[] = [];
      for (const t of things) if (t.map === here() && (t.when?.() ?? true)) out.push(scr(t.at()));
      for (const p of pts.values())
        if (p.map === here()) {
          const q = p.obj.getWorldPosition(new THREE.Vector3());
          out.push(scr(q.setY(q.y + 1.0)));
        }
      for (const o of [dale, surgeon])
        if (o?.parent?.visible) {
          const q = o.getWorldPosition(new THREE.Vector3());
          out.push(scr(q.setY(q.y + 1.0)));
        }
      return out;
    },
    /** 互动点动作键上的字（脚本对动作键用） */
    label: (name: string) => {
      const l = things.find((x) => x.id === name)?.label;
      return typeof l === 'string' ? l : null;
    },
    /** 锚点的世界坐标 [x, z]（'<图>:<站位>'；三张图叠在同一块坐标上） */
    at(name: string): V2 | null {
      const [m, id] = name.split(':');
      return isMap(m) ? spot(m, id) : null;
    },
    pool: () => CL.patientPool(),
    plan: () => CL.dayPlan(g),
    /** 脚本：不要自己来的新人、急病人（挑好病例一位一位地来；回来的人照来） */
    calm() {
      st().next = 1e12;
      st().urgentAt = 0;
    },
    /** 调试：直接给现在这位（不走那一幕） */
    treat(cure: CL.CureId, ok?: boolean) {
      const v = CL.visit(g);
      if (v) given(v.n, cure, null, ok === undefined ? {} : { ok });
    },
    look: () => void look(),
    /** 调试：跳天（同走出正门：收盘、睡觉、第二天 8 点在 start 醒来） */
    sleep: () => goHome(),
    /** 调试：直接建房（扣钱，同点待建牌付钱）；now = 马上开张（不等第二天早上） */
    build(slot: CL.Slot | 'floor2', kind?: CL.RoomKind, now = false) {
      const r = slot === 'floor2' ? CL.buildFloor2(g) : CL.buildRoom(g, slot, kind ?? 'xray');
      if (r.ok && now) {
        const b = CL.rooms(g) as CL.BuildState;
        if (slot === 'floor2') b.floor2Opens = g.s.clock.day;
        else b.slots[slot].opens = g.s.clock.day;
        CL.openBuilt(g);
      }
      return r;
    },
    /** 调试：在建的马上开张 */
    openNow() {
      const b = CL.rooms(g) as CL.BuildState;
      if (b.floor2 === 'building') b.floor2Opens = g.s.clock.day;
      for (const s of CL.SLOTS) if (b.slots[s].show === 'building') b.slots[s].opens = g.s.clock.day;
      CL.openBuilt(g);
    },
    /** 调试：约好回来的人提前到明天（场景脚本三天里演完"复诊 / 又犯了"；纯层按 2–6 天排） */
    soon(who?: string) {
      const tomorrow = g.s.clock.day + 1;
      for (const r of st().returns) if (!who || r.who === who) r.day = Math.min(r.day, tomorrow);
      // 他明天还要来道谢（给对了的见分晓）：那会儿算"忙着"，明天排不进去——道谢也提前到现在
      const now = CL.nowAbs(g);
      for (const o of st().outcomes) if (!who || o.who === who) o.due = Math.min(o.due, now);
      return st().returns.map((r) => ({ who: r.who, why: r.why, day: r.day }));
    },
    /** 调试：给钱（俱乐部的账，记一笔"调试"） */
    cash(n: number) {
      g.earn('core', 'debug', '调试', n);
      return g.s.cash;
    },
    pending: () => pending,
    films: () => films.size,
    pts: () =>
      [...pts.values()].map((p) => ({
        key: p.key,
        who: p.who,
        map: p.map,
        mode: p.mode,
        x: +p.obj.position.x.toFixed(1),
        z: +p.obj.position.z.toFixed(1),
      })),
    seats: () => Object.fromEntries(seatOf),
    room: (kind: CL.RoomKind) => slotOf(kind),
    /** 第 2 轮：急的那位在世界里是不是扁的（纸片人） */
    flat: () => {
      const u = st().urgent;
      const p = u ? pts.get(`ug:${u.n}`) : null;
      return p ? !!p.obj.userData.flat : null;
    },
    /** 叫号：叫过几次、门口那块现在亮不亮 */
    call: () => ({ n: callN, lit: callT >= 0 }),
    /** 第 3 轮：去别家的人在门口摆过几次手；回头客记下的 fed / worn（按人） */
    gone: () => goneN,
    /** 调试：演一次"去别家了"（门口进来、朝总监摆手、走掉） */
    wave: (who: string) => goneWave(who),
    rumors: () => rumors.slice(),
    /** 柜台上那一叠支票有几张 */
    stack: () => stack.children.length,
    /** 钟是不是停着（开着一幕 / 特写） */
    frozen: () => frozenSpeed !== null,
    /** 总监离在看的那位多远（dx 东西、dz 南北；正南挡着他 = |dx| 小、dz > 0） */
    side() {
      const v = st().visit;
      const p = v ? ptOf(v.n) : null;
      if (!p || p.map !== here()) return null;
      const q = p.obj.getWorldPosition(new THREE.Vector3());
      const s = play.state();
      return { dx: +(s.x - q.x).toFixed(2), dz: +(s.z - q.z).toFixed(2) };
    },
  };
}
