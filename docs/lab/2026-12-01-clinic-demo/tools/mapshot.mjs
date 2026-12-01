// 门诊楼地图的截图（MAP 代理自用，不进仓库）：node mapshot.mjs <输出目录> <端口> [额外查询串] [后缀] [deviceScaleFactor]
// SHOTS 环境变量：[{ name, map, at:[x,z], rooms?: { a?: kind, b?: kind, c?: kind }, floor2?: bool }]
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = '/Users/entingzhou/workspace/tennis-director/.claude/worktrees/agent-a19142a9b44cabf54/node_modules';
const require = createRequire(`${root}/`);
const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
const pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [out, port = '5471', extra = '', suffix = '', dsf = '1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SHOTS = JSON.parse(process.env.SHOTS);
const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
let bad = 0;
for (const s of SHOTS) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: Number(dsf),
    hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const look = s.look ?? s.at;
  const url = `http://localhost:${port}/clubvista.html?map=${s.map}&ui=0&at=${s.at.join(',')}&look=${look.join(',')}${s.live ? '' : '&pause=1'}${extra ? `&${extra}` : ''}`;
  for (let tries = 0; tries < 3; tries++) {
    try {
      await page.goto(url);
      await page.waitForFunction(() => window.__vista && window.__game?.vista, null, { timeout: 60000 });
      break;
    } catch (e) {
      if (tries === 2) throw e;
    }
  }
  await page.addStyleTag({ content: '#palsel, #info, .pxsel, .crowd-btn, .px-chip, .play-hint { display: none !important; }' });
  if (s.rooms || s.floor2 !== undefined) {
    await page.evaluate(async (s) => {
      const R = await import('/src/clubvista/rooms.ts');
      R.attachRooms(window.__game.vista);
      for (const [k, v] of Object.entries(s.rooms ?? {})) R.setRoom(k === 'c' ? 'clinic2f' : 'clinic', k, v);
      if (s.floor2 !== undefined) R.setFloor2(s.floor2);
    }, s);
  }
  await page.waitForTimeout(2500);
  const file = `${out}/${s.name}${suffix}.png`;
  await page.screenshot({ path: file });
  if (errors.length) bad++;
  console.log(file, errors.length ? `ERR ${errors.slice(0, 3).join(' | ')}` : 'ok');
  await page.close();
}
console.log(bad ? `${bad} 张有报错` : '全部 0 报错');
await browser.close();
