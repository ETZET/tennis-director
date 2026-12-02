// 像素手艺检查（补 stats / hues / lum 没量的几项）：
//   node docs/lab/2026-11-07-3d-pixel/tools/craft.mjs '[["名字","图.png",每纹素像素数,[x0,y0,x1,y1]?],…]' [输出目录]
// 先按纹素缩小（取每格中心像素，不插值），然后量：
//   颜色数      纹素里不同颜色的个数，和占 ≥ 0.5% 的颜色数（"主色"）。
//   孤点        和 8 个邻居都明显不同（RGB 差和 > 48）的纹素比例——画面上是"脏点、雪花"。
//   暗边偏冷    相邻两纹素亮度差 > 25、都有彩度时，暗的一边色相比亮的一边更靠近蓝紫（240°）的比例。
//               手挑色阶（暗档换冷色相）≥ 0.6；"亮色 × 系数"变暗 ≈ 0.5 以下。
//   暗边彩度    同样的边上，暗的一边 HSV 饱和度减亮的一边的平均值；≤ 0 说明暗档发灰（应 ≥ 0，略升最好）。
//   眯眼对比    缩到 1/8 的亮度图里 p10–p90 的跨度（0–255）；< 60 远看一片糊，主体读不出来。
//   近黑        R、G、B 都 < 12 的纹素比例；应接近 0（《Pixel Logic》p.72：最暗色用暗紫/暗褐/暗青，不用纯黑；夜景最要查）。
// 给了输出目录时，每张图另存两张给眼睛看（文件名 <名字>-value.png、<名字>-squint.png）：
//   value   纹素分辨率的灰度图（只看明暗结构：主体和背景分不分得开、亮暗是不是成大块）
//   squint  缩到 1/8 再放大回去的灰度图（眯眼看剪影和焦点）
// 框 [x0,y0,x1,y1]（屏幕像素）用来裁掉 HUD。截图不进仓库，输出目录放 ~/workspace/tennis-director-refs/ 下。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { load, PNG, save } from './lib.mjs';

const jobs = JSON.parse(process.argv[2]);
const outDir = process.argv[3];
if (outDir) mkdirSync(outDir, { recursive: true });

const lumOf = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx / 255];
}
// 色相到蓝紫（240°）的角距离
const toCool = (h) => Math.min(Math.abs(h - 240), 360 - Math.abs(h - 240));

function grey(w, h, vals) {
  const p = new PNG({ width: w, height: h });
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(vals[i])));
    p.data[i * 4] = p.data[i * 4 + 1] = p.data[i * 4 + 2] = v;
    p.data[i * 4 + 3] = 255;
  }
  return p;
}

for (const [name, file, px, crop] of jobs) {
  const im = load(file);
  const [x0, y0, x1, y1] = crop ?? [0, 0, im.width, im.height];
  const w = Math.floor((x1 - x0) / px), h = Math.floor((y1 - y0) / px);
  const n = w * h;
  const R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n), L = new Float32Array(n);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const sx = Math.min(im.width - 1, Math.floor(x0 + (i + 0.5) * px));
      const sy = Math.min(im.height - 1, Math.floor(y0 + (j + 0.5) * px));
      const k = (sy * im.width + sx) * 4, t = j * w + i;
      R[t] = im.data[k]; G[t] = im.data[k + 1]; B[t] = im.data[k + 2];
      L[t] = lumOf(R[t], G[t], B[t]);
    }

  // 颜色数
  const counts = new Map();
  for (let t = 0; t < n; t++) {
    const key = (R[t] << 16) | (G[t] << 8) | B[t];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const major = [...counts.values()].filter((c) => c / n >= 0.005).length;
  let black = 0;
  for (let t = 0; t < n; t++) if (R[t] < 12 && G[t] < 12 && B[t] < 12) black++;

  // 孤点
  const diff = (a, b) => Math.abs(R[a] - R[b]) + Math.abs(G[a] - G[b]) + Math.abs(B[a] - B[b]);
  let orphans = 0, inner = 0;
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const t = j * w + i;
      inner++;
      let alone = true;
      for (let dj = -1; dj <= 1 && alone; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          if (diff(t, t + dj * w + di) <= 48) { alone = false; break; }
        }
      if (alone) orphans++;
    }

  // 暗边偏冷、暗边彩度
  let edges = 0, cooler = 0, dsat = 0;
  const pair = (a, b) => {
    if (Math.abs(L[a] - L[b]) <= 25) return;
    const [dk, lt] = L[a] < L[b] ? [a, b] : [b, a];
    const hd = hsv(R[dk], G[dk], B[dk]), hl = hsv(R[lt], G[lt], B[lt]);
    if (hd[1] < 0.15 || hl[1] < 0.15 || hd[2] < 0.12) return;
    edges++;
    if (toCool(hd[0]) < toCool(hl[0]) - 2) cooler++;
    dsat += hd[1] - hl[1];
  };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const t = j * w + i;
      if (i + 1 < w) pair(t, t + 1);
      if (j + 1 < h) pair(t, t + w);
    }

  // 眯眼对比：1/8 亮度图（块平均）
  const sw = Math.max(1, Math.floor(w / 8)), sh = Math.max(1, Math.floor(h / 8));
  const small = new Float32Array(sw * sh);
  for (let j = 0; j < sh; j++)
    for (let i = 0; i < sw; i++) {
      let s = 0, c = 0;
      for (let y = j * 8; y < Math.min(h, j * 8 + 8); y++)
        for (let x = i * 8; x < Math.min(w, i * 8 + 8); x++) { s += L[y * w + x]; c++; }
      small[j * sw + i] = s / c;
    }
  const sorted = [...small].sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const squint = q(0.9) - q(0.1);

  const pct = (v) => `${(100 * v).toFixed(1)}%`;
  console.log(
    String(name).padEnd(16),
    `颜色 ${counts.size}（主色 ${major}）`,
    ` 孤点 ${pct(orphans / Math.max(1, inner))}`,
    ` 暗边偏冷 ${edges ? (cooler / edges).toFixed(2) : '–'}`,
    ` 暗边彩度 ${edges ? (dsat / edges >= 0 ? '+' : '') + (dsat / edges).toFixed(2) : '–'}`,
    ` 眯眼对比 ${squint.toFixed(0)}`,
    ` 近黑 ${pct(black / n)}`,
  );

  if (outDir) {
    save(join(outDir, `${name}-value.png`), grey(w, h, L));
    const up = new Float32Array(n);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        up[j * w + i] = small[Math.min(sh - 1, Math.floor(j / 8)) * sw + Math.min(sw - 1, Math.floor(i / 8))];
    save(join(outDir, `${name}-squint.png`), grey(w, h, up));
  }
}
