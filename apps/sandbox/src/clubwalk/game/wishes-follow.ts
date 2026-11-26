// S7 跟着总监走的人（大脚怪：最多 3 个朋友排成一串跟在后面）。用的是场景里那个人本身（不是替身）：长相、衣服、动作都是他。
//
// 和他原来的演出（场景的 life.ts、演员表的通勤 commute.ts）怎么不打架 —— 带走他的那一刻：
//   1. 挪出区域：scene.attach(他)，他不再跟着区域藏 / 显示（总监走到别的区域，他照样在）。原来的位置放一个看不见的占位
//      （同名、同 castId、userData 有 pose / setProp），演员表按顺序给没名字的位置编号（'#3'）时不会错位。
//   2. 锁住 position：换成一个 Vector3，x / y / z 的写入不生效，只记下来（want，调试用）。life 每步照样写位置，写不进来；
//      通勤每步读他的位置，读到的是跟着走的位置（连续的），不会当成瞬移去放替身。
//   3. 接管 visible：读出来永远是 true；演出写的值记下来（lifeVisible），放回去时再交给原来的访问器（通勤的或普通属性）。
//   4. 姿势、朝向：life 在同一步里先摆，这里后摆（游戏层的 step 在区域和演员表之后），画出来的是这里的。手里的东西先放下，回去时还给他。
// 放回去（走回原位以后）：解锁 position、还 visible、挪回原来的父节点和顺序、删占位。他今天的演出接着演；他要是在
// 演出里本来就在走动，下一步会被演出放到新的位置 —— 通勤把它当成一次瞬移处理（从出入口走过去），不会凭空出现。
import * as THREE from 'three';
import { setStride, strideOf } from '../../clubsite/people';
import type { GameHost } from './host';

export type FollowMode = 'join' | 'trail' | 'return' | 'visit' | 'leave';

interface Home {
  parent: THREE.Object3D;
  holder: THREE.Object3D;
  /** 带走时站在哪、朝哪（世界） */
  x: number;
  z: number;
  yaw: number;
  prop: string | null;
}

export interface Follower {
  readonly id: string;
  readonly obj: THREE.Object3D;
  mode: FollowMode;
  readonly home: Home;
  /** 站定时摆的姿势（吃、喝、鼓掌）；null = 站着 */
  act: string | null;
  /** 好朋友来打招呼：到了以后挥手几秒 */
  waved: number;
  /** 走过来最快多快（米/秒）：远远叫来的人用走的（1.5），不是小跑 */
  joinV: number;
  /** leave：走开去哪（关着的摊前等不到人的客人：走开一段，过一会儿再回来） */
  leaveTo: [number, number] | null;
  /** 陪他待着的那个位置（长椅上、池边躺下）；null = 排在总监身后 */
  spot: Spot | null;
  /** 坐好 / 躺好了 */
  settled: boolean;
}

/** 陪他待着时他去的位置：站哪、朝哪、坐多高（null = 站着）、做什么、手里拿什么 */
export interface Spot {
  x: number;
  z: number;
  yaw: number;
  seat: number | null;
  pose: string;
  prop: string | null;
}

interface Inner extends Follower {
  raw: { x: number; y: number; z: number };
  want: { x: number; y: number; z: number; n: number };
  lifeVisible: boolean;
  visDesc: PropertyDescriptor | undefined;
  origPos: THREE.Vector3;
  path: [number, number][];
  replanT: number;
  phase: number;
  yaw: number;
  lostT: number;
  t: number;
  actPhase: number;
  /** 一下子的动作（接过东西、鼓掌）：姿势、还剩几秒 */
  flashPose: string | null;
  flashT: number;
  /** 手里该拿什么（演出递了别的就换回来） */
  wantProp: string | null;
  seated: boolean;
}

export interface FollowOpts {
  /** 跟丢了（离总监太远太久）：他自己回去 */
  onLost(id: string): void;
  /** 走回原位、放回去了 */
  onHome(id: string): void;
  /** 来打招呼的好朋友走到跟前了 */
  onGreet(id: string, obj: THREE.Object3D): void;
}

