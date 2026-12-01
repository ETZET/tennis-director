// 改技术动作那一幕的场景脚本（STAGES）：竖屏 390×844 真触摸。看他慢放挥一拍 → 停在击球那一下、关节点亮出来 →
// 手捏住腕那个点拖到虚线小人的腕上 → 他再慢放一遍（新旧两串拍头的点并排）→ ✓ 收。数"点了几下"：≤ 4（拖一下 + ✓ 一下）。
// 再跑一遍拖错的（ONLY=wrong：拖肘，不碰腕）看结果怎么报。
// 跑：PORT=5403 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage-lesson.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages/lesson "http://localhost:5403/clubvista.html?gamereset=1&stagedemo=lesson&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { stageHand, targets, zoneAt } from './_stage.mjs';

export default async (api) => {
  const { page, shot, sleep, log } = api;
  const T = touchKit(api);
  const wrong = process.env.ONLY === 'wrong';
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__lesson, null, { timeout: 60000 });
  await sleep(1600);
  await shot('slowmo');
  const L = (fn, a) => page.evaluate(([f, x]) => window.__lesson[f](x), [fn, a]);
  await page.waitForFunction(() => window.__lesson.phase() === 'pose', null, { timeout: 15000 });
  await sleep(300);
  await shot('paused-joints');
  log('按区', await targets(page));
  T.taps.begin('改一个关节');
  const j = wrong ? 'elbow' : 'wrist';
  const from = await L('dot', j);
  const to = wrong ? { x: from.x - 30, y: from.y + 40 } : await L('textbook', 'wrist');
  log('拖', j, from, '→', to);
  await T.send('touchStart', [{ x: from.x, y: from.y, id: 1 }]);
  for (let k = 1; k <= 16; k++) {
    await T.send('touchMove', [{ x: from.x + ((to.x - from.x) * k) / 16, y: from.y + ((to.y - from.y) * k) / 16, id: 1 }]);
    await sleep(20);
    if (k === 12) {
      await sleep(120);
      await shot('dragging-joint');
      log('手', await stageHand(page));
    }
  }
  await T.send('touchEnd', []);
  await sleep(1700);
  await shot('replay');
  await page.waitForFunction(() => window.__lesson.phase() === 'pose', null, { timeout: 15000 });
  await sleep(300);
  await shot('after-replay');
  log('结果（收之前）', await L('result'));
  const ok = await page.evaluate(() => {
    const b = document.querySelector('.stg .k2c-ok');
    const r = b?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  await T.tapAt(ok.x, ok.y, 'ok');
  const r = T.taps.end();
  await sleep(800);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('交回去的', demo?.last, '点了', r.taps + 1, '（拖一下 + ✓ 一下）', await api.game((G) => G.stage()));
};
