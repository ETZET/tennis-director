// 平板那一幕的场景脚本（STAGES）：竖屏 390×844 真触摸。手捏住那一叠卡拖到屏上 → 一张张滑进去 → 头像说下一步 → ✕ 收。
// 数"点了几下"：≤ 4（拖一下 + ✕ 一下）。
// 跑：PORT=5403 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage-tablet.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages/tablet "http://localhost:5403/clubvista.html?gamereset=1&stagedemo=tablet&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { stageHand, targets, zoneAt } from './_stage.mjs';

export default async (api) => {
  const { page, shot, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__tablet, null, { timeout: 60000 });
  await sleep(1500);
  await shot('open');
  log('按区', await targets(page));
  const TB = (fn) => page.evaluate((f) => window.__tablet[f](), fn);
  T.taps.begin('输进平板');
  const p = await zoneAt(page, 'pile');
  const R = await TB('screen');
  const tx = (R.x0 + R.x1) / 2;
  const ty = R.y0 + (R.y1 - R.y0) * 0.6;
  await T.send('touchStart', [{ x: p.x, y: p.y, id: 1 }]);
  for (let k = 1; k <= 20; k++) {
    await T.send('touchMove', [{ x: p.x + ((tx - p.x) * k) / 20, y: p.y + ((ty - p.y) * k) / 20, id: 1 }]);
    await sleep(18);
    if (k === 12) {
      await sleep(150);
      await shot('dragging-pile');
      log('手', await stageHand(page));
    }
  }
  await T.send('touchEnd', []);
  await sleep(450);
  await shot('cards-sliding-in');
  await sleep(1600);
  await shot('coach-says');
  log('屏上', { rows: await TB('rows'), said: await TB('said'), added: await TB('added') });
  const x = await page.evaluate(() => {
    const b = document.querySelector('.stg .k2c-x');
    const r = b?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  await T.tapAt(x.x, x.y, 'close');
  const r = T.taps.end();
  await sleep(800);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.log, '点了', r.taps + 1, '（拖那一叠一下 + ✕ 一下）', await api.game((G) => G.stage()));
};
