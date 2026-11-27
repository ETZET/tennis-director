// S1 顶岗 + S2 熟练（场地岗位，JOBS-A 第 3 版：只开红土）的试玩脚本。
//   PORT=5302 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-grounds.mjs ~/workspace/tennis-director-refs/stier/jobs-grounds/round-3
//
// 一、手指门槛（review-2 第二节第 2 条）：从开局的位置出发，不传送、不调 play 的命令，全用 CDP 的 Input.dispatchTouchEvent：
//    按住画面走到红土 → 按"拿"键拿起拖垫（开一班）→ 拖两趟 → 换扫线刷扫线 → 拿水管、一根手指按住"浇水"另一根手指按住走 → 收班。
//    量三个数：开局走到拖垫跟前（拿键亮起）的秒数；从 3 米外走过去拿拖垫 10 次拿到几次（要 ≥ 9）；一班里在场边连按动作键 30 下误开人物卡几次（要 = 0）。
//    跳时间只用调试钩子（手的操作不用）。
// 二、其余的时刻（可以传送）：下午乱着做（站着浇成一滩、先扫后拖）→ 会员摇头、积水的反光、结果卡上会员的一句话；
//    熟练快进 → 第二天全套工具认真做 → ★★★ 和"教一个人" → 员工拖场；卡住 20 秒工具闪一下；关着的广场不开班。
const S = (G) => {
  const s = G.host.play.state();
  const sh = window.__jobsGrounds.shift();
  return {
    at: [+s.x.toFixed(1), +s.z.toFixed(1)],
    held: s.held?.id ?? null,
    t: `${G.s().clock.day}d ${Math.floor(G.s().clock.minute / 60)}:${String(Math.floor(G.s().clock.minute % 60)).padStart(2, '0')}`,
    shift: sh ? Object.fromEntries(Object.entries(sh.dims).map(([k, v]) => [k, +v.toFixed(2)])) : null,
    cash: G.s().cash,
  };
};

