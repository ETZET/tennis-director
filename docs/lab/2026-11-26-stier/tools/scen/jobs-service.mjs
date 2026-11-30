// JOBS-B（服务岗位：前台、餐车；匹克球、代客关着）的试玩脚本（第 4 版，review-3：动作搬到世界里）：
//   PORT=5322 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-service.mjs ~/workspace/tennis-director-refs/stier/jobs-service/r3
// 第 1 天：
//   finger  手指门槛：开局位置出发，CDP 真触摸按住走到柜台东边（6 米内：队里的人头上冒物品图标），点柜台前那位 = 自己走进柜台（寻路），
//           站位上动作键 10 次、连按 30 下数人物卡；然后这一波全用手指干完：
//           签到本 = 点他 + 在收货单上划一下签名；毛巾 / 水 = 从柜台（那叠毛巾 / 托盘）按住拖到他身上；
//           台面没了 = 点毛巾车（自己走过去拿一摞）+ 点柜台（放下）、点水站（接水 / 换水桶）+ 点柜台。每件事从看见到做完点了几下都记下来。
//   food    午饭餐车：点窗口（自己走过去取一杯）+ 从拿 / 放那一格按住拖到点了单的客人身上（真触摸）
//   unlock  熟练到第 3 档：场景里多出来的东西
//   eve     傍晚前台：机器人故意"乱干"（只签到、不递东西）；收班后老员工走来（"!"），点他 → 培训卡上点 −300
// 收盘：点掉收盘卡，钟一格格走到第 2 天 7:00（不直接改 day.total）。
// 第 2 天：
//   day2    员工在柜台里干（只签到，干得粗）的截图 → 总监按住走进柜台 = 接手，这一波认真干完 →
//           昨天那位客人站在柜台南边等（"!"），点他（真触摸）→ 他当场说一句
//   land    横屏一张（844×390）
// ONLY=finger,food,unlock,eve,day2,land 只跑几段。跳时间、传送用调试钩子，手的操作在 finger、food、day2 都是触摸。

const ONLY = (process.env.ONLY ?? 'finger,food,unlock,eve,day2,land').split(',');
const STATION = [55.55, 8.6];
const DESK_LABELS = ['签到', '递过去', '等下一位', '放毛巾', '换水桶', '拿毛巾', '拿水'];

