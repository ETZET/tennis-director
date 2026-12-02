// 大花纹关卡（ART-3，2026-12-01；评判 B："1.8 米奶油 + 薄荷大棋盘太抢眼，按纹素量是平静的，现有关卡抓不到大尺度花纹"）：
//   node docs/lab/2026-11-07-3d-pixel/tools/bigpattern.mjs '[["名字","图.png",每米像素数,[x0,y0,x1,y1]?],…]' [输出目录]
// 规矩：**大于 1 米的重复花纹（地砖格、条纹地、棋盘），两色亮度差 ≤ 5**。地面要么一色（缝只是很淡的线），要么花纹两色几乎一样亮；
// 一块"地毯"、一张床这种单件的东西不算花纹（它不重复）。
//
// 怎么量（只用截图，不看场景数据）：
//   1. 亮度图先过 5×5 中值（去掉 1–2 像素宽的缝、塑胶地砖的小色斑、描边）。
//   2. 区域生长（4 连通，相邻像素 RGB 差和 ≤ 9）切成一块块"平块"；留下"一格"大小的：外框窄的那一边 1–3.5 米
//      （高按 45° 俯角 × 0.7 折回米）、填满外框 ≥ 45% —— 地砖格、条纹那种大块。一整间屋的地、贯穿一屋的墙影比这宽，不算一格。
//   3. 按平均色把大平块分组（RGB 差和 ≤ 18 算一种颜色）。两种颜色 A、B 算"一组重复花纹"：A 里至少两块各挨着 ≥ 2 块 B，
//      B 里也至少两块各挨着 ≥ 2 块 A（棋盘、条纹是互相夹着的；一块影子只贴着一块地，不算）。挨着 = 两块之间隔着不到 6 像素（缝、描边）。
//   4. 每组花纹的亮度差 = 两组平均亮度的差。**任何一组 > 5 = 不过**。
// 每米像素数：门诊 7 米镜头（390 宽竖屏、deviceScaleFactor 1）≈ 55；给错了只影响"1 米"的门槛。
// 给了输出目录时另存 <名字>-pattern.png：大平块按组上色，被判成花纹的两组描红 / 描蓝（看是不是真抓到了地砖）。
// 截图不进仓库，输出目录放 ~/workspace/tennis-director-refs/ 下。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { load, PNG, save } from './lib.mjs';

const jobs = JSON.parse(process.argv[2]);
const outDir = process.argv[3];
if (outDir) mkdirSync(outDir, { recursive: true });

const lumOf = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const LIMIT = 5;
let failed = 0;

function median5(src, w, h) {
  const out = new Uint8Array(w * h);
  const buf = new Uint8Array(25);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const yy = Math.min(h - 1, Math.max(0, y + dy));
          buf[n++] = src[yy * w + xx];
        }
      buf.sort();
      out[y * w + x] = buf[12];
    }
  return out;
}

