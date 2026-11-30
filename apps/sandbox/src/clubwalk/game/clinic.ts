// S6 穿线台诊断 + 设施故障的演出（子代理 CLINIC）。状态和对错都在 clubsite/game/s6-clinic.ts；这里只演、只读、只调命令。
//
// 玩家看到的（docs/lab/2026-11-26-stier/clinic.md，第 4 版，照 review-3 的大脚怪交互改）：
//   会员拿着拍子自己来找总监（第一次来的、开错了回来复诊的都是）：从会所那边走过来，站到总监跟前，头上一个 "!"（来访）。
//   总监在楼上、在镇上、走不过来，他就进穿线间等。
//   点他 = 他身边一圈图标（host.ring，不写字，按住看名字）：问 / 看拍子 / 看挥拍 / 开方。
//     问：他当场说一句原话（"手肘疼，疼了一个礼拜"），那一格换成"说"。说 = 再一圈：去看理疗 / 去上课 / 交给戴尔——这是对他说的话。
//     看拍子：他把拍子递过来，手上一块台面特写，只写事实（61 磅、硬线 · 新的、2 号把……）。
//     看挥拍：他回场上打两拍（东边青训场 / 红土），总监走过去点他再看（场边按着看三秒）；看到的是一句样子（"指节都捏白了"）。
//     开方：他把拍子交给你、回场上热身，总监自己走到穿线间的穿线机前，进穿线机特写：拧张力旋钮（降磅 / 加磅）、
//       从线架上拖一卷线装上（软线 / 硬线）、从盒子里拖一个避震器、一卷握把皮——用手做，✓ 交拍子。
//   穿线间里拍子架、穿线机、线架都能直接点（远了自己走过去）；右下的动作键做同样的事，只当备用。
//   对不对当下不知道。见分晓（他第二天来说好了、两天后疼着回来、戴尔回话、修好故障）的那一刻有人说一句经验，写在穿线间墙上的小黑板上；
//   黑板上有没看过的新字时头上一个 "?"。走到黑板前，特奥多拉只说下一步该看什么（"看看他的拍子"），不说答案。
//   设施故障：发球机、记分牌、喷雾泵坏了，旁边橙锥桶 + 头顶红圆牌；点它（远了自己走过去）→ 看一眼 → 机器特写：现象写在小屏上，
//     能动手的零件（出球轮、插头、球筐……）一格一格，"细看"多花三秒看清是哪个零件的事（异常标红）；点一个零件、✓ 修。修法靠试。
//   没有任何地方写好感、声望的加减，按钮上只有现在付的钱 / 时间。
//
// 公共设施（INTEG / INTEG-2，integ.md / integ2.md）：头顶标记走 host.attention，来找你走 host.visits（"!"），点人走 host.tap + host.ring，
// 手上的事走 host.closeup，当场一句走 host.say / kit2.say，完成走 host.done；对人的认识用 cast.learn，天亮时报一条传闻（host.rumors）。
import * as THREE from 'three';
import { SLOTS as COURT_SLOTS, PUMP } from '../../clubcourts/layout';
import { DOORS } from '../../clubhouse/layout';
import { CAST } from '../../clubsite/cast';
import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import * as S6 from '../../clubsite/game/s6-clinic';
import type { Tone, Who } from '../../clubsite/hud';
import type { CloseupItem } from '../../clubsite/hud/kit2';
import type { Anchor } from '../../clubsite/play';
import { CLUBHOUSE } from '../../clubsite/world';
import { type ChartCell, mountChart } from './clinic-chart';
import { createClinicFx } from './clinic-fx';
import { FIX_ICON, REMEDY_ICON, registerClinicIcons } from './clinic-icons';
import { createClinicKit } from './clinic-kit';
import type { GameHost, RingItem } from './host';

// ── 字（demo 先中文，集中在这里，以后进 i18n）。只写看到、量到、听到的事实；结论（偏紧、握死、该怎么开）一律不写 ──
const TXT = {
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
  /** 病人当场说的（≤ 12 字） */
  hi: '总监，帮我看看拍子？',
  hiBack: '还是不行……',
  goHit: { court: '我去东场打两拍', clay: '我去红土打两拍' } as Record<Spot, string>,
  handOver: { court: '拍子给你，我去东场', clay: '拍子给你，我去红土' } as Record<Spot, string>,
  goShort: { court: '东场', clay: '红土' } as Record<Spot, string>,
  toRoom: '我去穿线间等你',
  thanks: '好，我试试看',
  bye: { physio: '好，我去看理疗', lesson: '那我约一节课', hand: '那我去找戴尔' } as Record<string, string>,
  better: (s: string) => `${s}好了！谢谢你`,
  dale: (n: string, cause: string) => `${n}：${cause}`,
  left: '不等了',
  waitQ: '我在这儿等',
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
  ring: { ask: '问', tell: '说', look: '看拍子', swing: '看挥拍', rx: '开方' },
  lbs: '磅',
  chartTitle: (n: string) => `病历 · ${n}`,
  racketTitle: (n: string) => `${n}的拍子`,
  repeat: (n: string) => `${n} · 复诊`,
  refund: '退钱',
  prev: '上回',
  really: '其实是',
  missed: (ps: string[]) => (ps.length ? `上回没${ps.join('、')}` : '上回三样都查了'),
  probeName: { ask: '问', racket: '看拍子', swing: '看挥拍' } as Record<S6.Probe, string>,
  tier: ['', '你看拍子快多了', '你穿的线，有人点名要了'],
  board: '看黑板',
  boardTitle: '小黑板',
  boardEmpty: '还没写什么',
  /** 特奥多拉在黑板前只说下一步（不说答案） */
  hint: {
    none: '今天还没人来',
    ask: '先问问他哪儿不对',
    racket: '看看他的拍子',
    swing: '看他打两拍',
    grip: '看看他握拍',
    done: '该你拿主意了',
  },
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
  /** 特写里能动手的零件（点一个 = 对它做那件显而易见的事；不写修法的名字） */
  part: {
    clear: '出球轮',
    plug: '插头',
    swap: '球筐',
    breaker: '电箱开关',
    cable: '背后的线',
    dry: '电源',
    tighten: '接头',
    tape: '管子',
    valve: '阀门',
  } as Record<S6.FixId, string>,
  deep: '细看 · 3 秒',
  fixLabel: (t: string) => `修${t}`,
  /** 修好 / 修坏时东西自己的动静 */
  fixed: { machine: '噗，出球了', board: '亮了', mist: '不漏了' } as Record<S6.FaultThing, string>,
  botched: '噗——',
  wait: '零件还没到',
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
 * 穿线间（会所一层 x −57.5…−54、z −40…−24，门在西头 x −56.9）：找不到总监的会员走进门，站在拍子架西边等；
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
/** 开对了的人第二天（他不在场景里、又走不到总监跟前时）来道谢：站在穿线间门口的商店街上 */
const THANK: [number, number] = [-55.4, -22.4];
/** 拍子架（交给你的拍子放这儿；找不到架子时用） */
const RACK: [number, number, number] = [-54.8, 1.2, -29.6];
/** 穿线机（clubhouse slots-1f 的 shop-stringing-machine）和总监站在它前面的地方 */
const MACHINE: [number, number, number] = [-55.2, 1.0, -27.6];
const MACHINE_STAND: [number, number] = [-56.25, -27.9];
/** 线架（东墙，穿线机和拍子架之间）：软线、硬线、避震器盒子、握把皮 */
const SHELF: [number, number, number] = [-54.12, 1.12, -28.6];
/** 小黑板：挂在穿线间东墙上（拍子架和试挥垫之间），板面朝西；总监站在它西边看 */
const BOARD: [number, number, number] = [-54.14, 1.35, -32.3];
const BOARD_STAND: [number, number] = [-55.35, -32.3];
/** 他走来找你：从多远的地方出发（米）、路最长多少、追多久（秒）放弃、你走开多远他就去穿线间等 */
const COME_FROM = [16, 12] as const;
const COME_MAX = 36;
const CHASE_SEC = 55;
const STRAY_M = 30;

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
  return {
    name: p.nameZh ?? p.name.split(' ')[0],
    hair: HAIR[lk.hair][1],
    skin: SKIN[lk.skin][0],
    shirt: CLOTH[lk.shirt][0],
  };
};
const spotOf = (id: string): Spot => {
  const p = CAST.get(id);
  const h = p?.homes.find((x) => S6.TENNIS_SCENES.includes(x.scene));
  return h?.scene === 'clubclay' ? 'clay' : 'court';
};
const insideHouse = (x: number, z: number) =>
  x > CLUBHOUSE.x0 && x < CLUBHOUSE.x1 && z > CLUBHOUSE.z0 && z < CLUBHOUSE.z1;
