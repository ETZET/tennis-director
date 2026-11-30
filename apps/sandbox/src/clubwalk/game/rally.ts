// S8 听证会集结（山谷：俱乐部 + 镇子）的演出。子代理 RALLY 负责；说明 docs/lab/2026-11-26-stier/rally.md。
// 状态和结果全在 clubsite/game/s8-rally.ts（纯）；这里只登记互动点、画界面、改演员表的好感、开关球场灯、摆牌子、演大厅里的人。
//
// 玩家看到的：
//   - 第一天 20:00 球场灯一关，一个会员来找总监（拇指区一张卡：去申请 / 算了）。接了就先陪他握一次手练练。
//   - 没有进度列（第 3 版，review-2 第 0 条）：做了多少看世界——立好的牌子、左下那块签名板（越签越满，点开看名字）。
//   - 头上有黄色 ! 的人：走过去点他 → 握手（按住大按钮，你的手往他的手那儿走，在金色那段松开；每个人力道不一样，卡上不写提示）。
//     肯来作证的人不标：他见了总监会转过来招呼一声；来找你的人随口提一两个名字。
//   - 大门口一摞牌子（一次拿 3 块），6 个牌位（人多的地方算两块）；报社总编桌前"登公告"（小广告 / 整版）。
//   - 听证会那晚（第二天）：18:30 起你认识的人一个个从门口走进市政厅大厅、坐到左边（面朝镜头），右边坐着反对的街坊。
//     19:00 主席喊"俱乐部请上台"（你在大厅里就自动开会；不在，进门就开）。作证的人一个个站出来、转向镜头，头上说他和你的交情、他为什么要夜场；
//     看了牌子 / 报纸的街坊开会时"算了"离席，证人每说完一位又走几个；大厅两边的人头就是结果（s8-rally.ts 的 tally）。
//     三位委员一个个举手（1 票驳回、2 票 21 点、3 票 22 点），差一点时委员说一句人话；赢了全场站起来鼓掌。
//   - 结果在俱乐部里看得见：球场灯晚上真的亮到几点（20:00 / 21:00 / 22:00）。
import * as THREE from 'three';
import { CAST } from '../../clubsite/cast';
import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import type { CastPerson } from '../../clubsite/cast/types';
import {
  accept,
  askers,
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
  hold,
  isPractice,
  NOTICE,
  PLEDGE_COST,
  placeSign,
  pledge,
  postNotice,
  type Remark,
  type S8State,
  SLOT_IDS,
  type SlotId,
  setAsker,
  setTown,
  sign,
  slotsLeft,
  takeSigns,
  turnout,
  WIT_FAVOR,
  WIT_SWAY,
  wire,
} from '../../clubsite/game/s8-rally';
import { registerActionIcon, type Who } from '../../clubsite/hud';
import type { GameHost } from './host';
import { type HallSeats, rallyStage } from './rally-stage';
import { ICON, mountRallyUi } from './rally-ui';

