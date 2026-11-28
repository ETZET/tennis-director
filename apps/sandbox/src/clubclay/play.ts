// clubclay 的玩法（stage 3）：总监在远场 outer_2 维护红土，近场照常比赛（life.ts）。走路、按钮、相机、气泡都是 clubsite/play 的；
// 这里只登记这个场景的东西和活，再把它们的结果写进红土场面（assets/clay-court.ts 的 userData.clay）。
//
// 远场的三件活（顺序玩家自己定，每件都有代价）：
//   拖场  拿起拖垫（"拿起 拖垫"）→ 拉着走（drag 姿势，1.1 米/秒）：拖垫按"拖车"跟在绳子后面，走过的格子 → 刚拖平（clay.drag），
//         线上盖一层土，脚印、球印抹掉；后沿扬一点土。放下：拖垫留在原地。
//   扫线  拿起扫线刷（push 姿势推着走，1.3 米/秒）：刷头走过的线段 tapeDust → tape（clay.sweepAt）。拖过的线不扫 = 看不清。
//   浇水  从卷盘拉水管（"拿水管"）：水管跟着人放线（卷盘 follow()，最多 18 米，拉到头走不出去）；按住"浇水" = water 姿势，
//         喷头前一道水珠，落点一圈 → 湿（clay.water）。浇太多（同一处浇透还接着浇）= 积水，干得慢 → "开场延后"；
//         一直不浇、场面干 = 风一吹慢慢起尘（clay.wear）。放下水管：喷头躺在原地；回到卷盘"收水管"。
//   时间：每 0.5 秒 dryStep（浇透到干 DRY_SECONDS 秒）。
// 取舍（玩法准则 2）：总监在远场时近场没人管 —— 水站空了没人换，换边时球员没水喝（life.state.complaints）；
//   走进近场双打线以内 = 打断这一分（life：重发）。场边的"换水桶"要总监自己走过去。
// 顶栏：远场的状况（clay.stats()：拖平 / 线 / 湿 / 起尘 → 一句结论）、近场比分、水站水位。
// 手势示范（INTEG-3，?gesture=1，docs/lab/2026-11-26-stier/integ3.md）：拿着拖垫时手指在远场上画 = 总监沿着画的路拖（trailGesture）；
//   扫线刷沿着线滑 = 沿那条走一段扫；水管按住一块地 = 站着往手指下面浇（够不着才挪），按久了积水（holdGesture）。
//   手指按在远场外 = 照旧按住走。评分、一班的逻辑不变（活还是这几样东西在地上干出来的）。
import * as THREE from 'three';
import { footprint, holdGesture, type Item, type Play, type Shape, trailGesture } from '../clubsite/play';
import { backLineTape, backStats, type ClayCrew, type Crowd, createClayCrew, inBack, ZONE } from './crew';
import type { AssetCtx } from './ctx';
import { BLOCK_SHAPES, DRY_SECONDS, FAR, type Rect, WALK_RECTS } from './layout';
import type { ClayLife } from './life';

/** 远场红土的 API（clay-court.ts 的 userData.clay） */
export interface FarClay {
  drag(x: number, z: number, dirX: number, dirZ: number, width?: number, len?: number): void;
  sweepAt(x: number, z: number, r?: number): void;
  water(x: number, z: number, r: number, amount?: number): void;
  dryStep(dt: number, secondsToDry?: number): void;
  wear(x: number, z: number, r: number, amount: number): void;
  step(x: number, z: number, dirX: number, dirZ: number, side?: number): void;
  at(x: number, z: number): { wet: number; dust: number; state: string };
  stats(): { wet: number; brushed: number; normal: number; dusty: number; tape: Record<string, number> };
  /** ClayState（本地坐标的数组；crew.ts 直接读写，改完设 dirty*） */
  state: unknown;
}

/** 导航的静态挡路：layout 的形状 + 摆好的资产量出来的脚印 */
export function navShapes(objs: Map<string, THREE.Object3D>): { walkable: Shape[]; blocked: Shape[] } {
  const blocked: Shape[] = [...(BLOCK_SHAPES as Shape[])];
  for (const id of ['umpire-chair', 'bench-w', 'bench-e', 'bench-s', 'water-station', 'tool-rack', 'bench-walk']) {
    const o = objs.get(id);
    const r = o ? footprint(o, 0.05) : null;
    if (r) blocked.push(r);
  }
  // 记分牌：只挡两条腿那一条（牌子悬在上面）
  const sb = objs.get('scoreboard');
  if (sb) blocked.push({ a: [sb.position.x - 0.85, sb.position.z], b: [sb.position.x + 0.85, sb.position.z], r: 0.2 });
  return { walkable: WALK_RECTS as Shape[], blocked };
}

