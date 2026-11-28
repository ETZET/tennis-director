// S8 听证会集结（RALLY，第 3 版）的场景脚本：PORT=5309 node ../stplay.mjs rally.mjs <输出目录> "http://localhost:5309/valley.html?gamereset=1"
// 0. 手指门槛（review-2 第二节第 2 条）：从开局的位置出发、不传送，用 CDP 的 touch 事件按住走、点按钮：
//    跳到第 1 天 20:00（钟可以跳）→ 会员来找、点"去申请"（他在身边就当场练手）→ 按住地面走到大门里那摞牌子
//    → 量三个数：走到入口的秒数；入口的动作键 10 次里拿到几次（走开 4 米再走回来算一次）；在能签名的人跟前连按动作键 30 下误开人物卡几次。
// 1. 之后照旧快进（传送）：牌子、镇上握手签名、报社登公告、俱乐部签名 + 请人作证
// 2. 第二天 18:45 进市政厅大厅：人一个个走进来坐下 → 19:00 自动开会 → 看了牌子 / 报纸的街坊离席 → 证人说话、说完又走几个
//    → 委员举手 →（差一点时委员说一句）→ 鼓掌 → 结果卡（只有一句话）→ 俱乐部的球场灯亮到几点。
// 每一步记下大厅两边的人头（看得见的）和纯逻辑的 tally，两者要一致。
export default async ({ page, shot, tap, step, game, log, sleep }) => {
  let cdp;
  /** 手指按住 (x, y) ms 毫秒（CDP 触屏事件，像真手指） */
  const touch = async (x, y, ms) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    for (let i = 0; i < Math.max(1, Math.floor(ms / 50)); i++) {
      await sleep(50);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const scr = (x, z, y = 0) =>
    game(
      (G, [x, y, z]) => G.host.play.project(new G.host.director.position.constructor(x, y, z), innerWidth, innerHeight),
      [x, y, z],
    );
  /** 画面上两个动作键的字（玩家看到的：按钮在、看得见才算） */
  const labels = () =>
    page.evaluate(() => {
      const t = (sel) => {
        const e = document.querySelector(sel);
        if (!e) return '';
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        // 动作键的字画在图标里，写在 aria-label 上；没字时 class 有 empty
        return r.width && cs.display !== 'none' && !e.classList.contains('empty') ? (e.getAttribute('aria-label') ?? '') : '';
      };
      // 画面上的按钮（可能有好几个同名的，取看得见的那个）+ 模拟给 HUD 的字（两样都看）
      const all = (sel) => [...document.querySelectorAll(sel)].map((e) => t2(e)).find((x) => x) ?? '';
      function t2(e) {
        const r = e.getBoundingClientRect();
        return r.width && !e.classList.contains('empty') ? (e.getAttribute('aria-label') ?? '') : '';
      }
      const ui = window.__game.host.play.ui();
      return { use: all('.pxh-use') || t('.pxh-use') || ui.use, pick: all('.pxh-pick') || t('.pxh-pick') || ui.pick };
    });
  /**
   * 手指走到 (x, z)，拿到要的动作键（use 或 pick 的字配上 re）就停；返回 [拿到的字, 秒数]。
   * 目标在画面里：点一下那块地（总监自己绕路走过去）；不在画面里：按住画面边上往那个方向走 0.6 秒，再看
   */
  const holdTo = async (x, z, re, maxMs = 20000, mode = 'tap') => {
    const t0 = Date.now();
    let lastTap = 0;
    while (Date.now() - t0 < maxMs) {
      const lb = await labels();
      if (re.test(lb.pick || '') || re.test(lb.use || '')) return [lb, (Date.now() - t0) / 1000];
      // 点在它南边 1.2 米的地上（点到互动点本身会走过去直接用掉）
      const s = await scr(x, z + 1.2);
      const inView = s.x > 20 && s.x < 370 && s.y > 120 && s.y < 680;
      if (mode === 'hold') {
        // 按住：手指按在目标那块地上走 0.35 秒，看一眼动作键，再按
        const s2 = await scr(x, z);
        await touch(Math.max(20, Math.min(370, s2.x)), Math.max(120, Math.min(680, s2.y)), 350);
      } else if (inView) {
        if (Date.now() - lastTap > 2500) {
          await tap(s.x, s.y);
          lastTap = Date.now();
        }
        await sleep(300);
      } else await touch(Math.max(20, Math.min(370, s.x)), Math.max(120, Math.min(680, s.y)), 600);
    }
    return [await labels(), (Date.now() - t0) / 1000];
  };
  const rectOf = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, sel);
  const castOpen = () => page.evaluate(() => [...document.querySelectorAll('.cast-overlay')].some((o) => !o.hidden));

  const R = (fn, arg) =>
    page.evaluate(
      ([src, a]) => {
        // biome-ignore lint/security/noGlobalEval: 测试脚本
        const f = eval(`(${src})`);
        return f(window.__rally, window.__game, a);
      },
      [fn.toString(), arg],
    );
  const tele = (x, z) => game((G, p) => G.host.play.teleport(p[0], p[1]), [x, z]);
  const center = async (sel) => {
    const el = await page.$(sel);
    const b = el ? await el.boundingBox() : null;
    return b ? [b.x + b.width / 2, b.y + b.height / 2] : null;
  };
  const tapSel = async (sel) => {
    const c = await center(sel);
    if (c) await tap(c[0], c[1]);
    return !!c;
  };
  const use = async () => {
    // 这条脚本只看 S8：别的玩法的来访（S7 的"叫他过来"之类）会占动作键、开人物卡，先用钩子撤掉、关卡
    await game((G) => {
      const act = G.integ?.().visits.active;
      if (act && !act.startsWith('s8')) G.host.visits.cancel(act);
      G.host.cast?.close();
    });
    await game((G) => G.host.play.setUse(true));
    await sleep(120);
    await game((G) => G.host.play.setUse(false));
  };
  const setHour = async (d, h) => {
    await game((G, a) => (G.host.day.total = (a[0] - 1) * 24 + a[1]), [d, h]);
    await sleep(800);
    // 跨过收盘：结算卡点掉
    for (let i = 0; i < 4 && (await center('.kit-sheet')); i++) {
      if (!(await tapSel('.kit-sheet .kit-btn.pri'))) await tapSel('.kit-sheet');
      await sleep(500);
    }
  };
  /** 握手：像人一样看着条松手——你的手走到这个人金色那段正中（off = 故意偏多少，0..1 的力度）时抬手 */
  const valueNow = () =>
    page.evaluate(() => {
      const f = document.querySelector('.s8-grip .fill');
      return f ? (Number.parseFloat(f.style.width) / 100) * 1.15 : -1;
    });
  const grip = async (id, off = 0, shotName = null) => {
    for (let i = 0; i < 20 && !(await center('.s8-grip .btn')); i++) await sleep(150);
    const btn = await center('.s8-grip .btn');
    if (!btn) return false;
    const sp = await R((r, _g, a) => r.grip(a), id);
    const target = (sp.zone[0] + sp.zone[1]) / 2 + off;
    // 手指按下（CDP 触屏）；抬手由页面里盯着条的那一帧发（不受截图、通信延迟影响），再补一个真的 touchEnd
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: btn[0], y: btn[1], id: 1 }] });
    if (shotName) {
      for (let i = 0; i < 100 && (await valueNow()) < 0.12; i++) await sleep(5);
      await shot(shotName);
    }
    // 在页面里盯着条，到了就抬手（同一帧发 pointerup，不受截图、通信的延迟影响）
    await page.evaluate(
      ([t]) =>
        new Promise((res) => {
          const tick = () => {
            const f = document.querySelector('.s8-grip .fill');
            const b = document.querySelector('.s8-grip .btn');
            if (!f || !b) return res(false);
            const v = (Number.parseFloat(f.style.width) / 100) * 1.15;
            if (v >= t) {
              b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
              return res(true);
            }
            requestAnimationFrame(tick);
          };
          tick();
        }),
      [target],
    );
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return true;
  };

  await game((G) => G.host.day.setWeather?.('clear'));
  await shot('start-clean');

  // ── 0. 手指门槛：开局的位置、不传送 ──
  const pos0 = await pos();
  log('gate start pos', pos0);
  await setHour(1, 19.95);
  // 来访队列：会员头上一个标记；手指走到他跟前、点他本人开卡（INTEG-2 起来访不占动作键）
  for (let i = 0; i < 40 && !(await R((r) => r.s().phase === 'offer')); i++) await sleep(300);
  // 来访队列两次来访至少隔 20 游戏分钟：等轮到她（别的玩法的来访刚走的话要等一会儿）
  // 别的玩法的来访排在前面（这条脚本只看 S8）：用钩子撤掉，免得等它
  for (let i = 0; i < 240; i++) {
    const act = await game((G) => G.integ?.().visits.active);
    if (act === 's8:offer') break;
    if (act) {
      log('cancel other visit', act);
      await game((G, id) => G.host.visits.cancel(id), act);
    }
    await sleep(500);
  }
  await step(2);
  await shot('offer-visit');
  log('integ', await game((G) => (G.integ ? G.integ() : null)).catch(() => null));
  const askerAt = await game((G) => {
    const id = window.__rally.s().asker;
    const o = id && G.host.cast.objOf(id);
    return o ? [o.position.x, o.position.z, G.host.cast.nameOf(id)] : null;
  });
  log('asker at', askerAt);
  if (askerAt) {
    const [lb, sec] = await holdTo(askerAt[0], askerAt[1], new RegExp(askerAt[2]), 40000);
    log(`offer: walked to asker ${sec.toFixed(1)} s, label = ${JSON.stringify(lb)}`);
    // INTEG-2 起来访不占动作键：点她本人（头顶）开（integ2.md 第 10 节）
    for (let k = 0; k < 4 && !(await rectOf('.kit-card .kit-pb.pri')); k++) {
      const hp = await game((G) => {
        const id = window.__rally.s().asker;
        const o = id && G.host.cast.objOf(id);
        if (!o) return null;
        const q = o.getWorldPosition(new G.host.director.position.constructor());
        q.y += 2.1;
        return G.host.play.project(q, innerWidth, innerHeight);
      });
      if (hp) await tap(hp.x, hp.y);
      await sleep(500);
    }
  }
  for (let i = 0; i < 40 && !(await rectOf('.kit-card .kit-pb.pri')); i++) await sleep(300);
  await shot('offer');
  log('offer', await R((r) => ({ phase: r.s().phase, asker: r.s().asker })));
  const pri = await rectOf('.kit-card .kit-pb.pri');
  if (pri) await tap(pri.x, pri.y);
  await sleep(900);
  await shot('accepted');
  const asker = await R((r) => r.s().asker);
  /** 握手（手指）：按住大按钮，算好这个人金色那段正中要按多久 */
  const gripTouch = async (id, off = 0) => {
    for (let i = 0; i < 30 && !(await rectOf('.s8-grip .btn')); i++) await sleep(150);
    const btn = await rectOf('.s8-grip .btn');
    if (!btn) return false;
    const sp = await R((r, _g, a) => r.grip(a), id);
    const ms = ((sp.zone[0] + sp.zone[1]) / 2 + off) * sp.rise * 1000;
    await touch(btn.x, btn.y, ms);
    return true;
  };
  if (await gripTouch(asker)) {
    await sleep(900);
    await shot('practice-touch');
    await sleep(1800);
    if (await rectOf('.s8-grip .btn')) await gripTouch(asker);
    await sleep(3200);
    await shot('practice-rumor');
  } else log('asker not near: practice tomorrow at the gate');
  log('start', await R((r) => ({ phase: r.s().phase, hearingDay: r.s().hearingDay, neighbors: r.s().neighbors, signed: r.s().signed, practiced: r.s().practiced })));
  // 走到入口（大门里那摞牌子）：手指点那摞牌子 = 走过去拿（玩家最自然的做法）；不在画面里就按住往那边走
  const dp = await R((r) => r.depot());
  const t0 = Date.now();
  while (Date.now() - t0 < 90000 && !(await R((r) => r.s().held))) {
    const s = await scr(dp[0], dp[2], 0.6);
    if (s.x > 20 && s.x < 370 && s.y > 120 && s.y < 680) {
      await tap(s.x, s.y);
      await sleep(1500);
    } else await touch(Math.max(20, Math.min(370, s.x)), Math.max(120, Math.min(680, s.y)), 600);
  }
  log(`gate: walk from start to entry (tap the stack, signs in hand) = ${((Date.now() - t0) / 1000).toFixed(1)} s, held = ${await R((r) => r.s().held)}`);
  await shot('gate-entry');
  // 入口的动作键 10 次：大门外那个牌位，走开 4 米再按住走回来，看动作键是不是"立牌子"；第 10 次按下去立好
  const slot = await R((r) => r.slotAt('club.gate'));
  let hits = 0;
  for (let i = 0; i < 10; i++) {
    const p = await pos();
    const away = await scr(p[0] + (i % 2 ? 3 : -3), p[1] + 3);
    await touch(Math.max(20, Math.min(370, away.x)), Math.max(120, Math.min(680, away.y)), 1100);
    await sleep(300);
    const [lb] = await holdTo(slot[0], slot[2], /立牌子/, 15000, 'hold');
    if (/立牌子/.test(lb.pick || '') || /立牌子/.test(lb.use || '')) hits++;
    else log(`gate: try ${i} label = ${JSON.stringify(lb)} at`, await pos(), 'slot', [slot[0], slot[2]]);
  }
  log(`gate: entry action key ${hits}/10`);
  const pk = await rectOf('.pxh-pick');
  if (pk) await tap(pk.x, pk.y);
  await sleep(800);
  log('gate: placed', await R((r) => r.s().placed), 'held', await R((r) => r.s().held));
  // 能签名的人跟前连按动作键 30 下：不该误开人物卡
  const target = (await R((r) => r.asks()))
    .filter((a) => a.mode === 'sign' && !a.id.startsWith('town:'))
    .map((a) => ({ ...a, d: Math.hypot(a.at[0] - dp[0], a.at[2] - dp[2]) }))
    .sort((a, b) => a.d - b.d)[0];
  let misopen = 0;
  if (target) {
    const [lb1, s1] = await holdTo(target.at[0], target.at[2], /签名/, 25000);
    log(`gate: walk to ${target.name} ${s1.toFixed(1)} s, label = ${JSON.stringify(lb1)}`);
    await shot('gate-signer');
    for (let i = 0; i < 30; i++) {
      const u = await rectOf('.pxh-use');
      if (u) await tap(u.x, u.y);
      await sleep(120);
      if (await castOpen()) {
        misopen++;
        await game((G) => G.host.cast.close());
      }
      // 握手卡开了：按完这一下（手指），再接着按动作键
      if (await rectOf('.s8-grip .btn')) {
        await gripTouch(target.id);
        await sleep(700);
      }
      if (await rectOf('.kit-card .kit-pb')) {
        const no = await page.evaluate(() => {
          const b = [...document.querySelectorAll('.kit-card .kit-pb')].find((b) => !b.classList.contains('pri'));
          const r = b?.getBoundingClientRect();
          return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
        });
        if (no) await tap(no.x, no.y);
        await sleep(500);
      }
    }
    await shot('gate-30-presses');
  } else log('gate: no signer near the gate');
  log(`gate: 30 presses near a signer → person card opened ${misopen} times`);
  log('gate: signed', await R((r) => r.s().signed));
  // GATE_ONLY=1：只跑手指门槛
  if (process.env.GATE_ONLY) return;
  await step(2);
  await shot('lights-off');

  // ── 2. 第二天白天：牌子（大门口一次拿 3 块，回去补） ──
  await setHour(2, 9);
  await step(3);
  const depot = await R((r) => r.depot());
  // 昨晚没练成手：来找你的人一早在大门口等
  if (!(await R((r) => r.s().practiced))) {
    await tele(depot[0] - 2, depot[2] + 8);
    await step(2);
    await shot('gate-morning');
    const a = (await R((r) => r.asks())).find((x) => x.id === asker);
    log('asker at gate', !!a);
    if (a) {
      await tele(a.at[0] + 0.8, a.at[2] + 0.5);
      await step(0.8);
      await use();
      await sleep(500);
      await grip(asker, 0, null);
      await sleep(3200);
      await shot('practice-gate');
    }
  }
  const refill = async (name) => {
    await tele(depot[0] + 0.8, depot[2] + 1.2);
    await step(1.2);
    if (name) await shot(name);
    await game((G) => G.host.play.pick());
    await step(1.2);
  };
  const placeAll = async (ids, first) => {
    for (const id of ids) {
      const p = await R((r, _g, a) => r.slotAt(a), id);
      await tele(p[0] + 0.9, p[2] + 0.6);
      await step(1);
      if (id === first) await shot('slot-before');
      await game((G) => G.host.play.pick());
      await step(1.2);
      if (id === first) await shot('slot-after');
    }
  };
  await refill('depot');
  await placeAll(['club.gate', 'club.plaza', 'club.courts'], 'club.gate');
  await refill(null);
  await placeAll(['town.cityhall', 'town.diner', 'town.bank'], 'town.cityhall');
  log('placed', await R((r) => r.s().placed));

  // ── 3. 镇上：餐馆、报社前台找人签名（握手） ──
  const folk = await R((r) => r.folk());
  for (const [i, f] of folk.entries()) {
    // 餐馆的点就是总监该站的地方；报社前台的点是接待员本人，站到柜台前
    await tele(f.at[0] + (f.id.endsWith(':front') ? 0.8 : 0), f.at[1] + (f.id.endsWith(':front') ? 2.1 : 0));
    await step(1);
    await use();
    await sleep(500);
    // 第 3 个故意握软
    const ok = await grip(f.id, i === 2 ? -0.25 : 0, i === 0 ? 'grip-holding' : null);
    if (!ok) {
      log('no grip widget for', f.id);
      continue;
    }
    await sleep(600);
    if (i === 0) await shot('signed');
    if (i === 2) await shot('soft');
    await step(1.2);
  }
  log('signed', await R((r) => ({ signed: r.s().signed, refused: r.s().refused })));

  // ── 4. 报社登公告（整版） ──
  const nd = await R((r) => r.notice());
  await tele(nd[0], nd[1] + 1);
  await step(1.2);
  await use();
  await sleep(700);
  await shot('notice-card');
  log('notice card', await page.evaluate(() => [...document.querySelectorAll('.kit-card')].map((c) => c.textContent.replace(/\s+/g, ' ').trim())));
  await tapSel('.kit-card .kit-pb.pri');
  await sleep(800);
  log('notice', await R((r, g) => ({ notice: r.s().notice, cash: g.s().cash })));

  // ── 5. 回俱乐部：找会员签名、请好感够的人作证 ──
  await tele(-17, 18);
  await step(3);
  const near = (await R((r) => r.asks())).filter((a) => !a.id.startsWith('town:'));
  log('club asks', near.map((a) => [a.id, a.mode, a.name]));
  const members = near.slice(0, 7);
  // 试玩捷径：把前三个人的好感调到 7.5（正常玩法靠聊天、请客、S7 陪他做事攒）
  for (const m of members.slice(0, 3))
    await game((G, id) => G.host.cast.nudge(id, 7.5 - G.host.cast.favor(id), '（试玩：好感调到 7.5）'), m.id);
  await step(1);
  for (const [k, m] of members.entries()) {
    const a = (await R((r) => r.asks())).find((x) => x.id === m.id);
    if (!a) {
      log('no ask for', m.id);
      continue;
    }
    await tele(a.at[0] + 0.8, a.at[2] + 0.5);
    await step(0.6);
    await use();
    await sleep(500);
    if (a.mode === 'sign') {
      await grip(m.id, 0, k === 1 ? 'grip-person' : null);
      await sleep(900);
      await step(0.8);
      if (k < 3) {
        await use();
        await sleep(500);
      }
    }
    if (await center('.kit-card')) {
      if (k === 0) await shot('pledge-card');
      await tapSel('.kit-card .kit-pb.pri');
      await sleep(900);
      if (k === 0) await shot('pledged');
    }
  }
  await shot('club-progress');
  log('pledged', await R((r) => r.s().pledged));

  // ── 6. 听证会那晚：18:45 进市政厅大厅，看着人一个个进来坐下；19:00 自动开会 ──
  const hd = await R((r) => r.s().hearingDay);
  await setHour(hd, 18.72);
  const hall = await R((r) => r.hall());
  await tele(hall.podium[0] - 3.5, hall.podium[1] + 0.8);
  await step(3);
  await shot('hall-arriving');
  log('friends', await R((r) => r.friends()));
  await step(6);
  await shot('hall-filling');
  // 等主席喊人、开会（按演出的段落截图）
  // 段落有先后：已经演到后面的段落也算到了（机器忙的时候轮询慢，别漏截）
  const ORDER = ['open', 'walkout', 'witness:0', 'witness:1', 'witness:2', 'neighbors', 'vote', 'remark', 'verdict', 'applause', 'result'];
  const waitBeat = async (b, ms = 40000) => {
    const want = ORDER.indexOf(b);
    for (let t = 0; t < ms; t += 150) {
      const cur = await R((r) => r.beat());
      if (ORDER.indexOf(cur) >= want) return true;
      await sleep(150);
    }
    return false;
  };
  const sides = async (tag) => log(`sides @${tag}`, await R((r) => ({ seen: r.sides(), tally: r.tally(), beat: r.beat() })));
  await sides('before');
  await waitBeat('open');
  log('running', await R((r) => r.running()), await R((r, g) => g.s().clock.minute));
  await sleep(600);
  await shot('hearing-open');
  if (await waitBeat('walkout', 6000)) {
    await sleep(900);
    await shot('walkout');
  }
  if (await waitBeat('witness:0')) {
    await sleep(1800);
    await shot('witness-1');
    await sleep(2300);
    await shot('witness-1b');
  }
  if (await waitBeat('witness:1', 9000)) {
    await sleep(2200);
    await shot('witness-2');
  }
  if (await waitBeat('vote')) {
    await sides('vote');
    await sleep(2900);
    await shot('vote');
  }
  if (await waitBeat('remark', 4000)) {
    await sleep(600);
    await shot('remark');
  }
  if (await waitBeat('verdict')) {
    await sleep(500);
    await shot('verdict');
  }
  if (await waitBeat('applause', 8000)) {
    await sleep(900);
    await shot('applause');
  }
  for (let i = 0; i < 40 && !(await center('.kit-card')); i++) await sleep(300);
  await shot('result');
  const res = await R((r) => r.s().result);
  log('result', { result: res?.result, left: res?.left, right: res?.right, margin: res?.margin, remark: res?.remark }, await R((r) => r.until()));
  log('result card', await page.evaluate(() => [...document.querySelectorAll('.kit-card')].map((c) => c.textContent.replace(/\s+/g, ' ').trim())));
  await tapSel('.kit-card .kit-pb.pri');
  await sleep(700);
  await shot('stamp');

  // ── 7. 俱乐部的灯：20:30、21:36 ──
  await setHour(hd, 20.5);
  await tele(-10, 33);
  await step(4);
  await shot('club-2030');
  log('lights 20:30', (await R((r) => r.lights())).slice(0, 3), await R((r) => r.until()));
  await setHour(hd, 21.6);
  await step(4);
  await shot('club-2136');
  log('lights 21:36', (await R((r) => r.lights())).slice(0, 3));
};
