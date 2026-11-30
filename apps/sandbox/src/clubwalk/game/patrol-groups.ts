// S5 场地巡查：场景里哪几个人是"一组"（按场景演出的槽位名找：clubclay / clubcourts / clubpickle 的 life.ts），谁在排队等这片场。
// 只读场景：cast.bound() 里对上了的人，obj.name = 'slot:<槽位>'。
import type * as THREE from 'three';
import type { CastMount } from '../../clubsite/castui';
import { COURTS } from '../../clubsite/world';

export interface GroupSpec {
  /** clubsite/game/s5-patrol.ts 的 PATROL_GROUPS id */
  id: string;
  scene: string;
  /** 球场（world.ts 的 COURTS id）：人不在附近时标记挂在场地中间 */
  court: string;
  /** 场上的人（第一个 = 带头 / 订场的人） */
  slots: string[];
  /** 排队等这片场的人（看得见你放没放过；看球的、路过的不算） */
  queue: string[];
  /** 场边能站的一条线（打一分的时候在这儿等，不进场）：z 和 x 的范围 */
  edge: { z: number; x0: number; x1: number };
  /** 场地颜色（画面边上的指针角标） */
  color: string;
}

export const GROUP_SPECS: readonly GroupSpec[] = [
  {
    id: 'clay',
    scene: 'clubclay',
    court: 'outer_3',
    slots: ['server', 'net-e', 'net-w', 'returner'],
    queue: [],
    edge: { z: 35.6, x0: 3, x1: 31 },
    color: '#d8603a',
  },
  {
    id: 'member',
    scene: 'clubcourts',
    court: 'outer_1',
    slots: ['m-e1', 'm-e2', 'm-w1', 'm-w2'],
    queue: ['member-wait-1', 'member-wait-2', 'member-wait-3'],
    edge: { z: 18.6, x0: -31, x1: -3 },
    color: '#2e64b4',
  },
  {
    id: 'pickle',
    scene: 'clubpickle',
    court: 'pickle_2',
    slots: ['rally-w1', 'rally-w2', 'rally-e1', 'rally-e2'],
    queue: ['wait-1', 'r-v0', 'r-v1'],
    edge: { z: 6.0, x0: 38, x1: 50 },
    color: '#5aa04a',
  },
];

export interface GroupNow {
  spec: GroupSpec;
  /** 场上的人（按槽位顺序；没对上的不在） */
  members: { id: string; obj: THREE.Object3D }[];
  queue: { id: string; obj: THREE.Object3D }[];
}

const slotOf = (o: THREE.Object3D) => (o.name.startsWith('slot:') ? o.name.slice(5) : '');

/** 现在场景里每组的人（区域没建、人没对上 = 空） */
export function groupsNow(cast: CastMount): GroupNow[] {
  const bound = cast.bound();
  return GROUP_SPECS.map((spec) => {
    const pick = (slots: string[]) => {
      const out: { id: string; obj: THREE.Object3D }[] = [];
      for (const sl of slots) {
        const b = bound.find((x) => x.scene === spec.scene && slotOf(x.obj) === sl);
        if (b && !out.some((o) => o.id === b.id)) out.push({ id: b.id, obj: b.obj });
      }
      return out;
    };
    return { spec, members: pick(spec.slots), queue: pick(spec.queue) };
  });
}

export function courtCenter(spec: GroupSpec): [number, number] {
  const c = COURTS.find((k) => k.id === spec.court);
  return c ? [c.x, c.z] : [0, 0];
}

/** 场边离 x 最近的那一点（打一分的时候在这儿等） */
export function edgeAt(spec: GroupSpec, x: number): [number, number] {
  return [Math.max(spec.edge.x0, Math.min(spec.edge.x1, x)), spec.edge.z];
}
