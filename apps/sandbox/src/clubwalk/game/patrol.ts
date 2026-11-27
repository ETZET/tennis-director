// S5 场地巡查（交警开罚单的翻版）的演出。子代理 PATROL 负责；数都在 clubsite/game/s5-patrol.ts 里算，这里只演、只调命令。
// 说明：docs/lab/2026-11-26-stier/patrol.md。
//
// 玩家视角（最终版）：
//   右下角"平板"键 → 总监掏出巡查平板（再点收起）。三片场上那组人头顶一个小圆牌（平板 = 今天还没查，沙漏 = 正在打一分，
//   单子 / 手 / 叉 = 查过了）；那组在画面外时，注意力预算把它变成画面边的指针，点它就往那儿走。
//   点一个人：离得远 = 走到他跟前看一眼（手环、鞋底、狗），看完平板自己翻开；就在他旁边 = 翻开平板。正在打一分就先在场边等；
//   等的时候再点他 = 他回头看你一眼，贴着他冒两个图标（平板 = 现在就查，沙漏 = 再等等）。
//   平板只有原始事实，每个人一排图标格子（手环 / 鞋底 / 会籍 / 狗：灰 = 没看，绿 / 红 = 看到的样子），会籍写"到 D21"，标题上是今天 D2。
//   点哪一排就是给谁开单（标题跟着换名字）。按钮上只写罚款；别人会怎样不写（第 0 条）——看他的脸色、听他说的话、第二天他来找你。
import * as THREE from 'three';
import {
  afterShown,
  dogOwner,
  type Effect,
  FAKES_CALL,
  FEE,
  focusOf,
  groupDay,
  look,
  markShown,
  moodToward,
  open,
  PATROL_GROUPS,
  type PatrolCtx,
  pass,
  pendingAfter,
  pendingMarks,
  preview,
  record,
  type S5State,
  seen,
  stageName,
  type TabletView,
  TRAIT_LEARN,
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
import type { KitCard, KitRow } from '../../clubsite/hud';
import type { PeopleCtx } from '../../clubsite/people/props';
import type { Item } from '../../clubsite/play';
import type { GameHost } from './host';
import { courtCenter, edgeAt, GROUP_SPECS, type GroupNow, groupsNow } from './patrol-groups';
import { type Cell, faceIcon, rowIcon, V_ICON } from './patrol-icons';
import { buildDog, buildTablet, type Dog } from './patrol-props';

/** 开错单时那一项的真相（"他其实……"） */
const CLEAN: Record<Violation, string> = {
  nobook: '订了场',
  guest: '登记了',
  overtime: '还没到点',
  shoes: '穿的白底鞋',
  expired: '会籍有效',
  dog: '没带狗',
};

/** 转盘上每个盘下面的名字（≤ 4 个字） */
const V_SHORT: Record<Violation, string> = {
  nobook: '没订场',
  guest: '没登记',
  overtime: '超时',
  shoes: '黑底鞋',
  expired: '会籍过期',
  dog: '带狗',
};

const TXT = {
  btn: '巡查平板',
  tablet: '巡查平板',
  done: '今天查过了',
  ticket: '开单',
  pass: '放过',
  later: '等等',
  wheelTitle: (n: string) => `给 ${n} 开单`,
  booked: (k: number) => `订·${k}人`,
  noBook: '没人订',
  today: (d: number, m: number) => `D${d} ${hm(m)}`,
  until: (d: number) => `到D${d}`,
  ticketTitle: '提醒单',
  fakeTitle: '开错了',
  fakeRow: (n: string, v: Violation) => `${n}其实${CLEAN[v]}`,
  fakes: '错单',
  progress: '进度',
  board: '董事会来电',
  boardRow: `${FAKES_CALL} 张错单`,
  ok: '知道了',
  clear: '没毛病',
  passTitle: '放过',
  dayDone: '今天三片场都查完了',
  blocked: '过不去',
  goNow: '现在查',
  keepWait: '再等等',
  saysFair: ['好吧，我认', '下次注意', '唉……行吧'],
  saysFake: ['凭什么！', '我没有！', '看清楚再开！'],
  saysSpared: '谢了，总监',
  saysWitness: ['凭什么他们可以？', '我们排了半天！', '不公平'],
  saysQueueGlad: '总算有人管了',
  saysDisturb: '打着球呢！',
  saysWait: '……这就停',
  saysGrudge: '哼',
  saysThanks: '昨天谢了',
  saysWronged: '还冤枉我呢',
  saysProxy: (n: string) => `你罚了我家${n}？`,
  /** 被罚的人当场的狠话（他打算明天不来了） */
  saysThreat: '明天我不来了',
  /** 第二天来找总监时说的一句（按原因） */
  visit: {
    proud: '当着那么多人罚我？今天的场我退了',
    grudge: '昨天那张单我记着呢，今天不打了',
    sore: '算了，今天的场我退了',
    fair: '排了半天，你放他们过去？我不订了',
    social: '昨天谢了！我带朋友来入会',
    spender: '昨天谢了，我订了一节课',
    focused: '',
  } as Record<Trait, string>,
  visitRow: { cancel: '退订', bring: '朋友入会', lesson: '买课' },
  saysBring: '我带朋友来入会了',
  saysLesson: '我订了一节课',
  saysCancel: '今天不打了',
};

/** 就在他旁边（米）：点他 = 看平板；远了 = 走过去看一眼 */
const NEAR = 3.2;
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
  kind: 'walk' | 'wait' | 'look';
  gid: string;
  who: string;
  next: 'look' | 'card';
  t: number;
  tries: number;
  /** 连着多久没路可走还在动（玩家自己拿手指走了） */
  free: number;
};

