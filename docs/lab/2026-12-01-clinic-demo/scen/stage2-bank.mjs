// 存支票那一幕的场景脚本（STAGES-2）：真触摸。一叠支票拖进存款槽（一下）→ 余额一格格跳到新数、回单吐出来 → 点日期章盖"已存"（一下）→ 收。
// 跑：PORT=5437 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage2-bank.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages2/bank "http://localhost:5437/clubvista.html?gamereset=1&stagedemo=bank&again=0&hour=10.5"
// 横屏：前面加 W=844 H=390
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { targets, zoneAt } from './_stage.mjs';
import { dragLine, shotHand, small } from './_stage2.mjs';

export default async (api) => {
  const { page, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__bank, null, { timeout: 60000 });
  await sleep(1200);
  await shotHand(api, 'open');
  log('按区', await targets(page), '小于 44', await small(page));
  const B = (f) => page.evaluate((x) => window.__bank[x](), f);
  log('余额（前）', await B('shown'));
  T.taps.begin('存支票');
  let drags = 0;
  const st = await zoneAt(page, 'stack');
  const sl = await B('slot');
  const to = { x: (sl.x0 + sl.x1) / 2, y: (sl.y0 + sl.y1) / 2 };
  drags++;
  await dragLine(T, sleep, st, to, 18, async (k) => {
    if (k === 12) {
      await sleep(150);
      await shotHand(api, 'dragging-stack');
    }
  });
  await sleep(450);
  await shotHand(api, 'feeding');
  log('吞进去', await B('fed'), '余额', await B('shown'));
  await page.waitForFunction(() => window.__bank.phase() === 'slip', null, { timeout: 8000 });
  await sleep(500);
  await shotHand(api, 'balance-new');
  log('余额（后）', await B('shown'));
  const sp = await zoneAt(page, 'stamp');
  await T.tapAt(sp.x, sp.y, 'stamp');
  await sleep(470);
  await shotHand(api, 'stamp-down');
  await sleep(500);
  await shotHand(api, 'stamped');
  const r = T.taps.end();
  await sleep(1400);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.last, demo?.log, '点了', r.taps + drags, '下（拖一下 + 章一下）', '还开着', await api.game((G) => G.stage().open));
};
