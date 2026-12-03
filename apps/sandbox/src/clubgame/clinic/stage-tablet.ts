// 老教练的平板（STAGES，docs/lab/2026-12-01-clinic-demo/stages.md；clinic.md 第 8 节第 1 条）：取代浮在地图上的紫色面板（index.ts 的 openTablet）。
// 整屏是桌面的特写：桌上一块平板（连着充电线），旁边一只杯子、一支笔、一盆小仙人掌、一张便利贴；
// 平板屏上是老教练的小头像 + 一个对话泡。查到的东西是一叠卡（他的原话、看到的样子、录像、片子……）放在平板下面。
// 总监的手把那一叠拖到屏上 → 卡一张张滑进去，屏上一行行"✓ 他的原话" → 小头像说下一步（只说下一步；查够了只说"该你拿主意了"）。
// 说什么由调用方给（enter(ids) 返回那一句；纯层 advise 定），这里不知道病例。没有新卡时一打开头像就说。
import * as THREE from 'three';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, noCast, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import { canvasScreen, iconTo, mountHand, pixArt, pixFontReady, pixText, type Screen } from './hands';
import type { StageDeps } from './stages';

export const TABLET_TXT = {
  title: '平板',
  fresh: '你有新数据要输入',
  added: '症状已添加',
};

export interface TabletCard {
  id: string;
  /** 卡上的字（查到的是什么：他的原话、心率单、X 光片……） */
  label: string;
  /** 卡上的图：界面图标 id */
  icon?: string;
}

export interface TabletOpts {
  /** 查到了、还没输进去的 */
  cards: TabletCard[];
  /** 输进去（ids 可以是空的：没有新卡，只问一句）→ 头像说的那一句（*词* 标红） */
  enter(ids: string[]): string;
  /** 已经输过的（屏上先列出来） */
  entered?: TabletCard[];
  /** 小头像是谁（名字写在头像下面；默认老教练戴尔） */
  who?: string;
}

/** 老教练的小头像（16 × 16 点阵：灰头发、青色帽子、白胡子） */
const COACH = [
  '....tttttttt....',
  '...tTTTTTTTTt...',
  '..tTTTTTTTTTTt..',
  '..ttttttttttttdd',
  '..gsssssssssg...',
  '..gssKssssKsg...',
  '..ssssssssssss..',
  '..sssssnnsssss..',
  '..sswwwwwwwwss..',
  '...swwwwwwwws...',
  '...sswwmmwwss...',
  '....ssssssss....',
  '.....ssssss.....',
  '...cccsssscc....',
  '..cccccyycccc...',
  '.ccccccyyccccc..',
];
const COACH_PAL: Record<string, string> = {
  t: '#2a8890',
  T: '#46c0b0',
  d: '#1c5a66',
  g: '#c8c4d8',
  s: '#f0c098',
  n: '#d8906e',
  K: '#30305a',
  w: '#f4f0f8',
  m: '#b04a5a',
  c: '#e07448',
  y: '#ffe070',
};

/** 画一句带 *标红* 的话，按宽度断行；返回占了几行 */
function richText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const segs: { ch: string; red: boolean }[] = [];
  let red = false;
  for (const ch of [...text]) {
    if (ch === '*') {
      red = !red;
      continue;
    }
    segs.push({ ch, red });
  }
  let cx = x;
  let cy = y;
  let lines = 1;
  for (const s of segs) {
    const w = g.measureText(s.ch).width;
    if (cx + w > x + maxW) {
      cx = x;
      cy += lh;
      lines++;
    }
    pixText(g, s.ch, cx, cy, s.red ? '#d8404e' : '#30305a');
    cx += w;
  }
  return lines;
}

const DESK_Y = 0.75;
/** 平板：中心 (0, z)、宽 × 深（米，平躺），屏的画布像素 */
const TAB = { z: -0.36, w: 0.72, d: 0.98 };
const SCR = { w: 0.64, d: 0.86, cw: 124, ch: 166 };
const CARD = { w: 0.3, d: 0.2, cw: 60, ch: 40 };

