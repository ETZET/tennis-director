// S9 合伙摊位：第一次入股 → 升级两次（画面前后对比）→ 钱柜积满 → 收钱 → 摊主被叫走时关门 → 收盘卡；再看正午、黄昏、夜里。
// 跑：PORT=5306 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/stalls.mjs ~/workspace/tennis-director-refs/stier/stalls/round-N
export default async ({ page, shot, game, step, log, sleep }) => {
  /** 跳到第 d 天 h 点：日钟一刻钟一刻钟往前推（游戏层每一步都 tick，跨 22:00 收盘） */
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
  /** 收盘卡、结果卡开着：点一下收起 */
  const dismiss = async () => {
    await page.evaluate(() => {
      for (const v of document.querySelectorAll('.kit-veil')) v.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
    await sleep(200);
  };
  const spot = (id) => game((G, id) => window.__stalls.spot(id), id);
  const go = async (x, z, wait = 1.2) => {
    await game((G, [x, z]) => G.host.play.teleport(x, z, Math.PI), [x, z]);
    await step(wait);
  };
  /** 按一下动作键（站在互动点上） */
  const use = async () => {
    await game((G) => G.host.play.setUse(true));
    await sleep(120);
    await game((G) => G.host.play.setUse(false));
    await sleep(700);
  };
  const pri = async () => {
    const b = await page.$('.kit-card .kit-btn.pri');
    if (!b) return false;
    await b.tap();
    await sleep(500);
    return true;
  };
  const st = (id) => game((G, id) => ({ v: window.__stalls.view(id), cash: G.s().cash, clock: G.s().clock, offer: window.__stalls.offer(id) }), id);

  // ── 第 1 天早上：走到咖啡车，斯凯 10 点前谈入股 ──
  await go(-37.7, -36.9, 5);
  let sp = await spot('coffee');
  log('coffee spot', sp);
  await go(sp.talk[0], sp.talk[1]);
  await shot('coffee-t0');
  await use();
  await shot('invest-card');
  log('invest card?', await pri());
  await sleep(600);
  await shot('invested-t1');
  log('after invest', await st('coffee'));

  // ── 汉堡拖车：达斯蒂要好感 ≥ 6；饮料车：温德尔要来过两天 ──
  await skipTo(1, 11.5);
  await go(-40.6, -21.9, 4);
  sp = await spot('burger');
  await go(sp.talk[0], sp.talk[1]);
  await use();
  await shot('burger-need');
  log('burger offer', await st('burger'));
  await dismiss();

  // ── 第 2 天：先收钱，再谈升级（新招牌）──
  await skipTo(2, 8);
  await dismiss();
  sp = await spot('coffee');
  await go(sp.talk[0], sp.talk[1], 3);
  await shot('day2-t1-before');
  await go(sp.box[0], sp.box[1] + 0.85);
  log('box before collect', await st('coffee'));
  await use();
  await sleep(300);
  await shot('collect-day2');
  await go(sp.talk[0], sp.talk[1]);
  await use();
  await shot('upgrade-card-sign');
  log('upgrade 1', await pri());
  await sleep(800);
  await shot('t2-sign');

  // ── 第 3 天：收钱、升级（串灯）──
  await skipTo(3, 8);
  await dismiss();
  await go(sp.box[0], sp.box[1] + 0.85);
  await use();
  await go(sp.talk[0], sp.talk[1]);
  await use();
  await shot('upgrade-card-lights');
  log('upgrade 2', await pri());
  await sleep(800);
  await shot('t3-lights');
  log('after 2 upgrades', await st('coffee'));

  // ── 几天不来：钱柜积满（第 6 天下午）──
  for (const d of [3, 4, 5]) {
    await skipTo(d, 23.5);
    await dismiss();
  }
  await skipTo(6, 13);
  await dismiss();
  await go(sp.box[0] + 0.3, sp.box[1] + 2.2, 2);
  await shot('box-full');
  log('full', await st('coffee'));
  await go(sp.box[0], sp.box[1] + 0.85);
  await use();
  await sleep(300);
  await shot('collect-full');
  log('collected', await game((G) => G.s().log.slice(-3)));

  // ── 斯凯被叫走（S7 还没有：模拟 s7.away）：摊位关门、钱柜不进钱 ──
  await game((G) => G.game.provide('s7.away', (who) => who === 'skye'));
  await step(1);
  const b0 = await st('coffee');
  await skipTo(6, 13.9);
  await step(1);
  await shot('closed-away');
  const b1 = await st('coffee');
  log('away: open', b1.v.open, 'box', b0.v.box, '→', b1.v.box, 'offer', b1.offer);
  await game((G) => G.game.provide('s7.away', () => false));

  // ── 收盘卡 ──
  await skipTo(6, 21.99);
  await step(2);
  await shot('settle');
  log('lastClose', await game((G) => G.s().lastClose));
  await dismiss();

  // ── 正午 / 黄昏 / 夜里：咖啡车（档位开满看全部物件）、饮料车；天气定成晴（自动天气可能抽到雨）──
  await game((G) => {
    G.host.day.setWeather('clear');
    G.game.st('s9').stalls.coffee.tier = 6;
    G.game.st('s9').stalls.drinks.tier = 6;
    G.game.st('s9').stalls.drinks.box = 300;
  });
  await skipTo(7, 12);
  await dismiss();
  await go(sp.talk[0] + 0.5, sp.talk[1] + 1.6, 2);
  await shot('coffee-t6-noon');
  await skipTo(7, 17.6);
  await step(1);
  await shot('coffee-t6-dusk');
  await skipTo(7, 21);
  await step(2.5);
  await shot('coffee-t6-night');
  await go(47.4, -30.4, 6);
  await shot('drinks-t6-night');
  await skipTo(8, 12);
  await dismiss();
  await step(1);
  await shot('drinks-t6-noon');
  await skipTo(8, 17.6);
  await step(1);
  await shot('drinks-t6-dusk');
};