const pathLen = (from: [number, number], pts: [number, number][]) => {
  let len = 0;
  let p = from;
  for (const q of pts) {
    len += Math.hypot(q[0] - p[0], q[1] - p[1]);
    p = q;
  }
  return len;
};

interface Walker {
  obj: THREE.Object3D;
  pts: [number, number][];
  i: number;
  ph: number;
  done?: () => void;
  /** 一瘸一拐（开错了回来更疼的人） */
  limp?: boolean;
}
/** 病人这会儿在干嘛（演出状态）：走过来找你 / 站在你跟前 / 在穿线间（或往那儿走） */
type Mode = 'come' | 'met' | 'room';

export function presentClinic(host: GameHost): void {
  registerClinicIcons();
  const { game: g, play, kit } = host;
  /** 头顶标记走注意力预算（托付 / 要你回应 = 10；修东西、门口排队的 5） */
  const mark = (key: string, at: Anchor | null, icon?: string, tone?: Tone, priority = 10, dy?: number) =>
    host.attention.mark(key, at, icon, { tone, priority, dy });
  const nameZh = (id: string) => host.cast?.nameOf(id) ?? CAST.get(id)?.nameZh ?? id;
  const ck = createClinicKit(host);
  const fx = ck ? createClinicFx(ck) : null;
  const chart = mountChart(() => void openChart());
  const st = () => g.st<S6.S6State>('s6');

  // ── 场景里的东西（演出状态，不存档） ──
  let curN = 0;
  let win: THREE.Object3D | null = null; // 不在场上的那位病人（走来找你的 / 站在你跟前的 / 在穿线间的）
  let winBlock: (() => void) | null = null;
  let mode: Mode = 'room';
  let chaseT = 0;
  let replanT = 0;
  let visitId = '';
  let queued: THREE.Object3D | null = null; // 门口等着的下一位
  let queuedWho = '';
  let court: THREE.Object3D | null = null; // 场上打球的病人
  let courtBlock: (() => void) | null = null;
  let courtWho = '';
  /** 拍子在谁那儿：他手里 / 交给你了（放在穿线间的拍子架上） */
  let racketAt: 'him' | 'rack' = 'him';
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
  const made = new Map<string, THREE.Object3D>();
  const once = (k: string, mk: () => THREE.Object3D) => {
    let o = made.get(k);
    if (!o) {
      o = mk();
      made.set(k, o);
    }
    return o;
  };
  /** 小黑板上还没看过的经验（见分晓那一刻没人在场说给你听的） */
  let boardRead = st().lessons.length;

  const scene = host.scene;
  const later = (sec: number, fn: () => void) => timers.push({ t: sec, fn });
  /** 一句长一点的（经验、戴尔的回话，≤ 16 字） */
  const sayLong = (at: Anchor, text: string, mood?: string) => host.kit2.say(at, text, mood, { sec: 4, max: 16 });

  // 总监在会所里面（剖面）：外面的东西不画；在外面：会所里的不画
  const indoors = () => {
    const p = play.state();
    return insideHouse(p.x, p.z);
  };
  const onFirst = () => play.state().y < 2;
  const remove = (o: THREE.Object3D | null) => o?.removeFromParent();
  const headPt = (o: THREE.Object3D, v: THREE.Vector3) => o.getWorldPosition(v).setY(o.position.y + 1.2);
  const distTo = (x: number, z: number) => {
    const p = play.state();
    return Math.hypot(p.x - x, p.z - z);
  };
  const near = (o: THREE.Object3D | null, r: number) => !!o && distTo(o.position.x, o.position.z) < r;
  /** 在画面里画不画：会所里的只在总监在会所一层时画，外面的只在总监在外面时画 */
  const shownAt = (x: number, z: number) => (insideHouse(x, z) ? indoors() && onFirst() : !indoors());

  /** 特奥多拉说一句（她在跟前就在她头上；不在就在总监头上，带她的小人头：总监想起她说过的） */
  function teoSay(text: string) {
    const t = host.cast?.objOf('teodora') ?? null;
    if (t && indoors() && onFirst() && near(t, 12)) sayLong(t, text, 's6-lesson');
    else sayLong(host.director, text, 's6-teo');
  }

  function walk(obj: THREE.Object3D, pts: [number, number][], doneFn?: () => void, limp = false) {
    for (let i = walkers.length - 1; i >= 0; i--) if (walkers[i].obj === obj) walkers.splice(i, 1);
    walkers.push({ obj, pts, i: 0, ph: 0, done: doneFn, limp });
  }
  const stopWalk = (o: THREE.Object3D) => {
    for (let i = walkers.length - 1; i >= 0; i--) if (walkers[i].obj === o) walkers.splice(i, 1);
    o.userData.pose?.('idle', 0);
  };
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
  const faceDirector = (o: THREE.Object3D) => {
    const p = play.state();
    o.rotation.y = Math.atan2(p.x - o.position.x, p.z - o.position.z);
  };

  // ── 走过去再做（点了远处的人 / 东西：总监自己走过去，到了才做） ──
  let pend: { at: () => [number, number] | null; r: number; fn: () => void; t: number; re: number } | null = null;
  function goThen(at: () => [number, number] | null, r: number, fn: () => void) {
    const q = at();
    if (!q) return;
    const d = distTo(q[0], q[1]);
    if (d <= r && !play.isBusy()) {
      pend = null;
      fn();
      return;
    }
    walkToward(q, r);
    pend = { at, r, fn, t: d / 2.5 + 8, re: 1.2 };
  }
  function walkToward(q: [number, number], r: number) {
    const p = play.state();
    const d = Math.hypot(q[0] - p.x, q[1] - p.z);
    const k = d > 0.01 ? Math.min(1, (r * 0.55) / d) : 0;
    play.walkTo(q[0] + (p.x - q[0]) * k, q[1] + (p.z - q[1]) * k);
  }
  const objAt = (o: THREE.Object3D) => (): [number, number] | null => (o.parent ? [o.position.x, o.position.z] : null);
  /** 场上的人在围网里：总监走到围网外东边那条小路上（看挥拍的地方），不往网里钻 */
  const courtStand = (): [number, number] | null => (courtWho ? SPOTS[spotOf(courtWho)].stand : null);
  const goNear = (o: THREE.Object3D, fn: () => void, r = 2.4) =>
    o === court && courtStand() ? goThen(courtStand, 0.9, fn) : goThen(objAt(o), r, fn);

  // ── 来了一位 ──
  function settle(o: THREE.Object3D, hurt = false) {
    o.rotation.y = Math.PI / 2;
    // 更疼了：站着也往一边歪、弯着腰
    o.rotation.z = hurt ? 0.12 : 0;
    o.rotation.x = hurt ? 0.1 : 0;
    o.position.y = 0;
    o.userData.pose?.('idle', 0);
  }
  /**
   * 他从哪儿走过来找你：总监在会所一层 = 从正门进来；在外面 = 会所那个方向上十几米外一块能站的地方（画面外）。
   * 总监在楼上、路太长、走不过去 = null（他就进穿线间等）。返回 [起点, ...路]
   */
  function comeRoute(): [number, number][] | null {
    const p = play.state();
    if (p.y > 2) return null;
    const inH = insideHouse(p.x, p.z);
    const starts: [number, number][] = [];
    if (inH) starts.push([DOORS.main.in[0], DOORS.main.in[1]]);
    else {
      const base = Math.atan2(DOORS.main.out[1] - p.z, DOORS.main.out[0] - p.x);
      for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI])
        for (const r of COME_FROM) starts.push([p.x + Math.cos(base + da) * r, p.z + Math.sin(base + da) * r]);
    }
    for (const s of starts) {
      if (!inH && insideHouse(s[0], s[1])) continue;
      if (play.nav.standAt(s[0], s[1]) === null) continue;
      const path = play.nav.findPath(s[0], s[1], p.x, p.z);
      if (!path?.length) continue;
      if (pathLen(s, path) > COME_MAX) continue;
      return [s, ...path];
    }
    return null;
  }
  /** 他从现在的地方走到穿线间里等 */
  function toRoomPath(o: THREE.Object3D): [number, number][] {
    if (insideHouse(o.position.x, o.position.z)) return fromNearest(o, [...HALL.slice(1), ...ROOM]);
    const to = HALL[0];
    const path = play.nav.findPath(o.position.x, o.position.z, to[0], to[1]) ?? [to];
    return [...path, ...HALL.slice(1), ...ROOM];
  }
  function goRoom(o: THREE.Object3D, hurt: boolean) {
    mode = 'room';
    walk(o, toRoomPath(o), () => settle(o, hurt), hurt);
  }
  function spawnWin(v: S6.Visit) {
    if (!ck) return;
    const hurt = v.repeat;
    racketAt = 'him';
    // 门口等着的那位接上来：同一个人，接着往里走
    if (queued && queuedWho === v.who) {
      const o = queued;
      queued = null;
      queuedWho = '';
      kit.ring('s6:q', null);
      mark('s6:q', null);
      win = o;
      winBlock = play.blockPerson(o, 0.3);
      mode = 'room';
      walk(o, ROOM, () => settle(o));
      pushVisit(v, o);
      return;
    }
    const o = ck.person(v.who, 'in');
    if (!o) return;
    o.rotation.set(0, 0, 0);
    const route = comeRoute();
    if (route) {
      // 走过来找你
      o.position.set(route[0][0], 0, route[0][1]);
      scene.add(o);
      mode = 'come';
      chaseT = 0;
      replanT = 1.5;
      walk(o, route.slice(1), undefined, hurt);
    } else {
      const [x, z] = HALL[0];
      o.position.set(x, 0, z);
      scene.add(o);
      mode = 'room';
      walk(o, [...HALL.slice(1), ...ROOM], () => settle(o, hurt), hurt);
    }
    win = o;
    winBlock = play.blockPerson(o, 0.3);
    pushVisit(v, o);
  }
  /** 他头上的 "!"：来访队列（一次只放一个）；点他本人 = 他的圆环 */
  function pushVisit(v: S6.Visit, o: THREE.Object3D) {
    visitId = `s6:pt:${v.n}`;
    host.visits.push({
      id: visitId,
      who: o,
      f: 's6',
      icon: `s6-${S6.caseOf(v).symptom}`,
      expires: 8 * 60,
      open: () => openRing(o),
    });
  }
  /** 走来找你的那位：每一阵重新看一眼总监在哪，走到跟前 2 米停下、转过来；追不上（太久、太远、你上了楼）就去穿线间等 */
  function stepCome(dt: number) {
    const o = win;
    if (!o || mode === 'room') return;
    const v = S6.visit(g);
    const hurt = !!v?.repeat;
    const p = play.state();
    const d = Math.hypot(p.x - o.position.x, p.z - o.position.z);
    if (mode === 'met') {
      if (d > STRAY_M || p.y > 2) {
        if (shownAt(o.position.x, o.position.z)) host.say(o, TXT.toRoom, 'wait');
        goRoom(o, hurt);
      } else if (!walking(o) && d < 6) faceDirector(o);
      return;
    }
    chaseT += dt;
    if (d <= 2.1) {
      stopWalk(o);
      faceDirector(o);
      mode = 'met';
      if (shownAt(o.position.x, o.position.z))
        host.say(o, hurt ? TXT.hiBack : TXT.hi, hurt ? 'sad' : `s6-${v ? S6.caseOf(v).symptom : 'elbow'}`);
      return;
    }
    if (chaseT > CHASE_SEC || d > STRAY_M + 10 || p.y > 2) {
      goRoom(o, hurt);
      return;
    }
    replanT -= dt;
    if (replanT <= 0 || !walking(o)) {
      replanT = 1.5;
      const path = play.nav.findPath(o.position.x, o.position.z, p.x, p.z);
      if (path?.length) walk(o, path, undefined, hurt);
    }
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
  /** 送走（会所里的从门出去；外面的往他的场那边走十几米、走出画面） */
  function sendAway(o: THREE.Object3D | null, toward?: [number, number]) {
    if (!o) return;
    if (insideHouse(o.position.x, o.position.z)) {
      walk(o, fromNearest(o, [...ROOM].reverse().concat([...HALL].reverse())), () => remove(o));
      return;
    }
    const to = toward ?? SPOTS.court.at;
    const path = play.nav.findPath(o.position.x, o.position.z, to[0], to[1]) ?? [];
    const out: [number, number][] = [];
    let len = 0;
    let prev: [number, number] = [o.position.x, o.position.z];
    for (const q of path) {
      len += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
      out.push(q);
      prev = q;
      if (len > 18) break;
    }
    walk(o, out, () => remove(o));
  }
  function sendWinAway() {
    const o = win;
    if (!o) return;
    win = null;
    mark('s6:pt', null);
    if (visitId) host.visits.cancel(visitId);
    visitId = '';
    winBlock?.();
    winBlock = null;
    const v = S6.visit(g);
    sendAway(o, v ? SPOTS[spotOf(v.who)].at : undefined);
  }
  function spawnCourt(v: S6.Visit) {
    if (!ck || court) return;
    const o = ck.person(v.who, 'court');
    if (!o) return;
    const sp = SPOTS[spotOf(v.who)];
    o.position.set(sp.at[0], 0, sp.at[1]);
    o.rotation.y = sp.yaw;
    if (racketAt === 'rack') o.userData.setProp?.(null);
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

  // ── 病历条：一格一条事实（图标 + 一两个字或数），不标颜色、不下结论；点开 = 一张病历纸：他的原话 + 拍子的事实 ──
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
  /** 他的原话（病历上照抄，加引号） */
  const quoteOf = (c: S6.CaseDef) => `“${TXT.sym[c.symptom]}，${TXT.ask[c.ask]}”`;
  /** 拍子上看到的（事实，不说偏紧偏松；线断了标红：那是看得见的毛病本身） */
  function racketRows(r: S6.RacketFacts): CloseupItem[] {
    return [
      { kind: 'row', icon: 's6-gauge', text: `${r.lbs} ${TXT.lbs}` },
      {
        kind: 'row',
        icon: r.str === 'poly' ? 's6-poly' : 's6-soft',
        text: `${TXT.str[r.str]} · ${TXT.wear[r.wear]}`,
        bad: r.wear === 'snapMid' || r.wear === 'snapEdge',
      },
      { kind: 'row', icon: 's6-grip', text: `${TXT.gripNo(r.grip)} 号把` },
      { kind: 'row', icon: 's6-damp', text: r.damp ? '有避震器' : '没有避震器' },
      { kind: 'row', icon: 'racket', text: TXT.frame[r.frame] },
    ];
  }
  async function openChart() {
    const v = S6.visit(g);
    if (!v) return;
    const c = S6.caseOf(v);
    const items: CloseupItem[] = [];
    if (v.repeat && v.prev)
      items.push({ kind: 'row', icon: `s6-${v.prev}-x`, text: `${TXT.prev}：${TXT.rem[v.prev]}` });
    if (v.seen.includes('ask')) items.push({ kind: 'row', icon: 'talk', text: quoteOf(c) });
    if (v.seen.includes('racket')) items.push({ kind: 'rule' }, ...racketRows(v.facts));
    if (v.seen.includes('swing'))
      items.push({ kind: 'rule' }, { kind: 'row', icon: 's6-eye', text: `“${TXT.swing[c.swing]}”` });
    await host.closeup({
      f: 's6',
      surface: 'paper',
      icon: `s6-${c.symptom}`,
      title: TXT.chartTitle(nameZh(v.who)),
      items,
    });
  }

  // ── 点人的圆环：问（→ 说）/ 看拍子 / 看挥拍 / 开方 ──
  const curObj = (): THREE.Object3D | null => {
    const v = S6.visit(g);
    if (!v) return null;
    return v.where === 'court' ? court : win;
  };
  function openRing(o: THREE.Object3D | null) {
    if (!o || o !== curObj()) return;
    const items = ringItems(o);
    if (!items.length) return;
    host.ring(o, items);
    // 他在远处：总监先往他那儿走（圆环跟着他）
    const cs = o === court ? courtStand() : null;
    if (cs) {
      if (distTo(cs[0], cs[1]) > 1.2) walkToward(cs, 0.9);
    } else if (!near(o, 3.2)) walkToward([o.position.x, o.position.z], 2.2);
  }
  const refreshRing = (o: THREE.Object3D) => {
    if (host.kit2.ringOpen()) host.ring(o, ringItems(o));
  };
  function ringItems(o: THREE.Object3D): RingItem[] {
    const v = S6.visit(g);
    if (!v) return [];
    const items: RingItem[] = [];
    const atCourt = v.where === 'court';
    items.push(v.seen.includes('ask') ? tellItem(o) : askItem(o));
    if (racketAt === 'him' && !v.seen.includes('racket'))
      items.push({
        id: 's6:look',
        icon: 'racket',
        label: TXT.ring.look,
        priority: 10,
        pick: () => void goNear(o, () => lookRacket('him')),
      });
    if (!v.seen.includes('swing') && racketAt === 'him')
      items.push({
        id: 's6:swing',
        icon: 's6-eye',
        label: TXT.ring.swing,
        priority: 9,
        pick: () => void (atCourt ? goNear(o, watchSwing) : goNear(o, () => sendToHit(o))),
      });
    items.push({
      id: 's6:rx',
      icon: 's6-rx',
      label: TXT.ring.rx,
      priority: 8,
      pick: () => void (racketAt === 'him' ? goNear(o, () => handOver(o)) : goMachine()),
    });
    return items;
  }
  function askItem(o: THREE.Object3D): RingItem {
    return {
      id: 'talk',
      icon: 'talk',
      label: TXT.ring.ask,
      pick: () => {
        const v = S6.visit(g);
        if (!v) return undefined;
        // 复诊：先揭晓上回（一张病历纸），圆环收起
        if (v.repeat) {
          goNear(o, () => void ask(o));
          return undefined;
        }
        if (near(o, 2.6) && !play.isBusy()) {
          void ask(o);
          return tellItem(o);
        }
        goNear(o, () => {
          void ask(o);
          refreshRing(o);
        });
        return 'keep';
      },
    };
  }
  function tellItem(o: THREE.Object3D): RingItem {
    return {
      id: 'talk',
      icon: 's6-tell',
      label: TXT.ring.tell,
      pick: () => {
        host.ring(o, tellItems(o));
        return 'keep';
      },
    };
  }
  /** "说"：对他说的话（理疗、上课、交给戴尔）。上回开过的打叉（复诊） */
  function tellItems(o: THREE.Object3D): RingItem[] {
    const v = S6.visit(g);
    if (!v) return [];
    const icon = (r: string) => (v.repeat && v.prev === r ? `s6-${r}-x` : REMEDY_ICON[r]);
    const out: RingItem[] = (['physio', 'lesson'] as const).map((r, i) => ({
      id: `s6:${r}`,
      icon: icon(r),
      label: TXT.rem[r],
      priority: 10 - i,
      pick: () => void goNear(o, () => tell(o, r)),
    }));
    if (S6.canHandoff(g))
      out.push({
        id: 's6:hand',
        icon: 's6-dale',
        label: TXT.rem.hand,
        priority: 5,
        pick: () => void goNear(o, () => tell(o, 'hand')),
      });
    return out;
  }

  // ── 查 ──
  async function ask(o: THREE.Object3D) {
    const v = S6.visit(g);
    if (!v || o !== curObj()) return;
    const c = S6.caseOf(v);
    faceDirector(o);
    const reveal = v.repeat && !v.seen.includes('ask');
    if (reveal) await repeatPaper(v);
    S6.probe(g, 'ask');
    markFresh(v, 'ask');
    host.say(o, `${TXT.sym[c.symptom]}，${TXT.ask[c.ask]}`, `s6-${c.symptom}`);
    mark('s6:pt', null);
    refreshChart();
    if (v.repeat) later(3, () => tellPending(v.who));
    // 揭晓完接着看他（圆环回来，第一格是"说"）
    if (reveal && o === curObj()) openRing(o);
  }
  /** 复诊：事后揭晓——上回开的、其实是什么毛病、上回没查哪样、退的钱（一张病历纸）。不写好感的数 */
  async function repeatPaper(v: S6.Visit) {
    const c = S6.caseOf(v);
    const fee = v.prev ? S6.FEE[v.prev] : 0;
    const missed = S6.PROBES.filter((x) => !(v.prevSeen ?? []).includes(x)).map((x) => TXT.probeName[x]);
    const items: CloseupItem[] = [
      { kind: 'row', icon: v.prev ? `s6-${v.prev}-x` : 'racket', text: `${TXT.prev}：${TXT.rem[v.prev ?? 'lower']}` },
      { kind: 'row', icon: 's6-teo', text: `${TXT.really}${c.cause}`, bad: true },
      { kind: 'row', icon: missed.length ? 's6-eye' : 'check', text: TXT.missed(missed) },
    ];
    if (fee) items.push({ kind: 'rule' }, { kind: 'row', icon: 'coin', text: TXT.refund, value: -fee, bad: true });
    await host.closeup({ f: 's6', surface: 'paper', icon: `s6-${c.symptom}`, title: TXT.repeat(nameZh(v.who)), items });
  }

  /** 看拍子：他递过来（或者拍子架上那把），手上翻一翻，台面特写里只有事实 */
  function lookRacket(from: 'him' | 'rack') {
    const v = S6.visit(g);
    const at = from === 'rack' ? racket : curObj();
    if (!v || !at) return;
    const dur = st().tier >= 1 ? 1.2 : 2.4;
    if (from === 'him') {
      faceDirector(at);
      at.userData.setProp?.(null);
    }
    play.busy({
      name: 's6-look',
      dur,
      pose: 'pickup',
      loop: true,
      face: at.position.clone(),
      tick: (k) => kit.ring('s6', at, k),
      end: () => {
        kit.ring('s6', null);
        if (from === 'him' && racketAt === 'him') at.userData.setProp?.('racket');
        const vv = S6.visit(g);
        if (!vv || vv.n !== v.n) return;
        S6.probe(g, 'racket');
        markFresh(vv, 'racket');
        refreshChart();
        void host.closeup({
          f: 's6',
          surface: 'counter',
          icon: 'racket',
          title: TXT.racketTitle(nameZh(vv.who)),
          items: racketRows(vv.facts),
        });
      },
    });
  }

  /** 他回场上打两拍给你看（你得走过去） */
  function sendToHit(o: THREE.Object3D) {
    const v = S6.visit(g);
    if (!v || v.where === 'court') return;
    host.say(o, TXT.goHit[spotOf(v.who)], 'map');
    later(1.4, () => {
      const vv = S6.visit(g);
      if (vv && vv.n === v.n) {
        S6.toCourt(g);
        refreshChart();
      }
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
        // 看到的样子：总监头上一句（"指节都捏白了"），不是结论
        host.kit2.say(host.director, TXT.swing[S6.caseOf(vv).swing], 's6-eye', { sec: 3.4 });
      },
    });
  }

  // ── 开方：拍子交给你 → 穿线机特写（拧旋钮、拖线卷 / 避震器 / 握把皮上去）；"说"里的三样当场定 ──
  function handOver(o: THREE.Object3D) {
    const v = S6.visit(g);
    if (!v || racketAt !== 'him') return;
    racketAt = 'rack';
    o.userData.setProp?.(null);
    placeRacket();
    if (v.where === 'court') host.say(o, TXT.thanks, 'racket');
    else {
      host.say(o, TXT.handOver[spotOf(v.who)], 'racket');
      later(1.2, () => {
        const vv = S6.visit(g);
        if (vv && vv.n === v.n && vv.where !== 'court') {
          S6.toCourt(g);
          refreshChart();
        }
      });
    }
    goMachine();
  }
  /** 总监走到穿线机前（远了自己走过去），到了开特写 */
  function goMachine() {
    if (racketAt !== 'rack') return;
    goThen(
      () => MACHINE_STAND,
      1.3,
      () => void openMachine(),
    );
  }
  async function openMachine() {
    const v = S6.visit(g);
    if (!v || racketAt !== 'rack' || rxOpen) return;
    rxOpen = true;
    let last = '';
    try {
      const items: CloseupItem[] = [];
      if (v.seen.includes('racket')) items.push(...racketRows(v.facts), { kind: 'rule' });
      // 张力旋钮：只拧相对的（往左松、往右紧），不显示他拍子原来几磅（那要看拍子才知道）
      items.push({ kind: 'knob', id: 'lbs', icon: 's6-gauge', text: TXT.lbs, min: -6, max: 6, value: 0, step: 2 });
      for (const r of ['soft', 'poly', 'damp', 'grip'] as const)
        items.push({ kind: 'drag', id: r, icon: REMEDY_ICON[r] });
      const res = await host.closeup({
        f: 's6',
        surface: 'machine',
        icon: 'racket',
        title: TXT.racketTitle(nameZh(v.who)),
        items,
        zone: { icon: 'racket', count: false },
        confirm: true,
        onChange: (_s, id) => {
          last = id;
        },
      });
      if (!res.ok) return;
      const k = res.knobs.lbs ?? 0;
      let rem: S6.Remedy | null = null;
      if (last === 'lbs' && k !== 0) rem = k < 0 ? 'lower' : 'raise';
      else if (res.taken.length) rem = res.taken[res.taken.length - 1] as S6.Remedy;
      else if (k !== 0) rem = k < 0 ? 'lower' : 'raise';
      if (!rem) return;
      const r = rem;
      // 穿一会儿线（手上的活），然后交拍子
      await new Promise<void>((done) =>
        play.busy({
          name: 's6-string',
          dur: 1.6,
          pose: 'pickup',
          loop: true,
          face: new THREE.Vector3(...MACHINE),
          tick: (t) => kit.ring('s6', new THREE.Vector3(...MACHINE), t),
          end: () => {
            kit.ring('s6', null);
            done();
          },
        }),
      );
      const vv = S6.visit(g);
      if (!vv || vv.n !== v.n) return;
      const o = curObj();
      const adv = S6.prescribe(g, r);
      if (!adv) return;
      host.done(nameZh(adv.who), adv.fee, { icon: REMEDY_ICON[r] });
      dropRacket();
      if (o && shownAt(o.position.x, o.position.z)) host.say(o, TXT.thanks, 'happy');
    } finally {
      rxOpen = false;
    }
  }
  /** 说：去看理疗 / 去上课 / 交给戴尔（当场定，钱只在完成小块上） */
  function tell(o: THREE.Object3D, what: 'physio' | 'lesson' | 'hand') {
    const v = S6.visit(g);
    if (!v || o !== curObj()) return;
    const name = nameZh(v.who);
    faceDirector(o);
    if (what === 'hand') {
      if (!S6.handoff(g)) return;
      host.done(name, -S6.HAND_COST, { icon: 's6-dale' });
    } else {
      const adv = S6.prescribe(g, what);
      if (!adv) return;
      if (adv.fee) host.done(name, adv.fee, { icon: REMEDY_ICON[what] });
    }
    host.say(o, TXT.bye[what], what === 'hand' ? 's6-dale' : REMEDY_ICON[what]);
  }

  // ── 小黑板：攒下的经验（图标 + 一句），新的在上；有没看过的新字 = 头上 "?" ──
  let boardObj: (THREE.Object3D & { userData: { setLines(n: number): void } }) | null = null;
  let shelfObj: THREE.Object3D | null = null;
  let boardN = -1;
  function syncBoard() {
    if (!fx) return;
    if (!boardObj) {
      boardObj = fx.chalkboard();
      boardObj.position.set(...BOARD);
      boardObj.rotation.y = -Math.PI / 2;
      scene.add(boardObj);
    }
    if (!shelfObj) {
      shelfObj = fx.stringShelf();
      shelfObj.position.set(...SHELF);
      shelfObj.rotation.y = -Math.PI / 2;
      scene.add(shelfObj);
    }
    const n = st().lessons.length;
    if (n !== boardN) {
      boardN = n;
      boardObj.userData.setLines(n);
    }
  }
  const noteItem = (n: S6.Note): CloseupItem =>
    n.kind === 'case'
      ? { kind: 'row', icon: REMEDY_ICON[n.case.cure], text: n.case.lesson }
      : { kind: 'row', icon: FIX_ICON[n.fault.fix], text: n.fault.lesson };
  async function openBoard() {
    const notes = S6.notebook(g);
    boardRead = st().lessons.length;
    await host.closeup({
      f: 's6',
      surface: 'machine',
      icon: 's6-lesson',
      title: TXT.boardTitle,
      items: notes.length ? notes.map(noteItem) : [{ kind: 'row', icon: 'note', text: TXT.boardEmpty }],
    });
  }
  /** 特奥多拉在黑板前说的下一步：按现在这位的线索，哪一样还能把可能的原因分开（只说看什么，不说答案） */
  function hintNow(): string {
    const v = S6.visit(g);
    if (!v) return TXT.hint.none;
    if (!v.seen.includes('ask')) return TXT.hint.ask;
    const n0 = S6.candidates(v).length;
    const would = (p: S6.Probe) => S6.candidates({ ...v, seen: [...v.seen, p] }).length < n0;
    if (!v.seen.includes('racket') && would('racket')) return TXT.hint.racket;
    if (!v.seen.includes('swing') && would('swing'))
      return S6.caseOf(v).swing === 'clench' ? TXT.hint.grip : TXT.hint.swing;
    return TXT.hint.done;
  }
  let hintKey = '';
  function stepHint() {
    if (!boardObj || !indoors() || !onFirst() || distTo(BOARD_STAND[0], BOARD_STAND[1]) > 1.6) {
      if (distTo(BOARD_STAND[0], BOARD_STAND[1]) > 3) hintKey = '';
      return;
    }
    const v = S6.visit(g);
    const key = v ? `${v.n}:${v.seen.join(',')}` : 'none';
    if (key === hintKey) return;
    hintKey = key;
    const t = host.cast?.objOf('teodora') ?? null;
    if (t && near(t, 12)) host.say(t, hintNow(), '?');
    else host.kit2.say(boardObj, hintNow(), 's6-teo', { dy: 0.5 });
  }

  // ── 见分晓那一刻说的一句经验：先记着，等见分晓的人当面说完再说；没人说给你听的，留在黑板上（"?"） ──
  const pendingLesson = new Map<string, { text: string; from: 'teodora' | 'dale' }>();
  function tellPending(who: string, at?: THREE.Object3D) {
    const l = pendingLesson.get(who);
    if (!l) return;
    pendingLesson.delete(who);
    if (l.from === 'dale' && at) sayLong(at, l.text, 's6-lesson');
    else teoSay(l.text);
    boardRead = Math.min(st().lessons.length, boardRead + 1);
  }

  // ── 开对了的人第二天来找总监道谢（来访队列，"!"）：他在俱乐部就在他在的地方等；不在就走过来找你（或在穿线间门口等） ──
  const thankers = new Map<string, THREE.Object3D>();
  function sendThankerAway(who: string) {
    const o = thankers.get(who);
    if (!o) return;
    thankers.delete(who);
    later(3, () => sendAway(o));
  }
  function thankLine(who: string) {
    const c = [...st().history].reverse().find((h) => h.who === who);
    const kase = c ? S6.CASE_BY_ID[c.case] : null;
    return TXT.better(kase ? TXT.sym[kase.symptom] : '');
  }

  // ── 互动点（点它 = 走过去做；动作键做同样的事，只当备用）。游戏层的动作一律 priority 3（integ2.md 第 10 节） ──
  const vPt = new THREE.Vector3();
  const vRk = new THREE.Vector3();
  const vMc = new THREE.Vector3();
  const vSh = new THREE.Vector3();
  const vCt = new THREE.Vector3();
  const vFix = new THREE.Vector3();
  const vBd = new THREE.Vector3();
  play.add({
    id: 's6:pt',
    at: () => (win ? headPt(win, vPt) : vPt.set(WAIT[0], -50, WAIT[1])),
    radius: 1.9,
    priority: 3,
    label: () => {
      const v = S6.visit(g);
      return v && win && v.where === 'window' && !walking(win) ? nameZh(v.who) : '';
    },
    onUse: () => openRing(win),
  });
  play.add({
    id: 's6:rk',
    at: () => (racket ? racket.getWorldPosition(vRk) : vRk.set(RACK[0], -50, RACK[2])),
    radius: 2.3,
    priority: 3,
    stand: () => [-56.25, racket ? racket.position.z : RACK[2]],
    label: () => {
      const v = S6.visit(g);
      if (!v || !racket) return '';
      return v.seen.includes('racket') ? TXT.ring.rx : TXT.ring.look;
    },
    onUse: () => {
      const v = S6.visit(g);
      if (!v || !racket) return;
      if (v.seen.includes('racket')) void openMachine();
      else lookRacket('rack');
    },
  });
  const machineLabel = () => (racket && racketAt === 'rack' && S6.visit(g) ? TXT.ring.rx : '');
  play.add({
    id: 's6:mc',
    at: () => vMc.set(MACHINE[0], MACHINE[1], MACHINE[2]),
    radius: 1.6,
    priority: 3,
    stand: () => MACHINE_STAND,
    label: machineLabel,
    onUse: () => void openMachine(),
  });
  play.add({
    id: 's6:shelf',
    at: () => vSh.set(SHELF[0], SHELF[1], SHELF[2]),
    radius: 1.8,
    priority: 3,
    stand: () => MACHINE_STAND,
    label: machineLabel,
    onUse: () => void openMachine(),
  });
  play.add({
    id: 's6:board',
    at: () => vBd.set(BOARD[0], BOARD[1], BOARD[2]),
    radius: 1.45,
    priority: 3,
    stand: () => BOARD_STAND,
    label: () => (indoors() && onFirst() && boardObj ? TXT.board : ''),
    onUse: () => void openBoard(),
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
      return v.seen.includes('swing') || racketAt === 'rack' ? nameZh(v.who) : TXT.ring.swing;
    },
    onUse: () => {
      const v = S6.visit(g);
      if (!v || !court) return;
      if (v.seen.includes('swing') || racketAt === 'rack') openRing(court);
      else watchSwing();
    },
  });
  // 点病人本人（画面上他身上 / 头上 40 像素内）= 他的圆环；离得远总监自己走过去。来访的 "!"（100）先问
  const tv = new THREE.Vector3();
  host.tap.register({
    id: 's6:who',
    priority: 40,
    hit(x, y, w, h) {
      if (play.isBusy() || rxOpen) return null;
      const o = curObj();
      if (o?.visible && o.parent) {
        for (const dy of [0.9, 1.6]) {
          o.getWorldPosition(tv);
          tv.y += dy;
          const s = play.project(tv, w, h);
          if (Math.hypot(s.x - x, s.y - y) <= 40) return () => openRing(o);
        }
      }
      // 门口等着的下一位：点他，他说一句
      if (queued?.visible) {
        queued.getWorldPosition(tv);
        tv.y += 1.2;
        const s = play.project(tv, w, h);
        if (Math.hypot(s.x - x, s.y - y) <= 40) {
          const q = queued;
          return () => host.say(q, TXT.waitQ, 'clock');
        }
      }
      return null;
    },
  });

  // ── 设施故障：点它 → 看一眼 → 机器特写（现象 + 能动手的零件；细看多花三秒）→ 点一个零件、✓ 修 ──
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
    priority: 3,
    label: () => {
      const f = S6.fault(g);
      return f && !faultBusy ? TXT.fixLabel(TXT.thing[f.thing]) : '';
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
    if (!f || faultBusy) return;
    const pos = thingPos(f.thing);
    if (S6.fixWait(g) > 0) {
      host.kit2.say(pos, TXT.wait, 'clock', { sec: 2.6 });
      return;
    }
    faultBusy = true;
    try {
      if (f.looked < 1) {
        await busyFor('s6-see', 1.2, pos);
        S6.lookFault(g);
      }
      for (let round = 0; round < 2; round++) {
        const ff = S6.fault(g);
        if (!ff) return;
        const def = S6.faultDef(ff);
        const items: CloseupItem[] = [{ kind: 'row', icon: `s6-${ff.thing}`, text: TXT.sign[def?.sign ?? ''] ?? '' }];
        if (ff.looked >= 2)
          items.push({ kind: 'row', icon: 's6-eye', text: TXT.cause[ff.thing][ff.cause] ?? '', bad: true });
        else items.push({ kind: 'check', id: 'deep', icon: 's6-eye', text: TXT.deep });
        items.push({ kind: 'rule' });
        for (const x of S6.FIXES_OF[ff.thing])
          items.push({ kind: 'check', id: x, icon: FIX_ICON[x], text: TXT.part[x] });
        let last = '';
        let wantDeep = false;
        const r = await host.closeup({
          f: 's6',
          surface: 'machine',
          icon: `s6-${ff.thing}`,
          title: TXT.thing[ff.thing],
          items,
          confirm: true,
          onChange: (s, id) => {
            if (id === 'deep') {
              wantDeep = true;
              host.kit2.closeupClose();
              return;
            }
            if (s.checked.includes(id)) last = id;
            else if (last === id) last = s.checked.filter((c) => c !== 'deep').at(-1) ?? '';
          },
        });
        if (wantDeep) {
          await busyFor('s6-deep', 3, pos);
          S6.lookFault(g, true);
          continue;
        }
        if (!r.ok || !last) return;
        await busyFor('s6-fix', 1.8, pos);
        const res = S6.fixFault(g, last as S6.FixId);
        if (!res) return;
        if (res.right) {
          host.kit2.say(pos, TXT.fixed[res.thing], 'happy', { sec: 2.6 });
          host.done(TXT.thing[res.thing], res.cash, { icon: FIX_ICON[last] });
        } else {
          host.kit2.say(pos, TXT.botched, 'grr', { sec: 2.6 });
          host.done(TXT.thing[res.thing], res.cash, { icon: FIX_ICON[last] });
          if (fx) {
            const p = fx.puff();
            p.position.copy(pos);
            scene.add(p);
            puffs.push(p);
          }
        }
        return;
      }
    } finally {
      faultBusy = false;
    }
  }
  function syncFault() {
    const f = S6.fault(g);
    // 头顶红圆牌：能修 = 扳手；修错了零件在路上 = 钟
    if (f) mark('s6:fault', thingPos(f.thing), S6.fixWait(g) > 0 ? 'clock' : 'wrench', 'loss', 5);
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

  // ── 事件 → 好感（只进人物卡，不飘数）、当场一句、来访 ──
  g.on('s6/advice', (ev) => {
    host.cast?.nudge(ev.data?.who as string, ev.data?.favor as number, '总监在穿线台帮他看了拍子');
  });
  g.on('s6/better', (ev) => {
    const who = ev.data?.who as string;
    const c = S6.CASE_BY_ID[ev.data?.case as string];
    host.cast?.nudge(who, ev.data?.favor as number, `穿线台开的方子管用，${c ? TXT.sym[c.symptom] : ''}好了`);
    // 他来找总监说一句（来访，"!"）。他今天在俱乐部（演员表里对得上）就在他在的地方等你；
    // 对不上（不在场景里）就自己走过来找你，走不过来就站在穿线间门口——开对的人总能见着
    let stand: THREE.Object3D | null = null;
    if (!host.cast?.objOf(who) && ck) {
      const o = ck.person(who, 'thank');
      if (o) {
        const route = comeRoute();
        stand = o;
        thankers.set(who, o);
        if (route) {
          o.position.set(route[0][0], 0, route[0][1]);
          scene.add(o);
          walk(o, route.slice(1, -1).length ? route.slice(1, -1) : route.slice(1), () => {
            faceDirector(o);
            o.userData.pose?.('idle', 0);
          });
        } else {
          const [x, z] = HALL[0];
          o.position.set(x, 0, z);
          scene.add(o);
          walk(o, [...HALL.slice(1, 3), THANK], () => {
            o.rotation.y = Math.PI;
            o.userData.pose?.('idle', 0);
          });
        }
      }
    }
    host.visits.push({
      id: `s6:thanks:${who}`,
      who: stand ?? who,
      f: 's6',
      icon: 's6-thumb',
      expires: 8 * 60,
      open: () => {
        const at = stand ?? host.cast?.objOf(who) ?? null;
        if (at) host.say(at, thankLine(who), 's6-thumb');
        later(3, () => tellPending(who));
        sendThankerAway(who);
      },
    });
  });
  g.on('core/dawn', () => {
    for (const who of [...thankers.keys()]) {
      host.visits.cancel(`s6:thanks:${who}`);
      sendThankerAway(who);
    }
  });
  // 交给戴尔的：第二天戴尔来找你说是什么毛病（来访，"!"；他不在俱乐部就只写在黑板上）
  g.on('s6/dale', (ev) => {
    const who = ev.data?.who as string;
    const c = S6.CASE_BY_ID[ev.data?.case as string];
    host.visits.push({
      id: `s6:dale:${who}`,
      who: 'dale',
      f: 's6',
      icon: 's6-dale',
      expires: 10 * 60,
      open: () => {
        const d = host.cast?.objOf('dale') ?? null;
        if (d && c) sayLong(d, TXT.dale(nameZh(who), c.cause), 's6-dale');
        later(3.6, () => tellPending(who, d ?? undefined));
      },
    });
  });
  // 见分晓以后的经验：写上小黑板；等见分晓的人当面说完，那句经验跟着说（tellPending）；对这个人的认识进人物卡
  g.on('s6/lesson', (ev) => {
    const kase = S6.CASE_BY_ID[ev.data?.case as string];
    if (kase) {
      const from = ev.data?.from === 'dale' ? 'dale' : 'teodora';
      const who = ev.data?.who as string;
      if (who) {
        pendingLesson.set(who, { text: kase.lesson, from });
        host.cast?.learn(who, `s6-${kase.symptom}`, kase.cause);
      }
      return;
    }
    // 修好了故障：总监自己记下（马上说）
    const f = S6.FAULTS.find((d) => `f:${d.thing}:${d.cause}` === ev.data?.fault);
    if (f) {
      later(2.8, () => sayLong(host.director, f.lesson, FIX_ICON[f.fix]));
      boardRead = Math.min(st().lessons.length, boardRead + 1);
    }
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
    // 再也不来的：那句经验没人当面说了，留在黑板上
    if (ev.data?.giveUp) pendingLesson.delete(who);
  });
  g.on('s6/left', (ev) => {
    const who = ev.data?.who as string;
    host.cast?.nudge(who, ev.data?.favor as number, '在穿线台等了半天没人管');
    const o = ev.data?.queued ? queued : curObj();
    if (o && shownAt(o.position.x, o.position.z)) host.say(o, TXT.left, 'grr');
    if (ev.data?.queued && queued && queuedWho === who) {
      const q = queued;
      queued = null;
      queuedWho = '';
      kit.ring('s6:q', null);
      mark('s6:q', null);
      sendAway(q);
    }
  });
  g.on('s6/tier', (ev) => {
    const t = TXT.tier[ev.data?.tier as number];
    if (t) teoSay(t);
  });

  // ── 今天的传闻（天亮时报一条，一句人话、不带数）：今天有人要见分晓，场上的人会先嘀咕 ──
  const tellRumor = () => {
    const s = st();
    const day = g.s.clock.day;
    const o = s.outcomes.find((x) => x.day <= day && x.right !== null);
    if (!o) return;
    const kase = S6.CASE_BY_ID[o.case];
    if (!kase) return;
    const line = o.right
      ? `${nameZh(o.who)}说这两天打得挺顺`
      : `${nameZh(o.who)}的${TXT.sym[kase.symptom]}好像更厉害了`;
    host.rumors.offer({ f: 's6', line, who: o.who });
  };
  tellRumor();
  g.on('core/dawn', tellRumor);

  // ── 安静区：总监在穿线间、在病人跟前、在场边看他、在坏了的东西旁边时，场景里的人不抢动作键、点屏幕不选人 ──
  host.cast?.mute(() => {
    const s = st();
    const p = play.state();
    if ((s.visit || s.waiting) && p.x > -58.2 && p.x < -53.4 && p.z > -33 && p.z < -21.6 && p.y < 2) return true;
    if (s.visit?.where === 'window' && near(win, 3.5)) return true;
    if (s.visit?.where === 'court' && near(court, 7)) return true;
    const f = s.fault;
    if (f) {
      const [x, z] = THING_AT[f.thing];
      if (Math.hypot(p.x - x, p.z - z) < 3.5) return true;
    }
    return false;
  });

  // ── 每步：对上状态、走路、挥拍、显隐 ──
  host.onStep((dt) => {
    for (let i = timers.length - 1; i >= 0; i--) {
      timers[i].t -= dt;
      if (timers[i].t <= 0) {
        const fn = timers[i].fn;
        timers.splice(i, 1);
        fn();
      }
    }
    // 走过去再做
    if (pend) {
      pend.t -= dt;
      const q = pend.at();
      if (!q || pend.t < 0) pend = null;
      else if (distTo(q[0], q[1]) <= pend.r && !play.isBusy()) {
        const fn = pend.fn;
        pend = null;
        fn();
      } else if (play.pathLeft() <= 0 && !play.isBusy()) {
        pend.re -= dt;
        if (pend.re <= 0) {
          pend.re = 1.2;
          walkToward(q, pend.r);
        }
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
    stepCome(dt);
    // 门口等着的下一位
    const w = s.waiting;
    if (w && !queued) spawnQueued(w);
    if (queued && w) {
      const left = Math.max(0, w.until - (g.s.clock.day * 1440 + g.s.clock.minute));
      kit.ring('s6:q', queued, left / S6.QUEUE_PATIENCE, undefined, 'gold');
      mark('s6:q', queued, 'clock', 'loss', 5);
    }
    // 头顶：来访放行时是 "!"（来访自己画）；没放行时症状小圆牌（他要你看这个）；问过了就不画
    const vis = visitId && host.visits.active() === visitId;
    if (v && win && v.where === 'window' && !v.seen.includes('ask') && !vis)
      mark('s6:pt', win, `s6-${S6.caseOf(v).symptom}`, v.repeat ? 'loss' : 'coin');
    else mark('s6:pt', null);
    if (v && court && courtWho === v.who && v.where === 'court' && !v.seen.includes('swing') && racketAt === 'him')
      mark('s6:ct', court, 's6-eye', 'plain');
    else mark('s6:ct', null);
    // 小黑板上有没看过的新字："?"（只在总监在会所一层时）
    if (boardObj && st().lessons.length > boardRead && indoors() && onFirst())
      mark('s6:board', boardObj, '?', 'plain', 0, 0.55);
    else mark('s6:board', null);
    stepHint();
    // 场上的人：没病人以后，总监走远了（或进了会所）就收掉
    if (court && (!v || courtWho !== v.who)) {
      const p = play.state();
      if (indoors() || Math.hypot(p.x - court.position.x, p.z - court.position.z) > 30) dropCourt();
    }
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
    // 场上热身：正手、反手轮着挥（拍子交给你了就空手站着拉伸）
    if (court) {
      if (racketAt === 'him') {
        swingPh += dt / 1.6;
        const k = swingPh % 2;
        court.userData.pose?.(k < 1 ? 'forehand' : 'backhand', Math.min(1, (k % 1) * 1.45));
      } else court.userData.pose?.('idle', 0);
    }
    // 显隐：会所里的只在总监在会所一层时画；外面的只在总监在外面时画
    const inn = indoors();
    for (const o of [win, queued, ...thankers.values()]) if (o) o.visible = shownAt(o.position.x, o.position.z);
    if (boardObj) boardObj.visible = inn && onFirst();
    if (shelfObj) shelfObj.visible = inn && onFirst();
    // 送走的人（走在路上，已经不是 win / queued）
    for (const wk of walkers) wk.obj.visible = shownAt(wk.obj.position.x, wk.obj.position.z);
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
    hint: () => hintNow(),
    ring: () => openRing(curObj()),
    pos: () => ({
      win: win ? [win.position.x, win.position.z] : null,
      mode,
      racketAt,
      visit: visitId,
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
      boardUnread: st().lessons.length - boardRead,
      pending: [...pendingLesson.keys()],
    }),
  };
}
