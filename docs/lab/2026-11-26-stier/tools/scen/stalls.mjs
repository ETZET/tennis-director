// S9 合伙摊位（最终版）：像玩家一样用手指玩——按住地面走过去（从 3 米外，排队的人挡着也要拿到摊位的动作键）、按动作键、点卡上的按钮。
// 达斯蒂：连着三天来买一份（第 1、3 天点条件卡上的"买一份"，第 2 天点人物卡里的那一行）→ 入股汉堡拖车；
// 温德尔：补货堆买一箱柠檬（−40，18 点前送到）→ 端到广场 → 给柠檬 → 入股饮料车；
// 第 4、5 天收钱、升级（汉堡车 10 米外前后对比）；把达斯蒂叫走（模拟 S7 的 s7/called）→ 他走来访队列来要成数
//   （他头上一个标记，点他的头开卡；两个按钮一样、只有名字，2026-11-27 补丁）；
// 钱柜放满 → 点钱柜本身：贴着、4 米外、10 米外各点 3 次都要收到钱；被叫走关门；收盘卡；档位开满的正午、黄昏（17.6）、夜里（21）。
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
  /** 收起开着的卡：纯通知的卡点外面就收；要选的卡点"再想想" / "不让"这类非主按钮 */
  const dismiss = async () => {
    await page.evaluate(() => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      for (const v of document.querySelectorAll('.kit-veil')) v.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
    await sleep(350);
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
      const b = [...document.querySelectorAll('.kit-card .kit-pb')].find((b) => b.textContent.includes(text));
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

  const tapXY = async (x, y) => {
    await page.touchscreen.tap(x, y);
    await sleep(150);
  };
  const tapSel = async (sel, text) => {
    const p = await page.evaluate(
      ([sel, text]) => {
        const b = [...document.querySelectorAll(sel)].find((b) => !text || b.textContent.includes(text));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
      },
      [sel, text],
    );
    if (!p) {
      log('no', sel, text);
      return false;
    }
    await tapXY(p.x, p.y);
    await sleep(600);
    return true;
  };

  await game((G) => G.host.day.setWeather('clear'));
  // ── 第 1 天中午：走进餐车院子 → 达斯蒂头上一个汉堡泡（连着来买三天）──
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
  log('buy day 1', await cardBtn('买一份'));
  log('progress', await game(() => window.__stalls.offer('burger')));

  // ── 温德尔：要一箱当天的柠檬 ──
  await game((G) => G.host.play.teleport(46.0, -27.5, 0));
  await step(6);
  sp = await game(() => window.__stalls.spot('drinks'));
  await approach('drinks talk', sp.talk[0], sp.talk[1], [sp.talk[0] - 1.5, sp.talk[1] + 2.6], /聊/);
  await useBtn();
  await shot('drinks-need-lemons');
  log('lemon card', await cardText());
  await dismiss();
  await game((G, p) => G.host.play.teleport(p[0] + 1.6, p[1] + 2.0, 0), sp.lemons);
  await step(4);
  await shot('lemons-bubble');
  log('pick label', await holdTo(sp.lemons[0] + 0.6, sp.lemons[1] + 0.6, /买柠檬/, 6000, pickLabel));
  const pk = await rect('.pxh-pick');
  if (pk) await touch(pk.x, pk.y, 120);
  await sleep(900);
  log('holding', await game((G) => G.host.play.held()?.id), 'cash', await game((G) => G.s().cash));
  await game((G) => G.host.play.teleport(46.0, -28.6, Math.PI));
  await step(5);
  await shot('carry-lemons');
  log('give label', await holdTo(sp.talk[0], sp.talk[1], /给柠檬/, 9000, pickLabel), 'use label', await label());
  const pk2 = await rect('.pxh-pick');
  if (pk2) await touch(pk2.x, pk2.y, 120);
  await sleep(1300);
  await shot('drinks-invest-card');
  log('drinks card', await cardText());
  log('invest drinks', await cardBtn('入股'));
  await sleep(800);

  // ── 第 2 天：在达斯蒂的人物卡里买一份（cast.cardRow）──
  await skipTo(2, 12);
  await dismiss();
  sp = await game(() => window.__stalls.spot('burger'));
  await game((G, p) => G.host.play.teleport(p[0] + 1.2, p[1] + 1.2, 0), sp.talk);
  await step(3);
  await game((G) => window.__cast.open('dusty'));
  await sleep(900);
  await shot('dusty-card-row');
  log('buy day 2 (person card)', await tapSel('.pxc-game .pxs-big', '买一份'));
  await sleep(400);
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('.pxs-x, .cast-x')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
  await sleep(500);
  log('progress', await game(() => window.__stalls.offer('burger')));

  // ── 第 3 天：第三份 → 他愿意谈了 → 入股 ──
  await skipTo(3, 12);
  await dismiss();
  await approach('burger talk', sp.talk[0], sp.talk[1], [sp.talk[0] + 2.5, sp.talk[1] + 1.5], /聊入股/);
  await useBtn();
  log('buy day 3', await cardBtn('买一份'));
  await sleep(1200);
  await shot('burger-invest-card');
  log('invest card', await cardText());
  log('invest', await cardBtn('入股'));
  await sleep(900);
  await shot('burger-invested');
  log('after invest', await st('burger'));

  // ── 第 4 天：收钱、升级（新招牌）──
  await skipTo(4, 12);
  await dismiss();
  await approach('burger box', sp.boxStand[0], sp.boxStand[1], [sp.boxStand[0] + 2.4, sp.boxStand[1] + 2.0], /收钱/);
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

  // ── 第 5 天：收钱、升级（长篷）；10 米外看 ──
  await skipTo(5, 12);
  await dismiss();
  await approach('burger box', sp.boxStand[0], sp.boxStand[1], [sp.boxStand[0] - 1.0, sp.boxStand[1] + 2.8], /收钱/);
  await useBtn();
  await approach('burger talk', sp.talk[0], sp.talk[1], [sp.talk[0] - 0.5, sp.talk[1] + 3.0], /聊升级/);
  await useBtn();
  await cardBtn('升级');
  await sleep(1200);
  await game((G) => G.host.play.teleport(-40.6, -13.2, 0));
  await step(3);
  await shot('yard-burger-t3');

  // ── 把达斯蒂叫走一趟（S7 的 s7/called）→ 他走来访队列来要成数：头上一个标记，点他的头 = 开卡 ──
  await game((G) => G.emit({ f: 's7', type: 'called', data: { who: 'dusty' } }));
  await game((G) => G.host.play.teleport(-40.6, -15.2, Math.PI));
  let vis = null;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    vis = await game((G) => G.integ().visits);
    if (vis.active === 's9:grumble:burger') break;
    // 别的来访（今天的传闻）占着队首：脚本替玩家撤掉，只测摊主这一个
    if (vis.active && vis.active !== 's9:grumble:burger') await game((G, id) => G.host.visits.cancel(id), vis.active);
  }
  log('grumble visit', vis);
  await sleep(600);
  await shot('grumble-visit');
  const head = await game((G) => {
    const o = G.host.cast.objOf('dusty');
    if (!o) return null;
    const v = o.getWorldPosition(new G.host.director.position.constructor());
    v.y += 2.1;
    return G.host.play.project(v, innerWidth, innerHeight);
  });
  log('dusty head', head);
  if (head) await tapXY(head.x, head.y);
  await sleep(900);
  await shot('grumble-card');
  log('grumble', await cardText());
  await cardBtn('不让');
  await sleep(1200);
  await shot('grumble-keep');
  log('dusty learned', await game((G) => G.host.cast.learned('dusty')));

  // ── 几天不来：钱柜满了 → 点钱柜本身（贴着 / 4 米外 / 10 米外，各 3 次）──
  for (const d of [5, 6, 7, 8]) {
    await skipTo(d, 23.5);
    await dismiss();
  }
  await skipTo(9, 13);
  await dismiss();
  await game((G) => G.host.play.teleport(-40.6, -13.2, 0));
  await step(3);
  await shot('box-full-10m');
  log('full', await st('burger'));
  const box = await game(() => window.__stalls.spot('burger'));
  const tapsOk = { near: 0, mid: 0, far: 0 };
  let flyShot = false;
  for (const [k, dz] of [
    ['near', 1.4],
    ['mid', 4],
    ['far', 10],
  ]) {
    for (let i = 0; i < 3; i++) {
      await game(
        (G, [x, z]) => {
          G.host.play.teleport(x, z, Math.PI);
          const s = G.game.st('s9').stalls.burger;
          s.box = 400;
          // 这一段只测"点钱柜"：别让收完钱跟着来的"要成数"卡挡住下一次点
          s.owed = null;
          s.grumbleDay = G.s().clock.day;
        },
        [box.box[0] + 0.6, box.box[1] + dz],
      );
      await dismiss();
      await step(1.2);
      const before = (await st('burger')).v.box;
      const p = await scr(box.box[0], box.box[1], 0.7);
      await tapXY(p.x, p.y);
      let got = false;
      for (let t = 0; t < 40; t++) {
        await sleep(250);
        if ((await st('burger')).v.box < before - 50) {
          got = true;
          break;
        }
      }
      if (got) tapsOk[k]++;
      if (got && k === 'far' && !flyShot) {
        flyShot = true;
        await sleep(300);
        await shot('collect-tap-far-fly');
      }
      await sleep(1600);
    }
  }
  log('tap box (3 each)', tapsOk);

  // 收钱以后不再接着弹"要成数"卡（改走来访队列）
  await sleep(1500);
  log('after collect: cards', await cardText(), 'visits', await game((G) => G.integ().visits));
  if ((await cardText()).length) await cardBtn('不让');
  // ── 达斯蒂被叫走（S7 的 s7.away）：卷帘、拦板，钱柜不进钱 ──
  await game((G) => G.game.provide('s7.away', (who) => who === 'dusty'));
  const b0 = await st('burger');
  await skipTo(9, 14);
  await step(1);
  await game((G) => G.host.play.teleport(-40.6, -16.0, 0));
  await step(1.5);
  await shot('closed-away');
  const b1 = await st('burger');
  log('away: open', b1.v.open, 'box', b0.v.box, '→', b1.v.box);
  await game((G) => G.game.provide('s7.away', () => false));

  // ── 收盘卡 ──
  await skipTo(9, 21.99);
  await step(2);
  await shot('settle');
  log('lastClose', await game((G) => G.s().lastClose));
  await dismiss();

  // ── 档位开满：汉堡车、饮料车的正午 / 黄昏 / 夜里 ──
  await game((G) => {
    for (const id of ['burger', 'drinks']) {
      const s = G.game.st('s9').stalls[id];
      s.tier = 6;
      s.owed = null;
      s.box = 0;
    }
  });
  await skipTo(10, 12.5);
  await dismiss();
  await game((G) => G.host.play.teleport(-40.6, -13.2, 0));
  await step(3);
  await shot('burger-t6-noon');
  await skipTo(10, 17.6);
  await step(1);
  await shot('burger-t6-dusk');
  await skipTo(10, 21);
  await step(2.5);
  await shot('burger-t6-night');
  await game((G) => G.host.play.teleport(50.5, -25.5, 0));
  await step(6);
  await shot('drinks-t6-night');
  await skipTo(11, 12.5);
  await dismiss();
  await step(1);
  await shot('drinks-t6-noon');
  await skipTo(11, 17.6);
  await step(1);
  await shot('drinks-t6-dusk');
};
