// S1 顶岗 + S2 熟练（场地岗位，JOBS-A 第 4 版：只开红土，手势干活）的试玩脚本。
//   PORT=5321 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-grounds.mjs ~/workspace/tennis-director-refs/stier/jobs-grounds/round-4
//
// 一、手指一班（全程 CDP 真触摸 Input.dispatchTouchEvent，不传送、不调 play 的命令）：
//    开局（广场，第 1 天 6:30）按住走到红土 → 老场地工走过来讲三句 → 点拖垫（自己走过去拿起 = 开一班）→ 夹板纸上手指签收 →
//    手指在后场画一个 U（拖两道）→ 点扫线刷（换手）→ 沿线滑三笔 → 点卷盘下的喷头（换手）→ 按住后场一块地、慢慢挪着浇 → 收班。
//    手指画的路先按开画那一刻的镜头投影成屏幕上的一条线（人就是照着眼前的画面画的），画的时候镜头锁住。
//    量：开局走到红土的秒数；"一件事几下"（每件活从看见到做完点 / 画 / 按了几下）；这一班的星、钱、用了几游戏分钟；
//    门槛：一班里拿着拖垫在场边连按动作键 30 下误开人物卡（= 0）；从 3 米外点拖垫 10 次拿起几次（≥ 9）。
//    跳时间只用调试钩子（手的操作不用）。
// 二、其余的时刻（可以传送）：下午乱着做（按住一处浇成一滩、先扫后拖）→ 会员当场一句；熟练快进 → 第二天老场地工来访送东西
//    （带轮拖架那次签名 = 名字刷在拖杆上）→ 全套工具认真做 → 他又来访问要不要带徒弟（签了 = 教）→ 员工拖场；
//    早上 6:30–8:00 远场东边在长影子里的读图（拖过 / 没拖、线白 / 线盖住）；关着的广场不开班。
const S = (G) => {
  const s = G.host.play.state();
  const sh = window.__jobsGrounds.shift();
  return {
    at: [+s.x.toFixed(1), +s.z.toFixed(1)],
    held: s.held?.id ?? null,
    t: `${G.s().clock.day}d ${Math.floor(G.s().clock.minute / 60)}:${String(Math.floor(G.s().clock.minute % 60)).padStart(2, '0')}`,
    shift: sh ? Object.fromEntries(Object.entries(sh.dims).map(([k, v]) => [k, +v.toFixed(2)])) : null,
    pieces: window.__jobsGrounds.pieces('clay'),
    cash: G.s().cash,
  };
};

