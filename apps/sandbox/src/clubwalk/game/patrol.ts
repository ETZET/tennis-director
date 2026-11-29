// S5 场地巡查（交警开罚单的翻版）的演出。子代理 PATROL 负责；数都在 clubsite/game/s5-patrol.ts 里算，这里只演、只调命令。
// 说明：docs/lab/2026-11-26-stier/patrol.md。
//
// 玩家视角（review-3 版，照原版警察：局长讲三句 → 车载电脑 → 夹板罚单 → 司机一句"我讨厌吃罚单"）：
//   开工前老场地经理头上一个 "!"（来访），点他：他当面讲三句（最后一句"剩下的你自己看"），把平板塞到总监手里。之后不再有任何说明。
//   三片场上那组人，离总监最近的那个人头上一个平板图标（有这件活）。点他 = 圆环：对话 / 查平板（他们正在打一分时：现在查 / 等一分）。
//   查平板：总监走到他跟前看一眼（手环、鞋底、狗），平板和提醒单一起递到手上——平板只写事实（订场、登记几人、每个人一排格子、会籍到哪天，过了红字），
//   提醒单上勾违规（每项只写罚款数），右下交单：一项没勾 = 放过（手），勾了 = 开单（✓）。点人 → 查平板 → 勾 → 交单，四下。
//   手里拿着平板（拿 / 放格里那块 / 经理刚交的）时点组里的人，直接走过去开平板（工具决定手指做什么），三下；动作键也是"查平板"（Interactable.tool）。
//   后果由人当场说一句、一个表情（host.say）：被开单的"我讨厌吃罚单"，放过的"谢了，总监"，排队的人嘀咕；开错了他嚷出真相。
//   一单开完一个完成小块（罚款 + 不带数字的条）；升阶段时老场地经理又来一趟，说一句。第二天的后果照旧走来访。
import * as THREE from 'three';
import {
  afterShown,
  brief,
  briefed,
  dogOwner,
  type Effect,
  FEE,
  focusOf,
  groupDay,
  look,
  markShown,
  moodToward,
  needOf,
  open,
  PATROL_GROUPS,
  type PatrolCtx,
  pass,
  pendingAfter,
  pendingMarks,
  record,
  report,
  reportedToday,
  type S5State,
  seen,
  type TabletView,
  type Trait,
  ticket,
  truth,
  truthOf,
  unlocked,
  V_NAME,
  type Violation,
  view,
} from '../../clubsite/game/s5-patrol';
import { CLOSE_MIN } from '../../clubsite/game/types';
import { registerActionIcon } from '../../clubsite/hud';
import type { PeopleCtx } from '../../clubsite/people/props';
import type { Item } from '../../clubsite/play';
import type { GameHost } from './host';
import { courtCenter, edgeAt, GROUP_SPECS, type GroupNow, groupsNow } from './patrol-groups';
import { type Cell, cellIcon, faceIcon, V_ICON } from './patrol-icons';
import { buildDog, buildTablet, type Dog } from './patrol-props';
import { openTablet, type TabletOpen, type TabletPage, type TabletRow } from './patrol-tablet';

/** 提醒单上每一项的名字（≤ 4 个字） */
const V_SHORT: Record<Violation, string> = {
  nobook: '没订场',
  guest: '没登记',
  overtime: '超时',
  shoes: '黑底鞋',
  expired: '会籍过期',
  dog: '带狗',
};

/** 开错了：他当场嚷出来的那句（就是真相，*词* 标红） */
const SAYS_FAKE: Record<Violation, string> = {
  nobook: '我*订了场*的！',
  guest: '他*登记*过了！',
  overtime: '还*没到点*呢！',
  shoes: '我穿的*白底鞋*！',
  expired: '我*会籍*还有效！',
  dog: '那*不是*我的狗！',
};

const TXT = {
  book: '巡查平板',
  check: '查平板',
  now: '现在查',
  wait: '等一分',
  /** 老场地经理开工前的三句（最后一句放手） */
  brief: ['球场归你巡了，平板拿着', '没把握的单，别开', '剩下的你自己看'],
  /** 升阶段：他又来一趟 */
  promote: '干得不错，平板给你更新了',
  /** 攒够错单：董事会来电（总监自己的手机） */
  call: '董事会：又开错了？',
  /** 巡场报告（保安那一半） */
  reportAsk: '今天场上怎么样？',
  reportTitle: '巡场报告',
  reportOk: '记下了，辛苦',
  reportWrong: '这条不对吧？',
  reportEmpty: '没事就好',
  saysFair: ['我讨厌吃罚单', '好吧，我认', '唉……行吧'],
  saysThreat: '明天我不来了',
  saysSpared: '谢了，总监',
  saysClean: '辛苦了，总监',
  saysWitness: ['凭什么他们可以？', '我们排了半天！', '不公平'],
  saysQueueGlad: '总算有人管了',
  saysDisturb: '打着球呢！',
  saysWait: '……这就停',
  saysDone: '刚查过了',
  saysGrudge: '哼',
  saysThanks: '昨天谢了',
  saysWronged: '还冤枉我呢',
  saysProxy: (n: string) => `你罚了我家${n}？`,
  /** 第二天来找总监时说的一句（按原因；≤ 12 字） */
  visit: {
    proud: '当众罚我？场我退了',
    grudge: '那张单我记着呢',
    sore: '算了，今天不打了',
    fair: '放他们过？我不订了',
    social: '谢了！我带朋友来入会',
    spender: '谢了，我订了节课',
    focused: '',
  } as Record<Trait, string>,
  visitDone: { cancel: '退订', bring: '朋友入会', lesson: '买课' },
  saysBring: '我带朋友来入会了',
  saysCancel: '今天不打了',
  ticket: '提醒单',
  booked: (n: string, k: number) => `${n} 订·${k}人`,
  noBook: '没人订',
  until: (d: number) => `会籍到D${d}`,
};

