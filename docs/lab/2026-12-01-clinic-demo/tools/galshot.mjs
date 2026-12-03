// 资产画廊连拍（MAP-3 自用，截图不进仓库）：node galshot.mjs <输出目录> <端口> <资产id[@变体]> …
// 每张 = clubvista.html?asset=<id>&v=<变体>，640 × 640，文件名 <id>-v<变体>.png；打出页面报错。
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../../node_modules');
const require = createRequire(`${root}/`);
const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
const pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [out, port, ...ids] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
for (const id of ids) {
  const [a, v = '0'] = id.split('@');
  const p = await b.newPage({ viewport: { width: 640, height: 640 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(`http://localhost:${port}/clubvista.html?asset=${a}&v=${v}`);
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${out}/${a}-v${v}.png` });
  console.log(a, v, errs.length ? `ERR ${errs[0]}` : 'ok');
  await p.close();
}
await b.close();