export default async (api) => {
  const { page, shot, game, step, log, sleep } = api;

  // ── 手指 ──
  let cdp;
  const fingers = new Map();
  const send = async (type) => {
    cdp ??= await page.context().newCDPSession(page);
    const touchPoints = [...fingers].map(([id, p]) => ({ x: p.x, y: p.y, id }));
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  };
  const down = async (id, x, y) => {
    fingers.set(id, { x, y });
    await send('touchStart');
  };
  const move = async (id, x, y) => {
    fingers.set(id, { x, y });
    await send('touchMove');
  };
  const up = async (id) => {
    fingers.delete(id);
    await send(fingers.size ? 'touchMove' : 'touchEnd');
  };
  const tapAt = async (x, y, ms = 90) => {
    await down(9, x, y);
    await sleep(ms);
    await up(9);
  };
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e || e.classList.contains('empty')) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height } : null;
    }, sel);
  const ui = () => game((G) => ({ use: G.host.play.ui().use, pick: G.host.play.ui().pick }));
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const scr = (x, z, y = 0) =>
    game(
      (G, [x, y, z]) => G.host.play.project(new G.host.director.position.constructor(x, y, z), innerWidth, innerHeight),
      [x, y, z],
    );
  const until = async (fn, ms = 15000, every = 200) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await fn()) return (Date.now() - t0) / 1000;
      await sleep(every);
    }
    return null;
  };
  const clampX = (x) => Math.max(24, Math.min(366, x));
  const clampY = (y) => Math.max(150, Math.min(690, y));
  /** 按住画面往 (x, z) 走（空手：按住走）；每 0.35 秒重新对准；until() 为真就停 */
  const holdTo = async (x, z, { tol = 0.5, maxMs = 20000, until: stop } = {}) => {
    const t0 = Date.now();
    let stuck = 0;
    let last = await pos();
    const s0 = await scr(x, z);
    await down(1, clampX(s0.x), clampY(s0.y));
    try {
      while (Date.now() - t0 < maxMs) {
        await sleep(350);
        if (stop && (await stop())) return true;
        const p = await pos();
        if (Math.hypot(p[0] - x, p[1] - z) < tol) return true;
        stuck = Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.03 ? stuck + 1 : 0;
        if (stuck > 6) return false;
        last = p;
        const s = await scr(x, z);
        await move(1, clampX(s.x), clampY(s.y));
      }
      return false;
    } finally {
      await up(1);
    }
  };
  const route = async (pts, o) => {
    for (const [x, z] of pts) if (!(await holdTo(x, z, o))) log('  卡住了', [x, z], await pos());
  };
  /** 点世界里的一点（按现在的镜头投影） */
  const tapWorld = async (x, z, y = 0) => {
    const p = await scr(x, z, y);
    await tapAt(p.x, p.y);
    return p;
  };
  /**
   * 手指画一条路：开画那一刻把世界点投影成屏幕上的一条线（人照着眼前的画面画），按下、按住 180 ms 过门槛，
   * 再沿着线每 12 px 挪一下（≈ 25 ms 一下）
   */
  const draw = async (pts, { pxStep = 12, stepMs = 25 } = {}) => {
    const sp = [];
    for (const [x, z] of pts) sp.push(await scr(x, z));
    await down(2, sp[0].x, sp[0].y);
    await sleep(180);
    for (let i = 1; i < sp.length; i++) {
      const a = sp[i - 1];
      const b = sp[i];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / pxStep));
      for (let k = 1; k <= n; k++) {
        await move(2, a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n);
        await sleep(stepMs);
      }
    }
    await up(2);
    return sp;
  };
  /** 按住地上一串点（水管）：按下第一点，每段慢慢挪（msPerM 毫秒一米），抬手 */
  const holdSlide = async (pts, msPerM = 550) => {
    const sp = [];
    for (const [x, z] of pts) sp.push(await scr(x, z));
    await down(2, sp[0].x, sp[0].y);
    await sleep(200);
    for (let i = 1; i < pts.length; i++) {
      const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const n = Math.max(1, Math.ceil((L * msPerM) / 60));
      for (let k = 1; k <= n; k++) {
        await move(2, sp[i - 1].x + ((sp[i].x - sp[i - 1].x) * k) / n, sp[i - 1].y + ((sp[i].y - sp[i - 1].y) * k) / n);
        await sleep(60);
      }
    }
    await sleep(300);
    await up(2);
  };
  const held = async () => (await game(S)).held;
  const where = (name) =>
    game((G, n) => {
      const o = G.host.scene.getObjectByName(n);
      const p = o.getWorldPosition(o.position.clone());
      return [p.x, p.z];
    }, name);
  const nozzleAt = () =>
    game((G) => {
      const reel = G.host.scene.getObjectByName('slot:hose-reel');
      const p = reel.userData.nozzle.getWorldPosition(reel.position.clone());
      return [p.x, p.z];
    });
  /** 点地上的东西（拖垫 / 扫线刷 / 喷头）直到手里拿着它：点一下等 12 秒，没拿到再点一次（人也会再点）；返回点了几下 */
  const tapUntilHeld = async (getAt, id) => {
    for (let k = 1; k <= 3; k++) {
      const [x, z] = await getAt();
      await tapWorld(x, z);
      if (await until(async () => (await held()) === id, 12000)) return k;
      log('  点了没拿到', id, k, await game(S), await scr(x, z));
    }
    return 0;
  };
  const cardOpen = () => game(() => !!document.querySelector('.pxs-shade:not([hidden]) .pxs-card'));
  const closeupOpen = () => game(() => !!document.querySelector('.k2c-shade:not([hidden])'));
  const shiftOn = () => game(() => !!window.__jobsGrounds.shift());
  const lastHist = () => game((G) => G.s().f.s1.history.slice(-1)[0] ?? null);
  /** 特写里签名：手指从签名线左边划到右边（带点起伏） */
  const sign = async () => {
    const sig = await rect('.k2c-sign');
    if (!sig) return false;
    const pts = [
      [sig.l + 24, sig.t + sig.h * 0.6],
      [sig.l + sig.w * 0.35, sig.t + sig.h * 0.3],
      [sig.l + sig.w * 0.55, sig.t + sig.h * 0.7],
      [sig.l + sig.w * 0.8, sig.t + sig.h * 0.35],
      [sig.l + sig.w - 10, sig.t + sig.h * 0.6],
    ];
    await down(3, pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++)
      for (let k = 1; k <= 6; k++) {
        await move(3, pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / 6, pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / 6);
        await sleep(20);
      }
    await up(3);
    await sleep(500);
    return true;
  };
  /** 一件事几下（点 / 画 / 按 / 签各算一下） */
  const taps = { walk: 0, drag: 0, sheet: 0, line: 0, water: 0 };
  const said = async () =>
    page.evaluate(() => [...document.querySelectorAll('.k2-say')].map((e) => e.textContent.trim()).filter(Boolean));

  // 完成小块、人当场说的话：页面里记下每一个出现过的（小块 1.6 秒就收，一班常常在手指还按着浇水时收掉）
  await page.evaluate(() => {
    window.__jgSeen = [];
    new MutationObserver((ms) => {
      for (const m of ms) {
        // 完成一单（第 0 波合 main：host.done 画成钱下面那一行 .pxh-cpop，名字在 aria-label 里）
        const al = m.type === 'attributes' && m.target.classList?.contains('pxh-cpop') ? m.target.getAttribute('aria-label') : '';
        if (al && /[\u4e00-\u9fff]/.test(al)) window.__jgSeen.push(`小块：${al}`);
        for (const n of m.addedNodes)
          if (n.classList?.contains('k2-done') || n.classList?.contains('k2-say'))
            window.__jgSeen.push(`${n.classList.contains('k2-done') ? '小块' : '说'}：${n.textContent.trim()}`);
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
  });
  const seen = () => page.evaluate(() => window.__jgSeen.splice(0));

  // ══ 早上 6:30–8:00 的读图（READ=1 单独跑：新开一局第 1 天，老场地工那三句先当讲过）：空着手站在远场东边，
  //    后场弄乱以后拖东边那一道、扫北边线和底线北半截、浇南边一块 —— 同一张图里拖过 / 没拖、线白 / 线盖住、湿 / 干都有 ══
  const readShots = async () => {
    await game((G) => G.host.game.log({ f: 's1', key: 'tip.clay.intro', text: '（脚本）老场地工讲过了' }));
    for (const h of (process.env.HOURS ?? '6.5,7.25,7.95').split(',').map(Number)) {
      await game((G, h) => G.hour(h), h);
      await game((G) => G.host.play.teleport(30.9, 24.6, -1.5));
      await sleep(1800);
      await game(() => {
        const J = window.__jobsGrounds;
        J.tune('clay', 'clay.mess', 1);
      });
      await game((G) => {
        const far = G.host.scene.getObjectByName('slot:clay-far').userData.clay;
        for (let z = 17.5; z <= 32.5; z += 0.1) far.drag(29.4, z, 0, 1, 2.4, 1);
        for (let x = 25.6; x <= 28.9; x += 0.1) far.sweepAt(x, 19.52, 0.3);
        for (let z = 19.5; z <= 25; z += 0.1) far.sweepAt(28.89, z, 0.3);
        for (let x = 26.0; x <= 28.0; x += 0.5) for (let z = 27.5; z <= 30.5; z += 0.5) far.water(x, z, 0.9, 1);
        G.host.day.speed = 0;
      });
      await step(1.2);
      await shot(`read-${String(h).replace('.', '_')}`);
      await game((G) => {
        G.host.day.speed = 60;
      });
    }
  };
  if (process.env.READ) return readShots();

  // ══ 一、手指一班 ══
  log('开局', await game(S));
  await shot('start');
  const t0 = Date.now();
  // 广场 → 东边的路往南 → 红土东门
  await route([
    [44, -5],
    [35, -4.5],
    [35.3, 19.6],
    [31.5, 19.6],
  ]);
  taps.walk = 4;
  const walkSec = (Date.now() - t0) / 1000;
  log(`开局走到红土东门 ${walkSec.toFixed(1)} 秒`, await game(S));
  // 老场地工走过来讲三句
  const elderSeen = await until(async () => !!(await game(() => window.__jobsGrounds.elder()?.talking)), 15000);
  log('老场地工', elderSeen, await game(() => window.__jobsGrounds.elder()));
  await sleep(600);
  await shot('intro-ray-1');
  const lines = new Set();
  const introSec = await until(async () => {
    for (const t of await said()) lines.add(t);
    return await game((G) => G.s().log.some((l) => l.key === 'tip.clay.intro'));
  }, 20000);
  log('老场地工讲完', introSec, [...lines]);
  await shot('intro-ray-done');
  // 跳回高峰开头（调试钩子；走路、听他讲花掉的游戏分钟不算），钟放慢一半（脚本每一下手指都要等页面回话）
  const speed0 = await game((G) => G.host.day.speed);
  await game((G) => {
    G.host.day.total = 6.08;
    G.game.setClock(1, 6.08 * 60);
    G.host.day.speed = 30;
  });
  await step(0.5);
  const startMin = await game((G) => G.s().clock.minute);

  // 拖：点拖垫（自己走过去拿起）= 开一班
  const nm = await tapUntilHeld(() => where('slot:drag-mat'), 'drag-mat');
  taps.drag += nm || 3;
  log('点拖垫 → 拿起', nm, await game(S));
  const sheetUp = await until(closeupOpen, 5000);
  await shot('sheet');
  const sheetText = await page.evaluate(() => document.querySelector('.k2c-board')?.textContent.replace(/\s+/g, ' ').trim());
  log('夹板纸', sheetUp, sheetText);
  await sign();
  taps.sheet++;
  log('签收以后', await closeupOpen(), await game(S));
  // 后场：x 25.8–30.4、z 18.9–31.1；拖两道（x 27.0 / 29.3），画一个 U
  await draw([
    [27.0, 17.4],
    [27.0, 33.0],
    [29.3, 33.0],
    [29.3, 17.2],
  ]);
  taps.drag++;
  await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 40000, 400);
  await sleep(600);
  log('画了一个 U', await game(S));
  await shot('dragged');
  // 拖完一片没满：再补一笔（量"几下"）
  for (let k = 0; k < 2; k++) {
    const pc = (await game(S)).pieces;
    if (pc.done >= 4 || (await game(S)).shift?.smooth >= 0.85) break;
    await draw([
      [28.1, 33.0],
      [28.1, 17.2],
    ]);
    taps.drag++;
    await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 30000, 400);
    log('补一笔', await game(S));
  }

  // 门槛：一班里拿着拖垫走到场边（挨着近场的观众），连按动作键那一格 30 下（钟停住，这一段不算这一班的时间）
  await route([[25.5, 32.8]]);
  await game((G) => {
    G.host.day.speed = 0;
  });
  const slot = await page.evaluate(() => {
    const r = (sel) => {
      const b = document.querySelector(sel)?.getBoundingClientRect();
      return b?.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    };
    return r('.pxh-use') ?? r('.pxh-pick');
  });
  let opened = 0;
  if (slot)
    for (let i = 0; i < 30; i++) {
      await tapAt(slot.x, slot.y, 50);
      await sleep(40);
      if (await cardOpen()) {
        opened++;
        await page.keyboard.press('Escape');
      }
    }
  await sleep(1500);
  log(`门槛：一班里连按动作键 30 下，误开人物卡 ${opened} 次`, opened === 0 ? 'PASS' : 'FAIL', slot, await game(S));
  await game((G) => {
    G.host.day.speed = 30;
  });

  // 扫：点扫线刷（拿着拖垫点它 = 换手）
  const nb = await tapUntilHeld(() => where('slot:line-brush'), 'line-brush');
  taps.line += nb || 3;
  log('点扫线刷 → 换手', nb, await game(S));
  // 一笔：北边线那一截往东 → 底线往南 → 南边线那一截往西（刷头在身前 1.5 米，手指画在线上）
  await draw([
    [25.4, 19.52],
    [28.89, 19.52],
    [28.89, 30.48],
    [25.4, 30.48],
  ]);
  taps.line++;
  await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 40000, 400);
  log('扫了一笔（北边线 → 底线 → 南边线）', await game(S));
  /** 现在每项的数（不取整：到线没到线按这个看） */
  const dimsRaw = () => game(() => window.__jobsGrounds.dims('clay'));
  for (const z of [20.89, 29.12]) {
    // 看场面：线都白了就不再扫（脚本按"扫干净了几段"看，人是看线白没白）
    if ((await game(S)).pieces.done >= 9 || (await dimsRaw()).lines >= 0.85) break;
    await draw([
      [25.4, z],
      [29.0, z],
    ]);
    taps.line++;
    await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 30000, 400);
    log('  单打边线那一截', z, await game(S));
  }
  await shot('lines');

  // 浇：点卷盘下的喷头（拿着扫线刷点它 = 换手）
  let watered = false;
  if (await shiftOn()) {
    const nh = await tapUntilHeld(nozzleAt, 'hose');
    taps.water += nh || 3;
    log('点喷头 → 换手拿水管', nh, await game(S));
    // 按住后场一块地、慢慢挪着浇（总监站着浇，够不着才挪）
    await holdSlide([
      [27.0, 19.6],
      [27.0, 30.4],
      [29.4, 30.4],
      [29.4, 19.6],
    ]);
    taps.water++;
    watered = true;
    for (let k = 0; k < 2 && (await shiftOn()) && (await dimsRaw()).damp < 0.8; k++) {
      log('  还没收班，再按一块', await game(S));
      await holdSlide([
        [28.2, 30.0],
        [28.2, 20.0],
      ]);
      taps.water++;
    }
  }
  await until(async () => !(await shiftOn()), 20000, 100);
  log('  完成小块 / 当场一句（这一班里出现过的）', await seen());
  await sleep(150);
  await shot('done-box');
  const h1 = await lastHist();
  log('第一班（手指）', h1, { watered, seen: await seen() });
  await game((G, v) => {
    G.host.day.speed = v;
  }, speed0);
  log('一件事几下', taps, `一班用了 ${(await game((G) => G.s().clock.minute)) - startMin} 游戏分钟（含门槛那段停钟）`);

  // 门槛 2：收了班（这个高峰顶过了），从 3 米外点拖垫 10 次（点它 = 自己走过去拿起）
  if (await held()) {
    const r = await rect('.pxh-pick');
    if (r) await tapAt(r.x, r.y);
    await sleep(600);
  }
  const matNow = await where('slot:drag-mat');
  let got = 0;
  for (let i = 0; i < 10; i++) {
    const away = [matNow[0] - 1.4 + (i % 2 ? 0 : 3), matNow[1] + (i % 2 ? 3 : -0.5)];
    await holdTo(away[0], away[1], { tol: 0.4, maxMs: 8000 });
    const m = await where('slot:drag-mat');
    await tapWorld(m[0], m[1]);
    if (await until(async () => (await held()) === 'drag-mat', 8000)) got++;
    else log('  第', i + 1, '次没拿起来', await game(S));
    const r = await rect('.pxh-pick');
    if (r) await tapAt(r.x, r.y);
    await sleep(700);
  }
  log(`门槛：从 3 米外点拖垫 10 次，拿起 ${got} 次`, got >= 9 ? 'PASS' : 'FAIL');
  log('门槛', { walkSec: +walkSec.toFixed(1), grab: `${got}/10`, cardOpens: opened, taps });
  if (process.env.GATE_ONLY) return;
  await step(3);
  await shot('members-play');

  // ══ 二、下午：乱着做（可以传送）══
  /** 传送（镜头跟过去要一会儿：等 1.5 秒再按投影点） */
  /** 老场地工的来访放行了：等他走到跟前，点他头上；有夹板纸就签 */
  const answerVisit = async (name) => {
    // 他来找总监（头上 "!"）：等他来
    const on = await until(async () => !!(await game(() => window.__jobsGrounds.calling())), 20000, 400);
    if (!on) {
      log('老场地工没来', name, await game(() => window.__jobsGrounds.pending()));
      return false;
    }
    await until(async () => {
      const e = await game(() => window.__jobsGrounds.elder());
      const d = await pos();
      return e && Math.hypot(e.at[0] - d[0], e.at[1] - d[1]) < 2.6;
    }, 20000);
    const e = await game(() => window.__jobsGrounds.elder());
    await shot(name);
    await tapWorld(e.at[0], e.at[1], 2.0);
    if (await until(closeupOpen, 4000)) {
      await shot(`${name}-sheet`);
      await sign();
    }
    await sleep(800);
    await shot(`${name}-say`);
    await until(async () => !(await game(() => window.__jobsGrounds.elder()?.talking)), 30000);
    log('来访', name, await seen());
    return true;
  };
  const tp = async (x, z) => {
    await game((G, a) => G.host.play.teleport(a[0], a[1], -1.5), [x, z]);
    await sleep(1500);
  };
  /** 手里的放下（拿 / 放那一格） */
  const dropHeld = async () => {
    if (!(await held())) return;
    const r = await rect('.pxh-pick');
    if (r) await tapAt(r.x, r.y);
    await sleep(700);
  };
  /** 点地上的东西拿起；一开班就有夹板纸：签收 */
  const signIfSheet = async () => {
    if (await until(closeupOpen, 1500)) await sign();
  };
  const pickGround = async (name) => {
    const p = await where(name);
    await tapWorld(p[0], p[1]);
    await until(async () => (await held()) === name.replace('slot:', ''), 12000);
    await signIfSheet();
  };
  // 老场地工来访（早上这一班熟练到了第 1 档）：点他头上，当面交东西
  await answerVisit('gift-visit-1');
  await game((G) => G.hour(15.98));
  await tp(31.5, 21.5);
  await step(3);
  await shot('pm-waiting');
  // 拿水管按住一处 12 秒（积水的反光、门外的会员当场一句）
  const noz2 = await nozzleAt();
  await tp(noz2[0] - 0.6, noz2[1]);
  await step(0.6);
  await tapWorld(noz2[0], noz2[1]);
  await until(async () => (await held()) === 'hose', 8000);
  await signIfSheet();
  {
    const p = await scr(28.6, 24.0);
    await down(2, p.x, p.y);
  }
  await sleep(12000);
  await up(2);
  log('按住一处浇', await game(S), await seen());
  await shot('pm-puddle');
  // 先扫线、再拖（线又盖上了）
  await pickGround('slot:line-brush');
  await draw([
    [28.89, 19.0],
    [28.89, 31.0],
  ]);
  await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 30000, 400);
  await pickGround('slot:drag-mat');
  await draw([
    [29.3, 17.2],
    [29.3, 33.0],
  ]);
  await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 30000, 400);
  log('先扫后拖', await game(S), await seen());
  await shot('pm-lines-covered');
  const at = await game((G) => G.s().f.s1.run?.at ?? G.s().clock.minute);
  await game((G, a) => G.hour((a + 121) / 60), at);
  await until(async () => !(await shiftOn()), 8000, 100);
  await sleep(150);
  await shot('pm-done-box');
  log('第二班（乱着做）', await lastHist(), await seen());
  log('日志里的"因为"', await game((G) => G.s().log.filter((l) => l.key.startsWith('tip.')).map((l) => l.text)));

  // ══ 熟练快进 → 老场地工来访送东西 ══
  await game((G) => {
    for (const k of ['clay.drag', 'clay.line', 'clay.water'])
      for (let i = 0; i < 60; i++) G.emit({ f: 'core', type: 'chore', data: { kind: k, n: 1 } });
  });
  await step(1);
  log('拿到了还没交的', await game(() => window.__jobsGrounds.pending()));
  // 来访放行（隔 20 游戏分钟）：他走到总监跟前，点他头上；带轮拖架那次签名 = 名字刷在拖杆上
  await game((G) => G.hour(18.5));
  await tp(30.0, 24.0);
  await answerVisit('gift-visit-2');
  log('交了', await game(() => window.__jobsGrounds.delivered()));
  await shot('gift-nameplate');

  // ══ 第二天早上：全套工具，用手势认真做 ══
  await game((G) => G.hour(21.97));
  await step(4);
  await page.mouse.click(195, 420);
  await game((G) => {
    G.host.day.total = 24 + 6.05;
  });
  await tp(27.5, 21.0);
  await step(2);
  const t3 = await game((G) => G.s().clock.minute);
  await pickGround('slot:drag-mat');
  await draw([
    [26.9, 17.4],
    [26.9, 33.0],
    [29.6, 33.0],
    [29.6, 17.2],
  ]);
  await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 40000, 400);
  await shot('day2-dragged');
  await pickGround('slot:line-brush');
  await draw([
    [25.4, 19.52],
    [28.89, 19.52],
    [28.89, 30.48],
    [25.4, 30.48],
  ]);
  await until(async () => (await game((G) => G.host.play.pathLeft())) === 0, 30000, 400);
  if (await shiftOn()) {
    const noz3 = await nozzleAt();
    await tapWorld(noz3[0], noz3[1]);
    await until(async () => (await held()) === 'hose', 12000);
    await signIfSheet();
    await holdSlide([
      [27.0, 19.6],
      [27.0, 30.4],
      [29.4, 30.4],
      [29.4, 19.6],
    ]);
  }
  await until(async () => !(await shiftOn()), 15000, 100);
  await sleep(150);
  await shot('day2-done-box');
  log('第二天早上（全套工具）', `${(await game((G) => G.s().clock.minute)) - t3} 游戏分钟`, await lastHist(), await seen());
  // 能教人了：老场地工再来访，夹板纸写明培训费和工钱，签了就教
  await dropHeld();
  await game((G) => G.hour(9.0));
  await tp(30.0, 24.0);
  await answerVisit('train-visit');
  log('教人', await game((G) => ({ staff: G.s().f.s2.staff, cash: G.s().cash })));

  // 第二天下午：员工自己顶（只拖、线盖着）。总监空着手站在场边（拿着工具 = 接手）
  await dropHeld();
  await game((G) => G.hour(15.95));
  await tp(33.8, 25.5);
  await step(18);
  log('员工在拖', await game(() => window.__jobsGrounds.mem.clay), await game(() => window.__jobsGrounds.probe('clay')));
  await shot('day2-staffer');
  await game((G) => G.hour(16.75));
  await step(2);
  log('员工那一班', await game((G) => G.s().today.filter((l) => l.key.startsWith('staff'))));

  // 关着的广场：高峰不触发
  await game((G) => {
    G.host.day.total = 48 + 10.1;
  });
  await tp(50.4, -19.9);
  await step(3);
  await game((G) => G.host.play.pick());
  await step(1.5);
  log('广场拿工具也不开班', await game(() => !!window.__jobsGrounds.shift()));
  log('日志', await game((G) => G.s().log.slice(-16).map((l) => l.text)));
};
