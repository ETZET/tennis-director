// S9 合伙摊位（第 2 版）：像玩家一样用手指玩——按住地面走过去（从 3 米外，排队的人挡着也要拿到摊位的动作键）、按动作键、点卡上的按钮。
// 达斯蒂要好感 → 入股汉堡拖车；温德尔要一箱柠檬 → 去补货堆端一箱 → 送过去 → 入股饮料车；
// 第 2、3 天收钱、升级（汉堡车 10 米外前后对比）；第 4 天达斯蒂来要成数；钱柜放满 → 点钱柜本身收钱（钱袋飞进右上角）；
// 被叫走关门；收盘卡；档位开满的正午、黄昏（17.6）、夜里（21）。
// 跑：PORT=5306 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/stalls.mjs ~/workspace/tennis-director-refs/stier/stalls/round-N
export default async ({ page, shot, game, step, log, sleep }) => {
  // 点 = page.touchscreen.tap（一下就松）；按住走 = CDP 的 touchStart … touchEnd
  const skipTo = (d, h) =>
    game(
      (G, [d, h]) => {
        const D = G.host.day;
        const target = (d - 1) * 24 + h;
        let t = D.total;
        while (t < target - 1e-6) {
          t = Math.min(target, t + 0.25);
          D.total = t;
          const dd = Math.floor(t / 24) + 1;
          G.game.setClock(dd, (t - (dd - 1) * 24) * 60);
        }
      },
      [d, h],
    );
  const dismiss = async () => {
    await page.evaluate(() => {
      for (const v of document.querySelectorAll('.kit-veil')) v.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
    await sleep(250);
  };
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const label = () => game((G) => G.host.play.ui().use);
  const scr = (x, z, y = 0) =>
    game(
      (G, [x, y, z]) => G.host.play.project(new G.host.director.position.constructor(x, y, z), innerWidth, innerHeight),
      [x, y, z],
    );
  let cdp;
  const touch = async (x, y, ms) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    for (let i = 0; i < Math.max(1, Math.floor(ms / 50)); i++) {
      await sleep(50);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, sel);
  /** 按住地面往 (x, z) 走（手指按在那点的屏幕位置上，每 0.4 秒重新投影），拿到要的动作键就停 */
  const holdTo = async (x, z, re, maxMs = 9000, get = label) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const lb = await get();
      if (re.test(lb || '')) return lb;
      const p = await pos();
      if (Math.hypot(p[0] - x, p[1] - z) < 0.3) break;
      const s = await scr(x, z);
      await touch(s.x, s.y, 400);
    }
    return get();
  };
  const pickLabel = () => game((G) => G.host.play.ui().pick);
  /** 先站到 3 米外，再按住走过去；记下拿到的动作键 */
  const approach = async (name, x, z, from, re) => {
    await game((G, [x, z]) => G.host.play.teleport(x, z, Math.PI), from);
    await step(2.5);
    const lb = await holdTo(x, z, re);
    log(`approach ${name} from ${from.map((v) => v.toFixed(1))}: label = ${lb} ${re.test(lb || '') ? 'OK' : 'FAIL'}`);
    return lb;
  };
  const useBtn = async () => {
    const r = await rect('.pxh-use');
    if (r) await touch(r.x, r.y, 120);
    await sleep(800);
  };
  const cardBtn = async (text) => {
    const p = await page.evaluate((text) => {
      const b = [...document.querySelectorAll('.kit-card .kit-btn')].find((b) => b.textContent.includes(text));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, text);
    if (!p) {
      log('no card button', text);
      return false;
    }
    await touch(p.x, p.y, 100);
    await sleep(700);
    return true;
  };
  const st = (id) =>
    game(
      (G, id) => ({
        v: window.__stalls.view(id),
        offer: window.__stalls.offer(id),
        cash: G.s().cash,
        clock: G.s().clock,
        favor: window.__stalls.favor(id),
      }),
      id,
    );
  const cardText = () =>
    page.evaluate(() => [...document.querySelectorAll('.kit-card')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));

  await game((G) => G.host.day.setWeather('clear'));
  // ── 第 1 天中午：走进餐车院子 → 达斯蒂头上一个心泡 ──
  await skipTo(1, 11.6);
  await game((G) => G.host.play.teleport(-40.6, -13.2, 0));
  await step(5);
  await shot('yard-entry-burger-t0');
  let sp = await game(() => window.__stalls.spot('burger'));
  log('burger spot', sp);
  await approach('burger talk', sp.talk[0], sp.talk[1], [sp.talk[0] + 2.2, sp.talk[1] + 2.2], /聊/);
  await useBtn();
  await shot('burger-need-card');
  log('need card', await cardText());
  await dismiss();
  // 请他吃、和他聊（演员表的互动；这里直接加好感代替）
  await game((G) => G.host.cast.nudge('dusty', 2.2, '总监请我吃了一份薯条，聊了半天牛仔竞技'));
  await approach('burger talk', sp.talk[0], sp.talk[1], [sp.talk[0] + 2.5, sp.talk[1] + 1.5], /聊入股/);
  await useBtn();
  await shot('burger-invest-card');
  log('invest card', await cardText());
  log('invest', await cardBtn('入股'));
  await sleep(900);
  await shot('burger-invested');
  log('after invest', await st('burger'));

  // ── 温德尔：要一箱柠檬 ──
  await game((G) => G.host.play.teleport(46.0, -27.5, 0));
  await step(6);
  sp = await game(() => window.__stalls.spot('drinks'));
  await approach('drinks talk', sp.talk[0], sp.talk[1], [sp.talk[0] - 1.5, sp.talk[1] + 2.6], /聊/);
  await useBtn();
  await shot('drinks-need-lemons');
  await dismiss();
  // 去餐车院子的补货堆端一箱柠檬
  await game((G, p) => G.host.play.teleport(p[0] + 1.6, p[1] + 2.0, 0), sp.lemons);
  await step(4);
  await shot('lemons-bubble');
  await holdTo(sp.lemons[0] + 0.6, sp.lemons[1] + 0.6, /拿柠檬/, 5000, pickLabel);
  const pk = await rect('.pxh-pick');
  log('pick label', await game((G) => G.host.play.ui().pick));
  if (pk) await touch(pk.x, pk.y, 120);
  await sleep(900);
  log('holding', await game((G) => G.host.play.held()?.id));
  await game((G) => G.host.play.teleport(46.0, -28.6, Math.PI));
  await step(5);
  await shot('carry-lemons');
  log('give label', await holdTo(sp.talk[0], sp.talk[1], /给柠檬/, 9000, pickLabel));
  log('put label', await game((G) => G.host.play.ui().pick));
  const pk2 = await rect('.pxh-pick');
  if (pk2) await touch(pk2.x, pk2.y, 120);
  await sleep(1200);
  await shot('drinks-invest-card');
  log('drinks card', await cardText());
  log('invest drinks', await cardBtn('入股'));
  await sleep(800);
  log('drinks after', await st('drinks'));

  // ── 第 2 天：汉堡车，先收钱（按住走到钱柜），再升级（新招牌）──
  await skipTo(2, 12);
  await dismiss();
  sp = await game(() => window.__stalls.spot('burger'));
  await approach('burger box', sp.boxStand[0], sp.boxStand[1], [sp.boxStand[0] + 2.4, sp.boxStand[1] + 2.0], /收钱/);
  log('box before', await st('burger'));
  await useBtn();
  await sleep(300);
  await shot('collect-fly');
  await approach('burger talk', sp.talk[0], sp.talk[1], [sp.talk[0] + 2.0, sp.talk[1] + 2.0], /聊升级/);
  await useBtn();
  await shot('upgrade-card-sign');
  log('upgrade card', await cardText());
  await cardBtn('升级');
  await sleep(1000);
  await shot('t2-sign-pop');

  // ── 第 3 天：收钱、升级（长篷）──
  await skipTo(3, 12);
  await dismiss();
  await approach('burger box', sp.boxStand[0], sp.boxStand[1], [sp.boxStand[0] - 2.0, sp.boxStand[1] + 2.4], /收钱/);
  await useBtn();
  await approach('burger talk', sp.talk[0], sp.talk[1], [sp.talk[0] - 0.5, sp.talk[1] + 3.0], /聊升级/);
  await useBtn();
  await cardBtn('升级');
  await sleep(1200);
  // 10 米外看：第 0 档（开局那张）和第 3 档
  await game((G) => G.host.play.teleport(-40.6, -13.2, 0));
  await step(3);
  await shot('yard-burger-t3');
  log('after 2 upgrades', await st('burger'));

  // ── 第 4 天：生意做大了，达斯蒂来要成数 ──
  await skipTo(4, 12);
  await dismiss();
  await approach('burger talk', sp.talk[0], sp.talk[1], [sp.talk[0] + 2.0, sp.talk[1] + 2.0], /聊/);
  await useBtn();
  await shot('grumble-card');
  log('grumble', await cardText());
  await cardBtn('让一成');
  await sleep(800);

  // ── 几天不来：钱柜满了（10 米外看得出来）→ 点钱柜本身 = 走过去收 ──
  for (const d of [4, 5, 6]) {
    await skipTo(d, 23.5);
    await dismiss();
  }
  await skipTo(7, 13);
  await dismiss();
  await game((G) => G.host.play.teleport(-40.6, -13.2, 0));
  await step(3);
  await shot('box-full-10m');
  log('full', await st('burger'));
  const bt = await scr(sp.box[0], sp.box[1], 1.4);
  await page.touchscreen.tap(bt.x, bt.y);
  log('tap box at', bt);
  for (let i = 0; i < 20; i++) {
    await sleep(250);
    if ((await st('burger')).v.box < 5) break;
  }
  await sleep(350);
  await shot('collect-full-fly');
  log('collected by tapping the box', await st('burger'), await game((G) => G.s().log.slice(-3)));

  // ── 达斯蒂被叫走（S7 的 s7.away）：卷帘、拦板，钱柜不进钱 ──
  await game((G) => G.game.provide('s7.away', (who) => who === 'dusty'));
  const b0 = await st('burger');
  await skipTo(7, 14);
  await step(1);
  await game((G) => G.host.play.teleport(-40.6, -16.5, 0));
  await step(1.5);
  await shot('closed-away');
  const b1 = await st('burger');
  log('away: open', b1.v.open, 'box', b0.v.box, '→', b1.v.box);
  await game((G) => G.game.provide('s7.away', () => false));

  // ── 收盘卡 ──
  await skipTo(7, 21.99);
  await step(2);
  await shot('settle');
  log('lastClose', await game((G) => G.s().lastClose));
  await dismiss();

  // ── 档位开满：汉堡车、饮料车的正午 / 黄昏 / 夜里 ──
  await game((G) => {
    for (const id of ['burger', 'drinks']) {
      const s = G.game.st('s9').stalls[id];
      s.tier = 6;
      s.askedBig = true;
      s.box = 0;
    }
  });
  await skipTo(8, 12.5);
  await dismiss();
  await game((G) => G.host.play.teleport(-40.6, -13.2, 0));
  await step(3);
  await shot('burger-t6-noon');
  await skipTo(8, 17.6);
  await step(1);
  await shot('burger-t6-dusk');
  await skipTo(8, 21);
  await step(2.5);
  await shot('burger-t6-night');
  await game((G) => G.host.play.teleport(50.5, -25.5, 0));
  await step(6);
  await shot('drinks-t6-night');
  await skipTo(9, 12.5);
  await dismiss();
  await step(1);
  await shot('drinks-t6-noon');
  await skipTo(9, 17.6);
  await step(1);
  await shot('drinks-t6-dusk');
};
