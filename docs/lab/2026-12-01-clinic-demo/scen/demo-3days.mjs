// 球员门诊 · 游戏流程 demo 第 1–3 天（INTEG，docs/lab/2026-12-01-clinic-demo/integ.md）：clubvista.html?gamereset=1，竖屏 390×844 真触摸。
//   第 1 天：叫号 → 两位简单的（一位给对：冰柜里的冰镇拍套；一位给错：理疗床拍背）→ 急的纸片人（打气筒 + 理疗床）→ 待建牌建影像室 → 前台存支票 → 正门回家
//   第 2 天：影像室开张；给错的那位拿复诊纸回来（给对：A 架的陀螺）→ 一位复杂的（肘里的球）：推近手肘、拍一张 X 光、保守治（理疗床拍背）→ 楼梯口加盖二楼 → 存支票 → 回家
//   第 3 天：二楼开放，上楼建手术室（调试：马上开张）；保守治的那位又来了 → 手术（先"片子呢？"→ 去拍片 → 再上楼开刀）→ 恢复床；
//            一位上课的：后院（镜头拉远）改动作 → 存支票 → 回家 → 第 4 天早上出院
// 点按 / 拖都是手指；走路按住地面走；跳时刻、挑病例、"约好的人提前到明天"、"手术室马上开张"、给钱用调试钩子（window.__clinic，integ.md 写了）。
// 跑：PORT=5407 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/demo-3days.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/integ/demo "http://localhost:5407/clubvista.html?gamereset=1"
// STOP=1 / 2 跑到第几天为止（调脚本用）。
import { clinicKit } from './_clinic.mjs';
import { days23 } from './_days23.mjs';

