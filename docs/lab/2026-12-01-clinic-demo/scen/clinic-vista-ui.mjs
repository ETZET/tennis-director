// 球员门诊（CLINIC-PLAY）的场景脚本：clubvista.html（整个游戏），手机竖屏 390×844，真触摸。
//   点按 = playwright 的 touchscreen.tap；按住 / 拖 = CDP 的 Input.dispatchTouchEvent。走路不传送：点了远处的东西 / 人，总监自己走过去。
//   跳时间、挑病例用调试钩子（__game.host.day.total、__clinic.spawn）。
//
//   一、一整个病人（从会所大堂开始）：叫号 → 点他 → 对话 → 看（正面全身像）→ 测（录像室：拖取景框、按红钮）→ 平板（把查到的拖进去）
//       → 窗口（管器材的人一句）→ 器材手册 → 货架（点那一层）→ 递给他（拖到他拍子上）→ 他一句 → 完成小块 + 支票 → 前台存支票
//   二、急的：场边中暑，体力条在掉 → 窗口 → 冰柜拿冰袋、C 架拿电解质 → 两样都递过去
//   三、做错的：真伤了的人给他"去上课"→ 第三天他一瘸一拐回来 → 对话 = 复诊那张纸（上回给的 ✗、其实是……、赔的钱）
//   四、熟了跳过平板：出底线、拍头快（对话 + 看就够）→ 给 → 穿线 → 穿线台那一幕（把硬线卷拖到拍子上、✓）
//   另：体能室那一幕、查拍子那一幕各一张；横屏一张；数点了几下、手指门槛、控制台报错。
// 跑：PORT=5360 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/clinic-vista.mjs \
//       ~/workspace/tennis-director-refs/stier/clinic-play/r1 "http://localhost:5360/clubvista.html?gamereset=1&settle=0"
export default async ({ page, shot, game, log, sleep }) => {
  let cdp;
  const send = async (type, pts) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  };
  const fails = [];
  const check = (ok, what, v) => {
    log(ok ? 'ok  ' : 'FAIL', what, v ?? '');
    if (!ok) fails.push(what);
  };
  // ── 计数：从看见到做完点了几下（tap、drag 各一下；按住走路不算）；查的那几下另记 ──
  const count = { task: null, core: 0, probe: 0, log: [] };
  const bump = (kind, what) => {
    if (!count.task) return;
    count[kind]++;
    count.log.push(`${kind}:${what}`);
  };
  const begin = (task) => Object.assign(count, { task, core: 0, probe: 0, log: [] });
  const end = () => {
    const r = { task: count.task, core: count.core, probe: count.probe, log: count.log };
    log('taps', r);
    count.task = null;
    return r;
  };
  const tap = async (x, y, what = 'tap', kind = 'core') => {
    bump(kind, what);
    await page.touchscreen.tap(x, y);
  };
  const drag = async (a, b, what = 'drag', kind = 'core', steps = 14) => {
    bump(kind, what);
    await send('touchStart', [{ x: a[0], y: a[1], id: 1 }]);
    for (let k = 1; k <= steps; k++) {
      await send('touchMove', [{ x: a[0] + ((b[0] - a[0]) * k) / steps, y: a[1] + ((b[1] - a[1]) * k) / steps, id: 1 }]);
      await sleep(16);
    }
    await sleep(60);
    await send('touchEnd', []);
  };
  const holdAt = async (x, y, ms) => {
    await send('touchStart', [{ x, y, id: 1 }]);
    for (let i = 0; i < Math.floor(ms / 60); i++) {
      await sleep(60);
      await send('touchMove', [{ x, y, id: 1 }]);
    }
    await send('touchEnd', []);
  };
  const K = (fn, a) => page.evaluate(([src, a]) => eval(`(${src})`)(window.__clinic, a), [fn.toString(), a]);
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } : null;
    }, sel);
  const rects = (sel) =>
    page.evaluate(
      (sel) =>
        [...document.querySelectorAll(sel)].map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
        }),
      sel,
    );
  const until = async (fn, ms = 20000, step = 200) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await fn()) return true;
      await sleep(step);
    }
    return false;
  };
  const stageOpen = () => game((G) => G.stage().open);
  const closeupOpen = () => page.evaluate(() => !!document.querySelector('.k2c-shade'));
  const ringOpts = () => rects('.k2-ring .opt');
  /** 圆环第 i 格（等它出来） */
  const pickRing = async (i, what, kind = 'core') => {
    await until(async () => (await ringOpts()).length > i, 8000);
    const o = await ringOpts();
    check(o.length > i, `圆环出了第 ${i + 1} 格（${what}）`, o.length);
    if (o[i]) await tap(o[i].x, o[i].y, what, kind);
    await sleep(350);
  };
  const xStage = async (what = '✕', kind = 'probe') => {
    const b = await rect('.stg-btns .k2c-x');
    if (b) await tap(b.x, b.y, what, kind);
    await until(async () => !(await stageOpen()), 3000);
  };
  const xCloseup = async (what = '✕', kind = 'probe') => {
    const b = await rect('.k2c-shade .k2c-x');
    if (b) await tap(b.x, b.y, what, kind);
    await until(async () => !(await closeupOpen()), 3000);
  };
  const okCloseup = async (what = '✓', kind = 'core') => {
    const b = await rect('.k2c-shade .k2c-ok');
    if (b) await tap(b.x, b.y, what, kind);
  };
  const okStage = async (what = '✓', kind = 'core') => {
    const b = await rect('.stg-btns .k2c-ok');
    if (b) await tap(b.x, b.y, what, kind);
    await until(async () => !(await stageOpen()), 3000);
  };
  const sw = (name) => game((G, n) => G.stageWhere(n), name);
  // 推近（ZOOM-CLUES；UI 代理 2026-12-01 去掉放大镜点）：点他身上哪儿就推到最近的那一处；✕ / 点空白 = 拉回全身；全身时点空白 = 不推
  // （脚本按 __portrait.spots() 拿每一处在屏幕上哪：玩家看不见这些点）
  const zoomed = () => page.evaluate(() => document.querySelector('.stg')?.dataset.zoom ?? '');
  const spotsNow = () => page.evaluate(() => window.__portrait.spots());
  const zoomCheck = async () => {
    await sleep(700);
    const dots = (await rects('.stg-spot:not(.off)')).length;
    check(dots === 0, '全身像里没有放大镜点（不提示该看哪）', dots);
    const sp = await spotsNow();
    check(sp.length >= 5, '身上能推近的几处 ≥ 5（看不见）', sp.map((q) => q.id));
    await tap(40, 300, '全身时点空白', 'probe');
    await sleep(600);
    check((await zoomed()) === '' && (await stageOpen()), '全身时点空白 = 不推、这一幕还开着', await zoomed());
    const hand = sp.find((q) => q.id === 'hand');
    if (hand) await tap(hand.x, hand.y, '推近：点他的手', 'probe');
    await sleep(700);
    check((await zoomed()) === 'hand', '点他的手 = 推到手', await zoomed());
    await shot('stage-zoom-hand');
    const xb = await rect('.stg-btns .k2c-x');
    if (xb) await tap(xb.x, xb.y, '✕ 拉回', 'probe');
    await sleep(600);
    check((await zoomed()) === '' && (await stageOpen()), '推近时 ✕ = 拉回全身，这一幕还开着');
    await sleep(300);
    const ft = (await spotsNow()).find((q) => q.id === 'feet');
    if (ft) await tap(ft.x + 22, ft.y + 6, '推近：点他脚边', 'probe');
    await sleep(700);
    check((await zoomed()) === 'feet', '点在脚边 = 推到最近的那一处（脚）', await zoomed());
    await shot('stage-zoom-feet');
    await tap(40, 300, '点空白拉回', 'probe');
    await sleep(600);
    check((await zoomed()) === '' && (await stageOpen()), '推近时点空白 = 拉回全身');
  };
  /** 点世界里的人 / 东西（__clinic.where），等 fn 成立（总监自己走过去） */
  const tapThing = async (name, what, kind = 'core', ok = stageOpen) => {
    for (let i = 0; i < 4; i++) {
      const w = await K((C, n) => C.where(n), name);
      log('tapThing', name, w);
      if (w && w.x > 14 && w.x < innerW - 14 && w.y > 70 && w.y < innerH - 90) {
        await tap(w.x, w.y, what, kind);
        if (await until(ok, 14000)) return true;
      } else {
        // 不在画面里：往它那边点地面走（点地面不算"点"）
        await walkNear(name);
      }
    }
    return false;
  };
  const [innerW, innerH] = await page.evaluate(() => [innerWidth, innerHeight]);
  /** 点地面走到某个东西 / 人附近（寻路的路上最远一个在画面里的点；点地面不计数） */
  const walkNear = async (name) => {
    for (let i = 0; i < 12; i++) {
      const p = await page.evaluate((name) => {
        const w = window.__clinic.where(name);
        if (w && w.x > 30 && w.x < innerWidth - 30 && w.y > 120 && w.y < innerHeight - 170) return { done: true };
        return null;
      }, name);
      if (p?.done) return true;
      const tgt = await page.evaluate((name) => {
        const C = window.__clinic;
        const G = window.__game;
        const d = G.host.director.position;
        const V = d.constructor;
        // 目标的世界坐标：人 / 互动点
        const w0 = C.target(name);
        if (!w0) return null;
        const q = G.host.play.nav.nearestFree(w0[0], w0[1], 2.5);
        const w = q ?? w0;
        const path = G.host.play.nav.findPath(d.x, d.z, w[0], w[1]) ?? [[w[0], w[1]]];
        const poly = [[d.x, d.z], ...path];
        const pts = [];
        for (let i = 1; i < poly.length; i++) {
          const [ax, az] = poly[i - 1];
          const [bx, bz] = poly[i];
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
          for (let k = 1; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
        }
        let best = null;
        for (const [x, z] of pts) {
          const s = G.host.play.project(new V(x, d.y, z), innerWidth, innerHeight);
          if (s.x > 14 && s.x < innerWidth - 14 && s.y > 200 && s.y < innerHeight - 120) best = s;
          else if (best) break;
        }
        if (best) return best;
        // 画面里一个点都没有（镜头夹在墙里、总监在画面最下沿）：按住往路上第一段的方向走
        const me = G.host.play.project(new V(d.x, d.y + 0.5, d.z), innerWidth, innerHeight);
        const ahead = pts[Math.min(pts.length - 1, 12)];
        const tg = G.host.play.project(new V(ahead[0], d.y, ahead[1]), innerWidth, innerHeight);
        const l = Math.hypot(tg.x - me.x, tg.y - me.y) || 1;
        return {
          hold: {
            x: Math.max(14, Math.min(innerWidth - 14, me.x + ((tg.x - me.x) / l) * 90)),
            y: Math.max(200, Math.min(innerHeight - 120, me.y + ((tg.y - me.y) / l) * 90)),
          },
        };
      }, name);
      if (!tgt) {
        log('walkNear: 没有路', name);
        return false;
      }
      if (tgt.hold) await holdAt(tgt.hold.x, tgt.hold.y, 1400);
      else {
        await page.touchscreen.tap(tgt.x, tgt.y);
        await sleep(1600);
      }
    }
    return false;
  };
  // 拨日钟以后等一下：游戏层下一步才按日钟推时间（马上调纯层的命令会拿到旧的时刻）
  const hour = async (h) => {
    await game((G, h) => G.hour(h), h);
    await sleep(400);
  };
  const setDay = (day, h) =>
    game(
      (G, [day, h]) => {
        G.host.day.total = (day - 1) * 24 + h;
      },
      [day, h],
    );
  const cash = () => game((G) => G.s().cash);
  /** ONLY=1,4,fit,urgent,wrong,land 只跑这几段（调试用；默认全跑） */
  const only = (k) => !process.env.ONLY || process.env.ONLY.split(',').includes(k);
  const st = () => K((C) => C.s());

  let t1 = null;
  const gate = {};
  let t2 = null;
  let t4 = null;
  await game((G) => G.vista.enter('lobby', 'fromPlaza'));
  await hour(9.0);
  await K((C) => C.calm());
  if (only('1')) {
  // ═════ 一、一整个病人 ═════
  await game((G) => G.vista.enter('lobby', 'fromPlaza'));
  await hour(9.0);
  await K((C) => C.calm());
  await sleep(1500);
  // 叫号：来一位（震手、避震器掉了：录像室分得开；货架 A2）
  await K((C) => C.spawn('harold', 'buzz-damp'));
  await sleep(600);
  await shot('call-board');
  // 他走到走廊长椅上坐下，头上 "!"
  await until(async () => (await K((C) => C.pts())).some((p) => p.key === 'pt:1' && p.mode === 'sit'), 30000);
  begin('一位病人（震手：录像 → 平板 → 货架 A2 → 递）');
  check(await tapThing('visit', '点他', 'core', async () => (await ringOpts()).length === 5), '点他 = 五个图标的圆环');
  await sleep(500);
  await shot('ring');
  // 圆环（UI 代理 2026-12-01）：名字牌、整圈让开他本人（每个盘不压在他身上的框里）
  const rg = await page.evaluate(() => {
    const r = document.querySelector('.k2-ring');
    const [x, y, w, h] = (r?.dataset.person ?? '').split(',').map(Number);
    const discs = [...document.querySelectorAll('.k2-ring .opt')].map((e) => {
      const q = e.getBoundingClientRect();
      return [q.x + q.width / 2, q.y + q.height / 2];
    });
    const hit = discs.filter(([cx, cy]) => {
      const dx = Math.max(0, Math.abs(cx - (x + w / 2)) - w / 2);
      const dy = Math.max(0, Math.abs(cy - (y + h / 2)) - h / 2);
      return Math.hypot(dx, dy) < 24;
    }).length;
    return { who: r?.querySelector('.who')?.textContent ?? '', person: [x, y, w, h], hit, n: discs.length };
  });
  log('ring', rg);
  check(rg.who === '哈罗德', '圆环上面的名字牌 = 他的名字', rg.who);
  check(rg.n === 5 && rg.hit === 0, '整圈让开他本人（没有一个盘压在他身上）', rg);
  await pickRing(0, '对话', 'probe');
  await sleep(900);
  await shot('talk');
  await pickRing(1, '看', 'probe');
  check(await until(stageOpen, 4000), '看 = 切到正面全身像');
  await sleep(600);
  await shot('stage-portrait');
  // 推近（ZOOM-CLUES）：点他身上一处的放大镜点 → 镜头推过去；✕ / 点空白 = 拉回全身（这一幕还开着）
  await zoomCheck();
  const ar = await rect('.stg-arrow.r');
  if (ar) await tap(ar.x, ar.y, '›', 'probe');
  await sleep(600);
  await shot('stage-portrait-turned');
  await xStage();
  // 测 → 录像
  await tapThing('visit', '点他', 'probe', async () => (await ringOpts()).length === 5);
  await pickRing(2, '测', 'probe');
  await pickRing(0, '录像', 'probe');
  check(await until(stageOpen, 25000), '测 → 录像：走到摄像机跟前、切到取景');
  await sleep(800);
  const aim = await rect('.cl-aim');
  const who = await sw('stage-person');
  if (aim && who) await drag([aim.x, aim.y], [who.x, who.y - 40], '拖取景框', 'probe');
  await sleep(500);
  check(await page.evaluate(() => !!document.querySelector('.cl-aim.ok')), '取景框对准了（变绿）');
  const rec = await rect('.cl-recbtn');
  if (rec) await tap(rec.x, rec.y, '红钮', 'probe');
  await sleep(1200);
  await shot('stage-camera-rec');
  await until(async () => !!(await game((G) => G.stage().line)), 6000);
  await sleep(900);
  await shot('stage-camera-slowmo');
  check((await st()).visit?.seen.includes('video'), '录到了（查过：录像）');
  await xStage();
  // 平板（理疗室小推车上那块）
  check(await tapThing('clinic:tablet2', '平板', 'probe', closeupOpen), '点平板 = 平板特写');
  await sleep(400);
  await shot('tablet-input');
  const items = await rects('.k2c-shade .k2c-item');
  const zone = await rect('.k2c-shade .k2c-zone');
  for (const it of items) if (zone) await drag([it.x, it.y], [zone.x, zone.y], '拖进平板', 'probe');
  await until(async () => (await page.evaluate(() => document.querySelector('.k2c-shade')?.textContent ?? '')).includes('症状已添加'), 4000);
  await sleep(400);
  await shot('tablet-verdict');
  const verdict = await page.evaluate(() => document.querySelector('.k2c-shade')?.textContent ?? '');
  log('平板说', verdict);
  check(verdict.includes('拿主意') && !verdict.includes('避震器') && !verdict.includes('给他'), '平板查够了只说该你拿主意了、不说答案（用户 2026-11-29 定）', verdict);
  await xCloseup();
  // 器材库：窗口 → 手册 → A 架
  // 走到器材库门口（点地面，不计数）：管器材的人自己招呼一句"去拿你要的"
  await walkNear('clinic:manual');
  await until(() => K((C) => C.store()), 8000);
  await sleep(300);
  await shot('window-keeper');
  check(await tapThing('clinic:manual', '手册', 'probe', closeupOpen), '门口的器材手册');
  await sleep(300);
  await shot('manual');
  await xCloseup('✕', 'probe');
  check(await tapThing('clinic:shelf-A', 'A 架', 'core', stageOpen), 'A 架 = 货架那一幕');
    check(await K((C) => C.store()), '进器材库门口时管器材的人招呼了"去拿你要的"（不用点窗口）');
  await sleep(600);
  await shot('stage-shelf');
  const lv2 = await sw('level-2');
  if (lv2) await tap(lv2.x, lv2.y, '第 2 层', 'core');
  await until(async () => !(await stageOpen()), 4000);
  check((await K((C) => C.held())) === 'damp', '手里拿着避震器', await K((C) => C.held()));
  // 回去递给他
  check(await tapThing('visit', '点他', 'core', async () => (await ringOpts()).length === 5), '回来点他');
  await pickRing(3, '给', 'core');
  check(await until(stageOpen, 4000), '给（手里有东西）= 递东西那一幕');
  await sleep(500);
  await shot('stage-give');
  const itemS = await sw('stage-item');
  const racket = await sw('racket');
  const cheques0 = (await st()).cheques.length;
  if (itemS && racket) await drag([itemS.x, itemS.y], [racket.x, racket.y + 20], '拖到他拍子上', 'core');
  await sleep(700);
  await shot('stage-give-done');
  await until(async () => !(await stageOpen()), 4000);
  await sleep(300);
  await shot('done-cheque');
  // UI 代理：INTEG 把 given() 里的 host.done + sayLong 换成 kit2.cheer 以后的样子（这里直接调，数和那一句照这一位的）
  await game((G) => G.host.kit2.cheer({ title: '哈罗德 好了', amount: 28, unit: 'clinic-cheque', line: '我试试看' }));
  await sleep(1000);
  await shot('done-cheer-preview');
  check(await page.evaluate(() => !!document.querySelector('.k2-cheer')), '完成那一下在画面中间');
  await sleep(1200);
  check(await page.evaluate(() => !document.querySelector('.k2-cheer')), '一两秒后自己收起');
  const s1 = await st();
  check(s1.cheques.length === cheques0 + 1, '一张支票', s1.cheques);
  t1 = end();
  // 存支票（前台）
  begin('存支票');
  const c0 = await cash();
  await tapThing('clinic:bank', '前台', 'core', closeupOpen);
  await sleep(400);
  await shot('bank');
  const ch = await rects('.k2c-shade .k2c-item');
  const z2 = await rect('.k2c-shade .k2c-zone');
  for (const c of ch) if (z2) await drag([c.x, c.y], [z2.x, z2.y], '拖支票', 'core');
  await until(async () => !(await closeupOpen()), 3000);
  const c1 = await cash();
  check(c1 > c0, '存了支票，钱变多', { c0, c1 });
  end();

  }
  if (only('4')) {
  // ═════ 四、熟了：跳过平板，直接穿线 ═════
  await K((C) => C.spawn('june', 'long-soft'));
  await until(async () => (await st()).visit?.who === 'june' && (await K((C) => C.pts())).some((p) => p.who === 'june' && p.mode === 'sit'), 30000);
  begin('熟了跳过平板（出底线 → 穿线换硬线）');
  await tapThing('visit', '点她', 'core', async () => (await ringOpts()).length === 5);
  await pickRing(0, '对话', 'probe');
  await sleep(700);
  await pickRing(3, '给', 'core');
  await pickRing(0, '穿线', 'core');
  check(await until(stageOpen, 25000), '穿线 = 走到穿线机、穿线台那一幕');
  await sleep(600);
  await shot('stage-stringer');
  const poly = await sw('spool-poly');
  const rk = await sw('racket');
  if (poly && rk) await drag([poly.x, poly.y], [rk.x, rk.y], '拖硬线卷', 'core');
  await sleep(500);
  await okStage();
  await sleep(500);
  t4 = end();
  check((await st()).history.some((h) => h.who === 'june' && h.give === 'poly'), '给了：换硬线');

  }
  if (only('fit')) {
  // ═════ 体能室、查拍子（一位喘的：体能分得开；再查拍子看一眼） ═════
  await K((C) => C.spawn('carmen', 'gas-dry'));
  await until(async () => (await st()).visit?.who === 'carmen' && (await K((C) => C.pts())).some((p) => p.who === 'carmen' && p.mode === 'sit'), 30000);
  await tapThing('visit', '点她', 'probe', async () => (await ringOpts()).length === 5);
  await pickRing(2, '测', 'probe');
  await pickRing(1, '体能', 'probe');
  check(await until(stageOpen, 25000), '体能 = 跑步机那一幕');
  await sleep(500);
  const hb = await rect('.cl-hold');
  if (hb) await holdAt(hb.x, hb.y, 3500);
  await shot('stage-treadmill');
  if (hb) await holdAt(hb.x, hb.y, 5000);
  await until(async () => !!(await rect('.cl-print')), 6000);
  await sleep(500);
  await shot('stage-treadmill-print');
  check((await st()).visit?.seen.includes('fit'), '测满打印（查过：体能）');
  await xStage();
  await tapThing('visit', '点她', 'probe', async () => (await ringOpts()).length === 5);
  await pickRing(2, '测', 'probe');
  await pickRing(2, '查拍子', 'probe');
  check(await until(stageOpen, 25000), '查拍子 = 拍子放在穿线机上');
  await sleep(500);
  for (const part of ['strings', 'damp', 'handle', 'frame-tip']) {
    const p = await sw(part);
    if (p) await tap(p.x, p.y, part, 'probe');
    await sleep(250);
  }
  await sleep(400);
  await shot('stage-check');
  check((await st()).visit?.seen.includes('check'), '查拍子：检查单填满');
  await xStage();
  // 让她走（下一段要空着）
  await tapThing('visit', '点她', 'core', async () => (await ringOpts()).length === 5);
  await pickRing(4, '让她走', 'core');

  }
  if (only('urgent')) {
  // ═════ 二、急的 ═════
  await hour(14.0);
  const ug = await K((C) => C.urgent('patrick', 'heat'));
  log('急病人', ug, await game((G) => G.s().clock));
  await sleep(800);
  begin('急的（中暑：冰袋 + 电解质）');
  await walkNear('urgent');
  await shot('urgent');
  const strip = await page.evaluate(() => document.querySelector('.k2-strip')?.textContent ?? '');
  log('窄条', strip);
  await walkNear('clinic:chest');
  await until(() => K((C) => C.store()), 8000);
  await tapThing('clinic:chest', '冰柜', 'core', async () => (await K((C) => C.held())) === 'ice');
  check((await K((C) => C.held())) === 'ice', '冰柜里拿了冰袋');
  check(await tapThing('urgent', '点他', 'core', async () => (await ringOpts()).length === 2), '点急病人 = 圆环');
  await pickRing(0, '给', 'core');
  await until(stageOpen, 4000);
  await sleep(400);
  let a = await sw('stage-item');
  let b = await sw('stage-person');
  if (a && b) await drag([a.x, a.y], [b.x, b.y - 60], '拖冰袋', 'core');
  await until(async () => !(await stageOpen()), 4000);
  await tapThing('clinic:shelf-C', 'C 架', 'core', stageOpen);
  await sleep(400);
  const l2 = await sw('level-2');
  if (l2) await tap(l2.x, l2.y, '第 2 层（电解质）', 'core');
  await until(async () => !(await stageOpen()), 4000);
  await tapThing('urgent', '点他', 'core', async () => (await ringOpts()).length === 2);
  await pickRing(0, '给', 'core');
  await until(stageOpen, 4000);
  await sleep(300);
  a = await sw('stage-item');
  b = await sw('stage-person');
  if (a && b) await drag([a.x, a.y], [b.x, b.y - 60], '拖电解质', 'core');
  await sleep(600);
  await shot('urgent-saved');
  await until(async () => !(await stageOpen()), 4000);
  check(!(await st()).urgent, '两样都给到，救下来了');
  t2 = end();

  }
  if (only('wrong')) {
  // ═════ 三、做错的：第三天回来 ═════
  await hour(15.0);
  const pool = await K((C) => C.pool());
  const hurtWho = pool.find((id) => !['harold', 'june', 'carmen', 'patrick'].includes(id)) ?? 'hector';
  await K((C, w) => C.spawn(w, 'elbow-hurt'), hurtWho);
  await until(async () => (await st()).visit?.case === 'elbow-hurt' && (await K((C) => C.pts())).some((p) => p.mode === 'sit' && p.key.startsWith('pt:')), 30000);
  begin('做错（真伤了的人让他去上课）');
  await tapThing('visit', '点他', 'core', async () => (await ringOpts()).length === 5);
  await pickRing(3, '给', 'core');
  await pickRing(2, '上课', 'core');
  end();
  const wrongWho = (await st()).history.at(-1)?.who;
  await sleep(1500);
  await setDay(3, 13.6);
  await sleep(2500);
  const sv = await st();
  check(sv.visit?.repeat === true && sv.visit?.who === wrongWho, '第三天他回来了（复诊）', {
    visit: sv.visit,
    waiting: sv.waiting,
    outcomes: sv.outcomes,
    clock: await game((G) => G.s().clock),
  });
  await until(async () => (await K((C) => C.pts())).some((p) => p.key === `pt:${sv.visit?.n}` && p.mode === 'sit'), 30000);
  await tapThing('visit', '点他', 'probe', async () => (await ringOpts()).length === 5);
  await shot('comeback-limp');
  await pickRing(0, '对话（揭晓）', 'probe');
  await until(closeupOpen, 4000);
  await sleep(400);
  await shot('comeback-paper');
  const paper = await page.evaluate(() => document.querySelector('.k2c-shade')?.textContent ?? '');
  check(paper.includes('上回') && paper.includes('其实是'), '复诊那张纸：上回给的、其实是……', paper);
  await xCloseup();
  // 小黑板：见分晓以后的经验写在上面（理疗室北墙）
  if (await tapThing('clinic:board', '小黑板', 'probe', closeupOpen)) {
    await sleep(300);
    await shot('board');
    log('小黑板', await page.evaluate(() => document.querySelector('.k2c-shade')?.textContent ?? ''));
    await xCloseup();
  }
  // 第二天来道谢的人（给对了的）：点他 = 他一句 + 老教练那句经验
  const ty = (await K((C) => C.pts())).find((p) => p.key.startsWith('ty:'));
  log('道谢的人', ty ?? null);
  if (ty) {
    await tapThing(ty.key, '道谢', 'probe', async () => !(await K((C) => C.pts())).some((p) => p.key === ty.key && p.mode !== 'walk'));
    await sleep(400);
    await shot('thanks');
  }
  }
  if (only('land')) {
  // ═════ 横屏一张 ═════
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(800);
  await shot('landscape-world');
  await K((C) => C.look());
  await until(stageOpen, 4000);
  await sleep(600);
  await shot('landscape-portrait');
  await xStage();
  await page.setViewportSize({ width: 390, height: 844 });

  }
  // ═════ 手指门槛（review-2 第二节第 2 条）═════
  if (only('gate')) {
    await K((C) => C.calm());
    const pool2 = await K((C) => C.pool());
    const gw = pool2.find((id) => !['harold', 'june', 'carmen', 'patrick', 'hector'].includes(id)) ?? 'june';
    await K((C, w) => C.spawn(w, 'long-open'), gw);
    await until(async () => (await K((C) => C.pts())).some((p) => p.who === gw && p.mode === 'sit'), 40000);
    // ① 他坐下、头上 "!" 起，手指走过去点出他的圆环要几秒
    const g0 = Date.now();
    await tapThing('visit', '点他', 'core', async () => (await ringOpts()).length === 5);
    const sec = Math.round((Date.now() - g0) / 100) / 10;
    log('门槛① 他坐下到点出圆环（秒）', sec);
    // ② 退开 3 米再点他，10 次里出圆环几次
    let hits = 0;
    for (let i = 0; i < 10; i++) {
      const me = await game((G) => {
        const d = G.host.director.position;
        return G.host.play.project(new d.constructor(d.x, d.y + 0.5, d.z), innerWidth, innerHeight);
      });
      const him = await K((C) => C.where('visit'));
      if (!him) break;
      const dx = me.x - him.x;
      const dy = me.y - him.y;
      const l = Math.hypot(dx, dy) || 1;
      await holdAt(Math.max(20, Math.min(innerW - 20, me.x + (dx / l) * 90)), Math.max(200, Math.min(innerH - 130, me.y + (dy / l) * 90)), 900);
      await sleep(300);
      const w = await K((C) => C.where('visit'));
      if (w) await page.touchscreen.tap(w.x, w.y);
      if (await until(async () => (await ringOpts()).length === 5, 6000)) hits++;
    }
    log('门槛② 退开 3 米再点他 10 次，出圆环', hits);
    check(hits >= 9, '退开再点他 10 次 ≥ 9 次出圆环', hits);
    // ③ 站在理疗室的平板跟前连按动作键 30 下：误开人物卡
    await tapThing('clinic:tablet2', '平板', 'probe', closeupOpen);
    await xCloseup();
    let cards = 0;
    for (let i = 0; i < 30; i++) {
      const act = await rect('.pxh-act');
      if (act) await page.touchscreen.tap(act.x, act.y);
      await sleep(120);
      if (
        await page.evaluate(() => {
          const c = document.querySelector('.pxs-card');
          return !!c && !c.closest('[hidden]');
        })
      )
        cards++;
      const x = await rect('.k2c-shade .k2c-x');
      if (x) await page.touchscreen.tap(x.x, x.y);
    }
    if (await closeupOpen()) await xCloseup();
    log('门槛③ 平板跟前连按动作键 30 下，误开人物卡', cards);
    check(cards === 0, '连按动作键误开人物卡 = 0', cards);
    await shot('after-gate');
    log('gate 之后', await K((C) => ({ pts: C.pts(), visit: C.s().visit?.who, held: C.held() })), await game((G) => G.stage()), await closeupOpen());
    gate.sec = sec;
    gate.hits = hits;
    gate.cards = cards;
    await tapThing('visit', '点他', 'core', async () => (await ringOpts()).length === 5);
    await pickRing(4, '让他走', 'core');
  }

  log('summary', { one: t1, skip: t4, urgent: t2, gate, fails });
};
