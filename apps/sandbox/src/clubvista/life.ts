// 分图里的人和总监的活（第三轮 · 人和活）。按图的数据驱动：读每张图摆的人（MapDef.props 里的 player / coach / kid / umpire……）
// 和摆件（前台、咖啡车、饮水点、长椅、接驳车、后门），不认图的 id —— 新加的图自动有人、有活。
//
//   人位：摆在图上的每个人对上演员表里这张图的场景（text.ts 的 CAST_SCENE）的一个人位（clubsite/cast/slots.ts），
//         名字写成 'slot:<人位>'（clubsite/castui 的绑定认它）→ 分图和内场同一个地方是同一批人。
//   来去：clubsite/life/maplife.ts。摆着的人 = 有固定位置的（到点从出口 / 接驳车 / 后门进来，走到位置上，到点走）；
//         摆成 walk 姿势的、站在柜台 / 咖啡车前面排队的 = 路过的（进来 → 排队 → 歇一会儿 → 走）；另外按人位表补几个路过的。
//   兴趣点：前台（排队签到）、咖啡车（排队、拿一杯走）、饮水点、空着的长椅。
//   活（chores.ts 式的互动点，照内场的做法：直接点场景里的东西 / 右下动作键，不开菜单）：
//         有接驳车和前台的图 —— 帮刚下车的客人把行李推到前台；有桌椅的图 —— 收客人留下的空杯。
//   找总监的人（clubsite/cast/presence.ts 的 seekersNow）：头上一个"！"，当面搭上话就算接上了。
// 随机只用种子哈希（决定画面：谁带行李、杯子放哪）；钱和好感的数在 clubsite/cast 里算。
import * as THREE from 'three';
import {
  CAST,
  type CastState,
  declareMap,
  earn,
  expireSeeks,
  guessRole,
  isFixedRole,
  type MapSlot,
  matchScore,
  matchWindows,
  memOf,
  type PersonKind,
  resolveSeek,
  type SceneId,
  SEEK_MISS,
  SEEK_REWARD,
  SLOT_TABLE,
  seekersNow,
  setClock,
  slotInfo,
  VISTA_SLOTS,
  visitWindows,
} from '../clubsite/cast';
import { hashOf, mulberry32 } from '../clubsite/cast/rng';
import type { Gain, Who } from '../clubsite/hud';
import {
  createMapLife,
  type LifeActor,
  type LifeEvent,
  type LifeGate,
  type LifePerson,
  type LifePoi,
  type LifeSpot,
  type MapLife,
} from '../clubsite/life/maplife';
import type { Play } from '../clubsite/play';
import type { BuiltMap, Kit } from './build';
import { mountChores } from './chores';
import { type LifeTextKey, lt } from './life-text';
import type { Prop } from './mapdef';
import { CAST_EXTRA, CAST_SCENE } from './text';

type V2 = [number, number];

/** 干完的活 → 进账那一行最前面的图标（同动作键上的图标） */
const DONE_ICON: Partial<Record<LifeTextKey, Gain['icon']>> = {
  ballsDone: 'ball',
  machineDone: 'ball',
  hopperDone: 'ball',
  netDone: 'wrench',
  sweepDone: 'broom',
  waterDone: 'can',
  towelDone: 'box',
  cupDone: 'cup',
  luggageDone: 'box',
  greetDone: 'talk',
  binDone: 'broom',
  trayDone: 'cup',
  stockDone: 'box',
  tacoDone: 'hand',

  boxesDone: 'box',
  tillDone: 'coin',
  safeDone: 'key',
  umbrellaDone: 'wrench',
  gymTowelDone: 'box',
  rackDone: 'hand',
  treadmillDone: 'wrench',
};

/** 本地偏移按摆件的朝向转到图上（rotation.y = r：本地 +z → (sin r, cos r)） */
function off(pr: Prop, dx: number, dz: number): V2 {
  const r = pr.r ?? 0;
  const s = pr.s ?? 1;
  return [pr.x + (dx * Math.cos(r) + dz * Math.sin(r)) * s, pr.z + (-dx * Math.sin(r) + dz * Math.cos(r)) * s];
}

/** 每张图最多补几个路过的人（人位表里这个场景剩下的位置） */
const EXTRA = 6;
/**
 * 人位的提示（按摆的位置和姿势认，不按第几个）：前台后面的教练 = 前台接待；公交站 / 候车亭边的 = 坐接驳车的客人；
 * 中心球场高椅上的 = 主裁判，场上拿拍的 = 两个球员。别的按种类在人位表里顺着挑。
 */