const ZONE_HX = ZONE.hx;
const ZONE_HZ = ZONE.hz;
const FAR_RECT: Rect = { x0: FAR.x - FAR.hx, x1: FAR.x + FAR.hx, z0: FAR.z - FAR.hz, z1: FAR.z + FAR.hz };
const onFar = (x: number, z: number) => x > FAR_RECT.x0 && x < FAR_RECT.x1 && z > FAR_RECT.z0 && z < FAR_RECT.z1;

export interface ClayPlay {
  update(dt: number): void;
  /** 远场状况（顶栏、测试） */
  report(): { brushed: number; lines: number; wet: number; dusty: number; puddle: number; status: string };
  /**
   * 游戏层（S1 顶岗）读远场东边的后场（crew.ts 的 BACK）：smooth 拖平、lines 后场的线清楚、damp 湿、puddle 没积水；
   * _work = 总监手里拿着这里的工具（拖垫 / 扫线刷 / 水管）
   */
  probe(): Record<string, number>;
  /** 游戏层改参数（S2 换工具）或叫场景演一段（高峰、员工）：键见 docs/lab/2026-11-26-stier/jobs-grounds.md */
  tune(key: string, value: number): void;
  /** 干完一个单位的活：clay.drag（场内拖满 8 米）、clay.line（后场一段线从盖着扫干净）、clay.water（浇透 5 平方米） */
  onChore(cb: (kind: string, n?: number) => void): void;
  readonly crew: ClayCrew;
}

