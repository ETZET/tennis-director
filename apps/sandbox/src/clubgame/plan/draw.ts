// 插画地图的画笔：平涂 + 描边，颜色取游戏的调色板（clubvista/palette.ts、clubsite/render/palette*.ts 的亮档 / 中档 / 暗档）。
// 大地形（山、台地、干河床、路）、重复的小树、地点的小图标、两级名字、脚印定位针、边框和图名。全部 Canvas 2D 手画。

export type G = CanvasRenderingContext2D;
export type P = readonly [number, number];

/** 调色板（游戏里的颜色：暖沙、草绿、冷影） */
export const C = {
  sand: '#f0c07c',
  sandHi: '#f8d49a',
  sandLo: '#dcb27e',
  speck: '#e2aa6c',
  mesa: '#f4d49c',
  mesaLip: '#fde6b8',
  cliff: '#d2aa9a',
  cliffLo: '#a8848e',
  cliffDark: '#7a76a0',
  ink: '#3b2f4a',
  inkSoft: '#5c4a6c',
  wash: '#9298bc',
  washHi: '#b4bad8',
  washLo: '#6c74a6',
  road: '#625a6c',
  roadLo: '#40467a',
  roadPaint: '#f6d276',
  trail: '#e6aa7c',
  path: '#fff0d4',
  pathLo: '#ecd0a8',
  trailLo: '#b07a78',
  turf: '#96cd5c',
  turfHi: '#b0e070',
  turfLo: '#6aab60',
  palm: '#6ea046',
  palmHi: '#b4d04a',
  palmLo: '#2c6a62',
  sage: '#8fb06a',
  sageLo: '#4e7a62',
  verde: '#bcd36a',
  courtOut: '#46a05c',
  courtIn: '#4c8edc',
  practice: '#52b08a',
  practiceOut: '#2f8e8c',
  clay: '#d8743f',
  clayOut: '#b85a3a',
  pickle: '#5bb9f1',
  water: '#44b2f9',
  waterHi: '#9ee0ff',
  waterLo: '#3685d5',
  roof: '#d8714c',
  roofLo: '#a04a4a',
  wall: '#fbe8c8',
  wallLo: '#dcb8a0',
  seat: '#4ab8a4',
  seatLo: '#2a8a86',
  paving: '#f6e2bc',
  pavingLo: '#e0c39a',
  deck: '#eadcc4',
  cream: '#fff6e2',
  white: '#fffdf6',
  wood: '#a8704c',
  woodLo: '#6a4a52',
  red: '#e0574a',
  teal: '#3fb0a0',
  yellow: '#f6c84a',
  peak: '#e8a690',
  peakHi: '#f6c8a4',
  peakLo: '#9a7aa6',
  peakFar: '#d8b4b8',
  peakFarLo: '#b096b8',
  snow: '#fff4ec',
  orange: '#e8743a',
} as const;

export const FONT = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif';

