// 餐车院子（clubvista 的 food 图）的活能不能做完：每件活 = 找一个它亮着的钟点开页面 → 总监瞬移到站位 → 按住 / 点 / 放 → 断言钱涨了。
// node docs/lab/2026-11-07-3d-pixel/tools/foodchores.mjs [端口 5401] [截图目录]
// 活（chores.ts 的 foodChores + 'taco-help'）：倒垃圾（回收站按住换袋子 → 墙脚扔掉）、收托盘（桌上点 → 回收台放回）、
// 补货（补货堆装车 → 推到车背后）、高峰上塔可车出餐（车里按住 5 秒）。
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
const [port = '5401', out = '/tmp/foodchores'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
let fails = 0;
const check = (name, ok, detail = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`);
};

const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, locale: 'zh-CN' });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

async function open(hour) {
  await page.goto(`http://localhost:${port}/clubvista.html?map=food&castreset=1&clouds=0&hint=0&hour=${hour}`, {
    timeout: 120000,
  });
  await page.waitForFunction(() => window.__vista?.play && window.__cast, null, { timeout: 60000 });
  await page.waitForTimeout(400);
}
/** 站到图上 (x, z)，走一步让互动点认到；返回动作键 / 拿放键的字 */
const standAt = (x, z, yaw = Math.PI) =>
  page.evaluate(
    ([x, z, yaw]) => {
      const v = window.__vista;
      v.play.teleport(x, z, yaw);
      v.step(0.3);
      const u = v.play.ui();
      return { use: u.use, pick: u.pick, held: v.play.held()?.id ?? null };
    },
    [x, z, yaw],
  );
const spot = (id) =>
  page.evaluate((id) => window.__vista.built.find((b) => b.def.id === 'food').def.spots.find((s) => s.id === id).at, id);
const money = () => page.evaluate(() => window.__cast.state().money);
/** 按住动作键 sec 秒（模拟时间） */
const hold = (sec) =>
  page.evaluate((sec) => {
    const v = window.__vista;
    v.play.setUse(true);
    for (let t = 0; t < sec; t += 0.1) v.step(0.1);
    v.play.setUse(false);
    v.step(0.2);
    return v.play.held()?.id ?? null;
  }, sec);
/** 点一下动作键（一次性的活：busy 动作走完） */
const tapUse = () =>
  page.evaluate(() => {
    const v = window.__vista;
    v.play.setUse(true);
    v.step(0.1);
    v.play.setUse(false);
    for (let t = 0; t < 2; t += 0.1) v.step(0.1);
    return v.play.held()?.id ?? null;
  });
/** 拿 / 放键 */
const pick = () =>
  page.evaluate(() => {
    const v = window.__vista;
    v.play.pick();
    for (let t = 0; t < 1.5; t += 0.1) v.step(0.1);
    return v.play.held()?.id ?? null;
  });

/** 找一个钟点：站在 at 上动作键的字是 label（8:00…20:30 每半小时试一次） */
async function findHour(at, label, key = 'use') {
  for (let h = 8; h <= 20.5; h += 0.5) {
    await open(h);
    const u = await standAt(at[0], at[1]);
    if (u[key] === label) return h;
  }
  return null;
}

await open(12);

// ── 倒垃圾 ──
{
  const bins = await spot('bins');
  const drop = await spot('trash-drop');
  const h = await findHour(bins, '换垃圾袋');
  check('倒垃圾：找到回收站满了的钟点', h !== null, `hour=${h}`);
  if (h !== null) {
    const m0 = await money();
    const held = await hold(2.4);
    check('倒垃圾：按住换袋子 → 袋子到手', !!held?.startsWith('food-bag-'), held ?? '空手');
    const u = await standAt(drop[0], drop[1]);
    check('倒垃圾：墙脚出"扔垃圾"', u.pick === '扔垃圾', JSON.stringify(u));
    const after = await pick();
    const m1 = await money();
    check('倒垃圾：扔掉、钱涨了', !after && m1 > m0, `$${m0} → $${m1}`);
    await page.screenshot({ path: `${out}/bins.png` });
  }
}

// ── 收托盘 ──
{
  const ret = await spot('tray-return');
  let done = false;
  for (const id of ['tray-0', 'tray-1', 'tray-2', 'tray-picnic']) {
    const at = await spot(id);
    const h = await findHour(at, '收托盘');
    if (h === null) continue;
    const m0 = await money();
    const held = await tapUse();
    check(`收托盘：${id} 点一下收起来`, held === 'food-trays', `hour=${h} ${held ?? '空手'}`);
    const u = await standAt(ret[0], ret[1], -Math.PI / 2);
    check('收托盘：回收台出"放回托盘"', u.pick === '放回托盘', JSON.stringify(u));
    await pick();
    const m1 = await money();
    check('收托盘：放回、钱涨了', m1 > m0, `$${m0} → $${m1}`);
    await page.screenshot({ path: `${out}/trays.png` });
    done = true;
    break;
  }
  check('收托盘：找到有脏托盘的钟点', done);
}

// ── 补货 ──
{
  const sup = await spot('supply');
  const h = await findHour(sup, '装货');
  check('补货：找到有车快卖空的钟点', h !== null, `hour=${h}`);
  if (h !== null) {
    const m0 = await money();
    const held = await tapUse();
    check('补货：补货堆装上手推车', held === 'food-cart', held ?? '空手');
    let ok = false;
    for (const id of ['restock-coffee', 'restock-taco', 'restock-pizza']) {
      const at = await spot(id);
      const u = await standAt(at[0], at[1]);
      if (u.pick !== '补货') continue;
      await pick();
      ok = (await money()) > m0;
      check(`补货：推到 ${id} 补货、钱涨了`, ok, `$${m0} → $${await money()}`);
      await page.screenshot({ path: `${out}/restock.png` });
      break;
    }
    if (!ok) check('补货：哪辆车背后都没出"补货"', false);
  }
}

// ── 高峰上塔可车出餐 ──
{
  const at = await spot('taco-help');
  await open(12);
  // 从后门的铁台阶走进去（不瞬移进车厢：验证能走进去）
  const r = await page.evaluate(
    ([x, z]) => {
      const v = window.__vista;
      const b = v.built.find((m) => m.def.id === 'food');
      v.play.tapWorld(x + b.ox, z);
      for (let t = 0; t < 30; t += 0.25) {
        v.step(0.25);
        const s = v.play.state();
        if (Math.hypot(s.x - b.ox - x, s.z - z) < 0.5) break;
      }
      const s = v.play.state();
      return { d: Math.hypot(s.x - b.ox - x, s.z - z), y: s.y, use: v.play.ui().use };
    },
    at,
  );
  check('出餐：走进塔可车（车地板 0.84）', r.d < 0.8 && r.y > 0.7, JSON.stringify(r));
  check('出餐：12 点动作键是"出餐"', r.use === '出餐', r.use);
  const m0 = await money();
  await hold(5.5);
  const m1 = await money();
  check('出餐：按住 5 秒、钱涨了', m1 > m0, `$${m0} → $${m1}`);
  await page.screenshot({ path: `${out}/taco.png` });
}

console.log(errors.length ? `页面报错：\n${errors.join('\n')}` : '页面没有报错');
console.log(fails ? `${fails} 项没过` : '全部过了');
await browser.close();
