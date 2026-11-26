// S8 听证会集结（山谷：俱乐部 + 镇子）的演出。子代理 RALLY 负责；说明 docs/lab/2026-11-26-stier/rally.md。
// 状态和结果全在 clubsite/game/s8-rally.ts（纯）；这里只登记互动点、画界面、改演员表的好感、开关球场灯、摆牌子和大厅里的人。
//
// 玩家看到的：
//   - 第一天 20:00 球场灯一关，一个会员来找总监（拇指区一张卡：去申请 / 算了）。
//   - 左上日钟下面一列进度（点它 = 上方一行提示下一步）：听证还有几天、签名、牌子、作证、公告。
//   - 头上有黄色 ! 的人：走过去点他 → 握手（按住大按钮、松在金色里）。头上有心的人：好感够，肯来作证（欠个人情）。
//   - 大门口一摞牌子（一次拿 5 块），牌位上点"立牌子"；报社的广告桌"登公告"（小广告 / 整版）。
//   - 听证会那晚市政厅大厅换成会场：左边坐着你交过的人，右边是反对的街坊；上讲台 → 作证的人一个个站起来说话 → 结果卡。
//   - 结果在俱乐部里看得见：球场灯晚上真的亮到几点（20:00 / 21:00 / 22:00）。
import * as THREE from 'three';
import { CAST } from '../../clubsite/cast';
import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import type { CastLook } from '../../clubsite/cast/types';
import {
  accept,
  BASE_UNTIL,
  CARRY,
  canSign,
  decline,
  gripZone,
  HEARING_AT,
  type HearingResult,
  hearingOpen,
  hhmm,
  hold,
  NOTICE,
  PLEDGE_COST,
  placeSign,
  pledge,
  postNotice,
  type S8State,
  SIGN_GOAL,
  SLOT_IDS,
  type SlotId,
  setAsker,
  setTown,
  sign,
  slotsLeft,
  takeSigns,
  turnout,
  WIT_FAVOR,
  WIT_GOAL,
  wire,
} from '../../clubsite/game/s8-rally';
import type { Who } from '../../clubsite/hud';
import type { GameHost } from './host';
import { type HallSeats, rallyStage } from './rally-stage';
import { ICON, mountRallyUi, type PanelRow } from './rally-ui';

/** 中文先写死在这里（demo），以后进 i18n */
const TXT = {
  offerTitle: '灯能开晚点吗？',
  offerLine: '八点就关灯，球才打一半…',
  offerRows: ['20:00 → 22:00？', '后天 19:00 听证'],
  yes: '去申请',
  no: '算了',
  declined: '想打夜场，总监没接',
  started: (d: number) => `第 ${d} 天 19:00 听证`,
  startHint: '四件事，先做哪件都行',
  signLabel: '聊·签名',
  pledgeLabel: '聊·作证',
  takeLabel: '拿牌子',
  placeLabel: '立牌子',
  noticeLabel: '登公告',
  podiumLabel: '上台',
  askSign: '帮俱乐部签个名？',
  signed: '在夜场灯请愿书上签了名',
  okLines: ['签！早该开到十点', '晚上才凉快', '算我一个', '好，我签'],
  soft: '……软绵绵的，再说吧',
  hard: '哎哟！手都捏疼了',
  hurt: '握手被捏疼了',
  pledgeTitle: (n: string) => `请${n}来作证？`,
  pledgeRows: ['后天 19:00 到场', '欠个人情'],
  ask: '请他来',
  pledgeYes: '那晚我一定到',
  pledgeNo: '我们还没那么熟',
  pledgeMem: '答应来听证会作证（欠个人情）',
  noticeTitle: '登听证公告',
  noticeRows: ['小广告', '整版'],
  noMoney: '账上的钱不够',
  noticeDone: (t: number) => (t === 2 ? '整版登好了' : '小广告登好了'),
  noSigns: '牌子都立完了',
  takeHint: (n: number) => `拿了 ${n} 块`,
  hearingNow: '今晚 19:00 听证',
  chairOpen: '开会。俱乐部请讲。',
  dirPitch: '夜场灯，想开到十点。',
  witnessLines: ['白天四十度，只能晚上打', '我每周二晚上都在这儿', '灯亮着，孩子们也安全', '下了班才有空打球'],
  neighborsLine: (n: number) => `${n} 户街坊反对：太亮、太吵`,
  verdict: { '22': '灯开到 22:00', '21': '灯开到 21:00', none: '驳回 · 半年后再来' } as const,
  absent: '没去听证会',
  rows: { sign: '签名', signs: '牌子', witness: '作证', notice: '公告', oppose: '反对' },
  stamp: (v: string) => `球场灯开到 ${v}:00`,
  hints: {
    take: '大门口拿牌子（一次 5 块）',
    place: '把牌子立到牌位上',
    sign: '找头上有 ! 的人签名',
    witness: '好感 ≥7 的人肯作证',
    notice: '去报社登公告',
    hearing: '那晚去市政厅上讲台',
    offer: '会员在等你回话',
  },
};

