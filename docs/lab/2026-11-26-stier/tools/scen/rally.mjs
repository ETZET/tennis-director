// S8 听证会集结（RALLY）的场景脚本：PORT=5309 node ../stplay.mjs rally.mjs <输出目录> "http://localhost:5309/valley.html?gamereset=1"
// 走一遍：开局 → 第一天 20:00 灯一关、会员来找（接）→ 拿牌子、立牌子 → 镇上餐馆找人握手签名 → 请好感够的会员作证 → 报社登公告
// → 第 3 天 18:40 市政厅大厅坐满你认识的人 → 上讲台、作证的人站起来说话 → 结果卡 → 俱乐部的球场灯亮到几点。
// 路程用 play.teleport 快进（山谷大）；按钮照样点（卡片按钮、握手按住松开）。
export default async ({ page, shot, tap, hold, step, game, log, sleep }) => {
  const R = (fn, arg) =>
    page.evaluate(
      ([src, a]) => {
        // biome-ignore lint/security/noGlobalEval: 测试脚本
        const f = eval(`(${src})`);
        return f(window.__rally, window.__game, a);
      },
      [fn.toString(), arg],
    );
  const tele = (x, z) => game((G, p) => G.host.play.teleport(p[0], p[1]), [x, z]);
  const center = async (sel) => {
    const el = await page.$(sel);
    const b = el ? await el.boundingBox() : null;
    return b ? [b.x + b.width / 2, b.y + b.height / 2] : null;
  };
  const tapSel = async (sel) => {
    const c = await center(sel);
    if (c) await tap(c[0], c[1]);
    return !!c;
  };
  const use = async () => {
    await game((G) => G.host.play.setUse(true));
    await sleep(120);
    await game((G) => G.host.play.setUse(false));
  };
  const setHour = async (d, h) => {
    await game((G, a) => (G.host.day.total = (a[0] - 1) * 24 + a[1]), [d, h]);
    await sleep(800);
    // 跨过收盘：结算卡点掉
    for (let i = 0; i < 3 && (await center('.kit-sheet')); i++) {
      await tapSel('.kit-sheet');
      await sleep(300);
    }
  };

  await shot('start-clean');

  // ── 1. 第一天 20:00：灯一关，会员来找 ──
  await tele(-10, 33);
  await setHour(1, 19.8);
  await step(4);
  await shot('lights-on-1950');
  await step(10);
  log('offer', await R((r) => ({ phase: r.s().phase, asker: r.s().asker, lights: r.lights() })));
  await shot('offer');
  await tapSel('.kit-btn.pri');
  await sleep(600);
  await shot('accepted');
  log('start', await R((r) => ({ phase: r.s().phase, hearingDay: r.s().hearingDay, neighbors: r.s().neighbors })));
  await step(2.5);
  await shot('lights-off-2010');
  // 第二天白天去张罗（晚上太黑，截图看不清）
  await setHour(2, 9);
  await step(3);

  // ── 2. 牌子：大门口拿 5 块，立在俱乐部的牌位上 ──
  const depot = await R((r) => r.depot());
  await tele(depot[0] + 0.8, depot[2] + 1.2);
  await step(1.5);
  await shot('depot');
  await game((G) => G.host.play.pick());
  await step(1.2);
  log('held', await R((r) => r.s().held));
  const placeAll = async (ids, first) => {
    for (const id of ids) {
      const p = await R((r, _g, a) => r.slotAt(a), id);
      await tele(p[0] + 0.9, p[2] + 0.6);
      await step(1);
      if (id === first) await shot('slot-before');
      await game((G) => G.host.play.pick());
      await step(1.2);
      if (id === first) await shot('slot-after');
    }
  };
  await placeAll(['club.gate', 'club.plaza', 'club.food', 'club.pickle', 'club.courts'], 'club.plaza');
  log('placed club', await R((r) => ({ placed: r.s().placed, held: r.s().held })));
  // 手里空了：回大门口补 5 块，再去镇上
  await tele(depot[0] + 0.8, depot[2] + 1.2);
  await step(1);
  await game((G) => G.host.play.pick());
  await step(1.2);
  await shot('refill');
  await placeAll(['town.cityhall', 'town.paper', 'town.diner', 'town.sports', 'town.bank'], 'town.cityhall');
  await shot('signs-placed');
  log('placed', await R((r) => r.s().placed));

  // ── 3. 镇上：餐馆找人签名（握手：按住，松在金色里） ──
  const folk = await R((r) => r.folk());
  log('folk', folk);
  const diner = folk.filter((f) => f.id.startsWith('town:diner'));
  let gripShot = false;
  // 站到他跟前（talk 的点就是总监该站的地方）
  const grip = async (ms, shotName) => {
    const btn = await center('.s8-grip .btn');
    if (!btn) return false;
    await page.mouse.move(btn[0], btn[1]);
    const t0 = Date.now();
    await page.mouse.down();
    if (shotName) {
      await sleep(Math.max(0, ms - 420));
      await shot(shotName);
    }
    await sleep(Math.max(0, ms - (Date.now() - t0)));
    await page.mouse.up();
    return true;
  };
  for (const [i, f] of [...diner, ...folk.filter((x) => x.id.startsWith('town:paper'))].entries()) {
    await tele(f.at[0], f.at[1]);
    await step(1);
    await use();
    await sleep(500);
    if (i === 0) await shot('grip');
    // 金色那段正中 = 0.7 × 1.25 秒；第 3 个故意握软
    const ok = await grip(i === 2 ? 350 : 875, i === 0 ? 'grip-holding' : null);
    if (!ok) {
      log('no grip widget for', f.id);
      continue;
    }
    await sleep(700);
    if (i === 0) await shot('signed');
    if (i === 2) await shot('soft');
    await step(1.2);
  }
  log('signed', await R((r) => ({ signed: r.s().signed, refused: r.s().refused })));

  // ── 4. 报社登公告（整版） ──
  const nd = await R((r) => r.notice());
  await tele(nd[0], nd[1] + 1);
  await step(1.2);
  await use();
  await sleep(600);
  await shot('notice-card');
  await tapSel('.kit-btn.pri');
  await sleep(800);
  log('notice', await R((r, g) => ({ notice: r.s().notice, cash: g.s().cash })));

  // ── 5. 回俱乐部：找会员签名、请好感够的人作证 ──
  await tele(-17, 18);
  await step(3);
  // 俱乐部里身边头上有 ! 的人（演员表对上的，不含孩子）
  const near = (await R((r) => r.asks())).filter((a) => !a.id.startsWith('town:'));
  log('club asks', near.map((a) => [a.id, a.mode, a.name]));
  const members = near.slice(0, 8);
  // 试玩捷径：把前三个人的好感调到 7.5（正常玩法靠聊天、请客、S7 陪他做事攒）
  for (const m of members.slice(0, 3))
    await game((G, id) => G.host.cast.nudge(id, 7.5 - G.host.cast.favor(id), '（试玩：好感调到 7.5）'), m.id);
  await step(1);
  for (const [k, m] of members.entries()) {
    const a = (await R((r) => r.asks())).find((x) => x.id === m.id);
    if (!a) {
      log('no ask for', m.id);
      continue;
    }
    await tele(a.at[0] + 0.8, a.at[2] + 0.5);
    await step(0.6);
    await use();
    await sleep(500);
    if (a.mode === 'sign') {
      await grip(875, null);
      await sleep(900);
      await step(0.8);
      if (k < 3) {
        await use();
        await sleep(500);
      }
    }
    if (await center('.kit-card')) {
      if (k === 0) await shot('pledge-card');
      await tapSel('.kit-btn.pri');
      await sleep(700);
    }
  }
  await shot('club-progress');
  log('pledged', await R((r) => r.s().pledged));

  // ── 6. 听证会那晚：第 3 天 18:40，市政厅大厅 ──
  const hs = await R((r) => r.s().hearingDay);
  await setHour(hs, 18.6);
  await step(3);
  const hall = await R((r) => r.hall());
  await tele(hall.origin[0] + 8, hall.origin[1] + 10.6);
  await step(3);
  await shot('hall-full');
  log('seats', await R((r) => r.seats()?.friends.length ?? 0), await R((r) => r.seats()?.neighbors.length ?? 0));
  await tele(hall.podium[0], hall.podium[1] + 0.4);
  await step(1);
  await use();
  await sleep(1800);
  await shot('hearing-pitch');
  await sleep(2200);
  await shot('testify');
  // 等结果卡
  for (let i = 0; i < 30 && !(await center('.kit-card')); i++) await sleep(500);
  await shot('result');
  log('result', await R((r) => r.s().result), await R((r) => r.until()));
  await tapSel('.kit-btn.pri');
  await sleep(700);
  await shot('stamp');

  // ── 7. 俱乐部的灯：21:30 亮着吗 ──
  await setHour(hs, 20.5);
  await tele(-10, 33);
  await step(4);
  await shot('club-2030');
  log('lights 20:30', await R((r) => r.lights()), await R((r) => r.until()));
  await setHour(hs, 21.6);
  await step(4);
  await shot('club-2136');
  log('lights 21:36', await R((r) => r.lights()));
};