function hintOf(
  pr: Prop,
  kind: PersonKind,
  scene: SceneId,
  props: readonly Prop[],
  used: Set<string>,
): string | undefined {
  const near = (a: string, r: number) => props.some((q) => q.a === a && Math.hypot(q.x - pr.x, q.z - pr.z) < r);
  if (kind === 'coach' && near('front-desk', 2.5)) return 'desk-clerk';
  if (kind === 'player' && (near('bus-shelter', 3.2) || near('stop-pole', 3.5)))
    return used.has('bus-1') ? 'bus-2' : 'bus-1';
  if (scene === 'clubfood' && kind === 'player') {
    // 餐车院子：车里（站在车地板上）、小推车边上的人 = 那一家的摊主
    const V: [string, string, boolean][] = [
      ['food:coffee', 'vendor-coffee', true],
      ['food:taco', 'vendor-taco', true],
      ['food:pizza', 'vendor-pizza', true],
      ['food:burger', 'vendor-burger', true],
      ['food:agua', 'vendor-agua', false],
      ['food:paletas', 'vendor-paleta', false],
      ['food:boba', 'vendor-boba', false],
      ['food:churros', 'vendor-churro', false],
    ];
    for (const [a, slot, inside] of V)
      if (!used.has(slot) && (inside ? (pr.y ?? 0) > 0.5 && near(a, 2.6) : near(a, 1.3))) return slot;
  }
  // 停车场（到达图下半屏，clubpark 的人）：代客亭边站着的 = 代客泊车
  if (scene === 'clubpark' && kind === 'player' && near('arrive:valet-booth', 4.5)) return '#0';
  if (scene === 'clubstadium') {
    if (kind === 'umpire' && (pr.seat?.[0] ?? 0) > 1) return 'umpire';
    if (kind === 'player' && pr.prop === 'racket' && (pr.pose === 'serve' || pr.pose === 'ready'))
      return used.has('player-a') ? 'player-b' : 'player-a';
  }
  return undefined;
}

interface Prepared {
  map: BuiltMap;
  scene: SceneId;
  /** scene = 这个人按哪个场景选角（多半是 Prepared.scene；一张图上另外的场景见 text.ts 的 CAST_EXTRA） */
  people: {
    obj: THREE.Object3D;
    slot: string;
    kind: PersonKind;
    home: LifeSpot | null;
    staff: boolean;
    scene: SceneId;
  }[];
  pois: LifePoi[];
  gates: LifeGate[];
  /** 桌子（杯子放桌上） */
  tables: V2[];
  desk: V2 | null;
  shuttle: LifeGate | null;
}

const isPerson = (o: THREE.Object3D) => !!(o.userData.pose && o.userData.setProp);

/**
 * 建好图以后、建导航以前调：给人起人位的名字、把人从静态挡路里拿掉（他们会走）、补路过的人、找兴趣点和出入口。
 */
