// 第二批公共设施（INTEG-2）的试玩脚本。第 0 波合 main 以后（界面以 main 的 locked 为准）：右下三键 [名册][地图][动作键]、日钟和钱常驻、
// 点人 = main 的那一行（小人头 + 名字 + 一句）+ 圆环（第一格人物卡）、按住看名字、名册看板第一格是总监（进度本 / 日志）、
// 手的特写（圆环里的"查平板" → 夹板纸：勾两项、手指签名、✓；抽屉里把钱袋拖进口袋）、顶部窄条三种、完成一单（钱下面一行）、收盘发票（第一次出现的行亮）、
// 人当场说一句、世界符号（! ? $，画在 main 的泡里）；最后横屏 844×390、组件画廊的几格。
// 点按用 playwright 的 touchscreen.tap；按住、拖用 CDP 的 Input.dispatchTouchEvent（真触摸）。跳时间用调试钩子。
// 跑：PORT=5313 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/integ2.mjs ~/workspace/tennis-director-refs/stier/integ2/round-1
export default async ({ page, shot, game, log, sleep }) => {
  let cdp;
  const send = async (type, pts) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  };
  /** 按住 (x, y) ms 毫秒（中途 mid() 截图），在 (x2, y2) 松手（不给 = 原地） */
  const holdAt = async (x, y, ms, mid, x2 = x, y2 = y) => {
    await send('touchStart', [{ x, y, id: 1 }]);
    const n = Math.max(1, Math.floor(ms / 50));
    for (let i = 1; i <= n; i++) {
      await sleep(50);
      const k = i / n;
      await send('touchMove', [{ x: x + (x2 - x) * k, y: y + (y2 - y) * k, id: 1 }]);
    }
    if (mid) await mid();
    await send('touchEnd', []);
  };
  /** 一根手指拖一条路（点列），每段 steps 步 */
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
  const tapAt = (x, y) => page.touchscreen.tap(x, y);
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top } : null;
    }, sel);
  const i2 = () => game((G) => G.integ2());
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
  const nums = {};

  // ── 页面里的采样器：同屏几句话、几个圆环盘（和盘的大小）、几条窄条、人物卡开了几次 ──
  await page.evaluate(() => {
    const vis = (e) => !e.hidden && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none';
    const W = (window.__i2 = { maxSay: 0, maxOpts: 0, minOpt: 999, maxStrip: 0, cardOpens: 0, cardWas: false });
    setInterval(() => {
      W.maxSay = Math.max(W.maxSay, [...document.querySelectorAll('.k2-root .k2-say')].filter(vis).length);
      const opts = [...document.querySelectorAll('.k2-root .k2-ring .opt')].filter(vis);
      W.maxOpts = Math.max(W.maxOpts, opts.length);
      for (const o of opts) W.minOpt = Math.min(W.minOpt, o.offsetWidth, o.offsetHeight);
      W.maxStrip = Math.max(W.maxStrip, [...document.querySelectorAll('.k2-root .k2-strip')].filter(vis).length);
      const c = document.querySelector('.pxs-card');
      const open = !!c && !c.closest('[hidden]');
      if (open && !W.cardWas) W.cardOpens++;
      W.cardWas = open;
    }, 100);
  });

  // ── 1. 开局：右下三键 [名册][地图][动作键]；钱、日钟常驻 ──
  const hudNow = () =>
    page.evaluate(() => {
      const op = (sel) => {
        const e = document.querySelector(sel);
        return e ? Number(getComputedStyle(e).opacity) : null;
      };
      return {
        dockButtons: [...document.querySelectorAll('.pxh-dock .pxh-fixed')].map((b) => b.dataset.id),
        useSlot: !!document.querySelector('.pxh-dock .pxh-use'),
        minBtn: Math.min(
          ...[...document.querySelectorAll('.pxh-dock .pxh-fixed, .pxh-dock .pxh-use')].map((b) =>
            Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height),
          ),
        ),
        clock: op('.pxh-clock'),
        money: op('.pxh-money'),
      };
    });
  nums.start = await hudNow();
  log('开局的 HUD', nums.start);
  await shot('new-hud');

  // ── 2. 点一个人 → main 的那一行（小人头 + 名字 + 一句）+ 圆环（第一格人物卡） ──
  const nearest = () =>
    game((G) => {
      const d = G.host.director.position;
      let best = null;
      for (const b of G.host.cast.bound()) {
        const q = b.obj.getWorldPosition(new d.constructor());
        const dd = Math.hypot(q.x - d.x, q.z - d.z);
        const s = G.host.play.project(new d.constructor(q.x, q.y + 1.3, q.z), innerWidth, innerHeight);
        if (s.x < 40 || s.x > innerWidth - 40 || s.y < 120 || s.y > innerHeight - 160) continue;
        if (!best || dd < best.d) best = { id: b.id, d: dd, x: s.x, y: s.y };
      }
      return best;
    });
  const headOf = (id) =>
    game((G, id) => {
      const o = G.host.cast.objOf(id);
      if (!o) return null;
      const q = o.getWorldPosition(new G.host.director.position.constructor());
      q.y += 1.3;
      return G.host.play.project(q, innerWidth, innerHeight);
    }, id);
  const tapPerson = async (id) => {
    for (let k = 0; k < 4; k++) {
      const p = await headOf(id);
      if (!p) return false;
      await tapAt(p.x, p.y);
      await sleep(350);
      if ((await i2()).ring.open) return true;
    }
    return false;
  };
  const who = await nearest();
  log('点的人', who);
  const ok1 = who ? await tapPerson(who.id) : false;
  nums.ring1 = {
    ok: ok1,
    ...(await i2()).ring,
    line: await page.evaluate(() => {
      const e = document.querySelector('.pxh-toast');
      return e && !e.classList.contains('gone') ? e.textContent : null;
    }),
  };
  log('点人：那一行 + 圆环（默认）', nums.ring1);
  await shot('ring-card-only');

  // ── 3. 玩法往圆环里登记（钩子替巡查、穿线台、S7 登记 4 项；加上对话一共 5 项，只放 4 个） ──
  await game((G) => {
    const H = G.host;
    window.__i2picks = [];
    H.ringItem('demo:tablet', () => ({
      id: 'demo:tablet',
      icon: 'tablet',
      label: '查平板',
      priority: 10,
      pick: () => {
        window.__i2picks.push('tablet');
        void H.closeup({
          surface: 'paper',
          title: '提醒单',
          icon: 'ticket',
          confirm: true,
          items: [
            { kind: 'row', icon: 'roster', text: '会籍 到 D21', bad: true },
            { kind: 'row', icon: 'net', text: '订场 3 号 · 10:00–11:00' },
            { kind: 'rule' },
            { kind: 'check', id: 'court', icon: 'net', text: '没订场占场', value: 40 },
            { kind: 'check', id: 'card', icon: 'lock', text: '会籍过期', value: 50 },
            { kind: 'check', id: 'guest', icon: 'ticket', text: '客人没登记', value: 25 },
            { kind: 'sign', id: 'sig', text: '签名' },
          ],
        }).then((r) => {
          window.__i2closeup = r;
        });
      },
    }));
    H.ringItem('demo:racket', () => ({ id: 'demo:racket', icon: 'racket', label: '看拍子', priority: 8, pick: () => {} }));
    H.ringItem('demo:treat', () => ({ id: 'demo:treat', icon: 'cup', label: '请客', priority: 5, pick: () => {} }));
    H.ringItem('demo:bye', () => ({ id: 'demo:bye', icon: 'zzz', label: '让他走', priority: 1, pick: () => {} }));
  });
  await tapAt(20, 400); // 点空地：收起圆环
  await sleep(300);
  const ok2 = who ? await tapPerson(who.id) : false;
  nums.ring4 = { ok: ok2, ...(await i2()).ring };
  log('登记了 4 项 + 人物卡 → 圆环里放了', nums.ring4);
  await shot('ring-4');

  // ── 4. 按住"查平板"那一格：冒名字（截图），在它上面松手 = 选 → 夹板纸特写 ──
  const optAt = (id) => rect(`.k2-ring .opt[data-id="${id}"]`);
  const tab = await optAt('demo:tablet');
  if (tab)
    await holdAt(tab.x, tab.y, 650, async () => {
      nums.holdName = await page.evaluate(() => {
        const n = document.querySelector('.k2-ring .nm');
        return n && !n.hidden ? n.textContent : null;
      });
      await shot('ring-hold-name');
    });
  log('按住看名字', nums.holdName, '选了', await page.evaluate(() => window.__i2picks));
  await sleep(500);
  // 特写里：勾两项、手指签名、✓
  for (const id of ['court', 'card']) {
    const r = await rect(`.k2c-check[data-id="${id}"]`);
    if (r) await tapAt(r.x, r.y);
    await sleep(200);
  }
  const sig = await rect('.k2c-sign');
  if (sig)
    await drag(
      [
        [sig.l + 30, sig.t + sig.h * 0.6],
        [sig.l + sig.w * 0.35, sig.t + sig.h * 0.25],
        [sig.l + sig.w * 0.55, sig.t + sig.h * 0.75],
        [sig.l + sig.w * 0.8, sig.t + sig.h * 0.3],
        [sig.l + sig.w - 12, sig.t + sig.h * 0.6],
      ],
      6,
    );
  await sleep(300);
  await shot('closeup-paper');
  const okb = await rect('.k2c-ok');
  if (okb) await tapAt(okb.x, okb.y);
  await sleep(400);
  nums.paper = await page.evaluate(() => window.__i2closeup ?? null);
  log('夹板纸的结果', nums.paper);

  // ── 5. 点人 → 圆环第一格"人物卡" → 开人物卡（点人 1 下出那一行 + 圆环，2 下开卡） ──
  const whoT = (await nearest()) ?? who;
  const ok3 = whoT ? await tapPerson(whoT.id) : false;
  const cardOpt = await optAt('talk');
  if (cardOpt) await tapAt(cardOpt.x, cardOpt.y);
  await sleep(700);
  nums.talk = { ok: ok3, cardOpens: await page.evaluate(() => window.__i2.cardOpens) };
  log('圆环第一格 = 人物卡：开了几次', nums.talk);
  await shot('person-card');
  await game((G) => G.host.cast.close());
  await sleep(400);

  // ── 5b. 公共层守的规矩：玩法自己调 cast.open = 出圆环（不开大卡）；一班进行中 = 什么都不开 ──
  const gw = await nearest();
  nums.guard = await game((G, id) => {
    const H = G.host;
    if (!id) return null;
    const card = () => !!document.querySelector('.pxs-card') && !document.querySelector('.pxs-card')?.closest('[hidden]');
    H.kit2.ringClose();
    H.cast.open(id);
    const a = { card: card(), ring: H.kit2.ringOpen() };
    H.kit2.ringClose();
    const s1 = G.game.st('s1');
    s1.run = { post: 'desk', at: G.game.s.clock.minute, sum: {}, n: {} };
    H.cast.open(id);
    const b = { card: card(), ring: H.kit2.ringOpen(), blocked: G.integ2().cardBlocked };
    s1.run = null;
    return { outsideShift: a, inShift: b };
  }, gw?.id);
  log('玩法自己开人物卡：平时出圆环、一班里不开', nums.guard);
  await game((G) => G.host.kit2.ringClose());

  // ── 6. 背包的书搬家：名册键 = 人物簿（看板第一格是总监：进度本 / 日志）；地图键 = 地图（钥匙串在它下面一排，keys.mjs 验） ──
  const rosterBtn = await rect('.pxh-dock .pxh-fixed[data-id="roster"]');
  if (rosterBtn) await tapAt(rosterBtn.x, rosterBtn.y);
  await sleep(700);
  const meTile = await rect('.pxb-tile[data-id="__self"]');
  nums.books = { board: !!(await rect('.pxs-board')), selfTile: !!meTile, hud: await hudNow() };
  await shot('roster');
  if (meTile) await tapAt(meTile.x, meTile.y);
  await sleep(600);
  nums.books.progressRows = await page.evaluate(() => document.querySelectorAll('.pxs-self .pxf-row').length);
  await shot('self-progress');
  const fold = await rect('.pxs-self .pxf-fold');
  if (fold) await tapAt(fold.x, fold.y);
  await sleep(500);
  nums.books.logLayer = !!(await rect('.pxs-self .pxf-log'));
  await shot('self-log');
  await tapAt(200, 200);
  await sleep(400);
  const mapBtn = await rect('.pxh-dock .pxh-fixed[data-id="map"]');
  if (mapBtn) await tapAt(mapBtn.x, mapBtn.y);
  await sleep(500);
  nums.books.map = await page.evaluate(() => document.body.classList.contains('pxh-map'));
  await shot('map');
  const mm = await rect('#minimap');
  if (mm) await tapAt(mm.x, mm.y);
  await sleep(300);
  log('名册 / 总监的卡 / 地图', nums.books);

  // ── 7. 抽屉特写：钱袋一袋袋拖进口袋（auto：拿完自己收） ──
  await game((G) => {
    window.__i2drawer = null;
    window.__i2taken = 0;
    void G.host
      .closeup({
        surface: 'drawer',
        auto: true,
        items: [
          { kind: 'drag', id: 'b1', icon: 's9-bag' },
          { kind: 'drag', id: 'b2', icon: 's9-bag' },
          { kind: 'drag', id: 'b3', icon: 's9-bag' },
        ],
        zone: { icon: 'coin', text: '口袋' },
        onChange: (st) => {
          window.__i2taken = st.taken.length;
        },
      })
      .then((r) => {
        window.__i2drawer = r;
      });
  });
  await sleep(500);
  const zone = await rect('.k2c-zone');
  for (const id of ['b1', 'b2']) {
    const b = await rect(`.k2c-item[data-id="${id}"]`);
    if (b && zone) await drag([[b.x, b.y], [b.x, (b.y + zone.y) / 2], [zone.x, zone.y]], 8);
    await sleep(250);
  }
  await shot('closeup-drawer');
  const b3 = await rect('.k2c-item[data-id="b3"]');
  if (b3 && zone) await drag([[b3.x, b3.y], [zone.x, zone.y]], 10);
  await sleep(900);
  nums.drawer = await page.evaluate(() => ({ taken: window.__i2taken, result: window.__i2drawer }));
  log('抽屉：拖走几袋、自己收没', nums.drawer);

  // ── 8. 旋钮特写（机器）：拧张力 ──
  await game((G) => {
    window.__i2knob = null;
    void G.host
      .closeup({
        surface: 'machine',
        title: '穿线台',
        icon: 'string',
        confirm: true,
        items: [
          { kind: 'row', text: '62 磅 · 硬线' },
          { kind: 'row', text: '“最近手肘疼”', bad: true },
          { kind: 'knob', id: 'lb', icon: 'string', text: '磅', min: 44, max: 66, value: 62 },
        ],
      })
      .then((r) => {
        window.__i2knob = r;
      });
  });
  await sleep(400);
  const kn = await rect('.k2c-knob canvas');
  if (kn) await drag([[kn.x + 20, kn.y - 30], [kn.x + 30, kn.y], [kn.x + 5, kn.y + 30], [kn.x - 30, kn.y + 10]], 8);
  await sleep(300);
  await shot('closeup-knob');
  const ok4 = await rect('.k2c-ok');
  if (ok4) await tapAt(ok4.x, ok4.y);
  await sleep(300);
  nums.knob = await page.evaluate(() => window.__i2knob);
  log('旋钮', nums.knob);

  // ── 9. 顶部窄条三种（同时申请两条，只画 priority 高的） ──
  await game((G) => {
    G.host.strip('demo:low', { kind: 'segs', icon: 'drag', n: 7, done: 2 }, 0);
    G.host.strip('demo:step', { kind: 'step', icon: 'drag', text: '拖 3 号场', left: 95, total: 240 }, 10);
  });
  await sleep(300);
  nums.strip1 = (await i2()).strip;
  await shot('strip-step');
  await game((G) => G.host.strip('demo:step', { kind: 'step', icon: 'drag', text: '拖 3 号场', left: 30, total: 240 }, 10));
  await sleep(300);
  await shot('strip-step-late');
  await game((G) => {
    G.host.strip('demo:step', null);
    G.host.strip('demo:who', { kind: 'who', name: '哈珀', icon: 'towel', left: 0.55 }, 5);
  });
  await sleep(300);
  await shot('strip-who');
  await game((G) => {
    G.host.strip('demo:who', null);
    G.host.strip('demo:low', { kind: 'segs', icon: 'drag', n: 7, done: 3 }, 0);
  });
  await sleep(200);
  await shot('strip-segs');
  nums.stripMax = await page.evaluate(() => window.__i2.maxStrip);
  await game((G) => G.host.strip('demo:low', null));

  // ── 10. 完成一单（host.done → main 的 hud.gain）：钱下面一行"图标 + 金币 +34 + 小星"，总监头上冒一枚金币 ──
  await game((G) => {
    G.game.earn('core', 'demo.done', '红土 · 开场前', 34);
    G.host.done('红土 · 开场前', 34, { stars: 2, icon: 'drag' });
  });
  await sleep(450);
  nums.doneRow = await page.evaluate(() => {
    const e = document.querySelector('.pxh-cpop');
    return e ? { shown: !e.classList.contains('gone'), cells: e.querySelectorAll('.pxh-gcell').length } : null;
  });
  await shot('done');
  await sleep(2800);
  nums.doneGone = await page.evaluate(() => !!document.querySelector('.pxh-cpop.gone'));
  log('完成一单：钱下面那一行、过一会儿收', { row: nums.doneRow, gone: nums.doneGone });

  // ── 11. 人当场说一句（三个人说，同屏只留 2 句） ──
  const people = await game((G) => {
    const d = G.host.director.position;
    return G.host.cast
      .bound()
      .map((b) => {
        const q = b.obj.getWorldPosition(new d.constructor());
        return { id: b.id, d: Math.hypot(q.x - d.x, q.z - d.z) };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map((x) => x.id);
  });
  await game(
    (G, ids) => {
      const lines = [
        ['这正是我想要的*冰毛巾*', 'heart'],
        ['轻点！', 'grr'],
        ['今天的场地拖得特别平整我很满意', 'happy'],
      ];
      ids.forEach((id, i) => G.host.say(id, lines[i][0], lines[i][1]));
    },
    people,
  );
  await sleep(400);
  nums.says = await page.evaluate(() => [...document.querySelectorAll('.k2-root .k2-say')].map((e) => e.textContent));
  log('同屏的话', nums.says);
  await shot('say');

  // ── 12. 世界符号：一个人头上 "!"（来访）、一个物件上 "$"、一个人头上物品图标 ──
  await game(
    (G, ids) => {
      const H = G.host;
      // 画面里的两个人：一个头上 "!"（来访），一个头上物品图标（他要毛巾）
      const d0 = H.director.position;
      const vis = H.cast
        .bound()
        .map((b) => {
          const q = b.obj.getWorldPosition(new d0.constructor());
          const sp = H.play.project(q, innerWidth, innerHeight);
          return { id: b.id, ok: sp.x > 40 && sp.x < innerWidth - 40 && sp.y > 160 && sp.y < innerHeight - 160, d: q.distanceTo(d0) };
        })
        .filter((x) => x.ok && x.d > 1.5)
        .sort((a, b) => a.d - b.d);
      if (vis[0]) H.attention.mark('demo:call', H.cast.objOf(vis[0].id), '!', { priority: 30 });
      if (vis[1]) H.attention.mark('demo:item', H.cast.objOf(vis[1].id), 'towel', { priority: 20 });
      // "$" 画在附近一个不是人的物件上（场景里离总监最近的有名字的网格）
      const d = H.director.position;
      let best = null;
      H.scene.traverse((o) => {
        if (!o.isMesh || !o.parent) return;
        // 不要人身上的（总监、演员表的人）：往上找有没有 pose
        for (let p = o; p; p = p.parent) if (p.userData?.pose || p === H.director) return;
        const q = o.getWorldPosition(new d.constructor());
        const dd = Math.hypot(q.x - d.x, q.z - d.z);
        if (dd > 2.5 && dd < 7 && (!best || dd < best.d)) best = { o, d: dd };
      });
      if (best) H.attention.mark('demo:cash', best.o, '$', { priority: 25 });
    },
    people,
  );
  await sleep(3200); // 等上面的话收掉
  nums.signs = (await game((G) => G.integ())).attention;
  log('世界符号放行', nums.signs);
  await shot('signs');
  await game((G) => {
    for (const k of ['demo:call', 'demo:item', 'demo:cash']) G.host.attention.mark(k, null);
  });

  // ── 12b. 静场（host.hush）：s8 要安静 → 只放行 s8 的标记；别人的圆环、特写、转盘不开 ──
  const two = await nearest();
  nums.hush = await game(async (G, id) => {
    const H = G.host;
    const ids = H.cast.bound().map((b) => b.id);
    const other = ids.find((x) => x !== id) ?? id;
    H.attention.mark('s7:demo', H.cast.objOf(other), 'cup', { priority: 40 });
    H.attention.mark('s8:demo', H.cast.objOf(id), '!', { priority: 0 });
    await new Promise((r) => setTimeout(r, 300));
    const before = G.integ().attention.head;
    const fresh = H.hush(true, 's8');
    await new Promise((r) => setTimeout(r, 300));
    const during = G.integ().attention.head;
    H.ring(id);
    const ring = H.kit2.ringOpen();
    const cu = await H.closeup({ items: [{ kind: 'row', text: 'x' }] });
    const own = H.closeup({ f: 's8', items: [{ kind: 'row', text: '议程' }] });
    await new Promise((r) => setTimeout(r, 100));
    const ownOpen = H.kit2.closeupOpen();
    H.kit2.closeupClose();
    await own;
    const wheel = await H.kit.wheel(H.cast.objOf(id), [{ id: 'a', icon: 'cup', label: 'a' }]);
    return { before, fresh, during, ringOpened: ring, otherCloseup: cu.ok, ownCloseupOpened: ownOpen, wheel, body: document.body.classList.contains('game-hush') };
  }, two?.id);
  log('静场', nums.hush);
  await shot('hush');
  await game((G) => {
    G.host.hush(false, 's8');
    G.host.attention.mark('s7:demo', null);
    G.host.attention.mark('s8:demo', null);
  });

  // ── 13. 收盘发票：第 1 天收一次（小费），第 2 天又有小费、再加第一次出现的"准时开场" → 只有那一行亮 ──
  await game((G) => {
    G.game.earn('core', 'demo.tips', '小费', 5);
    G.game.earn('core', 'demo.tips', '小费', 5);
  });
  await skipTo(22.05);
  await sleep(600);
  nums.day1Fresh = await page.evaluate(() => document.querySelectorAll('.kit-invoice .kit-row.fresh').length);
  await tapAt(200, 200);
  await sleep(400);
  await skipTo(24 + 9);
  await sleep(400);
  await game((G) => {
    G.game.earn('core', 'demo.early', '准时开场', 12);
    G.game.earn('core', 'demo.tips', '小费', 5);
    G.game.earn('core', 'demo.tips', '小费', 5);
  });
  await skipTo(22.05);
  await sleep(900);
  nums.invoice = await page.evaluate(() => ({
    title: document.querySelector('.kit-invoice .pxs-name')?.textContent ?? null,
    rows: [...document.querySelectorAll('.kit-invoice .kit-row')].map((r) => ({
      text: r.textContent,
      fresh: r.classList.contains('fresh'),
    })),
    hasRep: /慕名|嘀咕|往常|老面孔|冷清|熟面孔|打听|门口|摇头|空了/.test(
      document.querySelector('.kit-invoice')?.textContent ?? '',
    ),
  }));
  nums.clockAtClose = await hudNow();
  log('发票', nums.invoice, '收盘时日钟', nums.clockAtClose.clock);
  await shot('invoice');
  await sleep(1500);
  await shot('invoice-later');
  await tapAt(200, 200);
  await sleep(400);

  // ── 14. 横屏 844×390（圆环 + 窄条） ──
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(1200);
  for (let k = 0; k < 4 && !(await i2()).ring.open; k++) {
    const who2 = await nearest();
    if (who2) await tapPerson(who2.id);
    else await sleep(800);
  }
  nums.landscapeRing = (await i2()).ring.open;
  await game((G) => G.host.strip('demo:step', { kind: 'step', icon: 'key', text: '把车开到门口', left: 50, total: 90 }, 10));
  await sleep(400);
  await shot('landscape');
  await game((G) => G.host.strip('demo:step', null));
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(800);

  // ── 15. 采样的数 ──
  nums.sampler = await page.evaluate(() => window.__i2);
  log('采样', nums.sampler);

  // ── 16. 组件画廊的几格 ──
  const base = page.url().split('?')[0];
  await page.setViewportSize({ width: 390, height: 2600 });
  await page.goto(`${base}?gamereset=1&kitsheet=1`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
  await sleep(3500);
  await shot('gallery-top');
  const out = process.argv[3];
  for (const id of ['signs', 'ring2', 'strip', 'done', 'say', 'closeup', 'sheet']) {
    const loc = page.locator(`#kit-s-${id}`);
    if ((await loc.count()) === 0) continue;
    await loc.scrollIntoViewIfNeeded();
    await loc.screenshot({ path: `${out}/gal-${id}.png` });
  }
  log('汇总', nums);
};