export default async (api) => {
  const { page, shot, game, step, log, sleep } = api;
  const innerW = api.W;
  const innerH = api.H;
  const cdp = await page.context().newCDPSession(page);
  const st = () =>
    game((G) => {
      const s = G.s();
      return {
        clock: s.clock,
        cash: s.cash,
        run: s.f.s1.run && { post: s.f.s1.run.post, work: s.f.s1.run.work },
        today: s.f.s1.today,
        last: s.f.s1.history.at(-1),
        s2: { got: s.f.s2.got, staff: s.f.s2.staff },
      };
    });
  const probe = (scene) => game((G, id) => G.host.region(id)?.jobs?.probe?.() ?? null, scene);
  const hour = (h) => game((G, hh) => G.hour(hh), h);
  const tp = (x, z, yaw = 0) => game((G, a) => G.host.play.teleport(a[0], a[1], a[2]), [x, z, yaw]);
  const running = () => game((G) => !!G.s().f.s1.run);
  const cardOpen = () =>
    game(() =>
      [...document.querySelectorAll('.pxs-shade:not([hidden]) .pxs-card, .cast-card')].some((e) => e.offsetParent !== null),
    );
  const sheetOpen = () => game(() => !!document.querySelector('.k2c-shade'));
  const says = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.k2-say')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent),
    );
  // 页面里的机器人（eve / day2 用）：deskPlan 的决定用 API 执行；签到的收货单用合成的指针事件划一下
  await game((G, src) => {
    // biome-ignore lint/security/noGlobalEval: 测试脚本
    const plan = eval(`(${src})`);
    G.__signSheet = (pickName) => {
      const shade = document.querySelector('.k2c-shade');
      if (!shade) return false;
      // 叫得出名字：勾那个和柜台前的人同名的
      if (pickName) {
        const row = [...shade.querySelectorAll('.k2c-check')].find((e) => e.textContent.includes(pickName));
        if (row && !row.classList.contains('on')) {
          for (const t of ['pointerdown', 'pointerup']) row.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7 }));
          row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
      }
      const el = shade.querySelector('.k2c-sign:not(.done)');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const y = r.top + r.height * 0.6;
      const ev = (t, x) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, clientX: x, clientY: y }));
      ev('pointerdown', r.left + 4);
      for (let k = 1; k <= 24; k++) ev('pointermove', r.left + 4 + ((r.width - 8) * k) / 24);
      ev('pointerup', r.right - 4);
      return true;
    };
    G.__deskLife = () => {
      const reg = G.host.region('clubdesk')?.region;
      return reg?.life ?? reg?.debug?.life ?? null;
    };
    G.__jbBot = (mode) => {
      const P = G.host.play;
      if (document.querySelector('.k2c-shade')) {
        const who = G.__deskLife()?.game.atCounter();
        const id = who && G.host.cast?.idOf(who);
        G.__signSheet(id ? G.host.cast.nameOf(id) : '');
        return;
      }
      if (P.state().busy || P.pathLeft() > 0) return;
      const a = plan(G, mode);
      if (a.do === 'walk') {
        const w = a.via[a.via.length - 1];
        P.walkTo(w[0], w[1]);
      } else if (a.do === 'use') {
        P.setUse(true);
        setTimeout(() => P.setUse(false), 80);
      } else if (a.do === 'pick') P.pick();
    };
  }, deskPlan.toString());
  const closeAll = async () => {
    await game((G) => G.host.cast?.close());
    const open = await game(() => [...document.querySelectorAll('.kit-card')].some((e) => e.offsetParent !== null));
    if (open) {
      await page.touchscreen.tap(30, 300);
      await step(0.5);
    }
  };

  // ── 手指（CDP Input.dispatchTouchEvent） ──
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 6, radiusY: 6, force: 1, id: 1 }],
    });
  /** 世界点 → 屏幕（每次现算：镜头跟着总监走） */
  const scr = (x, y, z) =>
    game(
      (G, a) => {
        const c = document.querySelector('canvas');
        const r = c.getBoundingClientRect();
        const p = G.host.play.project(new G.host.director.position.constructor(a[0], a[1], a[2]), r.width, r.height);
        return [r.x + p.x, r.y + p.y];
      },
      [x, y, z],
    );
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  /** 按住画面走：手指一直按在目标那块地上（镜头在动，每 0.1 秒挪一下手指），到了松手。返回秒数（到不了 = -1） */
  const holdTo = async (x, z, maxSec = 25, near = 0.45) => {
    const t0 = Date.now();
    let [sx, sy] = await scr(x, 0, z);
    await touch('touchStart', sx, sy);
    for (;;) {
      await step(0.1);
      const [px, pz] = await pos();
      if (Math.hypot(px - x, pz - z) < near) break;
      if (Date.now() - t0 > maxSec * 1000) {
        await touch('touchEnd');
        log('hold STUCK at', px.toFixed(2), pz.toFixed(2), '→', x, z);
        return -1;
      }
      [sx, sy] = await scr(x, 0, z);
      await touch('touchMove', sx, sy);
    }
    await touch('touchEnd');
    return +((Date.now() - t0) / 1000).toFixed(1);
  };
  const rectOf = (sel, text) =>
    game(
      (_G, a) => {
        const b = [...document.querySelectorAll(a[0])].find(
          (e) => e.offsetParent !== null && (!a[1] || e.textContent.includes(a[1]) || e.getAttribute('aria-label')?.includes(a[1])),
        );
        if (!b) return null;
        const q = b.getBoundingClientRect();
        return { x: q.x, y: q.y, w: q.width, h: q.height, cx: q.x + q.width / 2, cy: q.y + q.height / 2 };
      },
      [sel, text ?? ''],
    );
  /** 点一下 HUD 的按钮（动作键 .pxh-use / 拿放键 .pxh-pick），真触摸 */
  const tapEl = async (sel, text) => {
    const r = await rectOf(sel, text);
    if (!r) return false;
    await touch('touchStart', r.cx, r.cy);
    await step(0.08);
    await touch('touchEnd');
    return true;
  };
  const useLabel = () => game((G) => G.host.play.ui().use);

  // ── 手的动作（每一下都记进 ops：一件事从看见到做完点了几下） ──
  let ops = 0;
  let walks = 0;
  const opLog = [];
  /** 点世界里的一点（playwright touchscreen.tap） */
  const tapWorld = async (x, y, z, what) => {
    const [sx, sy] = await scr(x, y, z);
    await page.touchscreen.tap(sx, sy);
    // 点地走路（寻路）算走路，不算"对这件事动手"
    if (what === 'tap-walk') walks++;
    else ops++;
    opLog.push(what);
  };
  /** 点世界里的一点；它在画面外就先往那边点一下地（自己寻路走近几步），返回点到了没有 */
  const tapSeen = async (x, y, z, what) => {
    const [sx, sy] = await scr(x, y, z);
    if (sx > 60 && sy > 100 && sx < innerW - 60 && sy < innerH - 140) {
      await tapWorld(x, y, z, what);
      if (what.startsWith('tap-window')) log('tapSeen', what, [sx | 0, sy | 0], await pos());
      return true;
    }
    const [px, pz] = await pos();
    const L = Math.hypot(x - px, z - pz);
    const k = Math.min(L - 2, 5) / L;
    await tapWorld(px + (x - px) * k, 0, pz + (z - pz) * k, 'tap-walk');
    for (let w = 0; w < 30; w++) {
      await step(0.3);
      if (!(await game((G) => G.host.play.pathLeft() > 0))) break;
    }
    return false;
  };
  /** 在收货单的签名线上从左往右划一下（CDP 真触摸） */
  const swipeSign = async () => {
    const r = await rectOf('.k2c-sign:not(.done)');
    if (!r) return false;
    const y = r.y + r.h * 0.6;
    await touch('touchStart', r.x + 26, y);
    for (let k = 1; k <= 14; k++) {
      await touch('touchMove', r.x + 26 + ((r.w - 34) * k) / 14, y + Math.sin(k) * 4);
      await sleep(25);
    }
    await touch('touchEnd');
    ops++;
    opLog.push('sign');
    return true;
  };
  /** 按住 from（屏幕点）拖到 toFn() 现算的屏幕点上松手（CDP 真触摸）；中途 mid() */
  const drag = async (from, toFn, what, mid) => {
    await touch('touchStart', from[0], from[1]);
    await sleep(230);
    let to = await toFn();
    for (let k = 1; k <= 10; k++) {
      if (k % 3 === 0) to = await toFn();
      await touch('touchMove', from[0] + ((to[0] - from[0]) * k) / 10, from[1] + ((to[1] - from[1]) * k) / 10);
      await sleep(45);
    }
    const over = await game((G) => G.integ3().over);
    if (mid) await mid();
    await touch('touchEnd');
    ops++;
    opLog.push(what);
    return over;
  };

  /** 前台现在的样子（页面里读：柜台前那位要什么 = 他头上的物品图标） */
  const D = () =>
    game((G) => {
      const P = G.host.play;
      const s = P.state();
      const life = G.__deskLife();
      const jobs = G.host.region('clubdesk')?.jobs;
      if (!life || !jobs) return null;
      const f = jobs.front(2).map((m) => ({
        uuid: m.obj.uuid,
        need: m.need,
        wave: m.wave,
        checked: m.checked,
        got: m.got,
        serve: m.serve,
        name: G.host.cast?.idOf(m.obj) ? G.host.cast.nameOf(G.host.cast.idOf(m.obj)) : '',
        at: [m.obj.position.x, m.obj.position.z],
      }));
      const ls = life.stats();
      const stack = jobs.stackAt();
      const tray = jobs.trayAt();
      const cart = (P.get('clubdesk:towel-cart') ?? P.get('towel-cart'))?.at();
      const jug = (P.get('clubdesk:water-swap') ?? P.get('water-swap'))?.at();
      const put = (P.get('clubdesk:desk-handover') ?? P.get('desk-handover'))?.at();
      const marks = G.integ().attention;
      return {
        busy: s.busy,
        held: s.held?.id ?? '',
        x: s.x,
        z: s.z,
        path: P.pathLeft(),
        inDesk: jobs.inDesk(),
        front: f,
        towels: ls.towels,
        cups: ls.cups,
        water: ls.water,
        cart: ls.cart,
        stack: stack && [stack.x, stack.y, stack.z],
        tray: tray && [tray.x, tray.y, tray.z],
        cartAt: cart && [cart.x, cart.y, cart.z],
        jugAt: jug && [jug.x, jug.y, jug.z],
        putAt: put && [put.x, put.y, put.z],
        heads: marks?.head ?? marks,
        // 开着、还没签上的收货单（签上以后纸要 0.45 秒才收）
        sheet: !!document.querySelector('.k2c-shade .k2c-sign:not(.done)'),
      };
    });
  const guestScr = async (i) => {
    const d = await D();
    const m = d?.front[i];
    return m ? scr(m.at[0], 0.95, m.at[1]) : [0, 0];
  };

  const integ = () => game((G) => G.integ?.() ?? null);
  /** 点来访的人（他头顶，真触摸） */
  const tapVisitor = async (name) => {
    for (let k = 0; k < 6; k++) {
      const v = (await integ())?.visits;
      if (!v?.active) return false;
      const p = await game((G, nm) => {
        const a = G.integ().visits;
        let o = typeof a.who === 'string' ? G.host.cast.objOf(a.who) : null;
        if (!o && nm) o = G.host.scene.getObjectByName(nm);
        if (!o) o = window.__jobsService?.visitorObj?.();
        if (!o) return null;
        const q = o.getWorldPosition(new G.host.director.position.constructor());
        q.y += 2.0;
        return G.host.play.project(q, innerWidth, innerHeight);
      }, name ?? '');
      if (p) await page.touchscreen.tap(p.x, p.y);
      await step(0.8);
      const said = await says();
      const open = await game(() => [...document.querySelectorAll('.kit-card')].some((e) => e.offsetParent !== null));
      if (open || (said.length && !(await integ())?.visits?.active)) return true;
    }
    return false;
  };
  /** 钟一格格往后走到 h 点（可以 > 24：第二天） */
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

  await shot('start');
  log('start', await st(), await pos());

  if (ONLY.includes('finger')) await finger();
  if (ONLY.includes('food')) await food();
  if (ONLY.includes('unlock')) await unlock();
  if (ONLY.includes('eve')) await eve();
  await hour(21.97);
  await step(3.5);
  await shot('settle');
  log('lastClose', await game((G) => G.s().lastClose));
  for (let k = 0; k < 3; k++) {
    const open = await game(() => [...document.querySelectorAll('.kit-card, .pxs-kitsettle')].some((e) => e.offsetParent !== null));
    if (!open) break;
    await page.touchscreen.tap(30, 300);
    await step(0.8);
  }
  if (ONLY.includes('day2')) await day2();
  if (ONLY.includes('land')) await land();

  // ── 手指门槛 + 前台早班（全程触摸） ──
  async function finger() {
    await hour(7.0);
    await step(3);
    await shot('finger-rush-far');
    const from = await pos();
    const t0 = Date.now();
    // 按住走到柜台东边的空地（离接待位 6 米内：队里的人头上冒他要的东西）
    const h1 = await holdTo(57.9, 4.2, 25, 0.6);
    await step(0.6);
    const near = await D();
    log('near: heads', near?.heads, 'front', near?.front);
    await shot('finger-icons-near');
    // 点柜台前那位 = 自己走进柜台（寻路，绕过凉棚）
    ops = 0;
    await tapWorld(...(await guestTarget()), 'tap-guest-walk-in');
    let walkSec = -1;
    for (let k = 0; k < 120; k++) {
      await step(0.1);
      const d = await D();
      if (d?.inDesk && d.path === 0 && !d.busy && Math.hypot(d.x - STATION[0], d.z - STATION[1]) < 0.9) {
        walkSec = +((Date.now() - t0) / 1000).toFixed(1);
        break;
      }
    }
    const at = await pos();
    log('GATE walk-to-station sec', walkSec, '(hold', h1, '+ one tap) from', from, 'to', at, 'run', (await st()).run);
    await shot('finger-at-station');
    if (await sheetOpen()) {
      await shot('finger-sheet');
      await swipeSign();
      await step(1);
    }
    // 动作键 10 次（备用的那条路）：签到（开收货单 → 划一下）、递过去、等下一位都算拿到；"和 X 说话"算没拿到
    let got = 0;
    const seen = {};
    for (let i = 0; i < 10; i++) {
      const l = await useLabel();
      seen[l] = (seen[l] ?? 0) + 1;
      if (DESK_LABELS.includes(l)) got++;
      await tapEl('.pxh-use');
      await step(0.6);
      if (await sheetOpen()) await swipeSign();
      await step(0.7);
      if (await cardOpen()) await closeAll();
    }
    log('GATE action 10 presses got', got, seen);
    // 连按 30 下（0.15 秒一下），数人物卡开了几次（收货单开着时按到的是纸外面，不算）
    let opens = 0;
    let was = false;
    for (let i = 0; i < 30; i++) {
      await tapEl('.pxh-use');
      await step(0.15);
      const o = await cardOpen();
      if (o && !was) opens++;
      was = o;
    }
    if (was) await closeAll();
    if (await sheetOpen()) await swipeSign();
    log('GATE mash 30 card opens', opens);
    await fingerShift('finger');
    await step(0.3);
    await shot('finger-result-done');
    await step(1.8);
    await shot('finger-result');
    log('finger shift result', (await st()).last);
    await closeAll();
  }
  async function guestTarget() {
    const d = await D();
    const m = d?.front.find((q) => q.serve) ?? d?.front[0];
    return m ? [m.at[0], 0.95, m.at[1]] : [57.2, 0.95, 8.85];
  }

  /**
   * 这一波用手指干完（每一步读一次前台的样子，手的动作全是触摸）。
   * 每位客人从站到柜台前到办完，手上动了几下记一条（tally）。
   */
  async function fingerShift(tag) {
    const t0 = Date.now();
    let mid = false;
    const per = [];
    let cur = null;
    let curOps = 0;
    let drags = 0;
    let dragOk = 0;
    let wrongTried = false;
    let sheetShot = false;
    let sheetShot2 = false;
    let idle = 0;
    while (Date.now() - t0 < 150000) {
      const on = await running();
      if (!on && Date.now() - t0 > 5000) break;
      const d = await D();
      if (!d) {
        await step(0.3);
        continue;
      }
      // 柜台前换人了：上一位用了几下
      const g0 = d.front.find((q) => q.serve) ?? null;
      const id = g0?.wave ? g0.uuid : null;
      if (id !== cur) {
        if (cur) per.push({ need: per.pendingNeed, ops: ops - curOps, log: opLog.slice(curOps) });
        cur = id;
        curOps = ops;
        per.pendingNeed = g0?.need;
      }
      if (!mid && Date.now() - t0 > 15000) {
        mid = true;
        await shot(`${tag}-shift-mid`);
      }
      if (d.busy || d.path > 0) {
        await step(0.2);
        continue;
      }
      if (d.sheet) {
        if (!sheetShot) {
          sheetShot = true;
          await sleep(500);
          await shot(`${tag}-sheet`);
        }
        // 叫得出名字：纸上两张脸，点认得的那个（看他的脸；脚本读名字）
        const want = g0?.name;
        const r = want ? await rectOf('.k2c-shade .k2c-check', want) : null;
        if (r) {
          await page.touchscreen.tap(r.cx, r.cy);
          ops++;
          opLog.push('check-face');
          await sleep(200);
          if (!sheetShot2) {
            sheetShot2 = true;
            await shot(`${tag}-sheet-faces`);
          }
        }
        await swipeSign();
        await step(0.6);
        continue;
      }
      // 手里一摞毛巾 / 一托盘水：点柜台（自己走回去、放下）
      if (d.held.startsWith('towel-') || d.held.startsWith('cups-')) {
        const s = d.putAt ?? d.stack ?? [55.6, 1.05, 9.4];
        await tapWorld(s[0], s[1], s[2], 'tap-counter-put');
        await step(0.8);
        continue;
      }
      const want = g0 && g0.wave && !g0.got ? g0.need : '';
      // 手里一条 / 一杯（点了台面）：拖到他身上
      if (d.held.startsWith('tw1-') || d.held.startsWith('cup1-')) {
        const pk = await rectOf('.pxh-pick');
        if (pk && g0) {
          drags++;
          await drag([pk.cx, pk.cy], () => guestScr(d.front.indexOf(g0)), 'drag-from-hand');
          await step(0.6);
        } else await step(0.3);
        continue;
      }
      if (!g0) {
        if (d.towels === 0 && d.cart > 0) await tapWorld(...d.cartAt, 'tap-cart');
        else if (d.cups === 0 && d.jugAt) await tapWorld(...d.jugAt, d.water < 0.01 ? 'tap-jug-swap' : 'tap-jug-fill');
        await step(0.6);
        continue;
      }
      if (want === 'none' && !g0.checked) {
        await tapWorld(g0.at[0], 0.95, g0.at[1], 'tap-guest');
        await step(0.8);
        continue;
      }
      if (want === 'towel' || want === 'water') {
        const src = want === 'towel' ? d.stack : d.tray;
        if (src && d.inDesk) {
          // 一次故意拖错（看他"……"不要）：要毛巾的人拖一杯水过去
          const wrongSrc = want === 'towel' ? d.tray : d.stack;
          if (!wrongTried && wrongSrc) {
            wrongTried = true;
            const from = await scr(...wrongSrc);
            await drag(from, () => guestScr(d.front.indexOf(g0)), 'drag-wrong', async () => shot(`${tag}-drag-wrong-over`));
            await step(0.4);
            log('wrong drag says', await says());
            await shot(`${tag}-wrong-say`);
            continue;
          }
          const from = await scr(...src);
          drags++;
          const over = await drag(from, () => guestScr(d.front.indexOf(g0)), `drag-${want}`, async () => {
            if (drags === 1) await shot(`${tag}-drag-over-guest`);
          });
          await step(0.5);
          const d2 = await D();
          const m2 = d2?.front.find((q) => q.uuid === g0.uuid);
          if (!m2 || m2.got) dragOk++;
          if (drags === 1) {
            log('first drag over', over, 'says', await says());
            await shot(`${tag}-drag-given-say`);
          }
          continue;
        }
        if (src && !d.inDesk) {
          await tapWorld(g0.at[0], 0.95, g0.at[1], 'tap-guest-walk-in');
          await step(0.8);
          continue;
        }
        // 台面没了：去补
        if (want === 'towel') await tapWorld(...d.cartAt, 'tap-cart');
        else await tapWorld(...d.jugAt, d.water < 0.01 ? 'tap-jug-swap' : 'tap-jug-fill');
        await step(0.8);
        continue;
      }
      if (++idle % 20 === 0)
        log(`${tag} idle`, { held: d.held, inDesk: d.inDesk, g0, front: d.front.length, towels: d.towels, cups: d.cups, cart: d.cart, water: d.water, shade: await sheetOpen() });
      await step(0.3);
    }
    if (cur) per.push({ need: per.pendingNeed, ops: ops - curOps, log: opLog.slice(curOps) });
    const byNeed = {};
    for (const p of per) (byNeed[p.need ?? '?'] ??= []).push(p.ops);
    const max = Math.max(0, ...per.map((p) => p.ops));
    log(`GATE ${tag} ops per guest`, byNeed, 'max', max, 'drags', drags, 'drag ok', dragOk);
    log(`${tag} per guest detail`, per);
    log(`${tag} shift sec`, (Date.now() - t0) / 1000, 'probe', await probe('clubdesk'));
    return { per, max };
  }

  async function botShift(fn, maxSec, midShot) {
    const t0 = Date.now();
    let seen = false;
    let mid = false;
    while (Date.now() - t0 < maxSec * 1000) {
      if (await cardOpen()) await game((G) => G.host.cast?.close());
      await game(fn);
      await step(0.4);
      if (midShot && !mid && Date.now() - t0 > 20000) {
        mid = true;
        await shot(midShot);
      }
      const on = await running();
      if (on) seen = true;
      else if (seen) break;
    }
    log('bot shift sec', (Date.now() - t0) / 1000);
    await game((G) => G.host.play.setUse(false));
    await game((G) => {
      const h = G.host.play.held();
      if (h && h.spec.droppable !== false) G.host.play.drop();
      else if (h) G.host.play.take()?.remove();
    });
  }

  // ── 餐车：点窗口（走过去取一杯）+ 从拿 / 放那一格拖到点了单的客人身上（真触摸） ──
  async function food() {
    await tp(-30.0, -30.0, Math.PI);
    await hour(11.5);
    await step(6);
    await shot('food-rush');
    const t0 = Date.now();
    let seen = false;
    let mid = false;
    let n = 0;
    let ok = 0;
    const perOrder = [];
    let orderStart = 0;
    let winFail = 0;
    ops = 0;
    opLog.length = 0;
    while (Date.now() - t0 < 150000) {
      const on = await running();
      if (on) seen = true;
      else if (seen) break;
      const f = await game((G) => {
        const P = G.host.play;
        const s = P.state();
        const jobs = G.host.region('clubfood')?.jobs;
        const orders = (jobs?.orders?.() ?? []).map((o) => {
          const p = o.obj.getWorldPosition(o.obj.position.clone());
          return { kind: o.kind, at: [p.x, p.y, p.z], d: Math.hypot(p.x - s.x, p.z - s.z) };
        });
        const win = (k) => {
          const a = P.get(`clubfood:food-fetch-${k}`)?.at() ?? P.get(`food-fetch-${k}`)?.at();
          return a && [a.x, a.y, a.z];
        };
        return {
          busy: s.busy || P.pathLeft() > 0,
          held: s.held?.id ?? '',
          name: s.held?.spec.name ?? '',
          orders,
          hot: win('hot'),
          cold: win('cold'),
        };
      });
      if (f.busy || !f.orders.length) {
        await step(0.3);
        continue;
      }
      if (!f.held) {
        const k = f.orders[0].kind;
        const w = k === 'hot' ? f.hot : f.cold;
        if (w) {
          if (winFail >= 2) {
            // 窗口上的点按被别的东西接走了（S9 摊位钱柜的点击区盖着咖啡车窗口）：点窗口前的地走过去 + 动作键（备用）
            const it = await game((G, kk) => (G.host.play.get(`clubfood:food-fetch-${kk}`) ?? G.host.play.get(`food-fetch-${kk}`))?.stand?.(), k);
            if (it) await tapSeen(it[0], 0, it[1], 'tap-walk');
            for (let q = 0; q < 30; q++) {
              await step(0.3);
              if (!(await game((G) => G.host.play.pathLeft() > 0))) break;
            }
            if ((await useLabel())?.startsWith('取')) {
              await tapEl('.pxh-use');
              ops++;
              opLog.push(`use-window-${k}`);
              winFail = 0;
            }
          } else {
            await tapSeen(...w, `tap-window-${k}`);
            await step(1.0);
            const got = await game((G) => !!G.host.play.state().held || G.host.play.pathLeft() > 0);
            winFail = got ? 0 : winFail + 1;
          }
        }
        await step(1.0);
        continue;
      }
      const kind = f.name === '热咖啡' ? 'hot' : 'cold';
      const o = f.orders.filter((q) => q.kind === kind).sort((a, b) => a.d - b.d)[0];
      if (!o) {
        await game((G) => G.host.play.take()?.remove());
        continue;
      }
      // 远的客人（> 2.8 米）：点他 = 自己寻路走到他桌边递给他；近的：从拿 / 放那一格拖到他身上（下面）
      if (o.d > 2.8) {
        const [ox, oy] = await scr(o.at[0], o.at[1] + 0.9, o.at[2]);
        if (ox < 60 || oy < 100 || ox > innerW - 60 || oy > innerH - 140) {
          // 他在画面外：往他那边点一下地，走近几步
          const [px, pz] = await pos();
          const L = Math.hypot(o.at[0] - px, o.at[2] - pz);
          const k = Math.min(L - 2, 5) / L;
          await tapWorld(px + (o.at[0] - px) * k, 0, pz + (o.at[2] - pz) * k, 'tap-walk');
        } else {
          n++;
          await tapWorld(o.at[0], o.at[1] + 0.9, o.at[2], 'tap-guest-hand');
        }
        for (let w = 0; w < 40; w++) {
          await step(0.3);
          if (!(await game((G) => G.host.play.pathLeft() > 0 || G.host.play.state().busy))) break;
        }
        await step(0.3);
        if (!(await game((G) => G.host.play.state().held?.id ?? ''))) {
          ok++;
          perOrder.push(ops - orderStart);
          orderStart = ops;
        }
        continue;
      }
      const pk = await rectOf('.pxh-pick');
      if (!pk) {
        log('food no pick slot', f.held);
        await step(0.3);
        continue;
      }
      n++;
      await drag([pk.cx, pk.cy], () => scr(o.at[0], o.at[1] + 0.5, o.at[2]), 'drag-cup', async () => {
        if (n === 1) await shot('food-drag-over');
      });
      await step(0.5);
      const held = await game((G) => G.host.play.state().held?.id ?? '');
      if (!held) {
        ok++;
        perOrder.push(ops - orderStart);
      }
      if (n === 1) {
        log('food first drag says', await says());
        await shot('food-drag-say');
      }
      if (!mid && Date.now() - t0 > 20000) {
        mid = true;
        await shot('food-mid');
      }
    }
    const kinds = {};
    for (const w of opLog) kinds[w] = (kinds[w] ?? 0) + 1;
    log('GATE food hands', n, 'given', ok, 'ops', ops, 'walk taps', walks, kinds, 'ops per order (window→given)', perOrder);
    await step(2);
    await shot('food-result');
    log('food result', (await st()).last, await probe('clubfood'));
    await closeAll();
  }

  // ── 熟练：场景里多出来的东西 ──
  async function unlock() {
    await tp(58.6, 13.6, Math.PI);
    await step(2);
    await shot('desk-station-empty');
    await game((G) => {
      for (const k of ['desk.checkin', 'desk.towel', 'food.serve'])
        G.emit({ f: 'core', type: 'chore', data: { kind: k, n: 60 } });
    });
    await step(24);
    await shot('desk-tier3');
    await tp(-30.0, -33.0, Math.PI);
    await step(6);
    await shot('food-tier3');
    log('unlocked', (await st()).s2.got);
  }

  // ── 傍晚前台：故意乱干（只签到）；收班后老员工来问（"!"），点他 → 培训卡上点 −300 ──
  async function eve() {
    await tp(57.6, 12.0, Math.PI);
    await hour(17.0);
    await step(3);
    await shot('eve-rush');
    await botShift((G) => G.__jbBot('sloppy'), 150, 'eve-mid');
    await step(1.5);
    await shot('eve-done');
    log('eve result', (await st()).last, 'says', await says());
    let trained = false;
    for (let k = 0; k < 40 && !trained; k++) {
      const v = (await integ())?.visits;
      if (v?.active && String(v.active).startsWith('s1svc:mentor:desk')) {
        await shot('eve-mentor-mark');
        const ok = await tapVisitor('js:mentor:desk');
        await step(0.6);
        await shot('eve-mentor-card');
        log('mentor card', ok, await says());
        const r = await rectOf('.kit-card .kit-pb');
        if (r) {
          await page.touchscreen.tap(r.cx, r.cy);
          await step(1.2);
          trained = true;
          log('trained', (await st()).s2.staff, await says());
          await shot('eve-mentor-yes');
        }
      } else if (v?.active) {
        log('cancel other visit', v.active);
        await game((G, id) => G.host.visits.cancel(id), v.active);
      }
      await step(1);
    }
    log('mentor trained', trained);
    await closeAll();
  }

  // ── 第二天早上：员工在柜台里干；总监走进柜台 = 接手；昨天那位客人来找总监 ──
  async function day2() {
    await tp(57.6, 12.8, Math.PI);
    await skipTo(24 + 7.0);
    await step(4);
    log('day2 clock', (await st()).clock, 'integ visits', (await integ())?.visits);
    await shot('day2-staff');
    log('day2 staff probe', await probe('clubdesk'));
    await closeAll();
    // 昨天那位客人站在柜台南边等（"!"）：点他本人 → 他当场说一句（不出卡）
    let opened = false;
    for (let k = 0; k < 20 && !opened; k++) {
      const v = (await integ())?.visits;
      if (v?.active) {
        const mine = String(v.active).startsWith('s1svc:desk');
        if (!mine) {
          log('cancel other visit', v.active);
          await game((G, id) => G.host.visits.cancel(id), v.active);
          await step(1);
          continue;
        }
        log('visit active', v.active);
        await shot('day2-visit-mark');
        const ok = await tapVisitor();
        log('visit tapped', ok, 'says', await says());
        await shot('day2-visit-say');
        opened = ok;
      }
      await step(1);
    }
    // 接手（员工那一班 7:40 记账之前）：按住走进柜台（南边 → 口子 → 站位）
    const t0 = Date.now();
    for (const [x, z, r] of [
      [57.5, 11.4, 0.6],
      [54.7, 10.5, 0.45],
      [54.7, 9.7, 0.45],
      [STATION[0], STATION[1], 0.45],
    ])
      await holdTo(x, z, 20, r);
    await step(1.5);
    log('day2 takeover walk', +((Date.now() - t0) / 1000).toFixed(1), (await st()).run);
    await shot('day2-takeover');
    ops = 0;
    opLog.length = 0;
    await fingerShift('day2');
    await step(0.3);
    await shot('day2-result-done');
    await step(2);
    log('day2 result', (await st()).last);
    await closeAll();
    log('visit opened', opened, (await integ())?.visits);
  }

  async function land() {
    await page.setViewportSize({ width: 844, height: 390 });
    await tp(55.55, 8.6, 1.25);
    await hour(17.05);
    await step(4);
    await shot('land-desk');
    await page.setViewportSize({ width: 390, height: 844 });
  }
};

