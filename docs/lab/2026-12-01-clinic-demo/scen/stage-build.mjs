// 扩建图纸那一幕的场景脚本（STAGES）：竖屏 390×844 真触摸。先按一下灰的卡（钱不够，抖一下、拖不动），
// 再把"影像室"拖到亮着的空房间上 → 点印章盖下去。数"点了几下"（灰卡那一下不算在完成里）：完成 ≤ 4。
// 跑：PORT=5403 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage-build.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages/build "http://localhost:5403/clubvista.html?gamereset=1&stagedemo=build&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { stageHand, targets, zoneAt } from './_stage.mjs';

export default async (api) => {
  const { page, shot, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__build, null, { timeout: 60000 });
  await sleep(1200);
  await shot('open');
  log('按区', await targets(page));
  const B = (fn, a) => page.evaluate(([f, x]) => window.__build[f](x), [fn, a]);

  // 灰的卡：按住拖一下，拖不动
  const grey = await zoneAt(page, 'card-surgery');
  await T.drag([[grey.x, grey.y], [grey.x, grey.y - 160]], 10, 'grey');
  await sleep(150);
  await shot('grey-card-shakes');
  log('灰卡拖了以后', await B('filled'));

  T.taps.begin('盖章付钱');
  const c = await zoneAt(page, 'card-xray');
  const lit = await B('lit');
  const tx = (lit.x0 + lit.x1) / 2;
  const ty = (lit.y0 + lit.y1) / 2;
  // 拖到一半截一张（手捏着卡）
  await T.send('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  for (let k = 1; k <= 12; k++) {
    await T.send('touchMove', [{ x: c.x + ((tx - c.x) * k) / 20, y: c.y + ((ty - c.y) * k) / 20, id: 1 }]);
    await sleep(16);
  }
  await sleep(200);
  await shot('dragging-card');
  log('手', await stageHand(page));
  for (let k = 13; k <= 20; k++) {
    await T.send('touchMove', [{ x: c.x + ((tx - c.x) * k) / 20, y: c.y + ((ty - c.y) * k) / 20, id: 1 }]);
    await sleep(16);
  }
  await T.send('touchEnd', []);
  await sleep(500);
  await shot('card-on-slot');
  log('放上了', await B('filled'));
  const st = await zoneAt(page, 'stamp');
  await T.tapAt(st.x, st.y, 'stamp');
  await sleep(480);
  await shot('stamp-down');
  await sleep(600);
  await shot('paid');
  log('盖了', await B('filled'));
  const r = T.taps.end();
  await sleep(1500);
  const last = await page.evaluate(() => window.__stagedemo);
  log('结果', last?.last, last?.log, '点了', r.taps + 1, '（拖卡一下 + 印章一下）');
};