export function prepareLife(built: readonly BuiltMap[], kit: Kit): Prepared[] {
  // 用掉的人位按场景记、几张图共用（会所三层都是 clubhouse，练习场和青训场都是 clubcourts）：同一个人位只出在一张图上，
  // 同一个人同一时刻只在一个地方（演员表的不变式：一个人一天只占一个人位）
  const usedOf = new Map<SceneId, Set<string>>();
  const fallbackOf = new Map<SceneId, number>();
  const ALL_ROWS = [...SLOT_TABLE, ...VISTA_SLOTS];
  const rowsOf = (sc: SceneId) => ALL_ROWS.filter((s) => s.scene === sc);
  return built.map((b) => {
    const scene = CAST_SCENE[b.def.id] ?? ('clubplaza' as SceneId);
    const rows = rowsOf(scene);
    const extras = (CAST_EXTRA[b.def.id] ?? []).map((e) => ({ ...e, rows: rowsOf(e.scene) }));
    const usedIn = (sc: SceneId) => {
      let u = usedOf.get(sc);
      if (!u) usedOf.set(sc, (u = new Set()));
      return u;
    };
    const used = usedIn(scene);
    /** 这个场景里还有没有 kind 能坐的空人位（提示的那个 / 按种类顺着挑） */
    const freeRow = (sc: SceneId, rs: typeof rows, kind: PersonKind, hint?: string) => {
      const u = usedIn(sc);
      if (hint && !u.has(hint) && rs.some((r) => r.slot === hint)) return hint;
      // 普通人（player）不顶员工、球员的位置；别的种类（教练、裁判、球童）就是冲着那些位置去的
      return rs.find((r) => r.kind === kind && !u.has(r.slot) && (kind !== 'player' || !isFixedRole(r.role)))?.slot;
    };
    const takeIn = (sc: SceneId, rs: typeof rows, kind: PersonKind, hint?: string): string => {
      const u = usedIn(sc);
      let slot = freeRow(sc, rs, kind, hint);
      if (!slot) {
        const n = fallbackOf.get(sc) ?? 0;
        fallbackOf.set(sc, n + 1);
        slot = `v-${kind}-${n}`;
      }
      u.add(slot);
      return slot;
    };
    const take = (kind: PersonKind, hint?: string): string => takeIn(scene, rows, kind, hint);

    // ── 兴趣点、出入口（先找：排在柜台 / 咖啡车前面的人算路过的） ──
    const pois: LifePoi[] = [];
    const gates: LifeGate[] = [];
    const tables: V2[] = [];
    let desk: V2 | null = null;
    let shuttle: LifeGate | null = null;
    const queueZones: { at: V2; dir: V2 }[] = [];
    b.def.props.forEach((pr, i) => {
      const r = pr.r ?? 0;
      if (pr.a === 'front-desk') {
        // 柜台是 clubdesk 的 L 形（朝东）：客人站在东段外面（本地 2.8, 3.15），队往南排（DESK-VISTA 改；原来 0, 1.55 在柜台里面）
        const at = off(pr, 2.8, 3.15);
        const d = off({ ...pr, x: 0, z: 0 }, 0.1, 0.85);
        desk = at;
        pois.push({
          id: `desk${i}`,
          kind: 'desk',
          spot: { x: at[0], z: at[1], yaw: r - Math.PI / 2, pose: 'idle' },
          sec: [4, 8],
          queue: { dx: d[0], dz: d[1], n: 4 },
        });
        queueZones.push({ at, dir: d });
      } else if (pr.a === 'kiosk') {
        const at = off(pr, -0.3, 1.9);
        const d = off({ ...pr, x: 0, z: 0 }, 0.25, 0.85);
        pois.push({
          id: `kiosk${i}`,
          kind: 'queue',
          spot: { x: at[0], z: at[1], yaw: r + Math.PI, pose: 'idle' },
          sec: [5, 9],
          queue: { dx: d[0], dz: d[1], n: 4 },
          gives: 'cup',
        });
        queueZones.push({ at, dir: d });
      } else if (pr.a === 'water-station') {
        const at = off(pr, 0, 0.8);
        pois.push({
          id: `water${i}`,
          kind: 'drink',
          spot: { x: at[0], z: at[1], yaw: r + Math.PI, pose: 'drinkTap' },
          sec: [4, 7],
        });
      } else if (pr.a === 'bench') {
        for (const dx of [-0.55, 0.55]) {
          const at = off(pr, dx, 0.1);
          pois.push({
            id: `bench${i}${dx < 0 ? 'a' : 'b'}`,
            kind: 'sit',
            spot: { x: at[0], z: at[1], yaw: r, pose: 'sit' },
            sec: [14, 30],
          });
        }
      } else if (pr.a === 'patio-table') tables.push([pr.x, pr.z]);
      else if (pr.a === 'shuttle') {
        // 接驳车停在路上：人从人行道上车门那一侧上下
        shuttle = { id: 'shuttle', x: pr.x - 3.2, z: pr.z - 4.6, weight: 3 };
        gates.push(shuttle);
      } else if (pr.a === 'back-door') gates.push({ id: `door${i}`, x: pr.x, z: pr.z + 1, staff: true });
      else if (pr.a === 'tunnel') gates.push({ id: `tunnel${i}`, x: pr.x, z: pr.z + 2.2, staff: true });
    });
    for (const ex of b.def.exits) gates.push({ id: `exit:${ex.to}`, x: ex.at[0], z: ex.at[1] });

    // ── world 填的站位（MapDef.spots）：rest = 坐 / 歇、watch = 站着看、queue = 排队的队头、door = 进出的门、play = 打球的位置 ──
    // 摆件已经给过的地方（0.8 米以内有兴趣点）不重复；work 是总监干活的地方（chores.ts），不给客人
    const playSpots: LifeSpot[] = [];
    const hasCourt = b.def.courts.length > 0;
    for (const sp of b.def.spots ?? []) {
      const [x, z] = sp.at;
      const yaw = sp.yaw ?? 0;
      if (pois.some((p) => Math.hypot(p.spot.x - x, p.spot.z - z) < 0.8)) continue;
      if (sp.kind === 'rest')
        pois.push({
          id: `spot:${sp.id}`,
          kind: 'sit',
          spot: {
            x,
            z,
            yaw,
            pose: sp.seat !== undefined ? 'sit' : 'idle',
            seat: sp.seat !== undefined ? [sp.seat, 0] : null,
          },
          sec: [14, 30],
        });
      else if (sp.kind === 'watch')
        pois.push({ id: `spot:${sp.id}`, kind: 'look', spot: { x, z, yaw, pose: 'idle' }, sec: [8, 18] });
      else if (sp.kind === 'queue')
        pois.push({
          id: `spot:${sp.id}`,
          kind: 'queue',
          spot: { x, z, yaw, pose: 'idle' },
          sec: [4, 8],
          // 队往背后排（朝 yaw 看，后面的人站在 −朝向 上）
          queue: { dx: -Math.sin(yaw) * 0.85, dz: -Math.cos(yaw) * 0.85, n: 4 },
        });
      else if (sp.kind === 'door') {
        if (!gates.some((g) => Math.hypot(g.x - x, g.z - z) < 3)) gates.push({ id: `door:${sp.id}`, x, z });
      } else if (sp.kind === 'play')
        playSpots.push({ x, z, yaw, pose: hasCourt ? 'ready' : 'idle', prop: hasCourt ? 'racket' : null });
    }

    // ── 摆着的人 ──
    const people: Prepared['people'] = [];
    for (const pl of b.placed) {
      if (!isPerson(pl.obj)) continue;
      const pr = pl.prop;
      const kind = (pl.obj.userData.personKind as PersonKind | undefined) ?? 'player';
      // 这张图上另一个场景的地方（球场街南边的匹克球场、到达图下半屏的停车场）：这个人按那个场景选角 ——
      // 本场景的提示（公交站的客人、柜台里的接待）优先；那个场景没有他这种空人位就还按本场景
      const hint0 = hintOf(pr, kind, scene, b.def.props, used);
      const ex = hint0
        ? undefined
        : extras.find(
            (e) =>
              pr.x >= e.x0 &&
              pr.x <= e.x1 &&
              pr.z >= e.z0 &&
              pr.z <= e.z1 &&
              freeRow(e.scene, e.rows, kind, hintOf(pr, kind, e.scene, b.def.props, usedIn(e.scene))),
          );
      const sc = ex ? ex.scene : scene;
      const slot = ex
        ? takeIn(ex.scene, ex.rows, kind, hintOf(pr, kind, ex.scene, b.def.props, usedIn(ex.scene)))
        : take(kind, hint0);
      pl.obj.name = `slot:${slot}`;
      // 选角认的场景（clubsite/castui/bind.ts：不给 = 这张图的场景）
      if (sc !== scene) pl.obj.userData.castScene = sc;
      const role = slotInfo(sc, slot)?.role ?? guessRole(kind);
      // 摆成走路的、站在柜台 / 咖啡车前面排队的：路过的人（没有固定位置）
      const queued =
        pr.pose === 'idle' &&
        queueZones.some((q) => {
          const dx = pr.x - q.at[0];
          const dz = pr.z - q.at[1];
          const along = dx * q.dir[0] + dz * q.dir[1];
          return along > -0.6 && along < 3.6 && Math.hypot(dx, dz) < 4.2;
        });
      const flow = pr.pose === 'walk' || queued;
      const home: LifeSpot | null = flow
        ? null
        : {
            x: pr.x,
            z: pr.z,
            y: pr.y,
            yaw: pr.r ?? 0,
            pose: pr.pose ?? 'idle',
            prop: pr.prop === undefined ? undefined : pr.prop === 'none' ? null : pr.prop,
            seat: pr.seat ?? null,
            look: pr.look ?? null,
          };
      people.push({ obj: pl.obj, slot, kind, home, staff: isFixedRole(role), scene: sc });
      // 他会走：从静态挡路里拿掉（总监绕着他现在的位置走，world.ts 的 addBlocker）
      if (pr.block !== false) {
        const wx = pr.x + b.ox;
        const k = b.blocked.findIndex((s) =>
          'r' in s && !('a' in s)
            ? Math.abs(s.x - wx) < 0.03 && Math.abs(s.z - pr.z) < 0.03
            : 'x0' in s
              ? wx > s.x0 - 0.05 && wx < s.x1 + 0.05 && pr.z > s.z0 - 0.05 && pr.z < s.z1 + 0.05 && s.x1 - s.x0 < 1.6
              : false,
        );
        if (k >= 0) b.blocked.splice(k, 1);
      }
    }
    // 长椅上已经有人坐的那一头不算空座位
    for (let i = pois.length - 1; i >= 0; i--) {
      const p = pois[i];
      if (p.kind === 'sit' && people.some((q) => q.home && Math.hypot(q.home.x - p.spot.x, q.home.z - p.spot.z) < 0.5))
        pois.splice(i, 1);
    }

    // ── 补人：人位表里这个场景剩下的普通位置。先给 play 站位各一个有固定位置的人（打球的），剩下的当路过的 ──
    const spare = rows.filter(
      (r) => !used.has(r.slot) && !isFixedRole(r.role) && (r.kind === 'player' || r.kind === 'kid'),
    );
    for (const home of playSpots) {
      const i = spare.findIndex((r) => r.kind === 'player');
      if (i < 0) break;
      const row = spare.splice(i, 1)[0];
      used.add(row.slot);
      const obj = kit.makeAsset('player', people.length + 1).obj;
      obj.name = `slot:${row.slot}`;
      obj.visible = false;
      b.root.add(obj);
      obj.traverse((c) => {
        const u = c.userData.update as ((dt: number, t: number) => void) | undefined;
        if (u) b.updaters.push(u);
      });
      people.push({ obj, slot: row.slot, kind: row.kind, home, staff: false, scene });
    }
    // 没有出入口以外的去处（没有柜台、没有座位）的图不补：人进来没事干
    const want = pois.length ? Math.min(EXTRA, spare.length) : Math.min(2, spare.length);
    for (let i = 0; i < want; i++) {
      const row = spare[i];
      used.add(row.slot);
      const obj = kit.makeAsset(row.kind === 'kid' ? 'kid' : 'player', i + 1).obj;
      obj.name = `slot:${row.slot}`;
      obj.visible = false;
      b.root.add(obj);
      obj.traverse((c) => {
        const u = c.userData.update as ((dt: number, t: number) => void) | undefined;
        if (u) b.updaters.push(u);
      });
      people.push({ obj, slot: row.slot, kind: row.kind, home: null, staff: false, scene });
    }

    declareMap(
      b.def.id,
      scene,
      people.filter((p) => p.scene === scene).map((p): MapSlot => ({ slot: p.slot, kind: p.kind, flow: !p.home })),
    );
    return { map: b, scene, people, pois, gates, tables, desk, shuttle };
  });
}

