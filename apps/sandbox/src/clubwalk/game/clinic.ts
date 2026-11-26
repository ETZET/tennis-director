// S6 穿线台诊断 + 设施故障的演出（子代理 CLINIC）。状态和对错都在 clubsite/game/s6-clinic.ts；这里只演、只读、只调命令。
//
// 玩家看到的（docs/lab/2026-11-26-stier/clinic.md）：
//   穿线台在会所一层（特奥多拉的穿线窗口，商店街北边）。隔一阵来一位会员，站在窗口前，头上一个"！"泡（手肘疼！……）。
//   1. 走过去"说话"：他说哪儿不对、多久了（上方一行，带小人头），把拍子放在柜台上，回场上热身去了（东边青训场 / 红土场）。
//   2. 柜台上的拍子"看拍子"：磅数、线、握把、避震器、拍框（拇指区一张卡；左上的病历条记着）。
//   3. 想看他怎么打：走到他打球的场边"看他挥拍"（这一趟要走，别处这会儿没人管）。
//   4. 开方：在拍子或他身边按"开方" → 围着他的一圈图标（降磅、加磅、软线、硬线、避震器、握把、上课、理疗、交给戴尔）→ 一张卡写清代价 → 开。
//   对不对当下不知道：开对了第二天他来说好了（好感 +1、这几天来得勤）；开错了两天后他回来，更疼（好感 −2、退钱、朋友听说了）。
//   设施故障：发球机、记分牌、喷雾泵坏了，旁边一个橙锥桶 + 扳手泡；走过去"修" → 先看一眼（什么毛病）→ 三个修法转盘 → 修对 +20、修错 −40 还坏着。
//
// 人：来的会员是演员表里的真人（有名有姓的打网球会员），用自己建的 Q 版人按他的样子换装（clinic-kit.ts，临时办法，见那个文件顶上）。
import * as THREE from 'three';
import { SLOTS as COURT_SLOTS, PUMP } from '../../clubcourts/layout';
import { DOORS } from '../../clubhouse/layout';
import { CAST } from '../../clubsite/cast';
import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import * as S6 from '../../clubsite/game/s6-clinic';
import type { Who } from '../../clubsite/hud';
import type { Anchor } from '../../clubsite/play';
import { CLUBHOUSE } from '../../clubsite/world';
import { type ChartRow, mountChart } from './clinic-chart';
import { createClinicFx } from './clinic-fx';
import { FIX_ICON, REMEDY_ICON, registerClinicIcons } from './clinic-icons';
import { createClinicKit } from './clinic-kit';
import type { GameHost } from './host';

