// 手术小 demo 的场景脚本（STAGES）：竖屏 390×844 真触摸，卡着几样就来几回，每回一根手指按住不放做完：
//   镊子尖落到东西上（趁两下心跳之间）→ 夹住 → 往外拉（心跳那一下停住，两下之间拉一小段；头 5 厘米慢）→ 出了口子拖到弯盘上松手。
// 数"点了几下"：按下去到松手算一下（三样 = 3 下 ≤ 4）；记下用了几秒、心跳条剩多少、出血几次、滑掉几次。
// ROUGH=1：手生的打法（一口气往外拉、不看心跳）→ 看条怎么掉、东西怎么滑回去。
// 跑：PORT=5403 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/stage-surgery.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/stages/surgery "http://localhost:5403/clubvista.html?gamereset=1&stagedemo=surgery&again=0&hour=10.5"
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { stageHand, targets } from './_stage.mjs';

export default async (api) => {
  const { page, shot, sleep, log } = api;
  const T = touchKit(api);
  const rough = process.env.ROUGH === '1';
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__surgery, null, { timeout: 60000 });
  await sleep(1200);
  await shot('open');
  log('按区', await targets(page));
  const S = () =>
    page.evaluate(() => {
      const s = window.__surgery;
      if (!s) return { state: 'closed', left: 0, beat: { since: 0 } };
      return {
        state: s.state(),
        left: s.left(),
        hp: s.hp(),
        bpm: s.bpm(),
        thing: s.thing(),
        dish: s.dish(),
        exit: s.exit(),
        up: s.tipUp,
        beat: s.beat(),
        bleeds: s.bleeds(),
        slips: s.slips(),
        why: s.why(),
      };
    });
  let f = { x: 0, y: 0 };
  const move = async (x, y) => {
    f = { x, y };
    await T.send('touchMove', [{ x, y, id: 1 }]);
  };
  const t0 = Date.now();
  let presses = 0;
  let st = await S();
  for (let round = 0; round < 8 && st.left > 0 && st.state !== 'dead' && st.state !== 'done'; round++) {
    // 等心跳刚过去再按下去
    while (st.beat.since > 0.12) {
      await sleep(25);
      st = await S();
    }
    f = { x: st.thing.x, y: st.thing.y + st.up };
    await T.send('touchStart', [{ ...f, id: 1 }]);
    presses++;
    // 1. 夹住：尖一直跟着东西（它每跳一下挪一点）
    for (let i = 0; i < 200 && st.state === 'free'; i++) {
      st = await S();
      if (!st.thing) break;
      await move(st.thing.x, st.thing.y + st.up);
      if (round === 0 && i === 3) {
        await shot('tip-on-thing');
        log('手', await stageHand(page));
      }
      await sleep(40);
    }
    log(`第 ${round + 1} 回夹住`, { sec: (Date.now() - t0) / 1000, state: st.state, hp: st.hp });
    // 2. 往外拉：两下心跳之间拉一小段，心跳那一下停住
    const exit = st.exit;
    for (let i = 0; i < 400; i++) {
      st = await S();
      if (st.state !== 'held') break;
      if (rough) {
        const dx = exit.x - f.x;
        const dy = exit.y + st.up - f.y;
        const L = Math.hypot(dx, dy) || 1;
        await move(f.x + (dx / L) * Math.min(L, 9), f.y + (dy / L) * Math.min(L, 9));
        await sleep(20);
      } else if (st.beat.since < 0.08) {
        // 刚跳过：拉到这一拍的一半就停（按真实时间算，挪一下要多久不一定）
        const until = Date.now() + st.beat.period * 0.5 * 1000;
        while (Date.now() < until) {
          const dx = exit.x - f.x;
          const dy = exit.y + st.up - f.y;
          const L = Math.hypot(dx, dy);
          if (L < 2) break;
          await move(f.x + (dx / L) * 1.1, f.y + (dy / L) * 1.1);
          await sleep(24);
        }
        if (round === 0 && i < 3) await shot('pulling');
      } else {
        await move(f.x, f.y);
        await sleep(30);
      }
    }
    st = await S();
    if (st.state === 'out') {
      if (round === 0) await shot('out');
      // 3. 拖到弯盘上（口子外面不怕快）
      const d = st.dish;
      for (let k = 1; k <= 12; k++) {
        await move(f.x + (d.x - f.x) * 0.25, f.y + (d.y + st.up - f.y) * 0.25);
        await sleep(25);
      }
      await move(d.x, d.y + st.up);
      await sleep(120);
      if (round === 0) await shot('over-dish');
    }
    await T.send('touchEnd', []);
    await sleep(250);
    st = await S();
    log(`第 ${round + 1} 回松手`, { sec: (Date.now() - t0) / 1000, ...st });
  }
  await shot(st.state === 'done' ? 'done' : `end-${st.state}`);
  await sleep(2000);
  const demo = await page.evaluate(() => window.__stagedemo);
  log('结果', demo?.last, '按了', presses, '下');
};