export interface VistaLifeOpts {
  prepared: Prepared[];
  kit: Kit;
  play: Play;
  director: THREE.Object3D;
  /** 现在在哪张图 */
  cur(): BuiltMap;
  /** 游戏时钟：第几天、几分（带小数） */
  clock(): { day: number; minute: number };
  state(): CastState;
  setState(s: CastState): void;
  /** 反馈：钱下面一行"图标 + 数字"（金币 +5、小钟 8、心 +0.3），不写字；who = 跟谁有关（前面带他的小人头） */
  gain(items: Gain[], who?: Who | null, at?: THREE.Vector3 | null): void;
  /** 演员表里的人（id）→ 小人头的颜色（进账那一行前面画他） */
  who?(id: string): Who | null;
  /** 看台坐满 / 空场跟着比赛走（false = 调试里手动切，?crowd=） */
  autoCrowd?: boolean;
  /**
   * 游戏层（clubgame/host-vista.ts，大脚怪 S 档）：活和"找你的人"给的钱记到俱乐部的账上（g.earn），不进演员表的钱。
   * key = 活的那一句（LifeTextKey）或 'seek_<种类>'。不给 = 记进演员表（原来的样子）
   */
  earn?(key: string, money: number): void;
  /** false = 找总监的人头上不画"！"泡（游戏层把他们推进来访队列，由来访画）；默认画 */
  seekBubbles?: boolean;
  /** 游戏层：这张图上这种兴趣点这一刻关着（前台一班时柜台前的队、水站归游戏层）；不给 = 都开着 */
  closed?(map: string, kind: string): boolean;
  /** 游戏层：这张图这一刻有没有"拎行李"的活（前台一班时并进一班：客人自己拖着箱子来排队）；不给 = 有 */
  luggage?(map: string): boolean;
}