export function tabletStage(d: StageDeps, o: TabletOpts): StageSpec {
  const PITCH = 1.18;
  return {
    f: 'clinic',
    title: TABLET_TXT.title,
    bg: 0x2e2840,
    view: { target: [0, DESK_Y, 0.02], meters: 1.0, pitch: PITCH },
    build(s) {
      const ctx = d.ctx;
      s.light.position.set(-3, 8, 5);
      s.light.target.position.set(0, DESK_Y, 0);
      // ── 桌子、桌上的东西 ──
      {
        const k = sk(ctx);
        k.box(k.m('wood', [0xf0c890, 0xc89a70, 0x6a5470], { ...TOP, edge: 0.15 }), 1.6, 0.05, 2.6, 0, DESK_Y - 0.05, 0);
        const grain = k.m('wood', [0xe0b47c, 0xb88a64, 0x5a4664], TOP);
        for (let i = -6; i <= 6; i++) k.box(grain, 0.004, 0.052, 2.6, i * 0.14 - 0.03, DESK_Y - 0.05, 0);
        // 杯子（右上）：白杯、深色的茶、把手
        k.cyl(k.m('clothWhite', COL.white, ROUND), 0.06, 0.1, 0.42, DESK_Y, -0.62, 14);
        k.cyl(k.m('wood', [0xb07040, 0x8a5038, 0x4a2c30], TOP), 0.05, 0.005, 0.42, DESK_Y + 0.098, -0.62, 12);
        k.geo(
          k.m('clothWhite', COL.white, ROUND),
          new THREE.TorusGeometry(0.03, 0.009, 4, 10).translate(0.48, DESK_Y + 0.055, -0.62),
        );
        // 小仙人掌（左上）：陶盆 + 两截绿
        k.cyl(k.m('clothRed', COL.coral, ROUND), 0.06, 0.07, -0.42, DESK_Y, -0.72, 10);
        k.cyl(k.m('clothTeal', COL.green, ROUND), 0.03, 0.12, -0.42, DESK_Y + 0.07, -0.72, 8);
        k.cyl(k.m('clothTeal', COL.green, ROUND), 0.018, 0.05, -0.385, DESK_Y + 0.12, -0.72, 6);
        // 笔（右边，斜放）、便利贴（左边，黄的）
        k.geo(
          k.m('clothBlue', COL.blue, ROUND),
          new THREE.BoxGeometry(0.014, 0.014, 0.2).rotateY(-0.4).translate(0.43, DESK_Y + 0.007, -0.1),
        );
        k.geo(
          k.m('metal', COL.chrome, ROUND),
          new THREE.BoxGeometry(0.01, 0.01, 0.03).rotateY(-0.4).translate(0.47, DESK_Y + 0.007, -0.01),
        );
        k.box(k.m('clothTeal', [0xfff0a0, 0xf0d870, 0x9a8a70], TOP), 0.14, 0.004, 0.14, -0.43, DESK_Y, -0.2);
        const ink = k.m('ironwork', COL.ink, TOP);
        for (let i = 0; i < 3; i++) k.box(ink, 0.09 - i * 0.02, 0.005, 0.008, -0.44, DESK_Y, -0.24 + i * 0.03);
        // 充电线：从平板右边弯到桌子外面（一根连着的管子）
        const cy = DESK_Y + 0.008;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(TAB.w / 2, cy, TAB.z + 0.3),
          new THREE.Vector3(TAB.w / 2 + 0.08, cy, TAB.z + 0.32),
          new THREE.Vector3(TAB.w / 2 + 0.14, cy, TAB.z + 0.5),
          new THREE.Vector3(TAB.w / 2 + 0.1, cy, TAB.z + 0.75),
          new THREE.Vector3(TAB.w / 2 + 0.3, cy, TAB.z + 0.9),
        ]);
        k.geo(k.m('clothWhite', COL.white, ROUND), new THREE.TubeGeometry(curve, 24, 0.008, 5, false));
        s.root.add(k.done('desk'));
      }
      // ── 平板：深色的壳、一圈黑边、屏 ──
      {
        const k = sk(ctx);
        k.box(k.m('ironwork', [0x5a5a80, 0x3c3c62, 0x24243e], FACE), TAB.w, 0.025, TAB.d, 0, DESK_Y, TAB.z);
        k.box(k.m('ironwork', COL.black, TOP), TAB.w - 0.03, 0.004, TAB.d - 0.03, 0, DESK_Y + 0.025, TAB.z);
        // 顶边一颗摄像头、底边一个圆钮
        k.cyl(
          k.m('ironwork', [0x30305a, 0x24244a, 0x14142a], ROUND),
          0.008,
          0.004,
          0,
          DESK_Y + 0.028,
          TAB.z - TAB.d / 2 + 0.02,
          8,
        );
        const g = k.done('tablet');
        noCast(g);
        s.root.add(g);
      }
      const scr = canvasScreen(SCR.w, SCR.d, SCR.cw, SCR.ch, 'tablet-screen');
      scr.mesh.rotation.x = -Math.PI / 2;
      scr.mesh.position.set(0, DESK_Y + 0.03, TAB.z);
      s.root.add(scr.mesh);

      // ── 屏上画什么 ──
      const rows: TabletCard[] = [...(o.entered ?? [])];
      let said = o.cards.length ? TABLET_TXT.fresh : '';
      let added = false;
      let typing = 0;
      const draw = (t: number) => {
        const g = scr.g;
        const W = SCR.cw;
        const H = SCR.ch;
        g.fillStyle = '#e8f4f4';
        g.fillRect(0, 0, W, H);
        // 顶栏：青色一条 + 时间（几道竖线代替字）+ 电量
        g.fillStyle = '#46c0b0';
        g.fillRect(0, 0, W, 12);
        g.fillStyle = '#e8f4f4';
        g.fillRect(W - 14, 3, 9, 6);
        g.fillStyle = '#46c0b0';
        g.fillRect(W - 13, 4, 3, 4);
        g.fillStyle = '#e8f4f4';
        g.fillRect(W - 5, 5, 1, 2);
        // 头像 + 名字
        g.fillStyle = '#ffffff';
        g.fillRect(4, 16, 36, 40);
        g.strokeStyle = '#8ac8c8';
        g.strokeRect(4.5, 16.5, 35, 39);
        pixArt(g, COACH, 6, 18, COACH_PAL, 2);
        // 对话泡（打字机：一个字一个字出来）
        g.fillStyle = '#ffffff';
        g.fillRect(44, 16, W - 48, 52);
        g.fillStyle = '#30305a';
        g.fillRect(44, 16, W - 48, 1);
        g.fillRect(44, 67, W - 48, 1);
        g.fillRect(44, 16, 1, 52);
        g.fillRect(W - 5, 16, 1, 52);
        g.fillStyle = '#ffffff';
        g.fillRect(40, 28, 5, 6);
        g.fillStyle = '#30305a';
        g.fillRect(40, 27, 5, 1);
        g.fillRect(40, 34, 5, 1);
        g.font = '12px "TD Pixel 12", system-ui';
        const shown = [...said].slice(0, Math.floor(typing)).join('');
        richText(g, shown, 48, 20, W - 56, 14);
        // 有新数据：右上一个红点
        if (o.cards.length && !added) {
          g.fillStyle = '#d8404e';
          g.fillRect(W - 10, 18, 6, 6);
        }
        // 输进去的：一行一张（✓ + 图标 + 名字）
        let y = 76;
        if (rows.length) {
          pixText(g, added ? TABLET_TXT.added : '', 6, y, '#2e9a5a');
          y += 16;
        }
        for (const r of rows) {
          g.fillStyle = '#ffffff';
          g.fillRect(4, y - 1, W - 8, 15);
          pixText(g, '✓', 8, y, '#2e9a5a');
          if (r.icon) iconTo(g, r.icon, 20, y - 1, 1);
          pixText(g, r.label, 40, y, '#30305a');
          y += 17;
        }
        // 没输的时候：中间一块虚线框（卡放进来的地方）+ 一个往下的小箭头一闪一闪
        if (!added && o.cards.length) {
          g.fillStyle = '#8ac8c8';
          const bx = 14;
          const by = 96;
          const bw = W - 28;
          const bh = 52;
          for (let x = bx; x < bx + bw; x += 5) {
            g.fillRect(x, by, 3, 1);
            g.fillRect(x, by + bh, 3, 1);
          }
          for (let yy = by; yy < by + bh; yy += 5) {
            g.fillRect(bx, yy, 1, 3);
            g.fillRect(bx + bw, yy, 1, 3);
          }
          if (Math.floor(t * 2) % 2 === 0) {
            g.fillStyle = '#46c0b0';
            const cx = W / 2;
            g.fillRect(cx - 1, by + 14, 3, 12);
            g.fillRect(cx - 5, by + 24, 11, 2);
            g.fillRect(cx - 3, by + 26, 7, 2);
            g.fillRect(cx - 1, by + 28, 3, 2);
          }
        }
        // 底部一道 home 条
        g.fillStyle = '#b8d8d8';
        g.fillRect(W / 2 - 14, H - 5, 28, 2);
        scr.flush();
      };

      // ── 一叠卡（平板下面，扇开一点）──
      interface Card {
        c: TabletCard;
        g: THREE.Group;
        scr: Screen;
        home: THREE.Vector3;
        yaw: number;
      }
      const pile = new THREE.Group();
      pile.name = 'pile';
      const pileHome = new THREE.Vector3(-0.06, DESK_Y + 0.004, 0.52);
      pile.position.copy(pileHome);
      s.root.add(pile);
      const cards: Card[] = o.cards.map((c, i) => {
        const g = new THREE.Group();
        g.name = `card-${c.id}`;
        const cs = canvasScreen(CARD.w, CARD.d, CARD.cw, CARD.ch, `card-${c.id}-face`);
        cs.mesh.rotation.x = -Math.PI / 2;
        cs.mesh.position.y = 0.005;
        g.add(cs.mesh);
        const k = sk(ctx);
        k.box(k.m('clothWhite', [0xe8dcc8, 0xc8bca8, 0x7a7090], FACE), CARD.w + 0.012, 0.004, CARD.d + 0.012, 0, 0, 0);
        g.add(k.done('card-back'));
        const n = o.cards.length;
        const yaw = (i - (n - 1) / 2) * 0.12;
        const home = new THREE.Vector3((i - (n - 1) / 2) * 0.035, i * 0.008, (n - 1 - i) * -0.025);
        g.position.copy(home);
        g.rotation.y = -yaw;
        pile.add(g);
        const cg = cs.g;
        cg.fillStyle = '#fff8ea';
        cg.fillRect(0, 0, CARD.cw, CARD.ch);
        cg.fillStyle = '#46c0b0';
        cg.fillRect(0, 0, CARD.cw, 4);
        if (c.icon) iconTo(cg, c.icon, 4, 10, 1);
        void pixFontReady().then(() => {
          pixText(cg, c.label, 24, 14, '#30305a');
          cs.flush();
        });
        pixText(cg, c.label, 24, 14, '#30305a');
        cs.flush();
        return { c, g, scr: cs, home, yaw };
      });

      // ── 手 ──
      const rig = mountHand(s, ctx, { rest: [0.8, 0.9] });
      const F = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
      const onDesk = (x: number, y: number, h = 0.04) => {
        const q = s.unproject(x, y, new THREE.Vector3(0, DESK_Y + h, 0));
        const k = (q.y - DESK_Y - h) / F.y;
        return q.addScaledVector(F, -k);
      };
      const screenRect = () => {
        const a = s.project(new THREE.Vector3(-SCR.w / 2, DESK_Y + 0.03, TAB.z - SCR.d / 2));
        const b = s.project(new THREE.Vector3(SCR.w / 2, DESK_Y + 0.03, TAB.z + SCR.d / 2));
        return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
      };
      let dragging = false;
      let pileTarget: THREE.Vector3 | null = null;
      let feed = -1;
      const grab = new THREE.Vector3(0.1, 0.02, 0.06);
      rig.zone({
        name: 'pile',
        at: pile,
        size: 'box',
        pose: 'pinch',
        enabled: () => !added && cards.length > 0 && feed < 0,
        grip: () => s.project(pile.localToWorld(grab.clone())),
        down() {
          dragging = true;
        },
        move(x, y) {
          if (!dragging) return;
          const p = onDesk(x, y);
          pileTarget = p.sub(grab).setY(DESK_Y + 0.06);
        },
        up(x, y) {
          dragging = false;
          const R = screenRect();
          if (x > R.x0 - 20 && x < R.x1 + 20 && y > R.y0 - 20 && y < R.y1 + 40) {
            // 放在屏上：一张张滑进去
            feed = 0;
            pileTarget = new THREE.Vector3(0, DESK_Y + 0.035, TAB.z + 0.05);
          } else pileTarget = null;
        },
      });
      // 平板屏：点一下 = 敲一下屏（头像再说一遍）
      rig.zone({
        name: 'screen',
        at: () => new THREE.Vector3(0, DESK_Y + 0.03, TAB.z - 0.2),
        size: [200, 120],
        pose: 'point',
        enabled: () => feed < 0 && !dragging,
        tap() {
          typing = 0;
        },
      });

      const dbg = {
        pile: () => s.project(pile.localToWorld(grab.clone())),
        screen: () => screenRect(),
        said: () => said,
        added: () => added,
        rows: () => rows.map((r) => r.id),
      };
      (window as unknown as Record<string, unknown>).__tablet = dbg;

      let t = 0;
      let lastDraw = -1;
      if (!o.cards.length) {
        said = o.enter([]);
        added = rows.length > 0;
      }
      draw(0);
      void pixFontReady().then(() => draw(t));
      s.root.userData.tick = (dt: number) => {
        t += dt;
        typing = Math.min([...said].length, typing + dt * 18);
        // 一叠卡跟着手 / 回去 / 在屏上
        const tgt = pileTarget ?? pileHome;
        pile.position.lerp(tgt, 1 - Math.exp(-dt * (dragging ? 30 : 12)));
        if (feed >= 0) {
          // 每 0.22 秒滑进去一张（缩小、往屏里沉）
          feed += dt;
          cards.forEach((cd, i) => {
            const k = Math.max(0, Math.min(1, (feed - 0.25 - (cards.length - 1 - i) * 0.22) / 0.22));
            cd.g.scale.setScalar(1 - k * 0.9);
            cd.g.position.y = cd.home.y - k * 0.03;
            cd.g.visible = k < 1;
            if (k >= 1 && !rows.includes(cd.c)) rows.push(cd.c);
          });
          if (feed > 0.4 + cards.length * 0.22 && !added) {
            added = true;
            // 一行行按查到的顺序排（滑进去是从上面那张开始的）
            rows.splice(0, rows.length, ...(o.entered ?? []), ...o.cards);
            said = o.enter(cards.map((c) => c.c.id));
            typing = 0;
            feed = -1;
            pile.visible = false;
          }
        }
        if (Math.floor(t * 20) !== lastDraw) {
          lastDraw = Math.floor(t * 20);
          draw(t);
        }
      };
      return () => {
        delete (window as unknown as Record<string, unknown>).__tablet;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
