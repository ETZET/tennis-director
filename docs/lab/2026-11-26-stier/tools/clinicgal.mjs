// 球员门诊的资产画廊连拍：node docs/lab/2026-11-26-stier/tools/clinicgal.mjs <输出目录> <id[:变体]> …
// 每件开 clubvista.html?asset=<id>&v=<变体>&px=3（3 倍放大，看细节），900×700，存 <id>-<变体>.png；控制台报错打出来。端口 PORT（默认 5351）。
import { mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../../node_modules');
const require = createRequire(`${root}/`);
const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
const pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [out, ...ids] = process.argv.slice(2);
const port = process.env.PORT ?? '5351';
mkdirSync(out, { recursive: true });
const b = await pw.chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
for (const id of ids) {
  const [a, v = '0'] = id.split(':');
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(`http://localhost:${port}/clubvista.html?asset=${a}&v=${v}&px=${process.env.PX ?? 3}`);
  await p.waitForTimeout(2000);
  await p.screenshot({ path: `${out}/${a}-${v}.png` });
  console.log(a, v, errs.length ? `ERR ${errs.join(' | ')}` : 'ok');
  await p.close();
}
await b.close();
