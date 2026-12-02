// demo-3days.mjs 的第 2、3 天（拆出来免得一个文件太长）。K = clinicKit，X = 第 1 天那边定义的几样（arrive、talk、look……）
/** 第 2、3 天要的几样手上的事（试单独一段时也用） */
export function makeHelpers(api, K) {
  const { page, shot, log, sleep } = api;
  const { C, check, until, tapName, ring, task, tap, drag, zone, T } = K;

  const closeupX = async () => {
    const b = await K.rect('.k2c-shade .k2c-x');
    if (b) await tap(b.x, b.y, '✕');
    await until(async () => !(await K.rect('.k2c-shade')), 3000);
  };
  const push = async (x, z, toMap, maxMs = 25000) =>
    K.holdToward(x, z, { tol: 0.1, maxMs, until: async () => (await K.where()) === toMap });
  /** 走楼梯 / 后门到另一张图（按住走，不传送） */
  const goMap = async (toMap) => {
    const from = await K.where();
    if (from === toMap) return true;
    if (from === 'clinic' && toMap === 'clinic2f') {
      const s0 = await C((c) => c.at('clinic:stairs'));
      await K.walkTo(s0[0], s0[1], { tol: 0.5 });
      await push(s0[0], s0[1] - 6, toMap);
    } else if (from === 'clinic2f' && toMap === 'clinic') {
      const s0 = await C((c) => c.at('clinic2f:stairs-top'));
      await K.walkTo(s0[0], s0[1], { tol: 0.5 });
      await push(s0[0], s0[1] - 3, toMap);
    } else if (from === 'clinic' && toMap === 'yard') {
      // MAP-3：后门在走廊西头（出口在门外往西）
      const d = await C((c) => c.at('clinic:door-back'));
      await K.walkTo(d[0] + 0.6, d[1], { tol: 0.5 });
      await K.shutStray();
      await push(d[0] - 4, d[1], toMap);
    } else if (from === 'yard' && toMap === 'clinic') {
      const d = await C((c) => c.at('yard:door-back'));
      await K.walkTo(d[0], d[1] + 0.6, { tol: 0.5 });
      await push(d[0], d[1] - 3, toMap);
    }
    await sleep(900);
    return check((await K.where()) === toMap, `走到 ${toMap}`, await K.where());
  };
  /** 货架那一幕：点那一层 */
  const shelf = async (L, level, name) => {
    await tapName(`clinic:shelf-${L}`, `${L} 架`);
    await K.waitStage();
    await sleep(1300);
    await shot(`${name}-shelf-${L}`);
    const z = await zone(`level-${level}`);
    if (z) await tap(z.x, z.y, `第 ${level} 层`);
    await until(async () => !(await K.stageOpen()), 5000);
    await sleep(300);
  };
  /** X 光那一幕：拧到合适的电压、摇杆推到那一处、按红钮（照 scen/stage-xray.mjs） */
  const xray = async (name, tx = 50, ty = 170, kv = 86) => {
    await page.waitForFunction(() => window.__game?.stage?.().open && window.__xray, null, { timeout: 30000 });
    await sleep(1200);
    await shot(`${name}-xray-open`);
    const XR = () =>
      page.evaluate(() => ({ kv: window.__xray.kv(), aim: window.__xray.aim(), region: window.__xray.region() }));
    const k = await zone('knob');
    const now = (await XR()).kv;
    const px = (kv - now) / 0.45;
    await drag(k, { x: k.x + px * 0.5, y: k.y - px * 0.5 }, '拧旋钮', null, 14);
    await sleep(300);
    let pushed = false;
    for (let i = 0; i < 4; i++) {
      const a = (await XR()).aim;
      const dx = tx - a.x;
      const dy = ty - a.y;
      if (Math.hypot(dx, dy) < 8) break;
      const L = Math.max(Math.abs(dx), Math.abs(dy));
      const z = await zone('stick');
      const ex = z.x + (dx / L) * 50;
      const ey = z.y + (dy / L) * 50;
      // 摇杆按住推（算一下，推几回都算一下）
      if (!pushed) task.bump('推摇杆');
      pushed = true;
      await T.send('touchStart', [{ x: z.x, y: z.y, id: 1 }]);
      for (let q = 1; q <= 6; q++) {
        await T.send('touchMove', [{ x: z.x + ((ex - z.x) * q) / 6, y: z.y + ((ey - z.y) * q) / 6, id: 1 }]);
        await sleep(16);
      }
      const t0 = Date.now();
      while (Date.now() - t0 < (L / 120) * 1000 - 100) {
        await T.send('touchMove', [{ x: ex, y: ey, id: 1 }]);
        await sleep(40);
      }
      await T.send('touchEnd', []);
      await sleep(500);
    }
    log('X 光对准', await XR());
    const f = await zone('fire');
    await tap(f.x, f.y, '红钮');
    await sleep(1300);
    await shot(`${name}-xray-film`);
    await until(async () => !(await K.stageOpen()), 8000);
  };
  /** 手术那一幕（照 scen/stage-surgery.mjs：心跳刚过按下、夹住、两拍之间拉、心跳那一下停住、拖到弯盘） */
  const surgery = async (name) => {
    await page.waitForFunction(() => window.__game?.stage?.().open && window.__surgery, null, { timeout: 30000 });
    await sleep(1200);
    await shot(`${name}-surgery-open`);
    const S = () =>
      page.evaluate(() => {
        const s = window.__surgery;
        if (!s || !window.__game.stage().open) return { state: 'closed', left: 0, beat: { since: 0 } };
        return {
          state: s.state(),
          left: s.left(),
          hp: s.hp(),
          thing: s.thing(),
          dish: s.dish(),
          exit: s.exit(),
          up: s.tipUp,
          beat: s.beat(),
        };
      });
    let f = { x: 0, y: 0 };
    const move = async (x, y) => {
      f = { x, y };
      await T.send('touchMove', [{ x, y, id: 1 }]);
    };
    let st = await S();
    for (let round = 0; round < 8 && st.left > 0 && !['dead', 'done', 'closed'].includes(st.state); round++) {
      while (st.beat.since > 0.12) {
        await sleep(25);
        st = await S();
      }
      if (!st.thing) break;
      f = { x: st.thing.x, y: st.thing.y + st.up };
      task.bump('镊子按下');
      await T.send('touchStart', [{ ...f, id: 1 }]);
      for (let i = 0; i < 200 && st.state === 'free'; i++) {
        st = await S();
        if (!st.thing) break;
        await move(st.thing.x, st.thing.y + st.up);
        await sleep(40);
      }
      const exit = st.exit;
      for (let i = 0; i < 400; i++) {
        st = await S();
        if (st.state !== 'held') break;
        if (st.beat.since < 0.08) {
          const stopAt = Date.now() + st.beat.period * 0.5 * 1000;
          while (Date.now() < stopAt) {
            const dx = exit.x - f.x;
            const dy = exit.y + st.up - f.y;
            const L = Math.hypot(dx, dy);
            if (L < 2) break;
            await move(f.x + (dx / L) * 1.1, f.y + (dy / L) * 1.1);
            await sleep(24);
          }
          if (round === 0 && i < 3) await shot(`${name}-surgery-pull`);
        } else {
          await move(f.x, f.y);
          await sleep(30);
        }
      }
      st = await S();
      if (st.state === 'out') {
        const d = st.dish;
        for (let k = 1; k <= 12; k++) {
          await move(f.x + (d.x - f.x) * 0.25, f.y + (d.y + st.up - f.y) * 0.25);
          await sleep(25);
        }
        await move(d.x, d.y + st.up);
        await sleep(120);
      }
      await T.send('touchEnd', []);
      await sleep(250);
      st = await S();
      log(`手术第 ${round + 1} 回`, st.state, st.hp);
    }
    await shot(`${name}-surgery-end`);
  };
  /** 图纸那一幕：拖一张卡到亮着的那间、盖章 */
  const build = async (card, name) => {
    await K.waitStage();
    await sleep(1400);
    await shot(`${name}-open`);
    const c = await zone(`card-${card}`);
    const lit = await page.evaluate(() => window.__build.lit());
    if (c && lit) await drag(c, { x: (lit.x0 + lit.x1) / 2, y: (lit.y0 + lit.y1) / 2 }, `拖${card}的卡`);
    await sleep(600);
    const st = await zone('stamp');
    if (st) await tap(st.x, st.y, '印章');
    await sleep(700);
    await shot(`${name}-paid`);
    await until(async () => !(await K.stageOpen()), 5000);
  };
  const giveRing = async (...ids) => {
    await tapName('visit', '点他');
    await ring('clinic:give', '给');
    for (const id of ids) await ring(id, id.replace(/^clinic:[a-z]-?/, ''));
  };
  const xrayTrip = async (name) => {
    task.begin('带去拍 X 光');
    await tapName('visit', '点他');
    await ring('clinic:test', '测');
    await ring('clinic:t-xray', 'X 光');
    await until(K.stageOpen, 30000, 300);
    task.end();
    task.begin('X 光那一幕');
    await xray(name);
    task.end();
    await sleep(1200);
  };
  return { closeupX, goMap, shelf, xray, surgery, build, giveRing, xrayTrip };
}

