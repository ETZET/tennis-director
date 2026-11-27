// S5 场地巡查（交警开罚单的翻版）的演出。子代理 PATROL 负责；数都在 clubsite/game/s5-patrol.ts 里算，这里只演、只调命令。
// 说明：docs/lab/2026-11-26-stier/patrol.md。
//
// 玩家视角（第 2 版）：
//   右下角"平板"键 → 总监掏出巡查平板（再点收起）。三片场上那组人头顶一个小圆牌（平板 = 今天还没查，沙漏 = 正在打一分，
//   单子 / 手 / 叉 = 查过了）；那组在画面外时，画面边上一个带场地颜色和箭头的指针，点它就往那儿走。
//   点一个人：离得远 = 走到他跟前看一眼（手环、鞋底、狗；正在打一分就先在场边等）；就在他旁边 = 看平板。
//   平板只有原始事实：谁订的、登记几个人、几点到几点、现在几点、每个人的好感和看过的东西。开单 = 给这个人开（转盘勾违规），放过 = 放过这组。
//   两个键上画着各自的代价（好感、明天退场、排队的人、声望、明天带朋友来）。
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
  nameOf,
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
  ticket,
  truth,
  truthOf,
  unlocked,
  V_NAME,
  type Violation,
  view,
} from '../../clubsite/game/s5-patrol';
import { CLOSE_MIN } from '../../clubsite/game/types';
import type { KitButton, KitRow } from '../../clubsite/hud';
import type { PeopleCtx } from '../../clubsite/people/props';
import type { Item } from '../../clubsite/play';
import type { GameHost } from './host';
import { courtCenter, edgeAt, GROUP_SPECS, type GroupNow, groupsNow } from './patrol-groups';
import { faceIcon, V_ICON } from './patrol-icons';
import { createPointers } from './patrol-marks';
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

const TXT = {
  btn: '巡查平板',
  tablet: '巡查平板',
  done: '今天查过了',
  ticket: '开单',
  pass: '放过',
  later: '等等',
  wheelTitle: (n: string) => `给 ${n} 开单`,
  bookedBy: (n: string, k: number) => `${n}订 · 登记${k}人`,
  noBook: '这片场今天没人订',
  dayNow: (d: number) => `今天 第${d}天`,
  ticketTitle: '提醒单',
  fakeTitle: '开错了',
  fakeRow: (n: string, v: Violation) => `${n}其实${CLEAN[v]}`,
  fakes: '错单',
  progress: '进度',
  board: '董事会来电',
  boardRow: `${FAKES_CALL} 张错单`,
  ok: '知道了',
  clear: '没毛病',
  cancelRow: '明天他退场',
  bringRow: '明天带朋友来入会',
  lessonRow: '明天来买一节课',
  queueRow: (n: number) => `排队的 ${n} 人`,
  repRow: '声望',
  again: '明天多半再犯',
  passTitle: '放过',
  dayDone: '今天三片场都查完了',
  waitHint: '等这一分打完 · 再点他 = 打断',
  lookHint: '再点他 = 看平板',
  blocked: '过不去',
  guestTag: '客人',
  family: (n: string) => `${n}家人`,
  saysFair: ['好吧，我认', '下次注意', '唉……行吧'],
  saysFake: ['凭什么！', '我没有！', '看清楚再开！'],
  saysSpared: '谢了，总监',
  saysWitness: ['凭什么他们可以？', '我们排了半天！', '不公平'],
  saysDisturb: '打着球呢！',
  saysGrudge: '哼',
  saysThanks: '昨天谢了',
  saysWronged: '还冤枉我呢',
  saysProxy: (n: string) => `你罚了我家${n}？`,
  saysBring: '我带朋友来入会了',
  saysLesson: '我订了一节课',
  saysCancel: '今天不打了',
};

/** 就在他旁边（米）：点他 = 看平板；远了 = 走过去看一眼 */
const NEAR = 3.2;
const LOOK_R = 2.4;
const LOOK_SEC = 0.6;
/** 挥拍的姿势（打一分的时候才有） */
const SWING = new Set(['forehand', 'backhand', 'serve', 'dink', 'dinkB']);

const hm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const fmt = (d: number) => (d > 0 ? `+${d.toFixed(1)}` : d.toFixed(1));

type Job = { kind: 'walk' | 'wait'; gid: string; who: string; next: 'look' | 'card'; t: number; tries: number };

