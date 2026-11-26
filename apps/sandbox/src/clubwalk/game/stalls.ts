// S9 合伙摊位的演出：三个摊（餐车院子的咖啡车、汉堡拖车，广场的饮料车）。说明：docs/lab/2026-11-26-stier/stalls.md。
// 只演：数都在 clubsite/game/s9-stalls.ts 里算；这里登记互动点（窗口前"聊"、钱柜前"收钱"）、画卡、摆升级的物件、冒浮动数字。
//   - 物件挂在区域的 root 下（区域走近才建：onRegion 等它建好），用那个区域自己的资产上下文（kit.ctxFor），配色、日夜和场景一家。
//   - 好感在演员表里：读 cast.favor（provide 's9.favor'），改 cast.nudge（数由纯层给）。
//   - 调试：window.__stalls（场景脚本 docs/lab/2026-11-26-stier/tools/scen/stalls.mjs 用）。
import * as THREE from 'three';
import type { FoodRegion } from '../../clubfood/scene';
import type { PlazaRegion } from '../../clubplaza/scene';
import {
  answerGrumble,
  BOX_DAYS,
  collect,
  favorOf,
  isOpen,
  type Need,
  type Offer,
  offer,
  personName,
  provideS9,
  STALL_DEFS,
  STALLS,
  type StallId,
  step,
  type Thing,
  view,
  visit,
} from '../../clubsite/game/s9-stalls';
import type { KitCard } from '../../clubsite/hud';
import type { GameHost, RegionView } from './host';
import {
  cashbox,
  closedBar,
  cooler,
  counter,
  lights,
  type PropCtx,
  post,
  shutter,
  sign,
  table,
} from './stalls-assets/props';
import './stalls-icons';

/** 玩家看得见的字（demo 先中文；以后进 i18n） */
const TXT = {
  talkInvest: '聊入股',
  talkUpgrade: '聊升级',
  talkGrumble: '聊分成',
  collect: '收钱',
  invest: '入股',
  upgrade: '升级',
  later: '再想想',
  daily: '每天分成',
  box: (d: number) => `钱柜 ${d} 天满`,
  poor: '钱不够',
  needEarly: '10 点前人少再谈',
  needFavor: '再熟一点',
  needDays: '多来几天',
  closed: '休息',
  waitToday: '明天再谈',
  waitCollect: '先收钱',
  max: '满档',
  grumble: (who: string) => `${who}：分成太少`,
  give: '让一成',
  keep: '不让',
  cut: '你拿',
  visitBonus: '+25%',
  full: '满',
  thing: {
    box: '钱柜',
    sign: '新招牌',
    lights: '串灯',
    cooler: '冰柜',
    table: '桌椅',
    window: '第二个窗口',
  } as Record<Exclude<Thing, ''>, string>,
};

const THING_ICON: Record<Exclude<Thing, ''>, string> = {
  box: 's9-bag',
  sign: 's9-sign',
  lights: 's9-lights',
  cooler: 's9-cooler',
  table: 's9-table',
  window: 's9-window',
};
const NEED_ICON: Record<Need['kind'], string> = { early: 's9-early', favor: 's9-heart', days: 'cal' };

type V2 = [number, number];
/**
 * 每个摊的东西摆在哪：摊位资产的本地坐标（米，+z 朝镜头），按场景里那辆车 / 那台推车（slot:<slot>）的位置和朝向换成世界坐标。
 * talk = 总监站着谈的点（窗口前，客人点餐的地方）；ry = 物件自己再转多少。
 */
interface Place {
  slot: string;
  accent: string;
  talk: V2;
  box: V2;
  sign: V2;
  /**
   * 串灯：ends = 挂在摊位上的几个点 [x, 离地高, z]；post = 摊位前立一根杆 [x, z, 高]，每个 ends 拉一条到杆顶（罩住排队的地方）；
   * 没有 post = ends[0] ↔ ends[1] 两头各立一根杆
   */
  lights: { ends: [number, number, number][]; post?: [number, number, number] };
  cooler: [number, number, number];
  table: V2;
  counter: [number, number, number];
  /** 关门的拦板 */
  closed: V2;
  /** 关门：窗口的卷帘 / 推车上的帆布 [x, 底 y, z, 宽, 高, 厚, 帆布?] */
  shutter: [number, number, number, number, number, number, boolean];
}

