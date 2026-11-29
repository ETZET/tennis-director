// S6 穿线台 + 设施故障的试玩脚本（stplay.mjs），第 4 版（review-3：点人圆环、手的特写、病人走来找你）：
//   一、手指门槛（review-2 第二节第 2 条）：CDP 真触摸、不传送。开局的位置上来一位会员，他自己走过来找总监；量：
//       ① 他来了到手指点他、出他的圆环的秒数（以前是"走到穿线间拿到说话"，52–64 秒）；
//       ② 退开 3 米再点他，10 次里出他的圆环几次（要 ≥ 9）；
//       ③ 他去场上以后，手指一路点地面走进穿线间、站在柜台边连按动作键 30 下，误开人物卡几次（要 = 0）。
//   二、一整圈（远路可以传送）：每一单从"看见"（他头上 "!" / 你点到他）到开完，数手指点了几下（≤ 4；查的那几下单独数）：
//       哈罗德（真伤了）：问 → 看拍子（台面特写）→ 看挥拍（他回场上，走过去再看）→ 说 → 去看理疗（对的）
//       琼（球老出底线，该换硬线）：总监在穿线间，她从正门走进来找你，点她 → 开方 → 穿线机特写里拧旋钮加磅（猜错）→ ✓
//       第三位（震手，没避震器）：开方 → 从盒子里拖一个避震器 → ✓（对的）
//       第四位：问 → 走到小黑板前（特奥多拉说下一步看什么）→ 点黑板 → 回去说 → 交给戴尔
//       → 第二天：哈罗德来道谢（"!"，一句 + 经验）、戴尔回话、小黑板 "?" → 第三天：琼一瘸一拐来找你，问 = 复诊病历纸
//       → 开方换硬线 → 发球机：点它 → 看一眼 → 机器特写 → 细看 → 点错零件 → 修错 → 等零件 → 点对零件 → 修好 → 小黑板 → 日志。
//   横屏（W > H）只跑一小段：来访 → 圆环 → 穿线机特写。
// 跑：PORT=5324 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/clinic.mjs ~/workspace/tennis-director-refs/stier/clinic/r3
export default async ({ page, shot, game, step, log, sleep, W, H }) => {
  let cdp;
  const touch = async (type, pts) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  };
  /** 手指点了几下（一单从看见开始数）；查的那几下另记 */
  let taps = 0;
  let probeTaps = 0;
  const rectOf = (sel) =>
    page.evaluate((s) => {
      const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
    }, sel);
  const tapAt = async (x, y, probe = false) => {
    await page.touchscreen.tap(x, y);
    if (probe) probeTaps++;
    else taps++;
  };
  const tapSel = async (sel, probe = false, quiet = false) => {
    const r = await rectOf(sel);
    if (!r) {
      if (!quiet) log('  没找到', sel);
      return false;
    }
    await tapAt(r.x, r.y, probe);
    return true;
  };
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const label = () => game((G) => G.host.play.ui().use);
  const s6pos = () => game(() => window.__s6.pos());
  const ringOpen = () => game((G) => G.host.kit2.ringOpen());
  const ringIds = () =>
    page.evaluate(() => [...document.querySelectorAll('.k2-ring .opt')].map((e) => e.dataset.id));
  const closeupOpen = () => game((G) => G.host.kit2.closeupOpen());
  const cardOpen = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.pxc-top, .cast-card')].some((e) => e.getBoundingClientRect().width > 0),
    );
  /** 病人在屏幕上的位置（头和肩之间） */
  const whoAt = (name) =>
    game(
      (G, n) => {
        const o = G.host.scene.getObjectByName(n) ?? (n.startsWith('cast:') ? G.host.cast?.objOf(n.slice(5)) : null);
        if (!o || !o.parent) return null;
        const V = o.position.constructor;
        const p = new V();
        o.getWorldPosition(p);
        p.y += 1.25;
        return G.host.play.project(p, innerWidth, innerHeight);
      },
      name,
    );
  const curName = async () => {
    const r = await game(() => {
      const s = window.__s6.state();
      const v = s.visit;
      return v ? `s6:visitor:${v.where === 'court' ? 'court' : 'in'}:${v.who}` : null;
    });
    return r;
  };
  /** 手指点病人（出他的圆环） */
  const tapPatient = async (probe = false) => {
    const n = await curName();
    const s = n ? await whoAt(n) : null;
    if (!s) {
      log('  病人不在画面上', n);
      return false;
    }
    await tapAt(s.x, s.y, probe);
    await sleep(450);
    return ringOpen();
  };
  const ring = async (id, probe = false) => {
    await sleep(350);
    const ok = await tapSel(`.k2-ring .opt[data-id="${id}"]`, probe);
    await sleep(500);
    return ok;
  };
  const cuX = (probe = false) => tapSel('.k2c-x', probe);
  const cuOk = () => tapSel('.k2c-ok');
  /** 特写里拖一样东西进区域（CDP 触摸，一笔） */
  const dragItem = async (id) => {
    const a = await rectOf(`.k2c-item[data-id="${id}"]`);
    const b = await rectOf('.k2c-zone');
    if (!a || !b) return log('  拖不了', id, a, b);
    await touch('touchStart', [{ x: a.x, y: a.y, id: 1 }]);
    for (let k = 1; k <= 10; k++) {
      await touch('touchMove', [{ x: a.x + ((b.x - a.x) * k) / 10, y: a.y + ((b.y - a.y) * k) / 10, id: 1 }]);
      await sleep(30);
    }
    await touch('touchEnd', []);
    taps++;
    await sleep(400);
  };
  /** 拧旋钮：按住从 12 点沿着圆拖到 deg（−135 … 135） */
  const turnKnob = async (deg) => {
    const k = await rectOf('.k2c-knob canvas');
    if (!k) return log('  没有旋钮');
    const R = Math.max(18, k.w * 0.45);
    const at = (d) => ({ x: k.x + Math.sin((d * Math.PI) / 180) * R, y: k.y - Math.cos((d * Math.PI) / 180) * R, id: 1 });
    await touch('touchStart', [at(0)]);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', [at((deg * i) / 12)]);
      await sleep(30);
    }
    await touch('touchEnd', []);
    taps++;
    await sleep(300);
  };
  /** 手指按住不放、沿着折线拖着走（同第 3 版） */
  const drag = async (pts, re = null, maxMs = 90000, near = 0.6) => {
    const t0 = Date.now();
    let i = 0;
    let down = false;
    let fx = 0;
    let fy = 0;
    let lb = '';
    while (Date.now() - t0 < maxMs && i < pts.length) {
      const [x, z] = pts[i];
      const r = await game(
        (G, [x, z]) => {
          const d = G.host.director.position;
          const V = d.constructor;
          const s = G.host.play.project(new V(x, d.y, z), innerWidth, innerHeight);
          return { p: [d.x, d.z], s, lb: G.host.play.ui().use };
        },
        [x, z],
      );
      lb = r.lb;
      if (re?.test(lb || '')) break;
      const last = i === pts.length - 1;
      if (Math.hypot(r.p[0] - x, r.p[1] - z) < (last ? near : 1.2)) {
        i++;
        continue;
      }
      const sx = Math.max(20, Math.min(W - 20, r.s.x));
      const sy = Math.max(120, Math.min(H - 230, r.s.y));
      if (down && Math.hypot(sx - fx, sy - fy) > 50) {
        await touch('touchEnd', []);
        down = false;
      }
      if (!down) {
        fx = sx;
        fy = sy;
        await touch('touchStart', [{ x: fx, y: fy, id: 1 }]);
        down = true;
      } else await touch('touchMove', [{ x: fx, y: fy, id: 1 }]);
      await sleep(40);
    }
    if (down) await touch('touchEnd', []);
    await sleep(150);
    return label();
  };
  const holdTo = (x, z, re = null, maxMs = 8000, near = 0.6) => drag([[x, z]], re, maxMs, near);
  /** 点地面走（手指点一下 = 寻路走过去）：每 7 米一个点 */
  const tapWalk = async (pts0) => {
    const pts = [];
    let prev = await pos();
    for (const q of pts0) {
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - prev[0], q[1] - prev[1]) / 7));
      for (let i = 1; i <= n; i++) pts.push([prev[0] + ((q[0] - prev[0]) * i) / n, prev[1] + ((q[1] - prev[1]) * i) / n]);
      prev = q;
    }
    let n = 0;
    for (const [x, z] of pts) {
      for (let k = 0; k < 3; k++) {
        const s = await game(
          (G, [x, z]) => {
            const d = G.host.director.position;
            return G.host.play.project(new d.constructor(x, d.y, z), innerWidth, innerHeight);
          },
          [x, z],
        );
        await page.touchscreen.tap(Math.max(10, Math.min(W - 10, s.x)), Math.max(110, Math.min(H - 220, s.y)));
        n++;
        let last = await pos();
        let still = 0;
        for (let t = 0; t < 60; t++) {
          await sleep(250);
          const p = await pos();
          if (Math.hypot(p[0] - x, p[1] - z) < 1.5) break;
          still = Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.05 ? still + 1 : 0;
          last = p;
          if (still >= 4) break;
        }
        const p = await pos();
        if (Math.hypot(p[0] - x, p[1] - z) < 1.5) break;
      }
    }
    return n;
  };
  const st = () =>
    game(() => {
      const s = window.__s6.state();
      return {
        visit: s.visit && { who: s.visit.who, case: s.visit.case, seen: s.visit.seen, where: s.visit.where, repeat: s.visit.repeat },
        waiting: s.waiting && { who: s.waiting.who, case: s.waiting.case },
        right: s.right,
        wrong: s.wrong,
        handed: s.handed,
        lessons: s.lessons,
        fault: s.fault,
        outcomes: s.outcomes.map((o) => [o.who, o.remedy, o.right, o.day]),
      };
    });
  const clock = () => game((G) => G.s().clock);
  const quiet = () =>
    game(() => {
      const s = window.__s6.state();
      s.newToday = 9;
      s.next = { day: 9, minute: 600 };
      s.nextFault = { day: 9, minute: 600 };
    });
  const waitFor = async (fn, ms = 30000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await fn()) return (Date.now() - t0) / 1000;
      await sleep(250);
    }
    return null;
  };
  /** 等病人走到总监跟前（或者进了穿线间站定） */
  const waitMet = () => waitFor(async () => {
    const p = await s6pos();
    return p.win && (p.mode === 'met' || (p.mode === 'room' && p.arrived));
  }, 60000);
  const pool = () => game(() => window.__s6.S6.patientPool());
  const counts = {};
  const startCount = () => {
    taps = 0;
    probeTaps = 0;
  };
  const endCount = (key) => {
    counts[key] = { taps, probeTaps };
    log(`  【${key}】从看见到开完：${taps} 下（查的 ${probeTaps} 下另算）`);
  };

  // ════ 横屏：只跑一小段 ════
  if (W > H) {
    await quiet();
    await game((G) => G.hour(9.4));
    await step(1);
    await game(() => window.__s6.spawn('harold', 'elbow-tight'));
    await waitMet();
    await sleep(600);
    await shot('land-come');
    await tapPatient();
    await shot('land-ring');
    await ring('s6:rx');
    await waitFor(closeupOpen, 60000);
    await sleep(600);
    await shot('land-machine');
    log('landscape', { ring: await ringIds(), closeup: await closeupOpen() });
    return;
  }

  // ════ 一、手指门槛 ════
  await shot('start');
  log('start pos', await pos(), await clock());
  await quiet();
  await game((G) => G.hour(9.4));
  await step(1);
  await game(() => window.__s6.spawn('harold', 'elbow-hurt'));
  const t0 = Date.now();
  const metSec = await waitMet();
  log(`  哈罗德走到总监跟前：${metSec?.toFixed(1)} 秒`, await s6pos());
  await shot('come-bang');
  log('  visits', await game((G) => ({ active: G.host.visits.active(), queued: G.host.visits.queued() })));
  startCount();
  const r1 = await tapPatient();
  const secsToEntry = ((Date.now() - t0) / 1000).toFixed(1);
  log(`门槛① 他来了到手指点出他的圆环：${secsToEntry} 秒（圆环 ${r1}，${JSON.stringify(await ringIds())}）`);
  await shot('ring');
  // ② 退开 3 米再点他
  let got = 0;
  for (let i = 0; i < 10; i++) {
    const me = await pos();
    const hp = (await s6pos()).win;
    const dx = me[0] - hp[0];
    const dz = me[1] - hp[1];
    const d = Math.hypot(dx, dz) || 1;
    // 往背离他的方向退（隔一次换个方向，免得撞墙）
    const sg = i % 2 ? 1 : -1;
    const tx = hp[0] + (dx / d) * 3.2 + (i % 2 ? 0 : (sg * dz) / d) * 1.5;
    const tz = hp[1] + (dz / d) * 3.2 + (i % 2 ? 0 : (-sg * dx) / d) * 1.5;
    await holdTo(tx, tz, null, 5000, 0.6);
    await sleep(300);
    const before = await ringOpen();
    if (before) await game((G) => G.host.kit2.ringClose());
    const ok = await tapPatient(true);
    if (ok) got++;
    else log('  第', i + 1, '次没出圆环', await pos(), await s6pos());
    await game((G) => G.host.kit2.ringClose());
    await sleep(200);
  }
  log(`门槛② 退开 3 米再点他，10 次里出他的圆环：${got}`);

  // ════ 二、哈罗德：问 → 看拍子 → 看挥拍 → 说 → 理疗 ════
  await waitFor(async () => !(await game((G) => G.host.play.isBusy())), 4000);
  startCount();
  await tapPatient();
  await ring('talk', true); // 问
  await sleep(500);
  await shot('ask-say');
  log('  问过以后圆环', await ringIds());
  await ring('s6:look', true); // 看拍子：他递过来
  await waitFor(closeupOpen, 8000);
  await sleep(500);
  await shot('racket-counter');
  await cuX(true);
  await sleep(400);
  await shot('chart');
  await tapSel('.s6-chart', true);
  await sleep(600);
  await shot('chart-paper');
  await cuX(true);
  await tapPatient(true);
  await ring('s6:swing', true); // 看挥拍：他回场上
  await sleep(1800);
  await shot('go-hit');
  log('after racket+swing ask', await st());

  // ③ 手指一路点地面走进穿线间，站在柜台边连按动作键 30 下
  const nWalk = await tapWalk([
    [30, -6.5],
    [0, -6.5],
    [-30, -6.5],
    [-38.5, -9],
    [-43.5, -19.5],
    [-44.9, -21],
    [-47.3, -21],
    [-50.5, -21.8],
    [-56.2, -22.8],
    [-56.9, -23.6],
    [-56.9, -25.4],
  ]);
  await holdTo(-56.35, -25.7, null, 6000, 0.4);
  await shot('counter');
  let misOpen = 0;
  let ours = 0;
  // 连按的 30 下不算进"一单几下"（第 0 波合 main 以后空着的动作键也留着位置，按得到，会被 tapSel 数进去）
  const tapsBeforeMash = taps;
  for (let i = 0; i < 30; i++) {
    const lb = await label();
    if (lb) ours++;
    await tapSel('.pxh-use', false, true);
    await sleep(160);
    if (await cardOpen()) {
      misOpen++;
      await game((G) => G.host.cast?.close());
      await sleep(200);
    }
    if (await closeupOpen()) await game((G) => G.host.kit2.closeupClose());
    await game((G) => G.host.kit2.ringClose());
  }
  taps = tapsBeforeMash;
  log(`门槛③ 走进穿线间（点地面 ${nWalk} 下）柜台边连按动作键 30 下：误开人物卡 ${misOpen} 次（其中 ${ours} 次动作键上有字）`);

  // 场边看挥拍（远路传送），然后当场说：去看理疗
  await game((G) => G.host.play.teleport(34.9, 9.5, Math.PI));
  await step(1.5);
  await tapPatient(true); // 点他（远一点，自己走过去）
  log('  场上圆环', await ringIds());
  await shot('court-ring');
  await ring('s6:swing', true);
  await sleep(2000);
  await shot('watching');
  await waitFor(async () => (await st()).visit?.seen.includes('swing'), 12000);
  await sleep(400);
  await shot('swing-said');
  await tapPatient();
  await ring('talk'); // 说
  await sleep(300);
  await shot('tell-ring');
  log('  说的圆环', await ringIds());
  await ring('s6:physio');
  await sleep(500);
  await shot('physio-done');
  endCount('哈罗德 · 都查了 · 去看理疗');
  log('after harold', await st(), await game((G) => G.s().cash));

  // ════ 琼：总监在穿线间，她从会所正门走进来找你；点她 → 开方 → 穿线机特写里拧旋钮加磅（猜） ════
  await game((G) => G.host.play.teleport(-56.6, -27.0, Math.PI));
  await step(1);
  await game(() => window.__s6.spawn('june', 'long-soft'));
  await waitMet();
  await sleep(500);
  await shot('june-room');
  startCount();
  await tapPatient();
  await ring('s6:rx');
  await waitFor(closeupOpen, 20000);
  await sleep(600);
  await shot('machine');
  await turnKnob(90);
  await sleep(300);
  await shot('machine-knob');
  await cuOk();
  await sleep(2400);
  await shot('june-done');
  endCount('琼 · 不查 · 拧旋钮加磅');
  log('after june', await st());

  // ════ 第三位：震手（没避震器）→ 开方 → 拖一个避震器 ════
  const ids = (await pool()).filter((x) => !['harold', 'june'].includes(x));
  const p3 = ids[0];
  const p4 = ids[1];
  await game((G, w) => window.__s6.spawn(w, 'buzz-damp'), p3);
  await waitMet();
  await sleep(400);
  await shot('p3-come');
  startCount();
  await tapPatient();
  await ring('s6:rx');
  await waitFor(closeupOpen, 20000);
  await sleep(500);
  await dragItem('damp');
  await shot('machine-damp');
  await cuOk();
  await sleep(2400);
  endCount('第三位 · 不查 · 拖避震器');
  log('after p3', p3, await st());

  // ════ 第四位：问 → 小黑板（特奥多拉说下一步）→ 说 → 交给戴尔 ════
  await game((G, w) => window.__s6.spawn(w, 'buzz-frame'), p4);
  await waitMet();
  startCount();
  await tapPatient();
  await ring('talk', true);
  await sleep(600);
  await game((G) => G.host.kit2.ringClose());
  await holdTo(-55.35, -32.3, null, 9000, 0.5);
  await sleep(700);
  log('  黑板前的下一步', await game(() => window.__s6.hint()));
  await shot('board-hint');
  await tapSel('.pxh-use', true);
  await sleep(700);
  await shot('board-closeup');
  await cuX(true);
  await tapPatient();
  await ring('talk');
  await ring('s6:hand');
  await sleep(600);
  await shot('hand-done');
  endCount('第四位 · 问 · 交给戴尔');
  log('after p4', p4, await st());

  // ════ 第二天：哈罗德道谢、戴尔回话、小黑板 "?" ════
  await game((G) => {
    G.host.day.total = 24 + 8.9;
  });
  await step(1.5);
  await quiet();
  await game((G) => G.host.play.teleport(-48.5, -21.6, -Math.PI / 2));
  await game((G) => {
    G.host.day.total = 24 + 11.5;
  });
  await step(6);
  await game((G) => {
    for (const id of G.host.visits.queued()) if (id.startsWith('rumor')) G.host.visits.cancel(id);
  });
  await game((G) => G.hour(G.s().clock.minute / 60 + 0.4));
  await step(6);
  log('day2', await clock(), await st(), await s6pos());
  log('visits', await game((G) => ({ active: G.host.visits.active(), queued: G.host.visits.queued() })));
  const thankName = (await game((G) => (G.host.cast?.objOf('harold') ? 'cast:harold' : 's6:visitor:thank:harold')));
  // 走到他跟前（传送近一点，再点他头上的 "!"）
  const hp = await game((G, n) => {
    const o = n.startsWith('cast:') ? G.host.cast?.objOf('harold') : G.host.scene.getObjectByName(n);
    return o ? [o.position.x, o.position.z] : null;
  }, thankName);
  log('harold at', thankName, hp);
  if (hp) {
    await game((G, [x, z]) => G.host.play.teleport(x + 1.5, z + 1.5, 0), hp);
    await step(2);
    await shot('day2-thanks-bang');
    const s = await whoAt(thankName);
    if (s) await page.touchscreen.tap(s.x, s.y - 20);
    await sleep(1200);
    await shot('day2-thanks-say');
    await sleep(3000);
    await shot('day2-lesson');
  }
  log('after thanks', await s6pos());
  // 戴尔：他在俱乐部就走过去点他
  await game((G) => G.hour(G.s().clock.minute / 60 + 0.4));
  await step(1.5);
  log('visits2', await game((G) => ({ active: G.host.visits.active(), queued: G.host.visits.queued() })));
  const dp = await game((G) => {
    const o = G.host.cast?.objOf('dale');
    return o ? [o.position.x, o.position.z] : null;
  });
  log('dale at', dp);
  if (dp) {
    await game((G, [x, z]) => G.host.play.teleport(x + 1.5, z + 1.5, 0), dp);
    await step(2);
    const s = await whoAt('cast:dale');
    if (s) await page.touchscreen.tap(s.x, s.y - 20);
    await sleep(1500);
    await shot('day2-dale');
    await sleep(3500);
    await shot('day2-dale-lesson');
  }
  await game((G) => G.host.play.teleport(-55.35, -30.6, Math.PI));
  await step(2);
  await shot('board-unread');
  log('board', await s6pos());

  // ════ 第三天：琼一瘸一拐来找你；问 = 复诊病历纸；开方换硬线 ════
  await game((G) => {
    G.host.day.total = 48 + 8.9;
  });
  await step(1.5);
  await quiet();
  await game((G) => G.host.play.teleport(-56.6, -27.0, Math.PI));
  await game((G) => {
    G.host.day.total = 48 + 14.9;
  });
  await step(2);
  log('day3', await clock(), await st(), await s6pos());
  await waitMet();
  await sleep(500);
  await shot('comeback-limp');
  startCount();
  await tapPatient();
  await ring('talk', true);
  await waitFor(closeupOpen, 8000);
  await sleep(500);
  await shot('comeback-paper');
  await cuX(true);
  await sleep(1200);
  await shot('comeback-say');
  await sleep(2500);
  await shot('comeback-lesson');
  // 揭晓完圆环自己回来（第一格换成"说"）；没回来才再点他
  log('  揭晓完圆环', await ringOpen(), await ringIds());
  if (!(await ringOpen())) await tapPatient();
  await ring('s6:rx');
  await waitFor(closeupOpen, 20000);
  await sleep(500);
  await dragItem('poly');
  await cuOk();
  await sleep(2400);
  endCount('琼复诊 · 问 · 拖硬线');
  log('after repeat', await st());

  // ════ 设施故障：发球机卡球 ════
  await game(() => window.__s6.breakThing('machine', 'jam'));
  await game((G) => G.host.play.teleport(24.5, 10.0, 0));
  await step(2);
  await shot('fault-far');
  startCount();
  const thing = async () => {
    const s = await game((G) => {
      const t = window.__s6.pos().thing;
      const d = G.host.director.position;
      return G.host.play.project(new d.constructor(t[0], 1.2, t[1]), innerWidth, innerHeight);
    });
    await tapAt(s.x, s.y);
  };
  await thing();
  await waitFor(closeupOpen, 15000);
  await sleep(500);
  await shot('fault-closeup');
  await tapSel('.k2c-check[data-id="deep"]', true);
  await waitFor(closeupOpen, 8000);
  await sleep(500);
  await shot('fault-deep');
  await tapSel('.k2c-check[data-id="swap"]');
  await cuOk();
  await sleep(2600);
  await shot('fault-botched');
  endCount('发球机 · 细看 · 点错零件');
  log('after botch', await st(), await game((G) => G.s().cash));
  await game((G) => G.hour(G.s().clock.minute / 60 + 0.55));
  await step(2);
  startCount();
  await thing();
  await waitFor(closeupOpen, 15000);
  await sleep(400);
  await tapSel('.k2c-check[data-id="clear"]');
  await cuOk();
  await sleep(2600);
  await shot('fixed');
  endCount('发球机 · 点对零件');
  log('after fix', await st(), await game((G) => G.s().cash));

  // ── 小黑板（攒下的几条）、日志 ──
  await game((G) => G.host.play.teleport(-55.35, -31.6, Math.PI));
  await step(2);
  await holdTo(-55.35, -32.3, null, 4000, 0.4);
  await tapSel('.pxh-use', false, true);
  await sleep(900);
  await shot('board-all');
  await cuX();
  await game((G) => G.kit.log(G.s().log));
  await sleep(600);
  await shot('log');
  log('log', await game((G) => G.s().log.filter((l) => l.f === 's6').map((l) => `${l.day} ${l.text}`)));
  log('SUMMARY', { metSec, secsToEntry, got, misOpen, counts });
};
