// 俱乐部 ↔ 小镇走查（第五轮 town）：开局到达 → 走进公交站去小镇 → 在镇里走一段 → 走进俱乐部大门回到达 → 走到停车场开车再去一趟 →
// 开到大门前回来 → 再坐一次公交、从镇上的公交站棚坐回来。每一步断言：换没换世界、落在哪、钱和好感没丢、时钟不倒退且小镇里在走、没有报错。
// 竖屏 390×844 截图：出发、黑幕、小镇落点、回来（放 OUT 目录，不进仓库）。
// node docs/lab/2026-11-07-3d-pixel/tools/towntrip.mjs [端口 5403] [截图目录]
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
const [port = '5403', out = ''] = process.argv.slice(2);
const url = process.env.URL ?? `http://127.0.0.1:${port}/clubvista.html?hour=12`;
if (out) mkdirSync(out, { recursive: true });

const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

let fails = 0;
const ok = (cond, what) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
  if (!cond) fails++;
};
const shot = async (name) => {
  if (out) await page.screenshot({ path: `${out}/${name}.png` });
};
const snap = () =>
  page.evaluate(() => {
    const g = window.__game;
    const s = g.state();
    const fav = Object.fromEntries(Object.entries(s.people).map(([k, v]) => [k, [v.favor ?? v.affinity ?? 0, v.mood]]));
    return {
      world: g.world(),
      map: g.vista.cur(),
      money: s.money,
      day: s.day,
      minute: s.minute,
      fav: JSON.stringify(fav),
      clock: g.clock(),
      heap: performance.memory?.usedJSHeapSize ?? 0,
    };
  });
/** 等转场走完、到了 world（/ 图） */
const until = async (world, map, ms = 60000) => {
  const t0 = Date.now();
  await page.waitForFunction(
    ([w, m]) => window.__game.world() === w && !window.__game.busy() && (!m || window.__game.vista.cur() === m),
    [world, map],
    { timeout: ms },
  );
  return Date.now() - t0;
};
/** 分图里点地面走到 (x, z)（本图坐标） */
const vistaWalk = (x, z) =>
  page.evaluate(
    ([x, z]) => {
      const v = window.__vista;
      const b = v.built.find((m) => m.def.id === v.cur());
      v.play.tapWorld(x + b.ox, z);
      return v.play.pathLeft();
    },
    [x, z],
  );
/** 小镇里点地面走到 (x, z) */
const townWalk = (x, z) =>
  page.evaluate(
    ([x, z]) => {
      const t = window.__game.town();
      t.walk.play.tapWorld(x, z);
      return t.walk.play.pathLeft();
    },
    [x, z],
  );
const townPos = () =>
  page.evaluate(() => {
    const p = window.__game.town().walk.director.position;
    return { x: +p.x.toFixed(1), z: +p.z.toFixed(1), mode: window.__game.town().mode() };
  });
const sameState = (a, b, what) => {
  ok(a.money === b.money, `${what}：钱没丢（${a.money} → ${b.money}）`);
  const fa = JSON.parse(a.fav);
  const fb = JSON.parse(b.fav);
  // 新认识的人（演员表第一次记下他）不算丢；记过的人好感、心情变了或者没了才算
  const diff = Object.keys(fa).filter((k) => JSON.stringify(fa[k]) !== JSON.stringify(fb[k]));
  ok(diff.length === 0, `${what}：好感、心情没丢${diff.length ? `（变了：${diff.slice(0, 4).map((k) => `${k} ${JSON.stringify(fa[k])}→${JSON.stringify(fb[k])}`).join('，')}）` : ''}`);
  const ta = a.day * 1440 + a.minute;
  const tb = b.day * 1440 + b.minute;
  ok(tb >= ta, `${what}：时钟不倒退（${a.day}天 ${a.minute.toFixed(0)}分 → ${b.day}天 ${b.minute.toFixed(0)}分）`);
};

await page.goto(url);
await page.waitForFunction(() => window.__game?.vista?.play, null, { timeout: 120000 });
await page.waitForTimeout(1500);
const s0 = await snap();
ok(s0.world === 'vista' && s0.map === 'arrive', `开局在到达（${s0.world}/${s0.map}）`);
const exits = await page.evaluate(() =>
  window.__vista.built.find((b) => b.def.id === 'arrive').def.exits.filter((e) => e.to === 'town'),
);
const bus = exits.find((e) => e.entry === 'bus');
const car = exits.find((e) => e.entry === 'car');
ok(!!bus && !!car, `到达有去小镇的两个口（公交 ${bus?.at}，开车 ${car?.at}）`);

