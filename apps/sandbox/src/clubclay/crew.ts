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
/** "刚打完一场"踩乱的地方：东边底线里 2.8 米到底线外（底线后滑步、来回跑的那一片） */
const MESS_X = DIM.L / 2 - 2.8;
/**
 * 后场：这一班的活就是这一块（本地米）。评分只看它：拖平、这一块里的线、湿、积水。
 * 东边底线里 3.1 米到底线外 1.5 米、两条边线外 0.6 米（≈ 4.6 × 12.2 米：拖垫顺着底线两趟）
 */
export const BACK = { x0: MESS_X - 0.3, x1: ZONE.hx, z0: -ZONE.hz, z1: ZONE.hz };
export const inBack = (x: number, z: number) => x >= BACK.x0 && x <= BACK.x1 && z >= BACK.z0 && z <= BACK.z1;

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
  /** 等久了：门外的会员跺脚、来回走 */
  impatient(on: boolean): void;
  /**
   * 门外等的会员的反应（只是动作；说的话游戏层用 host.say）：1 点头（这一样弄好了）· 2 摇头皱眉 ·
   * 3 / 7 点头（先拖后扫 / 边走边浇）· 4 / 5 摇头（扫完又拖把线盖了 / 水浇在一处积了水）· 6 摇头（白等了）
   */
  react(kind: number): void;
  /** 后场有几格积水：多出来的时候门外的会员摇头；进场时绕开、站位往里挪 */
  puddles(n: number): void;
  /** 这一样弄好了：后场上闪一下（一阵小土星 / 水星） */
  flash(): void;
  /** 卡住了：(x, z)（世界）那件东西上冒一小簇亮点（不带字的提示） */
  glint(x: number, z: number): void;
  /** 拖垫压过 (x, z)（世界）宽 w 米：后场散着的球被推走 */
  sweepBalls(x: number, z: number, w: number): void;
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
  const { far, ctx, scene, make } = o;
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

  let puddleN = 0;
  /** 会员的反应只是动作（点头 / 摇头）：说的那一句由游戏层当场说（host.say，白气泡直接看得见），场景里不再画心情泡 */
  const NOD = new Set([1, 3, 7]);
  /** 头上的动作：点头 / 摇头 / 探头看场子（叠在姿势上，一段时间） */
  const gest = members.map(() => ({ kind: '' as '' | 'nod' | 'shake' | 'look', t: 0, dur: 0 }));
  const headOf = (o: THREE.Object3D): THREE.Object3D | null => {
    let h: THREE.Object3D | null = (o.userData.headBone as THREE.Object3D | undefined) ?? null;
    if (!h) {
      o.traverse((c) => {
        if (!h && c.userData.part === 'skin-head') h = c.parent;
      });
      o.userData.headBone = h;
    }
    return h;
  };
  const gesture = (i: number, kind: 'nod' | 'shake' | 'look', dur: number) => {
    gest[i] = { kind, t: 0, dur };
  };
  const react = (kind: number) => {
    const i = kind === 1 ? 1 : 0;
    const m = members[i];
    if (!m.obj.visible || kind < 1 || kind > 7) return;
    // 转过来看一眼场子
    if (state.crowd === 1) m.obj.rotation.y = -Math.PI / 2;
    gesture(i, NOD.has(kind) ? 'nod' : 'shake', 1.4);
  };
  /** 一阵小星：后场上随机十几处往上蹦一下 */
  const flash = () => {
    for (let k = 0; k < 16; k++) {
      const d = drops[dropNext];
      dropNext = (dropNext + 1) % DROPS;
      d.on = true;
      d.p.set(FAR.x + BACK.x0 + rnd() * (BACK.x1 - BACK.x0), 0.1, FAR.z + BACK.z0 + rnd() * (BACK.z1 - BACK.z0));
      d.v.set((rnd() - 0.5) * 0.6, 2.6 + rnd() * 1.2, (rnd() - 0.5) * 0.6);
    }
  };
  const glint = (x: number, z: number) => {
    for (let k = 0; k < 6; k++) {
      const d = drops[dropNext];
      dropNext = (dropNext + 1) % DROPS;
      d.on = true;
      d.p.set(x + (rnd() - 0.5) * 0.6, 0.15, z + (rnd() - 0.5) * 0.6);
      d.v.set((rnd() - 0.5) * 0.4, 2.2 + rnd() * 0.8, (rnd() - 0.5) * 0.4);
    }
  };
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
    // "等"的图标、走掉 / 进场时说的那一句都在游戏层（注意力预算、host.say）
    if (c !== 1) impatient = false;
    if (c === 2) {
      // 后场有积水：底线后的那个人往里站
      members[0].spot = W(DIM.L / 2 + 0.7 - (puddleN > 0 ? 2.6 : 0), 1.2);
    }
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

  /** 后场散着的球（拖垫压过去就推走） */
  const balls = make('tennis-ball', 0);
  balls.name = 'crew:balls';
  balls.position.set(FAR.x, 0, FAR.z);
  scene.add(balls);
  balls.userData.setBalls?.([]);

  /**
   * "刚打完一场"：后场整块起尘（比旁边亮）+ 深的滑步沟 + 一串串脚印 + 球印 + 散一地球，后场的线整条盖土；
   * 场上别处回到正常（没拖过），全场晾干
   */
  const mess = () => {
    const n = st.nx * st.nz;
    for (let k = 0; k < n; k++) {
      const i = k % st.nx;
      const j = Math.floor(k / st.nx);
      const [x, z] = st.center(i, j);
      st.wet[k] = 0;
      if (x > BACK.x0 - 0.2 && x < BACK.x1 + 0.4 && Math.abs(z) <= ZONE.hz + 0.3) {
        st.dust[k] = 0.86 + 0.14 * rnd();
        st.scuff[k] = 0.6 + 0.4 * rnd();
      } else st.dust[k] = 0.3 + 0.18 * rnd();
    }
    st.lines.forEach((l, li) => {
      const t = st.tape[li];
      for (let k = 0; k < t.length; k++) {
        const along = l.a0 + k * 0.18;
        const x = l.kind === 'x' ? l.c : along;
        t[k] = x > BACK.x0 - 0.2 ? 0.9 + 0.1 * rnd() : Math.min(t[k], 0.12);
      }
    });
    // 脚印：后场几串乱走的
    for (let r = 0; r < 7; r++) {
      const pts: V2[] = [];
      let x = BACK.x0 + rnd() * 4.5;
      let z = -5 + rnd() * 10;
      for (let k = 0; k < 6; k++) {
        pts.push([x, z]);
        x += (rnd() - 0.4) * 2.0;
        z += (rnd() - 0.5) * 2.4;
      }
      st.trail(pts, 0.72, 1);
    }
    for (let k = 0; k < 14; k++) st.ballMark(BACK.x0 + rnd() * 5, -5 + rnd() * 10, rnd() - 0.5, rnd() - 0.5, 1);
    // 深的滑步沟：底线前后一道道
    for (let k = 0; k < 7; k++)
      st.slide(DIM.L / 2 - 1.5 + rnd() * 2.5, -5 + rnd() * 10, rnd() - 0.5, rnd() - 0.5, 1.3 + rnd() * 0.8, 1);
    st.dirtyGrid = st.dirtyTape = st.dirtyMarks = true;
    // 散一地球（成簇：底线后两团、网前一点）
    const pts: number[][] = [];
    for (let k = 0; k < 11; k++) {
      const c = k < 5 ? [DIM.L / 2 + 0.8, -3] : k < 9 ? [DIM.L / 2 + 0.4, 3.2] : [BACK.x0 + 0.8, 0.5];
      pts.push([c[0] + (rnd() - 0.5) * 1.6, c[1] + (rnd() - 0.5) * 1.8]);
    }
    balls.userData.setBalls?.(pts);
  };

  const sweepBalls = (x: number, z: number, w: number) => {
    const lx = x - FAR.x;
    const lz = z - FAR.z;
    for (let n = 0; n < 3; n++) {
      const i = balls.userData.nearest?.(lx, lz, w / 2) as number | undefined;
      if (i === undefined || i < 0) return;
      balls.userData.remove?.(i);
    }
  };

  let impatient = false;
  let stompT = 0;
  const lookT = [2.5, 5.5];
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
      } else if (impatient && state.crowd === 1) {
        // 等烦了：原地跺脚、转来转去看场子
        stompT += dt / 2;
        const ph = (stompT + (m === members[0] ? 0 : 0.7)) % 3;
        if (ph < 1.2) pose(m, 'walk', (ph / 1.2) % 1);
        else pose(m, 'idle');
        m.obj.rotation.y = -Math.PI / 2 + Math.sin(stompT * 1.3 + (m === members[0] ? 0 : 2)) * 0.9;
      } else pose(m, 'idle');
      m.obj.userData.update?.(dt);
      // 等着的时候隔一阵探头看看场子（总监在干活，他们在看）
      const i = members.indexOf(m);
      const g = gest[i];
      if (!g.kind && state.crowd === 1 && !impatient && m.after === 'idle' && !m.path.length) {
        lookT[i] -= dt;
        if (lookT[i] <= 0) {
          lookT[i] = 5 + rnd() * 4;
          gesture(i, 'look', 1.8);
        }
      }
      if (g.kind) {
        g.t += dt;
        const head = headOf(m.obj);
        const k = Math.min(1, g.t / g.dur);
        const env = Math.sin(Math.PI * k);
        if (g.kind === 'nod' && head) head.rotation.x = 0.35 * Math.max(0, Math.sin(g.t * 11)) * env;
        if (g.kind === 'shake' && head) head.rotation.y = 0.5 * Math.sin(g.t * 14) * env;
        if (g.kind === 'look') {
          // 身子往场里倾、头探出去
          m.obj.rotation.y = -Math.PI / 2;
          if (head) head.rotation.x = 0.25 * env;
          m.obj.position.x = (m.after === 'idle' ? DOOR_OUT[i][0] : m.obj.position.x) - 0.18 * env;
        }
        if (g.t >= g.dur) {
          g.kind = '';
          if (head) head.rotation.set(0, 0, 0);
        }
      }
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

  return {
    update,
    crowd,
    staff,
    sprinklers,
    spray,
    mess,
    react,
    flash,
    puddles: (n) => {
      // 多了一滩：门外等的会员摇头（不写字；第一次吃亏时游戏层另让老会员说一句）
      if (n > puddleN && state.crowd === 1 && members[0].obj.visible) gesture(0, 'shake', 1.2);
      puddleN = n;
    },
    glint,
    impatient: (on) => {
      impatient = on;
    },
    sweepBalls,
    state,
  };
}