export default async (api) => {
  const { page, shot, game, step, log, sleep } = api;

  // ── 手指 ──
  let cdp;
  /** 正按着的手指（id → 屏幕点）；每次把全部按着的点发出去（CDP 按差别生成按下 / 挪动 / 抬起） */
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
    // 还有别的手指按着：发一个少了这根手指的 touchMove（CDP 按差别抬起它）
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
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, sel);
  const ui = () => game((G) => ({ use: G.host.play.ui().use, pick: G.host.play.ui().pick }));
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const scr = (x, z) =>
    game(
      (G, [x, z]) => G.host.play.project(new G.host.director.position.constructor(x, 0, z), innerWidth, innerHeight),
      [x, z],
    );
  /** 按住画面往 (x, z) 走：手指按在目标的屏幕位置上（出了画面就贴着边），每 0.35 秒重新对准；until() 为真就停 */
  const holdTo = async (x, z, { tol = 0.5, maxMs = 20000, until } = {}) => {
    const t0 = Date.now();
    let stuck = 0;
    let last = await pos();
    const s0 = await scr(x, z);
    await down(1, clampX(s0.x), clampY(s0.y));
    try {
      while (Date.now() - t0 < maxMs) {
        await sleep(350);
        if (until && (await until())) return true;
        const p = await pos();
        if (process.env.TRACE) log('    ·', [x, z], p.map((v) => +v.toFixed(2)), (await ui()).pick);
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
  const clampX = (x) => Math.max(24, Math.min(366, x));
  // 上面避开日钟和条，下面避开动作键那一排
  const clampY = (y) => Math.max(150, Math.min(690, y));
  const route = async (pts, o) => {
    for (const [x, z] of pts) if (!(await holdTo(x, z, o))) log('  卡住了', [x, z], await pos());
  };
  const pickBtn = async () => {
    // 拿键要等画面上亮出来（HUD 比 play 的状态晚一两帧；手也是看到了才按）
    let r = null;
    for (let i = 0; i < 8 && !r; i++) {
      r = await rect('.pxh-pick');
      if (!r) await sleep(120);
    }
    if (!r) return false;
    await tapAt(r.x, r.y);
    await sleep(250);
    return true;
  };
  /** 走到东西跟前按"拿"键，直到手里真拿着它（拿键亮了又灭、按早了，就退开一步再来；最多三次） */
  const grab = async (id, re, [x, z]) => {
    for (let k = 0; k < 3; k++) {
      await holdTo(x, z, { until: async () => re.test((await ui()).pick || '') });
      if (re.test((await ui()).pick || '')) await pickBtn();
      if ((await game(S)).held === id) return true;
      log('  没拿到', id, await game(S), await ui());
      await holdTo(x + 1.5, z - 1.5, { maxMs: 3000 });
    }
    return false;
  };
  const cardOpen = () => game(() => !!document.querySelector('.pxs-shade:not([hidden]) .pxs-card'));
  const where = (name) =>
    game((G, n) => {
      const o = G.host.scene.getObjectByName(n);
      const p = o.getWorldPosition(o.position.clone());
      return [p.x, p.z];
    }, name);
  const minute = () => game((G) => G.s().clock.minute);
  const waitCard = async () => {
    for (let i = 0; i < 80; i++) {
      if (await game(() => !!document.querySelector('.kit-card'))) return true;
      await sleep(250);
    }
    return false;
  };
  const cardText = () =>
    page.evaluate(() => [...document.querySelectorAll('.kit-card')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
  const tapCardBtn = async (text) => {
    const p = await page.evaluate((text) => {
      const b = [...document.querySelectorAll('.kit-card .kit-btn, .kit-card .kit-pb')].find((b) => b.textContent.includes(text));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, text);
    if (p) await tapAt(p.x, p.y);
    else {
      // 纯通知卡：点卡外面收起
      await tapAt(195, 200);
    }
    await sleep(500);
    return !!p;
  };

  // ══ 一、手指门槛 ══
  log('开局', await game(S), await game(() => window.__jobsGrounds.mem.clay));
  await shot('start');
  const mat0 = await where('slot:drag-mat');
  const t0 = Date.now();
  // 广场 → 东边的路往南 → 红土东门 → 远场里拖垫跟前（拿键亮"拿起 拖垫"就到了）
  const hasMat = async () => /拖垫/.test((await ui()).pick || '');
  await route([
    [44, -5],
    [35, -4.5],
    [35.3, 19.6],
    [31.5, 19.6],
    [27.5, 23.5],
  ]);
  // 拿键没亮就退开一步再按住走过去（手玩也是这样），最多三次
  for (let k = 0; k < 3; k++) {
    if (await holdTo(mat0[0] - 1.4, mat0[1], { until: hasMat })) break;
    log('  没拿到拿键，退开再走', await game(S));
    await holdTo(mat0[0] + 1.5, mat0[1] - 2.5, { maxMs: 4000 });
  }
  const walkSec = (Date.now() - t0) / 1000;
  log(`门槛 1：开局走到拖垫跟前 ${walkSec.toFixed(1)} 秒`, await game(S), (await ui()).pick);
  await shot('finger-arrive');
  if (process.env.GATE1) return;
  // 跳回高峰开头（调试钩子；走路花掉的游戏分钟不算）。脚本每一下手指都要等页面回话，机器忙时比手慢得多：
  // 手指这一班把钟放慢一半（1 真实秒 = 半游戏分钟），量出来的"用了几分钟"按游戏分钟记
  const speed0 = await game((G) => G.host.day.speed);
  await game((G) => {
    G.host.day.total = 6.08;
    G.game.setClock(1, 6.08 * 60);
    G.host.day.speed = 30;
  });
  await step(1);

  // 拿起拖垫 = 开工
  await pickBtn();
  await step(0.6);
  log('开工', await game(S));
  await shot('clay1-start');
  // 顺着底线拖两趟（拖垫拖在身后 1.75 米，两头走过头）
  await route([
    [26.6, 17.3],
    [26.6, 33.0],
    [29.0, 33.0],
    [29.0, 17.3],
    [31.2, 17.3],
    [31.2, 33.0],
  ]);
  log('拖完', await game(S));
  await shot('clay1-dragged');
  // 门槛 3：一班里拖着垫子走到场边（挨着近场的观众），连按动作键 30 下
  // 这一段不算这一班的时间（调试钩子把钟停住；手的操作照常）
  await route([[25.5, 32.8]]);
  await game((G) => {
    G.host.day.speed = 0;
  });
  // 动作键 = 最右边那一格（拿着拖垫时动作键空着，最右格是"放下 拖垫"；拇指连按就是在那儿按）
  const slot = await page.evaluate(() => {
    const r = (sel) => {
      const e = document.querySelector(sel);
      const b = e?.getBoundingClientRect();
      return b?.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    };
    return r('.pxh-use') ?? r('.pxh-pick');
  });
  log('  动作键那一格', slot, await ui());
  let opened = 0;
  for (let i = 0; i < 30; i++) {
    await tapAt(slot.x, slot.y, 50);
    await sleep(40);
    if (await cardOpen()) {
      opened++;
      await page.keyboard.press('Escape');
    }
  }
  log(`门槛 3：一班里连按动作键 30 下，误开人物卡 ${opened} 次`, opened === 0 ? 'PASS' : 'FAIL', await game(S), await ui());
  await game((G) => {
    G.host.day.speed = 30;
  });
  // 连按最右格会把拖垫放下；格子空了以后手指落到画面上，总监被点着走开（可能走到网的西边）。按住走回来：绕过南网柱
  if ((await game(S)).held) await pickBtn();
  if ((await pos())[0] < 18.2)
    await route([
      [(await pos())[0], 17.6],
      [20.5, 17.6],
    ]);
  const brush0 = await where('slot:line-brush');
  await grab('line-brush', /扫线刷/, brush0);
  await route([
    [28.9, 18.6],
    [28.9, 31.3],
    [29.6, 30.5],
    [25.0, 30.5],
    [25.0, 29.1],
    [29.6, 29.1],
    [29.6, 20.9],
    [25.0, 20.9],
    [25.0, 19.5],
    [29.6, 19.5],
  ]);
  log('扫完线', await game(S));
  await shot('clay1-lines-settled');
  await pickBtn();
  // 水管：喷头挂在卷盘下面
  if (await game(() => !!window.__jobsGrounds.shift())) {
    const noz = await game((G) => {
      const reel = G.host.scene.getObjectByName('slot:hose-reel');
      const p = reel.userData.nozzle.getWorldPosition(reel.position.clone());
      return [p.x, p.z];
    });
    await grab('hose', /水管/, noz);
    await route([[28.0, 18.6]]);
    // 一根手指按住"浇水"，另一根手指按住画面往北走
    const u = await rect('.pxh-use');
    if (u) await down(2, u.x, u.y);
    await holdTo(28.0, 30.8, { until: async () => !(await game(() => !!window.__jobsGrounds.shift())) });
    if (u) await up(2);
    await step(0.8);
    log('浇完', await game(S));
  }
  await waitCard();
  await game((G, v) => {
    G.host.day.speed = v;
  }, speed0);
  log('第一班（手指）', await game((G) => G.s().f.s1.history.slice(-1)), await cardText());
  await shot('clay1-result-card');
  await tapCardBtn('好');

  // 门槛 2：收了班（这个高峰顶过了，不会再开班），从 3 米外按住走过去拿拖垫，10 次
  const matNow = await where('slot:drag-mat');
  if (/放下/.test((await ui()).pick || '')) await pickBtn();
  let got = 0;
  for (let i = 0; i < 10; i++) {
    const away = [matNow[0] - 1.4 + (i % 2 ? 0 : 3), matNow[1] + (i % 2 ? 3 : 0)];
    await holdTo(away[0], away[1], { tol: 0.4, maxMs: 8000 });
    const ok = await holdTo(matNow[0] - 1.4, matNow[1], { until: hasMat, maxMs: 9000 });
    if (!ok) log('  第', i + 1, '次没拿到', await game(S));
    if (ok && (await hasMat())) {
      await pickBtn();
      await sleep(200);
      if ((await game(S)).held === 'drag-mat') got++;
      else log('  第', i + 1, '次按了拿键没拿起来', await game(S), await ui());
      await pickBtn();
    }
  }
  log(`门槛 2：从 3 米外走过去拿拖垫 10 次，拿到 ${got} 次`, got >= 9 ? 'PASS' : 'FAIL');
  log('门槛', { walkSec: +walkSec.toFixed(1), grab: `${got}/10`, cardOpens: opened });
  if (process.env.GATE_ONLY) return;
  await step(3);
  await shot('clay1-members-play');

  // ══ 二、下午：乱着做（可以传送）══
  const tp = (x, z) => game((G, a) => G.host.play.teleport(a[0], a[1], -1.5), [x, z]);
  const walk = async (pts) => {
    for (const [x, z] of pts) {
      await game((G, a) => G.host.play.tapWorld(a[0], a[1]), [x, z]);
      for (let i = 0; i < 60; i++) {
        await sleep(250);
        if (!(await game((G) => G.host.play.pathLeft()))) break;
      }
    }
  };
  await game((G) => G.hour(15.98));
  await tp(31.5, 21.5);
  await step(3);
  await shot('clay2-waiting-look');
  // 卡住 20 秒：在红土上空着手站着 → 拖垫上冒一小簇亮点
  await walk([[27, 24]]);
  await step(20.5);
  await shot('clay2-stuck-hint');
  // 拿水管站在一处浇（积水的反光、门外的会员摇头）
  const noz2 = await game((G) => {
    const reel = G.host.scene.getObjectByName('slot:hose-reel');
    const p = reel.userData.nozzle.getWorldPosition(reel.position.clone());
    return [p.x, p.z];
  });
  await game((G, a) => G.host.play.teleport(a[0] - 0.6, a[1], -1.5), noz2);
  await step(0.8);
  await game((G) => G.host.play.pick());
  await walk([[29.0, 24.0]]);
  await game((G) => G.host.play.setUse(true));
  await step(14);
  await game((G) => G.host.play.setUse(false));
  log('站着浇', await game(S), await game(() => window.__jobsGrounds.probe('clay')));
  await shot('clay2-puddle');
  await game((G) => G.host.play.pick());
  // 先扫线、再拖（线又盖上了）
  const brush2 = await where('slot:line-brush');
  await walk([brush2]);
  await game((G) => G.host.play.pick());
  await walk([
    [28.9, 18.6],
    [28.9, 31.3],
    [29.6, 30.5],
    [25.0, 30.5],
    [29.6, 29.1],
    [29.6, 20.9],
    [25.0, 19.5],
  ]);
  await game((G) => G.host.play.pick());
  const mat2 = await where('slot:drag-mat');
  await walk([[mat2[0] - 1.4, mat2[1]]]);
  await game((G) => G.host.play.pick());
  await walk([
    [26.6, 17.3],
    [26.6, 33.0],
    [29.0, 33.0],
    [29.0, 17.3],
  ]);
  log('先扫后拖', await game(S));
  await shot('clay2-lines-covered');
  await game((G) => G.host.play.pick());
  // 不管了：跳到这一班到点
  const at = await game((G) => G.s().f.s1.run?.at ?? G.s().clock.minute);
  await game((G, a) => G.hour((a + 121) / 60), at);
  await waitCard();
  log('第二班（乱着做）', await game((G) => G.s().f.s1.history.slice(-1)), await cardText());
  await shot('clay2-result-card');
  await tapCardBtn('好');
  log('日志里的"因为"', await game((G) => G.s().log.filter((l) => l.key.startsWith('tip.')).map((l) => l.text)));

  // ══ 熟练快进 → 第二天早上：全套工具认真做 ══
  await game((G) => {
    for (const k of ['clay.drag', 'clay.line', 'clay.water'])
      for (let i = 0; i < 60; i++) G.emit({ f: 'core', type: 'chore', data: { kind: k, n: 1 } });
  });
  await step(1.2);
  await shot('clay-unlock-stamp');
  await game((G) => G.hour(21.97));
  await step(4);
  await page.mouse.click(195, 420);
  await game((G) => {
    G.host.day.total = 24 + 6.05;
  });
  await tp(31.5, 21.5);
  await step(3);
  const t3 = await minute();
  const mat3 = await where('slot:drag-mat');
  await walk([[mat3[0] - 1.4, mat3[1]]]);
  await game((G) => G.host.play.pick());
  await walk([
    [26.6, 17.3],
    [26.6, 33.0],
    [29.5, 33.0],
    [29.5, 17.3],
  ]);
  await shot('day2-dragged-settled');
  await game((G) => G.host.play.pick());
  const brush3 = await where('slot:line-brush');
  await walk([brush3]);
  await game((G) => G.host.play.pick());
  await walk([
    [28.9, 18.6],
    [28.9, 31.3],
    [29.6, 30.5],
    [25.0, 30.5],
    [25.0, 29.1],
    [29.6, 29.1],
    [29.6, 20.9],
    [25.0, 20.9],
    [25.0, 19.5],
    [29.6, 19.5],
  ]);
  await game((G) => G.host.play.pick());
  if (await game(() => !!window.__jobsGrounds.shift())) {
    const noz3 = await game((G) => {
      const reel = G.host.scene.getObjectByName('slot:hose-reel');
      const p = reel.userData.nozzle.getWorldPosition(reel.position.clone());
      return [p.x, p.z];
    });
    await walk([noz3]);
    await game((G) => G.host.play.pick());
    await walk([[28.0, 18.6]]);
    await game((G) => G.host.play.setUse(true));
    await walk([[28.0, 30.8]]);
    await game((G) => G.host.play.setUse(false));
    await game((G) => G.host.play.pick());
  }
  await waitCard();
  log('第二天早上（全套工具）', `${(await minute()) - t3} 游戏分钟`, await game((G) => G.s().f.s1.history.slice(-1)), await cardText());
  await shot('day2-card-train');
  const trained = await tapCardBtn('教一个人');
  await step(1.5);
  log('教人', trained, await game((G) => ({ staff: G.s().f.s2.staff, cash: G.s().cash })));

  // 第二天下午：员工自己顶（只拖、线盖着）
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
