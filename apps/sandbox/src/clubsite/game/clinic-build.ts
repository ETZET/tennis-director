// 门诊楼：空房间槽 → 建了什么、二楼盖没盖、施工、开张、价钱（docs/design/clinic.md 第 6.2 节、第 11 节第 3 条）。纯状态机，状态在门诊的状态里（ClinicState.build）。
//
// 槽：a、b 在 1F（两间空房间，门上挂"待建"牌：影像室 / 小厨房 / 安静室三选二），c 在 2F（加盖二楼以后才有：手术室）。
// buildRoom(g, slot, kind)：钱够就扣钱（进今天的账）、那间房变成"施工中"，**第二天早上开张**（天亮时发 built）；钱不够建不了（不破产、不倒扣，准则 5）。
// buildFloor2(g)：同上，第二天二楼开放（楼梯口打开）。
// available(g)：现在能用的查法 / 治法（X 光要影像室，手术要手术室；没建 = 圆环里不出那一格）。
//
// 演出层（INTEG）对着 clubvista/rooms.ts：rooms(g).slots[slot].show 喂给 setRoom(map, slot, show)；rooms(g).floor2 === 'open' 喂给 setFloor2。
// 事件（f 'clinic'）：build { slot, kind, price, opens }（下单那一刻，那间房换成施工摆件）· built { slot, kind }（开张；二楼 = { slot: 'floor2', kind: 'floor2' }）
import { CURES, type CureDef, ROOM_KINDS, type RoomKind } from './clinic-cases';
import { type Avail, availWith } from './clinic-rules';
import type { Game } from './core';

export type Slot = 'a' | 'b' | 'c';
export const SLOTS: readonly Slot[] = ['a', 'b', 'c'];
/** 槽在几楼 */
export const SLOT_FLOOR: Record<Slot, 1 | 2> = { a: 1, b: 1, c: 2 };

export interface RoomDef {
  kind: RoomKind;
  /** 门牌上的名字（日志用） */
  name: string;
  price: number;
  /** 能建在几楼（手术室只在二楼） */
  floors: readonly (1 | 2)[];
}
/**
 * 能建的房间和价钱。第 3 轮（judge-r1 修改单"钱放进同一个量级"）：一位病人 100–300（clinic-cases.ts 的诊费 + 东西），
 * 房间 800–1200、二楼 1500，正常玩（算上走路）一天挣 600 上下，**2–3 天能扩建一次**（打法对照见 sim.md"第 3 轮"）。
 * 1F 三选二就是在选门诊的路子（cases.md"病例和设施"第 3 条）：
 *   开刀断根 = 影像室 1200 + 二楼 1500 + 手术室 1200（3900，三次扩建；手术 220 + 诊费 80 一台、一天一台）；
 *   会养人 = 小厨房 800 + 安静室 1000（1800，两次扩建；保守治法管 4 天，但人还会回来）；或者混着来。
 */
export const ROOM_DEFS: Record<RoomKind, RoomDef> = {
  xray: { kind: 'xray', name: '影像室', price: 1200, floors: [1] },
  kitchen: { kind: 'kitchen', name: '小厨房', price: 800, floors: [1] },
  quiet: { kind: 'quiet', name: '安静室', price: 1000, floors: [1] },
  surgery: { kind: 'surgery', name: '手术室', price: 1200, floors: [2] },
};
/** 加盖二楼 */
export const FLOOR2_PRICE = 1500;
/**
 * 门诊开局的钱（新开一局时 CLINIC.init 把俱乐部的钱设成这个；core 的 5000 是九个旧玩法的）：
 * 一间房都建不起，第 1 天收盘存了支票才够建最便宜的一间（别一开局就把房建完）
 */
export const START_CASH = 300;

/** 一间房现在的样子（= clubvista/rooms.ts 的 setRoom 的 kind） */
export type RoomShow = 'empty' | 'building' | RoomKind;
export interface SlotState {
  show: RoomShow;
  /** 建的 / 在建的是什么 */
  kind?: RoomKind;
  /** 哪天早上开张（施工中才有） */
  opens?: number;
}
export type FloorState = 'none' | 'building' | 'open';
export interface BuildState {
  slots: Record<Slot, SlotState>;
  floor2: FloorState;
  /** 二楼哪天早上开放（施工中才有） */
  floor2Opens?: number;
}

export function initBuild(): BuildState {
  return { slots: { a: { show: 'empty' }, b: { show: 'empty' }, c: { show: 'empty' } }, floor2: 'none' };
}