/** 中文先写死在这里（demo），以后进 i18n。一句 ≤ 14 字 */
const TXT = {
  offerTitle: '灯能开晚点吗？',
  offerLine: '八点就关灯，球才打一半',
  when: (d: number) => (d <= 0 ? '今晚' : d === 1 ? '明天' : d === 2 ? '后天' : `${d} 天后`),
  yes: '去申请',
  no: '算了',
  declined: '想打夜场，总监没接',
  declinedLine: '……那就算了吧',
  started: (w: string) => `${w} 19:00 听证`,
  practice: '先跟我握一个，练练手',
  practiceMem: '陪总监练了握手',
  meetAtGate: '明早我在大门口等你',
  /** 来找你的人随口提的名字（传闻，不指路） */
  rumor2: (a: string, b: string) => `${a}和${b}也念叨夜场`,
  rumor1: (a: string) => `${a}也念叨夜场`,
  practiceAgain: '再来一次！',
  signLabel: '聊·签名',
  pledgeLabel: '聊·作证',
  takeLabel: '拿牌子',
  placeLabel: '立牌子',
  noticeLabel: '登公告',
  podiumLabel: '上台',
  askSign: '帮俱乐部签个名？',
  signed: '在夜场灯请愿书上签了名',
  okLines: ['签！早该开到十点', '晚上才凉快', '算我一个', '好，我签'],
  /** 握砸了：他自己的反应就是教学（老人嫌捏疼、打球的嫌软、生人缩手） */
  react: {
    soft: { soft: '……软绵绵的，再说吧', firm: '手跟没吃饭似的', shy: '……我们又不熟', none: '……软绵绵的，再说吧' },
    hard: { soft: '哎哟，老骨头经不起捏！', firm: '哎哟！手劲不小', shy: '你干嘛！', none: '哎哟！手都捏疼了' },
  },
  hurt: '握手被捏疼了',
  /** 肯作证的人见了总监 */
  wave: ['总监！听说要开听证会？', '总监，夜场的事我听说了', '总监！有啥要帮忙的？'],
  pledgeTitle: (n: string) => `请${n}来作证？`,
  pledgeWhen: (w: string) => `${w} 19:00 到场`,
  ask: '请来',
  pledgeNo: '我们还没那么熟',
  pledgeNoMem: '总监请我作证，没答应',
  /** 答应了：一句话里带着人情 */
  pledgeYes: (w: string) => [`行，${w}我去。回头你也帮我一把`, `${w}见。这回算你欠我的`, `我去！下回轮到我找你`],
  pledgeMem: '答应来听证会作证，总监欠我个人情',
  noticeTitle: '登听证公告',
  noticeRows: ['小广告', '整版'],
  noMoney: '账上的钱不够',
  noticeDone: (t: number) => (t === 2 ? '整版登好了' : '小广告登好了'),
  noSigns: '牌子都立完了',
  boardTitle: (w: string) => `请愿书 · ${w} 19:00`,
  boardEmpty: '还没有人签',
  chairCall: '俱乐部，请上台',
  chairOpen: '开会。俱乐部请讲',
  dirPitch: '夜场灯，想开到十点',
  neighborsLine: '太亮了，还吵！',
  /** 看了牌子 / 报纸、听了证人以后离席的街坊 */
  leaveEarly: ['看了报纸……算了', '牌子说得在理', '我不掺和了'],
  leaveAfter: ['……他说得也对', '算了算了', '那就开吧'],
  chairVote: '表决',
  yesVote: '同意 ✋',
  noVote: '反对',
  chairVerdict: { '22': '批了：开到十点', '21': '批了：开到九点', none: '驳回。半年后再来' } as const,
  /** 差一点时委员说的人话（不写差几分） */
  remark: {
    witness: '来作证的人不多啊',
    crowd: '支持的人来得少了点',
    neighbors: '街坊的意见不小啊',
  } as Record<Remark, string>,
  verdict: { '22': '灯开到 22:00', '21': '灯开到 21:00', none: '驳回 · 半年后再来' } as const,
  absent: '没去听证会',
  absentLine: '俱乐部的人都没来',
  stamp: (v: string) => `球场灯开到 ${v}:00`,
  /** 证人为什么要夜场（按身份；记忆里没有可说的时才用） */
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
};

