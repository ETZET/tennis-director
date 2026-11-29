// 门诊的小 3D 东西（专门的一幕里、总监手里）：病人的拍子（查拍子、穿线、全身像里拿着的那把，带"看得出的毛病"：起毛、断线、没避震器、握把小）、
// 货架上的九样东西、一幕里的布景（地板 + 墙）、病人身上看得出的样子（揉手肘、指节发白、大汗、脸通红、一瘸一拐）。
// 尺寸按设计纹素（0.09 米）；材质用分图的 clinic-kit（clubvista/assets/clinic-kit.ts，只读引用）。
import * as THREE from 'three';
import type { Item, LookTell, RacketFacts } from '../../clubsite/game/clinic';
import { findBones } from '../../clubsite/people/bones';
import { FACE, kit, ROUND, TOP } from '../../clubvista/assets/clinic-kit';
import type { AssetCtx } from '../../clubvista/ctx';

type Ramp = [number, number, number];
export const C = {
  coral: [0xf07060, 0xc04a52, 0x642a58] as Ramp,
  cream: [0xfff4dc, 0xe0d4c0, 0x8a849e] as Ramp,
  grey: [0x8a8aa8, 0x62628a, 0x3a3a5e] as Ramp,
  dark: [0x58587a, 0x3e3e5e, 0x24243e] as Ramp,
  lime: [0xd8f050, 0xa8c43a, 0x4e6a50] as Ramp,
  yellow: [0xffd860, 0xe0a840, 0x7a5a50] as Ramp,
  blue: [0x6aa8f0, 0x3a78c8, 0x2a3c80] as Ramp,
  ice: [0xb4ecff, 0x7cc4f0, 0x3a6aa8] as Ramp,
  orange: [0xffa060, 0xe07448, 0x744054] as Ramp,
  pink: [0xffa0c0, 0xe070a0, 0x704470] as Ramp,
  white: [0xf6f0e4, 0xd0cadc, 0x7a78a0] as Ramp,
  teal: [0x6ad4c4, 0x34a0a4, 0x245a72] as Ramp,
  red: [0xff6a5a, 0xd8404e, 0x7a2a50] as Ramp,
  sweat: [0xc8f0ff, 0x8cc8f0, 0x4a7ab0] as Ramp,
  wood: [0xe8b880, 0xc08a60, 0x6a4a58] as Ramp,
  floor: [0x9aa0c8, 0x7a80ac, 0x4a4e7a] as Ramp,
  wall: [0x5a5a8a, 0x48487a, 0x2e2e58] as Ramp,
  court: [0x5a9ad8, 0x3c78b8, 0x2a4a88] as Ramp,
};

