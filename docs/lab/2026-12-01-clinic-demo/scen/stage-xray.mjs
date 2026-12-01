// X 光那一幕的场景脚本（STAGES）：竖屏 390×844 真触摸（CDP），像手指一样拧旋钮、推摇杆、按红钮。
// 跑：PORT=5403 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage-xray.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages/xray "http://localhost:5403/clubvista.html?gamereset=1&stagedemo=xray&again=0&hour=10.5"
// 一遍走两次：先照过头（DANGER、他喊疼、废片）→ 调回来重拍一张能用的。数"点了几下"：照对的那一遍 ≤ 4。
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { zoneAt, stageHand } from './_stage.mjs';

export default async (api) => {
  const { page, shot, sleep, log } = api;
  const T = touchKit(api);
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__xray, null, { timeout: 60000 });
  await sleep(1200);
  await shot('open');
  const X = () => page.evaluate(() => ({ kv: window.__xray.kv(), aim: window.__xray.aim(), region: window.__xray.region(), shot: window.__xray.shot() }));
  // 旋钮：往上拖 = 加电压（拖一下）
  const knobTo = async (kv) => {
    const z = await zoneAt(page, 'knob');
    const now = (await X()).kv;
    const px = (kv - now) / 0.45;
    await T.drag([[z.x, z.y], [z.x + px * 0.5, z.y - px * 0.5]], 14, 'knob');
    await sleep(300);
  };
  // 摇杆：推住一会儿，松手（离某处很近机器自己对正）
  const stickTo = async (tx, ty) => {
    for (let i = 0; i < 4; i++) {
      const a = (await X()).aim;
      const dx = tx - a.x;
      const dy = ty - a.y;
      if (Math.hypot(dx, dy) < 8) return;
      const L = Math.max(Math.abs(dx), Math.abs(dy));
      const sec = L / 120;
      const z = await zoneAt(page, 'stick');
      const ex = z.x + (dx / L) * 50;
      const ey = z.y + (dy / L) * 50;
      await T.send('touchStart', [{ x: z.x, y: z.y, id: 1 }]);
      for (let k = 1; k <= 6; k++) {
        await T.send('touchMove', [{ x: z.x + ((ex - z.x) * k) / 6, y: z.y + ((ey - z.y) * k) / 6, id: 1 }]);
        await sleep(16);
      }
      const t0 = Date.now();
      while (Date.now() - t0 < sec * 1000 - 100) {
        await T.send('touchMove', [{ x: ex, y: ey, id: 1 }]);
        await sleep(40);
      }
      await T.send('touchEnd', []);
      await sleep(500);
    }
  };
  const fire = async () => {
    const z = await zoneAt(page, 'fire');
    await T.tapAt(z.x, z.y, 'fire');
  };

  // ── 第一遍：电压拧过头 ──
  // 摇杆是按住推（CDP 的 touchStart … touchEnd），不经过 T.tapAt / T.drag，这里自己记一下
  let stickPushes = 0;
  T.taps.begin('照过头');
  await knobTo(135);
  await shot('kv-high');
  const before = (await X()).aim;
  await stickTo(50, 170);
  const after = (await X()).aim;
  if (before.x !== after.x || before.y !== after.y) stickPushes++;
  log('aim', await X());
  await shot('aimed-elbow-high');
  await fire();
  await sleep(450);
  await shot('danger');
  log('hand', await stageHand(page));
  await sleep(900);
  await shot('danger-film');
  log('第一遍', await X(), await api.game((G) => G.stage()));
  const r1 = T.taps.end();
  log('第一遍点了', r1.taps + stickPushes, '（旋钮、摇杆、红钮）');
  await sleep(2600);

  // ── 第二遍：调回来重拍 ──
  T.taps.begin('重拍一张能用的');
  await knobTo(86);
  await shot('kv-ok');
  await fire();
  await sleep(300);
  await shot('fire-press');
  await sleep(1100);
  await shot('film-up');
  log('第二遍', await X());
  const r = T.taps.end();
  await sleep(3000);
  const last = await page.evaluate(() => window.__stagedemo?.last);
  log('结果', last && { ok: last.ok, why: last.why, region: last.region, kv: last.kv }, '点了', r.taps);
  log('收了', await api.game((G) => G.stage()));
};
