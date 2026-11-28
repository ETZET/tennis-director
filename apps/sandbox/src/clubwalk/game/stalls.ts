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
import type { KitCard } from '../../clubsite/hud';
import { registerActionIcon } from '../../clubsite/hud/acticons';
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
  hmph: '哼。',
  closedLine: '今天休息',
  pocket: '口袋',
  poorLine: '等你手头宽了再说',
  laterLine: '那再想想',
  deal: '就等这个！',
  dealFirst: '合作愉快！',
  /** 买了一份以后他说的（跟着你来的次数变） */
  treatSaid: (have: number) => ['好吃就再来', '又来了？', '明天还来吗'][Math.max(0, Math.min(2, have - 1))],
  /** 客人：生意好 / 不好；升级那天 */
  good: ['下次还来', '真香！', '值了'],
  bad: ['等太久了', '就这？', '排半天了'],
  proud: '这儿像样了，我叫朋友来',
  /** 来要成数以后摊主的一句（反应演出来，不报数） */
  sulk: '行吧。',
  thanks: '够意思！',
  give: '让一成',
  keep: '不让',
  cut: '你拿',
  full: '满',
  neglect: '钱柜满了好几天了',
  hello: {
    burger: '想入伙？先常来*买*',
    drinks: '帮我搬箱*柠檬*来再谈',
  } as Record<StallId, string>,
  thing: ['', '钱柜', '新招牌', '长篷', '串灯', '桌椅 · 冰柜', '第二个窗口'],
  /** 升级卡上摊主的一句（这一档添什么，用他的话说；不说能多挣多少） */
  pitch: ['', '', '招牌立起来才像样', '篷子长点，排队不晒', '晚上挂上灯才热闹', '摆几张桌子让人坐', '再开一个窗口'],
};
/** 每一档的图标（卡上、泡里、落下来的大图标） */
const TIER_ICON = ['s9-stall', 's9-bag', 's9-sign', 's9-stall', 's9-lights', 's9-table', 's9-window'];
/**
 * 入股 / 升级时摊主说的两句（review-3 S9）：先一个具体的问题，最后一句明码的价钱和要添的东西（关键词标红；≤ 12 字）。
 * 下标 = 这一档（1 入股 … 6）
 */
type Pitch = [string, (cost: number) => string];
const PITCH: Record<StallId, Pitch[]> = {
  burger: [
    ['', () => ''],
    ['钱放*钱柜*，你自己来拿', (c) => `给我${c}入个股？`],
    ['路过的人不知道卖*汉堡*', (c) => `给我${c}立块*招牌*？`],
    ['排队的人晒得直冒汗', (c) => `给我${c}搭个*长篷*？`],
    ['天一黑就没人来了', (c) => `给我${c}挂上*串灯*？`],
    ['冰柜太小，三点就卖空', (c) => `给我${c}加个*冰柜*？`],
    ['队排到拱廊了，忙不过来', (c) => `给我${c}再开个*窗口*？`],
  ],
  drinks: [
    ['', () => ''],
    ['钱放*钱柜*，你自己来拿', (c) => `给我${c}入个股？`],
    ['远处看不出卖*柠檬水*', (c) => `给我${c}立块*招牌*？`],
    ['窗口太小，一次递一杯', (c) => `给我${c}开大*窗口*？`],
    ['天一黑就没人来了', (c) => `给我${c}挂上*串灯*？`],
    ['冰柜太小，三点就卖空', (c) => `给我${c}加个*冰柜*？`],
    ['一辆车忙不过来', (c) => `给我${c}再添辆*车*？`],
  ],
};
const NEED_ICON: Record<Need['kind'], string> = { treats: 's9-treat', gift: 's9-lemon' };
const WHY_ICON: Record<GrumbleWhy, string> = { neglect: 's9-bag', absent: 'cal', called: 's9-zzz', favor: 's9-heart' };

registerActionIcon(TXT.collect, 's9-bag');
registerActionIcon(TXT.buyOne, 's9-treat');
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

