// 小黑板的粉笔小画（ART-3，2026-12-01；judge-r2：小黑板第一次去是空的、要一条"根"的粉笔线索）：
// stage-board.ts 的 BoardRow.sketch = 这里 SKETCHES 的键（或 BoardRow.draw 自己画）。画在 SK.w × SK.h 的格子里，
// 粉笔笔（chalkPen）记下每个格子是第几笔画的：当场写的时候按笔画顺序一格格出现。不写字（第 0 条：画面讲，不靠字）。
//
// 老教练开局写好的几条（COACH_START，PLAY-3 接）：
//   yard   后院球场（梯形场地 + 网 + 网柱）+ 一个小人在近场练（举拍、一道挥拍的弧、一颗球过网），左上一角门诊楼（绿十字）、虚线小路 —— "根"的线索
//   racket 头顶冒烟的小人 ≈ 一支也冒烟的拍子（拍子有点像主人）
//   loop   一根香蕉 → 笑脸，一道往回绕的蓝箭头 → 皱眉的脸（货架上的东西当场管用，过几天会回来）
// 另有 xray（片子上胳膊肘里一颗亮的球：片子看得见身体里多出来的东西），给以后的条目用。

/** 粉笔小画画在多大的格子里（画法的坐标）；画到黑板上放大 SK_S 倍、粉笔 SK_B 格粗（1 格粗的线在一屏外看是一道毛线，读不出） */
export const SK = { w: 60, h: 32 } as const;
export const SK_S = 1.5;
export const SK_B = 2;
/** 画到黑板上占几格（黑板画布的格子：2 CSS 像素左右一格） */
export const SK_OUT = { w: Math.ceil(SK.w * SK_S) + SK_B, h: Math.ceil(SK.h * SK_S) + SK_B } as const;

/** 粉笔的颜色：白 + 几支淡彩 */
export const CHALK_COL = {
  white: '#f2f0e4',
  yellow: '#f4e48a',
  pink: '#f4b4bc',
  blue: '#a8d4f2',
  green: '#b4e2a4',
} as const;

/** 粉笔笔：线、折线、圈、点、一块稀疏的点（线都是 1 格宽，按格子取整，不抗锯齿） */
export interface Chalk {
  line(x0: number, y0: number, x1: number, y1: number, c?: string): void;
  poly(pts: readonly (readonly [number, number])[], c?: string): void;
  ring(cx: number, cy: number, r: number, c?: string, ry?: number): void;
  dot(x: number, y: number, r?: number, c?: string): void;
  hatch(x0: number, y0: number, x1: number, y1: number, step: number, c?: string): void;
}

/** 画好的一张：每个格子（y × SK_OUT.w + x，黑板画布的格子）的颜色、第几笔（0…1，按笔画顺序） */
export type Sketched = Map<number, { c: string; t: number }>;

