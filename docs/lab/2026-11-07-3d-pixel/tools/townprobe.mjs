// 开一个页面、等它好、量加载时间和 JS 堆，截一张竖屏图（town 代理的探针）。
// node docs/lab/2026-11-07-3d-pixel/tools/townprobe.mjs <url> [等到这个表达式为真] [截图路径]
// 环境变量：WAIT=毫秒（好了以后再等多久，默认 2000）、EVAL=表达式（打印它的值）、LOG=1（打印控制台）
import { existsSync, readdirSync } from 'node:fs';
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
const [url, wait = 'window.__walk', shot] = process.argv.slice(2);
const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
  if (process.env.LOG) console.log(m.text());
});
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(wait, null, { timeout: 180000 });
console.log('ready ms', Date.now() - t0);
await page.waitForTimeout(Number(process.env.WAIT ?? 2000));
console.log(await page.evaluate(() => JSON.stringify({ heapMB: performance.memory?.usedJSHeapSize / 1e6 })));
if (process.env.EVAL) console.log(await page.evaluate(process.env.EVAL));
if (shot) await page.screenshot({ path: shot });
console.log('errors', errors.slice(0, 10));
await browser.close();
