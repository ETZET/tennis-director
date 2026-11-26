// S6 穿线台 + 设施故障的试玩脚本（stplay.mjs，PORT=5308）：
//   会员拿拍子来 → 说话（问）→ 看拍子 → 走到场边看他挥拍 → 开对一单 → 第二位：开错一单 → 第二天开对的那位说好了
//   → 两天后开错的那位回来更疼（复诊卡）→ 交给教练长 → 修一个设施故障（先修错一次、再修对）→ 日志。
// 走路用 play.walkTo / teleport（远路直接传送，近处真走），按动作键用 play.setUse，转盘和卡片用真的触屏点。
export default async ({ page, shot, tap, game, step, log, sleep }) => {
  const use = async () => {
    await game((G) => G.host.play.setUse(true));
    await sleep(120);
    await game((G) => G.host.play.setUse(false));
  };
  const tapSel = async (sel) => {
    const r = await page.evaluate((s) => {
      const e = document.querySelector(s);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }, sel);
    if (!r) {
      log('没找到', sel);
      return false;
    }
    await tap(r.x, r.y);
    return true;
  };
  /** 跳天以后收盘结算卡会叠着：点掉 */
  const closeSheets = async () => {
    for (let i = 0; i < 4; i++) {
      if (!(await tapSel('.kit-sheet'))) break;
      await sleep(250);
    }
  };
  const ui = () => game((G) => ({ use: G.host.play.ui().use, busy: G.host.play.state().busy }));
  const st = () =>
    game(() => {
      const s = window.__s6.state();
      return {
        visit: s.visit && { who: s.visit.who, case: s.visit.case, seen: s.visit.seen, where: s.visit.where, repeat: s.visit.repeat },
        right: s.right,
        wrong: s.wrong,
        handed: s.handed,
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
    await sleep(500);
    await shot(`${name}-wheel`);
    const ok = await tapSel(`.kit-wheel .opt[title="${label}"]`);
    await sleep(500);
    await shot(`${name}-card`);
    if (ok) await tapSel('.kit-card .kit-btn.pri');
    await sleep(600);
  };

  // ── 第 1 天：第一位会员 ──
  await shot('start');
  // 先把中午的故障挪开（脚本最后自己弄坏一样）
  await game((G) => {
    window.__s6.state().nextFault = { day: 9, minute: 600 };
    G.hour(9.5);
  });
  await game((G) => G.host.play.teleport(-50.5, -21.4, Math.PI / 2));
  await step(2);
  // 第一位：哈罗德，手肘疼（握把太小；拍子上还有个干扰：磅数也偏紧）
  await game(() => window.__s6.spawn('harold', 'elbow-grip'));
  await step(9);
  log('arrive', await st(), await clock());
  await shot('arrive');
  await walkNear(-54.3, -22.2, 2.5);
  log('ui at window', await ui());
  await use();
  await step(1.6);
  await shot('ask');
  await step(3);
  log('after ask', await st());
  await walkNear(-55.0, -23.3, 2);
  log('ui at racket', await ui());
  await use();
  await step(2.8);
  await shot('racket');
  log('after racket', await st());
  await tap(195, 420); // 收起拍子卡
  await sleep(300);
  // 去场边看挥拍：出正门（真走一小段），远路传送
  await walkNear(-47.3, -21, 4);
  await game((G) => G.host.play.teleport(34.9, 9.5, Math.PI));
  await step(2);
  const spot = (await game(() => window.__s6.pos())).spot;
  await walkNear(spot.stand[0], spot.stand[1], 2.5);
  log('ui at court', await ui(), await game(() => window.__s6.pos()));
  await shot('court');
  await use();
  await step(1.5);
  await shot('watching');
  await step(2.5);
  await shot('swing');
  log('after swing', await st());
  // 开对：加大握把
  await use();
  await rx('加大握把', 'right');
  await shot('right-done');
  log('after right', await st(), await game((G) => G.s().cash));

  // ── 第二位：琼，球老出底线（软线配大挥拍 → 该换硬线）；只问、只看拍子，开成"加磅"（错的） ──
  await game((G) => G.host.play.teleport(-50.5, -21.4, Math.PI / 2));
  await step(1);
  await game(() => window.__s6.spawn('june', 'long-soft'));
  await step(9);
  await walkNear(-54.3, -22.2, 2.5);
  await use();
  await step(4.5);
  await walkNear(-55.0, -23.3, 2);
  await use();
  await step(2.8);
  await shot('june-racket');
  await tap(195, 420);
  await sleep(300);
  await use();
  await rx('加磅', 'wrong');
  log('after wrong', await st());

  // ── 第二天：开对的哈罗德说好了 ──
  await game((G) => {
    G.host.day.total = 24 + 11.9;
  });
  await step(2);
  await closeSheets();
  await step(3);
  await shot('day2-better');
  log('day2', await clock(), await st(), await game((G) => G.s().log.slice(-4).map((l) => l.text)));
  log('favor harold', await game((G) => G.host.cast?.favor('harold')));

  // ── 第三天：琼回来了，更疼 ──
  await game((G) => {
    G.host.day.total = 48 + 8.9;
  });
  await step(1.5);
  // 别让新病人插队（天亮时清零了，这里再填满）
  await game(() => {
    const s = window.__s6.state();
    s.newToday = 9;
    s.next = { day: 9, minute: 600 };
  });
  await game((G) => G.host.play.teleport(-50.5, -21.4, Math.PI / 2));
  await step(3);
  await closeSheets();
  await game((G) => {
    G.host.day.total = 48 + 14.9;
  });
  await step(10);
  await closeSheets();
  log('day3', await clock(), await st());
  await shot('comeback');
  log('favor june', await game((G) => G.host.cast?.favor('june')));
  await walkNear(-54.3, -22.2, 2.5);
  await use();
  await sleep(700);
  await shot('comeback-card');
  await tapSel('.kit-card .kit-btn.pri');
  await step(4);
  // 没把握：交给教练长
  await walkNear(-55.0, -23.3, 2);
  await use();
  await step(2.8);
  await tap(195, 420);
  await sleep(300);
  await use();
  await rx('交给戴尔', 'hand');
  await shot('handed');
  log('after hand', await st());

  // ── 设施故障：发球机卡球（先修错、再修对） ──
  await game(() => window.__s6.breakThing('machine', 'jam'));
  await game((G) => G.host.play.teleport(21.5, 9.5, 0));
  await step(2);
  await walkNear(19.9, 7.6, 2);
  await shot('fault');
  log('ui at machine', await ui());
  await use();
  await step(2.2);
  await shot('fault-look');
  await tapSel('.kit-wheel .opt[title="插好电源"]');
  await sleep(400);
  await tapSel('.kit-card .kit-btn.pri');
  await step(2.6);
  await shot('fault-botched');
  log('after botch', await st(), await game((G) => G.s().cash));
  await use();
  await sleep(600);
  await tapSel('.kit-wheel .opt[title="掏出卡住的球"]');
  await sleep(400);
  await shot('fix-card');
  await tapSel('.kit-card .kit-btn.pri');
  await step(2.6);
  await shot('fixed');
  log('after fix', await st(), await game((G) => G.s().cash));

  // ── 日志 ──
  await game((G) => G.kit.log(G.s().log));
  await sleep(500);
  await shot('log');
  log('log', await game((G) => G.s().log.filter((l) => l.f === 's6').map((l) => `${l.day} ${l.text}`)));
};
