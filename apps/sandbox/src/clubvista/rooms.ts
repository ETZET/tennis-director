// 门诊楼的房间切换（MAP，2026-12-01；接口是 docs/lab/2026-12-01-clinic-demo/README.md 定的契约）：
//   setRoom(map, slot, kind)：运行时换掉那间空房间的摆件（empty = 空屋 + 待建牌；building = 脚手架、路障；xray = 影像室；surgery = 手术室；
//     kitchen = 小厨房；quiet = 安静室；1F 两间三选二：xray / kitchen / quiet），建成的房多一个锚点 slot-<槽>-use（病人站 / 坐的地方），
//     门牌跟着换；建了影像室，锚点 xray-machine / xray-bed / xray-panel 挪到那间屋（host.anchor 每次现查 MapDef.spots）。
//   setFloor2(open)：开关 1F 的楼梯口（关 = 楼梯脚下一道路障、没有上楼的出口；开 = 撤掉路障、挂上出口）。
//   attachRooms(vista)：INTEG 在 mountVista 以后调一次（把建好的图、资产工具、导航交给这里）。之前调的 setRoom / setFloor2 先记着，接上时一起摆。
//
// 怎么换（不改 build.ts）：每间槽的摆件在 map-clinic-rooms.ts 的 ROOM_OF 里登记过（摆件对象 → 槽），换的时候
//   1. 从图的根节点摘掉那些摆件，从 placed / def.props / updaters 里拿掉；
//   2. 挡路形状（build.ts 不记哪个形状属于哪件摆件）按房间的矩形清：中心落在房间里的都拿掉（房间里只有槽的摆件，没摆人）；
//   3. 照 build.ts 摆件循环的做法建新摆件（位置、朝向、缩放、updaters、挡路：block 数字 = 圆，其余 = 包围盒）；
//   4. 这张图正在台上就 play.nav.setBlocked 重建房间附近的导航（不在台上的，换图时 world.ts 自己 setBlocked）。
// 开局的样子（两间空屋 + 待建牌、楼梯口封着）在图的数据里就有：没接上（attachRooms 没调）也是对的。
import * as THREE from 'three';
import { footprint, type Shape } from '../clubsite/play';
import type { BuiltMap, Kit } from './build';
import { CLINIC_SLOTS, STAIR_BARRIER_AT, STAIRS_EXIT } from './map-clinic';
import {
  ROOM_OF,
  type RoomKind,
  type RoomSlot,
  roomProps,
  type SlotKey,
  stairBarrier,
  useSpot,
  xraySpots,
} from './map-clinic-rooms';
import { CLINIC2F_SLOT } from './map-clinic2f';
import type { Prop } from './mapdef';

export type { RoomKind, SlotKey };

/** attachRooms 要的（mountVista 的返回值就有这些） */
export interface RoomsHost {
  built: BuiltMap[];
  kit: Kit;
  play: {
    nav: { setBlocked(shapes: Shape[], rect?: { x0: number; x1: number; z0: number; z1: number }): void };
  } | null;
  curMap(): BuiltMap;
}

const SLOTS: Record<SlotKey, RoomSlot> = { a: CLINIC_SLOTS.a, b: CLINIC_SLOTS.b, c: CLINIC2F_SLOT };
/** 楼梯口路障清挡路的矩形 */
const STAIR_RECT = {
  x0: STAIR_BARRIER_AT[0] - 1.4,
  x1: STAIR_BARRIER_AT[0] + 1.4,
  z0: STAIR_BARRIER_AT[1] - 0.6,
  z1: STAIR_BARRIER_AT[1] + 0.6,
};

/** 现在的状态（开局：三间都空着、楼梯口封着） */
const state = {
  rooms: { a: 'empty', b: 'empty', c: 'empty' } as Record<SlotKey, RoomKind>,
  floor2: false,
};
/** 摆着的（真的建在画面里的）状态：和 state 不一样的就要换 */
const shown = {
  rooms: { a: 'empty', b: 'empty', c: 'empty' } as Record<SlotKey, RoomKind>,
  floor2: false,
};
let host: RoomsHost | null = null;

/** 现在每间槽是什么、二楼开没开（INTEG / 测试看） */
export function roomState(): { rooms: Record<SlotKey, RoomKind>; floor2: boolean } {
  return { rooms: { ...state.rooms }, floor2: state.floor2 };
}

/** 换那间房（map 要和槽对得上：a、b 在 clinic，c 在 clinic2f；对不上 = 警告一句、不动） */
export function setRoom(map: string, slot: SlotKey, kind: RoomKind): void {
  const s = SLOTS[slot];
  if (!s || s.map !== map) {
    console.warn(`[rooms] 槽 ${slot} 不在图 ${map} 上（a、b 在 clinic，c 在 clinic2f）`);
    return;
  }
  state.rooms[slot] = kind;
  sync();
}

/** 开关楼梯口（二楼盖没盖） */
export function setFloor2(open: boolean): void {
  state.floor2 = open;
  sync();
}

/** 接上建好的分图（mountVista 的返回值）；之前记下的状态一起摆上 */
export function attachRooms(v: RoomsHost): void {
  host = v;
  sync();
}

function sync() {
  if (!host) return;
  for (const k of ['a', 'b', 'c'] as const)
    if (shown.rooms[k] !== state.rooms[k]) {
      applyRoom(host, k, state.rooms[k]);
      shown.rooms[k] = state.rooms[k];
    }
  if (shown.floor2 !== state.floor2) {
    applyFloor2(host, state.floor2);
    shown.floor2 = state.floor2;
  }
}