/** 种子随机数（地图每次画出来一样） */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 几何 ──────────────────────────────────────────────────────────────
export function path(g: G, pts: readonly P[], close = false) {
  g.beginPath();
  for (const [i, [x, y]] of pts.entries()) {
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  if (close) g.closePath();
}
/** 平滑的折线（中点二次曲线） */
export function smooth(g: G, pts: readonly P[]) {
  g.beginPath();
  if (pts.length < 3) {
    path(g, pts);
    return;
  }
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  const l = pts[pts.length - 1];
  g.lineTo(l[0], l[1]);
}
/** 平滑的闭合形状 */
export function blobPath(g: G, pts: readonly P[]) {
  const n = pts.length;
  g.beginPath();
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[n - 1], pts[0]);
  g.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    g.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  g.closePath();
}
/** 一圈抖动过的圆（地面的斑块、池塘） */
export function wobble(cx: number, cy: number, rx: number, ry: number, seed: number, n = 14, amp = 0.12): P[] {
  const r = rng(seed);
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (r() - 0.5) * 2 * amp;
    out.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return out;
}
/** 折线按步长取点 */
export function sample(pts: readonly P[], step: number): P[] {
  const out: P[] = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const L = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
export function distToPts(pts: readonly P[], x: number, y: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const [px, py] of pts) best = Math.min(best, Math.hypot(px - x, py - y));
  return best;
}
export function inPoly(pts: readonly P[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** 折线的中点和那里的方向 */
export function midOf(pts: readonly P[]): { p: P; ang: number } {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const L = Math.hypot(bx - ax, by - ay);
    if (acc + L >= total / 2) {
      const t = (total / 2 - acc) / L;
      return { p: [ax + (bx - ax) * t, ay + (by - ay) * t], ang: Math.atan2(by - ay, bx - ax) };
    }
    acc += L;
  }
  return { p: pts[0], ang: 0 };
}

// ── 大地形 ────────────────────────────────────────────────────────────
/** 沙地上的小斑点（不让大面空着） */
export function speckle(g: G, w: number, h: number, seed: number, n: number) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    g.fillStyle = r() < 0.5 ? C.speck : C.sandHi;
    g.beginPath();
    g.ellipse(x, y, 2 + r() * 3, 1 + r() * 1.4, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** 一座山：亮面（左）+ 暗面（右）+ 雪顶，底边在 (x, y) */
export function peak(g: G, x: number, y: number, w: number, h: number, far: boolean, snow: boolean, seed: number) {
  const r = rng(seed);
  const tx = x + (r() - 0.5) * w * 0.16;
  const ty = y - h;
  const L: P = [x - w / 2, y];
  const R: P = [x + w / 2, y];
  // 暗面
  path(g, [[tx, ty], R, [tx + w * 0.04, y]], true);
  g.fillStyle = far ? C.peakFarLo : C.peakLo;
  g.fill();
  // 亮面
  path(g, [[tx, ty], [tx + w * 0.04, y], L], true);
  g.fillStyle = far ? C.peakFar : C.peak;
  g.fill();
  // 亮面上一道高光
  path(
    g,
    [
      [tx, ty],
      [tx - w * 0.12, y - h * 0.45],
      [tx - w * 0.04, y - h * 0.4],
    ],
    true,
  );
  g.fillStyle = far ? '#ead0cc' : C.peakHi;
  g.fill();
  if (snow) {
    const k = 0.28;
    path(
      g,
      [
        [tx, ty],
        [tx + (R[0] - tx) * k, ty + h * k],
        [tx + (R[0] - tx) * k * 0.45, ty + h * k * 0.8],
        [tx + w * 0.02, ty + h * k * 1.05],
        [tx + (L[0] - tx) * k * 0.5, ty + h * k * 0.75],
        [tx + (L[0] - tx) * k, ty + h * k],
      ],
      true,
    );
    g.fillStyle = C.snow;
    g.fill();
  }
  path(g, [L, [tx, ty], R]);
  g.strokeStyle = far ? C.peakFarLo : C.ink;
  g.lineWidth = far ? 1.5 : 2;
  g.lineJoin = 'round';
  g.stroke();
}

/** 台地：朝南的崖壁（几道岩层）+ 平顶 + 亮边 */
export function mesa(g: G, pts: readonly P[], drop = 16) {
  g.save();
  // 崖壁 = 顶面往下挪 drop
  blobPath(
    g,
    pts.map(([x, y]) => [x, y + drop] as P),
  );
  g.fillStyle = C.peakLo;
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.stroke();
  blobPath(
    g,
    pts.map(([x, y]) => [x, y + drop * 0.55] as P),
  );
  g.fillStyle = '#b48a9c';
  g.fill();
  blobPath(g, pts);
  g.fillStyle = '#e8b08c';
  g.fill();
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.stroke();
  // 亮边：顶面往里缩一圈
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  blobPath(
    g,
    pts.map(([x, y]) => [cx + (x - cx) * 0.86, cy + (y - cy) * 0.86] as P),
  );
  g.strokeStyle = '#f0c49c';
  g.lineWidth = 3;
  g.stroke();
  g.restore();
}

/** 干河床：宽的灰蓝卵石带 + 浅的中线 + 几颗石头 */
export function wash(g: G, pts: readonly P[], w: number, seed: number) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  smooth(g, pts);
  g.strokeStyle = C.ink;
  g.lineWidth = w + 4;
  g.stroke();
  smooth(g, pts);
  g.strokeStyle = C.washLo;
  g.lineWidth = w;
  g.stroke();
  smooth(g, pts);
  g.strokeStyle = C.wash;
  g.lineWidth = w * 0.72;
  g.stroke();
  smooth(g, pts);
  g.strokeStyle = C.washHi;
  g.lineWidth = w * 0.22;
  g.setLineDash([14, 18]);
  g.stroke();
  g.setLineDash([]);
  const r = rng(seed);
  for (const [x, y] of sample(pts, 22)) {
    if (r() < 0.45) continue;
    g.fillStyle = r() < 0.5 ? C.washHi : C.washLo;
    g.beginPath();
    g.ellipse(x + (r() - 0.5) * w * 0.6, y + (r() - 0.5) * w * 0.6, 2.5, 1.8, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** 路：描边 + 路面；car = 车道（蓝灰 + 黄中线），否则土路 */
export function road(g: G, pts: readonly P[], car: boolean, width?: number) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const w = width ?? (car ? 18 : 15);
  smooth(g, pts);
  g.strokeStyle = car ? C.ink : C.inkSoft;
  g.lineWidth = w + (car ? 4 : 5);
  g.stroke();
  smooth(g, pts);
  g.strokeStyle = car ? C.road : C.path;
  g.lineWidth = w;
  g.stroke();
  if (car) {
    smooth(g, pts);
    g.strokeStyle = C.roadPaint;
    g.lineWidth = w > 12 ? 2 : 1.2;
    g.setLineDash([10, 9]);
    g.stroke();
    g.setLineDash([]);
  } else {
    smooth(g, pts);
    g.strokeStyle = C.pathLo;
    g.lineWidth = 3;
    g.setLineDash([3, 11]);
    g.stroke();
    g.setLineDash([]);
  }
}

/** 桥（横跨在路上，方向 ang） */
export function bridge(g: G, x: number, y: number, ang: number, len = 34) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = C.wood;
  g.strokeStyle = C.ink;
  g.lineWidth = 2;
  g.beginPath();
  g.rect(-len / 2, -9, len, 18);
  g.fill();
  g.stroke();
  g.strokeStyle = C.woodLo;
  g.lineWidth = 1;
  for (let i = -len / 2 + 5; i < len / 2; i += 5) {
    g.beginPath();
    g.moveTo(i, -9);
    g.lineTo(i, 9);
    g.stroke();
  }
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  for (const s of [-10, 10]) {
    g.beginPath();
    g.moveTo(-len / 2, s);
    g.lineTo(len / 2, s);
    g.stroke();
  }
  g.restore();
}

// ── 树（重复的小图标） ─────────────────────────────────────────────────
export type TreeKind = 'palm' | 'shrub' | 'verde' | 'cactus';
export function tree(g: G, x: number, y: number, kind: TreeKind, s: number, seed: number) {
  const r = rng(seed);
  g.lineJoin = 'round';
  // 影子
  g.fillStyle = 'rgba(90,60,110,0.22)';
  g.beginPath();
  g.ellipse(x + 3 * s, y + 2 * s, 8 * s, 3.2 * s, 0, 0, Math.PI * 2);
  g.fill();
  if (kind === 'palm') {
    g.strokeStyle = C.ink;
    g.lineWidth = 4.5 * s;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 1 * s, y - 13 * s);
    g.stroke();
    g.strokeStyle = '#b07a58';
    g.lineWidth = 2.4 * s;
    g.stroke();
    const cx = x + 1 * s;
    const cy = y - 15 * s;
    const n = 7;
    const a0 = r() * 6;
    for (const pass of [0, 1]) {
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        const len = (9 + r() * 2) * s;
        g.save();
        g.translate(cx, cy);
        g.rotate(a);
        g.beginPath();
        g.ellipse(len * 0.55, 0, len * 0.6, 3 * s, 0, 0, Math.PI * 2);
        if (pass === 0) {
          g.strokeStyle = C.ink;
          g.lineWidth = 3;
          g.stroke();
        } else {
          g.fillStyle = Math.sin(a) < -0.2 ? C.palmHi : C.palm;
          g.fill();
        }
        g.restore();
      }
    }
    g.fillStyle = C.palmLo;
    g.beginPath();
    g.arc(cx, cy, 2.2 * s, 0, Math.PI * 2);
    g.fill();
    return;
  }
  if (kind === 'cactus') {
    g.fillStyle = C.palm;
    g.strokeStyle = C.ink;
    g.lineWidth = 2;
    const arm = (ax: number, ay: number, w: number, h: number) => {
      g.beginPath();
      g.roundRect(ax - w / 2, ay - h, w, h, w / 2);
      g.fill();
      g.stroke();
    };
    arm(x - 4 * s, y - 5 * s, 3.4 * s, 7 * s);
    arm(x + 4 * s, y - 7 * s, 3.4 * s, 8 * s);
    arm(x, y, 5 * s, 15 * s);
    g.fillStyle = C.palmHi;
    g.fillRect(x - 1.5 * s, y - 13 * s, 1.4 * s, 9 * s);
    return;
  }
  // 圆冠：灌木（三齿拉瑞阿）/ 假紫荆（浅黄绿）
  const col = kind === 'verde' ? C.verde : C.sage;
  const lo = kind === 'verde' ? '#7ea04e' : C.sageLo;
  const rr = (kind === 'verde' ? 9 : 6.5) * s;
  const cy = y - rr * 0.8;
  const lobes: P[] = [
    [-rr * 0.5, 0],
    [rr * 0.5, 0.1 * rr],
    [0, -rr * 0.45],
  ];
  for (const pass of [0, 1, 2]) {
    for (const [dx, dy] of lobes) {
      g.beginPath();
      g.arc(x + dx, cy + dy, rr * 0.72, 0, Math.PI * 2);
      if (pass === 0) {
        g.strokeStyle = C.ink;
        g.lineWidth = 3.5;
        g.stroke();
      } else if (pass === 1) {
        g.fillStyle = lo;
        g.fill();
      }
    }
    if (pass === 2) {
      for (const [dx, dy] of lobes) {
        g.beginPath();
        g.arc(x + dx - rr * 0.12, cy + dy - rr * 0.14, rr * 0.56, 0, Math.PI * 2);
        g.fillStyle = col;
        g.fill();
      }
    }
  }
}

