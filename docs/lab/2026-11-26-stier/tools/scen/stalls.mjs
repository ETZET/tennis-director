// S9 试玩脚本（review-3 第三轮：钱柜上的 "$"、点钱柜 = 抽屉特写一袋袋拿、摊主走来先说问题再要钱、客人一句话）：
//   0. 手指门槛：从开局按住走到喷泉广场北边的饮料车（秒数）；退开 3–4 米再按住走回窗口侧面、动作键 10 次拿到摊位的事几次；
//      在窗口前连按动作键 30 下，人物卡开了几次（要 0）
//   1. 入股：点温德尔 → 圆环里"入股" → 他说"钱放*钱柜*，你自己来拿""给我500入个股？" → 台面特写只写钱 ✓（数几下）
//   2. 收钱：跳到傍晚，钱柜上冒 "$" → 点钱柜（远了自己走过去）→ 抽屉特写，钱袋一袋袋拖进口袋 → 完成小块（数几下，要 ≤ 4）
//   3. 升级：第二天温德尔头上 "!"（来访）→ 点他 → "远处看不出卖*柠檬水*""给我300立块*招牌*？"→ ✓ → 招牌弹出来（数几下）
//      → 客人："这儿像样了，我叫朋友来"；平时客人"下次还来 / 等太久了"
//   4. 汉堡拖车：达斯蒂的圆环里"买一份"；5. 横屏一张
//   PORT=5325 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/stalls.mjs ~/workspace/tennis-director-refs/stier/people-r3/stalls
// 点按 = touchscreen.tap，按住走 / 拖钱袋 = CDP 真触摸，不传送。跳时间、温德尔那箱柠檬（第一次入股的准备，上一轮已验）用调试钩子。
import { touchKit } from './_touch.mjs';

