// 小黑板那一幕的场景脚本（STAGES-2）：真触摸。打开 → 手捏着粉笔把新的那条一笔笔写出来 → 黄图钉按上去 → 点 ✕ 收（一下）。
// 跑：PORT=5437 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage2-board.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages2/board "http://localhost:5437/clubvista.html?gamereset=1&stagedemo=board&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { targets } from './_stage.mjs';
import { btnAt, shotHand, small } from './_stage2.mjs';

export default async (api) => {
  const { page, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__board, null, { timeout: 60000 });
  const B = (f) => page.evaluate((x) => window.__board[x](), f);
  // 调试入口开这一幕的时候脚本可能还没开始看（字早写完了）：重开一次，从手伸过来开始截
  await page.evaluate(() => {
    window.__board = null;
    window.__stagedemo.open();
  });
  await page.waitForFunction(() => window.__board?.writing(), null, { timeout: 10000 });
  await sleep(250);
  await shotHand(api, 'reach');
  await page.waitForFunction(() => window.__board.progress() > 0.3, null, { timeout: 6000 });
  await shotHand(api, 'writing');
  await page.waitForFunction(() => window.__board.progress() > 0.75, null, { timeout: 6000 });
  await shotHand(api, 'writing-2');
  await page.waitForFunction(() => !window.__board.writing(), null, { timeout: 8000 });
  await sleep(600);
  await shotHand(api, 'pinned');
  log('图钉', await B('pin'), '按区', await targets(page), '小于 44', await small(page));
  T.taps.begin('看小黑板');
  const x = await btnAt(page, 'x');
  await T.tapAt(x.x, x.y, 'x');
  const r = T.taps.end();
  await sleep(700);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.last, demo?.log, '点了', r.taps, '下（✕）', '还开着', await api.game((G) => G.stage().open));
};
