// 整合脚本（INTEG）：开着全部玩法，用手指（CDP 的 Input.dispatchTouchEvent：按住走、点人、点按钮）从开局玩满一个游戏日。
// 跳时间用调试钩子（__game.host.day），手的操作一律真触摸。量：
//   1. 任意时刻同屏头顶标记数（页面里每 100 ms 采一次：kit 的头顶小圆牌 + S9 自己画的泡），要 ≤ 3；边缘指针 ≤ 2
//   2. 控制台报错（stplay 的 report.json），要 0
//   3. 连按动作键 30 下误开人物卡的次数（按下时动作键不是"和 X 说话"却开了人物卡 = 误开），要 0
//   4. 收盘卡上有没有数字报幕（声望的数、"明天 ×"），要没有
//   另外：传闻（走近员工 → 头上冒泡 → 点他说出来）、来访（点他 = open）各走一遍，点击路由的顺序。
// 跑：PORT=5311 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/integ.mjs ~/workspace/tennis-director-refs/stier/integ/round-1
export default async ({ page, shot, game, log, sleep }) => {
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
  // 点一下：playwright 的 touchscreen.tap（底下也是 CDP 的 Input.dispatchTouchEvent；手写的 touchStart/End 不带 move 时画面不认作轻点）
  const tapAt = (x, y) => page.touchscreen.tap(x, y);
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, sel);
  const skipTo = (h) =>
    game((G, h) => {
      const D = G.host.day;
      const d0 = Math.floor(D.total / 24);
      const target = d0 * 24 + h;
      let t = D.total;
      while (t < target - 1e-6) {
        t = Math.min(target, t + 0.25);
        D.total = t;
        const dd = Math.floor(t / 24) + 1;
        G.game.setClock(dd, (t - (dd - 1) * 24) * 60);
      }
    }, h);
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const scr = (x, z, y = 0) =>
    game(
      (G, [x, y, z]) => G.host.play.project(new G.host.director.position.constructor(x, y, z), innerWidth, innerHeight),
      [x, y, z],
    );
  /** 按住地面往 (x, z) 走（每 0.4 秒重新投影手指的位置）；until() 为真就停 */
  const holdTo = async (x, z, until, maxMs = 30000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      if (until && (await until())) return true;
      const p = await pos();
      if (Math.hypot(p[0] - x, p[1] - z) < 1) return !until;
      const s = await scr(x, z);
      const cx = Math.max(30, Math.min(360, s.x));
      const cy = Math.max(140, Math.min(700, s.y));
      await touch(cx, cy, 400);
    }
    return false;
  };

  // ── 页面里的采样器：头顶标记、边缘指针、人物卡开了几次 ──
  await page.evaluate(() => {
    const vis = (e) => !e.hidden && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none';
    const W = (window.__integ = { maxHead: 0, maxEdge: 0, worst: null, cardOpens: 0, samples: 0, cardWas: false });
    setInterval(() => {
      // 第 0 波合 main：头顶标记画在像素界面的泡里（.pxh-job、在找你的 .pxh-seekdot），画面外的是屏幕边指示（.pxh-edge）
      const head = [...document.querySelectorAll('.pxh-job, .pxh-seekdot, .kit-mark:not(.edge)')].filter(vis);
      const edge = [...document.querySelectorAll('.pxh-edge, .kit-mark.edge')].filter(vis);
      const bubs = [...document.querySelectorAll('.s9-bub')].filter(vis);
      const n = head.length + bubs.length;
      W.samples++;
      if (n > W.maxHead) {
        W.maxHead = n;
        W.worst = { t: window.__game?.s().clock.minute, marks: head.length, bubs: bubs.length };
      }
      W.maxEdge = Math.max(W.maxEdge, edge.length);
      const c = document.querySelector('.pxs-card');
      const open = !!c && !c.closest('[hidden]');
      if (open && !W.cardWas) W.cardOpens++;
      W.cardWas = open;
    }, 100);
  });
  const integ = () => game((G) => G.integ());

  await shot('start');
  log('开局', await game((G) => ({ clock: G.s().clock, taps: G.integ().taps })));

  // ── 1. 传闻：S3 / S9 / S7 的报法还没接（各玩法在 core/dawn 里报），这里用调试钩子替它们报三条 ──
  await game((G) => {
    G.host.rumors.offer({ f: 's3', line: '听说器材间的钥匙在戴尔那儿' });
    G.host.rumors.offer({ f: 's9', line: '汉堡车的达斯蒂最近缺人手' });
    G.host.rumors.offer({ f: 's7', line: '哈珀说想去泳池躺一会儿' });
  });
  // 按住走向最近的员工（不传送；玩家看得见的穿制服的人），直到他头上冒传闻的泡
  const staffAt = () =>
    game((G) => {
      const d = G.host.director.position;
      let best = null;
      for (const b of G.host.cast.bound()) {
        if (G.host.cast.person(b.id)?.role !== 'staff') continue;
        const q = b.obj.getWorldPosition(new d.constructor());
        const dd = Math.hypot(q.x - d.x, q.z - d.z);
        if (!best || dd < best.d) best = { id: b.id, x: q.x, z: q.z, d: dd };
      }
      return best;
    });
  const t0 = Date.now();
  let gotRumor = false;
  for (let k = 0; k < 6 && !gotRumor; k++) {
    const st = await staffAt();
    log('走向员工', st);
    if (!st) break;
    gotRumor = await holdTo(st.x, st.z, async () => !!(await integ()).visits.active, 12000);
  }
  log('走到前台冒传闻', { ok: gotRumor, sec: (Date.now() - t0) / 1000, visits: (await integ()).visits });
  await shot('rumor-bubble');
  // 点他（头顶）：放行的那个人（来访队列记着是谁），他在走动就多点几次
  const headOf = (id) =>
    game((G, id) => {
      const o = G.host.cast.objOf(id);
      if (!o) return null;
      const q = o.getWorldPosition(new G.host.director.position.constructor());
      q.y += 2.1;
      return G.host.play.project(q, innerWidth, innerHeight);
    }, id);
  const tapVisitor = async () => {
    for (let k = 0; k < 4; k++) {
      const v = (await integ()).visits;
      if (!v.active) return true;
      const p = v.who ? await headOf(v.who) : null;
      if (p) await tapAt(p.x, p.y - 4);
      log('点来访的人', { who: v.who, at: p, busy: await game((G) => G.host.play.isBusy()) });
      await sleep(600);
    }
    return !(await integ()).visits.active;
  };
  const tellOk = await tapVisitor();
  log('点他说出传闻', { ok: tellOk, today: (await integ()).rumors });
  await sleep(1200);
  await shot('rumor-told');

  // ── 2. 来访：用调试钩子塞一个（附近一个有名字的人来找你），等 20 游戏分钟的间隔，点他 ──
  const vid = await game((G) => {
    const d = G.host.director.position;
    let best = null;
    for (const b of G.host.cast.bound()) {
      const q = b.obj.getWorldPosition(new d.constructor());
      const dd = Math.hypot(q.x - d.x, q.z - d.z);
      if (dd < 14 && (!best || dd < best.d)) best = { id: b.id, d: dd };
    }
    if (!best) return null;
    window.__integOpened = 0;
    G.host.visits.push({
      id: 'integ:test',
      who: best.id,
      f: 'core',
      icon: 'note',
      open: () => {
        window.__integOpened++;
        G.host.kit.card({ icon: 'note', who: best.id, rows: [{ icon: 'talk', text: '有事找你' }], sec: 2 });
      },
      expires: 120,
    });
    return best.id;
  });
  const m0 = await game((G) => G.s().clock.minute);
  await skipTo(m0 / 60 + 0.4);
  await sleep(600);
  const vis = await integ();
  log('来访放行', { who: vid, active: vis.visits.active, head: vis.attention.head });
  await shot('visit-mark');
  await tapVisitor();
  log('点他开卡', { opened: await page.evaluate(() => window.__integOpened) });
  await shot('visit-open');
  await sleep(2500);

  // ── 2c. 学到的认识：给刚才来访的人记两条（钩子），开他的人物卡，用手指点"更多"、点第一个图标 ──
  if (vid) {
    const fresh = await game((G, id) => {
      G.host.cast.learn(id, 'grr', '爱面子：当众被罚就退场');
      const again = G.host.cast.learn(id, 'grr', '爱面子：当众被罚就退场');
      G.host.cast.learn(id, 'cup', '嘴馋：请吃东西最管用');
      window.__cast.open(id); // 调试直接开人物卡（INTEG-2 起玩法调 host.cast.open 在新界面里出圆环）
      return { again, learned: G.host.cast.learned(id) };
    }, vid);
    await sleep(600);
    const fold = await rect('.pxs-card .pxc-fold');
    if (fold) await tapAt(fold.x, fold.y);
    await sleep(500);
    const ic = await rect('.pxs-card .pxc-learn');
    if (ic) await tapAt(ic.x, ic.y);
    await sleep(400);
    log('学到的认识', { ...fresh, icons: await page.evaluate(() => document.querySelectorAll('.pxs-card .pxc-learn').length) });
    await shot('learned');
    await game((G) => G.host.cast.close());
    await sleep(400);
  }

  // ── 3. 连按动作键 30 下（站进前台排队的人中间）：按下时不是"和 X 说话"却开了人物卡 = 误开 ──
  const q = await game((G) => {
    const d = G.host.anchor('desk');
    return [d[0] + 6, d[1] + 1];
  });
  await holdTo(q[0], q[1], null, 15000);
  await sleep(800);
  await shot('mash-spot');
  let mis = 0;
  let talk = 0;
  let presses = 0;
  // 动作键的位置（有活的时候才露出来；记住它的位置，之后照那儿按）
  let useAt = null;
  for (let k = 0; k < 20 && !useAt; k++) {
    useAt = await rect('.pxh-use:not(.empty)');
    if (!useAt) await sleep(250);
  }
  log('动作键', { at: useAt, label: await game((G) => G.host.play.ui().use) });
  for (let i = 0; i < 30; i++) {
    const lb = await game((G) => G.host.play.ui().use);
    const r = useAt;
    const before = await page.evaluate(() => window.__integ.cardOpens);
    if (r) {
      await tapAt(r.x, r.y);
      presses++;
    }
    await sleep(250);
    const after = await page.evaluate(() => window.__integ.cardOpens);
    if (after > before) {
      if (/^和/.test(lb || '')) talk++;
      else mis++;
    }
    // 卡开着：点卡外面收起（真触摸，点画面上方）
    if (await page.evaluate(() => !!document.querySelector('.pxs-card') && !document.querySelector('.pxs-card').closest('[hidden]')))
      await tapAt(195, 120);
  }
  log('连按动作键 30 下', { presses, misOpen: mis, talkOpen: talk });

  // ── 2b. 压预算：给附近 6 个人都申请头顶标记、再申请 3 个画面外的指针，画出来的要 ≤ 3 / ≤ 2 ──
  const asked = await game((G) => {
    const d = G.host.director.position;
    const near = G.host.cast
      .bound()
      .filter((b) => {
        const q = b.obj.getWorldPosition(new d.constructor());
        q.y += 2.1;
        const s = G.host.play.project(q, innerWidth, innerHeight);
        return s.x > 30 && s.x < innerWidth - 30 && s.y > 80 && s.y < innerHeight - 80;
      })
      .slice(0, 6);
    near.forEach((b, i) => G.host.attention.mark(`integ:m${i}`, b.obj, 'note', { priority: i % 2 }));
    for (let i = 0; i < 3; i++)
      G.host.attention.pointer(`integ:p${i}`, new d.constructor(d.x + 80 * (i - 1), 0, d.z - 120), 'key', i);
    return near.length;
  });
  await sleep(800);
  const press = await integ();
  log('压预算', { asked, head: press.attention.head, edge: press.attention.edge });
  await shot('budget');
  await game((G) => {
    for (let i = 0; i < 6; i++) G.host.attention.mark(`integ:m${i}`, null);
    for (let i = 0; i < 3; i++) G.host.attention.pointer(`integ:p${i}`, null);
  });

  // ── 4. 走一圈：前台 → 广场 → 餐车，一路跳时间（9、12、15、18、21 点），量标记 ──
  const route = ['plaza', 'food', 'clay.near', 'gate'];
  for (const [i, h] of [9, 12, 15, 18, 21].entries()) {
    await skipTo(h);
    const a = await game((G, n) => G.host.anchor(n), route[i % route.length]);
    await holdTo(a[0], a[1], null, 15000);
    await sleep(500);
    log(`${h} 点`, { integ: await integ(), sampler: await page.evaluate(() => window.__integ) });
    await shot(`walk-${h}`);
  }

  // ── 5. 收盘 ──
  await skipTo(21.98);
  await sleep(2500);
  await shot('settle');
  const settle = await page.evaluate(() => {
    const el = document.querySelector('.pxs-kitsettle');
    return el ? el.innerText : null;
  });
  const lastRow = await page.evaluate(() => {
    const rows = document.querySelectorAll('.pxs-kitsettle .kit-row');
    return rows.length ? rows[rows.length - 1].innerText : null;
  });
  log('收盘卡', { settle, lastRow, repNumber: /声望|×\s*\d|明天/.test(settle || '') || /\d/.test(lastRow || '') });

  const S = await page.evaluate(() => window.__integ);
  log('总结', {
    maxHeadMarks: S.maxHead,
    worst: S.worst,
    maxEdgePointers: S.maxEdge,
    samples: S.samples,
    misOpen: mis,
    settleHasRepNumber: /声望|×\s*\d/.test(settle || '') || /\d/.test(lastRow || ''),
  });
};