/** 牌位在哪（锚点 + 偏移，米）：模拟只认名字，位置在这里定 */
const SLOT_AT: Record<SlotId, { anchor: string; dx: number; dz: number }> = {
  'club.gate': { anchor: 'gate', dx: 2, dz: -10 },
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
  const nameOf = (id: string) => cast?.nameOf(id) ?? CAST.get(id)?.nameZh ?? id;
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const wait = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

  const ui = mountRallyUi({
    play,
    canvas,
    onBoardTap: () => {
      const st = s();
      if (st.phase !== 'rally') return;
      const names = st.signed.map((id) => (personOf(id) ? nameOf(id) : folkName(id)));
      void kit.sheet({
        title: TXT.boardTitle(TXT.when(st.hearingDay - day())),
        rows: names.length
          ? names.map((n) => ({ icon: ICON.hand, text: n }))
          : [{ icon: ICON.hand, text: TXT.boardEmpty }],
      });
    },
  });
  /** 镇上的生人（不是演员表的人）的名字 */
  const folkName = (id: string) => stage?.townFolk.find((t) => t.id === id)?.name ?? '镇民';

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

  // ── 和总监的交情（证人说话、答应作证时）：全从这个人自己的事里取（S7 陪过的、陪练、人物卡"最近"、签名的先后），不用通用句 ──
  /** 人物卡"最近"里好的记忆 → 他自己说的话（"第 2 天 · 总监和汉娜打了一局" → "昨天总监和我打了一局"），新的在前 */
  const fromMemory = (id: string): string[] => {
    const p = personOf(id);
    const mems = cast?.memories(id) ?? [];
    const out: string[] = [];
    for (let i = mems.length - 1; i >= 0 && out.length < 2; i--) {
      const m = mems[i];
      if (m.favor <= 0 || /作证|欠|试玩|请愿|握手|夜场/.test(m.text)) continue;
      let t = m.text.replace(/^第 \d+ 天 · /, '').split(/[，（(]/)[0];
      if (p) t = t.split(p.nameZh).join('我');
      if (!t || out.some((o) => o.endsWith(t))) continue;
      const ago = day() - m.day;
      const when = ago <= 0 ? '今天' : ago === 1 ? '昨天' : '上回';
      out.push(`${when}${t}`.slice(0, 16));
    }
    return out;
  };
  /** 他能说的交情（最具体的在前）：S7 陪他做过的 → 陪练 → 记忆 → 签名的先后 → 来找你的 */
  const bonds = (id: string): string[] => {
    const st = s();
    const out: string[] = [];
    const memo = st.memo?.[id];
    if (memo) out.push(`上回总监陪我${memo}`);
    if (st.asker === id && st.practiced) out.push('总监头一个握手是跟我练的');
    out.push(...fromMemory(id));
    const k = st.signed.indexOf(id);
    if (k === 0) out.push('请愿书第一个是我签的');
    else if (k > 0) out.push(`请愿书上第 ${k + 1} 个是我`);
    if (st.asker === id) out.push('是我去找的总监');
    return out;
  };
  const bond = (id: string): string => bonds(id)[0] ?? reason(id);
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

  /** 来找你的人随口提的名字：会员里（不含他自己、已经答应的）好感最高的两个——肯来的多半在里头，但不保证 */
  const rumorNames = (): string[] => {
    const st = s();
    if (!cast) return [];
    return askers()
      .filter((id) => id !== st.asker && !st.pledged.includes(id))
      .map((id) => ({ id, f: cast.favor(id) }))
      .sort((a, b) => b.f - a.f)
      .slice(0, 2)
      .map((x) => nameOf(x.id));
  };
  const rumorLine = () => {
    const n = rumorNames();
    return n.length >= 2 ? TXT.rumor2(n[0], n[1]) : n.length ? TXT.rumor1(n[0]) : null;
  };

  // ── 有人来找：走来访队列（host.visits）：他头上一个标记，点他 / 走到跟前按动作键开卡。接了先陪他练一次握手 ──
  let offerOpen = false;
  function showOffer() {
    if (s().phase !== 'offer') return;
    // 来找的人：附近（演员表建着的）会员里最近的一个——来访队列只放行找得到的人
    const p0 = host.director.position;
    const near = cast
      ?.bound()
      .filter((b) => !isKid(b.kind) && cast.person(b.id)?.role === 'member')
      .map((b) => ({ b, d: b.obj.getWorldPosition(new THREE.Vector3()).distanceTo(p0) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near) setAsker(g, near.b.id);
    const id = s().asker;
    if (id && host.visits) {
      host.visits.push({
        id: 's8:offer',
        who: id,
        f: 's8',
        icon: ICON.bulb,
        expires: 120,
        open: () => void offerCard(),
      });
      return;
    }
    void offerCard();
  }
  async function offerCard() {
    if (offerOpen || s().phase !== 'offer') return;
    offerOpen = true;
    const id = s().asker;
    const person = id ? personOf(id) : undefined;
    const obj = id ? (cast?.objOf(id) ?? null) : null;
    const who = person ? whoOfPerson(person) : null;
    if (obj) ui.say('asker', headOf(obj), TXT.offerLine, who, 4);
    const r = await kit.card({
      icon: ICON.bulb,
      who: obj ?? id ?? undefined,
      title: `${id ? nameOf(id) : '会员'}：${TXT.offerTitle}`,
      rows: [{ icon: ICON.hall, text: TXT.started(TXT.when(1)) }],
      buttons: [
        { id: 'no', label: TXT.no },
        { id: 'yes', label: TXT.yes, primary: true, icon: ICON.hall },
      ],
    });
    offerOpen = false;
    if (r === 'yes' && accept(g)) {
      sync();
      refreshPeople();
      tellRumor();
      const a = id ? asks.get(id) : undefined;
      if (id && a && obj && obj.getWorldPosition(new THREE.Vector3()).distanceTo(host.director.position) < 8) {
        // 练手：他就在身边就当场握一个；握完随口提一两个名字
        await wait(1900);
        ui.say('asker', headOf(obj), TXT.practice, who, 2.5);
        await wait(900);
        await doSign(id, a);
      } else {
        // 他不在身边：第二天一早在大门口等你练手（stand-in，见 syncStandIn）；名字到时候他再提
        if (obj) ui.say('asker', headOf(obj), TXT.meetAtGate, who, 3.2);
        else hud.pop(`${id ? nameOf(id) : '会员'}：${TXT.meetAtGate}`, ICON.hand as never, 3.2);
      }
    } else if (r === 'no' && decline(g)) {
      if (id && cast) cast.nudge(id, -0.5, TXT.declined);
      if (obj) ui.say('asker', headOf(obj), TXT.declinedLine, who, 2.4);
    }
    sync();
  }
  /** 今天的传闻（host.rumors）：集结期间一天一条，一句人话（谁也念叨夜场 / 今晚开听证会） */
  const tellRumor = () => {
    const st = s();
    if (st.phase !== 'rally' || !host.rumors) return;
    if (day() === st.hearingDay) host.rumors.offer({ f: 's8', line: '今晚市政厅开夜场灯的听证会' });
    else {
      const line = rumorLine();
      if (line) host.rumors.offer({ f: 's8', line, who: st.asker ?? undefined });
    }
  };
  g.on('core/dawn', () => {
    tellRumor();
    if (s().phase === 'offer') showOffer();
  });
  g.on('s8/offer', () => showOffer());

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
    radius: 2.2,
    priority: 4,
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
            radius: 2.2,
            priority: 3,
            pickLabel: TXT.placeLabel,
            canPickUp: () => s().held > 0 && !s().placed.includes(id),
            onPickUp: () => {
              if (!placeSign(g, id)) return;
              kit.float(p, '✓', 'gain', ICON.sign);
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
    const name = personOf(id) ? nameOf(id) : a.name;
    ui.say('dir', dirHead, TXT.askSign, null, 1.8);
    hud.focus(a.obj ?? a.at);
    let tries = 0;
    for (;;) {
      const practice = isPractice(s(), id);
      const spec = gripSpec(id, favor, practice);
      // 卡上不写"老人家轻轻握"（第 0 条）：玩家看人判断；握错了他的反应就是教学
      const v = await ui.grip({ who, name, zone: spec.zone, rise: spec.rise });
      if (v === null) break;
      const r = sign(g, id, v, favor, name);
      const anchor = a.obj ?? a.at;
      if (r === 'ok') {
        kit.float(anchor, '✓', 'gain', ICON.hand);
        if (isPerson && cast) cast.nudge(id, 0.2, practice ? TXT.practiceMem : TXT.signed);
        ui.say(`p:${id}`, askHead(a), pickOf(TXT.okLines), who, 2.4);
        if (practice) {
          // 练完手随口提一两个名字（传闻，不指路），在大门口等的那位说完再走
          standKeep = performance.now() + 7000;
          const rumor = rumorLine();
          if (rumor) setTimeout(() => ui.say(`p:${id}`, askHead(a), rumor, who, 3.6), 2600);
        }
        break;
      }
      if (r === null) break;
      ui.say(`p:${id}`, askHead(a), TXT.react[r][spec.hint ?? 'none'], who, 2.6);
      // 吃到一次就记住（人物卡第二层的小图标）：下回再见他凭这条判断
      if (isPerson && cast) cast.learn(id, ICON.hand, r === 'soft' ? '握手得用点力' : '握手要轻一点');
      kit.float(anchor, '✗', 'loss', ICON.no);
      if (practice && tries++ < 3) {
        await wait(1300);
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
  /** 问过、没答应作证的（这一轮集结里不再问） */
  const declinedPledge = new Set<string>();
  async function doPledge(id: string, a: Ask) {
    if (busy || !cast) return;
    busy = true;
    const p = cast.person(id);
    const who = whoFor(id);
    const name = p ? nameOf(id) : a.name;
    const willing = cast.favor(id) >= WIT_FAVOR;
    // 肯来的人先说一句交情；不熟的只客气一句
    ui.say(`p:${id}`, askHead(a), willing ? bond(id) : '嗯？', who, 3);
    hud.focus(a.obj ?? a.at);
    // 按钮上只写当下确定要付的：什么都不付（人情不写，用他答应时的话和之后的态度演）
    const r = await kit.card({
      icon: ICON.heart,
      who: a.obj ?? id,
      title: TXT.pledgeTitle(name),
      rows: [{ icon: ICON.hall, text: TXT.pledgeWhen(TXT.when(s().hearingDay - day())) }],
      buttons: [
        { id: 'no', label: TXT.no },
        { id: 'ask', label: TXT.ask, primary: true, icon: ICON.mic },
      ],
    });
    busy = false;
    hud.focus(null);
    if (r !== 'ask') return;
    const res = pledge(g, id, cast.favor(id));
    if (res === 'yes') {
      cast.nudge(id, -PLEDGE_COST, TXT.pledgeMem);
      cast.learn(id, ICON.heart, '答应作证，欠着他人情');
      ui.say(`p:${id}`, askHead(a), pickOf(TXT.pledgeYes(TXT.when(s().hearingDay - day()))), who, 3);
    } else if (res === 'no') {
      declinedPledge.add(id);
      cast.nudge(id, 0, TXT.pledgeNoMem);
      cast.learn(id, ICON.heart0, '还不够熟，不肯作证');
      ui.say(`p:${id}`, askHead(a), TXT.pledgeNo, who, 2.4);
    }
    refreshPeople();
    sync();
  }
  /** 来找你的人不在身边时：他在大门口等你练握手（用他的长相建一个，练完就走） */
  let standIn: THREE.Object3D | null = null;
  let standKeep = 0;
  const syncStandIn = () => {
    const st = s();
    // 第二天一早（6:00 起）才在大门口等；接下来的那晚他不在身边就是不在
    const want =
      st.phase === 'rally' &&
      !!st.asker &&
      (!st.practiced || performance.now() < standKeep) &&
      day() > st.startDay &&
      minute() >= 6 * 60;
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
        const name = nameOf(b.id);
        // 作证：肯来的人（他见了总监会招呼，不标）+ 签过名的会员（问了才知道肯不肯：玩家自己试）
        const canAsk =
          !st.pledged.includes(b.id) &&
          !declinedPledge.has(b.id) &&
          personOf(b.id)?.role === 'member' &&
          ((cast?.favor(b.id) ?? 0) >= WIT_FAVOR || st.signed.includes(b.id));
        if (canSign(g, b.id)) want.set(b.id, { mode: 'sign', obj: b.obj, at: null, name });
        else if (canAsk) want.set(b.id, { mode: 'pledge', obj: b.obj, at: null, name });
      }
      if (standIn && st.asker && canSign(g, st.asker) && standIn.getWorldPosition(tmpV).distanceTo(p0) < NEAR)
        want.set(st.asker, { mode: 'sign', obj: standIn, at: null, name: nameOf(st.asker) });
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
        radius: w.obj ? 3.2 : 2.6,
        // 比设施故障（S6 的"修"，4）高：人就在跟前时先是他（第 3 版评判：按出了喷雾管的转盘）
        priority: w.obj ? 5 : 7,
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
      // 比总编的"聊聊"（S3，7）高：集结期间站在桌前先是登公告
      priority: 8,
      label: () => (s().phase === 'rally' && s().notice < 2 ? TXT.noticeLabel : ''),
      canUse: () => s().phase === 'rally' && s().notice < 2 && !busy,
      autoUse: true,
      onUse: async () => {
        busy = true;
        const st = s();
        const price = (t: 1 | 2) => NOTICE[t - 1].price - (st.notice ? NOTICE[st.notice - 1].price : 0);
        // 按钮上只写钱（第 0 条）：不写星、不写效果
        const r = await kit.card({
          icon: ICON.paper,
          title: TXT.noticeTitle,
          buttons: [
            { id: 'no', label: TXT.no },
            ...(st.notice < 1
              ? [{ id: '1', label: TXT.noticeRows[0], icon: ICON.paper, gives: [{ icon: 'coin', value: -price(1) }] }]
              : []),
            {
              id: '2',
              label: TXT.noticeRows[1],
              icon: ICON.paper,
              primary: true,
              gives: [{ icon: 'coin', value: -price(2) }],
            },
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
  // 集结期间总监跟前有能签名 / 作证的人：也静音（第 2 轮评判："说话"抢了签名键）
  let nearAsk = false;
  cast?.mute(() => running || busy || ui.gripping || nearAsk);
  /** 镇民的长相：演员表里的常客（regular），按顺序借（签了名的镇上生人、"看了牌子 / 报纸来的"、会离席的街坊） */
  const LOOKS = CAST.roster()
    .filter((p) => p.tier === 'regular' && p.look.body === 'adult' && p.role !== 'kid')
    .map((p) => p.id);
  /** 今晚两边的人头：开过会了按结果，没开按估算（答应的都来、总监到场）；和 s8-rally.ts 的 tally 是同一笔账 */
  const tonight = () => {
    const st = s();
    const r = st.result && st.result.day === day() ? st.result : null;
    if (r) return { left: r.left, right: r.right, walkout: 0, swayed: 0, supporters: r.supporters };
    const f = forecast(g);
    return { left: f.left, right: f.right, walkout: f.walkout, swayed: f.swayed, supporters: turnout(g).supporters };
  };
  /**
   * 大厅里左边坐谁（第 3 版：人头就是结果）：到场的证人、签了名的会员、签了名的镇上生人（借常客的长相）在前，
   * 再补"看了牌子、报纸来的"镇民，一共 tonight().left 个
   */
  const crowd = (): { key: string; look: string | null; real: boolean }[] => {
    const st = s();
    const t = tonight();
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
    for (let i = out.length; i < t.left; i++) out.push({ key: `fill:${i}`, look: nextLook(), real: false });
    return out.slice(0, Math.max(0, t.left));
  };
  /** 右边：烘好的（留到最后的）+ 会离席的（开会时看了牌子 / 报纸走的、听完证人走的；演出里站起来走出门） */
  const leavers: (Friend & { when: 'early' | number })[] = [];
  let leaveKey = '';
  const syncHall = () => {
    if (!hall) return;
    const st = s();
    const tonightOn = st.phase === 'rally' && day() === st.hearingDay && minute() >= HEARING_AT - 60;
    const after = !!st.result && st.result.present && st.result.day === day() && minute() < 22 * 60;
    const on = tonightOn || after || running;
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
    const t = tonight();
    seats = hall.setHearing(true, { neighbors: t.right });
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
    // 会离席的街坊：坐在烘好的那几个后面；先走的（牌子、报纸）在前，听完证人走的按证人的先后
    const lk = `${t.right}:${t.walkout}:${t.swayed}`;
    if (lk !== leaveKey) {
      leaveKey = lk;
      for (const l of leavers.splice(0)) l.obj.removeFromParent();
      for (let i = 0; i < t.walkout + t.swayed; i++) {
        const seat = seats.neighbors[t.right + i];
        if (!seat) break;
        const obj = hall.makeNeighbor?.() ?? host.makePerson(LOOKS[LOOKS.length - 1 - i] ?? null, 'adult');
        obj.userData.setProp?.(null);
        obj.traverse((o) => {
          o.castShadow = false;
        });
        host.scene.add(obj);
        const when = i < t.walkout ? ('early' as const) : Math.floor((i - t.walkout) / WIT_SWAY);
        const f = { id: `leave:${i}`, obj, seat, arrive: 0, mode: 'script' as const, state: '' as const, when };
        sitDown(f);
        leavers.push(f);
      }
    }
  };
  /** 街坊离席：一个接一个站起来、沿东边的过道走出门（第一个人嘟囔一句） */
  const walkOut = async (list: Friend[], lines: readonly string[]) => {
    if (!hall || !list.length) return;
    const cx = hall.door[0];
    const mirror = (p: [number, number]): [number, number] => [2 * cx - p[0], p[1]];
    // 一个接一个起身（隔 0.38 秒），全走出门才接着演（表决时右边坐着的 = 结果里的右边）
    await Promise.all(
      list.map(async (f, i) => {
        const last = hall.lane[hall.lane.length - 1];
        const path: [number, number][] = [
          [f.seat[0], mirror(last)[1]],
          ...[...hall.lane].reverse().map(mirror),
          hall.door,
        ];
        await wait(i * 380);
        if (i === 0) ui.say('nleave', headOf(f.obj, undefined, 1.7), pickOf(lines), null, 2);
        for (const p of path)
          await walkTo(f, p, Math.max(0.25, Math.hypot(p[0] - f.obj.position.x, p[1] - f.obj.position.z) / 2.6));
        f.obj.visible = false;
      }),
    );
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
    for (const l of leavers) l.obj.userData.update?.(dt);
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

  /** 结果卡：讲发生了什么（主席 / 委员的话），不讲差几分 */
  const showResult = async (r: HearingResult) => {
    const line = !r.present ? TXT.absentLine : r.remark ? TXT.remark[r.remark] : TXT.chairVerdict[r.result];
    await kit.card({
      icon: r.result === 'none' ? ICON.no : ICON.bulb,
      title: `${r.present ? '' : `${TXT.absent} · `}${TXT.verdict[r.result]}`,
      stars: r.result === '22' ? 3 : r.result === '21' ? 2 : undefined,
      rows: [{ icon: ICON.hall, text: `「${line}」` }],
      buttons: [{ id: 'ok', label: '好', primary: true }],
    });
    if (r.result !== 'none') kit.stamp(ICON.bulb, TXT.stamp(r.result));
  };

  /** 横屏时镜头往北收：上排观众不被切掉（大厅的取景框只留观众席到讲台） */
  const frameHall = (on: boolean) => {
    if (!hall?.view) return;
    if (on && innerWidth > innerHeight) play.setView(hall.view(true));
    else play.setView(hall.view(false));
  };

  async function runHearing(auto: boolean) {
    if (running || !hall) return;
    running = true;
    syncHall();
    const seatsNow = seats;
    const early = leavers.filter((l) => l.when === 'early');
    // 先定结果（纯模块），再演
    const r = hold(g, true);
    if (!r || !seatsNow) {
      running = false;
      return;
    }
    stepFriends(0, true);
    // 开会：开着的人物卡收起（别挡着大厅）
    cast?.close();
    const [px, pz] = hall.podium;
    if (auto) {
      const chair = seatsNow.committee[1];
      ui.say('chair', headOf(chair, undefined, 1.9), TXT.chairCall, null, 2);
      await wait(1500);
    }
    await hud.iris.run(() => {
      play.teleport(px, pz, 0);
      frameHall(true);
    });
    const live = r.attended.map((id) => friends.get(id)).filter((f): f is Friend => !!f);
    const dur = 8 + live.length * 8 + 11;
    play.busy({ name: 's8:hearing', dur, pose: 'idle' });
    const chairHead = headOf(seatsNow.committee[1], undefined, 1.9);
    beat = 'open';
    ui.say('chair', chairHead, TXT.chairOpen, null, 2.4);
    await wait(2500);
    // 看了牌子、报纸的街坊：一开会就"算了"，起身走人
    if (early.length) {
      beat = 'walkout';
      await walkOut(early, TXT.leaveEarly);
    }
    ui.say('dir', dirHead, TXT.dirPitch, null, 2.4);
    await wait(2600);
    // 证人：一个个站出来、转向镜头，说他和你的交情（他自己的事），说完街坊里又有人走
    const [sx, sz] = hall.speakAt;
    for (const [wi, f] of live.entries()) {
      beat = `witness:${wi}`;
      f.mode = 'script';
      const who = whoFor(f.id);
      await walkTo(f, [sx, sz], 1.1);
      f.obj.rotation.y = 0;
      hud.focus(f.obj);
      const head = headOf(f.obj, undefined, 2.2);
      const said = bonds(f.id);
      ui.say('w', head, said[0] ?? reason(f.id), who, 2.3);
      await wait(2400);
      ui.say('w', head, said[1] ?? reason(f.id), who, 2.3);
      await wait(2500);
      hud.focus(null);
      await walkTo(f, f.seat, 0.9);
      sitDown(f);
      f.mode = 'auto';
      const gone = leavers.filter((l) => l.when === wi);
      if (gone.length) await walkOut(gone, TXT.leaveAfter);
    }
    // 还坐着的街坊嚷一句
    const nb = seatsNow.neighbors.slice(0, r.right);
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
      await wait(800);
    }
    await wait(900);
    // 差一点：投反对的那位委员说一句人话
    if (r.remark) {
      beat = 'remark';
      const c = seatsNow.committee[Math.min(2, votes)];
      ui.say('remark', headOf(c, undefined, 2.3), TXT.remark[r.remark], null, 2.6);
      await wait(2700);
    }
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
    frameHall(false);
    for (const l of leavers.splice(0)) l.obj.removeFromParent();
    leaveKey = '';
    beat = '';
    running = false;
    sync();
  }
  g.on('s8/hearing', (ev) => {
    const r = ev.data as unknown as HearingResult;
    for (const f of r.favor) cast?.nudge(f.id, f.d, f.line);
    if (!r.present) void showResult(r);
  });

  // ── 签名板（左下）：集结期间一直在，签一个名多一行字迹 ──
  const sync = () => {
    const st = s();
    ui.board(st.phase === 'rally' && !running ? st.signed.length : null);
    syncSigns();
    syncSlotInteractions();
    syncStandIn();
    syncHall();
  };

  // ── 肯作证的人见了总监：转过来招呼一声、冒个心（每人每天一次；不标、不指路）──
  const waved = new Map<string, number>();
  const waveCheck = () => {
    const st = s();
    if (st.phase !== 'rally' || !cast || busy || running) return;
    const p0 = host.director.position;
    for (const b of cast.bound()) {
      if (isKid(b.kind) || personOf(b.id)?.role !== 'member') continue;
      if (st.pledged.includes(b.id) || declinedPledge.has(b.id) || waved.get(b.id) === day()) continue;
      if (cast.favor(b.id) < WIT_FAVOR) continue;
      if (b.obj.getWorldPosition(tmpV).distanceTo(p0) > 9) continue;
      waved.set(b.id, day());
      const head = new THREE.Vector3();
      b.obj.userData.lookAt?.(head.copy(p0).setY(p0.y + 1.6));
      setTimeout(() => b.obj.userData.lookAt?.(null), 4000);
      ui.say(`wave:${b.id}`, headOf(b.obj), pickOf(TXT.wave), whoFor(b.id), 3);
      kit.float(headOf(b.obj, undefined, 2.4)(), '♥', 'favor', ICON.heart);
      return;
    }
  };

  // ── 头顶标记：走注意力预算（host.attention，INTEG 在做）；没有就自己画，最多 3 个（最近的）──
  const attention = host.attention;
  const attKeys = new Set<string>();
  const showMarks = (list: { key: string; at: THREE.Vector3; icon: string }[]) => {
    if (!attention) {
      ui.marks(list);
      return;
    }
    const keep = new Set<string>();
    for (const m of list) {
      const k = `s8:${m.key}`;
      keep.add(k);
      attention.mark(k, m.at, m.icon, { priority: m.key.startsWith('slot:') || m.key === 'depot' ? 10 : 0 });
    }
    for (const k of attKeys) if (!keep.has(k)) attention.mark(k, null);
    attKeys.clear();
    for (const k of keep) attKeys.add(k);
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
    const p0 = host.director.position;
    nearAsk = st.phase === 'rally' && [...asks.values()].some((a) => askAt(a).distanceTo(p0) < 4.2);
    waveCheck();
    sync();
  });
  host.onFrame((dt) => {
    for (const L of lights) applyLight(L);
    // 静场：听证会那晚总监在大厅里（或者正在开会），屏幕上只许大厅自己的东西；刚静下来时开着的人物卡也收掉
    const dp = host.director.position;
    // 公共静场（host.hush，INTEG-2）：只放行 s8 的标记，别的玩法的转盘 / 特写 / 圆环 / 人物卡收掉
    if (host.hush(running || (hallOn && !!hall?.inside(dp.x, dp.z)), 's8')) cast?.close();
    if (hallOn) stepFriends(dt, false);
    const st = s();
    const marks: { key: string; at: THREE.Vector3; icon: string }[] = [];
    // 只有能签名的人头上有 !（签满了就没有了）；作证的人不标
    for (const [id, a] of asks)
      if (a.mode === 'sign') marks.push({ key: id, at: markAt(id, askAt(a), a.obj ? 2.5 : 2.2), icon: ICON.excl });
    if (st.phase === 'rally' && st.held === 0 && slotsLeft(st) > 0 && depotAt)
      marks.push({ key: 'depot', at: markAt('depot', depotAt, 1.9), icon: ICON.sign });
    if (st.phase === 'rally' && st.held > 0)
      for (const id of SLOT_IDS)
        if (!st.placed.includes(id))
          marks.push({ key: `slot:${id}`, at: markAt(`slot:${id}`, slotAt(id), 1.3), icon: ICON.sign });
    // 同屏最多 3 个（注意力预算），给最近的
    const p0 = host.director.position;
    marks.sort((a, b) => a.at.distanceToSquared(p0) - b.at.distanceToSquared(p0));
    marks.length = Math.min(marks.length, 3);
    showMarks(ui.gripping || running ? [] : marks);
    ui.frame();
  });

  // 读档：还在等回话的卡再出一次
  sync();
  if (s().phase === 'offer') setTimeout(() => showOffer(), 1500);
  tellRumor();

  // 调试 / 场景脚本：window.__rally
  (window as unknown as Record<string, unknown>).__rally = {
    s,
    slotAt: (id: SlotId) => slotAt(id).toArray(),
    depot: () => depotAt?.toArray() ?? null,
    hall: () => (hall ? { origin: hall.origin, podium: hall.podium, door: hall.door } : null),
    seats: () => (seats ? { friends: friends.size, neighbors: seats.neighbors.length } : null),
    /** 大厅两边：左边坐着的人（看得见的）、右边还坐着的街坊（烘好的 + 没走的） */
    sides: () => ({
      left: [...friends.values()].filter((f) => f.obj.visible && f.state === 'seated').length,
      right: tonight().right + leavers.filter((l) => l.obj.visible).length,
    }),
    tally: () => forecast(g),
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
