// 小镇那一头的竖屏截图（第五轮 town）：开局在小镇（world=town），按清单传送、截图。12 点一套 + 22 点一套。
// node docs/lab/2026-11-07-3d-pixel/tools/townshots.mjs [端口 5403] <截图目录> [小时，默认 "12,22"]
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
const [port = '5403', out = '/tmp/townshots', hours = '12,22'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

/** [名字, 怎么来（bus / car）, 传送到 (x, z, yaw)（null = 落点不动）, 截图前做什么, 落地 / 传送以后等多久（毫秒）] */
const SHOTS = [
  ['land-bus', 'bus', null, null, 900],
  ['land-car', 'car', null, null, 900],
  ['gate', 'bus', [64.6, 0.8, -Math.PI / 2], null, 2500],
  ['gate-map', 'bus', [64.6, 0.8, -Math.PI / 2], 'map', 2500],
  ['bus-map', 'bus', null, 'map', 2500],
];

const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
const errors = [];
for (const h of hours.split(',')) {
  for (const [name, how, at, act, wait] of SHOTS) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
    await page.goto(`http://127.0.0.1:${port}/clubvista.html?hour=${h}&world=town&town=${how}&clouds=0`);
    // world=town 不走转场：一建好就落地（等 town() 有了就开始计时）
    await page.waitForFunction(() => window.__game?.town() && window.__game.world() === 'town', null, {
      timeout: 180000,
    });
    if (at)
      await page.evaluate((a) => {
        const t = window.__game.town();
        t.arriveOnFoot(a[0], a[1], a[2]);
      }, at);
    await page.waitForTimeout(wait);
    if (act === 'map') {
      await page.evaluate(() => window.__game.map().open());
      await page.waitForTimeout(600);
    }
    await page.screenshot({ path: `${out}/${name}-${h}.png` });
    console.log('shot', `${out}/${name}-${h}.png`);
    await page.close();
  }
}
console.log('errors', errors);
await browser.close();
