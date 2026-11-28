// clubdesk 的日常（演出，没有模拟）：会员从门外进来 → 沿石板引导道排队 → 柜台转角签到（铃 + 对勾）+ 从台面上递一条毛巾 →
// 自助水站接一杯水 → 小路往下、草坪边往西出画。clubdesk.md「玩法计划」。
//
// 排队：一条折线 QUEUE_LINE（柜台转角的签到位 → 引导道 → 门洞 → 门外落客区 → 车道南沿往东到画外），每个会员在线上有一个
// 弧长 s（0 = 签到位）；排在第 i 个的目标是 s = i·1.25 米，走到了就站着（idle），前面的人走了整队往前挪一位。
// 新来的会员从画外（车道东头）沿这条线走进来，排到队尾 —— 门外的会员就是 clubpark 那边下车的人：进门时刻照 clubpark 的
// GATE_TIMING（两个场景在大门交接，各自的页面独立跑，时间表一样），另外每轮还有几个走路来的（种子随机的时刻）。
// 出门的会员（clubpark 那边取车的人，GATE_TIMING.outAt）从长廊西头走过来，出大门、沿车道北沿往东，进北停车场出画。
//
// 签到 = 一下：总监站在柜台转角里（deskStand）→ 按铃 → 会员头上冒对勾 → 台面那叠毛巾少一条（setTowels），一条毛巾飞过柜台
// 搭到会员肩上。台面上没毛巾了：签过到的会员站着等（"毛巾？"），总监去毛巾车拿一摞（3 条）放回台面（或直接递给他）。
// 水站：每人接一杯掉一档（setLevel），空了会员皱眉走过（"没水了…"）；总监从员工口出来换桶（2 秒）。
// 总监不在柜台：队伍越排越长；签到位上的人等久了自己按铃（ding()），队尾的人原地跺脚（rig 的 ready 姿势）冒"排好长…"。
//
// 玩法模式（play.ts 的 clubsite/play）：总监归玩家，这里用 attachPlay(play) 登记互动点（同 id 替换 play.ts 的样板）：
//   desk-serve 签到 · towel-cart 拿毛巾 · desk-handover 放毛巾/递毛巾 · water-swap 换水桶；顶栏：队伍、台面毛巾、水、已签到。
// 只看模式（?play=0）：总监由这里演（签到、去毛巾车拿毛巾、去换水桶）。?life=0 = 白模定格（main 不建 life）。
// 随机只用种子随机流（ctx.rng('desk:life')）。
import * as THREE from 'three';
import { GATE_TIMING, LOOP } from '../clubpark/layout';
import { director as clubDirector, coach, setStride, strideOf } from '../clubsite/people';
import type { Play } from '../clubsite/play';
import type { BaseCtx as D3Ctx } from '../clubsite/render/ctx';
import type { AssetCtx } from './ctx';
import { COUNTER, SPOTS, type V2 } from './layout';
import { buildTowel } from './play';

type Co = Generator<void, void, number>;
const P = Math.PI;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const turnTo = (a: number, b: number, k: number) => {
  let d = b - a;
  d -= Math.round(d / (P * 2)) * P * 2;
  return a + d * Math.min(1, k);
};
const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz);

/** 排队的线：签到位 → 引导道（queue1..3）→ 门洞 → 门外 → 车道南沿往东（画外） */
const QUEUE_LINE: V2[] = [
  SPOTS.serve,
  SPOTS.queue1,
  SPOTS.queue2,
  SPOTS.queue3,
  [58.9, 3.6],
  SPOTS.gateIn,
  [61.2, 0.5],
  SPOTS.gateOut,
  [66.0, 1.6],
  [72.0, 3.6],
  [82.0, 3.6],
];
/** 排队间距（米） */
const GAP = 1.25;
/** 走路速度（米/秒） */
const WALK = 1.3;
/** 签完到以后：柜台南边 → 水站 → 小路 → 草坪边往西出画 */
const TO_WATER: V2[] = [[57.0, 10.2], [55.4, 10.55], SPOTS.water];
const TO_EXIT: V2[] = [SPOTS.pathTop, SPOTS.lawnPath, [48.0, 16.0], SPOTS.exitWest, [12.0, 16.0]];
/** 出门的会员：长廊西头 → 门洞（排队那条线的南边）→ 车道北沿往东 → 北停车场（画外） */
const OUT_ROUTE: V2[] = [
  [40.0, -6.5],
  [52.5, -6.4],
  [57.4, -2.6],
  [59.5, -1.6],
  [62.0, -1.0],
  [66.0, -3.5],
  [77.4, -3.6],
  [77.4, -26.0],
];
/** 每轮走路来的会员（clubpark 来的之外）：[进门时刻（秒，再加 0～2 秒抖动）, 几个人一起（前后差 1.4 秒）] */
const WALK_INS: [number, number][] = [
  [5, 2],
  [33, 3],
  [48, 1],
  [72, 2],
];
/** 游戏层接上以后人当场说的一句（host.say，≤ 12 字；*词* 标红） */
const SAY = {
  towel: '正要这个，*毛巾*',
  water: '正渴着，*水*',
  wrong: '……',
  signed: '谢了',
  known: '你还记得我！',
  notMe: '我不是他……',
};
/** 台面毛巾最多几条 */
const STACK_MAX = 5;
/** 毛巾车一次拿几条（大毛巾车 5 条：游戏层 tune('desk.armful')） */
const ARMFUL = 3;

interface Path {
  pts: V2[];
  cum: number[];
  len: number;
}
function mkPath(pts: V2[]): Path {
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] };
}
function pathAt(p: Path, s: number): V2 {
  s = clamp(s, 0, p.len);
  let i = 1;
  while (i < p.cum.length - 1 && p.cum[i] < s) i++;
  const k = (s - p.cum[i - 1]) / Math.max(1e-6, p.cum[i] - p.cum[i - 1]);
  return [lerp(p.pts[i - 1][0], p.pts[i][0], k), lerp(p.pts[i - 1][1], p.pts[i][1], k)];
}
const LINE = mkPath(QUEUE_LINE);
/** 从画外走到门洞要多久（进门时刻往前推这么多秒出现） */
const GATE_S = LINE.cum[5];
const WALK_TO_GATE = (LINE.len - GATE_S) / WALK;

interface Person {
  obj: THREE.Object3D;
  x: number;
  z: number;
  yaw: number;
  ph: number;
  posed: string;
}
interface Member extends Person {
  state: 'queue' | 'serve' | 'after' | 'out';
  /** 排队线上的弧长 */
  s: number;
  checked: boolean;
  hasTowel: boolean;
  waitT: number;
  /** 搭在肩上的毛巾 */
  towel: THREE.Object3D | null;
  /** 下一次扭头看黑板 / 跺脚的时刻 */
  fidget: number;
  /** 站着排队（不算从画外走进来）累计了几秒：游戏层的"队尾等多久" */
  standT: number;
  /** 走到签到位的时刻（-1 = 还没到）：一到就签上 = "叫得出名字" */
  serveAt: number;
  /** 游戏层：这一波（高峰）里的人 */
  wave: boolean;
  /** 签了到、台面没毛巾：开始干等毛巾的时刻（-1 = 没在等） */
  towelSince: number;
  /** 游戏层：这一波的人要什么（看样子：湿头发冒汗 = 毛巾，手里空水瓶 = 水，背着球拍 = 只签到） */
  need: 'none' | 'towel' | 'water';
  /** 要的东西拿到了 */
  got: boolean;
}

/**
 * 游戏层（clubwalk/game/jobs-service.ts，大脚怪 S 档的顶岗 + 熟练）给前台的口子。没接游戏层时这些都不动，日常照原来的时间表演。
 * 接上以后（第一次 tune）来人改按游戏钟：平时 20 秒一个；高峰的人一次来一波（tune 'desk.mess' N：N 个人排出大门，台面的毛巾用光、
 * 水桶只剩一杯 —— 上一波留下的样子）。签到位上的人等 30 秒没人签就自己在本子上签了走；签了到等不到毛巾 10 秒就湿着走。
 */
