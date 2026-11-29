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
// PROF=1：CPU 采样，好了以后按自身时间列前 25 个函数
// PROF=town：先等分图好了，再开采样、去小镇（只量小镇的加载）
const cdp = process.env.PROF ? await page.context().newCDPSession(page) : null;
if (cdp && process.env.PROF === 'town') {
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.vista?.play, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
}
if (cdp) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
}
if (process.env.PROF === 'town') await page.evaluate(() => void window.__game.toTown('car', false));
else await page.goto(url);
await page.waitForFunction(wait, null, { timeout: 180000 });
console.log('ready ms', Date.now() - t0);
if (cdp) {
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map();
  const dt = profile.timeDeltas;
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => {
    const n = byId.get(id);
    const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
    self.set(k, (self.get(k) ?? 0) + (dt[i] ?? 0) / 1000);
  });
  for (const [k, ms] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(ms.toFixed(0).padStart(6), k);
  // 最重的那个函数是谁调的（往上三层）
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n);
  const top = [...self].sort((a, b) => b[1] - a[1])[0][0].split(' ')[0];
  const chains = new Map();
  profile.samples.forEach((id, i) => {
    let n = byId.get(id);
    if ((n.callFrame.functionName || '(anon)') !== top) return;
    const names = [];
    for (let k = 0; k < 4 && n; k++) {
      n = parent.get(n.id);
      if (n) names.push(`${n.callFrame.functionName || '(anon)'}@${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`);
    }
    const key = names.join(' < ');
    chains.set(key, (chains.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
  });
  for (const [k, ms] of [...chains].sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log(ms.toFixed(0).padStart(6), top, '<', k);
}
await page.waitForTimeout(Number(process.env.WAIT ?? 2000));
console.log(await page.evaluate(() => JSON.stringify({ heapMB: performance.memory?.usedJSHeapSize / 1e6 })));
if (process.env.EVAL) console.log(await page.evaluate(process.env.EVAL));
// AFTER=毫秒：跑完 EVAL 再等多久才截图
if (process.env.AFTER) await page.waitForTimeout(Number(process.env.AFTER));
if (shot) await page.screenshot({ path: shot });
console.log('errors', errors.slice(0, 10));
await browser.close();
