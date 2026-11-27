// S8 听证会集结（山谷：俱乐部 + 镇子）的演出。子代理 RALLY 负责；说明 docs/lab/2026-11-26-stier/rally.md。
// 状态和结果全在 clubsite/game/s8-rally.ts（纯）；这里只登记互动点、画界面、改演员表的好感、开关球场灯、摆牌子、演大厅里的人。
//
// 玩家看到的：
//   - 第一天 20:00 球场灯一关，一个会员来找总监（拇指区一张卡：去申请 / 算了）。接了就先陪他握一次手练练。
//   - 左上日钟下面一列进度 + 一根小拔河条（点它 = 上方一行提示下一步）：听证还有多久、签名、牌子、作证、公告。
//   - 头上有黄色 ! 的人：走过去点他 → 握手（按住大按钮，你的手往他的手那儿走，在金色那段松开；每个人力道不一样）。
//     头上有心的人：好感够，肯来作证（欠个人情）。
//   - 大门口一摞牌子（一次拿 3 块），6 个牌位（人多的地方算两块）；报社总编桌前"登公告"（小广告 / 整版）。
//   - 听证会那晚（第二天）：18:30 起你认识的人一个个从门口走进市政厅大厅、坐到左边（面朝镜头），右边坐着反对的街坊。
//     19:00 主席喊"俱乐部请上台"（你在大厅里就自动开会；不在，进门就开）。作证的人一个个站出来、转向镜头，头上说他和你的交情、他为什么要夜场；
//     街坊嚷一句；三位委员举手表决（1 票驳回、2 票 21 点、3 票 22 点）；赢了全场站起来鼓掌。结果卡是一根拔河条 + "还差什么"。
//   - 结果在俱乐部里看得见：球场灯晚上真的亮到几点（20:00 / 21:00 / 22:00）。
import * as THREE from 'three';
import { CAST } from '../../clubsite/cast';
import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import type { CastPerson } from '../../clubsite/cast/types';
import {
  ABSENT,
  accept,
  BASE_UNTIL,
  CARRY,
  canSign,
  decline,
  forecast,
  gripSpec,
  HEARING_AT,
  HEARING_END,
  type HearingResult,
  hearingOpen,
  hhmm,
  hold,
  isPractice,
  NOTICE,
  PLEDGE_COST,
  parts,
  placeSign,
  pledge,
  postNotice,
  type S8State,
  type Short,
  SIGN_GOAL,
  SLOT_IDS,
  SLOT_WEIGHT,
  type SlotId,
  setAsker,
  setTown,
  shortfall,
  sign,
  slotsLeft,
  takeSigns,
  turnout,
  WEIGHT,
  WIN_21,
  WIN_22,
  WIT_FAVOR,
  WIT_GOAL,
  wire,
} from '../../clubsite/game/s8-rally';
import { registerActionIcon, type Who } from '../../clubsite/hud';
import type { GameHost } from './host';
import { type HallSeats, rallyStage } from './rally-stage';
import { ICON, mountRallyUi, type PanelRow, type TugData } from './rally-ui';