export function presentStalls(host: GameHost): void {
  const { game: g, kit, cast } = host;
  const play = host.play;
  provideS9(g);
  if (cast) g.provide('s9.favor', (who: string) => cast.favor(who));
  const built = new Map<StallId, Built>();
  let carding = false;
  const tmp = new THREE.Vector3();
  /** 点了泡 / 钱柜：走过去以后要做的事 */
  let pending: { id: StallId; kind: 'talk' | 'collect'; x: number; z: number; fn?: () => void } | null = null;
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
  /** 摊主当面说一句（白气泡 + 表情，review-3 第二节第 6 条）；他不在画面里就挂在钱柜上 */
  const say = (id: StallId, text: string, mood?: string, sec?: number) => {
    const o = vendorObj(id) ?? built.get(id)?.box ?? null;
    if (o) host.say(o, text, mood, sec ? { sec } : undefined);
  };
  /** 过一会儿再说下一句（同一个人新说一句会顶掉上一句） */
  const later: { t: number; id: StallId; text: string; mood?: string }[] = [];
  const sayLater = (id: StallId, text: string, mood?: string, sec = 2.9) => later.push({ t: sec, id, text, mood });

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
      priority: 3,
      stand: () => boxStand,
      label: () => (view(g, id).tier >= 1 && view(g, id).box >= 1 ? TXT.collect : ''),
      onUse: () => void openDrawer(id),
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
    if (o.kind === 'need' && o.need.kind === 'treats') return canTreat(g, id) ? TXT.buyOne : '';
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
    if (!b) return false;
    if (dirDist(b.talk.x, b.talk.z) > 8) {
      goTalk(id, () => doTreat(id));
      return false;
    }
    const r = treat(g, id);
    if (!r.ok) return false;
    kit.float(vendorAnchor(id), '-6', 'loss', 's9-treat');
    nudge(id, r.favor, r.memo);
    const { have, want } = needProgress(g, id);
    // 他的话跟着你来的次数变（不写几天）；够了他自己接着谈入股
    say(id, TXT.treatSaid(have), 's9-treat');
    if (have >= want) {
      cast?.learn(STALL_DEFS[id].who, 's9-treat', '常来买，他才认你');
      setTimeout(() => void pitch(id), 2900);
    }
    return true;
  }

  /** 来要成数、来谈升级的来访 id */
  const grumbleVisit = (id: StallId) => `s9:grumble:${id}`;
  const pitchVisit = (id: StallId) => `s9:pitch:${id}`;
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

  /** 补货堆（温德尔要的柠檬）上方 */
  const lemonAt = new THREE.Vector3(FOOD_SPOTS.supply[0] + 0.2, 2.0, FOOD_SPOTS.supply[1] - 0.3);
  /** 一块台面特写：只写这一档是什么 + 明码的钱；✓ ✕（review-3 S9：按钮只有钱） */
  async function confirmPay(icon: string, text: string, cost: number): Promise<boolean> {
    const r = await host.closeup({
      f: 's9',
      surface: 'counter',
      confirm: true,
      items: [{ kind: 'row', icon, text, value: -cost }],
    });
    return r.ok;
  }
  const wait = (sec: number) => new Promise<void>((r) => setTimeout(r, sec * 1000));

  /** 窗口侧面的动作键（备用）、摊主圆环里的那一格：现在能谈什么就谈什么 */
  async function talkTo(id: StallId): Promise<void> {
    if (carding || talking) return;
    const o: Offer = offer(g, id);
    if (isOpen(g, id)) visit(g, id);
    switch (o.kind) {
      case 'closed':
        say(id, TXT.closedLine, 'zzz');
        return;
      case 'max':
      case 'wait':
        return;
      case 'need':
        if (o.need.kind === 'treats') {
          if (canTreat(g, id)) doTreat(id);
          else say(id, TXT.tomorrow, 'zzz');
          return;
        }
        // 温德尔要柠檬：他说一句（关键词标红），补货堆上冒柠檬（不写价钱、不写几点前）
        lemonTold = true;
        say(id, TXT.hello.drinks, 's9-lemon');
        sayLater(id, TXT.lemonSpoil, '?');
        return;
      case 'grumble':
        // 来要成数走来访队列（他头上一个 "!"，点他开卡）；在窗口前谈也是这张卡
        host.visits.cancel(grumbleVisit(id));
        return grumbleCard(id);
      case 'invest':
      case 'upgrade':
        return pitch(id);
    }
  }

  /**
   * 入股 / 升级（review-3 S9）：摊主先说一个具体的问题（"冰柜太小，三点就卖空"），最后一句"给我 800 加个冰柜？"，
   * 再出一块台面特写 ✓ ✕（只写钱）。不写每天分多少、乘子：升了以后客人自己会说
   */
  let talking = false;
  async function pitch(id: StallId): Promise<void> {
    const o = offer(g, id);
    if ((o.kind !== 'invest' && o.kind !== 'upgrade') || talking) return;
    const up = o.kind === 'upgrade';
    const t = up ? o.tier : 1;
    const [problem, ask] = PITCH[id][t];
    talking = true;
    try {
      say(id, problem, up ? '?' : 's9-bag');
      await wait(2.6);
      say(id, ask(o.cost), 's9-bag', 4);
      await wait(1.2);
      if (!o.afford) {
        await wait(1.8);
        say(id, TXT.poorLine, 'zzz');
        return;
      }
      const ok = await confirmPay(TIER_ICON[t], up ? TXT.thing[t] : STALL_DEFS[id].name, o.cost);
      if (!ok) {
        say(id, TXT.laterLine, '?');
        return;
      }
      const res = step(g, id);
      if (!res.ok) return;
      host.visits.cancel(pitchVisit(id));
      proud.set(id, g.s.clock.day);
      const b = built.get(id);
      if (b) sync(b);
      nudge(id, res.favor, res.memo);
      say(id, up ? TXT.deal : TXT.dealFirst, 'happy');
    } finally {
      talking = false;
    }
  }

  // ── 收钱（review-3 S9）：点钱柜 → 抽屉特写，几袋钱一袋一袋拖进口袋，每袋钱数往上跳；不弹结算卡，最后一个完成小块 ──
  let drawerOpen = false;
  async function openDrawer(id: StallId): Promise<void> {
    if (drawerOpen || carding || talking) return;
    const vw0 = view(g, id);
    if (vw0.tier < 1 || vw0.box < 1) return;
    // 抽屉里几袋：钱柜里一成到三成满一袋、满了三袋（看抽屉就知道多少，不写数）
    const n = Math.max(1, Math.min(3, Math.round(vw0.bags / 3.3)));
    drawerOpen = true;
    let taken = 0;
    let total = 0;
    let neglect = false;
    try {
      await host.closeup({
        f: 's9',
        surface: 'drawer',
        auto: true,
        zone: { icon: 'coin', text: TXT.pocket },
        items: Array.from({ length: n }, (_, i) => ({ kind: 'drag' as const, id: `b${i}`, icon: 's9-bag' })),
        onChange: (st) => {
          while (taken < st.taken.length) {
            const res = collect(g, id, 1 / (n - taken));
            taken++;
            if (!res.ok) continue;
            total += res.coins;
            if (res.neglect) neglect = true;
            if (res.favor) nudge(id, res.favor, res.memo);
            const b = built.get(id);
            if (b) sync(b);
          }
        },
      });
    } finally {
      drawerOpen = false;
    }
    if (!total) return;
    host.done(STALL_DEFS[id].name, total, { icon: 's9-bag' });
    // 今天来过摊前再收：第一次在摊主的人物卡上记下这条规律（"营地鸭子"：你去过才带客）
    if (vw0.visited && !neglect) cast?.learn(STALL_DEFS[id].who, 'hand', '你常来，钱柜满得快');
    if (neglect) say(id, TXT.neglect, 'grr');
    // 摊主来要成数不在这里接着弹：由来访队列放行（下面的 onStep 推进去）
  }

  /** 走到窗口侧面再做（远了自己走过去） */
  function goTalk(id: StallId, fn: () => void) {
    const b = built.get(id);
    if (!b) return;
    if (dirDist(b.talk.x, b.talk.z) < 2.5) {
      fn();
      return;
    }
    pending = { id, kind: 'talk', x: b.talk.x, z: b.talk.z, fn };
    if (!play.walkTo(b.talk.x, b.talk.z)) pending = null;
  }

  // ── 摊主的圆环（点摊主 = 圆环，review-3 第二节第 2 条）："买一份"（入股前常来买）留在摊位上；入股 / 柠檬那件事 ──
  const stallOf = (pid: string | null) => STALLS.find((k) => STALL_DEFS[k].who === pid) ?? null;
  host.ringItem('s9:deal', (w) => {
    const id = stallOf(w.id);
    if (!id || !built.has(id)) return null;
    const o = offer(g, id);
    if (o.kind === 'need' && o.need.kind === 'treats')
      return canTreat(g, id)
        ? {
            id: 's9:buy',
            icon: 's9-treat',
            label: TXT.buyOne,
            priority: 10,
            pick: () => {
              goTalk(id, () => doTreat(id));
              return undefined;
            },
          }
        : null;
    if (o.kind === 'need' || o.kind === 'invest')
      return {
        id: 's9:deal',
        icon: o.kind === 'need' ? 's9-lemon' : 's9-bag',
        label: o.kind === 'need' ? TXT.lemons : TXT.invest,
        priority: 10,
        pick: () => {
          goTalk(id, () => void talkTo(id));
          return undefined;
        },
      };
    return null;
  });
  // 点摊主（小院里演员表静音了，自己接）：出他的圆环。来访放行时队列自己的点击路由（priority 100）先拿到
  host.tap.register({
    id: 's9:vendor',
    priority: 15,
    hit(x, y, w, h) {
      if (play.isBusy()) return null;
      for (const id of STALLS) {
        const o = vendorObj(id);
        if (!o || !built.get(id)?.visibleRoot.visible) continue;
        const p = play.project(o.getWorldPosition(tmp).add(new THREE.Vector3(0, 1.3, 0)), w, h);
        if (Math.hypot(p.x - x, p.y - y) < 36) return () => host.ring(STALL_DEFS[id].who);
      }
      return null;
    },
  });

  // ── 每步：走到了就做；来要成数、来谈升级（来访）；钱柜上的 "$"；摊主的招呼；客人的一句话 ──
  /** 升级那天：客人说"这儿像样了，我叫朋友来"（一天一次） */
  const proud = new Map<StallId, number>();
  const proudSaid = new Set<string>();
  const custT = new Map<StallId, number>();
  const fxr = g.rng('s9:fx');
  let acc = 0;
  host.onStep((dt) => {
    for (let i = later.length - 1; i >= 0; i--) {
      const l = later[i];
      l.t -= dt;
      if (l.t > 0) continue;
      later.splice(i, 1);
      say(l.id, l.text, l.mood);
    }
    // 点了钱柜 / 摊主，走到了就做
    if (pending) {
      const p = pending;
      if (dirDist(p.x, p.z) < 0.9 && play.pathLeft() === 0) {
        pending = null;
        if (p.fn) p.fn();
        else if (p.kind === 'talk') void talkTo(p.id);
        else void openDrawer(p.id);
      } else if (play.pathLeft() === 0 && play.state().speed < 0.05) pending = null;
    }
    acc += dt;
    if (acc < 0.25) return;
    const tick = acc;
    acc = 0;
    // 摊主来要成数 / 来谈升级：推进来访队列（一次一个人、间隔 ≥ 20 游戏分钟由队列管）；不再要了就撤掉
    for (const id of STALLS) {
      const who = STALL_DEFS[id].who;
      const gv = grumbleVisit(id);
      const wantG = STALL_DEFS[id].grumbles && offer(g, id).kind === 'grumble';
      const q = host.visits.queued();
      if (wantG && !q.includes(gv) && !asking.has(id))
        host.visits.push({ id: gv, who, f: 's9', icon: 'grr', open: () => void grumbleCard(id) });
      else if (!wantG && q.includes(gv)) host.visits.cancel(gv);
      const pv = pitchVisit(id);
      const wantP = offer(g, id).kind === 'upgrade' && built.has(id);
      if (wantP && !q.includes(pv) && !talking)
        host.visits.push({ id: pv, who, f: 's9', icon: 's9-bag', expires: 300, open: () => void pitch(id) });
      else if (!wantP && q.includes(pv)) host.visits.cancel(pv);
    }
    const day = g.s.clock.day;
    for (const b of built.values()) {
      sync(b);
      const vw = view(g, b.id);
      const here = b.visibleRoot.visible;
      // 有钱可收：钱柜上一个 "$"（世界符号，review-3 第二节第 1 条）；看得见钱柜时才申请
      host.attention.mark(
        `s9:cash:${b.id}`,
        here && vw.tier >= 1 && vw.box >= 1 && dirDist(b.boxTop.x, b.boxTop.z) < 40 && !drawerOpen ? b.box : null,
        '$',
      );
      // 摊主头上：要你来买（汉堡）/ 要柠檬（物品图标）；有话谈（入股）= "?"
      const o = offer(g, b.id);
      const near18 = here && vw.open && dirDist(b.talk.x, b.talk.z) < 18 && dirDist(b.talk.x, b.talk.z) > 1.2;
      const icon = o.kind === 'need' ? NEED_ICON[o.need.kind] : o.kind === 'invest' ? '?' : '';
      host.attention.mark(`s9:bub:${b.id}`, near18 && icon ? vendorAnchor(b.id) : null, icon || undefined);
      // 营地鸭子："你当天去过才带客"：走到摊前（4 米内）记一次；只冒一个钱袋（不写 +25%）
      if (dirDist(b.talk.x, b.talk.z) < 4 && vw.open && visit(g, b.id) && vw.tier >= 1)
        kit.float(vendorAnchor(b.id), '', 'coin', 's9-bag');
      // 摊主的脸色：好感高 → 走近时招呼一声（一天一次）；好感低 → 走近时"哼。"（一天一次）
      const near = dirDist(b.talk.x, b.talk.z) < 6 && vw.open;
      const fav = favorOf(g, b.id);
      const wkey = `wave:${b.id}:${day}`;
      if (near && fav >= 7 && vw.tier >= 1 && !greeted.has(wkey)) {
        greeted.add(wkey);
        say(b.id, TXT.wave, 'heart');
      }
      const skey = `sulk:${b.id}:${day}`;
      if (near && fav < 4 && vw.tier >= 1 && !greeted.has(skey)) {
        greeted.add(skey);
        say(b.id, TXT.hmph, 'grr');
      }
      // 开场：第一次走近还没入股的摊，摊主招呼一句（一天一次）
      const key = `${b.id}:${day}`;
      if (vw.tier === 0 && vw.open && dirDist(b.talk.x, b.talk.z) < 9 && !greeted.has(key)) {
        greeted.add(key);
        say(b.id, TXT.hello[b.id], b.id === 'drinks' ? 's9-lemon' : 's9-treat');
        if (b.id === 'drinks') lemonTold = true;
      }
      // 生意好不好：排队的客人说一句（"下次还来""等太久了"）；升级那天："这儿像样了，我叫朋友来"
      if (vw.tier >= 1 && vw.open && here && dirDist(b.talk.x, b.talk.z) < 16) {
        const t = (custT.get(b.id) ?? 4) - tick;
        if (t > 0) custT.set(b.id, t);
        else {
          custT.set(b.id, 12 + fxr() * 8);
          const pk = `${b.id}:${day}`;
          // 升级那天：路过的人也会看见新东西（14 米内）；平时只有摊前排队的客人说（8 米内，没人排队就没人说）
          const fresh = proud.get(b.id) === day && !proudSaid.has(pk);
          const c = customerNear(b, fresh ? 14 : 8);
          if (c) {
            if (fresh) {
              proudSaid.add(pk);
              host.say(c, TXT.proud, 'happy', { sec: 3.2 });
            } else {
              const good = (g.st<S9State>('s9').stalls[b.id]?.mood ?? 1) >= 1;
              const lines = good ? TXT.good : TXT.bad;
              host.say(c, lines[Math.floor(fxr() * lines.length)], good ? 'happy' : 'wait');
            }
          }
        }
      }
    }
    // 补货堆上的柠檬（物品图标）：温德尔说过要柠檬、手里还没有
    const needLemons =
      offer(g, 'drinks').kind === 'need' || (view(g, 'drinks').tier === 0 && !view(g, 'drinks').gifted);
    const holding = play.held()?.id === 's9-lemons';
    host.attention.mark(
      's9:lemons',
      needLemons && !holding && lemonTold && dirDist(lemonAt.x, lemonAt.z) < 16 ? lemonAt : null,
      's9-lemon',
    );
  });
  /** 摊前排队的客人（不是摊主、不是跟着总监的人）：离窗口 r 米内、最近的 */
  function customerNear(b: Built, r = 8): THREE.Object3D | null {
    const vend = STALL_DEFS[b.id].who;
    const party = g.query<() => string[]>('s7.party', () => [])();
    let best: THREE.Object3D | null = null;
    let bd = r;
    for (const p of cast?.bound() ?? []) {
      if (p.id === vend || party.includes(p.id) || !p.obj.visible) continue;
      const q = p.obj.getWorldPosition(tmp);
      const d = Math.hypot(q.x - b.talk.x, q.z - b.talk.z);
      if (d < bd) {
        bd = d;
        best = p.obj;
      }
    }
    return best;
  }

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
  });

  // ── 温德尔要的柠檬：餐车院子的补货堆拿一箱 ──
  play.add({
    id: 's9:lemons',
    at: () => lemonAt,
    radius: 1.8,
    priority: 3,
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
      void openDrawer(b.id);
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
  // 达斯蒂的人物卡上一行（只在老界面 ?gamehud=old；新界面"买一份"在他的圆环里、窗口的动作键上）
  if (host.params.get('gamehud') === 'old')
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
    collect: (id: StallId) => openDrawer(id),
    pitch: (id: StallId) => pitch(id),
    /** 总监谈话站的点、钱柜站的点、钱柜顶（世界坐标；区域没建 = null） */
    spot: (id: StallId) => {
      const b = built.get(id);
      return b
        ? { talk: [b.talk.x, b.talk.z], box: [b.boxTop.x, b.boxTop.z], boxStand: b.boxStand, lemons: FOOD_SPOTS.supply }
        : null;
    },
    built: () => [...built.keys()],
    /** 摊前说话的客人（调试） */
    customer: (id: StallId) => {
      const b = built.get(id);
      const c = b ? customerNear(b) : null;
      return c ? (cast?.idOf(c) ?? c.name) : null;
    },
  };
}
