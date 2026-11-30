// 前台一班的小 3D 东西：客人身上看得出的样子（冒汗 + 胸口湿一片、手里一只空水瓶、背上一只装了几把拍子的拍包）、
// 递出去的东西（一条毛巾、一杯水、一块寄存牌、一块场地牌、一件失物）、一幕里的布景。
// 尺寸按设计纹素（0.09 米）；材质用分图的 clinic-kit（clubvista/assets/clinic-kit.ts，只读引用），东西的样子从前台的几件资产里拿。
import * as THREE from 'three';
import { CLOTH } from '../../clubsite/cast/colors';
import type { Cloth } from '../../clubsite/cast/types';
import type { Give, Guest, LostKind } from '../../clubsite/game/front';
import { findBones } from '../../clubsite/people/bones';
import { FACE, kit, ROUND, TOP } from '../../clubvista/assets/clinic-kit';
import { claimMesh, cupMesh } from '../../clubvista/assets/desk-cup-tray';
import { lostMesh } from '../../clubvista/assets/desk-lostbox';
import { bagMesh } from '../../clubvista/assets/desk-luggage-rack';
import { tagMesh } from '../../clubvista/assets/desk-pegboard';
import type { AssetCtx } from '../../clubvista/ctx';

export { bagMesh, claimMesh, cupMesh, lostMesh, tagMesh };

type Ramp = [number, number, number];
export const C = {
  floor: [0xe8c890, 0xc8a070, 0x7a6070] as Ramp,
  flag: [0xf0d8a8, 0xd0b088, 0x8a7480] as Ramp,
  wall: [0x8ac0e8, 0x6aa0d0, 0x40608c] as Ramp,
  wood: [0xd89a60, 0xa86a48, 0x5a3e66] as Ramp,
  top: [0xe8e0d0, 0xc8c0b4, 0x7e7890] as Ramp,
  blue: [0x5a7ad8, 0x3a52a8, 0x22285e] as Ramp,
  white: [0xfaf6ee, 0xdcd8e4, 0x8a88b0] as Ramp,
  teal: [0x7cdccc, 0x46b0ac, 0x285e78] as Ramp,
  sweat: [0xc8f0ff, 0x8cc8f0, 0x4a7ab0] as Ramp,
  /** 胸口湿了一片：衣服深一级的冷灰蓝 */
  wet: [0x6a7aa8, 0x52608e, 0x343c66] as Ramp,
  bottle: [0xd8f4ff, 0xa8d4ec, 0x6a8ab0] as Ramp,
  cap: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  dark: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  lime: [0xd8f050, 0xa8c43a, 0x4e6a50] as Ramp,
};
export const clothRamp = (c: Cloth): Ramp => (CLOTH[c] ?? CLOTH.white) as Ramp;

/** 一条叠好的毛巾（白，一道会所青的边）：0.25 × 0.07 × 0.16 米 */
export function towelMesh(ctx: AssetCtx): THREE.Group {
  const k = kit(ctx);
  k.box(k.m('clothWhite', C.white, TOP), 2.8, 0.6, 1.8, 0, 0, 0);
  k.box(k.m('clothTeal', C.teal, TOP), 2.82, 0.25, 1.82, 0, 0.6, 0);
  k.box(k.m('clothWhite', C.white, TOP), 2.8, 0.3, 1.8, 0, 0.85, 0);
  const g = k.done('towel');
  g.name = 'towel';
  return g;
}

/** 一只空的塑料水瓶（瓶身浅青透明的样子、蓝瓶盖、里面没水）：拿在手里，握点在瓶腰 */
export function bottleMesh(ctx: AssetCtx): THREE.Group {
  const k = kit(ctx);
  const clear = k.m('clothTeal', C.bottle, { ...ROUND, lightUp: 0.8 });
  // 倒提着：瓶口朝下攥在手里，瓶身垂在拳头下面（空的，一眼看得出没水）
  k.cyl(k.m('clothBlue', C.blue, ROUND), 0.55, 0.5, 0, -0.5, 0, 8);
  k.cyl(clear, 0.5, 0.6, 0, -1.1, 0, 8);
  k.cyl(clear, 0.95, 3.4, 0, -4.5, 0, 8);
  k.cyl(k.m('clothWhite', C.white, ROUND), 0.98, 0.8, 0, -3.2, 0, 8);
  const g = k.done('bottle');
  g.name = 'bottle';
  g.userData.grip = { at: [0, -0.05, 0], axis: [0, -1, 0], up: [0, 0, 1] };
  return g;
}

