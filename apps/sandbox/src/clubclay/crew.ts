// clubclay 给游戏层（大脚怪 S1 顶岗 / S2 熟练，docs/lab/2026-11-26-stier/jobs-grounds.md）加的人和东西：
//   约了远场的两个会员  高峰一到就在远场东门外等（头上"等"的泡）；一班收了 → 进场对打（踩出脚印、慢慢把底线后磨起尘）；
//                       没人管、高峰过了 → 皱着眉走掉。
//   场地工（教出来的员工）  有人守的时候站在卷盘边；高峰里拉着第二块拖垫一道一道拖场（只拖，不扫线、不浇水：比总监粗一点）。
//   定时喷灌（S2 第 3 档）  远场东西两个半场各埋一个喷头，高峰开始时自己转着喷一阵，各盖一个 3 米的圆 —— 盖不满，剩下的要人浇。
// 演出只改画面和场面（红土的土况），不决定数：分数在 clubsite/game 里按 probe() 采样算。随机只用 ctx.rng。
import * as THREE from 'three';
import type { Play } from '../clubsite/play';
import type { ClayState } from './assets/clay/state';
import type { AssetCtx } from './ctx';
import { DIM, FAR } from './layout';
import type { FarClay } from './play';

/** 场内要管的那一块（本地米，场地中心为原点）：双打场 + 底线外 1.5 米、边线外 0.6 米 */
export const ZONE = { hx: DIM.L / 2 + 1.5, hz: DIM.DW / 2 + 0.6 };
/** "刚打完一场"踩乱的地方：东边底线里 3.5 米到底线外（底线后滑步、来回跑的那一片） */
const MESS_X = DIM.L / 2 - 3.5;

type V2 = [number, number];
const W = (x: number, z: number): V2 => [FAR.x + x, FAR.z + z];

/** 约场的人：0 没人、1 门外等、2 场上打、3 等烦了走掉 */
export type Crowd = 0 | 1 | 2 | 3;

interface Walker {
  obj: THREE.Object3D;
  path: V2[];
  speed: number;
  /** 走到头以后 */
  after: 'idle' | 'play' | 'hide';
  /** 打球站的位置、朝向 */
  spot: V2;
  face: number;
  swingT: number;
}

export interface ClayCrew {
  update(dt: number): void;
  crowd(c: Crowd): void;
  /** 0 没人、1 在卷盘边站着、2 拖场 */
  staff(s: 0 | 1 | 2): void;
  sprinklers(n: number): void;
  /** 喷灌按定时转一阵 */
  spray(): void;
  /** 把远场弄成"刚打完一场"的样子（东半场起尘、线盖土、到处脚印），场面湿的都晾干 */
  mess(): void;
  readonly state: { crowd: Crowd; staff: 0 | 1 | 2; sprinklers: number; spraying: number };
}