export default async (api) => {
  const { page, shot, game, log, sleep } = api;
  const T = touchKit(api);
  await T.sampler();
  const nums = {};
  await game((G) => G.hour(9));
  await sleep(1200);
  await shot('start');
  const spot = (id) => game((G, id) => window.__stalls.spot(id), id);
  const view = (id) => game((G, id) => window.__stalls.view(id), id);
  const offerOf = (id) => game((G, id) => window.__stalls.offer(id).kind, id);
  const vendorHead = (who) => T.headOf(who);
  const closeupOpen = () => page.evaluate(() => !!document.querySelector('.k2c-board'));

  // ── 0. 手指门槛：开局按住走到饮料车窗口侧面 ──
  const t0 = Date.now();
  await T.holdPath(46.4, -26, { tol: 1.5, maxMs: 60000 }); // 先到广场北边（区域走近才建）
  let sp = null;
  for (let k = 0; k < 20 && !sp; k++) {
    sp = await spot('drinks');
    if (!sp) await sleep(250);
  }
  log('饮料车', sp);
  await T.holdPath(sp.talk[0], sp.talk[1], { tol: 0.7, maxMs: 30000 });
  nums.gateSec = +((Date.now() - t0) / 1000).toFixed(1);
  await sleep(500);
  log('开局走到饮料车窗口', { sec: nums.gateSec, label: await T.useLabel(), said: await T.said() });
  await shot('drinks-hello');
  let entry = 0;
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI * (0.25 + (i % 5) * 0.15);
    await T.holdPath(sp.talk[0] - Math.cos(ang) * 3.5, sp.talk[1] + Math.sin(ang) * 3.5, { tol: 1, maxMs: 8000 });
    await T.holdPath(sp.talk[0], sp.talk[1], { tol: 0.6, maxMs: 10000 });
    await sleep(300);
    const lb = await T.useLabel();
    if (/聊|买一份|收钱/.test(lb || '')) entry++;
    log(`入口 ${i + 1}`, lb);
  }
  nums.entry = `${entry}/10`;
  const c0 = await T.cardOpens();
  let presses = 0;
  for (let i = 0; i < 200 && presses < 30; i++) {
    const k = await T.useKey();
    if (k) {
      await T.tapAt(k.x, k.y);
      presses++;
    }
    await sleep(250);
    // 卡、特写开着：收起（点 ✕）
    const x = await T.rect('.k2c-x');
    if (x) await page.touchscreen.tap(x.x, x.y);
  }
  nums.mashCard = (await T.cardOpens()) - c0;
  nums.mashPresses = presses;
  log('连按动作键 30 下', { cardOpens: nums.mashCard, presses });

  // ── 1. 入股：柠檬那件事算办过了（调试钩子），点温德尔 → 圆环 → 入股 → 他说两句 → ✓ ──
  await game((G) => {
    const s = G.game.st('s9').stalls.drinks;
    s.gifted = true;
  });
  await sleep(4200);
  T.taps.begin('入股');
  const wh = await vendorHead('wendell');
  if (wh) await T.tapAt(wh.x, wh.y, 'tap:温德尔');
  await sleep(500);
  log('温德尔的圆环', (await T.ring()).last);
  await shot('vendor-ring-invest');
  const inv = await T.ringOpt('s9:deal');
  if (inv) await T.tapAt(inv.x, inv.y, 'ring:入股');
  await T.until(closeupOpen, 12);
  log('他说的', await T.said());
  await shot('invest-ask-closeup');
  const ok1 = await T.rect('.k2c-ok');
  if (ok1) await T.tapAt(ok1.x, ok1.y, '✓');
  await sleep(1200);
  nums.investTaps = T.taps.end().taps;
  log('入股以后', await view('drinks'));
  await shot('invested');

  // ── 2. 收钱：到傍晚，钱柜上冒 "$" → 点钱柜 → 抽屉特写 → 一袋袋拖进口袋 ──
  await T.skipTo(18.5);
  await sleep(1500);
  // 走开一段，从 9 米外看见 "$"
  await T.holdPath(sp.talk[0] - 2, sp.talk[1] + 8, { tol: 1, maxMs: 12000 });
  await sleep(800);
  log('钱柜', await view('drinks'), await game((G) => G.integ().attention));
  await shot('cash-sign');
  T.taps.begin('收一次钱');
  const box = await game((G) => {
    const sp = window.__stalls.spot('drinks');
    return G.host.play.project(new G.host.director.position.constructor(sp.box[0], 0.9, sp.box[1]), innerWidth, innerHeight);
  });
  await T.tapAt(box.x, box.y, 'tap:钱柜');
  await T.until(closeupOpen, 15);
  await sleep(400);
  await shot('drawer');
  const cash0 = await game((G) => G.s().cash);
  for (let k = 0; k < 4; k++) {
    const b = await T.rect('.k2c-item:not(.gone)');
    const z = await T.rect('.k2c-zone');
    if (!b || !z) break;
    await T.drag([[b.x, b.y], [b.x, (b.y + z.y) / 2], [z.x, z.y]], 8, 'drag:钱袋');
    await sleep(350);
    if (k === 0) await shot('drawer-one-taken');
  }
  await sleep(900);
  await shot('collected-done');
  nums.collectTaps = T.taps.end().taps;
  log('收到', { cash: (await game((G) => G.s().cash)) - cash0, view: await view('drinks') });

  // ── 3. 升级：第二天，温德尔头上 "!"（来访）→ 点他 → 他先说问题，再要钱 → ✓ ──
  await T.skipTo(24 + 9.5);
  await sleep(1500);
  // 先收一次钱（升级前要先收过一次：昨天收过了）
  log('第二天的事', await offerOf('drinks'), await game((G) => G.integ().visits));
  await T.holdPath(sp.talk[0] - 1, sp.talk[1] + 3, { tol: 1, maxMs: 15000 });
  const pv = await T.until(async () => (await game((G) => G.integ().visits.active)) === 's9:pitch:drinks', 40, 0.5);
  log('来访放行', pv);
  await shot('pitch-visit-mark');
  T.taps.begin('升一次级');
  const wh2 = await vendorHead('wendell');
  if (wh2) await T.tapAt(wh2.x, wh2.y, 'tap:温德尔');
  await sleep(600);
  // 点他本人 = 开这次来访；没开（点到了圆环）就点圆环里的 "!"
  if (!(await T.until(async () => (await T.said()).some((t) => /看不出|晒|黑|太小|忙不过/.test(t)), 2))) {
    const v = await T.ringOpt('visit');
    if (v) await T.tapAt(v.x, v.y, 'ring:!');
  }
  await sleep(1500);
  await shot('pitch-problem');
  await T.until(closeupOpen, 10);
  await shot('pitch-ask-closeup');
  const ok2 = await T.rect('.k2c-ok');
  if (ok2) await T.tapAt(ok2.x, ok2.y, '✓');
  await sleep(1500);
  nums.upgradeTaps = T.taps.end().taps;
  await shot('upgraded');
  log('升级以后', await view('drinks'), (await T.said()).slice(-4));
  // 客人：这儿像样了，我叫朋友来（升级那天一次）
  log('摊前的客人', await game(() => window.__stalls.customer('drinks')));
  const proud = await T.until(async () => (await T.said()).find((t) => /像样了/.test(t)), 40, 0.5);
  log('客人', proud, (await T.said()).filter((t) => /下次|等太久|真香|值了|就这|排半天/.test(t)));
  await shot('customer-proud');

  // ── 4. 汉堡拖车：达斯蒂的圆环里"买一份"（入股前常来买） ──
  // 去西边的餐车院子：路远、拐弯多，这一段点地面走（点在哪走到哪，总监自己绕路）
  await T.tapWalk(-38.5, -19.5, { tol: 2, maxMs: 150000 });
  log('到汉堡车', await T.pos());
  let bs = null;
  for (let k = 0; k < 20 && !bs; k++) {
    bs = await spot('burger');
    if (!bs) await sleep(300);
  }
  if (bs) {
    // 汉堡拖车 11 点开门
    await T.skipTo(11.5);
    await sleep(4200);
    const dh = await vendorHead('dusty');
    if (dh) await T.tapAt(dh.x, dh.y);
    await sleep(500);
    log('达斯蒂的圆环', (await T.ring()).last);
    await shot('dusty-ring-buy');
    const buy = await T.ringOpt('s9:buy');
    if (buy) await T.tapAt(buy.x, buy.y);
    await T.until(async () => (await T.said()).some((t) => /好吃就再来|又来了|明天还来/.test(t)), 15);
    log('买一份', (await T.said()).slice(-3), await game((G) => window.__stalls.offer('burger')));
    await shot('dusty-bought');
  }

  // ── 5. 横屏：回饮料车看 "$" 和小院 ──
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(1200);
  await shot('landscape');
  log('总结', { ...nums, said: await T.said() });
};