// ── 机器人（在页面里跑：读场景、走路用 walkTo、按键用 setUse / pick） ──

/**
 * 前台这一步该做什么（页面里跑）。mode：'careful' 看柜台前那位要什么递对东西、台面没了去补；'sloppy' 只签到。
 * 返回 { do: 'walk', via: [[x, z], …] } | { do: 'use' } | { do: 'pick' } | { do: 'wait' }。
 */
function deskPlan(G, mode) {
  const P = G.host.play;
  const life = G.__deskLife();
  if (!life) return { do: 'wait' };
  const s = P.state();
  if (s.busy) return { do: 'wait' };
  const u = P.ui();
  const st = life.stats();
  const D = [55.55, 8.6];
  const GAP = [54.6, 9.6];
  const inDesk = s.x < 56 && s.z < 9.3 && s.x > 52.5;
  const near = (x, z, r = 0.55) => Math.hypot(s.x - x, s.z - z) < r;
  const toDesk = () => ({ do: 'walk', via: inDesk ? [D] : [GAP, D] });
  const c = G.host.scene.getObjectByName('slot:towel-cart');
  const CART = [c.position.x + 0.95, Math.max(c.position.z + 0.05, 8.2)];
  const WATER = [54.6, 10.9];
  const held = s.held?.id ?? '';
  if (mode === 'sloppy') {
    if (held) return { do: 'pick' };
    if (!near(D[0], D[1])) return toDesk();
    return u.use === '签到' ? { do: 'use' } : { do: 'wait' };
  }
  if (held.startsWith('towel-') || held.startsWith('cups-')) {
    if (near(D[0], D[1]) && u.pick) return { do: 'pick' };
    return toDesk();
  }
  const want = st.need && !st.got ? st.need : '';
  if (held.startsWith('tw1-') || held.startsWith('cup1-')) {
    const kind = held.startsWith('tw1-') ? 'towel' : 'water';
    if (!near(D[0], D[1])) return toDesk();
    if (st.need && st.need !== 'none' && !st.got && kind === st.need) return u.use === '递过去' ? { do: 'use' } : { do: 'wait' };
    return { do: 'pick' };
  }
  const stock = (k) => (k === 'towel' ? st.towels : st.cups);
  const restock = (k) => {
    if (k === 'towel') {
      if (u.pick === '拿毛巾' && near(CART[0], CART[1], 0.5)) return { do: 'pick' };
      return { do: 'walk', via: inDesk ? [CART] : [GAP, CART] };
    }
    if (near(WATER[0], WATER[1], 0.5) && (u.use === '接水' || u.use === '换水桶')) return { do: 'use' };
    return { do: 'walk', via: inDesk ? [GAP, WATER] : [WATER] };
  };
  if (want === 'towel' || want === 'water') {
    if (stock(want) > 0) {
      if (!near(D[0], D[1])) return toDesk();
      return u.pick ? { do: 'pick' } : { do: 'wait' };
    }
    return restock(want);
  }
  if (!near(D[0], D[1])) {
    if (st.towels === 0 && st.cart > 0) return restock('towel');
    if (st.cups === 0) return restock('water');
    return toDesk();
  }
  if (u.use === '签到') return { do: 'use' };
  if (!st.need) {
    if (st.towels === 0 && st.cart > 0) return restock('towel');
    if (st.cups === 0) return restock('water');
  }
  return { do: 'wait' };
}
