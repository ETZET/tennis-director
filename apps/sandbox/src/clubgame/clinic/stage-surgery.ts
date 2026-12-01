// 手术室 · 手术小 demo（STAGES，docs/lab/2026-12-01-clinic-demo/stages.md；clinic.md 第 11 节第 4 条"先做一个手的小 demo"）。
// 手术台从上往下看：他躺着（头在上面、戴手术帽），身上盖着绿布，中间开一个口子，里面粉的肉、几根一跳一跳的血管，卡着一样东西。
// 头上一台监视器：心电线、心跳数、一条心跳条。总监的手捏着镊子从右下伸进来。
//
// 怎么做（一根手指，按住不放；卡着几样就来几回）：
//   1. 镊子尖（在手指上面一点，手指不挡着）落到东西上，停一下 = 夹住（镊子合上）。东西每跳一下心就挪一点：要趁两下心跳之间夹。
//   2. 夹住以后往外拉：头 5 厘米还卡着，要慢；**心跳的那一下手要停住**（那一下在拉 = 扯到了，东西掉回去、出血、条往下掉）；拉太快也会滑掉。
//   3. 拉出口子、放进左下的弯盘 = 取出来一样。都取出来 = 完。
// 碰到血管 = 出血（红点、条往下掉得快）。条一直在慢慢掉（麻药的时间），掉光 = 失败；条越低心跳越快、东西挪得越远，越难。
// 失败的后果由调用方定，这里只报结果。卡着三样：熟练的十几秒，手生的半分钟。
//
// 看到的东西从参数来：卡着的是什么（thing / things，make 给一个 3D 东西；不给 = 占位的球 / 哨子 / 小人）。监视器左上一排小方块 = 还剩几样（机器上的计数）。
import * as THREE from 'three';
import { makePortrait } from '../../clubsite/portrait';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, noCast, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import type { AssetCtx } from '../../clubvista/ctx';
import { lookOf } from '../portrait';
import { canvasScreen, makeTweezers, mountHand, pixFontReady, pixText } from './hands';
import type { StageDeps } from './stages';

export const SURGERY_TXT = { title: '手术' };

export interface SurgeryThing {
  /** 占位的形状 */
  shape?: 'ball' | 'whistle' | 'figure';
  /** 自己建一个（约 4～7 厘米；原点在东西中心） */
  make?(ctx: AssetCtx): THREE.Object3D;
}

export interface SurgeryResult {
  ok: boolean;
  /** 剩下的心跳条（0..1） */
  hp: number;
  sec: number;
  /** 碰到血管几次、东西滑掉几次 */
  bleeds: number;
  slips: number;
}

export interface SurgeryOpts {
  who: string | null;
  name: string;
  /** 卡着的一样东西 */
  thing?: SurgeryThing;
  /** 卡着的好几样（给了就不看 thing）：一次夹一样，都放进弯盘才算完 */
  things?: SurgeryThing[];
  /** 难度 0..1（默认 0.5）：心跳快慢、东西挪多远、条掉多快 */
  hard?: number;
  /** 结束（取出来了 / 条掉光了）；随后这一幕收起，close 的 data 也是它 */
  done?(r: SurgeryResult): void;
}

const TABLE_Y = 0.9;
/** 口子：中心 (0, z0)、宽 OW（x）× 深 OD（z） */
const OZ = 0.14;
const OW = 0.42;
const OD = 0.3;
/** 布面的高度、口子里肉的高度 */
const TOP_Y = TABLE_Y + 0.3;
const IN_Y = TABLE_Y + 0.22;
const CW = 168;
const CH = 120;
/** 弯盘（东西放进去的地方） */
const DISH = new THREE.Vector3(-0.22, TABLE_Y + 0.42, 0.78);

