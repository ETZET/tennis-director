// 递东西的托盘（hands.ts 的 mountTray，stage-demo 里的样板）：真触摸。
// 先放空一次（拖到右上角：东西回托盘、人不转），再把手胶拖到他腿边（不在网格上、但在身体框里）= 给。
// 跑：PORT=5437 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage2-tray.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages2/tray "http://localhost:5437/clubvista.html?gamereset=1&stagedemo=tray&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { targets } from './_stage.mjs';
import { dragLine, shotHand, small } from './_stage2.mjs';

export default async (api) => {
  const { page, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__tray, null, { timeout: 60000 });
  await sleep(1200);
  await shotHand(api, 'open');
  log('按区', await targets(page), '小于 44', await small(page));
  const R = (f, a) => page.evaluate(([x, y]) => window.__tray[x](y), [f, a]);
  const tgt = await R('target');
  log('落点框', tgt);
  const spin = async () => (await api.game((G) => G.stage())).spin;
  const spin0 = await spin();
  // 放空：拖到右上角（落点框外）
  const a = await R('slot', 'top');
  await dragLine(T, sleep, a, { x: Math.min(tgt.x1 + 10, 370), y: 110 }, 12);
  await sleep(500);
  log('放空以后托盘里', await R('ids'), '人转了没', spin0, '→', await spin());
  // 给：拖到他腿边（身体框下半截、偏右，不一定点得中网格）
  const g = await R('slot', 'grip');
  const to = { x: (tgt.x0 + tgt.x1) / 2 + 40, y: tgt.y0 + (tgt.y1 - tgt.y0) * 0.72 };
  await dragLine(T, sleep, g, to, 16, async (k) => {
    if (k === 10) {
      await sleep(120);
      await shotHand(api, 'dragging');
    }
  });
  await sleep(250);
  await shotHand(api, 'given');
  log('给了以后托盘里', await R('ids'));
  await sleep(1600);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.last, demo?.log, '给一样 = 拖 1 下', '还开着', await api.game((G) => G.stage().open));
};
