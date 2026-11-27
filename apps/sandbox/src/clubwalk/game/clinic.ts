// S6 穿线台诊断 + 设施故障的演出（子代理 CLINIC）。状态和对错都在 clubsite/game/s6-clinic.ts；这里只演、只读、只调命令。
//
// 玩家看到的（docs/lab/2026-11-26-stier/clinic.md，第 3 版）：
//   穿线台在会所一层（商店街北边特奥多拉的穿线间）。隔一阵来一位会员，走进穿线间、站在拍子架旁边等；头上钉着一个金色小圆牌（症状图标），
//   人在画面外时小圆牌贴在画面边上，指着穿线台的方向。
//   1. 说话：他说哪儿不对、多久了，把拍子放在拍子架上，回场上热身去了（东边青训场 / 红土场）。
//   2. 看拍子：几磅、什么线、新旧、握把几号、避震器、拍框。只给事实，不说"偏紧"。
//   3. 看他挥拍：走到他打球的场边，按着看三秒。你一走开，窗口很快可能又来一位，头上一个耐心环，等不及就走。
//   4. 开方：在拍子边（小按钮，不看也能开）或他身边按"开方" → 一圈方子 → 确认卡上只写收多少钱 → 开。
//   对不对当下不知道。见分晓以后（他第二天来说好了、两天后疼着回来、戴尔回话）特奥多拉 / 戴尔说一句经验，写在穿线间墙上的小黑板上，
//   点黑板看攒下的几条。没有任何地方写好感、声望的加减。
//   设施故障：发球机、记分牌、喷雾泵坏了，旁边橙锥桶 + 头顶红圆牌；走过去"修" → 看一眼（两种毛病看着一样）→ 细看（花三秒）或直接修
//   → 三个修法转盘 → 修对了小黑板上记一条；修错了还坏着、冒烟，零件要等半小时。
//
// 公共设施（INTEG 在做）：host.attention / host.visits / cast.learn 有就用，没有就退回自己画（kit.mark、上方一行、人在穿线窗口等你）。
import * as THREE from 'three';
import { SLOTS as COURT_SLOTS, PUMP } from '../../clubcourts/layout';
import { DOORS } from '../../clubhouse/layout';
import { CAST } from '../../clubsite/cast';
import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import * as S6 from '../../clubsite/game/s6-clinic';
import type { KitCard, KitRow, Tone, Who } from '../../clubsite/hud';
import type { Anchor } from '../../clubsite/play';
import { CLUBHOUSE } from '../../clubsite/world';
import { type ChartCell, mountChart } from './clinic-chart';
import { createClinicFx } from './clinic-fx';
import { FIX_ICON, REMEDY_ICON, registerClinicIcons } from './clinic-icons';
import { createClinicKit } from './clinic-kit';
import type { GameHost } from './host';

