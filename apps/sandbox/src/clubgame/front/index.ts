// 前台一班的演出（DESK-VISTA，docs/lab/2026-11-26-stier/desk-vista.md）：到达图的露天前台，照球员门诊的套路。
// 状态全在纯层 clubsite/game/front.ts（这一波的人、台面、订场表、失物箱、寄存架）+ S1 的一班 / S2 的熟练；这里只演、只读、只调命令。
// 只在分图里挂（clubgame/host-vista.ts）；clubwalk.html 照旧是老前台（clubwalk/game/jobs-service.ts）。
//
// 一位客人：
//   公交 / 停车场下来，走上台阶排到柜台前（往南一条队）→ 队头那位走到柜台东边，头上 "!"（不画他要什么）
//   点他 = 一圈五个：对话（他一句）/ 看（他的正面全身像）/ 签（签到本：收货单那样划一下）/ 给（隔着柜台那一幕：拖到他身上）/ 让他走
//   台面上没有的去站上拿：毛巾车（点一摞）、水站（按住接满一托盘）、预约电脑 + 挂板（看屏、点一块场地牌）、失物箱（点一件）；
//   他交过来的箱子放在柜台边，有空了拖进寄存架
//   递对了他一句（"正要这个"）、递错了"……"；一班完 = 完成小块 + 最后走的那位一句；第二天给错场、没拿到东西的人来说
// 熟了：前台的老员工当面送东西（扫码枪、大毛巾车……）、问"带个新人顶前台？"（−300 / ✗）。规则只说一次。
import * as THREE from 'three';
import * as F from '../../clubsite/game/front';
import { guestLine } from '../../clubsite/game/posts-service';
import type { ShiftResult } from '../../clubsite/game/s1-shift';
import { canTrain, TRAIN_FEE, train } from '../../clubsite/game/s2-mastery';
import type { Interactable } from '../../clubsite/play';
import type { AssetCtx } from '../../clubvista/ctx';
import type { VistaApi } from '../../clubvista/world';
import type { GameHost, Presenter, RingItem } from '../../clubwalk/game/host';
import { registerClinicPlayIcons } from '../clinic/icons';
import { bagMesh, clothRamp, dressGuest, giveMesh } from './props';
import {
  bookStage,
  type CounterItem,
  counterStage,
  lostStage,
  portraitStage,
  rackStage,
  type StageDeps,
  towelStage,
  waterStage,
} from './stages';
import { GIFT, LOST_NAME, lostLine, NAMELESS, NEXT_SAY, RING, STATION, TALK, THANKS, TXT } from './text';

type V2 = [number, number];
type Mode = 'walk' | 'stand';
interface Pt {
  key: string;
  n: number;
  obj: THREE.Object3D;
  /** 跟着他的（孩子 / 球友）、他拖着的箱子 */
  pal: THREE.Object3D | null;
  bag: THREE.Object3D | null;
  path: V2[];
  speed: number;
  mode: Mode;
  yaw: number;
  after?: () => void;
  ph: number;
  /** 在队里第几位（-1 = 还没排上） */
  slot: number;
  block?: () => void;
}

/** 一班里镜头一屏短边多少米（平时 7） */
const CAM_SHIFT = 8.5;

/** 游戏层要 life 让开的（前台一班时柜台前的队、拎行李归这一班） */
export interface LifeGate {
  closed?(map: string, kind: string): boolean;
  luggage?(map: string): boolean;
}

export function presentFront(vista: VistaApi, gate: (g: LifeGate) => void): Presenter {
  return (host) => mountFront(host, vista, gate);
}