const bs = (g: Game): BuildState => g.st<{ build: BuildState }>('clinic').build;

/** 楼现在的样子（演出层照着摆） */
export function rooms(g: Game): Readonly<BuildState> {
  return bs(g);
}

/** 开着的房间（施工中的不算） */
export function openRooms(g: Game): RoomKind[] {
  const b = bs(g);
  return ROOM_KINDS.filter((k) => SLOTS.some((s) => b.slots[s].show === k));
}

/** 现在能用的查法 / 治法（圆环里出哪几格） */
export function available(g: Game, cures: readonly CureDef[] = CURES): Avail {
  return availWith(openRooms(g), cures);
}

export type BuildResult =
  | { ok: true; price: number; opens: number }
  | { ok: false; why: 'cash' | 'taken' | 'floor' | 'kind' };

/** 能不能建（不改状态；"待建"牌那一幕用来把建不了的卡压暗） */
export function canBuild(g: Game, slot: Slot, kind: RoomKind): BuildResult {
  const b = bs(g);
  const def = ROOM_DEFS[kind];
  if (!def) return { ok: false, why: 'kind' };
  if (b.slots[slot].show !== 'empty') return { ok: false, why: 'taken' };
  const floor = SLOT_FLOOR[slot];
  if (floor === 2 && b.floor2 !== 'open') return { ok: false, why: 'floor' };
  if (!def.floors.includes(floor)) return { ok: false, why: 'kind' };
  if (g.s.cash < def.price) return { ok: false, why: 'cash' };
  return { ok: true, price: def.price, opens: g.s.clock.day + 1 };
}

/** 建一间房：扣钱，第二天早上开张（中间是施工中） */
export function buildRoom(g: Game, slot: Slot, kind: RoomKind): BuildResult {
  const r = canBuild(g, slot, kind);
  if (!r.ok) return r;
  const def = ROOM_DEFS[kind];
  bs(g).slots[slot] = { show: 'building', kind, opens: r.opens };
  g.earn('clinic', `build.${kind}`, `建${def.name}`, -r.price);
  g.log({ f: 'clinic', key: 'build', text: `${slot} 号空房间开工建${def.name}，明天开张`, cash: -r.price });
  g.emit({ f: 'clinic', type: 'build', data: { slot, kind, price: r.price, opens: r.opens } });
  return r;
}

/** 能不能加盖二楼 */
export function canBuildFloor2(g: Game): BuildResult {
  const b = bs(g);
  if (b.floor2 !== 'none') return { ok: false, why: 'taken' };
  if (g.s.cash < FLOOR2_PRICE) return { ok: false, why: 'cash' };
  return { ok: true, price: FLOOR2_PRICE, opens: g.s.clock.day + 1 };
}

/** 加盖二楼：扣钱，第二天早上楼梯口打开（二楼的空房间 c 能建手术室） */
export function buildFloor2(g: Game): BuildResult {
  const r = canBuildFloor2(g);
  if (!r.ok) return r;
  const b = bs(g);
  b.floor2 = 'building';
  b.floor2Opens = r.opens;
  g.earn('clinic', 'build.floor2', '加盖二楼', -r.price);
  g.log({ f: 'clinic', key: 'build', text: '门诊楼开工加盖二楼，明天开放', cash: -r.price });
  g.emit({ f: 'clinic', type: 'build', data: { slot: 'floor2', kind: 'floor2', price: r.price, opens: r.opens } });
  return r;
}

/** 天亮：到日子的开张（门诊的 dawn 调） */
export function openBuilt(g: Game): void {
  const b = bs(g);
  const day = g.s.clock.day;
  if (b.floor2 === 'building' && (b.floor2Opens ?? 0) <= day) {
    b.floor2 = 'open';
    b.floor2Opens = undefined;
    g.log({ f: 'clinic', key: 'built', text: '二楼盖好了，楼梯口打开' });
    g.emit({ f: 'clinic', type: 'built', data: { slot: 'floor2', kind: 'floor2' } });
  }
  for (const slot of SLOTS) {
    const s = b.slots[slot];
    if (s.show !== 'building' || !s.kind || (s.opens ?? 0) > day) continue;
    b.slots[slot] = { show: s.kind, kind: s.kind };
    g.log({ f: 'clinic', key: 'built', text: `${ROOM_DEFS[s.kind].name}开张了` });
    g.emit({ f: 'clinic', type: 'built', data: { slot, kind: s.kind } });
  }
}