const PLACES: Record<StallId, Place> = {
  // 咖啡车：长 4.4 × 深 2.2，窗口 x −1.3…0.7（东头是驾驶室）；西头被会所的屋檐挡住、东头是去车后补货的小道，
  // 东西都摆在车前：钱柜在驾驶室前，冰柜在东南，桌椅在东南再往南（和塔可车的队之间），第二个窗口在西南（排队的西边）
  coffee: {
    slot: 'truck-coffee',
    accent: 'accCoffee',
    talk: [-0.3, 1.9],
    box: [1.6, 1.75],
    sign: [-1.85, 1.55],
    lights: {
      ends: [
        [-2.1, 2.72, 1.12],
        [2.0, 2.5, 1.12],
      ],
      post: [0.6, 4.3, 2.7],
    },
    cooler: [1.55, 2.95, -0.2],
    table: [3.2, 4.9],
    counter: [-1.45, 4.45, 0.3],
    closed: [-0.3, 1.6],
    shutter: [-0.3, 1.32, 1.16, 2.1, 1.08, 0.05, false],
  },
  // 汉堡拖车：长 6.4（车身 −3.2…2.5 + 拖杆），深 2.4，窗口 x −0.95…1.45，翻板伸到 z ≈ 2.05；西头挨着会所的墙
  burger: {
    slot: 'trailer-burger',
    accent: 'accBurger',
    talk: [0.25, 2.05],
    box: [1.75, 2.2],
    sign: [-2.2, 2.0],
    lights: {
      ends: [
        [-2.9, 2.45, 1.05],
        [2.3, 2.45, 1.05],
      ],
      post: [-0.6, 4.4, 2.6],
    },
    cooler: [2.75, 1.85, 0],
    table: [1.6, 4.3],
    counter: [-2.6, 3.6, 0.3],
    closed: [0.25, 2.3],
    shutter: [0.25, 1.36, 1.52, 2.45, 1.16, 0.05, false],
  },
  // 饮料车（广场北边，抬高 1.2 米的台子上，东西两边都空）：车 1.7 × 0.9，伞 2.5；摊主在车后偏西，买的人在车前偏西
  drinks: {
    slot: 'drinks-cart',
    accent: 'fabricStripe',
    talk: [-0.25, 0.95],
    box: [1.5, -0.4],
    sign: [-2.3, 0.5],
    lights: {
      ends: [
        [-3.0, 2.4, -0.7],
        [3.4, 2.4, -1.0],
      ],
    },
    cooler: [2.1, 0.85, 0],
    table: [-3.3, 2.4],
    counter: [3.7, 0.3, -0.3],
    closed: [-0.25, 1.4],
    shutter: [0, 0.82, 0, 1.8, 0.42, 0.95, true],
  },
};

/** 每一档加的物件 */
const AT_TIER: Record<Exclude<Thing, ''>, number> = { box: 1, sign: 2, lights: 3, cooler: 4, table: 5, window: 6 };

interface Built {
  id: StallId;
  root: THREE.Group;
  parts: Record<Exclude<Thing, ''>, THREE.Object3D>;
  closed: THREE.Object3D;
  talk: THREE.Vector3;
  boxTop: THREE.Vector3;
  /** 显示的档位（升级的那一下弹出来） */
  shown: number;
  bags: number;
  pop: { obj: THREE.Object3D; t: number } | null;
}