function thingMesh(ctx: AssetCtx, t: SurgeryThing): THREE.Object3D {
  if (t.make) return t.make(ctx);
  const k = sk(ctx);
  if (t.shape === 'whistle') {
    const m = k.m('metal', [0xf4f6fc, 0xb8c0d8, 0x5a6090], ROUND);
    k.geo(m, new THREE.BoxGeometry(0.05, 0.022, 0.024).translate(-0.01, 0, 0));
    k.geo(m, new THREE.CylinderGeometry(0.02, 0.02, 0.026, 12).rotateX(Math.PI / 2).translate(0.018, 0, 0));
    k.geo(k.m('ironwork', COL.black, ROUND), new THREE.TorusGeometry(0.01, 0.003, 4, 10).translate(-0.04, 0.012, 0));
  } else if (t.shape === 'figure') {
    const shirt = k.m('clothWhite', COL.white, ROUND);
    const black = k.m('ironwork', COL.black, ROUND);
    k.geo(k.m('clothTeal', COL.skin, ROUND), new THREE.SphereGeometry(0.012, 8, 6).translate(0, 0.03, 0));
    k.geo(black, new THREE.CylinderGeometry(0.013, 0.013, 0.006, 8).translate(0, 0.043, 0));
    for (let i = 0; i < 4; i++)
      k.geo(i % 2 ? black : shirt, new THREE.BoxGeometry(0.026, 0.008, 0.016).translate(0, 0.012 - i * 0.008, 0));
    k.geo(black, new THREE.BoxGeometry(0.008, 0.022, 0.01).translate(-0.007, -0.03, 0));
    k.geo(black, new THREE.BoxGeometry(0.008, 0.022, 0.01).translate(0.007, -0.03, 0));
  } else {
    k.geo(k.m('clothTeal', COL.lime, ROUND), new THREE.SphereGeometry(0.03, 14, 10));
    const seam = k.m('clothWhite', [0xfff8ea, 0xf0e8dc, 0xa8a4c0], ROUND);
    k.geo(seam, new THREE.TorusGeometry(0.03, 0.003, 4, 20, Math.PI).rotateY(0.5).translate(0.012, 0, 0));
    k.geo(
      seam,
      new THREE.TorusGeometry(0.03, 0.003, 4, 20, Math.PI).rotateY(0.5).rotateZ(Math.PI).translate(-0.012, 0, 0),
    );
  }
  return k.done('surgery-thing');
}

