// 第 1 波（游戏层挂进整个游戏，port-vista.md）的验收脚本：clubvista.html（clubgame），手机竖屏 390×844，真触摸。
//   1. 镜头：默认一屏短边 7 米、跟着总监（总监在画面里）；host.camera(17.5, 'test') 拉远 → 撤掉拉回。
//   2. 走一圈（只用手指点地面）：到达 → 喷泉广场 → 会所 1F → 2F → 1F → B1 → 1F → 餐车院子 → 中心球场 → 到达 → 坐公交去小镇 → 坐公交回来。
//      每段记 __game.s() 的钟和钱：钟跟着真实时间走（1 秒 ≈ 1 游戏分钟）、不跳；钱不变（这一路没干活）。
//   3. 公共设施各一次：点人 → 圆环（第一格人物卡）+ 他头上一句（日钟下那一行不出）；来访 "!"（点他开）；顶部窄条；手的特写（勾、✓）；
//      当场一句；空着的动作键连按不把总监点走；同屏头顶 ≤ 3、屏幕边 ≤ 2。
//   4. 一件 main 的活进账（life.testReward：main 自己给量图工具留的口子）→ 跑到 22:00 出发票（有那一行）。
//   5. 刷新（不带 gamereset）：时刻、钱、好感对得上。
//   6. 九张图 + 餐车院子 + 会所三层开局各一张（默认 7 米）。
// 点按用 playwright 的 touchscreen.tap；按住、拖用 CDP 的 Input.dispatchTouchEvent。跳时间、触发特写 / 窄条 / 来访用调试钩子（还没有玩法来触发）。
// 跑：PORT=5340 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/vista-game.mjs \
//       ~/workspace/tennis-director-refs/stier/wave1 "http://localhost:5340/clubvista.html?gamereset=1"
export default async ({ page, shot, game, log, sleep, W, H }) => {
  const base = page.url().replace(/[?#].*$/, '');
  let cdp;
  const send = async (type, pts) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  };
  const tapAt = (x, y) => page.touchscreen.tap(x, y);
  const drag = async (pts, steps = 8) => {
    await send('touchStart', [{ x: pts[0][0], y: pts[0][1], id: 1 }]);
    for (let i = 1; i < pts.length; i++)
      for (let k = 1; k <= steps; k++) {
        const x = pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / steps;
        const y = pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / steps;
        await send('touchMove', [{ x, y, id: 1 }]);
        await sleep(16);
      }
    await send('touchEnd', []);
  };
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } : null;
    }, sel);
  const fails = [];
  const check = (ok, what, v) => {
    log(ok ? 'ok  ' : 'FAIL', what, v ?? '');
    if (!ok) fails.push(what);
  };
  const now = () =>
    game((G) => {
      const s = G.s();
      return { abs: (s.clock.day - 1) * 1440 + s.clock.minute, cash: s.cash, where: G.where(), world: G.world() };
    });
  const budget = { head: 0, edge: 0 };
  const sampleBudget = async () => {
    const a = await game((G) => G.integ().attention);
    budget.head = Math.max(budget.head, a.head.length);
    budget.edge = Math.max(budget.edge, a.edge.length);
  };

  // ── 1. 镜头 ──
  const cam0 = await game((G) => ({ m: G.vista.cameraMeters(), mpt: G.vista.pipe.rig.metersPerTexel }));
  const inFrame = () =>
    game((G) => {
      const d = G.host.director.position;
      const s = G.host.play.project(new d.constructor(d.x, d.y + 1, d.z), innerWidth, innerHeight);
      return { x: Math.round(s.x), y: Math.round(s.y), in: s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight };
    });
  check(Math.abs(cam0.m - 7) < 0.05, '镜头默认一屏 7 米', cam0);
  check((await inFrame()).in, '总监在画面里（默认 7 米）', await inFrame());
  await shot('cam-7m');
  await game((G) => G.host.camera(17.5, 'test'));
  await sleep(250);
  const mid = await game((G) => G.vista.cameraMeters());
  await sleep(600);
  const far = await game((G) => G.vista.cameraMeters());
  check(mid > 7.5 && mid < 17.4 && Math.abs(far - 17.5) < 0.05, '拉远 0.4 秒平滑到 17.5 米', { mid, far });
  await shot('cam-17m');
  await game((G) => G.host.camera(null, 'test'));
  await sleep(900);
  const back = await game((G) => G.vista.cameraMeters());
  check(Math.abs(back - 7) < 0.05, '撤掉以后拉回 7 米', back);
  check((await inFrame()).in, '拉回以后总监在画面里', await inFrame());
  await shot('cam-back');

  // ── 2. 走一圈（只点地面）──
  /** 往 (tx, tz) 走：点路上最远的一个在画面里的点（寻路的路），直到换了图 / 世界或者到了 */
  const walkTo = async (tx, tz, { until, maxTaps = 60 } = {}) => {
    for (let i = 0; i < maxTaps; i++) {
      if (until && (await until())) return true;
      const p = await game(
        (G, [tx, tz]) => {
          const town = G.world() === 'town' ? G.town()?.walk : null;
          const play = town ? town.play : G.host.play;
          const d = (town ? town.director : G.host.director).position;
          const V = d.constructor;
          let path = play.nav.findPath(d.x, d.z, tx, tz);
          if (!path) {
            const q = play.nav.nearestFree(tx, tz, 4);
            path = q ? play.nav.findPath(d.x, d.z, q[0], q[1]) : null;
          }
          // 路是几段直线（7 米的镜头一屏只看得见一小段）：从总监脚下沿路每 0.4 米取一个点
          const poly = [[d.x, d.z], ...(path ?? []), [tx, tz]];
          const pts = [];
          for (let i = 1; i < poly.length; i++) {
            const [ax, az] = poly[i - 1];
            const [bx, bz] = poly[i];
            const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
            for (let k = 1; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
          }
          // 画面上站着的人（点到人 = 开他的圆环，不走）：脚到头顶一个框，点地面时避开（CLINIC-SPACE 2026-11-29：
          // 会所里摆的人多了以后，B1 楼梯边的长椅上常坐着人，正好在路上，老是点到她）
          const bodies = [];
          if (!town)
            for (const b of G.host.cast.bound()) {
              if (!b.obj.visible) continue;
              const q = b.obj.getWorldPosition(new V());
              const f = play.project(new V(q.x, q.y, q.z), innerWidth, innerHeight);
              const h = play.project(new V(q.x, q.y + 1.8, q.z), innerWidth, innerHeight);
              bodies.push({ x0: f.x - 26, x1: f.x + 26, y0: h.y - 14, y1: f.y + 10 });
            }
          const onBody = (s) => bodies.some((r) => s.x > r.x0 && s.x < r.x1 && s.y > r.y0 && s.y < r.y1);
          let best = null;
          for (const [x, z] of pts) {
            const y = play.nav.height(x, z) ?? d.y;
            const s = play.project(new V(x, Number.isFinite(y) ? y : d.y, z), innerWidth, innerHeight);
            if (s.x > 8 && s.x < innerWidth - 8 && s.y > 220 && s.y < innerHeight - 170) {
              if (!onBody(s)) best = s;
            } else if (best) break;
          }
          // 画面里一个点都没有（出口在图边上，镜头被图的范围夹住，门在画面外）：按住往目标那边走（手指在总监和目标的方向上）
          const me = play.project(new V(d.x, d.y + 0.5, d.z), innerWidth, innerHeight);
          const tg = play.project(new V(tx, d.y, tz), innerWidth, innerHeight);
          const l = Math.hypot(tg.x - me.x, tg.y - me.y) || 1;
          const hold = {
            x: Math.max(12, Math.min(innerWidth - 12, me.x + ((tg.x - me.x) / l) * 90)),
            y: Math.max(230, Math.min(innerHeight - 180, me.y + ((tg.y - me.y) / l) * 90)),
          };
          return best ? { x: best.x, y: best.y } : { hold };
        },
        [tx, tz],
      );
      if (!p) return false;
      if (p.hold) {
        await send('touchStart', [{ x: p.hold.x, y: p.hold.y, id: 1 }]);
        for (let k = 0; k < 16; k++) {
          await sleep(50);
          await send('touchMove', [{ x: p.hold.x, y: p.hold.y, id: 1 }]);
        }
        await send('touchEnd', []);
        await sleep(300);
        continue;
      }
      await tapAt(p.x, p.y);
      for (let k = 0; k < 14; k++) {
        await sleep(200);
        if (until && (await until())) return true;
        const left = await game((G) => (G.world() === 'town' ? G.town().walk.play : G.host.play).pathLeft());
        if (!left) break;
      }
      await sampleBudget();
    }
    return until ? until() : false;
  };
  const exitOf = (from, to, entry) =>
    game(
      (G, [from, to, entry]) => {
        const b = G.vista.built.find((m) => m.def.id === from);
        const e = b?.def.exits.find((x) => x.to === to && (!entry || x.entry === entry));
        return e ? [e.at[0] + b.ox, e.at[1]] : null;
      },
      [from, to, entry],
    );
  const legs = [];
  let last = await now();
  let lastT = Date.now();
  /** 这张图的验收路线（MapDef.walks，vistawalk 验过的）里去 to 的那条，起点离出口远一点（出口要先离开一段才"上膛"） */
  const walkOf = (from, to, at) =>
    game(
      (G, [from, to, at]) => {
        const b = G.vista.built.find((m) => m.def.id === from);
        const w = (b?.def.walks ?? []).filter((x) => x.expect === to);
        w.sort((p, q) => Math.hypot(p.to[0] - at[0], p.to[1] - at[1]) - Math.hypot(q.to[0] - at[0], q.to[1] - at[1]));
        return w[0] ? { from: [w[0].from[0] + b.ox, w[0].from[1]], to: [w[0].to[0] + b.ox, w[0].to[1]] } : null;
      },
      [from, to, at],
    );
  const leg = async (from, to, entry) => {
    const at = await exitOf(from, to, entry);
    const w = at ? await walkOf(from, to, at) : null;
    const here = await game((G) => [G.host.director.position.x, G.host.director.position.z]);
    // 刚进图站在出口边上（2.5 米以内）：先走到验收路线的起点（离开出口，出口才上膛）
    if (w && at && Math.hypot(here[0] - at[0], here[1] - at[1]) < 2.5) await walkTo(w.from[0], w.from[1], { maxTaps: 12 });
    const tgt = w?.to ?? at;
    const ok = tgt
      ? await walkTo(tgt[0], tgt[1], {
          until: async () => (await now()).where === to,
        })
      : false;
    await sleep(900);
    const n = await now();
    const t = Date.now();
    const realS = (t - lastT) / 1000;
    const dGame = n.abs - last.abs;
    const row = { from, to, ok, realS: +realS.toFixed(1), dGame: +dGame.toFixed(1), dCash: n.cash - last.cash };
    legs.push(row);
    log('段', row);
    last = n;
    lastT = t;
    await shot(`at-${to}`);
    return ok;
  };
  const route = [
    ['arrive', 'plaza'],
    ['plaza', 'lobby'],
    ['lobby', 'house2f', 'fromStairs'],
    ['house2f', 'lobby', 'fromUp'],
    ['lobby', 'houseb1', 'fromStairs'],
    ['houseb1', 'lobby', 'fromDown'],
    ['lobby', 'food'],
    ['food', 'court'],
    ['court', 'arrive'],
  ];
  for (const [a, b, e] of route) if (!(await leg(a, b, e))) break;
  // 坐公交去小镇：走进到达图南边的公交站
  {
    const at = await exitOf('arrive', 'town', 'bus');
    const ok = at ? await walkTo(at[0], at[1], { until: async () => (await now()).world === 'town' }) : false;
    await page.waitForFunction(() => window.__game.world() === 'town' && !window.__game.busy(), null, {
      timeout: 60000,
    });
    await sleep(1500);
    const n = await now();
    const t = Date.now();
    const row = {
      from: 'arrive',
      to: 'town',
      ok,
      realS: +((t - lastT) / 1000).toFixed(1),
      dGame: +(n.abs - last.abs).toFixed(1),
      dCash: n.cash - last.cash,
    };
    legs.push(row);
    log('段', row);
    last = n;
    lastT = t;
    await shot('town-land');
    const money = await rect('.pxh-money');
    log('小镇右上的钱（DOM 在）', !!money);
    await sleep(4000);
    const n2 = await now();
    check(n2.abs - n.abs > 2.5, '小镇里游戏层的钟接着走', { from: n.abs, to: n2.abs });
    // 回去：走进站棚东边的公交停靠处
    const ok2 = await walkTo(285.5, 3.4, { until: async () => (await now()).world === 'vista' });
    await page.waitForFunction(() => window.__game.world() === 'vista' && !window.__game.busy(), null, {
      timeout: 30000,
    });
    await sleep(900);
    const n3 = await now();
    const t3 = Date.now();
    const row2 = {
      from: 'town',
      to: n3.where,
      ok: ok2,
      realS: +((t3 - lastT) / 1000).toFixed(1),
      dGame: +(n3.abs - last.abs).toFixed(1),
      dCash: n3.cash - last.cash,
    };
    legs.push(row2);
    log('段', row2);
    last = n3;
    lastT = t3;
    await shot('back-from-town');
  }
  const jumps = legs.filter((l) => l.dGame < 0 || l.dGame > l.realS * 1.15 + 3 || l.dCash !== 0);
  check(legs.length === route.length + 2 && legs.every((l) => l.ok), '走一圈每段都走到了', legs.length);
  check(jumps.length === 0, '每段钟跟着真实时间走、钱不变（不跳）', jumps);

  // ── 3. 公共设施 ──
  // 空着的动作键：连按 10 下，总监不被点走
  {
    const p0 = await game((G) => [G.host.director.position.x, G.host.director.position.z]);
    const act = await rect('.pxh-act');
    if (act) for (let i = 0; i < 10; i++) await tapAt(act.x, act.y);
    await sleep(800);
    const p1 = await game((G) => [G.host.director.position.x, G.host.director.position.z]);
    check(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 0.3, '空着的动作键连按 10 下不把总监点走', { p0, p1 });
  }
  // 点人 → 圆环 + 他头上一句；日钟下那一行不出
  // 这一步依赖走到那里时画面里刚好有谁（世界里的人每次不一样），偶尔挑不到 / 挑到走动的人会失败。
  // 待办：脚本自己在固定的站位放一个测试用的人，不再靠运气（lead 2026-11-29 记）。
  const nearest = () => nearestStill([]);
  const nearestStill = (skip) =>
    game((G, skip) => {
      const d = G.host.director.position;
      let best = null;
      // 前台一波里的客人（DESK-VISTA）点了会先走进柜台再开前台的圆环——不是这一项要测的，跳过
      const fw = G.s().f.front?.wave;
      const busy = new Set(fw && !fw.over ? fw.guests.map((x) => x.who) : []);
      for (const b of G.host.cast.bound()) {
        if (busy.has(b.id) || skip.includes(b.id)) continue;
        const q = b.obj.getWorldPosition(new d.constructor());
        const dd = Math.hypot(q.x - d.x, q.z - d.z);
        const s = G.host.play.project(new d.constructor(q.x, q.y + 1.3, q.z), innerWidth, innerHeight);
        // 头别在顶上一条（日钟、钱、窄条）下面压着，否则点到的是界面
        if (s.x < 40 || s.x > innerWidth - 40 || s.y < 180 || s.y > innerHeight - 160) continue;
        if (!best || dd < best.d) best = { id: b.id, d: dd, x: s.x, y: s.y };
      }
      return best;
    }, skip);
  const headOf = (id) =>
    game((G, id) => {
      const o = G.host.cast.objOf(id);
      if (!o) return null;
      const q = o.getWorldPosition(new G.host.director.position.constructor());
      q.y += 1.3;
      return G.host.play.project(q, innerWidth, innerHeight);
    }, id);
  // 找一个画面里的人：到达图的柜台一带（接待一直在）
  await walkTo(19.6, 11.5);
  let who = await nearest();
  if (!who) {
    await walkTo(14, 22);
    who = await nearest();
  }
  let ringOk = false;
  if (who)
    for (let k = 0; k < 4 && !ringOk; k++) {
      const p = await headOf(who.id);
      if (!p) break;
      await tapAt(p.x, p.y);
      // 远了总监先走过去再出圆环：最多等 2 秒
      for (let t = 0; t < 8 && !ringOk; t++) {
        await sleep(250);
        ringOk = (await game((G) => G.integ2().ring.open)) === true;
      }
    }
  const ringInfo = await game((G) => ({ ...G.integ2().ring }));
  const sayN = await page.evaluate(() => document.querySelectorAll('.k2-say').length);
  const toast = await page.evaluate(() => {
    const e = document.querySelector('.pxh-toast');
    return e && !e.classList.contains('gone') ? e.textContent : null;
  });
  check(ringOk && ringInfo.last[0] === 'talk', '点人出圆环（第一格人物卡）', { who, ringInfo });
  check(sayN >= 1 && !toast, '他的话只在头上的气泡里（日钟下那一行不出）', { sayN, toast });
  await shot('ring');
  // 人物卡那一格：图标是"一张卡"（card），不是名册的两个人
  const ringIcons = await page.evaluate(() => [...document.querySelectorAll('.k2-ring .opt')].map((e) => e.dataset.id));
  log('圆环的格', ringIcons);
  // 收起圆环：点空地
  await tapAt(W / 2, H * 0.3);
  await sleep(500);

  // 来访：把画面里的一个人推进来访队列（还没有玩法来推；main 的"找你的人"到点也会进这个队），头上 "!"；点他 = 开
  const vis = who
    ? await game(
        (G, id) => {
          window.__w1visit = 0;
          G.host.visits.push({
            id: 'w1:test',
            who: id,
            f: 'w1',
            icon: '!',
            open: () => {
              window.__w1visit++;
            },
          });
          return true;
        },
        who.id,
      )
    : false;
  await sleep(1500);
  const vd = await game((G) => G.integ().visits);
  await sampleBudget();
  await shot('visit');
  let visitOpened = 0;
  if (vis && vd.active === 'w1:test')
    for (let k = 0; k < 4 && !visitOpened; k++) {
      const p = await headOf(who.id);
      if (!p) break;
      await tapAt(p.x, p.y - 12);
      await sleep(500);
      visitOpened = await page.evaluate(() => window.__w1visit);
    }
  check(vd.active === 'w1:test' && visitOpened === 1, '来访放行、头上 "!"、点他开了', { vd, visitOpened });
  await tapAt(W / 2, H * 0.3);
  await sleep(400);

  // 顶部窄条
  await game((G) => G.host.strip('w1:step', { kind: 'step', icon: 'drag', text: '测试', left: 60, total: 120 }, 10));
  await sleep(500);
  const strip = await game((G) => G.integ2().strip);
  const stripEl = await rect('.k2-strip');
  check(!!strip && !!stripEl, '顶部窄条画出来了', { strip, stripEl });
  await shot('strip');
  await game((G) => G.host.strip('w1:step', null));

  // 手的特写：夹板纸，勾一项、按 ✓
  await game((G) => {
    window.__w1cu = null;
    void G.host
      .closeup({
        surface: 'paper',
        title: '测试单',
        confirm: true,
        items: [
          { kind: 'check', id: 'a', icon: 'towel', text: '毛巾' },
          { kind: 'check', id: 'b', icon: 'cup', text: '水杯' },
        ],
      })
      .then((r) => {
        window.__w1cu = r;
      });
  });
  await sleep(500);
  await shot('closeup');
  const ca = await rect('.k2c-check[data-id="a"]');
  if (ca) await tapAt(ca.x, ca.y);
  await sleep(300);
  const ok = await rect('.k2c-btns button[aria-label="ok"]');
  if (ok) await tapAt(ok.x, ok.y);
  await sleep(600);
  const cu = await page.evaluate(() => window.__w1cu);
  check(!!cu && cu.ok === true && cu.checked.includes('a'), '特写：勾了一项、✓ 关上', cu);

  // 当场一句
  if (who) await game((G, id) => G.host.say(id, '谢谢你*总监*', 'heart'), who.id);
  await sleep(300);
  const says = await page.evaluate(() => [...document.querySelectorAll('.k2-say')].map((e) => e.textContent));
  check(says.length >= 1, '当场一句（头上白气泡）', says);
  await shot('say');

  // ── 4. 一件 main 的活进账 → 22:00 发票 ──
  const cash0 = (await now()).cash;
  await game((G) => G.vista.life.testReward('waterDone', 3, 0));
  await sleep(400);
  const cash1 = (await now()).cash;
  const today = await game((G) => G.s().today.map((l) => [l.key, l.amount]));
  check(cash1 - cash0 === 3 && today.some((l) => l[0] === 'chore.waterDone'), 'main 的活进俱乐部的账（g.earn）', {
    cash0,
    cash1,
    today,
  });
  const s2 = await game((G) => G.game.st('s2')?.count?.['water.refill'] ?? 0);
  check(s2 >= 1, 'main 的活报给 S2（water.refill）', s2);
  await game((G) => G.hour(21.9));
  await page.waitForFunction(() => window.__game.s().lastClose?.day === 1, null, { timeout: 30000 });
  await sleep(1500);
  // 发票的字是点阵画的（canvas），不读 textContent：纸卡在、收盘的账里有 main 的那一行
  const inv = await page.evaluate(() => ({
    sheet: !!document.querySelector('.pxs-sheet'),
    lines: window.__game.s().lastClose?.lines.map((l) => [l.text, l.amount]),
  }));
  check(inv.sheet && inv.lines?.some((l) => l[0] === '换冰水'), '22:00 出发票（有 main 的活那一行）', inv);
  await shot('invoice');
  await sampleBudget();
  check(budget.head <= 3 && budget.edge <= 2, '同屏头顶 ≤ 3、屏幕边 ≤ 2', budget);

  // ── 5. 刷新读档 ──
  // 收发票
  const close = await rect('.pxs-sheet .pxs-x');
  if (close) await tapAt(close.x, close.y);
  await sleep(2500);
  const pre = await game((G) => ({
    clock: G.s().clock,
    cash: G.s().cash,
    fav: G.state().people,
  }));
  const someFav = Object.entries(pre.fav).find(([, m]) => m.favor !== undefined);
  await page.goto(`${base}?map=arrive`);
  await page.waitForFunction(() => !!window.__game?.s, null, { timeout: 60000 });
  await sleep(1500);
  const post = await game((G) => ({ clock: G.s().clock, cash: G.s().cash, fav: G.state().people }));
  const dMin = (post.clock.day - pre.clock.day) * 1440 + post.clock.minute - pre.clock.minute;
  check(
    post.clock.day === pre.clock.day && dMin >= 0 && dMin < 12 && post.cash === pre.cash,
    '刷新以后时刻、钱对得上',
    { pre: [pre.clock, pre.cash], post: [post.clock, post.cash], dMin },
  );
  if (someFav) {
    const [id, m] = someFav;
    check(post.fav[id]?.favor === m.favor, '刷新以后好感对得上', { id, pre: m.favor, post: post.fav[id]?.favor });
  }
  await shot('reloaded');

  // ── 6. 每张图开局（默认 7 米，总监在画面里）──
  const ids = await game((G) => G.vista.built.map((b) => b.def.id));
  const notIn = [];
  for (const id of ids) {
    await page.goto(`${base}?map=${id}&gamesave=0&hour=12`);
    await page.waitForFunction(() => !!window.__game?.s, null, { timeout: 60000 });
    await sleep(2200);
    const f = await inFrame();
    if (!f.in) notIn.push(id);
    await shot(`open-${id}`);
  }
  check(notIn.length === 0, `${ids.length} 张图开局总监都在画面里（7 米）`, notIn);

  log('不过的', fails);
};