function applyRoom(h: RoomsHost, key: SlotKey, kind: RoomKind) {
  const s = SLOTS[key];
  const b = h.built.find((m) => m.def.id === s.map);
  if (!b) return;
  // 门牌立在南墙墙头（房间矩形外 0.15 米），挡路按房间矩形清
  const rect = { x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1 };
  swap(h, b, key, roomProps(key, s, kind), rect);
  // 影像室的锚点挪到这间屋（建成别的、原来这间是影像室：锚点留着不动，INTEG 按 roomState 判断开没开）
  if (kind === 'xray' && b.def.spots) {
    for (const sp of xraySpots(s)) {
      const i = b.def.spots.findIndex((q) => q.id === sp.id);
      if (i >= 0) b.def.spots[i] = sp;
      else b.def.spots.push(sp);
    }
  }
  // 病人站 / 坐的位置（slot-<槽>-use）：建成了就有，空屋 / 施工中拿掉
  if (b.def.spots) {
    const id = `slot-${key}-use`;
    const i = b.def.spots.findIndex((q) => q.id === id);
    if (i >= 0) b.def.spots.splice(i, 1);
    const sp = useSpot(key, s, kind);
    if (sp) b.def.spots.push(sp);
  }
}

function applyFloor2(h: RoomsHost, open: boolean) {
  const b = h.built.find((m) => m.def.id === 'clinic');
  if (!b) return;
  swap(h, b, 'stairs', open ? [] : stairBarrier(STAIR_BARRIER_AT), STAIR_RECT);
  const i = b.def.exits.indexOf(STAIRS_EXIT);
  if (open && i < 0) b.def.exits.push(STAIRS_EXIT);
  if (!open && i >= 0) b.def.exits.splice(i, 1);
}

/** 摘掉 key 的旧摆件、清 rect 里的挡路，摆上新的 */
function swap(
  h: RoomsHost,
  b: BuiltMap,
  key: string,
  next: Prop[],
  rect: { x0: number; x1: number; z0: number; z1: number },
) {
  // 1. 旧的摆件
  for (let i = b.placed.length - 1; i >= 0; i--) {
    const pl = b.placed[i];
    if (ROOM_OF.get(pl.prop) !== key) continue;
    pl.obj.removeFromParent();
    pl.obj.traverse((c) => {
      const u = c.userData.update;
      const j = u ? b.updaters.indexOf(u) : -1;
      if (j >= 0) b.updaters.splice(j, 1);
    });
    b.placed.splice(i, 1);
  }
  for (let i = b.def.props.length - 1; i >= 0; i--) if (ROOM_OF.get(b.def.props[i]) === key) b.def.props.splice(i, 1);
  // 2. 房间里的挡路
  for (let i = b.blocked.length - 1; i >= 0; i--) {
    const c = centerOf(b.blocked[i]);
    if (c && c[0] > rect.x0 && c[0] < rect.x1 && c[1] > rect.z0 && c[1] < rect.z1) b.blocked.splice(i, 1);
  }
  // 3. 新的摆件（同 build.ts 的摆件循环：位置贴地、朝向、缩放、updaters、挡路）
  b.root.updateMatrixWorld(true);
  // 门诊楼的摆件跟着楼里的配色方案（build.ts 的 useFor）；建完换回默认
  h.kit.useFor(b.def.id);
  for (const pr of next) {
    const { obj, kind } = h.kit.makeAsset(pr.a, pr.v ?? 0);
    obj.position.set(pr.x, pr.y ?? b.groundAt(pr.x, pr.z), pr.z);
    obj.rotation.y = pr.r ?? 0;
    obj.scale.setScalar(pr.s ?? 1);
    obj.name = `prop:${pr.a}`;
    b.root.add(obj);
    obj.updateMatrixWorld(true);
    obj.traverse((c) => {
      const u = c.userData.update as ((dt: number, t: number) => void) | undefined;
      if (u) b.updaters.push(u);
    });
    b.placed.push({ prop: pr, obj, kind });
    b.def.props.push(pr);
    if (pr.block !== false) {
      const w = obj.getWorldPosition(new THREE.Vector3());
      const sh: Shape | null = typeof pr.block === 'number' ? { x: w.x, z: w.z, r: pr.block } : footprint(obj, 0.12);
      if (sh) b.blocked.push(sh);
    }
  }
  h.kit.useFor('');
  // 4. 正在台上的图：重建房间附近的导航
  if (h.play && h.curMap() === b)
    h.play.nav.setBlocked(b.blocked, {
      x0: rect.x0 + b.ox - 1,
      x1: rect.x1 + b.ox + 1,
      z0: rect.z0 - 1,
      z1: rect.z1 + 1,
    });
}

/** 挡路形状的中心（本图坐标；MAP_GAP = 0，世界 = 本图） */
function centerOf(s: Shape): [number, number] | null {
  if ('r' in s && 'x' in s) return [s.x, s.z];
  if ('x0' in s) return [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2];
  if ('a' in s) return [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
  if ('poly' in s && s.poly.length) {
    let x = 0;
    let z = 0;
    for (const p of s.poly) {
      x += p[0];
      z += p[1];
    }
    return [x / s.poly.length, z / s.poly.length];
  }
  return null;
}