/** 牌位在哪（锚点 + 偏移，米）：模拟只认名字，位置在这里定 */
const SLOT_AT: Record<SlotId, { anchor: string; dx: number; dz: number }> = {
  'club.gate': { anchor: 'gate', dx: 7, dz: -8 },
  'club.plaza': { anchor: 'plaza', dx: 7, dz: 0.5 },
  'club.food': { anchor: 'food', dx: 4, dz: 17 },
  'club.pickle': { anchor: 'pickle.gate', dx: 5, dz: 2 },
  'club.courts': { anchor: 'courts.junior.w', dx: 4, dz: -11.5 },
  'town.cityhall': { anchor: 'town.cityhall', dx: 4, dz: 3 },
  'town.paper': { anchor: 'town.paper', dx: 3, dz: 2.5 },
  'town.diner': { anchor: 'town.diner', dx: 3, dz: 2.5 },
  'town.sports': { anchor: 'town.sports', dx: 3, dz: 2.5 },
  'town.bank': { anchor: 'town.bank', dx: 3, dz: 2.5 },
};
/** 拿牌子的地方：大门里面的到达小院 */
const DEPOT = { anchor: 'gate', dx: -1.5, dz: -6 };
/** 能找来签名 / 作证的人离总监多远才算（米） */
const NEAR = 22;
/** 那晚能站起来说话的（不烘的）最多几个 */
const LIVE_MAX = 6;

const isKid = (kind: string) => kind === 'kid' || kind === 'ball-kid';

function whoOfLook(name: string, l: CastLook): Who {
  return { name, hair: HAIR[l.hair][0], skin: SKIN[l.skin][0], shirt: CLOTH[l.shirt][0] };
}