// ── 字（demo 先中文，集中在这里，以后进 i18n） ──────────────────────────────────
const TXT = {
  arrive: (n: string) => `${n}拿着拍子来穿线台`,
  back: (n: string) => `${n}回来了：更疼了`,
  bubble: { elbow: '手肘疼！', long: '球老出底线！', buzz: '拍子震手！', snap: '线又断了！' } as Record<
    S6.Symptom,
    string
  >,
  bubbleBack: '更疼了！',
  sym: { elbow: '手肘疼', long: '球老出底线', buzz: '拍子震手', snap: '线老断' } as Record<S6.Symptom, string>,
  ask: {
    week: '疼了一个礼拜',
    month: '疼快一个月了',
    newstr: '换了新线就这样',
    slow: '慢慢变成这样的',
    always: '一直都这样',
    sudden: '前天突然开始的',
    often: '两周断一回',
  } as Record<S6.AskClue, string>,
  askShort: {
    week: '一礼拜',
    month: '快一月',
    newstr: '换线后',
    slow: '慢慢的',
    always: '一直',
    sudden: '突然',
    often: '常断',
  } as Record<S6.AskClue, string>,
  swing: {
    ok: '挥得挺顺，看不出毛病',
    grip: '握拍捏得指节发白',
    wrist: '反手全靠手腕甩',
    guard: '反手不敢挥，一挥就皱眉',
    big: '拍头挥得飞快，刷得很猛',
    open: '拍面打开，托着打',
    frame: '老打在拍框上',
  } as Record<S6.SwingClue, string>,
  swingShort: {
    ok: '正常',
    grip: '捏死',
    wrist: '甩腕',
    guard: '不敢挥',
    big: '挥很猛',
    open: '拍面开',
    frame: '打框',
  } as Record<S6.SwingClue, string>,
  go: { court: '我去东边青训场热身', clay: '我去红土场热身' } as Record<Spot, string>,
  goShort: { court: '东场', clay: '红土' } as Record<Spot, string>,
  str: { poly: '硬线', multi: '软线' },
  wear: { new: '新', old: '打旧了', fray: '起毛', snapMid: '断在中间', snapEdge: '断在边上' },
  wearShort: { new: '新', old: '旧', fray: '起毛', snapMid: '中断', snapEdge: '边断' },
  lbs: (n: number, m: 'high' | 'low' | 'ok') => `${n} 磅${m === 'high' ? ' 偏紧' : m === 'low' ? ' 偏松' : ''}`,
  grip: { ok: '握把合手', small: '握把偏小' },
  damp: (on: boolean) => (on ? '避震器在' : '避震器没了'),
  frame: { ok: '拍框好的', scuffed: '拍框顶上磨花了' },
  rem: {
    lower: '降磅',
    raise: '加磅',
    soft: '换软线',
    poly: '换硬线',
    damp: '加避震器',
    grip: '加大握把',
    lesson: '去上课',
    physio: '去看理疗',
    hand: '交给戴尔',
  } as Record<string, string>,
  rx: '开方',
  fee: '收费',
  free: '复诊不收钱',
  later: '过一两天见分晓',
  handRows: ['不收钱', '不涨熟练', '好感不变'],
  handLeft: '戴尔今天接满了',
  think: '再想想',
  ok: '开方',
  handOk: '交给他',
  thanks: '好，我试试看',
  handBye: '那我去找戴尔',
  better: (n: string, s: string) => `${n}：${s}好了！`,
  giveUp: (n: string) => `${n}：再也不来穿线台了`,
  left: (n: string) => `${n}等不到人，走了`,
  repeat: (n: string) => `${n} · 复诊`,
  favor: '好感',
  refund: '退钱',
  gossip: '朋友听说了',
  prev: '上回',
  talk: '说话',
  look: '看拍子',
  watch: '看他挥拍',
  come: '来看我打！',
  tier: ['', '看拍子快了一倍', '老穿线手：穿线费涨了'],
  thing: { machine: '发球机', board: '记分牌', mist: '喷雾管' } as Record<S6.FaultThing, string>,
  faultBubble: { machine: '发球机坏了', board: '记分牌坏了', mist: '喷雾管漏了' } as Record<S6.FaultThing, string>,
  faultSee: {
    machine: { jam: '嗡嗡响，就是不出球', power: '一点声音都没有', wet: '吐一个停一下，球是湿的' },
    board: { breaker: '整块全黑', cable: '一半亮一半黑', wet: '数字乱跳，玻璃里有水汽' },
    mist: { joint: '接头一直在滴', crack: '管子侧面在呲水', pressure: '泵在尖叫，喷成了水柱' },
  } as Record<S6.FaultThing, Record<string, string>>,
  fix: {
    clear: '掏出卡住的球',
    plug: '插好电源',
    swap: '换一筐干球',
    breaker: '推上电闸',
    cable: '插紧线',
    dry: '拔电晾干',
    tighten: '拧紧接头',
    tape: '缠胶带',
    valve: '关小阀门',
  } as Record<S6.FixId, string>,
  fixLabel: (t: string) => `修${t}`,
  fixRight: '修对',
  fixWrong: '修错',
  fixGo: '修',
  fixOk: (t: string) => `${t}好了`,
  fixBad: (t: string) => `${t}更坏了！`,
  rackTitle: '拍子',
  seeMore: '再看看',
};

type Spot = 'court' | 'clay';
/**
 * 看挥拍的地方：东边青训场、远场红土的东头（围网里，靠东围网）；总监站在围网外面东边那条小路上看（两排场中间的步道被高围网挡着，看不见人）
 */
const SPOTS: Record<Spot, { at: [number, number]; yaw: number; stand: [number, number] }> = {
  court: { at: [31.6, 4.2], yaw: -Math.PI / 2, stand: [34.8, 4.2] },
  clay: { at: [31.6, 22.4], yaw: -Math.PI / 2, stand: [34.9, 22.4] },
};
/** 穿线窗口前（会员站的地方）、他从正门进来的路 */
const WIN: [number, number] = [-54.55, -22.8];
const IN_PATH: [number, number][] = [
  [DOORS.main.out[0] + 1.5, DOORS.main.out[1]],
  [DOORS.main.in[0], DOORS.main.in[1]],
  [-50.5, -21.6],
  [-53.9, -22.3],
  WIN,
];
/** 柜台（穿线师前面）上放拍子的地方（找不到柜台时用） */
const COUNTER: [number, number, number] = [-55.3, 1.02, -25.45];

const machineSlot = COURT_SLOTS.find((s) => s.id === 'ball-machine');
const boardSlot = COURT_SLOTS.find((s) => s.id === 'scoreboard');
const THING_AT: Record<S6.FaultThing, [number, number]> = {
  machine: [machineSlot?.x ?? 18.9, machineSlot?.z ?? 6.6],
  board: [boardSlot?.x ?? -11, boardSlot?.z ?? 17.25],
  mist: [PUMP[0], PUMP[1]],
};
const THING_SLOT: Record<S6.FaultThing, string> = {
  machine: 'slot:ball-machine',
  board: 'slot:scoreboard',
  mist: 'slot:mist-line',
};

