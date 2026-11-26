// S6 穿线台 + 设施故障的试玩脚本（stplay.mjs，PORT=5308），第 2 版：
//   会员来（头顶金牌、画面外贴边）→ 说话 → 看拍子（特奥多拉点一句）→ 走到场边看挥拍（走开时窗口又来一位，耐心环）
//   → 开对（"真伤了"的陷阱：拍子偏紧但该看理疗）→ 门口那位接上来：开错 → 第三位交给戴尔
//   → 第二天：开对的说好了（点赞）、戴尔说出原因 → 第三天：开错的回来（复诊卡：上回开的、其实是什么、上回没查什么）
//   → 发球机：看一眼 → 细看 → 先修错（零件要等）→ 等一会儿再修对 → 日志。
// 走路用 play.walkTo / teleport（远路传送，近处真走），按动作键用 play.setUse，转盘和卡片用真的触屏点。
export default async ({ page, shot, tap, game, step, log, sleep }) => {
  const use = async () => {
    await game((G) => G.host.play.setUse(true));
    await sleep(120);
    await game((G) => G.host.play.setUse(false));
  };
  const tapSel = async (sel, quiet = false) => {
    const r = await page.evaluate((s) => {
      const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }, sel);
    if (!r) {
      if (!quiet) log('没找到', sel);
      return false;
    }
    await tap(r.x, r.y);
    return true;
  };
  const closeSheets = async () => {
    for (let i = 0; i < 4; i++) {
      if (!(await tapSel('.kit-sheet .kit-btn', true)) && !(await tapSel('.kit-sheet', true))) break;
      await sleep(400);
    }
  };
  const ui = () => game((G) => ({ use: G.host.play.ui().use, busy: G.host.play.state().busy }));
  const st = () =>
    game(() => {
      const s = window.__s6.state();
      return {
        visit: s.visit && { who: s.visit.who, case: s.visit.case, seen: s.visit.seen, where: s.visit.where, repeat: s.visit.repeat },
        waiting: s.waiting && { who: s.waiting.who, case: s.waiting.case },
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
    await sleep(600);
    await shot(`${name}-wheel`);
    const ok = await tapSel(`.kit-wheel .opt[aria-label="${label}"]`);
    await sleep(600);
    await shot(`${name}-card`);
    if (ok) await tapSel('.kit-card .kit-btn.pri');
    await sleep(700);
  };
  const toRoom = async () => {
    await game((G) => G.host.play.teleport(-50.5, -21.6, -Math.PI / 2));
    await step(1);
    await walkNear(-56.9, -23.6, 3);
  };
  /** 等病人走进穿线间站好（最多 30 秒） */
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

  // ── 第 1 天：第一位，哈罗德，手肘疼（"真伤了"：拍子偏紧，像线太紧） ──
  await shot('start');
  await game((G) => {
    window.__s6.state().nextFault = { day: 9, minute: 600 };
    window.__s6.state().next = { day: 9, minute: 600 };
    G.hour(9.5);
  });
  // 总监在外面（广场），病人来了：头顶金牌贴着画面边，指着会所
  await game((G) => G.host.play.teleport(-20, -8, 0));
  await step(1);
  await game(() => window.__s6.spawn('harold', 'elbow-hurt'));
  await step(3);
  await shot('arrive-far');
  await toRoom();
  await step(6);
  await shot('arrive');
  log('arrive', await st(), await clock());
  await talkTo();
  await step(1.6);
  await shot('ask');
  // 他回场上去了；趁这会儿窗口来第二位（脚本里点名是琼，球老出底线：该换硬线）
  await step(3);
  await game(() => window.__s6.spawn('june', 'long-soft'));
  await lookRacket();
  await shot('racket');
  log('after racket', await st());
  await tap(195, 300); // 收起拍子卡
  await sleep(300);
  // 去场边看挥拍：出穿线间（真走一小段），远路传送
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
  await step2();
  async function step2() {
    await step(2.2);
  }
  await shot('swing');
  await step(2);
  await shot('queue-far');
  log('after swing', await st());
  // 开对：看理疗（不收钱）
  await use();
  await rx('去看理疗', 'right');
  await shot('right-done');
  log('after right', await st(), await game((G) => G.s().cash));

  // ── 琼从门口接上来：只问、看拍子（软线新 52 磅，看着没毛病），开成"加磅"（错的；该换硬线） ──
  await toRoom();
  await step(5);
  await talkTo();
  await step(4.5);
  await lookRacket();
  await shot('june-racket');
  await tap(195, 300);
  await sleep(300);
  await use();
  await rx('加磅', 'wrong');
  log('after wrong', await st());

  // ── 第三位：阿尔，拍子震手；没把握，交给戴尔 ──
  await game(() => window.__s6.spawn('al', 'buzz-frame'));
  await step(10);
  await talkTo();
  await step(4.5);
  await lookRacket();
  await tap(195, 300);
  await sleep(300);
  await use();
  await rx('交给戴尔', 'hand');
  log('after hand', await st());

  // ── 第二天：哈罗德说好了；戴尔说出阿尔的毛病 ──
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
  await game((G) => {
    G.host.day.total = 24 + 11.95;
  });
  await step(4);
  await shot('day2-dale');
  log('day2', await clock(), await game((G) => G.s().log.slice(-5).map((l) => l.text)));
  log('favor harold', await game((G) => G.host.cast?.favor('harold')));

  // ── 第三天：琼回来了，更疼 ──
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
  await step(10);
  await closeSheets();
  log('day3', await clock(), await st());
  await shot('comeback');
  log('favor june', await game((G) => G.host.cast?.favor('june')));
  await talkTo();
  await sleep(900);
  await shot('comeback-card');
  await tapSel('.kit-card .kit-btn.pri');
  await step(4);
  await lookRacket();
  await tap(195, 300);
  await sleep(300);
  await use();
  await rx('换硬线', 'repeat');
  log('after repeat', await st());

  // ── 设施故障：发球机（看一眼 → 细看 → 先修错、零件等 → 再修对） ──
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
  await tapSel('.kit-card .kit-btn:not(.pri)'); // 细看
  await step(3.8);
  await shot('fault-deep');
  await tapSel('.kit-wheel .opt[aria-label="换一筐干球"]');
  await sleep(500);
  await tapSel('.kit-card .kit-btn.pri');
  await step(2.6);
  await shot('fault-botched');
  log('after botch', await st(), await game((G) => G.s().cash), await ui());
  // 零件要等半小时（游戏）：跳过去
  await game((G) => G.hour(G.s().clock.minute / 60 + 0.55));
  await step(2);
  await use();
  await sleep(700);
  await tapSel('.kit-wheel .opt[aria-label="掏出卡住的球"]');
  await sleep(500);
  await shot('fix-card');
  await tapSel('.kit-card .kit-btn.pri');
  await step(2.6);
  await shot('fixed');
  log('after fix', await st(), await game((G) => G.s().cash));

  // ── 日志 ──
  await game((G) => G.kit.log(G.s().log));
  await sleep(600);
  await shot('log');
  log('log', await game((G) => G.s().log.filter((l) => l.f === 's6').map((l) => `${l.day} ${l.text}`)));
};