// ── 1. 坐公交去小镇（开局就站在公交站边上：先走开几步，出口才"上膛"） ──
await vistaWalk(14, 33);
await page.waitForTimeout(2500);
await shot('1-depart-bus');
await vistaWalk(bus.at[0], bus.at[1]);
// 转场黑的那一刻截一张
await page.waitForFunction(() => window.__game.busy(), null, { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(500);
await shot('2-black');
const tBus = await until('town', null, 120000);
const timing = await page.evaluate(() => window.__game.timing);
console.log(`     第一次进小镇：走到口 + 加载 + 建 ${tBus} ms；import ${timing.importMs} ms，建 ${timing.buildMs} ms，JS 堆 ${(timing.heapBefore / 1e6).toFixed(0)} → ${(timing.heapAfter / 1e6).toFixed(0)} MB`);
await page.waitForTimeout(800);
const p1 = await townPos();
ok(Math.hypot(p1.x - 290.2, p1.z - 6.1) < 3 && p1.mode === 'walk', `坐公交落在主街的公交站棚前、走路（${p1.x}, ${p1.z} ${p1.mode}）`);
await shot('3-town-bus');
const s1 = await snap();
sameState(s0, s1, '到达 → 小镇（公交）');

// ── 2. 在镇里走一段（沿主街南边的人行道往西 15 米，路过站棚不会误上车） ──
const c0 = (await snap()).clock.town;
await townWalk(270, 6);
await page
  .waitForFunction(() => window.__game.town().walk.play.pathLeft() === 0, null, { timeout: 15000 })
  .catch(() => {});
const p2 = await townPos();
ok(p2.x < 274, `镇里走了一段（到 ${p2.x}, ${p2.z}）`);
const c1 = (await snap()).clock.town;
ok(c1 > c0, `小镇里时间照样走（${c0.toFixed(3)} → ${c1.toFixed(3)} 小时）`);
await shot('4-town-walk');

// ── 3. 走回大门：先传到大门外 12 米（主街到大门 220 米，走要一分多钟），再点大门走进去 ──
await page.evaluate(() => window.__game.town().walk.play.teleport(76, 0.8, -Math.PI / 2));
await page.waitForTimeout(600);
await shot('5-gate');
await townWalk(61.3, 0.5);
const tGate = await until('vista', 'arrive', 40000).catch(() => -1);
ok(tGate >= 0, `走进俱乐部大门 → 回到达（${tGate} ms）`);
await page.waitForTimeout(700);
await shot('6-back-arrive');
const s2 = await snap();
sameState(s1, s2, '小镇 → 到达（大门）');
const v2 = await page.evaluate(() => window.__vista.state());
console.log(`     回来站在到达 (${v2.lx.toFixed(1)}, ${v2.z.toFixed(1)})`);

// ── 4. 开车去：走到停车场的口 ──
await vistaWalk(car.at[0], car.at[1]);
const tCar = await until('town', null, 60000).catch(() => -1);
ok(tCar >= 0, `走到停车场的口 → 开车进小镇（${tCar} ms，第二次不用加载）`);
await page.waitForTimeout(800);
const p4 = await townPos();
ok(p4.mode === 'car' && p4.x > 64, `开车来：人在车里、停在大门外的车道上（${p4.x}, ${p4.z} ${p4.mode}）`);
await shot('7-town-car');
const s4 = await snap();
sameState(s2, s4, '到达 → 小镇（开车）');

// ── 5. 开到大门前回来（开车的手势不好模拟：把车挪到门前 6 米） ──
await page.evaluate(() => window.__game.town().walk.play.teleport(78, 0.6, -Math.PI / 2));
await page.waitForTimeout(400);
await page.evaluate(() => window.__game.town().walk.play.teleport(65.5, 0.6, -Math.PI / 2));
const tCar2 = await until('vista', 'arrive', 30000).catch(() => -1);
ok(tCar2 >= 0, `开车到大门前 → 回到达（${tCar2} ms）`);
await page.waitForTimeout(700);
const s5 = await snap();
sameState(s4, s5, '小镇 → 到达（开车）');
const v5 = await page.evaluate(() => window.__vista.state());
console.log(`     回来站在到达 (${v5.lx.toFixed(1)}, ${v5.z.toFixed(1)})`);
await shot('8-back-car');

// ── 6. 再坐一次公交去，从镇上的公交站棚坐回来 ──
await vistaWalk(bus.at[0] + 3, bus.at[1] - 3);
await page.waitForTimeout(2500);
await vistaWalk(bus.at[0], bus.at[1]);
const tBus2 = await until('town', null, 60000).catch(() => -1);
ok(tBus2 >= 0, `再坐公交去小镇（${tBus2} ms）`);
await page.waitForTimeout(600);
await townWalk(272, 6);
await page.waitForTimeout(5000);
const busAt = await page.evaluate(() => window.__game.town().exits().find((e) => e.how === 'bus'));
await townWalk(busAt.x, busAt.z);
const tBus3 = await until('vista', 'arrive', 30000).catch(() => -1);
ok(tBus3 >= 0, `走进镇上的公交站棚 → 坐公交回到达（${tBus3} ms）`);
await page.waitForTimeout(700);
const s6 = await snap();
sameState(s5, s6, '小镇 → 到达（公交）');
const v6 = await page.evaluate(() => window.__vista.state());
console.log(`     回来站在到达 (${v6.lx.toFixed(1)}, ${v6.z.toFixed(1)})`);
console.log(`     JS 堆：开局 ${(s0.heap / 1e6).toFixed(0)} MB，最后 ${(s6.heap / 1e6).toFixed(0)} MB`);
const ctx = await page.evaluate(() => document.querySelectorAll('canvas').length);
console.log(`     页面里的画布 ${ctx} 块`);

ok(errors.length === 0, `没有报错${errors.length ? `：${errors.slice(0, 5).join(' | ')}` : ''}`);
console.log(fails ? `\n${fails} 项没过` : '\n全过');
await browser.close();
process.exit(fails ? 1 : 0);
