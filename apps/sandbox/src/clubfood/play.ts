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
import { type Hud, type Item, mountPlay, type Play, type PlayState } from '../clubsite/play';
import type { RegionJobs } from '../clubsite/region';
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
}

/** 第二步：总监的活（互动点 + 手里的东西），life 建好之后 */
export function registerFoodJobs(play: Play, life: FoodLife, bus: FoodBus = { chore: () => {}, trayMax: 4 }) {
  const J = life.jobs;
  const { scene } = play;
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
          p.toast(f >= 1 ? '换好了 · 拎到会所厨房后门' : '换了新袋子 · 拎到厨房后门');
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
      p.toast('垃圾扔进厨房后门的大桶');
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
          if (J.stack() >= bus.trayMax) p.toast('端满了：送回回收台');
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
      p.toast(`收回 ${n} 只托盘`);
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
          p.toast('装了两箱 · 推到缺货的车后面');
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
            p.toast(`${STALL_ZH[id]}补满了`);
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
      if (st.rush && !wasRush) play.toast('午饭高峰 · 塔可车要排长队了', 2.6);
      if (st.rush && st.tacoQueue >= 5 && !st.helping && !warned.stock) {
        warned.stock = true;
        play.toast('塔可车人手不够：从车后门上去，站到窗口后面按住"出餐"', 3.2);
      }
      wasRush = st.rush;
      if (!st.rush) warned.stock = false;
      if (Math.max(...st.bins) >= 1 && !warned.bins) {
        warned.bins = true;
        play.toast('回收站满了 · 去换垃圾袋', 2.6);
      } else if (Math.max(...st.bins) < 0.8) warned.bins = false;
      if (st.dirty >= 4 && !warned.dirty) {
        warned.dirty = true;
        play.toast('桌上的脏托盘多了 · 去收一下', 2.6);
      } else if (st.dirty < 2) warned.dirty = false;
    },
    items: { bag, stack, truck } as Record<string, Item | null>,
  };
}

/**
 * 游戏层的接口（clubwalk/game/jobs-service.ts）：probe = here（总监在塔可车窗口里）+ speed / temp / tidy（posts-service 的 foodDims）；
 * tune 交给 life.game（高峰、员工、点单板、第二个窗口、防鸟网）和这里（保温灯、托盘）；onChore：出餐（帮忙时塔可车出的每一份、跑腿送到的每一杯）、
 * 收托盘、倒垃圾、补货。
 *
 * 跑腿（R Corp：吃的要热、饮料要冰）：高峰里隔一阵有个坐着吃的客人头上冒"热咖啡！"或"冰水！"→ 总监去咖啡车 / 鲜果水的窗口"取"
 * → 端过去"递过去"。端在手上越久越不热 / 不冰（保温灯慢一半）；送错了只算三成；45 秒没送到，客人不要了（这一单算 0）。
 */
