// 来访队列 + 今天的传闻（INTEG）。
// 来访："有人来找你"一次只放行一个：他头上一个标记（走注意力预算，人在画面外就是边缘指针），点他 / 走到他跟前按动作键 = open()。
//   他原地等（不自己造寻路：要他走过来的玩法自己让他走，比如 S7 的 follow）。两个来访之间至少隔 20 游戏分钟；S1 一班进行中不放行。
// 传闻：天亮时各玩法 offer 一条，总监第一次走近任何一个员工时挑 1–3 条，那个员工头上冒泡（作为一次来访），点了他就一句句说出来。
//   不做清单、不指路、不进日志。纯逻辑在 integ-logic.ts。
// INTEG-2（新界面，?gamehud=old 时照旧）：来访的人头上一律是 "!"，传闻是员工头上的 "?"；传闻一句句从他头上的白气泡说出来（host.say），
//   不再写到画面上方那行字。
import * as THREE from 'three';
import type { CastMount } from '../../clubsite/castui';
import type { Game } from '../../clubsite/game';
import { active as activeShift } from '../../clubsite/game/s1-shift';
import { type PixelHud, registerActionIcon } from '../../clubsite/hud';
import type { Kit2 } from '../../clubsite/hud/kit2';
import type { Play } from '../../clubsite/play';
import type { Attention, RumorOffer, Rumors, TapRouter, VisitSpec, Visits } from './host';
import { absMin, endVisit, isSign, pickRumors, SIGNS, stepVisits, type VisitGate, type VisitSlot } from './integ-logic';

const TXT = {
  /** 传闻那次来访：动作键上的字 */
  listen: '听听',
};

/** 点他：头顶 36 像素以内 */
const HIT_PX = 36;
/** 放行的人找不到多久（游戏分钟）就放回队尾 */
const LOST_MIN = 10;
/** 员工离总监多近算"走近"（米） */
const RUMOR_R = 8;

export interface VisitsMount extends Visits {
  step(dt: number): void;
  /** 正在放行的那个人（演员表 id；不是演员表的人 / 没有 = null） */
  activeWho(): string | null;
  /** 开正在放行的那个（圆环里的 "!"） */
  openActive(): void;
  debug(): { active: string | null; who: string | null; queued: string[]; lastEnd: number };
}

export function createVisits(o: {
  game: Game;
  play: Play;
  cast: CastMount | null;
  attention: Attention;
  tap: TapRouter;
  /** 新界面：头顶一律世界符号（来访 "!"；传闻自己给 "?"） */
  signs?: boolean;
  /** 来访不占动作键（只点他本人 / 他的圆环开）。INTEG-2 起默认 true */
  noActionKey?: boolean;
  /** 这一个现在不放行（静场时别的玩法的来访） */
  held?: (v: VisitSpec) => boolean;
}): VisitsMount {
  const { game: g, play, cast, attention } = o;
  const specs = new Map<string, VisitSpec>();
  let slots: VisitSlot[] = [];
  let gate: VisitGate = { active: null, lastEnd: Number.NEGATIVE_INFINITY };
  let removeAct: (() => void) | null = null;
  /** 正在放行的那个人从哪一刻起找不到了（绝对游戏分钟） */
  let lostAt: number | null = null;
  const now = () => absMin(g.s.clock.day, g.s.clock.minute);
  const tv = new THREE.Vector3();

  const objOf = (v: VisitSpec): THREE.Object3D | null => {
    if (typeof v.who === 'string') return cast?.objOf(v.who) ?? null;
    return v.who.parent ? v.who : null;
  };
  const headOf = (obj: THREE.Object3D) => {
    obj.getWorldPosition(tv);
    tv.y += 2.1;
    return tv;
  };

  function hide(id: string) {
    attention.mark(`visit:${id}`, null);
    if (gate.active === id || !gate.active) {
      removeAct?.();
      removeAct = null;
    }
  }
  function drop(id: string) {
    specs.delete(id);
    slots = slots.filter((s) => s.id !== id);
    hide(id);
  }
  function openActive() {
    const id = gate.active;
    const v = id ? specs.get(id) : undefined;
    if (!id || !v) return;
    gate = endVisit(gate, id, now());
    drop(id);
    // 转过来看着总监
    const obj = objOf(v);
    if (obj) {
      const d = play.director.position;
      obj.userData.lookAt?.(new THREE.Vector3(d.x, d.y + 1.5, d.z));
      setTimeout(() => obj.userData.lookAt?.(null), 4000);
    }
    try {
      v.open();
    } catch (e) {
      console.error(`[game] visit ${id} open failed`, e);
    }
  }
  function show(id: string) {
    const v = specs.get(id);
    if (!v) return;
    removeAct?.();
    removeAct = null;
    // 规矩（INTEG-2）：来访不占动作键——只在点他本人（头顶）或他的圆环里那一格 "!" 时开；动作键留给附近手头的活
    if (o.noActionKey) return;
    const label = typeof v.who === 'string' && cast ? cast.nameOf(v.who) : TXT.listen;
    registerActionIcon(label, v.icon);
    const at = new THREE.Vector3();
    removeAct = play.add({
      id: `visit:${id}`,
      at: () => {
        const obj = objOf(v);
        if (!obj) return at.set(0, -999, 0);
        obj.getWorldPosition(at);
        at.y += 1;
        return at;
      },
      radius: 2.6,
      priority: 3,
      label,
      onUse: () => openActive(),
    });
  }

  o.tap.register({
    id: 'visit',
    priority: 100,
    hit(x, y, w, h) {
      const id = gate.active;
      const v = id ? specs.get(id) : undefined;
      const obj = v ? objOf(v) : null;
      if (!obj || !v || play.isBusy() || o.held?.(v)) return null;
      const s = play.project(headOf(obj), w, h);
      return Math.hypot(s.x - x, s.y - (y + 0)) <= HIT_PX ? () => openActive() : null;
    },
  });

  const api: VisitsMount = {
    push(v) {
      const t = now();
      if (specs.has(v.id)) slots = slots.filter((s) => s.id !== v.id);
      specs.set(v.id, v);
      slots.push({ id: v.id, at: t, until: v.expires != null ? t + v.expires : null });
    },
    cancel(id) {
      if (gate.active === id) gate = endVisit(gate, id, now());
      drop(id);
    },
    active: () => gate.active,
    activeWho: () => {
      const v = gate.active ? specs.get(gate.active) : undefined;
      return v && typeof v.who === 'string' ? v.who : null;
    },
    openActive: () => openActive(),
    queued: () => slots.map((s) => s.id),
    step() {
      const r = stepVisits(slots, gate, now(), {
        inShift: !!activeShift(g),
        ready: (id) => {
          const v = specs.get(id);
          return !!v && !!objOf(v) && !o.held?.(v);
        },
      });
      gate = r.gate;
      for (const id of r.expired) drop(id);
      if (r.start) show(r.start);
      const id = gate.active;
      const v = id ? specs.get(id) : undefined;
      if (id && v) {
        const obj = objOf(v);
        const icon = o.signs ? (isSign(v.icon) ? v.icon : SIGNS.CALL) : v.icon;
        attention.mark(`visit:${id}`, obj, icon, { priority: 50, tone: 'plain' });
        // 他走出了演员表的范围（开车走了、进了没建的区域）：等 LOST_MIN 游戏分钟还不回来，放回队尾，让后面的人先来（不算一次结束）
        if (obj) lostAt = null;
        else if (lostAt == null) lostAt = now();
        else if (now() - lostAt >= LOST_MIN) {
          lostAt = null;
          hide(id);
          gate = { active: null, lastEnd: gate.lastEnd };
          const s = slots.find((x) => x.id === id);
          if (s) slots = [...slots.filter((x) => x !== s), s];
        }
      }
    },
    debug: () => {
      const v = gate.active ? specs.get(gate.active) : undefined;
      return {
        active: gate.active,
        who: v ? (typeof v.who === 'string' ? v.who : 'obj') : null,
        queued: slots.map((s) => s.id),
        lastEnd: gate.lastEnd,
      };
    },
  };
  return api;
}