/** 谁来交代规矩（老场地主管雷；不在就是场地维护罗莎、格斯） */
const BRIEFERS = ['ray', 'rosa', 'gus'];

/** 走到他跟前（米）：到了就看一眼；看完平板递上来 */
const LOOK_R = 2.4;
const LOOK_SEC = 0.6;
/** 在场边等了这么久，这组人看见你在等，停下来让你查（三片场一样） */
const MAX_WAIT = 8;
const PAUSE_SEC = 8;
/** 挥拍的姿势（打一分的时候才有） */
const SWING = new Set(['forehand', 'backhand', 'serve', 'dink', 'dinkB', 'volley', 'smash', 'lob']);

const hm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

type Job = {
  /** walk 走过去（打着一分就走到场边）→ wait 场边等这一分 → ready 判断下一步 → look 看一眼 → 平板 */
  kind: 'walk' | 'wait' | 'ready' | 'look';
  gid: string;
  who: string;
  /** 现在就查（打着一分也不等，会打断） */
  rush: boolean;
  t: number;
  tries: number;
  /** 连着多久没路可走还在动（玩家自己拿手指走了） */
  free: number;
};

export function presentPatrol(host: GameHost): void {
  const { cast, play, kit, hud, game, attention } = host;
  if (!cast) return;
  /** 名字一律用演员表的叫法（中文界面中文名） */
  const nm = (id: string | null | undefined) => (id ? (cast?.nameOf(id) ?? id) : '');
  // 纯逻辑写日志时也用这个叫法
  game.provide('cast.name', (id: string) => cast.nameOf(id));
  const ctx = host.director.userData.peopleCtx as PeopleCtx | undefined;
  const dogs = new Map<string, { dog: Dog; spot: THREE.Vector3 }>();
  const lookT = new Map<string, number>();
  const temp = new Map<string, number>();
  const away = new Map<THREE.Object3D, number>();
  const facing = new Map<THREE.Object3D, number>();
  const proxied = new Set<string>();
  let groups: GroupNow[] = [];
  let scanT = 0;
  let marksT = 0;
  let briefT = 0;
  let modal = false;
  let job: Job | null = null;
  let tablet: TabletOpen | null = null;
  let simT = 0;
  /** 升了阶段、经理还没来说那一句（第几阶段） */
  let promoteFor: number | null = null;
  const pushed = new Map<string, string>();
  const say = (() => {
    const r = game.rng('s5:say');
    return (list: readonly string[]) => list[Math.floor(r() * list.length)];
  })();

  const out = () => play.held()?.id === 's5:tablet';
  const st = () => game.st<S5State>('s5');
  const dpos = () => host.director.position;
  const tv = new THREE.Vector3();
  const flat = (o: THREE.Object3D) => {
    o.getWorldPosition(tv);
    return Math.hypot(tv.x - dpos().x, tv.z - dpos().z);
  };

  // ── 正在打一分：三片场一个判断 ──
  // 每组记"有人开始挥拍"的时刻和两拍之间的平均间隔（红土、硬地、匹克球的节奏不一样，各自量）；
  // 最近一拍离现在不到 1.6 个间隔（夹在 1.2–2.5 秒）= 这一分还在打。在场边等满 MAX_WAIT 秒，这组人停下来让你查 PAUSE_SEC 秒。
  const swings = new Map<string, { last: number; gap: number; on: Set<string> }>();
  const paused = new Map<string, number>();
  const playing = (g: GroupNow) => {
    if (simT < (paused.get(g.spec.id) ?? -1)) return false;
    const t = swings.get(g.spec.id);
    if (!t) return false;
    return simT - t.last < Math.max(1.2, Math.min(2.5, t.gap * 1.6));
  };
  function trackSwings() {
    for (const g of groups) {
      let t = swings.get(g.spec.id);
      if (!t) {
        t = { last: -99, gap: 1.4, on: new Set() };
        swings.set(g.spec.id, t);
      }
      for (const m of g.members) {
        const sw = SWING.has(m.obj.userData.poseName?.() as string);
        if (sw && !t.on.has(m.id)) {
          const dt = simT - t.last;
          if (dt > 0.25 && dt < 4) t.gap = t.gap * 0.8 + dt * 0.2;
          t.last = simT;
          t.on.add(m.id);
        } else if (!sw) t.on.delete(m.id);
      }
    }
  }
  const groupOf = (gid: string) => groups.find((g) => g.spec.id === gid) ?? null;
  const groupWith = (id: string) => groups.find((g) => g.members.some((m) => m.id === id)) ?? null;
  const pctx = (g: GroupNow): PatrolCtx => ({ witnesses: g.queue.map((q) => q.id), favor: (id) => cast.favor(id) });
  /** 一个人头上的临时小圆牌（几秒） */
  const tempMark = (
    key: string,
    obj: THREE.Object3D,
    icon: string,
    tone: 'plain' | 'gain' | 'loss' | 'coin',
    sec: number,
  ) => {
    attention.mark(key, obj, icon, { tone, priority: 20 });
    temp.set(key, simT + sec);
  };
  /** 他转过头来看总监几秒 */
  const faceMe = (obj: THREE.Object3D, sec: number) => {
    away.delete(obj);
    facing.set(obj, simT + sec);
  };

  // ── 平板：手里的工具（经理当面交的；之后是"手里的东西"：叠在动作键上面的拿 / 放格里，点了拿出来 / 收起来，locked 1） ──
  function giveTablet() {
    if (!ctx) return;
    play.item('s5:tablet')?.remove();
    const it: Item = play.addItem({
      id: 's5:tablet',
      name: TXT.book,
      obj: buildTablet(ctx),
      radius: 0.6,
      droppable: false,
    });
    play.give(it);
  }
  function toggle() {
    if (modal) return;
    if (out()) {
      play.take()?.remove();
      clearGroupMarks();
      kit.ring('s5:look', null);
      kit.ring('s5:wait', null);
      job = null;
      return;
    }
    giveTablet();
  }
  let bookAdded = false;
  const addBook = () => {
    if (bookAdded) return;
    bookAdded = true;
    hud.hand({ id: 's5:tablet', icon: 's5-tablet', label: TXT.book, onTap: toggle, on: out });
  };
  if (briefed(game)) addBook();
  // 拿着平板时：场景里的人不抢动作键、点屏幕不选人（点组里的人 = 巡查）
  cast.mute(() => out());

  // ── 老场地经理：开工前当面讲三句、交平板；升阶段时又来一趟（都走来访：他头上 "!"，点他） ──
  function pickBriefer(): string | null {
    let best: string | null = null;
    let bd = Number.POSITIVE_INFINITY;
    for (const id of BRIEFERS) {
      const o = cast?.objOf(id);
      if (!o) continue;
      // 雷优先（老场地主管），不在才找别人
      const d = flat(o) + (id === 'ray' ? -1000 : 0);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }
  function doBrief(who: string) {
    const fresh = brief(game);
    const obj = cast?.objOf(who);
    if (obj) faceMe(obj, 10);
    TXT.brief.forEach((line, i) => {
      setTimeout(() => host.say(who, line, i === TXT.brief.length - 1 ? 'happy' : undefined, { sec: 3 }), i * 3100);
    });
    // 第一句的时候把平板塞到总监手里（手里空着才塞），讲完收起来（拿 / 放格里）：手不一直占着，要用时圆环里"查平板"自己会拿出来
    let lent = false;
    setTimeout(() => {
      lent = fresh && !play.held();
      if (lent) giveTablet();
      addBook();
    }, 600);
    setTimeout(
      () => {
        if (lent && out() && !modal && !job) play.take()?.remove();
      },
      TXT.brief.length * 3100 + 400,
    );
  }
  function doPromote(who: string) {
    promoteFor = null;
    const obj = cast?.objOf(who);
    if (obj) faceMe(obj, 4);
    host.say(who, TXT.promote, 'happy', { sec: 3.2 });
  }
  /** 巡场报告（保安那一半）：三片场都有了结论，或者到了下午四点，经理来要一张"今天场上发生了什么"。报对给钱、报错不给，事先不说；可以空着交 */
  let askedReport = 0;
  function doReport(who: string) {
    askedReport = game.s.clock.day;
    const obj = cast?.objOf(who);
    if (obj) faceMe(obj, 6);
    host.say(who, TXT.reportAsk, '?', { sec: 2.4 });
    setTimeout(async () => {
      const r = await host.closeup({
        f: 's5',
        surface: 'paper',
        title: TXT.reportTitle,
        icon: 's5-tablet',
        confirm: true,
        items: unlocked(st().stage).map((v) => ({ kind: 'check', id: v, icon: V_ICON[v], text: V_NAME[v] })),
      });
      if (!r.ok) return;
      const res = report(game, r.checked as Violation[]);
      if (!res.ok) return;
      if (res.wrong.length) host.say(who, TXT.reportWrong, '?');
      else if (res.paid) {
        host.say(who, TXT.reportOk, 'happy');
        host.done(TXT.reportTitle, res.paid, { icon: 's5-tablet' });
      } else host.say(who, TXT.reportEmpty);
    }, 900);
  }
  const reportDue = () =>
    !reportedToday(game) &&
    askedReport !== game.s.clock.day &&
    (PATROL_GROUPS.every((x) => groupDay(game, x.id)?.verdict) || game.s.clock.minute >= 16 * 60);
  function stepBrief() {
    const need = !briefed(game) ? 'brief' : promoteFor != null ? 'promote' : reportDue() ? 'report' : null;
    if (!need) return;
    const id =
      need === 'brief' ? 's5:brief' : need === 'promote' ? `s5:promote:${promoteFor}` : `s5:report:${game.s.clock.day}`;
    if (host.visits.active() === id) return;
    const who = pickBriefer();
    if (!who) return;
    if (pushed.get(id) === who && host.visits.queued().includes(id)) return;
    pushed.set(id, who);
    host.visits.push({
      id,
      who,
      f: 's5',
      icon: 's5-tablet',
      expires: need === 'report' ? 6 * 60 : 24 * 60,
      open: () => (need === 'brief' ? doBrief(who) : need === 'promote' ? doPromote(who) : doReport(who)),
    });
  }

  // ── 点人：圆环里"查平板"（打着一分时：现在查 / 等一分） ──
  const canCheck = (id: string | null): GroupNow | null => {
    if (!id || !briefed(game) || modal) return null;
    const g = groupWith(id);
    if (!g || groupDay(game, g.spec.id)?.verdict) return null;
    return g;
  };
  host.ringItem('s5:check', (w) => {
    const g = canCheck(w.id);
    if (!g || !w.id) return null;
    const id = w.id;
    const waiting = job?.kind === 'wait' && job.gid === g.spec.id;
    const rush = waiting || playing(g);
    return {
      id: 's5:check',
      icon: 's5-tablet',
      label: rush ? TXT.now : TXT.check,
      priority: 10,
      pick: () => {
        if (waiting && job) job.rush = true;
        else startCheck(g.spec.id, id, rush);
      },
    };
  });
  host.ringItem('s5:wait', (w) => {
    const g = canCheck(w.id);
    if (!g || !w.id || !playing(g) || (job?.kind === 'wait' && job.gid === g.spec.id)) return null;
    const id = w.id;
    return {
      id: 's5:wait',
      icon: 'clock',
      label: TXT.wait,
      priority: 9,
      pick: () => void startCheck(g.spec.id, id, false),
    };
  });

  // ── 手里拿着平板：点组里的人直接查（不出圆环）、画面边的指针 = 往那片场走 ──
  host.tap.register({
    id: 's5:patrol',
    priority: 15,
    hit(x, y, w, h) {
      if (!out() || modal || play.isBusy() || !briefed(game)) return null;
      const hit = hitTest(x, y, w, h);
      return hit ? () => tapMember(hit.gid, hit.who) : null;
    },
  });
  // 动作键（备用）：拿着平板站在组里的人旁边 = "查平板"
  registerActionIcon(TXT.check, 's5-tablet');
  let actTarget: { gid: string; who: string; obj: THREE.Object3D } | null = null;
  const actAt = new THREE.Vector3();
  play.add({
    id: 's5:check',
    at: () => {
      if (!actTarget) return actAt.set(0, -999, 0);
      actTarget.obj.getWorldPosition(actAt);
      actAt.y += 1;
      return actAt;
    },
    radius: 2.6,
    priority: 3,
    tool: 's5:tablet',
    noMark: true,
    autoUse: false,
    label: TXT.check,
    canUse: () => out() && !modal && !!actTarget && briefed(game),
    onUse: () => {
      if (actTarget) startCheck(actTarget.gid, actTarget.who, false);
    },
  });
  function pickActTarget() {
    actTarget = null;
    if (!out()) return;
    let bd = 2.6;
    for (const g of groups) {
      if (groupDay(game, g.spec.id)?.verdict) continue;
      for (const m of g.members) {
        const d = flat(m.obj);
        if (d < bd) {
          bd = d;
          actTarget = { gid: g.spec.id, who: m.id, obj: m.obj };
        }
      }
    }
  }

  const hv = new THREE.Vector3();
  /** 这组的指针在画面边上的哪儿（不在边上 = null） */
  function edgeOf(gid: string, W: number, H: number): { x: number; y: number } | null {
    const key = `s5:g:${gid}`;
    const at = groupAt.get(gid);
    if (!at || attention.shown(key) !== 'edge') return null;
    const p = play.project(at(), W, H);
    return { x: Math.max(22, Math.min(W - 22, p.x)), y: Math.max(64, Math.min(H - 70, p.y)) - 16 };
  }
  function hitTest(x: number, y: number, W: number, H: number): { gid: string; who: string | null } | null {
    let best: { gid: string; who: string | null } | null = null;
    let bd = 34;
    for (const g of groups) {
      for (const m of g.members) {
        m.obj.getWorldPosition(hv);
        hv.y += 1.3;
        const p = play.project(hv, W, H);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) {
          bd = d;
          best = { gid: g.spec.id, who: m.id };
        }
      }
    }
    if (best) return best;
    for (const spec of GROUP_SPECS) {
      const p = edgeOf(spec.id, W, H);
      if (p && Math.hypot(p.x - x, p.y - y) < 34) return { gid: spec.id, who: null };
    }
    return null;
  }

  function tapMember(gid: string, who: string | null) {
    const g = groupOf(gid);
    const m = who ? (g?.members.find((x) => x.id === who) ?? null) : null;
    if (groupDay(game, gid)?.verdict) {
      if (m) host.say(m.obj, TXT.saysDone);
      return;
    }
    if (!m || !g) {
      // 画面外的组：往那片场边走
      const spec = GROUP_SPECS.find((s) => s.id === gid);
      if (!spec) return;
      const [cx] = courtCenter(spec);
      const [ex, ez] = edgeAt(spec, cx);
      play.walkTo(ex, ez);
      return;
    }
    // 在场边等着的时候再点他 = 现在就查（会打断这一分）
    if (job?.kind === 'wait' && job.gid === gid) {
      job.rush = true;
      return;
    }
    startCheck(gid, m.id, false);
  }

  /** 去查他：走过去（打着一分、不急 = 走到场边等）→ 看一眼 → 平板递上来 */
  function startCheck(gid: string, who: string, rush: boolean) {
    const g = groupOf(gid);
    const m = g?.members.find((x) => x.id === who);
    if (!g || !m) return;
    job = { kind: 'ready', gid, who, rush, t: 0, tries: 0, free: 0 };
  }

  /** 走到他跟前；打着一分、不急就先走到场边（不进场） */
  function startWalk(j: Job): boolean {
    const g = groupOf(j.gid);
    const m = g?.members.find((x) => x.id === j.who);
    if (!g || !m) return false;
    m.obj.getWorldPosition(tv);
    const ok = playing(g) && !j.rush ? walkEdge(g, tv.x) : walkNear(tv);
    if (!ok) job = null;
    return ok;
  }
  function walkEdge(g: GroupNow, x: number): boolean {
    const [ex, ez] = edgeAt(g.spec, x);
    return play.walkTo(ex, ez) || play.walkTo(ex, ez - 1) || play.walkTo(ex + 2, ez);
  }
  function walkNear(p: THREE.Vector3): boolean {
    const dx = dpos().x - p.x;
    const dz = dpos().z - p.z;
    const a0 = Math.atan2(dz, dx);
    for (const r of [1.3, 2]) {
      for (let k = 0; k < 8; k++) {
        const a = a0 + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 4;
        if (play.walkTo(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)) return true;
      }
    }
    return false;
  }

  function stepJob(dt: number) {
    if (!job) return;
    const j = job;
    j.t += dt;
    const g = groupOf(j.gid);
    const m = g?.members.find((x) => x.id === j.who);
    const cancel = () => {
      job = null;
      kit.ring('s5:wait', null);
    };
    if (!g || !m || groupDay(game, j.gid)?.verdict) return cancel();
    // 玩家自己拿手指走了：不跟他抢（路走完了还在滑的那一下不算：要连着 0.6 秒没路可走还在动）
    if (!play.pathLeft() && play.state().speed > 0.1) j.free += dt;
    else j.free = 0;
    if (j.free > 0.6 && j.t > 0.4 && j.kind !== 'ready') return cancel();
    const d = flat(m.obj);
    const busy = playing(g) && !j.rush;
    switch (j.kind) {
      case 'ready': {
        if (d > LOOK_R + 0.6) {
          j.kind = 'walk';
          j.t = 0;
          startWalk(j);
          return;
        }
        if (busy) {
          j.kind = 'wait';
          j.t = 0;
          return;
        }
        if (!groupDay(game, j.gid)?.looked.includes(m.id)) {
          j.kind = 'look';
          j.t = 0;
          return;
        }
        if (play.pathLeft()) play.walkTo(dpos().x, dpos().z);
        job = null;
        void runTablet(j.gid, m.id);
        return;
      }
      case 'look': {
        // 站在他旁边看一眼（stepLook 在转圈）；看完了平板递上来
        if (groupDay(game, j.gid)?.looked.includes(m.id)) {
          j.kind = 'ready';
          return;
        }
        if (j.t > 3 || d > LOOK_R + 0.6) {
          j.kind = 'walk';
          j.t = 0;
          startWalk(j);
        }
        return;
      }
      case 'wait': {
        if (busy) {
          kit.ring('s5:wait', host.director, Math.min(1, j.t / MAX_WAIT), 'clock');
          if (j.t < MAX_WAIT) return;
          // 等够了：他们看见你在等，停下来
          paused.set(g.spec.id, simT + PAUSE_SEC);
          host.say(m.obj, TXT.saysWait, 'wait');
          faceMe(m.obj, 1.8);
        }
        kit.ring('s5:wait', null);
        j.kind = 'ready';
        j.t = 0;
        return;
      }
      case 'walk': {
        if (d <= LOOK_R - 0.2) {
          if (play.pathLeft()) play.walkTo(dpos().x, dpos().z);
          j.kind = 'ready';
          j.t = 0;
          return;
        }
        if (!play.pathLeft() && j.t > 0.3) {
          // 路走完了还没到：打着一分 → 在场边等；不然重新找路
          if (busy) {
            j.kind = 'wait';
            j.t = 0;
            return;
          }
          if (++j.tries > 6) return cancel();
          m.obj.getWorldPosition(tv);
          if (!walkNear(tv)) return cancel();
          j.t = 0;
        }
        return;
      }
    }
  }

  // ── 平板 + 提醒单（手的特写） ──
  async function runTablet(gid: string, who: string) {
    const g = groupOf(gid);
    const me = g?.members.find((x) => x.id === who);
    const v0 = view(game, gid);
    if (!g || !me || !v0 || v0.verdict) return;
    // 静场（别的玩法要一个安静的屏幕）时不开
    const hushBy = host.hushed();
    if (hushBy && hushBy !== 's5') return;
    modal = true;
    hud.focus(me.obj);
    // 手里空着：总监把平板拿出来看（看完收回去）；手里本来拿着平板就照旧
    const lent = !play.held();
    if (lent) giveTablet();
    try {
      me.obj.getWorldPosition(tv);
      play.busy({ name: 's5-tablet', dur: 0.5, pose: 'idle', face: [tv.x, tv.z] });
      const o = open(game, gid, playing(g));
      if (o.effects.length) {
        host.say(me.obj, TXT.saysDisturb, 'grr');
        applyEffects(o.effects, null);
      }
      const v = view(game, gid);
      if (!v || v.verdict) return;
      tablet = openTablet({
        page: tabletPage(v),
        lines: unlocked(v.stage).map((x) => ({ id: x, icon: V_ICON[x], text: V_SHORT[x], fee: FEE[x] })),
        who,
        nameOf: nm,
        onWho: (id) => hud.focus(g.members.find((x) => x.id === id)?.obj ?? me.obj),
      });
      const r = await tablet.done;
      tablet = null;
      if (r.verdict === 'ticket' && r.items.length) doTicket(g, r.who, r.items as Violation[]);
      else if (r.verdict === 'pass') doPass(g, r.who);
    } finally {
      tablet = null;
      modal = false;
      hud.focus(null);
      if (lent && out()) play.take()?.remove();
    }
  }

  /** 平板上一页：订场一排 + 人 + 客人（每人一排格子）+ 这一阶段要抓的（图标 + 不带数字的条）。只有事实 */
  function tabletPage(v: TabletView): TabletPage {
    const clock = v.stage >= 1;
    const by = v.bookedBy ? cast?.person(v.bookedBy) : undefined;
    let booking: TabletPage['booking'];
    if (by) {
      const from = v.booked ? v.from : 16 * 60;
      const to = v.booked ? v.to : 18 * 60;
      booking = {
        icon: faceIcon(by),
        text: TXT.booked(nm(by.id), v.registered),
        value: `${hm(from)}-${to >= CLOSE_MIN ? '22:00' : hm(to)}`,
        // 时段对不上现在几点（平板上有钟以后才标）
        bad: clock && (v.now >= to || v.now < from),
      };
    } else booking = { icon: 's5-nobook', text: TXT.noBook, bad: true };
    const people: TabletRow[] = [];
    const guests: TabletRow[] = [];
    const seenAs = (x: boolean | null | undefined, good: boolean): Cell['state'] =>
      x === null || x === undefined ? 'unknown' : x === good ? 'ok' : 'bad';
    for (const p of v.people) {
      const cp = cast?.person(p.id);
      if (!cp) continue;
      const rec = record(game, p.id);
      const recTxt = rec.fake
        ? ` 冤${rec.fake}`
        : rec.ticketed
          ? ` 罚${rec.ticketed}`
          : rec.spared
            ? ` 放${rec.spared}`
            : '';
      const cells = [cellIcon('band', seenAs(p.band, true))];
      if (p.shoes !== undefined) cells.push(cellIcon('shoes', seenAs(p.shoes, false)));
      if (p.dog !== undefined) cells.push(cellIcon('dog', seenAs(p.dog, false)));
      const row: TabletRow = { id: p.id, face: faceIcon(cp), name: `${nm(p.id)}${recTxt}`, cells };
      if (typeof p.expiry === 'number') {
        row.note = TXT.until(p.expiry);
        row.noteBad = p.expiry < v.day;
      }
      (p.guest ? guests : people).push(row);
    }
    return {
      title: v.name,
      sub: clock ? `D${v.day} ${hm(v.now)}` : undefined,
      focus: { icons: focusOf(v.stage).map((x) => V_ICON[x]), progress: v.need ? v.progress / v.need : 1 },
      booking,
      people,
      guests,
    };
  }

  /** 好感变化：演员表里改（人物卡"最近"留一行），人头上只冒心 / 皱眉脸，不飘数（第 0 条）。skip = 已经当场说了话的那个人 */
  function applyEffects(list: readonly Effect[], skip: string | null) {
    let k = 0;
    const shown = new Set<string>();
    for (const e of list) {
      const d = cast?.nudge(e.who, e.delta, e.line) ?? 0;
      const obj = cast?.objOf(e.who);
      if (!obj || Math.abs(d) < 0.05 || shown.has(e.who) || e.who === skip) continue;
      shown.add(e.who);
      const good = d > 0;
      const t = 250 * k++;
      setTimeout(() => tempMark(`s5:t:f:${e.who}`, obj, good ? 'heart' : 'grr', good ? 'gain' : 'loss', 3.5), t);
      if (!good && e.why !== 'witness') away.set(obj, simT + 2.5);
      if (good) faceMe(obj, 2);
    }
  }

  function doTicket(g: GroupNow, who: string, items: Violation[]) {
    const r = ticket(game, g.spec.id, who, items, pctx(g));
    if (!r.ok) return;
    const obj = cast?.objOf(who);
    if (r.fair) {
      // 他当场一句、一个表情；打算明天不来的人撂一句狠话（这是他的脸色，不是预告的数）
      if (obj) {
        host.say(obj, r.cancel ? TXT.saysThreat : say(TXT.saysFair), 'grr');
        away.set(obj, simT + 2.8);
      }
      // 排队的人看见了：有一个点头
      const q = g.queue[0];
      if (q) setTimeout(() => host.say(q.obj, TXT.saysQueueGlad, 'happy'), 1300);
      setTimeout(() => applyEffects(r.effects, who), 450);
      const s = st();
      // 完成小块：罚款 + 不带数字的条（这一阶段走到哪了）
      host.done(TXT.ticket, r.fee, {
        icon: 's5-ticket',
        progress: r.stageUp ? 1 : needOf(s.stage) ? s.progress / needOf(s.stage) : 1,
      });
      if (r.stageUp) promoteFor = s.stage;
      return;
    }
    // 开错了：他嚷出真相；排队的人皱眉
    if (obj) {
      host.say(obj, SAYS_FAKE[r.wrong[0]] ?? SAYS_FAKE.nobook, 'angry');
      faceMe(obj, 2.5);
    }
    applyEffects(r.effects, who);
    g.queue.forEach((q, i) => {
      setTimeout(() => tempMark(`s5:t:q:${q.id}`, q.obj, 'grr', 'loss', 3), 400 + i * 300);
    });
    // 攒够了错单：董事会打来电话（总监自己的手机）
    if (r.call) setTimeout(() => host.say(host.director, TXT.call, 's5-phone', { sec: 3.5 }), 2900);
  }

  function doPass(g: GroupNow, who: string) {
    const r = pass(game, g.spec.id, who, pctx(g));
    if (!r.ok) return;
    const obj = r.who ? cast?.objOf(r.who) : null;
    if (!r.items.length) {
      if (obj) host.say(obj, TXT.saysClean);
      return;
    }
    if (obj) {
      host.say(obj, TXT.saysSpared, 'heart');
      faceMe(obj, 2.5);
    }
    // 排队的人：一个个嘀咕（这是最像取舍的一刻）
    g.queue.forEach((q, i) => {
      setTimeout(() => host.say(q.obj, TXT.saysWitness[i % TXT.saysWitness.length], 'grr'), 1400 + i * 1500);
    });
    applyEffects(r.effects, r.who);
  }

  // ── 组的标记：这组里离总监最近的人头上一个平板图标（有这件活）。拿着平板时画面外的组变成画面边的指针 ──
  const centers = new Map<string, THREE.Vector3>();
  /** 每组标记指着的点（带头的人头顶，或者场地中间）：点画面边的指针用 */
  const groupAt = new Map<string, () => THREE.Vector3>();
  function clearGroupMarks() {
    for (const spec of GROUP_SPECS) attention.mark(`s5:g:${spec.id}`, null);
  }
  const onScreen = (p: THREE.Vector3) => {
    const s = play.project(p, innerWidth, innerHeight);
    return s.x > 8 && s.x < innerWidth - 8 && s.y > 40 && s.y < innerHeight - 40;
  };
  function groupMarks() {
    const isOut = out();
    for (const spec of GROUP_SPECS) {
      const gd = groupDay(game, spec.id);
      const g = groupOf(spec.id);
      let lead: { id: string; obj: THREE.Object3D } | undefined;
      let ld = Number.POSITIVE_INFINITY;
      for (const m of g?.members ?? []) {
        const d = flat(m.obj);
        if (d < ld) {
          ld = d;
          lead = m;
        }
      }
      let c = centers.get(spec.id);
      if (!c) {
        const [x, z] = courtCenter(spec);
        c = new THREE.Vector3(x, 2.5, z);
        centers.set(spec.id, c);
      }
      const cc = c;
      const lo = lead?.obj;
      const at = lo
        ? () => {
            lo.getWorldPosition(cc);
            cc.y += 2.3;
            return cc;
          }
        : () => {
            const [x, z] = courtCenter(spec);
            return cc.set(x, 2.5, z);
          };
      groupAt.set(spec.id, at);
      const key = `s5:g:${spec.id}`;
      // 查过的组不再占预算；没拿平板时只标画面里的（不往画面边上挤指针）
      if (gd?.verdict || (!isOut && !(lo && onScreen(at())))) attention.mark(key, null);
      else attention.mark(key, lead?.obj ?? at, 's5-tablet', { tone: 'plain', priority: 5 });
    }
  }

  // ── 走近看：手环、鞋底、狗 ──
  function stepLook(dt: number) {
    const want = job?.kind === 'look' ? job.who : null;
    if (!out() && !want) {
      kit.ring('s5:look', null);
      return;
    }
    let best: { gid: string; id: string; obj: THREE.Object3D; d: number } | null = null;
    for (const g of groups) {
      const gd = groupDay(game, g.spec.id);
      if (!gd || gd.verdict) continue;
      for (const m of g.members) {
        if (gd.looked.includes(m.id)) continue;
        if (!out() && m.id !== want) continue;
        const d = flat(m.obj);
        // 正要看的那个人优先（旁边站着别人也先看他）
        const isWant = m.id === want;
        const r = isWant ? LOOK_R + 0.6 : LOOK_R;
        if (d <= r && (!best || isWant || d < best.d) && !(best && best.d < 0)) {
          best = { gid: g.spec.id, id: m.id, obj: m.obj, d: isWant ? -1 : d };
        }
      }
    }
    if (!best) {
      kit.ring('s5:look', null);
      return;
    }
    const t = (lookT.get(best.id) ?? 0) + dt;
    lookT.set(best.id, t);
    kit.ring('s5:look', best.obj, t / LOOK_SEC, 's5-tablet');
    if (t < LOOK_SEC) return;
    kit.ring('s5:look', null);
    const r = look(game, best.gid, best.id);
    if (!r) return;
    const stage = st().stage;
    tempMark(`s5:look:${best.id}`, best.obj, r.band ? 's5-band' : 's5-noband', r.band ? 'plain' : 'loss', 5);
    const b = best;
    if (stage >= 1)
      setTimeout(() => kit.float(b.obj, '', r.shoes ? 'loss' : 'gain', r.shoes ? 's5-sole-bad' : 's5-sole-ok'), 300);
    if (stage >= 2 && r.dog) setTimeout(() => kit.float(b.obj, '', 'loss', 's5-dog'), 700);
  }

  // ── 狗：趴在场边（主人的包旁边）；是谁的要走近看人才知道 ──
  const dv = new THREE.Vector3();
  function stepDogs(dt: number) {
    if (!ctx) return;
    for (const g of groups) {
      const owner = dogOwner(game, g.spec.id);
      const obj = owner ? cast?.objOf(owner) : null;
      let d = dogs.get(g.spec.id);
      if (!d && obj) {
        obj.getWorldPosition(dv);
        const [ex, ez] = edgeAt(g.spec, dv.x + 1.5);
        d = { dog: buildDog(ctx), spot: new THREE.Vector3(ex - 0.7, dv.y, ez - 0.4) };
        host.scene.add(d.dog.obj);
        dogs.set(g.spec.id, d);
      }
      if (d) d.dog.step(dt, obj ? d.spot : null);
    }
  }

  // ── 今天的传闻：照今天排下的违规，挑一句随口的话（不说是哪片场、不写数） ──
  const RUMOR: Record<Violation, string> = {
    nobook: '有人嘀咕场被人占了',
    guest: '听说有人带客人没登记',
    overtime: '有人抱怨等场等太久',
    shoes: '场地上又有黑鞋印了',
    expired: '有会员好久没续卡了',
    dog: '刚才有人看见狗进了场',
  };
  const tellRumor = () => {
    if (!briefed(game)) return;
    const f = focusOf(st().stage);
    for (const grp of PATROL_GROUPS) {
      const v = groupDay(game, grp.id)?.plan.find((x) => f.includes(x));
      if (v) {
        host.rumors.offer({ f: 's5', line: RUMOR[v] });
        return;
      }
    }
  };
  tellRumor();
  game.on('core/dawn', tellRumor);

  // ── 第二天的后果 ──
  // 退场 / 带朋友来：那个人来找总监（来访：他头上 "!"，点他 / 他圆环里的 "!"）→ 他当场说一句 + 一个完成小块（钱）。
  // 第一次因为某种性子出事：纯逻辑发 s5/learn，这里记进人物卡（cast.learn）。
  game.on('s5/learn', (e) => {
    const d = e.data as { who: string; icon: string; line: string };
    cast?.learn(d.who, d.icon, d.line);
  });
  function stepMarks() {
    for (const m of pendingMarks(game)) {
      const obj = cast?.objOf(m.who);
      if (!obj || flat(obj) > 9) continue;
      markShown(game, m);
      if (m.kind === 'spared') {
        host.say(obj, TXT.saysThanks, 'heart');
        faceMe(obj, 2);
      } else host.say(obj, m.kind === 'fake' ? TXT.saysWronged : TXT.saysGrudge, 'grr');
    }
    for (const a of pendingAfter(game)) {
      afterShown(game, a);
      host.visits.push({
        id: `s5:after:${a.who}:${a.day}`,
        who: a.who,
        f: 's5',
        icon: a.kind === 'cancel' ? 's5-cancel' : 'coin',
        expires: 300,
        open: () => {
          const obj = cast?.objOf(a.who);
          const line = a.why ? TXT.visit[a.why] : a.kind === 'cancel' ? TXT.saysCancel : TXT.saysBring;
          if (obj) {
            host.say(obj, line, a.kind === 'cancel' ? 'grr' : 'happy', { sec: 3.2 });
            if (a.kind === 'cancel') away.set(obj, simT + 3);
            else faceMe(obj, 3);
          }
          // 钱（退订是负的；这笔天亮时已经进了账，这里只是让你看见是谁、多少）
          host.done(`${nm(a.who)} · ${TXT.visitDone[a.kind]}`, a.kind === 'cancel' ? -a.amount : a.amount, {
            icon: a.kind === 'cancel' ? 's5-cancel' : 'coin',
          });
        },
      });
    }
    for (const b of cast?.bound() ?? []) {
      if (flat(b.obj) > 9) continue;
      const kind = moodToward(game, b.id);
      const key = `s5:mood:${b.id}`;
      if (kind) {
        tempMark(key, b.obj, kind === 'spared' ? 'heart' : 'grr', kind === 'spared' ? 'gain' : 'loss', 0.8);
        if (kind !== 'spared') away.set(b.obj, simT + 0.8);
        continue;
      }
      // 被罚的人不在：他的家人在场边替他抱怨（每人一天一次）
      const p = cast?.person(b.id);
      const pk = `${game.s.clock.day}:${b.id}`;
      if (!p || proxied.has(pk)) continue;
      for (const t of p.ties) {
        if (t.kind !== 'family' && t.kind !== 'partner') continue;
        const k2 = moodToward(game, t.with);
        if ((k2 === 'ticketed' || k2 === 'fake') && !cast?.objOf(t.with)) {
          proxied.add(pk);
          host.say(b.obj, TXT.saysProxy(nm(t.with)), 'grr');
          tempMark(key, b.obj, 'grr', 'loss', 3);
          break;
        }
      }
    }
  }
  const awayPt = new THREE.Vector3();
  const headPt = new THREE.Vector3();
  /** 扭头（不想看你）/ 回头看你一眼 */
  function stepAway() {
    for (const [obj, until] of away) {
      if (simT > until) {
        obj.userData.lookAt?.(null);
        away.delete(obj);
        continue;
      }
      obj.getWorldPosition(awayPt);
      const dx = awayPt.x - dpos().x;
      const dz = awayPt.z - dpos().z;
      const d = Math.hypot(dx, dz) || 1;
      awayPt.set(awayPt.x + (dx / d) * 3, awayPt.y + 1.4, awayPt.z + (dz / d) * 3);
      obj.userData.lookAt?.(awayPt);
    }
    for (const [obj, until] of facing) {
      if (simT > until) {
        obj.userData.lookAt?.(null);
        facing.delete(obj);
        continue;
      }
      headPt.set(dpos().x, dpos().y + 1.4, dpos().z);
      obj.userData.lookAt?.(headPt);
    }
  }

  // ── 每步 ──
  host.onStep((dt) => {
    simT += dt;
    scanT -= dt;
    if (scanT <= 0) {
      scanT = 0.25;
      groups = groupsNow(cast);
      for (const g of groups)
        if (g.members.length >= 2)
          seen(
            game,
            g.spec.id,
            g.members.map((m) => m.id),
          );
      pickActTarget();
    }
    trackSwings();
    stepDogs(dt);
    // 静场（别的玩法）：平板收掉、不再走
    const hushBy = host.hushed();
    if (hushBy && hushBy !== 's5') {
      tablet?.close();
      job = null;
    }
    if (briefed(game) && !modal) {
      groupMarks();
      stepLook(dt);
      stepJob(dt);
    } else if (!briefed(game)) clearGroupMarks();
    for (const [k, until] of temp)
      if (simT > until) {
        attention.mark(k, null);
        temp.delete(k);
      }
    marksT -= dt;
    if (marksT <= 0) {
      marksT = 0.5;
      stepMarks();
    }
    briefT -= dt;
    if (briefT <= 0) {
      briefT = 1;
      stepBrief();
    }
    stepAway();
  });

  // 调试钩子（场景脚本、评判用）
  (window as unknown as Record<string, unknown>).__patrol = {
    out,
    toggle,
    state: () => st(),
    truth: (gid: string) => truth(game, gid),
    truthOf: (gid: string, who: string) => truthOf(game, gid, who),
    view: (gid: string) => view(game, gid),
    job: () => job,
    briefed: () => briefed(game),
    briefer: () => pickBriefer(),
    /** 开着的平板写给谁（没开 = null） */
    tablet: () => (tablet ? { who: tablet.who() } : null),
    groups: () =>
      groups.map((g) => ({
        gid: g.spec.id,
        playing: playing(g),
        members: g.members.map((m) => ({ id: m.id, d: +flat(m.obj).toFixed(1) })),
        queue: g.queue.map((m) => m.id),
      })),
    /** 一个人头上的屏幕位置（点他用） */
    screenOf: (id: string) => {
      const o = cast.objOf(id);
      if (!o) return null;
      o.getWorldPosition(hv);
      hv.y += 1.3;
      return play.project(hv, innerWidth, innerHeight);
    },
    pointer: (gid: string) => edgeOf(gid, innerWidth, innerHeight),
    tap: (gid: string, who: string | null) => tapMember(gid, who),
    check: (gid: string, who: string, rush = false) => startCheck(gid, who, rush),
  };
}
