// 复诊纸（STAGES-2，docs/lab/2026-12-01-clinic-demo/stages.md；clinic.md 第 3 节"读复诊纸"、第 4.4 节、第 8 节第 1 条）：
// 取代浮在地图上的橙色"复诊"卡片。整屏是诊室桌上的特写：一块夹板，夹子底下一张封皮（贴着他的名字）；
// 总监的手把封皮翻上去 → 下面那张纸：上回给他的东西（图标）被红笔一道划掉、他现在的样子（一张小脸 + 一句）、
// 夹在纸底下的那张支票被撕成两半（退钱）。读完点 ✕ 或者把夹板拖开 = 收。两下。
// ART-3（judge-r2 评判 A 第 3 条："开局合着，点 ✕ 整张跳过"）：开幕 0.8 秒后手自己去捏封皮、翻开（不用点；点了就早一点翻）；
// 读完之前没有 ✕，只能把夹板往下拖开（夹板下面一个一跳一跳的往下小箭头）；读完（划掉、撕完再停 READ_S 秒）✕ 才出来，两样都行。
// 字只写事实（上回给了什么、他现在什么样、退多少）；不写"其实是什么病"、不写该怎么治（第 0 条）。内容全从参数来。
import * as THREE from 'three';
import { hasIcon } from '../../clubsite/hud';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, noCast, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import { canvasScreen, iconTo, mountHand, pixFontReady, pixText, type Screen } from './hands';
import type { StageDeps } from './stages';

export const PAPER_TXT = { title: '复诊', last: '上回', now: '现在' };

