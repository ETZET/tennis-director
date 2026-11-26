// S5 场地巡查（交警开罚单的翻版）的演出。子代理 PATROL 负责；数都在 clubsite/game/s5-patrol.ts 里算，这里只演、只调命令。
// 说明：docs/lab/2026-11-26-stier/patrol.md。
//
// 玩家视角：
//   右下角"平板"键 → 总监掏出巡查平板（手里拿着；再点收起）。三片场（红土、会员场、匹克球）上那组人的头顶冒小标记：
//   平板 = 今天还没查（画面外的贴在画面边，告诉你往哪走）、沙漏 = 正在打一分（这时去查算打扰）、单子 / 手 / 叉 = 今天查过了。
//   点那组里的一个人 → 总监走到场边、看平板（拇指区一张卡：订场、登记人数、钟、每个人的鞋 / 会籍 / 狗）→ 开单（转盘勾违规）或放过。
//   走近一个人站一会儿（头顶进度环）= 看他的鞋底、狗（第 2 阶段起有用）。
//   第二天：被罚的人见到总监扭头、"哼"；被放过的说"昨天谢了"。日志里有"因为……所以……"。
import * as THREE from 'three';
import { activityOf } from '../../clubsite/cast';
import {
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
  pass,
  pendingMarks,
  type S5State,
  seen,
  stageName,
  type TabletView,
  ticket,
  truth,
  unlocked,
  V_NAME,
  type Violation,
  view,
} from '../../clubsite/game/s5-patrol';
import { CLOSE_MIN } from '../../clubsite/game/types';
import type { KitRow } from '../../clubsite/hud';
import type { PeopleCtx } from '../../clubsite/people/props';
import type { Item } from '../../clubsite/play';
import type { GameHost } from './host';
import { courtCenter, GROUP_SPECS, type GroupNow, groupsNow } from './patrol-groups';
import { faceIcon, V_ICON } from './patrol-icons';
import { createMarks, headOf } from './patrol-marks';
import { buildDog, buildTablet, type Dog } from './patrol-props';

/** 开错单时那一项的真相（"他其实……"） */
const CLEAN: Record<Violation, string> = {
  nobook: '订了场',
  guest: '登记了客人',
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
  booked: (a: string, b: string) => `订场 ${a}–${b}`,
  close: '收盘',
  nobook: '没有订场',
  heads: (r: number, h: number) => `登记 ${r} · 场上 ${h}`,
  now: (t: string) => `现在 ${t}`,
  over: '超时',
  guestTag: '·客',
  ticketTitle: '提醒单',
  fakeTitle: '开错了',
  fakeRow: (n: string, v: Violation) => `${n}其实${CLEAN[v]}`,
  bookerTag: '·订',
  fakes: '错单',
  progress: '进度',
  board: '董事会来电',
  boardRow: `${FAKES_CALL} 张错单`,
  ok: '知道了',
  clear: '没毛病',
  stageUp: (name: string, what: string) => (what ? `${name}：查${what}` : name),
  saysFair: ['好吧，我认', '下次注意', '唉……行吧'],
  saysFake: ['凭什么！', '我没有！', '看清楚再开！'],
  saysSpared: '谢了，总监',
  saysWitness: '凭什么他们可以？',
  saysWitnessFair: '这才公平',
  saysDisturb: '打着球呢！',
  saysGrudge: '哼',
  saysThanks: '昨天谢了',
  witnesses: '场边的人',
  ties: '家人朋友',
  again: '明天多半再犯',
  passTitle: '放过',
  dayDone: '今天三片场都查完了',
  saysWronged: '还冤枉我呢',
};

/** 走多近能看平板（米）；走多近能看鞋底 */
const TABLET_R = 7.5;
const LOOK_R = 2.4;
const LOOK_SEC = 0.7;

const hm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const fmt = (d: number) => (d > 0 ? `+${d.toFixed(1)}` : d.toFixed(1));