export function sketch(draw: (c: Chalk) => void): Sketched {
  const raw = new Map<number, { c: string; s: number }>();
  let stroke = 0;
  const put = (x: number, y: number, c: string, s: number) => {
    const x0 = Math.round(x * SK_S);
    const y0 = Math.round(y * SK_S);
    for (let j = 0; j < SK_B; j++)
      for (let i = 0; i < SK_B; i++) {
        const xi = x0 + i;
        const yi = y0 + j;
        if (xi < 0 || yi < 0 || xi >= SK_OUT.w || yi >= SK_OUT.h) continue;
        const k = yi * SK_OUT.w + xi;
        if (!raw.has(k)) raw.set(k, { c, s });
      }
  };
  const seg = (a: number, b: number, x: number, y: number, c: string, s0: number, s1: number) => {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x - a), Math.abs(y - b)) * SK_S));
    for (let j = 0; j <= n; j++) put(a + ((x - a) * j) / n, b + ((y - b) * j) / n, c, s0 + ((s1 - s0) * j) / (n + 1));
  };
  const W = CHALK_COL.white;
  draw({
    line(x0, y0, x1, y1, c = W) {
      seg(x0, y0, x1, y1, c, stroke, stroke + 1);
      stroke++;
    },
    poly(pts, c = W) {
      for (let i = 1; i < pts.length; i++) {
        const a = stroke + (i - 1) / (pts.length - 1);
        seg(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c, a, a + 1 / (pts.length - 1));
      }
      stroke++;
    },
    ring(cx, cy, r, c = W, ry = r) {
      const n = Math.max(10, Math.round(Math.max(r, ry) * 8 * SK_S));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        put(cx + Math.cos(a) * r, cy + Math.sin(a) * ry, c, stroke + i / n);
      }
      stroke++;
    },
    dot(x, y, r = 0, c = W) {
      const R = Math.ceil(r);
      for (let j = -R; j <= R; j++)
        for (let i = -R; i <= R; i++) if (i * i + j * j <= r * r + 0.5) put(x + i, y + j, c, stroke);
      stroke++;
    },
    hatch(x0, y0, x1, y1, step, c = W) {
      for (let y = y0, row = 0; y <= y1; y += step, row++)
        for (let x = x0 + (row % 2) * (step / 2); x <= x1; x += step)
          put(x, y, c, stroke + (x - x0) / Math.max(1, x1 - x0));
      stroke++;
    },
  });
  const n = Math.max(1, stroke);
  const out: Sketched = new Map();
  for (const [k, v] of raw) out.set(k, { c: v.c, t: Math.min(0.999, v.s / n) });
  return out;
}

/** 一个粉笔小人（头圈 + 身子 + 两腿 + 一只空手），高 14 格；脚底在 (x, y)，arm = 另一只手伸到哪（相对肩） */
function stick(c: Chalk, x: number, y: number, arm: readonly [number, number], col: string) {
  c.ring(x, y - 12, 2.2, col);
  c.line(x, y - 9.5, x, y - 4, col);
  c.line(x, y - 4, x - 2.5, y, col);
  c.line(x, y - 4, x + 2.5, y, col);
  c.line(x, y - 8, x - 3.5, y - 5, col);
  c.line(x, y - 8, x + arm[0], y - 8 + arm[1], col);
}

/** 一缕烟：三个一个比一个大、往上歪的圈 */
function smoke(c: Chalk, x: number, y: number, col: string) {
  c.ring(x, y, 1.3, col);
  c.ring(x + 2, y - 3.5, 1.8, col);
  c.ring(x, y - 7.5, 2.2, col);
}

const C = CHALK_COL;