export interface DeskGame {
  /** 这一波的原始数（posts-service 的 deskDims 换成 0..1） */
  raw(): {
    /** 总监站在柜台转角里（能签到） */
    here: number;
    /** 这一波一共几个人、还没走的、你亲手签的、要东西的、拿到了的、没拿到走的、递错的、等烦了自己签了走的 */
    wave: number;
    left: number;
    signed: number;
    needed: number;
    met: number;
    unmet: number;
    wrong: number;
    quit: number;
  };
  /** 队尾那个人（头上挂沙漏）；没有 = null */
  tail(): THREE.Object3D | null;
  /** 签到位上的人（没有 = null） */
  atCounter(): THREE.Object3D | null;
  /** 这一波最近办完离开柜台的那位 */
  lastGuest(): THREE.Object3D | null;
  /** 第二天来找总监的人：柜台南边站着等的一位（on = false：说完话他走了） */
  visitor(on: boolean): THREE.Object3D | null;
  /**
   * 'desk.mess' N（这一波）、'desk.crowd' 3（高峰过了没人顶：剩下的人自己签了走）、'desk.impatient' 0/1（等久了：跺脚）、
   * 'desk.rush' 0/1、'desk.staff' 0 没有 / 1 站在一边 / 2 在签（只签到，不递毛巾、不换水）、
   * 'desk.serveDur' 'desk.armful' 'desk.names' 'desk.kiosk' 'desk.coldTowel' 'desk.rack'（熟练的奖励）
   */
  tune(key: string, v: number): void;
  /** 总监干完一件活（不算员工、签到机） */
  onChore(cb: (kind: string) => void): void;
  /**
   * 签到 = 游戏层开一张夹板纸（host.closeup，像快递收货单：这一波签过的一行行往下，最后一行是他、一条签名线）。
   * fn 返回 null = 不用纸，直接签（独立页面）。ok = 签上了；known = 叫得出名字（'desk.names' 1）时纸上认对了 / 认错了 / 没认
   */
  setSigner(fn: Signer | null): void;
  /** 人当场说的一句交给游戏层（host.say）；null = 照旧 play.say */
  setSay(fn: ((obj: THREE.Object3D, text: string, mood?: string) => void) | null): void;
  /** 队伍最前面 n 个人（0 = 柜台前那位）：要什么、签了没、拿到了没（头上的物品图标、拖东西的目标用） */
  front(n: number): DeskFront[];
  /**
   * 把东西递给队里的 obj：from = 'counter'（从柜台台面那叠 / 托盘上拖过去，台面少一样）或 'hand'（手里那一样，递对了离手）。
   * 对了他拿着走（顺手签上），错了他"……"不要（东西还在原处）。'' = 他不在队里 / 台面没了
   */
  give(obj: THREE.Object3D, kind: 'towel' | 'water', from: 'counter' | 'hand'): 'ok' | 'wrong' | '';
  /** 台面那叠毛巾的顶 / 托盘上的水杯（世界点；没了 = null）：拖东西的起点 */
  stackAt(): THREE.Vector3 | null;
  trayAt(): THREE.Vector3 | null;
  /** 总监站在接待位上（够得着台面；拖台面上的东西要站在这儿） */
  inDesk(): boolean;
  /** 接待位（世界 x, z） */
  station(): V2;
  /** 点柜台前那位 / 台面上的夹板（总监已经在接待位上）：手里有东西 = 递给他；要签到的 = 开夹板纸 */
  tapGuest(obj?: THREE.Object3D): void;
  /** 员工、签到机、毛巾架的挡路圆 */
  obstacles(): { x: number; z: number; r: number }[];
}

/** 签到的夹板纸（游戏层开）：obj = 柜台前那位；names = 叫得出名字那一档开着 */
export type Signer = (
  obj: THREE.Object3D,
  o: { wave: boolean; names: boolean },
) => Promise<{ ok: boolean; known?: boolean }> | null;

export interface DeskFront {
  obj: THREE.Object3D;
  need: 'none' | 'towel' | 'water';
  wave: boolean;
  checked: boolean;
  got: boolean;
  /** 站在柜台前（签到位） */
  serve: boolean;
}

export interface DeskLife {
  update(dt: number): void;
  /** 玩法模式：登记互动点、顶栏、气泡 */
  attachPlay(play: Play): void;
  stats(): {
    queue: number;
    towels: number;
    water: number;
    served: number;
    cart: number;
    cups: number;
    need: string;
    checked: boolean;
    got: boolean;
  };
  /** 游戏层的口子 */
  game: DeskGame;
  /** 截图诊断 */
  debug(): unknown;
}

export interface DeskLifeOpts {
  ctx: AssetCtx;
  scene: THREE.Object3D;
  make(asset: string, variant: number): THREE.Object3D;
  groundAt(x: number, z: number): number;
  /** 玩法模式（总监归玩家；这里不演他） */
  play: boolean;
  /** 大世界（clubwalk）：共用的总监，用它，不换 slot:director、不自己建 */
  director?: THREE.Object3D;
}

