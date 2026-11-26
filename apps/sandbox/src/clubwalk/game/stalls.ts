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
  BOX_DAYS,
  collect,
  favorOf,
  gift,
  isOpen,
  mults,
  type Need,
  type Offer,
  offer,
  personName,
  provideS9,
  STALL_DEFS,
  STALLS,
  type StallId,
  step,
  view,
  visit,
} from '../../clubsite/game/s9-stalls';
import type { KitCard, KitRow } from '../../clubsite/hud';
import { registerActionIcon } from '../../clubsite/hud/acticons';
import { iconSpriteOf } from '../../clubsite/hud/icons';
import { blit, spriteCanvas } from '../../clubsite/hud/sprite';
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
  pickLemons: '拿柠檬',
  giveLemons: '给柠檬',
  lemons: '柠檬',
  invest: '入股',
  upgrade: '升级',
  later: '再想想',
  daily: '每天分成',
  box: (d: number) => `钱柜 ${d} 天满`,
  poor: '钱不够',
  favorNeed: '好感',
  treat: '请他吃一份',
  chat: '和他聊几句',
  lemonNeed: '补货堆搬一箱柠檬',
  visitMul: '今天来过',
  favorMul: '好感',
  cutMul: '你拿',
  closed: '休息',
  grumble: (who: string) => `${who}：要多分点`,
  why: { big: '生意做大了', full: '钱柜老是满着', favor: '心里不痛快' } as Record<'big' | 'full' | 'favor', string>,
  give: '让一成',
  keep: '不让',
  cut: '你拿',
  visitBonus: '+25%',
  full: '满',
  neglect: '钱柜满了好几天了',
  hello: {
    burger: '想入伙？先混熟了再说',
    drinks: '帮我搬箱柠檬来，咱们再谈',
  } as Record<StallId, string>,
  thing: ['', '钱柜', '新招牌', '长篷', '串灯', '桌椅 · 冰柜', '第二个窗口'],
};
/** 每一档的图标（卡上、泡里、落下来的大图标） */
const TIER_ICON = ['s9-stall', 's9-bag', 's9-sign', 's9-stall', 's9-lights', 's9-table', 's9-window'];
const NEED_ICON: Record<Need['kind'], string> = { favor: 's9-heart', gift: 's9-lemon' };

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
.s9-mul{position:absolute;pointer-events:none;display:flex;gap:6px;align-items:center;font:700 13px/1 system-ui,sans-serif;color:#fff0c4;
  text-shadow:1px 0 #2c2848,-1px 0 #2c2848,0 1px #2c2848,0 -1px #2c2848;transform:translate(-100%,0)}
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
    kit.float(vendorAnchor(id), d > 0 ? `+${d}` : `${d}`, d > 0 ? 'favor' : 'loss', 's9-heart');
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
      box = W(1, cashbox(ctx), -42.2, -19.8, 0.15);
      boxStand = [-41.0, -19.6];
      // 2 招牌（小院西南角）+ 车身菜单板
      W(2, sign(ctx, accent), -43.0, -17.2, 0.25);
      onCar(2, menuBoard(ctx, accent), -2.25, 1.0, 1.28);
      // 3 长篷：从翻板外沿再往外 1.4 米，罩住排队的地方
      onCar(3, awning(ctx, accent, -1.3, 1.95, 1.95, 2.85, 3.4, 2.45), 0, 0, 0);
      // 4 串灯：篷的两个外角 → 小院里的杆 → 招牌顶
      const [ax, az] = L(-1.2, 3.35);
      const [bx, bz] = L(1.85, 3.35);
      pole(4, -41.0, -16.5, 2.8);
      string(4, [ax, 2.45, az], [-41.0, 2.8, -16.5]);
      string(4, [bx, 2.45, bz], [-41.0, 2.8, -16.5]);
      string(4, [-41.0, 2.8, -16.5], [-43.0, 3.0, -17.2], 0.25);
      // 5 两张桌子 + 冰柜
      W(5, table(ctx, accent), -42.1, -18.0);
      W(5, table(ctx, accent), -39.9, -17.7, 0.3);
      W(5, cooler(ctx, accent), -40.2, -20.3, 0.2);
      // 6 第二个窗口（小院东边的售卖亭）
      W(6, counter(ctx, accent), -38.9, -19.2, -0.35);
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
      W(5, table(ctx, accent), 51.2, -31.0);
      W(5, table(ctx, accent), 53.2, -32.4, 0.4);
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
        const r = gift(g, 'drinks');
        if (!r.ok) return;
        nudge('drinks', r.favor, r.memo);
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
    const o = offer(g, id);
    if (o.kind === 'invest' || o.kind === 'need') return TXT.talkInvest;
    if (o.kind === 'upgrade') return TXT.talkUpgrade;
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

  /** 卡上"实际"那几行：今天来过、好感、让过的成数（不是 ×1 的才写） */
  function mulRows(id: StallId): KitRow[] {
    const m = mults(g, id);
    const rows: KitRow[] = [];
    if (m.visit !== 1) rows.push({ icon: 'cal', text: TXT.visitMul, value: `×${m.visit}` });
    if (m.favor !== 1) rows.push({ icon: 's9-heart', text: TXT.favorMul, value: `×${m.favor}` });
    if (m.cut !== 1) rows.push({ icon: 's9-bag', text: TXT.cutMul, value: `${Math.round(m.cut * 100)}%` });
    return rows;
  }

  async function talkTo(id: StallId): Promise<void> {
    if (carding) return;
    const o: Offer = offer(g, id);
    const d = STALL_DEFS[id];
    const who = personName(id);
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
        const rows: KitRow[] =
          o.need.kind === 'favor'
            ? [
                { icon: 's9-heart', text: TXT.favorNeed, value: `${o.have.toFixed(1)}/${o.want}` },
                { icon: 's9-treat', text: TXT.treat },
                { icon: 'talk', text: TXT.chat },
              ]
            : [{ icon: 's9-lemon', text: TXT.lemonNeed }];
        if (o.need.kind === 'gift') lemonTold = true;
        await card({ icon: NEED_ICON[o.need.kind], title: `${who} · ${d.name}`, rows, sec: 3.2 });
        return;
      }
      case 'grumble': {
        const pct = (x: number) => `${Math.round(x * 100)}%`;
        const r = await card({
          icon: 's9-grr',
          title: TXT.grumble(who),
          rows: [
            { icon: o.why === 'big' ? 's9-stall' : o.why === 'full' ? 's9-bag' : 's9-heart', text: TXT.why[o.why] },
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
        if (r === 'keep') kit.float(va, '', 'loss', 's9-grr');
        return;
      }
      case 'invest':
      case 'upgrade': {
        const up = o.kind === 'upgrade';
        const t = up ? o.tier : 1;
        const rows: KitRow[] = [
          { icon: 's9-bag', text: up ? TXT.upgrade : TXT.invest, value: -o.cost },
          { icon: TIER_ICON[t], text: TXT.daily, value: up ? `${o.estFrom}→${o.est}` : `+${o.est}` },
          ...mulRows(id),
        ];
        if (!up) rows.push({ icon: 's9-bag', text: TXT.box(BOX_DAYS) });
        rows.push({ icon: 's9-heart', text: who, value: up ? '+0.5' : '+1' });
        if (!o.afford) rows.push({ icon: 's9-bag', text: TXT.poor });
        const r = await card({
          icon: TIER_ICON[t],
          title: `${TXT.thing[t]} · ${d.name}`,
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
        // 乘子：今天来过 ×1.25、好感 ×1.15……（分成为什么是这个数）
        const rows = mulRows(id);
        if (rows.length) {
          const mul = document.createElement('div');
          mul.className = 's9-mul';
          for (const r of rows) {
            mul.appendChild(iconEl(r.icon, 1));
            const sp = document.createElement('span');
            sp.textContent = String(r.value);
            mul.appendChild(sp);
          }
          mul.style.left = `${tgt.r}px`;
          mul.style.top = `${tgt.b + 44}px`;
          overlay.appendChild(mul);
          mul.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], {
            duration: 1800,
            fill: 'both',
          }).onfinish = () => mul.remove();
        }
      },
      Math.min(n, 10) * 60 + 450,
    );
  }

  async function doCollect(id: StallId) {
    const bags = Math.max(3, view(g, id).bags);
    const res = collect(g, id);
    if (!res.ok) return;
    const b = built.get(id);
    if (b) sync(b);
    flyBags(id, bags, res.coins);
    if (res.neglect) {
      kit.float(vendorAnchor(id), '', 'loss', 's9-grr');
      say(id, TXT.neglect);
    }
    nudge(id, res.favor, res.memo);
    // 摊主来要成数：收钱的时候顺便提
    if (offer(g, id).kind === 'grumble') {
      await new Promise((r) => setTimeout(r, 1400));
      void talkTo(id);
    }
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
    if (o.kind === 'grumble') return 's9-grr';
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
    for (const b of built.values()) {
      sync(b);
      const vw = view(g, b.id);
      // 营地鸭子："你当天去过才带客"：走到摊前（4 米内）记一次
      if (dirDist(b.talk.x, b.talk.z) < 4 && vw.open && visit(g, b.id) && vw.tier >= 1)
        kit.float(vendorAnchor(b.id), TXT.visitBonus, 'coin', 's9-bag');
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
    const busy = !!document.querySelector('.kit-veil');
    for (const id of STALLS) {
      const b = built.get(id);
      const u = uiOf(id);
      if (!b?.visibleRoot.visible || busy) {
        u.bub.hidden = true;
        u.ring.hidden = true;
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
        u.bub.hidden = !p;
        if (p) {
          u.bub.style.left = `${p.x}px`;
          u.bub.style.top = `${p.y - 4}px`;
        }
      }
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
    canPickUp: (s) => !s.held && view(g, 'drinks').tier === 0 && !view(g, 'drinks').gifted,
    onPickUp: (p) => {
      const crate = lemonCrate(host.assetCtx(0) as unknown as PropCtx);
      host.scene.add(crate);
      const it = p.addItem({ id: 's9-lemons', name: TXT.lemons, obj: crate, carryPose: 'push', radius: 1.2 });
      p.give(it);
    },
  });

  g.on('s9/full', (ev) => {
    const id = ev.data?.stall as StallId;
    if (built.has(id)) kit.float(boxAnchor(id), TXT.full, 'coin', 's9-bag');
  });

  // 点屏幕：离钱柜 / 谈话点 40 像素以内 = 走过去收钱 / 谈（排在演员表的"点人"前面，排队的人挡不住）
  const origTap = play.tapScreen.bind(play);
  play.tapScreen = (x, y, w, h) => {
    if (!play.isBusy()) {
      for (const b of built.values()) {
        if (!b.visibleRoot.visible) continue;
        const vw = view(g, b.id);
        const pb = play.project(b.boxTop, w, h);
        if (vw.tier >= 1 && vw.box >= 1 && Math.hypot(pb.x - x, pb.y - y) < 40) {
          pending = { id: b.id, kind: 'collect', x: b.boxStand[0], z: b.boxStand[1] };
          play.walkTo(b.boxStand[0], b.boxStand[1]);
          return;
        }
      }
    }
    origTap(x, y, w, h);
  };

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
