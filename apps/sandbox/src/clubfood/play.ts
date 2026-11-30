// clubfood 的玩法接线：导航（navspec.ts，塔可车能走进去）+ 总监的活（互动点、手里的东西）。
// 活本身（垃圾桶满、脏托盘、存货、高峰的队伍）在 life.ts；这里只管"什么时候能干、按哪个键、站哪"。
//
//   倒垃圾   回收站（凉棚西南角外）：桶满了按"换垃圾袋" → 拎着袋子走到会所厨房后门（东翼东墙）按拿/放键"扔掉垃圾"
//            （开局回收站旁边就有一袋扎好的，先把它拎过去）
//   收托盘   走到桌上有脏托盘的位子按"收托盘"（一次一只，最多叠 4 只，端着走）→ 回收台（凉棚西边）按拿/放键"放回回收台"
//   补货     手推车（补货堆旁边）：空手按拿/放键"拿起 手推车" → 补货堆按"装货" → 推到缺货那辆车的后面按"补货"（一车两箱）
//   帮忙出餐 午饭高峰塔可车排长队、摊主喊"人手不够"：从车后门的铁台阶上去，站到窗口后面按住"出餐"（出餐快一倍）
// 放着不管：桌上的脏托盘多了没人坐那张桌、鸟来翻；桶满了地上掉垃圾、客人嫌臭；车卖光了关窗、队伍散了 —— 满意度往下掉。
// 总监在这里干活，外面球场的活就没人做（玩法准则 2 的取舍，和 clubdesk / clubplaza 一样）。
import * as THREE from 'three';
import { foodDims, tempLeft } from '../clubsite/game/posts-service';
import { coach } from '../clubsite/people';
import { type Hud, type Item, mountPlay, type Play, type PlayState } from '../clubsite/play';
import type { RegionJobs } from '../clubsite/region';
import type { AssetCtx } from './ctx';
import type { FoodLife, StallId } from './life';
import { STALL_ZH, STOCKED } from './life';
import { foodNavSpec } from './navspec';

export interface FoodPlayEnv {
  scene: THREE.Scene;
  // biome-ignore lint/suspicious/noExplicitAny: 场景自己那份 PixelPipeline（结构同 clubsite/play 的 PipeLike）
  pipe: any;
  canvas: HTMLCanvasElement;
  groundAt(x: number, z: number): number;
}

/** 第一步：导航 + 相机（life 建好之前；life 的气泡要用 play.say / play.bubble） */
export function mountFoodPlay(env: FoodPlayEnv): Play & { hud: Hud } {
  const { scene } = env;
  const director = scene.getObjectByName('slot:director') as THREE.Object3D;
  return mountPlay({
    scene,
    pipe: env.pipe,
    canvas: env.canvas,
    director,
    start: [director.position.x, director.position.z],
    yaw: director.rotation.y,
    nav: foodNavSpec(scene, env.groundAt, true),
    // 横屏的取景就是白模的横屏（左边会所、右边中心球场西头）：横屏相机基本不动，竖屏跟着总监
    camera: { lead: { portrait: 1.4, landscape: 0.5 }, view: { x0: -64, x1: -2, z0: -62, z1: 18 } },
    hint: '按住画面往手指走 · 点地面走过去',
  });
}

/** 游戏层（顶岗 + 熟练）接进来以后：干完一件活报一声；托盘一次能端几只（大托盘） */
export interface FoodBus {
  chore(kind: string, n?: number): void;
  trayMax: number;
  /** 游戏层接上了：不出提示（"去收一下"这类话），做得怎么样看场面 */
  quiet?: boolean;
}