export const SKETCHES = {
  yard(c: Chalk) {
    // 左上一角门诊楼：小方块 + 绿十字 + 门；两点虚线小路出来（"从后门出去"）
    c.poly(
      [
        [1, 14],
        [1, 3],
        [13, 3],
        [13, 14],
      ],
      C.white,
    );
    c.line(7, 5, 7, 10, C.green);
    c.line(4.5, 7.5, 9.5, 7.5, C.green);
    c.poly(
      [
        [9, 14],
        [9, 11],
        [11, 11],
        [11, 14],
      ],
      C.white,
    );
    c.dot(12, 17.5, 0, C.white);
    c.dot(13, 21, 0, C.white);
    // 场地（右边，近大远小的梯形）：底线、远底线、近场发球线、中线
    c.poly(
      [
        [24, 27],
        [59, 27],
        [54, 13],
        [30, 13],
        [24, 27],
      ],
      C.white,
    );
    c.line(25.5, 23.5, 57.5, 23.5, C.white);
    c.line(41.5, 23.5, 41.5, 27, C.white);
    // 网：两根网柱 + 网带
    c.line(27, 20.5, 27, 17, C.white);
    c.line(56.5, 20.5, 56.5, 17, C.white);
    c.line(27, 17, 56.5, 17, C.white);
    // 小人站在场地左下角外面练（黄粉笔，比场地近、大）：拍子举过头，身后一道挥拍的弧（蓝）
    stick(c, 19, 31, [-3.5, 3], C.yellow);
    c.line(19, 23, 23, 19, C.yellow);
    c.line(23, 19, 25, 16.5, C.yellow);
    c.ring(26.5, 13.5, 2, C.yellow, 2.6);
    c.poly(
      [
        [15, 29],
        [13.5, 23.5],
        [15.5, 17.5],
        [20, 13.5],
      ],
      C.blue,
    );
    // 一颗球飞过网（虚线弧 + 黄球）
    for (const [x, y] of [
      [31, 10],
      [35, 8.5],
      [39, 8.5],
    ] as const)
      c.dot(x, y, 0, C.white);
    c.dot(43, 10.5, 1, C.yellow);
  },
  racket(c: Chalk) {
    // 小人，头顶冒烟（粉粉笔）
    stick(c, 11, 31, [4, -1], C.white);
    smoke(c, 11, 15, C.pink);
    // ≈
    for (const y of [19, 23])
      c.poly(
        [
          [21, y],
          [23.5, y - 1.5],
          [26, y],
          [28.5, y - 1.5],
        ],
        C.white,
      );
    // 拍子（竖着）：拍柄 + 椭圆拍面 + 十字线；拍面上也冒烟
    c.line(41, 31, 41, 24, C.white);
    c.ring(41, 17, 5, C.white, 6.5);
    c.line(38.5, 11.5, 38.5, 22.5, C.white);
    c.line(43.5, 11.5, 43.5, 22.5, C.white);
    c.line(36.5, 15, 45.5, 15, C.white);
    c.line(36.5, 19, 45.5, 19, C.white);
    smoke(c, 47, 10, C.pink);
  },
  loop(c: Chalk) {
    // 香蕉（黄，两道弯）
    c.poly(
      [
        [2, 11],
        [4, 17],
        [9, 19],
        [14, 16],
      ],
      C.yellow,
    );
    c.poly(
      [
        [2, 11],
        [5, 14.5],
        [10, 15.5],
        [14, 16],
      ],
      C.yellow,
    );
    // → 笑脸
    c.line(17, 14, 24, 14, C.white);
    c.poly(
      [
        [21.5, 11.5],
        [24, 14],
        [21.5, 16.5],
      ],
      C.white,
    );
    c.ring(32, 13, 5.5, C.white);
    c.dot(30, 11, 0, C.white);
    c.dot(34, 11, 0, C.white);
    c.poly(
      [
        [29.5, 15],
        [32, 17],
        [34.5, 15],
      ],
      C.white,
    );
    // 往回绕的弯箭头（蓝）：从笑脸底下绕过去，又是一张皱眉的脸
    c.poly(
      [
        [32, 21],
        [35, 27],
        [42, 30],
        [49, 28],
        [53, 22],
      ],
      C.blue,
    );
    c.poly(
      [
        [49.5, 22.5],
        [53, 22],
        [54.5, 25.5],
      ],
      C.blue,
    );
    c.ring(53, 11, 5.5, C.white);
    c.dot(51, 9, 0, C.white);
    c.dot(55, 9, 0, C.white);
    c.poly(
      [
        [50.5, 14.5],
        [53, 12.5],
        [55.5, 14.5],
      ],
      C.white,
    );
  },
  xray(c: Chalk) {
    // 片子的框（蓝）
    c.poly(
      [
        [16, 1],
        [44, 1],
        [44, 31],
        [16, 31],
        [16, 1],
      ],
      C.blue,
    );
    // 人的轮廓：头、身子、腿、一条弯着的胳膊
    c.ring(30, 7, 3.5, C.white);
    c.line(30, 10.5, 30, 23, C.white);
    c.line(30, 23, 26, 30, C.white);
    c.line(30, 23, 34, 30, C.white);
    c.poly(
      [
        [30, 13],
        [37, 17],
        [41, 11],
      ],
      C.white,
    );
    c.line(30, 13, 23, 18, C.white);
    // 肘里一颗亮的球，外面一圈
    c.dot(37, 17, 1.2, C.yellow);
    c.ring(37, 17, 3.8, C.pink);
  },
} as const satisfies Record<string, (c: Chalk) => void>;
export type SketchKey = keyof typeof SKETCHES;