export function presentPatrol(host: GameHost): void {
  const { cast, play, kit, hud, game } = host;
  if (!cast) return;
  const ptrs = createPointers(play);
  const ctx = host.director.userData.peopleCtx as PeopleCtx | undefined;
  const dogs = new Map<string, { dog: Dog; spot: THREE.Vector3 }>();
  const lookT = new Map<string, number>();
  const temp = new Map<string, number>();
  const away = new Map<THREE.Object3D, number>();
  const hinted = new Set<string>();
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
  /** 正在打一分：这组人最近 2.5 秒里有人挥过拍（站着 ready 等发球不算） */
  const lastSwing = new Map<string, number>();
  const playing = (g: GroupNow) => simT - (lastSwing.get(g.spec.id) ?? -99) < 2.5;
  function trackSwings() {
    for (const g of groups)
      if (g.members.some((m) => SWING.has(m.obj.userData.poseName?.() as string))) lastSwing.set(g.spec.id, simT);
  }
  const groupOf = (gid: string) => groups.find((g) => g.spec.id === gid) ?? null;
  const pctx = (g: GroupNow): PatrolCtx => ({ witnesses: g.queue.map((q) => q.id), favor: (id) => cast.favor(id) });
  const hint = (key: string, text: string) => {
    if (hinted.has(key)) return;
    hinted.add(key);
    hud.pop(text, null, 2.6);
  };
  /** 一个人头上的临时小圆牌（几秒） */
  const tempMark = (
    key: string,
    obj: THREE.Object3D,
    icon: string,
    tone: 'plain' | 'gain' | 'loss' | 'coin',
    sec: number,
  ) => {
    kit.mark(key, obj, icon, tone);
    temp.set(key, simT + sec);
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

  /** 每天第一次掏平板（或者刚升了阶段）：这个阶段盯哪两种、罚多少、错单 */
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
  const origTap = play.tapScreen.bind(play);
  play.tapScreen = (x, y, W, H) => {
    if (out() && !modal && !play.isBusy()) {
      const hit = hitTest(x, y, W, H);
      if (hit) {
        tapMember(hit.gid, hit.who);
        return;
      }
    }
    origTap(x, y, W, H);
  };
  const hv = new THREE.Vector3();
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
      const p = ptrs.screen(`s5:g:${spec.id}`);
      if (p && Math.hypot(p.x - x, p.y - y) < 30) return { gid: spec.id, who: null };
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
    if (flat(m.obj) <= NEAR) {
      if (job?.kind === 'wait' && job.who === m.id) {
        // 等着的时候再点他 = 打断
        job = null;
        kit.ring('s5:wait', null);
        void runTablet(gid, m.id, true);
        return;
      }
      if (playing(g)) {
        job = { kind: 'wait', gid, who: m.id, next: 'card', t: 0, tries: 0 };
        hint('wait', TXT.waitHint);
        return;
      }
      void runTablet(gid, m.id, false);
      return;
    }
    // 远：走到他跟前（没看过 = 看一眼；看过了 = 到了就看平板）
    job = { kind: 'walk', gid, who: m.id, next: gd?.looked.includes(m.id) ? 'card' : 'look', t: 0, tries: 0 };
    startWalk(job);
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
    if (!play.pathLeft() && play.state().speed > 0.1 && j.t > 0.4) {
      job = null;
      kit.ring('s5:wait', null);
      return;
    }
    if (j.kind === 'wait') {
      kit.ring('s5:wait', host.director, Math.min(1, j.t / 12), 'clock');
      if (playing(g)) return;
      kit.ring('s5:wait', null);
      if (j.next === 'card') {
        job = null;
        if (flat(m.obj) <= NEAR + 1) void runTablet(j.gid, m.id, false);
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
      job = null;
      if (j.next === 'card') {
        if (playing(g)) job = { ...j, kind: 'wait', t: 0 };
        else void runTablet(j.gid, m.id, false);
      }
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
        const choice = await kit.card(tabletCard(v, who, g));
        if (choice === 'ticket') {
          const opts = unlocked(st().stage).map((x) => ({ id: x, icon: V_ICON[x], label: V_NAME[x] }));
          const items = await kit.wheel(thumbAnchor, opts, { multi: true, title: TXT.wheelTitle(nameOf(who)) });
          if (!items?.length) continue;
          await doTicket(g, who, items as Violation[]);
          break;
        }
        if (choice === 'pass') {
          await doPass(g, who);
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

  /** 他是谁（和员工的家人关系优先，不然身份） */
  function tagOf(id: string): string {
    const p = cast?.person(id);
    if (!p) return '';
    for (const t of p.ties) {
      if (t.kind !== 'family') continue;
      const o = cast?.person(t.with);
      if (o && (o.role === 'staff' || o.role === 'coach' || o.role === 'vendor'))
        return TXT.family(o.name.split(' ')[0]);
    }
    if (p.member.kind === 'day' || p.member.kind === 'none') return TXT.guestTag;
    return p.title.length <= 5 ? p.title : p.title.slice(0, 5);
  }

  function tabletCard(v: TabletView, focus: string, g: GroupNow) {
    const rows: KitRow[] = [];
    const by = v.bookedBy ? cast?.person(v.bookedBy) : undefined;
    if (by) {
      const slot = v.booked
        ? `${hm(v.from)}–${v.to >= CLOSE_MIN ? '22:00' : hm(v.to)}`
        : // 别人的订场：另一个时段
          `${hm(16 * 60)}–${hm(18 * 60)}`;
      rows.push({ icon: faceIcon(by), text: TXT.bookedBy(by.name.split(' ')[0], v.registered), value: slot });
    } else rows.push({ icon: 's5-booked', text: TXT.noBook });
    if (v.stage >= 1) rows.push({ icon: 's5-overtime', text: TXT.dayNow(v.day), value: hm(v.now) });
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
      const facts: string[] = [`♥${Math.round(cast?.favor(p.id) ?? 5)}`];
      if (!p.looked) facts.push('?');
      else {
        facts.push(p.band ? '环' : '无环');
        if (p.shoes !== undefined) facts.push(p.shoes ? '黑底' : '白底');
        if (p.dog) facts.push('狗');
      }
      if (p.expiry !== undefined) facts.push(p.expiry === null ? '无卡' : `卡到${p.expiry}`);
      rows.push({
        icon: faceIcon(cp),
        text: `${p.id === focus ? '▸' : ''}${cp.name.split(' ')[0]}·${tagOf(p.id)}${recTxt}`,
        value: facts.join(' '),
      });
    }
    const pv = preview(game, v.gid, focus, pctx(g));
    const tg: KitButton['gives'] = [{ icon: 'heart', value: pv.ticket.favor }];
    if (pv.ticket.cancel) tg.push({ icon: 's5-cancel', value: -pv.ticket.cancel });
    const pg: KitButton['gives'] = [];
    if (pv.pass.favor) pg.push({ icon: 'heart', value: `+${pv.pass.favor}` });
    if (pv.pass.queue) pg.push({ icon: 'grr', value: `-0.4×${pv.pass.queue}` });
    if (pv.pass.rep) pg.push({ icon: 's5-rep', value: pv.pass.rep });
    if (pv.pass.bring) pg.push({ icon: 'coin', value: pv.pass.bring });
    return {
      icon: 's5-tablet',
      title: `${v.name} · ${nameOf(focus)}`,
      rows,
      buttons: [
        { id: 'later', label: TXT.later },
        { id: 'pass', label: TXT.pass, icon: 's5-pass', gives: pg },
        { id: 'ticket', label: TXT.ticket, icon: 's5-ticket', primary: true, gives: tg },
      ],
    };
  }

  /** 好感变化：演员表里改（留一行记忆），人头上冒心和数；排队的人只冒小圆牌 */
  function applyEffects(list: readonly Effect[]) {
    const n = new Map<string, number>();
    for (const e of list) {
      const d = cast?.nudge(e.who, e.delta, e.line) ?? 0;
      const obj = cast?.objOf(e.who);
      if (!obj || Math.abs(d) < 0.05) continue;
      if (e.why === 'witness') {
        tempMark(`s5:t:w:${e.who}`, obj, d >= 0 ? 'heart' : 'grr', d >= 0 ? 'gain' : 'loss', 4);
        continue;
      }
      const k = n.get(e.who) ?? 0;
      n.set(e.who, k + 1);
      const show = () => kit.float(obj, fmt(d), 'favor', 'heart');
      if (k === 0) show();
      else setTimeout(show, 350 * k);
    }
  }

  async function doTicket(g: GroupNow, who: string, items: Violation[]) {
    const r = ticket(game, g.spec.id, who, items, pctx(g));
    if (!r.ok) return;
    const obj = cast?.objOf(who);
    const s = st();
    if (r.fair) {
      if (obj) {
        play.say(obj, say(TXT.saysFair), 2.6);
        tempMark(`s5:t:t:${who}`, obj, 's5-ticket', 'loss', 4);
      }
      kit.float(host.director, `+${r.fee}`, 'coin', 'coin');
      setTimeout(() => applyEffects(r.effects), 450);
      const cp = cast?.person(who);
      const rows: KitRow[] = [
        { icon: cp ? faceIcon(cp) : 's5-ticket', text: r.items.map((v) => V_NAME[v]).join('、'), value: r.fee },
      ];
      for (const e of r.effects.filter((x) => x.why === 'tie')) {
        const tp = cast?.person(e.who);
        rows.push({ icon: tp ? faceIcon(tp) : 'heart', text: `${nameOf(e.who)}（${e.rel}）`, value: e.delta });
      }
      if (r.cancel) rows.push({ icon: 's5-cancel', text: TXT.cancelRow, value: -r.cancel });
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
        tempMark(`s5:t:grr:${who}`, obj, 'grr', 'loss', 4);
      }
      applyEffects(r.effects);
      kit.float(host.director, '-1', 'loss', 's5-rep');
      await kit.card({
        icon: 's5-wrong',
        title: TXT.fakeTitle,
        rows: [
          { icon: V_ICON[r.wrong[0]], text: TXT.fakeRow(nameOf(who), r.wrong[0]) },
          { icon: 's5-rep', text: TXT.repRow, value: -1 },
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
      // 排队的人：一个个冒皱眉脸、说话（这是最像取舍的一刻）
      g.queue.forEach((q, i) => {
        setTimeout(() => play.say(q.obj, TXT.saysWitness[i % TXT.saysWitness.length], 2.6), 500 + i * 450);
      });
      applyEffects(r.effects);
      if (r.rep) kit.float(host.director, `${r.rep}`, 'loss', 's5-rep');
      const cp = r.who ? cast?.person(r.who) : undefined;
      const rows: KitRow[] = [
        { icon: cp ? faceIcon(cp) : 's5-pass', text: r.items.map((v) => V_NAME[v]).join('、'), value: '+0.4' },
      ];
      const qn = r.effects.filter((e) => e.why === 'witness').length;
      if (qn) rows.push({ icon: 'grr', text: TXT.queueRow(qn), value: `-0.4×${qn}` });
      if (r.rep) rows.push({ icon: 's5-rep', text: TXT.repRow, value: r.rep });
      if (r.bring)
        rows.push({ icon: 'coin', text: r.bringKind === 'lesson' ? TXT.lessonRow : TXT.bringRow, value: r.bring });
      rows.push({ icon: 'clock', text: TXT.again });
      await kit.card({ icon: 's5-pass', title: TXT.passTitle, rows, sec: 4 });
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
  function clearGroupMarks() {
    for (const spec of GROUP_SPECS) {
      kit.mark(`s5:g:${spec.id}`, null);
      ptrs.clear(`s5:g:${spec.id}`);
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
      if (!vd) ptrs.set(key, at, icon, spec.color);
      else ptrs.clear(key);
      if (ptrs.off(key) || !lead) kit.mark(key, null);
      else kit.mark(key, lead.obj, icon, tone);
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
        if (d <= LOOK_R && (!best || d < best.d)) best = { gid: g.spec.id, id: m.id, obj: m.obj, d };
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
    hint('look', TXT.lookHint);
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

  // ── 第二天的后果 ──
  function stepMarks() {
    for (const m of pendingMarks(game)) {
      const obj = cast?.objOf(m.who);
      if (!obj || flat(obj) > 9) continue;
      markShown(game, m);
      if (m.kind === 'spared') play.say(obj, TXT.saysThanks, 2.6);
      else play.say(obj, m.kind === 'fake' ? TXT.saysWronged : TXT.saysGrudge, 2.6);
    }
    for (const a of pendingAfter(game)) {
      const obj = cast?.objOf(a.who);
      if (!obj || flat(obj) > 9) continue;
      afterShown(game, a);
      if (a.kind === 'cancel') {
        play.say(obj, TXT.saysCancel, 2.6);
        kit.float(obj, `-${a.amount}`, 'loss', 's5-cancel');
      } else {
        play.say(obj, a.kind === 'bring' ? TXT.saysBring : TXT.saysLesson, 2.6);
        kit.float(obj, `+${a.amount}`, 'coin', 'coin');
      }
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
          play.say(b.obj, TXT.saysProxy(nameOf(t.with)), 2.8);
          tempMark(key, b.obj, 'grr', 'loss', 3);
          break;
        }
      }
    }
  }
  const awayPt = new THREE.Vector3();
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
        kit.mark(k, null);
        temp.delete(k);
      }
    marksT -= dt;
    if (marksT <= 0) {
      marksT = 0.5;
      stepMarks();
    }
    stepAway();
  });
  host.onFrame(() => ptrs.frame());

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
    pointer: (gid: string) => ptrs.screen(`s5:g:${gid}`),
    tap: (gid: string, who: string | null) => tapMember(gid, who),
  };
}