/** 第二步：总监的活（互动点 + 手里的东西），life 建好之后 */
export function registerFoodJobs(play: Play, life: FoodLife, bus: FoodBus = { chore: () => {}, trayMax: 4 }) {
  const J = life.jobs;
  const { scene } = play;
  const toastIf = (pp: Play, text: string, sec?: number) => {
    if (!bus.quiet) pp.toast(text, sec);
  };
  const up = (p: THREE.Vector3, dy: number) => p.clone().setY(p.y + dy);
  // 收起来不用的东西挂在这里（看不见）
  const away = new THREE.Group();
  away.name = 'food-away';
  away.visible = false;
  scene.add(away);

  // 客人当挡路圆
  play.addBlocker(() => life.people());

  // ── 手里的东西 ──
  // 垃圾袋：开局回收站旁边有一袋扎好的（白模里的那袋）
  const bagSlot = scene.getObjectByName('slot:trash-bag');
  const bag = bagSlot
    ? play.addItem({
        id: 'bag',
        name: '垃圾袋',
        obj: bagSlot,
        grip: bagSlot.userData.grip,
        carrySpeed: 2.6,
        radius: 1.5,
      })
    : null;
  if (bag && bagSlot) bag.place(bagSlot.position.x, bagSlot.position.z, bagSlot.rotation.y);
  // 一摞托盘：手里"拿着"一个看不见的把手（push 姿势 = 两手在身前端着）；看得见的那摞由 life.post 跟到两手中间
  const handle = new THREE.Group();
  handle.name = 'stack-handle';
  const stack = play.addItem({
    id: 'stack',
    name: '托盘',
    obj: handle,
    grip: { at: [0, 0, 0], axis: [0, 0, 1], up: [0, 1, 0] },
    carryPose: 'push',
    carrySpeed: 2.4,
    droppable: false,
  });
  stack.stow(away);
  // 手推车（补货）
  const truck = J.handTruck
    ? play.addItem({
        id: 'truck',
        name: '手推车',
        obj: J.handTruck,
        grip: J.handTruck.userData.grip,
        carryPose: 'push',
        carrySpeed: 2.1,
        radius: 1.2,
      })
    : null;
  if (truck && J.handTruck) truck.place(J.handTruck.position.x, J.handTruck.position.z, J.handTruck.rotation.y);

  const holding = (s: PlayState, id: string) => s.held?.id === id;

  // ── 倒垃圾：回收站 → 厨房后门 ──
  const binAt = up(J.binAt(), 0);
  play.add({
    id: 'bins',
    at: () => binAt,
    radius: 2.0,
    priority: 1,
    stand: () => [binAt.x, binAt.z],
    label: (s) => (!s.held && Math.max(...J.bins()) >= 0.3 ? '换垃圾袋' : ''),
    canUse: (s) => !s.held && Math.max(...J.bins()) >= 0.3,
    onUse: (p) =>
      p.busy({
        name: 'bag',
        dur: 1.6,
        pose: 'pickup',
        face: binAt.clone().setZ(binAt.z - 1),
        mid: () => {
          const f = J.bagOut();
          if (bag) {
            bag.obj.visible = true;
            p.give(bag);
          }
          toastIf(p, f >= 1 ? '换好了 · 拎到会所厨房后门' : '换了新袋子 · 拎到厨房后门');
        },
      }),
  });
  const door = J.kitchenDoor();
  play.add({
    id: 'kitchen',
    at: () => up(door, 1.0),
    radius: 1.6,
    stand: () => [door.x, door.z],
    accepts: (it) => it.id === 'bag',
    putLabel: '扔掉垃圾',
    onPutDown: (it, p) => {
      it.stow(away);
      bus.chore('food.trash');
      toastIf(p, '垃圾扔进厨房后门的大桶');
    },
    pickBusy: { pose: 'dump', dur: 0.9 },
  });

  // ── 收托盘：离总监最近的脏托盘 → 回收台 ──
  const target = new THREE.Vector3(1e4, 0, 1e4);
  let tgt: ReturnType<typeof J.nearestDirty> = null;
  const pickTarget = () => {
    const s = play.state();
    tgt = J.nearestDirty(new THREE.Vector3(s.x, 0, s.z), 12);
    if (tgt) target.copy(tgt.pos);
    else target.set(1e4, 0, 1e4);
  };
  play.add({
    id: 'tray',
    at: () => target,
    radius: 1.35,
    priority: 2,
    label: (s) => {
      if (!tgt) return '';
      if (s.held && !holding(s, 'stack')) return '';
      return J.stack() >= bus.trayMax ? '端满了' : '收托盘';
    },
    canUse: (s) => !!tgt && (!s.held || holding(s, 'stack')) && J.stack() < bus.trayMax,
    onUse: (p) => {
      const ref = tgt;
      if (!ref) return;
      p.busy({
        name: 'collect',
        dur: 0.6,
        pose: 'pickup',
        face: ref.pos.clone(),
        mid: () => {
          if (J.collect(ref) && !p.held()) p.give(stack);
          if (J.stack() >= bus.trayMax) toastIf(p, '端满了：送回回收台');
        },
      });
    },
  });
  const ret = J.trayReturnAt();
  play.add({
    id: 'tray-return',
    at: () => up(ret, 1.0),
    radius: 1.5,
    stand: () => [ret.x, ret.z],
    accepts: (it) => it.id === 'stack',
    putLabel: () => `放回回收台 ${J.stack()} 只`,
    onPutDown: (it, p) => {
      const n = J.returnStack();
      it.stow(away);
      if (n) bus.chore('food.tray', n);
      toastIf(p, `收回 ${n} 只托盘`);
    },
  });

  // ── 补货：手推车 → 补货堆装货 → 车后面卸货 ──
  const supply = J.supplyAt();
  play.add({
    id: 'supply',
    at: () => up(supply, 0.8),
    radius: 1.6,
    stand: () => [supply.x, supply.z],
    label: (s) => (holding(s, 'truck') ? (J.truckLoad() >= 2 ? '装满了' : '装货') : ''),
    canUse: (s) => holding(s, 'truck') && J.truckLoad() < 2,
    onUse: (p) =>
      p.busy({
        name: 'load',
        dur: 1.2,
        pose: 'pickup',
        mid: () => {
          J.setTruckLoad(2);
          toastIf(p, '装了两箱 · 推到缺货的车后面');
        },
      }),
  });
  for (const id of STOCKED as StallId[]) {
    const back = J.backOf(id);
    play.add({
      id: `restock-${id}`,
      at: () => up(back, 1.0),
      radius: 1.5,
      stand: () => [back.x, back.z],
      label: (s) => (holding(s, 'truck') && J.truckLoad() > 0 && J.stock(id) < 0.85 ? `给${STALL_ZH[id]}补货` : ''),
      canUse: (s) => holding(s, 'truck') && J.truckLoad() > 0 && J.stock(id) < 0.85,
      onUse: (p) =>
        p.busy({
          name: 'restock',
          dur: 1.4,
          pose: 'pickup',
          mid: () => {
            J.restock(id);
            J.setTruckLoad(J.truckLoad() - 1);
            bus.chore('food.stock');
            toastIf(p, `${STALL_ZH[id]}补满了`);
          },
        }),
    });
  }

  // ── 帮忙出餐：塔可车窗口后面（车地板 0.85 上）按住 ──
  const helper = J.helperAt();
  play.add({
    id: 'help',
    at: () => up(helper, 1.0),
    radius: 0.9,
    priority: 3,
    noMark: false,
    label: (s) => (s.y > 0.5 ? (J.tacoQueue() > 0 ? '出餐' : '没人排队') : ''),
    canUse: (s) => s.y > 0.5 && J.tacoQueue() > 0 && !s.held,
    pose: 'feed',
    onUse: () => J.setHelping(true),
    onHold: () => {
      J.setHelping(true);
      return J.tacoQueue() > 0;
    },
    onRelease: () => J.setHelping(false),
  });

  // ── 顶栏 + 提示 ──
  let statT = 0;
  let wasRush = false;
  const warned = { bins: false, dirty: false, stock: false };
  const low = () => (STOCKED as StallId[]).filter((id) => J.stock(id) < 0.3).map((id) => STALL_ZH[id]);
  return {
    /** 每步（play.update + life.post 之后） */
    update(dt: number) {
      pickTarget();
      // 托盘都送回去了 → 把手收起来
      if (stack.where === 'held' && J.stack() === 0) {
        play.take();
        stack.stow(away);
      }
      // 不在车里了 → 不算帮忙
      if (play.state().y < 0.5) J.setHelping(false);
      statT -= dt;
      if (statT > 0) return;
      statT = 0.25;
      const st = life.state;
      play.stat('mood', '满意', `${Math.round(st.mood)}%`);
      play.stat('sold', '卖出', st.sold);
      play.stat('dirty', '脏托盘', st.dirty);
      play.stat('bins', '垃圾桶', `${Math.round(Math.min(1, Math.max(...st.bins)) * 100)}%`);
      const l = low();
      play.stat('stock', '缺货', l.length ? l.join('、') : null);
      play.stat('stack', '手上', J.stack() ? `${J.stack()} 只托盘` : null);
      if (st.rush && !wasRush) toastIf(play, '午饭高峰 · 塔可车要排长队了', 2.6);
      if (st.rush && st.tacoQueue >= 5 && !st.helping && !warned.stock) {
        warned.stock = true;
        toastIf(play, '塔可车人手不够：从车后门上去，站到窗口后面按住"出餐"', 3.2);
      }
      wasRush = st.rush;
      if (!st.rush) warned.stock = false;
      if (Math.max(...st.bins) >= 1 && !warned.bins) {
        warned.bins = true;
        toastIf(play, '回收站满了 · 去换垃圾袋', 2.6);
      } else if (Math.max(...st.bins) < 0.8) warned.bins = false;
      if (st.dirty >= 4 && !warned.dirty) {
        warned.dirty = true;
        toastIf(play, '桌上的脏托盘多了 · 去收一下', 2.6);
      } else if (st.dirty < 2) warned.dirty = false;
    },
    items: { bag, stack, truck } as Record<string, Item | null>,
  };
}

