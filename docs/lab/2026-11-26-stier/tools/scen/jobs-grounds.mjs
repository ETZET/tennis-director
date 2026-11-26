// S1 顶岗 + S2 熟练（场地岗位，JOBS-A 第 2 版：只开红土）的试玩脚本：
//   开局 → 高峰（门外等的会员、乱的后场）→ 一班（拖、扫线、浇）→ 提前收班的结果卡 → 会员进场 → 熟练快进 → 下午高峰（全套工具再做一班，量时间）
//   → 带"教一个人"的结果卡 → 教人 → 第二天员工拖场 → 总监"接手" → 关着的三个岗位不触发。
//   PORT=5302 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-grounds.mjs ~/workspace/tennis-director-refs/stier/jobs-grounds/round-2
// 总监真的走、真的拿工具干活（play.tapWorld / pick / setUse）；只有"熟练到第 3 档"用调试事件快进。
// 门槛（不过就记 FAIL）：一班里在岗位上连按 30 下动作键，打开人物卡 0 次。
const S = (G) => {
  const s = G.host.play.state();
  const sh = window.__jobsGrounds.shift();
  return {
    at: [+s.x.toFixed(1), +s.z.toFixed(1)],
    held: s.held?.id ?? null,
    t: `${G.s().clock.day}d ${Math.floor(G.s().clock.minute / 60)}:${String(Math.floor(G.s().clock.minute % 60)).padStart(2, '0')}`,
    shift: sh ? Object.fromEntries(Object.entries(sh.dims).map(([k, v]) => [k, +v.toFixed(2)])) : null,
    cash: G.s().cash,
  };
};

const walk = async (game, sleep, pts) => {
  for (const [x, z] of pts) {
    await game((G, a) => G.host.play.tapWorld(a[0], a[1]), [x, z]);
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      if (!(await game((G) => G.host.play.pathLeft()))) break;
    }
  }
};

/** 收起没有按钮的通知卡（点卡本身） */
const closeCard = async (page) => {
  const c = page.locator('.kit-card').first();
  if (await c.count()) await c.click({ force: true });
};
const tapBtn = async (page, text) => {
  const b = page.locator('.kit-btn', { hasText: text }).first();
  if (await b.count()) {
    await b.click({ force: true });
    return true;
  }
  return false;
};

const minute = (game) => game((G) => G.s().clock.minute);
const waitCard = async (game, sleep) => {
  for (let i = 0; i < 80; i++) {
    if (await game(() => !!document.querySelector('.kit-card'))) return true;
    await sleep(250);
  }
  return false;
};
const cardOpen = (game) => game(() => !!document.querySelector('.pxs-shade:not([hidden]) .pxs-card'));

/** 红土一班：顺着底线拖两趟 → 扫后场的线 → 浇两趟。返回用了几游戏分钟 */
const clayShift = async ({ page, game, step, sleep, log, shot }, tag, mute = false) => {
  const mat = await game((G) => {
    const m = G.host.scene.getObjectByName('slot:drag-mat');
    return [m.position.x, m.position.z];
  });
  await walk(game, sleep, [[mat[0] - 1.6, mat[1]]]);
  await game((G) => G.host.play.pick());
  await step(0.6);
  const t0 = await minute(game);
  log(`${tag} 开工`, await game(S));
  await shot(`${tag}-start`);
  // 顺着底线拖（南北向）：拖垫拖在身后 1.75 米，两头走过头
  await walk(game, sleep, [
    [26.6, 17.3],
    [26.6, 33.0],
    [29.0, 33.0],
    [29.0, 17.3],
    [31.2, 17.3],
    [31.2, 33.0],
  ]);
  log(`${tag} 拖完`, await game(S));
  await shot(`${tag}-dragged`);
  if (mute) {
    // 门槛：一班里在岗位上（拖着垫子走到场边，挨着近场的观众）连按 30 下动作键，打开人物卡 0 次
    await walk(game, sleep, [[25.5, 32.8]]);
    let opened = 0;
    for (let i = 0; i < 30; i++) {
      await game((G) => G.host.play.setUse(true));
      await sleep(50);
      await game((G) => G.host.play.setUse(false));
      await sleep(50);
      if (await cardOpen(game)) {
        opened++;
        await page.keyboard.press('Escape');
      }
    }
    log(opened === 0 ? 'PASS 连按 30 下没开人物卡' : `FAIL 连按 30 下开了 ${opened} 次人物卡`);
  }
  await game((G) => G.host.play.pick());
  await step(0.4);
  // 扫线刷：后场的底线、四条边线那一截
  const brush = await game((G) => {
    const b = G.host.scene.getObjectByName('slot:line-brush');
    return [b.position.x, b.position.z];
  });
  await walk(game, sleep, [brush]);
  await game((G) => G.host.play.pick());
  await step(0.4);
  await walk(game, sleep, [
    [28.9, 18.6],
    [28.9, 31.3],
    [29.6, 30.5],
    [25.0, 30.5],
    [25.0, 29.1],
    [29.6, 29.1],
    [29.6, 20.9],
    [25.0, 20.9],
    [25.0, 19.5],
    [29.6, 19.5],
  ]);
  log(`${tag} 扫完线`, await game(S));
  await game((G) => G.host.play.pick());
  await step(0.4);
  if (!(await game(() => window.__jobsGrounds.shift()))) return (await minute(game)) - t0;
  // 水管：喷头挂在卷盘下面
  const noz = await game((G) => {
    const reel = G.host.scene.getObjectByName('slot:hose-reel');
    const p = reel.userData.nozzle.getWorldPosition(reel.position.clone());
    return [p.x, p.z];
  });
  await walk(game, sleep, [noz]);
  await game((G) => G.host.play.pick());
  await step(0.4);
  // 顺着底线里一米走一趟（喷头落点在身前 2 米，一趟盖 2.6 米宽）
  await walk(game, sleep, [[28.0, 18.6]]);
  await game((G) => G.host.play.setUse(true));
  await walk(game, sleep, [[28.0, 30.8]]);
  await game((G) => G.host.play.setUse(false));
  await step(1.2);
  await game((G) => G.host.play.pick());
  log(`${tag} 浇完`, await game(S));
  return (await minute(game)) - t0;
};