/**
 * 后场（BACK）的状况：几个 0..1 的数（游戏层的 probe 用）。
 *   smooth  拖平：刚拖平 1、正常 0.3、起尘 0
 *   lines   后场这一段的线（底线整条、四条边线的后场那一截）不盖土
 *   damp    湿（wet > 0.3）的面积到 55% 满分
 * 积水另外算（play.ts 的 soak 格子）。
 */
export function backStats(st: ClayState): { smooth: number; lines: number; damp: number } {
  let n = 0;
  let smooth = 0;
  let wet = 0;
  const i0 = Math.max(0, Math.floor((st.hw + BACK.x0) / st.cx));
  const i1 = Math.min(st.nx - 1, Math.ceil((st.hw + BACK.x1) / st.cx));
  const j0 = Math.max(0, Math.floor((st.hd + BACK.z0) / st.cz));
  const j1 = Math.min(st.nz - 1, Math.ceil((st.hd + BACK.z1) / st.cz));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const [x, z] = st.center(i, j);
      if (!inBack(x, z)) continue;
      const k = j * st.nx + i;
      const d = st.dust[k];
      smooth += d < 0.27 ? 1 : d < 0.68 ? 0.3 : 0;
      if (st.wet[k] > 0.3) wet++;
      n++;
    }
  let tn = 0;
  let ts = 0;
  st.lines.forEach((l, li) => {
    const m = Math.ceil((l.a1 - l.a0) / 0.18) + 1;
    for (let k = 0; k < m; k++) {
      const along = l.a0 + k * 0.18;
      const x = l.kind === 'x' ? l.c : along;
      const z = l.kind === 'x' ? along : l.c;
      if (!inBack(x, z)) continue;
      ts += st.tape[li][k];
      tn++;
    }
  });
  return {
    smooth: smooth / Math.max(1, n),
    lines: 1 - ts / Math.max(1, tn),
    damp: Math.min(1, wet / Math.max(1, n) / 0.55),
  };
}