/** 一把拍子（在拍子组自己的坐标里：拍柄沿 −y，拍头中心 (0, −0.5, 0)，拍面朝 +z —— 同 rig 的球拍）。部件有名字（查拍子点它们） */
export function racketMesh(ctx: AssetCtx, f: RacketFacts, o: { big?: boolean } = {}): THREE.Group {
  const k = kit(ctx);
  const T = k.T;
  const g = new THREE.Group();
  g.name = 'racket';
  const frameM = k.m('clothTeal', f.frame === 'scuffed' ? C.grey : C.coral, ROUND);
  const gripM = k.m('clothTeal', f.grip === 'small' ? C.white : C.dark, FACE);
  const strM = k.m('clothWhite', f.str === 'poly' ? (f.wear === 'old' ? C.grey : C.dark) : C.cream, TOP);
  // 每样一个小组，各自合成（名字给查拍子点）
  const part = (name: string, fn: (q: ReturnType<typeof kit>) => void) => {
    const q = kit(ctx);
    fn(q);
    const p = q.done(name);
    p.name = name;
    g.add(p);
    return p;
  };
  const u = (m: number) => m / T;
  // 拍柄：握把越小越细（2 号 0.07 米，3 号 0.09 米）；手胶（握把小的缠白的）
  part('handle', (q) => {
    const w = f.grip === 'small' ? u(0.066) : u(0.09);
    q.box(gripM, w, u(0.24), w, 0, u(-0.22), 0);
    q.box(q.m('clothTeal', C.dark, FACE), w + 0.3, u(0.03), w + 0.3, 0, u(-0.23), 0);
  });
  // 拍喉（V）+ 拍框（一圈方块）
  part('frame', (q) => {
    q.box(frameM, 0.9, u(0.1), 0.9, -0.8, u(-0.3), 0);
    q.box(frameM, 0.9, u(0.1), 0.9, 0.8, u(-0.3), 0);
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.sin(a) * u(0.2);
      const y = u(-0.5) + Math.cos(a) * u(0.25);
      q.box(frameM, 0.95, 0.95, 0.9, x, y - 0.47, 0);
    }
  });
  // 拍面：一块浅 / 深色的线面 + 一格格线（断了的那一处空着、两根耷拉下来；起毛的毛刺）
  part('strings', (q) => {
    const lineM = q.m('clothWhite', f.str === 'poly' ? C.dark : C.white, TOP);
    const gapY = f.wear === 'snapMid' ? u(-0.5) : f.wear === 'snapEdge' ? u(-0.34) : 99;
    for (let i = -3; i <= 3; i++) {
      const x = i * u(0.05);
      const h = Math.sqrt(Math.max(0, 1 - (x / u(0.19)) ** 2)) * u(0.22);
      if (Math.abs(i) === 1 && gapY < 90) {
        // 断了的那一根：上下两截，中间空着
        q.box(lineM, 0.32, h - u(0.06), 0.3, x, u(-0.5) + u(0.03), 0);
        q.box(lineM, 0.32, u(0.12), 0.3, x + 0.5, gapY - u(0.14), 0.4);
      } else q.box(lineM, 0.32, h * 2, 0.3, x, u(-0.5) - h, 0);
    }
    for (let j = -4; j <= 4; j++) {
      const y = u(-0.5) + j * u(0.05);
      const w = Math.sqrt(Math.max(0, 1 - ((j * u(0.05)) / u(0.24)) ** 2)) * u(0.18);
      if (Math.abs(y - gapY) < u(0.03)) continue;
      q.box(lineM, w * 2, 0.32, 0.3, 0, y - 0.16, 0);
    }
    // 线面的底（看得出软 / 硬线的颜色）
    q.box(strM, u(0.34), u(0.42), 0.2, 0, u(-0.71), -0.2);
    if (f.wear === 'fray')
      for (const [x, y] of [
        [-0.08, -0.42],
        [0.06, -0.55],
        [-0.03, -0.62],
        [0.1, -0.4],
        [-0.1, -0.58],
      ] as const)
        q.box(q.m('clothWhite', C.white, TOP), 0.5, 0.7, 0.6, u(x), u(y), 0.5);
  });
  // 避震器：拍面底下靠拍喉的一颗彩色小块
  if (f.damp)
    part('damp', (q) => {
      q.box(q.m('clothTeal', C.yellow, FACE), 1.3, 1.0, 0.9, 0, u(-0.3), 0.5);
    });
  // 拍框顶上一个空的点（脚本 / 调试找"拍框"在屏幕上哪：框是空心的一圈，包围盒中心落在拍面上）
  const tip = new THREE.Object3D();
  tip.name = 'frame-tip';
  tip.position.set(0, -0.74, 0);
  g.add(tip);
  g.userData.parts = ['handle', 'frame', 'strings', 'damp'];
  if (o.big) g.scale.setScalar(1);
  return g;
}

