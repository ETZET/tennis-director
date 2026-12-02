// 出口小箭头的截图 + 读数（MAP-3 自用，不进仓库的截图）：node wayshot.mjs <输出目录> [端口 5493]
// 每张 = 在某张图的 from 站好 → 点地面走到 to（离开落地点 3 米以上，箭头才出）→ 截图（界面开着），
// 打出同屏几个箭头、各朝哪（data-dir）、多大。门诊楼要的：同屏 ≤ 2、方向对、每个目的地自己的剪影。
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../../node_modules');
const require = createRequire(`${root}/`);
const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
const pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [out, port = '5493'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

/** [名字, 图, from, to, 开二楼?] */
const SHOTS = [
  ['w1-stairs-open', 'clinic', [24.5, 21.5], [27.0, 19.6], true],
  ['w2-backdoor', 'clinic', [9.0, 11.3], [3.6, 11.3], false],
  ['w3-frontdoor', 'clinic', [15.0, 22.0], [20.5, 24.4], false],
  ['w4-2f-top', 'clinic2f', [18.0, 13.5], [23.6, 12.4], false],
  ['w5-yard-door', 'yard', [12.0, 9.0], [12.0, 5.0], false],
  ['w6-start-exam', 'clinic', [12.5, 25.0], [12.5, 21.0], false],
];

const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
let bad = 0;
for (const [name, map, from, to, open] of SHOTS) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/clubvista.html?map=${map}&at=${from.join(',')}&clouds=0&hour=12`);
  await page.waitForFunction(() => window.__vista?.play && window.__game?.vista, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#palsel, #info, .pxsel, .crowd-btn, .px-chip, .play-hint { display: none !important; }' });
  if (open)
    await page.evaluate(async () => {
      const R = await import('/src/clubvista/rooms.ts');
      R.attachRooms(window.__game.vista);
      R.setFloor2(true);
    });
  await page.evaluate((to) => {
    const v = window.__vista;
    const b = v.built.find((m) => m.def.id === v.cur());
    v.play.tapWorld(to[0] + b.ox, to[1]);
  }, to);
  await page.waitForTimeout(4500);
  const ways = await page.evaluate(() =>
    [...document.querySelectorAll('canvas.pxh-way')]
      .filter((c) => !c.hidden)
      .map((c) => `${c.dataset.dir}@${c.getBoundingClientRect().x.toFixed(0)},${c.getBoundingClientRect().y.toFixed(0)} ${c.getAttribute('aria-label')}`),
  );
  const file = `${out}/${name}.png`;
  await page.screenshot({ path: file });
  if (errors.length || ways.length > 2) bad++;
  console.log(`${file} · ${ways.length} 个箭头 [${ways.join(' | ')}]${errors.length ? ` ERR ${errors[0]}` : ''}`);
  await page.close();
}
console.log(bad ? `${bad} 张不对（报错或同屏 > 2）` : '全部 0 报错、同屏 ≤ 2');
await browser.close();
