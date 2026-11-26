// S1 顶岗 + S2 熟练（场地四个岗位，JOBS-A）的试玩脚本：红土从开局走到 高峰 → 一班 → 结果卡 → 熟练解锁 → 教出员工 → 第二天员工在岗；
// 再看一眼另外三个岗位（青训场、中心球场、广场）能不能开一班、收班。
//   PORT=5302 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-grounds.mjs ~/workspace/tennis-director-refs/stier/jobs-grounds/round-1
// 总监真的走、真的拿工具干活（play.tapWorld / pick / setUse）；只有"熟练到第 3 档"用调试事件快进（60 趟拖场要好几天）。
const S = (G) => {
  const s = G.host.play.state();
  const j = window.__jobsGrounds;
  const sh = j.shift();
  return {
    at: [+s.x.toFixed(1), +s.z.toFixed(1)],
    held: s.held?.id ?? null,
    t: `${G.s().clock.day}d ${Math.floor(G.s().clock.minute / 60)}:${String(Math.floor(G.s().clock.minute % 60)).padStart(2, '0')}`,
    shift: sh ? { post: sh.post, dims: Object.fromEntries(Object.entries(sh.dims).map(([k, v]) => [k, +v.toFixed(2)])) } : null,
    count: G.s().f.s2.count,
    cash: G.s().cash,
  };
};

const walk = async (game, sleep, pts) => {
  for (const [x, z] of pts) {
    await game((G, a) => G.host.play.tapWorld(a[0], a[1]), [x, z]);
    for (let i = 0; i < 50; i++) {
      await sleep(300);
      if (!(await game((G) => G.host.play.pathLeft()))) break;
    }
  }
};

const tapBtn = async (page, text) => {
  const b = page.locator('.kit-btn', { hasText: text }).first();
  if (await b.count()) {
    await b.dispatchEvent('pointerup');
    return true;
  }
  return false;
};