export function setupClayPlay(o: {
  play: Play;
  objs: Map<string, THREE.Object3D>;
  life: ClayLife;
  far: FarClay;
  near: { step(x: number, z: number, dirX: number, dirZ: number, side?: number): void } | null;
  ctx: AssetCtx;
  scene: THREE.Object3D;
  /** 建一个资产（会员、员工、第二块拖垫）：scene.ts 的 makeAsset */
  make(asset: string, variant: number): THREE.Object3D;
  /** 手势示范（?gesture=1）：手里的工具决定手指在红土上做什么 */
  gesture?: boolean;
}): ClayPlay {
  const { play, objs, life, far, near, ctx, scene } = o;
  // ── 游戏层（S2）能换的参数 ──
  let matW = 2.4;
  let brushR = 0.32;
  let sprayK = 1;
  const choreFns: ((kind: string, n?: number) => void)[] = [];
  const chore = (kind: string) => {
    for (const f of choreFns) f(kind, 1);
  };
  /** 场内（ZONE）拖了多远（米）、浇透了几格：攒够一个单位报一次 */
  let dragDist = 0;
  let soakedCells = 0;
  const DRAG_UNIT = 8;
  /** 浇透了（1）还接着浇到这么多 = 积水 */
  const PUDDLE = 2.2;
  const WATER_UNIT = 5;
  const D = play.director;
  const ud = D.userData;
  const rnd = ctx.rng('clay-play');
  let now = 0;

  // NPC 挡路、总监位置给演出（闯进近场 = 打断）
  play.addBlocker(() => life.people());

  // ── 拖垫：拿起后按"拖车"跟在绳子后面 ──────────────────────────
  const mat = objs.get('drag-mat') as THREE.Object3D;
  const MAT_TOW = 1.75; // 绳头（腰后）到垫子中心的水平距离
  const matItem = play.addItem({
    id: 'drag-mat',
    name: '拖垫',
    obj: mat,
    // 不挂到手上：用一个不存在的道具名（人物手里空着，drag 姿势自己画攥着的绳子），垫子由这里每步摆
    prop: 'drag-mat',
    radius: 2.3,
    carryPose: 'drag',
    carrySpeed: 1.1,
  });
  const matPos = new THREE.Vector3(mat.position.x, 0, mat.position.z);
  let matYaw = mat.rotation.y;
  const lastDrag = matPos.clone();
  let matWasHeld = false;
  const restRope = () => mat.userData.setRopeEnd?.(new THREE.Vector3(-1.95, 0.05, 0.1));
  matItem.place(matPos.x, matPos.z, matYaw);
  restRope();
  const towMat = () => {
    const rp = (ud.ropePoint?.() as THREE.Vector3 | undefined) ?? D.position.clone();
    const dx = rp.x - matPos.x;
    const dz = rp.z - matPos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > MAT_TOW) {
      matPos.x += (dx / d) * (d - MAT_TOW);
      matPos.z += (dz / d) * (d - MAT_TOW);
    }
    matYaw = Math.atan2(dz / d, -dx / d);
    mat.visible = true;
    mat.position.set(matPos.x, 0, matPos.z);
    mat.rotation.set(0, matYaw, 0);
    mat.updateMatrixWorld(true);
    mat.userData.setRopeEnd?.(mat.worldToLocal(rp.clone()));
    // 走过的地方拖平（每挪 5 厘米压一下：方向 = 挪的方向）
    const mx = matPos.x - lastDrag.x;
    const mz = matPos.z - lastDrag.z;
    const md = Math.hypot(mx, mz);
    if (md > 0.05) {
      if (onFar(matPos.x, matPos.z)) {
        // 后沿：垫子中心往后 0.5 米 —— 那儿要是起尘的，扬一小团土
        const bx = matPos.x - (mx / md) * 0.55;
        const bz = matPos.z - (mz / md) * 0.55;
        const dusty = far.at(bx, bz).state === 'dusty';
        far.drag(matPos.x, matPos.z, mx, mz, matW, 1.0);
        crew.sweepBalls(matPos.x, matPos.z, matW);
        if (Math.abs(matPos.x - FAR.x) < ZONE_HX && Math.abs(matPos.z - FAR.z) < ZONE_HZ) {
          dragDist += md;
          while (dragDist >= DRAG_UNIT) {
            dragDist -= DRAG_UNIT;
            chore('clay.drag');
          }
        }
        if (dusty && rnd() < 0.35) life.puff(new THREE.Vector3(bx + (rnd() - 0.5) * 1.8, 0, bz), 0.2, 1);
      }
      lastDrag.copy(matPos);
    }
  };

  // ── 扫线刷 ──────────────────────────────────────────────
  const brush = objs.get('line-brush') as THREE.Object3D;
  const brushItem = play.addItem({
    id: 'line-brush',
    name: '扫线刷',
    obj: brush,
    radius: 1.3,
    carryPose: 'push',
    carrySpeed: 1.3,
  });
  brushItem.place(brush.position.x, brush.position.z, brush.rotation.y);
  const lastBrush = new THREE.Vector3();

  // ── 水管：喷头是拿得起的东西，水管跟着人放线 ──────────────────
  const reel = objs.get('hose-reel') as THREE.Object3D;
  const nozzle = reel.userData.nozzle as THREE.Object3D;
  const reelAt = reel.position.clone();
  let watering = false;
  const hoseItem: Item = play.addItem({
    id: 'hose',
    name: '水管',
    obj: nozzle,
    grip: nozzle.userData.grip,
    radius: 1.1,
    carrySpeed: 2.2,
    use: {
      label: '浇水',
      pose: 'water',
      holdSpeed: 0.8,
      onHold: () => {
        watering = true;
        return true;
      },
      onRelease: () => {
        watering = false;
      },
    },
  });
  // 地上的喷头（还挂在卷盘下面，躺在水管尽头）：走近 "拿水管"
  const nozzleWorld = () => nozzle.getWorldPosition(new THREE.Vector3());
  play.add({
    id: 'hose-pick',
    at: nozzleWorld,
    radius: 1.1,
    pickLabel: '拿水管',
    canPickUp: (s) => !s.held && hoseItem.where !== 'held',
    onPickUp: (p) => p.give(hoseItem),
  });
  // 卷盘：拿着水管走回来 = 收水管（喷头挂回卷盘、水管卷回去）；空手时水管铺在外面也能直接收
  const reelIn = () => {
    reel.userData.reelIn?.();
  };
  play.add({
    id: 'hose-reel',
    at: () => reelAt.clone().setY(0.6),
    radius: 1.5,
    accepts: (it) => it.id === 'hose',
    putLabel: '收水管',
    onPutDown: (it) => {
      it.stow(reel, new THREE.Vector3(0, 0, 0));
      reelIn();
      play.toast('水管收好了');
    },
    pickLabel: () => ((reel.userData.length as number) > 2.5 && hoseItem.where !== 'held' ? '收水管' : ''),
    canPickUp: (s) => !s.held && hoseItem.where !== 'held' && (reel.userData.length as number) > 2.5,
    onPickUp: () => {
      reelIn();
      play.toast('水管收好了');
    },
  });
  // 拉到头：拿着水管时，离卷盘 17 米外有一圈挡路的圆（水管放满 18 米，留一米从卷盘落到地上）
  const ring: { x: number; z: number; r: number }[] = [];
  const buildRing = (R: number) => {
    ring.length = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.9 / R)
      ring.push({ x: reelAt.x + Math.cos(a) * R, z: reelAt.z + Math.sin(a) * R, r: 0.5 });
  };
  buildRing(17);
  play.addBlocker(() => (hoseItem.where === 'held' ? ring : null));
  let tautSaid = -10;

  // ── 手势示范（?gesture=1）：手指在远场上（含场边 1.5 米）= 工具的手势；按在别处 = 照旧按住走 ──
  /** 水管：手指下面那块地（按着时）；null = 没按 */
  let aim: THREE.Vector3 | null = null;
  if (o.gesture) {
    const onPad = (x: number, z: number) =>
      x > FAR_RECT.x0 - 1.5 && x < FAR_RECT.x1 + 1.5 && z > FAR_RECT.z0 - 1.5 && z < FAR_RECT.z1 + 1.5;
    play.toolGesture('drag-mat', trailGesture(play, { where: onPad }));
    // 刷头推在身前 ≈ 1.5 米（push 姿势）：总监走在手指画的线后面，刷头正好扫手指滑过的那一段
    play.toolGesture('line-brush', trailGesture(play, { where: onPad, lead: 1.5 }));
    play.toolGesture(
      'hose',
      holdGesture(play, {
        where: onPad,
        reach: 4.2,
        aim: (p) => {
          aim = p ? p.clone() : null;
        },
        onStart: () => play.useHeld(true),
        onEnd: () => play.useHeld(false),
      }),
    );
  }

  // 浇水的水珠：小方块，从喷口沿喷的方向射出去、落到地上就没了
  const DROPS = 60;
  const dropMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(ctx.texel * 1.2, ctx.texel * 1.2, ctx.texel * 1.2),
    ctx.mat('foam', { noShadowReceive: true, bands: [-2, -1] }),
    DROPS,
  );
  dropMesh.layers.set(ctx.layers.FX);
  dropMesh.castShadow = false;
  dropMesh.frustumCulled = false;
  scene.add(dropMesh);
  const drops = Array.from({ length: DROPS }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  let dropNext = 0;
  let dropAcc = 0;
  const m4 = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // ── 浇了多少（1 米一格）：1 = 浇透；> 1 = 还在接着浇 = 积水（干得慢）──
  const SX = Math.ceil(FAR.hx * 2);
  const SZ = Math.ceil(FAR.hz * 2);
  const soak = new Float32Array(SX * SZ);
  const soakAt = (x: number, z: number) => {
    const i = Math.floor(x - FAR_RECT.x0);
    const j = Math.floor(z - FAR_RECT.z0);
    return i >= 0 && j >= 0 && i < SX && j < SZ ? j * SX + i : -1;
  };
  // 开局：layout 里西半场浇过的那一块（clay-court 预设）当成刚好浇透
  for (let j = 0; j < SZ; j++)
    for (let i = 0; i < SX; i++) soak[j * SX + i] = far.at(FAR_RECT.x0 + i + 0.5, FAR_RECT.z0 + j + 0.5).wet;
  const waterAt = (x: number, z: number, dt: number) => {
    if (!onFar(x, z)) return;
    const R = 1.05 * sprayK;
    const SPAN = Math.ceil(2 * sprayK);
    let peak = 0;
    for (let dz = -SPAN; dz <= SPAN; dz++)
      for (let dx = -SPAN; dx <= SPAN; dx++) {
        const k = soakAt(x + dx, z + dz);
        if (k < 0) continue;
        const cx = FAR_RECT.x0 + (k % SX) + 0.5;
        const cz = FAR_RECT.z0 + Math.floor(k / SX) + 0.5;
        const f = Math.max(0, 1 - Math.hypot(cx - x, cz - z) / (1.7 * sprayK));
        const was = soak[k];
        // 喷头换大了：同样的水洒在更大的一圈上（每格慢一点），扇形喷头不会更容易积水
        soak[k] = Math.min(3, soak[k] + (1.1 / (sprayK * sprayK)) * dt * f);
        if (was < 0.6 && soak[k] >= 0.6) {
          soakedCells++;
          while (soakedCells >= WATER_UNIT) {
            soakedCells -= WATER_UNIT;
            chore('clay.water');
          }
        }
        if (dx === 0 && dz === 0) peak = soak[k];
      }
    // 喷着的地方就是湿的（湿多少不看停留多久：停留只管积水）
    far.water(x, z, R, Math.min(1, 0.6 + peak));
  };

  // ── 地上的脚印（远场、近场：走路时每一步）──
  let stepAcc = 0;
  let stepSide = 1;
  const lastPos = D.position.clone();

  // ── 状况 ──
  let dryAcc = 0;
  let windAcc = 0;
  let rep = { brushed: 0, lines: 0, wet: 0, dusty: 0, puddle: 0, status: '' };
  /** 每条线上一次的盖土：从盖着（> 0.3）扫到干净（< 0.08）= 扫完一条 */
  const lineWas: Record<string, number> = {};
  const report = () => {
    const s = far.stats();
    for (const [id, v] of Object.entries(backLineTape(far.state as never))) {
      if ((lineWas[id] ?? 0) > 0.3 && v < 0.08) chore('clay.line');
      if (v > 0.3 || v < 0.08 || lineWas[id] === undefined) lineWas[id] = v;
    }
    const t = Object.values(s.tape);
    const lines = 1 - t.reduce((a, b) => a + b, 0) / Math.max(1, t.length);
    let puddle = 0;
    let maxSoak = 0;
    for (const v of soak) {
      if (v > PUDDLE) puddle++;
      maxSoak = Math.max(maxSoak, v);
    }
    const puddleK = puddle / soak.length;
    let status: string;
    if (puddleK > 0.02) status = `积水 等 ${Math.ceil(Math.max(0, maxSoak - 1.6) * DRY_SECONDS)} 秒`;
    else if (s.dusty > 0.2) status = '起尘';
    else if (s.brushed + s.wet < 0.6) status = '没拖完';
    else if (lines < 0.8) status = '线不清';
    else if (s.wet < 0.05) status = '太干';
    else status = '能开场 ✓';
    rep = { brushed: s.brushed, lines, wet: s.wet, dusty: s.dusty, puddle: puddleK, status };
    return rep;
  };
  const pct = (k: number) => `${Math.round(k * 100)}%`;
  const showStats = () => {
    const r = report();
    play.stat('far', '远场', r.status);
    play.stat('clay', '拖·线·湿', `${pct(r.brushed + r.wet * 0.5)} ${pct(r.lines)} ${pct(r.wet)}`);
    const lvl = life.state.water;
    play.stat('water', '水站', lvl <= 0.01 ? '空！' : pct(lvl));
  };
  showStats();
  let statAcc = 0;

  // ── 水站：换满桶（总监自己走过去）──
  const station = objs.get('water-station');
  if (station)
    play.add({
      id: 'water-jug',
      at: () => station.position.clone().setY(0.9),
      radius: 1.4,
      label: (s) => (!s.held && life.state.water < 0.99 ? '换水桶' : ''),
      canUse: (s) => !s.held && life.state.water < 0.99,
      onUse: (p) =>
        p.busy({
          name: 'jug',
          dur: 1.8,
          pose: 'pickup',
          face: [station.position.x, station.position.z],
          mid: () => {
            life.refillWater();
            showStats();
          },
          end: () => p.toast('水桶换满了'),
        }),
    });

  // 演出的气泡 → play 的气泡（同一个人一个）
  const shown = new Set<string>();

  // ── 游戏层的人和东西（约场的会员、员工、喷灌）──
  const crew = createClayCrew({ play, far, ctx, scene, make: o.make });

  const update = (dt: number) => {
    now += dt;
    const s = play.state();
    life.setDirector(D.position);

    // 拖垫
    const matHeld = matItem.where === 'held';
    if (matHeld) {
      if (!matWasHeld) {
        matPos.set(mat.position.x, 0, mat.position.z);
        lastDrag.copy(matPos);
      }
      towMat();
    } else if (matWasHeld || (matItem.where === 'ground' && mat.position.distanceTo(matPos) > 0.01)) {
      // 放下（不管是按"放下"还是换了别的东西）：垫子留在刚才拖着的地方
      matItem.place(matPos.x, matPos.z, matYaw);
      restRope();
    }
    matWasHeld = matHeld;

    // 扫线：刷头贴地走过的线段扫干净
    if (brushItem.where === 'held' && s.speed > 0.1) {
      const tip = ud.toolTip?.() as THREE.Vector3 | null;
      if (tip && tip.y < 0.25 && tip.distanceTo(lastBrush) > 0.04) {
        far.sweepAt(tip.x, tip.z, brushR);
        lastBrush.copy(tip);
        if (rnd() < 0.08) life.puff(new THREE.Vector3(tip.x, 0, tip.z), 0.12, 1);
      }
    }

    // 水管
    if (hoseItem.where === 'held') {
      const r = reel.userData.follow?.() as { length: number; taut: boolean } | undefined;
      if (r?.taut && now - tautSaid > 3) {
        tautSaid = now;
        play.say(D, '水管到头了', 1.6);
      }
    } else if (hoseItem.where === 'ground') {
      // 随手放下：喷头挂回卷盘下面（不能直接拿：走近 "拿水管"），水管铺到放下的地方
      const wp = nozzleWorld();
      reel.updateMatrixWorld(true);
      hoseItem.stow(reel, reel.worldToLocal(wp));
      reel.userData.follow?.();
      watering = false;
    }
    if (watering && hoseItem.where === 'held') {
      const tip = (ud.nozzle?.() as THREE.Vector3 | undefined) ?? D.position.clone().setY(0.9);
      const dir = ((ud.nozzleDir?.() as THREE.Vector3 | undefined) ?? new THREE.Vector3(0, -0.5, 1)).clone();
      const h = Math.hypot(dir.x, dir.z) || 1;
      let reachK = 1;
      let land = new THREE.Vector3(tip.x + (dir.x / h) * 2.1, 0, tip.z + (dir.z / h) * 2.1);
      if (aim) {
        // 手势：往手指下面浇（站着转身对准；0.8…4.6 米以内落在手指下面，近了 / 远了落在那个方向上夹住的地方）
        const ax = aim.x - D.position.x;
        const az = aim.z - D.position.z;
        const ad = Math.hypot(ax, az);
        if (play.pathLeft() === 0 && ad > 0.3) play.face(aim.x, aim.z);
        const L = THREE.MathUtils.clamp(ad, 0.8, 4.6);
        if (ad > 1e-3) land = new THREE.Vector3(D.position.x + (ax / ad) * L, 0, D.position.z + (az / ad) * L);
        const tl = Math.hypot(land.x - tip.x, land.z - tip.z);
        reachK = THREE.MathUtils.clamp(tl / 2.1, 0.35, 2.2);
      }
      waterAt(land.x, land.z, dt);
      dropAcc += dt * 70;
      while (dropAcc > 1) {
        dropAcc--;
        const d = drops[dropNext];
        dropNext = (dropNext + 1) % DROPS;
        d.on = true;
        d.p.copy(tip);
        const sp = (3.6 + rnd() * 1.4) * reachK;
        d.v.set((dir.x / h) * sp + (rnd() - 0.5) * 0.8, 1.2 + rnd() * 0.8, (dir.z / h) * sp + (rnd() - 0.5) * 0.8);
      }
    } else dropAcc = 0;
    drops.forEach((d, i) => {
      if (d.on) {
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y < 0.04) d.on = false;
      }
      if (d.on) m4.makeTranslation(d.p.x, d.p.y, d.p.z);
      dropMesh.setMatrixAt(i, d.on ? m4 : zero);
    });
    dropMesh.instanceMatrix.needsUpdate = true;

    // 脚印：空手 / 拿扫线刷走路时每一步一个（拖垫自己会抹掉）
    const mv = Math.hypot(D.position.x - lastPos.x, D.position.z - lastPos.z);
    if (mv > 0 && mv < 0.5 && !matHeld) {
      stepAcc += mv;
      if (stepAcc > 0.62) {
        stepAcc = 0;
        const dx = D.position.x - lastPos.x;
        const dz = D.position.z - lastPos.z;
        if (onFar(D.position.x, D.position.z)) far.step(D.position.x, D.position.z, dx, dz, stepSide);
        else near?.step(D.position.x, D.position.z, dx, dz, stepSide);
        stepSide = -stepSide;
      }
    }
    lastPos.copy(D.position);

    // 晾干、积水慢慢退；一直干着 → 风把场面吹得起尘
    dryAcc += dt;
    if (dryAcc >= 0.5) {
      far.dryStep(dryAcc, DRY_SECONDS);
      const k = dryAcc / DRY_SECONDS;
      for (let i = 0; i < soak.length; i++) if (soak[i] > 0) soak[i] = Math.max(0, soak[i] - k);
      dryAcc = 0;
    }
    windAcc += dt;
    if (windAcc >= 2) {
      windAcc = 0;
      if (rep.wet < 0.06) {
        for (let k = 0; k < 4; k++) {
          const x = FAR_RECT.x0 + 1 + rnd() * (FAR.hx * 2 - 2);
          const z = FAR_RECT.z0 + 1 + rnd() * (FAR.hz * 2 - 2);
          if (soak[soakAt(x, z)] > 0.3) continue;
          far.wear(x, z, 1.4, 0.07);
          if (k < 2) life.puff(new THREE.Vector3(x, 0, z), 0.3, 2);
        }
      }
    }

    // 气泡
    const seen = new Set<string>();
    for (const b of life.bubbles()) {
      const key = `life:${b.who}`;
      seen.add(key);
      play.bubble(key, b.obj, b.text, b.dy);
    }
    for (const k of shown) if (!seen.has(k)) play.bubble(k, null);
    shown.clear();
    for (const k of seen) shown.add(k);

    statAcc += dt;
    if (statAcc > 0.5) {
      statAcc = 0;
      showStats();
      syncPuddles();
    }
    crew.update(dt);
  };

  /** 后场里积水的格子（1 米一格，浇透了还接着浇 > 1.6） */
  const backPuddle = () => {
    let n = 0;
    let p = 0;
    for (let k = 0; k < soak.length; k++) {
      const x = FAR_RECT.x0 + (k % SX) + 0.5 - FAR.x;
      const z = FAR_RECT.z0 + Math.floor(k / SX) + 0.5 - FAR.z;
      if (!inBack(x, z)) continue;
      n++;
      if (soak[k] > PUDDLE) p++;
    }
    return { n, p };
  };
  let puddleWas = 0;
  // 积水看得见：积水的格子上一片亮的水（反光），不写字
  const PUD_N = 24;
  // 一格一片扁的不规则圆（相邻的几片叠成一滩），上面一道细的天光
  const pudMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.015, 9),
    ctx.mat('water' as never, { noShadowReceive: true, bands: [-2, -1] }),
    PUD_N,
  );
  const glintMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.34, 0.016, 0.06),
    ctx.mat('foam', { noShadowReceive: true, bands: [-2, -1] }),
    PUD_N,
  );
  for (const m of [pudMesh, glintMesh]) {
    m.castShadow = false;
    m.frustumCulled = false;
    m.name = 'clay:puddles';
    scene.add(m);
  }
  const pudP = new THREE.Vector3();
  const pudQ = new THREE.Quaternion();
  const pudS = new THREE.Vector3();
  const pudE = new THREE.Euler();
  const showPuddles = () => {
    let n = 0;
    for (let k = 0; k < soak.length && n < PUD_N; k++) {
      if (soak[k] <= PUDDLE) continue;
      const x = FAR_RECT.x0 + (k % SX) + 0.5;
      const z = FAR_RECT.z0 + Math.floor(k / SX) + 0.5;
      // 每格的形状固定（按格子号算，不用随机流：画面每次重摆都一样）
      const h1 = Math.sin(k * 12.9898) * 43758.5453;
      const h = h1 - Math.floor(h1);
      pudE.set(0, h * Math.PI, 0);
      pudQ.setFromEuler(pudE);
      pudS.set(0.8 + 0.45 * h, 1, 0.65 + 0.4 * (1 - h));
      pudP.set(x + (h - 0.5) * 0.3, 0.018, z + (0.5 - h) * 0.25);
      pudMesh.setMatrixAt(n, m4.compose(pudP, pudQ, pudS));
      pudE.set(0, -0.5, 0);
      pudQ.setFromEuler(pudE);
      pudS.set(1, 1, 1);
      pudP.set(x - 0.2 + h * 0.2, 0.03, z - 0.18);
      glintMesh.setMatrixAt(n, m4.compose(pudP, pudQ, pudS));
      n++;
    }
    for (let i = n; i < PUD_N; i++) {
      pudMesh.setMatrixAt(i, zero);
      glintMesh.setMatrixAt(i, zero);
    }
    pudMesh.instanceMatrix.needsUpdate = true;
    glintMesh.instanceMatrix.needsUpdate = true;
  };
  showPuddles();
  const syncPuddles = (n = backPuddle().p) => {
    if (n === puddleWas) return;
    puddleWas = n;
    crew.puddles(n);
    showPuddles();
  };
  /** 这一样到线了：后场剩下的零碎一下子收齐（0 拖平 · 1 线 · 2 湿），闪一下，门外的会员点头 */
  const settle = (which: number) => {
    const st = far.state as {
      nx: number;
      nz: number;
      cx: number;
      cz: number;
      hw: number;
      hd: number;
      dust: Float32Array;
      wet: Float32Array;
      scuff: Float32Array;
      tape: Float32Array[];
      lines: { kind: string; c: number; a0: number; a1: number }[];
      dirtyGrid: boolean;
      dirtyTape: boolean;
    };
    if (which === 1) {
      st.lines.forEach((l, li) => {
        const m = Math.ceil((l.a1 - l.a0) / 0.18) + 1;
        for (let k = 0; k < m; k++) {
          const along = l.a0 + k * 0.18;
          if (inBack(l.kind === 'x' ? l.c : along, l.kind === 'x' ? along : l.c)) st.tape[li][k] = 0;
        }
      });
      st.dirtyTape = true;
    } else {
      for (let j = 0; j < st.nz; j++)
        for (let i = 0; i < st.nx; i++) {
          const x = -st.hw + (i + 0.5) * st.cx;
          const z = -st.hd + (j + 0.5) * st.cz;
          if (!inBack(x, z)) continue;
          const k = j * st.nx + i;
          if (which === 0) {
            st.dust[k] = 0;
            st.scuff[k] = 0;
          } else st.wet[k] = Math.max(st.wet[k], 0.8);
        }
      st.dirtyGrid = true;
    }
    crew.flash();
    crew.react(1);
  };
  const probe = (): Record<string, number> => {
    const b = backStats(far.state as never);
    const pd = backPuddle();
    // 积水：一格积水扣一成（后场 ≈ 55 格；拐弯处站着多浇一两格还过得去，站着不动浇就不行）
    const puddle = Math.max(0, 1 - pd.p * 0.1);
    syncPuddles(pd.p);
    const work = matItem.where === 'held' || brushItem.where === 'held' || hoseItem.where === 'held';
    return {
      smooth: b.smooth,
      lines: b.lines,
      damp: b.damp,
      puddle,
      _work: work ? 1 : 0,
    };
  };

  const tune = (key: string, v: number) => {
    switch (key) {
      case 'clay.matWidth':
        matW = v;
        mat.scale.set(1, 1, v / 2.4);
        break;
      case 'clay.dragSpeed':
        (matItem.spec as { carrySpeed?: number }).carrySpeed = v;
        break;
      case 'clay.brushR':
        brushR = v;
        brush.scale.setScalar(Math.min(1.6, 0.6 + (v / 0.32) * 0.4));
        break;
      case 'clay.brushSpeed':
        (brushItem.spec as { carrySpeed?: number }).carrySpeed = v;
        break;
      case 'clay.hoseLen':
        reel.userData.setMaxLen?.(v);
        buildRing(v - 1);
        break;
      case 'clay.waterSpeed':
        (hoseItem.spec.use as { holdSpeed?: number }).holdSpeed = v;
        break;
      case 'clay.sprayK':
        sprayK = v;
        break;
      case 'clay.sprinklers':
        crew.sprinklers(v);
        break;
      case 'clay.spray':
        if (v) crew.spray();
        break;
      case 'clay.mess':
        if (v) {
          crew.mess();
          // 上一场收工时水管卷回去了：喷头挂在卷盘下面
          if (hoseItem.where !== 'held') reelIn();
          soak.fill(0);
          showPuddles();
          dragDist = 0;
          for (const k of Object.keys(lineWas)) delete lineWas[k];
          report();
        }
        break;
      case 'clay.crowd':
        crew.crowd(v as Crowd);
        break;
      case 'clay.staff':
        crew.staff(v as 0 | 1 | 2);
        break;
      case 'clay.settle':
        settle(v);
        break;
      case 'clay.react':
        crew.react(v);
        break;
      case 'clay.hint': {
        // 卡住了：那件工具上冒一小簇亮点（0 拖垫 · 1 扫线刷 · 2 卷盘上的喷头），不带字
        const at = v === 1 ? brush.position : v === 2 ? nozzleWorld() : mat.position;
        crew.glint(at.x, at.z);
        break;
      }
      case 'clay.impatient':
        crew.impatient(v > 0);
        break;
    }
  };

  return {
    update,
    report: () => rep,
    probe,
    tune,
    onChore: (cb) => {
      choreFns.push(cb);
    },
    crew,
  };
}
