// 复诊纸那一幕的场景脚本（STAGES-2）：真触摸。点封皮（一下）→ 手翻开、红笔划掉上回给的、支票撕成两半 → 把夹板往下拖开（一下）= 收。
// 跑：PORT=5437 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage2-paper.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages2/paper "http://localhost:5437/clubvista.html?gamereset=1&stagedemo=paper&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { targets, zoneAt } from './_stage.mjs';
import { dragLine, shotHand, small } from './_stage2.mjs';

export default async (api) => {
  const { page, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__paper, null, { timeout: 60000 });
  await sleep(1200);
  await shotHand(api, 'closed');
  log('按区', await targets(page), '小于 44', await small(page));
  const P = (f) => page.evaluate((x) => window.__paper[x](), f);
  T.taps.begin('读复诊纸');
  const c = await zoneAt(page, 'cover');
  await T.tapAt(c.x, c.y, 'cover');
  await sleep(280);
  await shotHand(api, 'flipping');
  await page.waitForFunction(() => window.__paper.phase() === 'strike', null, { timeout: 4000 });
  await sleep(250);
  await shotHand(api, 'red-pen');
  await page.waitForFunction(() => window.__paper.phase() === 'tear', null, { timeout: 4000 });
  await sleep(550);
  await shotHand(api, 'tearing');
  await page.waitForFunction(() => window.__paper.phase() === 'read', null, { timeout: 4000 });
  await sleep(300);
  await shotHand(api, 'read');
  log('划掉', await P('struck'), '撕开', await P('torn'));
  const b = await zoneAt(page, 'paper');
  await dragLine(T, sleep, b, { x: b.x + 20, y: b.y + 180 }, 12);
  await sleep(250);
  await shotHand(api, 'away');
  const r = T.taps.end();
  await sleep(900);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.last, demo?.log, '点了', r.taps + 1, '下（封皮一下 + 拖开一下）', '还开着', await api.game((G) => G.stage().open));
};
