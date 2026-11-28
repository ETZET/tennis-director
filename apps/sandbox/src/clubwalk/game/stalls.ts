// S9 合伙摊位的演出：两个摊（餐车院子西南的汉堡拖车、喷泉广场的饮料车）。说明：docs/lab/2026-11-26-stier/stalls.md。
// 只演：数都在 clubsite/game/s9-stalls.ts 里算；这里登记互动点（窗口侧面"聊"、钱柜"收钱"、补货堆"拿柠檬"）、画卡、摆升级的物件、
// 摊主头上的泡、钱柜的金环、收钱时钱袋飞进右上角。
//   - 物件挂在区域的 root 下（区域走近才建：onRegion 等它建好），用那个区域自己的资产上下文（kit.ctxFor），配色、日夜和场景一家。
//   - 每个摊的升级先改车本身（长篷、菜单板、窗口加宽），新东西放进车旁专门留出的"小院"里成一簇（照 pixel-scene 的"少、大、圆、成团"）。
//   - 好感在演员表里：读 cast.favor（provide 's9.favor'），改 cast.nudge（数由纯层给）。
//   - 调试：window.__stalls（场景脚本 docs/lab/2026-11-26-stier/tools/scen/stalls.mjs 用）。
import * as THREE from 'three';
import { SPOTS as FOOD_SPOTS } from '../../clubfood/layout';
import type { FoodRegion } from '../../clubfood/scene';
import type { PlazaRegion } from '../../clubplaza/scene';
import {
  answerGrumble,
  buyLemons,
  canTreat,
  collect,
  favorOf,
  type GrumbleWhy,
  gift,
  isOpen,
  lemonsFresh,
  type Need,
  needProgress,
  type Offer,
  offer,
  personName,
  provideS9,
  type S9State,
  STALL_DEFS,
  STALLS,
  type StallId,
  spoilLemons,
  step,
  treat,
  view,
  visit,
} from '../../clubsite/game/s9-stalls';
import type { KitCard, KitRow } from '../../clubsite/hud';
import { registerActionIcon } from '../../clubsite/hud/acticons';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
import type { Item } from '../../clubsite/play';
import type { GameHost, RegionView } from './host';
import {
  awning,
  cashbox,
  closedBar,
  cooler,
  counter,
  dust,
  lemonCrate,
  lights,
  menuBoard,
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
  pickLemons: '买柠檬',
  giveLemons: '给柠檬',
  lemons: '柠檬',
  invest: '入股',
  upgrade: '升级',
  later: '再想想',
  /** 入股那张卡：摊主说定的规矩（条件本身，不是预计赚多少） */
  boxDeal: '钱放柜里，你自己来拿',
  poor: '钱不够',
  buyOne: '买一份',
  tomorrow: '今天买过了，明天再来',
  /** 达斯蒂的条件：不写"几天 / 第几天"，他的话跟着你来的次数变（review-2 第 0 条） */
  treatRow: (have: number) => ['先买一份尝尝', '又来了？', '明天还来吗'][Math.min(2, have)],
  farAway: '要在他摊前买',
  lemonNeed: '补货堆买一箱柠檬',
  lemonSpoil: '趁凉送来，别晒坏了',
  spoiled: '柠檬晒坏了',
  closed: '休息',
  grumble: (who: string) => `${who}：要多分点`,
  why: { neglect: '钱柜满了才来收', absent: '好几天没来了', called: '把我叫走了', favor: '心里不痛快' } as Record<
    GrumbleWhy,
    string
  >,
  wave: '老板来了！',
  /** 来要成数以后摊主的一句（反应演出来，不报数） */
  sulk: '行吧。',
  thanks: '够意思！',
  give: '让一成',
  keep: '不让',
  cut: '你拿',
  full: '满',
  neglect: '钱柜满了好几天了',
  hello: {
    burger: '想入伙？先混熟了再说',
    drinks: '帮我搬箱柠檬来，咱们再谈',
  } as Record<StallId, string>,
  thing: ['', '钱柜', '新招牌', '长篷', '串灯', '桌椅 · 冰柜', '第二个窗口'],
  /** 升级卡上摊主的一句（这一档添什么，用他的话说；不说能多挣多少） */
  pitch: ['', '', '招牌立起来才像样', '篷子长点，排队不晒', '晚上挂上灯才热闹', '摆几张桌子让人坐', '再开一个窗口'],
};
/** 每一档的图标（卡上、泡里、落下来的大图标） */
const TIER_ICON = ['s9-stall', 's9-bag', 's9-sign', 's9-stall', 's9-lights', 's9-table', 's9-window'];
const NEED_ICON: Record<Need['kind'], string> = { treats: 's9-treat', gift: 's9-lemon' };
const WHY_ICON: Record<GrumbleWhy, string> = { neglect: 's9-bag', absent: 'cal', called: 's9-zzz', favor: 's9-heart' };

registerActionIcon(TXT.collect, 's9-bag');
registerActionIcon(TXT.pickLemons, 's9-lemon');
registerActionIcon(TXT.giveLemons, 's9-lemon');

type V2 = [number, number];

interface Built {
  id: StallId;
  root: THREE.Group;
  /** 每一档加的东西（下标 = 档位；0 不用） */
  tiers: THREE.Group[];
  closed: THREE.Object3D;
  box: THREE.Object3D;
  /** 总监谈话站的点（窗口侧面）、互动点的点 */
  talk: THREE.Vector3;
  talkAt: THREE.Vector3;
  boxTop: THREE.Vector3;
  boxStand: V2;
  visibleRoot: THREE.Object3D;
  shown: number;
  bags: number;
  pops: { obj: THREE.Object3D; t: number; dust: THREE.Object3D }[];
}

