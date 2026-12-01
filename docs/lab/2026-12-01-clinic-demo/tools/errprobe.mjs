// 开一页，打印页面报错（MAP 代理自用）：node errprobe.mjs <url>
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = '/Users/entingzhou/workspace/tennis-director/.claude/worktrees/agent-a19142a9b44cabf54/node_modules';
const require = createRequire(`${root}/`);
const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
const pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const b = await pw.chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', String(e)));
p.on('console', (m) => m.type() === 'error' && console.log('CERR', m.text()));
await p.goto(process.argv[2]);
await p.waitForTimeout(8000);
console.log('vista?', await p.evaluate(() => !!window.__vista), 'game.vista?', await p.evaluate(() => !!window.__game?.vista));
await b.close();