// ── 名字和标记 ────────────────────────────────────────────────────────
/** 名字：深字 + 白描边；tier 1 大字（区域）、2 小字（地点）、3 更小（图里的小地方） */
export function label(g: G, t: string, x: number, y: number, tier: 1 | 2 | 3, color: string = C.ink) {
  const size = tier === 1 ? 30 : tier === 2 ? 22 : 17;
  g.font = `${tier === 3 ? 700 : 800} ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = C.white;
  g.lineWidth = tier === 1 ? 8 : tier === 2 ? 6 : 4.5;
  g.strokeText(t, x, y);
  g.fillStyle = color;
  g.fillText(t, x, y);
}

/** 名字的占位：后放的名字躲开先放的（试下、上、右、左；都撞就不写） */
export class Labels {
  boxes: [number, number, number, number][] = [];
  constructor(private g: G) {}
  /** 先占一块（图标、大字） */
  block(x0: number, y0: number, x1: number, y1: number) {
    this.boxes.push([x0, y0, x1, y1]);
  }
  put(t: string, x: number, y: number, tier: 1 | 2 | 3, gap: number, color: string = C.ink): boolean {
    const g = this.g;
    const size = tier === 1 ? 30 : tier === 2 ? 22 : 17;
    g.font = `${tier === 3 ? 700 : 800} ${size}px ${FONT}`;
    const w = g.measureText(t).width + 6;
    const h = size + 4;
    const tries: P[] = [
      [x, y + gap + h / 2],
      [x, y - gap - h / 2],
      [x + gap + w / 2, y],
      [x - gap - w / 2, y],
      [x + gap + w / 2, y + gap + h / 2],
      [x - gap - w / 2, y + gap + h / 2],
      [x + gap + w / 2, y - gap - h / 2],
      [x - gap - w / 2, y - gap - h / 2],
      [x, y + gap * 2.6 + h / 2],
      [x, y - gap * 2.6 - h / 2],
    ];
    for (const [cx, cy] of tries) {
      const b: [number, number, number, number] = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
      if (this.boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      this.boxes.push(b);
      label(g, t, cx, cy, tier, color);
      return true;
    }
    return false;
  }
}

/** 一个小签（路上的"球员通道"之类）：圆角小牌，可加"新"字角标 */
export function tag(g: G, t: string, x: number, y: number, accent?: string) {
  g.font = `700 15px ${FONT}`;
  const w = g.measureText(t).width + 16;
  g.fillStyle = C.cream;
  g.strokeStyle = accent ?? C.inkSoft;
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x - w / 2, y - 12, w, 24, 12);
  g.fill();
  g.stroke();
  g.fillStyle = accent ?? C.inkSoft;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, x, y + 0.5);
}

/** 脚印定位针（能直达 / 你在这）；尖在 (x, y) */
export function pin(g: G, x: number, y: number, hot = false) {
  const cy = y - 34;
  g.save();
  g.fillStyle = 'rgba(60,40,80,0.25)';
  g.beginPath();
  g.ellipse(x, y + 1, 9, 3.5, 0, 0, Math.PI * 2);
  g.fill();
  path(
    g,
    [
      [x - 10, cy + 14],
      [x, y],
      [x + 10, cy + 14],
    ],
    true,
  );
  g.fillStyle = C.white;
  g.strokeStyle = C.ink;
  g.lineWidth = 3;
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(x, cy, 20, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  if (hot) {
    g.strokeStyle = C.orange;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, cy, 15.5, 0, Math.PI * 2);
    g.stroke();
  }
  // 两只脚印
  g.fillStyle = C.ink;
  for (const [dx, dy, flip] of [
    [-5, 3, -1],
    [5, -4, 1],
  ] as const) {
    g.beginPath();
    g.ellipse(x + dx, cy + dy, 3.2, 5, flip * 0.15, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(x + dx - 2.4 + i * 2.4, cy + dy - 7 - (i === 1 ? 0.8 : 0), 1.1, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

/** 边框 + 左下角的图名签（照参考：一圈边、图名在左下一个小签上） */
export function frame(g: G, w: number, h: number, name: string) {
  g.save();
  g.strokeStyle = C.cream;
  g.lineWidth = 22;
  g.strokeRect(11, 11, w - 22, h - 22);
  g.strokeStyle = C.ink;
  g.lineWidth = 3;
  g.strokeRect(22, 22, w - 44, h - 44);
  g.lineWidth = 4;
  g.strokeRect(2, 2, w - 4, h - 4);
  g.font = `800 22px ${FONT}`;
  const tw = g.measureText(name).width + 40;
  g.fillStyle = C.cream;
  g.strokeStyle = C.ink;
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(22, h - 64, tw, 42, [0, 12, 0, 0]);
  g.fill();
  g.stroke();
  g.fillStyle = C.ink;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(name, 42, h - 43);
  g.restore();
}

/** 指北针（右上角） */
export function compass(g: G, x: number, y: number) {
  g.save();
  g.fillStyle = C.cream;
  g.strokeStyle = C.ink;
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(x, y, 20, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  path(
    g,
    [
      [x, y - 15],
      [x + 7, y + 4],
      [x, y],
      [x - 7, y + 4],
    ],
    true,
  );
  g.fillStyle = C.red;
  g.fill();
  g.stroke();
  g.font = `800 13px ${FONT}`;
  g.fillStyle = C.ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('北', x, y + 12);
  g.restore();
}
