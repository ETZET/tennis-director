// 理疗室的小黑板（STAGES-2，docs/lab/2026-12-01-clinic-demo/stages.md；clinic.md 第 4.4 节"学到一条"、第 8 节第 1 条）：
// 取代浮在地图上的"小黑板"卡片。整屏是理疗室墙上那块黑板的正面特写：木框、粉笔槽（几截粉笔、一块板擦），上面一条条粉笔字（图 + 一句）。
// 新加的那条由总监的手捏着粉笔当场写出来（一笔笔出现：先画图、再一个字一个字），写完一枚黄图钉按在那条旁边（标新的）。
// 什么都不用按：看完点 ✕ 收（一下）。点黑板 = 那条再写一遍。
// 写什么由调用方给（条目列表 + 哪条是新的）；这里不知道病例，只照着写。
// ART-3（judge-r2：小黑板第一次去是空的）：每一行可以带一张粉笔小画（BoardRow.sketch = board-sketch.ts 的 SKETCHES 键，或者 draw 自己画），
// 画在图标后面、字前面，这一行高一些；只有画、没有字的行也行。开局老教练写好的几条 = COACH_START（'coach-yard' 是"根"的线索）。
import * as THREE from 'three';
import { hasIcon, iconSpriteOf, spriteCanvas } from '../../clubsite/hud';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, noCast, ROUND, sk, TOP, WALL } from '../../clubvista/assets/stage-kit';
import { type Chalk, SK_OUT, SKETCHES, type SketchKey, sketch } from './board-sketch';
import { canvasScreen, mountHand, pixFontReady } from './hands';
import type { StageDeps } from './stages';

export const BOARD_TXT = { title: '小黑板' };

export interface BoardRow {
  id: string;
  /** 一句（粉笔写的）；空 = 只有画 */
  text: string;
  /** 前面画一个小图：界面图标 id（画成粉笔的样子） */
  icon?: string;
  /** 一张粉笔小画（board-sketch.ts 的 SKETCHES 键）：画在图标后面、字前面 */
  sketch?: SketchKey;
  /** 自己画（粉笔笔，格子 SK.w × SK.h）；给了就不看 sketch */
  draw?(c: Chalk): void;
  /** 钉在最上面（老教练开局写好的几条）：不管后来学到多少条都不滚走，按给的顺序排在最前 */
  pin?: boolean;
}

/**
 * 开局老教练写好的几条（PLAY-3 接：小黑板第一次去就不空；id 前缀 coach- 不和病例的 lesson id 撞）。
 * 只有画、不写字（要写一句由调用方往 text 里填）：后院有人在练（"根"的线索）· 拍子像主人 · 货架上的东西管一阵又回来
 */
export const COACH_START: readonly BoardRow[] = [
  { id: 'coach-yard', text: '', sketch: 'yard', pin: true },
  { id: 'coach-racket', text: '', sketch: 'racket', pin: true },
  { id: 'coach-loop', text: '', sketch: 'loop', pin: true },
];

export interface BoardOpts {
  rows: BoardRow[];
  /** 哪条是新的（手当场写、黄图钉标）；不给 = 都是旧的 */
  fresh?: string;
  /** 收起来的时候 */
  done?(): void;
}

/** 黑板（米）：中心 y、宽、高；画布（2 CSS 像素一格） */
const BD = { y: 2.0, w: 1.3, h: 2.0 };
const CV = { w: 160, h: 246 };
const ROW_H = 17;
/** 墙上的钟（黑板上方）：钟面中心高 */
const CLOCK_Y = BD.y + BD.h / 2 + 0.38;
const TOP_Y = 6;
const MAX_ROWS = 6;
/** 带小画的一行高多少（小画 SK.h 格 + 上下各一点空） */
const ROW_SK = SK_OUT.h + 3;
const rowH = (r: BoardRow) => (r.sketch || r.draw ? ROW_SK : ROW_H);

/** 粉笔的颜色 */
const CHALK = '#f2f0e4';
const BOARD = '#2f4a44';