export function createClayCrew(o: {
  play: Play;
  far: FarClay;
  ctx: AssetCtx;
  scene: THREE.Object3D;
  make(asset: string, variant: number): THREE.Object3D;
}): ClayCrew {
  const { play, far, ctx, scene, make } = o;
  const rnd = ctx.rng('clay-crew');
  const st = far.state as ClayState;
  const state = { crowd: 0 as Crowd, staff: 0 as 0 | 1 | 2, sprinklers: 0, spraying: 0 };

  // ── 约场的两个会员 ──
  const DOOR_OUT: V2[] = [
    [35.3, 19.0],
    [35.7, 20.3],
  ];
  const DOOR_IN: V2 = [32.6, 19.6];
  const members: Walker[] = [0, 1].map((i) => {
    const obj = make('player', i === 0 ? 1 : 3);
    obj.visible = false;
    obj.name = `crew:member${i}`;
    scene.add(obj);
    return {
      obj,
      path: [],
      speed: 1.4,
      after: 'idle' as const,
      spot: i === 0 ? W(DIM.L / 2 + 0.7, 1.2) : W(-DIM.L / 2 - 0.7, -0.8),
      face: i === 0 ? -Math.PI / 2 : Math.PI / 2,
      swingT: i * 1.3,
    };
  });
  const pose = (w: { obj: THREE.Object3D }, name: string, phase?: number) => w.obj.userData.pose?.(name, phase);
  const placeAt = (w: Walker, p: V2, yaw: number) => {
    w.obj.position.set(p[0], 0, p[1]);
    w.obj.rotation.y = yaw;
  };

  // ── 场地工（员工）+ 第二块拖垫 ──
  const worker: Walker & { lanes: V2[]; matPos: THREE.Vector3 } = {
    obj: make('coach', 0),
    path: [],
    speed: 1.0,
    after: 'idle',
    spot: [30.9, 21.9],
    face: -Math.PI / 2,
    swingT: 0,
    lanes: [],
    matPos: new THREE.Vector3(),
  };
  worker.obj.name = 'crew:worker';
  worker.obj.userData.setProp?.(null);
  worker.obj.visible = false;
  scene.add(worker.obj);
  const wMat = make('drag-mat', 0);
  wMat.name = 'crew:worker-mat';
  wMat.visible = false;
  scene.add(wMat);
  /** 拖场的路线：先东半场（从底线外往网前拖），再绕过南网柱去西半场，最后绕北网柱回卷盘边；每道 2.4 米 */
  const lanePath = (): V2[] => {
    const zs = [-4.9, -2.5, -0.1, 2.3, 4.7];
    const pts: V2[] = [];
    zs.forEach((z, i) => {
      const a = i % 2 ? 0.9 : ZONE.hx;
      const b = i % 2 ? ZONE.hx : 0.9;
      pts.push(W(a, z), W(b, z));
    });
    // 绕过南网柱去西半场
    pts.push(W(0, DIM.netLen / 2 + 1.0));
    [...zs].reverse().forEach((z, i) => {
      const a = i % 2 ? -ZONE.hx : -0.9;
      const b = i % 2 ? -0.9 : -ZONE.hx;
      pts.push(W(a, z), W(b, z));
    });
    pts.push(W(-ZONE.hx, -ZONE.hz - 0.6), W(0, -DIM.netLen / 2 - 1.0), worker.spot);
    return pts;
  };

  // ── 喷灌 ──
  /** 先东（离门近、竖屏看得见）后西 */
  const HEADS: V2[] = [W(6.2, -0.4), W(-6.2, 0.4)];
  const SPRAY_R = 3.0;
  const heads: THREE.Object3D[] = [];
  const headMat = ctx.mat('ironwork');
  const capMat = ctx.mat('toolOrange');
  for (const [x, z] of HEADS) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 8), headMat);
    base.position.y = 0.04;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6), capMat);
    stem.position.y = 0.15;
    stem.name = 'stem';
    g.add(base, stem);
    g.position.set(x, 0, z);
    g.visible = false;
    g.name = 'crew:sprinkler';
    scene.add(g);
    heads.push(g);
  }
  const DROPS = 48;
  const dropMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(ctx.texel * 1.2, ctx.texel * 1.2, ctx.texel * 1.2),
    ctx.mat('foam', { noShadowReceive: true, bands: [-2, -1] }),
    DROPS,
  );
  dropMesh.layers.set(ctx.layers.FX);
  dropMesh.frustumCulled = false;
  dropMesh.castShadow = false;
  scene.add(dropMesh);
  const drops = Array.from({ length: DROPS }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  let dropNext = 0;
  let sprayLeft = 0;
  let sprayAng = 0;
  let sprayAcc = 0;
  const m4 = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // ── 走路 ──
  const walk = (w: Walker, dt: number): boolean => {
    const t = w.path[0];
    if (!t) return false;
    const p = w.obj.position;
    const dx = t[0] - p.x;
    const dz = t[1] - p.z;
    const d = Math.hypot(dx, dz);
    const stepL = w.speed * dt;
    if (d <= stepL) {
      p.x = t[0];
      p.z = t[1];
      w.path.shift();
    } else {
      p.x += (dx / d) * stepL;
      p.z += (dz / d) * stepL;
      w.obj.rotation.y = Math.atan2(dx, dz);
    }
    return true;
  };

  const say = (w: { obj: THREE.Object3D }, key: string, text: string | null) =>
    text ? play.bubble(`crew:${key}`, w.obj, text, 2.2) : play.bubble(`crew:${key}`, null);

  const crowd = (c: Crowd) => {
    if (c === state.crowd) return;
    const was = state.crowd;
    state.crowd = c;
    if (c === 0 && was === 3) return;
    members.forEach((m, i) => {
      if (c === 1) {
        m.obj.visible = true;
        placeAt(m, DOOR_OUT[i], -Math.PI / 2 + (i ? 0.3 : -0.2));
        m.path = [];
        m.after = 'idle';
        pose(m, 'idle');
      } else if (c === 2) {
        if (!m.obj.visible) placeAt(m, DOOR_OUT[i], -Math.PI / 2);
        m.obj.visible = true;
        const around: V2[] = i === 1 ? [W(2.5, -DIM.netLen / 2 - 1.2), W(-2.5, -DIM.netLen / 2 - 1.2)] : [];
        m.path = [DOOR_IN, ...around, m.spot];
        m.after = 'play';
        pose(m, 'walk');
      } else if (c === 3 || c === 0) {
        if (!m.obj.visible) return;
        const out: V2[] =
          was === 2 && i === 1 ? [W(-2.5, -DIM.netLen / 2 - 1.2), W(2.5, -DIM.netLen / 2 - 1.2), DOOR_IN] : [DOOR_IN];
        m.path = was === 1 ? [[38, DOOR_OUT[i][1] + 3]] : [...out, DOOR_OUT[i], [38, 23]];
        m.after = 'hide';
        pose(m, 'walk');
      }
    });
    say(members[0], 'm0', c === 1 ? '等场子' : c === 3 ? '哎呀，走了' : null);
    say(members[1], 'm1', null);
    if (c === 2) play.say(members[1].obj, '好了！', 1.6);
  };

  const staff = (s: 0 | 1 | 2) => {
    if (s === state.staff) return;
    state.staff = s;
    const w = worker;
    w.obj.visible = s > 0;
    wMat.visible = s > 0;
    if (s === 0) return;
    if (!w.obj.userData.placed) {
      w.obj.userData.placed = true;
      placeAt(w, w.spot, w.face);
      w.matPos.set(w.spot[0] + 1.75, 0, w.spot[1]);
    }
    if (s === 2) {
      w.lanes = lanePath();
      w.path = [];
      w.speed = 1.0;
    } else {
      w.lanes = [];
      w.path = [w.spot];
    }
  };

  const sprinklers = (n: number) => {
    state.sprinklers = Math.max(0, Math.min(HEADS.length, Math.round(n)));
    heads.forEach((h, i) => {
      h.visible = i < state.sprinklers;
    });
  };

  const spray = () => {
    if (state.sprinklers > 0) sprayLeft = 26;
  };

  /** "刚打完一场"：东半场起尘 + 擦痕 + 脚印、东边的线盖土、西半场回到正常（没拖过）、全场晾干 */
  const mess = () => {
    const n = st.nx * st.nz;
    for (let k = 0; k < n; k++) {
      const i = k % st.nx;
      const j = Math.floor(k / st.nx);
      const [x, z] = st.center(i, j);
      st.wet[k] = 0;
      const inZ = Math.abs(x) <= ZONE.hx + 0.5 && Math.abs(z) <= ZONE.hz + 0.4;
      // 刚打完的那一场在东边：底线到发球线外一点（MESS_X）踩得最狠
      if (x > MESS_X && inZ) {
        st.dust[k] = 0.74 + 0.22 * rnd();
        st.scuff[k] = 0.45 + 0.4 * rnd();
      } else st.dust[k] = 0.3 + 0.18 * rnd();
    }
    st.lines.forEach((l, li) => {
      const t = st.tape[li];
      for (let k = 0; k < t.length; k++) {
        const along = l.a0 + k * 0.18;
        const x = l.kind === 'x' ? l.c : along;
        t[k] = x > MESS_X - 0.3 ? 0.75 + 0.2 * rnd() : Math.min(t[k], 0.12);
      }
    });
    // 脚印：东半场几串乱走的、底线后一片
    for (let r = 0; r < 5; r++) {
      const pts: V2[] = [];
      let x = MESS_X + rnd() * 4.5;
      let z = -4 + rnd() * 8;
      for (let k = 0; k < 6; k++) {
        pts.push([x, z]);
        x += (rnd() - 0.4) * 2.2;
        z += (rnd() - 0.5) * 2.2;
      }
      st.trail(pts, 0.72, 0.9);
    }
    for (let k = 0; k < 10; k++) st.ballMark(MESS_X - 2 + rnd() * 6, -4.5 + rnd() * 9, rnd() - 0.5, rnd() - 0.5);
    for (let k = 0; k < 3; k++) st.slide(DIM.L / 2 - 1 + rnd() * 2, -3 + rnd() * 6, rnd() - 0.5, rnd() - 0.5, 1.1);
    st.dirtyGrid = st.dirtyTape = st.dirtyMarks = true;
  };

  let wearAcc = 0;
  const update = (dt: number) => {
    // 会员
    for (const m of members) {
      if (!m.obj.visible) continue;
      if (walk(m, dt)) {
        pose(m, 'walk');
      } else if (m.after === 'hide') {
        m.obj.visible = false;
      } else if (m.after === 'play') {
        // 对打（没有球：一个挥拍、一个准备，轮着来）
        placeAt(m, m.spot, m.face);
        m.swingT += dt;
        const k = m.swingT % 2.6;
        if (k < 1.1) pose(m, 'forehand', k / 1.1);
        else pose(m, 'ready');
      } else pose(m, 'idle');
      m.obj.userData.update?.(dt);
    }
    // 打球的人在底线后磨土（下一个高峰前又是"打完一场"的样子）
    wearAcc += dt;
    if (wearAcc > 1.2) {
      wearAcc = 0;
      for (const m of members)
        if (m.obj.visible && m.after === 'play' && !m.path.length) {
          far.wear(m.spot[0] + (rnd() - 0.5) * 1.4, m.spot[1] + (rnd() - 0.5) * 2, 0.6, 0.02);
          if (rnd() < 0.5)
            far.step(m.spot[0] + (rnd() - 0.5), m.spot[1] + (rnd() - 0.5) * 2, rnd() - 0.5, 1, rnd() < 0.5 ? 1 : -1);
        }
    }

    // 场地工
    const w = worker;
    if (w.obj.visible) {
      if (!w.path.length && w.lanes.length) w.path.push(w.lanes.shift() as V2);
      const moving = walk(w, dt);
      const dragging = state.staff === 2 && (moving || w.lanes.length > 0);
      if (dragging) {
        pose(w, 'drag');
        // 垫子跟在绳子后面 1.75 米（同总监的拖垫）；场上走过的地方拖平
        const rp = (w.obj.userData.ropePoint?.() as THREE.Vector3 | undefined) ?? w.obj.position.clone();
        const dx = rp.x - w.matPos.x;
        const dz = rp.z - w.matPos.z;
        const d = Math.hypot(dx, dz) || 1;
        const before = w.matPos.clone();
        if (d > 1.75) {
          w.matPos.x += (dx / d) * (d - 1.75);
          w.matPos.z += (dz / d) * (d - 1.75);
        }
        wMat.position.set(w.matPos.x, 0, w.matPos.z);
        wMat.rotation.set(0, Math.atan2(dz / d, -dx / d), 0);
        wMat.updateMatrixWorld(true);
        wMat.userData.setRopeEnd?.(wMat.worldToLocal(rp.clone()));
        const mx = w.matPos.x - before.x;
        const mz = w.matPos.z - before.z;
        const lx = w.matPos.x - FAR.x;
        const lz = w.matPos.z - FAR.z;
        if (Math.hypot(mx, mz) > 0.001 && Math.abs(lx) < FAR.hx && Math.abs(lz) < FAR.hz)
          far.drag(w.matPos.x, w.matPos.z, mx, mz, 2.4, 1.0);
      } else {
        if (state.staff === 2 && !moving) state.staff = 1;
        pose(w, moving ? 'walk' : 'idle');
        if (!moving) w.obj.rotation.y = w.face;
        // 歇着的时候垫子靠在他脚边
        wMat.position.set(w.matPos.x, 0, w.matPos.z);
      }
      w.obj.userData.update?.(dt);
    }

    // 喷灌：两个喷头各转着喷一圈一圈，落点一圈湿
    if (sprayLeft > 0) {
      sprayLeft -= dt;
      sprayAng += dt * 1.6;
      sprayAcc += dt * 40;
      state.spraying = sprayLeft;
      for (let h = 0; h < state.sprinklers; h++) {
        const [hx, hz] = HEADS[h];
        const a = sprayAng + h * Math.PI;
        for (let r = 0.8; r <= SPRAY_R; r += 0.7) far.water(hx + Math.cos(a) * r, hz + Math.sin(a) * r, 0.7, 0.9);
        const stem = heads[h].getObjectByName('stem');
        if (stem) stem.rotation.y = -a;
      }
      while (sprayAcc > 1) {
        sprayAcc--;
        const h = dropNext % Math.max(1, state.sprinklers);
        const [hx, hz] = HEADS[h];
        const a = sprayAng + h * Math.PI + (rnd() - 0.5) * 0.4;
        const sp = 2.6 + rnd() * 1.6;
        const d = drops[dropNext];
        dropNext = (dropNext + 1) % DROPS;
        d.on = true;
        d.p.set(hx, 0.3, hz);
        d.v.set(Math.cos(a) * sp, 2.4 + rnd(), Math.sin(a) * sp);
      }
    } else state.spraying = 0;
    drops.forEach((d, i) => {
      if (d.on) {
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < 0.04) d.on = false;
      }
      dropMesh.setMatrixAt(i, d.on ? m4.makeTranslation(d.p.x, d.p.y, d.p.z) : zero);
    });
    dropMesh.instanceMatrix.needsUpdate = true;
  };

  return { update, crowd, staff, sprinklers, spray, mess, state };
}