export default async ({ page, shot, game, step, log, sleep }) => {
  log('开局', await game(S));
  await shot('start');

  // ── 红土：早高峰（6:00–8:00）。约场的两个会员在远场东门外等 ──
  await game((G) => G.host.play.teleport(31.5, 21.5, -1.5));
  await step(3);
  log('到红土', await game(S), await game(() => window.__jobsGrounds.mem.clay));
  await shot('clay-rush-waiting');

  // 拿起拖垫 = 开一班
  await walk(game, sleep, [[24.2, 26]]);
  await game((G) => G.host.play.pick());
  await step(1.2);
  log('开工', await game(S));
  await shot('clay-shift-start');

  // 东边后场（底线里 3.5 米到底线外）拖六道（拖垫拖在身后 1.75 米：两头要走过头）
  await walk(game, sleep, [
    [24.0, 19.7],
    [33.0, 19.7],
    [33.0, 21.9],
    [23.8, 21.9],
    [23.8, 24.1],
    [33.0, 24.1],
  ]);
  await shot('clay-dragging');
  await walk(game, sleep, [
    [33.0, 26.3],
    [23.8, 26.3],
    [23.8, 28.5],
    [33.0, 28.5],
    [33.0, 30.6],
    [23.8, 30.6],
  ]);
  log('拖完', await game(S));
  await game((G) => G.host.play.pick());
  await step(0.8);

  // 扫线刷：拖垫把线盖了，沿线推一遍
  await walk(game, sleep, [[28.2, 23.8]]);
  await game((G) => G.host.play.pick());
  await step(0.8);
  await walk(game, sleep, [
    [28.9, 18.6],
    [28.9, 31.3],
    [29.6, 30.5],
    [24.6, 30.5],
    [24.6, 29.1],
    [29.6, 29.1],
    [29.6, 20.9],
    [24.6, 20.9],
    [24.6, 19.5],
    [29.6, 19.5],
  ]);
  log('扫完线', await game(S));
  await shot('clay-lines');
  await game((G) => G.host.play.pick());
  await step(0.8);

  // 水管：按住浇水走三趟
  const noz = await game((G) => {
    const r = G.host.region('clubclay').region;
    const reel = r.root.getObjectByName('slot:hose-reel');
    const p = reel.userData.nozzle.getWorldPosition(reel.position.clone());
    return [p.x, p.z];
  });
  await walk(game, sleep, [noz]);
  await game((G) => G.host.play.pick());
  await step(0.8);
  await walk(game, sleep, [[30.0, 20.4]]);
  await game((G) => G.host.play.setUse(true));
  await walk(game, sleep, [
    [22.0, 20.4],
    [22.0, 24.6],
    [30.0, 24.6],
    [30.0, 28.8],
  ]);
  await game((G) => G.host.play.setUse(false));
  await step(1.5);
  // 水管随手放下（喷头挂回卷盘下面）
  await game((G) => G.host.play.pick());
  log('浇完', await game(S), await game((G) => G.s().f.s1.history));
  await shot('clay-result-card');
  await tapBtn(page, '好');
  await page.mouse.click(195, 300);
  await step(5);
  log('会员进场', await game(() => window.__jobsGrounds.mem.clay));
  await shot('clay-members-play');

  // ── 熟练：快进到第 3 档（60 趟），一路盖章 ──
  await game((G) => {
    for (let i = 0; i < 60; i++) G.emit({ f: 'core', type: 'chore', data: { kind: 'clay.drag', n: 1 } });
  });
  await step(0.6);
  await shot('clay-unlock-stamp');
  log('熟练', await game((G) => ({ tier: G.s().f.s2.tier, got: G.s().f.s2.got })));

  // ── 下午的高峰（16:00）：又是"刚打完一场"，喷灌自己转一阵；宽拖垫、拖得更快 ──
  await game((G) => G.hour(15.98));
  await game((G) => G.host.play.teleport(31.5, 21.5, -1.5));
  await step(4);
  await shot('clay-rush2-sprinkler');
  await walk(game, sleep, [[30.6, 28.8]]);
  const mat = await game((G) => {
    const m = G.host.scene.getObjectByName('slot:drag-mat');
    return [m.position.x, m.position.z];
  });
  await walk(game, sleep, [[mat[0] - 1.6, mat[1]]]);
  await game((G) => G.host.play.pick());
  await step(1);
  log('第二班', await game(S), mat);
  await walk(game, sleep, [
    [33.0, 20.2],
    [19.8, 20.2],
    [19.8, 23.2],
    [33.0, 23.2],
  ]);
  await shot('clay-wide-mat');
  // 到点收班（快进）：结果卡上多一个"教一个人"
  await game((G) => G.hour(19.2));
  await step(1.5);
  log('第二班收班', await game((G) => G.s().f.s1.history.slice(-1)));
  await shot('clay-card-train');
  const trained = await tapBtn(page, '教一个人');
  await step(1.2);
  log('教人', trained, await game((G) => ({ staff: G.s().f.s2.staff, cash: G.s().cash })));
  await shot('clay-trained-stamp');

  // 拖垫放下（空手去别处）
  await game((G) => G.host.play.pick());
  await step(0.8);
  // ── 收盘 → 第二天早上：员工拉着第二块拖垫在拖场 ──
  await game((G) => G.hour(21.97));
  await step(4);
  log('收盘', await game((G) => G.s().lastClose));
  await shot('day1-settle');
  await page.mouse.click(195, 420);
  await game((G) => {
    G.host.day.total = 24 + 6.2;
  });
  await game((G) => G.host.play.teleport(32.5, 23.5, -1.5));
  await step(8);
  log('第二天', await game(S), await game(() => window.__jobsGrounds.mem.clay));
  await shot('day2-staffer');

  // ── 另外三个岗位：各走过去拿工具开一班，快进到点收班 ──
  const other = async (name, h, at, end) => {
    await game((G, a) => G.hour(a), h);
    await game((G, a) => G.host.play.teleport(a[0], a[1], 0), at);
    await step(3);
    await game((G) => G.host.play.pick());
    await step(1.5);
    log(name, await game(S), await game((G, p) => window.__jobsGrounds.probe(p), name));
    await shot(`${name}-shift`);
    await game((G, a) => G.hour(a), end);
    await step(1.5);
    log(`${name} 收班`, await game((G) => G.s().f.s1.history.slice(-1)));
    await shot(`${name}-card`);
    await tapBtn(page, '好');
    await page.mouse.click(195, 300);
    await step(0.5);
    // 工具放回去（还站在拿的地方：保洁车 / 工具架；捡球器就放在脚边）
    await game((G) => G.host.play.pick());
    await step(1.2);
  };
  // 广场（10:00–11:30）：保洁车上拿工具
  await other('plaza', 10.05, [50.4, -19.9], 11.7);
  // 青训场（15:30–17:30）：捡球器
  await other('courts', 15.55, [-22.6, 12.4], 17.6);
  // 中心球场（17:00–19:00）：工具角的划线车
  await other('stadium', 17.7, [-19.2, -12.2], 19.8);
  log('日志', await game((G) => G.s().log.slice(-12).map((l) => l.text)));
};
