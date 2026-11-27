// S5 场地巡查的场景脚本（tools/stplay.mjs 跑，PORT=5304）。最终版：
//   一、手指门槛（review-2 第二节第 2 条）：从开局的位置出发、不传送，全用 CDP 的真触摸——点右下角平板键、点画面边的指针 / 点人；
//       量三个数：从开局走到第一张平板卡的秒数；在场边点人 10 次拿到平板卡几次；拿着平板连按动作键 30 下误开人物卡几次。
//   二、故事（这一段可以用调试钩子传送、跳时间）：开对一单（走过去看一眼 → 平板自己翻开 → 图标格子 → 转盘）→
//       另一组在卡上点别人那一排、给他开错一单（标题跟着换）→ 打一分时在场边等、再点他 = 他回头 + 两个图标的小转盘 →
//       有人排队的那组放过（排队的人嘀咕）→ 收盘 → 第二天（退场 / 带朋友来的人说一句、日志里第一次的"因为……"）→ 第 3 阶段的平板（鞋、会籍、狗）。
// 跑：PORT=5304 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/patrol.mjs ~/workspace/tennis-director-refs/stier/patrol/round-3
export default async ({ page, shot, step, game, log, sleep }) => {
  const P = (fn, arg) => game(fn, arg);
  let cdp;
  /** 真触摸：点一下 = playwright 的 touchscreen.tap；按住 = CDP 的 touchStart / Move / End */
  const touch = async (x, y, ms = 0) => {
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
  const rect = (sel, label) =>
    page.evaluate(
      ([s, t]) => {
        const els = [...document.querySelectorAll(s)].filter(
          (e) =>
            e.getBoundingClientRect().width > 0 &&
            (!t || (e.getAttribute('aria-label') || e.title || e.textContent || '').includes(t)),
        );
        const e = els[els.length - 1];
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
      },
      [sel, label],
    );
  const tapEl = async (sel, label) => {
    const r = await rect(sel, label);
    if (!r) {
      log('no element', sel, label ?? '');
      return false;
    }
    await touch(r.x, r.y);
    return true;
  };
  const cardBtn = (label) => tapEl('.kit-card .kit-pb', label);
  const hasCard = async () => !!(await rect('.kit-card .kit-pb', '开单'));
  const cardText = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.kit-card')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' || '),
    );
  const personCardOpen = () =>
    page.evaluate(() => [...document.querySelectorAll('.pxc-row, .pxc-acts')].some((e) => e.offsetParent !== null));
  const truthAll = () =>
    P(() => Object.fromEntries(['clay', 'member', 'pickle'].map((g) => [g, window.__patrol.truth(g)])));
  const screenOf = (id) => P((_, i) => window.__patrol.screenOf(i), id);
  const onScreen = (p) => p && p.x > 12 && p.x < 378 && p.y > 130 && p.y < 640;
  const waitFor = async (fn, arg, sec) => {
    for (let i = 0; i < sec * 5; i++) {
      if (await P(fn, arg)) return true;
      await sleep(200);
    }
    return false;
  };
  const waitCard = async (sec = 25) => {
    for (let i = 0; i < sec * 5; i++) {
      if (await hasCard()) {
        await sleep(700); // 卡升上来的动画走完再点
        return true;
      }
      await sleep(200);
    }
    return false;
  };
  const groups = () => P(() => window.__patrol.groups());

  await P((G) => G.host.day.setWeather?.('clear'));
  await P((G) => G.hour(9));
  await step(1.5);
  // ════ 一、手指门槛（SKIP_GATE=1 跳过，调故事用） ════
  if (!process.env.SKIP_GATE) {
  await shot('start');
  const t0 = Date.now();
  // 1. 掏平板（右下角的键，真触摸）
  let tabTries = 0;
  for (; tabTries < 4 && !(await P(() => window.__patrol.out())); tabTries++) {
    if (!(await tapEl('.pxh-btn[data-id="s5:tablet"]'))) log('FAIL no tablet button');
    await sleep(700);
  }
  log('GATE tablet button taps until out', tabTries, await P(() => window.__patrol.out()));
  await shot('tablet-out-intro');
  await sleep(3000);
  await shot('edge-pointers');
  // 2. 从开局走到第一张平板卡：画面里有人就点人；没有就点画面边离得最近的指针（总监自己走到场边）
  let entry = null;
  let tappedPtr = null;
  for (let k = 0; k < 40 && !entry; k++) {
    if (await hasCard()) {
      entry = (Date.now() - t0) / 1000;
      break;
    }
    const gs = await groups();
    const job = await P(() => window.__patrol.job());
    let target = null;
    for (const g of gs) {
      if (await P((_, gid) => window.__patrol.state().groups[gid]?.verdict, g.gid)) continue;
      for (const m of g.members) {
        const p = await screenOf(m.id);
        if (onScreen(p) && (!target || m.d < target.d)) target = { gid: g.gid, id: m.id, d: m.d, p };
      }
    }
    if (target && !job) {
      await touch(target.p.x, target.p.y);
      log('gate tap person', target.gid, target.id, `d=${target.d}`);
    } else if (!target && !job) {
      const ptrs = await P(() => ['clay', 'member', 'pickle'].map((g) => [g, window.__patrol.pointer(g)]));
      const ok = ptrs.filter((x) => x[1]);
      ok.sort((a, b) => Math.hypot(a[1].x - 195, a[1].y - 600) - Math.hypot(b[1].x - 195, b[1].y - 600));
      const pick = ok.find((x) => x[0] === tappedPtr) ?? ok[0];
      if (pick) {
        tappedPtr = pick[0];
        await touch(pick[1].x, pick[1].y);
        log('gate tap pointer', pick[0], pick[1]);
      }
    }
    await sleep(1500);
  }
  if (!entry && (await waitCard(15))) entry = (Date.now() - t0) / 1000;
  log('GATE entry seconds (start → first tablet card)', entry);
  await shot('gate-first-card');
  const gateG = (await P(() => {
    const t = document.querySelector('.kit-card .pxs-name')?.textContent;
    return t;
  })) ?? '';
  log('gate card title', gateG);
  await cardBtn('等等');
  await sleep(600);

  // 3. 入口的动作（点人开平板）10 次：在场边点组里离得最近、在画面里的那个人
  const near = async () => {
    const gs = await groups();
    let best = null;
    for (const g of gs) {
      if (await P((_, gid) => window.__patrol.state().groups[gid]?.verdict, g.gid)) continue;
      for (const m of g.members) {
        const p = await screenOf(m.id);
        if (onScreen(p) && (!best || m.d < best.d)) best = { gid: g.gid, id: m.id, d: m.d, p };
      }
    }
    return best;
  };
  let hits = 0;
  const trace = [];
  for (let k = 0; k < 10; k++) {
    const t = await near();
    if (!t) {
      trace.push('none');
      continue;
    }
    await touch(t.p.x, t.p.y);
    await sleep(400);
    // 打一分的时候：等（最多 MAX_WAIT 秒，他们停下来）
    const ok = await waitCard(16);
    trace.push(ok ? `ok:${t.id}` : `miss:${t.id}`);
    if (ok) {
      hits++;
      await cardBtn('等等');
      await sleep(700);
    }
  }
  log('GATE action taps → tablet card', `${hits}/10`, trace);
  // 4. 拿着平板连按动作键 30 下：误开人物卡的次数
  let wrong = 0;
  for (let k = 0; k < 30; k++) {
    const r = await rect('.pxh-use');
    if (r) await touch(r.x, r.y, 60);
    await sleep(120);
    if (await personCardOpen()) {
      wrong++;
      await touch(195, 120);
      await sleep(300);
    }
  }
  log('GATE 30 action presses → person card opened', wrong);
  log('GATE use label', await P((G) => G.host.play.ui().use ?? null));
  await shot('gate-after-presses');
  // 收起再掏一次（平板键两下都要真的切换）
  await tapEl('.pxh-btn[data-id="s5:tablet"]');
  await sleep(300);
  const off = await P(() => window.__patrol.out());
  await tapEl('.pxh-btn[data-id="s5:tablet"]');
  await sleep(300);
  log('tablet toggle off/on', !off, await P(() => window.__patrol.out()));
  await sleep(3500);
  } else await P(() => window.__patrol.toggle());

  // ════ 二、故事（可以传送、跳时间） ════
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
  const tapWho = async (gid, id) => {
    const p = await screenOf(id);
    if (onScreen(p)) await touch(p.x, p.y);
    else {
      log('not on screen, hook tap', id);
      await P((_, a) => window.__patrol.tap(a[0], a[1]), [gid, id]);
    }
  };
  const ticketItems = async (labels) => {
    await cardBtn('开单');
    await sleep(700);
    await shot('wheel');
    for (const l of labels) {
      await tapEl('.kit-wheel .opt', l);
      await sleep(250);
    }
    await tapEl('.kit-wheel .okb');
    await sleep(900);
  };
  /** 点远处的人：走过去看一眼，看完平板自己翻开 */
  const walkLookCard = async (gid, id) => {
    await tapWho(gid, id);
    const ok = await waitCard(40);
    log('walk → look → card', id, ok, await P((_, a) => window.__patrol.state().groups[a[0]]?.looked.includes(a[1]), [gid, id]));
    return ok;
  };

  // 前面门槛查过的那组今天已经有了结论的话，换一组；这一段用新的一天
  await P((G) => G.host.play.teleport(56, 0, 0));
  await step(1);
  const t1 = await truthAll();
  log('plan', t1);
  const order = ['clay', 'member', 'pickle'];
  const open = (g) => P((_, gid) => !window.__patrol.state().groups[gid]?.verdict, g);
  const free = [];
  for (const g of order) if (await open(g)) free.push(g);
  log('groups without verdict', free);

  // 1. 开对一单
  const fairG = free.find((g) => t1[g].includes('guest')) ?? free.find((g) => t1[g].includes('nobook')) ?? free[0];
  if (fairG) {
    await goto(fairG);
    const target = await P((_, gid) => {
      const s = window.__patrol.state().groups[gid];
      return s.unreg ?? s.members[1] ?? s.members[0];
    }, fairG);
    const fairV = (await P((_, a) => window.__patrol.truthOf(a[0], a[1]), [fairG, target]))[0] ?? 'nobook';
    log('fair', fairG, target, fairV);
    await goto(fairG, target);
    await shot('court-side');
    await walkLookCard(fairG, target);
    await shot('tablet-card');
    log('card', await cardText());
    await ticketItems([fairV === 'guest' ? '没登记' : '没订场']);
    await shot('ticket-fair');
    log('after fair', await P(() => window.__patrol.state().total));
    await step(4);
  }

  // 2. 在卡上点另一排：标题换成他；给他开一张错单
  const rest = free.filter((g) => g !== fairG);
  const fakeG = rest.find((g) => !(t1[g] ?? []).includes('nobook')) ?? rest[0];
  if (fakeG) {
    await goto(fakeG);
    const ms = (await groups()).find((g) => g.gid === fakeG)?.members.map((m) => m.id) ?? [];
    log('fake', fakeG, ms);
    await goto(fakeG, ms[0]);
    await walkLookCard(fakeG, ms[0]);
    const title0 = await P(() => document.querySelector('.kit-card .pxs-name')?.textContent);
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll('.kit-card .kit-rows .kit-row')].map((r) => {
        const b = r.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, h: b.height };
      }),
    );
    log('rows', rows.length, 'row heights', rows.map((r) => Math.round(r.h)));
    if (rows[2]) await touch(rows[2].x, rows[2].y);
    await sleep(400);
    const title1 = await P(() => document.querySelector('.kit-card .pxs-name')?.textContent);
    log('row tap: title', title0, '→', title1);
    await shot('tablet-row-picked');
    const fakeTruth = await P((_, a) => window.__patrol.truthOf(a[0], a[1]), [fakeG, ms[1]]);
    const wrongV = fakeTruth.includes('nobook') ? '没登记' : '没订场';
    await ticketItems([wrongV]);
    await shot('ticket-fake');
    log('fake verdict', await P((_, gid) => window.__patrol.state().groups[gid].verdict, fakeG));
    await step(4);
  }

  // 3. 打一分时在场边等、再点他：他回头看你 + 两个图标（平板 / 沙漏）
  const passG = rest.find((g) => g !== fakeG);
  if (passG) {
    await goto(passG);
    const ms = (await groups()).find((g) => g.gid === passG)?.members.map((m) => m.id) ?? [];
    await goto(passG, ms[0]);
    let waited = false;
    for (let k = 0; k < 60 && !waited; k++) {
      const g = (await groups()).find((x) => x.gid === passG);
      const job = await P(() => window.__patrol.job()?.kind ?? null);
      if (job === 'wait') waited = true;
      else if (g?.playing && !job) {
        for (const id of ms) {
          const p = await screenOf(id);
          if (!onScreen(p)) continue;
          await touch(p.x, p.y);
          break;
        }
        await sleep(400);
      } else await sleep(300);
    }
    log('waiting at the edge', waited);
    if (waited) {
      await shot('waiting-ring');
      // 再点这组里在画面里的一个人
      let tapped = null;
      for (const id of ms) {
        const p = await screenOf(id);
        if (onScreen(p)) {
          await touch(p.x, p.y);
          tapped = id;
          break;
        }
      }
      log('tap again while waiting', tapped, await P(() => window.__patrol.job()?.kind ?? null));
      await sleep(600);
      const opts = await page.evaluate(() =>
        [...document.querySelectorAll('.kit-wheel .opt')].map((o) => o.getAttribute('aria-label')),
      );
      log('interrupt wheel', opts);
      await shot('interrupt-ask');
      await tapEl('.kit-wheel .opt', '现在查');
      await sleep(800);
    }
    if (!(await waitCard(20))) await walkLookCard(passG, ms[0]);
    await shot('tablet-card-3');
    log('card 3', await cardText());
    log('pass truth', passG, (await truthAll())[passG]);
    await cardBtn('放过');
    await sleep(1400);
    await shot('pass-queue');
    await step(3);
    await shot('all-done');
  }

  // ── 收盘、第二天 ──
  await P((G) => G.host.play.teleport(56, 0, 0));
  await step(1);
  await P((G) => G.hour(21.95));
  await step(4);
  await shot('settle');
  await tapEl('.kit-pb');
  await touch(195, 300);
  await sleep(400);
  await P((G) => {
    G.host.day.total = 24 + 8;
  });
  await step(2);
  log('plan day 2', await truthAll());
  log('after', await P(() => window.__patrol.state().after));
  const grudge = (await P(() => window.__patrol.state().marks)).find((m) => m.kind !== 'spared');
  if (grudge && fairG) {
    await goto(fairG, grudge.who);
    await sleep(800);
    await shot('day2-grudge');
  }
  const aft = (await P(() => window.__patrol.state().after)).find((a) => a.done);
  if (aft) {
    const where = Object.entries(await P(() => window.__patrol.state().groups)).find(([, gd]) =>
      gd.members.includes(aft.who),
    )?.[0];
    if (where) {
      await goto(where, aft.who);
      await sleep(1500);
      await shot('day2-after-visit');
      // 来访：点他 = 他说一句 + 一张小卡
      log('visits', await P((G) => G.integ?.().visits ?? null));
      const vp = await screenOf(aft.who);
      if (onScreen(vp)) await touch(vp.x, vp.y - 34);
      await sleep(900);
      log('visit card', await cardText());
      await shot('day2-visit-card');
      await touch(195, 200);
      await sleep(400);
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
  await touch(195, 200);
  await sleep(400);

  // ── 第 3 阶段的平板（调试钩子改阶段、给红土那组放一条狗和一双黑底鞋）：走近看、图标格子、会籍"到 D…" ──
  await P(() => {
    const s = window.__patrol.state();
    s.stage = 2;
    const gd = s.groups.clay;
    gd.verdict = null;
    gd.looked = [];
    const who = gd.members[1] ?? gd.members[0];
    gd.personal = { [who]: ['dog', 'shoes'] };
    window.__previewWho = who;
  });
  const pw = await P(() => window.__previewWho);
  await goto('clay', pw);
  await walkLookCard('clay', pw);
  await sleep(400);
  await shot('tablet-stage3');
  log('card stage3', await cardText());
  await cardBtn('等等');
  await sleep(300);
  log(
    'final',
    await P(() => ({
      s5: window.__patrol.state().total,
      learned: window.__patrol.state().learned,
      cash: window.__game.s().cash,
    })),
  );
};