for (const [name, file, ppm = 55, crop] of jobs) {
  const im = load(file);
  const [x0, y0, x1, y1] = crop ?? [0, 0, im.width, im.height];
  const w = x1 - x0;
  const h = y1 - y0;
  const n = w * h;
  const ch = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = ((y + y0) * im.width + x + x0) * 4;
      for (let c = 0; c < 3; c++) ch[c][y * w + x] = im.data[k + c];
    }
  const [R, G, B] = ch.map((a) => median5(a, w, h));

  // 区域生长
  const lab = new Int32Array(n).fill(-1);
  const regs = [];
  const stack = [];
  for (let s = 0; s < n; s++) {
    if (lab[s] >= 0) continue;
    const id = regs.length;
    const r = { id, n: 0, sr: 0, sg: 0, sb: 0, minx: w, miny: h, maxx: 0, maxy: 0 };
    lab[s] = id;
    stack.push(s);
    while (stack.length) {
      const t = stack.pop();
      const x = t % w;
      const y = (t - x) / w;
      r.n++;
      r.sr += R[t];
      r.sg += G[t];
      r.sb += B[t];
      if (x < r.minx) r.minx = x;
      if (x > r.maxx) r.maxx = x;
      if (y < r.miny) r.miny = y;
      if (y > r.maxy) r.maxy = y;
      for (const u of [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, y > 0 ? t - w : -1, y < h - 1 ? t + w : -1]) {
        if (u < 0 || lab[u] >= 0) continue;
        if (Math.abs(R[u] - R[t]) + Math.abs(G[u] - G[t]) + Math.abs(B[u] - B[t]) > 9) continue;
        lab[u] = id;
        stack.push(u);
      }
    }
    regs.push(r);
  }
  const big = regs.filter((r) => {
    const bw = r.maxx - r.minx + 1;
    const bh = r.maxy - r.miny + 1;
    // 花纹的一格：窄的那一边 1–3.5 米（一整间屋的地、贯穿一屋的墙影比这宽，不算"一格"）
    const narrow = Math.min(bw / ppm, bh / (ppm * 0.7));
    return narrow >= 1 && narrow <= 3.5 && r.n >= 0.45 * bw * bh;
  });
  for (const r of big) {
    r.c = [r.sr / r.n, r.sg / r.n, r.sb / r.n];
    r.L = lumOf(...r.c);
  }
  // 按颜色分组（贪心：按面积从大到小，挨个找第一个够近的组）
  const groups = [];
  for (const r of [...big].sort((a, b) => b.n - a.n)) {
    const g = groups.find(
      (q) => Math.abs(q.c[0] - r.c[0]) + Math.abs(q.c[1] - r.c[1]) + Math.abs(q.c[2] - r.c[2]) <= 18,
    );
    if (g) {
      g.regs.push(r);
      r.g = g;
    } else {
      const q = { c: r.c, regs: [r], L: 0 };
      groups.push(q);
      r.g = q;
    }
  }
  for (const g of groups) {
    let s = 0;
    let a = 0;
    for (const r of g.regs) {
      s += r.L * r.n;
      a += r.n;
    }
    g.L = s / a;
    g.area = a;
  }
  // 挨着：大平块之间隔着不到 6 像素。把大平块的标签往外扩 6 像素，记下碰到的别的大平块
  const isBig = new Map(big.map((r) => [r.id, r]));
  const near = new Map(big.map((r) => [r.id, new Set()]));
  const GAP = 6;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = isBig.get(lab[y * w + x]);
      if (!a) continue;
      // 只看右边、下边（对称地记两边）
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ]) {
        for (let k = 1; k <= GAP; k++) {
          const xx = x + dx * k;
          const yy = y + dy * k;
          if (xx >= w || yy >= h) break;
          const id = lab[yy * w + xx];
          if (id === a.id) break;
          const b = isBig.get(id);
          if (b) {
            near.get(a.id).add(b.id);
            near.get(b.id).add(a.id);
            break;
          }
        }
      }
    }
  // 两组互相夹着 = 一组重复花纹
  const pats = [];
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const A = groups[i];
      const Bq = groups[j];
      const hug = (P, Q) =>
        P.regs.filter((r) => [...near.get(r.id)].filter((id) => isBig.get(id).g === Q).length >= 2).length;
      const ha = hug(A, Bq);
      const hb = hug(Bq, A);
      if (ha >= 2 && hb >= 2) pats.push({ A, B: Bq, dL: Math.abs(A.L - Bq.L), ha, hb });
    }
  const worst = pats.reduce((m, p) => Math.max(m, p.dL), 0);
  const ok = worst <= LIMIT;
  if (!ok) failed++;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${String(name).padEnd(18)}`,
    `大平块 ${big.length}（${groups.length} 种颜色）`,
    ` 重复花纹 ${pats.length} 组`,
    pats.length
      ? ` 最大亮度差 ${worst.toFixed(1)}（${pats
          .sort((a, b) => b.dL - a.dL)
          .slice(0, 3)
          .map((p) => `L ${p.A.L.toFixed(0)} / ${p.B.L.toFixed(0)} × ${p.ha}+${p.hb} 块`)
          .join('；')}）`
      : '',
    `（门槛 ≤ ${LIMIT}）`,
  );

  if (outDir) {
    const p = new PNG({ width: w, height: h });
    const hot = new Set(pats.filter((q) => q.dL > LIMIT).flatMap((q) => [q.A, q.B]));
    const cool = new Set(pats.filter((q) => q.dL <= LIMIT).flatMap((q) => [q.A, q.B]));
    for (let t = 0; t < n; t++) {
      const r = isBig.get(lab[t]);
      let c = [R[t] * 0.35, G[t] * 0.35, B[t] * 0.35];
      if (r) {
        c = r.c;
        if (hot.has(r.g)) c = [c[0] * 0.5 + 127, c[1] * 0.5, c[2] * 0.5];
        else if (cool.has(r.g)) c = [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5 + 127];
      }
      p.data[t * 4] = c[0];
      p.data[t * 4 + 1] = c[1];
      p.data[t * 4 + 2] = c[2];
      p.data[t * 4 + 3] = 255;
    }
    save(join(outDir, `${name}-pattern.png`), p);
  }
}
process.exitCode = failed ? 1 : 0;