/** 背在背上的拍包（深色长包，顶上露出三截拍柄：带了三只球拍） */
export function racketBagMesh(ctx: AssetCtx, color: Ramp = C.blue): THREE.Group {
  const k = kit(ctx);
  const R = k.R;
  k.box(k.m('clothBlue', color, FACE), 3.2, 6.4 * R, 1.2, 0, 0, 0);
  k.box(k.m('clothBlue', [color[1], color[2], color[2]], { ...FACE, edge: 0 }), 3.2, 0.4 * R, 1.25, 0, 3.2 * R, 0);
  const grip = k.m('clothWhite', C.white, ROUND);
  for (const x of [-0.95, 0, 0.95]) k.box(grip, 0.6, 2.6 * R, 0.6, x, 6.4 * R, 0);
  const g = k.done('racket-bag');
  g.name = 'racket-bag';
  return g;
}

/** 递得出去的东西（一幕里的、手里拿着的）。court / lost 要 arg（哪块牌、哪件失物的样子） */
export function giveMesh(
  ctx: AssetCtx,
  item: Give,
  arg?: { court?: string; lost?: { kind: LostKind; color: Cloth } },
): THREE.Group {
  let g: THREE.Group;
  if (item === 'towel') g = towelMesh(ctx);
  else if (item === 'cup') g = cupMesh(ctx);
  else if (item === 'claim') g = claimMesh(ctx);
  else if (item === 'court') g = tagMesh(ctx, arg?.court ?? '1');
  else g = lostMesh(ctx, arg?.lost?.kind ?? 'cap', clothRamp(arg?.lost?.color ?? 'blue'));
  const w = new THREE.Group();
  w.add(g);
  // 牌子挂孔在上（往下垂）：拿在手里 / 摆在台面上要整个往上挪
  if (item === 'court' || item === 'claim') g.position.y = item === 'court' ? 0.35 : 0.2;
  w.name = `give-${item}`;
  w.userData.item = item;
  return w;
}

/**
 * 给一个客人换上"看得出的样子"：要毛巾的冒汗（头边几颗汗、胸口湿一片）、要水的手里一只空水瓶、来签到的背上一只拍包、
 * 来找东西的什么都不带（衣服的颜色就是线索）、订场的手里拎着拍子。寄行李的箱子、订场的孩子 / 球友由演出另外摆在旁边。
 */
export function dressGuest(ctx: AssetCtx, person: THREE.Object3D, x: Pick<Guest, 'need'>): void {
  const k0 = kit(ctx);
  let b: ReturnType<typeof findBones> | null = null;
  try {
    b = findBones(person as THREE.Group, true);
  } catch {
    b = null;
  }
  person.userData.setProp?.(x.need === 'book' ? 'racket' : null);
  if (!b) return;
  const add = (parent: THREE.Object3D, name: string, fn: (q: ReturnType<typeof kit>) => void, at: THREE.Vector3) => {
    const q = kit(ctx);
    fn(q);
    const g = q.done(name);
    g.name = name;
    g.position.copy(at);
    parent.add(g);
    return g;
  };
  const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
  if (x.need === 'towel') {
    const head = b.tilt;
    const hb = box(head);
    const c = head.worldToLocal(hb.getCenter(new THREE.Vector3()));
    const front = head.worldToLocal(new THREE.Vector3(0, 0, hb.max.z)).z;
    add(
      head,
      'tell-sweat',
      (q) => {
        const m = q.m('clothBlue', C.sweat, { ...ROUND, lightUp: 0.9 });
        for (const [px, py] of [
          [-4.2, 1.5],
          [4.4, 0.5],
          [-3.6, -1.8],
          [3.8, -2.6],
          [0.2, 3.6],
        ] as const)
          q.box(m, 0.9, 1.3, 0.9, px, py, 0);
      },
      new THREE.Vector3(c.x, c.y, front - 0.05),
    );
    const tb = box(b.torso);
    const tc = b.torso.worldToLocal(tb.getCenter(new THREE.Vector3()));
    const tf = b.torso.worldToLocal(new THREE.Vector3(0, 0, tb.max.z)).z;
    add(
      b.torso,
      'tell-wet',
      (q) => q.box(q.m('clothBlue', C.wet, { ...FACE, lightUp: 0.3 }), 2.6, 2.4, 0.3, 0, 0, 0),
      new THREE.Vector3(tc.x, tc.y - 0.02, tf + 0.005),
    );
  } else if (x.need === 'water') {
    person.userData.hold?.(bottleMesh(ctx));
  } else if (x.need === 'sign') {
    const bag = racketBagMesh(ctx);
    const tb = box(b.torso);
    const back = b.torso.worldToLocal(new THREE.Vector3(0, 0, tb.min.z)).z;
    bag.position.set(0.04, -0.12, back - 0.06);
    bag.rotation.z = 0.12;
    b.torso.add(bag);
  }
  void k0;
}