const CSS = `
.s9-bub{position:absolute;transform:translate(-50%,-100%);min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center;
  background:#fff0c4;border:2px solid #2c2848;border-radius:10px;box-shadow:0 2px 0 #2c2848;pointer-events:auto;cursor:pointer}
.s9-bub:after{content:'';position:absolute;left:50%;bottom:-8px;margin-left:-6px;border:6px solid transparent;border-top-color:#2c2848;border-bottom:0}
.s9-bub.need{background:#f0e0c0}
.s9-bub[hidden],.s9-ring[hidden]{display:none}
.s9-ring{position:absolute;transform:translate(-50%,-50%);width:34px;height:34px;pointer-events:none;image-rendering:pixelated}
.s9-fly{position:absolute;pointer-events:none;image-rendering:pixelated}
.s9-big{position:absolute;pointer-events:none;font:800 30px/1 system-ui,-apple-system,"PingFang SC",sans-serif;color:#f6dc84;white-space:nowrap;
  text-shadow:2px 0 #2c2848,-2px 0 #2c2848,0 2px #2c2848,0 -2px #2c2848,2px 2px #2c2848;transform:translate(-100%,0)}
`;

export function presentStalls(host: GameHost): void {
  const { game: g, kit, cast } = host;
  const play = host.play;
  provideS9(g);
  if (cast) g.provide('s9.favor', (who: string) => cast.favor(who));
  if (!document.getElementById('s9-css')) {
    const st = document.createElement('style');
    st.id = 's9-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6';
  document.body.appendChild(overlay);
  const proj = (v: THREE.Vector3) => play.project(v, innerWidth, innerHeight);

  const iconEl = (id: string, k = 2) => {
    const src = spriteCanvas(iconSpriteOf(id), id, true);
    const c = document.createElement('canvas');
    blit(c, src, k);
    c.style.width = `${src.width * k}px`;
    c.style.height = `${src.height * k}px`;
    c.style.imageRendering = 'pixelated';
    return c;
  };

  const built = new Map<StallId, Built>();
  let carding = false;
  const tmp = new THREE.Vector3();
  /** 点了泡 / 钱柜：走过去以后要做的事 */
  let pending: { id: StallId; kind: 'talk' | 'collect'; x: number; z: number } | null = null;
  /** 温德尔说过要柠檬以后，补货堆上才冒柠檬泡 */
  let lemonTold = false;
  /** 买来的那箱柠檬（手里或地上） */
  let lemonItem: Item | null = null;
  /** 今天已经打过招呼的摊（开场的那句话一天一次） */
  const greeted = new Set<string>();
  const dirDist = (x: number, z: number) => Math.hypot(host.director.position.x - x, host.director.position.z - z);

  const vendorObj = (id: StallId) => {
    const o = cast?.objOf(STALL_DEFS[id].who);
    return o?.visible ? o : null;
  };
  const vendorAnchor = (id: StallId) => () => {
    const o = vendorObj(id);
    if (o) return o.getWorldPosition(tmp).add(new THREE.Vector3(0, 2.1, 0));
    const b = built.get(id);
    return b ? b.talk.clone().add(new THREE.Vector3(0.8, 2.2, -1)) : null;
  };
  const boxAnchor = (id: StallId) => () => built.get(id)?.boxTop.clone() ?? null;
  const say = (id: StallId, text: string) => {
    const o = vendorObj(id);
    host.hud.pop(text, null, 2.6, o && cast ? cast.whoOf(o) : null);
  };

  function nudge(id: StallId, d: number, memo?: string) {
    if (!d || !cast) return;
    cast.nudge(STALL_DEFS[id].who, d, memo ?? '');
    // 好感只画心 / 碎心，不飘数（INTEG：kit.float 'favor' 只认正负号）
    kit.float(vendorAnchor(id), d > 0 ? '+' : '-', 'favor', d > 0 ? 's9-heart' : undefined);
  }

  // ── 建物件（区域建好以后） ─────────────────────────────────────
  function build(id: StallId, v: RegionView) {
    if (built.has(id)) return;
    const slotName = id === 'burger' ? 'trailer-burger' : 'drinks-cart';
    const slot = v.root.getObjectByName(`slot:${slotName}`);
    const regionKit = (v.region as Partial<FoodRegion | PlazaRegion>).kit;
    if (!slot) {
      console.warn(`[s9] ${id}: 找不到 slot:${slotName}`);
      return;
    }
    const ctx = (regionKit ? regionKit.ctxFor(0) : host.assetCtx(0)) as unknown as PropCtx;
    const ry = slot.rotation.y;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const sx = slot.position.x;
    const sz = slot.position.z;
    const sy = slot.position.y;
    /** 车 / 推车的本地坐标 → 世界 */
    const L = (lx: number, lz: number): V2 => [sx + lx * c + lz * s, sz - lx * s + lz * c];
    const gy = (x: number, z: number) => v.region.groundAt(x, z);
    const root = new THREE.Group();
    root.name = `s9:${id}`;
    const tiers = Array.from({ length: 7 }, (_, i) => {
      const t = new THREE.Group();
      t.name = `s9:${id}:t${i}`;
      root.add(t);
      return t;
    });
    /** 摆在世界点 (x, z)（小院里的东西） */
    const W = (t: number, o: THREE.Object3D, x: number, z: number, rot = 0) => {
      o.position.set(x, gy(x, z), z);
      o.rotation.y = rot;
      tiers[t].add(o);
      return o;
    };
    /** 挂在车上：本地 (lx, y, lz)，跟着车转 */
    const onCar = (t: number, o: THREE.Object3D, lx: number, y: number, lz: number) => {
      const [x, z] = L(lx, lz);
      o.position.set(x, sy + y, z);
      o.rotation.y = ry;
      tiers[t].add(o);
      return o;
    };
    /** 串灯：a → b（世界坐标，y 是离那点地面的高） */
    const string = (t: number, a: [number, number, number], b: [number, number, number], sag = 0.35) => {
      const ga = gy(a[0], a[2]);
      const gb = gy(b[0], b[2]);
      const o = lights(
        ctx,
        new THREE.Vector3(0, a[1], 0),
        new THREE.Vector3(b[0] - a[0], gb + b[1] - ga, b[2] - a[2]),
        sag,
      );
      o.position.set(a[0], ga, a[2]);
      tiers[t].add(o);
    };
    const pole = (t: number, x: number, z: number, h: number) => W(t, post(ctx, h), x, z);

    let talkXZ: V2;
    let box: THREE.Object3D;
    let boxStand: V2;
    const closed = new THREE.Group();
    closed.name = 's9-closed';
    root.add(closed);
    if (id === 'burger') {
      // 汉堡拖车（世界 (−40.8, −24.6)，转 0.22）：窗口 x −0.95…1.45，翻板伸到 z ≈ 2.05，排队在窗口正前。
      // 小院 = 拖车西南、会所拱廊前那块空地（x −43…−38.6、z −20.6…−16.6）；北边 z −21 是球员走的路，东边是回收站。
      const accent = 'accBurger';
      talkXZ = L(-1.6, 2.15);
      box = W(1, cashbox(ctx), -42.9, -20.0, 0.15);
      boxStand = [-41.7, -19.8];
      // 2 招牌（小院西南角）+ 车身菜单板
      W(2, sign(ctx, accent), -43.3, -17.6, 0.25);
      onCar(2, menuBoard(ctx, accent), -2.25, 1.0, 1.28);
      // 3 长篷：从翻板外沿再往外 1.4 米，罩住排队的地方
      onCar(3, awning(ctx, accent, -1.3, 1.95, 1.95, 2.85, 3.4, 2.45), 0, 0, 0);
      // 4 串灯：篷的两个外角 → 小院里的杆 → 招牌顶
      const [ax, az] = L(-1.2, 3.35);
      const [bx, bz] = L(1.85, 3.35);
      pole(4, -41.6, -17.0, 2.8);
      string(4, [ax, 2.45, az], [-41.6, 2.8, -17.0]);
      string(4, [bx, 2.45, bz], [-41.6, 2.8, -17.0]);
      // 5 桌子（奶油素面的伞）+ 冰柜
      W(5, table(ctx, accent, true), -42.4, -18.3);
      W(5, cooler(ctx, accent), -40.9, -20.4, 0.2);
      // 6 第二个窗口（小院东北角的售卖亭，主色素面的篷）
      W(6, counter(ctx, accent, true), -40.3, -18.6, -0.25);
      // 关门：窗口卷帘 + 窗前拦板
      const sh = shutter(ctx, 2.45, 1.16, 0.05, false);
      const [shx, shz] = L(0.25, 1.52);
      sh.position.set(shx, sy + 1.36, shz);
      sh.rotation.y = ry;
      closed.add(sh);
      const bar = closedBar(ctx);
      const [cx, cz] = L(0.25, 2.6);
      bar.position.set(cx, gy(cx, cz), cz);
      bar.rotation.y = ry;
      closed.add(bar);
    } else {
      // 饮料车（广场北边，世界 (47.9, −32.6)，不转）：车 1.7 × 0.9，伞 2.5；摊主在车后偏西。
      // 小院 = 车东边那片空的石板（x 49.5…54.2、z −34.8…−29.2）。
      const accent = 'fabricStripe';
      talkXZ = [46.35, -31.75];
      box = W(1, cashbox(ctx), 51.0, -33.7);
      boxStand = [52.2, -33.4];
      W(2, sign(ctx, accent), 53.7, -34.0, -0.2);
      onCar(2, menuBoard(ctx, accent), -0.35, 0.95, 0.5).scale.setScalar(0.75);
      // 3 窗口开大：车东边接一节带条纹篷的柜台
      W(3, counter(ctx, accent), 49.75, -32.55);
      // 4 串灯：三根杆围住小院的北、东两边
      pole(4, 49.6, -34.7, 2.7);
      pole(4, 54.1, -34.7, 2.7);
      pole(4, 54.1, -29.8, 2.7);
      string(4, [49.6, 2.7, -34.7], [54.1, 2.7, -34.7]);
      string(4, [54.1, 2.7, -34.7], [54.1, 2.7, -29.8]);
      // 5 两张桌子 + 冰柜
      W(5, table(ctx, accent, true), 51.2, -31.0);
      W(5, table(ctx, accent, true), 53.2, -32.4, 0.4);
      W(5, cooler(ctx, accent), 50.3, -30.3, -0.2);
      // 6 第二辆车
      const kitP = regionKit as PlazaRegion['kit'] | undefined;
      const cart2 = kitP ? kitP.makeAsset('drinks-cart', 0).obj : counter(ctx, accent);
      W(6, cart2, 52.6, -29.3, -0.3);
      // 关门：车上盖帆布 + 车前拦板
      const sh = shutter(ctx, 1.8, 0.42, 0.95, true);
      sh.position.set(sx, sy + 0.82, sz);
      closed.add(sh);
      const bar = closedBar(ctx);
      bar.position.set(sx - 0.25, gy(sx - 0.25, sz + 1.4), sz + 1.4);
      closed.add(bar);
    }
    const talk = new THREE.Vector3(talkXZ[0], gy(talkXZ[0], talkXZ[1]), talkXZ[1]);
    const talkAt = talk.clone().add(new THREE.Vector3(0, 1.0, 0));
    const bp = box.position;
    const boxTop = new THREE.Vector3(bp.x, bp.y + (box.userData.top as number) + 0.2, bp.z);
    v.root.add(root);
    const b: Built = {
      id,
      root,
      tiers,
      closed,
      box,
      talk,
      talkAt,
      boxTop,
      boxStand,
      visibleRoot: v.root,
      shown: -1,
      bags: -1,
      pops: [],
    };
    built.set(id, b);
    sync(b, false);
    host.day.rescanLamps();

    // 互动点：priority 高于演员表里的人（−1）和场景的活（0）——窗口前有人排队，动作也是摊位的
    play.add({
      id: `s9:talk:${id}`,
      at: () => talkAt,
      radius: 2.0,
      priority: 3,
      stand: () => [talk.x, talk.z],
      label: () => talkLabel(id),
      onUse: () => void talkTo(id),
      accepts: (item) => id === 'drinks' && item.id === 's9-lemons',
      putLabel: TXT.giveLemons,
      onPutDown: (item) => {
        item.remove();
        lemonItem = null;
        const r = gift(g, 'drinks');
        if (!r.ok) return;
        nudge('drinks', r.favor, r.memo);
        cast?.learn(STALL_DEFS.drinks.who, 's9-lemon', '帮把手，他就好说话');
        void talkTo('drinks');
      },
    });
    play.add({
      id: `s9:box:${id}`,
      at: () => boxTop,
      radius: 2.0,
      priority: 4,
      stand: () => boxStand,
      label: () => (view(g, id).tier >= 1 && view(g, id).box >= 1 ? TXT.collect : ''),
      onUse: (p) => p.busy({ name: 's9-collect', dur: 0.45, pose: 'pickup', mid: () => doCollect(id) }),
    });
    // 物件挡总监的路（客人有自己的导航，不管）
    const circles: { o: THREE.Object3D; t: number; r: number }[] = [];
    for (let t = 1; t < tiers.length; t++)
      for (const o of tiers[t].children) {
        if (o.name === 's9-lights' || o.name === 's9-menu' || o.name === 's9-awning') continue;
        circles.push({ o, t, r: o.name === 's9-table' ? 0.6 : o.name === 's9-cashbox' ? 0.6 : 0.4 });
      }
    play.addBlocker(() => {
      if (!v.root.visible) return null;
      const out = [];
      for (const { o, t, r } of circles) if (tiers[t].visible) out.push({ x: o.position.x, z: o.position.z, r });
      return out;
    });
  }

  /** 物件按档位显示（升级的那一下弹出来 + 一团尘土 + 镜头推一下）；关门；钱袋 */
  function sync(b: Built, animate = true) {
    const vw = view(g, b.id);
    if (vw.tier !== b.shown) {
      for (let t = 1; t < b.tiers.length; t++) {
        const on = vw.tier >= t;
        const grp = b.tiers[t];
        if (on && !grp.visible && animate && t === vw.tier) popIn(b, grp);
        grp.visible = on;
      }
      b.shown = vw.tier;
    }
    b.closed.visible = vw.tier >= 1 && !vw.open;
    if (vw.bags !== b.bags) {
      b.box.userData.setBags?.(vw.bags);
      b.bags = vw.bags;
    }
  }

  function popIn(b: Built, grp: THREE.Group) {
    const regionKit = built.get(b.id) && (host.region(STALL_DEFS[b.id].scene)?.region as Partial<FoodRegion>)?.kit;
    const ctx = (regionKit ? regionKit.ctxFor(0) : host.assetCtx(0)) as unknown as PropCtx;
    for (const o of grp.children) {
      if (o.name === 's9-lights') continue;
      const d = dust(ctx, 1.1);
      d.position.copy(o.position);
      b.root.add(d);
      b.pops.push({ obj: o, t: 0, dust: d });
    }
    play.zoomBy(1.07);
    setTimeout(() => play.zoomBy(1 / 1.07), 380);
  }

  function talkLabel(id: StallId): string {
    if (play.held()?.id === 's9-lemons') return '';
    const o = offer(g, id);
    if (o.kind === 'invest' || o.kind === 'need') return TXT.talkInvest;
    if (o.kind === 'upgrade') return TXT.talkUpgrade;
    // 来要成数：等来访队列放行他（他头上有标记）以后，窗口前也能谈
    if (o.kind === 'grumble' && host.visits.active() === grumbleVisit(id)) return TXT.talkGrumble;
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

  // 乘子（今天来过、好感、让过的成数）不写在卡上、不写在收钱的数下面：收到的钱多了少了，玩家自己比（review-2 第 0 条）

  /** 在达斯蒂摊上买一份（条件卡的按钮、人物卡的那一行都走这里） */
  function doTreat(id: StallId): boolean {
    const b = built.get(id);
    if (!b || dirDist(b.talk.x, b.talk.z) > 8) {
      host.hud.pop(TXT.farAway, null, 2);
      return false;
    }
    const r = treat(g, id);
    if (!r.ok) return false;
    kit.float(vendorAnchor(id), '-6', 'loss', 's9-treat');
    nudge(id, r.favor, r.memo);
    const { have, want } = needProgress(g, id);
    if (have >= want) {
      cast?.learn(STALL_DEFS[id].who, 's9-treat', '常来买，他才认你');
      setTimeout(() => void talkTo(id), 900);
    }
    return true;
  }

  /** 来要成数的来访 id */
  const grumbleVisit = (id: StallId) => `s9:grumble:${id}`;
  /** 正开着"来要成数"卡的摊（卡开着时别再往队列里推） */
  const asking = new Set<StallId>();
  /** 第一次因为某个起因来要成数：人物卡上记下（同一个图标只记一条） */
  const WHY_LEARN: Record<GrumbleWhy, [string, string]> = {
    neglect: ['s9-bag', '钱柜放满了才收，他有话说'],
    absent: ['cal', '几天不去，他就念叨'],
    called: ['s9-zzz', '把他叫离摊子，他记着'],
    favor: ['s9-grr', '心里不痛快就来要成数'],
  };

  /**
   * 摊主来要成数：卡上写为什么、双方说定的条件（你拿几成 → 几成：这是选择本身）；按钮只有名字，
   * 不写好感加减（review-2 第 0 条）。他的反应演出来：让了冒心，不让碎心 + 皱眉。
   */
  async function grumbleCard(id: StallId): Promise<void> {
    const o = offer(g, id);
    if (o.kind !== 'grumble' || asking.has(id)) return;
    const d = STALL_DEFS[id];
    const who = cast?.nameOf(d.who) ?? personName(id);
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    asking.add(id);
    try {
      const [li, lt] = WHY_LEARN[o.why];
      cast?.learn(d.who, li, lt);
      const r = await card({
        icon: 's9-grr',
        title: TXT.grumble(who),
        who: d.who,
        rows: [
          { icon: WHY_ICON[o.why], text: TXT.why[o.why] },
          { icon: 's9-bag', text: TXT.cut, value: `${pct(o.cut)}→${pct(o.next)}` },
        ],
        buttons: [
          { id: 'keep', label: TXT.keep },
          { id: 'give', label: TXT.give },
        ],
      });
      if (r !== 'give' && r !== 'keep') return;
      const res = answerGrumble(g, id, r === 'give');
      nudge(id, res.favor, res.memo);
      if (r === 'keep') {
        kit.float(vendorAnchor(id), '', 'loss', 's9-grr');
        say(id, TXT.sulk);
      } else say(id, TXT.thanks);
    } finally {
      asking.delete(id);
    }
  }

  async function talkTo(id: StallId): Promise<void> {
    if (carding) return;
    const o: Offer = offer(g, id);
    const d = STALL_DEFS[id];
    const who = cast?.nameOf(d.who) ?? personName(id);
    const va = vendorAnchor(id);
    if (isOpen(g, id)) visit(g, id);
    switch (o.kind) {
      case 'closed':
        kit.float(va, TXT.closed, 'plain', 's9-zzz');
        return;
      case 'max':
      case 'wait':
        return;
      case 'need': {
        if (o.need.kind === 'treats') {
          const can = canTreat(g, id);
          const r = await card({
            icon: NEED_ICON.treats,
            title: `${who} · ${d.name}`,
            who: d.who,
            rows: [{ icon: 'talk', text: TXT.treatRow(o.have) }, ...(can ? [] : [{ icon: 'cal', text: TXT.tomorrow }])],
            buttons: can
              ? [
                  { id: 'no', label: TXT.later },
                  { id: 'buy', label: TXT.buyOne, icon: 's9-treat', gives: [{ icon: 'coin', value: -o.need.price }] },
                ]
              : undefined,
            sec: can ? undefined : 3,
          });
          if (r === 'buy') doTreat(id);
          return;
        }
        lemonTold = true;
        await card({
          icon: NEED_ICON.gift,
          title: `${who} · ${d.name}`,
          who: d.who,
          rows: [
            { icon: 's9-lemon', text: TXT.lemonNeed, value: -o.need.price },
            { icon: 'cal', text: TXT.lemonSpoil },
          ],
          sec: 3.4,
        });
        return;
      }
      case 'grumble':
        // 来要成数走来访队列（他头上一个标记，点他 / 走到他跟前开卡）；在窗口前谈也是这张卡
        host.visits.cancel(grumbleVisit(id));
        return grumbleCard(id);
      case 'invest':
      case 'upgrade': {
        const up = o.kind === 'upgrade';
        const t = up ? o.tier : 1;
        // 卡上只写这一档是什么、说定的规矩；不写每天分多少、乘子（review-2 第 0 条：收到的钱自己会说话）
        const rows: KitRow[] = [up ? { icon: 'talk', text: TXT.pitch[t] } : { icon: 's9-bag', text: TXT.boxDeal }];
        if (!o.afford) rows.push({ icon: 'coin', text: TXT.poor });
        const r = await card({
          icon: TIER_ICON[t],
          title: up ? `${TXT.thing[t]} · ${d.name}` : `${TXT.invest} · ${d.name}`,
          who: d.who,
          rows,
          buttons: o.afford
            ? [
                { id: 'no', label: TXT.later },
                {
                  id: 'yes',
                  label: up ? TXT.upgrade : TXT.invest,
                  icon: 's9-bag',
                  gives: [{ icon: 'coin', value: -o.cost }],
                },
              ]
            : [{ id: 'no', label: TXT.later }],
        });
        if (r !== 'yes') return;
        const res = step(g, id);
        if (!res.ok) return;
        const b = built.get(id);
        if (b) sync(b);
        kit.stamp(TIER_ICON[t], up ? TXT.thing[t] : `${TXT.invest} · ${d.name}`);
        nudge(id, res.favor, res.memo);
        return;
      }
    }
  }

  // ── 收钱：钱袋一只只飞进右上角的金币，再出一个大的 +N ──
  function coinRect() {
    const e = document.querySelector('.pxh-money') as HTMLElement | null;
    const r = e?.getBoundingClientRect();
    return r?.width ? { x: r.x + r.width * 0.25, y: r.y + r.height / 2, b: r.bottom, r: r.right } : null;
  }
  function flyBags(id: StallId, n: number, coins: number) {
    const b = built.get(id);
    const tgt = coinRect() ?? { x: innerWidth - 60, y: 24, b: 40, r: innerWidth - 10 };
    const from = b ? proj(b.boxTop) : { x: innerWidth / 2, y: innerHeight / 2 };
    for (let i = 0; i < n; i++) {
      const el = iconEl('s9-bag', 1.5);
      el.className = 's9-fly';
      overlay.appendChild(el);
      const jx = ((i % 3) - 1) * 14;
      const mid = { x: (from.x + tgt.x) / 2 + jx - 40, y: Math.min(from.y, tgt.y) - 60 };
      el.animate(
        [
          { transform: `translate(${from.x + jx - 10}px, ${from.y - 10}px) scale(1)` },
          { transform: `translate(${mid.x}px, ${mid.y}px) scale(1.3)`, offset: 0.45 },
          { transform: `translate(${tgt.x - 10}px, ${tgt.y - 10}px) scale(0.6)` },
        ],
        { duration: 600, delay: i * 60, easing: 'ease-in', fill: 'both' },
      ).onfinish = () => el.remove();
    }
    setTimeout(
      () => {
        const big = document.createElement('div');
        big.className = 's9-big';
        big.textContent = `+${coins}`;
        big.style.left = `${tgt.r}px`;
        big.style.top = `${tgt.b + 8}px`;
        overlay.appendChild(big);
        big.animate(
          [
            { transform: 'translate(-100%,0) scale(0.5)', opacity: 0 },
            { transform: 'translate(-100%,0) scale(1.25)', opacity: 1, offset: 0.15 },
            { transform: 'translate(-100%,0) scale(1)', opacity: 1, offset: 0.3 },
            { transform: 'translate(-100%,6px) scale(1)', opacity: 1, offset: 0.85 },
            { transform: 'translate(-100%,10px) scale(1)', opacity: 0 },
          ],
          { duration: 1800, fill: 'both' },
        ).onfinish = () => big.remove();
      },
      Math.min(n, 10) * 60 + 450,
    );
  }

  async function doCollect(id: StallId) {
    const vw0 = view(g, id);
    const bags = Math.max(3, vw0.bags);
    const res = collect(g, id);
    if (!res.ok) return;
    const b = built.get(id);
    if (b) sync(b);
    flyBags(id, bags, res.coins);
    // 今天来过摊前再收：第一次在摊主的人物卡上记下这条规律（"营地鸭子"：你去过才带客）
    if (vw0.visited && !res.neglect) cast?.learn(STALL_DEFS[id].who, 'hand', '你常来，钱柜满得快');
    if (res.neglect) {
      kit.float(vendorAnchor(id), '', 'loss', 's9-grr');
      say(id, TXT.neglect);
    }
    nudge(id, res.favor, res.memo);
    // 摊主来要成数不在这里接着弹：由来访队列放行（下面的 onStep 推进去）
  }

  // ── 头上的泡、钱柜的金环 ─────────────────────────────────────────
  interface Ui {
    bub: HTMLElement;
    bubIcon: string;
    ring: HTMLCanvasElement;
    ringKey: string;
  }
  const ui = new Map<StallId, Ui>();
  const lemonBub = document.createElement('div');
  lemonBub.className = 's9-bub need';
  lemonBub.appendChild(iconEl('s9-lemon', 2));
  lemonBub.hidden = true;
  overlay.appendChild(lemonBub);
  const lemonAt = new THREE.Vector3(FOOD_SPOTS.supply[0] + 0.2, 2.0, FOOD_SPOTS.supply[1] - 0.3);
  lemonBub.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    play.walkTo(FOOD_SPOTS.supply[0] + 0.6, FOOD_SPOTS.supply[1] + 0.6);
  });

  function uiOf(id: StallId): Ui {
    let u = ui.get(id);
    if (u) return u;
    const bub = document.createElement('div');
    bub.className = 's9-bub';
    bub.hidden = true;
    bub.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      const b = built.get(id);
      if (!b) return;
      if (dirDist(b.talk.x, b.talk.z) < 1.2) void talkTo(id);
      else {
        pending = { id, kind: 'talk', x: b.talk.x, z: b.talk.z };
        play.walkTo(b.talk.x, b.talk.z);
      }
    });
    const ring = document.createElement('canvas');
    ring.className = 's9-ring';
    ring.width = 17;
    ring.height = 17;
    ring.hidden = true;
    overlay.append(bub, ring);
    u = { bub, bubIcon: '', ring, ringKey: '' };
    ui.set(id, u);
    return u;
  }

  /** 金环：只画金色的弧（过半才出），外面 1 纹素墨色边；满了一圈闪 */
  function drawRing(c: HTMLCanvasElement, k: number) {
    const x = c.getContext('2d') as CanvasRenderingContext2D;
    x.clearRect(0, 0, 17, 17);
    x.imageSmoothingEnabled = false;
    const a0 = -Math.PI / 2;
    const a1 = a0 + Math.PI * 2 * Math.min(1, k);
    x.lineWidth = 5;
    x.strokeStyle = '#2c2848';
    x.beginPath();
    x.arc(8.5, 8.5, 6, a0, a1);
    x.stroke();
    x.lineWidth = 3;
    x.strokeStyle = k >= 1 ? '#ffe9a0' : '#f6dc84';
    x.beginPath();
    x.arc(8.5, 8.5, 6, a0, a1);
    x.stroke();
  }

  /** 泡里放什么：有事可谈（入股、升级、来要成数）或者差什么（心、柠檬） */
  function bubbleIcon(id: StallId): string {
    const o = offer(g, id);
    if (o.kind === 'need') return NEED_ICON[o.need.kind];
    if (o.kind === 'invest') return 's9-bag';
    if (o.kind === 'upgrade') return TIER_ICON[o.tier];
    // 来要成数：头上的标记归来访队列画，这里不再冒泡
    return '';
  }

  let acc = 0;
  host.onStep((dt) => {
    // 点了泡 / 钱柜，走到了就做
    if (pending) {
      const p = pending;
      if (dirDist(p.x, p.z) < 0.7 && play.pathLeft() === 0) {
        pending = null;
        if (p.kind === 'talk') void talkTo(p.id);
        else play.busy({ name: 's9-collect', dur: 0.45, pose: 'pickup', mid: () => doCollect(p.id) });
      } else if (play.pathLeft() === 0 && play.state().speed < 0.05) pending = null;
    }
    acc += dt;
    if (acc < 0.25) return;
    acc = 0;
    // 摊主来要成数：推进来访队列（一次一个人、间隔 ≥ 20 游戏分钟由队列管）；不再要了就撤掉
    for (const id of STALLS) {
      if (!STALL_DEFS[id].grumbles) continue;
      const vid = grumbleVisit(id);
      const want = offer(g, id).kind === 'grumble';
      const inQ = host.visits.queued().includes(vid);
      if (want && !inQ && !asking.has(id))
        host.visits.push({
          id: vid,
          who: STALL_DEFS[id].who,
          f: 's9',
          icon: 'grr',
          open: () => void grumbleCard(id),
        });
      else if (!want && inQ) host.visits.cancel(vid);
    }
    for (const b of built.values()) {
      sync(b);
      const vw = view(g, b.id);
      // 营地鸭子："你当天去过才带客"：走到摊前（4 米内）记一次
      //    只冒一个钱袋（不写 +25%）
      if (dirDist(b.talk.x, b.talk.z) < 4 && vw.open && visit(g, b.id) && vw.tier >= 1)
        kit.float(vendorAnchor(b.id), '', 'coin', 's9-bag');
      // 摊主的脸色：好感高 → 走近时在窗口里招呼一声、冒个心（一天一次）；好感低 → 头上一直皱着眉
      const near = dirDist(b.talk.x, b.talk.z) < 6 && vw.open;
      const fav = favorOf(g, b.id);
      const wkey = `wave:${b.id}:${g.s.clock.day}`;
      if (near && fav >= 7 && vw.tier >= 1 && !greeted.has(wkey)) {
        greeted.add(wkey);
        kit.float(vendorAnchor(b.id), '', 'favor', 's9-heart');
        say(b.id, TXT.wave);
      }
      host.attention.mark(`s9:mood:${b.id}`, near && fav < 4 ? vendorAnchor(b.id) : null, 's9-grr', { tone: 'loss' });
      // 开场：第一次走近还没入股的摊，摊主招呼一句（一天一次）
      const key = `${b.id}:${g.s.clock.day}`;
      if (vw.tier === 0 && vw.open && dirDist(b.talk.x, b.talk.z) < 9 && !greeted.has(key)) {
        greeted.add(key);
        say(b.id, TXT.hello[b.id]);
      }
    }
  });

  host.onFrame((dt) => {
    // 升级的物件弹出来 + 尘土（只是画面）
    for (const b of built.values()) {
      for (let i = b.pops.length - 1; i >= 0; i--) {
        const p = b.pops[i];
        p.t += dt / 0.5;
        const k = Math.min(1, p.t);
        const e = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - ((k - 0.7) / 0.3) * 0.15;
        p.obj.scale.setScalar(Math.max(0.01, e));
        p.dust.userData.update?.(k);
        if (k >= 1) {
          p.obj.scale.setScalar(1);
          p.dust.removeFromParent();
          b.pops.splice(i, 1);
        }
      }
    }
    const busy = !!document.querySelector('.kit-shade:not(.thru), .kit-veil');
    for (const id of STALLS) {
      const b = built.get(id);
      const u = uiOf(id);
      if (!b?.visibleRoot.visible || busy) {
        u.bub.hidden = true;
        u.ring.hidden = true;
        host.attention.mark(`s9:bub:${id}`, null);
        continue;
      }
      // 泡
      const near = dirDist(b.talk.x, b.talk.z) < 18;
      const icon = near && isOpen(g, id) ? bubbleIcon(id) : '';
      const atTalk = dirDist(b.talk.x, b.talk.z) < 1.2;
      if (!icon || atTalk) u.bub.hidden = true;
      else {
        if (icon !== u.bubIcon) {
          u.bub.replaceChildren(iconEl(icon, 2));
          u.bub.classList.toggle('need', offer(g, id).kind === 'need');
          u.bubIcon = icon;
        }
        const a = vendorAnchor(id)();
        const p = a ? proj(a.add(new THREE.Vector3(0, 0.3, 0))) : null;
        // 安全区：避开左上的日钟、右上的钱、下面的按钮。泡自己画（own），注意力预算放行了才画；出了画面由预算画边缘指针
        const safe = !!p && p.x > 34 && p.x < innerWidth - 34 && p.y > 150 && p.y < innerHeight - 170;
        host.attention.mark(`s9:bub:${id}`, vendorAnchor(id), icon, { tone: 'plain', own: true });
        u.bub.hidden = !safe || host.attention.shown(`s9:bub:${id}`) !== 'head';
        if (p && !u.bub.hidden) {
          u.bub.style.left = `${p.x}px`;
          u.bub.style.top = `${p.y - 4}px`;
        }
      }
      if (!icon || atTalk) host.attention.mark(`s9:bub:${id}`, null);
      // 金环：过半才出
      const vw = view(g, id);
      const show = vw.tier >= 1 && vw.fill >= 0.5 && dirDist(b.boxTop.x, b.boxTop.z) < 18;
      u.ring.hidden = !show;
      if (show) {
        const key = vw.fill.toFixed(2);
        if (key !== u.ringKey) {
          drawRing(u.ring, vw.fill);
          u.ringKey = key;
        }
        const p = proj(b.boxTop);
        const pulse = vw.full ? 1 + 0.12 * Math.sin(performance.now() / 160) : 1;
        u.ring.style.left = `${p.x}px`;
        u.ring.style.top = `${p.y - 16}px`;
        u.ring.style.transform = `translate(-50%,-50%) scale(${pulse})`;
      }
    }
    // 补货堆上的柠檬泡：温德尔要柠檬、手里还没有
    const needLemons =
      offer(g, 'drinks').kind === 'need' || (view(g, 'drinks').tier === 0 && !view(g, 'drinks').gifted);
    const holding = play.held()?.id === 's9-lemons';
    const lemonNear = dirDist(lemonAt.x, lemonAt.z) < 16;
    lemonBub.hidden = busy || !needLemons || holding || !lemonNear || !lemonTold;
    if (!lemonBub.hidden) {
      const p = proj(lemonAt);
      lemonBub.style.left = `${p.x}px`;
      lemonBub.style.top = `${p.y}px`;
    }
  });

  // ── 温德尔要的柠檬：餐车院子的补货堆拿一箱 ──
  play.add({
    id: 's9:lemons',
    at: () => lemonAt,
    radius: 1.8,
    priority: 2,
    stand: () => [FOOD_SPOTS.supply[0] + 0.6, FOOD_SPOTS.supply[1] + 0.6],
    pickLabel: () => TXT.pickLemons,
    canPickUp: (s) =>
      !s.held &&
      view(g, 'drinks').tier === 0 &&
      !view(g, 'drinks').gifted &&
      !lemonItem &&
      offer(g, 'drinks').kind !== 'closed'
        ? g.s.clock.minute < 18 * 60
        : false,
    onPickUp: (p) => {
      if (!buyLemons(g, 'drinks')) return;
      const crate = lemonCrate(host.assetCtx(0) as unknown as PropCtx);
      host.scene.add(crate);
      const it = p.addItem({ id: 's9-lemons', name: TXT.lemons, obj: crate, carryPose: 'push', radius: 1.2 });
      lemonItem = it;
      p.give(it);
      kit.float(() => host.director.position.clone().add(new THREE.Vector3(0, 2.2, 0)), '-40', 'loss', 's9-lemon');
    },
  });
  // 柠檬晒到 18 点就坏：手里 / 地上的那箱没了
  host.onStep(() => {
    if (!lemonItem) return;
    if (lemonItem.where === 'gone') {
      lemonItem = null;
      return;
    }
    if (!lemonsFresh(g, 'drinks')) {
      const at = lemonItem.obj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.2, 0));
      if (lemonItem.where === 'held') play.take();
      lemonItem.remove();
      lemonItem = null;
      spoilLemons(g, 'drinks');
      kit.float(at, TXT.spoiled, 'loss', 's9-lemon');
    }
  });

  g.on('s9/full', (ev) => {
    const id = ev.data?.stall as StallId;
    if (built.has(id)) kit.float(boxAnchor(id), TXT.full, 'coin', 's9-bag');
  });

  // 点屏幕：离钱柜 / 谈话点 40 像素以内 = 走过去收钱 / 谈（排在演员表的"点人"前面，排队的人挡不住）
  /** 钱柜在屏幕上的框（箱子 + 堆出来的钱袋），至少 56 像素见方 */
  const corner = new THREE.Vector3();
  function boxRect(b: Built, w: number, h: number) {
    const p = b.box.position;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const dx of [-0.75, 0.75])
      for (const dz of [-0.5, 0.8])
        for (const dy of [0, 1.5]) {
          const q = play.project(corner.set(p.x + dx, p.y + dy, p.z + dz), w, h);
          x0 = Math.min(x0, q.x);
          x1 = Math.max(x1, q.x);
          y0 = Math.min(y0, q.y);
          y1 = Math.max(y1, q.y);
        }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const hw = Math.max(28, (x1 - x0) / 2 + 6);
    const hh = Math.max(28, (y1 - y0) / 2 + 6);
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh };
  }
  /** 点到了钱柜：在旁边就直接收，远了走过去收 */
  function tapBox(b: Built) {
    if (dirDist(b.box.position.x, b.box.position.z) < 2.4) {
      pending = null;
      play.busy({ name: 's9-collect', dur: 0.45, pose: 'pickup', mid: () => doCollect(b.id) });
      return;
    }
    pending = { id: b.id, kind: 'collect', x: b.boxStand[0], z: b.boxStand[1] };
    if (!play.walkTo(b.boxStand[0], b.boxStand[1])) pending = null;
  }
  // 点屏幕：点在钱柜的框里 = 收钱（排在演员表的"点人"前面；小院里人本来也被 cast.mute 静音了）
  host.tap.register({
    id: 's9:box',
    priority: 20,
    hit(x, y, w, h) {
      if (play.isBusy()) return null;
      for (const b of built.values()) {
        if (!b.visibleRoot.visible) continue;
        const vw = view(g, b.id);
        if (vw.tier < 1 || vw.box < 1) continue;
        const r = boxRect(b, w, h);
        if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return () => tapBox(b);
      }
      return null;
    },
  });
  // 小院里（离谈话点、钱柜 5 米内）人不抢动作键、点屏幕不选人
  cast?.mute(() => {
    for (const b of built.values()) {
      if (!b.visibleRoot.visible) continue;
      if (dirDist(b.talk.x, b.talk.z) < 4 || dirDist(b.box.position.x, b.box.position.z) < 5) return true;
    }
    return false;
  });
  // 达斯蒂的人物卡上一行：他的一句话（跟着你来买的次数变，不写几天）+ 买一份的按钮（不用绕）
  cast?.cardRow((pid) => {
    const id = STALLS.find((k) => STALL_DEFS[k].who === pid);
    if (!id || STALL_DEFS[id].need.kind !== 'treats' || view(g, id).tier > 0) return null;
    const { have, want } = needProgress(g, id);
    if (have >= want) return null;
    const n = STALL_DEFS[id].need;
    return {
      icon: 's9-treat',
      text: canTreat(g, id) ? TXT.treatRow(have) : TXT.tomorrow,
      buttons: canTreat(g, id)
        ? [
            {
              id: 's9-buy',
              icon: 's9-treat',
              label: TXT.buyOne,
              gives: [{ icon: 'coin', value: n.kind === 'treats' ? -n.price : 0 }],
              onTap: () => void doTreat(id),
            },
          ]
        : undefined,
    };
  });

  host.onRegion((rid, v) => {
    for (const id of STALLS) if (STALL_DEFS[id].scene === rid) build(id, v);
  });

  // ── 今天的传闻（INTEG host.rumors）：摊主嘀咕生意，一句人话、不写数、不指路 ──
  const tellRumor = () => {
    const day = g.s.clock.day;
    const ss = g.st<S9State>('s9').stalls;
    const lines: { line: string; who: string }[] = [];
    for (const id of STALLS) {
      const x = ss[id];
      const who = STALL_DEFS[id].who;
      const nm = cast?.nameOf(who) ?? personName(id);
      if (!x) continue;
      if (x.tier === 0) lines.push({ line: id === 'burger' ? `${nm}说缺个合伙人` : `${nm}在找人搬柠檬`, who });
      else if (x.owed) lines.push({ line: `${nm}最近脸色不好`, who });
      else if (x.fullDay != null) lines.push({ line: `${nm}说钱柜塞不下了`, who });
      else if (day - Math.max(x.stepDay, ...x.visits, 0) >= 2) lines.push({ line: `${nm}念叨你好久没去`, who });
      else lines.push({ line: x.mood >= 1 ? `${nm}说今天客人多` : `${nm}嫌今天客人少`, who });
    }
    const r = g.rng('s9:rumor');
    const pick = lines[Math.floor(r() * lines.length)];
    if (pick) host.rumors.offer({ f: 's9', line: pick.line, who: pick.who });
  };
  tellRumor(); // 开局那天没有天亮事件，挂上时报一次
  g.on('core/dawn', tellRumor);

  // 调试 / 场景脚本
  (window as unknown as Record<string, unknown>).__stalls = {
    offer: (id: StallId) => offer(g, id),
    view: (id: StallId) => view(g, id),
    favor: (id: StallId) => favorOf(g, id),
    talk: (id: StallId) => talkTo(id),
    collect: (id: StallId) => doCollect(id),
    /** 总监谈话站的点、钱柜站的点、钱柜顶（世界坐标；区域没建 = null） */
    spot: (id: StallId) => {
      const b = built.get(id);
      return b
        ? { talk: [b.talk.x, b.talk.z], box: [b.boxTop.x, b.boxTop.z], boxStand: b.boxStand, lemons: FOOD_SPOTS.supply }
        : null;
    },
    built: () => [...built.keys()],
  };
}