/** 场内那一块（ZONE）的状况：几个 0..1 的数（游戏层的 probe 用） */
export function zoneStats(
  st: ClayState,
  soak: Float32Array,
  lines: Record<string, number>,
): { smooth: number; lines: number; damp: number; puddle: number } {
  let n = 0;
  let smooth = 0;
  let wet = 0;
  const i0 = Math.max(0, Math.floor((st.hw - ZONE.hx) / st.cx));
  const i1 = Math.min(st.nx - 1, Math.ceil((st.hw + ZONE.hx) / st.cx));
  const j0 = Math.max(0, Math.floor((st.hd - ZONE.hz) / st.cz));
  const j1 = Math.min(st.nz - 1, Math.ceil((st.hd + ZONE.hz) / st.cz));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * st.nx + i;
      // 网两边 1.6 米不算（拖垫拖不到网脚下；真场子那一条也是手耙的）
      if (Math.abs(st.center(i, j)[0]) < 1.6) continue;
      const d = st.dust[k];
      smooth += d < 0.27 ? 1 : d < 0.68 ? 0.75 : 0;
      if (st.wet[k] > 0.3) wet++;
      n++;
    }
  let puddle = 0;
  for (const v of soak) if (v > 1.6) puddle++;
  const pk = puddle / Math.max(1, soak.length);
  const t = Object.values(lines);
  const lineK = 1 - t.reduce((a, b) => a + b, 0) / Math.max(1, t.length);
  const damp = Math.max(0, Math.min(1, wet / n / 0.2) - pk * 6);
  return { smooth: smooth / Math.max(1, n), lines: lineK, damp, puddle: pk };
}
