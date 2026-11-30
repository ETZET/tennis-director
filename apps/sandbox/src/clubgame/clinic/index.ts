// 球员门诊的演出（CLINIC-PLAY，docs/lab/2026-11-26-stier/clinic-play.md）：会所 1F 东翼（CLINIC-SPACE 摆好的房间）里，照《大脚怪》医生的一天
// 一位一位地看病人。只在分图里挂（clubgame/host-vista.ts）；状态全在纯层 clubsite/game/clinic.ts，这里只演、只读、只调它的命令。
//
// 一位病人：
//   叫号牌跳号 → 他从正门进来，坐在走廊长椅上，头上 "!" → 点他 = 一圈五个：对话 / 看 / 测 / 给 / 让他走
//   对话：他一句原话（复诊的先给你看一张"上回给的 ✗、其实是……、退的钱"的纸）
//   看：切到他的正面全身像（专门的一幕：‹ › 转着看）
//   测：再一圈 录像 / 体能 / 查拍子 → 他走去那间屋，你走到机器跟前 → 那一幕（取景录像 / 跑步机 + 心率屏 / 拍子放在穿线机上点着查）
//   平板（穿线间柜台上，老教练的"虚拟医生"）：把查到的一张张拖进去 → 它只说下一步，最后说是什么问题、给什么
//   给：手里拿着东西 = 递东西那一幕（拖到他身上 / 拍子上）；空手 = 再一圈 穿线 / 理疗床 / 上课 / 回家
//       东西从器材库拿：窗口（管器材的人"去拿你要的"）→ 门口的器材手册（东西、架子号、规格）→ 货架那一幕（点哪层拿哪样）
//   他当面一句 → 完成小块（支票图标 + 数）；支票攒着，到会所前台存了才变成钱
// 急的（场边中暑 / 抽筋）、复诊揭晓、第二天道谢 + 一句经验（小黑板）、熟了老教练送东西、下班前"要我接手吗？"✓ ✗、规则只说一次。
import * as THREE from 'three';
import * as CL from '../../clubsite/game/clinic';
import type { Anchor, Interactable } from '../../clubsite/play';
import type { AssetCtx } from '../../clubvista/ctx';
import type { VistaApi } from '../../clubvista/world';
import type { GameHost, Presenter, RingItem } from '../../clubwalk/game/host';
import { mountPortraitPreview } from '../portrait';
import { clinicRoom } from '../sets';
import { DATA_ICON, GIVE_ICON, ITEM_ICON, registerClinicPlayIcons } from './icons';
import { itemMesh } from './props';
import { checkStage, fitStage, portraitStage, type StageDeps, shelfStage, stringerStage, videoStage } from './stages';
import { GIVE_NAME, ITEM_NAME, PROBE_NAME, RING, TABLET_SETTLED, TEST_NAME, TXT, tabletNext, talkLine } from './text';

type V2 = [number, number];
type Mode = 'walk' | 'sit' | 'stand';
interface Pt {
  key: string;
  who: string;
  obj: THREE.Object3D;
  /** 路（本图坐标） */
  path: V2[];
  speed: number;
  after?: () => void;
  mode: Mode;
  /** 到了以后：坐（座高）/ 站，朝哪 */
  rest?: { yaw: number; seat?: number; y?: number };
  ph: number;
  limp: boolean;
  block?: () => void;
}

export function presentClinic(vista: VistaApi): Presenter {
  return (host) => mountClinic(host, vista);
}