/** 排在总监身后多远（米）：第一个、之后每个；第二个起左右错开一点（窄路上不叠成一个） */
const SLOT0 = 1.4;
const SLOT_GAP = 1.2;
const SIDE = 0.38;
/** 跟着走最快多快（米/秒）：比总监跑起来慢一点，开车、跑远了就跟丢 */
const V_MAX = 4.4;
/** 多远算跟上了 */
const CAUGHT = 1.4;
/** 多远、多久算跟丢 */
const LOST_R = 22;
const LOST_T = 3.5;
/** 回去：走多久还没到就直接放回去（秒）；离总监多远就不用演走回去（看不见） */
const RETURN_MAX = 70;
const OFFSCREEN_R = 48;
const TRAIL_STEP = 0.25;
const TRAIL_MAX = 160;

export interface TakeOpts {
  /** join：走过来最快多快（米/秒） */
  speed?: number;
  /** leave：走到哪 */
  to?: [number, number];
}

export interface Follow {
  take(id: string, obj: THREE.Object3D, mode: 'join' | 'visit' | 'leave', o?: TakeOpts): Follower | null;
  /** 让他回去（走回原位） */
  send(id: string): void;
  /** 马上放回去（换天、读档） */
  releaseAll(): void;
  get(id: string): Follower | undefined;
  has(id: string): boolean;
  list(): Follower[];
  /** 他现在在哪（世界 xz） */
  pos(id: string): [number, number] | null;
  setAct(id: string, pose: string | null): void;
  /** 去一个位置待着（坐长椅、躺下）；null = 回到总监身后 */
  setSpot(id: string, spot: Spot | null): void;
  /** 一下子的动作（接过东西 handout、鼓掌 clap）几秒 */
  flash(id: string, pose: string, sec: number): void;
  step(dt: number, order: readonly string[]): void;
}