/** 后场每条线那一段的盖土（扫线的计数用：从盖着扫到干净 = 一个单位） */
export function backLineTape(st: ClayState): Record<string, number> {
  const out: Record<string, number> = {};
  st.lines.forEach((l, li) => {
    const m = Math.ceil((l.a1 - l.a0) / 0.18) + 1;
    let s = 0;
    let n = 0;
    for (let k = 0; k < m; k++) {
      const along = l.a0 + k * 0.18;
      const x = l.kind === 'x' ? l.c : along;
      const z = l.kind === 'x' ? along : l.c;
      if (!inBack(x, z)) continue;
      s += st.tape[li][k];
      n++;
    }
    if (n) out[l.id] = s / n;
  });
  return out;
}

/** 后场的线（底线 + 四条边线的后场那一截），按这个顺序数 */
const BACK_LINES = ['baseE', 'sideN', 'singleN', 'singleS', 'sideS'];

/**
 * 夹板纸上的件数（"自己出力的计数"）：后场拖 4 片（两道 × 南北两半，一片 ≈ 2.3 × 6.1 米，拖平的格子到 85% 算一片）、
 * 扫 5 段线（底线 + 四截边线，盖土平均 < 0.15 算一段）。浇水看 damp（游戏层按 READY 算一遍）。
 */
export function backPieces(st: ClayState): { drag: number; dragN: number; line: number; lineN: number } {
  const xm = (BACK.x0 + BACK.x1) / 2;
  const n = [0, 0, 0, 0];
  const ok = [0, 0, 0, 0];
  const i0 = Math.max(0, Math.floor((st.hw + BACK.x0) / st.cx));
  const i1 = Math.min(st.nx - 1, Math.ceil((st.hw + BACK.x1) / st.cx));
  const j0 = Math.max(0, Math.floor((st.hd + BACK.z0) / st.cz));
  const j1 = Math.min(st.nz - 1, Math.ceil((st.hd + BACK.z1) / st.cz));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const [x, z] = st.center(i, j);
      if (!inBack(x, z)) continue;
      const q = (x < xm ? 0 : 1) + (z < 0 ? 0 : 2);
      n[q]++;
      const d = st.dust[j * st.nx + i];
      ok[q] += d < 0.27 ? 1 : d < 0.68 ? 0.3 : 0;
    }
  const drag = n.filter((c, q) => c > 0 && ok[q] / c >= 0.85).length;
  const tape = backLineTape(st);
  const ids = BACK_LINES.filter((id) => id in tape);
  const line = ids.filter((id) => tape[id] < 0.15).length;
  return { drag, dragN: 4, line, lineN: ids.length };
}
