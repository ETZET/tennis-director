// 门诊楼 1F 常走的几趟要走多少秒（MAP-3 自用，改前 / 改后对比）：node walktime.mjs [端口 5493]
// 每趟 = 从锚点 A 站好 → 点地面走到锚点 B（play.tapWorld，A* 寻路）→ 记模拟秒数和走过的路长；"后门"那趟走到出口、换图为止。
// 锚点按名字现查（MapDef.spots），所以改了布局不用改这里。
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../../../node_modules');
const require = createRequire(`${root}/`);
const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
const pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [port = '5493'] = process.argv.slice(2);

/** [名字, 起点锚点, 终点锚点（'exit:yard' = 走出后门）] —— 一趟"诊室 → 器材库 → 诊室"拆成去、回两段 */
const LEGS = [
  ['诊室 → 器材库（B 架）', 'exam-tablet', 'store-shelf-b'],
  ['器材库（B 架）→ 诊室（病人）', 'store-shelf-b', 'exam-stand'],
  ['诊室 → 冰柜', 'exam-tablet', 'store-fridge'],
  ['诊室 → 体能室（心率屏）', 'exam-tablet', 'treadmill-stand'],
  ['诊室 → 后门（出去）', 'exam-tablet', 'exit:yard'],
  ['诊室 → 穿线机', 'exam-tablet', 'stringer-stand'],
  ['诊室 → 理疗小推车', 'exam-tablet', 'physio-cart'],
  ['诊室 → 器材窗口', 'exam-tablet', 'store-window'],
  ['开局 → 诊室平板', 'start', 'exam-tablet'],
  ['前台 → 诊室（病人）', 'desk', 'exam-stand'],
];

const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`http://localhost:${port}/clubvista.html?map=clinic&pause=1&ui=0`);
await page.waitForFunction(() => window.__vista, null, { timeout: 60000 });
const spots = await page.evaluate(() =>
  Object.fromEntries(
    window.__vista.built.find((b) => b.def.id === 'clinic').def.spots.map((s) => [s.id, s.at]),
  ),
);
const exits = await page.evaluate(() =>
  Object.fromEntries(window.__vista.built.find((b) => b.def.id === 'clinic').def.exits.map((e) => [e.to, e.at])),
);
let total = 0;
const rows = [];
for (const [name, a, b] of LEGS) {
  const from = spots[a];
  const toExit = b.startsWith('exit:') ? b.slice(5) : null;
  const to = toExit ? exits[toExit] : spots[b];
  await page.goto(`http://localhost:${port}/clubvista.html?map=clinic&at=${from.join(',')}&clouds=0&ui=0`);
  await page.waitForFunction(() => window.__vista?.play, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  const r = await page.evaluate(
    async ([to, toExit]) => {
      const v = window.__vista;
      const b = v.built.find((m) => m.def.id === v.cur());
      v.play.tapWorld(to[0] + b.ox, to[1]);
      let planned = 0;
      let last = v.play.state();
      let t = 0;
      let best = Infinity;
      for (; t < 120; t += 0.1) {
        v.step(0.1);
        const s = v.play.state();
        if (v.cur() === b.def.id) planned += Math.hypot(s.x - last.x, s.z - last.z);
        last = s;
        const d = Math.hypot(s.x - b.ox - to[0], s.z - to[1]);
        best = Math.min(best, d);
        if (toExit && v.cur() !== b.def.id) break;
        if (!toExit && d < 0.6) break;
        if (v.play.pathLeft() === 0 && t > 1) break;
      }
      return { planned, t, best, now: v.cur() };
    },
    [to, toExit],
  );
  const ok = toExit ? r.now === toExit || r.best < 1.2 : r.best < 1.2;
  total += r.t;
  rows.push({ name, m: r.planned, s: r.t, ok });
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(18)} 走了 ${r.planned.toFixed(1).padStart(5)} 米 · 走 ${r.t.toFixed(1).padStart(5)} 秒${ok ? '' : ` · 离目标 ${r.best.toFixed(2)} 米`}`,
  );
}
const leg = (i) => rows[i].s;
console.log(`—— 诊室 → 器材库 → 诊室 一趟：${(leg(0) + leg(1)).toFixed(1)} 秒；诊室 → 体能室 ${leg(3).toFixed(1)} 秒；诊室 → 后门 ${leg(4).toFixed(1)} 秒`);
console.log(`—— 全部 ${rows.length} 段合计 ${total.toFixed(1)} 秒；页面报错 ${errors.length}`);
await browser.close();
