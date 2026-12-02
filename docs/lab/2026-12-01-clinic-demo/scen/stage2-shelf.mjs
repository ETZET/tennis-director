// A 架那一幕（换货 + 手歇在左下）的场景脚本（STAGES-2）：真触摸。打开（手在左下、架上只有新的三样）→ 点第 3 层（一下）拿陀螺。
// 跑：PORT=5437 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage2-shelf.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages2/shelf "http://localhost:5437/clubvista.html?gamereset=1&stagedemo=shelf&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { targets, zoneAt } from './_stage.mjs';
import { shotHand, small } from './_stage2.mjs';

export default async (api) => {
  const { page, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(
    () => window.__game?.stage?.().open && document.querySelector('[data-zone="level-3"]'),
    null,
    { timeout: 60000 },
  );
  await sleep(1300);
  await shotHand(api, 'open');
  log('按区', await targets(page), '小于 44', await small(page));
  T.taps.begin('拿一样');
  const z = await zoneAt(page, 'level-3');
  await T.tapAt(z.x, z.y, 'level-3');
  await sleep(250);
  await shotHand(api, 'taking');
  const r = T.taps.end();
  await sleep(900);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.last, demo?.log, '点了', r.taps, '下', '还开着', await api.game((G) => G.stage().open));
};
