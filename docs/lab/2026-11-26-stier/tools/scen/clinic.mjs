// S6 穿线台 + 设施故障的试玩脚本（stplay.mjs，PORT=5308），第 3 版：
//   一、手指门槛（review-2 第二节第 2 条）：CDP 真触摸、不传送。从开局的位置按住地面一路走进会所穿线间，量三个数：
//       ① 开局走到病人跟前、拿到"说话"的秒数；② 退开 3 米再按住走回去，10 次里拿到"说话"几次（要 ≥ 9）；
//       ③ 他去场上以后，站在穿线柜台边连按动作键 30 下，误开人物卡几次（要 = 0）。跳时间、叫病人来用调试钩子，手的操作不用。
//   二、一整圈（远路可以传送）：说话 → 看拍子（只给事实）→ 场边看挥拍（窗口又来一位）→ 开对（真伤了 → 理疗）
//       → 第二位不看拍子直接开（小按钮，猜错）→ 第三位交给戴尔
//       → 第二天：开对的人来穿线间门口道谢、戴尔回话、小黑板上多了两条 → 第三天：开错的一瘸一拐回来，复诊卡揭晓
//       → 发球机：看一眼 → 细看 → 修错（零件要等）→ 修对，小黑板记一条 → 日志。
// 跑：PORT=5308 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/clinic.mjs ~/workspace/tennis-director-refs/stier/clinic/round-3
export default async ({ page, shot, tap, game, step, log, sleep, W, H }) => {
  // ── 手指：按住走用 CDP 的触摸事件，点一下用 touchscreen.tap ──
  let cdp;
  const rectOf = (sel) =>
    page.evaluate((s) => {
      const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }, sel);
  /** 手指点一个界面元素（CDP 触摸，按 90 毫秒） */
  const fingerTap = async (sel) => {
    const r = await rectOf(sel);
    if (!r) return false;
    await page.touchscreen.tap(r.x, r.y);
    return true;
  };
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const label = () => game((G) => G.host.play.ui().use);
  /**
   * 手指按住不放、沿着折线拖着走（像真的手指：按下以后跟着目标挪，不抬起）。每一步只问一次页面：总监在哪、动作键上是什么、下一个点在屏幕哪。
   * 中间的点 1.2 米内就换下一个；最后一个点 near 米内、或者动作键上出现要的字（re）就松手
   */
  const drag = async (pts, re = null, maxMs = 90000, near = 0.6) => {
    cdp ??= await page.context().newCDPSession(page);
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
          const veil = [...document.querySelectorAll('.kit-veil')].some((e) => e.getBoundingClientRect().width > 0);
          return { p: [d.x, d.z], s, lb: G.host.play.ui().use, veil };
        },
        [x, z],
      );
      lb = r.lb;
      if (r.veil) {
        if (down) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        down = false;
        log('  （路上有卡弹出来，收起）');
        await dismiss();
        continue;
      }
      if (re?.test(lb || '')) break;
      const last = i === pts.length - 1;
      if (Math.hypot(r.p[0] - x, r.p[1] - z) < (last ? near : 1.2)) {
        i++;
        continue;
      }
      // 手指按住不动（一动就算拖画面）；目标在屏幕上跑开 50 像素以上才抬起来重按
      const sx = Math.max(20, Math.min(W - 20, r.s.x));
      const sy = Math.max(120, Math.min(H - 230, r.s.y));
      if (down && Math.hypot(sx - fx, sy - fy) > 50) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        down = false;
      }
      if (!down) {
        fx = sx;
        fy = sy;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fx, y: fy, id: 1 }] });
        down = true;
      } else await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: fx, y: fy, id: 1 }] });
      await sleep(40);
    }
    if (down) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(150);
    return label();
  };
  const holdTo = (x, z, re = null, maxMs = 8000, near = 0.6) => drag([[x, z]], re, maxMs, near);
  /** 沿折线走，每 3 米一个点 */
  const path = async (pts0, re = null) => {
    const p0 = await pos();
    const pts = [];
    let prev = p0;
    for (const q of pts0) {
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - prev[0], q[1] - prev[1]) / 3));
      for (let i = 1; i <= n; i++) pts.push([prev[0] + ((q[0] - prev[0]) * i) / n, prev[1] + ((q[1] - prev[1]) * i) / n]);
      prev = q;
    }
    return drag(pts, re);
  };
  /** 点地面走（手指点一下 = 寻路走过去）：每 7 米一个点，点它在屏幕上的位置，等走到（或停下来）再点下一个 */
  const tapWalk = async (pts0) => {
    const pts = [];
    let prev = await pos();
    for (const q of pts0) {
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - prev[0], q[1] - prev[1]) / 7));
      for (let i = 1; i <= n; i++) pts.push([prev[0] + ((q[0] - prev[0]) * i) / n, prev[1] + ((q[1] - prev[1]) * i) / n]);
      prev = q;
    }
    let taps = 0;
    for (const [x, z] of pts) {
      for (let k = 0; k < 3; k++) {
        const s = await game(
          (G, [x, z]) => {
            const d = G.host.director.position;
            return G.host.play.project(new d.constructor(x, d.y, z), innerWidth, innerHeight);
          },
          [x, z],
        );
        if (s.x < 10 || s.x > W - 10 || s.y < 110 || s.y > H - 220) log('  点不到（在画面外）', [x, z], s);
        await page.touchscreen.tap(Math.max(10, Math.min(W - 10, s.x)), Math.max(110, Math.min(H - 220, s.y)));
        taps++;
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
    return taps;
  };
  const cardOpen = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.pxc-top, .cast-card')].some((e) => e.getBoundingClientRect().width > 0),
    );
  const closeCast = () => game((G) => G.host.cast?.close());
  const dismiss = async () => {
    await page.evaluate(() => {
      for (const v of document.querySelectorAll('.kit-veil')) v.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
    await sleep(300);
  };

  // ── 其余部分用的（远路传送、动作键用钩子） ──
  const use = async () => {
    await game((G) => G.host.play.setUse(true));
    await sleep(120);
    await game((G) => G.host.play.setUse(false));
  };
  const tapSel = async (sel, quiet = false) => {
    const r = await rectOf(sel);
    if (!r) {
      if (!quiet) log('没找到', sel);
      return false;
    }
    await tap(r.x, r.y);
    return true;
  };
  const closeSheets = async () => {
    for (let i = 0; i < 6; i++) {
      if (!(await tapSel('[aria-label="close"]', true)) && !(await tapSel('.kit-sheet .kit-pb', true))) break;
      await sleep(400);
    }
  };
  const ui = () => game((G) => ({ use: G.host.play.ui().use, pick: G.host.play.ui().pick, busy: G.host.play.state().busy }));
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
  const walkNear = async (x, z, sec = 4) => {
    await game((G, a) => G.host.play.walkTo(a[0], a[1]), [x, z]);
    await step(sec);
  };
  const rx = async (label, name) => {
    await sleep(600);
    await shot(`${name}-wheel`);
    const ok = await tapSel(`.kit-wheel .opt[aria-label="${label}"]`);
    await sleep(600);
    await shot(`${name}-card`);
    if (ok) await tapSel('.kit-card .kit-pb.pri');
    await sleep(700);
  };
  const toRoom = async () => {
    await game((G) => G.host.play.teleport(-50.5, -21.6, -Math.PI / 2));
    await step(1);
    await walkNear(-56.9, -23.6, 3);
  };
  const waitArrive = async () => {
    for (let i = 0; i < 60; i++) {
      if ((await game(() => window.__s6.pos())).arrived) return true;
      await sleep(500);
    }
    log('病人没走到');
    return false;
  };
  const talkTo = async () => {
    await waitArrive();
    await walkNear(-56.7, -29.2, 3);
    log('ui at patient', await ui());
    await use();
  };
  const lookRacket = async () => {
    const z = (await game(() => window.__s6.pos())).racket?.[1] ?? -29.6;
    await walkNear(-56.25, z, 2.5);
    log('ui at racket', await ui());
    await use();
    await step(2.8);
  };

  // ════ 一、手指门槛 ════
  await shot('start');
  log('start pos', await pos(), await clock());
  await game((G) => {
    window.__s6.state().nextFault = { day: 9, minute: 600 };
    window.__s6.state().next = { day: 9, minute: 600 };
    G.hour(9.4);
    window.__s6.state().newToday = 9; // 今天不再自己来人（脚本点名谁来）
  });
  await step(1);
  await game(() => window.__s6.spawn('harold', 'elbow-hurt'));
  const t0 = Date.now();
  // 广场 → 会所正门 → 商店街 → 穿线间门 → 屋里
  // 开局在东门里的主路上：手指点地面沿主路往西走到头，斜穿到会所正门，进商店街、穿线间
  const taps = await tapWalk([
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
    [-56.7, -27.6],
  ]);
  await waitArrive();
  const lb0 = await holdTo(-56.7, -29.2, /^说话$/, 12000);
  const secsToEntry = ((Date.now() - t0) / 1000).toFixed(1);
  log(`  路上点了 ${taps} 下地面`);
  log(`门槛① 开局走到病人跟前拿到"说话"：${secsToEntry} 秒（label=${lb0}）`, await pos());
  await shot('finger-entry');
  if (!/^说话$/.test(lb0 || '')) {
    log('门槛① FAIL：手指没走到，传送过去接着量后两个数');
    await game((G) => G.host.play.teleport(-56.9, -26.3, Math.PI));
    await step(1.5);
  }
  let got = 0;
  for (let i = 0; i < 10; i++) {
    await holdTo(-56.9, -26.3, null, 5000, 0.5);
    await sleep(200);
    const lb = await holdTo(-56.7, -29.2, /^说话$/, 6000);
    if (/^说话$/.test(lb || '')) got++;
    else log('  第', i + 1, '次没拿到', lb, await pos());
  }
  log(`门槛② 退开 3 米再走回去，10 次里拿到"说话"：${got}`);
  // 手指按动作键：说话
  await fingerTap('.pxh-use');
  await step(1.5);
  await shot('finger-talk');
  // 他去场上了（穿线间这时安静）：站到穿线柜台边连按 30 下
  await step(3.5);
  await holdTo(-56.35, -25.7, null, 6000, 0.4);
  let misOpen = 0;
  let ours = 0;
  for (let i = 0; i < 30; i++) {
    const lb = await label();
    if (lb) ours++;
    await fingerTap('.pxh-use');
    await sleep(160);
    if (await cardOpen()) {
      misOpen++;
      await closeCast();
      await sleep(200);
    }
  }
  await dismiss();
  log(`门槛③ 柜台边连按动作键 30 下：误开人物卡 ${misOpen} 次（其中 ${ours} 次动作键上有字）`, await pos());

  // ════ 二、一整圈 ════
  log('arrive', await st(), await clock());
  // 趁他在场上热身，窗口来第二位（琼，球老出底线：该换硬线）
  await game(() => window.__s6.spawn('june', 'long-soft'));
  await lookRacket();
  await shot('racket');
  log('after racket', await st());
  await dismiss(); // 收起拍子卡
  await sleep(300);
  await shot('chart');
  await tapSel('.s6-chart');
  await sleep(600);
  await shot('chart-card');
  await dismiss();
  // 去场边看挥拍
  await walkNear(-50.5, -21.6, 5);
  await game((G) => G.host.play.teleport(34.9, 9.5, Math.PI));
  await step(1);
  const spot = (await game(() => window.__s6.pos())).spot;
  await walkNear(spot.stand[0], spot.stand[1], 2.5);
  log('ui at court', await ui());
  await shot('court');
  await use();
  await step(1.6);
  await shot('watching');
  await step(2.2);
  await shot('swing');
  await step(2);
  log('after swing', await st());
  await use();
  await rx('去看理疗', 'right');
  await shot('right-done');
  log('after right', await st(), await game((G) => G.s().cash));

  // 琼接上来：说完话不看拍子，用小按钮直接开（猜"加磅"，错的）
  await toRoom();
  await step(5);
  await talkTo();
  await step(4.5);
  const z = (await game(() => window.__s6.pos())).racket?.[1] ?? -29.6;
  await walkNear(-56.25, z, 2.5);
  log('ui at racket (guess)', await ui());
  await shot('guess-buttons');
  await game((G) => G.host.play.pick());
  await step(1);
  await rx('加磅', 'guess');
  log('after guess', await st());

  // 第三位：阿尔，拍子震手；交给戴尔
  await game(() => window.__s6.spawn('al', 'buzz-frame'));
  await step(10);
  await talkTo();
  await step(4.5);
  await lookRacket();
  await dismiss();
  await sleep(300);
  await use();
  await rx('交给戴尔', 'hand');
  log('after hand', await st());

  // ── 第二天：哈罗德来道谢（穿线间门口）、戴尔回话；小黑板 ──
  await game((G) => {
    G.host.day.total = 24 + 8.9;
  });
  await step(1.5);
  await closeSheets();
  await game(() => {
    const s = window.__s6.state();
    s.newToday = 9;
    s.next = { day: 9, minute: 600 };
  });
  await toRoom();
  await game((G) => {
    G.host.day.total = 24 + 11.5;
  });
  await step(8);
  await closeSheets();
  await shot('day2-thanks');
  log('day2', await clock(), await st(), await game((G) => G.s().log.slice(-6).map((l) => l.text)));
  // 哈罗德走来访队列：他在哪就在哪等你（头上一个点赞）；走到他跟前点他
  log('visits', await game((G) => ({ active: G.host.visits.active(), queued: G.host.visits.queued() })));
  const hp = await game((G) => {
    const o = G.host.cast?.objOf('harold') ?? G.host.scene.getObjectByName('s6:visitor:thank:harold');
    return o ? [o.position.x, o.position.z] : null;
  });
  log('harold at', hp);
  // 今天的传闻也排在来访队列里（要走近员工才放行）：脚本不去找员工，先撤掉它，让哈罗德的道谢放行（隔 20 游戏分钟）
  await game((G) => {
    for (const id of G.host.visits.queued()) if (id.startsWith('rumor')) G.host.visits.cancel(id);
  });
  await game((G) => G.hour(G.s().clock.minute / 60 + 0.4));
  await step(1.5);
  log('visits after', await game((G) => ({ active: G.host.visits.active(), queued: G.host.visits.queued() })));
  if (hp) {
    await game((G, [x, z]) => G.host.play.teleport(x, z - 2.0, 0), hp);
    await step(2.5);
    await shot('day2-thanks-near');
    const s = await game((G) => {
      const o = G.host.cast?.objOf('harold') ?? G.host.scene.getObjectByName('s6:visitor:thank:harold');
      if (!o) return null;
      const V = o.position.constructor;
      return G.host.play.project(new V(o.position.x, o.position.y + 1.1, o.position.z), innerWidth, innerHeight);
    });
    log('ui near harold', await ui(), s);
    if (s) await page.touchscreen.tap(s.x, s.y);
    await sleep(1200);
    await shot('day2-thanks-card');
    await dismiss();
  }
  await toRoom();
  await walkNear(-55.35, -32.3, 4);
  log('ui at board', await ui());
  await shot('board');
  await use();
  await sleep(900);
  await shot('board-sheet');
  await closeSheets();
  log('favor harold', await game((G) => G.host.cast?.favor('harold')));

  // ── 第三天：琼一瘸一拐回来 ──
  await game((G) => {
    G.host.day.total = 48 + 8.9;
  });
  await step(1.5);
  await closeSheets();
  await game(() => {
    const s = window.__s6.state();
    s.newToday = 9;
    s.next = { day: 9, minute: 600 };
  });
  await toRoom();
  await game((G) => {
    G.host.day.total = 48 + 14.9;
  });
  await step(3);
  await shot('comeback-limp');
  await step(7);
  await closeSheets();
  log('day3', await clock(), await st());
  await shot('comeback');
  await talkTo();
  await sleep(900);
  await shot('comeback-card');
  await tapSel('.kit-card .kit-pb.pri');
  await step(4);
  await lookRacket();
  await dismiss();
  await sleep(300);
  await use();
  await rx('换硬线', 'repeat');
  log('after repeat', await st());

  // ── 设施故障：发球机 ──
  await game(() => window.__s6.breakThing('machine', 'jam'));
  await game((G) => G.host.play.teleport(22.5, 10.0, 0));
  await step(2);
  await shot('fault-far');
  await walkNear(19.9, 7.6, 2);
  await shot('fault');
  log('ui at machine', await ui());
  await use();
  await step(1.8);
  await shot('fault-glance');
  await tapSel('.kit-card .kit-pb:not(.pri)'); // 细看
  await step(3.8);
  await shot('fault-deep');
  await tapSel('.kit-wheel .opt[aria-label="换一筐球"]');
  await sleep(500);
  await shot('fix-card');
  await tapSel('.kit-card .kit-pb.pri');
  await step(2.6);
  await shot('fault-botched');
  log('after botch', await st(), await game((G) => G.s().cash), await ui());
  await game((G) => G.hour(G.s().clock.minute / 60 + 0.55));
  await step(2);
  await use();
  await sleep(700);
  await tapSel('.kit-wheel .opt[aria-label="掏球"]');
  await sleep(500);
  await tapSel('.kit-card .kit-pb.pri');
  await step(3.4);
  await shot('fixed');
  log('after fix', await st(), await game((G) => G.s().cash));

  // ── 小黑板（三条）、日志 ──
  await game((G) => G.host.play.teleport(-55.35, -31.6, Math.PI));
  await step(2);
  await walkNear(-55.35, -32.3, 2);
  await use();
  await sleep(900);
  await shot('board-3');
  await closeSheets();
  await game((G) => G.kit.log(G.s().log));
  await sleep(600);
  await shot('log');
  log('log', await game((G) => G.s().log.filter((l) => l.f === 's6').map((l) => `${l.day} ${l.text}`)));
  log('SUMMARY', { secsToEntry, got, misOpen });
};