/**
 * 游戏层的接口（clubwalk/game/jobs-service.ts）。餐车的一班 = 座位上的一波饮料单（tune 'food.mess' N）：
 * 一次最多挂三张，送完一张再来一张；客人头上的泡是那样东西的图（冒热气的杯子 / 带冰块的杯子，演出画），不写字。
 * 总监去咖啡车 / 鲜果水窗口"取"→ 端过去"递过去"。端在手上越久越不热 / 不冰（保温灯、冰桶慢一半）。
 * 送错了：客人看一眼杯子、摇头不要（杯子还在手上，可以给要这样的人，或者放回窗口）。60 秒没送到：客人"算了"。
 * 咖啡车窗口挂一串单子（这一波还剩几张，3D），送掉一张少一张。
 * probe：served / temp / tidy（posts-service 的 foodDims）+ _work（手上端着一杯）+ _left（这一波还剩几张）+ _wrong / _cold（第一次吃亏的提示）。
 */
export interface FoodJobsExt {
  orders(): readonly { obj: THREE.Object3D; kind: 'hot' | 'cold' }[];
  guest(): THREE.Object3D | null;
  /** 第二天来找总监的人：座位上随便一位（on = false 不用管） */
  visitor(on: boolean): THREE.Object3D | null;
  /**
   * 手里那一杯递给 who（review-3 第十条：从手里拖到人身上）：'ok' 送对了（离手）、'wrong' 他要的不是这个（"……"，杯子还在手上）、
   * '' 他没点东西 / 手里没杯子
   */
  deliverTo(who: THREE.Object3D): 'ok' | 'wrong' | '';
  /** 人当场说的一句交给游戏层（host.say）；null = 照旧 play.say */
  setSay(fn: ((obj: THREE.Object3D, text: string, mood?: string) => void) | null): void;
}

