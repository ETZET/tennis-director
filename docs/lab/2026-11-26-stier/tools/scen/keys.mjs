// S3 钥匙 · 俱乐部（review-3 第三轮：钥匙串只放拿到的、门口的人说一句挡你的话、钥匙由人当面交、当天有人来请你用）：
//   0. 手指门槛：从开局按住走到广场东边的广告牌（锁着，门口站着一个人）→ 秒数；退开 3.5 米再按住走回来，动作键 10 次拿到"看看"几次；
//      连按动作键 30 下：人物卡开了几次（要 0），门口的人说了几次挡你的话
//   1. 点东西直接动手：10 米外点门口的人 → 总监自己走过去 → 他说"这块牌子归*报社*管"（不出卡、不画锁）
//   2. "做过什么"的钥匙不预告门槛：走过门童身边，他随口一句"前台顺了，才好办*会员日*"
//   3. 地图卡底下的钥匙串：一把没有 = 那一排不出（不写 0/8、不写去哪拿）
//   4. 清晨的长椅：戴尔（好感用钩子调到 8）→ 按住走过去 → 动作键"陪戴尔坐坐" → 6 秒 → 钥匙到手：戴尔当面说"老*记分牌*，你来揭吧"
//      → 当天一个会员来访（"!"）：点他 →"带我看看*老记分牌*？"
//   5. 钥匙串里只有这一把；6. 横屏一张
//   PORT=5325 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/keys.mjs ~/workspace/tennis-director-refs/stier/people-r3/keys
// 点按 = touchscreen.tap，按住走 = CDP 真触摸，不传送。跳时间、戴尔的好感用调试钩子。
import { touchKit } from './_touch.mjs';