export function presentPatrol(host: GameHost): void {
  const { cast, play, kit, hud, game } = host;
  if (!cast) return;
  const marks = createMarks(play);
  const ctx = host.director.userData.peopleCtx as PeopleCtx | undefined;
  const dogs = new Map<string, Dog>();
  const lookT = new Map<string, number>();
  const temp = new Map<string, number>();
  const away = new Map<THREE.Object3D, number>();
  let groups: GroupNow[] = [];
  let scanT = 0;
  let marksT = 0;
  let modal = false;
  let introDay = 0;
  let introStage = -1;
  let tabletN = 0;
  let pending: { gid: string; who: string | null; t: number } | null = null;
  let simT = 0;
  const say = (() => {
    const r = game.rng('s5:say');
    return (list: readonly string[]) => list[Math.floor(r() * list.length)];
  })();

  const out = () => !!play.held()?.id.startsWith('s5-tablet');
  const st = () => game.st<S5State>('s5');
  const dpos = () => host.director.position;
  const tv = new THREE.Vector3();
  const flat = (o: THREE.Object3D) => {
    o.getWorldPosition(tv);
    return Math.hypot(tv.x - dpos().x, tv.z - dpos().z);
  };
  const playing = (g: GroupNow) =>
    g.members.some((m) => activityOf(m.obj.userData.poseName?.(), m.obj.userData.prop?.()) === 'play');
  const groupOf = (gid: string) => groups.find((g) => g.spec.id === gid) ?? null;

  // ── 平板：右下角一个键，掏出来 / 收起来 ──
  function toggle() {
    if (modal) return;
    if (out()) {
      play.take()?.remove();
      clearGroupMarks();
      kit.ring('s5:look', null);
      return;
    }
    if (!ctx) return;
    const it: Item = play.addItem({
      id: `s5-tablet-${tabletN++}`,
      name: TXT.tablet,
      obj: buildTablet(ctx),
      radius: 0.6,
      droppable: false,
    });
    play.give(it);
    intro();
  }
  hud.addButton({ id: 's5:tablet', icon: 's5-tablet', label: TXT.btn, onTap: toggle, pressed: out });

  /** 每天第一次掏平板（或者刚升了阶段）：这个阶段盯哪两种、罚多少、进度 */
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
      title: `${stageName(s.stage)}${f.length ? ` ${s.progress}/${progressNeed()}` : ''}`,
      rows,
      sec: 3.2,
    });
  }
  const progressNeed = () => {
    const v = view(game, PATROL_GROUPS[0].id);
    return v?.need ?? 0;
  };

  // ── 点人：拿着平板时，点那组里的人 = 查这组 ──
  const origTap = play.tapScreen.bind(play);
  play.tapScreen = (x, y, W, H) => {
    if (out() && !modal && !play.isBusy()) {
      const hit = hitTest(x, y, W, H);
      if (hit) {
        inspect(hit.gid, hit.who);
        return;
      }
    }
    origTap(x, y, W, H);
  };
  const hv = new THREE.Vector3();
  function hitTest(x: number, y: number, W: number, H: number): { gid: string; who: string | null } | null {
    let best: { gid: string; who: string | null } | null = null;
    let bd = 36;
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
      const p = marks.screen(`s5:g:${spec.id}`);
      if (p && Math.hypot(p.x - x, p.y + 10 - y) < 30)
        return { gid: spec.id, who: groupOf(spec.id)?.members[0]?.id ?? null };
    }
    return null;
  }

  function inspect(gid: string, who: string | null) {
    const gd = groupDay(game, gid);
    const g = groupOf(gid);
    const m = g?.members.find((x) => x.id === who) ?? g?.members[0] ?? null;
    if (gd?.verdict) {
      if (m) kit.float(m.obj, TXT.done, 'plain', 's5-ok');
      return;
    }
    if (m && flat(m.obj) <= TABLET_R) {
      void runTablet(gid, m.id);
      return;
    }
    // 远：先走到场边
    const spec = GROUP_SPECS.find((s) => s.id === gid);
    if (!spec) return;
    let tx: number;
    let tz: number;
    if (m) {
      m.obj.getWorldPosition(tv);
      tx = tv.x;
      tz = tv.z;
    } else [tx, tz] = courtCenter(spec);
    const dx = dpos().x - tx;
    const dz = dpos().z - tz;
    const d = Math.hypot(dx, dz) || 1;
    for (const r of m ? [4.5, 3, 6] : [9.5, 7, 11]) {
      if (play.walkTo(tx + (dx / d) * r, tz + (dz / d) * r)) {
        pending = { gid, who: m?.id ?? null, t: 0 };
        return;
      }
    }
  }

  async function runTablet(gid: string, who: string) {
    const g = groupOf(gid);
    const me = g?.members.find((x) => x.id === who);
    if (!g || !me) return;
    modal = true;
    try {
      me.obj.getWorldPosition(tv);
      play.busy({ name: 's5-tablet', dur: 0.5, pose: 'idle', face: [tv.x, tv.z] });
      const busy = playing(g);
      const o = open(game, gid, busy);
      if (o.effects.length) {
        play.say(me.obj, TXT.saysDisturb, 2.4);
        applyEffects(o.effects);
      }
      for (;;) {
        const v = view(game, gid);
        if (!v || v.verdict) break;
        const choice = await kit.card(tabletCard(v, who));
        if (choice === 'ticket') {
          const opts = unlocked(st().stage).map((x) => ({ id: x, icon: V_ICON[x], label: V_NAME[x] }));
          const items = await kit.wheel(me.obj, opts, { multi: true, title: TXT.ticket });
          if (!items?.length) continue;
          await doTicket(g, items as Violation[]);
          break;
        }
        if (choice === 'pass') {
          await doPass(g);
          break;
        }
        break;
      }
    } finally {
      modal = false;
    }
  }

  function tabletCard(v: TabletView, focus: string) {
    const rows: KitRow[] = [];
    if (v.booked)
      rows.push({
        icon: 's5-booked',
        text: TXT.booked(hm(v.from), v.to >= CLOSE_MIN ? TXT.close : hm(v.to)),
        value: '✓',
      });
    else rows.push({ icon: 's5-nobook', text: TXT.nobook, value: '✗' });
    if (v.booked)
      rows.push({
        icon: 's5-guest',
        text: TXT.heads(v.registered, v.heads),
        value: v.registered < v.heads ? '✗' : '✓',
      });
    if (v.overtime !== undefined)
      rows.push({ icon: 's5-overtime', text: TXT.now(hm(v.now)), value: v.overtime ? `${TXT.over} ✗` : '✓' });
    v.people.forEach((p, i) => {
      const cp = cast?.person(p.id);
      if (!cp) return;
      const bits: string[] = [];
      if (p.shoes !== undefined) bits.push(p.shoes === null ? '鞋?' : p.shoes ? '鞋✗' : '鞋✓');
      if (p.expired !== undefined) bits.push(p.expired ? '卡✗' : '卡✓');
      if (p.dog) bits.push('狗✗');
      rows.push({
        icon: faceIcon(cp),
        text: `${p.id === focus ? '▸' : ''}${cp.name.split(' ')[0]}${i === 0 && v.booked ? TXT.bookerTag : ''}${p.guest ? TXT.guestTag : ''}`,
        value: bits.join(' ') || undefined,
      });
    });
    const f = focusOf(v.stage);
    rows.push({ icon: 's5-tablet', text: stageName(v.stage), value: f.length ? `${v.progress}/${v.need}` : '—' });
    return {
      icon: 's5-tablet',
      title: v.name,
      rows,
      buttons: [
        { id: 'pass', label: TXT.pass, icon: 's5-pass' },
        { id: 'ticket', label: TXT.ticket, icon: 's5-ticket', primary: true },
      ],
    };
  }

  /** 好感变化：演员表里改（留一行记忆），人头上冒心和数 */
  function applyEffects(list: readonly Effect[]) {
    const n = new Map<string, number>();
    for (const e of list) {
      const d = cast?.nudge(e.who, e.delta, e.line) ?? 0;
      const obj = cast?.objOf(e.who);
      if (!obj || Math.abs(d) < 0.05) continue;
      // 场边看着的人：不冒数字（一排数字太吵），头上一个心 / 青筋几秒
      if (e.why === 'witness') {
        const key = `s5:t:w:${e.who}`;
        marks.set(key, headOf(obj, 2.3), d >= 0 ? 's5-m-heart' : 's5-m-grr');
        temp.set(key, simT + 3.5);
        continue;
      }
      const k = n.get(e.who) ?? 0;
      n.set(e.who, k + 1);
      const show = () => kit.float(obj, fmt(d), d >= 0 ? 'favor' : 'loss', 's5-m-heart');
      if (k === 0) show();
      else setTimeout(show, 350 * k);
    }
  }

  async function doTicket(g: GroupNow, items: Violation[]) {
    const gid = g.spec.id;
    const r = ticket(
      game,
      gid,
      items,
      g.witnesses.map((w) => w.id),
    );
    if (!r.ok) return;
    const obj = r.who ? cast?.objOf(r.who) : null;
    if (r.fair) {
      if (obj) play.say(obj, say(TXT.saysFair), 2.6);
      // 钱进俱乐部的账：数字从总监头上冒（被罚的人可能在画面外）
      kit.float(host.director, `+${r.fee}`, 'coin', 'coin');
      setTimeout(() => applyEffects(r.effects), 450);
      const w = g.witnesses[0];
      if (w && r.effects.some((e) => e.why === 'witness')) play.say(w.obj, TXT.saysWitnessFair, 2.2);
      const s = st();
      const rows: KitRow[] = r.charged.map((c) => {
        const cp = cast?.person(c.who);
        return {
          icon: cp ? faceIcon(cp) : 's5-ticket',
          text: c.items.map((v) => V_NAME[v]).join('、'),
          value: c.fee,
        };
      });
      const tn = r.effects.filter((e) => e.why === 'tie').length;
      const wn = r.effects.filter((e) => e.why === 'witness').length;
      if (tn) rows.push({ icon: 's5-m-grr', text: TXT.ties, value: `×${tn}` });
      if (wn) rows.push({ icon: 's5-m-heart', text: TXT.witnesses, value: `+0.1×${wn}` });
      if (r.stageUp) rows.push({ icon: 's5-tablet', text: stageName(s.stage), value: '↑' });
      else if (r.counts) rows.push({ icon: 's5-tablet', text: TXT.progress, value: `${s.progress}/${progressNeed()}` });
      await kit.card({ icon: 's5-ticket', title: TXT.ticketTitle, rows, sec: 3 });
      if (r.stageUp) {
        const f = focusOf(s.stage);
        kit.stamp('s5-tablet', TXT.stageUp(stageName(s.stage), f.map((v) => V_NAME[v]).join('、')));
        introStage = -1;
      }
      dayDone();
    } else {
      if (obj) {
        play.say(obj, say(TXT.saysFake), 2.8);
        temp.set(`s5:t:grr:${r.who}`, simT + 3);
        marks.set(`s5:t:grr:${r.who}`, headOf(obj, 2.4), 's5-m-grr');
      }
      applyEffects(r.effects);
      const s = st();
      await kit.card({
        icon: 's5-wrong',
        title: TXT.fakeTitle,
        rows: [
          { icon: V_ICON[r.wrong[0]], text: TXT.fakeRow(nameOf(r.who), r.wrong[0]) },
          {
            icon: 's5-wrong',
            text: TXT.fakes,
            value: r.call ? `${FAKES_CALL}/${FAKES_CALL}` : `${s.fakes}/${FAKES_CALL}`,
          },
        ],
        sec: 3,
      });
      dayDone();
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
  }

  async function doPass(g: GroupNow) {
    const r = pass(
      game,
      g.spec.id,
      g.witnesses.map((w) => w.id),
    );
    if (!r.ok) return;
    const obj = r.who ? cast?.objOf(r.who) : null;
    if (r.items.length) {
      if (obj) play.say(obj, TXT.saysSpared, 2.4);
      const w = g.witnesses.find((x) => flat(x.obj) < 30);
      if (w) {
        setTimeout(() => play.say(w.obj, TXT.saysWitness, 2.6), 700);
        temp.set(`s5:t:grr:${w.id}`, simT + 3.5);
        marks.set(`s5:t:grr:${w.id}`, headOf(w.obj, 2.4), 's5-m-grr');
      }
      applyEffects(r.effects);
      const wn = r.effects.filter((e) => e.why === 'witness').length;
      const cp = r.who ? cast?.person(r.who) : undefined;
      const rows: KitRow[] = [
        { icon: cp ? faceIcon(cp) : 's5-pass', text: r.items.map((v) => V_NAME[v]).join('、'), value: '+0.3' },
      ];
      if (wn) rows.push({ icon: 's5-m-grr', text: TXT.witnesses, value: `-0.3×${wn}` });
      rows.push({ icon: 's5-m-wait', text: TXT.again });
      await kit.card({ icon: 's5-pass', title: TXT.passTitle, rows, sec: 3 });
    } else if (obj) {
      kit.float(obj, TXT.clear, 'gain', 's5-ok');
    }
    dayDone();
  }

  /** 三组都查过了：一行字，今天的巡查到此为止 */
  function dayDone() {
    if (PATROL_GROUPS.every((x) => groupDay(game, x.id)?.verdict)) hud.pop(TXT.dayDone, null, 2.6);
  }

  // ── 组的标记 ──
  const centers = new Map<string, THREE.Vector3>();
  function clearGroupMarks() {
    marks.clearAll('s5:g:');
    marks.clearAll('s5:sole:');
  }
  function groupMarks() {
    for (const spec of GROUP_SPECS) {
      const gd = groupDay(game, spec.id);
      const g = groupOf(spec.id);
      const lead = g?.members[0];
      let at: () => THREE.Vector3 | null;
      if (lead) at = headOf(lead.obj, 2.5);
      else {
        let c = centers.get(spec.id);
        if (!c) {
          const [x, z] = courtCenter(spec);
          c = new THREE.Vector3(x, 2.5, z);
          centers.set(spec.id, c);
        }
        const cc = c;
        at = () => cc;
      }
      const vd = gd?.verdict;
      const busy = !!g && playing(g);
      const icon = vd
        ? vd.kind === 'pass'
          ? 's5-m-pass'
          : vd.fair
            ? 's5-m-ticket'
            : 's5-m-wrong'
        : busy
          ? 's5-m-wait'
          : 's5-m-tablet';
      marks.set(`s5:g:${spec.id}`, at, icon, { edge: !vd, bob: !vd && !busy });
    }
  }

  // ── 走近看鞋底、狗 ──
  function stepLook(dt: number) {
    const un = unlocked(st().stage);
    if (!un.includes('shoes') && !un.includes('dog')) return;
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
    kit.ring('s5:look', best.obj, t / LOOK_SEC, 's5-shoes');
    if (t < LOOK_SEC) return;
    kit.ring('s5:look', null);
    const r = look(game, best.gid, best.id);
    if (!r) return;
    const key = `s5:sole:${best.id}`;
    marks.set(key, headOf(best.obj, 2.3), r.shoes ? 's5-m-sole-bad' : 's5-m-sole-ok');
    temp.set(key, simT + 4);
    if (r.dog) {
      marks.set(`s5:t:dog:${best.id}`, headOf(best.obj, 2.9), 's5-m-dog');
      temp.set(`s5:t:dog:${best.id}`, simT + 4);
    }
  }

  // ── 第二天的后果：被罚的扭头、被放过的客气 ──
  // 第一次碰见：说一句；这两天里总监在他附近（9 米）：头上一直顶着青筋 / 心，被罚的把头扭开
  function stepMarks() {
    for (const m of pendingMarks(game)) {
      const obj = cast?.objOf(m.who);
      if (!obj || flat(obj) > 9) continue;
      markShown(game, m);
      if (m.kind === 'spared') play.say(obj, TXT.saysThanks, 2.6);
      else play.say(obj, m.kind === 'fake' ? TXT.saysWronged : TXT.saysGrudge, 2.6);
    }
    const near = new Set<string>();
    for (const b of cast?.bound() ?? []) {
      if (near.has(b.id) || flat(b.obj) > 9) continue;
      const kind = moodToward(game, b.id);
      if (!kind) continue;
      near.add(b.id);
      const key = `s5:mood:${b.id}`;
      marks.set(key, headOf(b.obj, 2.4), kind === 'spared' ? 's5-m-heart' : 's5-m-grr');
      temp.set(key, simT + 0.8);
      if (kind !== 'spared') away.set(b.obj, simT + 0.8);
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
  const dv = new THREE.Vector3();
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
    // 狗跟着主人
    if (ctx)
      for (const spec of GROUP_SPECS) {
        const owner = dogOwner(game, spec.id);
        const obj = owner ? cast.objOf(owner) : null;
        let dog = dogs.get(spec.id);
        if (!dog && obj) {
          dog = buildDog(ctx);
          host.scene.add(dog.obj);
          dogs.set(spec.id, dog);
        }
        dog?.step(dt, obj ? obj.getWorldPosition(dv) : null);
      }
    const isOut = out();
    if (isOut && !modal) {
      groupMarks();
      stepLook(dt);
    } else if (!isOut) {
      clearGroupMarks();
      kit.ring('s5:look', null);
    }
    // 走过去了：到了场边就看平板
    if (pending) {
      pending.t += dt;
      const g = groupOf(pending.gid);
      const who = pending.who ?? g?.members[0]?.id ?? null;
      const m = g?.members.find((x) => x.id === who);
      if (m && flat(m.obj) <= TABLET_R) {
        const p = pending;
        pending = null;
        if (play.pathLeft()) play.walkTo(dpos().x, dpos().z);
        if (out()) void runTablet(p.gid, m.id);
      } else if (!play.pathLeft() && pending.t > 0.5) {
        const p = pending;
        pending = null;
        if (m && flat(m.obj) <= TABLET_R + 3 && out()) void runTablet(p.gid, m.id);
      } else if (pending.t > 30) pending = null;
    }
    for (const [k, until] of temp)
      if (simT > until) {
        marks.clear(k);
        temp.delete(k);
      }
    marksT -= dt;
    if (marksT <= 0) {
      marksT = 0.5;
      stepMarks();
    }
    stepAway();
  });
  host.onFrame(() => marks.frame());

  // 调试钩子（场景脚本、评判用）
  (window as unknown as Record<string, unknown>).__patrol = {
    out,
    toggle,
    state: () => st(),
    truth: (gid: string) => truth(game, gid),
    view: (gid: string) => view(game, gid),
    groups: () =>
      groups.map((g) => ({
        gid: g.spec.id,
        playing: playing(g),
        members: g.members.map((m) => ({ id: m.id, d: +flat(m.obj).toFixed(1) })),
        witnesses: g.witnesses.map((m) => m.id),
      })),
    /** 一个人头上的屏幕位置（点他用） */
    screenOf: (id: string) => {
      const o = cast.objOf(id);
      if (!o) return null;
      o.getWorldPosition(hv);
      hv.y += 1.3;
      return play.project(hv, innerWidth, innerHeight);
    },
    marks: () => marks.keys().map((k) => ({ k, at: marks.screen(k) })),
    inspect: (gid: string, who: string | null) => inspect(gid, who),
  };
}
