// S5 场地巡查的场景脚本（tools/stplay.mjs 跑，PORT=5304）。第 2 版：
//   掏平板 → 画面边的指针 → 走到场边 → 点远处的人 = 走过去看一眼（手环）→ 再点他 = 平板（原始事实 + 按钮上的代价）→ 给没登记的那个人开对一单 →
//   另一组开错一单 → 有人排队的那组放过一单（排队的人一个个不高兴）→ 收盘 → 第二天：被罚的人扭头 / 家人替他抱怨、退场或带朋友来、日志 →
//   后面阶段的预览（鞋底、狗）。
// 点人、点按钮、点转盘都是真的点（屏幕坐标）；"传送到场边""跳时间""预览时改阶段"用调试钩子。
export default async ({ page, shot, tap, step, game, log, sleep }) => {
  const P = (fn, arg) => game(fn, arg);
  const rect = (sel, label) =>
    page.evaluate(
      ([s, t]) => {
        const els = [...document.querySelectorAll(s)].filter(
          (e) => !t || (e.getAttribute('aria-label') || e.title || e.textContent || '').includes(t),
        );
        const e = els[els.length - 1];
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      },
      [sel, label],
    );
  const tapEl = async (sel, label) => {
    const r = await rect(sel, label);
    if (!r) {
      log('no element', sel, label ?? '');
      return false;
    }
    await tap(r.x, r.y);
    return true;
  };
  const truthAll = () =>
    P(() => Object.fromEntries(['clay', 'member', 'pickle'].map((g) => [g, window.__patrol.truth(g)])));
  const SIDE = { clay: { z: 35.6, x: [3, 31] }, member: { z: 18.6, x: [-31, -3] }, pickle: { z: 6.0, x: [38, 50] } };
  /** 传送到一组人的场边（某个人那一段），等区域建好、人对上 */
  const goto1 = async (gid, who) => {
    const side = SIDE[gid];
    const lx = await P(
      (G, a) => {
        const id = a[1] ?? window.__patrol.groups().find((x) => x.gid === a[0])?.members[0]?.id;
        const o = id ? G.host.cast.objOf(id) : null;
        return o ? o.getWorldPosition(o.position.clone()).x : null;
      },
      [gid, who ?? null],
    );
    const x = Math.max(side.x[0], Math.min(side.x[1], lx ?? (side.x[0] + side.x[1]) / 2));
    await P((G, s) => G.host.play.teleport(s[0], s[1], 0), [x, side.z]);
    await step(2.5);
  };
  const goto = async (gid, who) => {
    await goto1(gid, who);
    await goto1(gid, who);
  };
  const screenOf = (id) => P((_, i) => window.__patrol.screenOf(i), id);
  /** 点一个人（他在画面里就真的点，不然用钩子） */
  const tapWho = async (gid, id) => {
    const p = await screenOf(id);
    if (p && p.x > 10 && p.x < 380 && p.y > 120 && p.y < 690) await tap(p.x, p.y);
    else {
      log('not on screen, hook tap', id);
      await P((_, a) => window.__patrol.tap(a[0], a[1]), [gid, id]);
    }
  };
  const waitFor = async (fn, arg, sec) => {
    for (let i = 0; i < sec * 5; i++) {
      if (await P(fn, arg)) return true;
      await sleep(200);
    }
    return false;
  };
  const waitCard = async (sec = 20) => {
    for (let i = 0; i < sec * 5; i++) {
      if (await rect('.kit-btn', '开单')) return true;
      await sleep(200);
    }
    return false;
  };
  const looked = (a) => P((_, x) => window.__patrol.state().groups[x[0]]?.looked.includes(x[1]), a);
  /** 点远处的人 → 走过去看一眼（等到看完） */
  const walkLook = async (gid, id) => {
    await tapWho(gid, id);
    const ok = await waitFor((_, a) => window.__patrol.state().groups[a[0]]?.looked.includes(a[1]), [gid, id], 40);
    log('looked', id, ok);
  };
  const ticketItems = async (labels) => {
    await tapEl('.kit-btn', '开单');
    await sleep(600);
    await shot('wheel');
    for (const l of labels) {
      await tapEl('.kit-wheel .opt', l);
      await sleep(250);
    }
    await tapEl('.kit-wheel .okb');
    await sleep(800);
  };

  // ── 开局：掏平板 ──
  await P((G) => G.hour(9));
  await step(1);
  log('plan day 1', await truthAll());
  await shot('start');
  if (!(await tapEl('.pxh-btn[data-id="s5:tablet"]'))) await P(() => window.__patrol.toggle());
  await step(1);
  await shot('tablet-out-intro');
  await step(3);
  await shot('edge-pointers');
  log('pointers', await P(() => ['clay', 'member', 'pickle'].map((g) => [g, window.__patrol.pointer(g)])));

  // ── 1. 开对一单：犯了这个阶段盯的那组 ──
  const t1 = await truthAll();
  const order = ['clay', 'member', 'pickle'];
  const fairG = order.find((g) => t1[g].includes('guest')) ?? order.find((g) => t1[g].includes('nobook')) ?? 'clay';
  await goto(fairG);
  const target = await P((_, gid) => {
    const s = window.__patrol.state().groups[gid];
    return s.unreg ?? s.members[1] ?? s.members[0];
  }, fairG);
  const fairV = (await P((_, a) => window.__patrol.truthOf(a[0], a[1]), [fairG, target]))[0] ?? 'nobook';
  log('fair', fairG, target, fairV);
  await goto(fairG, target);
  await shot('court-side');
  // 点远处的人：走过去看一眼（手环）
  await walkLook(fairG, target);
  await sleep(300);
  await shot('look-band');
  // 再点他：看平板（打着一分就先等）
  await tapWho(fairG, target);
  await sleep(500);
  if (await P(() => window.__patrol.job()?.kind === 'wait')) await shot('waiting-ring');
  if (!(await waitCard())) log('no tablet card');
  await shot('tablet-card');
  await ticketItems([fairV === 'guest' ? '客人没登记' : '没订场']);
  await shot('ticket-fair');
  log('after fair', await P(() => window.__patrol.state().total));
  await step(4);

  // ── 2. 开错一单：一组干净的，硬说没订场 ──
  const t2 = await truthAll();
  const fakeG = order.find((g) => g !== fairG && !t2[g].includes('nobook')) ?? 'member';
  await goto(fakeG);
  const fakeWho = await P((_, gid) => window.__patrol.groups().find((g) => g.gid === gid)?.members[0]?.id, fakeG);
  log('fake', fakeG, fakeWho, t2[fakeG]);
  await goto(fakeG, fakeWho);
  await walkLook(fakeG, fakeWho);
  await tapWho(fakeG, fakeWho);
  await waitCard();
  await shot('tablet-card-2');
  await ticketItems(['没订场']);
  await shot('ticket-fake');
  await step(4);

  // ── 3. 放过：剩下那组（会员场 / 匹克球有人排队） ──
  const passG = order.find((g) => g !== fairG && g !== fakeG);
  await goto(passG);
  const passWho = await P((_, gid) => window.__patrol.groups().find((g) => g.gid === gid)?.members[0]?.id, passG);
  log('pass', passG, passWho, (await truthAll())[passG]);
  await goto(passG, passWho);
  await walkLook(passG, passWho);
  await tapWho(passG, passWho);
  await waitCard();
  await shot('tablet-card-3');
  await tapEl('.kit-btn', '放过');
  await sleep(1400);
  await shot('pass-queue');
  await step(3);
  await shot('all-done');

  // ── 收盘、第二天 ──
  await P((G) => G.host.play.teleport(56, 0, 0));
  await step(1);
  await P((G) => G.hour(21.95));
  await step(4);
  await shot('settle');
  await tapEl('.kit-btn');
  await tap(195, 300);
  await sleep(400);
  await P((G) => {
    G.host.day.total = 24 + 8;
  });
  await step(2);
  log('plan day 2', await truthAll());
  log('marks', await P(() => window.__patrol.state().marks));
  log('after', await P(() => window.__patrol.state().after));
  const grudge = (await P(() => window.__patrol.state().marks)).find((m) => m.kind === 'ticketed');
  if (grudge) {
    await goto(fairG, grudge.who);
    await sleep(600);
    await shot('day2-grudge');
  }
  await P((G) => G.kit.log(G.game.s.log));
  await sleep(600);
  await shot('day2-log');
  await tap(195, 200);
  await sleep(400);

  // ── 第二天放过一组真违规的（有人排队更好） ──
  const t3 = await truthAll();
  const passV = ['member', 'pickle', 'clay'].find((g) => t3[g].length) ?? null;
  log('day2 violators', t3);
  if (passV) {
    await goto(passV);
    const w = await P((_, gid) => window.__patrol.groups().find((g) => g.gid === gid)?.members[0]?.id, passV);
    await goto(passV, w);
    await walkLook(passV, w);
    await tapWho(passV, w);
    await waitCard();
    await shot('day2-tablet');
    await tapEl('.kit-btn', '放过');
    await sleep(1400);
    await shot('day2-pass-unfair');
  }

  // ── 后面阶段的预览（调试钩子把阶段调到第 3 阶段、给红土那组放一条狗和一双黑底鞋）：走近看鞋底、狗趴在场边 ──
  await P(() => {
    const s = window.__patrol.state();
    s.stage = 2;
    const gd = s.groups.clay;
    gd.verdict = null;
    gd.looked = [];
    const who = gd.members[1] ?? gd.members[0];
    gd.personal = { [who]: ['dog', 'shoes'] };
    window.__previewWho = who;
  });
  const pw = await P(() => window.__previewWho);
  await goto('clay', pw);
  await walkLook('clay', pw);
  await sleep(500);
  await shot('look-shoes-dog');
  await tapWho('clay', pw);
  await waitCard();
  await shot('tablet-stage3');
  await tapEl('.kit-btn', '等等');
  await sleep(300);
  log(
    'final',
    await P(() => ({
      s5: window.__patrol.state().total,
      cash: window.__game.s().cash,
      rep: window.__game.s().rep,
      log: window.__game
        .s()
        .log.filter((l) => l.f === 's5')
        .map((l) => l.text),
    })),
  );
};