export interface RumorsMount extends Rumors {
  step(dt: number): void;
}

export function createRumors(o: {
  game: Game;
  cast: CastMount | null;
  hud: PixelHud;
  play: Play;
  visits: Visits;
  /** 新界面：员工头上冒 "?"，点他 = 一句句从他头上的白气泡说出来（不写画面上方那行字） */
  kit2?: Kit2 | null;
}): RumorsMount {
  const { game: g, cast, hud, play } = o;
  let day = g.s.clock.day;
  let offers: RumorOffer[] = [];
  let picked: RumorOffer[] | null = null;
  let acc = 0;
  const tv = new THREE.Vector3();

  let teller: string | null = null;
  let told = false;
  function nearStaff(): string | null {
    if (!cast) return null;
    const d = play.director.position;
    for (const b of cast.bound()) {
      if (cast.person(b.id)?.role !== 'staff') continue;
      b.obj.getWorldPosition(tv);
      if (Math.hypot(tv.x - d.x, tv.z - d.z) <= RUMOR_R) return b.id;
    }
    return null;
  }
  function push(who: string, lines: RumorOffer[]) {
    teller = who;
    o.visits.push({
      id: `rumor:${day}`,
      who,
      f: 'core',
      icon: o.kit2 ? SIGNS.TALK : 'talk',
      open: () => {
        told = true;
        tell(lines, who);
      },
      expires: 240,
    });
  }
  function tell(lines: RumorOffer[], who: string) {
    const obj = cast?.objOf(who) ?? null;
    const w = obj && cast ? cast.whoOf(obj) : null;
    lines.forEach((r, i) => {
      setTimeout(() => {
        if (o.kit2) {
          // 传闻可以比当场的一句长一点（≤ 16 字），一句 3 秒
          const at = cast?.objOf(who) ?? obj;
          if (at) o.kit2.say(at, r.line, undefined, { sec: 3, max: 16 });
          return;
        }
        hud.pop(r.line, null, 3, w);
        if (obj) play.say(obj, r.line, 3);
      }, i * 3200);
    });
  }

  return {
    offer(r) {
      if (g.s.clock.day !== day) {
        day = g.s.clock.day;
        offers = [];
        picked = null;
        teller = null;
        told = false;
      }
      if (picked) return;
      if (!offers.some((x) => x.f === r.f)) offers.push(r);
    },
    today: () => picked ?? [],
    step(dt) {
      if (g.s.clock.day !== day) {
        day = g.s.clock.day;
        offers = [];
        picked = null;
        teller = null;
        told = false;
      }
      acc += dt;
      if (acc < 0.5) return;
      acc = 0;
      if (!cast) return;
      const vid = `rumor:${day}`;
      // 已经挑好了：说的人走开了（还没轮到 / 被放回队尾），换一个走近的员工来说
      if (picked) {
        if (!told && o.visits.active() !== vid && o.visits.queued().includes(vid) && teller && !cast.objOf(teller)) {
          const b = nearStaff();
          if (b) push(b, picked);
        }
        return;
      }
      if (!offers.length) return;
      const b = nearStaff();
      if (!b) return;
      picked = pickRumors(offers, g.rng(`integ:rumor:${day}`));
      push(b, picked);
    },
  };
}