export function presentRally(host: GameHost): void {
  const g = host.game;
  wire(g);
  setTown(g, host.hasTown);
  if (!host.hasTown) return;
  const { play, kit, hud, cast } = host;
  const stage = rallyStage();
  const s = () => g.st<S8State>('s8');
  const day = () => g.s.clock.day;
  const minute = () => g.s.clock.minute;
  const rng = g.rng('s8.show');
  const pickOf = <T>(a: readonly T[]) => a[Math.floor(rng() * a.length) % a.length];
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  let hintI = 0;
  const ui = mountRallyUi({
    play,
    canvas,
    onPanelTap: () => {
      const st = s();
      if (st.phase === 'offer') {
        void showOffer();
        return;
      }
      const todo: [string, string][] = [];
      if (st.phase === 'rally') {
        if (day() === st.hearingDay) todo.push([TXT.hints.hearing, ICON.hall]);
        if (st.held > 0) todo.push([TXT.hints.place, ICON.sign]);
        else if (slotsLeft(st) > 0) todo.push([TXT.hints.take, ICON.sign]);
        if (st.signed.length < SIGN_GOAL) todo.push([TXT.hints.sign, ICON.excl]);
        if (st.pledged.length < WIT_GOAL) todo.push([TXT.hints.witness, ICON.heart]);
        if (st.notice === 0) todo.push([TXT.hints.notice, ICON.paper]);
        todo.push([TXT.hints.hearing, ICON.hall]);
      }
      if (!todo.length) return;
      const [t, ic] = todo[hintI++ % todo.length];
      hud.pop(t, ic as never, 2.4);
    },
  });

  // 世界点：能站的地方（锚点 + 偏移；挡着就往外找一圈）
  const nav = () => play.nav;
  const spot = (anchor: string, dx: number, dz: number): THREE.Vector3 | null => {
    const a = host.anchor(anchor);
    if (!a) return null;
    const x0 = a[0] + dx;
    const z0 = a[1] + dz;
    for (let r = 0; r <= 4; r += 0.5)
      for (let k = 0; k < (r ? 12 : 1); k++) {
        const x = x0 + Math.cos((k / 12) * Math.PI * 2) * r;
        const z = z0 + Math.sin((k / 12) * Math.PI * 2) * r;
        const y = nav().height(x, z);
        if (y !== null && !nav().hitsBlocked(x, z, 0.55)) return new THREE.Vector3(x, y, z);
      }
    return new THREE.Vector3(x0, nav().height(x0, z0) ?? 0, z0);
  };

  // ── 球场灯（clubclay、clubcourts 的灯杆）：许可几点就几点关 ──
  type NightLike = { setOn?: (on: boolean) => void; pool?: () => [number, number, number, number] };
  const lights: { obj: THREE.Object3D; orig: NightLike; want: boolean; shown: boolean | null }[] = [];
  const wrapped = new WeakSet<THREE.Object3D>();
  const lightsUntil = () => g.query<() => number | null>('s8.lightsUntil', () => BASE_UNTIL)() ?? BASE_UNTIL;
  /** 现在许可开灯吗（中午以前的早灯不管） */
  const allowed = () => minute() < 12 * 60 || minute() < lightsUntil();
  const applyLight = (L: (typeof lights)[number]) => {
    const on = L.want && allowed();
    if (on !== L.shown) {
      L.shown = on;
      L.orig.setOn?.(on);
    }
  };
  host.onRegion((_id, v) => {
    let n = 0;
    v.root.traverse((o) => {
      const night = o.userData.night as NightLike | undefined;
      // 只管球场的灯杆（court-light：有 aim）；路灯、房子的灯照旧
      if (!night || !o.userData.aim || wrapped.has(o)) return;
      wrapped.add(o);
      const L = { obj: o, orig: night, want: false, shown: null as boolean | null };
      o.userData.night = {
        setOn: (on: boolean) => {
          L.want = on;
          applyLight(L);
        },
        pool: (): [number, number, number, number] =>
          allowed() && L.want ? (night.pool?.() ?? [0, 0, 0, 0]) : [0, 0, 0, 0],
      };
      lights.push(L);
      n++;
    });
    if (n) host.day.rescanLamps();
  });

  // ── 有人来找：卡在拇指区 ──
  let offerOpen = false;
  async function showOffer() {
    if (offerOpen || s().phase !== 'offer') return;
    offerOpen = true;
    // 总监身边有会员就是他来找
    const p0 = host.director.position;
    const near = cast
      ?.bound()
      .filter((b) => !isKid(b.kind) && cast.person(b.id)?.role === 'member')
      .map((b) => ({ b, d: b.obj.getWorldPosition(new THREE.Vector3()).distanceTo(p0) }))
      .filter((x) => x.d < 16)
      .sort((a, b) => a.d - b.d)[0];
    if (near) setAsker(g, near.b.id);
    const id = s().asker;
    const person = id ? (cast?.person(id) ?? CAST.get(id)) : undefined;
    const obj = id ? (cast?.objOf(id) ?? null) : null;
    const who = person ? whoOfLook(person.nameZh, person.look) : null;
    hud.pop(TXT.offerLine, 'talk', 3.5, who);
    if (obj) kit.float(obj, '?', 'plain', ICON.bulb);
    const r = await kit.card({
      icon: ICON.bulb,
      title: `${person?.nameZh ?? '会员'}：${TXT.offerTitle}`,
      rows: [
        { icon: ICON.bulb, text: TXT.offerRows[0] },
        { icon: ICON.hall, text: TXT.offerRows[1] },
      ],
      buttons: [
        { id: 'no', label: TXT.no, icon: ICON.heart0 },
        { id: 'yes', label: TXT.yes, primary: true, icon: ICON.hall },
      ],
    });
    offerOpen = false;
    if (r === 'yes' && accept(g)) {
      kit.stamp(ICON.hall, TXT.started(s().hearingDay));
      setTimeout(() => hud.pop(TXT.startHint, 'map', 3), 1900);
    } else if (r === 'no' && decline(g)) {
      if (id && cast) cast.nudge(id, -0.5, TXT.declined);
      if (obj) kit.float(obj, '-0.5', 'loss', ICON.heart);
    }
    sync();
  }
  g.on('s8/offer', () => void showOffer());

  // ── 牌子：大门口一摞、牌位上立的 ──
  const signObjs = new Map<SlotId, THREE.Object3D>();
  const slotPos = new Map<SlotId, THREE.Vector3>();
  const slotAt = (id: SlotId) => {
    let p = slotPos.get(id);
    if (!p) {
      const a = SLOT_AT[id];
      p = spot(a.anchor, a.dx, a.dz) ?? new THREE.Vector3();
      slotPos.set(id, p);
    }
    return p;
  };
  let depot: THREE.Object3D | null = null;
  let depotAt: THREE.Vector3 | null = null;
  const syncSigns = () => {
    const st = s();
    const showSigns = st.phase === 'rally' || (!!st.result && st.result.day === day());
    for (const id of SLOT_IDS) {
      const want = showSigns && st.placed.includes(id);
      let o = signObjs.get(id);
      if (want && !o && stage) {
        o = stage.makeSign();
        const p = slotAt(id);
        o.position.copy(p);
        stage.add(o);
        signObjs.set(id, o);
      }
      if (o) o.visible = want;
    }
    if (!depotAt) depotAt = spot(DEPOT.anchor, DEPOT.dx, DEPOT.dz);
    if (st.phase === 'rally' && !depot && stage && depotAt) {
      depot = stage.makeStack();
      depot.position.copy(depotAt);
      stage.add(depot);
    }
    if (depot) {
      depot.visible = st.phase === 'rally';
      (depot.userData.setCount as ((n: number) => void) | undefined)?.(Math.min(CARRY, slotsLeft(st) - st.held));
    }
  };
  const depotMark = new THREE.Vector3();
  play.add({
    id: 's8:depot',
    at: () => depotMark.copy(depotAt ?? depotMark).setY((depotAt?.y ?? 0) + 0.4),
    radius: 1.8,
    priority: 3,
    noMark: true,
    pickLabel: TXT.takeLabel,
    canPickUp: () => s().phase === 'rally' && !!depotAt && Math.min(CARRY, slotsLeft(s())) - s().held > 0,
    onPickUp: () => {
      const n = takeSigns(g);
      if (n > 0) kit.float(host.director, `+${n}`, 'gain', ICON.sign);
      else hud.pop(TXT.noSigns, null, 1.6);
      sync();
    },
  });
  const slotRemovers = new Map<SlotId, () => void>();
  const syncSlotInteractions = () => {
    const st = s();
    for (const id of SLOT_IDS) {
      const want = st.phase === 'rally' && st.held > 0 && !st.placed.includes(id);
      const has = slotRemovers.has(id);
      if (want && !has) {
        const p = slotAt(id);
        slotRemovers.set(
          id,
          play.add({
            id: `s8:slot:${id}`,
            at: () => p,
            radius: 1.8,
            priority: 3,
            pickLabel: TXT.placeLabel,
            canPickUp: () => s().held > 0 && !s().placed.includes(id),
            onPickUp: () => {
              if (!placeSign(g, id)) return;
              kit.float(p, `${s().placed.length}/${SLOT_IDS.length}`, 'gain', ICON.sign);
              sync();
            },
          }),
        );
      } else if (!want && has) {
        slotRemovers.get(id)?.();
        slotRemovers.delete(id);
      }
    }
  };

  // ── 找人：签名（握手）/ 作证 ──
  type Ask = {
    mode: 'sign' | 'pledge';
    at: THREE.Vector3;
    obj: THREE.Object3D | null;
    name: string;
    remove: () => void;
  };
  const asks = new Map<string, Ask>();
  let busy = false;
  async function doSign(id: string, a: Ask) {
    if (busy || ui.gripping) return;
    busy = true;
    const favor = a.obj && cast ? cast.favor(id) : null;
    const who = a.obj && cast ? cast.whoOf(a.obj) : null;
    hud.pop(TXT.askSign, 'talk', 1.6);
    const v = await ui.grip({ who, name: a.name, zone: gripZone(favor) });
    busy = false;
    if (v === null) return;
    const r = sign(g, id, v, favor, a.name);
    const anchor = a.obj ?? a.at;
    if (r === 'ok') {
      kit.float(anchor, `${s().signed.length}/${SIGN_GOAL}`, 'gain', ICON.hand);
      if (a.obj && cast) cast.nudge(id, 0.2, TXT.signed);
      hud.pop(pickOf(TXT.okLines), null, 2.2, who);
    } else if (r === 'soft') {
      kit.float(anchor, '✗', 'loss', ICON.no);
      hud.pop(TXT.soft, null, 2.2, who);
    } else if (r === 'hard') {
      kit.float(anchor, '✗', 'loss', ICON.no);
      if (a.obj && cast) cast.nudge(id, -0.3, TXT.hurt);
      hud.pop(TXT.hard, null, 2.2, who);
    }
    refreshPeople();
    sync();
  }
  async function doPledge(id: string, a: Ask) {
    if (busy || !cast) return;
    busy = true;
    const p = cast.person(id);
    const who = a.obj ? cast.whoOf(a.obj) : null;
    const r = await kit.card({
      icon: ICON.heart,
      title: TXT.pledgeTitle(p?.nameZh ?? a.name),
      rows: [
        { icon: ICON.hall, text: TXT.pledgeRows[0] },
        { icon: ICON.heart, text: TXT.pledgeRows[1], value: -PLEDGE_COST },
      ],
      buttons: [
        { id: 'no', label: TXT.no },
        { id: 'ask', label: TXT.ask, primary: true, icon: ICON.heart },
      ],
    });
    busy = false;
    if (r !== 'ask') return;
    const res = pledge(g, id, cast.favor(id));
    const anchor = a.obj ?? a.at;
    if (res === 'yes') {
      cast.nudge(id, -PLEDGE_COST, TXT.pledgeMem);
      kit.float(anchor, `${s().pledged.length}/${WIT_GOAL}`, 'favor', ICON.heart);
      hud.pop(TXT.pledgeYes, null, 2.2, who);
    } else if (res === 'no') {
      kit.float(anchor, `♥${WIT_FAVOR}`, 'loss', ICON.heart0);
      hud.pop(TXT.pledgeNo, null, 2.2, who);
    }
    refreshPeople();
    sync();
  }
  const askAt = (a: Ask) => {
    if (a.obj) {
      a.obj.getWorldPosition(a.at);
    }
    return a.at;
  };
  const tmpV = new THREE.Vector3();
  function refreshPeople() {
    const st = s();
    const want = new Map<
      string,
      { mode: Ask['mode']; obj: THREE.Object3D | null; at: [number, number] | null; name: string }
    >();
    if (st.phase === 'rally') {
      const p0 = host.director.position;
      for (const b of cast?.bound() ?? []) {
        if (isKid(b.kind)) continue;
        if (b.obj.getWorldPosition(tmpV).distanceTo(p0) > NEAR) continue;
        const person = cast?.person(b.id);
        const name = person?.nameZh ?? b.id;
        if (canSign(g, b.id)) want.set(b.id, { mode: 'sign', obj: b.obj, at: null, name });
        else if (!st.pledged.includes(b.id) && (cast?.favor(b.id) ?? 0) >= WIT_FAVOR)
          want.set(b.id, { mode: 'pledge', obj: b.obj, at: null, name });
      }
      for (const t of stage?.townFolk ?? []) {
        if (Math.hypot(t.at[0] - p0.x, t.at[1] - p0.z) > NEAR) continue;
        if (canSign(g, t.id)) want.set(t.id, { mode: 'sign', obj: null, at: t.at, name: t.name });
      }
    }
    for (const [id, a] of asks) {
      const w = want.get(id);
      if (!w || w.mode !== a.mode || w.obj !== a.obj) {
        a.remove();
        asks.delete(id);
      }
    }
    for (const [id, w] of want) {
      if (asks.has(id)) continue;
      const at = w.obj ? w.obj.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(w.at?.[0], 0, w.at?.[1]);
      if (!w.obj) at.y = nav().height(at.x, at.z) ?? 0;
      const a: Ask = { mode: w.mode, at, obj: w.obj, name: w.name, remove: () => {} };
      a.remove = play.add({
        id: `s8:p:${id}`,
        at: () => askAt(a),
        radius: w.obj ? 2 : 2.6,
        priority: w.obj ? 3 : 7,
        noMark: true,
        label: w.mode === 'sign' ? TXT.signLabel : TXT.pledgeLabel,
        autoUse: true,
        canUse: () => !busy && !ui.gripping,
        onUse: () => void (a.mode === 'sign' ? doSign(id, a) : doPledge(id, a)),
      });
      asks.set(id, a);
    }
  }
  const markV = new Map<string, THREE.Vector3>();
  const markAt = (key: string, base: THREE.Vector3, dy: number) => {
    let v = markV.get(key);
    if (!v) markV.set(key, (v = new THREE.Vector3()));
    return v.copy(base).setY(base.y + dy);
  };

  // ── 报社：登公告 ──
  if (stage?.noticeDesk) {
    const [nx, nz] = stage.noticeDesk;
    const at = new THREE.Vector3(nx, 0, nz);
    play.add({
      id: 's8:notice',
      at: () => at,
      radius: 1.6,
      priority: 7,
      label: () => (s().phase === 'rally' && s().notice < 2 ? TXT.noticeLabel : ''),
      canUse: () => s().phase === 'rally' && s().notice < 2 && !busy,
      autoUse: true,
      onUse: async () => {
        busy = true;
        const st = s();
        const price = (t: 1 | 2) => NOTICE[t - 1].price - (st.notice ? NOTICE[st.notice - 1].price : 0);
        const r = await kit.card({
          icon: ICON.paper,
          title: TXT.noticeTitle,
          rows: [
            ...(st.notice < 1 ? [{ icon: ICON.paper, text: TXT.noticeRows[0], stars: 1, value: -price(1) }] : []),
            { icon: ICON.paper, text: TXT.noticeRows[1], stars: 2, value: -price(2) },
          ],
          buttons: [
            { id: 'no', label: TXT.no },
            ...(st.notice < 1 ? [{ id: '1', label: TXT.noticeRows[0] }] : []),
            { id: '2', label: TXT.noticeRows[1], primary: true },
          ],
        });
        busy = false;
        if (r !== '1' && r !== '2') return;
        const t = Number(r) as 1 | 2;
        const cost = price(t);
        if (!postNotice(g, t)) {
          hud.pop(TXT.noMoney, 'coin', 2);
          return;
        }
        kit.float(host.director, `-${cost}`, 'coin', ICON.paper);
        hud.pop(TXT.noticeDone(t), ICON.paper as never, 2);
        sync();
      },
    });
  }

  // ── 听证会：大厅换成会场，坐上你认识的人；上讲台 ──
  const hall = stage?.hall ?? null;
  let seats: HallSeats | null = null;
  let hallOn = false;
  let liveIds: string[] = [];
  let running = false;
  const syncHall = () => {
    if (!hall) return;
    const st = s();
    const tonight = st.phase === 'rally' && day() === st.hearingDay && minute() >= HEARING_AT - 60;
    const after = !!st.result && st.result.present && st.result.day === day() && minute() < 22 * 60;
    const on = tonight || after || running;
    if (!on) {
      if (hallOn) hall.setHearing(false);
      hallOn = false;
      seats = null;
      return;
    }
    const sup = st.result && !tonight ? st.result : null;
    const t = sup ?? turnout(g);
    const ids = t.supporters.filter((id) => !!(cast?.person(id) ?? CAST.get(id)));
    const looks = ids.map((id) => (cast?.person(id) ?? CAST.get(id))?.look as CastLook);
    const live = Math.min(LIVE_MAX, t.attended.length);
    // 总监在大厅里时不重建（不让人凭空换），等他出去或者第一次
    const p = host.director.position;
    if (hallOn && running) return;
    if (hallOn && hall.inside(p.x, p.z) && seats) return;
    seats = hall.setHearing(true, { friends: looks, neighbors: st.neighbors, live });
    liveIds = ids.slice(0, live);
    hallOn = true;
  };
  if (hall) {
    const podium = new THREE.Vector3(hall.podium[0], 0, hall.podium[1]);
    play.add({
      id: 's8:podium',
      at: () => podium,
      radius: 1.3,
      priority: 8,
      label: () => (hearingOpen(g) ? TXT.podiumLabel : ''),
      canUse: () => hearingOpen(g) && !running,
      autoUse: true,
      onUse: () => void runHearing(),
    });
  }

  const resultRows = (r: HearingResult) => {
    const st = s();
    return [
      { icon: ICON.hand, text: TXT.rows.sign, value: `${st.signed.length}/${SIGN_GOAL}` },
      { icon: ICON.sign, text: TXT.rows.signs, value: `${st.placed.length}/${SLOT_IDS.length}` },
      { icon: ICON.heart, text: TXT.rows.witness, value: `${r.attended.length}/${WIT_GOAL}` },
      { icon: ICON.paper, text: TXT.rows.notice, value: st.notice ? '★'.repeat(st.notice) : '—' },
      { icon: ICON.no, text: TXT.rows.oppose, value: `${r.neighbors}` },
    ];
  };
  const showResult = async (r: HearingResult) => {
    await kit.card({
      icon: r.result === 'none' ? ICON.no : ICON.bulb,
      title: `${r.present ? '' : `${TXT.absent} · `}${TXT.verdict[r.result]}`,
      stars: r.result === '22' ? 3 : r.result === '21' ? 2 : undefined,
      rows: resultRows(r),
      buttons: [{ id: 'ok', label: '好', primary: true }],
    });
    if (r.result !== 'none') kit.stamp(ICON.bulb, TXT.stamp(r.result));
  };
  const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
  async function runHearing() {
    if (running || !hall) return;
    running = true;
    syncHall();
    const seatsNow = seats;
    const live = liveIds.slice();
    // 先定结果（纯模块），再演
    const r = hold(g, true);
    if (!r) {
      running = false;
      return;
    }
    const [ox, oz] = hall.origin;
    const chair = new THREE.Vector3(ox + 8, 1.9, oz + 2.45);
    const dur = 3 + live.length * 1.9 + 3;
    play.busy({ name: 's8:hearing', dur, pose: 'idle' });
    hud.pop(TXT.chairOpen, null, 2);
    kit.float(chair, '…', 'plain');
    await wait(1400);
    hud.pop(TXT.dirPitch, 'talk', 2);
    await wait(1600);
    for (const [i, id] of live.entries()) {
      const o = seatsNow?.live[i];
      const person = cast?.person(id) ?? CAST.get(id);
      if (!o || !person) continue;
      const ud = o.userData;
      ud.setSeat?.(null);
      ud.pose?.('idle', 0.3);
      const yaw0 = o.rotation.y;
      o.rotation.y = 0.5;
      const head = o.position.clone().setY(2.2);
      kit.float(head, '♥', 'favor', ICON.heart);
      const line = TXT.witnessLines[i % TXT.witnessLines.length];
      hud.pop(line, null, 1.8, whoOfLook(person.nameZh, person.look));
      await wait(1900);
      o.rotation.y = yaw0;
      ud.setSeat?.(0.48);
      ud.pose?.('sit', 0.25);
    }
    for (const n of (seatsNow?.neighbors ?? []).slice(0, 3))
      kit.float(new THREE.Vector3(n[0], 1.6, n[1]), '✗', 'loss', ICON.no);
    hud.pop(TXT.neighborsLine(r.neighbors), null, 2.2);
    await wait(2400);
    kit.float(chair, '!', 'plain', ICON.hall);
    await showResult(r);
    running = false;
    sync();
  }
  g.on('s8/hearing', (ev) => {
    const r = ev.data as unknown as HearingResult;
    for (const f of r.favor) cast?.nudge(f.id, f.d, f.line);
    if (!r.present) void showResult(r);
  });

  // ── 左上进度栏 ──
  const panelRows = (): PanelRow[] | null => {
    const st = s();
    if (st.phase === 'offer') return [{ icon: ICON.bulb, text: '?', hot: true }];
    if (st.phase === 'rally') {
      const left = st.hearingDay - day();
      const when = left > 0 ? `D-${left}` : minute() < HEARING_AT ? `今晚 ${hhmm(HEARING_AT)}` : '现在！';
      return [
        { icon: ICON.hall, text: when, hot: left <= 0 },
        { icon: ICON.hand, text: `${st.signed.length}/${SIGN_GOAL}`, done: st.signed.length >= SIGN_GOAL },
        {
          icon: ICON.sign,
          text: `${st.placed.length}/${SLOT_IDS.length}${st.held ? ` ·${st.held}` : ''}`,
          done: st.placed.length >= SLOT_IDS.length,
          hot: st.held > 0,
        },
        { icon: ICON.heart, text: `${st.pledged.length}/${WIT_GOAL}`, done: st.pledged.length >= WIT_GOAL },
        { icon: ICON.paper, text: st.notice ? '★'.repeat(st.notice) : '—', done: st.notice === 2 },
      ];
    }
    if (st.result && st.result.day === day() && st.result.result !== 'none')
      return [{ icon: ICON.bulb, text: hhmm(lightsUntil()) }];
    return null;
  };
  const sync = () => {
    ui.panel(running ? null : panelRows());
    syncSigns();
    syncSlotInteractions();
    syncHall();
  };

  let acc = 0;
  host.onStep((dt) => {
    acc += dt;
    if (acc < 0.4) return;
    acc = 0;
    refreshPeople();
    sync();
  });
  host.onFrame(() => {
    for (const L of lights) applyLight(L);
    const st = s();
    const marks: { key: string; at: THREE.Vector3; icon: string }[] = [];
    for (const [id, a] of asks)
      marks.push({
        key: id,
        at: markAt(id, askAt(a), a.obj ? 2.5 : 2.2),
        icon: a.mode === 'sign' ? ICON.excl : ICON.heart,
      });
    // 人头上的标记只给最近的 8 个（远处的一片 ! 是噪点）
    const p0 = host.director.position;
    marks.sort((a, b) => a.at.distanceToSquared(p0) - b.at.distanceToSquared(p0));
    marks.length = Math.min(marks.length, 8);
    // 手里没牌子、还有牌位没立：大门口那摞上面一个牌子标记
    if (st.phase === 'rally' && st.held === 0 && slotsLeft(st) > 0 && depotAt)
      marks.push({ key: 'depot', at: markAt('depot', depotAt, 1.6), icon: ICON.sign });
    if (st.phase === 'rally' && st.held > 0)
      for (const id of SLOT_IDS)
        if (!st.placed.includes(id))
          marks.push({ key: `slot:${id}`, at: markAt(`slot:${id}`, slotAt(id), 1.3), icon: ICON.sign });
    ui.marks(ui.gripping ? [] : marks);
    ui.frame();
  });

  // 读档：还在等回话的卡再出一次
  sync();
  if (s().phase === 'offer') setTimeout(() => void showOffer(), 1500);

  // 调试 / 场景脚本：window.__rally
  (window as unknown as Record<string, unknown>).__rally = {
    s,
    slotAt: (id: SlotId) => slotAt(id).toArray(),
    depot: () => depotAt?.toArray() ?? null,
    hall: () => (hall ? { origin: hall.origin, podium: hall.podium } : null),
    seats: () => seats,
    folk: () => stage?.townFolk ?? [],
    notice: () => stage?.noticeDesk ?? null,
    asks: () => [...asks].map(([id, a]) => ({ id, mode: a.mode, at: askAt(a).toArray(), name: a.name })),
    lights: () => lights.map((L) => ({ want: L.want, shown: L.shown })),
    until: lightsUntil,
  };
}
