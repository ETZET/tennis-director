// 线条沸腾 / 闪烁检查（《Pixel Logic》p.199–211、234）：
//   node docs/lab/2026-11-07-3d-pixel/tools/boil.mjs <每纹素像素数> <帧1.png> <帧2.png> … [--box x0,y0,x1,y1]
// 帧按给的顺序比（例如 1/30 秒连拍，相机不动）。按纹素取每格中心像素，相邻两帧 RGB 差和 > 24 算"变了"。
// 输出每对帧变化的纹素比例，和平均 / 最大 / 最大那一对。
//   静止的人或场景：应接近 0（只有呼吸、风、水该动的地方动）；某一对突然跳高 = 有一帧怪（"一帧怪的就毁整段"）。
//   用 --box 框住一个人，看他待机时身上是不是在"流"（材质噪声按世界坐标取、小角度旋转让档位来回翻）。
import { load } from './lib.mjs';

const args = process.argv.slice(2);
const bi = args.indexOf('--box');
const box = bi >= 0 ? args.splice(bi, 2)[1].split(',').map(Number) : null;
const px = Number(args.shift());
const files = args;
if (!px || files.length < 2) {
  console.error('用法: boil.mjs <每纹素像素数> <帧1.png> <帧2.png> … [--box x0,y0,x1,y1]');
  process.exit(1);
}

function texels(file) {
  const im = load(file);
  const [x0, y0, x1, y1] = box ?? [0, 0, im.width, im.height];
  const w = Math.floor((x1 - x0) / px), h = Math.floor((y1 - y0) / px);
  const out = new Uint8Array(w * h * 3);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const sx = Math.min(im.width - 1, Math.floor(x0 + (i + 0.5) * px));
      const sy = Math.min(im.height - 1, Math.floor(y0 + (j + 0.5) * px));
      const k = (sy * im.width + sx) * 4, t = (j * w + i) * 3;
      out[t] = im.data[k]; out[t + 1] = im.data[k + 1]; out[t + 2] = im.data[k + 2];
    }
  return out;
}

let prev = texels(files[0]);
const rates = [];
for (let f = 1; f < files.length; f++) {
  const cur = texels(files[f]);
  const n = Math.min(prev.length, cur.length) / 3;
  let changed = 0;
  for (let t = 0; t < n; t++) {
    const d = Math.abs(prev[t * 3] - cur[t * 3]) + Math.abs(prev[t * 3 + 1] - cur[t * 3 + 1]) + Math.abs(prev[t * 3 + 2] - cur[t * 3 + 2]);
    if (d > 24) changed++;
  }
  rates.push(changed / n);
  console.log(`${String(f).padStart(3)}  ${(100 * changed / n).toFixed(2)}%`);
  prev = cur;
}
const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
const mx = Math.max(...rates);
console.log(`平均 ${(100 * avg).toFixed(2)}%  最大 ${(100 * mx).toFixed(2)}%（第 ${rates.indexOf(mx)} → ${rates.indexOf(mx) + 1} 帧）`);