/** 货架上的一样东西（拿在手里、递出去、一幕里摆着的）：约 0.25 米 */
export function itemMesh(ctx: AssetCtx, it: Item): THREE.Group {
  const k = kit(ctx);
  const m = (c: Ramp, o: object = ROUND) => k.m('clothTeal', c, o);
  switch (it) {
    case 'string':
      k.disc(m(C.lime), 1.4, 1.2, 0, 1.4, 0, 10);
      k.disc(m(C.dark), 0.5, 1.4, 0, 1.4, 0, 6);
      break;
    case 'damp':
      k.box(m(C.yellow, FACE), 1.4, 1.0, 1.0, 0, 0, 0);
      break;
    case 'grip':
      k.cyl(m(C.white), 0.9, 3.2, 0, 0, 0, 8);
      k.cyl(m(C.coral), 0.95, 0.5, 0, 3.2, 0, 8);
      break;
    case 'sleeve':
      k.cyl(m(C.dark), 1.1, 2.6, 0, 0, 0, 8);
      k.cyl(m(C.grey), 1.15, 0.4, 0, 2.6, 0, 8);
      break;
    case 'tape':
      k.disc(m(C.pink), 1.2, 1.0, 0, 1.2, 0, 10);
      k.disc(m(C.white), 0.5, 1.1, 0, 1.2, 0, 6);
      break;
    case 'wrap':
      k.disc(m(C.white), 1.2, 1.3, 0, 1.2, 0, 10);
      k.disc(m(C.cream), 0.5, 1.4, 0, 1.2, 0, 6);
      break;
    case 'ice':
      k.box(m(C.ice, TOP), 2.6, 0.8, 1.8, 0, 0, 0);
      k.box(m(C.white, TOP), 0.6, 0.3, 0.6, -0.6, 0.8, 0.3);
      break;
    case 'salts':
      k.cyl(m(C.orange), 0.8, 2.8, 0, 0, 0, 8);
      k.cyl(m(C.white), 0.4, 0.6, 0, 2.8, 0, 6);
      k.box(m(C.white, FACE), 1.2, 1.0, 0.2, 0, 1.0, 0.75);
      break;
    case 'towel':
      k.box(m(C.white, TOP), 2.4, 0.5, 1.6, 0, 0, 0);
      k.box(m(C.teal, TOP), 2.4, 0.2, 1.62, 0, 0.5, 0);
      k.box(m(C.white, TOP), 2.4, 0.4, 1.6, 0, 0.7, 0);
      break;
  }
  const g = k.done(`item-${it}`);
  g.name = `item-${it}`;
  return g;
}

/** 一卷线（穿线那一幕：软线奶白、硬线深灰），朝镜头的圆盘 */
export function spoolMesh(ctx: AssetCtx, ramp: Ramp): THREE.Group {
  const k = kit(ctx);
  k.disc(k.m('clothTeal', ramp, ROUND), 1.5, 1.4, 0, 1.5, 0, 10);
  k.disc(k.m('clothTeal', C.dark, ROUND), 0.5, 1.6, 0, 1.5, 0, 6);
  return k.done('spool');
}
/** 一颗网球 */
export function ballMesh(ctx: AssetCtx): THREE.Group {
  const k = kit(ctx);
  k.cyl(k.m('clothTeal', C.lime, ROUND), 0.75, 1.5, 0, -0.75, 0, 8);
  return k.done('ball');
}
/** 拍面的颜色（换了线以后） */
export function stringsMat(ctx: AssetCtx, soft: boolean): THREE.Material {
  return kit(ctx).m('clothWhite', soft ? C.cream : C.dark, TOP);
}

/** 一幕的布景：一块地（color）+ 后面一面墙（左右各 w 米、高 h 米、在 z = back） */
export function backdrop(
  ctx: AssetCtx,
  o: { floor: Ramp; wall: Ramp; w?: number; h?: number; back?: number; depth?: number },
) {
  const k = kit(ctx);
  const T = k.T;
  const w = (o.w ?? 3) / T;
  const h = (o.h ?? 3) / T;
  const back = (o.back ?? -1) / T;
  const depth = (o.depth ?? 3) / T;
  k.box(k.m('wood', o.floor, TOP), w * 2, 0.4, depth, 0, -0.4, back + depth / 2);
  k.box(k.m('ironwork', o.wall, { ...FACE, edge: 0.2 }), w * 2, h, 0.6, 0, 0, back);
  // 墙脚一道踢脚线
  k.box(k.m('ironwork', C.dark, FACE), w * 2, 1.2, 0.8, 0, 0, back + 0.4);
  const g = k.done('backdrop');
  g.name = 'backdrop';
  return g;
}

/** obj 里所有网格在 parent 坐标里的包围盒 */
export function boxIn(obj: THREE.Object3D, parent: THREE.Object3D): THREE.Box3 {
  parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const b = new THREE.Box3();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox?.clone();
    if (!bb) return;
    bb.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    b.union(bb);
  });
  return b;
}

