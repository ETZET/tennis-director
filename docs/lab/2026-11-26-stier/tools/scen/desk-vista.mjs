// 前台一班（DESK-VISTA）的场景脚本：clubvista.html（整个游戏），手机竖屏 390×844，真触摸。
//   点按 = playwright 的 touchscreen.tap；按住 / 拖 = CDP 的 Input.dispatchTouchEvent。走路不传送：从到达图开局（公交站下车）
//   手指按住走到前台；点了远处的东西 / 人，总监自己走过去。跳时间、挑这一波来哪几位用调试钩子（__game.host.day.total、__front.spawn）。
//
//   一、开局走到前台（手指门槛①：从下车到站进柜台几秒）
//   二、早高峰一整波：签到、要毛巾（看一眼）、寄行李（寄存牌 → 寄存架）、订场（故意给了有人的那块）、要水（故意先递错）、找东西（失物箱）、再一位签到
//       每个站一幕各截一张：全身像、柜台、签到本、订场（电脑 + 挂板）、毛巾车、水站、寄存架、失物箱
//   三、一班完：完成小块 + 最后走的那位一句；第二天来访（昨天给错场的人）；老员工当面送扫码枪、问带不带徒弟
//   四、手指门槛②③、横屏一张
// 跑：PORT=5370 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/desk-vista.mjs \
//       ~/workspace/tennis-director-refs/stier/desk-vista/r1 "http://localhost:5370/clubvista.html?gamereset=1&settle=0"
//   ONLY=walk,wave,day2,gate,land 只跑其中几段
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
  // ── 计数：从看见到办完点了几下（tap、drag 各一下；按住走路、点地面不算）；查的（对话、看、✕）另记 ──
  const count = { task: null, core: 0, probe: 0, log: [] };
  const bump = (kind, what) => {
    if (!count.task) return;
    count[kind]++;
    count.log.push(`${kind}:${what}`);
  };
  const tallies = [];
  const begin = (task) => Object.assign(count, { task, core: 0, probe: 0, log: [] });
  const end = () => {
    const r = { task: count.task, core: count.core, probe: count.probe, log: count.log };
    log('taps', r);
    tallies.push(r);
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
  const holdAt = async (x, y, ms, what = null, kind = 'core') => {
    if (what) bump(kind, what);
    await send('touchStart', [{ x, y, id: 1 }]);
    for (let i = 0; i < Math.floor(ms / 60); i++) {
      await sleep(60);
      await send('touchMove', [{ x, y, id: 1 }]);
    }
    await send('touchEnd', []);
  };
  const Fr = (fn, a) => page.evaluate(([src, a]) => eval(`(${src})`)(window.__front, a), [fn.toString(), a]);
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.x, r: r.x + r.width } : null;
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
  const stageTitle = () => game((G) => G.stage().title);
  const closeupOpen = () => page.evaluate(() => !!document.querySelector('.k2c-shade'));
  const ringOpts = () => rects('.k2-ring .opt');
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
  const sw = (name) => game((G, n) => G.stageWhere(n), name);
  // 推近（ZOOM-CLUES）：全身像里点放大镜点推近、✕ 拉回、点在点旁边落到最近那一处、点空白拉回
  const zoomed = () => page.evaluate(() => document.querySelector('.stg')?.dataset.zoom ?? '');
  const zoomCheck = async () => {
    // 2026-12-01 UI 去掉了放大镜点（点到哪推近哪）：每一处在屏幕上哪从 __portrait.spots() 读（玩家看不见这些点）
    const spots = () => page.evaluate(() => window.__portrait?.spots() ?? []);
    await until(async () => (await spots()).length >= 5, 3000);
    const n = (await spots()).length;
    check(n >= 5, '全身像里能推近的几处（≥ 5 处，看不见）', n);
    const hand = (await spots()).find((q) => q.id === 'hand');
    if (hand) await tap(hand.x, hand.y, '推近：手', 'probe');
    await sleep(700);
    check((await zoomed()) === 'hand', '点手上的点 = 推到手', await zoomed());
    await shot('stage-zoom-hand');
    const xb = await rect('.stg-btns .k2c-x');
    if (xb) await tap(xb.x, xb.y, '✕ 拉回', 'probe');
    await sleep(600);
    check((await zoomed()) === '' && (await stageOpen()), '推近时 ✕ = 拉回全身，这一幕还开着');
    await sleep(500);
    const ft = (await spots()).find((q) => q.id === 'feet');
    if (ft) await tap(ft.x + 30, ft.y + 8, '推近：脚（点在旁边）', 'probe');
    await sleep(700);
    check((await zoomed()) === 'feet', '点在点旁边 = 推到最近的那一处', await zoomed());
    await shot('stage-zoom-feet');
    await tap(40, 300, '点空白拉回', 'probe');
    await sleep(600);
    check((await zoomed()) === '' && (await stageOpen()), '推近时点空白 = 拉回全身');
  };
  const [innerW, innerH] = await page.evaluate(() => [innerWidth, innerHeight]);
  const inView = (w) => w && w.x > 14 && w.x < innerW - 14 && w.y > 70 && w.y < innerH - 90;
  /** 点地面走到某个东西 / 人附近（点地面不计数） */
  const walkNear = async (name) => {
    for (let i = 0; i < 12; i++) {
      const w = await Fr((F, n) => F.where(n), name);
      if (w && w.x > 30 && w.x < innerW - 30 && w.y > 140 && w.y < innerH - 170) return true;
      const tgt = await page.evaluate((name) => {
        const F = window.__front;
        const G = window.__game;
        const d = G.host.director.position;
        const V = d.constructor;
        const w0 = F.target(name);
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
      if (!tgt) return false;
      if (tgt.hold) await holdAt(tgt.hold.x, tgt.hold.y, 1400);
      else {
        await page.touchscreen.tap(tgt.x, tgt.y);
        await sleep(1500);
      }
    }
    return false;
  };
  /** 点世界里的人 / 东西（__front.where），等 ok 成立（总监自己走过去） */
  const tapThing = async (name, what, kind = 'core', ok = stageOpen) => {
    for (let i = 0; i < 4; i++) {
      const w = await Fr((F, n) => F.where(n), name);
      if (inView(w)) {
        await tap(w.x, w.y, what, kind);
        if (await until(ok, 14000)) return true;
      } else await walkNear(name === 'head' ? 'stand' : name);
    }
    return false;
  };
  const setDay = (day, h) =>
    game(
      (G, [day, h]) => {
        G.host.day.total = (day - 1) * 24 + h;
      },
      [day, h],
    );
  const only = (k) => !process.env.ONLY || process.env.ONLY.split(',').includes(k);
  const head = () => Fr((F) => F.head());
  const headReady = async (n) =>
    until(async () => {
      const h = await head();
      const p = (await Fr((F) => F.pts())).find((q) => q.n === h?.n);
      return h && (n == null || h.n === n) && p && p.slot === 0 && p.mode === 'stand';
    }, 40000);
  const ringOpen = async () => (await ringOpts()).length === 5;
  const tapHead = (what = '点他', kind = 'core') => tapThing('head', what, kind, ringOpen);
  const signPaper = async (what = '签名') => {
    await until(closeupOpen, 4000);
    await sleep(300);
    const r = await rect('.k2c-sign');
    if (r) await drag([r.l + 20, r.y + 8], [r.r - 12, r.y + 4], what, 'core', 18);
    await until(async () => !(await closeupOpen()), 4000);
  };
  /** 柜台那一幕：把某样东西拖到他身上 */
  const giveDrag = async (item, what) => {
    await until(stageOpen, 4000);
    await sleep(500);
    const a = await sw(`stage-${item}`);
    const b = await sw('stage-person');
    if (a && b) await drag([a.x, a.y], [b.x, b.y - 30], what, 'core');
    await sleep(700);
  };

  const gate = {};
  if (only('walk')) {
    // ═════ 一、开局（公交站下车）走到前台 ═════
    await setDay(1, 6.75);
    await sleep(800);
    await Fr((F) => F.calm());
    const t0 = Date.now();
    await shot('start-busstop');
    // 手指往前台走（点地面 / 按住，不传送）：沿着寻路的路，点画面里最远的那一点
    for (let i = 0; i < 6 && !(await Fr((F) => F.inDesk())); i++) {
      await walkNear('stand');
      const w = await Fr((F) => F.where('stand'));
      if (inView(w)) {
        await page.touchscreen.tap(w.x, w.y + 10);
        await until(() => Fr((F) => F.inDesk()), 5000);
      }
    }
    gate.walk = Math.round((Date.now() - t0) / 100) / 10;
    check(await Fr((F) => F.inDesk()), '从公交站走进柜台', gate.walk);
    log('门槛① 下车到站进柜台（秒）', gate.walk);
    await shot('desk-pano');
  }

  if (only('wave')) {
    // ═════ 二、早高峰一整波 ═════
    await game((G) => G.host.play.teleport(...window.__front.world(21.15, 12.9), Math.PI / 2));
    await setDay(1, 6.95);
    await sleep(600);
    const pool = await page.evaluate(() => window.__game.host.cast?.bound?.() && null);
    void pool;
    // 挑好这一波：七位、隔十五分钟左右一位（脚本每一步都截图，比手指慢）
    await Fr((F) => F.spawn(['sign', 'towel', 'bag', 'book', 'water', 'lost', 'sign'], undefined, [0, 3, 20, 38, 56, 74, 92]));
    await sleep(1500);
    // 等第一位排到柜台前
    check(await headReady(), '第一位排到柜台前（头上 "!"）');
    await sleep(1500);
    await shot('wave-queue');
    // 规则只说一次（老员工）
    check(await Fr((F) => F.s().told), '第一次站进柜台，老员工当面一句（规则只说一次）');

    // 1) 签到（背着拍包）：点他 → 签 → 收货单上划一下
    let h = await head();
    begin(`签到（${h.who}）`);
    await tapHead('点他');
    await shot('ring');
    await pickRing(0, '对话', 'probe');
    await sleep(900);
    await shot('talk');
    await pickRing(2, '签');
    await until(closeupOpen, 4000);
    await sleep(300);
    await shot('closeup-signbook');
    await signPaper();
    await sleep(600);
    check((await Fr((F, n) => F.wave().guests.find((x) => x.n === n), h.n)).met, '签到的人签上了');
    end();

    // 2) 要毛巾（冒汗）：看一眼（全身像）→ 给 → 台面上那条毛巾拖到他身上
    await headReady();
    h = await head();
    begin(`要毛巾（${h.who}）`);
    await tapHead('点他', 'probe');
    await pickRing(1, '看', 'probe');
    check(await until(stageOpen, 4000), '看 = 正面全身像');
    await sleep(600);
    await shot('stage-portrait');
    // 推近（ZOOM-CLUES）：点他身上一处的放大镜点 → 镜头推过去；✕ / 点空白 = 拉回全身（这一幕还开着）
    await zoomCheck();
    const ar = await rect('.stg-arrow.r');
    if (ar) await tap(ar.x, ar.y, '›', 'probe');
    await sleep(500);
    await xStage();
    await tapHead('点他');
    await pickRing(3, '给');
    check(await until(stageOpen, 4000), '给 = 柜台那一幕');
    await sleep(500);
    await shot('stage-counter');
    await giveDrag('towel', '拖毛巾');
    await shot('stage-counter-given');
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F, n) => F.wave().guests.find((x) => x.n === n), h.n)).met, '毛巾递对了');
    end();

    // 3) 寄行李（拖着箱子）：给 → 寄存牌拖到他身上（箱子放到柜台边）
    await headReady();
    h = await head();
    begin(`寄行李（${h.who}）`);
    await tapHead('点他');
    await pickRing(3, '给');
    await giveDrag('claim', '拖寄存牌');
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F) => F.s().loose.length)) === 1, '箱子放在柜台边上了');
    end();

    // 4) 订场：对话（"现在有场吗？"）→ 挂板那一幕（看屏、点一块牌）→ 给 → 拖牌。故意给了这个钟头有人的那块
    await headReady();
    h = await head();
    begin(`订场（${h.who}${h.kid ? '，带着孩子' : ''}，故意给有人的那块）`);
    await tapHead('点他', 'probe');
    await pickRing(0, '对话', 'probe');
    await sleep(800);
    check(await tapThing('front:book', '挂板', 'core', stageOpen), '点挂板 = 订场那一幕');
    await sleep(600);
    await shot('stage-book');
    const grid = await page.evaluate(() => {
      const G = window.__game;
      return G.s().clock.minute;
    });
    const taken = await page.evaluate(() => {
      const s = window.__front.s();
      const h = Math.floor(window.__game.s().clock.minute / 60);
      // 这个钟头和下一个钟头都有人的那块（递过去之前钟头可能翻过去）
      return (
        ['1', '2', '3', '4'].find((c) => s.courts[c].includes(h) && s.courts[c].includes(h + 1)) ??
        ['1', '2', '3', '4'].find((c) => s.courts[c].includes(h))
      );
    });
    log('这个钟头有人的大场', taken, grid);
    const tg = await sw(`tag-${taken}`);
    if (tg) await tap(tg.x, tg.y, `点 ${taken} 号牌`);
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F) => F.held())) === `front:court:${taken}`, '手里拿着那块场地牌', await Fr((F) => F.held()));
    await tapHead('点他');
    await pickRing(3, '给');
    await until(stageOpen, 4000);
    await sleep(400);
    await shot('stage-counter-court');
    await giveDrag('court', '拖场地牌');
    await until(async () => !(await stageOpen()), 4000);
    const bk = (await Fr((F) => F.s().ours)).at(-1);
    check(bk?.clash === true, '订场：撞了（第二天见分晓）', bk);
    end();

    // 5) 要水（空水瓶）：先去水站接一托盘（按住龙头），回来故意先递寄存牌（错）→ 再递水
    await headReady();
    h = await head();
    begin(`要水（${h.who}，故意先递错）`);
    check(await tapThing('front:water', '水站', 'core', stageOpen), '点水站 = 水站那一幕');
    await sleep(500);
    await shot('stage-water');
    const hb = await rect('.fd-hold');
    if (hb) await holdAt(hb.x, hb.y, 1100, '按住接水');
    await shot('stage-water-full');
    if (hb) await holdAt(hb.x, hb.y, 1500);
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F) => F.s().stock.cups)) >= 3, '接满了一托盘');
    await tapHead('点他');
    await pickRing(3, '给');
    await giveDrag('claim', '拖寄存牌（错）');
    await sleep(300);
    await shot('stage-counter-wrong');
    const wrongN = (await Fr((F, n) => F.wave().guests.find((x) => x.n === n), h.n)).wrong;
    check(wrongN === 1, '递错了："……"，东西回到台面', wrongN);
    await giveDrag('cup', '拖水杯');
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F, n) => F.wave().guests.find((x) => x.n === n), h.n)).met, '水递对了');
    end();

    // 6) 找东西："我昨天落了帽子"→ 失物箱那一幕（点和他衣服一个颜色的那件）→ 给 → 拖
    await headReady();
    h = await head();
    begin(`找东西（${h.who}）`);
    await tapHead('点他', 'probe');
    await pickRing(0, '对话', 'probe');
    await sleep(800);
    check(await tapThing('front:lost', '失物箱', 'core', stageOpen), '点失物箱 = 失物那一幕');
    await sleep(500);
    await shot('stage-lost');
    const lostId = h.lost;
    const lp = await sw(`lost-${lostId}`);
    if (lp) await tap(lp.x, lp.y, '点他的那件');
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F) => F.held())) === `front:lost:${lostId}`, '手里拿着他那件', await Fr((F) => F.held()));
    await tapHead('点他');
    await pickRing(3, '给');
    await giveDrag('lost', '拖失物');
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F, n) => F.wave().guests.find((x) => x.n === n), h.n)).met, '失物还给他了');
    end();

    // 毛巾车：台面空了去拿一摞
    begin('毛巾车（拿一摞放到台面）');
    check(await tapThing('front:towels', '毛巾车', 'core', stageOpen), '点毛巾车 = 毛巾车那一幕');
    await sleep(500);
    await shot('stage-towelcart');
    const st = await sw('stack');
    if (st) await tap(st.x, st.y, '点一摞');
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F) => F.s().stock.towels)) >= 3, '台面上有一摞毛巾');
    end();

    // 7) 最后一位签到：扫一眼就签
    await headReady();
    h = await head();
    begin(`签到（${h.who}）`);
    await tapHead('点他');
    await pickRing(2, '签');
    await signPaper();
    end();

    // 一班完（这一波都走了）：完成小块 + 最后走的那位一句
    await until(async () => (await Fr((F) => F.wave()))?.over, 20000);
    await sleep(300);
    await shot('shift-done');
    const res = await game((G) => G.s().f.s1.history.at(-1));
    log('一班', res);
    check(res?.post === 'desk', '一班收了（S1）', res);

    // 寄存架：柜台边那只箱子拖进空格（一班完了有空再收）
    begin('寄存（柜台边的箱子 → 架子）');
    check(await tapThing('front:rack', '寄存架', 'core', stageOpen), '点寄存架 = 寄存那一幕');
    await sleep(500);
    await shot('stage-rack');
    const bag = await sw('loose-0');
    const rk = await sw('desk-luggage-rack');
    log('rack', bag, rk);
    if (bag) await drag([bag.x, bag.y], [bag.x, bag.y - 180], '拖箱子进格子');
    await until(async () => !(await stageOpen()), 4000);
    check((await Fr((F) => F.s().rack)) === 1, '箱子进了寄存架');
    end();


  }

  if (only('day2')) {
    // ═════ 三、第二天：昨天给错场的人来说；老员工送扫码枪、问带不带徒弟 ═════
    await game((G) => G.host.play.teleport(...window.__front.world(21.15, 12.9), Math.PI / 2));
    await setDay(2, 6.6);
    await sleep(600);
    // 这一段只看来访和老员工：今天早上那一波不来（一班进行中来访不放行）
    await Fr((F) => F.calm());
    await sleep(1900);
    log('今天要来的', await Fr((F) => F.s().due), await Fr((F) => F.visitors()));
    const vk = (await Fr((F) => F.visitors()))[0];
    if (vk) {
      await sleep(1500);
      await shot('day2-visitor');
      begin('第二天来访');
      await tapThing(vk, '点他', 'core', async () => !(await Fr((F) => F.visitors())).includes(vk));
      await sleep(500);
      await shot('day2-visitor-says');
      end();
    }
    check(!!vk, '第二天有人来说', vk);
    // 熟了：签到干到第 3 档（调试钩子补活的计数）→ 老员工当面送扫码枪；收班后问带不带徒弟
    await game((G) => G.emit({ f: 'core', type: 'chore', data: { kind: 'desk.checkin', n: 60 } }));
    await sleep(1500);
    const gv = await game((G) => G.host.visits.queued());
    log('来访队列', gv);
    const giftId = gv.find((x) => x.startsWith('front:gift'));
    if (giftId) {
      await until(async () => (await game((G) => G.host.visits.active())) === giftId, 40000);
      await sleep(600);
      await shot('gift-old-hand');
      await tapThing('old', '老员工', 'core', async () => !(await game((G) => G.host.visits.queued())).includes(giftId));
      await sleep(700);
      await shot('gift-scanner');
    }
    check(!!giftId, '熟了：老员工当面送东西', gv);
    await Fr((F) => F.mentor());
    await sleep(500);
    await until(async () => (await game((G) => G.host.visits.active()))?.startsWith('front:mentor'), 40000);
    await tapThing('old', '老员工', 'core', async () => !!(await rect('.kit-card')));
    await sleep(600);
    await shot('mentor-card');
    const card = await page.evaluate(() => document.querySelector('.kit-card')?.textContent ?? '');
    log('老员工的卡', card);
    check(!!(await rect('.kit-card')), '老员工当面问：带个新人？（卡上只有 −300 / ✗）', card);
    const pb = await rect('.kit-card .kit-pb');
    if (pb) await tap(pb.x, pb.y, '−300');
    await sleep(800);
    check(await game((G) => G.s().f.s2.staff.desk != null), '教出一个员工');
  }

  if (only('gate')) {
    // ═════ 四、手指门槛②③ ═════
    await game((G) => G.host.play.teleport(...window.__front.world(21.15, 12.9), Math.PI / 2));
    // 傍晚高峰里（17:00 以后）站在柜台里 = 马上开班：上一段教出的员工就让开，不替总监接这一波
    await setDay(2, 17.02);
    await sleep(800);
    await Fr((F) => F.calm());
    await Fr((F) => F.spawn(['sign', 'towel', 'water']));
    await headReady();
    let hits = 0;
    for (let i = 0; i < 10; i++) {
      // 按住往背离他的方向走开 3 米左右（手指，不传送），再点他
      const me = await game((G) => {
        const d = G.host.director.position;
        return G.host.play.project(new d.constructor(d.x, d.y + 0.5, d.z), innerWidth, innerHeight);
      });
      const him = await Fr((F) => F.where('head'));
      if (!him) break;
      const dx = me.x - him.x;
      const dy = me.y - him.y;
      const l = Math.hypot(dx, dy) || 1;
      await holdAt(Math.max(20, Math.min(innerW - 20, me.x + (dx / l) * 90)), Math.max(200, Math.min(innerH - 130, me.y + (dy / l) * 90)), 900);
      await sleep(300);
      const w = await Fr((F) => F.where('head'));
      if (w) await page.touchscreen.tap(w.x, w.y);
      if (await until(ringOpen, 6000)) hits++;
      await sleep(200);
      // 收起圆环：点一下空地（往回走一步）
      await page.touchscreen.tap(innerW / 2, innerH - 260);
      await sleep(500);
    }
    gate.hits = hits;
    log('门槛② 退开 3 米点队头 10 次，出圆环', hits);
    check(hits >= 9, '退开再点他 10 次 ≥ 9 次出圆环', hits);
    // ③ 站在水站跟前连按动作键 30 下：误开人物卡
    await tapThing('front:water', '水站', 'probe', stageOpen);
    await xStage();
    let cards = 0;
    for (let i = 0; i < 30; i++) {
      const act = await rect('.pxh-act');
      if (act) await page.touchscreen.tap(act.x, act.y);
      await sleep(120);
      if (
        await page.evaluate(() =>
          [...document.querySelectorAll('.pxs-shade:not([hidden]) .pxs-card, .cast-card')].some((e) => e.offsetParent !== null),
        )
      )
        cards++;
      if (await stageOpen()) {
        const b = await rect('.stg-btns .k2c-x');
        if (b) await page.touchscreen.tap(b.x, b.y);
        await sleep(150);
      }
    }
    gate.cards = cards;
    log('门槛③ 水站跟前连按动作键 30 下，误开人物卡', cards);
    check(cards === 0, '连按动作键误开人物卡 = 0', cards);
  }

  if (only('land')) {
    await page.setViewportSize({ width: 844, height: 390 });
    await game((G) => G.host.play.teleport(...window.__front.world(21.15, 12.9), Math.PI / 2));
    await sleep(1200);
    await shot('landscape-desk');
    await page.setViewportSize({ width: 390, height: 844 });
  }

  log('summary', { tallies, gate, fails });
};