export function foodGameJobs(play: Play, life: FoodLife, bus: FoodBus, ctx: AssetCtx): RegionJobs & FoodJobsExt {
  const G = life.game;
  let chore: (kind: string, n?: number) => void = () => {};
  bus.chore = (k, n) => chore(k, n);
  bus.quiet = true;
  const ctl = { lamp: false, ice: false, fridge: false, staffWork: false };
  // 确定性的小随机（不用 Math.random）
  let seed = 0x2f6e2b1;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  type Kind = 'hot' | 'cold';
  interface Order {
    who: THREE.Object3D;
    kind: Kind;
    t0: number;
    /** 自取冷柜：这位自己去拿的时刻（-1 = 不自己拿） */
    self: number;
  }
  /** 这一波：一共几张、还没挂出来的、送对的、送错过几次、凉了的、等不及走掉的、送对那几杯的冷热 */
  const tally = { wave: 0, pending: 0, right: 0, wrong: 0, cold: 0, gone: 0, temps: [] as number[] };
  const open: Order[] = [];
  let cup: { item: Item; kind: Kind; t0: number } | null = null;
  let cupN = 0;
  let lastGuest: THREE.Object3D | null = null;
  let nextOpen = 0;
  const now = () => play.state().t;
  const WIN: Record<Kind, THREE.Vector3> = { hot: G.windowOf('coffee'), cold: G.windowOf('agua') };
  const NAME: Record<Kind, string> = { hot: '热咖啡', cold: '冰水' };
  const slow = (k: Kind) => (k === 'hot' ? ctl.lamp : ctl.ice);
  const ORDER_WAIT = 60;
  let sayHook: ((obj: THREE.Object3D, text: string, mood?: string) => void) | null = null;
  const say = (who: THREE.Object3D, text: string, sec: number, mood?: string) => {
    if (sayHook) sayHook(who, text, mood);
    else play.say(who, text, sec);
  };

  // ── 场景里看得见的：单子串、保温灯、冰桶、自取冷柜、员工（简单几何，清单在 jobs-service.md） ──
  const mesh = (geo: THREE.BufferGeometry, key: Parameters<AssetCtx['mat']>[0], x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, ctx.mat(key));
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  };
  const rail = new THREE.Group();
  rail.name = 'food:tickets';
  rail.add(mesh(new THREE.BoxGeometry(1.3, 0.03, 0.03), 'ironwork', 0, 0, 0));
  const tickets: THREE.Object3D[] = [];
  for (let i = 0; i < 8; i++) {
    const t = mesh(new THREE.BoxGeometry(0.11, 0.16, 0.01), 'clothWhite', -0.56 + i * 0.16, -0.1, 0.02);
    t.rotation.z = (i % 2 ? 1 : -1) * 0.08;
    rail.add(t);
    tickets.push(t);
  }
  rail.position.copy(WIN.hot).add(new THREE.Vector3(0.0, 2.05, 0.35));
  const lampObj = new THREE.Group();
  lampObj.name = 'food:heatLamp';
  lampObj.add(mesh(new THREE.BoxGeometry(0.5, 0.12, 0.3), 'ironwork', 0, 0, 0));
  lampObj.add(mesh(new THREE.BoxGeometry(0.42, 0.03, 0.22), 'flowerYellow', 0, -0.07, 0));
  lampObj.position.copy(WIN.hot).add(new THREE.Vector3(0.75, 1.75, 0.3));
  const iceObj = new THREE.Group();
  iceObj.name = 'food:iceBucket';
  iceObj.add(mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.4, 10), 'ironwork', 0, 0.2, 0));
  iceObj.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10), 'clothWhite', 0, 0.4, 0));
  iceObj.position.copy(WIN.cold).add(new THREE.Vector3(0.9, 0, 0.6));
  const fridge = new THREE.Group();
  fridge.name = 'food:fridge';
  fridge.add(mesh(new THREE.BoxGeometry(0.7, 1.6, 0.55), 'clothWhite', 0, 0.8, 0));
  fridge.add(mesh(new THREE.BoxGeometry(0.56, 1.1, 0.02), 'canvasStripe', 0, 0.95, 0.285));
  const FRIDGE_AT = WIN.cold.clone().add(new THREE.Vector3(2.2, 0, 1.6));
  fridge.position.copy(FRIDGE_AT);
  for (const o of [rail, lampObj, iceObj, fridge]) {
    ctx.mats.prepare(o);
    play.scene.add(o);
  }
  lampObj.visible = false;
  iceObj.visible = false;
  fridge.visible = false;
  play.addBlocker(() => (fridge.visible ? { x: FRIDGE_AT.x, z: FRIDGE_AT.z, r: 0.5 } : null));
  const syncRail = () => {
    const n = Math.min(tickets.length, tally.pending + open.length);
    tickets.forEach((t, i) => {
      t.visible = i < n;
    });
  };
  let staffObj: THREE.Object3D | null = null;
  let staffT = 0;
  const setStaff = (v: number) => {
    ctl.staffWork = v === 2;
    if (v > 0 && !staffObj) {
      staffObj = coach(ctx as never);
      staffObj.name = 'food:staff';
      staffObj.userData.setProp?.('cup');
      staffObj.position.copy(WIN.cold).add(new THREE.Vector3(0.9, 0, -0.4));
      play.scene.add(staffObj);
    } else if (v === 0 && staffObj) {
      staffObj.removeFromParent();
      staffObj = null;
    }
  };

  const ordering = new Set<THREE.Object3D>();
  const openOne = () => {
    const seated = G.seated().filter((o) => !ordering.has(o));
    if (!seated.length) return false;
    const who = seated[Math.floor(rnd() * seated.length)];
    const kind: Kind = rnd() < 0.5 ? 'hot' : 'cold';
    open.push({ who, kind, t0: now(), self: ctl.fridge && kind === 'cold' && rnd() < 0.5 ? now() + 8 : -1 });
    ordering.add(who);
    tally.pending--;
    return true;
  };
  const close = (o: Order) => {
    open.splice(open.indexOf(o), 1);
    ordering.delete(o.who);
    lastGuest = o.who;
    syncRail();
  };
  const mess = (n: number) => {
    for (const o of [...open]) close(o);
    Object.assign(tally, { wave: n, pending: n, right: 0, wrong: 0, cold: 0, gone: 0, temps: [] });
    nextOpen = 0;
    syncRail();
  };
  const giveUpAll = () => {
    for (const o of [...open]) {
      if (o.who.visible) say(o.who, '算了…', 1.6, 'tired');
      tally.gone++;
      close(o);
    }
    tally.gone += tally.pending;
    tally.pending = 0;
    syncRail();
  };
  syncRail();

  // ── 取一杯（窗口）/ 放回去 ──
  for (const k of ['hot', 'cold'] as Kind[]) {
    const w = WIN[k];
    const at = w.clone().setY(w.y + 1.3);
    play.add({
      id: `food-fetch-${k}`,
      at: () => at,
      radius: 1.7,
      priority: 3,
      stand: () => [w.x + 0.9, w.z],
      label: (s) => (open.length && !s.held ? `取${NAME[k]}` : ''),
      canUse: (s) => open.length > 0 && !s.held,
      onUse: (p) =>
        p.busy({
          name: 'fetch',
          dur: 0.6,
          pose: 'pickup',
          mid: () => {
            const item = p.addItem({
              id: `food-cup-${cupN++}`,
              name: NAME[k],
              obj: new THREE.Group(),
              prop: 'cup',
              droppable: false,
            });
            p.give(item);
            cup = { item, kind: k, t0: now() };
          },
        }),
      accepts: (it) => !!cup && it.id === cup.item.id && cup.kind === k,
      putLabel: '放回去',
      onPutDown: (it) => {
        it.remove();
        cup = null;
      },
    });
  }
  // ── 递过去：离总监最近的那张单 ──
  const whoAt = new THREE.Vector3();
  const nearest = (): Order | null => {
    const d = play.director.position;
    let best: Order | null = null;
    let bd = 1e9;
    for (const o of open) {
      const q = o.who.getWorldPosition(whoAt);
      const dd = Math.hypot(q.x - d.x, q.z - d.z);
      if (dd < bd) {
        bd = dd;
        best = o;
      }
    }
    return best;
  };
  /** 送一杯给 o（动作键 / 拖到他身上）：对了离手，错了他"……"、杯子还在手上 */
  const deliver = (o: Order, it: Item): 'ok' | 'wrong' => {
    if (!cup) return 'wrong';
    if (cup.kind !== o.kind) {
      tally.wrong++;
      say(o.who, '……', 1.4, '?');
      return 'wrong';
    }
    it.remove();
    const t = tempLeft(now() - cup.t0, slow(cup.kind));
    tally.temps.push(t);
    tally.right++;
    if (t < 0.5) tally.cold++;
    const good = t > 0.6;
    say(
      o.who,
      good ? (o.kind === 'hot' ? '还热！正好' : '冰的！正好') : t > 0.25 ? '温了…' : '凉了…',
      1.8,
      good ? 'happy' : 'sad',
    );
    chore('food.serve');
    cup = null;
    close(o);
    return 'ok';
  };
  play.add({
    id: 'food-deliver',
    at: () => {
      const o = nearest();
      return o ? o.who.getWorldPosition(whoAt).setY(whoAt.y + 1.2) : whoAt.set(0, -50, 0);
    },
    // 座位那一片（端着一杯时拿 / 放那一格一直在：按住它拖到人身上 = 递；轻点 = 端去给最近那张单）
    radius: 14,
    priority: 3,
    tool: 'food-cup',
    // 点人由游戏层的点击路由管（点哪位递给哪位）；这一格只给拿 / 放键（备用：端去给最近那张单）
    tapToUse: false,
    accepts: (it) => !!cup && it.id === cup.item.id && open.length > 0,
    putLabel: '递过去',
    pickBusy: { pose: 'pickup', dur: 0.4 },
    onPutDown: (it, p) => {
      const o = nearest();
      if (!cup || !o) return;
      // 客人坐在长凳上、隔着桌子：2.6 米以内够得着；远的 = 端着走过去再递
      if (o.who.getWorldPosition(whoAt).distanceTo(p.director.position) > 2.6) {
        p.give(it);
        const who = o.who;
        p.approach({ at: () => who.getWorldPosition(whoAt), radius: 2.4 }, () => {
          const h = p.held();
          const q = open.find((x) => x.who === who);
          if (h && q && cup && h.id === cup.item.id) deliver(q, h);
        });
        return;
      }
      // 送错了：他看一眼杯子，摇头不要；杯子还在手上
      if (deliver(o, it) === 'wrong') p.give(it);
    },
  });

  const step = (dt: number) => {
    if (cup && cup.item.where !== 'held') cup = null;
    // 这一波的单都了了，手上还端着一杯：交回窗口（不然拿不了别的东西）
    if (cup && tally.wave > 0 && tally.pending + open.length === 0) {
      cup.item.remove();
      cup = null;
    }
    // 等太久 / 人走了：算了
    for (const o of [...open]) {
      if (!o.who.visible || now() - o.t0 > ORDER_WAIT) {
        if (o.who.visible) say(o.who, '算了…', 1.6, 'tired');
        tally.gone++;
        close(o);
      } else if (o.self > 0 && now() > o.self) {
        // 自取冷柜：自己去拿了（不算总监的活）
        tally.right++;
        tally.temps.push(0.9);
        say(o.who, '我自己拿', 1.4);
        close(o);
      }
    }
    // 员工（干得粗）：只管冰水，隔 12 秒送一杯；热咖啡他不管
    if (staffObj && ctl.staffWork) {
      staffT += dt;
      const o = open.find((q) => q.kind === 'cold');
      staffObj.userData.pose?.(o ? 'pickup' : 'idle', o ? (staffT % 1.2) / 1.2 : 0);
      if (o && staffT > 12) {
        staffT = 0;
        tally.right++;
        tally.temps.push(0.7);
        say(o.who, '谢谢', 1.2, 'happy');
        close(o);
      }
    }
    staffObj?.userData.update?.(dt);
    // 挂单：一次最多三张，隔 2 秒挂一张
    nextOpen -= dt;
    if (tally.pending > 0 && open.length < 3 && nextOpen <= 0) {
      nextOpen = 2;
      openOne();
      syncRail();
    }
  };

  // 塔可车：总监在窗口后面帮着出餐（helped），每一份算一件活（不进这一班的分）
  let helped = G.helped();
  const stepTaco = () => {
    const h = G.helped();
    if (h > helped) chore('food.serve', h - helped);
    helped = h;
  };

  return {
    step: (dt) => {
      stepTaco();
      step(dt);
    },
    orders: () => open.map((o) => ({ obj: o.who, kind: o.kind })),
    guest: () => lastGuest,
    visitor: (on) => (on ? (G.seated()[0] ?? null) : null),
    deliverTo(who) {
      const o = open.find((q) => q.who === who);
      const it = play.held();
      if (!o || !cup || !it || it.id !== cup.item.id) return '';
      return deliver(o, it);
    },
    setSay(fn) {
      sayHook = fn;
    },
    probe: () => {
      const st = life.state;
      const temp = tally.temps.length ? tally.temps.reduce((a, b) => a + b, 0) / tally.temps.length : Number.NaN;
      return {
        _work: cup ? 1 : 0,
        _left: tally.wave > 0 ? tally.pending + open.length : Number.NaN,
        _wrong: tally.wrong,
        _cold: tally.cold,
        ...foodDims({ wave: tally.wave, right: tally.right, temp, dirty: st.dirty, bins: Math.max(...st.bins) }),
      };
    },
    tune: (k, v) => {
      if (k === 'food.mess') mess(Math.max(1, Math.round(v)));
      else if (k === 'food.crowd') {
        if (v === 3) giveUpAll();
      } else if (k === 'food.heatLamp') {
        ctl.lamp = !!v;
        lampObj.visible = !!v;
      } else if (k === 'food.iceBucket') {
        ctl.ice = !!v;
        iceObj.visible = !!v;
      } else if (k === 'food.fridge') {
        ctl.fridge = !!v;
        fridge.visible = !!v;
      } else if (k === 'food.staff') setStaff(v);
      else if (k === 'food.trayMax') bus.trayMax = v;
      else if (k === 'food.rush' || k === 'food.birdNet') G.tune(k, v);
    },
    onChore: (cb) => {
      chore = (k, n) => cb(k, n);
    },
  };
}