export function foodGameJobs(play: Play, life: FoodLife, bus: FoodBus): RegionJobs {
  const J = life.jobs;
  const G = life.game;
  let chore: (kind: string, n?: number) => void = () => {};
  bus.chore = (k, n) => chore(k, n);
  let lamp = false;
  let rush = false;
  let helped = G.helped();
  /** 这一班（'food.shift' 1 起）开始时的计数：塔可车卖的、你帮着出的；跑腿放弃的单 */
  const tally = { sold0: G.tacoSold(), helped0: G.helped(), gaveUp: 0 };
  /** 最近 4 单送到时的冷热（0..1） */
  const temps: number[] = [];
  const pushTemp = (t: number) => {
    temps.push(t);
    if (temps.length > 4) temps.shift();
  };
  // 确定性的小随机（不用 Math.random）
  let seed = 0x2f6e2b1;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  type Kind = 'hot' | 'cold';
  let order: { who: THREE.Object3D; kind: Kind; t0: number } | null = null;
  let cup: { item: Item; kind: Kind; t0: number } | null = null;
  let nextOrder = 6;
  let cupN = 0;
  const now = () => play.state().t;
  const WIN: Record<Kind, THREE.Vector3> = { hot: G.windowOf('coffee'), cold: G.windowOf('agua') };
  const NAME: Record<Kind, string> = { hot: '热咖啡', cold: '冰水' };
  const dropOrder = () => {
    order = null;
    play.bubble('food-order', null);
  };
  for (const k of ['hot', 'cold'] as Kind[]) {
    const w = WIN[k];
    const at = w.clone().setY(w.y + 1.3);
    play.add({
      id: `food-fetch-${k}`,
      at: () => at,
      radius: 1.7,
      priority: 4,
      stand: () => [w.x + 0.9, w.z],
      label: (s) => (order?.kind === k && !cup && !s.held ? `取${NAME[k]}` : ''),
      canUse: (s) => order?.kind === k && !cup && !s.held,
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
    });
  }
  const whoAt = new THREE.Vector3();
  play.add({
    id: 'food-deliver',
    at: () => (order ? order.who.getWorldPosition(whoAt).setY(whoAt.y + 1.2) : whoAt.set(0, -50, 0)),
    // 客人坐在长凳上、隔着桌子：够得着就行
    radius: 2.6,
    priority: 4,
    accepts: (it) => !!cup && it.id === cup.item.id && !!order,
    putLabel: '递过去',
    pickBusy: { pose: 'pickup', dur: 0.4 },
    onPutDown: (it, p) => {
      if (!cup || !order) return;
      it.remove();
      let t = tempLeft(now() - cup.t0, lamp);
      if (cup.kind !== order.kind) t *= 0.3;
      pushTemp(t);
      p.say(order.who, t > 0.6 ? (order.kind === 'hot' ? '还热！' : '冰的！') : t > 0.25 ? '温了…' : '凉了…', 1.8);
      chore('food.serve');
      cup = null;
      dropOrder();
    },
  });

  const step = (dt: number) => {
    // 帮忙出餐：塔可车每出一份算一件活
    const h = G.helped();
    if (h > helped) chore('food.serve', h - helped);
    helped = h;
    // 跑腿的单：只在高峰里来
    if (cup && cup.item.where !== 'held') cup = null;
    if (order && (!order.who.visible || now() - order.t0 > 45)) {
      if (order.who.visible) play.say(order.who, '算了…', 1.6);
      // 没送到的单不进"冷热"那一项，另记"放弃"
      tally.gaveUp++;
      dropOrder();
    }
    if (!rush || order) return;
    nextOrder -= dt;
    if (nextOrder > 0) return;
    nextOrder = 20 + 10 * rnd();
    const seated = G.seated();
    if (!seated.length) return;
    const who = seated[Math.floor(rnd() * seated.length)];
    const kind: Kind = rnd() < 0.5 ? 'hot' : 'cold';
    order = { who, kind, t0: now() };
    play.bubble('food-order', who, `${NAME[kind]}！`, 2.3);
  };

  // 上车帮忙 / 下车（第 2 轮评判：按住走进不了塔可车）：窗口前一按就进到窗口后面，车里拿 / 放键一按就下来
  const FRONT: readonly [number, number] = [-29.6, -37.6];
  const hp0 = J.helperAt();
  const frontAt = new THREE.Vector3(-30.4, 1.4, -38.6);
  play.add({
    id: 'food-enter',
    at: () => frontAt,
    radius: 1.6,
    stand: () => FRONT,
    priority: 3,
    label: (s) => (s.y > 0.5 || s.held ? '' : '上车帮忙'),
    canUse: (s) => s.y < 0.5 && !s.held,
    autoUse: true,
    onUse: (p) => p.busy({ name: 'enter', dur: 0.35, pose: 'pickup', end: () => p.teleport(hp0.x, hp0.z, 0) }),
  });
  play.add({
    id: 'food-exit',
    at: () => hp0.clone().setY(hp0.y + 1),
    radius: 1.2,
    priority: -1,
    pickLabel: (s) => (s.y > 0.5 && !s.held ? '下塔可车' : ''),
    canPickUp: (s) => s.y > 0.5 && !s.held,
    pickBusy: null,
    onPickUp: (p) => p.teleport(FRONT[0], FRONT[1], Math.PI),
  });

  return {
    step,
    probe: () => {
      const s = play.state();
      const hp = J.helperAt();
      const st = life.state;
      return {
        here: s.y > 0.5 && Math.hypot(s.x - hp.x, s.z - hp.z) < 1.3 ? 1 : 0,
        // 调试 / 试玩脚本：跑腿的单（0 没有、1 热、2 冰）和那个客人在哪
        order: order ? (order.kind === 'hot' ? 1 : 2) : 0,
        orderLeft: order ? Math.max(0, 1 - (now() - order.t0) / 45) : 0,
        gaveUp: tally.gaveUp,
        served: (() => {
          const sold = G.tacoSold() - tally.sold0;
          return sold > 0 ? Math.min(1, (G.helped() - tally.helped0) / sold) : Number.NaN;
        })(),
        orderX: order ? order.who.position.x : 0,
        orderZ: order ? order.who.position.z : 0,
        ...foodDims({
          tacoQueue: st.tacoQueue,
          temp: temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : Number.NaN,
          dirty: st.dirty,
          bins: Math.max(...st.bins),
        }),
      };
    },
    tune: (k, v) => {
      if (k === 'food.heatLamp') lamp = !!v;
      else if (k === 'food.trayMax') bus.trayMax = v;
      if (k === 'food.rush') {
        rush = !!v;
        if (!rush && order) dropOrder();
      }
      if (k === 'food.shift' && v) {
        tally.sold0 = G.tacoSold();
        tally.helped0 = G.helped();
        tally.gaveUp = 0;
        temps.length = 0;
      }
      G.tune(k, v);
    },
    onChore: (cb) => {
      chore = (k, n) => cb(k, n);
    },
  };
}
