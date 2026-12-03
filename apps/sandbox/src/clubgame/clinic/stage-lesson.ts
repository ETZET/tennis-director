// 后院球场 · 改技术动作（STAGES，docs/lab/2026-12-01-clinic-demo/stages.md；clinic.md 第 6.1 节"慢放里拖他的关节"）。
// 他在后院的场上挥一拍正手，慢放 0.3 倍（拍头走过的路留下一串点，球怎么飞出去看得见），停在击球那一下：
// 身上亮出几个关节点（肩、肘、腕、髋、膝），旁边一副淡淡的虚线小人（录像软件里的"标准动作"）。
// 总监的手捏住一个点拖到别处 → 他照着摆 → 再慢放一遍：新的一串点和旧的一串并排，球这回怎么飞。可以再拖，✓ 收。
// 哪个关节歪、歪多少由调用方给（fault）；拖得对不对、算不算改好由调用方按结果判（这里只报每个关节挪了多少、离标准多远）。
// 不写"这里错了"：点都一样亮，虚线小人只是标准动作（机器上的事实）。
import * as THREE from 'three';
import type { Side } from '../../clubsite/portrait/figure';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, noCast, sk, TOP } from '../../clubvista/assets/stage-kit';
import { portraitOf } from '../portrait';
import { mountHand } from './hands';
import type { StageDeps } from './stages';

export type Joint = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee';
export const JOINTS: readonly Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee'];
export const LESSON_TXT = { title: '技术动作', guide: '标准动作' };

export interface LessonResult {
  /** 每个关节被拖了多少（米，画面平面上 [右, 上]） */
  moved: Partial<Record<Joint, [number, number]>>;
  /** 拖完以后每个关节离标准动作多远（米） */
  err: Record<Joint, number>;
  /** 最大的那个离标准多远 */
  worst: number;
}

export interface LessonOpts {
  who: string | null;
  name: string;
  /** 他歪在哪：击球那一下这个关节比标准挪了 off（米，画面平面上 [右, 上]） */
  fault: { joint: Joint; off: [number, number] };
  /** 画不画标准动作的虚线小人（默认画） */
  guide?: boolean;
  /** ✓ 收的时候（随后这一幕收起，close 的 data 也是它） */
  done?(r: LessonResult): void;
}

/** 他侧过身（右边朝镜头、脸朝屏幕右边）：正手从身后往前一挥，在画面上是横着的一道弧 */
const YAW = 1.3;
const HIT = 0.6;
const FIG_X = -0.32;
const SLOW = 0.3;
const SWING = 1.1;

