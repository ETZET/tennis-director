// 扩建图纸（STAGES，docs/lab/2026-12-01-clinic-demo/stages.md；clinic.md 第 6.2 节）：走进空房间点"待建"牌 → 这一幕。
// 从上往下看一张木桌：桌上摊开一张门诊楼的蓝图（白线画的房间，你点的那间空房间亮着黄），下面几张房间卡（图 + 名字 + 价钱），
// 右下一枚红印章在印泥上。总监的手：捏一张卡拖到亮着的房间上 → 拿起印章盖下去 = 付钱。两下。
// 钱不够的卡是灰的：按它只会抖一下，拖不动。卡上只写名字和价钱（总监现在付的东西），开了以后能干什么不写（第 0 条）。
// 房间、卡、价钱都从参数来（SIM 的 clinic-build 定）；这里只演、只报结果。
import * as THREE from 'three';
import { hasIcon } from '../../clubsite/hud';
import type { StageSpec } from '../../clubsite/stage/stage';
import { COL, FACE, noCast, ROUND, sk, TOP } from '../../clubvista/assets/stage-kit';
import { canvasScreen, iconTo, mountHand, pixFontReady, pixText, type Screen } from './hands';
import type { StageDeps } from './stages';

export const BUILD_TXT = { title: '扩建', paid: '付讫' };

/** 图纸上的一间（格子坐标：cols × rows 的网格里 x, y, w, h） */
export interface PlanRoom {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** room 建好的房间（白线 + 一个小图）· slot 空房间（虚线）· hall 走廊 / 大堂（没有门的一大块） */
  kind?: 'room' | 'slot' | 'hall';
  /** 房间里画的小图（界面图标 id 或占位的图：xray / surgery / diet / gym / string / store / exam / video / fit / physio / desk） */
  mark?: string;
}
export interface Plan {
  cols: number;
  rows: number;
  rooms: PlanRoom[];
}

export interface BuildCard {
  id: string;
  /** 卡上的名字（房间叫什么） */
  label: string;
  /** 价钱（卡上印着） */
  price: number;
  /** 卡上的图：画好的小图 xray（骨头片子）/ kitchen（一盘吃的）/ quiet（月亮 zzz）/ surgery / floor2 / gym，或界面图标 id */
  icon?: string;
  /** 自己画卡上的图（画布、左上角、宽、高） */
  draw?(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void;
}

export interface BuildResult {
  slot: string;
  card: string;
  price: number;
}

export interface BuildOpts {
  /** 楼的平面（默认 clinic.md 第 7 节的 1F） */
  plan?: Plan;
  /** 亮着的那间（点了它的"待建"牌） */
  lit: string;
  cards: BuildCard[];
  /** 现在有多少钱（卡灰不灰） */
  cash: number;
  /** 盖章那一下：真去付钱（SIM 的 buildRoom）；返回 false = 没付成，卡退回来 */
  pay(card: string): boolean;
  done?(r: BuildResult): void;
}

/** clinic.md 第 7 节的 1F：北排器材库、穿线间、两间空的；中排诊室、录像室、体能室、理疗室；南边候诊 + 前台，右下一间空的 */
export const PLAN_1F: Plan = {
  cols: 4,
  rows: 3.6,
  rooms: [
    { id: 'store', x: 0, y: 0, w: 1, h: 1, mark: 'store' },
    { id: 'string', x: 1, y: 0, w: 1, h: 1, mark: 'string' },
    { id: 'slot-a', x: 2, y: 0, w: 1, h: 1, kind: 'slot' },
    { id: 'slot-b', x: 3, y: 0, w: 1, h: 1, kind: 'slot' },
    { id: 'hall', x: 0, y: 1, w: 4, h: 0.5, kind: 'hall' },
    { id: 'exam', x: 0, y: 1.5, w: 1, h: 1, mark: 'exam' },
    { id: 'video', x: 1, y: 1.5, w: 1, h: 1, mark: 'video' },
    { id: 'fit', x: 2, y: 1.5, w: 1, h: 1, mark: 'fit' },
    { id: 'physio', x: 3, y: 1.5, w: 1, h: 1, mark: 'physio' },
    { id: 'lobby', x: 0, y: 2.5, w: 3, h: 1.1, kind: 'hall', mark: 'desk' },
    { id: 'slot-c', x: 3, y: 2.5, w: 1, h: 1.1, kind: 'slot' },
  ],
};

// ── 小图（占位的点阵：图纸上白线、卡上墨色）────────────────────────────────────────

const PICTO: Record<string, readonly string[]> = {
  xray: ['.#####.', '#.....#', '#.###.#', '#..#..#', '#.###.#', '#..#..#', '#.###.#', '#.....#', '.#####.'],
  surgery: ['...#...', '...#...', '.#####.', '...#...', '...#...', '.......', '##.....', '.##....', '..####.'],
  diet: ['...#...', '..#....', '.####..', '######.', '######.', '######.', '.####..', '..##...'],
  gym: ['#.....#', '#.....#', '##...##', '#######', '##...##', '#.....#', '#.....#'],
  floor2: ['.....##', '.....#.', '...###.', '...#...', '.###...', '.#.....', '##.....'],
  store: ['#######', '#.....#', '#######', '#.....#', '#######', '#.....#', '#######'],
  string: ['..###..', '.#.#.#.', '#######', '.#.#.#.', '..###..', '...#...', '...#...'],
  exam: ['.......', '.......', '#......', '#######', '#.....#', '#.....#'],
  video: ['.#####.', '.#...#.', '.#####.', '...#...', '..#.#..', '.#...#.'],
  fit: ['.......', '.....#.', '.#####.', '#.....#', '#######', '.#...#.'],
  physio: ['#......', '#######', '#.....#', '.......', '#######', '#.....#'],
  desk: ['.......', '#######', '#.....#', '#.....#', '.......'],
};

function picto(g: CanvasRenderingContext2D, key: string, x: number, y: number, cell: number, color: string) {
  const rows = PICTO[key];
  if (!rows) {
    if (hasIcon(key)) iconTo(g, key, x, y, Math.max(1, Math.round(cell / 2)));
    return;
  }
  g.fillStyle = color;
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') g.fillRect(x + i * cell, y + j * cell, cell, cell);
  });
}