export default async (api) => {
  const { page, shot, game, step, log, sleep } = api;
  log('开局', await game(S), await game(() => window.__jobsGrounds.mem.clay));
  await shot('start');

  // ── 红土：早高峰（6:00–8:00）。约场的两个会员在远场东门外等，头上一个"等" ──
  await game((G) => G.host.play.teleport(31.5, 21.5, -1.5));
  await step(3);
  log('到红土', await game(S), await game(() => window.__jobsGrounds.probe('clay')));
  await shot('clay-rush-waiting');

  const used1 = await clayShift(api, 'clay1');
  await waitCard(game, sleep);
  log('第一班', `${used1} 游戏分钟`, await game((G) => G.s().f.s1.history.slice(-1)));
  await shot('clay1-result-card');
  await page.waitForTimeout(900);
  if (!(await tapBtn(page, '好'))) await closeCard(page);
  await step(5);
  log('会员进场', await game(() => window.__jobsGrounds.mem.clay));
  await shot('clay1-members-play');

  // ── 熟练：快进到第 3 档，一路盖章 ──
  await game((G) => {
    for (const k of ['clay.drag', 'clay.line', 'clay.water'])
      for (let i = 0; i < 60; i++) G.emit({ f: 'core', type: 'chore', data: { kind: k, n: 1 } });
  });
  await step(1.2);
  await shot('clay-unlock-stamp');
  log('熟练', await game((G) => ({ tier: G.s().f.s2.tier, got: G.s().f.s2.got })));

  // ── 下午的高峰（16:00）：后场又乱了，喷灌自己转一阵；全套工具再做一班 ──
  await game((G) => G.hour(15.98));
  await game((G) => G.host.play.teleport(31.5, 21.5, -1.5));
  await step(3);
  await shot('clay2-rush-sprinkler');
  const used2 = await clayShift(api, 'clay2', true);
  await waitCard(game, sleep);
  log('第二班（全套工具）', `${used2} 游戏分钟`, await game((G) => G.s().f.s1.history.slice(-1)));
  await shot('clay2-card-train');
  await page.waitForTimeout(900);
  const trained = await tapBtn(page, '教一个人');
  await step(1.5);
  log('教人', trained, await game((G) => ({ staff: G.s().f.s2.staff, cash: G.s().cash })));
  await shot('clay-trained');

  // ── 收盘 → 第二天早上：员工拉着第二块拖垫在拖场（只拖、线盖着）──
  await game((G) => G.hour(21.97));
  await step(4);
  log('收盘', await game((G) => G.s().lastClose));
  await shot('day1-settle');
  await page.mouse.click(195, 420);
  await game((G) => {
    G.host.day.total = 24 + 6.1;
  });
  await game((G) => G.host.play.teleport(32.5, 25.5, -1.5));
  await step(14);
  log('第二天 员工', await game(S), await game(() => window.__jobsGrounds.mem.clay), await game(() => window.__jobsGrounds.probe('clay')));
  await shot('day2-staffer');
  // 总监接手：拿起拖垫 → 员工走开，这一班按总监干的算
  const used3 = await clayShift(api, 'day2-takeover');
  await waitCard(game, sleep);
  log('第二天 接手', `${used3} 游戏分钟`, await game((G) => G.s().f.s1.history.slice(-1)));
  await shot('day2-takeover-card');
  await page.waitForTimeout(900);
  if (!(await tapBtn(page, '好'))) await closeCard(page);

  // ── 第二天下午：总监不来，员工自己顶（只拖、线盖着；进账比总监少）──
  await game((G) => G.hour(15.95));
  await game((G) => G.host.play.teleport(33.8, 25.5, -1.5));
  await step(20);
  log('员工在拖', await game(() => window.__jobsGrounds.mem.clay), await game(() => window.__jobsGrounds.probe('clay')));
  await shot('day2-staffer-afternoon');
  await game((G) => G.hour(16.75));
  await step(2);
  log('员工那一班', await game((G) => G.s().today.filter((l) => l.key.startsWith('staff'))));

  // ── 关着的三个岗位：高峰不触发、没有"等"的标记 ──
  await game((G) => {
    G.host.day.total = 48 + 10.1;
  });
  await game((G) => G.host.play.teleport(50.4, -19.9, 0));
  await step(3);
  log('广场 10:06', await game(() => window.__jobsGrounds.mem.plaza), await game(() => !!window.__jobsGrounds.shift()));
  await game((G) => G.host.play.pick());
  await step(1.5);
  log('广场拿工具也不开班', await game(() => !!window.__jobsGrounds.shift()));
  await shot('plaza-closed');
  log('日志', await game((G) => G.s().log.slice(-14).map((l) => l.text)));
};