/** 稳定的伪随机（按格子算，不用 Math.random：同一条每次写出来一样） */
const hash = (x: number, y: number, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** 一条画到一张透明的小画布上（粉笔：字 + 图），返回每个亮着的格子（按"怎么写"排好顺序） */
function chalkRow(
  row: BoardRow,
  seed: number,
): { cv: HTMLCanvasElement; px: { x: number; y: number; c: string; t: number }[] } {
  const RH = rowH(row);
  const cv = document.createElement('canvas');
  cv.width = CV.w - 12;
  cv.height = RH;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.imageSmoothingEnabled = false;
  let x = 0;
  // 图：界面图标描成粉笔（亮的格子 → 白粉笔，有颜色的 → 淡彩粉笔，深色的描边 → 不画，露出黑板）
  const iconEnd = { x: 0 };
  if (row.icon && hasIcon(row.icon)) {
    const ic = spriteCanvas(iconSpriteOf(row.icon), row.icon, false);
    const ig = ic.getContext('2d') as CanvasRenderingContext2D;
    const d = ig.getImageData(0, 0, ic.width, ic.height).data;
    const oy = Math.max(0, Math.floor((RH - ic.height) / 2));
    for (let j = 0; j < ic.height; j++)
      for (let i = 0; i < ic.width; i++) {
        const o = (j * ic.width + i) * 4;
        if (d[o + 3] < 128) continue;
        const r = d[o];
        const gg = d[o + 1];
        const b = d[o + 2];
        const lum = 0.3 * r + 0.59 * gg + 0.11 * b;
        if (lum < 70) continue;
        const mix = (v: number) => Math.round(v * 0.45 + 255 * 0.55);
        g.fillStyle = lum > 200 ? CHALK : `rgb(${mix(r)},${mix(gg)},${mix(b)})`;
        g.fillRect(i, oy + j, 1, 1);
      }
    x = ic.width + 4;
    iconEnd.x = x;
  }
  // 粉笔小画：画在图标后面；记下每格是第几笔（当场写的时候按笔画顺序出现）
  const skT = new Map<number, number>();
  const draw0 = row.draw ?? (row.sketch ? SKETCHES[row.sketch] : null);
  if (draw0) {
    const oy = Math.max(0, Math.floor((RH - SK_OUT.h) / 2));
    for (const [k, v] of sketch(draw0)) {
      const sx = k % SK_OUT.w;
      const sy = (k - sx) / SK_OUT.w;
      g.fillStyle = v.c;
      g.fillRect(x + sx, oy + sy, 1, 1);
      skT.set((oy + sy) * cv.width + x + sx, v.t);
    }
    x += SK_OUT.w + 4;
  }
  g.font = '12px "TD Pixel 12", system-ui';
  g.textBaseline = 'top';
  g.fillStyle = CHALK;
  // 字竖着放在这一行中间
  const textY = Math.floor((RH - ROW_H) / 2) + 2;
  // 每个字从哪开始（写的时候一个字一个字）
  const starts: number[] = [];
  for (const ch of [...row.text]) {
    starts.push(x);
    g.fillText(ch, x, textY);
    x += g.measureText(ch).width;
  }
  starts.push(x);
  // 粉笔的颗粒：掉一些格子
  const img = g.getImageData(0, 0, cv.width, cv.height);
  const px: { x: number; y: number; c: string; t: number }[] = [];
  for (let j = 0; j < cv.height; j++)
    for (let i = 0; i < cv.width; i++) {
      const o = (j * cv.width + i) * 4;
      if (img.data[o + 3] < 110) {
        img.data[o + 3] = 0;
        continue;
      }
      const st = skT.get(o / 4);
      // 粉笔的颗粒：掉一些格子（小画的线只有 1 格宽，掉得少，不然断成点）
      if (hash(i, j, seed) < (st === undefined ? 0.12 : 0.05)) {
        img.data[o + 3] = 0;
        continue;
      }
      img.data[o + 3] = 255;
      // 写的顺序：图标一整块先画（从上往下）；小画按笔画（占 2 个字的时间）；字一个一个（每个字里大致从上往下、从左往右）
      const skW = skT.size ? 2 : 0;
      let t: number;
      if (i < iconEnd.x) t = (j + i * 0.3) / (RH + iconEnd.x * 0.3);
      else if (st !== undefined) t = 1 + st * skW;
      else {
        let k = 0;
        while (k < starts.length - 2 && i >= starts[k + 1]) k++;
        const w = Math.max(1, starts[k + 1] - starts[k]);
        t = 1 + skW + k + (j / RH) * 0.7 + ((i - starts[k]) / w) * 0.3;
      }
      px.push({ x: i, y: j, c: `rgb(${img.data[o]},${img.data[o + 1]},${img.data[o + 2]})`, t });
    }
  g.putImageData(img, 0, 0);
  px.sort((a, b) => a.t - b.t);
  return { cv, px };
}

/** 板上放得下的最后几条（从新往旧数，按每行的高度；最多 MAX_ROWS 条） */
function fit(all: readonly BoardRow[]): BoardRow[] {
  // 钉住的（老教练那几条）先占最上面，按给的顺序；剩下的高度从最新的往回数，放得下几条放几条（旧的从板上滚走）
  const pinned = all.filter((r) => r.pin);
  const rest = all.filter((r) => !r.pin);
  const out: BoardRow[] = [];
  let h = TOP_Y + pinned.reduce((a, r) => a + rowH(r), 0);
  for (let i = rest.length - 1; i >= 0 && out.length < MAX_ROWS; i--) {
    h += rowH(rest[i]);
    if (h > CV.h - 2) break;
    out.unshift(rest[i]);
  }
  return [...pinned, ...out];
}

export function boardStage(d: StageDeps, o: BoardOpts): StageSpec {
  const rows = fit(o.rows);
  const freshIdx = o.fresh ? rows.findIndex((r) => r.id === o.fresh) : -1;
  return {
    f: 'clinic',
    title: BOARD_TXT.title,
    bg: 0x2c2848,
    // 竖屏：一屏宽 1.5 米（黑板 1.3 宽、2 高，竖着放得下）；横屏一屏高要放得下整块黑板
    view: { target: [0, BD.y - 0.02, 0], meters: innerWidth > innerHeight * 1.1 ? 2.35 : 1.5, pitch: 0.06 },
    build(s) {
      const ctx = d.ctx;
      s.light.position.set(-2, 5, 6);
      s.light.target.position.set(0, BD.y, 0);
      // ── 墙（理疗室的浅青墙，下半截一道深一档的护墙板）、地、墙上的东西 ──
      {
        const k = sk(ctx);
        const wall = k.m('stucco', [0xc8e4dc, 0xa8ccc4, 0x5a7a8a], WALL);
        k.box(wall, 6, 4, 0.1, 0, 0, -0.1);
        k.box(k.m('stucco', [0x8ac4b8, 0x6aa8a0, 0x3a6a78], WALL), 6, 0.9, 0.11, 0, 0, -0.095);
        k.box(k.m('wood', COL.teak, FACE), 6, 0.06, 0.13, 0, 0.9, -0.09);
        k.box(k.m('stucco', [0xb8b4d8, 0x9a96c0, 0x5a5888], TOP), 6, 0.02, 3, 0, -0.02, 1.4);
        // 墙上的钟（黑板上方）
        k.cyl(k.m('clothWhite', COL.white, FACE), 0.15, 0.03, 0, CLOCK_Y - 0.15, -0.05, 18);
        const cvx = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 18).rotateX(Math.PI / 2).translate(0, CLOCK_Y, -0.06);
        k.geo(k.m('clothTeal', COL.teal, ROUND), cvx);
        k.geo(
          k.m('clothWhite', COL.white, FACE),
          new THREE.CylinderGeometry(0.14, 0.14, 0.02, 18).rotateX(Math.PI / 2).translate(0, CLOCK_Y, -0.04),
        );
        k.box(k.m('ironwork', COL.ink, FACE), 0.012, 0.1, 0.01, 0, CLOCK_Y, -0.025);
        k.geo(
          k.m('ironwork', COL.ink, FACE),
          new THREE.BoxGeometry(0.012, 0.07, 0.01).translate(0, 0.035, 0).rotateZ(-1.2).translate(0, CLOCK_Y, -0.022),
        );
        // 左边：一张拉伸的挂图（小人摆着姿势，横屏时看得见）；右边：挂钩上一条毛巾
        const poster = k.m('clothWhite', COL.paper, { ...FACE, lightUp: 0.8 });
        k.box(poster, 0.5, 0.7, 0.01, -1.15, 1.15, -0.04);
        const ink = k.m('clothBlue', COL.navy, FACE);
        for (const [x, y] of [
          [-1.28, 1.6],
          [-1.02, 1.6],
        ] as const) {
          k.box(ink, 0.05, 0.05, 0.01, x, y, -0.03);
          k.box(ink, 0.02, 0.18, 0.01, x, y - 0.18, -0.03);
          k.geo(
            ink,
            new THREE.BoxGeometry(0.15, 0.02, 0.01).rotateZ(x < -1.1 ? 0.6 : -0.3).translate(x, y - 0.06, -0.03),
          );
          k.geo(
            ink,
            new THREE.BoxGeometry(0.02, 0.18, 0.01).rotateZ(x < -1.1 ? 0.3 : -0.5).translate(x, y - 0.26, -0.03),
          );
        }
        k.box(k.m('metal', COL.chrome, ROUND), 0.04, 0.04, 0.06, 1.12, 1.62, -0.05);
        k.box(k.m('clothTeal', COL.teal, FACE), 0.22, 0.5, 0.02, 1.12, 1.12, -0.03);
        k.box(k.m('clothWhite', COL.white, FACE), 0.22, 0.05, 0.022, 1.12, 1.2, -0.028);
        // 地上：左边一小盆虎尾兰（几片竖着的叶子）、右边一只瑞士球（一半在画面外）
        k.cyl(k.m('clothRed', COL.coral, ROUND), 0.1, 0.18, -0.6, 0, 0.3, 12);
        const leaf = k.m('clothTeal', COL.green, FACE);
        for (const [dx, h, a] of [
          [-0.04, 0.34, 0.2],
          [0.0, 0.42, -0.05],
          [0.04, 0.3, -0.3],
          [-0.02, 0.26, 0.45],
        ] as const)
          k.geo(
            leaf,
            new THREE.BoxGeometry(0.05, h, 0.02)
              .translate(0, h / 2, 0)
              .rotateZ(a)
              .translate(-0.6 + dx, 0.17, 0.3),
          );
        k.geo(k.m('clothBlue', COL.blue, ROUND), new THREE.SphereGeometry(0.26, 14, 10).translate(0.78, 0.26, 0.4));
        s.root.add(k.done('wall'));
      }
      // ── 黑板：木框 + 板面（画布）+ 粉笔槽（几截粉笔、一块板擦）──
      {
        const k = sk(ctx);
        const frame = k.m('wood', [0xd89a60, 0xa86a48, 0x5a3e66], { ...FACE, edge: 0.5 });
        const fw = 0.05;
        k.box(frame, BD.w + fw * 2, fw, 0.05, 0, BD.y + BD.h / 2, -0.03);
        k.box(frame, BD.w + fw * 2, fw, 0.05, 0, BD.y - BD.h / 2 - fw, -0.03);
        k.box(frame, fw, BD.h, 0.05, -BD.w / 2 - fw / 2, BD.y - BD.h / 2, -0.03);
        k.box(frame, fw, BD.h, 0.05, BD.w / 2 + fw / 2, BD.y - BD.h / 2, -0.03);
        // 粉笔槽
        k.box(frame, BD.w, 0.025, 0.09, 0, BD.y - BD.h / 2 - fw - 0.02, 0.02);
        const ty = BD.y - BD.h / 2 - fw + 0.005;
        const chalk = k.m('clothWhite', COL.white, ROUND);
        k.box(chalk, 0.07, 0.022, 0.022, -0.42, ty, 0.03);
        k.box(chalk, 0.045, 0.022, 0.022, -0.3, ty, 0.04);
        k.box(k.m('clothTeal', COL.yellow, ROUND), 0.06, 0.022, 0.022, -0.2, ty, 0.03);
        k.box(k.m('clothRed', COL.pink, ROUND), 0.04, 0.022, 0.022, -0.12, ty, 0.035);
        // 板擦：木背 + 灰毡
        k.box(k.m('wood', COL.honey, FACE), 0.16, 0.035, 0.06, 0.36, ty + 0.02, 0.03);
        k.box(k.m('clothWhite', [0xc8c4d8, 0xa8a4bc, 0x6a6890], FACE), 0.16, 0.02, 0.06, 0.36, ty, 0.03);
        s.root.add(k.done('board-frame'));
      }
      const scr = canvasScreen(BD.w, BD.h, CV.w, CV.h, 'board');
      scr.mesh.position.set(0, BD.y, -0.02);
      s.root.add(scr.mesh);

      // ── 板上写什么 ──
      const made = rows.map((r, i) => chalkRow(r, i + 1));
      let freshK = freshIdx >= 0 ? 0 : 1;
      const rowY = (i: number) => TOP_Y + rows.slice(0, i).reduce((a, r) => a + rowH(r), 0);
      const draw = () => {
        const g = scr.g;
        g.fillStyle = BOARD;
        g.fillRect(0, 0, CV.w, CV.h);
        // 擦过的印子：几道浅一档的宽横抹（大块安静，不满铺）
        g.fillStyle = '#365248';
        for (const [x, y, w, h] of [
          [8, 14, 70, 5],
          [60, 50, 80, 4],
          [20, 90, 60, 6],
          [110, 20, 40, 3],
        ])
          g.fillRect(x, y, w, h);
        made.forEach((m, i) => {
          const y = rowY(i);
          if (i !== freshIdx) {
            g.drawImage(m.cv, 8, y);
            return;
          }
          const n = Math.floor(m.px.length * freshK);
          for (let j = 0; j < n; j++) {
            const p = m.px[j];
            g.fillStyle = p.c;
            g.fillRect(8 + p.x, y + p.y, 1, 1);
          }
        });
        scr.flush();
      };
      const redo = () => {
        made.splice(0, made.length, ...rows.map((r, i) => chalkRow(r, i + 1)));
        draw();
      };
      draw();
      void pixFontReady().then(redo);

      // ── 黄图钉（新的那条右边）──
      const pin = new THREE.Group();
      pin.name = 'pin';
      {
        const k = sk(ctx);
        k.geo(
          k.m('clothTeal', COL.yellow, ROUND),
          new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1, 0.7).translate(0, 0, 0.035),
        );
        k.cyl(k.m('clothTeal', COL.yellow, ROUND), 0.018, 0.03, 0, 0, 0.0, 8);
        k.geo(
          k.m('metal', COL.chrome, ROUND),
          new THREE.CylinderGeometry(0.004, 0.004, 0.03, 4).rotateX(Math.PI / 2).translate(0, 0, -0.01),
        );
        const g = k.done('pin');
        g.rotation.x = Math.PI / 2;
        pin.add(g);
      }
      noCast(pin);
      pin.visible = false;
      s.root.add(pin);
      const pinAt = () => {
        if (freshIdx < 0) return null;
        const m = made[freshIdx];
        const right = m.px.reduce((a, p) => Math.max(a, p.x), 0);
        return scr
          .toWorld(Math.min(CV.w - 6, 8 + right + 7), rowY(freshIdx) + rowH(rows[freshIdx]) / 2)
          .add(new THREE.Vector3(0, 0, 0.01));
      };

      // ── 手：捏着一截粉笔写 ──
      const rig = mountHand(s, ctx);
      const chalk = (() => {
        const k = sk(ctx);
        // 粉笔尖在原点（写字的那一点），笔身往右下、朝镜头斜出去（从手指尖底下露出一截白）
        k.box(k.m('clothWhite', [0xffffff, 0xf0ece0, 0xb0aac8], ROUND), 0.022, 0.09, 0.022, 0, -0.09, 0);
        const g = k.done('chalk-held');
        noCast(g);
        g.rotation.set(-0.35, 0, 1.25);
        return g;
      })();
      let writing = freshIdx >= 0;
      let wT = 0;
      let pinT = -1;
      const DUR = () => {
        const m = made[freshIdx];
        const r = rows[freshIdx];
        return m ? 0.35 + [...(r?.text ?? '')].length * 0.2 + (r?.sketch || r?.draw ? 1.4 : 0) : 0;
      };
      const where = () => {
        const m = made[freshIdx];
        if (!m?.px.length) return null;
        const p = m.px[Math.min(m.px.length - 1, Math.floor(m.px.length * freshK))];
        return s.project(scr.toWorld(8 + p.x, rowY(freshIdx) + p.y));
      };
      const startWrite = () => {
        if (freshIdx < 0) return;
        writing = true;
        wT = 0;
        freshK = 0;
        pin.visible = false;
        pinT = -1;
        rig.hand.hold(chalk, new THREE.Vector3());
      };
      if (writing) rig.hand.hold(chalk, new THREE.Vector3());
      rig.lock(() => {
        if (!writing) return null;
        const w = where();
        // 头 0.3 秒：手从左下伸过来
        if (!w) return null;
        const reach = Math.min(1, wT / 0.3);
        const r = rig.where();
        return {
          x: r.x + (w.x - r.x) * (reach < 1 ? reach * 0.5 : 1),
          y: r.y + (w.y - r.y) * (reach < 1 ? reach * 0.5 : 1),
          pose: 'pinch',
        };
      });
      // 点黑板：那条再写一遍
      rig.zone({
        name: 'board',
        at: () => new THREE.Vector3(0, BD.y, 0),
        size: [280, 200],
        pose: 'point',
        enabled: () => !writing,
        tap: startWrite,
      });
      s.onBack = () => {
        o.done?.();
        return false;
      };

      (window as unknown as Record<string, unknown>).__board = {
        writing: () => writing,
        progress: () => freshK,
        pin: () => (pin.visible ? s.project(pin.getWorldPosition(new THREE.Vector3())) : null),
        rows: () => rows.map((r) => r.id),
      };

      let last = -1;
      s.root.userData.tick = (dt0: number) => {
        // 第一帧的 dt 可能很大（开这一幕之前积下的）：一帧最多算 1/20 秒，不然一下就写完了
        const dt = Math.min(dt0, 0.05);
        if (writing) {
          wT += dt;
          freshK = Math.max(0, Math.min(1, (wT - 0.3) / DUR()));
          const key = Math.floor(freshK * 400);
          if (key !== last) {
            last = key;
            draw();
          }
          if (freshK >= 1) {
            writing = false;
            rig.hand.hold(null);
            pinT = 0;
            const p = pinAt();
            if (p) pin.position.copy(p);
            pin.visible = !!p;
          }
        }
        if (pinT >= 0 && pinT < 1) {
          // 图钉按上去：从前面一下扎进板里，弹一下
          pinT = Math.min(1, pinT + dt * 3);
          const p = pinAt();
          if (p) {
            const e = pinT < 0.6 ? pinT / 0.6 : 1;
            pin.position.copy(p).add(new THREE.Vector3(0, 0, (1 - e) * 0.25));
            pin.scale.setScalar(pinT < 0.6 ? 1.3 : 1.3 - (pinT - 0.6) * 0.75);
          }
        }
      };
      return () => {
        delete (window as unknown as Record<string, unknown>).__board;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
