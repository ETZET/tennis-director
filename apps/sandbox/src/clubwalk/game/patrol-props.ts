// S5 场地巡查的两样小东西：总监手里的巡查平板、违规带进场的狗。材质用总监那套（director.userData.peopleCtx，clubsite/people 的 PeopleCtx），
// 和人物同一个明暗（PERSON）。尺寸按 Q 版人的夸张程度（同匹克球拍：比真的大一点）。
import * as THREE from 'three';
import { matOr, PERSON, type PeopleCtx } from '../../clubsite/people/props';
import { blobNormals } from '../../clubsite/render/toon';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function part(geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Vector3, center?: THREE.Vector3): THREE.Mesh {
  geo.translate(at.x, at.y, at.z);
  blobNormals(geo, center ?? at.clone());
  return new THREE.Mesh(geo, mat);
}

const INK_RAMP: [number, number, number] = [0x6a6890, 0x4a4670, 0x2c2848];
const SCREEN_RAMP: [number, number, number] = [0xbfe6ee, 0x7fb8d0, 0x4a6a9a];
const DOG_RAMP: [number, number, number] = [0xd8945a, 0xae6a52, 0x5e426e];
const DOG_EAR: [number, number, number] = [0x9a5a48, 0x6e3e46, 0x3e2a48];

/** 巡查平板：深色外壳 + 浅蓝屏。原点 = 拳头（握在上沿），−y 往下是平板，+z = 屏幕朝外（同 rig 的球拍约定） */
export function buildTablet(ctx: PeopleCtx): THREE.Group {
  const g = new THREE.Group();
  g.name = 's5-tablet';
  const shell = matOr(ctx, 'ironwork', INK_RAMP, { ...PERSON, edge: 0.5, convex: 0.1 });
  const screen = matOr(ctx, 'jug', SCREEN_RAMP, { ...PERSON, edge: 0.2, convex: 0 });
  g.add(part(new THREE.BoxGeometry(0.26, 0.34, 0.04), shell, V(0, -0.19, 0), V(0, -0.19, -0.6)));
  g.add(part(new THREE.BoxGeometry(0.2, 0.26, 0.012), screen, V(0, -0.19, 0.022), V(0, -0.19, -0.6)));
  g.userData.grip = { at: [0, 0, 0], axis: [0, -1, 0], up: [0, 0, 1] };
  ctx.mats.prepare(g);
  g.traverse((c) => {
    c.castShadow = false;
  });
  return g;
}

export interface Dog {
  obj: THREE.Group;
  /** 每步：跟着主人走（主人的世界位置；null = 藏起来） */
  step(dt: number, owner: THREE.Vector3 | null): void;
}

/** 一条小狗（棕色、耷拉耳朵、翘尾巴）：跟在主人身边，主人跑它也跑，主人停它坐下摇尾巴 */
export function buildDog(ctx: PeopleCtx): Dog {
  const root = new THREE.Group();
  root.name = 's5-dog';
  const fur = matOr(ctx, 'wood', DOG_RAMP, { ...PERSON, edge: 0.45, convex: 0.3 });
  const ear = matOr(ctx, 'woodWeathered', DOG_EAR, { ...PERSON, edge: 0.3, convex: 0.2 });
  const white = ctx.mat('clothWhite', { ...PERSON, edge: 0.3, convex: 0.3 });
  const ink = matOr(ctx, 'ironwork', INK_RAMP, { ...PERSON, edge: 0, convex: 0 });
  // 身子（+z 是狗的前面）
  const body = new THREE.Group();
  body.position.y = 0.26;
  root.add(body);
  body.add(part(new THREE.BoxGeometry(0.22, 0.2, 0.42), fur, V(0, 0, 0)));
  body.add(part(new THREE.BoxGeometry(0.16, 0.12, 0.08), white, V(0, -0.05, 0.2)));
  const head = new THREE.Group();
  head.position.set(0, 0.16, 0.22);
  body.add(head);
  head.add(part(new THREE.BoxGeometry(0.2, 0.18, 0.18), fur, V(0, 0.04, 0.02)));
  head.add(part(new THREE.BoxGeometry(0.1, 0.08, 0.1), white, V(0, -0.02, 0.14)));
  head.add(part(new THREE.BoxGeometry(0.05, 0.04, 0.03), ink, V(0, 0.01, 0.2)));
  for (const s of [-1, 1]) {
    head.add(part(new THREE.BoxGeometry(0.05, 0.12, 0.08), ear, V(s * 0.11, 0.02, 0)));
    head.add(part(new THREE.BoxGeometry(0.03, 0.03, 0.02), ink, V(s * 0.05, 0.07, 0.115)));
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.07, -0.2);
  body.add(tail);
  tail.add(part(new THREE.BoxGeometry(0.05, 0.16, 0.05), fur, V(0, 0.08, 0)));
  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [-0.07, 0.14],
    [0.07, 0.14],
    [-0.07, -0.14],
    [0.07, -0.14],
  ] as const) {
    const lg = new THREE.Group();
    lg.position.set(x, 0.16, z);
    lg.add(part(new THREE.BoxGeometry(0.06, 0.18, 0.06), fur, V(0, -0.08, 0)));
    root.add(lg);
    legs.push(lg);
  }
  ctx.mats.prepare(root, { cast: true, receive: false });
  // 和 Q 版人一样夸张：比真狗大一圈，远处也认得出是狗
  root.scale.setScalar(1.45);
  root.visible = false;

  let t = 0;
  let yaw = 0;
  let speed = 0;
  let placed = false;
  const want = new THREE.Vector3();
  return {
    obj: root,
    step(dt, owner) {
      if (!owner) {
        root.visible = false;
        placed = false;
        return;
      }
      t += dt;
      // 站在主人右后方 0.8 米
      want.set(owner.x + 0.7, owner.y, owner.z + 0.5);
      if (!placed) {
        root.position.copy(want);
        placed = true;
      }
      const dx = want.x - root.position.x;
      const dz = want.z - root.position.z;
      const d = Math.hypot(dx, dz);
      const target = d > 0.25 ? Math.min(5, d * 3) : 0;
      speed += (target - speed) * Math.min(1, dt * 6);
      if (d > 0.01) {
        const k = Math.min(1, (speed * dt) / d);
        root.position.x += dx * k;
        root.position.z += dz * k;
      }
      root.position.y = owner.y;
      if (speed > 0.3) {
        const a = Math.atan2(dx, dz);
        let dy = a - yaw;
        dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
        yaw += dy * Math.min(1, dt * 8);
      }
      root.rotation.y = yaw;
      root.visible = true;
      // 跑：腿前后摆；停：后半身坐下
      const run = Math.min(1, speed / 2);
      const sw = Math.sin(t * 16) * 0.7 * run;
      legs[0].rotation.x = sw;
      legs[3].rotation.x = sw;
      legs[1].rotation.x = -sw;
      legs[2].rotation.x = -sw;
      const sit = 1 - run;
      body.rotation.x = -0.45 * sit;
      body.position.y = 0.26 - 0.06 * sit;
      legs[2].position.y = 0.16 - 0.06 * sit;
      legs[3].position.y = 0.16 - 0.06 * sit;
      tail.rotation.z = Math.sin(t * (sit > 0.5 ? 14 : 8)) * 0.6;
      head.rotation.x = 0.35 * sit;
    },
  };
}