export function createDeskLife(o: DeskLifeOpts): DeskLife {
  const { ctx, scene } = o;
  const rnd = ctx.rng('desk:life');
  const find = (id: string) => scene.getObjectByName(`slot:${id}`);
  let now = 0;
  let play: Play | null = null;

  // ── 物件 ──
  const counter = find('desk-counter');
  const cart = find('towel-cart');
  const station = find('water-station');
  const board = find('checkin-board');
  const local = (obj: THREE.Object3D | undefined, p: readonly number[] | undefined, fb: [number, number, number]) => {
    if (!obj || !p) return new THREE.Vector3(...fb);
    obj.updateMatrixWorld(true);
    return obj.localToWorld(new THREE.Vector3(p[0], p[1], p[2]));
  };
  const cspots = counter?.userData.spots as
    | { handover: number[]; bell: number[]; towels: number[]; towelH: number }
    | undefined;
  const BELL = local(counter, cspots?.bell, [56.3, 1.2, 9.0]);
  const STACK = local(counter, cspots?.towels, [55.6, 1.05, 9.4]);
  const towelH = cspots?.towelH ?? 0.08;
  const JUG = station
    ? new THREE.Vector3(station.position.x, 1.05, station.position.z)
    : new THREE.Vector3(53.4, 1, 10.55);
  const towels = () => (counter?.userData.towels?.() as number | undefined) ?? 0;
  const setTowels = (n: number) => counter?.userData.setTowels?.(clamp(n, 0, STACK_MAX));
  const stock = () => (cart?.userData.stock as number | undefined) ?? 9;
  const setStock = (n: number) => cart?.userData.setStock?.(clamp(n, 0, 9));
  const water = () => (station?.userData.level as number | undefined) ?? 1;
  const levels = (station?.userData.levels as number | undefined) ?? 6;
  const setWater = (l: number) => station?.userData.setLevel?.(l);
  /** 拿毛巾的站位：毛巾车东头（大世界里毛巾车挪到了凉棚西北角，让出柜台南边的口子：scene.ts） */
  const towelStand = (): V2 => (cart ? [cart.position.x + 0.95, Math.max(cart.position.z + 0.05, 8.2)] : SPOTS.towels);
  setTowels(4);

  // ── 总监：换成 clubsite/people 的那个（play 的 hold() 要它）；play 在这之后建，拿到的是这个 ──
  const oldDir = o.director ? undefined : find('director');
  const dirObj = o.director ?? clubDirector(ctx as unknown as D3Ctx);
  if (o.director) {
    // 大世界：总监已经在场景里，由 play 管
  } else if (oldDir) {
    dirObj.position.copy(oldDir.position);
    dirObj.rotation.copy(oldDir.rotation);
    dirObj.name = oldDir.name;
    oldDir.parent?.remove(oldDir);
  } else {
    dirObj.position.set(SPOTS.deskStand[0], 0, SPOTS.deskStand[1]);
    dirObj.rotation.y = 1.25;
    dirObj.name = 'slot:director';
  }
  if (!o.director) {
    dirObj.userData.setProp?.(null);
    dirObj.userData.pose?.('idle');
    scene.add(dirObj);
  }
  const director: Person = {
    obj: dirObj,
    x: dirObj.position.x,
    z: dirObj.position.z,
    yaw: dirObj.rotation.y,
    ph: 0,
    posed: '',
  };

  // ── 会员：SLOTS 里摆好的那几个先拿来用，不够再建 ──
  const pool: Member[] = [];
  const members: Member[] = [];
  const mkMember = (obj: THREE.Object3D): Member => ({
    obj,
    x: 0,
    z: 0,
    yaw: 0,
    ph: 0,
    posed: '',
    state: 'queue',
    s: 0,
    checked: false,
    hasTowel: false,
    waitT: 0,
    towel: null,
    fidget: 0,
    standT: 0,
    serveAt: -1,
    wave: false,
    towelSince: -1,
    need: 'none',
    got: false,
  });
  for (const id of ['member-serve', 'member-q1', 'member-q2', 'member-q3', 'member-in', 'member-out']) {
    const obj = find(id);
    if (!obj) continue;
    obj.visible = false;
    pool.push(mkMember(obj));
  }
  const place = (p: Person) => {
    p.obj.position.set(p.x, o.groundAt(p.x, p.z), p.z);
    p.obj.rotation.y = p.yaw;
  };
  const pose = (p: Person, name: string, ph?: number) => {
    if (ph === undefined) {
      if (p.posed === name) return;
      p.posed = name;
      p.obj.userData.pose?.(name);
    } else {
      p.posed = '';
      p.obj.userData.pose?.(name, ph);
    }
  };
  /** 游戏层接上以后：人当场说的一句走游戏层（host.say：白底小气泡 + 表情，直接看得见）；没接就是 play.say（像素 HUD 的心情泡） */
  let sayHook: ((obj: THREE.Object3D, text: string, mood?: string) => void) | null = null;
  const say = (p: Person, text: string, sec = 2.2, mood?: string) => {
    if (sayHook && ctl.on) sayHook(p.obj, text, mood);
    else play?.say(p.obj, text, sec);
  };
  const spawnMember = (x: number, z: number): Member => {
    let m = pool.pop();
    if (!m) {
      const obj = o.make('player', Math.floor(rnd() * 4));
      scene.add(obj);
      m = mkMember(obj);
    }
    Object.assign(m, {
      x,
      z,
      yaw: -P / 2,
      ph: rnd(),
      posed: '',
      checked: false,
      hasTowel: false,
      waitT: 0,
      standT: 0,
      serveAt: -1,
      wave: false,
      towelSince: -1,
      need: 'none',
      got: false,
    });
    m.fidget = now + 3 + rnd() * 5;
    m.obj.visible = true;
    m.obj.userData.setProp?.(rnd() < 0.55 ? 'racket' : null);
    if (m.towel) {
      m.towel.parent?.remove(m.towel);
      m.towel = null;
    }
    members.push(m);
    place(m);
    return m;
  };
  const dropMember = (m: Member) => {
    setSweat(m, false);
    m.obj.visible = false;
    members.splice(members.indexOf(m), 1);
    if (m.towel) m.towel.visible = false;
    pool.push(m);
  };

  // ── 协程 ──
  let live: Co[] = [];
  const spawn = (c: Co) => {
    if (!c.next(0).done) live.push(c);
  };
  function* wait(s: number): Co {
    let t = 0;
    while (t < s) t += yield;
  }
  /** 沿折线走；碰到总监挡路就停一下（1.2 秒以后侧身挤过去） */
  function* walk(p: Person, pts: V2[], speed = WALK, poseName = 'walk', stride?: number): Co {
    const len = setStride(p.obj, stride);
    let held = 0;
    for (const t of pts) {
      while (true) {
        const dt = yield;
        const dx = t[0] - p.x;
        const dz = t[1] - p.z;
        const L = Math.hypot(dx, dz);
        if (L < 0.02) break;
        if (p !== director && blockedByDirector(p, dx / L, dz / L)) {
          held += dt;
          if (held < 1.2) {
            pose(p, 'idle');
            continue;
          }
        } else held = 0;
        const step = Math.min(L, speed * dt);
        p.x += (dx / L) * step;
        p.z += (dz / L) * step;
        p.yaw = turnTo(p.yaw, yawOf(dx, dz), dt * 10);
        p.ph = (p.ph + step / len) % 1;
        pose(p, poseName, p.ph);
        place(p);
      }
    }
    pose(p, 'idle');
  }
  function* face(p: Person, yaw: number, s = 0.35): Co {
    let t = 0;
    while (t < s) {
      const dt = yield;
      t += dt;
      p.yaw = turnTo(p.yaw, yaw, dt * 9);
      place(p);
    }
  }
  function* act(p: Person, name: string, dur: number, at = 0.5, cb?: () => void): Co {
    let t = 0;
    let fired = false;
    while (t < dur) {
      const dt = yield;
      t += dt;
      const ph = Math.min(1, t / dur);
      if (cb && !fired && ph >= at) {
        fired = true;
        cb();
      }
      pose(p, name, ph);
    }
    if (cb && !fired) cb();
    pose(p, 'idle');
  }
  const dirXZ = (): V2 => (play ? [play.director.position.x, play.director.position.z] : [director.x, director.z]);
  const blockedByDirector = (p: Person, ux: number, uz: number) => {
    const [x, z] = dirXZ();
    const rx = x - p.x;
    const rz = z - p.z;
    const al = rx * ux + rz * uz;
    return al > 0 && al < 0.85 && Math.abs(rx * uz - rz * ux) < 0.55;
  };

  // ── 队伍 ──
  const queue = (): Member[] => members.filter((m) => m.state === 'queue' || m.state === 'serve');
  /** 总监在不在柜台转角里（能签到） */
  const atDesk = () => {
    const [x, z] = dirXZ();
    return x < COUNTER.east.x0 && Math.hypot(x - SPOTS.deskStand[0], z - SPOTS.deskStand[1]) < 0.9;
  };
  const stepQueue = (dt: number) => {
    const q = queue().sort((a, b) => a.s - b.s);
    let prevS = -GAP;
    q.forEach((m, i) => {
      const target = i * GAP;
      // 不追上前面的人（前面的人可能还在往前走）
      const want = Math.max(target, prevS + GAP * 0.85);
      if (m.s > want + 0.01) {
        const step = Math.min(m.s - want, WALK * dt);
        m.s -= step;
        const [x, z] = pathAt(LINE, m.s);
        const dx = x - m.x;
        const dz = z - m.z;
        if (Math.hypot(dx, dz) > 1e-4) m.yaw = turnTo(m.yaw, yawOf(dx, dz), dt * 10);
        m.x = x;
        m.z = z;
        m.ph = (m.ph + step / strideOf(m.obj)) % 1;
        pose(m, 'walk', m.ph);
        place(m);
      } else {
        // 站着：签到位上的侧身朝总监，排队的朝着前面的人（偶尔扭头看黑板、跺脚）
        m.standT += dt;
        if (i === 0 && m.s < 0.05) {
          m.state = 'serve';
          if (m.serveAt < 0) m.serveAt = now;
          m.yaw = turnTo(m.yaw, -P / 2, dt * 6);
          if (m.posed !== 'ready') pose(m, 'idle');
        } else {
          const [ax, az] = pathAt(LINE, Math.max(0, m.s - 0.5));
          let yaw = yawOf(ax - m.x, az - m.z);
          if (board && now > m.fidget - 1.6 && now < m.fidget)
            yaw = yawOf(board.position.x - m.x, board.position.z - m.z);
          m.yaw = turnTo(m.yaw, yaw, dt * 5);
          // 队伍长了：队尾的人原地跺脚（ready 是球员的弹跳准备姿势），时不时冒一句
          if ((i === q.length - 1 && q.length >= 5 && i > 0) || (ctl.impatient && m.wave && i % 3 === 2)) {
            pose(m, 'ready');
            if (now > m.fidget) {
              m.fidget = now + 6 + rnd() * 4;
              if (i === q.length - 1) say(m, q.length >= 7 ? '还要多久？' : '排好长…', 2.2, 'wait');
            }
          } else {
            pose(m, 'idle');
            if (now > m.fidget) m.fidget = now + 5 + rnd() * 6;
          }
        }
        place(m);
      }
      m.waitT += dt;
      prevS = m.s;
    });
    // 签到位上等太久：自己按铃
    const s0 = q[0];
    // 游戏层接上以后：没人管就自己在登记本上签了走（不拿毛巾）；高峰里要等更久
    // 这一波的人在柜台前等 30 秒没人签（总监站在那儿不动也一样）：自己在本子上签了走（不拿毛巾）
    if (
      ctl.on &&
      s0?.state === 'serve' &&
      !s0.checked &&
      !recognizing &&
      (s0.wave ? now - s0.serveAt > 30 : !atDesk() && !staffAt() && now - s0.serveAt > 12)
    ) {
      selfSign(s0);
    }
    // 这一波：签了到、要的东西 12 秒还没递过来，就那样走了（"…"）
    if (ctl.on && s0?.state === 'serve' && s0.checked && s0.wave && s0.need !== 'none' && !s0.got) {
      if (s0.towelSince < 0) s0.towelSince = now;
      else if (now - s0.towelSince > 12) {
        s0.towelSince = -1;
        tally.unmet++;
        say(s0, '……', 1.4, 'sad');
        spawn(afterServe(s0));
      }
    }
    // 签了到、台面没毛巾：干等 10 秒就湿着走（这一波以外的人）
    if (ctl.on && s0?.state === 'serve' && s0.checked && !s0.wave && !s0.hasTowel) {
      if (s0.towelSince < 0) s0.towelSince = now;
      else if (now - s0.towelSince > 10) {
        s0.towelSince = -1;
        say(s0, '…', 1.4);
        spawn(afterServe(s0));
      }
    }
    if (s0?.state === 'serve' && !s0.checked && !atDesk() && s0.waitT > 6 && now > s0.fidget) {
      s0.fidget = now + 7;
      counter?.userData.ding?.();
      say(s0, '有人吗？', 2, '?');
    }
  };

  // ── 签到 + 递毛巾 ──
  let served = 0;
  const flying: { obj: THREE.Object3D; from: THREE.Vector3; m: Member; t: number }[] = [];
  const shoulder = new THREE.Vector3(0.2, 1.22, -0.02);
  /** 台面上一条毛巾飞过柜台搭到会员肩上 */
  const handTowel = (m: Member, at?: THREE.Vector3) => {
    const obj = buildTowel(ctx);
    obj.scale.setScalar(0.85);
    scene.add(obj);
    const from = at?.clone() ?? STACK.clone().setY(STACK.y + towels() * towelH);
    flying.push({ obj, from, m, t: 0 });
    m.hasTowel = true;
  };
  const stepFlying = (dt: number) => {
    for (const f of [...flying]) {
      f.t += dt / 0.45;
      const to = f.m.obj.localToWorld(shoulder.clone());
      const k = Math.min(1, f.t);
      f.obj.position.lerpVectors(f.from, to, k);
      f.obj.position.y += Math.sin(k * P) * 0.35;
      f.obj.rotation.y = f.m.yaw + P / 2;
      if (k >= 1) {
        flying.splice(flying.indexOf(f), 1);
        f.m.obj.add(f.obj);
        f.obj.position.copy(shoulder);
        f.obj.rotation.set(0, P / 2, 0.25);
        f.m.towel = f.obj;
      }
    }
  };
  /** 签到（一下）：按铃、对勾；台面有毛巾就递一条。返回做了什么。by = 谁签的（只有总监签的报给游戏层） */
  /** known：叫得出名字时认对了（true）/ 认错了（false）/ 没认（undefined） */
  const serveNow = (by: 'director' | 'staff' = 'director', known?: boolean, who?: Member): string => {
    const m = who ?? queue().find((q) => q.state === 'serve');
    if (!m) return '';
    let what = '';
    if (!m.checked) {
      m.checked = true;
      counter?.userData.ding?.();
      served++;
      what = '签到';
      if (known === true) say(m, SAY.known, 1.4, 'heart');
      else if (known === false) say(m, SAY.notMe, 1.4, 'grr');
      else if (!ctl.on) say(m, '✓', 1.4);
      else if (!m.wave || m.need === 'none') say(m, SAY.signed, 1.4, 'happy');
      if (by === 'director') {
        if (m.wave) tally.signed++;
        chore('desk.checkin');
      }
    }
    // 这一波的人：签到只是签到；要毛巾 / 要水的站着等你递（看他的样子），什么都不要的签完就走
    if (ctl.on && m.wave) {
      if (m.need === 'none' || m.got) spawn(afterServe(m));
      return what;
    }
    if (!m.hasTowel && towels() > 0) {
      setTowels(towels() - 1);
      handTowel(m);
      what = what ? '签到 + 毛巾' : '毛巾';
      if (by === 'director') chore('desk.towel');
      spawn(afterServe(m));
    } else if (!m.hasTowel && !ctl.on) say(m, '毛巾？', 2.4);
    return what;
  };
  /**
   * 递东西（这一波）：kind = 手里拿的。没签到的顺手签上；对了他高兴（♥）、拿着走，错了他"……"不要（东西还在你手上）。
   * 返回 'ok' | 'wrong' | ''（没人）
   */
  const giveThing = (
    kind: 'towel' | 'water',
    known?: boolean,
    who?: Member,
    from?: THREE.Vector3,
  ): 'ok' | 'wrong' | '' => {
    const m = who ?? queue().find((q) => q.state === 'serve');
    if (!m || m.state === 'after') return '';
    // 递错了（或者他不要东西）：看一眼，不要；不顺手签（东西还在原处）。这一波以外的人（平时）：没毛巾的都收一条毛巾
    const right = m.wave ? m.need === kind && !m.got : kind === 'towel' && !m.hasTowel;
    if (!right) {
      tally.wrong++;
      say(m, SAY.wrong, 1.4, '?');
      return 'wrong';
    }
    if (!m.checked) serveNow('director', known, m);
    m.got = true;
    if (m.wave) tally.met++;
    if (kind === 'towel') {
      handTowel(m, from);
      setSweat(m, false);
      chore('desk.towel');
    } else {
      // 空水瓶换成一杯水
      m.obj.userData.setProp?.('cup');
      chore('water.refill');
    }
    say(m, kind === 'towel' ? SAY.towel : SAY.water, 1.2, 'happy');
    spawn(afterServe(m));
    return 'ok';
  };
  /** 等烦了：自己在本子上签了走（不拿毛巾） */
  const selfSign = (m: Member) => {
    m.checked = true;
    if (m.wave) tally.quit++;
    say(m, '算了…', 1.6, 'tired');
    spawn(afterServe(m));
  };
  /** 等着要毛巾的（签过到、台面没毛巾） */
  const towelWaiter = () => queue().find((q) => q.state === 'serve' && q.checked && !q.hasTowel) ?? null;
  /** 一摞毛巾放回台面（有人等就先递给他） */
  const putTowels = (n: number, by: 'director' | 'staff' = 'director') => {
    const w = towelWaiter();
    let k = n;
    if (w) {
      handTowel(w);
      spawn(afterServe(w));
      if (by === 'director') chore('desk.towel');
      k--;
    }
    const before = towels();
    setTowels(before + k);
    // 台面放不下的（> 5 条）塞回毛巾车
    const over = before + k - STACK_MAX;
    if (over > 0) setStock(stock() + over);
  };

  // ── 签完：接水 → 出画 ──
  function* afterServe(m: Member): Co {
    if (m.state === 'after') return;
    // 马上让出签到位（不然同一个人会被"递毛巾""等烦了走"再送走一遍）
    m.state = 'after';
    if (m.wave) lastGuest = m.obj;
    yield* wait(0.55);
    if (!ctl.on) say(m, '谢谢', 1.2);
    yield* walk(m, TO_WATER);
    yield* face(m, -P / 2);
    // 自取毛巾架：要毛巾没拿到的，路过架子自己拿一条
    if (!m.hasTowel && ctl.rack && rackN > 0 && (!m.wave || (m.need === 'towel' && !m.got))) {
      yield* walk(m, [RACK_AT]);
      yield* act(m, 'pickup', 0.6, 0.5, () => {
        rackN--;
        syncRack();
        m.hasTowel = true;
        setSweat(m, false);
        if (m.wave) {
          m.got = true;
          tally.met++;
          tally.unmet = Math.max(0, tally.unmet - 1);
        }
      });
    }
    if (m.wave && ctl.on) {
      // 这一波的人路过水站不再接水（要水的已经在柜台拿了 / 没拿到）
    } else if (water() > 0.01) {
      // 冰毛巾：搭着冰毛巾的人少喝一半
      const sip = ctl.coldTowel && m.hasTowel ? 0.5 : 1;
      yield* act(m, 'pickup', 0.9, 0.45, () => setWater(water() - sip / levels));
    } else {
      say(m, ctl.on ? '…' : '没水了…', 2);
      yield* wait(0.6);
    }
    // 这一波的人：喝完水就算这一位办完了
    if (m.wave) {
      m.wave = false;
      tally.fin++;
    }
    yield* walk(m, TO_EXIT);
    dropMember(m);
  }
  /** 从画外沿排队线进来 */
  const arrive = () => {
    if (queue().length >= 9) return;
    const [x, z] = QUEUE_LINE[QUEUE_LINE.length - 1];
    const m = spawnMember(x, z);
    m.s = LINE.len;
    m.state = 'queue';
  };
  /** 出门（clubpark 取车的人）：长廊 → 大门 → 车道北沿 → 北停车场 */
  function* leave(): Co {
    const m = spawnMember(OUT_ROUTE[0][0], OUT_ROUTE[0][1]);
    m.state = 'out';
    m.yaw = P / 2;
    yield* walk(m, OUT_ROUTE.slice(1));
    dropMember(m);
  }

  // ── 只看模式：总监由这里演 ──
  function* directorAI(): Co {
    const home = SPOTS.deskStand;
    while (true) {
      const m = queue().find((q) => q.state === 'serve' && (!q.checked || (!q.hasTowel && towels() > 0)));
      if (m && atDesk()) {
        yield* face(director, yawOf(m.x - director.x, m.z - director.z), 0.3);
        // 只看模式：低头写一下再按铃（1.6 秒，比玩家按键慢一点，队伍才排得起来）
        yield* act(director, 'idle', 1.6, 0.6, () => serveNow());
        yield* wait(0.3);
        continue;
      }
      // 台面没毛巾 / 快没了（没人在签到位）：去毛巾车
      if ((towels() === 0 || (towels() < 2 && !m)) && stock() > 0) {
        yield* walk(director, [towelStand()], 1.6);
        yield* face(director, -P / 2);
        let got = 0;
        yield* act(director, 'pickup', 0.6, 0.5, () => {
          got = Math.min(ctl.armful, stock());
          setStock(stock() - got);
        });
        yield* walk(director, [home], 1.6);
        yield* face(director, 1.25);
        yield* act(director, 'pickup', 0.5, 0.5, () => putTowels(got));
        continue;
      }
      // 水桶空了、签到位上没人：出去换桶
      if (water() < 0.01 && !m) {
        yield* walk(director, [[54.9, 8.8], SPOTS.staffGap, [54.6, 10.9]], 1.7);
        yield* face(director, -P / 2);
        yield* act(director, 'pickup', 1.8, 0.6, () => {
          setWater(1);
        });
        yield* walk(director, [SPOTS.staffGap, [54.9, 8.8], home], 1.7);
        yield* face(director, 1.25);
        continue;
      }
      if (Math.hypot(director.x - home[0], director.z - home[1]) > 0.05) {
        yield* walk(director, [home], 1.6);
        yield* face(director, 1.25);
      }
      director.yaw = turnTo(director.yaw, m ? yawOf(m.x - director.x, m.z - director.z) : 1.25, 0.1);
      place(director);
      pose(director, 'idle');
      yield;
    }
  }
  if (!o.play) spawn(directorAI());

  // ── 游戏层（顶岗 + 熟练，见 DeskGame）：来人按游戏钟、员工、签到机、毛巾架、扫码枪 ──
  const ctl = {
    /** 游戏层接上了（第一次 tune） */
    on: false,
    rush: false,
    staff: false,
    serveDur: 1.0,
    armful: ARMFUL,
    names: false,
    kiosk: false,
    coldTowel: false,
    rack: false,
    /** 员工在签（'desk.staff' 2）；1 = 站在一边 */
    staffWork: false,
    impatient: false,
  };
  /** 这一波：一共几个人、办完了几个、你亲手签的、要东西的、拿到了的、没拿到走的、递错的、等烦了自己签的 */
  const tally = { wave: 0, fin: 0, signed: 0, needed: 0, met: 0, unmet: 0, wrong: 0, quit: 0 };
  /** 柜台上的水杯（0..CUP_MAX；接水接满一托盘） */
  const CUP_MAX = 4;
  let cups = 0;
  let choreCb: ((kind: string) => void) | null = null;
  const chore = (kind: string) => choreCb?.(kind);
  /** 签到的夹板纸（游戏层）；开着时柜台前那位不会等烦了自己签走 */
  let signer: Signer | null = null;
  let recognizing = false;
  /** 这一波最近离开柜台的那位（结果卡上说话的人） */
  let lastGuest: THREE.Object3D | null = null;
  /** 第二天来找总监的人（柜台南边站着等） */
  let visitorM: Member | null = null;
  const VISIT_AT: V2 = [56.4, 11.3];
  let arriveT = 2;
  /** 一波人：现在队里的算进来，再从门外补够 n 个（排在后面，一直排出大门）；台面毛巾用光、水只剩一杯 */
  const startWave = (n: number) => {
    Object.assign(tally, { wave: 0, fin: 0, signed: 0, needed: 0, met: 0, unmet: 0, wrong: 0, quit: 0 });
    const q = queue().sort((a, b) => a.s - b.s);
    for (const m of q) {
      if (tally.wave >= n) break;
      m.wave = true;
      // 等多久从这一波开始算
      m.waitT = 0;
      m.standT = 0;
      if (m.serveAt >= 0) m.serveAt = now;
      dressNeed(m);
      tally.wave++;
    }
    let s = q.length ? q[q.length - 1].s + GAP : 0;
    while (tally.wave < n) {
      const [x, z] = pathAt(LINE, s);
      const m = spawnMember(x, z);
      m.s = s;
      m.state = 'queue';
      m.wave = true;
      // 朝着柜台
      const [ax, az] = pathAt(LINE, Math.max(0, s - 0.5));
      m.yaw = yawOf(ax - x, az - z);
      place(m);
      dressNeed(m);
      tally.wave++;
      s += GAP;
    }
    // 上一波留下的样子：台面一条毛巾、一杯水，水桶只够再接一托盘
    setTowels(1);
    setCups(1);
    setWater(1 / levels);
    arriveT = 20;
  };
  /** 这一波的人要什么，从样子看得出来：毛巾 = 头上冒汗（刚打完球），水 = 手里一个空水瓶，只签到 = 背着球拍 */
  function dressNeed(m: Member) {
    const r = rnd();
    m.need = r < 0.4 ? 'towel' : r < 0.7 ? 'water' : 'none';
    m.got = false;
    if (m.need !== 'none') tally.needed++;
    m.obj.userData.setProp?.(m.need === 'water' ? 'cup' : m.need === 'none' ? 'racket' : null);
    setSweat(m, m.need === 'towel');
  }
  /** 高峰过了没人顶：这一波剩下的人自己签了走 */
  const flushWave = () => {
    for (const m of queue()) if (m.wave && !m.checked) selfSign(m);
  };
  const mesh = (geo: THREE.BufferGeometry, key: Parameters<AssetCtx['mat']>[0], x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, ctx.mat(key));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  // 冒汗：头边三滴浅蓝的汗珠，一上一下（要毛巾的人）
  const sweatOf = new Map<Member, THREE.Group>();
  const sweatMat = ctx.mat('jug', { noShadowReceive: true, lightUp: 0.6 });
  function setSweat(m: Member, on: boolean) {
    let g = sweatOf.get(m);
    if (on && !g) {
      g = new THREE.Group();
      g.name = 'desk:sweat';
      for (const [dx, dy] of [
        [-0.2, 1.55],
        [0.22, 1.62],
        [0.05, 1.78],
      ]) {
        const d = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.06), sweatMat);
        d.position.set(dx, dy, 0.05);
        g.add(d);
      }
      m.obj.add(g);
      sweatOf.set(m, g);
    }
    if (g) g.visible = on;
  }
  const stepSweat = () => {
    for (const g of sweatOf.values()) {
      if (!g.visible) continue;
      g.children.forEach((d, i) => {
        d.position.y = [1.55, 1.62, 1.78][i] - ((now * 0.6 + i * 0.33) % 1) * 0.25;
      });
    }
  };
  // 柜台上的水杯托盘（东段，铃的南边）：0..4 杯
  const tray = new THREE.Group();
  tray.name = 'desk:cups';
  tray.add(mesh(new THREE.BoxGeometry(0.36, 0.02, 0.36), 'timber', 0, 0.01, 0));
  const cupMeshes: THREE.Object3D[] = [];
  for (let i = 0; i < CUP_MAX; i++) {
    const c = mesh(
      new THREE.CylinderGeometry(0.045, 0.038, 0.12, 8),
      'clothWhite',
      -0.08 + (i % 2) * 0.16,
      0.08,
      -0.08 + Math.floor(i / 2) * 0.16,
    );
    tray.add(c);
    cupMeshes.push(c);
  }
  tray.position.set(BELL.x, BELL.y - 0.06, BELL.z + 0.0);
  const TRAY_AT = tray.position.clone().setY(tray.position.y + 0.1);
  ctx.mats.prepare(tray);
  scene.add(tray);
  tray.visible = false;
  function setCups(n: number) {
    cups = Math.max(0, Math.min(CUP_MAX, n));
    tray.visible = ctl.on;
    cupMeshes.forEach((c, i) => {
      c.visible = i < cups;
    });
  }
  // 扫码枪：铃旁边台面上的一把（深色枪身 + 蓝窗）
  const scanner = new THREE.Group();
  scanner.name = 'desk:scanner';
  scanner.add(mesh(new THREE.BoxGeometry(0.12, 0.1, 0.26), 'ironwork', 0, 0.05, 0));
  scanner.add(mesh(new THREE.BoxGeometry(0.09, 0.16, 0.09), 'ironwork', 0, 0.08, 0.1));
  scanner.add(mesh(new THREE.BoxGeometry(0.1, 0.05, 0.03), 'jug', 0, 0.06, -0.13));
  scanner.position.set(BELL.x, BELL.y - 0.08, BELL.z + 0.38);
  scanner.rotation.y = 0.5;
  scanner.visible = false;
  ctx.mats.prepare(scanner);
  scene.add(scanner);
  // 签到本：铃北边台面上一块夹板（游戏层接上才摆；点它 = 签到）
  const clip = new THREE.Group();
  clip.name = 'desk:clipboard';
  clip.add(mesh(new THREE.BoxGeometry(0.26, 0.02, 0.34), 'timber', 0, 0.01, 0));
  clip.add(mesh(new THREE.BoxGeometry(0.22, 0.012, 0.28), 'clothWhite', 0, 0.026, 0.02));
  clip.add(mesh(new THREE.BoxGeometry(0.1, 0.03, 0.04), 'ironwork', 0, 0.035, -0.15));
  clip.position.set(BELL.x - 0.05, BELL.y - 0.08, BELL.z - 0.42);
  clip.rotation.y = 0.25;
  clip.visible = false;
  ctx.mats.prepare(clip);
  scene.add(clip);
  const CLIP_AT = clip.position.clone().setY(clip.position.y + 0.05);
  // 自助签到机：排队那条引导道东边、大门里（立柱 + 斜屏）
  const KIOSK_AT: V2 = [59.15, 6.9];
  const KIOSK_STAND: V2 = [58.45, 6.95];
  const kiosk = new THREE.Group();
  kiosk.name = 'desk:kiosk';
  kiosk.add(mesh(new THREE.BoxGeometry(0.62, 0.12, 0.5), 'counter', 0, 0.06, 0));
  kiosk.add(mesh(new THREE.BoxGeometry(0.26, 0.9, 0.22), 'counter', 0, 0.55, 0));
  const head = new THREE.Group();
  head.add(mesh(new THREE.BoxGeometry(0.6, 0.48, 0.14), 'counterTop', 0, 0, 0));
  head.add(mesh(new THREE.BoxGeometry(0.46, 0.34, 0.04), 'signBoard', 0, 0, -0.08));
  head.position.set(0, 1.18, 0);
  head.rotation.x = 0.35;
  kiosk.add(head);
  kiosk.position.set(KIOSK_AT[0], o.groundAt(KIOSK_AT[0], KIOSK_AT[1]), KIOSK_AT[1]);
  kiosk.rotation.y = -P / 2;
  kiosk.visible = false;
  ctx.mats.prepare(kiosk);
  scene.add(kiosk);
  // 自取毛巾架：去水站的路上（木架 + 一排卷好的毛巾）
  const RACK_POS: V2 = [57.75, 10.7];
  const RACK_AT: V2 = [57.05, 10.55];
  const RACK_MAX = 6;
  let rackN = RACK_MAX;
  const rack = new THREE.Group();
  rack.name = 'desk:rack';
  for (const dx of [-0.42, 0.42]) rack.add(mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), 'timber', dx, 0.475, 0));
  for (const y of [0.42, 0.82]) rack.add(mesh(new THREE.BoxGeometry(0.92, 0.06, 0.3), 'timber', 0, y, 0));
  const rackTowels: THREE.Object3D[] = [];
  for (let i = 0; i < RACK_MAX; i++) {
    const t = buildTowel(ctx);
    t.scale.setScalar(0.8);
    t.rotation.y = P / 2;
    t.position.set(-0.27 + (i % 3) * 0.27, i < 3 ? 0.85 : 0.45, 0);
    rack.add(t);
    rackTowels.push(t);
  }
  const syncRack = () => {
    for (const [i, t] of rackTowels.entries()) t.visible = i < rackN;
  };
  rack.position.set(RACK_POS[0], o.groundAt(RACK_POS[0], RACK_POS[1]), RACK_POS[1]);
  rack.rotation.y = P / 2;
  rack.visible = false;
  ctx.mats.prepare(rack);
  scene.add(rack);
  let rackT = 0;
  // 熟练的奖励在场景里看得见（简单几何，美术代理以后统一重画；清单在 jobs-service.md）：
  // 大毛巾车：车上多一层卷好的毛巾
  const bigCart = new THREE.Group();
  bigCart.name = 'desk:bigCart';
  for (let i = 0; i < 4; i++) {
    const t = buildTowel(ctx);
    t.position.set(-0.36 + i * 0.24, 0, 0);
    t.rotation.y = P / 2;
    bigCart.add(t);
  }
  if (cart) {
    cart.updateMatrixWorld(true);
    bigCart.position.copy(cart.localToWorld(new THREE.Vector3(0, 1.02, 0)));
  }
  bigCart.visible = false;
  scene.add(bigCart);
  // 叫得出名字：柜台南段西头立一块软木板，钉着几张会员的照片
  const photos = new THREE.Group();
  photos.name = 'desk:photos';
  photos.add(mesh(new THREE.BoxGeometry(0.5, 0.36, 0.04), 'timber', 0, 0.2, 0));
  const PHOTO_KEYS = ['clothWhite', 'canvasStripe', 'clothWhite', 'signBoard'] as const;
  for (let i = 0; i < 4; i++)
    photos.add(
      mesh(new THREE.BoxGeometry(0.09, 0.11, 0.02), PHOTO_KEYS[i], -0.16 + i * 0.107, 0.22 + (i % 2) * 0.03, 0.03),
    );
  photos.position.set(55.45, COUNTER.h, 9.55);
  photos.rotation.x = -0.25;
  photos.visible = false;
  ctx.mats.prepare(photos);
  scene.add(photos);
  // 冰毛巾柜：水站西边一台蓝色小冰柜（搭冰毛巾的人少喝一半水）
  const COOLER_AT: V2 = [52.65, 10.45];
  const cooler = new THREE.Group();
  cooler.name = 'desk:cooler';
  cooler.add(mesh(new THREE.BoxGeometry(0.6, 0.85, 0.5), 'canvasStripe', 0, 0.425, 0));
  cooler.add(mesh(new THREE.BoxGeometry(0.62, 0.06, 0.52), 'clothWhite', 0, 0.88, 0));
  cooler.add(mesh(new THREE.BoxGeometry(0.4, 0.05, 0.02), 'ironwork', 0, 0.7, 0.26));
  cooler.position.set(COOLER_AT[0], o.groundAt(COOLER_AT[0], COOLER_AT[1]), COOLER_AT[1]);
  cooler.visible = false;
  ctx.mats.prepare(cooler);
  scene.add(cooler);
  // 员工（总监教出来的）：柜台里，总监不在时站到接待位签到；只在台面空了才去拿毛巾，换水桶慢（干得比总监粗一点）
  const STAFF_HOME: V2 = [55.0, 8.42];
  let staff: Person | null = null;
  const staffAt = () =>
    !!staff && Math.hypot(staff.x - SPOTS.deskStand[0], staff.z - SPOTS.deskStand[1]) < 0.4 && !atDesk();
  /**
   * 员工：'desk.staff' 2 时站到接待位上签到 —— 只签到（慢一倍多），不去毛巾车、不换水桶：干得粗，看得出来（会员湿着走、水桶见底）。
   * 总监走进柜台（接手）或者 'desk.staff' 1：让到旁边站着
   */
  function* staffAI(p: Person): Co {
    const home = SPOTS.deskStand;
    while (staff === p) {
      if (atDesk() || !ctl.staffWork) {
        if (Math.hypot(p.x - STAFF_HOME[0], p.z - STAFF_HOME[1]) > 0.05) yield* walk(p, [STAFF_HOME], 1.3);
        p.yaw = turnTo(p.yaw, 1.4, 0.1);
        place(p);
        pose(p, 'idle');
        yield;
        continue;
      }
      if (Math.hypot(p.x - home[0], p.z - home[1]) > 0.05) {
        yield* walk(p, [home], 1.3);
        yield* face(p, 1.25);
      }
      const m = queue().find((q) => q.state === 'serve' && !q.checked);
      if (m) {
        yield* face(p, yawOf(m.x - p.x, m.z - p.z), 0.3);
        yield* act(p, 'idle', 2.3, 0.6, () => serveNow('staff'));
        yield* wait(0.5);
        continue;
      }
      pose(p, 'idle');
      yield;
    }
  }
  const setStaff = (on: boolean) => {
    if (on && !staff) {
      const obj = coach(ctx as unknown as D3Ctx);
      obj.name = 'desk:staff';
      obj.userData.setProp?.(null);
      scene.add(obj);
      staff = { obj, x: STAFF_HOME[0], z: STAFF_HOME[1], yaw: 1.25, ph: 0, posed: '' };
      place(staff);
      spawn(staffAI(staff));
    } else if (!on && staff) {
      staff.obj.parent?.remove(staff.obj);
      staff = null;
    }
  };
  // 签到机：每 8 秒，队里站了一会儿的第三个人去机器上签（只签到，不拿毛巾；盖不满：前两个照样等人）
  let kioskT = 4;
  function* useKiosk(m: Member): Co {
    m.state = 'after';
    yield* walk(m, [KIOSK_STAND]);
    yield* face(m, P / 2);
    yield* act(m, 'pickup', 1.2, 0.6, () => {
      m.checked = true;
      say(m, '✓', 1.2, 'happy');
    });
    yield* afterServe(m);
  }
  const stepGame = (dt: number) => {
    if (!ctl.on) return;
    // 高峰的人一波来（startWave）；平时隔一阵来一个
    arriveT -= dt;
    if (arriveT <= 0) {
      if (!ctl.rush) arrive();
      arriveT = 20 * (0.7 + 0.6 * rnd());
    }
    if (ctl.kiosk) {
      kioskT -= dt;
      const q = queue().sort((a, b) => a.s - b.s);
      const m = q[2];
      if (kioskT <= 0 && m && m.state === 'queue' && m.standT > 3 && (!m.wave || m.need === 'none')) {
        kioskT = 8;
        spawn(useKiosk(m));
      }
    }
    if (ctl.rack && rackN < RACK_MAX) {
      rackT += dt;
      if (rackT > 15) {
        rackT = 0;
        rackN++;
        syncRack();
      }
    }
    // 冰毛巾柜：台面的毛巾隔 12 秒自己补一条（最多 2 条）
    if (ctl.coldTowel) {
      coolT += dt;
      if (coolT > 12) {
        coolT = 0;
        if (towels() < 2) setTowels(towels() + 1);
      }
    }
    stepSweat();
    if (staff) staff.obj.userData.update?.(dt);
  };
  let coolT = 0;
  const game: DeskGame = {
    raw() {
      return {
        here: atDesk() ? 1 : 0,
        wave: tally.wave,
        left: tally.wave - tally.fin,
        signed: tally.signed,
        needed: tally.needed,
        met: tally.met,
        unmet: tally.unmet,
        wrong: tally.wrong,
        quit: tally.quit,
      };
    },
    tail() {
      const q = queue()
        .filter((m) => m.wave)
        .sort((a, b) => b.s - a.s);
      return q[0]?.obj ?? null;
    },
    atCounter() {
      return queue().find((q) => q.state === 'serve')?.obj ?? null;
    },
    lastGuest: () => lastGuest,
    visitor(on) {
      if (on) {
        if (!visitorM) {
          visitorM = spawnMember(VISIT_AT[0], VISIT_AT[1]);
          visitorM.state = 'out';
          visitorM.yaw = P;
          visitorM.obj.userData.setProp?.('racket');
          place(visitorM);
        }
        return visitorM.obj;
      }
      if (visitorM) {
        const m = visitorM;
        visitorM = null;
        spawn(
          (function* () {
            yield* walk(m, TO_EXIT);
            dropMember(m);
          })(),
        );
      }
      return null;
    },
    tune(key, v) {
      ctl.on = true;
      clip.visible = true;
      if (key === 'desk.rush') ctl.rush = !!v;
      else if (key === 'desk.mess') startWave(Math.max(1, Math.round(v)));
      else if (key === 'desk.crowd') {
        if (v === 3) flushWave();
      } else if (key === 'desk.impatient') ctl.impatient = !!v;
      else if (key === 'desk.staff') {
        setStaff(v > 0);
        ctl.staffWork = v === 2;
      } else if (key === 'desk.serveDur') {
        ctl.serveDur = v;
        scanner.visible = v < 1;
      } else if (key === 'desk.armful') {
        ctl.armful = v;
        bigCart.visible = v > ARMFUL;
      } else if (key === 'desk.names') {
        ctl.names = !!v;
        photos.visible = !!v;
      } else if (key === 'desk.kiosk') {
        ctl.kiosk = !!v;
        kiosk.visible = !!v;
      } else if (key === 'desk.coldTowel') {
        ctl.coldTowel = !!v;
        cooler.visible = !!v;
      } else if (key === 'desk.rack') {
        ctl.rack = !!v;
        rack.visible = !!v;
        syncRack();
      }
    },
    onChore(cb) {
      choreCb = cb;
    },
    setSigner(fn) {
      signer = fn;
    },
    setSay(fn) {
      sayHook = fn;
    },
    front(n) {
      return queue()
        .sort((a, b) => a.s - b.s)
        .slice(0, n)
        .map((m) => ({
          obj: m.obj,
          need: m.need,
          wave: m.wave,
          checked: m.checked,
          got: m.got,
          serve: m.state === 'serve',
        }));
    },
    give(obj, kind, from) {
      const m = queue().find((q) => q.obj === obj);
      if (!m || !play) return '';
      if (from === 'counter' && (kind === 'towel' ? towels() : cups) <= 0) return '';
      const hand = from === 'hand' ? play.director.position.clone().setY(play.director.position.y + 1.1) : undefined;
      const r = giveThing(kind, undefined, m, hand);
      if (r === 'ok') {
        if (from === 'counter') {
          if (kind === 'towel') setTowels(towels() - 1);
          else setCups(cups - 1);
        } else play.take()?.remove();
      }
      return r;
    },
    stackAt() {
      if (towels() <= 0) return null;
      return STACK.clone().setY(STACK.y + towels() * towelH);
    },
    trayAt() {
      if (!ctl.on || cups <= 0) return null;
      return tray.position.clone().setY(tray.position.y + 0.12);
    },
    inDesk: () => {
      const [x, z] = dirXZ();
      // 站在接待位上（不是刚进口子）：口子里按住往站位走时手指正好按在那叠毛巾上，不能把这一下当成拖毛巾
      return x < COUNTER.east.x0 && Math.hypot(x - SPOTS.deskStand[0], z - SPOTS.deskStand[1]) < 1.0;
    },
    station: () => SPOTS.deskStand,
    tapGuest(obj) {
      if (play) tapGuest(play, obj);
    },
    obstacles: () => {
      const out: { x: number; z: number; r: number }[] = [];
      if (kiosk.visible) out.push({ x: KIOSK_AT[0], z: KIOSK_AT[1], r: 0.38 });
      if (rack.visible) out.push({ x: RACK_POS[0], z: RACK_POS[1], r: 0.45 });
      if (cooler.visible) out.push({ x: COOLER_AT[0], z: COOLER_AT[1], r: 0.4 });
      return out;
    },
  };

  // ── 时间表 ──
  const fired = new Set<string>();
  const sched = (k: number): [string, number, () => void][] => {
    const out: [string, number, () => void][] = [];
    // clubpark 来的：进门时刻往前推走路时间
    GATE_TIMING.inAt.forEach((t, i) => {
      out.push([`p${i}`, t - WALK_TO_GATE, arrive]);
    });
    WALK_INS.forEach(([t, n], i) => {
      const j = Math.abs((Math.sin((k + 1) * 12.9898 + i * 78.233) * 43758.5453) % 1) * 2;
      for (let g = 0; g < n; g++) out.push([`w${i}.${g}`, t + j + g * 1.4 - WALK_TO_GATE, arrive]);
    });
    GATE_TIMING.outAt.forEach((t, i) => {
      // 从长廊西头走到门洞约 22 米
      out.push([`o${i}`, t - 22 / WALK, () => spawn(leave())]);
    });
    return out;
  };
  // 开局：队里已经有三个人（截图第一帧就有队伍）
  for (let i = 0; i < 3; i++) {
    const m = spawnMember(0, 0);
    m.s = (i + 0.0) * GAP;
    const [x, z] = pathAt(LINE, m.s);
    m.x = x;
    m.z = z;
    m.state = 'queue';
    place(m);
  }
  let cartT = 0;

  const update = (dt: number) => {
    now += dt;
    const k = Math.floor(now / LOOP);
    for (const kk of [k, k + 1]) {
      // 下一轮里时刻是负的（提前出现的）在这一轮末尾触发
      for (const [id, t, f] of sched(kk)) {
        const at = kk * LOOP + t;
        const key = `${kk}:${id}`;
        if (now >= at && !fired.has(key) && at > -1) {
          fired.add(key);
          // 游戏层接上以后来人按游戏钟（stepGame），时间表里只留出门的
          if (ctl.on && !id.startsWith('o')) continue;
          f();
        }
      }
    }
    stepQueue(dt);
    stepGame(dt);
    const cur = live;
    live = [];
    for (const c of cur) if (!c.next(dt).done) live.push(c);
    stepFlying(dt);
    // 洗衣房慢慢补毛巾车（每 10 秒一卷）
    cartT += dt;
    if (cartT > 10) {
      cartT = 0;
      if (stock() < 9) setStock(stock() + 1);
    }
    for (const m of members) m.obj.userData.update?.(dt);
    if (!play) director.obj.userData.update?.(dt);
  };

  /** 手里拿的是一条毛巾 / 一杯水（游戏层） */
  const heldKind = (s: { held: { id: string } | null }): 'towel' | 'water' | null =>
    s.held?.id.startsWith('tw1-') ? 'towel' : s.held?.id.startsWith('cup1-') ? 'water' : null;

  /** 签到：有游戏层的夹板纸就开纸（签上了再按铃），没有就直接签 */
  function openSign(pp: Play): boolean {
    const m = queue().find((q) => q.state === 'serve');
    if (!m || recognizing || m.checked) return false;
    const go = (known?: boolean) =>
      pp.busy({
        name: 'serve',
        // 纸上已经签过了：只剩按铃那一下（扫码枪那一档更快）
        dur: signer ? 0.4 * ctl.serveDur : ctl.serveDur,
        pose: 'idle',
        face: m.obj.position,
        mid: () => {
          const w = serveNow('director', known, m.state === 'serve' ? m : undefined);
          if (w && !ctl.on) pp.toast(`${w} ✓ 今天第 ${served} 位`);
        },
      });
    const ask = signer?.(m.obj, { wave: m.wave, names: ctl.names }) ?? null;
    if (!ask) {
      go();
      return true;
    }
    recognizing = true;
    void ask.then(
      (r) => {
        recognizing = false;
        if (r.ok && m.state === 'serve' && !m.checked) go(r.known);
      },
      () => {
        recognizing = false;
      },
    );
    return true;
  }
  /** 手里那一样递给 m（动作键 / 点他）：对了离手 */
  function giveHeld(pp: Play, m: Member) {
    const hk = heldKind(pp.state());
    if (!hk) return;
    const it = pp.held();
    pp.busy({
      name: 'give',
      dur: 0.45,
      pose: 'pickup',
      face: m.obj.position,
      mid: () => {
        if (giveThing(hk, undefined, m, pp.director.position.clone().setY(pp.director.position.y + 1.1)) === 'ok')
          it?.remove();
      },
    });
  }
  /** 点柜台前那位（或 q1）/ 台面上的夹板：手里有东西 = 递给他；空手、他要签到 = 开夹板纸；他要东西 = 站好了等你拖过去 */
  function tapGuest(pp: Play, obj?: THREE.Object3D) {
    const m = obj ? queue().find((q) => q.obj === obj) : queue().find((q) => q.state === 'serve');
    if (!m) return;
    if (ctl.on && heldKind(pp.state())) {
      giveHeld(pp, m);
      return;
    }
    if (m.state === 'serve' && !m.checked && (!m.wave || m.need === 'none' || !ctl.on)) openSign(pp);
  }

  // ── 玩法模式的互动点（同 id 替换 play.ts 的样板） ──
  const attachPlay = (p: Play) => {
    play = p;
    tray.visible = ctl.on;
    const stats = () => {
      // 游戏层接上以后不报数（做得怎么样看队伍和人的脸色）
      if (ctl.on) {
        for (const k of ['queue', 'towels', 'water', 'served']) p.stat(k, '', null);
        return;
      }
      p.stat('queue', '队伍', `${queue().length} 人`);
      p.stat('towels', '毛巾', `${towels()}/${STACK_MAX}`);
      p.stat('water', '水', `${Math.round(water() * 100)}%`);
      p.stat('served', '已签到', served);
    };
    stats();
    let statT = 0;
    const tick = p.update.bind(p);
    p.update = (dt: number, t: number) => {
      tick(dt, t);
      statT -= dt;
      if (statT <= 0) {
        statT = 0.25;
        stats();
      }
    };
    // 签到 / 递毛巾：站在柜台转角里
    p.add({
      id: 'desk-serve',
      // 台面上的夹板（签到本）：点它 = 走进柜台、开签到的纸
      at: () => (ctl.on ? CLIP_AT : BELL),
      // 游戏层的动作一律 3（INTEG-2）；来访不再占动作键
      priority: 3,
      tool: 'tw1-',
      // 铃在东段台面上（离接待位 ≈ 1 米）
      radius: 1.3,
      stand: () => SPOTS.deskStand,
      // 下一位还没走到柜台：动作键是"等下一位"（按了不做事），不让给"和 X 说话"
      label: (s) => {
        const m = queue().find((q) => q.state === 'serve');
        if (!m) return ctl.on ? '等下一位' : '';
        if (ctl.on && heldKind(s)) return '递过去';
        if (!m.checked) return '签到';
        if (ctl.on) return '等下一位';
        return !m.hasTowel && towels() > 0 ? '递毛巾' : '';
      },
      // 柜台里面才能签（动作键只在柜台里出）；离柜台远的时候也算"能用"：点夹板 = 自己走进柜台再签
      canUse: (s) =>
        (s.x < COUNTER.east.x0 || (ctl.on && Math.hypot(s.x - CLIP_AT.x, s.z - CLIP_AT.z) > 2)) &&
        (!s.held || (ctl.on && !!heldKind(s))),
      // 动作键（备用，和点人 / 拖东西做的一样）：手里有东西 = 递过去；空手 = 签到（开夹板纸）
      onUse: (pp) => {
        const m = queue().find((q) => q.state === 'serve');
        if (!m || recognizing) return;
        if (ctl.on && heldKind(pp.state())) {
          giveHeld(pp, m);
          return;
        }
        if (m.checked) {
          // 日常（没接游戏层）：签过到、台面有毛巾 = 递毛巾
          if (!ctl.on && !m.hasTowel && towels() > 0)
            pp.busy({
              name: 'serve',
              dur: ctl.serveDur,
              pose: 'idle',
              face: m.obj.position,
              mid: () => {
                const w = serveNow();
                if (w) pp.toast(`${w} ✓ 今天第 ${served} 位`);
              },
            });
          return;
        }
        openSign(pp);
      },
      // 点夹板 / 点柜台前那位（走到接待位以后）
      onTap: (pp) => {
        if (!ctl.on) return false;
        tapGuest(pp);
        return true;
      },
    });
    // 游戏层：柜台上拿一条毛巾 / 一杯水（拿 / 放键）；拿着一样再按 = 换成另一样；没有另一样 = 放回去
    let oneN = 0;
    const takeOne = (pp: Play, kind: 'towel' | 'water') => {
      if (kind === 'towel') setTowels(towels() - 1);
      else setCups(cups - 1);
      const obj = kind === 'towel' ? buildTowel(ctx) : new THREE.Group();
      const it = pp.addItem({
        id: `${kind === 'towel' ? 'tw1' : 'cup1'}-${oneN++}`,
        name: kind === 'towel' ? '毛巾' : '水',
        obj,
        prop: kind === 'water' ? 'cup' : undefined,
        radius: 0.9,
      });
      pp.give(it);
    };
    const putOne = (kind: 'towel' | 'water') => {
      if (kind === 'towel') setTowels(towels() + 1);
      else setCups(cups + 1);
    };
    p.add({
      id: 'desk-stock',
      at: () => STACK,
      radius: 1.4,
      stand: () => SPOTS.deskStand,
      priority: 3,
      pickLabel: (s) => (!ctl.on || s.held ? '' : towels() > 0 ? '拿毛巾' : cups > 0 ? '拿水' : ''),
      canPickUp: (s) => ctl.on && !s.held && s.x < COUNTER.east.x0 && (towels() > 0 || cups > 0),
      pickBusy: { pose: 'pickup', dur: 0.3 },
      onPickUp: (pp) => takeOne(pp, towels() > 0 ? 'towel' : 'water'),
      accepts: (item, s) =>
        ctl.on && s.x < COUNTER.east.x0 && (item.id.startsWith('tw1-') || item.id.startsWith('cup1-')),
      putLabel: (item) => {
        const k = item.id.startsWith('tw1-') ? 'towel' : 'water';
        if (k === 'towel') return cups > 0 ? '换水' : '放回去';
        return towels() > 0 ? '换毛巾' : '放回去';
      },
      onPutDown: (item, pp) => {
        const k = item.id.startsWith('tw1-') ? 'towel' : 'water';
        item.remove();
        putOne(k);
        const other = k === 'towel' ? 'water' : 'towel';
        if ((other === 'towel' ? towels() : cups) > 0) takeOne(pp, other);
      },
    });
    // 毛巾车：拿一摞（3 条）
    let towelN = 0;
    const armful = new Map<string, number>();
    p.add({
      id: 'towel-cart',
      at: () => local(cart, [0.45, 0.95, 0], [53.9, 0.95, 8.7]),
      priority: 3,
      radius: 1.1,
      stand: () => towelStand(),
      pickLabel: () => (ctl.on ? '拿毛巾' : `拿毛巾（车上 ${stock()}）`),
      canPickUp: (s) => stock() > 0 && !s.held,
      onPickUp: (pp) => {
        const n = Math.min(ctl.armful, stock());
        setStock(stock() - n);
        const obj = new THREE.Group();
        for (let i = 0; i < n; i++) {
          const t = buildTowel(ctx);
          t.position.y = i * 0.13;
          obj.add(t);
        }
        obj.userData.grip = { at: [0, 0.08, 0], axis: [0, -1, 0], up: [0, 0, 1] };
        const it = pp.addItem({ id: `towel-${towelN++}`, name: `毛巾 ×${n}`, obj, radius: 0.9 });
        armful.set(it.id, n);
        pp.give(it);
      },
      accepts: (item) => item.id.startsWith('towel-'),
      putLabel: '放回车上',
      onPutDown: (item) => {
        item.remove();
        setStock(stock() + (armful.get(item.id) ?? 1));
      },
    });
    // 柜台台面：放毛巾（有人等就直接递给他）
    p.add({
      id: 'desk-handover',
      // 一托盘水放回铃旁边的托盘那儿；一摞毛巾放回那叠毛巾上
      at: () => (ctl.on && p.held()?.id.startsWith('cups-') ? TRAY_AT : STACK),
      // 毛巾叠在南段东头（离接待位 ≈ 1.1 米）
      radius: 1.4,
      stand: () => SPOTS.deskStand,
      // 端着一托盘水 / 抱着一摞毛巾回到柜台：放下是下一步
      priority: 3,
      tool: 'towel-',
      accepts: (item, s) => (item.id.startsWith('towel-') || item.id.startsWith('cups-')) && s.x < COUNTER.east.x0,
      putLabel: (item) =>
        item.id.startsWith('cups-') ? '放水杯' : ctl.on ? '放毛巾' : towelWaiter() ? '递毛巾' : '放毛巾',
      pickBusy: { pose: 'pickup', dur: 0.5 },
      onPutDown: (item, pp) => {
        item.remove();
        if (item.id.startsWith('cups-')) {
          setCups(CUP_MAX);
          return;
        }
        const waiting = !!towelWaiter();
        // 游戏层：一摞放回台面（不自动递给这一波的人：递要你自己按）
        if (ctl.on) {
          const n = armful.get(item.id) ?? 1;
          const over = towels() + n - STACK_MAX;
          setTowels(towels() + n);
          if (over > 0) setStock(stock() + over);
          return;
        }
        putTowels(armful.get(item.id) ?? 1);
        if (!ctl.on) pp.toast(waiting ? '递过去了' : `台面毛巾 ${towels()} 条`);
      },
    });
    // 水站：换水桶（从员工口出来，站在水站东边）
    p.add({
      id: 'water-swap',
      at: () => JUG,
      priority: 3,
      // 站位离水桶 1.25 米；有会员站在接水位（SPOTS.water）时总监被推开到 ≈ 1.37 米，半径留出余量
      radius: 1.5,
      stand: () => [54.6, 10.9],
      label: (s) => {
        if (ctl.on) return water() < 0.01 ? '换水桶' : !s.held && cups < CUP_MAX ? '接水' : '';
        return water() < 0.5 ? '换水桶' : '';
      },
      canUse: (s) => !s.held,
      onUse: (pp) => {
        if (ctl.on && water() >= 0.01) {
          // 接一托盘水（4 杯，用掉水桶的一格），端回柜台"放水杯"
          pp.busy({
            name: 'fill',
            dur: 1.0,
            pose: 'pickup',
            face: JUG,
            mid: () => {
              setWater(water() - 1 / levels);
              const g = new THREE.Group();
              for (let i = 0; i < 4; i++) {
                const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.12, 8), ctx.mat('clothWhite'));
                c.position.set(-0.08 + (i % 2) * 0.16, 0.06, -0.08 + Math.floor(i / 2) * 0.16);
                g.add(c);
              }
              g.userData.grip = { at: [0, 0.02, 0], axis: [0, -1, 0], up: [0, 0, 1] };
              ctx.mats.prepare(g);
              const it = pp.addItem({ id: `cups-${oneN++}`, name: '水杯', obj: g, radius: 0.9 });
              pp.give(it);
            },
          });
          return;
        }
        pp.busy({
          name: 'water',
          dur: 1.8,
          pose: 'pickup',
          face: JUG,
          mid: () => {
            setWater(1);
            chore('water.refill');
            if (!ctl.on) pp.toast('换了一桶水');
          },
        });
      },
    });
  };

  return {
    update,
    attachPlay,
    stats: () => {
      const m = queue().find((q) => q.state === 'serve');
      return {
        queue: queue().length,
        towels: towels(),
        water: water(),
        served,
        cart: stock(),
        cups,
        // 试玩脚本：柜台前那位要什么、签了没、拿到了没
        need: m?.wave ? m.need : '',
        checked: !!m?.checked,
        got: !!m?.got,
      };
    },
    game,
    debug: () => ({
      now,
      queue: queue().map((m) => ({
        s: +m.s.toFixed(2),
        st: m.state,
        ck: m.checked,
        tw: m.hasTowel,
        w: +m.waitT.toFixed(1),
      })),
      after: members
        .filter((m) => m.state === 'after' || m.state === 'out')
        .map((m) => [m.state, +m.x.toFixed(1), +m.z.toFixed(1)]),
      towels: towels(),
      water: water(),
      cart: stock(),
      served,
      director: [+director.x.toFixed(2), +director.z.toFixed(2)],
    }),
  };
}