export default async (api) => {
  const { page, shot, game, log, sleep } = api;
  const K = clinicKit(api);
  const { C, check, until, tapName, ring, task, tap, drag, zone, T } = K;
  const STOP = Number(process.env.STOP ?? 9);
  await page.waitForFunction(() => !!window.__clinic, null, { timeout: 60000 });
  await sleep(1500);
  // 场景脚本：只来挑好的病人（新人不自己来、急的不自己来；约好回来的照来）
  const calm = () => C((c) => c.calm());
  // 调试：钟走慢一点（1 现实秒 = 1/3 游戏分钟；脚本的手指比人慢，候诊椅上的人、急的条按游戏分钟算）。跳时刻照样用 hour()
  await game((G) => {
    G.host.day.speed = 20;
  });
  await calm();
  const named = await C((c) => c.pool().filter((id) => !id.includes(':')));
  const [pA, pB, pC, pD] = [named[0], named[3], named[6], named[9]];
  log('病人', { pA, pB, pC, pD });
  check((await K.where()) === 'clinic', '开局在门诊楼 1F', await K.where());
  const start = await game((G) => [G.host.director.position.x, G.host.director.position.z]);
  log('开局站的地方', start, await K.clock());
  await shot('d1-start');

  const visitWho = () => C((c) => c.s().visit?.who ?? null);
  const waitVisitAt = async () => {
    // 他走进诊室、站上体重秤（不在走）
    return until(async () => {
      const w = await C((c) => c.where('visit'));
      return !!w && !w.walking;
    }, 30000, 300);
  };
  const say = () => page.evaluate(() => window.__game.host.kit2.talking()?.text ?? null);
  const cheer = () => page.evaluate(() => document.querySelector('.k2-cheer')?.innerText ?? null);
  /** 一位进门、走进诊室 */
  const arrive = async (who, cs) => {
    await C((c, a) => c.spawn(a[0], a[1]), [who, cs]);
    await sleep(400);
    check((await visitWho()) === who, `${who} 进门（${cs}）`);
    await waitVisitAt();
  };
  /** 点他 → 对话 */
  /** 看：全身像，点一处推近（probe zoom），拉回，关 */
  const look = async (spotId, name) => {
    await tapName('visit', '点他');
    await ring('clinic:look', '看');
    await K.waitStage();
    await sleep(1200);
    await shot(`${name}-look`);
    if (spotId) {
      const sp = await page.evaluate(() => window.__portrait.spots());
      const s = sp.find((q) => q.id === spotId);
      if (s) await tap(s.x, s.y, `推近${spotId}`);
      await sleep(900);
      await shot(`${name}-zoom-${spotId}`);
    }
    await K.closeStage();
    await sleep(500);
  };
  /** 平板：一叠拖到屏上 */
  const tablet = async (name) => {
    await tapName('clinic:tablet', '平板');
    await K.waitStage();
    await sleep(1400);
    const p = await zone('pile');
    if (p) {
      const R = await page.evaluate(() => window.__tablet.screen());
      await drag(p, { x: (R.x0 + R.x1) / 2, y: R.y0 + (R.y1 - R.y0) * 0.6 }, '拖进平板');
      await sleep(2200);
    }
    await shot(`${name}-tablet`);
    log('平板说', await page.evaluate(() => window.__tablet?.said?.()));
    await K.closeStage();
    await sleep(400);
  };
  /** 递东西那一幕：手里那样拖到他身上 */
  const giveHeld = async (name) => {
    await tapName('visit', '点他');
    await ring('clinic:give', '给');
    await K.waitStage();
    await sleep(1200);
    const it = await game((G) => G.stageWhere('stage-item'));
    const fig = await game((G) => G.stageWhere('stage-person'));
    if (it && fig) await drag(it, { x: fig.x, y: fig.y }, '拖到他身上', async () => shot(`${name}-give-drag`));
    await until(async () => !!(await cheer()), 6000, 100);
    await sleep(300);
    await shot(`${name}-cheer`);
    log('完成那一下', await cheer());
    check(((await cheer()) ?? '').includes('看完了'), '完成那一下标题是"看完了"');
    await until(async () => !(await K.stageOpen()), 5000);
  };
  const cheerAfter = async (name) => {
    await until(async () => !!(await cheer()), 6000, 100);
    await sleep(250);
    await shot(`${name}-cheer`);
    const t = await cheer();
    log('完成那一下', t);
    check((t ?? '').includes('看完了'), '完成那一下标题是"看完了"');
  };

  // ════════ 第 1 天 ════════
  await K.hour(9.0);
  await sleep(800);
  // ── 第一位（简单）：发球过热 → 冰柜的冰镇拍套（对的保守）──
  await arrive(pA, 'overheat');
  await shot('d1-a-arrive');
  task.begin('对话');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  task.end();
  await sleep(1000);
  await shot('d1-a-talk');
  log('他说', await say());
  task.begin('看 + 推近一处');
  await look('hand', 'd1-a');
  task.end();
  task.begin('平板');
  await tablet('d1-a');
  task.end();
  task.begin('冰柜拿冰镇拍套');
  await tapName('clinic:fridge', '冰柜');
  await until(async () => !!(await C((c) => c.held())), 15000);
  task.end();
  check(!!(await C((c) => c.held())), '手里拿着冰镇拍套', await C((c) => c.held()));
  task.begin('递给他（看完了 + 支票）');
  await giveHeld('d1-a');
  task.end();
  log('支票', await C((c) => c.s().cheques));

  // ── 第二位（简单）：上旋过量 → 给错（理疗床拍背）──
  await sleep(1500);
  await arrive(pB, 'topspin');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  await sleep(900);
  await shot('d1-b-talk');
  task.begin('理疗床（拍背）');
  await tapName('visit', '点他');
  await ring('clinic:give', '给');
  await ring('clinic:g-bed', '理疗床');
  await ring('clinic:b-pat', '拍背');
  task.end();
  await cheerAfter('d1-b');
  await sleep(2500);
  await shot('d1-b-bed');

  // ── 急的：纸片人（打气筒 → 理疗床拍平）──
  await C((c, w) => c.urgent(w), named[12]);
  await sleep(1200);
  await shot('d1-urgent');
  task.begin('急的：拿打气筒');
  await tapName('clinic:pump', '打气筒');
  await until(async () => (await C((c) => c.held()))?.item === 'pump', 15000);
  task.end();
  task.begin('急的：打气');
  await tapName('urgent', '点他');
  await ring('clinic:u-give', '给');
  await K.waitStage();
  await sleep(1200);
  await shot('d1-urgent-flat');
  {
    const it = await game((G) => G.stageWhere('stage-item'));
    const fig = await game((G) => G.stageWhere('stage-person'));
    if (it && fig) await drag(it, { x: fig.x, y: fig.y }, '拖打气筒');
  }
  await until(async () => !(await K.stageOpen()), 6000);
  task.end();
  task.begin('急的：理疗床拍平');
  await tapName('urgent', '点他');
  await ring('clinic:u-bed', '理疗床');
  task.end();
  await cheerAfter('d1-urgent');
  log('急的', await C((c) => c.s().urgent));

  // ── 扩建：空房间 a 的待建牌 → 图纸 → 影像室 ──
  task.begin('建影像室');
  await tapName('clinic:sign-a', '待建牌');
  await K.waitStage();
  await sleep(1400);
  await shot('d1-build-open');
  {
    const c = await zone('card-xray');
    const lit = await page.evaluate(() => window.__build.lit());
    if (c && lit) await drag(c, { x: (lit.x0 + lit.x1) / 2, y: (lit.y0 + lit.y1) / 2 }, '拖影像室的卡');
    await sleep(600);
    const st = await zone('stamp');
    if (st) await tap(st.x, st.y, '印章');
    await sleep(700);
    await shot('d1-build-paid');
  }
  await until(async () => !(await K.stageOpen()), 5000);
  task.end();
  await sleep(600);
  await shot('d1-building');
  log('楼', await C((c) => c.s().build));
  check((await C((c) => c.s().build.slots.a.show)) === 'building', '空房间 a 施工中');

  // ── 收盘：前台存支票 ──
  await K.hour(17.5);
  await sleep(1200);
  /** 收盘：前台存支票（一张拖进"存"） */
  const bank = async (name) => {
    task.begin('存支票');
    await tapName('clinic:bank', '前台');
    await until(async () => !!(await K.rect('.k2c-shade')), 8000);
    await sleep(600);
    const items = await page.evaluate(() =>
      [...document.querySelectorAll('.k2c-shade .k2c-item')].map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }),
    );
    const zoneR = await K.rect('.k2c-shade .k2c-zone');
    log('支票', items.length, zoneR);
    await shot(`${name}-bank`);
    const cash0 = await game((G) => G.s().cash);
    if (items[0] && zoneR) await drag(items[0], zoneR, '拖支票');
    await sleep(1400);
    task.end();
    const cash1 = await game((G) => G.s().cash);
    log('存了以后', cash0, '→', cash1, await C((c) => c.s().cheques));
    check(cash1 > cash0, '存了支票，钱多了', [cash0, cash1]);
    await until(async () => !(await K.rect('.k2c-shade')), 4000);
    const x = await K.rect('.k2c-shade .k2c-x');
    if (x) await page.touchscreen.tap(x.x, x.y);
    await sleep(400);
  };
  await bank('d1');
  // 约好回来的人提前到明天（调试：纯层排的是 2–6 天以后；三天的 demo 里演完复诊）
  log('回来的人', await C((c, w) => c.soon(w), pB));

  // ── 回家：从正门出去 ──
  const goHome = async (name) => {
    task.begin('回家睡觉');
    const night = () => page.evaluate(() => !!document.querySelector('.cl-night.on'));
    // 正门的出口在门外台阶上（z 28.2）：走到正门里面（门洞正中偏东一点），再按住屏幕下沿、三键左边往外走
    // （站在正门里时总监在屏幕最下面，门外那一截被三键压着：手指只能按在键的左边）
    await K.walkTo(19.85, 24.4, { tol: 0.3, until: night });
    let ok = false;
    for (let t0 = Date.now(); Date.now() - t0 < 20000; ) {
      if (await night()) {
        ok = true;
        break;
      }
      const m = await K.me();
      await T.hold(Math.min(m.x - 6, api.W - 186), api.H - 14, 300);
    }
    task.end();
    check(ok, '走出正门 = 回家（黑幕）');
    await until(() => page.evaluate(() => !!document.querySelector('.cl-night.txt')), 4000, 100);
    await shot(`${name}-night`);
    log('黑幕上', await page.evaluate(() => document.querySelector('.cl-night b')?.textContent));
    await until(() => page.evaluate(() => !document.querySelector('.cl-night.on')), 6000, 200);
    await sleep(800);
    // 收盘的发票（mount.ts 的 kit.sheet）：点一下收
    await until(async () => !!(await K.rect('.pxs-sheet .pxs-x')), 3000, 200);
    await shot(`${name}-invoice`);
    const sx = await K.rect('.pxs-sheet .pxs-x');
    if (sx) await page.touchscreen.tap(sx.x, sx.y);
    await sleep(600);
    await calm();
  };
  await goHome('d1');
  const c2 = await K.clock();
  log('醒来', c2, await K.where(), await game((G) => [G.host.director.position.x, G.host.director.position.z]));
  check(c2.day === 2 && Math.round(c2.minute) >= 480 && c2.minute < 500, '第 2 天早上 8 点醒来', c2);
  await shot('d2-wake');
  if (STOP <= 1) return;
  const X = { STOP, pB, pC, pD, calm, visitWho, waitVisitAt, say, arrive, look, tablet, giveHeld, cheerAfter, bank, goHome };
  await days23(api, K, X);
  log('点了几下（汇总）', task.rows);
  log('FAIL', K.fails);
};
