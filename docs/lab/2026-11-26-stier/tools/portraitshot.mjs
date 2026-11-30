// 近景人像的截图（ART-PORTRAIT）：clubvista.html 里用调试钩子 window.__portrait.open 直接开一幕（只有这个人），手机竖屏 390×844、2 倍像素。
//   PORT=5380 node docs/lab/2026-11-26-stier/tools/portraitshot.mjs <输出目录> '<[["名字", {who, clues, racket, expr, yaw, meters, y, big, wait}], …]>'
// 名字里带 / 的会建子目录。截图只在本地（~/workspace/tennis-director-refs/stier/art-portrait/），不进仓库。
import { mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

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
const [out, list] = process.argv.slice(2);
const items = JSON.parse(list);
const port = process.env.PORT ?? '5173';
const browser = await pw.chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.DSF ?? 2), isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => {
  if (m.type() === 'error') errs.push(m.text());
});
page.on('pageerror', (e) => errs.push(`pageerror ${e.message}`));
await page.goto(`http://localhost:${port}/clubvista.html?gamereset=1&settle=0${process.env.Q ?? ''}`);
await page.waitForFunction(() => window.__portrait && window.__game, null, { timeout: 90000 });
await page.evaluate((h) => window.__game.hour?.(h), Number(process.env.HOUR ?? 11));
await page.waitForTimeout(1500);
for (const [name, o] of items) {
  await page.evaluate((o) => window.__portrait.open(o), o);
  await page.waitForTimeout(o.wait ?? 900);
  const f = `${out}/${name}.png`;
  mkdirSync(dirname(f), { recursive: true });
  await page.screenshot({ path: f });
  await page.evaluate(() => window.__portrait.close());
  await page.waitForTimeout(300);
}
console.log(JSON.stringify({ shots: items.length, errors: errs.slice(0, 10) }));
await browser.close();