const whoOf = (id: string): Who | null => {
  const p = CAST.get(id);
  if (!p) return null;
  const lk = p.look;
  return { name: p.name.split(' ')[0], hair: HAIR[lk.hair][1], skin: SKIN[lk.skin][0], shirt: CLOTH[lk.shirt][0] };
};
const nameZh = (id: string) => CAST.get(id)?.nameZh ?? id;
const spotOf = (id: string): Spot => {
  const p = CAST.get(id);
  const h = p?.homes.find((x) => S6.TENNIS_SCENES.includes(x.scene));
  return h?.scene === 'clubclay' ? 'clay' : 'court';
};

interface Walker {
  obj: THREE.Object3D;
  pts: [number, number][];
  i: number;
  ph: number;
  done?: () => void;
}

export function presentClinic(host: GameHost): void {
  registerClinicIcons();
  const { game: g, play, hud, kit } = host;
  S6.provideS6(g);
  const ck = createClinicKit(host.director, host.params);
  const fx = ck ? createClinicFx(ck) : null;
  const chart = mountChart(() => void openChartCard());

  // ── 场景里的东西（演出状态，不存档） ──
  let curN = 0;
  let win: THREE.Object3D | null = null; // 窗口前的会员
  let winBlock: (() => void) | null = null;
  let court: THREE.Object3D | null = null; // 场上热身的会员
  let courtBlock: (() => void) | null = null;
  let courtWho = '';
  let racket: THREE.Object3D | null = null;
  const walkers: Walker[] = [];
  const timers: { t: number; fn: () => void }[] = [];
  let swingPh = 0;
  let rxOpen = false;
  let faultBusy = false;
  let faultObjs: THREE.Object3D[] = [];
  let faultKey = '';
  const puffs: (THREE.Object3D & { userData: { age: number } })[] = [];
  const fresh = new Set<string>();
  /** 小物件建一次、以后复用（不越建越多） */
  const made = new Map<string, THREE.Object3D>();
  const once = (k: string, mk: () => THREE.Object3D) => {
    let o = made.get(k);
    if (!o) {
      o = mk();
      made.set(k, o);
    }
    return o;
  };

  const scene = host.scene;
  const later = (sec: number, fn: () => void) => timers.push({ t: sec, fn });
  // 上方一行一次只有一句：同一刻来好几句（天亮时"好了"+"来人了"）排着队，一句至少 2.6 秒
  const popQ: { text: string; icon: string | null; sec: number; who: Who | null }[] = [];
  let popT = 0;
  const say = (text: string, icon: string | null = null, sec = 2.6, who: Who | null = null) => {
    popQ.push({ text, icon, sec, who });
  };

  // 总监在会所里面（剖面）：外面的东西不画；在外面：会所里的不画
  const indoors = () => {
    const p = play.state();
    return p.x > CLUBHOUSE.x0 && p.x < CLUBHOUSE.x1 && p.z > CLUBHOUSE.z0 && p.z < CLUBHOUSE.z1;
  };
  const onFirst = () => play.state().y < 2;
  const insideHouse = (x: number, z: number) =>
    x > CLUBHOUSE.x0 && x < CLUBHOUSE.x1 && z > CLUBHOUSE.z0 && z < CLUBHOUSE.z1;

  function remove(o: THREE.Object3D | null) {
    if (!o) return;
    o.removeFromParent();
  }

  function walk(obj: THREE.Object3D, pts: [number, number][], done?: () => void) {
    for (let i = walkers.length - 1; i >= 0; i--) if (walkers[i].obj === obj) walkers.splice(i, 1);
    walkers.push({ obj, pts, i: 0, ph: 0, done });
  }

  // ── 来了一位 ──
  function spawnWin(v: S6.Visit) {
    if (!ck) return;
    const o = ck.person(v.who, 'win');
    if (!o) return;
    for (let i = walkers.length - 1; i >= 0; i--) if (walkers[i].obj === o) walkers.splice(i, 1);
    const [x, z] = IN_PATH[0];
    o.position.set(x, 0, z);
    scene.add(o);
    win = o;
    winBlock = play.blockPerson(o, 0.3);
    walk(o, IN_PATH.slice(1), () => {
      o.rotation.y = Math.PI;
      o.userData.pose?.('idle', 0);
      bubbleWin();
    });
  }
  function bubbleWin() {
    const v = S6.visit(g);
    if (!v || !win || v.seen.includes('ask')) {
      play.bubble('s6:pt', null);
      return;
    }
    const c = S6.caseOf(v);
    play.bubble('s6:pt', win, v.repeat ? TXT.bubbleBack : TXT.bubble[c.symptom]);
  }
  function sendWinAway() {
    const o = win;
    if (!o) return;
    win = null;
    play.bubble('s6:pt', null);
    winBlock?.();
    winBlock = null;
    const p = o.position;
    const path: [number, number][] = [[-53.9, -22.3], [-50.5, -21.6], [DOORS.main.in[0], DOORS.main.in[1]], IN_PATH[0]];
    // 从离他最近的那一段往外走
    let k = 0;
    let best = Infinity;
    path.forEach((q, i) => {
      const d = Math.hypot(q[0] - p.x, q[1] - p.z);
      if (d < best) {
        best = d;
        k = i;
      }
    });
    walk(o, path.slice(k), () => remove(o));
  }
  function spawnCourt(v: S6.Visit) {
    if (!ck || court) return;
    const o = ck.person(v.who, 'court');
    if (!o) return;
    const sp = SPOTS[spotOf(v.who)];
    o.position.set(sp.at[0], 0, sp.at[1]);
    o.rotation.y = sp.yaw;
    scene.add(o);
    court = o;
    courtWho = v.who;
    courtBlock = play.blockPerson(o, 0.3);
  }
  function dropCourt() {
    remove(court);
    courtBlock?.();
    court = null;
    courtBlock = null;
    courtWho = '';
    play.bubble('s6:ct', null);
  }
  let racketObj: THREE.Object3D | null = null;
  function placeRacket() {
    if (!fx || racket) return;
    racketObj ??= fx.racket();
    const r = racketObj;
    const counter = host.region('clubhouse')?.root.getObjectByName('slot:shop-string-counter');
    if (counter) {
      const b = new THREE.Box3().setFromObject(counter);
      r.position.set((b.min.x + b.max.x) / 2 + 0.15, b.max.y + 0.005, b.max.z - 0.25);
    } else r.position.set(...COUNTER);
    r.rotation.y = 0.5;
    scene.add(r);
    racket = r;
  }
  function dropRacket() {
    remove(racket);
    racket = null;
  }

  // ── 病历条 ──
  function chartRows(v: S6.Visit): ChartRow[] {
    const c = S6.caseOf(v);
    const rows: ChartRow[] = [];
    const f = (k: string) => fresh.has(`${v.n}:${k}`);
    if (v.repeat && v.prev) rows.push({ icon: REMEDY_ICON[v.prev], text: `${TXT.prev}✗`, tone: 'dim' });
    if (v.seen.includes('ask')) rows.push({ icon: 'talk', text: TXT.askShort[c.ask], fresh: f('ask') });
    if (v.seen.includes('racket')) {
      const r = v.facts;
      const m = S6.lbsMark(r.lbs);
      rows.push({
        icon: 's6-gauge',
        text: `${r.lbs}${m === 'high' ? '↑' : m === 'low' ? '↓' : ''}`,
        tone: m === 'ok' ? 'plain' : 'warn',
        fresh: f('racket'),
      });
      rows.push({
        icon: r.str === 'poly' ? 's6-poly' : 's6-soft',
        text: `${TXT.str[r.str][0]}·${TXT.wearShort[r.wear]}`,
        tone: r.wear === 'new' ? 'plain' : 'warn',
        fresh: f('racket'),
      });
      if (r.grip === 'small') rows.push({ icon: 's6-grip', text: '偏小', tone: 'warn', fresh: f('racket') });
      if (!r.damp) rows.push({ icon: 's6-damp', text: '没了', tone: 'warn', fresh: f('racket') });
      if (r.frame === 'scuffed') rows.push({ icon: 'racket', text: '框磨花', tone: 'warn', fresh: f('racket') });
    }
    if (v.seen.includes('swing')) {
      rows.push({
        icon: 's6-eye',
        text: TXT.swingShort[c.swing],
        tone: c.swing === 'ok' ? 'plain' : 'warn',
        fresh: f('swing'),
      });
    } else if (v.where === 'court') rows.push({ icon: 'map', text: TXT.goShort[spotOf(v.who)], tone: 'dim' });
    return rows;
  }
  function refreshChart() {
    const v = S6.visit(g);
    if (!v || (!v.seen.includes('ask') && !v.repeat)) {
      chart.hide();
      return;
    }
    const c = S6.caseOf(v);
    chart.set(whoOf(v.who), `${v.who}`, `s6-${c.symptom}`, chartRows(v));
  }
  function markFresh(v: S6.Visit, k: string) {
    fresh.add(`${v.n}:${k}`);
    later(2.4, () => {
      fresh.delete(`${v.n}:${k}`);
      refreshChart();
    });
  }
  async function openChartCard() {
    const v = S6.visit(g);
    if (!v) return;
    const c = S6.caseOf(v);
    const rows: { icon: string; text: string }[] = [];
    if (v.repeat && v.prev) rows.push({ icon: REMEDY_ICON[v.prev], text: `${TXT.prev}：${TXT.rem[v.prev]}（不对）` });
    if (v.seen.includes('ask')) rows.push({ icon: 'talk', text: TXT.ask[c.ask] });
    if (v.seen.includes('racket')) rows.push(...racketRows(v.facts));
    if (v.seen.includes('swing')) rows.push({ icon: 's6-eye', text: TXT.swing[c.swing] });
    await kit.card({ icon: `s6-${c.symptom}`, title: `${nameZh(v.who)} · ${TXT.sym[c.symptom]}`, rows, sec: 8 });
  }
  function racketRows(r: S6.RacketFacts) {
    return [
      { icon: 's6-gauge', text: TXT.lbs(r.lbs, S6.lbsMark(r.lbs)) },
      { icon: r.str === 'poly' ? 's6-poly' : 's6-soft', text: `${TXT.str[r.str]} · ${TXT.wear[r.wear]}` },
      { icon: 's6-grip', text: TXT.grip[r.grip] },
      { icon: 's6-damp', text: TXT.damp(r.damp) },
      { icon: 'racket', text: TXT.frame[r.frame] },
    ];
  }

  // ── 查 ──
  async function talk() {
    const v = S6.visit(g);
    if (!v || v.where !== 'window' || !win) return;
    const c = S6.caseOf(v);
    const who = whoOf(v.who);
    if (v.repeat && !v.seen.includes('ask')) {
      const p = CAST.get(v.who);
      const gossip =
        p?.ties.filter((t) => t.kind === 'friend' || t.kind === 'partner' || t.kind === 'family').length ?? 0;
      const fee = S6.FEE[v.prev ?? 'lower'];
      await kit.card({
        icon: `s6-${c.symptom}`,
        title: TXT.repeat(nameZh(v.who)),
        rows: [
          { icon: v.prev ? REMEDY_ICON[v.prev] : 'racket', text: `${TXT.prev}：${TXT.rem[v.prev ?? 'lower']}` },
          { icon: 's6-heart', text: TXT.favor, value: S6.FAVOR.comeback },
          ...(fee ? [{ icon: 'coin', text: TXT.refund, value: -fee }] : []),
          ...(gossip ? [{ icon: 'roster', text: TXT.gossip, value: `×${gossip}` }] : []),
        ],
        buttons: [{ id: 'ok', label: TXT.seeMore, primary: true }],
      });
    }
    S6.probe(g, 'ask');
    markFresh(v, 'ask');
    say(`${TXT.sym[c.symptom]}，${TXT.ask[c.ask]}`, null, 3.4, who);
    bubbleWin();
    refreshChart();
    // 把拍子放在柜台上，回场上热身
    win.userData.setProp?.(null);
    placeRacket();
    later(2.6, () => {
      const vv = S6.visit(g);
      if (!vv || vv.n !== v.n) return;
      S6.toCourt(g);
      say(TXT.go[spotOf(v.who)], 'map', 2.6, who);
      refreshChart();
    });
  }

  function lookRacket() {
    const v = S6.visit(g);
    if (!v || !racket) return;
    const r = racket;
    const dur = g.st<S6.S6State>('s6').tier >= 1 ? 1.2 : 2.4;
    play.busy({
      name: 's6-look',
      dur,
      pose: 'pickup',
      loop: true,
      face: r.position.clone(),
      tick: (k) => kit.ring('s6', r, k),
      end: () => {
        kit.ring('s6', null);
        const vv = S6.visit(g);
        if (!vv || vv.n !== v.n) return;
        S6.probe(g, 'racket');
        markFresh(vv, 'racket');
        refreshChart();
        void kit.card({
          icon: 'racket',
          title: `${nameZh(vv.who)}的${TXT.rackTitle}`,
          rows: racketRows(vv.facts),
          sec: 6,
        });
      },
    });
  }

  function watchSwing() {
    const v = S6.visit(g);
    const o = court;
    if (!v || !o) return;
    play.busy({
      name: 's6-watch',
      dur: 3.2,
      pose: 'idle',
      face: o.position.clone(),
      tick: (k) => kit.ring('s6', o, k),
      end: () => {
        kit.ring('s6', null);
        const vv = S6.visit(g);
        if (!vv || vv.n !== v.n) return;
        S6.probe(g, 'swing');
        markFresh(vv, 'swing');
        play.bubble('s6:ct', null);
        refreshChart();
        say(TXT.swing[S6.caseOf(vv).swing], 's6-eye', 3.4, whoOf(vv.who));
      },
    });
  }

  // ── 开方 ──
  async function openRx(anchor: Anchor) {
    if (rxOpen) return;
    const v = S6.visit(g);
    if (!v) return;
    rxOpen = true;
    try {
      const s = g.st<S6.S6State>('s6');
      const opts = S6.REMEDIES.map((r) => ({ id: r, icon: REMEDY_ICON[r], label: TXT.rem[r] }));
      if (S6.canHandoff(g)) opts.push({ id: 'hand' as S6.Remedy, icon: 'hand', label: TXT.rem.hand });
      const picked = await kit.wheel(anchor, opts, { title: TXT.rx });
      const id = picked?.[0];
      if (!id) return;
      const vv = S6.visit(g);
      if (!vv || vv.n !== v.n) return;
      const isHand = id === 'hand';
      const fee = isHand || vv.repeat ? 0 : S6.feeOf(id as S6.Remedy, s.tier);
      const rows = isHand
        ? [
            { icon: 'coin', text: TXT.handRows[0], value: 0 },
            { icon: 's6-gauge', text: TXT.handRows[1] },
            { icon: 's6-heart', text: TXT.handRows[2] },
          ]
        : [
            vv.repeat ? { icon: 'coin', text: TXT.free } : { icon: 'coin', text: TXT.fee, value: fee },
            { icon: 'cal', text: TXT.later },
          ];
      const ok = await kit.card({
        icon: REMEDY_ICON[id],
        title: `${TXT.rem[id]} · ${nameZh(vv.who)}`,
        rows,
        buttons: [
          { id: 'back', label: TXT.think },
          { id: 'ok', label: isHand ? TXT.handOk : TXT.ok, primary: true },
        ],
      });
      if (ok !== 'ok') return;
      const who = whoOf(vv.who);
      if (isHand) {
        if (S6.handoff(g)) say(TXT.handBye, 'hand', 2.6, who);
      } else {
        const r = S6.prescribe(g, id as S6.Remedy);
        if (r?.fee) kit.float(anchor, `+${r.fee}`, 'coin', 'coin');
        say(TXT.thanks, REMEDY_ICON[id], 2.4, who);
      }
    } finally {
      rxOpen = false;
    }
  }

  // ── 互动点（每个点一个自己的向量：play 会拿着 at() 的返回值） ──
  const vPt = new THREE.Vector3();
  const vRk = new THREE.Vector3();
  const vCt = new THREE.Vector3();
  const vFix = new THREE.Vector3();
  play.add({
    id: 's6:pt',
    at: () => (win ? win.getWorldPosition(vPt).setY(1.2) : vPt.set(WIN[0], -50, WIN[1])),
    radius: 1.8,
    priority: 3,
    label: () => {
      const v = S6.visit(g);
      return v && win && v.where === 'window' && !v.seen.includes('ask') && !walkers.some((w) => w.obj === win)
        ? TXT.talk
        : '';
    },
    onUse: () => void talk(),
  });
  play.add({
    id: 's6:rk',
    at: () => (racket ? racket.getWorldPosition(vRk) : vRk.set(COUNTER[0], -50, COUNTER[2])),
    radius: 2.9,
    priority: 2,
    stand: () => [racket ? racket.position.x : COUNTER[0], -23.25],
    label: () => {
      const v = S6.visit(g);
      if (!v || !racket) return '';
      return v.seen.includes('racket') ? TXT.rx : TXT.look;
    },
    onUse: () => {
      const v = S6.visit(g);
      if (!v || !racket) return;
      if (v.seen.includes('racket')) void openRx(racket);
      else lookRacket();
    },
  });
  play.add({
    id: 's6:ct',
    at: () => (court ? court.getWorldPosition(vCt).setY(1.2) : vCt.set(0, -50, 0)),
    radius: 4.6,
    priority: 3,
    stand: () => {
      const v = S6.visit(g);
      return v ? SPOTS[spotOf(v.who)].stand : null;
    },
    label: () => {
      const v = S6.visit(g);
      if (!v || !court || courtWho !== v.who || v.where !== 'court') return '';
      return v.seen.includes('swing') ? TXT.rx : TXT.watch;
    },
    onUse: () => {
      const v = S6.visit(g);
      if (!v || !court) return;
      if (v.seen.includes('swing')) void openRx(court);
      else watchSwing();
    },
  });

  // ── 设施故障 ──
  const thingPos = (t: S6.FaultThing) => {
    const [x, z] = THING_AT[t];
    return new THREE.Vector3(x, 1.2, z);
  };
  play.add({
    id: 's6:fix',
    at: () => {
      const f = S6.fault(g);
      return f ? vFix.copy(thingPos(f.thing)) : vFix.set(0, -50, 0);
    },
    radius: 2.2,
    priority: 4,
    label: () => {
      const f = S6.fault(g);
      return f && !faultBusy ? TXT.fixLabel(TXT.thing[f.thing]) : '';
    },
    onUse: () => void fixFlow(),
  });
  async function fixFlow() {
    const f = S6.fault(g);
    if (!f || faultBusy) return;
    faultBusy = true;
    const pos = thingPos(f.thing);
    try {
      if (!f.looked) {
        await new Promise<void>((res) =>
          play.busy({
            name: 's6-see',
            dur: 1.6,
            pose: 'pickup',
            loop: true,
            face: pos.clone(),
            tick: (k) => kit.ring('s6f', pos, k),
            end: () => {
              kit.ring('s6f', null);
              res();
            },
          }),
        );
        S6.lookFault(g);
      }
      const ff = S6.fault(g);
      if (!ff) return;
      const see = TXT.faultSee[ff.thing][ff.cause] ?? '';
      say(see, `s6-${ff.thing}`, 3.4);
      play.bubble('s6:fault', pos, `${see}，坏了`);
      const opts = S6.FIXES_OF[ff.thing].map((x) => ({ id: x, icon: FIX_ICON[x], label: TXT.fix[x] }));
      const picked = await kit.wheel(pos, opts, { title: TXT.fixLabel(TXT.thing[ff.thing]) });
      const id = picked?.[0] as S6.FixId | undefined;
      if (!id) return;
      const ok = await kit.card({
        icon: FIX_ICON[id],
        title: `${TXT.fix[id]} · ${TXT.thing[ff.thing]}`,
        rows: [
          { icon: `s6-${ff.thing}`, text: see },
          { icon: 'coin', text: TXT.fixRight, value: S6.FIX_GAIN },
          { icon: 'coin', text: TXT.fixWrong, value: -S6.BOTCH_COST },
        ],
        buttons: [
          { id: 'back', label: TXT.think },
          { id: 'ok', label: TXT.fixGo, primary: true },
        ],
      });
      if (ok !== 'ok') return;
      await new Promise<void>((res) =>
        play.busy({
          name: 's6-fix',
          dur: 1.8,
          pose: 'pickup',
          loop: true,
          face: pos.clone(),
          tick: (k) => kit.ring('s6f', pos, k),
          end: () => {
            kit.ring('s6f', null);
            res();
          },
        }),
      );
      const r = S6.fixFault(g, id);
      if (!r) return;
      if (r.right) {
        kit.float(pos, `+${r.cash}`, 'coin', 'coin');
        say(TXT.fixOk(TXT.thing[r.thing]), 'wrench', 2.6);
      } else {
        kit.float(pos, `${r.cash}`, 'loss', 'coin');
        say(TXT.fixBad(TXT.thing[r.thing]), 'wrench', 2.6);
        if (fx) {
          const p = fx.puff();
          p.position.copy(pos);
          scene.add(p);
          puffs.push(p);
        }
      }
    } finally {
      faultBusy = false;
    }
  }
  function syncFault() {
    const f = S6.fault(g);
    const key = f ? `${f.thing}:${f.cause}:${f.botched}` : '';
    if (key === faultKey) return;
    const thingChanged = !f || !faultKey.startsWith(`${f.thing}:${f.cause}:`);
    faultKey = key;
    if (thingChanged) {
      for (const o of faultObjs) remove(o);
      faultObjs = [];
      play.bubble('s6:fault', null);
    }
    if (!f || !fx || !thingChanged) return;
    const [x, z] = THING_AT[f.thing];
    const cone = once('cone', () => fx.cone());
    cone.position.set(x + 0.9, 0, z + 0.55);
    faultObjs.push(cone);
    const slot = host.region('clubcourts')?.root.getObjectByName(THING_SLOT[f.thing]);
    const b = slot ? new THREE.Box3().setFromObject(slot) : null;
    if (f.thing === 'machine') {
      const ball = once('ball', () => fx.stuckBall());
      // 发球机嘴朝西（对着打球的少年）
      ball.position.set(b ? b.min.x + 0.02 : x - 0.4, b ? b.min.y + (b.max.y - b.min.y) * 0.62 : 0.6, z);
      faultObjs.push(ball);
    } else if (f.thing === 'board') {
      const w = b ? (b.max.x - b.min.x) * 0.86 : 1.4;
      const h = b ? (b.max.y - b.min.y) * 0.42 : 0.7;
      const p = once('panel', () => fx.darkPanel(1, 1));
      p.scale.set(w, h, 1);
      p.position.set(x, b ? b.max.y - h * 0.5 - (b.max.y - b.min.y) * 0.06 : 1.7, b ? b.max.z + 0.02 : z + 0.12);
      faultObjs.push(p);
    } else {
      const pd = once('puddle', () => fx.puddle(0.55));
      pd.position.x = x + 0.2;
      pd.position.z = z + 0.75;
      faultObjs.push(pd);
    }
    for (const o of faultObjs) scene.add(o);
    play.bubble('s6:fault', thingPos(f.thing), TXT.faultBubble[f.thing]);
  }

  // ── 事件 → 好感、上方一行、浮动数字 ──
  g.on('s6/arrive', (ev) => {
    const who = ev.data?.who as string;
    if (ev.data?.repeat) return;
    say(TXT.arrive(nameZh(who)), 'racket', 3);
  });
  g.on('s6/advice', (ev) => {
    host.cast?.nudge(ev.data?.who as string, ev.data?.favor as number, '总监在穿线台帮他看了拍子');
  });
  g.on('s6/better', (ev) => {
    const who = ev.data?.who as string;
    const c = S6.CASE_BY_ID[ev.data?.case as string];
    const fav = ev.data?.favor as number;
    host.cast?.nudge(who, fav, `穿线台开的方子管用，${c ? TXT.sym[c.symptom] : ''}好了`);
    say(TXT.better(nameZh(who), c ? TXT.sym[c.symptom] : ''), 's6-heart', 3.2);
    const o = host.cast?.objOf(who);
    if (o) kit.float(o, `+${fav}`, 'favor', 's6-heart');
  });
  g.on('s6/comeback', (ev) => {
    const who = ev.data?.who as string;
    const fav = ev.data?.favor as number;
    host.cast?.nudge(who, fav, ev.data?.giveUp ? '穿线台又开错了，再也不去了' : '穿线台开的方子不对，更疼了');
    for (const id of (ev.data?.gossip as string[]) ?? [])
      host.cast?.nudge(id, S6.FAVOR.gossip, `听说${nameZh(who)}在穿线台吃了亏`);
    say(ev.data?.giveUp ? TXT.giveUp(nameZh(who)) : TXT.back(nameZh(who)), 's6-heart', 3.4);
  });
  g.on('s6/left', (ev) => {
    const who = ev.data?.who as string;
    host.cast?.nudge(who, ev.data?.favor as number, '在穿线台等了半天没人管');
    say(TXT.left(nameZh(who)), null, 2.6);
  });
  g.on('s6/tier', (ev) => {
    const t = ev.data?.tier as number;
    kit.stamp('s6-gauge', TXT.tier[t] ?? '');
  });
  g.on('s6/fault', (ev) => {
    const t = ev.data?.thing as S6.FaultThing;
    say(TXT.faultBubble[t], 'wrench', 3);
  });

  // ── 每步：对上状态、走路、挥拍、显隐 ──
  host.onStep((dt) => {
    popT -= dt;
    if (popT <= 0 && popQ.length) {
      const q = popQ.shift();
      if (q) {
        hud.pop(q.text, q.icon as never, q.sec, q.who);
        popT = Math.max(2.6, q.sec * 0.8);
      }
    }
    for (let i = timers.length - 1; i >= 0; i--) {
      timers[i].t -= dt;
      if (timers[i].t <= 0) {
        const fn = timers[i].fn;
        timers.splice(i, 1);
        fn();
      }
    }
    const v = S6.visit(g);
    if (v && v.n !== curN) {
      // 换人：上一位还在的送走
      sendWinAway();
      dropRacket();
      if (court && courtWho !== v.who) dropCourt();
      curN = v.n;
      if (v.where === 'window') spawnWin(v);
      refreshChart();
    }
    if (v && v.where === 'court') {
      if (win) sendWinAway();
      if (!court) spawnCourt(v);
      if (court && !v.seen.includes('swing') && !play.state().busy) play.bubble('s6:ct', court, TXT.come);
    }
    if (!v && curN) {
      // 看完了（开了方 / 交出去 / 走了）
      curN = 0;
      sendWinAway();
      dropRacket();
      chart.hide();
      play.bubble('s6:ct', null);
    }
    // 场上的人：没病人以后，总监走远了（或进了会所）就收掉
    if (court && (!v || courtWho !== v.who)) {
      const p = play.state();
      if (indoors() || Math.hypot(p.x - court.position.x, p.z - court.position.z) > 30) dropCourt();
    }
    // 走路
    for (let i = walkers.length - 1; i >= 0; i--) {
      const w = walkers[i];
      const tgt = w.pts[w.i];
      if (!tgt) {
        walkers.splice(i, 1);
        w.done?.();
        continue;
      }
      const dx = tgt[0] - w.obj.position.x;
      const dz = tgt[1] - w.obj.position.z;
      const d = Math.hypot(dx, dz);
      const step = 1.3 * dt;
      if (d <= step) {
        w.obj.position.x = tgt[0];
        w.obj.position.z = tgt[1];
        w.i++;
      } else {
        w.obj.position.x += (dx / d) * step;
        w.obj.position.z += (dz / d) * step;
        w.obj.rotation.y = Math.atan2(dx, dz);
      }
      w.ph = (w.ph + dt / 0.9) % 1;
      w.obj.userData.pose?.('walk', w.ph);
    }
    // 场上热身：正手、反手轮着挥（每 1.1 秒一拍，中间停半拍）
    if (court) {
      swingPh += dt / 1.6;
      const k = swingPh % 2;
      const pose = k < 1 ? 'forehand' : 'backhand';
      court.userData.pose?.(pose, Math.min(1, (k % 1) * 1.45));
    }
    // 显隐：会所里的只在总监在会所一层时画；外面的只在总监在外面时画
    const inn = indoors();
    if (win) win.visible = inn && onFirst() && insideHouse(win.position.x, win.position.z);
    if (racket) racket.visible = inn && onFirst();
    if (court) court.visible = !inn;
    for (const o of faultObjs) o.visible = !inn;
    syncFault();
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.userData.age += dt;
      p.position.y += dt * 0.5;
      p.scale.setScalar(1 + p.userData.age * 0.6);
      p.visible = !inn;
      if (p.userData.age > 1.8) {
        remove(p);
        puffs.splice(i, 1);
      }
    }
  });

  // 调试钩子（场景脚本用）
  (window as unknown as Record<string, unknown>).__s6 = {
    S6,
    spawn: (who?: string, kase?: string) => S6.spawnVisit(g, { who, case: kase }),
    breakThing: (thing?: S6.FaultThing, cause?: string) => S6.breakThing(g, thing, cause),
    state: () => g.st<S6.S6State>('s6'),
    pos: () => ({
      win: win ? [win.position.x, win.position.z] : null,
      court: court ? [court.position.x, court.position.z] : null,
      racket: racket ? [racket.position.x, racket.position.z] : null,
      spot: (() => {
        const v = S6.visit(g);
        return v ? SPOTS[spotOf(v.who)] : null;
      })(),
      thing: (() => {
        const f = S6.fault(g);
        return f ? THING_AT[f.thing] : null;
      })(),
    }),
  };
}