export function presentPatrol(host: GameHost): void {
  const { cast, play, kit, hud, game } = host;
  if (!cast) return;
  // INTEG 在做的公共设施（还没有时退回老做法）：来访队列、人物卡上学到的认识
  const { attention } = host;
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
  let modal = false;
  let introDay = 0;
  let introStage = -1;
  let job: Job | null = null;
  let simT = 0;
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

  // ── 平板：右下角一个键，掏出来 / 收起来 ──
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
    if (!ctx) return;
    play.item('s5:tablet')?.remove();
    const it: Item = play.addItem({
      id: 's5:tablet',
      name: TXT.tablet,
      obj: buildTablet(ctx),
      radius: 0.6,
      droppable: false,
    });
    play.give(it);
    intro();
  }
  hud.addButton({ id: 's5:tablet', icon: 's5-tablet', label: TXT.btn, onTap: toggle, pressed: out });
  // 拿着平板时：场景里的人不抢动作键、点屏幕不选人（点人 = 巡查）
  cast.mute(() => out());

  /** 每天第一次掏平板（或者刚升了阶段）：这个阶段盯哪两种、各罚多少、错单几张（规矩本身，不是答案） */
  function intro() {
    const s = st();
    if (introDay === game.s.clock.day && introStage === s.stage) return;
    introDay = game.s.clock.day;
    introStage = s.stage;
    const f = focusOf(s.stage);
    const rows: KitRow[] = f.map((v) => ({ icon: V_ICON[v], text: V_NAME[v], value: `+${FEE[v]}` }));
    rows.push({ icon: 's5-wrong', text: TXT.fakes, value: `${s.fakes}/${FAKES_CALL}` });
    void kit.card({
      icon: 's5-tablet',
      title: `${stageName(s.stage)}${f.length ? ` ${s.progress}/${view(game, PATROL_GROUPS[0].id)?.need ?? 0}` : ''}`,
      rows,
      sec: 3.2,
    });
  }

  // ── 点人：拿着平板时，点那组里的人 ──
  host.tap.register({
    id: 's5:patrol',
    priority: 15,
    hit(x, y, w, h) {
      if (!out() || modal || play.isBusy()) return null;
      const hit = hitTest(x, y, w, h);
      return hit ? () => tapMember(hit.gid, hit.who) : null;
    },
  });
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
    // 画面边上的指针（预算画的；位置照 kit 贴边的算法估）
    for (const spec of GROUP_SPECS) {
      const p = edgeOf(spec.id, W, H);
      if (p && Math.hypot(p.x - x, p.y - y) < 34) return { gid: spec.id, who: null };
    }
    return null;
  }

  function tapMember(gid: string, who: string | null) {
    const gd = groupDay(game, gid);
    const g = groupOf(gid);
    const m = who ? (g?.members.find((x) => x.id === who) ?? null) : null;
    if (gd?.verdict) {
      if (m) kit.float(m.obj, TXT.done, 'plain', 's5-ok');
      return;
    }
    if (!m || !g) {
      // 画面外的组：往那片场边走
      const spec = GROUP_SPECS.find((s) => s.id === gid);
      if (!spec) return;
      const [cx] = courtCenter(spec);
      const [ex, ez] = edgeAt(spec, cx);
      if (!play.walkTo(ex, ez)) hud.pop(TXT.blocked, null, 1.6);
      return;
    }
    if (job?.kind === 'wait' && job.gid === gid) {
      // 等着的时候再点他：他回头看你一眼，贴着他冒两个图标（现在查 / 再等等），不直接扣分
      void askInterrupt(g, m);
      return;
    }
    if (flat(m.obj) <= NEAR) {
      if (playing(g)) {
        job = { kind: 'wait', gid, who: m.id, next: 'card', t: 0, tries: 0, free: 0 };
        return;
      }
      void runTablet(gid, m.id, false);
      return;
    }
    // 远：走到他跟前看一眼，看完平板自己翻开
    job = { kind: 'walk', gid, who: m.id, next: gd?.looked.includes(m.id) ? 'card' : 'look', t: 0, tries: 0, free: 0 };
    startWalk(job);
  }

  /** 等着的时候再点他：他回头看你，贴着他两个图标的小转盘（平板 = 现在就查，会打断这一分；沙漏 = 接着等） */
  async function askInterrupt(g: GroupNow, m: { id: string; obj: THREE.Object3D }) {
    const j = job;
    modal = true;
    faceMe(m.obj, 2.5);
    let go = false;
    try {
      const pick = await kit.wheel(m.obj, [
        { id: 'go', icon: 's5-tablet', label: TXT.goNow },
        { id: 'wait', icon: 'clock', label: TXT.keepWait },
      ]);
      go = pick?.[0] === 'go' && job === j;
    } finally {
      modal = false;
    }
    if (!go) return;
    job = null;
    kit.ring('s5:wait', null);
    void runTablet(g.spec.id, m.id, playing(g));
  }

  /** 走到他跟前；正在打一分就先走到场边（不进场） */
  function startWalk(j: Job): boolean {
    const g = groupOf(j.gid);
    const m = g?.members.find((x) => x.id === j.who);
    if (!g || !m) return false;
    m.obj.getWorldPosition(tv);
    const ok = playing(g) ? walkEdge(g, tv.x) : walkNear(tv);
    if (!ok) {
      hud.pop(TXT.blocked, null, 1.6);
      job = null;
    }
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
    if (!g || !m || groupDay(game, j.gid)?.verdict) {
      job = null;
      kit.ring('s5:wait', null);
      return;
    }
    // 玩家自己拿手指走了：不跟他抢
    // （路走完了还在滑的那一下不算：要连着 0.6 秒没路可走还在动）
    if (!play.pathLeft() && play.state().speed > 0.1) j.free += dt;
    else j.free = 0;
    if (j.free > 0.6 && j.t > 0.4) {
      job = null;
      kit.ring('s5:wait', null);
      return;
    }
    if (j.kind === 'look') {
      // 站在他旁边看一眼（stepLook 在转圈）；看完了平板自己翻开
      if (groupDay(game, j.gid)?.looked.includes(m.id)) {
        j.kind = 'wait';
        j.next = 'card';
        j.t = 0;
      } else if (j.t > 3 || flat(m.obj) > LOOK_R + 0.6) {
        j.kind = 'walk';
        j.t = 0;
        startWalk(j);
      }
      return;
    }
    if (j.kind === 'wait') {
      if (playing(g)) {
        kit.ring('s5:wait', host.director, Math.min(1, j.t / MAX_WAIT), 'clock');
        if (j.t < MAX_WAIT) return;
        // 等够了：他们看见你在等，停下来
        paused.set(g.spec.id, simT + PAUSE_SEC);
        play.say(m.obj, TXT.saysWait, 1.8);
        faceMe(m.obj, 1.8);
      }
      kit.ring('s5:wait', null);
      if (j.next === 'card' && flat(m.obj) <= NEAR + 1) {
        job = null;
        void runTablet(j.gid, m.id, false);
        return;
      }
      j.kind = 'walk';
      j.t = 0;
      startWalk(j);
      return;
    }
    // walk
    const d = flat(m.obj);
    if (d <= LOOK_R - 0.2) {
      if (play.pathLeft()) play.walkTo(dpos().x, dpos().z);
      if (playing(g)) {
        j.kind = 'wait';
        j.t = 0;
        return;
      }
      if (j.next === 'look' && !groupDay(game, j.gid)?.looked.includes(m.id)) {
        j.kind = 'look';
        j.t = 0;
        return;
      }
      job = null;
      void runTablet(j.gid, m.id, false);
      return;
    }
    if (!play.pathLeft() && j.t > 0.3) {
      // 路走完了还没到：打着一分 → 在场边等；不然重新找路
      if (playing(g)) {
        j.kind = 'wait';
        j.t = 0;
        return;
      }
      if (++j.tries > 6) {
        hud.pop(TXT.blocked, null, 1.6);
        job = null;
        return;
      }
      m.obj.getWorldPosition(tv);
      if (!walkNear(tv)) {
        hud.pop(TXT.blocked, null, 1.6);
        job = null;
      }
      j.t = 0;
    }
  }

  async function runTablet(gid: string, who: string, interrupt: boolean) {
    const g = groupOf(gid);
    const me = g?.members.find((x) => x.id === who);
    if (!g || !me) return;
    modal = true;
    let focus = who;
    const focusObj = () => g.members.find((x) => x.id === focus)?.obj ?? me.obj;
    hud.focus(me.obj);
    try {
      me.obj.getWorldPosition(tv);
      play.busy({ name: 's5-tablet', dur: 0.5, pose: 'idle', face: [tv.x, tv.z] });
      const o = open(game, gid, interrupt || playing(g));
      if (o.effects.length) {
        play.say(me.obj, TXT.saysDisturb, 2.4);
        applyEffects(o.effects);
      }
      for (;;) {
        const v = view(game, gid);
        if (!v || v.verdict) break;
        const card = tabletCard(v, focus);
        const done = pickRows(card.rowWho, focus, (id) => {
          focus = id;
          hud.focus(focusObj());
          return cardTitle(v, id);
        });
        const choice = await kit.card(card.card);
        done();
        if (choice === 'ticket') {
          const opts = unlocked(st().stage).map((x) => ({ id: x, icon: V_ICON[x], label: V_SHORT[x] }));
          const items = await kit.wheel(thumbAnchor, opts, { multi: true, title: TXT.wheelTitle(nm(focus)) });
          if (!items?.length) continue;
          await doTicket(g, focus, items as Violation[]);
          break;
        }
        if (choice === 'pass') {
          await doPass(g, focus);
          break;
        }
        break;
      }
    } finally {
      modal = false;
      hud.focus(null);
    }
  }
  /** 转盘钉在总监下方（拇指区；不盖住被开单的人） */
  const thumbV = new THREE.Vector3();
  const thumbAnchor = () => thumbV.set(dpos().x, dpos().y, dpos().z + 4.5);

  /**
   * 卡上点哪一排就选谁（kit 的卡没有"点一行"，这里在卡出来以后给那几排接上手指）：选中的那一排垫一层草帽色、
   * 至少 44 px 高；标题换成他的名字。返回"卡关了"时调的收尾。
   */
  function pickRows(rowWho: (string | null)[], first: string, onPick: (id: string) => string): () => void {
    let el: HTMLElement | null = null;
    let raf = 0;
    let tries = 0;
    const paint = (rows: HTMLElement[], id: string) =>
      rows.forEach((r, i) => {
        r.style.background = rowWho[i] === id ? 'rgba(232, 184, 96, 0.38)' : '';
        r.style.borderRadius = '3px';
      });
    const hook = () => {
      const cards = [...document.querySelectorAll<HTMLElement>('.kit-card')].filter((c) => !c.dataset.s5);
      el = cards[cards.length - 1] ?? null;
      if (!el) {
        if (++tries < 120) raf = requestAnimationFrame(hook);
        return;
      }
      el.dataset.s5 = '1';
      const rows = [...el.querySelectorAll<HTMLElement>('.kit-rows .kit-row')];
      const name = el.querySelector<HTMLElement>('.pxs-name');
      paint(rows, first);
      rows.forEach((r, i) => {
        const id = rowWho[i];
        if (!id) return;
        r.style.minHeight = '44px';
        r.style.cursor = 'pointer';
        r.style.touchAction = 'none';
        r.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          e.preventDefault();
        });
        r.addEventListener('pointerup', (e) => {
          e.stopPropagation();
          paint(rows, id);
          const t = onPick(id);
          if (name) name.textContent = t;
        });
      });
    };
    raf = requestAnimationFrame(hook);
    return () => cancelAnimationFrame(raf);
  }

  function cardTitle(v: TabletView, focus: string): string {
    return v.stage >= 1 ? `${nm(focus)} · ${TXT.today(v.day, v.now)}` : nm(focus);
  }

  /** 平板：订场一排（谁订的、几个人、几点到几点）+ 每个人一排图标格子。只有原始事实，结论不替玩家写 */
  function tabletCard(v: TabletView, focus: string): { card: KitCard; rowWho: (string | null)[] } {
    const rows: KitRow[] = [];
    const rowWho: (string | null)[] = [];
    const by = v.bookedBy ? cast?.person(v.bookedBy) : undefined;
    if (by) {
      const slot = v.booked
        ? `${hm(v.from)}–${v.to >= CLOSE_MIN ? '22:00' : hm(v.to)}`
        : // 别人的订场：另一个时段
          `${hm(16 * 60)}–${hm(18 * 60)}`;
      rows.push({ icon: faceIcon(by), text: TXT.booked(v.registered), value: slot });
    } else rows.push({ icon: 's5-booked', text: TXT.noBook });
    rowWho.push(null);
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
      const seen = (x: boolean | null | undefined, good: boolean): Cell['state'] =>
        x === null || x === undefined ? 'unknown' : x === good ? 'ok' : 'bad';
      const cells: Cell[] = [{ kind: 'band', state: seen(p.band, true) }];
      if (p.shoes !== undefined) cells.push({ kind: 'shoes', state: seen(p.shoes, false) });
      if (p.expiry !== undefined) cells.push({ kind: 'card', state: 'plain' });
      if (p.dog !== undefined) cells.push({ kind: 'dog', state: seen(p.dog, false) });
      rows.push({
        icon: rowIcon(cp, cells),
        text: `${nm(p.id)}${recTxt}`,
        value: p.expiry === undefined ? undefined : p.expiry === null ? '—' : TXT.until(p.expiry),
      });
      rowWho.push(p.id);
    }
    const pv = preview(game);
    const fee =
      pv.ticket.feeMin === pv.ticket.feeMax ? `+${pv.ticket.feeMin}` : `${pv.ticket.feeMin}–${pv.ticket.feeMax}`;
    return {
      rowWho,
      card: {
        icon: 's5-tablet',
        title: cardTitle(v, focus),
        rows,
        buttons: [
          { id: 'later', label: TXT.later },
          { id: 'pass', label: TXT.pass, icon: 's5-pass' },
          { id: 'ticket', label: TXT.ticket, icon: 's5-ticket', primary: true, gives: [{ icon: 'coin', value: fee }] },
        ],
      },
    };
  }

  /** 好感变化：演员表里改（人物卡"最近"留一行），人头上只冒心 / 皱眉脸，不飘数（第 0 条） */
  function applyEffects(list: readonly Effect[]) {
    let k = 0;
    const shown = new Set<string>();
    for (const e of list) {
      const d = cast?.nudge(e.who, e.delta, e.line) ?? 0;
      const obj = cast?.objOf(e.who);
      if (!obj || Math.abs(d) < 0.05 || shown.has(e.who)) continue;
      shown.add(e.who);
      const good = d > 0;
      const t = 250 * k++;
      setTimeout(() => tempMark(`s5:t:f:${e.who}`, obj, good ? 'heart' : 'grr', good ? 'gain' : 'loss', 3.5), t);
      if (!good && e.why !== 'witness') away.set(obj, simT + 2.5);
      if (good) faceMe(obj, 2);
    }
  }

  async function doTicket(g: GroupNow, who: string, items: Violation[]) {
    const r = ticket(game, g.spec.id, who, items, pctx(g));
    if (!r.ok) return;
    const obj = cast?.objOf(who);
    const s = st();
    if (r.fair) {
      if (obj) {
        // 打算明天不来的人当场撂一句狠话（这是他的脸色，不是预告的数）
        play.say(obj, r.cancel ? TXT.saysThreat : say(TXT.saysFair), 2.6);
        tempMark(`s5:t:t:${who}`, obj, 's5-ticket', 'loss', 4);
      }
      // 排队的人看见了：有一个点头
      const q = g.queue[0];
      if (q) setTimeout(() => play.say(q.obj, TXT.saysQueueGlad, 2.2), 900);
      kit.float(host.director, `+${r.fee}`, 'coin', 'coin');
      setTimeout(() => applyEffects(r.effects), 450);
      const cp = cast?.person(who);
      const rows: KitRow[] = [
        { icon: cp ? faceIcon(cp) : 's5-ticket', text: r.items.map((v) => V_NAME[v]).join('、'), value: r.fee },
      ];
      // 被牵连的人：只露脸和关系（不写好感的数）
      const ties = r.effects.filter((x) => x.why === 'tie').slice(0, 2);
      for (const e of ties) {
        const tp = cast?.person(e.who);
        rows.push({ icon: tp ? faceIcon(tp) : 'grr', text: `${nm(e.who)}（${e.rel}）` });
      }
      if (r.stageUp) rows.push({ icon: 's5-tablet', text: stageName(s.stage), value: '↑' });
      else if (r.counts)
        rows.push({ icon: 's5-tablet', text: TXT.progress, value: `${s.progress}/${view(game, g.spec.id)?.need}` });
      await kit.card({ icon: 's5-ticket', title: TXT.ticketTitle, rows, sec: 4 });
      if (r.stageUp) {
        const f = focusOf(s.stage);
        kit.stamp('s5-tablet', `${stageName(s.stage)}${f.length ? `：查${f.map((v) => V_NAME[v]).join('、')}` : ''}`);
        introStage = -1;
      }
    } else {
      if (obj) {
        play.say(obj, say(TXT.saysFake), 2.8);
      }
      applyEffects(r.effects);
      g.queue.forEach((q, i) => {
        setTimeout(() => tempMark(`s5:t:q:${q.id}`, q.obj, 'grr', 'loss', 3), 400 + i * 300);
      });
      await kit.card({
        icon: 's5-wrong',
        title: TXT.fakeTitle,
        rows: [
          { icon: V_ICON[r.wrong[0]], text: TXT.fakeRow(nm(who), r.wrong[0]) },
          {
            icon: 's5-wrong',
            text: TXT.fakes,
            value: r.call ? `${FAKES_CALL}/${FAKES_CALL}` : `${s.fakes}/${FAKES_CALL}`,
          },
        ],
        sec: 4,
      });
      if (r.call) {
        await kit.card({
          icon: 's5-phone',
          title: TXT.board,
          rows: [
            { icon: 's5-wrong', text: TXT.boardRow },
            { icon: 's5-tablet', text: TXT.progress, value: -2 },
          ],
          buttons: [{ id: 'ok', label: TXT.ok, primary: true }],
        });
      }
    }
    dayDone();
  }

  async function doPass(g: GroupNow, who: string) {
    const r = pass(game, g.spec.id, who, pctx(g));
    if (!r.ok) return;
    const obj = r.who ? cast?.objOf(r.who) : null;
    if (r.items.length) {
      if (obj) play.say(obj, TXT.saysSpared, 2.4);
      // 排队的人：一个个说话、冒皱眉脸（这是最像取舍的一刻）
      g.queue.forEach((q, i) => {
        setTimeout(() => play.say(q.obj, TXT.saysWitness[i % TXT.saysWitness.length], 2.6), 500 + i * 450);
      });
      applyEffects(r.effects);
      const cp = r.who ? cast?.person(r.who) : undefined;
      await kit.card({
        icon: 's5-pass',
        title: TXT.passTitle,
        rows: [{ icon: cp ? faceIcon(cp) : 's5-pass', text: r.items.map((v) => V_NAME[v]).join('、') }],
        sec: 3,
      });
    } else if (obj) {
      kit.float(obj, TXT.clear, 'gain', 's5-ok');
    }
    dayDone();
  }

  function dayDone() {
    if (PATROL_GROUPS.every((x) => groupDay(game, x.id)?.verdict)) hud.pop(TXT.dayDone, 's5-tablet', 2.6);
  }

  // ── 组的标记：画面里 = 带头的人头上的小圆牌；画面外 = 画面边上的指针 ──
  const centers = new Map<string, THREE.Vector3>();
  /** 每组标记指着的点（带头的人头顶，或者场地中间）：点画面边的指针用 */
  const groupAt = new Map<string, () => THREE.Vector3>();
  function clearGroupMarks() {
    for (const spec of GROUP_SPECS) {
      attention.mark(`s5:g:${spec.id}`, null);
    }
  }
  function groupMarks() {
    for (const spec of GROUP_SPECS) {
      const gd = groupDay(game, spec.id);
      const g = groupOf(spec.id);
      // 标记挂在这组里离总监最近的那个人头上（带头的人可能在场地另一头、画面外）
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
      const vd = gd?.verdict;
      const busy = !!g && playing(g);
      const icon = vd
        ? vd.kind === 'pass'
          ? 's5-pass'
          : vd.fair
            ? 's5-ticket'
            : 's5-wrong'
        : busy
          ? 'clock'
          : 's5-tablet';
      const tone = vd ? (vd.kind === 'pass' ? 'plain' : vd.fair ? 'gain' : 'loss') : busy ? 'coin' : 'plain';
      const key = `s5:g:${spec.id}`;
      // 指针：没查完的组才指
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
      // 查过的组不再占预算；没查的：在画面里 = 头顶，画面外 = 边缘指针（预算决定放不放行）
      groupAt.set(spec.id, at);
      if (vd) attention.mark(key, null);
      else attention.mark(key, lead?.obj ?? at, icon, { tone, priority: busy ? 6 : 5 });
    }
  }

  // ── 走近看：手环、鞋底、狗 ──
  function stepLook(dt: number) {
    let best: { gid: string; id: string; obj: THREE.Object3D; d: number } | null = null;
    for (const g of groups) {
      const gd = groupDay(game, g.spec.id);
      if (!gd || gd.verdict) continue;
      for (const m of g.members) {
        if (gd.looked.includes(m.id)) continue;
        const d = flat(m.obj);
        // 正要看的那个人优先（旁边站着别人也先看他）
        const want = job?.kind === 'look' && job.who === m.id;
        const r = want ? LOOK_R + 0.6 : LOOK_R;
        if (d <= r && (!best || want || d < best.d) && !(best && best.d < 0)) {
          best = { gid: g.spec.id, id: m.id, obj: m.obj, d: want ? -1 : d };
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
    if (stage >= 1)
      setTimeout(() => kit.float(best.obj, '', r.shoes ? 'loss' : 'gain', r.shoes ? 's5-sole-bad' : 's5-sole-ok'), 300);
    if (stage >= 2 && r.dog) setTimeout(() => kit.float(best.obj, '', 'loss', 's5-dog'), 700);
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
  // 退场 / 带朋友来：那个人来找总监（来访队列 host.visits；没有时退回"走到他附近他说一句"）。
  // 第一次因为某种性子出事：纯逻辑发 s5/learn，这里记进人物卡（cast.learn）。
  game.on('s5/learn', (e) => {
    const d = e.data as { who: string; icon: string; line: string };
    cast?.learn(d.who, d.icon, d.line);
  });
  function visitCard(a: { who: string; kind: 'cancel' | 'bring' | 'lesson'; amount: number; why?: Trait }): KitCard {
    const line = a.why ? TXT.visit[a.why] : a.kind === 'cancel' ? TXT.saysCancel : TXT.saysBring;
    return {
      icon: a.kind === 'cancel' ? 's5-cancel' : 'coin',
      who: a.who,
      title: nm(a.who),
      rows: [
        { icon: a.why ? TRAIT_LEARN[a.why].icon : 's5-cancel', text: line },
        {
          icon: a.kind === 'cancel' ? 's5-cancel' : 'coin',
          text: TXT.visitRow[a.kind],
          value: a.kind === 'cancel' ? -a.amount : a.amount,
        },
      ],
      sec: 5,
    };
  }
  function stepMarks() {
    for (const m of pendingMarks(game)) {
      const obj = cast?.objOf(m.who);
      if (!obj || flat(obj) > 9) continue;
      markShown(game, m);
      if (m.kind === 'spared') {
        play.say(obj, TXT.saysThanks, 2.6);
        faceMe(obj, 2);
      } else play.say(obj, m.kind === 'fake' ? TXT.saysWronged : TXT.saysGrudge, 2.6);
    }
    for (const a of pendingAfter(game)) {
      // 走来访队列：他头上一个标记，点他 / 走到他跟前按动作键 = 开这张小卡
      afterShown(game, a);
      host.visits.push({
        id: `s5:after:${a.who}:${a.day}`,
        who: a.who,
        f: 's5',
        icon: a.kind === 'cancel' ? 's5-cancel' : 'coin',
        expires: 300,
        open: () => {
          const obj = cast?.objOf(a.who);
          if (obj) {
            play.say(obj, a.why ? TXT.visit[a.why] : a.kind === 'cancel' ? TXT.saysCancel : TXT.saysBring, 3);
            if (a.kind === 'cancel') away.set(obj, simT + 3);
            else faceMe(obj, 3);
          }
          void kit.card(visitCard(a));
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
          play.say(b.obj, TXT.saysProxy(nm(t.with)), 2.8);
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
    }
    trackSwings();
    stepDogs(dt);
    const isOut = out();
    if (isOut && !modal) {
      groupMarks();
      stepLook(dt);
      stepJob(dt);
    } else if (!isOut) {
      clearGroupMarks();
      kit.ring('s5:look', null);
      kit.ring('s5:wait', null);
      job = null;
    }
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
  };
}