function mountClinic(host: GameHost, vista: VistaApi) {
  const lob0 = vista.built.find((b) => b.def.id === 'lobby');
  if (!lob0) return;
  const lobby = lob0;
  registerClinicPlayIcons();
  const g = host.game;
  const play = host.play;
  const ctx = vista.kit.ctxFor(0) as AssetCtx;
  const deps: StageDeps = {
    host,
    ctx,
    asset(id, v = 0) {
      try {
        const r = vista.kit.makeAsset(id, v);
        return r.kind === 'placeholder' ? null : r.obj;
      } catch {
        return null;
      }
    },
  };
  mountPortraitPreview(host, ctx, () => clinicRoom(deps, 'hall'));
  const st = () => g.st<CL.ClinicState>('clinic');
  const ox = lobby.ox;
  const spot = (id: string): V2 => {
    const s = lobby.def.spots?.find((q) => q.id === id);
    return s ? [s.at[0], s.at[1]] : [24, 30];
  };
  const W = (p: V2, y = 0) => new THREE.Vector3(p[0] + ox, lobby.groundAt(p[0], p[1]) + y, p[1]);
  const inLobby = () => host.map() === 'lobby';
  const nameZh = (id: string) => host.cast?.nameOf(id) ?? id;
  const sayLong = (at: Anchor, text: string, mood?: string) => host.kit2.say(at, text, mood, { sec: 3.6, max: 16 });

  // ── 地方（本图坐标；CLINIC-SPACE 的锚点表）──
  const P = {
    door: [14, 38.6] as V2,
    bench: spot('hall-bench-n'),
    benchS: spot('hall-bench-s'),
    waitW: spot('wait-w'),
    waitE: spot('wait-e'),
    mat: spot('video-mat'),
    cam: spot('video-cam'),
    tread: spot('fit-treadmill'),
    monitor: spot('fit-monitor'),
    stringer: spot('stringer'),
    rack: spot('racket-rack'),
    tablet: spot('coach-tablet'),
    window: spot('equip-window'),
    keeper: spot('equip-keeper'),
    manual: spot('equip-manual'),
    shelfA: spot('equip-shelf-A1'),
    shelfB: spot('equip-shelf-B1'),
    shelfC: spot('equip-shelf-C1'),
    chest: spot('equip-chest'),
    bed: spot('physio-bed-1'),
    board: spot('physio-board'),
    desk: spot('desk-queue'),
    /** 老教练站在理疗室里（小黑板和第二块平板旁边） */
    dale: [26.9, 32.9] as V2,
    tablet2: [28.7, 33.6] as V2,
  };

  // ── 场景里的东西（摆好的资产，按 id 找；钩子：叫号牌 setNumber、平板 setAlert、摄像机 setRec、小黑板 setNew）──
  const placed = (a: string) => lobby.placed.find((p) => p.prop.a === a)?.obj ?? null;
  const callBoard = placed('clinic-call-board');
  const tablets = lobby.placed.filter((p) => p.prop.a === 'clinic-tablet').map((p) => p.obj);
  const tabletObj = tablets[0] ?? null;
  const camObj = placed('clinic-cam-tripod');
  const boardObj = placed('clinic-coach-board');
  const hook = (o: THREE.Object3D | null, k: string, ...a: unknown[]) =>
    (o?.userData[k] as ((...x: unknown[]) => void) | undefined)?.(...a);

  // ── 人 ──
  const pts = new Map<string, Pt>();
  let dale: THREE.Object3D | null = null;
  const make = (who: string) => {
    const o = host.makePerson(who, 'adult');
    o.name = `clinic:${who}`;
    o.userData.setProp?.('racket');
    o.userData.pose?.('idle', 0);
    return o;
  };
  function place(p: Pt, at: V2, rest?: Pt['rest']) {
    p.obj.position.set(at[0], (rest?.y ?? 0) + lobby.groundAt(at[0], at[1]), at[1]);
    p.path = [];
    p.rest = rest;
    settle(p);
  }
  function settle(p: Pt) {
    const r = p.rest;
    if (r?.seat != null) {
      p.mode = 'sit';
      p.obj.userData.setSeat?.(r.seat, 0);
      p.obj.userData.pose?.('sit');
    } else {
      p.mode = 'stand';
      p.obj.userData.pose?.('idle');
    }
    if (r) p.obj.rotation.y = r.yaw;
    p.obj.rotation.z = p.limp && p.mode === 'stand' ? 0.1 : 0;
  }
  /** 走到 to（本图）：总监在会所里 = 沿寻路网格走；不在 = 直接到 */
  function walk(p: Pt, to: V2, rest?: Pt['rest'], after?: () => void) {
    p.rest = rest;
    p.after = after;
    if (!inLobby()) {
      place(p, to, rest);
      p.after = undefined;
      after?.();
      return;
    }
    const a = p.obj.position;
    // 终点常在椅子、床上（导航里是挡着的）：先走到它旁边能站的地方，最后一步坐上去
    let path = play.nav.findPath(a.x + ox, a.z, to[0] + ox, to[1]);
    if (!path) {
      const q = play.nav.nearestFree(to[0] + ox, to[1], 1.6);
      path = q ? play.nav.findPath(a.x + ox, a.z, q[0], q[1]) : null;
    }
    p.path = path ? [...path.map(([x, z]) => [x - ox, z] as V2), to] : [to];
    p.mode = 'walk';
    p.obj.userData.setSeat?.(null, 0);
    p.obj.userData.pose?.('walk', 0);
  }
  function spawn(key: string, who: string, at: V2, rest?: Pt['rest'], limp = false): Pt {
    drop(key);
    const obj = make(who);
    lobby.root.add(obj);
    const p: Pt = { key, who, obj, path: [], speed: limp ? 1.1 : 1.8, mode: 'stand', ph: 0, limp };
    pts.set(key, p);
    place(p, at, rest);
    p.block = play.blockPerson(obj, 0.3);
    return p;
  }
  function drop(key: string) {
    const p = pts.get(key);
    if (!p) return;
    p.block?.();
    p.obj.removeFromParent();
    pts.delete(key);
    host.attention.mark(`clinic:${key}`, null);
  }
  /** 走出正门、消失 */
  function leave(key: string) {
    const p = pts.get(key);
    if (!p) return;
    host.attention.mark(`clinic:${key}`, null);
    walk(p, P.door, undefined, () => drop(key));
  }
  const ptOf = (n: number) => pts.get(`pt:${n}`) ?? null;

  // 老教练（戴尔）：站在穿线间柜台后面，平板旁边
  function ensureDale() {
    if (dale) return dale;
    try {
      dale = host.makePerson('dale', 'adult');
    } catch {
      return null;
    }
    dale.name = 'clinic:dale';
    dale.position.set(P.dale[0], lobby.groundAt(P.dale[0], P.dale[1]), P.dale[1]);
    dale.rotation.y = 0;
    dale.userData.setProp?.(null);
    dale.userData.pose?.('idle');
    lobby.root.add(dale);
    return dale;
  }
  ensureDale();
  const daleSay = (text: string) => {
    const d = ensureDale();
    if (
      d &&
      inLobby() &&
      d.position.distanceTo(new THREE.Vector3(play.state().x - ox, d.position.y, play.state().z)) < 9
    )
      sayLong(d, text, 's6-lesson');
    else sayLong(host.director, text, 's6-dale');
  };

  // ── 同步：纯层的状态 → 场景里的人 ──
  const seatsQ: V2[] = [P.waitW, P.waitE];
  function sync() {
    const s = st();
    const want = new Set<string>();
    const v = s.visit;
    if (v) {
      const k = `pt:${v.n}`;
      want.add(k);
      if (!pts.has(k)) {
        const from = pts.get(`q:${v.n}`);
        const p = spawn(k, v.who, from ? [from.obj.position.x, from.obj.position.z] : P.door, undefined, v.repeat);
        drop(`q:${v.n}`);
        if (inLobby()) walk(p, P.bench, { yaw: Math.PI / 2, seat: 0.45 });
        else place(p, P.bench, { yaw: Math.PI / 2, seat: 0.45 });
        hook(callBoard, 'setNumber', CL.CALL0 + v.n);
      }
    }
    s.waiting.forEach((w, i) => {
      const k = `q:${w.n}`;
      want.add(k);
      if (!pts.has(k)) {
        const p = spawn(k, w.who, P.door);
        const seat = seatsQ[i % seatsQ.length];
        if (inLobby()) walk(p, seat, { yaw: Math.PI, seat: 0.45 });
        else place(p, seat, { yaw: Math.PI, seat: 0.45 });
      }
    });
    const u = s.urgent;
    if (u) {
      const k = `ug:${u.n}`;
      want.add(k);
      if (!pts.has(k)) {
        const p = spawn(k, u.who, P.benchS, { yaw: Math.PI / 2, seat: 0.45 });
        p.obj.userData.setProp?.(null);
        if (inLobby()) sayLong(p.obj, TXT.urgent[u.kind], 'zzz');
      }
    }
    for (const k of [...pts.keys()]) {
      if (want.has(k) || k.startsWith('ty:') || k.startsWith('out:')) continue;
      // 不在名单上了：看完 / 等不及 / 交给老教练了 → 走出去
      const p = pts.get(k);
      if (!p) continue;
      pts.delete(k);
      const nk = `out:${k}`;
      pts.set(nk, { ...p, key: nk });
      leave(nk);
    }
  }

  // ── 头顶标记、窄条、钩子（每帧）──
  function marks() {
    const s = st();
    const lob = inLobby() && !host.staged();
    const v = s.visit;
    const vp = v ? ptOf(v.n) : null;
    host.attention.mark('clinic:visit', lob && vp && vp.mode !== 'walk' ? vp.obj : null, '!', { priority: 40 });
    const u = s.urgent;
    const up = u ? pts.get(`ug:${u.n}`) : null;
    host.attention.mark('clinic:urgent', lob && up ? up.obj : null, '!', { priority: 45 });
    host.strip(
      'clinic:urgent',
      u ? { kind: 'who', name: nameZh(u.who), icon: 'cl-item-ice', left: CL.urgentLeft(g) } : null,
      20,
    );
    // 平板有新东西要输：屏上那条亮黄 + 右上红点
    const fresh = v ? CL.advise(v).fresh.length > 0 : false;
    for (const t of tablets) hook(t, 'setAlert', fresh);
    hook(boardObj, 'setNew', boardUnread());
    host.attention.mark('clinic:offer', lob && s.offer && dale ? dale : null, '!', { priority: 42 });
  }
  let boardRead = st().lessons.length;
  const boardUnread = () => st().lessons.length > boardRead;

  // ── 点病人 = 圆环 ──
  host.tap.register({
    id: 'clinic:who',
    priority: 40,
    hit(x, y, w, h) {
      if (!inLobby() || host.staged()) return null;
      const near = (o: THREE.Object3D | null) => {
        if (!o?.parent) return false;
        const q = o.getWorldPosition(new THREE.Vector3());
        const f = play.project(q, w, h);
        const t = play.project(q.clone().setY(q.y + 1.7), w, h);
        return x > f.x - 30 && x < f.x + 30 && y > t.y - 24 && y < f.y + 10;
      };
      const s = st();
      const v = s.visit;
      const vp = v ? ptOf(v.n) : null;
      if (vp && near(vp.obj)) return () => goTo(vp.obj, openRing);
      const u = s.urgent;
      const up = u ? pts.get(`ug:${u.n}`) : null;
      if (up && near(up.obj)) return () => goTo(up.obj, () => urgentRing(up));
      for (const [k, p] of pts) if (k.startsWith('ty:') && near(p.obj)) return () => goTo(p.obj, () => thank(k));
      const d = dale;
      if (d && s.offer && near(d)) return () => goTo(d, offerRing);
      if (d && near(d)) return () => daleSay(st().tier ? TXT.tier1 : TXT.rule);
      return null;
    },
  });
  /** 点了远处的人：总监先走到他跟前（2.2 米内）再做 */
  function goTo(o: THREE.Object3D, fn: () => void) {
    if (!play.approach({ at: () => o.getWorldPosition(new THREE.Vector3()), radius: 2.2 }, fn)) fn();
  }

  const item = (id: string, icon: string, label: string, pick: RingItem['pick'], priority = 10): RingItem => ({
    id,
    icon,
    label,
    priority,
    pick,
  });
  const later = (fn: () => void, ms = 0) => setTimeout(fn, ms);
  function openRing() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    host.ring(p.obj, [
      item('talk', 'cl-talk', RING.talk, () => {
        talk();
        return 'keep';
      }),
      item('clinic:look', 'cl-look', RING.look, () => {
        later(look);
        return undefined;
      }),
      item('clinic:test', 'cl-test', RING.test, () => {
        later(testRing);
        return undefined;
      }),
      item('clinic:give', 'cl-give', RING.give, () => {
        later(give);
        return undefined;
      }),
      item('clinic:home', 'cl-home', RING.home, () => {
        const n = v.n;
        if (CL.sendHome(g)) {
          sayLong(p.obj, '……那我走了', 'sad');
          leaveVisit(n);
        }
        return undefined;
      }),
    ]);
  }
  function leaveVisit(n: number) {
    const k = `pt:${n}`;
    const p = pts.get(k);
    if (!p) return;
    pts.delete(k);
    const nk = `out:${k}`;
    pts.set(nk, { ...p, key: nk });
    host.attention.mark('clinic:visit', null);
    leave(nk);
    later(sync, 50);
  }

  /** 对话：他一句原话；复诊的先看一张"上回给的、其实是……"的纸 */
  async function talk() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    const c = CL.caseOf(v);
    if (v.repeat && !v.seen.includes('talk')) {
      host.kit2.ringClose();
      await host.closeup({
        f: 'clinic',
        surface: 'paper',
        title: `${nameZh(v.who)} · 复诊`,
        icon: 'cl-test',
        items: [
          {
            kind: 'row',
            icon: v.prev ? GIVE_ICON[v.prev] : 'cl-give',
            text: `上回：${v.prev ? GIVE_NAME[v.prev] : '—'}`,
            bad: true,
          },
          { kind: 'row', icon: 's6-eye', text: `其实是${c.cause}`, bad: true },
          { kind: 'rule' },
          {
            kind: 'row',
            icon: 'clinic-cheque',
            text: '支票退了',
            value: `−${CL.chequeOf(v.prev ?? 'rest', st().tier)}`,
            bad: true,
          },
          { kind: 'row', icon: 'clock', text: '这几天的场退了', value: `−${CL.CANCEL_FEE}`, bad: true },
          ...(c.harm && v.prev && c.harm.includes(v.prev)
            ? [
                {
                  kind: 'row' as const,
                  icon: 's6-heartbreak',
                  text: '伤得更重了，医药费我们出',
                  value: `−${CL.INJURY_FEE}`,
                  bad: true,
                },
              ]
            : []),
        ],
      });
      CL.probe(g, 'talk');
      sayLong(p.obj, TXT.repeat, 'sad');
      later(() => openRing(), 400);
      return;
    }
    CL.probe(g, 'talk');
    sayLong(p.obj, talkLine(c.symptom, c.talk), c.symptom === 'gas' ? 'tired' : 'sad');
  }

  /** 看：他的正面全身像 */
  async function look() {
    const v = CL.visit(g);
    if (!v) return;
    const c = CL.caseOf(v);
    CL.probe(g, 'look');
    await host.stage(
      portraitStage(deps, {
        who: v.who,
        name: nameZh(v.who),
        look: c.look,
        facts: v.facts,
        hurt: v.repeat,
        line: v.seen.includes('talk') ? talkLine(c.symptom, c.talk) : null,
      }),
    );
  }

  // ── 测：带他去房间 ──
  let pending: { n: number; test: CL.Test } | null = null;
  function testRing() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    host.ring(p.obj, [
      item('clinic:t-video', 'cl-cam', TEST_NAME.video, () => {
        later(() => startTest('video'));
        return undefined;
      }),
      item('clinic:t-fit', 'cl-fit', TEST_NAME.fit, () => {
        later(() => startTest('fit'));
        return undefined;
      }),
      item('clinic:t-check', 'cl-check', TEST_NAME.check, () => {
        later(() => startTest('check'));
        return undefined;
      }),
    ]);
  }
  const ROOM: Record<CL.Test, { pt: V2; rest: Pt['rest']; machine: V2 }> = {
    video: { pt: P.mat, rest: { yaw: 0 }, machine: P.cam },
    fit: { pt: P.tread, rest: { yaw: 0, y: 0.28 }, machine: P.monitor },
    check: { pt: [12.2, 8.0], rest: { yaw: -Math.PI / 2 }, machine: P.stringer },
  };
  function startTest(t: CL.Test) {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    pending = { n: v.n, test: t };
    const r = ROOM[t];
    walk(p, r.pt, r.rest);
    approach(r.machine, () => runTest(t), 1.6);
  }
  function approach(at: V2, fn: () => void, radius = 1.4) {
    if (!play.approach({ at: () => W(at, 1), radius }, fn)) fn();
  }
  async function runTest(t: CL.Test) {
    const v = CL.visit(g);
    if (!v || pending?.n !== v.n || pending.test !== t) return;
    const c = CL.caseOf(v);
    const name = nameZh(v.who);
    let got = false;
    const done = () => {
      got = true;
      CL.probe(g, t);
    };
    if (t === 'video') {
      hook(camObj, 'setRec', true);
      await host.stage(videoStage(deps, { who: v.who, name, swing: c.video, done }));
      hook(camObj, 'setRec', false);
    } else if (t === 'fit') {
      await host.stage(
        fitStage(deps, {
          who: v.who,
          name,
          fit: c.fit,
          done,
          fact: (bpm) =>
            c.fit === 'steady'
              ? `心率 ${bpm}，稳住了`
              : c.fit === 'drift'
                ? `心率 ${bpm}，还在往上走`
                : `一跑就冲到 ${bpm}`,
        }),
      );
    } else {
      await host.stage(checkStage(deps, { facts: v.facts, done }));
    }
    pending = null;
    // 测完回走廊的长椅上坐着
    const p = ptOf(v.n);
    if (p && CL.visit(g)?.n === v.n) walk(p, P.bench, { yaw: Math.PI / 2, seat: 0.45 });
    if (got) host.say(host.director, `拿到了*${PROBE_NAME[t]}*`, 'note');
  }

  // ── 老教练的平板 ──
  async function openTablet() {
    const v = CL.visit(g);
    if (!v) {
      sayLong(tabletObj ?? host.director, TXT.noData, 'cl-tablet');
      return;
    }
    let a = CL.advise(v);
    if (a.fresh.length) {
      const r = await host.closeup({
        f: 'clinic',
        surface: 'machine',
        title: '老教练的平板',
        icon: 'cl-tablet',
        items: [
          { kind: 'row', icon: 'cl-tablet', text: '你有新数据要输入' },
          ...a.fresh.map((p) => ({ kind: 'drag' as const, id: p, icon: DATA_ICON[p] })),
        ],
        zone: { icon: 'cl-tablet', text: '输入' },
        auto: true,
      });
      const got = r.taken.filter((x): x is CL.Probe => (CL.PROBES as readonly string[]).includes(x));
      if (!got.length) return;
      a = CL.enter(g, got) ?? a;
    } else if (!v.entered.length) {
      a = CL.enter(g, []) ?? a;
    }
    const lines: { kind: 'row'; icon: string; text: string; bad?: boolean }[] = [];
    // 平板只说下一步；查够了只说"该你拿主意了"，不说是什么、给什么（用户 2026-11-29 定）
    if (a.settled) lines.push({ kind: 'row', icon: 'cl-test', text: TABLET_SETTLED });
    else if (a.next) lines.push({ kind: 'row', icon: 'cl-test', text: tabletNext(a.next).replaceAll('*', '') });
    await host.closeup({
      f: 'clinic',
      surface: 'machine',
      title: '老教练的平板',
      icon: 'cl-tablet',
      items: [{ kind: 'row', icon: 'check', text: '症状已添加' }, { kind: 'rule' }, ...lines],
    });
  }

  // ── 给 ──
  const held = (): CL.Item | null => {
    const h = play.held();
    return h?.id.startsWith('clinic:item:') ? (h.id.slice(12) as CL.Item) : null;
  };
  function holdItem(it: CL.Item) {
    const cur = play.held();
    if (cur) {
      play.take();
      cur.remove();
    }
    const obj = itemMesh(ctx, it);
    obj.scale.setScalar(0.9);
    const pi = play.addItem({ id: `clinic:item:${it}`, name: ITEM_NAME[it], obj, droppable: true });
    play.give(pi);
  }
  function usedItem() {
    const h = play.held();
    if (h?.id.startsWith('clinic:item:')) {
      play.take();
      h.remove();
    }
  }
  function give() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    const it = held();
    if (it) {
      void giveStage(v, it);
      return;
    }
    host.ring(p.obj, [
      item('clinic:g-string', 'cl-string', RING.string, () => {
        later(() => restring());
        return undefined;
      }),
      item('clinic:g-bed', 'cl-bed', RING.bed, () => {
        later(() => toBed());
        return undefined;
      }),
      item('clinic:g-lesson', 'cl-lesson', RING.lesson, () => {
        later(() => sayGive('lesson'));
        return undefined;
      }),
      item('clinic:g-rest', 'cl-rest', RING.rest, () => {
        later(() => sayGive('rest'));
        return undefined;
      }),
    ]);
  }
  /** 给了（纯层 treat）以后：完成小块（支票）、他当面一句、走 */
  function given(n: number, gv: CL.Give, line?: string) {
    const p = ptOf(n);
    const r = CL.treat(g, gv);
    if (!r) return;
    const said = line ?? TXT.ok[n % TXT.ok.length];
    if (p) sayLong(p.obj, said, 'happy');
    host.done(`${nameZh(r.who)} · ${GIVE_NAME[gv]}`, r.cheque, { icon: GIVE_ICON[gv], unit: 'clinic-cheque' });
    if (gv !== 'physio') later(() => leaveVisit(n), 1600);
    else later(sync, 50);
  }
  async function giveStage(v: CL.Visit, it: CL.Item) {
    const gv = CL.GIVE_OF_ITEM[it];
    const c = CL.caseOf(v);
    let said = '';
    await host.stage(
      portraitStage(deps, {
        who: v.who,
        name: nameZh(v.who),
        look: c.look,
        facts: v.facts,
        hurt: v.repeat,
        give: {
          item: it,
          give: () => {
            said = TXT.ok[v.n % TXT.ok.length];
            return said;
          },
        },
      }),
    );
    if (!said || !gv) return;
    usedItem();
    given(v.n, gv, said);
  }
  function restring() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    sayLong(p.obj, TXT.stringer, 'cup');
    approach(P.stringer, async () => {
      const res = { last: null as 'lower' | 'raise' | 'soft' | 'poly' | null };
      const r = await host.stage(stringerStage(deps, { facts: v.facts, done: (l) => (res.last = l) }));
      if (r.ok && res.last && CL.visit(g)?.n === v.n) given(v.n, res.last, TXT.ok[(v.n + 1) % TXT.ok.length]);
    });
  }
  function toBed() {
    const v = CL.visit(g);
    const p = v ? ptOf(v.n) : null;
    if (!v || !p) return;
    const n = v.n;
    const key = `pt:${n}`;
    // 他去理疗床上坐着（理疗师在旁边），一会儿自己走
    given(n, 'physio', TXT.physio);
    const q = pts.get(key);
    if (q) {
      pts.delete(key);
      const nk = `out:${key}`;
      pts.set(nk, { ...q, key: nk });
      walk(q, P.bed, { yaw: 0, seat: 0.75 }, () => later(() => leave(nk), 9000));
      host.attention.mark('clinic:visit', null);
    }
  }
  function sayGive(gv: 'lesson' | 'rest') {
    const v = CL.visit(g);
    if (!v) return;
    given(v.n, gv, gv === 'lesson' ? TXT.lesson : TXT.rest);
  }

  // ── 器材库：窗口、手册、货架、冰柜 ──
  let storeFor = -1;
  const storeKey = () => (CL.visit(g)?.n ?? 0) * 1000 + (CL.urgent(g)?.n ?? 0);
  const keeperObj = () => {
    let best: THREE.Object3D | null = null;
    let bd = 2.2;
    const at = new THREE.Vector3(P.keeper[0] + ox, 0, P.keeper[1]);
    lobby.root.traverse((o) => {
      if (!o.userData.pose || o.name.startsWith('clinic:')) return;
      const q = o.getWorldPosition(new THREE.Vector3());
      const dd = Math.hypot(q.x - at.x, q.z - at.z);
      if (dd < bd) {
        bd = dd;
        best = o;
      }
    });
    return best ?? W(P.window, 1.6);
  };
  function chest() {
    if (storeFor === storeKey()) holdItem('ice');
    else sayLong(keeperObj(), TXT.keeperFirst, '!');
  }
  function windowTalk() {
    storeFor = storeKey();
    sayLong(keeperObj(), TXT.keeper, 'cup');
  }
  async function openManual() {
    await host.closeup({
      f: 'clinic',
      surface: 'paper',
      title: '器材手册',
      icon: 'note',
      items: CL.ITEMS.map((it) => ({
        kind: 'row' as const,
        icon: ITEM_ICON[it],
        text: ITEM_NAME[it],
        value: `${CL.SHELF[it]} · ${CL.SPEC[it]}`,
      })),
    });
  }
  async function openShelf(letter: 'A' | 'B' | 'C') {
    if (storeFor !== storeKey()) {
      sayLong(keeperObj(), TXT.keeperFirst, '!');
      return;
    }
    await host.stage(shelfStage(deps, { letter, take: (it) => holdItem(it) }));
  }

  // ── 小黑板（理疗室北墙：老教练的经验，S6 的那块）──
  async function openBoard() {
    const ls = CL.lessons(g);
    boardRead = st().lessons.length;
    await host.closeup({
      f: 'clinic',
      surface: 'machine',
      title: '小黑板',
      icon: 's6-lesson',
      items: ls.length
        ? ls.map((c) => ({ kind: 'row' as const, icon: GIVE_ICON[c.cure], text: c.lesson }))
        : [{ kind: 'row', icon: 's6-lesson', text: '……' }],
    });
  }

  // ── 存支票（会所前台；小镇的沙漠银行等游戏层能进小镇再说）──
  async function bank() {
    const cs = CL.cheques(g);
    const staff = W(P.desk, 1.6).add(new THREE.Vector3(0, 0, -2.2));
    if (!cs.length) {
      sayLong(staff, '没有支票呀', '?');
      return;
    }
    sayLong(staff, TXT.bankAsk, '?');
    const r = await host.closeup({
      f: 'clinic',
      surface: 'counter',
      title: '前台 · 存支票',
      icon: 'clinic-cheque',
      items: [
        ...cs.map((c) => ({ kind: 'row' as const, icon: 'clinic-cheque', text: nameZh(c.who), value: c.amount })),
        ...cs.map((c) => ({ kind: 'drag' as const, id: String(c.n), icon: 'clinic-cheque' })),
      ],
      zone: { icon: 'coin', text: '存' },
      auto: true,
    });
    const ns = r.taken.map(Number);
    if (!ns.length) return;
    const sum = CL.deposit(g, ns);
    sayLong(staff, `${TXT.bankDone}：${sum}`, 'coin');
  }

  // ── 急的 ──
  function urgentRing(p: Pt) {
    const it = held();
    host.ring(p.obj, [
      item('clinic:u-give', 'cl-give', RING.give, () => {
        later(() => {
          const u = CL.urgent(g);
          if (!u) return;
          if (!it) {
            sayLong(p.obj, TXT.urgent[u.kind], 'zzz');
            return;
          }
          void aidStage(p, it);
        });
        return undefined;
      }),
      item('clinic:u-look', 'cl-look', RING.look, () => {
        later(async () => {
          const u = CL.urgent(g);
          if (!u) return;
          await host.stage(
            portraitStage(deps, {
              who: u.who,
              name: nameZh(u.who),
              look: u.kind === 'heat' ? 'red' : 'sweat',
              urgent: u.kind,
              facts: CL.CASES[0].racket,
              hurt: u.kind === 'cramp',
            }),
          );
        });
        return undefined;
      }),
    ]);
  }
  async function aidStage(p: Pt, it: CL.Item) {
    const u = CL.urgent(g);
    if (!u) return;
    let r: { done: boolean; ok: boolean } | null = null;
    await host.stage(
      portraitStage(deps, {
        who: u.who,
        name: nameZh(u.who),
        look: u.kind === 'heat' ? 'red' : 'sweat',
        urgent: u.kind,
        facts: CL.CASES[0].racket,
        hurt: u.kind === 'cramp',
        give: {
          item: it,
          give: () => {
            r = CL.aid(g, it);
            return r?.done ? TXT.aidDone : r?.ok ? TXT.aidOk : TXT.wrongItem;
          },
        },
      }),
    );
    const res = r as { done: boolean; ok: boolean } | null;
    if (!res) return;
    if (res.ok) usedItem();
    if (res.done) {
      host.done(`${nameZh(u.who)} · 救下来了`, CL.AID_CHEQUE, { icon: 'cl-item-ice', unit: 'clinic-cheque' });
      sayLong(p.obj, TXT.aidDone, 'happy');
    }
  }

  // ── 第二天道谢 / 经验 ──
  const thanks = new Map<string, { who: string; case: string }>();
  function thank(key: string) {
    const t = thanks.get(key);
    const p = pts.get(key);
    if (!t || !p) return;
    thanks.delete(key);
    host.visits.cancel(`clinic:${key}`);
    const c = CL.CASE_BY_ID[t.case];
    sayLong(p.obj, c ? TXT.thanks(c.symptom) : TXT.better, 'happy');
    if (c) later(() => daleSay(c.lesson), 1800);
    later(() => leave(key), 2400);
  }

  // ── 老教练：熟了送东西、下班前问要不要接手 ──
  function offerRing() {
    const d = ensureDale();
    if (!d) return;
    daleSay(TXT.offer);
    host.ring(d, [
      item('clinic:yes', 'cl-yes', RING.yes, () => {
        const got = CL.takeOffer(g);
        daleSay(TXT.offerYes);
        if (got) host.done('老教练接手', got, { icon: 's6-dale', unit: 'clinic-cheque' });
        later(sync, 50);
        return undefined;
      }),
      item('clinic:no', 'cl-no', RING.no, () => {
        CL.declineOffer(g);
        return undefined;
      }),
    ]);
  }

  // ── 世界里能点的东西（只在会所 1F 时登记：九张图叠在同一块坐标上）──
  const things: Interactable[] = [
    {
      id: 'clinic:tablet',
      at: () => W(P.tablet, 1.0),
      radius: 1.3,
      label: '平板',
      priority: 3,
      onTap: () => void openTablet(),
      onUse: () => void openTablet(),
    },
    {
      id: 'clinic:tablet2',
      at: () => W(P.tablet2, 0.9),
      radius: 1.3,
      label: '平板',
      priority: 3,
      onTap: () => void openTablet(),
      onUse: () => void openTablet(),
    },
    {
      id: 'clinic:window',
      at: () => W(P.window, 1.0),
      radius: 1.3,
      label: '要东西',
      priority: 3,
      onTap: () => void windowTalk(),
      onUse: () => windowTalk(),
    },
    {
      id: 'clinic:manual',
      at: () => W(P.manual, 1.0),
      radius: 1.2,
      label: '手册',
      priority: 3,
      onTap: () => void openManual(),
      onUse: () => void openManual(),
    },
    ...(['A', 'B', 'C'] as const).map(
      (L): Interactable => ({
        id: `clinic:shelf-${L}`,
        at: () => W(L === 'A' ? P.shelfA : L === 'B' ? P.shelfB : P.shelfC, 0.5),
        radius: 1.3,
        label: `${L} 架`,
        priority: 3,
        onTap: () => void openShelf(L),
        onUse: () => void openShelf(L),
      }),
    ),
    {
      id: 'clinic:chest',
      at: () => W(P.chest, 0.8),
      radius: 1.3,
      label: '冰袋',
      priority: 3,
      onTap: () => void chest(),
      onUse: () => chest(),
    },
    {
      id: 'clinic:board',
      at: () => W(P.board, 1.3),
      radius: 1.3,
      label: '黑板',
      priority: 3,
      onTap: () => void openBoard(),
      onUse: () => void openBoard(),
    },
    {
      id: 'clinic:bank',
      at: () => W(P.desk, 1.0).add(new THREE.Vector3(0, 0, -1.3)),
      radius: 1.6,
      label: '存支票',
      priority: 3,
      onTap: () => void bank(),
      onUse: () => void bank(),
    },
    {
      id: 'clinic:cam',
      at: () => W(P.cam, 1.2),
      radius: 1.3,
      priority: 3,
      label: '录像',
      canUse: () => pending?.test === 'video',
      onTap: () => void (pending?.test === 'video' && runTest('video')),
      onUse: () => void runTest('video'),
    },
    {
      id: 'clinic:treadmill',
      at: () => W(P.tread, 0.9),
      radius: 1.6,
      priority: 3,
      label: '跑步机',
      canUse: () => pending?.test === 'fit',
      onTap: () => void (pending?.test === 'fit' && runTest('fit')),
      onUse: () => void runTest('fit'),
    },
    {
      id: 'clinic:stringer',
      at: () => W(P.stringer, 1.0),
      radius: 1.3,
      priority: 3,
      label: '查拍子',
      canUse: () => pending?.test === 'check',
      onTap: () => void (pending?.test === 'check' && runTest('check')),
      onUse: () => void runTest('check'),
    },
  ];
  for (const t of things) t.noMark = true;
  let added: (() => void)[] = [];
  function onMap(id: string) {
    for (const off of added) off();
    added = [];
    if (id !== 'lobby') return;
    added = things.map((t) => play.add(t));
    // 进会所时：场景里的人按纯层的状态摆好（不在的时候来的、走的）
    for (const k of [...pts.keys()]) if (k.startsWith('out:')) drop(k);
    sync();
    for (const p of pts.values()) if (p.mode === 'walk' && p.path.length) place(p, p.path[p.path.length - 1], p.rest);
  }
  host.onMap(onMap);
  if (inLobby()) onMap('lobby');

  // ── 事件 ──
  const nudge = (who: unknown, favor: unknown, line: string) => {
    if (typeof who === 'string' && typeof favor === 'number' && favor) host.cast?.nudge(who, favor, line);
  };
  g.on('*', (e) => {
    if (e.f !== 'clinic') return;
    const d = e.data ?? {};
    switch (e.type) {
      case 'arrive':
      case 'queue':
      case 'left':
      case 'handover':
      case 'urgent':
      case 'urgent-done':
      case 'urgent-lost':
        later(sync, 0);
        break;
      case 'better': {
        const who = d.who as string;
        const key = `ty:${who}`;
        thanks.set(key, { who, case: d.case as string });
        // 他来道谢：从正门走进来，在大堂候诊那儿等你（"!"，来访）
        const p = spawn(key, who, P.door);
        walk(p, [P.waitE[0] - 1.2, P.waitE[1] - 1.5], { yaw: Math.PI });
        host.visits.push({
          id: `clinic:${key}`,
          who: p.obj,
          f: 'clinic',
          icon: '!',
          expires: 240,
          open: () => thank(key),
        });
        break;
      }
      case 'tier': {
        const tier = d.tier as number;
        host.visits.push({
          id: `clinic:tier:${tier}`,
          who: ensureDale() ?? host.director,
          f: 'clinic',
          icon: '!',
          expires: 600,
          open: () => {
            daleSay(tier >= 2 ? TXT.tier2 : TXT.tier1);
            host.done(tier >= 2 ? '老教练的工牌' : '老教练的秒表', 0, { icon: tier >= 2 ? 'cl-badge' : 'cl-watch' });
          },
        });
        break;
      }
    }
    if (
      e.type === 'give' ||
      e.type === 'better' ||
      e.type === 'comeback' ||
      e.type === 'left' ||
      e.type === 'home' ||
      e.type === 'urgent-done'
    )
      nudge(d.who, d.favor, e.type);
  });

  // ── 每个模拟步：走路（固定步长，帧慢了也照样走到）；每帧：姿势、标记 ──
  let t0 = 0;
  let ruleT = 0;
  host.onStep((dt) => {
    for (const p of [...pts.values()]) {
      if (p.mode !== 'walk' || !p.path.length) continue;
      const [tx, tz] = p.path[0];
      const o = p.obj.position;
      const dx = tx - o.x;
      const dz = tz - o.z;
      const dd = Math.hypot(dx, dz);
      const step = p.speed * dt;
      p.ph = (p.ph + dt / 0.9) % 1;
      if (dd <= step) {
        o.x = tx;
        o.z = tz;
        p.path.shift();
        if (!p.path.length) {
          o.y = (p.rest?.y ?? 0) + lobby.groundAt(tx, tz);
          settle(p);
          const fn = p.after;
          p.after = undefined;
          fn?.();
        }
        continue;
      }
      o.x += (dx / dd) * step;
      o.z += (dz / dd) * step;
      o.y = lobby.groundAt(o.x, o.z);
      p.obj.rotation.y = Math.atan2(dx, dz);
    }
    // 规则只说一次：第一次走到老教练跟前（理疗室门口一带，8 米内），他当面一句
    ruleT -= dt;
    if (ruleT <= 0) {
      ruleT = 0.5;
      // 有病人（或急的）时走到器材库门口 / 窗口跟前：管器材的人自己招呼一句"去拿你要的"（点窗口也一样）
      if (inLobby() && (CL.visit(g) || CL.urgent(g)) && storeFor !== storeKey()) {
        const s = play.state();
        const near = (q: V2) => Math.hypot(s.x - ox - q[0], s.z - q[1]) < 2.2;
        if (near(P.window) || near([24.5, 11.4])) windowTalk();
      }
      const d = dale;
      if (d && inLobby() && !st().told) {
        const s = play.state();
        if (Math.hypot(s.x - ox - d.position.x, s.z - d.position.z) < 8 && CL.tell(g))
          sayLong(d, TXT.rule, 's6-lesson');
      }
    }
  });
  host.onFrame((dt) => {
    t0 += dt;
    for (const p of pts.values()) {
      if (p.mode === 'walk' && p.path.length) {
        p.obj.rotation.z = p.limp ? Math.sin(p.ph * Math.PI * 2) * 0.12 : 0;
        p.obj.userData.pose?.('walk', p.ph);
      } else p.obj.userData.update?.(dt, t0);
    }
    dale?.userData.update?.(dt, t0);
    marks();
  });

  // 调试钩子（脚本用）：病人、东西在屏幕上哪、手里拿着什么
  const scr = (v: THREE.Vector3) => play.project(v, innerWidth, innerHeight);
  (window as unknown as Record<string, unknown>).__clinic = {
    s: () => st(),
    spawn: (who: string, cs: string) => CL.spawnVisit(g, { who, case: cs }),
    urgent: (who: string, kind: 'heat' | 'cramp') => CL.spawnUrgent(g, { who, kind }),
    held: () => held(),
    hold: (it: CL.Item) => holdItem(it),
    /** 某个人 / 东西在屏幕上哪（visit / urgent / dale / ty / 互动点 id） */
    where(name: string) {
      const s = st();
      let o: THREE.Object3D | null = null;
      if (name === 'visit') o = s.visit ? (ptOf(s.visit.n)?.obj ?? null) : null;
      else if (name === 'urgent') o = s.urgent ? (pts.get(`ug:${s.urgent.n}`)?.obj ?? null) : null;
      else if (name === 'dale') o = dale;
      else if (name.startsWith('ty:')) o = pts.get(name)?.obj ?? null;
      if (o) {
        const q = o.getWorldPosition(new THREE.Vector3());
        return { ...scr(q.clone().setY(q.y + 1.0)), walking: pts.get(name)?.mode === 'walk' };
      }
      const t = things.find((x) => x.id === name);
      return t ? scr(t.at()) : null;
    },
    /** 某个人 / 互动点的世界坐标 [x, z]（脚本点地面走过去用） */
    target(name: string): V2 | null {
      const s = st();
      let o: THREE.Object3D | null = null;
      if (name === 'visit') o = s.visit ? (ptOf(s.visit.n)?.obj ?? null) : null;
      else if (name === 'urgent') o = s.urgent ? (pts.get(`ug:${s.urgent.n}`)?.obj ?? null) : null;
      else if (name === 'dale') o = dale;
      else if (name.startsWith('ty:')) o = pts.get(name)?.obj ?? null;
      if (o) {
        const q = o.getWorldPosition(new THREE.Vector3());
        return [q.x, q.z];
      }
      const t = things.find((x) => x.id === name);
      if (!t) return null;
      const q = t.at();
      return [q.x, q.z];
    },
    pool: () => CL.patientPool(),
    /** 脚本：不要自己来的病人、急病人（挑好病例一位一位地来） */
    calm() {
      st().next = 1e12;
      st().urgentAt = 0;
    },
    /** 调试：直接给现在这位（不走那一幕） */
    treat(gv: CL.Give) {
      const v = CL.visit(g);
      if (v) given(v.n, gv);
    },
    /** 脚本：直接开"看"那一幕（横屏截图用） */
    look: () => void look(),
    /** 调试：直接开某一幕（截图、调构图用；不记账）：look / give / video / fit / check / stringer / shelf-A|B|C */
    preview(kind: string) {
      const who = CL.patientPool()[0] ?? 'harold';
      const facts: CL.RacketFacts = {
        lbs: 62,
        str: 'poly',
        wear: 'fray',
        grip: 'small',
        damp: false,
        frame: 'scuffed',
      };
      const name = nameZh(who);
      const nop = () => undefined;
      if (kind === 'look') void host.stage(portraitStage(deps, { who, name, look: 'rub', facts, hurt: false }));
      else if (kind === 'give')
        void host.stage(
          portraitStage(deps, { who, name, look: null, facts, hurt: false, give: { item: 'damp', give: () => '' } }),
        );
      else if (kind === 'video') void host.stage(videoStage(deps, { who, name, swing: 'shake', done: nop }));
      else if (kind === 'fit')
        void host.stage(fitStage(deps, { who, name, fit: 'drift', done: nop, fact: (b) => `心率 ${b}` }));
      else if (kind === 'check') void host.stage(checkStage(deps, { facts, done: nop }));
      else if (kind === 'stringer') void host.stage(stringerStage(deps, { facts, done: nop }));
      else if (kind.startsWith('shelf-'))
        void host.stage(shelfStage(deps, { letter: kind.slice(6) as 'A' | 'B' | 'C', take: nop }));
    },
    /** 本图坐标 → 世界（脚本走路用） */
    world: (x: number, z: number) => [x + ox, z],
    pending: () => pending,
    store: () => storeFor === storeKey(),
    pts: () =>
      [...pts.values()].map((p) => ({
        key: p.key,
        who: p.who,
        mode: p.mode,
        x: +p.obj.position.x.toFixed(1),
        z: +p.obj.position.z.toFixed(1),
      })),
  };
}
