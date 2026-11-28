// S5 场地巡查的场景脚本（tools/stplay.mjs 跑，PORT=5323）。review-3 版：
//   一、手指门槛（不传送，全用真触摸：点一下 = playwright 的 touchscreen.tap；按住 = CDP 的 touchStart / Move / End）：
//       从开局点地面走到老场地经理跟前、点他头上的 "!"（他讲三句、交平板）→ 点地面走到最近那组 → 点人 → 圆环里"查平板" → 平板 + 提醒单。
//       量：从开局到第一张平板的秒数；在场边点人 → 圆环 → 查平板 10 次拿到平板几次；拿着平板连按动作键 30 下误开人物卡几次；
//       一张单从看见到开完点了几下（圆环这条路、手里拿着平板这条路各一张）。
//   二、故事（可以用调试钩子传送、跳时间）：开错一单（点平板上别人那一排）→ 打一分时圆环里"等一分"（等完平板自己递上来）→
//       有人排队的那组放过 → 收盘 → 第二天（来访）→ 第 3 阶段的平板（鞋、会籍、狗）。
// 跑：PORT=5323 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/patrol.mjs ~/workspace/tennis-director-refs/stier/patrol/r3
export default async ({ page, shot, step, game, log, sleep, W, H }) => {
  const P = (fn, arg) => game(fn, arg);
  let cdp;
  let taps = 0;
  /** 真触摸：点一下 = touchscreen.tap；按住 = CDP */
  const touch = async (x, y, ms = 0) => {
    taps++;
    if (ms <= 120) {
      await page.touchscreen.tap(x, y);
      return;
    }
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    for (let i = 0; i < Math.floor(ms / 50); i++) {
      await sleep(50);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const rect = (sel) =>
    page.evaluate((s) => {
      const els = [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width > 0);
      const e = els[els.length - 1];
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    }, sel);
  const tapEl = async (sel) => {
    const r = await rect(sel);
    if (!r) {
      log('no element', sel);
      return false;
    }
    await touch(r.x, r.y);
    return true;
  };
  const tabletOpen = () => P(() => window.__patrol.tablet());
  const waitFor = async (fn, arg, sec) => {
    for (let i = 0; i < sec * 5; i++) {
      if (await P(fn, arg)) return true;
      await sleep(200);
    }
    return false;
  };
  const waitTablet = async (sec = 25) => {
    const ok = await waitFor(() => !!window.__patrol.tablet(), null, sec);
    if (ok) await sleep(650); // 提醒单递上来的动画走完再点
    return ok;
  };
  const personCardOpen = () =>
    page.evaluate(() => [...document.querySelectorAll('.pxc-row, .pxc-acts')].some((e) => e.offsetParent !== null));
  const truthAll = () =>
    P(() => Object.fromEntries(['clay', 'member', 'pickle'].map((g) => [g, window.__patrol.truth(g)])));
  const screenOf = (id) => P((_, i) => window.__patrol.screenOf(i), id);
  const headOf = (id) =>
    P((G, i) => {
      const o = G.host.cast.objOf(i);
      if (!o) return null;
      const v = o.getWorldPosition(o.position.clone());
      v.y += 2.1;
      return G.host.play.project(v, innerWidth, innerHeight);
    }, id);
  const onScreen = (p) => p && p.x > 16 && p.x < W - 16 && p.y > 120 && p.y < H - 160;
  const groups = () => P(() => window.__patrol.groups());
  /** 跳到今天（或明天）的 h 点：一刻钟一步推日钟（收盘、天亮照常走） */
  const skipTo = (h) =>
    P((G, hh) => {
      const D = G.host.day;
      const d0 = Math.floor(D.total / 24);
      const target = d0 * 24 + hh;
      let t = D.total;
      while (t < target - 1e-6) {
        t = Math.min(target, t + 0.25);
        D.total = t;
        const dd = Math.floor(t / 24) + 1;
        G.game.setClock(dd, (t - (dd - 1) * 24) * 60);
      }
    }, h);
  const verdict = (gid) => P((_, g) => window.__patrol.state().groups[g]?.verdict ?? null, gid);
  /** 点地面往 p（屏幕坐标，可以在画面外）那边走一段 */
  const walkToward = async (p) => {
    const cx = W / 2;
    const cy = H / 2;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const k = Math.min(1, (W / 2 - 40) / Math.max(1, Math.abs(dx)), (H / 2 - 170) / Math.max(1, Math.abs(dy)));
    await touch(cx + dx * k, cy + dy * k);
  };
  const ringOpt = (id) => rect(`.k2-ring .opt[data-id="${id}"]`);
  /** 点人 → 等圆环 → 点圆环里的那一格（id 不给 = 查平板 / 现在查那一格） */
  const ringPick = async (who, id = 's5:check') => {
    const p = await screenOf(who);
    if (!onScreen(p)) return false;
    await touch(p.x, p.y);
    for (let i = 0; i < 10; i++) {
      await sleep(150);
      const r = await ringOpt(id);
      if (r) {
        await sleep(250);
        const r2 = (await ringOpt(id)) ?? r;
        await touch(r2.x, r2.y);
        return true;
      }
    }
    return false;
  };
  const closeTablet = async () => {
    await tapEl('.s5t-btns .k2c-x');
    await sleep(500);
  };
  /** 提醒单上勾一项（id = 违规） */
  const tick = (v) => tapEl(`.s5t-paper .k2c-check[data-id="${v}"]`);
  const submit = () => tapEl('.s5t-btns .k2c-ok');
  const nearest = async (skipDone = true) => {
    let best = null;
    for (const g of await groups()) {
      if (skipDone && (await verdict(g.gid))) continue;
      for (const m of g.members) {
        const p = await screenOf(m.id);
        if (onScreen(p) && (!best || m.d < best.d)) best = { gid: g.gid, id: m.id, d: m.d, p };
      }
    }
    return best;
  };

  await P((G) => G.host.day.setWeather?.('clear'));
  await P((G) => G.hour(9));
  await step(1.5);
  // ════ 一、手指门槛（SKIP_GATE=1 跳过） ════
  if (!process.env.SKIP_GATE) {
    await shot('start');
    const t0 = Date.now();
    // 1. 走到老场地经理跟前（点地面），点他头上的 "!"
    const briefer = await P(() => window.__patrol.briefer());
    log('briefer', briefer, await P((G) => G.integ?.().visits));
    let tB = null;
    taps = 0;
    for (let k = 0; k < 30 && !(await P(() => window.__patrol.briefed())); k++) {
      const h = await headOf(briefer);
      if (!h) break;
      const d = await P((G, i) => {
        const o = G.host.cast.objOf(i);
        const v = o.getWorldPosition(o.position.clone());
        const p = G.host.director.position;
        return Math.hypot(v.x - p.x, v.z - p.z);
      }, briefer);
      if (onScreen(h) && d < 12) {
        await touch(h.x, h.y);
        await sleep(600);
        if (await P(() => window.__patrol.briefed())) tB = (Date.now() - t0) / 1000;
      } else {
        await walkToward(h);
        await sleep(1600);
      }
    }
    if (tB == null && (await P(() => window.__patrol.briefed()))) tB = (Date.now() - t0) / 1000;
    log('GATE briefing: taps', taps, 'seconds', tB, 'briefed', await P(() => window.__patrol.briefed()));
    await sleep(1400);
    await shot('brief-line1');
    await sleep(3100);
    await shot('brief-line2');
    await sleep(3400);
    await shot('brief-line3');
    await sleep(1500);
    log('tablet stowed after briefing (hand empty)', !(await P(() => window.__patrol.out())));
    // 2. 走到最近那组（点地面），点人 → 圆环 → 查平板
    let entry = null;
    for (let k = 0; k < 40 && !entry; k++) {
      if (await tabletOpen()) {
        entry = (Date.now() - t0) / 1000;
        break;
      }
      const job = await P(() => window.__patrol.job());
      const t = await nearest();
      if (t && !job) {
        const ok = await ringPick(t.id);
        log('gate ring', t.gid, t.id, ok);
        if (ok && (await waitTablet(20))) {
          entry = (Date.now() - t0) / 1000;
          break;
        }
      } else if (!t && !job) {
        // 画面里没人：往最近一组的人那边走
        let far = null;
        for (const g of await groups())
          for (const m of g.members) if (!far || m.d < far.d) far = { id: m.id, d: m.d, gid: g.gid };
        if (far) await walkToward(await screenOf(far.id));
        else await walkToward({ x: W * 0.2, y: H * 0.9 });
      }
      await sleep(1400);
    }
    log('GATE entry seconds (start → first tablet, incl. briefing)', entry);
    await shot('gate-first-tablet');
    await closeTablet();

    // 3. 在场边：点人 → 圆环 → 查平板，10 次
    let hits = 0;
    const trace = [];
    for (let k = 0; k < 10; k++) {
      const t = await nearest();
      if (!t) {
        trace.push('none');
        await sleep(800);
        continue;
      }
      const ok = (await ringPick(t.id)) && (await waitTablet(18));
      trace.push(`${ok ? 'ok' : 'miss'}:${t.id}`);
      if (ok) {
        hits++;
        await closeTablet();
      } else {
        await touch(W / 2, 140); // 收掉圆环
        await sleep(500);
      }
    }
    log('GATE person → ring → tablet', `${hits}/10`, trace);

    // 4. 一张单点了几下（圆环这条路）：看见头上的平板图标 → 点人 → 查平板 → 勾 → 交单
    const ringTicket = async () => {
      for (const g of await groups()) {
        if (await verdict(g.gid)) continue;
        for (const m of g.members) {
          const tv = await P((_, a) => window.__patrol.truthOf(a[0], a[1]), [g.gid, m.id]);
          const p = await screenOf(m.id);
          if (!onScreen(p)) continue;
          taps = 0;
          if (!(await ringPick(m.id))) continue;
          if (!(await waitTablet(20))) {
            log('ring ticket: no tablet', m.id);
            return null;
          }
          await shot('ticket-ring-tablet');
          const st = await stance();
          const v = tv[0];
          if (v && st.includes(v)) await tick(v);
          await sleep(200);
          await shot('ticket-ring-ticked');
          await submit();
          await sleep(500);
          return { gid: g.gid, who: m.id, v: v ?? 'pass', taps, verdict: await verdict(g.gid) };
        }
      }
      return null;
    };
    /** 提醒单上现在能勾哪几项 */
    const stance = () =>
      page.evaluate(() => [...document.querySelectorAll('.s5t-paper .k2c-check')].map((e) => e.dataset.id));
    const r1 = await ringTicket();
    log('GATE taps per ticket (ring path: person → 查平板 → tick → submit)', r1?.taps, r1);
    await sleep(1200);
    await shot('ticket-said');
    await sleep(1800);

    // 5. 平板从背包里拿出来（手里的工具）；走到下一组（点地面 / 点画面边的指针，不传送），点组里的人 = 直接查（不出圆环）
    await tapEl('.pxh-btn[data-id="__bag"]');
    await sleep(500);
    await shot('bag');
    await tapEl('.pxh-bag .book[data-id="s5:tablet"]');
    await sleep(600);
    log('tablet out from bag', await P(() => window.__patrol.out()));
    await shot('tablet-in-hand-pointers');
    let there = null;
    for (let k = 0; k < 40 && !there; k++) {
      const t = await nearest();
      if (t && t.d < 14) {
        there = t;
        break;
      }
      if (await P(() => window.__patrol.job())) {
        await sleep(800);
        continue;
      }
      const ptr = await P(() =>
        ['clay', 'member', 'pickle'].map((g) => [g, window.__patrol.pointer(g)]).filter((x) => x[1]),
      );
      if (ptr.length && k % 3 === 0) await touch(ptr[0][1].x, ptr[0][1].y);
      else {
        let far = null;
        for (const g of await groups()) {
          if (await verdict(g.gid)) continue;
          for (const m of g.members) if (!far || m.d < far.d) far = { id: m.id, d: m.d };
        }
        if (far) await walkToward(await screenOf(far.id));
      }
      await sleep(1600);
    }
    log('walked to next group', there?.gid, there?.id);
    // 6. 手里拿着平板这条路：点人（直接查）→ 勾 → 交单（先 ✕ 一次，站在这组旁边，给动作键那一项用）
    let r2 = null;
    let wrong = 0;
    let opened = 0;
    if (there) {
      await touch(there.p.x, there.p.y);
      if (await waitTablet(25)) await closeTablet();
      // 7. 拿着平板连按动作键 30 下：误开人物卡几次（动作键在组里的人旁边 = 查平板）
      log('GATE use label next to the group', await P((G) => G.host.play.ui().use ?? null));
      for (let k = 0; k < 30; k++) {
        const r = await rect('.pxh-use');
        if (r) await touch(r.x, r.y, 60);
        await sleep(160);
        if (await tabletOpen()) {
          opened++;
          await sleep(300);
          await closeTablet();
        }
        if (await personCardOpen()) {
          wrong++;
          await touch(W / 2, 120);
          await sleep(300);
        }
      }
      log('GATE 30 action presses with tablet → person card', wrong, 'tablet opened', opened);
      for (let k = 0; k < 3 && !r2; k++) {
        let t = await nearest();
        if (!t) break;
        // 挑身上有事的那个人（看见他头上的平板图标、平板上对得出来）；不在画面里就先点地面往他那边走（走路不算在这张单里）
        for (let w = 0; w < 10; w++) {
          let cand = null;
          for (const g of await groups()) {
            if (await verdict(g.gid)) continue;
            for (const m of g.members) {
              const tv0 = await P((_, a) => window.__patrol.truthOf(a[0], a[1]), [g.gid, m.id]);
              if (tv0.length) cand = { gid: g.gid, id: m.id, d: m.d, p: await screenOf(m.id) };
            }
          }
          if (!cand) break;
          if (onScreen(cand.p) && cand.d < 9) {
            t = cand;
            break;
          }
          await walkToward(cand.p);
          await sleep(1500);
        }
        const tv = await P((_, a) => window.__patrol.truthOf(a[0], a[1]), [t.gid, t.id]);
        taps = 0;
        await touch(t.p.x, t.p.y);
        if (!(await waitTablet(20))) continue;
        if (tv[0] && (await stance()).includes(tv[0])) await tick(tv[0]);
        await submit();
        await sleep(500);
        r2 = { gid: t.gid, who: t.id, v: tv[0] ?? 'pass', taps, verdict: await verdict(t.gid) };
      }
    }
    log('GATE taps per ticket (tablet in hand: person → tick → submit)', r2?.taps, r2);
    await sleep(1500);
    await shot('ticket2-said');
    // 收起平板
    await tapEl('.pxh-btn[data-id="__bag"]');
    await sleep(400);
    await tapEl('.pxh-bag .book[data-id="s5:tablet"]');
    await sleep(400);
  } else {
    await P((G) => {
      G.game.st('s5').briefed = 1;
    });
    await sleep(1200);
  }

  // ════ 二、故事（可以传送、跳时间）：新的一天，三组都没查过 ════
  await P((G) => G.host.play.teleport(56, 0, 0));
  await skipTo(22.05);
  await sleep(800);
  await touch(W / 2, 200);
  await sleep(400);
  await skipTo(24 + 9.5);
  await step(2);
  const SIDE = { clay: { z: 35.6, x: [3, 31] }, member: { z: 18.6, x: [-31, -3] }, pickle: { z: 6.0, x: [38, 50] } };
  const goto1 = async (gid, who) => {
    const side = SIDE[gid];
    const lx = await P(
      (G, a) => {
        const id = a[1] ?? window.__patrol.groups().find((x) => x.gid === a[0])?.members[0]?.id;
        const o = id ? G.host.cast.objOf(id) : null;
        return o ? o.getWorldPosition(o.position.clone()).x : null;
      },
      [gid, who ?? null],
    );
    const x = Math.max(side.x[0], Math.min(side.x[1], lx ?? (side.x[0] + side.x[1]) / 2));
    await P((G, s) => G.host.play.teleport(s[0], s[1], 0), [x, side.z]);
    await step(2.5);
  };
  const goto = async (gid, who) => {
    await goto1(gid, who);
    await goto1(gid, who);
  };
  const ringOrHook = async (gid, who, id = 's5:check') => {
    if (await ringPick(who, id)) return true;
    log('ring not reachable, hook', gid, who);
    await P((_, a) => window.__patrol.check(a[0], a[1], a[2]), [gid, who, id === 's5:check']);
    return true;
  };
  const t1 = await truthAll();
  log('plan day', t1);
  const free = [];
  for (const g of ['clay', 'member', 'pickle']) if (!(await verdict(g))) free.push(g);
  log('groups without verdict', free);

  // 1. 开错一单：平板上点别人那一排（单子抬头换名字），勾一项他身上没有的
  const fakeG = free.find((g) => !(t1[g] ?? []).includes('nobook')) ?? free[0];
  if (fakeG) {
    await goto(fakeG);
    const ms = (await groups()).find((g) => g.gid === fakeG)?.members.map((m) => m.id) ?? [];
    log('fake', fakeG, ms);
    await goto(fakeG, ms[0]);
    await ringOrHook(fakeG, ms[0]);
    if (await waitTablet(30)) {
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll('.s5t-p')].map((r) => {
          const b = r.getBoundingClientRect();
          return { id: r.dataset.id, x: b.x + b.width / 2, y: b.y + b.height / 2, h: Math.round(b.height) };
        }),
      );
      const cells = await page.evaluate(() =>
        [...document.querySelectorAll('.s5t-p .cells canvas, .s5t-p > canvas')].map((c) =>
          Math.round(c.getBoundingClientRect().height),
        ),
      );
      log('tablet rows', rows.length, 'row heights', rows.map((r) => r.h), 'cell/face px', [...new Set(cells)]);
      const checks = await page.evaluate(() =>
        [...document.querySelectorAll('.s5t-paper .k2c-check')].map((r) => Math.round(r.getBoundingClientRect().height)),
      );
      log('ticket check row heights', checks);
      const other = rows.find((r) => r.id !== ms[0]) ?? rows[0];
      await touch(other.x, other.y);
      await sleep(400);
      const title = await page.evaluate(() => document.querySelector('.s5t-paper .k2c-title span')?.textContent);
      log('row tap → ticket title', title, 'tablet who', await tabletOpen());
      await shot('tablet-row-picked');
      const tv = await P((_, a) => window.__patrol.truthOf(a[0], a[1]), [fakeG, other.id]);
      const stance = await page.evaluate(() =>
        [...document.querySelectorAll('.s5t-paper .k2c-check')].map((e) => e.dataset.id),
      );
      const wrongV = stance.find((v) => !tv.includes(v));
      await tick(wrongV);
      await submit();
      await sleep(700);
      await shot('ticket-fake-said');
      log('fake verdict', await verdict(fakeG));
      await step(3);
    }
  }

  // 2. 打一分时圆环里"等一分"：总监在场边等，这组人停下来，平板自己递上来
  const rest = free.filter((g) => g !== fakeG);
  let waitG = null;
  for (const cand of [...rest].sort((a) => (a === 'pickle' ? -1 : 1))) {
    if (await verdict(cand)) continue;
    await goto(cand);
    const ms = (await groups()).find((g) => g.gid === cand)?.members.map((m) => m.id) ?? [];
    let picked = false;
    for (let k = 0; k < 30 && !picked; k++) {
      const g = (await groups()).find((x) => x.gid === cand);
      if (k % 10 === 0) log('wait group', cand, g?.playing, g?.members.map((m) => m.id));
      if (g?.playing) {
        for (const id of ms) {
          const p = await screenOf(id);
          if (!onScreen(p)) continue;
          if (await ringPick(id, 's5:wait')) {
            picked = true;
            log('ring 等一分', id);
          } else {
            const ids = await page.evaluate(() =>
              [...document.querySelectorAll('.k2-ring .opt')].map((o) => o.dataset.id),
            );
            log('ring without 等一分', id, ids, g.playing);
            await touch(W / 2, 140);
          }
          break;
        }
      }
      await sleep(300);
    }
    if (!picked) continue;
    waitG = cand;
    log('waiting at the edge', picked, await P(() => window.__patrol.job()?.kind ?? null));
    await sleep(2500);
    await shot('waiting-ring');
    const ok = await waitTablet(30);
    log(
      'tablet came by itself after waiting',
      ok,
      'disturbed',
      await P((_, g) => window.__patrol.state().groups[g]?.disturbed, cand),
    );
    if (ok) await closeTablet();
    break;
  }
  if (!waitG) log('no group was playing a point (wait test skipped)');

  // 3. 有人排队的那组：放过（交单钮是一只手）→ 他谢你，排队的人嘀咕
  const passG = (await (async () => {
    for (const g of rest) {
      const q = (await groups()).find((x) => x.gid === g)?.queue ?? [];
      if (q.length && !(await verdict(g))) return g;
    }
    return rest.find((g) => g !== waitG) ?? rest[0];
  })()) ?? null;
  if (passG && !(await verdict(passG))) {
    await goto(passG);
    const ms = (await groups()).find((g) => g.gid === passG)?.members.map((m) => m.id) ?? [];
    await goto(passG, ms[0]);
    await ringOrHook(passG, ms[0]);
    if (await waitTablet(30)) {
      await shot('tablet-pass');
      log('pass truth', passG, (await truthAll())[passG]);
      const lbl = await page.evaluate(() => document.querySelector('.s5t-btns .k2c-ok')?.getAttribute('aria-label'));
      log('submit button with nothing ticked', lbl);
      await submit();
      await sleep(1600);
      await shot('pass-queue');
      await sleep(1600);
      await shot('pass-queue-2');
    }
  }

  // 4. 巡场报告（保安那一半）：下午四点经理来要一张"今天场上发生了什么"，勾今天真出过的事 → ✓
  await skipTo(16.1);
  await step(2.5);
  const bri = await P(() => window.__patrol.briefer());
  log('report: briefer', bri, await P((G) => G.integ?.().visits));
  if (bri) {
    await P((G, id) => {
      const o = G.host.cast.objOf(id);
      const v = o.getWorldPosition(o.position.clone());
      G.host.play.teleport(v.x + 1.8, v.z + 1.2, 0);
    }, bri);
    await step(2);
    log('report visit active', await waitFor(() => window.__game.integ?.().visits.active?.startsWith('s5:report'), null, 40));
    for (let k = 0; k < 6; k++) {
      // 点他头上的 "!"；没点中就点他本人、圆环里那一格 "!"
      const h = await headOf(bri);
      if (onScreen(h)) await touch(h.x, h.y);
      await sleep(1200);
      if (!(await rect('.k2c-shade:not(.s5t) .k2c-check'))) {
        const ok = await ringPick(bri, 'visit');
        log('report via ring "!"', ok);
        await sleep(3500);
      } else break;
      if (await rect('.k2c-shade:not(.s5t) .k2c-check')) break;
    }
    const real = await P(() => {
      const s = window.__patrol.state();
      return Object.keys(s.groups).flatMap((g) => window.__patrol.truth(g));
    });
    const opts = await page.evaluate(() =>
      [...document.querySelectorAll('.k2c-shade:not(.s5t) .k2c-check')].map((e) => e.dataset.id),
    );
    log('report sheet options', opts, 'happened', [...new Set(real)]);
    for (const v of [...new Set(real)]) if (opts.includes(v)) await tapEl(`.k2c-shade:not(.s5t) .k2c-check[data-id="${v}"]`);
    await shot('report-sheet');
    const cash0 = await P(() => window.__game.s().cash);
    await tapEl('.k2c-shade:not(.s5t) .k2c-ok');
    await sleep(900);
    await shot('report-said');
    log('report paid', (await P(() => window.__game.s().cash)) - cash0);
  }

  // ── 收盘、第二天 ──
  await P((G) => G.host.play.teleport(56, 0, 0));
  await step(1);
  await skipTo(22.05);
  await sleep(900);
  await shot('settle');
  await touch(W / 2, 200);
  await sleep(400);
  await skipTo(24 + 9.5);
  await step(2);
  log('after', await P(() => window.__patrol.state().after));
  const aft = (await P(() => window.__patrol.state().after)).find((a) => a.done);
  if (aft) {
    const where = Object.entries(await P(() => window.__patrol.state().groups)).find(([, gd]) =>
      gd.members.includes(aft.who),
    )?.[0];
    if (where) {
      await goto(where, aft.who);
      await sleep(1500);
      log('visits', await P((G) => G.integ?.().visits ?? null));
      const vp = await headOf(aft.who);
      if (onScreen(vp)) await touch(vp.x, vp.y);
      await sleep(900);
      await shot('day2-visit');
    }
  }
  await P((G) => G.kit.log(G.game.s.log));
  await sleep(600);
  await shot('day2-log');
  log(
    'day2 s5 log',
    await P(() =>
      window.__game
        .s()
        .log.filter((l) => l.f === 's5')
        .map((l) => l.text),
    ),
  );
  await touch(W / 2, 200);
  await sleep(400);

  // ── 第 3 阶段的平板（调试钩子改阶段、给红土那组一条狗和一双黑底鞋、一个过期的会籍） ──
  await goto('clay');
  await P(() => {
    const s = window.__patrol.state();
    s.stage = 2;
    const gd = s.groups.clay;
    gd.verdict = null;
    gd.looked = [];
    const who = gd.members[1] ?? gd.members[0];
    gd.personal = { [who]: ['dog', 'shoes'] };
    if (gd.members[0]) gd.expiry[gd.members[0]] = s.day - 2;
    window.__previewWho = who;
  });
  const pw = await P(() => window.__previewWho);
  await goto('clay', pw);
  await ringOrHook('clay', pw);
  if (await waitTablet(30)) {
    await shot('tablet-stage3');
    const checks = await page.evaluate(() =>
      [...document.querySelectorAll('.s5t-paper .k2c-check')].map((r) => Math.round(r.getBoundingClientRect().height)),
    );
    log('stage3 ticket rows', checks.length, 'heights', checks);
    log(
      'stage3 tablet text',
      await page.evaluate(() => document.querySelector('.s5t-tablet')?.textContent.replace(/\s+/g, ' ')),
    );
    await closeTablet();
  }
  log(
    'final',
    await P(() => ({
      s5: window.__patrol.state().total,
      learned: window.__patrol.state().learned,
      cash: window.__game.s().cash,
    })),
  );
  // ── 横屏 844×390：平板 + 提醒单左右摆 ──
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(1200);
  await P(() => {
    const s = window.__patrol.state();
    s.groups.clay.verdict = null;
  });
  const lw = await P(() => window.__patrol.groups().find((g) => g.gid === 'clay')?.members[0]?.id);
  if (lw) {
    await P((_, id) => window.__patrol.check('clay', id, true), lw);
    if (await waitTablet(30)) {
      await shot('landscape-tablet');
      await closeTablet();
    }
  }
};
