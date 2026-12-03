// 改动作那一幕（第 2 轮：关节点 36 px 的圈、标准动作的青色小人加粗、手歇在左下不压 ✓ ✕）的场景脚本（STAGES-2）：真触摸。
// 慢放一遍 → 停在击球 → 把腕那个点拖到青色小人的腕上（一下）→ 再慢放 → ✓（一下）。
// 跑：PORT=5437 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage2-lesson.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages2/lesson "http://localhost:5437/clubvista.html?gamereset=1&stagedemo=lesson&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { targets } from './_stage.mjs';
import { btnAt, dragLine, shotHand, small } from './_stage2.mjs';

export default async (api) => {
  const { page, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__lesson, null, { timeout: 60000 });
  await sleep(1500);
  await shotHand(api, 'slowmo');
  const L = (fn, a) => page.evaluate(([f, x]) => window.__lesson[f](x), [fn, a]);
  await page.waitForFunction(() => window.__lesson.phase() === 'pose', null, { timeout: 15000 });
  await sleep(300);
  await shotHand(api, 'paused-joints');
  const sizes = {};
  for (const j of ['shoulder', 'elbow', 'wrist', 'hip', 'knee']) sizes[j] = await L('dotPx', j);
  log('关节圈（CSS 像素）', sizes, '按区', await targets(page), '小于 44', await small(page));
  const ok = await btnAt(page, 'ok');
  const h = await page.evaluate(() => window.__hand());
  log('手离 ✓ 多远', Math.round(Math.hypot(h.x - ok.x, h.y - ok.y)));
  T.taps.begin('改一个关节');
  const from = await L('dot', 'wrist');
  const to = await L('textbook', 'wrist');
  await dragLine(T, sleep, from, to, 16, async (k) => {
    if (k === 12) {
      await sleep(120);
      await shotHand(api, 'dragging-joint');
    }
  });
  await sleep(1700);
  await shotHand(api, 'replay');
  await page.waitForFunction(() => window.__lesson.phase() === 'pose', null, { timeout: 15000 });
  await sleep(300);
  await shotHand(api, 'after-replay');
  log('结果（收之前）', await L('result'));
  const ok2 = await btnAt(page, 'ok');
  await T.tapAt(ok2.x, ok2.y, 'ok');
  const r = T.taps.end();
  await sleep(800);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('交回去的', demo?.last, '点了', r.taps + 1, '下（拖一下 + ✓）', '还开着', await api.game((G) => G.stage().open));
};
