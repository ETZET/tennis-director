// 一幕里"人"那一块的数字（ART-PORTRAIT）：框里去掉背景（框四条边上最常见的几种颜色 = 墙、地、天）以后剩下的像素算人，
// 报：人占框多少、平均饱和度（HSV，同 stats.mjs）、暗 / 中 / 亮三档比例（同 lum.mjs：亮度 < 110 / < 180 / 其余）、用了多少种颜色占 90%。
//   node docs/lab/2026-11-26-stier/tools/figstats.mjs '[["名字","图.png",[x0,y0,x1,y1]],…]'   （框 = 图上的像素）
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(`${resolve(import.meta.dirname, '../../../../node_modules')}/`);
const { PNG } = require('pngjs');
const key = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
for (const [name, file, box] of JSON.parse(process.argv[2])) {
  const png = PNG.sync.read(readFileSync(file));
  const [x0, y0, x1, y1] = box ?? [0, 0, png.width, png.height];
  const at = (x, y) => {
    const i = (y * png.width + x) * 4;
    return [png.data[i], png.data[i + 1], png.data[i + 2]];
  };
  // 背景：框边上的颜色（出现超过边长 2% 的）
  const edge = new Map();
  let n = 0;
  const add = (x, y) => {
    const k = key(...at(x, y));
    edge.set(k, (edge.get(k) ?? 0) + 1);
    n++;
  };
  for (let x = x0; x < x1; x++) {
    add(x, y0);
    add(x, y1 - 1);
  }
  for (let y = y0; y < y1; y++) {
    add(x0, y);
    add(x1 - 1, y);
  }
  const bg = new Set([...edge].filter(([, c]) => c > n * 0.02).map(([k]) => k));
  let fig = 0;
  let sat = 0;
  const tiers = [0, 0, 0];
  const cols = new Map();
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const [r, g, b] = at(x, y);
      const k = key(r, g, b);
      if (bg.has(k)) continue;
      fig++;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      sat += mx ? (mx - mn) / mx : 0;
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      tiers[l < 110 ? 0 : l < 180 ? 1 : 2]++;
      cols.set(k, (cols.get(k) ?? 0) + 1);
    }
  const sorted = [...cols.values()].sort((a, b) => b - a);
  let acc = 0;
  let c90 = 0;
  for (const c of sorted) {
    acc += c;
    c90++;
    if (acc >= fig * 0.9) break;
  }
  const pct = (v) => Math.round((v / Math.max(1, fig)) * 100);
  console.log(
    `${name}: 人占框 ${Math.round((fig / ((x1 - x0) * (y1 - y0))) * 100)}% · 饱和 ${(sat / Math.max(1, fig)).toFixed(2)} · 暗/中/亮 ${pct(tiers[0])}/${pct(tiers[1])}/${pct(tiers[2])} · 90% 用 ${c90} 色`,
  );
}