export interface Dressed {
  /** 病人的拍子（换上我们自己的那把：看得出毛病）；没有球拍的人 = null */
  racket: THREE.Group | null;
  bones: ReturnType<typeof findBones> | null;
}

/**
 * 给一个 Q 版人换上"看得出的样子"（正面全身像、递东西那一幕）：换上他自己的拍子（看得出起毛、断线、没避震器、握把小），
 * 揉手肘（左手按在右肘上）、指节发白（右拳一块白）、大汗（头边几颗汗、胸口一片湿）、脸通红（两颊）、一瘸一拐（复诊：整个人歪着）
 */
export function dress(
  ctx: AssetCtx,
  person: THREE.Object3D,
  o: { look: LookTell | null; facts: RacketFacts; hurt?: boolean },
): Dressed {
  const k = kit(ctx);
  const T = k.T;
  let b: ReturnType<typeof findBones> | null = null;
  try {
    b = findBones(person as THREE.Group, true);
  } catch {
    b = null;
  }
  person.userData.setProp?.('racket');
  person.userData.pose?.('idle', 0.3);
  person.userData.stageAnim = false;
  if (!b) return { racket: null, bones: null };
  // 拍子：rig 的那把藏起来，在同一个拍子组里换上我们的
  let racket: THREE.Group | null = null;
  if (b.racket) {
    for (const c of b.racket.children) c.visible = false;
    racket = racketMesh(ctx, o.facts);
    b.racket.add(racket);
  }
  const head = b.tilt;
  const hb = boxIn(head, head);
  const face = new THREE.Vector3((hb.min.x + hb.max.x) / 2, (hb.min.y + hb.max.y) / 2, hb.max.z);
  const add = (parent: THREE.Object3D, name: string, fn: (q: ReturnType<typeof kit>) => void, at: THREE.Vector3) => {
    const q = kit(ctx);
    fn(q);
    const g = q.done(name);
    g.name = name;
    g.position.copy(at);
    parent.add(g);
    return g;
  };
  switch (o.look) {
    case 'rub': {
      // 左手往右肘上搭（手臂一整根，只能转肩：往前、往身子中间转）
      b.armL.sh.rotation.set(-1.05, 0.25, -0.95);
      break;
    }
    case 'knuckle': {
      add(
        b.armR.hand,
        'tell-knuckle',
        (q) => q.box(q.m('clothWhite', C.white, { ...FACE, lightUp: 0.9 }), 2.6, 1.4, 2.4, 0, -0.4, 0.6),
        new THREE.Vector3(0, 0, 0),
      );
      break;
    }
    case 'sweat':
    case 'red': {
      const drop = (q: ReturnType<typeof kit>) => {
        const m = q.m('clothBlue', C.sweat, { ...ROUND, lightUp: 0.9 });
        for (const [x, y] of [
          [-4.2, 1.5],
          [4.4, 0.5],
          [-3.6, -1.8],
          [3.8, -2.6],
        ] as const)
          q.box(m, 0.9, 1.3, 0.9, x, y, 0);
      };
      add(head, 'tell-sweat', drop, face.clone().setZ(face.z - 0.05));
      if (o.look === 'red')
        add(
          head,
          'tell-red',
          (q) => {
            // 两颊（眼睛下面，头的包围盒连着帽子，中心偏高：往下多挪）
            const m = q.m('clothTeal', C.red, { ...FACE, lightUp: 1 });
            q.box(m, 1.6, 1.0, 0.3, -2.3, -3.2, 0);
            q.box(m, 1.6, 1.0, 0.3, 2.3, -3.2, 0);
          },
          face.clone().setZ(face.z + 0.01),
        );
      else {
        // 胸口一片湿（深一档的一块）
        const tb = boxIn(b.torso, b.torso);
        add(
          b.torso,
          'tell-wet',
          (q) => q.box(q.m('clothBlue', C.sweat, { ...FACE, lightUp: 0.4 }), 2.6, 2.2, 0.3, 0, 0, 0),
          new THREE.Vector3(0, (tb.min.y + tb.max.y) / 2, tb.max.z + 0.005),
        );
      }
      break;
    }
    default:
      break;
  }
  if (o.hurt) {
    person.rotation.z = 0.1;
    b.legR.rotation.x = -0.25;
  }
  void T;
  return { racket, bones: b };
}