export function createFollow(host: GameHost, o: FollowOpts): Follow {
  const { play, director, scene } = host;
  const all = new Map<string, Inner>();
  const trail: { x: number; z: number }[] = [];
  const tv = new THREE.Vector3();

  const nav = () => play.nav;
  const heightAt = (x: number, z: number, y: number) => nav().height(x, z) ?? y;

  function lockPosition(obj: THREE.Object3D) {
    const orig = obj.position;
    const raw = { x: orig.x, y: orig.y, z: orig.z };
    const want = { x: orig.x, y: orig.y, z: orig.z, n: 0 };
    const v = new THREE.Vector3();
    for (const k of ['x', 'y', 'z'] as const) {
      Object.defineProperty(v, k, {
        configurable: true,
        enumerable: true,
        get: () => raw[k],
        set: (n: number) => {
          want[k] = n;
          want.n++;
        },
      });
    }
    Object.defineProperty(obj, 'position', { configurable: true, enumerable: true, value: v });
    return { orig, raw, want };
  }

  function take(id: string, obj: THREE.Object3D, mode: 'join' | 'visit' | 'leave', to: TakeOpts = {}): Follower | null {
    const cur = all.get(id);
    if (cur) {
      // 正往回走又叫回来
      cur.mode = mode;
      cur.t = 0;
      cur.path = [];
      cur.waved = 0;
      cur.joinV = to.speed ?? V_MAX;
      cur.leaveTo = to.to ?? null;
      cur.spot = null;
      return cur;
    }
    const parent = obj.parent;
    if (!parent) return null;
    obj.updateWorldMatrix(true, false);
    tv.setFromMatrixPosition(obj.matrixWorld);
    const ud = obj.userData;
    const prop = (ud.prop?.() as string | null | undefined) ?? null;
    const idx = parent.children.indexOf(obj);
    // 1. 挪出区域 + 占位
    scene.attach(obj);
    const holder = new THREE.Object3D();
    holder.name = obj.name;
    holder.visible = false;
    Object.assign(holder.userData, {
      pose() {},
      setProp() {},
      personKind: ud.personKind,
      castId: ud.castId,
      castDressed: ud.castDressed,
      s7holder: true,
    });
    parent.add(holder);
    parent.children.splice(parent.children.indexOf(holder), 1);
    parent.children.splice(Math.max(0, idx), 0, holder);
    // 3. 接管 visible
    const visDesc = Object.getOwnPropertyDescriptor(obj, 'visible');
    const f = {} as Inner;
    Object.defineProperty(obj, 'visible', {
      configurable: true,
      enumerable: true,
      get: () => true,
      set: (v: boolean) => {
        f.lifeVisible = !!v;
      },
    });
    // 2. 锁 position
    const lk = lockPosition(obj);
    ud.setProp?.(null);
    ud.setSeat?.(null);
    ud.lookAt?.(null);
    const yaw = obj.rotation.y;
    Object.assign(f, {
      id,
      obj,
      mode,
      home: { parent, holder, x: tv.x, z: tv.z, yaw, prop },
      act: null,
      waved: 0,
      joinV: to.speed ?? V_MAX,
      leaveTo: to.to ?? null,
      raw: lk.raw,
      want: lk.want,
      lifeVisible: true,
      visDesc,
      origPos: lk.orig,
      path: [],
      replanT: 0,
      phase: 0,
      yaw,
      lostT: 0,
      t: 0,
      actPhase: 0,
      spot: null,
      settled: false,
      flashPose: null,
      flashT: 0,
      wantProp: null,
      seated: false,
    } satisfies Inner);
    all.set(id, f);
    return f;
  }

  /** 放回去：解锁、还 visible、挪回原来的父节点和顺序 */
  function restore(f: Inner) {
    const { obj, home } = f;
    Object.defineProperty(obj, 'position', { configurable: true, enumerable: true, value: f.origPos });
    f.origPos.set(f.raw.x, f.raw.y, f.raw.z);
    Object.defineProperty(
      obj,
      'visible',
      f.visDesc ?? { configurable: true, enumerable: true, writable: true, value: true },
    );
    obj.visible = f.lifeVisible;
    const p = home.parent;
    p.attach(obj);
    const i = p.children.indexOf(home.holder);
    if (i >= 0) {
      p.children.splice(p.children.indexOf(obj), 1);
      p.children.splice(i, 0, obj);
      p.remove(home.holder);
    }
    obj.rotation.y = home.yaw;
    obj.userData.setSeat?.(null);
    obj.userData.setProp?.(home.prop ?? null);
    obj.userData.pose?.('idle');
    all.delete(f.id);
    o.onHome(f.id);
  }

  function pushTrail() {
    const d = director.position;
    const h = trail[0];
    if (!h || Math.hypot(d.x - h.x, d.z - h.z) >= TRAIL_STEP) {
      trail.unshift({ x: d.x, z: d.z });
      if (trail.length > TRAIL_MAX) trail.length = TRAIL_MAX;
    }
  }

  /** 总监身后沿着他走过的路 dist 米的点 */
  function behind(dist: number): [number, number] {
    const d = director.position;
    let ax = d.x;
    let az = d.z;
    let left = dist;
    for (const p of trail) {
      const l = Math.hypot(p.x - ax, p.z - az);
      if (l >= left && l > 1e-6) {
        const k = left / l;
        return [ax + (p.x - ax) * k, az + (p.z - az) * k];
      }
      left -= l;
      ax = p.x;
      az = p.z;
    }
    return [ax, az];
  }

  /** 身后 dist 米、往左 / 右错开 side 米的点（按那一段路的方向） */
  function behindSide(dist: number, side: number): [number, number] {
    const [ax, az] = behind(dist);
    if (!side) return [ax, az];
    const [bx, bz] = behind(dist + 0.6);
    const dx = ax - bx;
    const dz = az - bz;
    const l = Math.hypot(dx, dz);
    if (l < 1e-3) return [ax, az];
    return [ax + (-dz / l) * side, az + (dx / l) * side];
  }

  function face(f: Inner, dx: number, dz: number, dt: number) {
    const want = Math.atan2(dx, dz);
    let a = want - f.yaw;
    a -= Math.round(a / (Math.PI * 2)) * Math.PI * 2;
    f.yaw += a * Math.min(1, dt * 10);
  }

  /** 朝一个点直走（沿路时一段一段） */
  function moveTo(f: Inner, tx: number, tz: number, v: number, dt: number): number {
    const ex = tx - f.raw.x;
    const ez = tz - f.raw.z;
    const l = Math.hypot(ex, ez);
    if (l < 1e-4) return 0;
    const s = Math.min(l, v * dt);
    f.raw.x += (ex / l) * s;
    f.raw.z += (ez / l) * s;
    face(f, ex, ez, dt);
    return s;
  }

  function walkPath(f: Inner, v: number, dt: number): number {
    let step = v * dt;
    let moved = 0;
    while (step > 1e-6 && f.path.length) {
      const [tx, tz] = f.path[0];
      const l = Math.hypot(tx - f.raw.x, tz - f.raw.z);
      if (l <= step) {
        moveTo(f, tx, tz, l / Math.max(dt, 1e-6), dt);
        f.raw.x = tx;
        f.raw.z = tz;
        step -= l;
        moved += l;
        f.path.shift();
      } else {
        moved += moveTo(f, tx, tz, step / Math.max(dt, 1e-6), dt);
        step = 0;
      }
    }
    return moved;
  }

  function plan(f: Inner, tx: number, tz: number) {
    f.path = nav().findPath(f.raw.x, f.raw.z, tx, tz) ?? [[tx, tz]];
  }

  function animate(f: Inner, moved: number, dt: number) {
    const ud = f.obj.userData;
    if (moved > 1e-4) {
      const stride = setStride(f.obj) || strideOf(f.obj);
      f.phase = (f.phase + moved / stride) % 1;
      ud.pose?.('walk', f.phase);
      f.actPhase = 0;
    } else {
      if (f.flashT > 0) f.flashT -= dt;
      const name =
        f.waved > 0 && f.mode !== 'leave'
          ? 'call'
          : f.flashT > 0 && f.flashPose
            ? f.flashPose
            : f.settled && f.spot
              ? f.spot.pose
              : (f.act ?? 'idle');
      const per = (ud.period?.(name) as number | undefined) ?? 3;
      f.actPhase = (f.actPhase + dt / per) % 1;
      ud.pose?.(name, f.actPhase);
    }
    // 坐着 / 站着；手里的东西（演出在同一步里可能又递了别的给他）
    const sit = moved <= 1e-4 && f.settled && f.spot?.seat != null;
    if (sit !== f.seated) {
      f.seated = sit;
      ud.setSeat?.(sit ? f.spot?.seat : null, 0);
    }
    const want = f.settled ? (f.spot?.prop ?? null) : f.wantProp;
    if ((ud.prop?.() ?? null) !== want) ud.setProp?.(want);
    f.raw.y = heightAt(f.raw.x, f.raw.z, f.raw.y);
    f.obj.rotation.y = f.yaw;
  }

  /**
   * 走回哪：带走他的那个位置（演出放他的地方）。不追演出这会儿想让他在哪：有的演出按增量挪人（x += v·dt），锁着时记下的值不可信；
   * 走回原位再放回去，绝对定位的演出下一步把他放到新位置（通勤当瞬移处理），增量的演出从原位接着演，都不会穿帮。
   */
  function homeTarget(f: Inner): [number, number] {
    return [f.home.x, f.home.z];
  }

  function step(dt: number, order: readonly string[]) {
    pushTrail();
    const d = director.position;
    let slot = 0;
    const done: Inner[] = [];
    // 排队的顺序 = 跟着的顺序（S7 的 party）
    const list = [...all.values()].sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    for (const f of list) {
      f.t += dt;
      const dd = Math.hypot(f.raw.x - d.x, f.raw.z - d.z);
      let moved = 0;
      if (f.mode === 'join' || f.mode === 'trail') {
        const want = SLOT0 + slot * SLOT_GAP;
        slot++;
        if (f.mode === 'join') {
          f.replanT -= dt;
          if (f.replanT <= 0 || !f.path.length) {
            f.replanT = 0.8;
            plan(f, d.x, d.z);
          }
          const v = Math.min(f.joinV, Math.max(Math.min(2.6, f.joinV), 2.6 + (dd - 4) * 0.18));
          moved = walkPath(f, v, dt);
          if (dd <= want + CAUGHT) f.mode = 'trail';
        } else if (f.spot) {
          const sp = f.spot;
          const gap = Math.hypot(sp.x - f.raw.x, sp.z - f.raw.z);
          if (gap > 0.05) {
            f.settled = false;
            moved = moveTo(f, sp.x, sp.z, Math.min(2.6, gap * 3 + 0.5), dt);
          } else {
            f.raw.x = sp.x;
            f.raw.z = sp.z;
            face(f, Math.sin(sp.yaw), Math.cos(sp.yaw), dt);
            f.settled = true;
          }
        } else {
          f.settled = false;
          const side = slot > 1 ? (slot % 2 ? SIDE : -SIDE) : 0;
          const [tx, tz] = behindSide(want, side);
          const gap = Math.hypot(tx - f.raw.x, tz - f.raw.z);
          if (gap > 0.06) moved = moveTo(f, tx, tz, Math.min(V_MAX, gap * 3.2 + 0.4), dt);
          else face(f, d.x - f.raw.x, d.z - f.raw.z, dt * 0.3);
        }
        if (dd > LOST_R) {
          f.lostT += dt;
          if (f.lostT > LOST_T) {
            f.lostT = 0;
            f.spot = null;
            f.settled = false;
            f.mode = 'return';
            f.t = 0;
            f.path = [];
            o.onLost(f.id);
          }
        } else f.lostT = 0;
      } else if (f.mode === 'leave') {
        // 走开一段（1.3 米/秒），站一会儿，再走回去
        const to = f.leaveTo;
        if (f.waved > 0) {
          f.waved -= dt;
          if (f.waved <= 0) {
            f.mode = 'return';
            f.t = 0;
            f.path = [];
          }
        } else if (to) {
          if (!f.path.length && f.t < 0.1) plan(f, to[0], to[1]);
          moved = walkPath(f, 1.3, dt);
          if (!f.path.length || f.t > 12) {
            f.path = [];
            f.waved = 4;
          }
        } else {
          f.mode = 'return';
          f.t = 0;
        }
      } else if (f.mode === 'visit') {
        if (f.waved > 0) {
          f.waved -= dt;
          face(f, d.x - f.raw.x, d.z - f.raw.z, dt);
          if (f.waved <= 0) {
            f.mode = 'return';
            f.t = 0;
            f.path = [];
          }
        } else {
          f.replanT -= dt;
          if (f.replanT <= 0 || !f.path.length) {
            f.replanT = 0.6;
            plan(f, d.x, d.z);
          }
          moved = walkPath(f, 2.4, dt);
          if (dd <= 1.7) {
            f.waved = 1.8;
            f.path = [];
            o.onGreet(f.id, f.obj);
          } else if (f.t > 12) {
            f.mode = 'return';
            f.t = 0;
            f.path = [];
          }
        }
      } else {
        // 走回去
        const [hx, hz] = homeTarget(f);
        const left = Math.hypot(hx - f.raw.x, hz - f.raw.z);
        if (left <= 0.35 || f.t > RETURN_MAX || dd > OFFSCREEN_R) {
          f.raw.x = hx;
          f.raw.z = hz;
          done.push(f);
          continue;
        }
        if (left < 2.5) {
          // 最后几步直走：原位常在摊车、柜台里面（导航算挡着），寻路只能到边上，再规划会把他拉回边上来回晃
          f.path = [];
          moved = moveTo(f, hx, hz, 1.6, dt);
        } else {
          f.replanT -= dt;
          if (f.replanT <= 0 || !f.path.length) {
            f.replanT = 1;
            plan(f, hx, hz);
          }
          moved = walkPath(f, 1.9, dt);
          if (!f.path.length) moved += moveTo(f, hx, hz, 1.9, dt);
        }
      }
      animate(f, moved, dt);
    }
    for (const f of done) restore(f);
  }

  return {
    take,
    send(id) {
      const f = all.get(id);
      if (!f || f.mode === 'return') return;
      f.mode = 'return';
      f.t = 0;
      f.path = [];
      f.act = null;
      f.spot = null;
      f.settled = false;
    },
    releaseAll() {
      for (const f of [...all.values()]) {
        const [hx, hz] = [f.home.x, f.home.z];
        f.raw.x = hx;
        f.raw.z = hz;
        restore(f);
      }
    },
    get: (id) => all.get(id),
    has: (id) => all.has(id),
    list: () => [...all.values()],
    pos(id) {
      const f = all.get(id);
      return f ? [f.raw.x, f.raw.z] : null;
    },
    setAct(id, pose) {
      const f = all.get(id);
      if (f) f.act = pose;
    },
    setSpot(id, spot) {
      const f = all.get(id);
      if (!f) return;
      if (!spot) {
        f.spot = null;
        f.settled = false;
        return;
      }
      if (f.spot && Math.hypot(f.spot.x - spot.x, f.spot.z - spot.z) < 0.05 && f.spot.pose === spot.pose) return;
      f.spot = spot;
      f.settled = false;
    },
    flash(id, pose, sec) {
      const f = all.get(id);
      if (!f) return;
      f.flashPose = pose;
      f.flashT = sec;
    },
    step,
  };
}
