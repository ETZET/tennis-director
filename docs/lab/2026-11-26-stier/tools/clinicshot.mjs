// 球员门诊（CLINIC-SPACE）的验收截图 + 空地面占比：每个房间正中、7 米镜头（默认）、手机竖屏 390×844，同一个浏览器里连拍。
// node docs/lab/2026-11-26-stier/tools/clinicshot.mjs <输出目录> [端口 5351] [额外查询串，如 "hour=22"] [后缀]
// 每张：clubvista.html?map=<图>&pause=1&ui=0&look=<x,z>&<额外>；文件名 <名字><后缀>.png。
// 空地面占比：在画面上每 3 像素打一条射线（正交相机），看第一下打到什么 ——
//   thing = 摆件 / 人（build 的 placed[]，含墙上挂的）；floor = 地板（打到的面朝上、离地 < 0.08 米、不是摆件）；
//   wall = 墙、柱、台阶（别的不是摆件的面）；void = 什么都没打到（室内图房间外的黑）。
//   floorBig = 地板里"一整块空着的"那部分：以这一点为中心 1.2 米见方都是地板（没有东西、没有墙）—— 这才是"大片空着"。
// 输出一行 JSON：{ name, floor, floorBig, thing, wall, void }（占整屏的 %）。
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../../node_modules');
const require = createRequire(`${root}/`);
let pw;
try {
  pw = require('playwright');
} catch {
  const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
  pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
}
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [out, port = '5351', extra = '', suffix = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

/** 每个房间正中（本图坐标）。改了布局就改这里（和 clinic-space.md 的表对上） */
const SHOTS = (process.env.SHOTS ? JSON.parse(process.env.SHOTS) : null) ?? [
  { name: 'desk', map: 'lobby', at: [14.6, 30.2] },
  { name: 'stringer', map: 'lobby', at: [12.2, 7.8] },
  { name: 'equip', map: 'lobby', at: [27.5, 8.0] },
  { name: 'video', map: 'lobby', at: [28.8, 18.6] },
  { name: 'fitness', map: 'lobby', at: [28.8, 25.2] },
  { name: 'physio', map: 'lobby', at: [28.8, 31.8] },
  { name: 'waiting', map: 'lobby', at: [27.0, 37.6] },
];
const only = process.env.ONLY?.split(',');

const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
for (const s of SHOTS) {
  if (only && !only.includes(s.name)) continue;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const url = `http://localhost:${port}/clubvista.html?map=${s.map}&pause=1&ui=0&at=${s.at.join(',')}&look=${s.at.join(',')}${extra ? `&${extra}` : ''}`;
  await page.goto(url);
  await page.waitForFunction(() => window.__vista, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#palsel, #info, .pxsel, .crowd-btn { display: none !important; }' });
  await page.waitForTimeout(2500);
  const file = `${out}/${s.name}${suffix}.png`;
  await page.screenshot({ path: file });
  const m = await page
    .evaluate(async () => {
      // three 另 import 一份（vite 预打包的）：只借 Raycaster，Mesh.raycast 是鸭子类型，和场景那份兼容
      const THREE = await import('/node_modules/.vite/deps/three.js');
      const V = window.__vista;
      const b = V.built.find((x) => x.def.id === V.cur());
      const pipe = V.pipe;
      const cam = pipe.camera;
      const things = new Set();
      for (const p of b.placed) p.obj.traverse((o) => things.add(o));
      const visible = (o) => {
        for (let q = o; q; q = q.parent) if (!q.visible) return false;
        return true;
      };
      const meshes = [];
      b.root.traverse((o) => o.isMesh && visible(o) && meshes.push(o));
      // 摆件（含人）、名字带 'night' 的灯光片不算
      const W = innerWidth;
      const H = innerHeight;
      const step = 3;
      const nx = Math.floor(W / step);
      const ny = Math.floor(H / step);
      const cls = new Uint8Array(nx * ny); // 0 void 1 floor 2 wall 3 thing
      const hitP = new Float32Array(nx * ny * 2);
      const rc = new THREE.Raycaster();
      const innerW = W / pipe.px / pipe.low.x;
      const innerH = H / pipe.px / pipe.low.y;
      const nrm = new THREE.Vector3();
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const ndc = new THREE.Vector2((((i + 0.5) * step) / W) * 2 - 1, -(((j + 0.5) * step) / H) * 2 + 1);
          ndc.x *= innerW;
          ndc.y *= innerH;
          rc.setFromCamera(ndc, cam);
          const hits = rc.intersectObjects(meshes, false);
          const h = hits.find((q) => q.object.material && !(q.object.material.transparent && q.object.material.opacity < 0.05));
          const k = j * nx + i;
          if (!h) continue;
          let isThing = false;
          for (let q = h.object; q && q !== b.root; q = q.parent) if (things.has(q)) isThing = true;
          if (isThing) {
            cls[k] = 3;
            continue;
          }
          nrm.copy(h.face?.normal ?? new THREE.Vector3(0, 1, 0)).transformDirection(h.object.matrixWorld);
          const gy = b.groundAt(h.point.x - b.ox, h.point.z);
          cls[k] = nrm.y > 0.9 && Math.abs(h.point.y - gy) < 0.08 && h.point.y < 0.2 && h.point.y > -0.2 ? 1 : 2;
          hitP[k * 2] = h.point.x;
          hitP[k * 2 + 1] = h.point.z;
        }
      // floorBig：这一格是地板，而且往四周 ±0.6 米（按屏幕：x 每米 W/7 像素，z 每米 0.707·W/7）的格子也都是地板
      const pxPerM = W / 7 / step;
      const rx = Math.max(1, Math.round(0.6 * pxPerM));
      const rz = Math.max(1, Math.round(0.6 * pxPerM * Math.SQRT1_2));
      let big = 0;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          if (cls[j * nx + i] !== 1) continue;
          let ok = true;
          for (let dj = -rz; dj <= rz && ok; dj++)
            for (let di = -rx; di <= rx && ok; di++) {
              const ii = i + di;
              const jj = j + dj;
              if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || cls[jj * nx + ii] !== 1) ok = false;
            }
          if (ok) big++;
        }
      const n = nx * ny;
      const c = [0, 0, 0, 0];
      for (const v of cls) c[v]++;
      const pct = (v) => +((100 * v) / n).toFixed(1);
      return { floor: pct(c[1]), floorBig: pct(big), thing: pct(c[3]), wall: pct(c[2]), void: pct(c[0]) };
    })
    .catch((e) => ({ err: String(e) }));
  console.log(JSON.stringify({ name: s.name + suffix, ...m }), errors.length ? `ERR ${errors.join(' | ')}` : '');
  await page.close();
}
await browser.close();
