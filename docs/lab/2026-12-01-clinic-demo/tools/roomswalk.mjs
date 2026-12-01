// rooms.ts 的验收（MAP 代理自用，不进仓库）：楼梯口封着走不上去 / 开了走得上去；建影像室以后三个锚点走得到；换回空屋；控制台 0 报错。
// node roomswalk.mjs <端口>
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = new URL('../../../../node_modules', import.meta.url).pathname;
const require = createRequire(`${root}/`);
const d = readdirSync(`${root}/.pnpm`).find((n) => n.startsWith('playwright-core@'));
const pw = require(`${root}/.pnpm/${d}/node_modules/playwright-core`);
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [port = '5471'] = process.argv.slice(2);
const browser = await pw.chromium.launch({
  executablePath: existsSync(exe) ? exe : undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let fails = 0;
const check = (name, ok, info) => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${info ?? ''}`);
};

async function fresh(map, at) {
  await page.goto(`http://localhost:${port}/clubvista.html?map=${map}&at=${at.join(',')}&clouds=0`);
  await page.waitForFunction(() => window.__vista?.play && window.__game?.vista, null, { timeout: 60000 });
  await page.waitForTimeout(500);
}
/** 走到 to（本图坐标）：返回 { best, map } */
async function walk(to, expect) {
  const r = await page.evaluate(async (to) => {
    const v = window.__vista;
    const b = v.built.find((m) => m.def.id === v.cur());
    v.play.tapWorld(to[0] + b.ox, to[1]);
    let best = Infinity;
    for (let t = 0; t < 60; t += 0.5) {
      v.step(0.5);
      const s = v.play.state();
      best = Math.min(best, Math.hypot(s.x - b.ox - to[0], s.z - to[1]));
      if (v.cur() !== b.def.id || best < 0.6) break;
    }
    return { best };
  }, to);
  if (expect) await page.waitForFunction((m) => window.__vista.cur() === m, expect, { timeout: 8000 }).catch(() => {});
  return { ...r, map: await page.evaluate(() => window.__vista.cur()) };
}
const rooms = (fn) =>
  page.evaluate(async (src) => {
    const R = await import('/src/clubvista/rooms.ts');
    R.attachRooms(window.__game.vista);
    // biome-ignore lint: 测试脚本
    new Function('R', src)(R);
    return R.roomState();
  }, fn);
const spot = (map, id) =>
  page.evaluate(
    ([map, id]) => window.__vista.built.find((b) => b.def.id === map).def.spots.find((s) => s.id === id).at,
    [map, id],
  );

// 1. 楼梯口封着：走不上去
await fresh('clinic', [19.6, 24.4]);
let r = await walk([28.8, 14.0]);
check('楼梯口封着：走不到平台', r.map === 'clinic' && r.best > 1.5, `离平台最近 ${r.best.toFixed(2)} 米`);
// 2. 开了：走得上去 → 2F
await rooms("R.setFloor2(true)");
r = await walk([28.8, 14.05], 'clinic2f');
check('楼梯口开了：上楼到 2F', r.map === 'clinic2f', `现在在 ${r.map}`);
// 3. 再关：路障回来
await fresh('clinic', [19.6, 24.4]);
await rooms('R.setFloor2(true); R.setFloor2(false)');
r = await walk([28.8, 14.0]);
check('再封上：又走不上去', r.map === 'clinic' && r.best > 1.5, `离平台最近 ${r.best.toFixed(2)} 米`);
// 4. 槽 a 建影像室：三个锚点挪过去、走得到
await fresh('clinic', [19.6, 24.4]);
const st = await rooms("R.setRoom('clinic','a','xray'); R.setRoom('clinic','b','building')");
check('roomState', st.rooms.a === 'xray' && st.rooms.b === 'building', JSON.stringify(st));
for (const id of ['xray-machine', 'xray-panel']) {
  const at = await spot('clinic', id);
  r = await walk(at);
  check(`影像室（槽 a）：走到 ${id}`, r.best < 1.0, `(${at.map((n) => n.toFixed(2))}) 最近 ${r.best.toFixed(2)} 米`);
}
// 5. 槽 b 建影像室：锚点跟着挪到 b
await fresh('clinic', [19.6, 24.4]);
await rooms("R.setRoom('clinic','b','xray')");
const atB = await spot('clinic', 'xray-panel');
check('建在槽 b：xray-panel 挪到 b', atB[0] > 23, `(${atB.map((n) => n.toFixed(2))})`);
r = await walk(atB);
check('影像室（槽 b）：走到 xray-panel', r.best < 1.0, `最近 ${r.best.toFixed(2)} 米`);
// 6. 换回空屋：待建牌前走得到；施工中待建牌没了
await rooms("R.setRoom('clinic','b','building'); R.setRoom('clinic','b','empty')");
const n = await page.evaluate(
  () =>
    window.__vista.built
      .find((b) => b.def.id === 'clinic')
      .placed.filter((p) => p.prop.a === 'clinic2-build-sign').length,
);
check('换回空屋：两块待建牌', n === 2, `${n} 块`);
r = await walk(await spot('clinic', 'slot-b-sign'));
check('空屋 b：走到待建牌前', r.best < 1.0, `最近 ${r.best.toFixed(2)} 米`);
// 7. 二楼槽 c 建手术室（不在台上的图），上去看
await fresh('clinic2f', [25.1, 11.75]);
await rooms("R.setRoom('clinic2f','c','surgery')");
const nc = await page.evaluate(
  () =>
    window.__vista.built
      .find((b) => b.def.id === 'clinic2f')
      .placed.filter((p) => p.prop.a === 'clinic2-surgery-table').length,
);
check('槽 c 建手术室：两张手术台（固定的 + 新的）', nc === 2, `${nc} 张`);
r = await walk([19.5, 7.0]);
check('槽 c 手术室：走到台子南边', r.best < 1.0, `最近 ${r.best.toFixed(2)} 米`);
// 8. 对不上的槽：警告、不动
const before = await rooms("R.setRoom('clinic','c','xray')");
check('槽和图对不上：不动', before.rooms.c === 'surgery', JSON.stringify(before.rooms));
// 9. 第 2 轮：小厨房（槽 a）、安静室（槽 b）—— slot-*-use 有了、走得到（离 1 米以内：座位在家具上）；换回空屋就没有
await fresh('clinic', [19.6, 24.4]);
await rooms("R.setRoom('clinic','a','kitchen'); R.setRoom('clinic','b','quiet')");
for (const id of ['slot-a-use', 'slot-b-use']) {
  const at = await spot('clinic', id);
  r = await walk(at);
  check(`${id} 走得到`, r.best < 1.0, `(${at.map((n) => n.toFixed(2))}) 最近 ${r.best.toFixed(2)} 米`);
}
const kinds = await page.evaluate(() => {
  const b = window.__vista.built.find((m) => m.def.id === 'clinic');
  return ['clinic2-kitchen', 'clinic2-fridge', 'clinic2-quiet', 'clinic2-beanbag', 'clinic2-dim-lamp'].map(
    (a) => b.placed.filter((p) => p.prop.a === a && p.kind === 'own').length,
  );
});
check('小厨房 / 安静室的资产都是画好的（不是白模）', kinds.every((n) => n > 0), JSON.stringify(kinds));
await rooms("R.setRoom('clinic','a','empty')");
const gone = await page.evaluate(() =>
  window.__vista.built.find((m) => m.def.id === 'clinic').def.spots.some((s) => s.id === 'slot-a-use'),
);
check('换回空屋：slot-a-use 拿掉', !gone);

console.log(errors.length ? `页面报错：\n${errors.join('\n')}` : '页面没有报错');
console.log(fails ? `${fails} 条没过` : '全部通过');
await browser.close();