export function presentStalls(host: GameHost): void {
  const { game: g, kit, cast } = host;
  provideS9(g);
  if (cast) g.provide('s9.favor', (who: string) => cast.favor(who));

  const built = new Map<StallId, Built>();
  let carding = false;
  const tmp = new THREE.Vector3();

  const vendorAnchor = (id: StallId) => {
    const b = built.get(id);
    return () => {
      const o = cast?.objOf(STALL_DEFS[id].who);
      if (o?.visible) return o.getWorldPosition(tmp).add(new THREE.Vector3(0, 2.1, 0));
      return b ? b.talk.clone().add(new THREE.Vector3(0, 1.9, -0.8)) : null;
    };
  };
  const boxAnchor = (id: StallId) => () => built.get(id)?.boxTop.clone() ?? null;

  function nudge(id: StallId, d: number, memo?: string) {
    if (!d || !cast) return;
    cast.nudge(STALL_DEFS[id].who, d, memo ?? '');
    kit.float(vendorAnchor(id), d > 0 ? `+${d}` : `${d}`, d > 0 ? 'favor' : 'loss', 's9-heart');
  }

  // ── 建物件（区域建好以后） ──
  function build(id: StallId, v: RegionView) {
    if (built.has(id)) return;
    const P = PLACES[id];
    const slot = v.root.getObjectByName(`slot:${P.slot}`);
    const kitOf = (v.region as Partial<FoodRegion | PlazaRegion>).kit;
    if (!slot || !kitOf) {
      console.warn(`[s9] ${id}: 找不到 slot:${P.slot} 或区域的资产上下文`);
      return;
    }
    const ctx = kitOf.ctxFor(0) as unknown as PropCtx;
    const ry = slot.rotation.y;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const sx = slot.position.x;
    const sz = slot.position.z;
    const W = (lx: number, lz: number): V2 => [sx + lx * c + lz * s, sz - lx * s + lz * c];
    const gy = (x: number, z: number) => v.region.groundAt(x, z);
    const root = new THREE.Group();
    root.name = `s9:${id}`;
    const put = (o: THREE.Object3D, l: V2, rot = 0) => {
      const [x, z] = W(l[0], l[1]);
      o.position.set(x, gy(x, z), z);
      o.rotation.y = ry + rot;
      root.add(o);
      return o;
    };
    // 串灯：摊位上的点（离地高按车的落地点）→ 杆顶；或者两根杆之间
    const L = P.lights;
    const lightObj = new THREE.Group();
    lightObj.name = 's9-lights';
    const sy = slot.position.y;
    const at = (l: [number, number, number], y0: number) => {
      const [x, z] = W(l[0], l[2]);
      return new THREE.Vector3(x, y0 + l[1], z);
    };
    if (L.post) {
      const [px, pz] = W(L.post[0], L.post[1]);
      const top = new THREE.Vector3(px, gy(px, pz) + L.post[2], pz);
      const po = post(ctx, L.post[2]);
      po.position.set(px, gy(px, pz), pz);
      lightObj.add(po);
      for (const e of L.ends) {
        const a = at(e, sy);
        const o = lights(ctx, new THREE.Vector3(), top.clone().sub(a), 0.3, false);
        o.position.copy(a);
        lightObj.add(o);
      }
    } else {
      const [ax, az] = W(L.ends[0][0], L.ends[0][2]);
      const a = at(L.ends[0], gy(ax, az));
      const [bx, bz] = W(L.ends[1][0], L.ends[1][2]);
      const bb = at(L.ends[1], gy(bx, bz));
      const o = lights(
        ctx,
        new THREE.Vector3(0, a.y - gy(ax, az), 0),
        bb
          .clone()
          .sub(a)
          .setY(bb.y - gy(ax, az)),
        0.4,
        true,
      );
      o.position.set(a.x, gy(ax, az), a.z);
      lightObj.add(o);
    }
    root.add(lightObj);
    const parts = {
      box: put(cashbox(ctx), P.box),
      sign: put(sign(ctx, P.accent), P.sign),
      lights: lightObj,
      cooler: put(cooler(ctx, P.accent), [P.cooler[0], P.cooler[1]], P.cooler[2]),
      table: put(table(ctx, P.accent), P.table),
      window: put(counter(ctx, P.accent), [P.counter[0], P.counter[1]], P.counter[2]),
    };
    const closed = new THREE.Group();
    closed.name = 's9-closed';
    root.add(closed);
    {
      const bar = put(closedBar(ctx), P.closed);
      closed.add(bar);
      const [x, y, z, w, h, d, tarp] = P.shutter;
      const sh = shutter(ctx, w, h, d, tarp);
      const [wx, wz] = W(x, z);
      sh.position.set(wx, sy + y, wz);
      sh.rotation.y = ry;
      closed.add(sh);
    }
    const [tx, tz] = W(P.talk[0], P.talk[1]);
    const talk = new THREE.Vector3(tx, gy(tx, tz), tz);
    const bp = parts.box.position;
    const boxTop = new THREE.Vector3(bp.x, bp.y + 1.05, bp.z);
    v.root.add(root);
    const b: Built = { id, root, parts, closed, talk, boxTop, shown: -1, bags: -1, pop: null };
    built.set(id, b);
    sync(b, false);
    host.day.rescanLamps();

    // 互动点：窗口前谈；钱柜前收钱
    const markAt = talk.clone().add(new THREE.Vector3(0, 1.2, -0.5));
    host.play.add({
      id: `s9:talk:${id}`,
      at: () => markAt,
      radius: 1.4,
      priority: 1,
      stand: () => [talk.x, talk.z],
      label: () => talkLabel(id),
      onUse: () => void talkTo(id),
    });
    host.play.add({
      id: `s9:box:${id}`,
      at: () => boxTop,
      radius: 1.3,
      priority: 2,
      label: () => (view(g, id).tier >= 1 && view(g, id).box >= 1 ? TXT.collect : ''),
      onUse: (play) => play.busy({ name: 's9-collect', dur: 0.55, pose: 'pickup', mid: () => doCollect(id) }),
    });
    // 物件挡总监的路（客人有自己的导航，不管）
    const circles = (['box', 'sign', 'cooler', 'table', 'window'] as const).map((k) => ({
      k,
      c: { x: 0, z: 0, r: 0.4 },
    }));
    host.play.addBlocker(() => {
      const out = [];
      for (const { k, c } of circles) {
        const o = parts[k];
        if (!o.visible || !root.visible || !v.root.visible) continue;
        c.x = o.position.x;
        c.z = o.position.z;
        c.r = k === 'table' ? 0.55 : k === 'sign' ? 0.22 : 0.42;
        out.push(c);
      }
      return out;
    });
  }

  /** 物件按档位显示；关门的拦板；钱袋 */
  function sync(b: Built, animate = true) {
    const vw = view(g, b.id);
    if (vw.tier !== b.shown) {
      for (const [k, t] of Object.entries(AT_TIER) as [Exclude<Thing, ''>, number][]) {
        const on = vw.tier >= t;
        const o = b.parts[k];
        if (on && !o.visible && animate && t === vw.tier) b.pop = { obj: o, t: 0 };
        o.visible = on;
      }
      b.shown = vw.tier;
    }
    b.closed.visible = vw.tier >= 1 && !vw.open;
    if (vw.bags !== b.bags) {
      b.parts.box.userData.setBags?.(vw.bags);
      b.bags = vw.bags;
    }
  }

  function talkLabel(id: StallId): string {
    const o = offer(g, id);
    if (o.kind === 'invest' || o.kind === 'need') return TXT.talkInvest;
    if (o.kind === 'upgrade' || o.kind === 'wait') return TXT.talkUpgrade;
    if (o.kind === 'grumble') return TXT.talkGrumble;
    return '';
  }

  async function card(c: KitCard): Promise<string | null> {
    if (carding) return null;
    carding = true;
    try {
      return await kit.card(c);
    } finally {
      carding = false;
    }
  }

  function needRow(n: Need, have: number, want: number) {
    if (n.kind === 'early') return { icon: NEED_ICON.early, text: TXT.needEarly };
    if (n.kind === 'favor') return { icon: NEED_ICON.favor, text: TXT.needFavor, value: `${have.toFixed(1)}/${want}` };
    return { icon: NEED_ICON.days, text: TXT.needDays, value: `${have}/${want}` };
  }

  async function talkTo(id: StallId): Promise<void> {
    if (carding) return;
    const o: Offer = offer(g, id);
    const d = STALL_DEFS[id];
    const who = personName(id);
    const va = vendorAnchor(id);
    // 来过（入股前也算：温德尔要你来过两天）
    if (isOpen(g, id)) visit(g, id);
    switch (o.kind) {
      case 'closed':
        kit.float(va, TXT.closed, 'plain', 's9-zzz');
        return;
      case 'max':
        kit.float(va, TXT.max, 'coin', 's9-stall');
        return;
      case 'wait':
        kit.float(
          va,
          o.why === 'today' ? TXT.waitToday : TXT.waitCollect,
          'plain',
          o.why === 'today' ? 'cal' : 's9-bag',
        );
        return;
      case 'need': {
        await card({
          icon: 's9-stall',
          title: `${who} · ${d.name}`,
          rows: [needRow(o.need, o.have, o.want)],
          sec: 2.6,
        });
        return;
      }
      case 'grumble': {
        const pct = (x: number) => `${Math.round(x * 100)}%`;
        const r = await card({
          icon: 's9-grr',
          title: TXT.grumble(who),
          rows: [
            { icon: 's9-bag', text: TXT.cut, value: `${pct(o.cut)}→${pct(o.next)}` },
            { icon: 's9-heart', text: TXT.give, value: '+1.5' },
            { icon: 's9-heart', text: TXT.keep, value: '-0.5' },
          ],
          buttons: [
            { id: 'keep', label: TXT.keep },
            { id: 'give', label: TXT.give, primary: true },
          ],
        });
        if (r !== 'give' && r !== 'keep') return;
        const res = answerGrumble(g, id, r === 'give');
        nudge(id, res.favor, res.memo);
        return;
      }
      case 'invest':
      case 'upgrade': {
        const up = o.kind === 'upgrade';
        const thing = up ? (o.thing as Exclude<Thing, ''>) : 'box';
        const rows: KitCard['rows'] = [
          { icon: 's9-bag', text: up ? TXT.upgrade : TXT.invest, value: -o.cost },
          up
            ? { icon: THING_ICON[thing], text: TXT.daily, value: `${o.from}→${o.to}` }
            : { icon: 's9-bag', text: TXT.daily, value: `+${o.daily}` },
        ];
        if (!up) rows.push({ icon: 's9-bag', text: TXT.box(BOX_DAYS) });
        rows.push({ icon: 's9-heart', text: who, value: up ? '+0.5' : '+1' });
        if (!o.afford) rows.push({ icon: 's9-bag', text: TXT.poor });
        const r = await card({
          icon: up ? THING_ICON[thing] : 's9-stall',
          title: up ? `${TXT.thing[thing]} · ${d.name}` : `${TXT.invest} · ${d.name}`,
          rows,
          buttons: o.afford
            ? [
                { id: 'no', label: TXT.later },
                { id: 'yes', label: up ? TXT.upgrade : TXT.invest, primary: true, icon: 's9-bag' },
              ]
            : [{ id: 'no', label: TXT.later }],
        });
        if (r !== 'yes') return;
        const res = step(g, id);
        if (!res.ok) return;
        const b = built.get(id);
        if (b) sync(b);
        kit.stamp(THING_ICON[thing], up ? TXT.thing[thing] : `${TXT.invest} · ${d.name}`);
        kit.float(boxAnchor(id), `-${o.cost}`, 'loss', 's9-bag');
        nudge(id, res.favor, res.memo);
        return;
      }
    }
  }

  async function doCollect(id: StallId) {
    const res = collect(g, id);
    if (!res.ok) return;
    const b = built.get(id);
    if (b) sync(b);
    kit.float(boxAnchor(id), `+${res.coins}`, 'coin', 's9-bag');
    nudge(id, res.favor, res.memo);
    // 摊主好感低：收钱的时候嫌分成少
    if (offer(g, id).kind === 'grumble') {
      await new Promise((r) => setTimeout(r, 700));
      void talkTo(id);
    }
  }

  // ── 每步：来过、物件、钱柜的环 ──
  let acc = 0;
  host.onStep((dt) => {
    acc += dt;
    if (acc < 0.25) return;
    acc = 0;
    const d = host.director.position;
    for (const b of built.values()) {
      sync(b);
      const dist = Math.hypot(d.x - b.talk.x, d.z - b.talk.z);
      const vw = view(g, b.id);
      // 营地鸭子："你当天去过才带客"：走到摊前（4 米内）记一次
      if (dist < 4 && vw.open && visit(g, b.id) && vw.tier >= 1)
        kit.float(vendorAnchor(b.id), TXT.visitBonus, 'coin', 's9-bag');
      // 钱柜的环：走近了看得见满了多少
      const bd = Math.hypot(d.x - b.boxTop.x, d.z - b.boxTop.z);
      kit.ring(`s9:${b.id}`, vw.tier >= 1 && vw.box >= 1 && bd < 14 ? b.boxTop : null, vw.fill, 's9-bag');
    }
  });
  // 升级的物件弹出来（只是画面）
  host.onFrame((dt) => {
    for (const b of built.values()) {
      if (!b.pop) continue;
      b.pop.t += dt / 0.45;
      const k = Math.min(1, b.pop.t);
      const e = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - ((k - 0.7) / 0.3) * 0.15;
      b.pop.obj.scale.setScalar(Math.max(0.01, e));
      if (k >= 1) {
        b.pop.obj.scale.setScalar(1);
        b.pop = null;
      }
    }
  });
  g.on('s9/full', (ev) => {
    const id = ev.data?.stall as StallId;
    if (built.has(id)) kit.float(boxAnchor(id), TXT.full, 'coin', 's9-bag');
  });

  host.onRegion((rid, v) => {
    for (const id of STALLS) if (STALL_DEFS[id].scene === rid) build(id, v);
  });

  // 调试 / 场景脚本
  (window as unknown as Record<string, unknown>).__stalls = {
    offer: (id: StallId) => offer(g, id),
    view: (id: StallId) => view(g, id),
    favor: (id: StallId) => favorOf(g, id),
    talk: (id: StallId) => talkTo(id),
    collect: (id: StallId) => doCollect(id),
    /** 总监谈话站的点、钱柜的点（世界坐标；区域没建 = null） */
    spot: (id: StallId) => {
      const b = built.get(id);
      return b ? { talk: [b.talk.x, b.talk.z], box: [b.boxTop.x, b.boxTop.z] } : null;
    },
    built: () => [...built.keys()],
  };
}
