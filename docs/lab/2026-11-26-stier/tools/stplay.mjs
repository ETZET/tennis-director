// 大脚怪 S 档玩法的试玩脚本（建造代理自测、评判代理试玩都用）：
//   node stplay.mjs <场景脚本.mjs> <输出目录> [url]
// 手机竖屏 390×844（触屏、2 倍像素；DSF=1 改 1 倍），打开 url（默认 http://localhost:$PORT/clubwalk.html?gamereset=1），等 window.__game，
// 再调场景脚本的 default export：async ({ page, shot, tap, hold, step, game, log, sleep, W, H }) => {}
//   shot(名字)            截一张 <输出目录>/<序号>-<名字>.png（手机画面）
//   tap(x, y)             点一下（CSS 像素）；hold(x, y, 毫秒) 按住
//   step(秒)              让游戏跑这么多秒（真实时间等待）
//   game(fn, arg)         在页面里跑 fn(window.__game, arg)，返回 JSON
//   log(...)              记到 <输出目录>/log.txt
// 结束时写 <输出目录>/report.json：控制台报错、页面错误、每张截图的名字、脚本记的东西。
// 截图只在本地（不进仓库）：建议 ~/workspace/tennis-director-refs/stier/<玩法>/round-N/
import { appendFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
const [scenPath, out, url0] = process.argv.slice(2);
const port = process.env.PORT ?? '5173';
const url = url0 ?? `http://localhost:${port}/clubwalk.html?gamereset=1`;
mkdirSync(out, { recursive: true });
const W = Number(process.env.W ?? 390);
const H = Number(process.env.H ?? 844);
const browser = await pw.chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: Number(process.env.DSF ?? 2), isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
let n = 0;
const shots = [];
const notes = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = {
  page,
  W,
  H,
  sleep,
  async shot(name) {
    n++;
    const f = `${String(n).padStart(2, '0')}-${name}.png`;
    // 偶尔一帧出不来（GPU 那边卡住）截图会一直等：最多等 20 秒，等不到记一笔接着跑
    await page.screenshot({ path: `${out}/${f}`, timeout: 20000 }).catch((e) => {
      notes.push(`shot ${name} 超时：${e.message.split('\n')[0]}`);
    });
    shots.push(f);
    return f;
  },
  async tap(x, y) {
    await page.touchscreen.tap(x, y);
  },
  async hold(x, y, ms) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await sleep(ms);
    await page.mouse.up();
  },
  async step(sec) {
    await sleep(sec * 1000);
  },
  async game(fn, arg) {
    return page.evaluate(([src, a]) => {
      // biome-ignore lint/security/noGlobalEval: 测试脚本
      const f = eval(`(${src})`);
      return f(window.__game, a);
    }, [fn.toString(), arg]);
  },
  log(...a) {
    const line = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
    notes.push(line);
    appendFileSync(`${out}/log.txt`, `${line}\n`);
  },
};
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
await sleep(Number(process.env.WAIT ?? 6000));
const scen = (await import(pathToFileURL(resolve(scenPath)).href)).default;
try {
  await scen(api);
} catch (e) {
  errors.push(`scenario: ${e.stack ?? e}`);
}
writeFileSync(`${out}/report.json`, JSON.stringify({ url, errors, shots, notes }, null, 2));
console.log(JSON.stringify({ errors: errors.length, shots: shots.length, out }));
await browser.close();