// ── 字（demo 先中文，集中在这里，以后进 i18n）。只写看到、量到、听到的事实；结论（偏紧、握死、该怎么开）一律不写 ──
const TXT = {
  arrive: (n: string) => `${n}在会所穿线台等你`,
  queue: (n: string) => `又来一位：${n}在穿线窗口等`,
  back: (n: string) => `${n}回来了`,
  sym: { elbow: '手肘疼', long: '球老出底线', buzz: '拍子震手', snap: '线老断' } as Record<S6.Symptom, string>,
  ask: {
    week: '疼了一个礼拜',
    month: '疼快一个月了',
    recent: '最近才这样的',
    sudden: '前天突然开始的',
    while: '有一阵子了',
    practice: '最近练得多',
    fresh: '刚穿的线就断了',
  } as Record<S6.AskClue, string>,
  askShort: {
    week: '1周',
    month: '1月',
    recent: '最近',
    sudden: '突然',
    while: '一阵',
    practice: '练多',
    fresh: '刚穿',
  } as Record<S6.AskClue, string>,
  swing: {
    shake: '打完一拍就甩甩手腕',
    clench: '指节都捏白了',
    float: '球一出拍就往上飘',
    brush: '拍头很快，刷得很猛',
    ok: '挥得挺顺',
    frame: '老擦在拍框上，声音发闷',
  } as Record<S6.SwingClue, string>,
  swingShort: {
    shake: '甩腕',
    clench: '指白',
    float: '球飘',
    brush: '拍快',
    ok: '顺',
    frame: '擦框',
  } as Record<S6.SwingClue, string>,
  go: { court: '我去东边青训场热身', clay: '我去红土场热身' } as Record<Spot, string>,
  goShort: { court: '东场', clay: '红土' } as Record<Spot, string>,
  str: { poly: '硬线', multi: '软线' },
  wear: { new: '新的', old: '发灰', fray: '起毛', snapMid: '断在中间', snapEdge: '断在边上' },
  wearShort: { new: '新', old: '灰', fray: '毛', snapMid: '中断', snapEdge: '边断' },
  gripNo: (g: 'ok' | 'small') => (g === 'small' ? 2 : 3),
  frame: { ok: '框干净', scuffed: '框顶磨花' },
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
  remX: (r: string) => `上回开过：${r}`,
  rx: '开方',
  handRow: '占戴尔一节课',
  think: '再想想',
  ok: '开方',
  handOk: '交给他',
  thanks: '好，我试试看',
  handBye: '那我去找戴尔',
  better: (s: string) => `${s}好了！谢谢你`,
  dale: (n: string, cause: string) => `${n}是${cause}`,
  giveUp: (n: string) => `${n}：再也不来穿线台了`,
  left: (n: string) => `${n}等不及，走了`,
  repeat: (n: string) => `${n} · 复诊`,
  refund: '退钱',
  prev: '上回',
  really: '其实是',
  missed: (ps: string[]) => (ps.length ? `上回没${ps.join('、')}` : '上回三样都查了'),
  probeName: { ask: '问', racket: '看拍子', swing: '看挥拍' } as Record<S6.Probe, string>,
  talk: '说话',
  look: '看拍子',
  watch: '看他挥拍',
  tier: ['', '看拍子快了一倍', '老穿线手：穿线费涨了'],
  board: '看黑板',
  boardTitle: '小黑板',
  boardEmpty: '还没写什么',
  noted: (t: string) => `记下了：${t}`,
  thing: { machine: '发球机', board: '记分牌', mist: '喷雾管' } as Record<S6.FaultThing, string>,
  sign: {
    hum: '嗡嗡响，就是不出球',
    dead: '一点声音都没有',
    black: '整块全黑',
    flicker: '数字乱跳',
    puddle: '地上一摊水',
    shriek: '泵在尖叫',
  } as Record<string, string>,
  /** 细看看到的（现象，不是修法） */
  cause: {
    machine: { jam: '出球轮卡着不转', wet: '筐里的球摸着潮', power: '指示灯也不亮' },
    board: { breaker: '电箱里一个开关朝下', cable: '拍一下背后，闪了一下', wet: '玻璃里一层雾' },
    mist: { joint: '水从接头一圈渗出来', crack: '水从管子中间往外滋', pressure: '压力表指针在红区' },
  } as Record<S6.FaultThing, Record<string, string>>,
  fix: {
    clear: '掏球',
    plug: '插电源',
    swap: '换一筐球',
    breaker: '推电闸',
    cable: '插紧线',
    dry: '拔电晾干',
    tighten: '拧紧接头',
    tape: '缠胶带',
    valve: '关小阀门',
  } as Record<S6.FixId, string>,
  fixLabel: (t: string) => `修${t}`,
  deep: '细看',
  deepGive: '3 秒',
  direct: '直接修',
  fixGo: '修',
  fixOk: (t: string) => `${t}好了`,
  fixBad: (t: string) => `${t}更坏了！零件得等一会儿`,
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
/**
 * 穿线间（会所一层 x −57.5…−54、z −40…−24，门在西头 x −56.9）：会员走进门，站在拍子架西边等（安静，不和窗口外逛街的人挤）；
 * 窗口再来一位的，站在穿线间门口的商店街上等。
 */
const WAIT: [number, number] = [-56.55, -30.4];
const QSPOT: [number, number] = [-56.4, -22.5];
const HALL: [number, number][] = [
  [DOORS.main.out[0] + 1.5, DOORS.main.out[1]],
  [DOORS.main.in[0], DOORS.main.in[1]],
  [-50.5, -21.8],
  [-56.2, -22.8],
];
const ROOM: [number, number][] = [[-56.9, -23.4], [-56.9, -25.1], [-56.6, -27.8], WAIT];
/** 拍子架（放拍子；找不到架子时用） */
const RACK: [number, number, number] = [-54.8, 1.2, -29.6];
/** 小黑板：挂在穿线间东墙上（拍子架和试挥垫之间），板面朝西；总监站在它西边看 */
const BOARD: [number, number, number] = [-54.14, 1.35, -32.3];
const BOARD_STAND: [number, number] = [-55.35, -32.3];
/** 开对了的人第二天来道谢：站在穿线间门口的商店街上（和窗口排队的错开一点） */
const THANK: [number, number] = [-55.4, -22.4];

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
const insideHouse = (x: number, z: number) =>
  x > CLUBHOUSE.x0 && x < CLUBHOUSE.x1 && z > CLUBHOUSE.z0 && z < CLUBHOUSE.z1;

interface Walker {
  obj: THREE.Object3D;
  pts: [number, number][];
  i: number;
  ph: number;
  done?: () => void;
  /** 一瘸一拐（开错了回来更疼的人） */
  limp?: boolean;
}

/**
 * INTEG 正在做的公共设施（review-2 第四节）：有就用，没有就退回自己画。形状照 README 第四节的说法，宽松地接。
 *   attention.mark：头顶标记走注意力预算；visits.push：有人来找总监（一次一个）；cast.learn：人物卡上攒下的认识
 */
interface IntegHost {
  attention?: { mark(key: string, at: Anchor | null, icon?: string, tone?: Tone): void };
  visits?: { push(v: { who: string; f: string; card?: KitCard; line?: string }): unknown };
}
type LearnCast = { learn?: (id: string, icon: string, text: string) => void };

export function presentClinic(host: GameHost): void {
  registerClinicIcons();
  const { game: g, play, hud, kit } = host;
  const integ = host as GameHost & IntegHost;
  /** 头顶标记：有注意力预算走预算，没有自己画 */
  const mark = (key: string, at: Anchor | null, icon?: string, tone?: Tone) =>
    integ.attention ? integ.attention.mark(key, at, icon, tone) : kit.mark(key, at, icon, tone);
  const learnCast = (id: string, icon: string, text: string) =>
    (host.cast as (typeof host.cast & LearnCast) | null)?.learn?.(id, icon, text);
  const ck = createClinicKit(host);
  const fx = ck ? createClinicFx(ck) : null;
  const chart = mountChart(() => void openChartCard());
  const st = () => g.st<S6.S6State>('s6');

  // ── 场景里的东西（演出状态，不存档） ──
  let curN = 0;
  let win: THREE.Object3D | null = null; // 穿线间里的会员
  let winBlock: (() => void) | null = null;
  let queued: THREE.Object3D | null = null; // 门口等着的下一位
  let queuedWho = '';
  let court: THREE.Object3D | null = null; // 场上热身的会员
  let courtBlock: (() => void) | null = null;
  let courtWho = '';
  let racket: THREE.Object3D | null = null;
  let racketObj: THREE.Object3D | null = null;
  const walkers: Walker[] = [];
  const timers: { t: number; fn: () => void }[] = [];
  let swingPh = 0;
  let rxOpen = false;
  let faultBusy = false;
  let faultObjs: THREE.Object3D[] = [];
  let faultKey = '';
  const puffs: (THREE.Object3D & { userData: { age: number } })[] = [];
  const fresh = new Set<string>();
  const liked = new Set<string>();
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
  // 上方一行一次只有一句：同一刻来好几句排着队，一句至少 2.6 秒
  const popQ: { text: string; icon: string | null; sec: number; who: Who | null }[] = [];
  let popT = 0;
  const say = (text: string, icon: string | null = null, sec = 2.6, who: Who | null = null) => {
    popQ.push({ text, icon, sec, who });
  };

  // 总监在会所里面（剖面）：外面的东西不画；在外面：会所里的不画
  const indoors = () => {
    const p = play.state();
    return insideHouse(p.x, p.z);
  };
  const onFirst = () => play.state().y < 2;
  const remove = (o: THREE.Object3D | null) => o?.removeFromParent();
  const headPt = (o: THREE.Object3D, v: THREE.Vector3) => o.getWorldPosition(v).setY(o.position.y + 1.2);

  function walk(obj: THREE.Object3D, pts: [number, number][], doneFn?: () => void, limp = false) {
    for (let i = walkers.length - 1; i >= 0; i--) if (walkers[i].obj === obj) walkers.splice(i, 1);
    walkers.push({ obj, pts, i: 0, ph: 0, done: doneFn, limp });
  }
  const walking = (o: THREE.Object3D | null) => !!o && walkers.some((w) => w.obj === o);
  /** 从离他最近的一点开始走这条路 */
  const fromNearest = (o: THREE.Object3D, path: [number, number][]) => {
    let k = 0;
    let best = Number.POSITIVE_INFINITY;
    path.forEach((q, i) => {
      const d = Math.hypot(q[0] - o.position.x, q[1] - o.position.z);
      if (d < best) {
        best = d;
        k = i;
      }
    });
    return path.slice(k);
  };
  const OUT_PATH = (): [number, number][] => [...ROOM].reverse().concat([...HALL].reverse());

  // ── 来了一位 ──
  function settle(o: THREE.Object3D, hurt = false) {
    o.rotation.y = Math.PI / 2;
    // 更疼了：站着也往一边歪、弯着腰
    o.rotation.z = hurt ? 0.12 : 0;
    o.rotation.x = hurt ? 0.1 : 0;
    o.position.y = 0;
    o.userData.pose?.('idle', 0);
  }
  function spawnWin(v: S6.Visit) {
    if (!ck) return;
    const hurt = v.repeat;
    // 门口等着的那位接上来：同一个人，接着往里走
    if (queued && queuedWho === v.who) {
      const o = queued;
      queued = null;
      queuedWho = '';
      kit.ring('s6:q', null);
      mark('s6:q', null);
      win = o;
      winBlock = play.blockPerson(o, 0.3);
      walk(o, ROOM, () => settle(o));
      return;
    }
    const o = ck.person(v.who, 'in');
    if (!o) return;
    const [x, z] = HALL[0];
    o.position.set(x, 0, z);
    o.rotation.set(0, 0, 0);
    scene.add(o);
    win = o;
    winBlock = play.blockPerson(o, 0.3);
    walk(o, [...HALL.slice(1), ...ROOM], () => settle(o, hurt), hurt);
  }
  function spawnQueued(w: S6.Waiting) {
    if (!ck || queued) return;
    const o = ck.person(w.who, 'in');
    if (!o) return;
    const [x, z] = HALL[0];
    o.position.set(x, 0, z);
    scene.add(o);
    queued = o;
    queuedWho = w.who;
    walk(o, [...HALL.slice(1), QSPOT], () => {
      o.rotation.y = Math.PI;
      o.userData.pose?.('idle', 0);
    });
  }
  function sendAway(o: THREE.Object3D | null) {
    if (!o) return;
    walk(o, fromNearest(o, OUT_PATH()), () => remove(o));
  }
  function sendWinAway() {
    const o = win;
    if (!o) return;
    win = null;
    mark('s6:pt', null);
    winBlock?.();
    winBlock = null;
    sendAway(o);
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
    mark('s6:ct', null);
  }
  function placeRacket() {
    if (!fx || racket) return;
    racketObj ??= fx.racket();
    const r = racketObj;
    const rack = host.region('clubhouse')?.root.getObjectByName('slot:shop-dropoff-rack');
    if (rack) {
      const b = new THREE.Box3().setFromObject(rack);
      r.position.set((b.min.x + b.max.x) / 2, b.max.y + 0.01, (b.min.z + b.max.z) / 2);
    } else r.position.set(...RACK);
    r.rotation.y = 0.4;
    scene.add(r);
    racket = r;
  }
  function dropRacket() {
    remove(racket);
    racket = null;
  }

  // ── 病历条：一格一条事实（图标 + 一两个字或数），不标颜色、不下结论 ──
  function chartCells(v: S6.Visit): ChartCell[] {
    const c = S6.caseOf(v);
    const cells: ChartCell[] = [];
    const f = (k: string) => fresh.has(`${v.n}:${k}`);
    if (v.repeat && v.prev) cells.push({ icon: `s6-${v.prev}-x`, tone: 'dim' });
    if (v.seen.includes('ask')) cells.push({ icon: 'talk', text: TXT.askShort[c.ask], fresh: f('ask') });
    if (v.seen.includes('racket')) {
      const r = v.facts;
      const fr = f('racket');
      cells.push({ icon: 's6-gauge', text: `${r.lbs}`, fresh: fr });
      cells.push({ icon: r.str === 'poly' ? 's6-poly' : 's6-soft', text: TXT.wearShort[r.wear], fresh: fr });
      cells.push({ icon: 's6-grip', text: `${TXT.gripNo(r.grip)}号`, fresh: fr });
      cells.push({ icon: 's6-damp', text: r.damp ? '✓' : '✗', fresh: fr });
      cells.push({ icon: 'racket', text: r.frame === 'scuffed' ? '花' : '✓', fresh: fr });
    }
    if (v.seen.includes('swing')) cells.push({ icon: 's6-eye', text: TXT.swingShort[c.swing], fresh: f('swing') });
    else if (v.where === 'court') cells.push({ icon: 'map', text: TXT.goShort[spotOf(v.who)], tone: 'dim' });
    return cells;
  }
  function refreshChart() {
    const v = S6.visit(g);
    if (!v || (!v.seen.includes('ask') && !v.repeat)) {
      chart.hide();
      return;
    }
    const c = S6.caseOf(v);
    chart.set(whoOf(v.who), `${v.who}`, `s6-${c.symptom}`, chartCells(v));
  }
  function markFresh(v: S6.Visit, k: string) {
    fresh.add(`${v.n}:${k}`);
    later(2.4, () => {
      fresh.delete(`${v.n}:${k}`);
      refreshChart();
    });
  }
  /** 拍子上看到的，压成两行（事实，不说偏紧偏松） */
  function racketRows(r: S6.RacketFacts): KitRow[] {
    return [
      { icon: 's6-gauge', text: `${r.lbs} 磅 · ${TXT.str[r.str]} · ${TXT.wear[r.wear]}` },
      {
        icon: 's6-grip',
        text: `${TXT.gripNo(r.grip)} 号把 · ${r.damp ? '有' : '没有'}避震器 · ${TXT.frame[r.frame]}`,
      },
    ];
  }
  /** 点病历条：写全的卡（最多四行，只有事实） */
  async function openChartCard() {
    const v = S6.visit(g);
    if (!v) return;
    const c = S6.caseOf(v);
    const rows: KitRow[] = [];
    if (v.seen.includes('ask')) rows.push({ icon: 'talk', text: TXT.ask[c.ask] });
    if (v.seen.includes('racket')) rows.push(...racketRows(v.facts));
    if (v.seen.includes('swing')) rows.push({ icon: 's6-eye', text: TXT.swing[c.swing] });
    const title =
      v.repeat && v.prev
        ? `${nameZh(v.who)} · ${TXT.prev}${TXT.rem[v.prev]}`
        : `${nameZh(v.who)} · ${TXT.sym[c.symptom]}`;
    await kit.card({
      icon: v.repeat && v.prev ? `s6-${v.prev}-x` : `s6-${c.symptom}`,
      title,
      rows,
      sec: 8,
      who: v.who,
    });
  }

  // ── 查 ──
  async function talk() {
    const v = S6.visit(g);
    if (v?.where !== 'window' || !win) return;
    const c = S6.caseOf(v);
    const who = whoOf(v.who);
    if (v.repeat && !v.seen.includes('ask')) await repeatCard(v);
    S6.probe(g, 'ask');
    markFresh(v, 'ask');
    say(`${TXT.sym[c.symptom]}，${TXT.ask[c.ask]}`, null, 3.4, who);
    mark('s6:pt', null);
    refreshChart();
    // 把拍子放在拍子架上，回场上热身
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
  /** 复诊卡：这是事后揭晓——上回开的、其实是什么毛病、上回没查哪样、退的钱。不写好感的数 */
  async function repeatCard(v: S6.Visit) {
    const c = S6.caseOf(v);
    const fee = v.prev ? S6.FEE[v.prev] : 0;
    const missed = S6.PROBES.filter((x) => !(v.prevSeen ?? []).includes(x)).map((x) => TXT.probeName[x]);
    await kit.card({
      icon: `s6-${c.symptom}`,
      title: TXT.repeat(nameZh(v.who)),
      who: v.who,
      rows: [
        { icon: v.prev ? `s6-${v.prev}-x` : 'racket', text: `${TXT.prev}：${TXT.rem[v.prev ?? 'lower']}` },
        { icon: 's6-teo', text: `${TXT.really}${c.cause}` },
        { icon: missed.length ? 's6-eye' : 'check', text: TXT.missed(missed) },
        ...(fee ? [{ icon: 'coin', text: TXT.refund, value: -fee }] : []),
      ],
      buttons: [{ id: 'ok', label: TXT.seeMore, primary: true }],
    });
  }

  function lookRacket() {
    const v = S6.visit(g);
    if (!v || !racket) return;
    const r = racket;
    const dur = st().tier >= 1 ? 1.2 : 2.4;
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
        mark('s6:ct', null);
        refreshChart();
        say(TXT.swing[S6.caseOf(vv).swing], 's6-eye', 3.4, whoOf(vv.who));
      },
    });
  }

  // ── 开方：转盘（九个盘都一样亮，不替玩家排除）→ 确认卡上只写收多少钱 ──
  async function openRx(anchor: Anchor) {
    if (rxOpen) return;
    const v = S6.visit(g);
    if (!v) return;
    rxOpen = true;
    try {
      const opts = S6.REMEDIES.map((r) =>
        v.repeat && v.prev === r
          ? { id: r, icon: `s6-${r}-x`, label: TXT.remX(TXT.rem[r]) }
          : { id: r, icon: REMEDY_ICON[r], label: TXT.rem[r] },
      );
      if (S6.canHandoff(g)) opts.push({ id: 'hand' as S6.Remedy, icon: 's6-dale', label: TXT.rem.hand });
      const picked = await kit.wheel(anchor, opts, { title: TXT.rx });
      const id = picked?.[0];
      if (!id) return;
      const vv = S6.visit(g);
      if (!vv || vv.n !== v.n) return;
      const isHand = id === 'hand';
      const fee = isHand || vv.repeat ? 0 : S6.feeOf(id as S6.Remedy, st().tier);
      const ok = await kit.card({
        icon: REMEDY_ICON[id],
        title: `${TXT.rem[id]} · ${nameZh(vv.who)}`,
        who: vv.who,
        rows: isHand ? [{ icon: 's6-dale', text: TXT.handRow }] : [],
        buttons: [
          { id: 'back', label: TXT.think },
          {
            id: 'ok',
            label: isHand ? TXT.handOk : TXT.ok,
            primary: true,
            gives: [{ icon: 'coin', value: isHand ? -S6.HAND_COST : fee }],
          },
        ],
      });
      if (ok !== 'ok') return;
      const who = whoOf(vv.who);
      if (isHand) {
        if (S6.handoff(g)) {
          kit.float(anchor, `-${S6.HAND_COST}`, 'loss', 'coin');
          say(TXT.handBye, 's6-dale', 2.6, who);
        }
      } else {
        const r = S6.prescribe(g, id as S6.Remedy);
        if (r?.fee) kit.float(anchor, `+${r.fee}`, 'coin', 'coin');
        say(TXT.thanks, REMEDY_ICON[id], 2.4, who);
      }
    } finally {
      rxOpen = false;
    }
  }

  // ── 小黑板：攒下的经验（图标 + 一句），新的在上 ──
  let boardObj: (THREE.Object3D & { userData: { setLines(n: number): void } }) | null = null;
  let boardN = -1;
  function syncBoard() {
    if (!fx) return;
    if (!boardObj) {
      boardObj = fx.chalkboard();
      boardObj.position.set(...BOARD);
      boardObj.rotation.y = -Math.PI / 2;
      scene.add(boardObj);
    }
    const n = st().lessons.length;
    if (n !== boardN) {
      boardN = n;
      boardObj.userData.setLines(n);
    }
  }
  const noteRow = (n: S6.Note): KitRow =>
    n.kind === 'case'
      ? { icon: REMEDY_ICON[n.case.cure], text: n.case.lesson }
      : { icon: FIX_ICON[n.fault.fix], text: n.fault.lesson };
  async function openBoard() {
    const notes = S6.notebook(g);
    await kit.sheet({
      title: TXT.boardTitle,
      rows: notes.length ? notes.map(noteRow) : [{ icon: 'note', text: TXT.boardEmpty }],
    });
  }

  // ── 开对了的人第二天来道谢（有来访队列走队列；没有就站在穿线间门口等你路过） ──
  const thanks: string[] = [];
  let thanker: THREE.Object3D | null = null;
  let thankerWho = '';
  let thankerBlock: (() => void) | null = null;
  function thankLine(who: string) {
    const c = [...st().history].reverse().find((h) => h.who === who);
    const kase = c ? S6.CASE_BY_ID[c.case] : null;
    return TXT.better(kase ? TXT.sym[kase.symptom] : '');
  }
  function thankCard(who: string): KitCard {
    return { icon: 's6-thumb', who, title: nameZh(who), rows: [{ icon: 's6-thumb', text: thankLine(who) }], sec: 5 };
  }
  function spawnThanker() {
    if (thanker || !thanks.length || !ck) return;
    const who = thanks[0];
    const o = ck.person(who, 'thank');
    if (!o) return;
    const [x, z] = HALL[0];
    o.position.set(x, 0, z);
    scene.add(o);
    thanker = o;
    thankerWho = who;
    thankerBlock = play.blockPerson(o, 0.3);
    walk(o, [...HALL.slice(1, 3), THANK], () => {
      o.rotation.y = Math.PI;
      o.userData.pose?.('idle', 0);
    });
  }
  function thankerDone() {
    const o = thanker;
    thanks.shift();
    thanker = null;
    thankerWho = '';
    thankerBlock?.();
    thankerBlock = null;
    mark('s6:th', null);
    if (o) walk(o, fromNearest(o, [...HALL].reverse()), () => remove(o));
  }
  function meetThanker() {
    if (!thanker) return;
    const who = thankerWho;
    say(thankLine(who), 's6-thumb', 3, whoOf(who));
    void kit.card(thankCard(who));
    thankerDone();
  }

  // ── 互动点（每个点一个自己的向量：play 会拿着 at() 的返回值；priority ≥ 1，比演员表里的人优先） ──
  const vPt = new THREE.Vector3();
  const vRk = new THREE.Vector3();
  const vCt = new THREE.Vector3();
  const vFix = new THREE.Vector3();
  const vBd = new THREE.Vector3();
  const vTh = new THREE.Vector3();
  play.add({
    id: 's6:pt',
    at: () => (win ? headPt(win, vPt) : vPt.set(WAIT[0], -50, WAIT[1])),
    radius: 1.9,
    priority: 3,
    label: () => {
      const v = S6.visit(g);
      return v && win && v.where === 'window' && !v.seen.includes('ask') && !walking(win) ? TXT.talk : '';
    },
    onUse: () => void talk(),
  });
  play.add({
    id: 's6:rk',
    at: () => (racket ? racket.getWorldPosition(vRk) : vRk.set(RACK[0], -50, RACK[2])),
    radius: 2.3,
    priority: 2,
    stand: () => [-56.25, racket ? racket.position.z : RACK[2]],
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
    // 不看拍子也能直接开（小按钮）：凭他说的和自己的经验猜
    pickLabel: () => {
      const v = S6.visit(g);
      return v && racket && !v.seen.includes('racket') ? TXT.rx : '';
    },
    canPickUp: () => {
      const v = S6.visit(g);
      return !!v && !!racket && !v.seen.includes('racket') && !rxOpen;
    },
    onPickUp: () => {
      if (racket) void openRx(racket);
    },
  });
  play.add({
    id: 's6:board',
    at: () => vBd.set(BOARD[0], BOARD[1], BOARD[2]),
    radius: 1.45,
    priority: 1,
    stand: () => BOARD_STAND,
    label: () => (indoors() && onFirst() && boardObj ? TXT.board : ''),
    onUse: () => void openBoard(),
  });
  play.add({
    id: 's6:th',
    at: () => (thanker ? headPt(thanker, vTh) : vTh.set(THANK[0], -50, THANK[1])),
    radius: 2.2,
    priority: 3,
    label: () => (thanker && !walking(thanker) ? TXT.talk : ''),
    onUse: () => meetThanker(),
  });
  play.add({
    id: 's6:ct',
    at: () => (court ? headPt(court, vCt) : vCt.set(0, -50, 0)),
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
      return f && !faultBusy && S6.fixWait(g) <= 0 ? TXT.fixLabel(TXT.thing[f.thing]) : '';
    },
    onUse: () => void fixFlow(),
  });
  const busyFor = (name: string, dur: number, pos: THREE.Vector3) =>
    new Promise<void>((res) =>
      play.busy({
        name,
        dur,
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
  async function fixFlow() {
    const f = S6.fault(g);
    if (!f || faultBusy || S6.fixWait(g) > 0) return;
    faultBusy = true;
    const pos = thingPos(f.thing);
    try {
      if (f.looked < 1) {
        await busyFor('s6-see', 1.2, pos);
        S6.lookFault(g);
      }
      let ff = S6.fault(g);
      if (!ff) return;
      const def = S6.faultDef(ff);
      const sign = TXT.sign[def?.sign ?? ''] ?? '';
      if (ff.looked < 2) {
        // 看一眼只知道大概：细看（多花三秒）还是直接修
        const pick = await kit.card({
          icon: `s6-${ff.thing}`,
          title: TXT.thing[ff.thing],
          rows: [{ icon: `s6-${ff.thing}`, text: sign }],
          buttons: [
            { id: 'deep', label: TXT.deep, icon: 's6-eye', gives: [{ icon: 'clock', value: TXT.deepGive }] },
            { id: 'go', label: TXT.direct, icon: 'wrench', primary: true },
          ],
        });
        if (!pick) return;
        if (pick === 'deep') {
          await busyFor('s6-deep', 3, pos);
          S6.lookFault(g, true);
          ff = S6.fault(g);
          if (!ff) return;
          say(TXT.cause[ff.thing][ff.cause] ?? '', `s6-${ff.thing}`, 3.2);
        }
      }
      const known = ff.looked >= 2 ? TXT.cause[ff.thing][ff.cause] : sign;
      const opts = S6.FIXES_OF[ff.thing].map((x) => ({ id: x, icon: FIX_ICON[x], label: TXT.fix[x] }));
      const picked = await kit.wheel(pos, opts, { title: TXT.fixLabel(TXT.thing[ff.thing]) });
      const id = picked?.[0] as S6.FixId | undefined;
      if (!id) return;
      const ok = await kit.card({
        icon: FIX_ICON[id],
        title: `${TXT.fix[id]} · ${TXT.thing[ff.thing]}`,
        rows: [{ icon: `s6-${ff.thing}`, text: known }],
        buttons: [
          { id: 'back', label: TXT.think },
          { id: 'ok', label: TXT.fixGo, primary: true, icon: 'wrench' },
        ],
      });
      if (ok !== 'ok') return;
      await busyFor('s6-fix', 1.8, pos);
      const r = S6.fixFault(g, id);
      if (!r) return;
      if (r.right) {
        kit.float(pos, `+${r.cash}`, 'coin', 'coin');
        say(TXT.fixOk(TXT.thing[r.thing]), 'wrench', 2.6);
      } else {
        kit.float(pos, `${r.cash}`, 'loss', 'coin');
        say(TXT.fixBad(TXT.thing[r.thing]), 'wrench', 3);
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
    // 头顶红圆牌：能修 = 扳手；修错了零件在路上 = 钟
    if (f) mark('s6:fault', thingPos(f.thing), S6.fixWait(g) > 0 ? 'clock' : 'wrench', 'loss');
    else mark('s6:fault', null);
    const key = f ? `${f.thing}:${f.cause}` : '';
    if (key === faultKey) return;
    faultKey = key;
    for (const o of faultObjs) remove(o);
    faultObjs = [];
    if (!f || !fx) return;
    const [x, z] = THING_AT[f.thing];
    const cone = once('cone', () => fx.cone());
    cone.position.set(x + 0.9, 0, z + 0.55);
    faultObjs.push(cone);
    const slot = host.region('clubcourts')?.root.getObjectByName(THING_SLOT[f.thing]);
    const b = slot ? new THREE.Box3().setFromObject(slot) : null;
    const sign = S6.faultDef(f)?.sign;
    if (f.thing === 'machine' && f.cause === 'jam') {
      const ball = once('ball', () => fx.stuckBall());
      // 发球机嘴朝西（对着打球的少年）
      ball.position.set(b ? b.min.x + 0.02 : x - 0.4, b ? b.min.y + (b.max.y - b.min.y) * 0.62 : 0.6, z);
      faultObjs.push(ball);
    } else if (f.thing === 'board' && sign === 'black') {
      const w = b ? (b.max.x - b.min.x) * 0.86 : 1.4;
      const h = b ? (b.max.y - b.min.y) * 0.42 : 0.7;
      const p = once('panel', () => fx.darkPanel(1, 1));
      p.scale.set(w, h, 1);
      p.position.set(x, b ? b.max.y - h * 0.5 - (b.max.y - b.min.y) * 0.06 : 1.7, b ? b.max.z + 0.02 : z + 0.12);
      faultObjs.push(p);
    } else if (f.thing === 'mist' && sign === 'puddle') {
      const pd = once('puddle', () => fx.puddle(0.55));
      pd.position.x = x + 0.2;
      pd.position.z = z + 0.75;
      faultObjs.push(pd);
    }
    for (const o of faultObjs) scene.add(o);
  }

  // ── 事件 → 好感（只进人物卡，不飘数）、上方一行、来访 ──
  g.on('s6/arrive', (ev) => {
    const who = ev.data?.who as string;
    if (ev.data?.repeat || ev.data?.queued) return;
    const c = S6.CASE_BY_ID[ev.data?.case as string];
    if (integ.visits && c)
      integ.visits.push({
        who,
        f: 's6',
        line: TXT.arrive(nameZh(who)),
        card: {
          icon: `s6-${c.symptom}`,
          who,
          title: nameZh(who),
          rows: [{ icon: 'racket', text: TXT.sym[c.symptom] }],
        },
      });
    else say(TXT.arrive(nameZh(who)), 'racket', 3);
  });
  g.on('s6/queue', (ev) => say(TXT.queue(nameZh(ev.data?.who as string)), 'clock', 3));
  g.on('s6/advice', (ev) => {
    host.cast?.nudge(ev.data?.who as string, ev.data?.favor as number, '总监在穿线台帮他看了拍子');
  });
  g.on('s6/better', (ev) => {
    const who = ev.data?.who as string;
    const c = S6.CASE_BY_ID[ev.data?.case as string];
    host.cast?.nudge(who, ev.data?.favor as number, `穿线台开的方子管用，${c ? TXT.sym[c.symptom] : ''}好了`);
    // 他来找总监说一句（来访队列；没有就站在穿线间门口等你路过）
    if (integ.visits) integ.visits.push({ who, f: 's6', line: thankLine(who), card: thankCard(who) });
    else if (!thanks.includes(who)) thanks.push(who);
  });
  g.on('s6/dale', (ev) => {
    const who = ev.data?.who as string;
    const c = S6.CASE_BY_ID[ev.data?.case as string];
    say(TXT.dale(nameZh(who), c?.cause ?? ''), null, 4, whoOf('dale'));
  });
  // 见分晓以后的经验：特奥多拉 / 戴尔说一句，写上小黑板；对这个人的认识进人物卡
  g.on('s6/lesson', (ev) => {
    const kase = S6.CASE_BY_ID[ev.data?.case as string];
    if (kase) {
      const from = ev.data?.from === 'dale' ? 'dale' : 'teodora';
      say(kase.lesson, REMEDY_ICON[kase.cure], 4, whoOf(from));
      const who = ev.data?.who as string;
      if (who) learnCast(who, `s6-${kase.symptom}`, kase.cause);
      return;
    }
    const f = S6.FAULTS.find((d) => `f:${d.thing}:${d.cause}` === ev.data?.fault);
    if (f) say(TXT.noted(f.lesson), FIX_ICON[f.fix], 3.4);
  });
  g.on('s6/comeback', (ev) => {
    const who = ev.data?.who as string;
    host.cast?.nudge(
      who,
      ev.data?.favor as number,
      ev.data?.giveUp ? '穿线台又开错了，再也不去了' : '穿线台开的方子不对，更疼了',
    );
    for (const id of (ev.data?.gossip as string[]) ?? [])
      host.cast?.nudge(id, S6.FAVOR.gossip, `听说${nameZh(who)}在穿线台吃了亏`);
    const c = S6.CASE_BY_ID[ev.data?.case as string];
    say(
      ev.data?.giveUp ? TXT.giveUp(nameZh(who)) : TXT.back(nameZh(who)),
      c ? `s6-${c.symptom}` : 's6-heartbreak',
      3.4,
    );
  });
  g.on('s6/left', (ev) => {
    const who = ev.data?.who as string;
    host.cast?.nudge(who, ev.data?.favor as number, '在穿线台等了半天没人管');
    say(TXT.left(nameZh(who)), 'clock', 2.6);
    if (ev.data?.queued && queued && queuedWho === who) {
      const o = queued;
      queued = null;
      queuedWho = '';
      kit.ring('s6:q', null);
      mark('s6:q', null);
      sendAway(o);
    }
  });
  g.on('s6/tier', (ev) => kit.stamp('s6-gauge', TXT.tier[ev.data?.tier as number] ?? ''));
  g.on('s6/fault', (ev) => {
    const t = ev.data?.thing as S6.FaultThing;
    say(`${TXT.thing[t]}坏了`, 'wrench', 3);
  });
  g.on('core/dawn', () => {
    // 昨天没来道谢的就算了（新的一天只等今天的）
    if (thanker) thankerDone();
    thanks.length = 0;
  });

  // ── 安静区：总监在穿线间、在场边看他、在坏了的东西旁边时，场景里的人不抢动作键、点屏幕不选人 ──
  const near = (o: THREE.Object3D | null, r: number) => {
    if (!o) return false;
    const p = play.state();
    return Math.hypot(p.x - o.position.x, p.z - o.position.z) < r;
  };
  host.cast?.mute(() => {
    const s = st();
    const p = play.state();
    if ((s.visit || s.waiting) && p.x > -58.2 && p.x < -53.4 && p.z > -33 && p.z < -21.6 && p.y < 2) return true;
    if (s.visit?.where === 'court' && near(court, 7)) return true;
    if (thanker && near(thanker, 3)) return true;
    const f = s.fault;
    if (f) {
      const [x, z] = THING_AT[f.thing];
      if (Math.hypot(p.x - x, p.z - z) < 3.5) return true;
    }
    return false;
  });
  /** 头顶草帽色箭头：病人在跟前时指着他（hud.focus） */
  let focusOn: THREE.Object3D | null = null;
  const setFocus = (o: THREE.Object3D | null) => {
    if (o === focusOn) return;
    focusOn = o;
    hud.focus(o);
  };

  // ── 每步：对上状态、走路、挥拍、显隐 ──
  host.onStep((dt) => {
    popT -= dt;
    if (popT <= 0 && popQ.length) {
      const q = popQ.shift();
      if (q) {
        hud.pop(q.text, q.icon, q.sec, q.who);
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
    const s = st();
    const v = s.visit;
    if (v && v.n !== curN) {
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
    }
    if (!v && curN) {
      curN = 0;
      sendWinAway();
      dropRacket();
      chart.hide();
    }
    // 门口等着的下一位
    const w = s.waiting;
    if (w && !queued) spawnQueued(w);
    if (queued && w) {
      const left = Math.max(0, w.until - (g.s.clock.day * 1440 + g.s.clock.minute));
      kit.ring('s6:q', queued, left / S6.QUEUE_PATIENCE, undefined, 'gold');
      mark('s6:q', queued, 'clock', 'loss');
    }
    // 头顶小圆牌：在穿线间等你的（金，症状图标）、在场上等你看挥拍的（奶油，眼睛）
    if (v && win && v.where === 'window' && !v.seen.includes('ask'))
      mark('s6:pt', win, `s6-${S6.caseOf(v).symptom}`, v.repeat ? 'loss' : 'coin');
    else mark('s6:pt', null);
    if (v && court && courtWho === v.who && v.where === 'court' && !v.seen.includes('swing'))
      mark('s6:ct', court, 's6-eye', 'plain');
    else mark('s6:ct', null);
    // 病人在跟前（8 米内）：头顶草帽色箭头指着他
    const fo =
      v && win && v.where === 'window' && near(win, 8)
        ? win
        : v && court && v.where === 'court' && near(court, 9)
          ? court
          : null;
    setFocus(fo);
    // 场上的人：没病人以后，总监走远了（或进了会所）就收掉
    if (court && (!v || courtWho !== v.who)) {
      const p = play.state();
      if (indoors() || Math.hypot(p.x - court.position.x, p.z - court.position.z) > 30) dropCourt();
    }
    // 开对了的人：今天在场上碰见他，头顶一个点赞（不飘好感的数）
    for (const id of s.betterToday) {
      const o = host.cast?.objOf(id) ?? null;
      if (o) {
        mark(`s6:like:${id}`, o, 's6-thumb', 'gain');
        liked.add(id);
      } else mark(`s6:like:${id}`, null);
    }
    for (const id of liked)
      if (!s.betterToday.includes(id)) {
        liked.delete(id);
        mark(`s6:like:${id}`, null);
      }
    // 来道谢的（没有来访队列时）：穿线台开着的时候来，到 17 点没碰上就走了
    const mNow = g.s.clock.minute;
    if (!thanker && thanks.length && mNow >= S6.OPEN && mNow < S6.LAST_IN) spawnThanker();
    if (thanker && mNow >= S6.LAST_IN) thankerDone();
    if (thanker && !walking(thanker)) mark('s6:th', thanker, 's6-thumb', 'gain');
    else mark('s6:th', null);
    syncBoard();
    // 走路（更疼的人一瘸一拐、走得慢）
    for (let i = walkers.length - 1; i >= 0; i--) {
      const wk = walkers[i];
      const tgt = wk.pts[wk.i];
      if (!tgt) {
        walkers.splice(i, 1);
        wk.done?.();
        continue;
      }
      const dx = tgt[0] - wk.obj.position.x;
      const dz = tgt[1] - wk.obj.position.z;
      const d = Math.hypot(dx, dz);
      const step = (wk.limp ? 0.9 : 1.8) * dt;
      if (d <= step) {
        wk.obj.position.x = tgt[0];
        wk.obj.position.z = tgt[1];
        wk.i++;
      } else {
        wk.obj.position.x += (dx / d) * step;
        wk.obj.position.z += (dz / d) * step;
        wk.obj.rotation.y = Math.atan2(dx, dz);
      }
      wk.ph = (wk.ph + dt / (wk.limp ? 1.3 : 0.9)) % 1;
      wk.obj.userData.pose?.('walk', wk.ph);
      if (wk.limp) {
        wk.obj.rotation.z = 0.1 + Math.sin(wk.ph * Math.PI * 2) * 0.08;
        wk.obj.position.y = Math.max(0, Math.sin(wk.ph * Math.PI * 2)) * -0.04;
      }
    }
    // 场上热身：正手、反手轮着挥
    if (court) {
      swingPh += dt / 1.6;
      const k = swingPh % 2;
      court.userData.pose?.(k < 1 ? 'forehand' : 'backhand', Math.min(1, (k % 1) * 1.45));
    }
    // 显隐：会所里的只在总监在会所一层时画；外面的只在总监在外面时画
    const inn = indoors();
    for (const o of [win, queued, thanker])
      if (o) o.visible = inn && onFirst() && insideHouse(o.position.x, o.position.z);
    if (boardObj) boardObj.visible = inn && onFirst();
    // 送走的人（走在路上，已经不是 win / queued / thanker）
    for (const wk of walkers)
      if (wk.obj !== win && wk.obj !== queued && wk.obj !== thanker)
        wk.obj.visible = inn && onFirst() && insideHouse(wk.obj.position.x, wk.obj.position.z);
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
    state: () => st(),
    pos: () => ({
      win: win ? [win.position.x, win.position.z] : null,
      arrived: !!win && !walking(win),
      queued: queued ? [queued.position.x, queued.position.z] : null,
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