/** 中文先写死在这里（demo），以后进 i18n。一句 ≤ 14 字 */
const TXT = {
  offerTitle: '灯能开晚点吗？',
  offerLine: '八点就关灯，球才打一半',
  when: (d: number) => (d <= 0 ? '今晚' : d === 1 ? '明天' : d === 2 ? '后天' : `${d} 天后`),
  yes: '去申请',
  no: '算了',
  declined: '想打夜场，总监没接',
  started: (w: string) => `${w} 19:00 听证`,
  startHint: '四件事，先做哪件都行',
  practice: '先跟我握一个，练练手',
  practiceMem: '陪总监练了握手',
  waitAtGate: (n: string) => `${n}明早在大门口等你练握手`,
  recommend: (n: string) => `${n}最想打夜场，去找找`,
  findWitness: (n: string) => `${n}肯来作证 →`,
  noWitness: (n: string) => `${n}最想打夜场；好感 ≥7 才肯来`,
  leaveLines: ['看了报纸……算了', '牌子说得在理，算了', '我不掺和了'],
  absentShort: '你没到场（−0.15）',
  practiceAgain: '再来一次！',
  signLabel: '聊·签名',
  pledgeLabel: '聊·作证',
  takeLabel: '拿牌子',
  placeLabel: '立牌子',
  noticeLabel: '登公告',
  podiumLabel: '上台',
  askSign: '帮俱乐部签个名？',
  signed: '在夜场灯请愿书上签了名',
  tips: {
    soft: '老人家，轻轻握',
    firm: '打球的人，握紧点',
    shy: '生人，金色很窄',
    practice: '练手：握砸了不算',
    none: '两只手在金色里碰上',
  },
  okLines: ['签！早该开到十点', '晚上才凉快', '算我一个', '好，我签'],
  soft: '……软绵绵的，再说吧',
  hard: '哎哟！手都捏疼了',
  hurt: '握手被捏疼了',
  pledgeTitle: (n: string) => `请${n}来作证？`,
  pledgeWhen: (w: string) => `${w} 19:00 到场`,
  pledgeCost: '欠个人情',
  ask: '请来',
  pledgeNo: '我们还没那么熟',
  pledgeMem: '答应来听证会作证（欠个人情）',
  noticeTitle: '登听证公告',
  noticeRows: ['小广告', '整版'],
  noMoney: '账上的钱不够',
  noticeDone: (t: number) => (t === 2 ? '整版登好了' : '小广告登好了'),
  noSigns: '牌子都立完了',
  chairCall: '俱乐部，请上台',
  chairOpen: '开会。俱乐部请讲',
  dirPitch: '夜场灯，想开到十点',
  neighborsLine: '太亮了，还吵！',
  chairVote: '表决',
  yesVote: '同意 ✋',
  noVote: '反对',
  chairVerdict: { '22': '批了：开到十点', '21': '批了：开到九点', none: '驳回。半年后再来' } as const,
  verdict: { '22': '灯开到 22:00', '21': '灯开到 21:00', none: '驳回 · 半年后再来' } as const,
  absent: '没去听证会',
  stamp: (v: string) => `球场灯开到 ${v}:00`,
  /** 证人为什么要夜场（按身份） */
  reason: {
    member: '白天四十度，只能晚上打',
    coach: '孩子们放学才来上课',
    parent: '孩子练到天黑，灯得亮着',
    pro: '晚上的课排得满满的',
    vendor: '夜场人多，摊子也热闹',
    staff: '夜场我来守',
    guest: '晚上打球的人越来越多',
    kid: '我想晚上也能打',
  } as Record<string, string>,
  short: {
    witness: (n: number) => `再 ${n} 位证人`,
    sign: (n: number) => `再签 ${n} 个名`,
    signs: (n: number) => `再立 ${n} 块牌子`,
    notice: (n: number) => (n === 1 ? '登个小广告' : '登整版'),
    unit: { witness: '证人', sign: '签名', signs: '牌子', notice: '公告' } as const,
  },
  hints: {
    take: '大门口拿牌子（一次 3 块）',
    place: '把牌子立到牌位上',
    sign: '找头上有 ! 的人签名',
    witness: '好感 ≥7 的人肯作证',
    notice: '去报社登公告',
    hearing: '19:00 去市政厅大厅',
    offer: '会员在等你回话',
  },
};

/** 牌位在哪（锚点 + 偏移，米）：模拟只认名字，位置在这里定 */
const SLOT_AT: Record<SlotId, { anchor: string; dx: number; dz: number }> = {
  'club.gate': { anchor: 'gate', dx: 7, dz: -8 },
  'club.plaza': { anchor: 'plaza', dx: 7, dz: 0.5 },
  'club.courts': { anchor: 'courts.junior.w', dx: 4, dz: -11.5 },
  'town.cityhall': { anchor: 'town.cityhall', dx: -4, dz: 6 },
  'town.diner': { anchor: 'town.diner', dx: 3, dz: 2.5 },
  'town.bank': { anchor: 'town.bank', dx: 3, dz: 2.5 },
};
/** 拿牌子的地方：大门里面的到达小院 */
const DEPOT = { anchor: 'gate', dx: -1.5, dz: -6 };
/** 能找来签名 / 作证的人离总监多远才算（米） */
const NEAR = 22;
/** 大厅里坐几个你的人（座位一共 15 个） */
const SEATS_MAX = 15;
/** 一个人从门口走到座位用几分钟（游戏钟） */
const WALK_MIN = 6;
/** 18:30 开始进场，19:00 前坐齐 */
const ARRIVE_FROM = HEARING_AT - 30;

const isKid = (kind: string) => kind === 'kid' || kind === 'ball-kid';

for (const [label, icon] of [
  [TXT.podiumLabel, ICON.mic],
  [TXT.placeLabel, ICON.sign],
  [TXT.takeLabel, ICON.sign],
  [TXT.noticeLabel, ICON.paper],
  [TXT.signLabel, ICON.hand],
  [TXT.pledgeLabel, ICON.heart],
] as const)
  registerActionIcon(label, icon);