export async function days23(api, K, X) {
  const { page, shot, game, log, sleep } = api;
  const { C, check, until, tapName, ring, task, drag, zone, tap } = K;
  const { STOP, pB, pC, pD, calm, visitWho, waitVisitAt, say, arrive, look, tablet, giveHeld, cheerAfter, bank, goHome } = X;
  // 第 3 天收盘不走正门：22:00 还没走 = 自己收盘睡觉（第 2 轮）
  const lateHome = X.lateHome ?? goHome;
  const { goMap, shelf, surgery, build, giveRing, xrayTrip } = makeHelpers(api, K);

  /** 约好的那位今天几点进门（今天的安排）：跳到那一刻（调试：跳时刻） */
  const jumpTo = async (who) => {
    const plan = await C((c) => c.plan());
    const a = plan.arrivals.find((x) => x.who === who);
    log('今天的安排', plan.arrivals.map((x) => `${x.who}:${x.why}@${Math.floor(x.minute / 60)}:${String(Math.round(x.minute % 60)).padStart(2, '0')}`));
    await K.hour(a ? a.minute / 60 + 0.02 : 9.1);
    await until(async () => (await visitWho()) === who, 40000);
  };

  // ════════ 第 2 天 ════════
  await calm();
  check((await C((c) => c.room('xray'))) === 'a', '影像室开张（槽 a）', await C((c) => c.s().build));
  // ── 给错的那位拿复诊纸回来 ──
  await jumpTo(pB);
  check((await visitWho()) === pB, `${pB} 回来复诊`, await C((c) => c.s().visit?.why));
  await waitVisitAt();
  await shot('d2-b-back');
  task.begin('复诊纸');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  // STAGES-2 的复诊纸那一幕：点封皮 → 红笔划掉上回的、撕支票 → 夹板拖开
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__paper, null, { timeout: 15000 });
  await sleep(1000);
  {
    const c = await zone('cover');
    if (c) await tap(c.x, c.y, '封皮');
    await page.waitForFunction(() => window.__paper.phase() === 'read', null, { timeout: 8000 }).catch(() => {});
    await sleep(400);
    await shot('d2-b-paper');
    log('复诊纸', await page.evaluate(() => ({ struck: window.__paper.struck(), torn: window.__paper.torn() })));
    const p = await zone('paper');
    if (p) await drag(p, { x: p.x + 20, y: p.y + 180 }, '拖开', null, 12);
    await until(async () => !(await K.stageOpen()), 4000);
    if (await K.stageOpen()) await K.closeStage();
  }
  task.end();
  await sleep(800);
  await shot('d2-b-worse-say');
  log('他说', await say());
  await look(null, 'd2-b');
  task.begin('A 架拿陀螺');
  await shelf('A', 3, 'd2-b');
  task.end();
  check((await C((c) => c.held()))?.item === 'top', '手里拿着陀螺', await C((c) => c.held()));
  task.begin('递陀螺');
  await giveHeld('d2-b', 'ease', 'ease');
  task.end();

  // ── 复杂的一位：肘里卡了颗球 → 推近手肘、X 光、保守治（理疗床拍背）──
  await sleep(1500);
  await arrive(pC, 'elbowball');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  await sleep(900);
  log('他说', await say());
  await look('elbow', 'd2-c');
  await xrayTrip('d2-c');
  check((await C((c) => c.s().visit?.seen ?? [])).includes('xray'), '拿到 X 光片', await C((c) => c.s().visit?.seen));
  await shot('d2-c-xray-room');
  task.begin('平板');
  await tablet('d2-c');
  task.end();
  task.begin('理疗床（拍背，保守）');
  await giveRing('clinic:g-bed', 'clinic:b-pat');
  task.end();
  await cheerAfter('d2-c', null, 'ease');
  // 缺房间（SIM-2）：肘里的球要开刀，手术室还没有 → 他留一句"等你们能开刀了我再来"走掉
  {
    const ok = await until(
      () => page.evaluate(() => window.__game.host.kit2.talkLog().some((l) => l.text.includes('开刀'))),
      6000,
      200,
    );
    check(ok, '缺房间：他留一句"等你们能开刀了"再走', await say());
    await shot('d2-c-wait-room');
  }

  // ── 楼梯口的牌子：加盖二楼（调试：给钱，三天里攒不够 5500）──
  await C((c) => c.cash(1600));
  task.begin('加盖二楼');
  await tapName('clinic:floor2', '楼梯口的牌子');
  await build('floor2', 'd2-floor2');
  task.end();
  check((await C((c) => c.s().build.floor2)) === 'building', '二楼施工中');

  await K.hour(17.5);
  await sleep(1000);
  await bank('d2');
  log('回来的人', await C((c, w) => c.soon(w), pC));
  await goHome('d2');
  check((await K.clock()).day === 3, '第 3 天早上醒来', await K.clock());
  await shot('d3-wake');
  if (STOP <= 2) return;

  // ════════ 第 3 天 ════════
  await calm();
  check((await C((c) => c.s().build.floor2)) === 'open', '二楼开放');
  // ── 上楼：二楼的空房间建手术室（调试：马上开张——纯层是第二天早上开张，三天的 demo 里要当天就开刀）──
  await goMap('clinic2f');
  await shot('d3-2f');
  await C((c) => c.cash(1500));
  task.begin('建手术室');
  await tapName('clinic:sign-c', '待建牌');
  await build('surgery', 'd3-surgery');
  task.end();
  await C((c) => c.openNow());
  await sleep(800);
  await shot('d3-surgery-room');
  check((await C((c) => c.room('surgery'))) === 'c', '手术室开张（调试：马上）');
  await goMap('clinic');

  // ── 等手术室的那位来了 → 手术（先"片子呢？"）。纯层是手术室开张的早上约他 1–2 天后回来（why 'room'）；
  //    三天的 demo 里手术室是调试马上开的，他今天就来（调试：直接进门）──
  await C((c, w) => c.spawn(w, 'elbowball'), pC);
  await sleep(400);
  check((await visitWho()) === pC, `${pC} 来开刀`, await C((c) => c.s().visit?.why));
  await waitVisitAt();
  await tapName('visit', '点他');
  await ring('talk', '对话');
  await sleep(900);
  await shot('d3-c-relapse-say');
  log('他说', await say());
  task.begin('送去手术（没片子）');
  await giveRing('clinic:g-surgery');
  task.end();
  await goMap('clinic2f');
  await sleep(1200);
  task.begin('外科医生 ✓（片子呢？）');
  await tapName('surgeon', '外科医生');
  await ring('clinic:s-yes', '✓');
  task.end();
  await sleep(600);
  await shot('d3-c-film');
  const said = await say();
  log('外科医生', said);
  check((said ?? '').includes('片子'), '外科医生问"片子呢？"', said);
  await goMap('clinic');
  await waitVisitAt();
  await xrayTrip('d3-c');
  task.begin('送去手术');
  await giveRing('clinic:g-surgery');
  task.end();
  await goMap('clinic2f');
  await sleep(1500);
  await shot('d3-c-on-table');
  task.begin('外科医生 ✓ → 手术');
  await tapName('surgeon', '外科医生');
  await ring('clinic:s-yes', '✓');
  task.end();
  task.begin('手术那一幕');
  await surgery('d3-c');
  task.end();
  await cheerAfter('d3-c');
  await sleep(2500);
  await shot('d3-c-recover');
  log('恢复床', await C((c) => c.s().recovering));
  check(!!(await C((c) => c.s().recovering)), '他在恢复床上躺一晚');
  await goMap('clinic');

  // ── 一位上课的：后院改动作 ──
  await sleep(800);
  await arrive(pD, 'topspin');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  await sleep(800);
  task.begin('送去后院上课');
  await giveRing('clinic:g-lesson');
  task.end();
  await goMap('yard');
  await sleep(1500);
  await shot('d3-yard');
  const camM = await game((G) => G.vista.cameraMeters());
  log('后院的镜头', camM);
  check(camM > 10, '后院镜头拉到约 11 米', camM);
  task.begin('改动作');
  await tapName('visit', '点他');
  await page.waitForFunction(() => window.__game?.stage?.().open && window.__lesson, null, { timeout: 20000 });
  await page.waitForFunction(() => window.__lesson.phase() === 'pose', null, { timeout: 15000 });
  await sleep(300);
  await shot('d3-lesson-pose');
  {
    const L = (fn, a) => page.evaluate(([f, x]) => window.__lesson[f](x), [fn, a]);
    const from = await L('dot', 'wrist');
    const to = await L('textbook', 'wrist');
    await drag(from, to, '拖腕');
    await sleep(1700);
    await page.waitForFunction(() => window.__lesson.phase() === 'pose', null, { timeout: 15000 });
    await shot('d3-lesson-after');
    log('改动作', await L('result'));
    await K.stageBtn('ok', '✓');
  }
  task.end();
  await cheerAfter('d3-d', null, 'ease');
  log('疗程', await C((c) => c.s().courses));
  await sleep(1500);
  await shot('d3-yard-after');
  await goMap('clinic');

  await K.hour(17.5);
  await sleep(1000);
  await bank('d3');
  await lateHome('d3');
  const c4 = await K.clock();
  check(c4.day === 4, '第 4 天早上醒来', c4);
  check(!(await C((c) => c.s().recovering)), '恢复床上的那位出院了', await C((c) => c.s().recovering));
  await shot('d4-wake');
}