/** 上回给他的一样（治法 / 东西）：界面图标 id 或者自己画 */
export interface PaperThing {
  id: string;
  label: string;
  icon?: string;
  draw?(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void;
}

export type PaperFace = 'sad' | 'dizzy' | 'hurt' | 'meh' | 'happy';

export interface PaperOpts {
  who: string | null;
  /** 他的名字（封皮上、纸头上） */
  name: string;
  /** 上回给了什么（会被红笔划掉）；空 = 不画这一行 */
  last: PaperThing[];
  /** 他现在的样子：一句（他说的 / 看到的）+ 一张小脸（或界面图标 / 自己画） */
  now: {
    text: string;
    face?: PaperFace;
    icon?: string;
    draw?(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void;
  };
  /** 退多少（夹着的那张支票被撕成两半）；0 = 没有支票 */
  refund: number;
  /** 收起来的时候（✕ 或拖开） */
  done?(): void;
}

const DESK_Y = 0.75;
/** 夹板、纸（米）；纸的画布 */
const BOARD = { z: -0.06, w: 0.7, d: 1.14 };
const PAPER = { w: 0.6, d: 1.0, cw: 120, ch: 200 };
const CHECK = { w: 0.4, d: 0.16, cw: 80, ch: 32 };
/** 开幕多久手自己翻开封皮（秒）；手提前多久开始伸过去 */
export const PAPER_AUTO_FLIP = 0.8;
const REACH_S = 0.45;
/** 演完（划掉、撕完）以后再停多久算"读完"：✕ 这才出来（秒） */
export const PAPER_READ_S = 1.6;

/** 往下拖的小箭头（像素：两层往下的尖角），放大 S 倍 */
function dragHint(S: number): HTMLCanvasElement {
  const rows = [
    'XX.....XX',
    '.XX...XX.',
    '..XX.XX..',
    '...XXX...',
    'XX..X..XX',
    '.XX...XX.',
    '..XX.XX..',
    '...XXX...',
    '....X....',
  ];
  const c = document.createElement('canvas');
  c.width = rows[0].length + 2;
  c.height = rows.length + 2;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  // 先描一圈深边（浅桌面、深夹板上都看得见），再画奶白
  for (const [col, off] of [
    ['#30305a', 1],
    ['#fff4d8', 0],
  ] as const)
    for (const [y, r] of rows.entries())
      for (const [x, ch] of [...r].entries()) {
        if (ch !== 'X') continue;
        g.fillStyle = col;
        if (off)
          for (const [dx, dy] of [
            [0, 1],
            [2, 1],
            [1, 0],
            [1, 2],
          ])
            g.fillRect(x + dx, y + dy, 1, 1);
        else g.fillRect(x + 1, y + 1, 1, 1);
      }
  Object.assign(c.style, {
    position: 'absolute',
    width: `${c.width * S}px`,
    height: `${c.height * S}px`,
    imageRendering: 'pixelated',
    pointerEvents: 'none',
    left: '0',
    top: '0',
  });
  return c;
}

/** 小脸（16 × 16 点阵）：一个圆脸 + 不同的眼睛嘴 */
function face(g: CanvasRenderingContext2D, kind: PaperFace, x: number, y: number) {
  const S = '#f6c8a0';
  const D = '#30305a';
  g.fillStyle = '#30305a';
  g.fillRect(x + 4, y, 8, 1);
  g.fillRect(x + 2, y + 1, 12, 1);
  g.fillRect(x + 1, y + 2, 14, 12);
  g.fillRect(x + 2, y + 14, 12, 1);
  g.fillRect(x + 4, y + 15, 8, 1);
  g.fillStyle = S;
  g.fillRect(x + 4, y + 1, 8, 1);
  g.fillRect(x + 2, y + 2, 12, 12);
  g.fillRect(x + 4, y + 14, 8, 1);
  g.fillStyle = D;
  const px = (a: number, b: number) => g.fillRect(x + a, y + b, 1, 1);
  if (kind === 'dizzy') {
    // 两只打圈的眼睛、歪嘴
    for (const ex of [4, 9]) {
      g.fillRect(x + ex, y + 5, 3, 1);
      g.fillRect(x + ex, y + 7, 3, 1);
      px(ex, 6);
      px(ex + 2, 6);
    }
    g.fillRect(x + 6, y + 11, 2, 1);
    g.fillRect(x + 8, y + 10, 2, 1);
  } else if (kind === 'hurt') {
    // > < 眼、扁嘴、一滴汗
    px(4, 5);
    px(5, 6);
    px(4, 7);
    px(11, 5);
    px(10, 6);
    px(11, 7);
    g.fillRect(x + 5, y + 11, 6, 1);
    g.fillStyle = '#7cc4f0';
    g.fillRect(x + 13, y + 3, 1, 2);
  } else {
    g.fillRect(x + 5, y + 6, 2, 2);
    g.fillRect(x + 10, y + 6, 2, 2);
    if (kind === 'sad') {
      g.fillRect(x + 6, y + 11, 4, 1);
      px(5, 12);
      px(10, 12);
    } else if (kind === 'happy') {
      g.fillRect(x + 6, y + 11, 4, 1);
      px(5, 10);
      px(10, 10);
    } else g.fillRect(x + 6, y + 11, 4, 1);
  }
}

/** 一支红笔（笔尖在原点，笔身往 −y） */
function makePen(ctx: StageDeps['ctx']): THREE.Group {
  const k = sk(ctx);
  k.cyl(k.m('clothRed', COL.red, ROUND), 0.012, 0.13, 0, -0.15, 0, 8);
  k.cyl(k.m('clothWhite', COL.white, ROUND), 0.013, 0.03, 0, -0.17, 0, 8);
  k.cyl(k.m('ironwork', COL.dark, ROUND), 0.006, 0.02, 0, -0.02, 0, 6);
  const g = k.done('red-pen');
  noCast(g);
  return g;
}

export function paperStage(d: StageDeps, o: PaperOpts): StageSpec {
  const PITCH = 1.2;
  // 横屏：一屏高只有 1 米看不全夹板，拉远到 1.3 米
  const land = innerWidth > innerHeight * 1.1;
  return {
    f: 'clinic',
    title: `${o.name} · ${PAPER_TXT.title}`,
    bg: 0x2e2840,
    view: { target: [0, DESK_Y, land ? 0.0 : 0.04], meters: land ? 1.3 : 1.0, pitch: PITCH },
    build(s) {
      const ctx = d.ctx;
      s.light.position.set(-3, 8, 5);
      s.light.target.position.set(0, DESK_Y, 0);
      // ── 桌子（诊室的白桌面，一圈木边）+ 桌上的东西：听诊器、一杯水、一盒压舌板 ──
      {
        const k = sk(ctx);
        k.box(
          k.m('stucco', [0xeceaf4, 0xccc8dc, 0x76729a], { ...TOP, edge: 0.12 }),
          3.2,
          0.05,
          2.6,
          0,
          DESK_Y - 0.05,
          0,
        );
        const edge = k.m('wood', [0xd89a60, 0xb07450, 0x5a3e5e], FACE);
        k.box(edge, 3.2, 0.06, 0.04, 0, DESK_Y - 0.07, 1.3);
        // 听诊器（右上）：一圈管子 + 听头
        const tube = new THREE.CatmullRomCurve3(
          [
            [0.32, -0.62],
            [0.46, -0.7],
            [0.5, -0.52],
            [0.4, -0.42],
            [0.3, -0.48],
            [0.36, -0.3],
          ].map(([x, z]) => new THREE.Vector3(x, DESK_Y + 0.01, z)),
        );
        k.geo(k.m('ironwork', COL.dark, ROUND), new THREE.TubeGeometry(tube, 30, 0.012, 5, false));
        k.cyl(k.m('metal', COL.chrome, ROUND), 0.04, 0.02, 0.36, DESK_Y, -0.28, 12);
        // 一杯水（左上）
        k.cyl(k.m('glass', [0xd8f0ff, 0xa8d4f0, 0x5a8ac0], ROUND), 0.05, 0.11, -0.42, DESK_Y, -0.6, 12);
        k.cyl(k.m('glass', COL.water, TOP), 0.044, 0.005, -0.42, DESK_Y + 0.08, -0.6, 12);
        // 一盒压舌板（左下）：小木条露一截
        k.box(k.m('clothWhite', COL.white, FACE), 0.16, 0.05, 0.1, -0.42, DESK_Y, 0.56);
        for (let i = 0; i < 4; i++)
          k.box(k.m('wood', COL.cork, TOP), 0.02, 0.012, 0.12, -0.47 + i * 0.03, DESK_Y + 0.05, 0.54);
        s.root.add(k.done('desk'));
      }
      // ── 夹板：硬纸板 + 顶上一只钢夹 ──
      const board = new THREE.Group();
      board.name = 'clipboard';
      s.root.add(board);
      {
        const k = sk(ctx);
        k.box(
          k.m('wood', [0xc8946a, 0xa0704e, 0x5a3e5e], { ...TOP, edge: 0.3 }),
          BOARD.w,
          0.012,
          BOARD.d,
          0,
          DESK_Y,
          BOARD.z,
        );
        const steel = k.m('metal', COL.chrome, FACE);
        k.box(steel, 0.26, 0.03, 0.07, 0, DESK_Y + 0.012, BOARD.z - BOARD.d / 2 + 0.05);
        k.cyl(k.m('metal', COL.steel, ROUND), 0.02, 0.04, -0.1, DESK_Y + 0.012, BOARD.z - BOARD.d / 2 + 0.05, 8);
        k.cyl(k.m('metal', COL.steel, ROUND), 0.02, 0.04, 0.1, DESK_Y + 0.012, BOARD.z - BOARD.d / 2 + 0.05, 8);
        board.add(k.done('board'));
      }
      const pY = DESK_Y + 0.014;
      const pZ = BOARD.z + 0.04;
      const paper = canvasScreen(PAPER.w, PAPER.d, PAPER.cw, PAPER.ch, 'paper');
      paper.mesh.rotation.x = -Math.PI / 2;
      paper.mesh.position.set(0, pY, pZ);
      board.add(paper.mesh);
      // 夹子压在纸上（纸在夹子底下：再画一遍夹子的前半截）
      {
        const k = sk(ctx);
        k.box(k.m('metal', COL.chrome, FACE), 0.22, 0.02, 0.05, 0, pY, BOARD.z - BOARD.d / 2 + 0.06);
        board.add(k.done('clip-front'));
      }

      // ── 纸上写什么 ──
      const last = o.last.slice(0, 3);
      const ICON = 36;
      const rowLast = 30;
      const rowNow = rowLast + (last.length ? ICON + 30 : 0);
      const strike = last.map(() => 0);
      const iconBox = (i: number) => {
        const n = last.length;
        const gap = 8;
        const w = n * ICON + (n - 1) * gap;
        const x = (PAPER.cw - w) / 2 + i * (ICON + gap);
        return { x, y: rowLast + 12, w: ICON, h: ICON };
      };
      const wrap = (
        g: CanvasRenderingContext2D,
        text: string,
        x: number,
        y: number,
        maxW: number,
        lh: number,
        color: string,
      ) => {
        g.font = '12px "TD Pixel 12", system-ui';
        let line = '';
        let yy = y;
        for (const ch of [...text]) {
          if (g.measureText(line + ch).width > maxW && line) {
            pixText(g, line, x, yy, color);
            line = '';
            yy += lh;
          }
          line += ch;
        }
        if (line) pixText(g, line, x, yy, color);
        return yy + lh;
      };
      const drawPaper = () => {
        const g = paper.g;
        const W = PAPER.cw;
        g.fillStyle = '#fffdf4';
        g.fillRect(0, 0, W, PAPER.ch);
        // 浅蓝的横线（病历纸）
        g.fillStyle = '#dce8f4';
        for (let y = 24; y < PAPER.ch; y += 12) g.fillRect(4, y, W - 8, 1);
        g.fillStyle = '#f0b0a0';
        g.fillRect(14, 0, 1, PAPER.ch);
        // 纸头：名字（大一点的块）+ 一道深线
        pixText(g, o.name, 20, 6, '#30305a');
        g.fillStyle = '#30305a';
        g.fillRect(18, 20, W - 24, 1);
        // 上回：图标一格格，下面写名字；红笔划掉
        if (last.length) {
          pixText(g, PAPER_TXT.last, 20, rowLast - 2, '#8a86a0');
          last.forEach((it, i) => {
            const b = iconBox(i);
            g.fillStyle = '#ffffff';
            g.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
            if (it.draw) it.draw(g, b.x, b.y, b.w, b.h);
            else if (it.icon && hasIcon(it.icon)) iconTo(g, it.icon, b.x + 1, b.y + 1, 2);
            else {
              g.fillStyle = '#c8c4d8';
              g.fillRect(b.x + 8, b.y + 8, b.w - 16, b.h - 16);
            }
            g.font = '12px "TD Pixel 12", system-ui';
            pixText(g, it.label, b.x + b.w / 2, b.y + b.h + 2, '#30305a', { align: 'center' });
            // 红笔：一道从左上划到右下（k = 划到哪了）
            const k = strike[i];
            if (k > 0) {
              const x0 = b.x - 5;
              const y0 = b.y + 4;
              const x1 = b.x + b.w + 5;
              const y1 = b.y + b.h - 2;
              const n = Math.ceil((x1 - x0) * k);
              g.fillStyle = '#e0303e';
              for (let j = 0; j <= n; j++) {
                const xx = x0 + j;
                const yy = Math.round(y0 + ((y1 - y0) * j) / (x1 - x0));
                g.fillRect(xx, yy, 2, 2);
              }
            }
          });
        }
        // 现在：一张小脸（或图标 / 自己画）+ 一句
        pixText(g, PAPER_TXT.now, 20, rowNow - 2, '#8a86a0');
        const fy = rowNow + 12;
        if (o.now.draw) o.now.draw(g, 20, fy, 24, 24);
        else if (o.now.icon && hasIcon(o.now.icon)) iconTo(g, o.now.icon, 20, fy, 1);
        else {
          // 16 × 16 的脸放大 1.5 倍不好看：画两倍在 32 格里
          const tmp = document.createElement('canvas');
          tmp.width = 16;
          tmp.height = 16;
          face(tmp.getContext('2d') as CanvasRenderingContext2D, o.now.face ?? 'meh', 0, 0);
          g.imageSmoothingEnabled = false;
          g.drawImage(tmp, 18, fy - 2, 32, 32);
        }
        wrap(g, o.now.text, 56, fy + 2, W - 62, 13, '#30305a');
        paper.flush();
      };
      drawPaper();
      void pixFontReady().then(drawPaper);

      // ── 支票（夹在纸下半截，两半：撕的时候分开）──
      const checkZ = pZ + PAPER.d / 2 - CHECK.d / 2 - 0.05;
      const halves: { g: THREE.Group; scr: Screen; side: number }[] = [];
      if (o.refund > 0) {
        const full = document.createElement('canvas');
        full.width = CHECK.cw;
        full.height = CHECK.ch;
        const drawFull = () => {
          const g = full.getContext('2d') as CanvasRenderingContext2D;
          g.imageSmoothingEnabled = false;
          g.fillStyle = '#e8f6e4';
          g.fillRect(0, 0, CHECK.cw, CHECK.ch);
          g.fillStyle = '#d4ecd0';
          for (let y = 3; y < CHECK.ch; y += 4) for (let x = (y * 3) % 6; x < CHECK.cw; x += 6) g.fillRect(x, y, 3, 1);
          g.fillStyle = '#58b058';
          g.fillRect(0, 0, CHECK.cw, 3);
          pixText(g, o.name, 4, 6, '#30305a');
          g.fillStyle = '#ffffff';
          g.fillRect(CHECK.cw - 36, CHECK.ch - 15, 32, 12);
          pixText(g, `$${o.refund}`, CHECK.cw - 6, CHECK.ch - 15, '#c04a52', { align: 'right' });
          g.fillStyle = '#30305a';
          for (let x = 4; x < CHECK.cw - 42; x++)
            g.fillRect(x, CHECK.ch - 8 + Math.round(Math.sin(x * 0.7) * 1.5), 1, 1);
          // 左右两半的撕口：锯齿（透明的牙）
          for (const h of halves) {
            const hg = h.scr.g;
            hg.clearRect(0, 0, h.scr.w, h.scr.h);
            hg.drawImage(full, h.side < 0 ? 0 : -CHECK.cw / 2, 0);
            for (let y = 0; y < CHECK.ch; y++) {
              const tooth = Math.abs(((y * 3) % 8) - 4);
              if (h.side < 0) hg.clearRect(CHECK.cw / 2 - tooth, y, tooth + 1, 1);
              else hg.clearRect(0, y, 4 - tooth, 1);
            }
            h.scr.flush();
          }
        };
        for (const side of [-1, 1]) {
          const g = new THREE.Group();
          g.name = `check-${side < 0 ? 'l' : 'r'}`;
          const cs = canvasScreen(CHECK.w / 2, CHECK.d, CHECK.cw / 2, CHECK.ch, g.name);
          (cs.mesh.material as THREE.MeshBasicMaterial).alphaTest = 0.5;
          cs.mesh.rotation.x = -Math.PI / 2;
          g.add(cs.mesh);
          g.position.set((side * CHECK.w) / 4, pY + 0.004, checkZ);
          board.add(g);
          halves.push({ g, scr: cs, side });
        }
        drawFull();
        void pixFontReady().then(drawFull);
      }
      // 一枚回形针别着支票（左上角）
      if (o.refund > 0) {
        const k = sk(ctx);
        const clip = k.m('metal', COL.chrome, ROUND);
        k.box(clip, 0.012, 0.006, 0.08, -CHECK.w / 2 + 0.04, pY + 0.008, checkZ - CHECK.d / 2 + 0.02);
        k.box(clip, 0.03, 0.006, 0.012, -CHECK.w / 2 + 0.05, pY + 0.008, checkZ - CHECK.d / 2 - 0.02);
        const pc = k.done('paperclip');
        halves[0]?.g.add(pc);
        pc.position.x -= halves[0]?.g.position.x ?? 0;
        pc.position.z -= checkZ;
        pc.position.y -= pY + 0.004;
      }

      // ── 封皮（翻上去之前盖着纸）：牛皮纸色，一张贴着名字的白标签 ──
      const hinge = new THREE.Group();
      hinge.name = 'cover-hinge';
      hinge.position.set(0, pY + 0.012, pZ - PAPER.d / 2 + 0.02);
      board.add(hinge);
      const cover = new THREE.Group();
      cover.name = 'cover';
      hinge.add(cover);
      const coverScr = canvasScreen(PAPER.w + 0.02, PAPER.d - 0.02, 60, 100, 'cover-face');
      coverScr.mesh.rotation.x = -Math.PI / 2;
      coverScr.mesh.position.set(0, 0.003, (PAPER.d - 0.02) / 2);
      cover.add(coverScr.mesh);
      {
        const k = sk(ctx);
        k.box(
          k.m('wood', [0xf0c890, 0xd0a070, 0x7a5a6a], FACE),
          PAPER.w + 0.02,
          0.004,
          PAPER.d - 0.02,
          0,
          -0.002,
          (PAPER.d - 0.02) / 2,
        );
        cover.add(k.done('cover-back'));
      }
      const drawCover = () => {
        const g = coverScr.g;
        g.fillStyle = '#f0c890';
        g.fillRect(0, 0, 60, 100);
        g.fillStyle = '#e4b880';
        for (let y = 2; y < 100; y += 5) g.fillRect(0, y, 60, 1);
        // 名字标签
        g.fillStyle = '#fffdf4';
        g.fillRect(8, 26, 44, 20);
        g.fillStyle = '#30305a';
        g.fillRect(8, 26, 44, 1);
        g.fillRect(8, 45, 44, 1);
        pixText(g, o.name, 30, 30, '#30305a', { align: 'center' });
        // 右下：一个往上翻的小角（折过的角，浅一档）
        g.fillStyle = '#fff0c8';
        for (let i = 0; i < 10; i++) g.fillRect(60 - 10 + i, 100 - 10 + (9 - i), 10 - i, 1);
        coverScr.flush();
      };
      drawCover();
      void pixFontReady().then(drawCover);

      // ── 手 ──
      const rig = mountHand(s, ctx);
      const pen = makePen(ctx);
      // 笔尖在手指尖，笔身往右上、朝镜头斜出去（看得见一截）
      pen.rotation.set(-2.2, 0, 0.5);
      pen.visible = false;
      const F = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
      const onDesk = (x: number, y: number) => {
        const q = s.unproject(x, y, new THREE.Vector3(0, DESK_Y, 0));
        return q.addScaledVector(F, -(q.y - DESK_Y) / F.y);
      };
      const toWorld = (x: number, y: number) => paper.toWorld(x, y);
      let phase: 'closed' | 'flip' | 'strike' | 'tear' | 'read' | 'away' = 'closed';
      let T = 0;
      /** 演完以后过了多久（读完 = PAPER_READ_S） */
      let readT = 0;
      const readDone = () => phase === 'read' && readT >= PAPER_READ_S;
      let lockAt: { x: number; y: number; pose: 'pinch' | 'point' } | null = null;
      // 手不出画面（横屏时封皮翻上去那一下会翻到屏幕上沿外面）
      rig.lock(() =>
        lockAt
          ? {
              ...lockAt,
              x: Math.max(24, Math.min(innerWidth - 24, lockAt.x)),
              y: Math.max(36, Math.min(innerHeight - 12, lockAt.y)),
            }
          : null,
      );
      const coverEdge = () => cover.localToWorld(new THREE.Vector3(0.12, 0, PAPER.d - 0.06));
      const flip = () => {
        if (phase !== 'closed') return;
        phase = 'flip';
        T = 0;
      };
      rig.zone({
        name: 'cover',
        at: () => cover.localToWorld(new THREE.Vector3(0, 0, PAPER.d / 2)),
        size: [230, 300],
        pose: 'pinch',
        enabled: () => phase === 'closed',
        tap: flip,
        up(_x, _y, moved) {
          if (moved) flip();
        },
      });
      // 把夹板往下拖开 = 收（翻开以后就能拖：读完之前只认往下，读完以后往哪拖都行）
      let away: THREE.Vector3 | null = null;
      let dragFrom: { x: number; y: number } | null = null;
      rig.zone({
        name: 'paper',
        at: () => board.localToWorld(new THREE.Vector3(0, DESK_Y, BOARD.z)),
        size: [240, 320],
        pose: 'pinch',
        enabled: () => phase === 'strike' || phase === 'tear' || phase === 'read',
        down(x, y) {
          dragFrom = { x, y };
        },
        move(x, y) {
          if (!dragFrom) return;
          board.position.copy(onDesk(x, y).sub(onDesk(dragFrom.x, dragFrom.y)).setY(0));
        },
        up(x, y, moved) {
          const from = dragFrom;
          dragFrom = null;
          const dx = from ? x - from.x : 0;
          const dy = from ? y - from.y : 0;
          const far = Math.hypot(dx, dy) >= 70;
          // 读完之前：只认往下（往下比往旁边多）
          const ok = moved && !!from && far && (readDone() || (dy >= 60 && dy > Math.abs(dx)));
          if (!ok) {
            board.position.set(0, 0, 0);
            return;
          }
          phase = 'away';
          away = board.position.clone().normalize().multiplyScalar(2.2);
          if (away.lengthSq() < 1e-6) away.set(0, 0, 2.2);
          rig.hand.hold(null);
          pen.visible = false;
          setTimeout(() => {
            o.done?.();
            s.close(true);
          }, 350);
        },
      });
      // ✕：读完以后才出来（读完之前藏着：只能往下拖开）；出来以后点了照样收
      const xBtns = s.el.parentElement?.querySelector<HTMLElement>('.stg-btns') ?? null;
      const showX = (on: boolean) => {
        if (!xBtns) return;
        xBtns.style.visibility = on ? '' : 'hidden';
        xBtns.style.pointerEvents = on ? '' : 'none';
      };
      showX(false);
      s.onBack = () => {
        // 藏着的时候（键盘 / 脚本点到）不收
        if (!readDone() && phase !== 'away') return true;
        o.done?.();
        return false;
      };
      // 夹板下面往下拖的小箭头（翻开以后才出，一跳一跳）
      const hintS = Math.max(3, Math.round(Math.min(innerWidth, innerHeight) / 110));
      const hint = dragHint(hintS);
      hint.className = 'paper-drag-hint';
      hint.style.visibility = 'hidden';
      s.el.appendChild(hint);

      (window as unknown as Record<string, unknown>).__paper = {
        phase: () => phase,
        /** 读完了没有（✕ 出来了没有） */
        read: () => readDone(),
        xShown: () => xBtns?.style.visibility !== 'hidden',
        cover: () => s.project(cover.localToWorld(new THREE.Vector3(0, 0, PAPER.d / 2))),
        board: () => s.project(board.localToWorld(new THREE.Vector3(0, DESK_Y, BOARD.z))),
        struck: () => strike.slice(),
        torn: () => (halves.length ? halves[1].g.position.x - halves[0].g.position.x > CHECK.w / 2 + 0.05 : null),
      };

      let lastDraw = -1;
      s.root.userData.tick = (dt0: number) => {
        // 第一帧的 dt 可能很大（开这一幕之前积下的）：一帧最多算 1/20 秒
        const dt = Math.min(dt0, 0.05);
        T += dt;
        if (phase === 'closed') {
          // 开幕 PAPER_AUTO_FLIP 秒后手自己翻开：先伸过去捏住封皮的下边
          if (T >= PAPER_AUTO_FLIP - REACH_S) lockAt = { ...s.project(coverEdge()), pose: 'pinch' };
          if (T >= PAPER_AUTO_FLIP) flip();
        } else if (phase === 'flip') {
          // 手捏住封皮的下边，翻上去（绕夹子那条边转）
          const k = Math.min(1, T / 0.55);
          const e = k * k * (3 - 2 * k);
          hinge.rotation.x = -e * 2.95;
          lockAt = { ...s.project(coverEdge()), pose: 'pinch' };
          if (k >= 1) {
            phase = last.length ? 'strike' : o.refund > 0 ? 'tear' : 'read';
            T = 0;
            if (phase === 'strike') {
              rig.hand.hold(pen, new THREE.Vector3());
              pen.visible = true;
            }
          }
        } else if (phase === 'strike') {
          // 红笔一道道划掉（每样 0.45 秒）
          const per = 0.45;
          const i = Math.min(last.length - 1, Math.floor(T / per));
          const k = Math.min(1, (T - i * per) / (per * 0.8));
          for (let j = 0; j < i; j++) strike[j] = 1;
          strike[i] = Math.max(0, k);
          const b = iconBox(i);
          const x0 = b.x - 5;
          const y0 = b.y + 4;
          const x1 = b.x + b.w + 5;
          const y1 = b.y + b.h - 2;
          lockAt = { ...s.project(toWorld(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)), pose: 'pinch' };
          if (Math.floor(T * 30) !== lastDraw) {
            lastDraw = Math.floor(T * 30);
            drawPaper();
          }
          if (T >= per * last.length + 0.15) {
            strike.fill(1);
            drawPaper();
            rig.hand.hold(null);
            pen.visible = false;
            phase = o.refund > 0 ? 'tear' : 'read';
            T = 0;
          }
        } else if (phase === 'tear') {
          // 手捏住支票的右半边，往右上一扯：两半分开、各转一点
          const R = halves[1];
          const L = halves[0];
          const reach = Math.min(1, T / 0.3);
          const k = Math.max(0, Math.min(1, (T - 0.3) / 0.45));
          const e = k * k * (3 - 2 * k);
          R.g.position.set(CHECK.w / 4 + e * 0.12, pY + 0.004 + e * 0.01, checkZ - e * 0.05);
          R.g.rotation.y = e * 0.35;
          L.g.position.set(-CHECK.w / 4 - e * 0.03, pY + 0.004, checkZ + e * 0.02);
          L.g.rotation.y = -e * 0.12;
          const corner = R.g.localToWorld(new THREE.Vector3(CHECK.w / 4 - 0.03, 0, -CHECK.d / 2 + 0.03));
          const p = s.project(corner);
          const w = rig.where();
          lockAt =
            reach < 1
              ? { x: w.x + (p.x - w.x) * reach, y: w.y + (p.y - w.y) * reach, pose: 'pinch' }
              : { ...p, pose: 'pinch' };
          if (T >= 0.95) {
            phase = 'read';
            T = 0;
          }
        } else if (phase === 'read' || phase === 'away') {
          lockAt = null;
          if (phase === 'read') {
            readT += dt;
            if (readDone()) showX(true);
          }
          if (away) board.position.lerp(away, 1 - Math.exp(-dt * 8));
        }
        // 往下拖的小箭头：翻开以后、收走以前；在夹板下沿下面一点，一跳一跳
        const showHint = phase === 'strike' || phase === 'tear' || phase === 'read';
        hint.style.visibility = showHint ? 'visible' : 'hidden';
        if (showHint) {
          const p = s.project(board.localToWorld(new THREE.Vector3(0, DESK_Y, BOARD.z + BOARD.d / 2)));
          const bob = Math.floor(performance.now() / 450) % 2 ? hintS * 2 : 0;
          const hw = hint.width * hintS;
          const x = Math.max(8, Math.min(innerWidth - hw - 8, p.x - hw / 2));
          const y = Math.min(innerHeight - hint.height * hintS - 70, p.y + 10 + bob);
          hint.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        }
      };
      return () => {
        delete (window as unknown as Record<string, unknown>).__paper;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