export function lessonStage(d: StageDeps, o: LessonOpts): StageSpec {
  const guideOn = o.guide ?? true;
  return {
    f: 'clinic',
    title: LESSON_TXT.title,
    bg: 0x8ac8ec,
    confirm: true,
    view: { target: [0.0, 0.98, 0], meters: 1.5, pitch: 0.12 },
    build(s) {
      const ctx = d.ctx;
      // ── 后院的场：蓝的硬地、白线、后面深绿的挡风网、网柱；左边三脚架上一台摄像机，右边一车球 ──
      {
        const k = sk(ctx);
        k.box(k.m('stucco', [0x5a9ad8, 0x3c78b8, 0x2a4a88], { ...TOP, edge: 0.1 }), 8, 0.04, 8, 0, -0.04, 0);
        k.box(k.m('stucco', [0x7aa890, 0x5a8878, 0x34586a], TOP), 8, 0.03, 4, 0, -0.035, 5.2);
        const white = k.m('clothWhite', [0xfff8ea, 0xf0e8dc, 0xa8a4c0], TOP);
        k.box(white, 8, 0.006, 0.05, 0, 0, -0.7);
        k.box(white, 0.05, 0.006, 4, 1.6, 0, 1.3);
        k.box(white, 0.05, 0.006, 0.18, 0, 0, -0.61);
        // 挡风网 + 网柱
        const screen = k.m('clothTeal', [0x3a7a68, 0x2e6258, 0x1c3c48], { ...FACE, noShadowReceive: false, edge: 0.1 });
        k.box(screen, 8, 2.0, 0.04, 0, 0, -2.6);
        const post = k.m('metal', COL.dark, FACE);
        for (let x = -3; x <= 3; x += 1.5) k.box(post, 0.06, 2.9, 0.06, x, 0, -2.56);
        k.box(post, 8, 0.05, 0.05, 0, 2.85, -2.56);
        // 挡风网上面一截铁丝网（几道横竖细线）
        const wire = k.m('metal', [0xb8c0d8, 0x8a92b4, 0x4a5080], FACE);
        for (let y = 2.05; y < 2.85; y += 0.2) k.box(wire, 8, 0.012, 0.01, 0, y, -2.57);
        for (let x = -4; x < 4; x += 0.2) k.box(wire, 0.012, 0.8, 0.01, x, 2.05, -2.57);
        // 远处的山头（一道淡紫的剪影）
        k.box(k.m('stucco', [0xc8b0d8, 0xa890c0, 0x6a5a8a], FACE), 8, 0.6, 0.05, 0, 2.6, -6);
        const g = k.done('court');
        g.traverse((m) => {
          if (m.name !== 'court') m.castShadow = false;
        });
        s.root.add(g);
        const tri = d.asset('clinic-cam-tripod', 0);
        if (tri) {
          tri.position.set(-0.98, 0, -1.4);
          tri.rotation.y = 0.6;
          tri.scale.setScalar(0.85);
          s.root.add(tri);
        }
      }

      // ── 他 ──
      const p = portraitOf(ctx, o.who, {
        racket: { str: 'poly', wear: 'new', grip: 'ok', damp: true, frame: 'ok' },
        expr: 'calm',
      });
      const fig = p.root;
      fig.userData.stageAnim = false;
      fig.userData.setProp?.('racket');
      fig.rotation.y = YAW;
      fig.position.x = FIG_X;
      s.root.add(fig);
      const rig = p.rig;
      const ball = (() => {
        const k = sk(ctx);
        k.geo(k.m('clothTeal', COL.lime, { ...FACE, convex: 0.3 }), new THREE.SphereGeometry(0.05, 12, 10));
        return k.done('ball');
      })();
      noCast(ball);
      s.root.add(ball);

      // 关节在哪（人像坐标）
      const figPt = (j: Joint): THREE.Vector3 => {
        if (j === 'shoulder') return rig.toFig(rig.arm.R.a);
        if (j === 'elbow') return rig.toFig(rig.arm.R.b);
        if (j === 'wrist') return rig.toFig(rig.arm.R.c);
        if (j === 'hip') return rig.toFig(rig.leg.R.a);
        return rig.toFig(rig.leg.R.b);
      };
      const toWorld = (v: THREE.Vector3) => fig.localToWorld(v.clone());
      const qInv = new THREE.Quaternion();
      /** 画面平面上的挪动（这一幕的世界坐标）→ 人像坐标的方向 */
      const dirToFig = (v: THREE.Vector3) => v.clone().applyQuaternion(qInv.copy(fig.quaternion).invert());

      // 摆一个姿势：forehand(ph) + 每个关节的挪动（越靠近击球那一下挪得越多）
      const fault = new THREE.Vector3(o.fault.off[0], o.fault.off[1], 0);
      const player: Record<Joint, THREE.Vector3> = {
        shoulder: new THREE.Vector3(),
        elbow: new THREE.Vector3(),
        wrist: new THREE.Vector3(),
        hip: new THREE.Vector3(),
        knee: new THREE.Vector3(),
      };
      const offOf = (j: Joint, w: number, withFault = true) =>
        player[j]
          .clone()
          .add(withFault && j === o.fault.joint ? fault : new THREE.Vector3())
          .multiplyScalar(w);
      const R: Side = 'R';
      const poseAt = (ph: number, withFault = true) => {
        fig.userData.pose?.('forehand', ph);
        const w = Math.exp(-(((ph - HIT) / 0.22) ** 2));
        const upd = () => fig.updateMatrixWorld(true);
        upd();
        // 髋：整个身子挪
        const hipOff = dirToFig(offOf('hip', w, withFault));
        rig.body.position.add(hipOff);
        upd();
        // 肩：上身往那边歪（绕髋转）
        const so = offOf('shoulder', w, withFault);
        if (so.lengthSq() > 1e-8) {
          const S = figPt('shoulder');
          const H = rig.toFig(rig.hips);
          const a = S.clone().sub(H);
          const b = a.clone().add(dirToFig(so));
          rig.spine.rotation.z += Math.atan2(b.x, b.y) * -1 - Math.atan2(a.x, a.y) * -1;
          rig.spine.rotation.x += (Math.atan2(b.z, b.y) - Math.atan2(a.z, a.y)) * 1;
          upd();
        }
        // 膝：脚踝不动，膝盖往那边顶
        const ko = offOf('knee', w, withFault);
        if (ko.lengthSq() > 1e-8) {
          const A = rig.toFig(rig.leg.R.c);
          const K = figPt('knee').add(dirToFig(ko));
          const Hh = figPt('hip');
          rig.step(R, A, K.clone().sub(Hh.clone().lerp(A, 0.5)).normalize());
          upd();
        }
        // 手臂：腕挪到哪、肘往哪边顶
        const eo = offOf('elbow', w, withFault);
        const wo = offOf('wrist', w, withFault);
        if (eo.lengthSq() > 1e-8 || wo.lengthSq() > 1e-8) {
          const Sh = figPt('shoulder');
          const E = figPt('elbow').add(dirToFig(eo));
          // 腕钉住、肘往那边顶（骨头长度不变：肘只能绕着肩—腕那条线转，挪得动的有限）
          const W = figPt('wrist').add(dirToFig(wo));
          rig.reach(R, W, E.clone().sub(Sh.clone().lerp(W, 0.5)).normalize());
          upd();
        }
      };
      // 标准动作（没有歪、没拖过）在击球那一下的关节
      const zero = Object.fromEntries(JOINTS.map((j) => [j, player[j].clone()])) as Record<Joint, THREE.Vector3>;
      for (const j of JOINTS) player[j].set(0, 0, 0);
      poseAt(HIT, false);
      const textbook = Object.fromEntries(JOINTS.map((j) => [j, toWorld(figPt(j))])) as Record<Joint, THREE.Vector3>;
      for (const j of JOINTS) player[j].copy(zero[j]);
      // 歪的那一处：挪动是给 IK 的目标，骨头长度不变时真挪到的会少一截 —— 迭代几下，让击球那一下真的歪 off 那么多（够不着就停在最近处）
      {
        const want = new THREE.Vector3(o.fault.off[0], o.fault.off[1], 0);
        const j = o.fault.joint;
        for (let i = 0; i < 8; i++) {
          poseAt(HIT);
          const got = toWorld(figPt(j)).sub(textbook[j]);
          got.z = 0;
          const dv = want.clone().sub(got);
          if (dv.lengthSq() < 1e-6) break;
          fault.add(dv);
          if (fault.length() > 0.5) fault.setLength(0.5);
        }
      }

      // ── 关节点、标准动作的虚线小人、拍头的路、球 ──
      const toCam = new THREE.Vector3(0, Math.sin(0.12), Math.cos(0.12)).multiplyScalar(0.6);
      // 关节点：屏上一个 36 CSS 像素的圈（白圈 + 深色边 + 外面一圈一闪一闪的亮黄 = 42 px；中间空着露出他的关节、圆心一个小点），
      // 跟着镜头换算大小，推近拉远都一样大。单位圈：深色边外径 0.62 → 36 px
      const DOT_PX = 36 / 1.24;
      const dotGeo = new THREE.CircleGeometry(0.13, 10);
      const ringGeo = new THREE.RingGeometry(0.5, 0.62, 24);
      const whiteGeo = new THREE.RingGeometry(0.36, 0.5, 24);
      const haloGeo = new THREE.RingGeometry(0.62, 0.74, 24);
      const k0 = sk(ctx);
      const dotMat = k0.glow('glass', 0xfff4d0);
      const ringMat = k0.glow('glass', 0x30305a);
      const haloMat = k0.glow('glass', 0xffd860);
      const guideMat = k0.glow('glass', 0x4ef4ff);
      const guideDark = k0.glow('glass', 0x1c3a5a);
      const oldMat = k0.glow('glass', 0xff8a6a);
      const newMat = k0.glow('glass', 0xc8f060);
      const dots = new Map<Joint, THREE.Group>();
      for (const j of JOINTS) {
        const g = new THREE.Group();
        g.name = `joint-${j}`;
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.name = 'halo';
        const core = new THREE.Mesh(dotGeo, ringMat);
        core.position.z = 0.002;
        const white = new THREE.Mesh(whiteGeo, dotMat);
        white.position.z = 0.002;
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.z = 0.002;
        g.add(halo, core, white, ring);
        g.visible = false;
        noCast(g);
        s.root.add(g);
        dots.set(j, g);
      }
      /** 一个 CSS 像素多少米（这一幕的镜头） */
      const pxM = () => s.view.meters / Math.max(1, Math.min(innerWidth, innerHeight));
      // 虚线小人：肩—肘—腕、肩—髋—膝 几段，一段一串小方块
      const guide = new THREE.Group();
      guide.name = 'guide';
      guide.visible = false;
      s.root.add(guide);
      if (guideOn) {
        // 粗一点的青色虚线（每段一节短棒 + 后面一圈深色的底，深绿的网前面也看得清）
        const z0 = toCam.clone().addScaledVector(toCam, -0.15);
        const seg = (a: THREE.Vector3, b: THREE.Vector3) => {
          const n = Math.max(2, Math.round(a.distanceTo(b) / 0.055));
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          for (let i = 0; i < n; i += 2) {
            const at = a
              .clone()
              .lerp(b, (i + 0.5) / n)
              .add(z0);
            const len = Math.min(0.05, a.distanceTo(b) / n);
            const bar = new THREE.Mesh(new THREE.BoxGeometry(len + 0.016, 0.044, 0.01), guideDark);
            bar.position.copy(at).add(new THREE.Vector3(0, 0, -0.004));
            bar.rotation.z = ang;
            const lit = new THREE.Mesh(new THREE.BoxGeometry(len, 0.028, 0.01), guideMat);
            lit.position.copy(at);
            lit.rotation.z = ang;
            guide.add(bar, lit);
          }
        };
        const T = textbook;
        seg(T.shoulder, T.elbow);
        seg(T.elbow, T.wrist);
        seg(T.shoulder, T.hip);
        seg(T.hip, T.knee);
        // 小腿、头（一个虚线圈）：看得出是个小人
        const foot = T.knee.clone().add(new THREE.Vector3(-0.04, -0.42, 0));
        seg(T.knee, foot);
        const head = T.shoulder.clone().add(new THREE.Vector3(0.03, 0.26, 0));
        for (let i = 0; i < 12; i += 1) {
          if (i % 2) continue;
          const a = (i / 12) * Math.PI * 2;
          const p = head
            .clone()
            .add(new THREE.Vector3(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0))
            .add(z0);
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.044, 0.01), guideDark);
          bar.position.copy(p).add(new THREE.Vector3(0, 0, -0.004));
          bar.rotation.z = a + Math.PI / 2;
          const lit = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.028, 0.01), guideMat);
          lit.position.copy(p);
          lit.rotation.z = a + Math.PI / 2;
          guide.add(bar, lit);
        }
        for (const j of JOINTS) {
          const r = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.05, 14), guideMat);
          r.position.copy(T[j]).add(z0);
          guide.add(r);
        }
        noCast(guide);
      }
      // 右上一块图例（录像软件的叠加层）：青色虚线小人 = 标准动作。只说"这是什么线"，不说哪里错了
      const legend = document.createElement('div');
      legend.className = 'cl-legend';
      Object.assign(legend.style, {
        position: 'absolute',
        right: 'max(12px, env(safe-area-inset-right))',
        top: 'max(14px, env(safe-area-inset-top))',
        display: 'none',
        alignItems: 'center',
        gap: '8px',
        padding: '4px 10px',
        background: '#171230',
        color: '#4ef4ff',
        font: '400 16px/24px "TD Pixel 12", system-ui',
        border: '3px solid #4ef4ff',
        pointerEvents: 'none',
      });
      const dash = document.createElement('i');
      Object.assign(dash.style, {
        width: '26px',
        height: '4px',
        background: 'repeating-linear-gradient(90deg,#4ef4ff 0 6px,transparent 6px 10px)',
      });
      legend.append(dash, LESSON_TXT.guide);
      s.el.appendChild(legend);
      const trailGeo = new THREE.BoxGeometry(0.026, 0.026, 0.026);
      const trails: { g: THREE.Group; mat: THREE.Material }[] = [];
      const newTrail = () => {
        const g = new THREE.Group();
        g.name = 'trail';
        s.root.add(g);
        // 旧的一串换成珊瑚色，只留最近两串
        for (const t of trails) for (const m of t.g.children) (m as THREE.Mesh).material = oldMat;
        if (trails.length >= 2) trails.shift()?.g.removeFromParent();
        const t = { g, mat: newMat };
        trails.push(t);
        return t;
      };

      // ── 手 ──
      const hr = mountHand(s, ctx);
      let phase: 'play' | 'pose' = 'play';
      let ph = 0;
      let trail = newTrail();
      let lastDot = -1;
      let ballV: THREE.Vector3 | null = null;
      const headWorld = () => {
        const rk = p.racket;
        if (!rk) return toWorld(figPt('wrist'));
        return rk.localToWorld(
          ((rk.userData.head as THREE.Vector3 | undefined) ?? new THREE.Vector3(0, 0.45, 0)).clone(),
        );
      };
      // 离标准多远：击球那一下他的关节（画面平面上）离标准动作的关节多远。停在击球那一下的时候算（会摆姿势）
      let lastErr: Record<Joint, number> = Object.fromEntries(JOINTS.map((j) => [j, 0])) as Record<Joint, number>;
      const measure = () => {
        lastErr = Object.fromEntries(
          JOINTS.map((j) => {
            const v = toWorld(figPt(j)).sub(textbook[j]);
            v.z = 0;
            return [j, Math.round(v.length() * 1000) / 1000];
          }),
        ) as Record<Joint, number>;
      };
      const makeResult = (): LessonResult => {
        const e = lastErr;
        const moved: LessonResult['moved'] = {};
        for (const j of JOINTS)
          if (player[j].lengthSq() > 1e-6)
            moved[j] = [Math.round(player[j].x * 1000) / 1000, Math.round(player[j].y * 1000) / 1000];
        return { moved, err: e, worst: Math.max(...JOINTS.map((j) => e[j])) };
      };

      // 关节点挨得近（肘和腕常常只隔三四十像素）：一整块按区盖住他，按下去拿离手指最近的那个点（46 px 以内）
      let drag: { j: Joint; at0: THREE.Vector3; off0: THREE.Vector3; x0: number; y0: number } | null = null;
      const nearest = (x: number, y: number) => {
        let best: Joint | null = null;
        let bd = 46;
        for (const j of JOINTS) {
          const q = s.project((dots.get(j) as THREE.Group).position);
          const dd = Math.hypot(q.x - x, q.y - y);
          if (dd < bd) {
            bd = dd;
            best = j;
          }
        }
        return best;
      };
      hr.zone({
        name: 'joints',
        at: () => toWorld(figPt('hip')),
        size: [300, 420],
        pose: 'pinch',
        enabled: () => phase === 'pose',
        grip: () => (drag ? s.project((dots.get(drag.j) as THREE.Group).position) : null),
        down(x, y) {
          const j = nearest(x, y);
          if (!j) return;
          const g = dots.get(j) as THREE.Group;
          drag = { j, at0: g.position.clone(), off0: player[j].clone(), x0: x, y0: y };
          grabbed = j;
        },
        move(x, y) {
          if (!drag) return;
          const j = drag.j;
          // 手指下面那一点（关节的那个平面上）：迭代几下，让他的关节真的落在手指下面（骨头长度不变，够不着就停在最近处）
          const want = s.unproject(x, y, drag.at0).sub(toCam);
          for (let i = 0; i < 6; i++) {
            poseAt(HIT);
            const dv = want.clone().sub(toWorld(figPt(j)));
            dv.z = 0;
            if (dv.lengthSq() < 1e-6) break;
            player[j].add(dv);
            if (player[j].length() > 0.45) player[j].setLength(0.45);
          }
          // 他照着摆（停在击球那一下）
          poseAt(HIT);
          placeDots();
          measure();
        },
        up(_x, _y, moved) {
          if (!drag) return;
          drag = null;
          grabbed = null;
          if (!moved) return;
          // 再慢放一遍
          phase = 'play';
          ph = 0;
          trail = newTrail();
          lastDot = -1;
          ballV = null;
          for (const dd of dots.values()) dd.visible = false;
          guide.visible = false;
          legend.style.display = 'none';
        },
      });
      const placeDots = () => {
        for (const j of JOINTS) {
          const g = dots.get(j) as THREE.Group;
          g.position.copy(toWorld(figPt(j))).add(toCam);
        }
      };
      let grabbed: Joint | null = null;
      const sizeDots = (t: number) => {
        const m = pxM() * DOT_PX;
        for (const j of JOINTS) {
          const g = dots.get(j) as THREE.Group;
          // 外圈一闪一闪（"能拖"），拖着的那个放大一点
          const k = grabbed === j ? 1.25 : 1;
          g.scale.setScalar(m * k);
          const halo = g.getObjectByName('halo');
          if (halo) halo.visible = grabbed === j || Math.sin(t * 4) > -0.2;
        }
      };

      const dbg = {
        phase: () => phase,
        dot: (j: Joint) => s.project((dots.get(j) as THREE.Group).position),
        textbook: (j: Joint) => s.project(textbook[j].clone().add(toCam)),
        /** 关节点的圈在屏上多大（深色边的外径，CSS 像素） */
        dotPx: (j: Joint) => {
          const g = dots.get(j) as THREE.Group;
          const a = s.project(g.position);
          const b = s.project(g.position.clone().add(new THREE.Vector3(0.62 * g.scale.x, 0, 0)));
          return Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 2);
        },
        result: () => makeResult(),
      };
      (window as unknown as Record<string, unknown>).__lesson = dbg;

      let clock = 0;
      s.root.userData.tick = (dt: number) => {
        clock += dt;
        sizeDots(clock);
        if (phase === 'play') {
          ph = Math.min(1, ph + (dt * SLOW) / SWING);
          poseAt(ph);
          // 拍头的路：每 0.025 一个点
          const di = Math.floor(ph / 0.025);
          if (di !== lastDot && ph > 0.2 && ph < 0.95) {
            lastDot = di;
            const m = new THREE.Mesh(trailGeo, trail.mat);
            m.position.copy(headWorld()).add(toCam).addScaledVector(toCam, -0.3);
            trail.g.add(m);
          }
          // 球：从他前面（画面右边）飞过来，击球那一下碰拍，之后按动作歪多少飞出去（往右 = 过网的方向）
          const hit = headWorld();
          if (ph < HIT) {
            const q = ph / HIT;
            ball.position.set(
              hit.x + (1 - q) * 1.4,
              hit.y + Math.sin(q * Math.PI) * 0.3 * (1 - q) + (1 - q) * 0.1,
              hit.z,
            );
          } else {
            if (!ballV) {
              let ex = 0;
              let ey = 0;
              for (const j of JOINTS) {
                const v = player[j].clone().add(j === o.fault.joint ? fault : new THREE.Vector3());
                ex += v.x;
                ey += v.y;
              }
              ballV = new THREE.Vector3(2.6 - Math.abs(ex) * 6, 0.9 - ey * 10 + Math.abs(ex) * 8, 0);
              ball.position.copy(hit);
            }
            ball.position.addScaledVector(ballV, (dt * SLOW) / SWING);
            ballV.y -= (dt * SLOW * 5) / SWING;
          }
          if (ph >= 1) {
            phase = 'pose';
            poseAt(HIT);
            placeDots();
            measure();
            for (const dd of dots.values()) dd.visible = true;
            guide.visible = guideOn;
            legend.style.display = guideOn ? 'flex' : 'none';
          }
        }
      };
      // ✓：带上结果收（框的 ✓ 只会 close(true)，这里在它前面接住，把每个关节挪了多少交回去）
      const ok = document.querySelector<HTMLElement>('.stg .k2c-ok');
      ok?.addEventListener(
        'pointerup',
        () => {
          const r = makeResult();
          o.done?.(r);
          s.close(true, r);
        },
        { capture: true },
      );
      return () => {
        delete (window as unknown as Record<string, unknown>).__lesson;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
