// 扩建图纸那一幕（第 2 轮：卡上的小图、横屏布局、手歇在左下）的场景脚本（STAGES-2）：真触摸，竖屏横屏都能跑。
// 先按一下灰的影像室（钱不够，抖一下）→ 把"小厨房"拖到亮着的空房间上（一下）→ 点印章（一下）。
// 跑：PORT=5437 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage2-build.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages2/build "http://localhost:5437/clubvista.html?gamereset=1&stagedemo=build&again=0&hour=10.5"
// 横屏：前面加 W=844 H=390
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { targets, zoneAt } from './_stage.mjs';
import { dragLine, shotHand, small } from './_stage2.mjs';

export default async (api) => {
  const { page, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__build, null, { timeout: 60000 });
  await sleep(1200);
  await shotHand(api, 'open');
  log('按区', await targets(page), '小于 44', await small(page));
  const B = (fn, a) => page.evaluate(([f, x]) => window.__build[f](x), [fn, a]);
  // 图纸整张在画面里（横屏顶部不切）
  const lit = await B('lit');
  const [W, H] = await page.evaluate(() => [innerWidth, innerHeight]);
  log('亮着的房间在画面里', lit, lit.y0 >= 0 && lit.y1 <= H && lit.x0 >= 0 && lit.x1 <= W);
  const grey = await zoneAt(page, 'card-xray');
  await dragLine(T, sleep, grey, { x: grey.x, y: grey.y - 100 }, 8);
  await sleep(200);
  log('灰卡拖了以后', await B('filled'));
  T.taps.begin('盖章付钱');
  const c = await zoneAt(page, 'card-kitchen');
  const tx = (lit.x0 + lit.x1) / 2;
  const ty = (lit.y0 + lit.y1) / 2;
  await dragLine(T, sleep, c, { x: tx, y: ty }, 20, async (k) => {
    if (k === 12) {
      await sleep(150);
      await shotHand(api, 'dragging-card');
    }
  });
  await sleep(500);
  await shotHand(api, 'card-on-slot');
  log('放上了', await B('filled'));
  const st = await zoneAt(page, 'stamp');
  await T.tapAt(st.x, st.y, 'stamp');
  await sleep(480);
  await shotHand(api, 'stamp-down');
  await sleep(600);
  await shotHand(api, 'paid');
  const r = T.taps.end();
  await sleep(1500);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.last, demo?.log, '点了', r.taps + 1, '下（拖卡一下 + 印章一下）', '还开着', await api.game((G) => G.stage().open));
};