// ── 卡上的小图（第 2 轮评判：光看名字看不出这间房能干什么）：画这间房里的一样东西，不写治什么 ──────────────

/** 卡上的图：36 × 26 画布像素的一块（x, y 左上）。认得的 key 画专门的图，不认得的落回小点阵 */
function cardArt(g: CanvasRenderingContext2D, key: string, x: number, y: number, w: number, h: number): boolean {
  const r = (c: string, a: number, b: number, ww: number, hh: number) => {
    g.fillStyle = c;
    g.fillRect(x + a, y + b, ww, hh);
  };
  if (key === 'xray') {
    // 一张骨头片子：深蓝的胶片、白边，里面一根上臂骨 + 两根小臂骨（两头鼓起来的骨节）
    r('#c8d8e8', 0, 0, w, h);
    r('#1e2c48', 2, 2, w - 4, h - 4);
    r('#2a3c60', 3, 3, w - 6, 3);
    // 一根骨头：中间一截 3 格粗，两头各鼓成两个圆疙瘩
    const bone = (bx: number, by: number, len: number) => {
      r('#f4f8ff', bx + 3, by, len - 6, 3);
      r('#a8c0e0', bx + 3, by + 3, len - 6, 1);
      for (const ex of [bx, bx + len - 4]) {
        r('#f4f8ff', ex, by - 2, 4, 3);
        r('#f4f8ff', ex, by + 2, 4, 3);
        r('#f4f8ff', ex + 1, by - 3, 2, 1);
        r('#f4f8ff', ex + 1, by + 5, 2, 1);
      }
    };
    bone(5, 8, 26);
    bone(5, 16, 26);
    // 片角一个 R
    r('#f4f8ff', 4, h - 8, 1, 4);
    r('#f4f8ff', 5, h - 8, 2, 1);
    r('#f4f8ff', 6, h - 7, 1, 1);
    r('#f4f8ff', 5, h - 6, 1, 1);
    r('#f4f8ff', 6, h - 5, 1, 1);
    return true;
  }
  if (key === 'kitchen' || key === 'diet') {
    // 一盘吃的：红白格子的桌布、白盘子、盘里一只鸡腿 + 一片菜叶 + 一个荷包蛋，旁边一把叉子
    for (let j = 0; j < h; j += 4) for (let i = 0; i < w; i += 4) r((i + j) % 8 ? '#f6e8dc' : '#e8807a', i, j, 4, 4);
    const cx = w / 2 - 2;
    const cy = h / 2;
    g.fillStyle = '#8a86a4';
    g.beginPath();
    g.ellipse(x + cx, y + cy + 1, 12, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(x + cx, y + cy, 12, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e8e4f0';
    g.beginPath();
    g.ellipse(x + cx, y + cy, 8, 6, 0, 0, Math.PI * 2);
    g.fill();
    // 鸡腿
    r('#c0784a', cx - 6, cy - 3, 6, 4);
    r('#a85a3a', cx - 6, cy, 6, 1);
    r('#fff4dc', cx, cy - 2, 3, 1);
    r('#fff4dc', cx + 2, cy - 3, 1, 3);
    // 荷包蛋
    r('#ffffff', cx + 1, cy + 1, 5, 3);
    r('#ffd040', cx + 2, cy + 2, 2, 1);
    // 菜叶
    r('#58b058', cx - 4, cy + 2, 3, 2);
    r('#8ce070', cx - 3, cy + 2, 1, 1);
    // 叉子
    r('#b8c0d8', w - 6, 5, 1, h - 10);
    r('#b8c0d8', w - 8, 5, 5, 1);
    r('#b8c0d8', w - 8, 3, 1, 2);
    r('#b8c0d8', w - 6, 3, 1, 2);
    r('#b8c0d8', w - 4, 3, 1, 2);
    return true;
  }
  if (key === 'quiet') {
    // 夜里：深蓝的天、一弯黄月亮、z z Z 一个比一个大、几颗星
    r('#28305e', 0, 0, w, h);
    g.fillStyle = '#ffe070';
    g.beginPath();
    g.arc(x + 11, y + 13, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#28305e';
    g.beginPath();
    g.arc(x + 14, y + 11, 6, 0, Math.PI * 2);
    g.fill();
    const z = (zx: number, zy: number, n: number) => {
      r('#f4f0f8', zx, zy, n, 1);
      for (let i = 0; i < n; i++) r('#f4f0f8', zx + n - 1 - i, zy + i, 1, 1);
      r('#f4f0f8', zx, zy + n - 1, n, 1);
    };
    z(20, 15, 3);
    z(24, 10, 4);
    z(29, 4, 5);
    r('#c8c4e8', 4, 3, 1, 1);
    r('#c8c4e8', 22, 22, 1, 1);
    r('#c8c4e8', 31, 20, 1, 1);
    return true;
  }
  if (key === 'surgery') {
    // 手术灯（三个亮圆）+ 底下一把手术刀
    r('#d4ecdc', 0, 0, w, h);
    r('#8a92b4', w / 2 - 1, 0, 2, 5);
    g.fillStyle = '#5a6090';
    g.beginPath();
    g.ellipse(x + w / 2, y + 8, 13, 5, 0, 0, Math.PI * 2);
    g.fill();
    for (const dx of [-7, 0, 7]) {
      g.fillStyle = '#fff8c0';
      g.beginPath();
      g.arc(x + w / 2 + dx, y + 8, 2.5, 0, Math.PI * 2);
      g.fill();
    }
    r('#b8c0d8', 6, h - 7, 16, 2);
    r('#5a6090', 22, h - 8, 9, 4);
    r('#eef2fa', 6, h - 7, 8, 1);
    return true;
  }
  if (key === 'floor2') {
    // 房子的剖面：一楼、楼梯、上面多一层（2）
    r('#dce8f4', 0, 0, w, h);
    r('#3a78c8', 6, 12, 24, 12);
    r('#6aa8f0', 6, 2, 24, 9);
    for (let i = 0; i < 4; i++) r('#fff8ea', 10 + i * 3, 21 - i * 3, 3, 2);
    r('#fff8ea', 22, 4, 2, 1);
    r('#fff8ea', 23, 5, 1, 1);
    r('#fff8ea', 22, 6, 2, 1);
    r('#fff8ea', 22, 7, 1, 1);
    r('#fff8ea', 22, 8, 2, 1);
    return true;
  }
  if (key === 'gym') {
    r('#dce8f4', 0, 0, w, h);
    r('#30305a', 8, h / 2 - 1, w - 16, 2);
    r('#30305a', 6, h / 2 - 6, 4, 12);
    r('#30305a', w - 10, h / 2 - 6, 4, 12);
    return true;
  }
  return false;
}

// ── 这一幕 ──────────────────────────────────────────────────────────────────────

const DESK_Y = 0.75;
/** 蓝图：宽 × 深（米），画布像素（摆在哪看横竖屏，见 layout） */
const BP = { w: 0.86, d: 0.62, cw: 172, ch: 124 };

/**
 * 桌上的东西摆在哪（[x, z] 米）。竖屏：图纸在上、卡一排在中间、印章右下；横屏（第 2 轮评判：顶部被切掉）：
 * 镜头一屏高 1 米只看得见桌子深 1 米，图纸放左半边、卡和印章放右半边。
 */
function layout(land: boolean) {
  return land
    ? {
        target: [0, DESK_Y, 0] as [number, number, number],
        bp: [-0.5, -0.03],
        cards: [0.5, -0.12],
        pad: [0.62, 0.3],
        cup: [0.1, 0.32],
        ruler: [-0.02, 0.38, 1.45],
      }
    : {
        target: [0, DESK_Y, 0.04] as [number, number, number],
        bp: [0, -0.5],
        cards: [0, 0.25],
        pad: [0.3, 0.66],
        cup: [-0.36, 0.6],
        ruler: [0.43, -0.05, -0.12],
      };
}
/** 卡：宽 × 深（米），画布像素 */
const CARD = { w: 0.24, d: 0.32, cw: 48, ch: 64 };

export function buildStage(d: StageDeps, o: BuildOpts): StageSpec {
  const plan = o.plan ?? PLAN_1F;
  const PITCH = 1.25;
  const L = layout(innerWidth > innerHeight * 1.1);
  return {
    f: 'clinic',
    title: BUILD_TXT.title,
    bg: 0x3a2e48,
    view: { target: L.target, meters: 1.0, pitch: PITCH },
    build(s) {
      const ctx = d.ctx;
      void pixFontReady().then(() => {
        drawPlan(0);
        for (const c of cards) drawCard(c);
      });
      s.light.position.set(-3, 8, 4);
      s.light.target.position.set(0, DESK_Y, 0);

      // ── 桌子 + 桌上的小东西 ──
      {
        const k = sk(ctx);
        const wood = k.m('wood', [0xd89a60, 0xb07450, 0x5a3e5e], { ...TOP, edge: 0.15 });
        // 桌面 2.6 × 2.6 米：竖屏、横屏都铺满一屏
        k.box(wood, 2.6, 0.05, 2.6, 0, DESK_Y - 0.05, 0);
        // 木纹：几道深一档的长缝
        const grain = k.m('wood', [0xc08850, 0x9a6448, 0x4a3254], TOP);
        for (let i = -10; i <= 10; i++) k.box(grain, 0.004, 0.052, 2.6, i * 0.13 + 0.02, DESK_Y - 0.05, 0);
        // 咖啡杯、铅笔、一枚回形针（竖屏左下、横屏中下）、尺子
        const [cx, cz] = L.cup;
        k.cyl(k.m('clothWhite', COL.white, ROUND), 0.05, 0.09, cx, DESK_Y, cz, 14);
        k.cyl(k.m('wood', [0x8a5a40, 0x6a4038, 0x3a2830], TOP), 0.042, 0.005, cx, DESK_Y + 0.088, cz, 12);
        k.geo(
          k.m('clothWhite', COL.white, ROUND),
          new THREE.TorusGeometry(0.025, 0.008, 4, 10).translate(cx + 0.05, DESK_Y + 0.05, cz),
        );
        k.geo(
          k.m('clothTeal', COL.yellow, ROUND),
          new THREE.BoxGeometry(0.014, 0.014, 0.2).rotateY(0.5).translate(cx + 0.16, DESK_Y + 0.007, cz + 0.1),
        );
        k.geo(
          k.m('clothRed', COL.coral, ROUND),
          new THREE.BoxGeometry(0.015, 0.015, 0.02).rotateY(0.5).translate(cx + 0.111, DESK_Y + 0.007, cz + 0.016),
        );
        const [rx, rz, ry] = L.ruler;
        k.geo(
          k.m('metal', COL.steel, TOP),
          new THREE.BoxGeometry(0.05, 0.004, 0.34).rotateY(ry).translate(rx, DESK_Y + 0.002, rz),
        );
        // 图纸四角压着的东西：左上一卷胶带、右上一块镇纸
        const [bx, bz] = L.bp;
        k.cyl(
          k.m('clothWhite', [0xf0e4c8, 0xd0c0a8, 0x7a7090], ROUND),
          0.035,
          0.025,
          bx - 0.4,
          DESK_Y + 0.004,
          bz - 0.3,
          12,
        );
        k.box(k.m('metal', COL.dark, FACE), 0.1, 0.03, 0.05, bx + 0.4, DESK_Y + 0.004, bz - 0.3);
        const g = k.done('desk');
        s.root.add(g);
      }
      // ── 蓝图 ──
      const bp = canvasScreen(BP.w, BP.d, BP.cw, BP.ch, 'blueprint');
      bp.mesh.rotation.x = -Math.PI / 2;
      bp.mesh.position.set(L.bp[0], DESK_Y + 0.003, L.bp[1]);
      s.root.add(bp.mesh);
      const GX = 8;
      const GY = 8;
      const cellW = (BP.cw - GX * 2) / plan.cols;
      const cellH = (BP.ch - GY * 2 - 8) / plan.rows;
      const rectOf = (r: PlanRoom) => ({ x: GX + r.x * cellW, y: GY + r.y * cellH, w: r.w * cellW, h: r.h * cellH });
      let filled: { card: BuildCard; paid: boolean } | null = null;
      function drawPlan(t: number) {
        const g = bp.g;
        g.fillStyle = '#2a5a9a';
        g.fillRect(0, 0, BP.cw, BP.ch);
        g.fillStyle = '#3468a8';
        for (let x = 0; x < BP.cw; x += 6) g.fillRect(x, 0, 1, BP.ch);
        for (let y = 0; y < BP.ch; y += 6) g.fillRect(0, y, BP.cw, 1);
        // 纸边一圈白框
        g.strokeStyle = '#d8e8ff';
        g.lineWidth = 1;
        g.strokeRect(2.5, 2.5, BP.cw - 5, BP.ch - 5);
        for (const r of plan.rooms) {
          const q = rectOf(r);
          if (r.kind === 'slot') {
            const lit = r.id === o.lit;
            if (lit) {
              const a = 0.45 + Math.sin(t * 3.2) * 0.15;
              g.fillStyle = `rgba(255,224,112,${filled ? 0.25 : a})`;
              g.fillRect(q.x + 1, q.y + 1, q.w - 2, q.h - 2);
            }
            // 虚线框
            g.fillStyle = lit ? '#ffe070' : '#a8c8f0';
            for (let x = q.x; x < q.x + q.w; x += 4) {
              g.fillRect(x, q.y, 2, 1);
              g.fillRect(x, q.y + q.h - 1, 2, 1);
            }
            for (let y = q.y; y < q.y + q.h; y += 4) {
              g.fillRect(q.x, y, 1, 2);
              g.fillRect(q.x + q.w - 1, y, 1, 2);
            }
            continue;
          }
          g.strokeStyle = '#eef6ff';
          g.lineWidth = r.kind === 'hall' ? 1 : 2;
          g.strokeRect(q.x + 0.5, q.y + 0.5, q.w - 1, q.h - 1);
          // 门（墙上一道缺口 + 一条弧）
          if (r.kind !== 'hall') {
            g.fillStyle = '#2a5a9a';
            const dx = q.x + q.w / 2 - 4;
            const dy = r.y < 1 ? q.y + q.h - 2 : q.y;
            g.fillRect(dx, dy, 8, 3);
          }
          if (r.mark) picto(g, r.mark, q.x + q.w / 2 - 7, q.y + q.h / 2 - 8, 2, '#d8e8ff');
        }
        // 右下的图签（几道线）+ 指北针
        g.fillStyle = '#d8e8ff';
        g.fillRect(BP.cw - 44, BP.ch - 14, 38, 1);
        g.fillRect(BP.cw - 44, BP.ch - 10, 24, 1);
        g.fillRect(BP.cw - 44, BP.ch - 6, 30, 1);
        g.fillRect(10, BP.ch - 14, 1, 9);
        g.fillRect(8, BP.ch - 12, 5, 1);
        bp.flush();
      }
      // 图纸上亮着那间在屏幕上的框
      const litRoom = plan.rooms.find((r) => r.id === o.lit) ?? plan.rooms.find((r) => r.kind === 'slot');
      const litWorld = () => {
        if (!litRoom) return null;
        const q = rectOf(litRoom);
        const a = bp.toWorld(q.x, q.y);
        const b = bp.toWorld(q.x + q.w, q.y + q.h);
        // canvasScreen 的 toWorld 按平片自己的朝向算（平躺：画布的 y 往 +z）
        return { a, b, c: a.clone().lerp(b, 0.5), w: Math.abs(b.x - a.x), d: Math.abs(b.z - a.z) };
      };
      const litScreen = () => {
        const L = litWorld();
        if (!L) return null;
        const p = s.project(L.a);
        const q = s.project(L.b);
        return { x0: Math.min(p.x, q.x), y0: Math.min(p.y, q.y), x1: Math.max(p.x, q.x), y1: Math.max(p.y, q.y) };
      };

      // ── 房间卡 ──
      interface Card {
        c: BuildCard;
        g: THREE.Group;
        scr: Screen;
        home: THREE.Vector3;
        poor: boolean;
        shake: number;
        lift: number;
        target: THREE.Vector3 | null;
        scale: number;
      }
      const n = o.cards.length;
      const gap = 0.04;
      const total = n * CARD.w + (n - 1) * gap;
      const cards: Card[] = o.cards.map((c, i) => {
        const g = new THREE.Group();
        g.name = `card-${c.id}`;
        const scr = canvasScreen(CARD.w, CARD.d, CARD.cw, CARD.ch, `card-${c.id}-face`);
        scr.mesh.rotation.x = -Math.PI / 2;
        scr.mesh.position.y = 0.006;
        g.add(scr.mesh);
        const k = sk(ctx);
        k.box(k.m('clothWhite', [0xe8dcc8, 0xc8bca8, 0x7a7090], FACE), CARD.w + 0.012, 0.005, CARD.d + 0.012, 0, 0, 0);
        g.add(k.done('card-back'));
        const home = new THREE.Vector3(
          L.cards[0] - total / 2 + CARD.w / 2 + i * (CARD.w + gap),
          DESK_Y + 0.004,
          L.cards[1] + (i % 2) * 0.03,
        );
        g.position.copy(home);
        g.rotation.y = (i - (n - 1) / 2) * -0.06;
        s.root.add(g);
        return { c, g, scr, home, poor: c.price > o.cash, shake: 0, lift: 0, target: null, scale: 1 };
      });
      function drawCard(cd: Card, stamped = false) {
        const g = cd.scr.g;
        const W = CARD.cw;
        const H = CARD.ch;
        const ink = cd.poor ? '#8a86a0' : '#30305a';
        g.fillStyle = cd.poor ? '#c8c4cc' : '#fff8ea';
        g.fillRect(0, 0, W, H);
        g.fillStyle = cd.poor ? '#a8a4b4' : '#e8a868';
        g.fillRect(0, 0, W, 4);
        // 图
        g.fillStyle = '#dce8f4';
        g.fillRect(6, 8, W - 12, 26);
        if (cd.c.draw) cd.c.draw(g, 6, 8, W - 12, 26);
        else if (!(cd.c.icon && cardArt(g, cd.c.icon, 6, 8, W - 12, 26)) && cd.c.icon)
          picto(g, cd.c.icon, W / 2 - 7, 12, 2, '#2a5a9a');
        // 钱不够：整张图蒙一层灰
        if (cd.poor) {
          g.fillStyle = 'rgba(200,196,204,0.62)';
          g.fillRect(6, 8, W - 12, 26);
        }
        g.fillStyle = cd.poor ? '#a8a4b4' : '#30305a';
        g.fillRect(6, 8, W - 12, 1);
        g.fillRect(6, 33, W - 12, 1);
        g.fillRect(6, 8, 1, 26);
        g.fillRect(W - 7, 8, 1, 26);
        // 名字、价钱
        pixText(g, cd.c.label, W / 2, 36, ink, { align: 'center' });
        pixText(g, `$${cd.c.price}`, W / 2, 50, cd.poor ? '#8a86a0' : '#c04a52', { align: 'center' });
        if (stamped) {
          g.strokeStyle = 'rgba(216,48,64,0.9)';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(W / 2 + 8, H / 2 + 6, 13, 0, Math.PI * 2);
          g.stroke();
          pixText(g, BUILD_TXT.paid, W / 2 + 8, H / 2, 'rgba(216,48,64,0.95)', { align: 'center' });
        }
        cd.scr.flush();
      }
      for (const c of cards) drawCard(c);

      // ── 印章 + 印泥（右下）──
      const pad = new THREE.Vector3(L.pad[0], DESK_Y, L.pad[1]);
      {
        const k = sk(ctx);
        k.box(k.m('metal', COL.dark, FACE), 0.23, 0.02, 0.17, pad.x, DESK_Y, pad.z);
        k.box(k.m('clothRed', [0xd84050, 0xa82a40, 0x5a1a38], TOP), 0.19, 0.004, 0.13, pad.x, DESK_Y + 0.02, pad.z);
        s.root.add(k.done('ink-pad'));
      }
      const stamp = new THREE.Group();
      stamp.name = 'stamp';
      {
        const k = sk(ctx);
        k.box(k.m('clothRed', [0xd84050, 0xa82a40, 0x5a1a38], FACE), 0.1, 0.02, 0.07, 0, 0, 0);
        k.box(k.m('wood', COL.honey, FACE), 0.09, 0.03, 0.06, 0, 0.02, 0);
        k.cyl(k.m('wood', COL.teak, ROUND), 0.016, 0.06, 0, 0.05, 0, 8);
        k.geo(k.m('wood', COL.honey, ROUND), new THREE.SphereGeometry(0.03, 10, 8).translate(0, 0.12, 0));
        stamp.add(k.done('stamp'));
      }
      const stampHome = pad.clone().setY(DESK_Y + 0.022);
      stamp.position.copy(stampHome);
      stamp.scale.setScalar(1.45);
      s.root.add(stamp);
      noCast(stamp);

      // ── 手 ──
      const rig = mountHand(s, ctx);
      const F = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
      const onDesk = (x: number, y: number, h = 0.03) => {
        const q = s.unproject(x, y, new THREE.Vector3(0, DESK_Y + h, 0));
        const k = (q.y - DESK_Y - h) / F.y;
        return q.addScaledVector(F, -k);
      };
      let dragging: Card | null = null;
      let stamping = -1;
      let stampTo: THREE.Vector3 | null = null;
      let done = false;
      for (const cd of cards) {
        rig.zone({
          name: `card-${cd.c.id}`,
          at: cd.g,
          size: 'box',
          pose: 'pinch',
          enabled: () => !done && stamping < 0 && (!filled || filled.card !== cd.c || !filled.paid),
          grip: () => s.project(cd.g.localToWorld(new THREE.Vector3(CARD.w * 0.3, 0.01, CARD.d * 0.35))),
          down() {
            if (cd.poor) {
              cd.shake = 0.4;
              return;
            }
            dragging = cd;
            cd.lift = 1;
            if (filled?.card === cd.c) filled = null;
          },
          move(x, y) {
            if (dragging !== cd) return;
            const p = onDesk(x, y);
            cd.target = new THREE.Vector3(p.x - CARD.w * 0.3, DESK_Y + 0.03, p.z - CARD.d * 0.35);
          },
          up(x, y) {
            if (dragging !== cd) return;
            dragging = null;
            cd.lift = 0;
            const L = litScreen();
            const W = litWorld();
            if (L && W && x > L.x0 - 30 && x < L.x1 + 30 && y > L.y0 - 30 && y < L.y1 + 50) {
              // 放到亮着的房间上：卡缩到房间那么大，贴在图纸上
              for (const other of cards)
                if (other !== cd && filled?.card === other.c) {
                  other.target = null;
                  other.scale = 1;
                }
              filled = { card: cd.c, paid: false };
              cd.target = W.c.clone().setY(DESK_Y + 0.008);
              cd.scale = Math.min(W.w / CARD.w, W.d / CARD.d) * 0.92;
            } else {
              cd.target = null;
              cd.scale = 1;
            }
          },
        });
      }
      rig.zone({
        name: 'stamp',
        at: stamp,
        size: 88,
        pose: 'grab',
        enabled: () => !done && stamping < 0,
        grip: () => s.project(stamp.localToWorld(new THREE.Vector3(0, 0.12, 0))),
        tap() {
          if (!filled || filled.paid) {
            // 没放卡：拿起来在印泥上蘸一下又放下
            stamping = 0;
            stampTo = null;
            return;
          }
          stamping = 0;
          const cd = cards.find((c) => c.c === filled?.card);
          stampTo = cd ? cd.g.position.clone() : null;
        },
      });
      rig.lock(() => {
        if (stamping < 0) return null;
        return { ...s.project(stamp.localToWorld(new THREE.Vector3(0, 0.12, 0))), pose: 'grab' };
      });

      const dbg = {
        card: (id: string) => {
          const cd = cards.find((c) => c.c.id === id);
          return cd ? s.project(cd.g.getWorldPosition(new THREE.Vector3())) : null;
        },
        lit: () => litScreen(),
        filled: () => (filled ? { card: filled.card.id, paid: filled.paid } : null),
        stamp: () => s.project(stamp.getWorldPosition(new THREE.Vector3())),
      };
      (window as unknown as Record<string, unknown>).__build = dbg;

      let t = 0;
      s.root.userData.tick = (dt: number) => {
        t += dt;
        if (Math.floor(t * 10) !== Math.floor((t - dt) * 10)) drawPlan(t);
        for (const cd of cards) {
          const tgt = cd.target ?? cd.home;
          const k = 1 - Math.exp(-dt * (dragging === cd ? 30 : 12));
          cd.g.position.lerp(tgt, k);
          if (cd.shake > 0) {
            cd.shake = Math.max(0, cd.shake - dt);
            cd.g.position.x = cd.home.x + Math.sin(cd.shake * 60) * 0.008;
          }
          const sc = cd.g.scale.x + (cd.scale - cd.g.scale.x) * k;
          cd.g.scale.setScalar(sc);
        }
        // 印章：拿起 → 到卡上方 → 按下（付钱）→ 抬起 → 放回印泥
        if (stamping >= 0) {
          stamping += dt;
          const to = stampTo ?? stampHome;
          const st = stamping;
          const up = 0.16;
          if (st < 0.35) {
            const e = st / 0.35;
            stamp.position.copy(stampHome).lerp(to, e * e * (3 - 2 * e));
            stamp.position.y = stampHome.y + Math.sin(e * Math.PI * 0.5) * up;
          } else if (st < 0.5) {
            stamp.position.set(to.x, stampHome.y + up * (1 - (st - 0.35) / 0.15), to.z);
            rig.hand.push((st - 0.35) / 0.15);
          } else if (st < 0.62) {
            if (!(stamp.userData.hit as boolean)) {
              stamp.userData.hit = true;
              if (filled && !filled.paid && stampTo) {
                const cd = cards.find((c) => c.c === filled?.card);
                if (cd && o.pay(cd.c.id)) {
                  filled.paid = true;
                  drawCard(cd, true);
                } else if (cd) {
                  filled = null;
                  cd.target = null;
                  cd.scale = 1;
                }
              }
            }
            stamp.position.set(to.x, stampHome.y, to.z);
          } else if (st < 1.0) {
            rig.hand.push(0);
            const e = (st - 0.62) / 0.38;
            stamp.position.copy(to).lerp(stampHome, e);
            stamp.position.y = stampHome.y + Math.sin(e * Math.PI) * up;
          } else {
            stamp.position.copy(stampHome);
            stamping = -1;
            stamp.userData.hit = false;
            if (filled?.paid && !done) {
              done = true;
              const r: BuildResult = { slot: litRoom?.id ?? o.lit, card: filled.card.id, price: filled.card.price };
              setTimeout(() => {
                o.done?.(r);
                s.close(true, r);
              }, 900);
            }
          }
        }
      };
      return () => {
        delete (window as unknown as Record<string, unknown>).__build;
      };
    },
    frame(dt, s) {
      (s.root.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    },
  };
}