export default async (api) => {
  const { page, shot, game, log, sleep } = api;
  const T = touchKit(api);
  await T.sampler();
  const nums = {};
  await game((G) => G.hour(9));
  await sleep(1200);
  await shot('start');
  const fac = (k) =>
    game((G, k) => {
      const f = window.__keys.fac[k];
      const v = f.keeper.getWorldPosition(G.host.director.position.clone());
      return { stand: f.stand, keeper: [v.x, v.z] };
    }, k);
  const keeperHead = (k) =>
    T.objHead((G, k) => window.__keys.fac[k].keeper, k);

  // ── 0. 手指门槛：广告牌 ──
  const bb = await fac('editor');
  const t0 = Date.now();
  await T.holdPath(bb.stand[0], bb.stand[1], { tol: 0.8, maxMs: 40000 });
  nums.gateSec = +((Date.now() - t0) / 1000).toFixed(1);
  await sleep(400);
  log('开局走到广告牌', { sec: nums.gateSec, label: await T.useLabel() });
  let entry = 0;
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI * (0.3 + (i % 5) * 0.1);
    await T.holdPath(bb.stand[0] - Math.cos(ang) * 3.5, bb.stand[1] + Math.sin(ang) * 3.5, { tol: 1, maxMs: 8000 });
    await T.holdPath(bb.stand[0], bb.stand[1], { tol: 0.6, maxMs: 8000 });
    await sleep(300);
    const lb = await T.useLabel();
    if (lb === '看看') entry++;
    const p = await T.pos();
    log(`入口 ${i + 1}`, lb, { d: +Math.hypot(p[0] - bb.stand[0], p[1] - bb.stand[1]).toFixed(1) });
  }
  nums.entry = `${entry}/10`;
  const c0 = await T.cardOpens();
  let presses = 0;
  for (let i = 0; i < 200 && presses < 30; i++) {
    const k = await T.useKey();
    if (k) {
      await T.tapAt(k.x, k.y);
      presses++;
      if (presses === 1) {
        await sleep(300);
        await shot('gate-line-actionkey');
      }
    }
    await sleep(220);
  }
  nums.mashCard = (await T.cardOpens()) - c0;
  log('连按动作键 30 下', { cardOpens: nums.mashCard, presses });

  // ── 1. 10 米外点门口的人：总监自己走过去，他说一句 ──
  await T.holdPath(bb.stand[0] - 1, bb.stand[1] + 9, { tol: 1.2, maxMs: 15000 });
  await sleep(3500);
  T.taps.begin('点锁着的东西');
  const kh = await keeperHead('editor');
  log('门口的人在屏幕上', kh);
  if (kh) await T.tapAt(kh.x, kh.y, 'tap:门口的人');
  const heard = await T.until(async () => (await T.says()).find((t) => /报社/.test(t)), 15);
  T.taps.end();
  log('他说', heard);
  await shot('gate-line-tapped');

  // ── 2. 走过门童身边：随口一句（"做过什么"的钥匙不预告门槛） ──
  const sam = await game((G) => {
    const o = G.host.cast.objOf('samuel');
    if (!o) return null;
    const v = o.getWorldPosition(G.host.director.position.clone());
    return [v.x, v.z];
  });
  if (sam) {
    const st = (await T.standNear(sam[0], sam[1], [2, 3])) ?? sam;
    await T.holdPath(st[0], st[1], { tol: 1.2, maxMs: 30000 });
    const hint = await T.until(async () => (await T.said()).find((t) => /会员日/.test(t)), 8);
    log('门童随口一句', hint);
    await shot('hint-memberday');
  }

  // ── 3. 钥匙串 = 地图卡底下一排（第 0 波合 main：没有背包）：一把没有 = 这一排不出 ──
  const openKeys = async () => {
    const map = await T.rect('.pxh-dock .pxh-fixed[data-id="map"]');
    if (map) await page.touchscreen.tap(map.x, map.y);
    await sleep(600);
    return page.evaluate(() => {
      const b = document.querySelector('.s3-board');
      return {
        map: document.body.classList.contains('pxh-map'),
        row: b && !b.hidden ? { text: b.innerText, tiles: b.querySelectorAll('.s3-tile').length } : null,
      };
    });
  };
  const closeKeys = async () => {
    // 点小地图本身 = 收起（同 walk.ts）
    const mm = await T.rect('#minimap');
    if (mm) await page.touchscreen.tap(mm.x, mm.y);
    await sleep(400);
  };
  log('钥匙串（还没有）', await openKeys());
  await shot('keyring-empty');
  await closeKeys();

  // ── 4. 第二天清晨：长椅上的戴尔 → 陪他坐 → 钥匙由他当面交 ──
  await T.skipTo(24 + 6.25);
  await game((G) => {
    const c = G.host.cast;
    c.nudge('dale', 8 - c.favor('dale'), '（脚本：好感调到 8）');
  });
  await sleep(1500);
  const ds = await game(() => window.__keys.daleStand);
  const t1 = Date.now();
  await T.holdPath(ds[0], ds[1], { tol: 0.7, maxMs: 60000 });
  log('走到长椅', { sec: +((Date.now() - t1) / 1000).toFixed(1), label: await T.useLabel() });
  await shot('dawn-dale-bench');
  const k = await T.useKey();
  if (k) await T.tapAt(k.x, k.y);
  const got = await T.until(async () => (await game((G) => G.game.query('s3.keys')())).includes('dale'), 15);
  await sleep(500);
  log('钥匙', got, await T.says());
  await shot('dale-gives-key');
  await sleep(3200);
  log('戴尔第二句', await T.says());
  await shot('dale-second-line');

  // ── 当天有人来请你用它（来访）：到 9 点去广场，等那个会员头上的 "!" ──
  await T.skipTo(9);
  log('等着来请的', await game(() => window.__keys.asks()), await game((G) => G.integ().visits));
  let ask = null;
  for (const [x, z] of [
    [44, -13],
    [52.6, -5],
    [58, 3],
  ]) {
    await T.holdPath(x, z, { tol: 1.5, maxMs: 30000 });
    ask = await T.until(async () => {
      const v = await game((G) => G.integ().visits);
      // 排在前面的别的来访（巡查的开工交代……）：脚本替玩家打发掉（钩子撤掉），好让下一个放行
      if (v.active && !v.active.startsWith('s3:')) {
        log('先打发掉别的来访', v.active);
        await game((G, id) => G.host.visits.cancel(id), v.active);
      }
      return v.active?.startsWith('s3:ask:') ? v : null;
    }, 60, 0.5);
    if (ask) break;
  }
  log('来访', ask);
  if (ask?.who) {
    await shot('ask-visit-mark');
    const st = await game((G, id) => {
      const o = G.host.cast.objOf(id);
      const v = o?.getWorldPosition(G.host.director.position.clone());
      return v ? [v.x, v.z] : null;
    }, ask.who);
    if (st) {
      const near = (await T.standNear(st[0], st[1], [1.5, 2.2])) ?? st;
      await T.holdPath(near[0], near[1], { tol: 1, maxMs: 20000 });
    }
    // 点他本人 = 开这次来访（他走动着，点不中就再点；点出了圆环就点圆环里的 "!"）
    let line = null;
    for (let k = 0; k < 4 && !line; k++) {
      const h = await T.headOf(ask.who);
      if (h) await T.tapAt(h.x, h.y);
      await sleep(500);
      const v = await T.ringOpt('visit');
      if (v) await T.tapAt(v.x, v.y);
      line = await T.until(async () => (await T.said()).find((t) => /带我看看/.test(t)), 3);
    }
    log('他来请你', line);
    await shot('ask-visit-line');
  }

  // ── 5. 钥匙串：只有这一把 ──
  log('钥匙串（一把）', await openKeys());
  await shot('keyring-one');
  await closeKeys();

  // ── 6. 横屏：门口的人挡你（日落吧） ──
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(1000);
  const bar = await fac('liquor');
  await T.holdPath(bar.stand[0], bar.stand[1], { tol: 0.8, maxMs: 60000 });
  const k2 = await T.useKey();
  if (k2) await page.touchscreen.tap(k2.x, k2.y);
  await sleep(600);
  await shot('landscape-bar-gate');
  log('总结', { ...nums, said: await T.said() });
};