function mountFront(host: GameHost, vista: VistaApi, gate: (g: LifeGate) => void) {
  const b0 = vista.built.find((b) => b.def.id === 'arrive');
  if (!b0) return;
  const arr = b0;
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
  const ox = arr.ox;
  const W = (p: V2, y = 0) => new THREE.Vector3(p[0] + ox, arr.groundAt(p[0], p[1]) + y, p[1]);
  const here = () => host.map() === 'arrive';
  const nameZh = (id: string) => host.cast?.nameOf(id) || id;
  const sayLong = (at: THREE.Object3D | THREE.Vector3, text: string, mood?: string) =>
    host.kit2.say(at, text, mood, { sec: 3.4, max: 16 });
  const waveOn = () => {
    const w = F.wave(g);
    return !!w && !w.over;
  };

  // ── 地方（本图坐标）──
  const P = {
    stand: [21.15, 12.9] as V2,
    serve: [22.8, 13.15] as V2,
    /** 队：从柜台前往南排，一左一右错开半个身位（45° 往下看，前后挨着的人不叠成一团），排到台地南沿再往东拐 */
    queue: [
      [22.95, 14.3],
      [23.55, 15.45],
      [22.95, 16.6],
      [23.55, 17.75],
      [22.95, 18.9],
      [23.55, 20.0],
      [24.6, 20.3],
      [25.6, 20.7],
      [26.6, 21.1],
    ] as V2[],
    /** 下车的地方：公交站、停车场 */
    bus: [10.8, 37.4] as V2,
    car: [21.0, 37.2] as V2,
    /** 办完了往北山口走（去球场） */
    out: [23.4, 2.2] as V2,
    /** 柜台边上放箱子的地方（柜台南段外面） */
    loose: [21.6, 14.75] as V2,
    /** 第二天来说话的人站哪 */
    visitor: [22.6, 15.6] as V2,
    /** 老员工带的新人（员工）站哪 */
    staff: [21.15, 12.9] as V2,
  };
  /** 总监在柜台里（凉棚下、柜台西边）：开一班 */
  const inDesk = (x: number, z: number) => x > 18.3 && x < 21.7 && z > 10.4 && z < 14.2;

  // ── 场景里的东西（摆好的资产）──
  const placed = (a: string) => arr.placed.find((p) => p.prop.a === a)?.obj ?? null;
  const hook = (o: THREE.Object3D | null, k: string, ...a: unknown[]) =>
    (o?.userData[k] as ((...x: unknown[]) => unknown) | undefined)?.(...a);
  const deskObj = placed('front-desk');
  let counterObj: THREE.Object3D | null = null;
  deskObj?.traverse((o) => {
    if (!counterObj && o.userData.setTowels) counterObj = o;
  });
  const trayObj = placed('desk-cup-tray');
  const pcObj = placed('desk-pc');
  const rackObj = placed('desk-luggage-rack');
  const lostObj = placed('desk-lostbox');
  const clerk = () => {
    const c = arr.placed.find((p) => p.prop.a === 'coach')?.obj ?? null;
    return c?.parent ? c : W([19.0, 11.9], 1.7);
  };
  const clerkSay = (text: string, mood = 'sign') => sayLong(clerk(), text, mood);

  // ── 人 ──
  const pts = new Map<string, Pt>();
  function make(who: string | null, kind: 'adult' | 'kid' = 'adult') {
    const o = host.makePerson(who, kind);
    o.userData.setProp?.(null);
    o.userData.pose?.('idle', 0);
    return o;
  }
  function settle(p: Pt) {
    p.mode = 'stand';
    p.obj.userData.pose?.('idle');
    p.obj.rotation.y = p.yaw;
    p.pal?.userData.pose?.('idle');
  }
  function place(p: Pt, at: V2, yaw = p.yaw) {
    p.obj.position.set(at[0], arr.groundAt(at[0], at[1]), at[1]);
    p.path = [];
    p.yaw = yaw;
    follow(p, true);
    settle(p);
  }
  function walk(p: Pt, to: V2, yaw: number, after?: () => void) {
    p.yaw = yaw;
    p.after = after;
    if (!here()) {
      place(p, to, yaw);
      p.after = undefined;
      after?.();
      return;
    }
    const a = p.obj.position;
    let path = play.nav.findPath(a.x + ox, a.z, to[0] + ox, to[1]);
    if (!path) {
      const q = play.nav.nearestFree(to[0] + ox, to[1], 1.6);
      path = q ? play.nav.findPath(a.x + ox, a.z, q[0], q[1]) : null;
    }
    p.path = path ? [...path.map(([x, z]) => [x - ox, z] as V2), to] : [to];
    p.mode = 'walk';
    p.obj.userData.pose?.('walk', 0);
  }
  /** 跟着的（孩子 / 球友在他左后方、箱子在他右手边推着） */
  function follow(p: Pt, snap = false) {
    const o = p.obj;
    const yaw = o.rotation.y;
    const back = (dx: number, dz: number) =>
      new THREE.Vector3(
        o.position.x + Math.cos(yaw) * dx + Math.sin(yaw) * dz,
        0,
        o.position.z - Math.sin(yaw) * dx + Math.cos(yaw) * dz,
      );
    if (p.pal) {
      const t = back(0.55, -0.55);
      const q = p.pal.position;
      const k = snap ? 1 : 0.15;
      q.x += (t.x - q.x) * k;
      q.z += (t.z - q.z) * k;
      q.y = arr.groundAt(q.x, q.z);
      p.pal.rotation.y = yaw;
    }
    if (p.bag) {
      const t = back(-0.45, 0.25);
      p.bag.position.set(t.x, arr.groundAt(t.x, t.z), t.z);
      p.bag.rotation.y = yaw;
    }
  }
  function spawn(x: F.Guest, from: V2): Pt {
    drop(`g:${x.n}`);
    const obj = make(x.who);
    obj.name = `front:${x.n}`;
    // 世界里和一幕里一样的样子（冒汗、空瓶、拍包）
    dressGuest(ctx, obj, x);
    arr.root.add(obj);
    let pal: THREE.Object3D | null = null;
    if (x.need === 'book') {
      pal = make(null, x.kid ? 'kid' : 'adult');
      pal.name = `front:pal:${x.n}`;
      if (!x.kid) pal.userData.setProp?.('racket');
      arr.root.add(pal);
    }
    let bag: THREE.Object3D | null = null;
    if (x.need === 'bag') {
      bag = bagMesh(ctx, !!x.big, x.n);
      bag.name = `front:bag:${x.n}`;
      arr.root.add(bag);
    }
    const p: Pt = {
      key: `g:${x.n}`,
      n: x.n,
      obj,
      pal,
      bag,
      path: [],
      speed: 2.0,
      mode: 'stand',
      yaw: 0,
      ph: 0,
      slot: -1,
    };
    pts.set(p.key, p);
    place(p, from, Math.PI);
    p.block = play.blockPerson(obj, 0.3);
    return p;
  }
  function drop(key: string) {
    const p = pts.get(key);
    if (!p) return;
    p.block?.();
    p.obj.removeFromParent();
    p.pal?.removeFromParent();
    p.bag?.removeFromParent();
    pts.delete(key);
  }
  /** 办完 / 走了：往北山口走（去球场），走到了消失 */
  function leave(key: string) {
    const p = pts.get(key);
    if (!p) return;
    pts.delete(key);
    const nk = `out:${p.n}:${key}`;
    p.key = nk;
    p.slot = -1;
    pts.set(nk, p);
    walk(p, P.out, Math.PI, () => drop(nk));
  }
  const ptOf = (n: number) => pts.get(`g:${n}`) ?? null;

  // ── 同步：纯层这一波 → 场景里的人（下车、排队、往前挪）──
  const loosePile: THREE.Object3D[] = [];
  function sync() {
    const w = F.wave(g);
    const now = F.nowAbs(g);
    if (w && !w.over) {
      w.guests.forEach((x, i) => {
        const k = `g:${x.n}`;
        if (x.state === 'coming' && !pts.has(k) && now >= x.at - F.WALK) {
          const p = spawn(x, i % 3 === 2 ? P.car : P.bus);
          p.slot = -1;
        }
        if (x.state === 'queue' && !pts.has(k)) spawn(x, P.queue[Math.min(P.queue.length - 1, i)]);
      });
    }
    // 队里的位置：队头站到柜台前，后面的一个个往南排；还在路上的走到队尾
    const q = F.queue(g);
    const coming = (w?.guests ?? []).filter((x) => x.state === 'coming');
    q.forEach((x, i) => {
      const p = ptOf(x.n);
      if (!p || p.slot === i) return;
      p.slot = i;
      const at = i === 0 ? P.serve : P.queue[Math.min(P.queue.length - 1, i - 1)];
      walk(p, at, i === 0 ? -Math.PI / 2 : Math.PI);
    });
    coming.forEach((x, j) => {
      const p = ptOf(x.n);
      if (!p || p.slot !== -1 || p.mode === 'walk') return;
      p.slot = -2;
      const at = P.queue[Math.min(P.queue.length - 1, q.length + j)];
      walk(p, at, Math.PI);
    });
    // 不在名单上了（办完 / 走了）→ 走
    for (const [k, p] of [...pts]) {
      if (!k.startsWith('g:')) continue;
      const x = F.guest(g, p.n);
      if (!x || x.state === 'done' || x.state === 'gone') leave(k);
    }
    // 台面的东西、柜台边的箱子、寄存架
    const s = F.stock(g);
    hook(counterObj, 'setTowels', s.towels);
    hook(trayObj, 'setCups', s.cups);
    const st = g.st<F.FrontState>('front');
    hook(rackObj, 'setStored', Math.min(4, st.rack));
    while (loosePile.length > st.loose.length) loosePile.pop()?.removeFromParent();
    while (loosePile.length < st.loose.length) {
      const i = loosePile.length;
      const lb = st.loose[i];
      const m = bagMesh(ctx, lb.big, lb.n);
      const at: V2 = [P.loose[0] + (i % 3) * 0.5, P.loose[1] + Math.floor(i / 3) * 0.45];
      m.position.set(at[0], arr.groundAt(at[0], at[1]), at[1]);
      m.rotation.y = 0.3 - i * 0.25;
      arr.root.add(m);
      loosePile.push(m);
    }
    // 电脑屏：这个钟头和后两个
    const h = Math.floor(g.s.clock.minute / 60);
    hook(
      pcObj,
      'setGrid',
      [0, 1, 2].map((r) => F.COURT_IDS.map((c) => F.grid(g, h + r)[c])),
    );
    // 失物箱口露出来的
    hook(
      lostObj,
      'setItems',
      F.box(g)
        .slice(0, 4)
        .map((it) => ({ kind: it.kind, color: clothRamp(it.color) })),
    );
  }

  // ── 头顶标记、窄条（每帧）──
  function marks() {
    const ok = here() && !host.staged();
    const head = F.front(g);
    const hp = head ? ptOf(head.n) : null;
    host.attention.mark('front:head', ok && hp && hp.mode !== 'walk' && hp.slot === 0 ? hp.obj : null, '!', {
      priority: 38,
    });
    const w = F.wave(g);
    const run = w && !w.over && w.shift;
    host.strip(
      'front:shift',
      run && w
        ? {
            kind: 'segs',
            n: w.guests.length,
            done: w.guests.filter((x) => x.state === 'done' || x.state === 'gone').length,
            icon: 'sign',
          }
        : null,
      10,
    );
  }

  // ── 点队头那位 = 圆环 ──
  host.tap.register({
    id: 'front:who',
    priority: 40,
    hit(x, y, w, h) {
      if (!here() || host.staged()) return null;
      const near = (o: THREE.Object3D | null) => {
        if (!o?.parent) return false;
        const q = o.getWorldPosition(new THREE.Vector3());
        const f = play.project(q, w, h);
        const t = play.project(q.clone().setY(q.y + 1.7), w, h);
        return x > f.x - 30 && x < f.x + 30 && y > t.y - 24 && y < f.y + 10;
      };
      const head = F.front(g);
      const hp = head ? ptOf(head.n) : null;
      if (hp && hp.slot === 0 && near(hp.obj)) return () => toDesk(() => openRing(hp.n));
      for (const [k, p] of pts) if (k.startsWith('vis:') && near(p.obj)) return () => goTo(p.obj, () => visitOpen(k));
      const act = host.visits.active();
      const openOld = act ? oldOpens.get(act) : undefined;
      if (old && openOld && act && near(old))
        return () =>
          goTo(old as THREE.Object3D, () => {
            if (host.visits.active() !== act) return;
            host.visits.cancel(act);
            oldOpens.delete(act);
            openOld();
          });
      return null;
    },
  });
  /** 点了柜台前的人：总监先走进柜台（接待位）再做；已经在柜台里 / 离他 2.4 米内 = 马上 */
  function toDesk(fn: () => void) {
    const s = play.state();
    const head = F.front(g);
    const hp = head ? ptOf(head.n) : null;
    if (inDesk(s.x - ox, s.z) || (hp && Math.hypot(s.x - ox - hp.obj.position.x, s.z - hp.obj.position.z) < 2.4)) {
      fn();
      return;
    }
    if (!play.approach({ at: () => W(P.stand, 1), radius: 0.7 }, fn)) fn();
  }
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
  function openRing(n: number) {
    const x = F.guest(g, n);
    const p = ptOf(n);
    if (!x || !p || x.state !== 'queue') return;
    host.ring(p.obj, [
      item('talk', 'cl-talk', RING.talk, () => {
        talk(n);
        return 'keep';
      }),
      item('front:look', 'cl-look', RING.look, () => {
        later(() => look(n));
        return undefined;
      }),
      item('front:sign', 'sign', RING.sign, () => {
        later(() => void signIt(n));
        return undefined;
      }),
      item('front:give', 'cl-give', RING.give, () => {
        later(() => void giveIt(n));
        return undefined;
      }),
      item('front:go', 'cl-home', RING.go, () => {
        if (F.letGo(g, n)) sayLong(p.obj, TXT.letGo, 'sad');
        return undefined;
      }),
    ]);
  }
  const lineOf = (x: F.Guest) => {
    if (x.need === 'lost') {
      const it = F.box(g).find((b) => b.id === x.lost);
      return lostLine(it?.kind ?? 'cap');
    }
    const ls = TALK[x.need];
    return ls[x.n % ls.length];
  };
  function talk(n: number) {
    const x = F.guest(g, n);
    const p = ptOf(n);
    if (!x || !p) return;
    F.probe(g, n, 'talk');
    sayLong(p.obj, lineOf(x), x.need === 'towel' || x.need === 'water' ? 'tired' : undefined);
  }
  async function look(n: number) {
    const x = F.guest(g, n);
    if (!x) return;
    F.probe(g, n, 'look');
    await host.stage(
      portraitStage(deps, { guest: x, name: nameZh(x.who), line: x.seen.includes('talk') ? lineOf(x) : null }),
    );
  }

  // ── 签：签到本（收货单那样划一下；扫码枪 = 嘀一下）──
  const SEEN_ICON = 'jb-desk';
  let sheet: { wave: number; rows: string[] } = { wave: -1, rows: [] };
  const rowOf = (x: F.Guest) => `${nameZh(x.who) || NAMELESS[x.n % NAMELESS.length]} · ${F.GAGS[x.gag]}`;
  async function signIt(n: number) {
    const x = F.guest(g, n);
    const p = ptOf(n);
    if (!x || !p) return;
    const has = (id: string) => g.query<(r: string) => boolean>('s2.has', () => false)(id);
    const cast = host.cast;
    const seen = !!cast?.learned(x.who).some((e) => e.icon === SEEN_ICON);
    const done = (ok: boolean) => {
      if (!F.sign(g, n)) return;
      sheet.rows.push(rowOf(x));
      if (cast && !seen) cast.learn(x.who, SEEN_ICON, '在前台签过到');
      sayLong(p.obj, x.need === 'sign' ? TXT.signed : TXT.signedSad, x.need === 'sign' ? 'happy' : 'sad');
      void ok;
    };
    if (has('scanner') && !(has('name-memory') && seen)) {
      sayLong(host.director, TXT.scanner, 'sign');
      done(true);
      return;
    }
    const wid = F.wave(g)?.id ?? -1;
    if (sheet.wave !== wid) sheet = { wave: wid, rows: [] };
    const items: Parameters<GameHost['closeup']>[0]['items'] = [];
    for (const r of sheet.rows.slice(-3)) items.push({ kind: 'row', icon: 'sign', text: r, value: '✓' });
    if (sheet.rows.length) items.push({ kind: 'rule' });
    // 叫得出名字（第 2 档）：来过的人那一行不写名字，下面两张相近的脸，勾一个再签
    const decoy = has('name-memory') && seen ? decoyFor(x.who) : null;
    if (decoy) {
      items.push({ kind: 'row', text: `??? · ${F.GAGS[x.gag]}` });
      for (const id of x.n % 2 ? [x.who, decoy] : [decoy, x.who])
        items.push({ kind: 'check', id, icon: 'sign', text: nameZh(id) });
    } else items.push({ kind: 'row', text: rowOf(x) });
    items.push({ kind: 'sign', id: 'sig' });
    const r = await host.closeup({ f: 'front', surface: 'paper', title: '签到本', icon: 'sign', items, auto: true });
    if (!r.ok || !r.signed.includes('sig')) return;
    if (decoy) {
      const ok = r.checked.length === 1 && r.checked[0] === x.who;
      F.named(g, ok);
      cast?.nudge(x.who, ok ? 0.4 : -0.3, ok ? '总监叫出了我的名字' : '总监把我认成了别人');
      if (!ok) cast?.learn(x.who, 'heart', '记性：认错了他，他会不高兴');
      sayLong(p.obj, ok ? '你还记得我！' : '我不是他……', ok ? 'happy' : 'sad');
    }
    done(true);
  }
  function decoyFor(id: string): string | null {
    const cast = host.cast;
    const me = cast?.person(id);
    if (!cast || !me) return null;
    let best: { id: string; s: number } | null = null;
    for (const other of F.guestPool()) {
      if (other === id) continue;
      const q = cast.person(other);
      if (!q) continue;
      const s =
        (me.look.skin === q.look.skin ? 2 : 0) +
        (me.look.hair === q.look.hair ? 1 : 0) +
        (me.look.hairStyle === q.look.hairStyle ? 1 : 0) +
        (me.look.shirt === q.look.shirt ? 1 : 0);
      if (!best || s > best.s) best = { id: other, s };
    }
    return best?.id ?? null;
  }

  // ── 给：隔着柜台那一幕 ──
  const heldItem = (): CounterItem | null => {
    const h = play.held();
    if (!h) return null;
    if (h.id.startsWith('front:court:')) return { item: 'court', arg: h.id.slice(12) };
    if (h.id.startsWith('front:lost:')) {
      const id = Number(h.id.slice(11));
      const it = F.box(g).find((b) => b.id === id);
      return { item: 'lost', arg: id, lost: it ? { kind: it.kind, color: it.color } : undefined };
    }
    return null;
  };
  function holdThing(id: string, name: string, obj: THREE.Object3D) {
    const cur = play.held();
    if (cur) {
      play.take();
      cur.remove();
    }
    obj.scale.setScalar(0.9);
    const pi = play.addItem({ id, name, obj, droppable: true });
    play.give(pi);
  }
  function usedHeld() {
    const h = play.held();
    if (h?.id.startsWith('front:')) {
      play.take();
      h.remove();
    }
  }
  async function giveIt(n: number) {
    const x = F.guest(g, n);
    if (!x) return;
    const s = F.stock(g);
    const hand = heldItem();
    const r = await host.stage(
      counterStage(deps, {
        guest: x,
        name: nameZh(x.who),
        towels: s.towels,
        cups: s.cups,
        hand,
        give(it) {
          const res = F.give(g, n, it.item, it.arg);
          if (res === 'ok') {
            if (it.item === 'court' || it.item === 'lost') usedHeld();
            const bk = it.item === 'court' ? g.st<F.FrontState>('front').ours.at(-1) : null;
            if (bk)
              host.done(`${TXT.courtFee} · ${bk.court === 'K' ? '儿童场' : `${bk.court} 号场`}`, F.COURT_FEE, {
                icon: 'key',
              });
            return { r: res, line: THANKS[it.item] };
          }
          return { r: res, line: TXT.wrong };
        },
      }),
    );
    void r;
    later(sync, 30);
  }

  // ── 站：毛巾车、水站、订场（电脑 + 挂板）、寄存架、失物箱 ──
  const has = (id: string) => g.query<(r: string) => boolean>('s2.has', () => false)(id);
  async function towels() {
    const n = has('towel-cart') ? F.ARMFUL_BIG : F.ARMFUL;
    await host.stage(towelStage(deps, { n, take: () => F.takeTowels(g) }));
    sync();
  }
  async function water() {
    await host.stage(waterStage(deps, { n: F.TRAY, fill: () => F.fillCups(g) }));
    sync();
  }
  async function book() {
    const h = Math.floor(g.s.clock.minute / 60);
    await host.stage(
      bookStage(deps, {
        hour: h,
        rows: [0, 1, 2].map((r) => F.grid(g, h + r)),
        take: (court) => {
          const tag = giveMesh(ctx, 'court', { court });
          holdThing(`front:court:${court}`, court === 'K' ? '儿童场的牌' : `${court} 号场的牌`, tag);
        },
      }),
    );
  }
  async function rack() {
    const st = g.st<F.FrontState>('front');
    await host.stage(
      rackStage(deps, {
        loose: st.loose.map((b) => ({ big: b.big, n: b.n })),
        stored: Math.min(4, st.rack),
        store: () => F.storeBag(g) != null,
        empty: TXT.noLoose,
      }),
    );
    sync();
  }
  async function lost() {
    await host.stage(
      lostStage(deps, {
        items: F.box(g),
        take: (id) => {
          const it = F.box(g).find((b) => b.id === id);
          if (!it) return;
          holdThing(
            `front:lost:${id}`,
            LOST_NAME[it.kind],
            giveMesh(ctx, 'lost', { lost: { kind: it.kind, color: it.color } }),
          );
        },
      }),
    );
  }
  const things: Interactable[] = [
    {
      id: 'front:towels',
      at: () => W([19.3, 12.95], 0.9),
      radius: 1.4,
      label: STATION.towels,
      priority: 3,
      onTap: () => void towels(),
      onUse: () => void towels(),
    },
    {
      id: 'front:water',
      at: () => W([21.85, 16.4], 0.9),
      radius: 1.4,
      label: STATION.water,
      priority: 3,
      onTap: () => void water(),
      onUse: () => void water(),
    },
    {
      id: 'front:book',
      at: () => W([18.95, 16.75], 1.1),
      radius: 1.5,
      label: STATION.book,
      priority: 3,
      onTap: () => void book(),
      onUse: () => void book(),
    },
    {
      id: 'front:lost',
      at: () => W([20.4, 16.35], 0.6),
      radius: 1.4,
      label: STATION.lost,
      priority: 3,
      onTap: () => void lost(),
      onUse: () => void lost(),
    },
    {
      id: 'front:rack',
      at: () => W([17.45, 16.75], 0.9),
      radius: 1.6,
      label: STATION.rack,
      priority: 3,
      onTap: () => void rack(),
      onUse: () => void rack(),
    },
  ];
  // 站只在这一波人在的时候能用（柜台边还有箱子的话寄存架也能用）：平时点到它们 = 点地面走路，不抢 main 的换水、路过的人。
  // 点只认点在它本身上（屏幕上那件东西的框里）：引擎默认"离互动点 40 像素"，柜台一带人和站挨得近，点人、点地面走路常被站抢走
  const ASSET_OF: Record<string, string> = {
    'front:towels': 'towel-cart',
    'front:water': 'water-station',
    'front:book': 'desk-pegboard',
    'front:lost': 'desk-lostbox',
    'front:rack': 'desk-luggage-rack',
  };
  const usable = (id: string) =>
    id === 'front:rack' ? waveOn() || g.st<F.FrontState>('front').loose.length > 0 : waveOn();
  for (const t of things) {
    t.noMark = true;
    t.tapToUse = false;
    t.canUse = () => usable(t.id);
  }
  const box3 = new THREE.Box3();
  const corner = new THREE.Vector3();
  host.tap.register({
    id: 'front:station',
    priority: 30,
    hit(x, y, w, h) {
      if (!here() || host.staged()) return null;
      for (const t of things) {
        if (!usable(t.id)) continue;
        const pr = arr.placed.find((q) => q.prop.a === ASSET_OF[t.id]);
        if (!pr) continue;
        box3.setFromObject(pr.obj);
        let x0 = Infinity;
        let x1 = -Infinity;
        let y0 = Infinity;
        let y1 = -Infinity;
        for (let i = 0; i < 8; i++) {
          corner.set(i & 1 ? box3.max.x : box3.min.x, i & 2 ? box3.max.y : box3.min.y, i & 4 ? box3.max.z : box3.min.z);
          const p = play.project(corner, w, h);
          x0 = Math.min(x0, p.x);
          x1 = Math.max(x1, p.x);
          y0 = Math.min(y0, p.y);
          y1 = Math.max(y1, p.y);
        }
        if (x >= x0 - 6 && x <= x1 + 6 && y >= y0 - 6 && y <= y1 + 6) {
          const open = t.onUse as () => void;
          return () => {
            if (!play.approach({ at: t.at, radius: t.radius * 0.9 }, open)) open();
          };
        }
      }
      return null;
    },
  });
  let added: (() => void)[] = [];
  function onMap(id: string) {
    for (const off of added) off();
    added = [];
    if (id !== 'arrive') return;
    added = things.map((t) => play.add(t));
    for (const k of [...pts.keys()]) if (k.startsWith('out:')) drop(k);
    for (const p of pts.values()) {
      p.slot = -1;
      if (p.mode === 'walk' && p.path.length) place(p, p.path[p.path.length - 1], p.yaw);
    }
    sync();
    pushDue();
  }
  host.onMap(onMap);
  if (here()) onMap('arrive');

  // life 让开：一波人在的时候柜台前的队、拎行李归这一班
  gate({
    closed: (m, kind) => m === 'arrive' && waveOn() && (kind === 'desk' || kind === 'queue'),
    luggage: (m) => !(m === 'arrive' && waveOn()),
  });

  // ── 第二天来说话的人（走来访队列）──
  const visitors = new Map<string, { who: string; what: string }>();
  function pushDue() {
    if (!here()) return;
    const st = g.st<F.FrontState>('front');
    for (const v of st.due) {
      const key = `vis:${v.who}`;
      if (visitors.has(key)) continue;
      visitors.set(key, { who: v.who, what: v.what });
      const obj = make(v.who);
      obj.name = `front:${key}`;
      arr.root.add(obj);
      const p: Pt = {
        key,
        n: -1,
        obj,
        pal: null,
        bag: null,
        path: [],
        speed: 1.8,
        mode: 'stand',
        yaw: -0.6,
        ph: 0,
        slot: -1,
      };
      pts.set(key, p);
      place(p, P.visitor, -0.6);
      p.block = play.blockPerson(obj, 0.3);
      host.visits.push({
        id: `front:${key}`,
        who: obj,
        f: 'front',
        icon: '!',
        expires: 240,
        open: () => visitOpen(key),
      });
    }
  }
  function visitOpen(key: string) {
    const v = visitors.get(key);
    const p = pts.get(key);
    if (!v || !p) return;
    visitors.delete(key);
    host.visits.cancel(`front:${key}`);
    F.seenVisit(g, v.who);
    const line = NEXT_SAY[v.what] ?? NEXT_SAY.sign;
    const good = v.what === 'good';
    const cast = host.cast;
    if (cast) {
      cast.nudge(v.who, good ? F.FAVOR.good : -0.4, line.replaceAll('*', ''));
      cast.learn(v.who, 'sign', good ? '记得你前台办得好' : `在意前台：${line.replaceAll('*', '')}`);
    }
    sayLong(p.obj, line, good ? 'happy' : 'sad');
    later(() => leave(key), 3200);
  }

  // ── 老员工（前台的老手，演出自己的人）：熟了当面送东西、能教人了来问。来的时候从凉棚后面走到柜台南边站着，说完回去 ──
  let old: THREE.Object3D | null = null;
  let oldBlock: (() => void) | null = null;
  const OLD_AT: V2 = [19.9, 15.0];
  function oldHand(): THREE.Object3D {
    if (old) return old;
    old = make('desk-clerk');
    old.name = 'front:old';
    old.position.set(OLD_AT[0], arr.groundAt(OLD_AT[0], OLD_AT[1]), OLD_AT[1]);
    old.rotation.y = Math.PI - 0.35;
    arr.root.add(old);
    oldBlock = play.blockPerson(old, 0.3);
    return old;
  }
  function oldAway(ms = 2600) {
    later(() => {
      const q = host.visits.queued();
      if (q.some((id) => id.startsWith('front:gift') || id.startsWith('front:mentor'))) return;
      oldBlock?.();
      oldBlock = null;
      old?.removeFromParent();
      old = null;
    }, ms);
  }
  /** 老员工的来访：点他本人（不只是头顶的 "!"）也开——id → 开的那一下 */
  const oldOpens = new Map<string, () => void>();
  function pushOld(id: string, expires: number, open: () => void) {
    oldOpens.set(id, open);
    host.visits.push({
      id,
      who: oldHand(),
      f: 'front',
      icon: '!',
      expires,
      open: () => {
        oldOpens.delete(id);
        open();
      },
    });
  }
  /** 一起到档的几样（调试一下子补了很多活）并成一次：老员工来一趟，一样样说 */
  let giftsDue: string[] = [];
  function giftVisit(id: string) {
    if (!GIFT[id] || giftsDue.includes(id)) return;
    giftsDue.push(id);
    if (giftsDue.length > 1) return;
    pushOld('front:gift', 600, () => {
      const ids = giftsDue;
      giftsDue = [];
      for (const [i, gid] of ids.entries())
        later(() => {
          sayLong(oldHand(), GIFT[gid], 'happy');
          host.done(GIFT[gid].replaceAll('*', ''), 0, { icon: gid.includes('towel') ? 'towel' : 'sign' });
        }, i * 1900);
      oldAway(ids.length * 1900 + 1500);
    });
  }
  const mentorOffered = new Set<number>();
  function offerMentor() {
    const day = g.s.clock.day;
    if (mentorOffered.has(day) || !canTrain(g, 'desk')) return;
    mentorOffered.add(day);
    const who = oldHand();
    pushOld(`front:mentor:${day}`, 240, () => {
      sayLong(who, TXT.mentorAsk, '?');
      void host.kit
        .card({
          icon: 'roster',
          who,
          buttons: [
            { id: 'train', label: '', icon: 'roster', gives: [{ icon: 'coin', value: -TRAIN_FEE }] },
            { id: 'no', label: '', icon: 'cross' },
          ],
        })
        .then((pick) => {
          const ok = pick === 'train' && train(g, 'desk');
          sayLong(who, ok ? TXT.mentorYes : TXT.mentorNo, ok ? 'happy' : undefined);
          oldAway();
        });
    });
  }

  // ── 员工（教出来的新人）：高峰里站在接待位上，总监走进柜台他就让开 ──
  let staffObj: THREE.Object3D | null = null;
  function staffSync() {
    const on =
      here() && waveOn() && !F.wave(g)?.shift && g.query<(p: string) => boolean>('s2.staffed', () => false)('desk');
    if (on && !staffObj) {
      staffObj = make(null);
      staffObj.name = 'front:staff';
      staffObj.position.copy(W(P.staff));
      staffObj.position.x -= ox;
      staffObj.rotation.y = Math.PI / 2;
      arr.root.add(staffObj);
    } else if (!on && staffObj) {
      staffObj.removeFromParent();
      staffObj = null;
    }
  }

  // ── 事件 ──
  let lastOut: number | null = null;
  g.on('*', (e) => {
    if (e.f === 'front') {
      const d = e.data ?? {};
      if (typeof d.who === 'string' && typeof d.favor === 'number' && d.favor) host.cast?.nudge(d.who, d.favor, e.type);
      switch (e.type) {
        case 'wave':
          sheet = { wave: -1, rows: [] };
          later(sync, 0);
          break;
        case 'wrong': {
          const p = ptOf(d.n as number);
          if (p && !host.staged()) sayLong(p.obj, TXT.wrong, '?');
          break;
        }
        case 'left': {
          lastOut = d.n as number;
          const p = ptOf(d.n as number);
          if (p && d.how === 'self') sayLong(p.obj, TXT.selfSign, 'sad');
          later(sync, 0);
          break;
        }
        case 'served':
          lastOut = d.n as number;
          later(sync, 0);
          break;
        case 'stock':
        case 'stored':
          later(sync, 0);
          break;
        case 'visit':
          later(pushDue, 0);
          break;
        case 'wave-end':
          later(sync, 0);
          break;
      }
    }
    if (e.f === 's1' && e.type === 'shift-end' && e.data?.post === 'desk') {
      const res = e.data as unknown as ShiftResult;
      host.done('前台', res.coins, { stars: res.stars, icon: 'sign' });
      // 这一波里一位当场说一句：说的是最差的那一项（要的没拿到 / 自己签的），就让吃了亏、还没走远的那位说；不然最后走的那位
      const line = guestLine('desk', res.stars, res.dims);
      const worst = Object.entries(res.dims).sort((a, b) => a[1] - b[1])[0]?.[0];
      const wronged = (F.wave(g)?.guests ?? [])
        .filter((x) => (worst === 'needs' ? x.need !== 'sign' && !x.met : !x.signed))
        .map((x) => [...pts.values()].find((q) => q.n === x.n))
        .find((q) => !!q);
      const speaker = res.stars < 3 && wronged ? wronged : null;
      const p = speaker ?? (lastOut != null ? [...pts.values()].find((q) => q.n === lastOut) : null);
      if (p) sayLong(p.obj, line, res.stars >= 3 ? 'happy' : res.stars <= 1 ? 'sad' : undefined);
      later(offerMentor, 2500);
    }
    if (e.f === 's2' && e.type === 'unlock') {
      const rw = e.data?.reward as { id: string } | null;
      if (rw && GIFT[rw.id]) giftVisit(rw.id);
    }
  });

  // ── 每个模拟步：走路、开班、规则一次；每帧：姿势、标记 ──
  let t0 = 0;
  let tick = 0;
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
          o.y = arr.groundAt(tx, tz);
          settle(p);
          p.obj.rotation.y = p.yaw;
          follow(p);
          const fn = p.after;
          p.after = undefined;
          if (p.slot === -2) p.slot = -1;
          fn?.();
        }
        continue;
      }
      o.x += (dx / dd) * step;
      o.z += (dz / dd) * step;
      o.y = arr.groundAt(o.x, o.z);
      p.obj.rotation.y = Math.atan2(dx, dz);
      follow(p);
    }
    tick -= dt;
    if (tick <= 0) {
      tick = 0.25;
      if (waveOn() || pts.size) sync();
      staffSync();
      if (here()) {
        const s = play.state();
        const x = s.x - ox;
        const z = s.z;
        // 总监走进柜台：高峰里这一波在 = 开一班（员工让开）；规则只说一次：第一次站进柜台，老员工当面一句
        if (inDesk(x, z) && waveOn()) {
          if (!F.wave(g)?.shift && F.startShift(g)) staffSync();
          if (F.tell(g)) clerkSay(TXT.rule, 'sign');
        }
      }
      // 一班里镜头拉远一点（8.5 米：柜台、几个站和整条队都在一屏里），收班撤掉
      const w = F.wave(g);
      host.camera(here() && w && !w.over && w.shift ? CAM_SHIFT : null, 'front');
    }
  });
  host.onFrame((dt) => {
    t0 += dt;
    for (const p of pts.values()) {
      if (p.mode === 'walk' && p.path.length) {
        p.obj.userData.pose?.('walk', p.ph);
        p.pal?.userData.pose?.('walk', p.ph);
      } else {
        p.obj.userData.update?.(dt, t0);
        p.pal?.userData.update?.(dt, t0);
      }
    }
    staffObj?.userData.update?.(dt, t0);
    old?.userData.update?.(dt, t0);
    marks();
  });

  // 调试钩子（脚本用）
  const scr = (v: THREE.Vector3) => play.project(v, innerWidth, innerHeight);
  const objOf = (name: string): THREE.Object3D | null => {
    if (name === 'head') {
      const h = F.front(g);
      return h ? (ptOf(h.n)?.obj ?? null) : null;
    }
    if (name === 'stand') return null;
    if (name === 'old') return old;
    if (name === 'clerk') {
      const c = clerk();
      return c instanceof THREE.Object3D ? c : null;
    }
    return pts.get(name)?.obj ?? null;
  };
  (window as unknown as Record<string, unknown>).__front = {
    s: () => g.st<F.FrontState>('front'),
    wave: () => F.wave(g),
    head: () => F.front(g),
    queue: () => F.queue(g).map((x) => ({ n: x.n, who: x.who, need: x.need })),
    spawn: (needs?: F.Need[], who?: string[], offs?: number[]) => F.spawnWave(g, { needs, who, offs }),
    held: () => play.held()?.id ?? null,
    where(name: string) {
      if (name === 'stand') return scr(W(P.stand, 1));
      const o = objOf(name);
      if (o) {
        const q = o.getWorldPosition(new THREE.Vector3());
        return {
          ...scr(q.clone().setY(q.y + 1.0)),
          walking: [...pts.values()].find((p) => p.obj === o)?.mode === 'walk',
        };
      }
      const t = things.find((x) => x.id === name);
      return t ? scr(t.at()) : null;
    },
    target(name: string): V2 | null {
      if (name === 'stand') return [P.stand[0] + ox, P.stand[1]];
      const o = objOf(name);
      if (o) {
        const q = o.getWorldPosition(new THREE.Vector3());
        return [q.x, q.z];
      }
      const t = things.find((x) => x.id === name);
      if (!t) return null;
      const q = t.at();
      return [q.x, q.z];
    },
    pts: () =>
      [...pts.values()].map((p) => ({
        key: p.key,
        n: p.n,
        mode: p.mode,
        slot: p.slot,
        x: +p.obj.position.x.toFixed(1),
        z: +p.obj.position.z.toFixed(1),
      })),
    visitors: () => [...visitors.keys()],
    /** 调试：直接开某一幕（截图、调构图用）；guest 不给 = 柜台前那位 / 一位假的 */
    preview(kind: string, need: F.Need = 'towel') {
      const x: F.Guest = F.front(g) ?? {
        n: 99,
        who: F.guestPool()[0] ?? 'harold',
        need,
        kid: true,
        big: true,
        gag: 1,
        at: 0,
        until: 0,
        state: 'queue',
        signed: false,
        met: false,
        wrong: 0,
        seen: [],
      };
      if (kind === 'look') void host.stage(portraitStage(deps, { guest: x, name: nameZh(x.who), line: lineOf(x) }));
      else if (kind === 'counter')
        void host.stage(
          counterStage(deps, {
            guest: x,
            name: nameZh(x.who),
            towels: 3,
            cups: 3,
            hand: { item: 'court', arg: '3' },
            give: () => ({ r: 'wrong', line: TXT.wrong }),
          }),
        );
      else if (kind === 'water') void water();
      else if (kind === 'towels') void towels();
      else if (kind === 'book') void book();
      else if (kind === 'lost') void lost();
      else if (kind === 'rack') void rack();
    },
    /** 脚本：老员工现在就来问带不带徒弟（能教人了的话） */
    mentor: () => {
      mentorOffered.delete(g.s.clock.day);
      offerMentor();
    },
    /** 脚本：不要自己来的那一波（挑好人、一位位地来） */
    calm: () => {
      const st = g.st<F.FrontState>('front');
      const id = g.s.clock.day * 10 + (g.s.clock.minute < 12 * 60 ? 0 : 1);
      if (!st.done.includes(id)) st.done.push(id);
    },
    world: (x: number, z: number) => [x + ox, z],
    inDesk: () => {
      const s = play.state();
      return inDesk(s.x - ox, s.z);
    },
  };
}
