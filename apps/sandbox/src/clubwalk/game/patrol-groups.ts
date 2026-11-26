// S5 场地巡查：场景里哪几个人是"一组"（按场景演出的槽位名找：clubclay / clubcourts / clubpickle 的 life.ts），谁在场边看着（排队、看球的人）。
// 只读场景：cast.bound() 里对上了的人，obj.name = 'slot:<槽位>'。
import type * as THREE from 'three';
import { COURTS } from '../../clubsite/world';
import type { CastMount } from '../cast';

export interface GroupSpec {
  /** clubsite/game/s5-patrol.ts 的 PATROL_GROUPS id */
  id: string;
  scene: string;
  /** 球场（world.ts 的 COURTS id）：人不在附近时标记挂在场地中间 */
  court: string;
  /** 场上的人（第一个 = 带头 / 订场的人） */
  slots: string[];
  /** 场边排队、看球的人（看得见总监开没开单） */
  witnesses: string[];
}

export const GROUP_SPECS: readonly GroupSpec[] = [
  {
    id: 'clay',
    scene: 'clubclay',
    court: 'outer_3',
    slots: ['server', 'net-e', 'net-w', 'returner'],
    witnesses: ['spectator-1', 'spectator-2', 'spectator-3', 'walker'],
  },
  {
    id: 'member',
    scene: 'clubcourts',
    court: 'outer_1',
    slots: ['m-e1', 'm-e2', 'm-w1', 'm-w2'],
    witnesses: ['member-wait-1', 'member-wait-2', 'member-wait-3'],
  },
  {
    id: 'pickle',
    scene: 'clubpickle',
    court: 'pickle_2',
    slots: ['rally-w1', 'rally-w2', 'rally-e1', 'rally-e2'],
    witnesses: ['wait-1', 'r-v0', 'r-v1', 'path-w'],
  },
];

export interface GroupNow {
  spec: GroupSpec;
  /** 场上的人（按槽位顺序；没对上的不在） */
  members: { id: string; obj: THREE.Object3D }[];
  witnesses: { id: string; obj: THREE.Object3D }[];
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
    return { spec, members: pick(spec.slots), witnesses: pick(spec.witnesses) };
  });
}

export function courtCenter(spec: GroupSpec): [number, number] {
  const c = COURTS.find((k) => k.id === spec.court);
  return c ? [c.x, c.z] : [0, 0];
}