function whoOfPerson(p: CastPerson): Who {
  const l = p.look;
  return { name: p.nameZh, hair: HAIR[l.hair][0], skin: SKIN[l.skin][0], shirt: CLOTH[l.shirt][0] };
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
  const personOf = (id: string) => cast?.person(id) ?? CAST.get(id);
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const wait = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));
  /**
   * 结果卡是自己画的（拔河条），不在 kit 的卡片队列里：收盘卡、别的卡开着时先等它收起（第 1 轮评判：结果卡和收盘卡叠在一起），最多等 30 秒。
   * kit.card 自己排队，不用等
   */
  const waitClear = async () => {
    for (let i = 0; i < 120 && document.querySelector('.kit-dock'); i++) await wait(250);
  };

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

  /** 头顶（世界点）：人 → 头顶上方；点 → 往上 dy */
  const headOf = (o: THREE.Object3D | null, at?: THREE.Vector3, dy = 2.2) => {
    const v = new THREE.Vector3();
    return () => (o ? o.getWorldPosition(v).setY(v.y + dy) : v.copy(at ?? v).setY((at?.y ?? 0) + dy));
  };
  const dirHead = headOf(host.director, undefined, 2.3);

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

  // ── 和总监的交情（证人说话、答应作证时）──
  /** 人物卡"最近"里最近一条好的记忆 → 他自己说的一句（"第 2 天 · 总监和汉娜打了一局" → "昨天总监和我打了一局"） */
  const fromMemory = (id: string): string | null => {
    const p = personOf(id);
    const mems = cast?.memories(id) ?? [];
    for (let i = mems.length - 1; i >= 0; i--) {
      const m = mems[i];
      if (m.favor <= 0 || /作证|欠|试玩/.test(m.text)) continue;
      let t = m.text.replace(/^第 \d+ 天 · /, '').split(/[，（(]/)[0];
      if (p) t = t.split(p.nameZh).join('我');
      const ago = day() - m.day;
      const when = ago <= 0 ? '今天' : ago === 1 ? '昨天' : '上回';
      if (t.startsWith('总监')) return `${when}${t}`.slice(0, 16);
      return `${when}${t}`.slice(0, 16);
    }
    return null;
  };
  const bond = (id: string): string => {
    const memo = s().memo?.[id];
    if (memo) return `上回总监陪我${memo}`;
    if (s().asker === id && s().practiced) return '昨天总监陪我练了握手';
    const fm = fromMemory(id);
    if (fm) return fm;
    if (s().signed[0] === id) return '请愿书第一个是我签的';
    if (s().asker === id) return '是我去找的总监';
    const f = cast?.favor(id) ?? 5;
    if (f >= 9) return '总监是我的老朋友';
    if (f >= 8) return '总监待我们不薄';
    return '我信得过总监';
  };
  const reason = (id: string) => TXT.reason[personOf(id)?.role ?? 'member'] ?? TXT.reason.member;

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

  /** 来找你的人推荐的证人：名单里（不含他自己）好感最高的那个 */
  const recommend = (): string | null => {
    const st = s();
    if (st.phase !== 'rally' || !cast) return null;
    let best: string | null = null;
    let bf = -1;
    for (const id of askers()) {
      if (id === st.asker || st.pledged.includes(id)) continue;
      const f = cast.favor(id);
      if (f > bf) {
        bf = f;
        best = id;
      }
    }
    return best;
  };

  // ── 有人来找：卡在拇指区；接了先陪他练一次握手 ──
  let offerOpen = false;
  async function showOffer() {
    if (offerOpen || s().phase !== 'offer') return;
    offerOpen = true;
    const p0 = host.director.position;
    const near = cast
      ?.bound()
      .filter((b) => !isKid(b.kind) && cast.person(b.id)?.role === 'member')
      .map((b) => ({ b, d: b.obj.getWorldPosition(new THREE.Vector3()).distanceTo(p0) }))
      .filter((x) => x.d < 16)
      .sort((a, b) => a.d - b.d)[0];
    if (near) setAsker(g, near.b.id);
    const id = s().asker;
    const person = id ? personOf(id) : undefined;
    const obj = id ? (cast?.objOf(id) ?? null) : null;
    const who = person ? whoOfPerson(person) : null;
    if (obj) ui.say('asker', headOf(obj), TXT.offerLine, who, 4);
    else hud.pop(TXT.offerLine, ICON.bulb as never, 3.5);
    const r = await kit.card({
      icon: ICON.bulb,
      who: obj ?? undefined,
      title: `${person?.nameZh ?? '会员'}：${TXT.offerTitle}`,
      rows: [
        { icon: ICON.bulb, text: '20:00 → 22:00？' },
        { icon: ICON.hall, text: TXT.started(TXT.when(1)) },
      ],
      buttons: [
        { id: 'no', label: TXT.no, icon: ICON.heart0 },
        { id: 'yes', label: TXT.yes, primary: true, icon: ICON.hall },
      ],
    });
    offerOpen = false;
    if (r === 'yes' && accept(g)) {
      kit.stamp(ICON.hall, TXT.started(TXT.when(s().hearingDay - day())));
      sync();
      refreshPeople();
      // 练手：他就在身边就当场握一个
      const a = id ? asks.get(id) : undefined;
      const rec = recommend();
      const recName = rec ? (personOf(rec)?.nameZh ?? '') : '';
      if (id && a && obj && obj.getWorldPosition(new THREE.Vector3()).distanceTo(host.director.position) < 8) {
        await wait(1900);
        ui.say('asker', headOf(obj), TXT.practice, who, 2.5);
        await wait(900);
        await doSign(id, a);
        if (rec && obj) {
          await wait(1200);
          ui.say('asker', headOf(obj), TXT.recommend(recName), who, 3.2);
        }
      } else {
        // 他不在身边：明天一早在大门口等你练握手（stand-in，见 syncStandIn）
        setTimeout(() => hud.pop(TXT.waitAtGate(person?.nameZh ?? '会员'), ICON.hand as never, 3.2), 1900);
        if (rec) setTimeout(() => hud.pop(TXT.recommend(recName), ICON.heart as never, 3.2), 5400);
      }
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
        o.position.copy(slotAt(id));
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
      (depot.userData.setCount as ((n: number) => void) | undefined)?.(Math.min(5, slotsLeft(st) - st.held));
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
              const w = SLOT_WEIGHT[id];
              kit.float(p, `+${w}`, 'gain', w > 1 ? ICON.sign2 : ICON.sign);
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
  const askHead = (a: Ask) => headOf(a.obj, a.at, a.obj ? 2.3 : 1.9);
  const whoFor = (id: string): Who | null => {
    const p = personOf(id);
    return p ? whoOfPerson(p) : null;
  };
  async function doSign(id: string, a: Ask) {
    if (busy || ui.gripping) return;
    busy = true;
    const isPerson = !!personOf(id);
    const favor = isPerson && cast ? cast.favor(id) : null;
    const who = whoFor(id);
    const name = personOf(id)?.nameZh ?? a.name;
    ui.say('dir', dirHead, TXT.askSign, null, 1.8);
    hud.focus(a.obj ?? a.at);
    let tries = 0;
    for (;;) {
      const practice = isPractice(s(), id);
      const spec = gripSpec(id, favor, practice);
      const tip = practice ? TXT.tips.practice : spec.hint ? TXT.tips[spec.hint] : TXT.tips.none;
      const v = await ui.grip({ who, name, zone: spec.zone, rise: spec.rise, tip });
      if (v === null) break;
      const r = sign(g, id, v, favor, name);
      const anchor = a.obj ?? a.at;
      if (r === 'ok') {
        kit.float(anchor, `${s().signed.length}/${SIGN_GOAL}`, 'gain', ICON.hand);
        if (isPerson && cast) cast.nudge(id, 0.2, practice ? TXT.practiceMem : TXT.signed);
        ui.say(`p:${id}`, askHead(a), pickOf(TXT.okLines), who, 2.4);
        break;
      }
      ui.say(`p:${id}`, askHead(a), r === 'soft' ? TXT.soft : TXT.hard, who, 2.4);
      kit.float(anchor, '✗', 'loss', ICON.no);
      if (practice && tries++ < 3) {
        await wait(1200);
        ui.say(`p:${id}`, askHead(a), TXT.practiceAgain, who, 1.6);
        await wait(600);
        continue;
      }
      if (r === 'hard' && isPerson && cast) cast.nudge(id, -0.3, TXT.hurt);
      break;
    }
    hud.focus(null);
    busy = false;
    refreshPeople();
    sync();
  }
  async function doPledge(id: string, a: Ask) {
    if (busy || !cast) return;
    busy = true;
    const p = cast.person(id);
    const who = whoFor(id);
    const name = p?.nameZh ?? a.name;
    ui.say(`p:${id}`, askHead(a), bond(id), who, 3);
    hud.focus(a.obj ?? a.at);
    const r = await kit.card({
      icon: ICON.heart,
      who: a.obj ?? id,
      title: TXT.pledgeTitle(name),
      rows: [
        { icon: ICON.hall, text: TXT.pledgeWhen(TXT.when(s().hearingDay - day())) },
        { icon: ICON.heart, text: TXT.pledgeCost, value: -PLEDGE_COST },
      ],
      buttons: [
        { id: 'no', label: TXT.no },
        { id: 'ask', label: TXT.ask, primary: true, icon: ICON.heart },
      ],
    });
    busy = false;
    hud.focus(null);
    if (r !== 'ask') return;
    const res = pledge(g, id, cast.favor(id));
    const anchor = a.obj ?? a.at;
    if (res === 'yes') {
      cast.nudge(id, -PLEDGE_COST, TXT.pledgeMem);
      kit.float(anchor, `${s().pledged.length}/${WIT_GOAL}`, 'favor', ICON.heart);
      ui.say(`p:${id}`, askHead(a), `${TXT.when(s().hearingDay - day())}我一定到`, who, 2.6);
    } else if (res === 'no') {
      kit.float(anchor, `♥${WIT_FAVOR}`, 'loss', ICON.heart0);
      ui.say(`p:${id}`, askHead(a), TXT.pledgeNo, who, 2.4);
    }
    refreshPeople();
    sync();
  }
  /** 来找你的人不在身边时：他在大门口等你练握手（用他的长相建一个，练完就走） */
  let standIn: THREE.Object3D | null = null;
  const syncStandIn = () => {
    const st = s();
    const want = st.phase === 'rally' && !!st.asker && !st.practiced && !st.signed.includes(st.asker);
    if (want && !standIn && st.asker) {
      const at = spot('gate', -4, 3.5);
      if (!at) return;
      standIn = host.makePerson(st.asker, 'adult');
      standIn.userData.setProp?.(null);
      standIn.userData.pose?.('idle');
      standIn.position.copy(at);
      standIn.rotation.y = 0.6;
      host.scene.add(standIn);
    } else if (!want && standIn) {
      standIn.removeFromParent();
      standIn = null;
    }
  };

  const askAt = (a: Ask) => {
    if (a.obj) a.obj.getWorldPosition(a.at);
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
        if (standIn && b.id === st.asker) continue;
        if (b.obj.getWorldPosition(tmpV).distanceTo(p0) > NEAR) continue;
        const name = personOf(b.id)?.nameZh ?? b.id;
        if (!st.pledged.includes(b.id) && (cast?.favor(b.id) ?? 0) >= WIT_FAVOR)
          want.set(b.id, { mode: 'pledge', obj: b.obj, at: null, name });
        else if (canSign(g, b.id)) want.set(b.id, { mode: 'sign', obj: b.obj, at: null, name });
      }
      if (standIn && st.asker && canSign(g, st.asker) && standIn.getWorldPosition(tmpV).distanceTo(p0) < NEAR)
        want.set(st.asker, { mode: 'sign', obj: standIn, at: null, name: personOf(st.asker)?.nameZh ?? '' });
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

  // ── 听证会：大厅换成会场；你认识的人 18:30 起一个个走进来坐下；19:00 开会 ──
  const hall = stage?.hall ?? null;
  let seats: HallSeats | null = null;
  let hallOn = false;
  let running = false;
  let autoAt = 0;
  /** 演到哪一段了（场景脚本看） */
  let beat = '';
  type Friend = {
    id: string;
    obj: THREE.Object3D;
    seat: [number, number];
    arrive: number;
    /** auto = 按钟走进来、坐着；script = 演出在摆布 */
    mode: 'auto' | 'script';
    state: 'away' | 'walk' | 'seated' | '';
  };
  const friends = new Map<string, Friend>();
  const clearFriends = () => {
    for (const f of friends.values()) f.obj.removeFromParent();
    friends.clear();
  };
  if (hall) play.addBlocker(() => (hallOn ? hall.blockers() : null));
  // 开会、握手、问话时：场景里的人不抢动作键、点屏幕也不选人（cast.mute）
  cast?.mute(() => running || busy || ui.gripping);
  /** 镇民的长相：演员表里的常客（regular），按顺序借（签了名的镇上生人、"看了牌子 / 报纸来的"、会离席的街坊） */
  const LOOKS = CAST.roster()
    .filter((p) => p.tier === 'regular' && p.look.body === 'adult' && p.role !== 'kid')
    .map((p) => p.id);
  /**
   * 大厅里左边坐谁（第 2 轮评判：眼睛看到的要和结果一致）：真人（到场的证人、签了名的会员、签了名的镇上生人）在前，
   * 不够按支持度补"看了牌子、报纸来的"镇民。人数 = crowdLeft(支持度)，真人比它多就都坐
   */
  const crowd = (): { key: string; look: string | null; real: boolean }[] => {
    const st = s();
    const r = st.result && st.result.day === day() ? st.result : null;
    const t = r ?? turnout(g);
    const support = r ? r.support + (r.present ? 0 : ABSENT) : forecast(g).support;
    const out: { key: string; look: string | null; real: boolean }[] = [];
    const used = new Set<string>();
    for (const id of t.supporters)
      if (personOf(id)) {
        out.push({ key: id, look: id, real: true });
        used.add(id);
      }
    let li = 0;
    const nextLook = () => {
      while (li < LOOKS.length && (used.has(LOOKS[li]) || st.signed.includes(LOOKS[li]))) li++;
      return LOOKS[li++] ?? null;
    };
    for (const id of st.signed) if (!personOf(id)) out.push({ key: id, look: nextLook(), real: true });
    const n = Math.max(out.length, crowdLeft(support));
    for (let i = out.length; i < n; i++) out.push({ key: `fill:${i}`, look: nextLook(), real: false });
    return out.slice(0, SEATS_MAX);
  };
  /** 右边：烘好的（劝不走的）+ 会离席的（被牌子、公告劝动的，开会时说"算了"走掉） */
  const rightSide = () => {
    const st = s();
    const r = st.result && st.result.day === day() ? st.result : null;
    const stay = r ? r.stay : forecast(g).stay;
    return { stay, leave: r ? 0 : st.neighbors - stay };
  };
  const leavers: Friend[] = [];
  let leaveKey = '';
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
      clearFriends();
      for (const l of leavers.splice(0)) l.obj.removeFromParent();
      leaveKey = '';
      return;
    }
    if (running) return;
    const side = rightSide();
    seats = hall.setHearing(true, { neighbors: side.stay });
    hallOn = true;
    if (!seats) return;
    const list = crowd();
    const keep = new Set(list.map((c) => c.key));
    for (const [k, f] of friends)
      if (!keep.has(k)) {
        f.obj.removeFromParent();
        friends.delete(k);
      }
    list.forEach((c, i) => {
      const seat = seats?.friends[i];
      if (!seat) return;
      const have = friends.get(c.key);
      if (have) {
        have.seat = seat;
        return;
      }
      const obj = host.makePerson(c.look, 'adult');
      obj.userData.setProp?.(null);
      obj.visible = false;
      obj.traverse((o) => {
        o.castShadow = false;
      });
      host.scene.add(obj);
      friends.set(c.key, {
        id: c.key,
        obj,
        seat,
        arrive: ARRIVE_FROM + (i * 26) / Math.max(1, list.length),
        mode: 'auto',
        state: '',
      });
    });
    // 会离席的街坊：坐在烘好的那几个后面，开会时站起来走掉
    const lk = `${side.stay}:${side.leave}`;
    if (lk !== leaveKey) {
      leaveKey = lk;
      for (const l of leavers.splice(0)) l.obj.removeFromParent();
      for (let i = 0; i < side.leave; i++) {
        const seat = seats.neighbors[side.stay + i];
        if (!seat) break;
        const obj = host.makePerson(LOOKS[LOOKS.length - 1 - i] ?? null, 'adult');
        obj.userData.setProp?.(null);
        obj.traverse((o) => {
          o.castShadow = false;
        });
        host.scene.add(obj);
        const f: Friend = { id: `leave:${i}`, obj, seat, arrive: 0, mode: 'auto', state: '' };
        sitDown(f);
        leavers.push(f);
      }
    }
  };
  /** 从门口到座位的路（世界坐标折线） */
  const pathTo = (seat: [number, number]): [number, number][] => {
    if (!hall) return [seat];
    const last = hall.lane[hall.lane.length - 1];
    return [hall.door, ...hall.lane, [seat[0], last[1]], seat];
  };
  const along = (pts: [number, number][], u: number): { x: number; z: number; yaw: number } => {
    const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    const L = segs.reduce((a, b) => a + b, 0);
    let d = Math.max(0, Math.min(1, u)) * L;
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i] || i === segs.length - 1) {
        const k = segs[i] ? Math.min(1, d / segs[i]) : 1;
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, yaw: Math.atan2(bx - ax, bz - az) };
      }
      d -= segs[i];
    }
    const e = pts[pts.length - 1];
    return { x: e[0], z: e[1], yaw: 0 };
  };
  const sitDown = (f: Friend) => {
    const ud = f.obj.userData;
    f.obj.position.set(f.seat[0], 0, f.seat[1]);
    f.obj.rotation.y = 0;
    ud.setSeat?.(seats?.seatH ?? 0.48);
    ud.pose?.('sit', 0.25);
    f.state = 'seated';
  };
  /** 每帧：auto 的人按钟走进来、坐下（钟跳了就直接坐好）；演出摆布的不管 */
  const stepFriends = (dt: number, forceSeat: boolean) => {
    const dirIn = hall?.inside(host.director.position.x, host.director.position.z) ?? false;
    const seatAll = forceSeat || running || !!s().result;
    for (const f of friends.values()) {
      const ud = f.obj.userData;
      if (f.mode === 'auto') {
        const u = seatAll ? 1 : (minute() - f.arrive) / WALK_MIN;
        if (u <= 0) {
          f.obj.visible = false;
          f.state = 'away';
        } else if (u < 1) {
          f.obj.visible = true;
          const p = along(pathTo(f.seat), u);
          f.obj.position.set(p.x, 0, p.z);
          f.obj.rotation.y = p.yaw;
          if (f.state !== 'walk') {
            ud.setSeat?.(null);
            ud.pose?.('walk');
            f.state = 'walk';
          }
        } else if (f.state !== 'seated') {
          f.obj.visible = true;
          const was = f.state;
          sitDown(f);
          // 坐下那一下：头上冒个心（总监在大厅里看得见才冒）
          if (was === 'walk' && dirIn) kit.float(headOf(f.obj, undefined, 1.7)(), '♥', 'favor', ICON.heart);
        }
      }
      ud.update?.(dt);
    }
    for (const c of seats?.committee ?? []) c.userData.update?.(dt);
  };
  /** 演出里让一个人走到某处（真实时间，秒） */
  const walkTo = async (f: Friend, to: [number, number], sec: number) => {
    const ud = f.obj.userData;
    const from: [number, number] = [f.obj.position.x, f.obj.position.z];
    ud.setSeat?.(null);
    ud.pose?.('walk');
    const t0 = performance.now();
    for (;;) {
      const k = Math.min(1, (performance.now() - t0) / 1000 / sec);
      f.obj.position.set(from[0] + (to[0] - from[0]) * k, 0, from[1] + (to[1] - from[1]) * k);
      f.obj.rotation.y = Math.atan2(to[0] - from[0], to[1] - from[1]);
      if (k >= 1) break;
      await wait(16);
    }
    ud.pose?.('idle');
  };

  if (hall) {
    const podium = new THREE.Vector3(hall.podium[0], 0, hall.podium[1]);
    play.add({
      id: 's8:podium',
      at: () => podium,
      radius: 1.4,
      priority: 8,
      label: () => (hearingOpen(g) && minute() >= ARRIVE_FROM && !running ? TXT.podiumLabel : ''),
      canUse: () => hearingOpen(g) && minute() >= ARRIVE_FROM && !running,
      autoUse: true,
      onUse: () => void runHearing(false),
    });
  }

  const tugOf = (p: HearingResult['parts'], oppose: number, absent: number): TugData => ({
    parts: p,
    weight: { ...WEIGHT },
    oppose,
    absent,
    win21: WIN_21,
    win22: WIN_22,
  });
  const shortText = (sh: Short | null): string | null => {
    if (!sh) return null;
    const what = TXT.short[sh.task](sh.n);
    return sh.alone ? `${what}，就到 ${sh.next}:00` : `离 ${sh.next}:00 还差不少：${what}`;
  };
  const showResult = async (r: HearingResult) => {
    await waitClear();
    const st = s();
    await ui.result({
      icon: r.result === 'none' ? ICON.no : ICON.bulb,
      title: `${r.present ? '' : `${TXT.absent} · `}${TXT.verdict[r.result]}`,
      stars: r.result === '22' ? 3 : r.result === '21' ? 2 : undefined,
      tug: tugOf(r.parts, r.oppose, r.present ? 0 : ABSENT),
      legend: [
        { key: 'witness', text: `作证 ${r.attended.length}/${WIT_GOAL}` },
        { key: 'sign', text: `签名 ${st.signed.length}/${SIGN_GOAL}` },
        { key: 'signs', text: `牌子 ${st.placed.length}/${SLOT_IDS.length}` },
        { key: 'notice', text: `公告 ${st.notice ? '★'.repeat(st.notice) : '—'}` },
        { key: 'oppose', text: `反对 ${r.neighbors} 户` },
      ],
      short: shortText(r.short),
    });
    if (r.result !== 'none') kit.stamp(ICON.bulb, TXT.stamp(r.result));
  };

  async function runHearing(auto: boolean) {
    if (running || !hall) return;
    running = true;
    syncHall();
    const seatsNow = seats;
    // 先定结果（纯模块），再演
    const r = hold(g, true);
    if (!r || !seatsNow) {
      running = false;
      return;
    }
    stepFriends(0, true);
    const [px, pz] = hall.podium;
    if (auto) {
      const chair = seatsNow.committee[1];
      ui.say('chair', headOf(chair, undefined, 1.9), TXT.chairCall, null, 2);
      await wait(1500);
    }
    await hud.iris.run(() => play.teleport(px, pz, 0));
    const live = r.attended.map((id) => friends.get(id)).filter((f): f is Friend => !!f);
    const dur = 6 + live.length * 6.5 + 9;
    play.busy({ name: 's8:hearing', dur, pose: 'idle' });
    const chairHead = headOf(seatsNow.committee[1], undefined, 1.9);
    beat = 'open';
    ui.say('chair', chairHead, TXT.chairOpen, null, 2.4);
    await wait(2500);
    ui.say('dir', dirHead, TXT.dirPitch, null, 2.4);
    await wait(2600);
    // 证人：一个个站出来、转向镜头，说他和你的交情、他为什么要夜场
    const [sx, sz] = hall.speakAt;
    for (const [wi, f] of live.entries()) {
      beat = `witness:${wi}`;
      f.mode = 'script';
      const who = whoFor(f.id);
      await walkTo(f, [sx, sz], 1.1);
      f.obj.rotation.y = 0;
      hud.focus(f.obj);
      const head = headOf(f.obj, undefined, 2.2);
      kit.float(head(), '♥', 'favor', ICON.heart);
      ui.say('w', head, bond(f.id), who, 2.1);
      await wait(2200);
      ui.say('w', head, reason(f.id), who, 2.1);
      await wait(2300);
      hud.focus(null);
      await walkTo(f, f.seat, 0.9);
      sitDown(f);
      f.mode = 'auto';
    }
    // 街坊嚷一句
    const nb = seatsNow.neighbors;
    beat = 'neighbors';
    if (nb.length) {
      const n0 = new THREE.Vector3(nb[0][0], 1.9, nb[0][1]);
      ui.say('n', () => n0, TXT.neighborsLine, null, 2.2);
      for (const p of nb.slice(0, 3)) kit.float(new THREE.Vector3(p[0], 1.6, p[1]), '✗', 'loss', ICON.no);
      await wait(2400);
    }
    // 表决：委员一个个举手（1 票驳回、2 票 21 点、3 票 22 点），头上说"同意"/"反对"
    beat = 'vote';
    ui.say('chair', chairHead, TXT.chairVote, null, 1.4);
    await wait(1300);
    const votes = r.result === '22' ? 3 : r.result === '21' ? 2 : 1;
    for (let i = 0; i < 3; i++) {
      const c = seatsNow.committee[i];
      const yes = i < votes;
      if (yes) c.userData.pose?.('call', 0.45);
      ui.say(`vote${i}`, headOf(c, undefined, 2.3), yes ? TXT.yesVote : TXT.noVote, null, 4.2 - i * 0.7);
      await wait(700);
    }
    await wait(900);
    beat = 'verdict';
    ui.say('chair', chairHead, TXT.chairVerdict[r.result], null, 2.6);
    await wait(2400);
    for (const c of seatsNow.committee) c.userData.pose?.('sit', 0.25);
    // 赢了：全场站起来鼓掌
    if (r.result !== 'none') {
      beat = 'applause';
      for (const f of friends.values()) {
        f.mode = 'script';
        f.obj.userData.setSeat?.(null);
        f.obj.userData.pose?.('clap');
        kit.float(headOf(f.obj, undefined, 2.1)(), '♥', 'favor');
      }
      await wait(3200);
      for (const f of friends.values()) {
        sitDown(f);
        f.mode = 'auto';
      }
    }
    beat = 'result';
    await showResult(r);
    beat = '';
    running = false;
    sync();
  }
  g.on('s8/hearing', (ev) => {
    const r = ev.data as unknown as HearingResult;
    for (const f of r.favor) cast?.nudge(f.id, f.d, f.line);
    if (!r.present) void showResult(r);
  });

  // ── 左上进度栏 + 小拔河条 ──
  const panelRows = (): PanelRow[] | null => {
    const st = s();
    if (st.phase === 'offer') return [{ icon: ICON.bulb, text: '?', hot: true }];
    if (st.phase === 'rally') {
      const left = st.hearingDay - day();
      const when = left > 0 ? TXT.when(left) : minute() < HEARING_AT ? `今晚 ${hhmm(HEARING_AT)}` : '现在！';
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
  const panelTug = (): [TugData, string] | null => {
    const st = s();
    if (st.phase !== 'rally') return null;
    const f = forecast(g);
    const sh = shortfall(st, st.pledged.length, true, st.neighbors);
    const text = !sh ? '→ 22:00' : `再${sh.task === 'notice' ? '登' : sh.n}${TXT.short.unit[sh.task]}→${sh.next}`;
    return [tugOf(parts(st, st.pledged.length), f.oppose, 0), text];
  };
  const sync = () => {
    const t = panelTug();
    ui.panel(running ? null : panelRows(), t?.[0] ?? null, t?.[1]);
    syncSigns();
    syncSlotInteractions();
    syncHall();
  };

  let acc = 0;
  host.onStep((dt) => {
    acc += dt;
    // 19:00 了、总监在大厅里：主席喊人，自动开会（第 1 轮评判：站在讲台边没按"上台"被判没去）
    const st = s();
    if (
      hall &&
      !running &&
      st.phase === 'rally' &&
      day() === st.hearingDay &&
      minute() >= HEARING_AT &&
      minute() < HEARING_END &&
      hall.inside(host.director.position.x, host.director.position.z)
    ) {
      if (!autoAt) autoAt = performance.now() + 1200;
      else if (performance.now() >= autoAt && !busy && !ui.gripping) {
        autoAt = 0;
        void runHearing(true);
      }
    } else autoAt = 0;
    if (acc < 0.4) return;
    acc = 0;
    refreshPeople();
    sync();
  });
  host.onFrame((dt) => {
    for (const L of lights) applyLight(L);
    if (hallOn) stepFriends(dt, false);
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
    if (st.phase === 'rally' && st.held === 0 && slotsLeft(st) > 0 && depotAt)
      marks.push({ key: 'depot', at: markAt('depot', depotAt, 1.9), icon: ICON.sign });
    if (st.phase === 'rally' && st.held > 0)
      for (const id of SLOT_IDS)
        if (!st.placed.includes(id))
          marks.push({
            key: `slot:${id}`,
            at: markAt(`slot:${id}`, slotAt(id), 1.3),
            icon: SLOT_WEIGHT[id] > 1 ? ICON.sign2 : ICON.sign,
          });
    ui.marks(ui.gripping || running ? [] : marks);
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
    hall: () => (hall ? { origin: hall.origin, podium: hall.podium, door: hall.door } : null),
    seats: () => (seats ? { friends: friends.size, neighbors: seats.neighbors.length } : null),
    friends: () => [...friends.values()].map((f) => ({ id: f.id, state: f.state, mode: f.mode })),
    running: () => running,
    beat: () => beat,
    folk: () => stage?.townFolk ?? [],
    notice: () => stage?.noticeDesk ?? null,
    asks: () => [...asks].map(([id, a]) => ({ id, mode: a.mode, at: askAt(a).toArray(), name: a.name })),
    lights: () => lights.map((L) => ({ want: L.want, shown: L.shown })),
    until: lightsUntil,
    grip: (id: string) => {
      const favor = personOf(id) && cast ? cast.favor(id) : null;
      return gripSpec(id, favor, isPractice(s(), id));
    },
  };
}