/** 这一刻在当前图上找总监的人（游戏层的来访用） */
export interface SeekerNow {
  /** 演员表 id */
  id: string;
  kind: 'reception' | 'complaint' | 'booking';
  /** 他在哪张图 */
  map: string;
  /** 当前图上他的人（不在当前图 / 还没走进来 = null） */
  obj: THREE.Object3D | null;
  /** 他等到几点（当天分钟） */
  until: number;
}

export interface VistaLife {
  step(dt: number): void;
  /** 换到一张图那一刻：按时钟把这张图的人摆好 */
  enter(): void;
  of(id: string): MapLife | undefined;
  debug(): unknown;
  /** 量图工具用（lesstext.mjs）：在总监脚下当作干完一件活（钱进账、钟往前走、反馈照常） */
  testReward(key: LifeTextKey, money: number, minutes?: number): void;
  /** 这一刻在找总监的人（所有图的；当前图上的带 obj） */
  seekers(): SeekerNow[];
  /** 当面接上了这个找总监的人（游戏层的来访开了）：同搭上话 —— 好感、小费、记一笔；他没在找 = false */
  meetSeeker(id: string): boolean;
}

export function mountVistaLife(o: VistaLifeOpts): VistaLife {
  const { play } = o;
  const lives = new Map<string, MapLife>();
  const preps = new Map<string, Prepared>();
  const handlers = new Map<string, ((ev: LifeEvent) => void)[]>();
  const steppers = new Map<string, ((dt: number) => void)[]>();
  /** 换图那一刻要收拾的（没做完的拎行李：客人自己拖走） */
  const onEnter: (() => void)[] = [];
  const done: Record<string, number> = {};

  for (const p of o.prepared) {
    const b = p.map;
    const id = b.def.id;
    preps.set(id, p);
    const nav = {
      findPath: (ax: number, az: number, bx: number, bz: number) => {
        const path = play.nav.findPath(ax + b.ox, az, bx + b.ox, bz);
        return path ? path.map(([x, z]): [number, number] => [x - b.ox, z]) : null;
      },
      height: (x: number, z: number) => play.nav.height(x + b.ox, z),
      nearestFree: (x: number, z: number, r?: number) => {
        const q = play.nav.nearestFree(x + b.ox, z, r);
        return q ? ([q[0] - b.ox, q[1]] as [number, number]) : null;
      },
    };
    const people: LifePerson[] = p.people.map((q) => ({
      obj: q.obj,
      key: q.slot,
      home: q.home,
      staff: q.staff,
      speed: q.kind === 'kid' ? 1.5 : 1.35,
      windows: (day) => visitWindows(CAST.seed, q.scene, q.slot, day, { kind: q.kind, flow: !q.home }),
    }));
    const hs: ((ev: LifeEvent) => void)[] = [];
    handlers.set(id, hs);
    steppers.set(id, []);
    lives.set(
      id,
      createMapLife({
        id,
        seed: CAST.seed,
        people,
        pois: p.pois,
        gates: p.gates,
        nav: () => nav,
        groundAt: b.groundAt,
        clock: o.clock,
        director: o.director,
        wander: [b.def.start.at, ...Object.values(b.def.entries).map((e) => e.at)],
        closed: o.closed ? (poi) => o.closed?.(id, poi.kind) ?? false : undefined,
        on: (ev) => {
          for (const h of hs) h(ev);
        },
      }),
    );
  }

  const curLife = () => lives.get(o.cur().def.id);
  // 总监绕着在场的人走
  play.addBlocker(() => {
    const L = curLife();
    if (!L) return null;
    const ox = o.cur().ox;
    const d = o.director.position;
    // 已经和总监挤在一起的人（他走过来、接驳车一车人围在总监身边）不挡：不然总监被围住走不出来
    return L.circles()
      .map((c) => ({ x: c.x + ox, z: c.z, r: c.r }))
      .filter((c) => Math.hypot(c.x - d.x, c.z - d.z) > c.r + 0.3);
  });

  const count = (k: string) => {
    done[k] = (done[k] ?? 0) + 1;
  };
  /** 干完一件活：钱进账 + 上方一行字 + 原地冒一个数 */
  /**
   * 干完一件活：钱进账、钟往前走 minutes 分钟（活要花时间：这会儿在找你的人可能等不及走了——玩法准则 2 的取舍），
   * 上方一行字（"… +$5 · 8 分钟"）、原地冒 "+$n"
   */
  function reward(key: LifeTextKey, money: number, at: THREE.Vector3, minutes = 0) {
    // 游戏层接着：钱进俱乐部的账（g.earn），演员表只记"今天干了一件"
    let s = earn(o.state(), o.earn ? 0 : money);
    o.earn?.(key, money);
    if (minutes > 0) {
      const abs = (s.day - 1) * 1440 + s.minute + minutes;
      s = setClock(s, Math.floor(abs / 1440) + 1, abs % 1440);
    }
    o.setState(s);
    // 第四轮（让布局说话）：不写整句（"捡回一簇球 +$1 · 3 分钟"），只给 金币 +1 · 小钟 3；干的是什么活画面上看得见
    // 最前面是干的哪件活（球、扫帚、水壶……），干活的地方冒一枚金币
    o.gain(
      [
        { icon: DONE_ICON[key] ?? 'hand', text: '' },
        { icon: 'coin', text: `+${money}` },
        ...(minutes ? [{ icon: 'clock' as const, text: String(minutes) }] : []),
      ],
      null,
      at.clone().setY(at.y + 1),
    );
    count(key);
  }
  function favor(id: string, d: number) {
    const s = o.state();
    const p = CAST.get(id);
    const mem = memOf(s, id, p);
    const f = Math.round(Math.min(10, Math.max(0, mem.favor + d)) * 10) / 10;
    o.setState({ ...s, people: { ...s.people, [id]: { ...mem, favor: f, met: true } } });
  }
  const castIdOf = (a: LifeActor) => a.obj.userData.castId as string | undefined;

  // ── 活一：帮刚下接驳车的客人推行李（有接驳车、有前台的图） ──
  for (const p of o.prepared) {
    if (!p.shuttle || !p.desk) continue;
    const b = p.map;
    const id = b.def.id;
    const deskAt = new THREE.Vector3(p.desk[0] + b.ox, b.groundAt(p.desk[0], p.desk[1]) + 0.9, p.desk[1]);
    let job: { a: LifeActor; item: ReturnType<Play['addItem']>; t: number; taken: boolean } | null = null;
    let serial = 0;
    const rng = mulberry32(hashOf(CAST.seed, 'luggage', id));
    const end = () => {
      if (!job) return;
      play.bubble('luggage', null);
      job = null;
    };
    handlers.get(id)?.push((ev) => {
      if (ev.type !== 'spawn' || ev.gate !== p.shuttle || job || ev.actor.person.home || ev.actor.person.staff) return;
      if (o.cur() !== b || rng() > 0.6) return;
      if (o.luggage && !o.luggage(id)) return;
      const a = ev.actor;
      const obj = o.kit.makeAsset('suitcase', 0).obj;
      b.root.add(obj);
      const item = play.addItem({
        id: `luggage-${serial++}`,
        name: lt('suitcase'),
        obj,
        radius: 1.3,
        carryPose: 'push',
        carrySpeed: 2.2,
        grip: { at: [0, 0.89, -0.12], cart: true },
      });
      // 箱子放在客人靠里（北）的一侧：不贴着马路沿（离马路太近的地方总监站不住）
      item.place(a.x + b.ox + 0.5, a.z - 0.35, 0.3);
      a.hold = true;
      a.obj.userData.pose?.('call');
      play.bubble('luggage', a.obj, lt('luggageAsk'));
      job = { a, item, t: 0, taken: false };
    });
    onEnter.push(() => {
      if (!job) return;
      if (job.item.where !== 'held') {
        job.item.remove();
        job.a.hold = false;
        end();
      }
    });
    steppers.get(id)?.push((dt) => {
      if (!job) return;
      job.t += dt;
      const j = job;
      if (!j.taken && j.item.where === 'held') {
        // 总监接手了：客人空着手先往前台走
        j.taken = true;
        j.a.hold = false;
        j.a.obj.userData.pose?.('idle');
        play.bubble('luggage', null);
      }
      if (!j.taken && j.t > 40) {
        // 没人帮：自己拖走
        j.item.remove();
        j.a.hold = false;
        // 客人自己把箱子拖走了：画面上看得见（不再写一句话）
        end();
      } else if (j.item.where === 'gone') end();
    });
    play.add({
      id: `luggage-desk:${id}`,
      at: () => deskAt,
      radius: 2.2,
      noMark: true,
      canUse: () => o.cur() === b,
      accepts: (item) => o.cur() === b && item.id.startsWith('luggage-'),
      putLabel: lt('luggagePut'),
      onPutDown: (item) => {
        const j = job;
        if (play.held() === item) play.take();
        item.remove();
        reward('luggageDone', 5, deskAt, 8);
        if (j) {
          const cid = castIdOf(j.a);
          if (cid) favor(cid, 0.3);
          if (j.a.state !== 'away') play.say(j.a.obj, lt('luggageThanks'), 2.6);
        }
        end();
      },
    });
  }

  // ── 活二：收客人留下的空杯（有桌子 / 长椅的图） ──
  const cupMats = (() => {
    const ctx = o.kit.ctxFor(0);
    return { white: ctx.mat('parasolWhite'), sleeve: ctx.mat('awning') };
  })();
  function makeCup(): THREE.Object3D {
    const g = new THREE.Group();
    g.name = 'cup-left';
    // 手机上要看得出"桌上有只杯子"：比人手里的大一号（≈ 4 纹素宽）
    g.scale.setScalar(1.7);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.22, 8, 1), cupMats.white);
    body.position.y = 0.11;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.09, 8, 1), cupMats.sleeve);
    band.position.y = 0.1;
    g.add(body, band);
    return g;
  }
  /** 每张图上没人收的杯子的记号（四张图叠在同一块坐标上：换图时只留当前这张的） */
  const cupMarks = new Map<BuiltMap, Map<string, THREE.Vector3>>();
  function syncCupMarks() {
    for (const [b, m] of cupMarks)
      for (const [key, at] of m) play.bubble(`chore:${key}`, b === o.cur() ? at : null, lt('cupAsk'), 0);
  }
  for (const p of o.prepared) {
    const b = p.map;
    const id = b.def.id;
    const cups = new Map<LifeSpot, { obj: THREE.Object3D; remove: () => void }>();
    cupMarks.set(b, new Map());
    let serial = 0;
    handlers.get(id)?.push((ev) => {
      if (ev.type !== 'unsit' || !ev.spot || cups.has(ev.spot) || cups.size >= 5) return;
      const u = ev.actor.obj.userData;
      if (u.prop?.() !== 'cup') return;
      // 走的时候杯子留在桌上（旁边有桌子）或者座位边上
      const s = ev.spot;
      u.setProp?.(null);
      const tb = p.tables.find((t) => Math.hypot(t[0] - s.x, t[1] - s.z) < 1.4);
      const cx = tb ? s.x + (tb[0] - s.x) * 0.62 : s.x + Math.cos(s.yaw) * 0.32;
      const cz = tb ? s.z + (tb[1] - s.z) * 0.62 : s.z - Math.sin(s.yaw) * 0.32;
      const obj = makeCup();
      obj.position.set(cx, b.groundAt(s.x, s.z) + (tb ? 0.74 : 0.5), cz);
      b.root.add(obj);
      const at = new THREE.Vector3(cx + b.ox, obj.position.y + 0.1, cz);
      const key = `cup:${id}:${serial++}`;
      // 头上一个活的记号（ui 把 'chore:' 开头的泡画成活的牌子；字里有"喝" → 杯子图标）
      play.bubble(`chore:${key}`, at.clone().setY(at.y + 0.35), lt('cupAsk'), 0);
      const remove = play.add({
        id: key,
        at: () => at,
        radius: 1.5,
        label: lt('cupTake'),
        autoUse: true,
        canUse: () => o.cur() === b,
        onUse: (pl) =>
          pl.busy({
            name: 'cup',
            dur: 0.6,
            pose: 'pickup',
            face: [at.x, at.z],
            mid: () => {
              obj.removeFromParent();
              remove();
              play.bubble(`chore:${key}`, null);
              cups.delete(s);
              cupMarks.get(b)?.delete(key);
              reward('cupDone', 2, at, 2);
            },
          }),
      });
      cups.set(s, { obj, remove });
      cupMarks.get(b)?.set(key, at.clone().setY(at.y + 0.35));
    });
  }

  // ── 找总监的人：头上一个"！"；当面搭上话（说话次数涨了）= 接上了 ──
  /** 接上了：好感、小费（游戏层接着时小费进俱乐部的账）、记一笔；他这会儿没在找 = false */
  function meet(id: string): boolean {
    const r = resolveSeek(CAST, o.state(), id);
    if (!r) return false;
    const k = r.seek;
    const rw = SEEK_REWARD[k.kind];
    o.setState(o.earn && rw.money ? { ...r.state, money: r.state.money - rw.money } : r.state);
    if (rw.money) o.earn?.(`seek_${k.kind}`, rw.money);
    o.gain(
      [
        { icon: 'heart', text: `+${rw.favor.toFixed(1)}` },
        ...(rw.money ? [{ icon: 'coin' as const, text: `+${rw.money}` }] : []),
      ],
      o.who?.(id),
    );
    count(`seek_${k.kind}`);
    return true;
  }
  let seekT = 0;
  let lastMin = o.clock().minute;
  const talks = new Map<string, number>();
  const shown = new Set<string>();
  function stepSeek() {
    const s0 = o.state();
    // 过点没接上的
    const ex = expireSeeks(CAST, s0, lastMin);
    lastMin = s0.minute;
    if (ex.missed.length) {
      o.setState(ex.state);
      for (const k of ex.missed) o.gain([{ icon: 'heartOff', text: `−${SEEK_MISS.toFixed(1)}` }], o.who?.(k.id));
    }
    let s = o.state();
    const now = seekersNow(CAST, s);
    // 给界面的镜像（CastState.seeking）：变了才写
    const ids = now.map((k) => k.id);
    if ((s.seeking ?? []).join() !== ids.join()) {
      s = { ...s, seeking: ids };
      o.setState(s);
    }
    const here = o.cur().def.id;
    const L = curLife();
    const live = new Set<string>();
    for (const k of now) {
      const n = memOf(s, k.id, CAST.get(k.id)).talksToday;
      const n0 = talks.get(k.id);
      if (n0 === undefined) talks.set(k.id, n);
      else if (n > n0) {
        meet(k.id);
        talks.delete(k.id);
        continue;
      }
      if (k.map !== here || !L) continue;
      const a = L.actors.find((x) => x.person.key === k.slot && x.state !== 'away');
      if (!a) continue;
      if (o.seekBubbles === false) continue;
      live.add(k.id);
      play.bubble(`seek:${k.id}`, a.obj, lt(`seek_${k.kind}`));
      shown.add(k.id);
    }
    for (const id of shown)
      if (!live.has(id)) {
        play.bubble(`seek:${id}`, null);
        shown.delete(id);
      }
    for (const id of talks.keys()) if (!now.some((k) => k.id === id)) talks.delete(id);
  }

  // ── 站位上的活（拉网、扫场、换水、补毛巾）和练习场的捡球、补球：chores.ts ──
  const chores = mountChores({
    built: o.prepared.map((p) => p.map),
    kit: o.kit,
    play,
    director: o.director,
    cur: o.cur,
    clock: o.clock,
    reward,
    callOver(b, x, z, yaw, sec, pose) {
      const L = lives.get(b.def.id);
      if (!L) return false;
      // 闲着的：在场、待着（坐着 / 站着），不是员工；离得最近的那个
      const free = L.actors
        .filter((a) => a.state === 'stay' && !a.hold && !a.person.staff)
        .sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z));
      const a = free[0];
      if (!a) return false;
      L.send(a, x, z, sec, yaw, pose);
      return true;
    },
  });

  // ── 看台：比赛前半小时开始进人、比赛时坐满、散场以后慢慢走空（只看时钟，换图回来也对） ──
  const fills = new Map<BuiltMap, ((f: number) => void)[]>();
  for (const p of o.prepared) {
    const list: ((f: number) => void)[] = [];
    p.map.root.traverse((x) => {
      const f = x.userData.setFill as ((f: number) => void) | undefined;
      if (f) list.push(f);
    });
    if (list.length) fills.set(p.map, list);
  }
  // 记分牌（中心球场的大记分牌：userData.setScore + score）：比赛时照比分翻，两场之间空着
  const boards = new Map<
    BuiltMap,
    ((sets: [number, number][], pts: [number | string, number | string], serve: 0 | 1) => void)[]
  >();
  for (const p of o.prepared) {
    const list: ((sets: [number, number][], pts: [number | string, number | string], serve: 0 | 1) => void)[] = [];
    p.map.root.traverse((x) => {
      if (x.userData.setScore && x.userData.score && 'sets' in x.userData.score) list.push(x.userData.setScore);
    });
    if (list.length) boards.set(p.map, list);
  }
  let lastBoard = '';
  function stepBoard() {
    const list = boards.get(o.cur());
    if (!list) return;
    const t = o.clock();
    const ws = matchWindows(CAST.seed, t.day);
    const k = ws.findIndex((w) => t.minute >= w[0] && t.minute < w[1]);
    const sc =
      k >= 0
        ? matchScore(CAST.seed, t.day, k, (t.minute - ws[k][0]) / (ws[k][1] - ws[k][0]))
        : { sets: [] as [number, number][], points: ['', ''] as [string, string], serve: 0 as const };
    const key = JSON.stringify(sc);
    if (key === lastBoard) return;
    lastBoard = key;
    for (const f of list) f(sc.sets, sc.points, sc.serve);
  }
  let lastFill = -1;
  let lastFillMap: BuiltMap | null = null;
  function crowdFill(day: number, m: number): number {
    let f = 0.08;
    for (const w of matchWindows(CAST.seed, day)) {
      if (m >= w[0] - 30 && m < w[0]) f = Math.max(f, 0.3 + ((m - (w[0] - 30)) / 30) * 0.7);
      else if (m >= w[0] && m < w[1]) f = 1;
      else if (m >= w[1] && m < w[1] + 20) f = Math.max(f, 1 - ((m - w[1]) / 20) * 0.92);
    }
    return Math.round(f * 10) / 10;
  }
  function stepCrowd() {
    if (o.autoCrowd === false) return;
    const b = o.cur();
    const list = fills.get(b);
    if (!list) return;
    const t = o.clock();
    const f = crowdFill(t.day, t.minute);
    if (f === lastFill && b === lastFillMap) return;
    lastFill = f;
    lastFillMap = b;
    for (const set of list) set(f);
  }

  return {
    step(dt) {
      chores.step(dt);
      stepCrowd();
      stepBoard();
      const id = o.cur().def.id;
      lives.get(id)?.step(dt);
      for (const f of steppers.get(id) ?? []) f(dt);
      seekT -= dt;
      if (seekT <= 0) {
        seekT = 0.5;
        stepSeek();
      }
    },
    enter() {
      syncCupMarks();
      for (const f of onEnter) f();
      curLife()?.settle();
      lastFill = -1;
      lastBoard = '';
      stepCrowd();
    },
    of: (id) => lives.get(id),
    testReward: (key, money, minutes = 0) => reward(key, money, o.director.position.clone(), minutes),
    seekers: () => {
      const here = o.cur().def.id;
      const L = curLife();
      return seekersNow(CAST, o.state()).map((k) => {
        const a = k.map === here && L ? L.actors.find((x) => x.person.key === k.slot && x.state !== 'away') : undefined;
        return { id: k.id, kind: k.kind, map: k.map, obj: a?.obj ?? null, until: k.until };
      });
    },
    meetSeeker: (id) => {
      const ok = meet(id);
      if (ok) talks.delete(id);
      return ok;
    },
    debug: () => ({
      map: o.cur().def.id,
      done: { ...done },
      chores: chores.debug(),
      stats: curLife()?.stats,
      actors: curLife()?.debug(),
      pois: preps.get(o.cur().def.id)?.pois.map((p) => ({ id: p.id, kind: p.kind, x: p.spot.x, z: p.spot.z })),
      gates: preps.get(o.cur().def.id)?.gates,
      seekers: seekersNow(CAST, o.state()),
    }),
  };
}