export function surgeryStage(d: StageDeps, o: SurgeryOpts): StageSpec {
  const hard = Math.max(0, Math.min(1, o.hard ?? 0.5));
  const PITCH = 1.2;
  return {
    f: 'clinic',
    title: SURGERY_TXT.title,
    bg: 0x2a3e4e,
    view: { target: [0, TABLE_Y, 0.02], meters: 1.0, pitch: PITCH },
    build(s) {
      const ctx = d.ctx;
      void pixFontReady();
      // 灯从正上方偏左打下来（无影灯）：影子短
      s.light.position.set(-1.5, 9, 2);
      s.light.target.position.set(0, TABLE_Y, 0);

      // ── 地、台、布 ──
      {
        const k = sk(ctx);
        // 手术室的地：青绿的大块地砖
        k.box(k.m('stucco', [0x7ac8b8, 0x5aa8a4, 0x306a7a], { ...TOP, edge: 0.1 }), 4, 0.02, 4, 0, -0.02, 0);
        for (let i = -4; i <= 4; i++) {
          k.box(k.m('ironwork', [0x6ab8a8, 0x4a98a0, 0x2a5a70], TOP), 0.01, 0.022, 4, i * 0.4, -0.02, 0);
          k.box(k.m('ironwork', [0x6ab8a8, 0x4a98a0, 0x2a5a70], TOP), 4, 0.022, 0.01, 0, -0.02, i * 0.4);
        }
        // 手术台：钢台面 + 一圈边
        const steel = k.m('metal', [0xe0e6f0, 0xb0b8cc, 0x5a6088], TOP);
        k.box(steel, 0.86, 0.06, 2.4, 0, TABLE_Y - 0.06, 0.2);
        k.box(k.m('metal', COL.steel, FACE), 0.88, 0.04, 2.42, 0, TABLE_Y - 0.1, 0.2);
        // 器械台（架在他腿上方的托盘，左下）：托盘、绿巾、几样器械；弯盘放在托盘左边
        const ty = DISH.y - 0.03;
        k.box(k.m('metal', [0xd0d8e8, 0xa0a8c0, 0x50587e], TOP), 0.56, 0.02, 0.3, -0.12, ty - 0.02, 0.8);
        k.box(k.m('clothTeal', [0x8ad8c0, 0x5ab0a8, 0x2e6a7a], TOP), 0.54, 0.006, 0.28, -0.12, ty, 0.8);
        const tool = k.m('metal', [0xf4f6fc, 0xb8c0d8, 0x5a6090], ROUND);
        k.geo(tool, new THREE.BoxGeometry(0.012, 0.008, 0.18).rotateY(0.1).translate(0.04, ty + 0.01, 0.8));
        k.geo(tool, new THREE.BoxGeometry(0.01, 0.008, 0.16).rotateY(-0.08).translate(0.09, ty + 0.01, 0.8));
        k.geo(
          k.m('clothBlue', COL.blue, ROUND),
          new THREE.BoxGeometry(0.018, 0.012, 0.07).rotateY(0.1).translate(0.035, ty + 0.012, 0.87),
        );
        k.geo(tool, new THREE.TorusGeometry(0.016, 0.004, 4, 10).rotateX(Math.PI / 2).translate(0.13, ty + 0.01, 0.88));
        k.geo(
          tool,
          new THREE.TorusGeometry(0.016, 0.004, 4, 10).rotateX(Math.PI / 2).translate(0.165, ty + 0.01, 0.88),
        );
        k.geo(tool, new THREE.BoxGeometry(0.008, 0.008, 0.12).translate(0.15, ty + 0.01, 0.8));
        const g = k.done('surgery-room');
        g.traverse((m) => {
          m.castShadow = false;
        });
        s.root.add(g);
      }
      // 弯盘（肾形的钢盘：一个扁的椭圆碗）
      const dish = new THREE.Group();
      dish.name = 'dish';
      dish.position.copy(DISH);
      {
        const k = sk(ctx);
        const steel = k.m('metal', [0xf4f6fc, 0xc0c8dc, 0x5a6090], ROUND);
        k.geo(steel, new THREE.CylinderGeometry(0.1, 0.085, 0.035, 18, 1, true).scale(1.3, 1, 0.8));
        k.geo(
          k.m('metal', [0xd8dee8, 0xa8b0c4, 0x4a5078], TOP),
          new THREE.CylinderGeometry(0.084, 0.084, 0.004, 18).scale(1.3, 1, 0.8).translate(0, -0.016, 0),
        );
        k.geo(
          steel,
          new THREE.TorusGeometry(0.1, 0.006, 4, 22)
            .rotateX(Math.PI / 2)
            .scale(1.3, 1, 0.8)
            .translate(0, 0.018, 0),
        );
        dish.add(k.done('dish'));
      }
      s.root.add(dish);

      // 他：躺着，只露出头（脸朝上、戴手术帽），身子在布底下。人像整个建出来（表情、眨眼照走），只把头摘下来摆在台子上
      const look = { ...lookOf(o.who), hat: undefined };
      const p = makePortrait(ctx, look, { expr: 'blank' });
      p.root.visible = false;
      s.root.add(p.root);
      const headHold = new THREE.Group();
      headHold.name = 'patient-head';
      headHold.rotation.x = -Math.PI / 2;
      headHold.scale.setScalar(0.74);
      headHold.position.set(0, TABLE_Y + 0.1, -0.3);
      s.root.add(headHold);
      const headG = p.rig.headG;
      headG.removeFromParent();
      headG.position.set(0, 0, 0);
      headHold.add(headG);
      {
        const k = sk(ctx);
        // 手术帽：一个浅青的扁帽盖在头顶（头后面一截）
        k.geo(
          k.m('clothTeal', [0x9ae0d8, 0x6ab8b8, 0x34688a], ROUND),
          new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.8, 1.1),
        );
        const cap = k.done('cap');
        headG.add(cap);
        cap.position.set(0, 0.15, -0.03);
        cap.rotation.x = -0.35;
        // 枕头
        const k2 = sk(ctx);
        k2.box(k2.m('clothWhite', COL.white, TOP), 0.42, 0.05, 0.3, 0, TABLE_Y - 0.01, -0.5);
        s.root.add(k2.done('pillow'));
      }
      // 布：绿的，口子四边各一块（口子里看得见下面的肉），布边一道深色缝
      {
        const k = sk(ctx);
        const drape = k.m('clothTeal', [0x5ac890, 0x3a9a78, 0x24606a], { ...TOP, edge: 0.3, convex: 0.2 });
        const hem = k.m('clothTeal', [0x3a9a78, 0x2a7a68, 0x1a4858], TOP);
        const top = TOP_Y;
        const z0 = -0.24;
        const z1 = 1.25;
        const x0 = -0.44;
        const x1 = 0.44;
        const ox0 = -OW / 2;
        const ox1 = OW / 2;
        const oz0 = OZ - OD / 2;
        const oz1 = OZ + OD / 2;
        const slab = (xa: number, xb: number, za: number, zb: number) =>
          k.box(drape, xb - xa, 0.08, zb - za, (xa + xb) / 2, top - 0.08, (za + zb) / 2);
        slab(x0, x1, z0, oz0);
        slab(x0, x1, oz1, z1);
        slab(x0, ox0, oz0, oz1);
        slab(ox1, x1, oz0, oz1);
        // 布盖过台边垂下去
        k.box(drape, 0.04, 0.4, z1 - z0, x0 - 0.02, top - 0.44, (z0 + z1) / 2);
        k.box(drape, 0.04, 0.4, z1 - z0, x1 + 0.02, top - 0.44, (z0 + z1) / 2);
        // 布底下是隆起的身子：布的上沿（靠头那边）往下垂一截
        k.box(drape, x1 - x0, top - TABLE_Y, 0.04, 0, TABLE_Y, z0 - 0.02);
        // 口子边一圈深一档的缝 + 四个夹子
        k.box(hem, OW + 0.03, 0.006, 0.014, 0, top, oz0 - 0.008);
        k.box(hem, OW + 0.03, 0.006, 0.014, 0, top, oz1 + 0.008);
        k.box(hem, 0.014, 0.006, OD + 0.03, ox0 - 0.008, top, OZ);
        k.box(hem, 0.014, 0.006, OD + 0.03, ox1 + 0.008, top, OZ);
        const clip = k.m('metal', COL.chrome, ROUND);
        for (const [x, z] of [
          [ox0 - 0.02, oz0 - 0.02],
          [ox1 + 0.02, oz0 - 0.02],
          [ox0 - 0.02, oz1 + 0.02],
          [ox1 + 0.02, oz1 + 0.02],
        ])
          k.geo(clip, new THREE.BoxGeometry(0.03, 0.012, 0.014).rotateY(0.7).translate(x, top + 0.004, z));
        // 口子的内壁（往下一截粉的）
        const wall = k.m('clothRed', [0xf08a8a, 0xc85a6a, 0x6a3058], FACE);
        k.box(wall, OW, top - IN_Y, 0.006, 0, IN_Y, oz0 + 0.003);
        k.box(wall, 0.006, top - IN_Y, OD, ox0 + 0.003, IN_Y, OZ);
        k.box(wall, 0.006, top - IN_Y, OD, ox1 - 0.003, IN_Y, OZ);
        const g = k.done('drape');
        noCast(g);
        s.root.add(g);
      }
      // 口子里：一块画布（肉、血管、血）
      const inside = canvasScreen(OW, OD, CW, CH, 'surgery-inside');
      inside.mesh.rotation.x = -Math.PI / 2;
      inside.mesh.position.set(0, IN_Y, OZ);
      s.root.add(inside.mesh);

      // ── 监视器（头上面，斜着朝镜头）──
      const mon = canvasScreen(0.5, 0.22, 100, 44, 'surgery-monitor');
      const monG = new THREE.Group();
      monG.name = 'monitor';
      monG.position.set(0, TABLE_Y + 0.45, -0.66);
      monG.rotation.x = -PITCH;
      s.root.add(monG);
      {
        const k = sk(ctx);
        k.box(k.m('ironwork', [0x5a5a7c, 0x3e3e60, 0x24243e], FACE), 0.56, 0.28, 0.05, 0, -0.14, -0.03);
        k.box(k.glow('glass', 0x8ce070), 0.02, 0.014, 0.01, 0.24, -0.13, 0.0);
        k.box(k.glow('glass', 0xffb050), 0.02, 0.014, 0.01, 0.21, -0.13, 0.0);
        monG.add(k.done('monitor-shell'));
      }
      mon.mesh.position.set(0, 0.0, 0.0);
      monG.add(mon.mesh);
      noCast(monG);

      // ── 卡着的东西（可以是几样：一次夹一样，都放进弯盘才算完）──
      const specs = o.things ?? [o.thing ?? {}];
      interface Piece {
        mesh: THREE.Object3D;
        /** 在口子里的位置（画布像素） */
        at: { x: number; y: number };
        where: 'in' | 'held' | 'dish';
        /** 夹住那一刻尖在哪（拉出多远才松动） */
        from: THREE.Vector3 | null;
      }

      // ── 手 + 镊子 ──
      const rig = mountHand(s, ctx, { rest: [0.72, 0.8], pose: 'pinch' });
      const tw = makeTweezers(ctx);
      tw.obj.position.set(0, 0.07, -0.01);
      tw.obj.rotation.z = 0.2;
      tw.obj.scale.setScalar(1.25);
      rig.hand.hold(tw.obj, new THREE.Vector3(0, 0, 0));
      rig.hand.pose('pinch');

      // ── 状态 ──
      // 演出的随机（种子固定）：东西每跳一下挪到哪、血管怎么弯
      let seed = 20261201;
      const rnd = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };
      /** 口子里的坐标（画布像素） */
      const toPx = (v: THREE.Vector3) => ({ x: (v.x / OW + 0.5) * CW, y: ((v.z - OZ) / OD + 0.5) * CH });
      const toW = (x: number, y: number) => new THREE.Vector3((x / CW - 0.5) * OW, IN_Y, OZ + (y / CH - 0.5) * OD);
      // 血管：三根从口子边弯过去的线
      const vessels: [number, number][][] = [];
      for (let i = 0; i < 3; i++) {
        const pts: [number, number][] = [];
        let y = 18 + i * 36 + rnd() * 12;
        for (let x = -4; x <= CW + 4; x += 8) {
          y += (rnd() - 0.5) * 10 + (i === 1 ? 1.2 : -0.4);
          pts.push([x, Math.max(6, Math.min(CH - 6, y))]);
        }
        vessels.push(pts);
      }
      const distSeg = (px: number, py: number, a: [number, number], b: [number, number]) => {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const L = dx * dx + dy * dy || 1;
        const u = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L));
        return Math.hypot(px - (a[0] + u * dx), py - (a[1] + u * dy));
      };
      const onVessel = (px: number, py: number) =>
        vessels.some((v) => v.some((a, i) => i > 0 && distSeg(px, py, v[i - 1], a) < 3.2));
      // 东西的位置（画布像素）：离血管远一点、离别的东西远一点
      const pieces: Piece[] = [];
      const spotAway = (nearX: number, nearY: number, r: number, self?: Piece) => {
        for (let i = 0; i < 40; i++) {
          const a = rnd() * Math.PI * 2;
          const x = Math.max(22, Math.min(CW - 22, nearX + Math.cos(a) * r));
          const y = Math.max(20, Math.min(CH - 20, nearY + Math.sin(a) * r));
          if (vessels.some((v) => v.some((q, j) => j > 0 && distSeg(x, y, v[j - 1], q) < 10))) continue;
          if (pieces.some((p) => p !== self && p.where === 'in' && Math.hypot(p.at.x - x, p.at.y - y) < 26)) continue;
          return { x, y };
        }
        return { x: nearX, y: nearY };
      };
      specs.forEach((sp, i) => {
        const mesh = thingMesh(ctx, sp);
        mesh.name = `thing-${i}`;
        noCast(mesh);
        s.root.add(mesh);
        const n = specs.length;
        const piece: Piece = { mesh, at: { x: 0, y: 0 }, where: 'in', from: null };
        piece.at = spotAway(CW * (0.5 + (i - (n - 1) / 2) * 0.26), CH * (0.5 + (i % 2 ? 0.12 : -0.08)), 6);
        pieces.push(piece);
      });
      /** 弯盘里第 i 样放哪 */
      const dishSpot = (i: number) =>
        DISH.clone().add(new THREE.Vector3(-0.05 + (i % 3) * 0.05, -0.004, (i % 2) * 0.03 - 0.015));
      let inDish = 0;
      const blood: { x: number; y: number; r: number }[] = [];

      let hp = 1;
      let t = 0;
      let bpm = 72;
      let beatPh = 0.3;
      let lastBeat = -9;
      let state: 'go' | 'done' | 'dead' = 'go';
      let held: Piece | null = null;
      let onT = 0;
      let onPiece: Piece | null = null;
      let bleeds = 0;
      let slips = 0;
      let bleedT = 0;
      // 手指 → 镊子尖：尖在手指上面 64 px（手指不挡着尖）
      const TIP_UP = 64;
      let finger: { x: number; y: number } | null = null;
      let prevTip: THREE.Vector3 | null = null;
      let tipSpeed = 0;
      /** 尖最近 0.15 秒走过的点（速度按这一段算，手指事件一帧一帧的抖不算） */
      const hist: { t: number; p: THREE.Vector3 }[] = [];
      let cool = 0;
      let why = '';
      const ecg: number[] = [];

      /** 屏幕点 → 口子平面（y = IN_Y）上一点 */
      const F = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
      const toTable = (x: number, y: number, yy = IN_Y) => {
        const q = s.unproject(x, y, new THREE.Vector3(0, yy, OZ));
        const k = (q.y - yy) / F.y;
        return q.addScaledVector(F, -k);
      };
      const inOpening = (v: THREE.Vector3, m = 0) => Math.abs(v.x) < OW / 2 - m && Math.abs(v.z - OZ) < OD / 2 - m;

      rig.zone({
        name: 'field',
        at: () => new THREE.Vector3(0, IN_Y, 0.45),
        size: [380, 440],
        pose: 'pinch',
        enabled: () => state === 'go',
        grip: () => (finger ? { x: finger.x, y: finger.y - TIP_UP } : null),
        down(x, y) {
          finger = { x, y };
          prevTip = null;
        },
        move(x, y) {
          finger = { x, y };
        },
        up() {
          finger = null;
          onT = 0;
          // 夹着东西松手：在弯盘上 = 放进去；别的地方 = 掉回口子里
          if (held) {
            const pc = held;
            if (pc.mesh.position.distanceTo(DISH) < 0.15) {
              pc.where = 'dish';
              pc.mesh.position.copy(dishSpot(inDish++));
              held = null;
              tw.close(0);
              if (pieces.every((q) => q.where === 'dish')) {
                state = 'done';
                finish(true);
              }
            } else slip(4);
          }
        },
      });
      const left = () => pieces.find((q) => q.where === 'held') ?? pieces.find((q) => q.where === 'in') ?? null;
      // 场景脚本：口子里的东西在屏幕哪、弯盘在屏幕哪（手指要按在尖下面 TIP_UP）
      const dbg = {
        state: () => (state !== 'go' ? state : held ? (inOpening(held.mesh.position, -0.01) ? 'held' : 'out') : 'free'),
        hp: () => Math.round(hp * 100) / 100,
        bpm: () => Math.round(bpm),
        thing: () => {
          const q = left();
          return q ? s.project(q.mesh.getWorldPosition(new THREE.Vector3())) : null;
        },
        left: () => pieces.filter((q) => q.where !== 'dish').length,
        dish: () => s.project(DISH),
        exit: () => s.project(new THREE.Vector3(-0.1, TOP_Y, OZ + OD / 2 + 0.06)),
        tipUp: TIP_UP,
        beat: () => ({ ph: beatPh, period: 60 / bpm, since: t - lastBeat }),
        bleeds: () => bleeds,
        slips: () => slips,
        why: () => why,
      };
      s.root.userData.surgery = dbg;
      (window as unknown as Record<string, unknown>).__surgery = dbg;

      function slip(cost: number) {
        slips++;
        hp = Math.max(0, hp - cost / 100);
        const pc = held;
        held = null;
        tw.close(0);
        if (!pc) return;
        pc.where = 'in';
        pc.from = null;
        // 滑掉的东西弹开一截（不会马上又夹回来），镊子张开歇一下
        const q = toPx(pc.mesh.position);
        pc.at = spotAway(Math.max(24, Math.min(CW - 24, q.x)), Math.max(22, Math.min(CH - 22, q.y)), 18, pc);
        cool = 0.6;
      }
      let finished = false;
      function finish(ok: boolean) {
        if (finished) return;
        finished = true;
        const r: SurgeryResult = { ok, hp: Math.round(hp * 100) / 100, sec: Math.round(t * 10) / 10, bleeds, slips };
        if (!ok) p.expr('pain');
        setTimeout(
          () => {
            o.done?.(r);
            s.close(true, r);
          },
          ok ? 1400 : 1800,
        );
      }

      const drawInside = (pulse: number, pre: number) => {
        const g = inside.g;
        // 肉：粉底 + 几团深一档的褶
        g.fillStyle = '#e87a86';
        g.fillRect(0, 0, CW, CH);
        g.fillStyle = '#d0606e';
        for (let i = 0; i < 9; i++) {
          const x = (i * 53) % CW;
          const y = (i * 37) % CH;
          g.beginPath();
          g.ellipse(x, y, 16 + (i % 3) * 5, 8, (i % 4) * 0.7, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#f8a0a6';
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.ellipse((i * 71 + 20) % CW, (i * 29 + 14) % CH, 7, 3, 0.4, 0, Math.PI * 2);
          g.fill();
        }
        // 东西底下的窝（暗一圈）
        g.fillStyle = '#9a3a50';
        for (const pc of pieces) {
          if (pc.where !== 'in') continue;
          g.beginPath();
          g.ellipse(pc.at.x, pc.at.y + 3, 15, 11, 0, 0, Math.PI * 2);
          g.fill();
        }
        // 血管：心跳那一下鼓起来
        for (const v of vessels) {
          g.strokeStyle = '#8a1c3a';
          g.lineWidth = 3 + pulse * 2 + Math.round(pre * 1.5);
          g.lineCap = 'round';
          g.beginPath();
          for (const [x, y] of v) g.lineTo(x, y);
          g.stroke();
          g.strokeStyle = '#c83a50';
          g.lineWidth = 1;
          g.beginPath();
          for (const [x, y] of v) g.lineTo(x, y - 1);
          g.stroke();
        }
        // 血
        g.fillStyle = '#b01830';
        for (const b of blood) {
          g.beginPath();
          g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          g.fill();
        }
        inside.flush();
      };
      const drawMonitor = () => {
        const g = mon.g;
        g.fillStyle = '#16262a';
        g.fillRect(0, 0, mon.w, mon.h);
        g.fillStyle = '#20383c';
        for (let y = 4; y < 32; y += 6) g.fillRect(0, y, 70, 1);
        // 心电线（相邻两格连起来）
        g.fillStyle = hp > 0 ? '#8cf0a0' : '#ff6a5a';
        let py = 22;
        for (const [i, v] of ecg.entries()) {
          const y = Math.round(22 - v);
          const a = Math.min(y, py);
          const b = Math.max(y, py);
          g.fillRect(i, a, 1, b - a + 1);
          py = y;
        }
        // 心跳数 + 一颗心（跳的那一下亮）
        pixText(g, hp > 0 ? String(Math.round(bpm)) : '0', mon.w - 4, 3, '#8cf0a0', { align: 'right' });
        const beatOn = t - lastBeat < 0.15;
        g.fillStyle = beatOn ? '#ff6a5a' : '#7a3a4a';
        for (const [x, y, w] of [
          [76, 6, 3],
          [80, 6, 3],
          [75, 7, 9],
          [76, 9, 7],
          [77, 10, 5],
          [78, 11, 3],
          [79, 12, 1],
        ])
          g.fillRect(x, y, w, beatOn ? 2 : 1);
        // 还剩几样（一样一个小方块，取出来的变暗）：机器上的计数
        for (const [i, pc] of pieces.entries()) {
          g.fillStyle = pc.where === 'dish' ? '#2a4a44' : '#ffd860';
          g.fillRect(4 + i * 7, 3, 5, 5);
        }
        // 心跳条
        g.fillStyle = '#0c1416';
        g.fillRect(3, 32, mon.w - 6, 9);
        g.fillStyle = hp > 0.5 ? '#8ce070' : hp > 0.25 ? '#ffd860' : '#ff6a5a';
        g.fillRect(4, 33, Math.round((mon.w - 8) * hp), 7);
        mon.flush();
      };

      s.root.userData.tick = (dt: number) => {
        if (state === 'go') t += dt;
        // 心跳：条越低越快
        bpm = 66 + hard * 14 + (1 - hp) * (40 + hard * 20);
        const prev = beatPh;
        beatPh = (beatPh + (dt * bpm) / 60) % 1;
        const beat = beatPh < prev && state !== 'dead';
        if (beat) lastBeat = t;
        const since = t - lastBeat;
        const pulse = since < 0.18 ? 1 - since / 0.18 : 0;
        // 心电线：每帧一格
        const v =
          since < 0.05
            ? 18
            : since < 0.1
              ? -6
              : since < 0.2
                ? 3
                : beatPh > 0.8
                  ? Math.sin(((beatPh - 0.8) / 0.2) * Math.PI) * 3
                  : 0;
        ecg.push(hp > 0 ? v : 0);
        if (ecg.length > 70) ecg.shift();
        if (state === 'go') hp = Math.max(0, hp - dt * (0.006 + hard * 0.008));

        // 镊子尖在哪
        let tip: THREE.Vector3 | null = null;
        let tipHi: THREE.Vector3 | null = null;
        if (finger) {
          tip = toTable(finger.x, finger.y - TIP_UP);
          tipHi = toTable(finger.x, finger.y - TIP_UP, TOP_Y + 0.06);
          if (!prevTip) hist.length = 0;
          prevTip = tip.clone();
          hist.push({ t, p: tip.clone() });
          while (hist.length > 2 && t - hist[0].t > 0.1) hist.shift();
          const h0 = hist[0];
          tipSpeed = t - h0.t > 0.05 ? h0.p.distanceTo(tip) / (t - h0.t) : 0;
        } else tipSpeed = 0;
        cool = Math.max(0, cool - dt);

        // 口子里的东西：跟着心跳挪一下（越慌挪得越远）
        for (const pc of pieces) {
          if (pc.where !== 'in') continue;
          if (beat) pc.at = spotAway(pc.at.x, pc.at.y, 5 + hard * 6 + (1 - hp) * 8, pc);
          const w = toW(pc.at.x, pc.at.y);
          pc.mesh.position.set(w.x, IN_Y + 0.02 + pulse * 0.006, w.z);
        }
        if (state === 'go' && !held) {
          if (tip && inOpening(tip)) {
            const q = toPx(tip);
            if (onVessel(q.x, q.y)) {
              bleedT += dt;
              hp = Math.max(0, hp - dt * 0.3);
              if (bleedT > 0.25) {
                bleedT = 0;
                bleeds++;
                blood.push({ x: q.x + (rnd() - 0.5) * 6, y: q.y + (rnd() - 0.5) * 6, r: 1.5 + rnd() * 2.5 });
                if (blood.length > 40) blood.shift();
              }
            }
            const near =
              pieces.find((pc) => pc.where === 'in' && Math.hypot(q.x - pc.at.x, q.y - pc.at.y) < 14) ?? null;
            onT = near && near === onPiece && cool <= 0 ? onT + dt : 0;
            onPiece = near;
            tw.close(near ? Math.min(1, onT / 0.35) : 0);
            if (near && onT > 0.35) {
              held = near;
              near.where = 'held';
              near.from = tip.clone();
              tw.close(1);
            }
          } else tw.close(0);
        } else if (state === 'go' && held && tip) {
          const pc = held;
          const out = !inOpening(tip, -0.01);
          if (out && tipHi) pc.mesh.position.copy(tipHi);
          else pc.mesh.position.set(tip.x, IN_Y + 0.05, tip.z);
          if (!out) {
            const q = toPx(tip);
            // 刚夹住的头 5 厘米还卡着：要慢慢拉；松动了快一点也行。心跳那一下还在拉 = 扯到了（掉回去、出血）
            const pulled = pc.from ? pc.from.distanceTo(tip) : 1;
            const vmax = pulled < 0.05 ? 0.42 - hard * 0.1 : 0.9 - hard * 0.2;
            if (beat && tipSpeed > 0.08) {
              bleeds++;
              blood.push({ x: q.x, y: q.y, r: 3 + rnd() * 2 });
              why = `beat ${tipSpeed.toFixed(3)}`;
              slip(9);
            } else if (tipSpeed > vmax) {
              why = `fast ${tipSpeed.toFixed(3)}`;
              slip(5);
            }
            // 夹着东西的时候尖是抬起来的：碰不到血管
          }
        }
        if (hp <= 0 && state === 'go') {
          state = 'dead';
          held = null;
          tw.close(0);
          finish(false);
        }
        // 弯盘：拿着东西过去时盘子微微抬起
        dish.position.y = DISH.y + (held && held.mesh.position.distanceTo(DISH) < 0.15 ? 0.01 : 0);
        drawInside(pulse, beatPh > 0.72 ? (beatPh - 0.72) / 0.28 : 0);
        drawMonitor();
      };
      return () => {
        delete (window as unknown as Record<string, unknown>).__surgery;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
