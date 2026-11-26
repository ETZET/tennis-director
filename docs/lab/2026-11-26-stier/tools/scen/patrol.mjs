// S5 场地巡查的场景脚本（tools/stplay.mjs 跑，PORT=5304）：
//   掏平板 → 远处的组贴在画面边 → 走到红土场边、等他们歇着 → 点人看平板 → 开对一单 → 会员场开错一单 → 匹克球场放过 →
//   收盘 → 第二天：被罚的人扭头、日志里的因为所以 → 第二天放过一组真违规的（排队的人不高兴）。
// 每个关键时刻一张图。点人、点按钮、点转盘都是真的点（屏幕坐标）；只有"传送到场边"和"跳时间"用调试钩子。
export default async ({ page, shot, tap, step, game, log, sleep }) => {
  const P = (fn, arg) => game(fn, arg);
  const rect = (sel, text) =>
    page.evaluate(
      ([s, t]) => {
        const els = [...document.querySelectorAll(s)].filter((e) => !t || (e.title || e.textContent || '').includes(t));
        const e = els[els.length - 1];
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
      },
      [sel, text],
    );
  const tapEl = async (sel, text) => {
    const r = await rect(sel, text);
    if (!r) {
      log('no element', sel, text ?? '');
      return false;
    }
    await tap(r.x, r.y);
    return true;
  };
  const truthAll = () =>
    P(() => Object.fromEntries(['clay', 'member', 'pickle'].map((g) => [g, window.__patrol.truth(g)])));
  /** 传送到一组人的场边（带头的人那一段），等区域建好、人对上 */
  const SIDE = { clay: { z: 35.6, x: [3, 31] }, member: { z: 16.3, x: [-31, -3] }, pickle: { z: 6.0, x: [38, 50] } };
  const goto = async (gid, who) => {
    await goto1(gid, who);
    await goto1(gid, who);
  };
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
    await step(3);
  };
  /** 等这组人不在打一分（换边、两分之间）；最多 sec 秒 */
  const waitRest = async (gid, sec = 40) => {
    for (let i = 0; i < sec * 5; i++) {
      const g = await P((_, id) => window.__patrol.groups().find((x) => x.gid === id), gid);
      if (g && g.members.length && !g.playing) return true;
      await sleep(200);
    }
    return false;
  };
  /** 点这组里离总监最近、在画面里的那个人 */
  const tapMember = async (gid) => {
    const pts = await P(
      (_, id) => {
        const g = window.__patrol.groups().find((x) => x.gid === id);
        return (g?.members ?? [])
          .map((m) => ({ id: m.id, d: m.d, p: window.__patrol.screenOf(m.id) }))
          .filter((m) => m.p && m.p.x > 20 && m.p.x < innerWidth - 20 && m.p.y > 120 && m.p.y < innerHeight - 160)
          .sort((a, b) => a.d - b.d);
      },
      gid,
    );
    if (!pts.length) {
      log('no member on screen', gid);
      await P((_, id) => window.__patrol.inspect(id, null), gid);
      return null;
    }
    await tap(pts[0].p.x, pts[0].p.y);
    return pts[0].id;
  };
  const waitCard = async (sec = 8) => {
    for (let i = 0; i < sec * 5; i++) {
      if (await rect('.kit-card .kit-btn', '开单')) return true;
      await sleep(200);
    }
    return false;
  };

  // ── 开局：掏平板 ──
  await P((G) => G.hour(9));
  await step(1);
  log('plan day 1', await truthAll());
  await shot('start');
  // 平板键：右下那排里的平板图标（HUD 按钮，真的点）
  if (!(await tapEl('.pxh-btn[data-id="s5:tablet"]'))) await P(() => window.__patrol.toggle());
  await step(1);
  await shot('tablet-out-intro');
  await step(3);
  await shot('edge-marks');

  // ── 1. 开对一单：今天犯了"这个阶段盯的"那一组 ──
  const t1 = await truthAll();
  const fairG = Object.keys(t1).find((g) => t1[g].some((v) => v === 'nobook' || v === 'guest')) ?? 'clay';
  const fairV = t1[fairG].find((v) => v === 'nobook' || v === 'guest');
  log('fair group', fairG, fairV);
  await goto(fairG);
  const rested = await waitRest(fairG);
  log('rested', rested);
  await shot('court-side');
  const who1 = await tapMember(fairG);
  log('tapped', who1);
  if (!(await waitCard())) log('no tablet card');
  await shot('tablet-card');
  await tapEl('.kit-card .kit-btn', '开单');
  await sleep(500);
  await shot('wheel');
  await tapEl('.kit-wheel .opt', fairV === 'nobook' ? '没订场' : '客人没登记');
  await sleep(200);
  await tapEl('.kit-wheel .ok');
  await sleep(700);
  await shot('ticket-fair');
  log('after fair', await P(() => window.__patrol.state()));
  await step(3);

  // ── 2. 开错一单：一组干净的，硬说他们没订场 ──
  const t2 = await truthAll();
  const fakeG = Object.keys(t2).find((g) => g !== fairG && !t2[g].includes('nobook')) ?? 'member';
  log('fake group', fakeG, t2[fakeG]);
  await goto(fakeG);
  await waitRest(fakeG, 20);
  await tapMember(fakeG);
  await waitCard();
  await shot('tablet-card-2');
  await tapEl('.kit-card .kit-btn', '开单');
  await sleep(500);
  await tapEl('.kit-wheel .opt', '没订场');
  await sleep(200);
  await tapEl('.kit-wheel .ok');
  await sleep(700);
  await shot('ticket-fake');
  await step(3);

  // ── 3. 放过一组 ──
  const passG = ['clay', 'member', 'pickle'].find((g) => g !== fairG && g !== fakeG);
  log('pass group', passG, (await truthAll())[passG]);
  await goto(passG);
  await waitRest(passG, 20);
  await tapMember(passG);
  await waitCard();
  await shot('tablet-card-3');
  await tapEl('.kit-card .kit-btn', '放过');
  await sleep(900);
  await shot('pass');
  await step(2);
  // 今天三组都查过了：标记全变了
  await goto(fairG);
  await shot('all-done-marks');
  log('marks', await P((G) => ({ marks: window.__patrol.marks(), groups: window.__patrol.groups(), leads: window.__patrol.groups().map((g) => { const o = G.host.cast.objOf(g.members[0]?.id); return o ? [g.gid, o.name, o.getWorldPosition(o.position.clone()).toArray().map((v) => +v.toFixed(1)), o.visible] : null; }) })));

  // ── 收盘、第二天（先走开：第二天在场边"碰见"被罚的人） ──
  await P((G) => G.host.play.teleport(56, 0, 0));
  await step(1);
  await P((G) => G.hour(21.95));
  await step(4);
  await shot('settle');
  await tap(195, 422);
  await sleep(400);
  await P((G) => {
    G.host.day.total = 24 + 8;
  });
  await step(2);
  log('plan day 2', await truthAll());
  log('pending marks', await P(() => window.__patrol.state().marks));
  // 被罚的人：走到他附近（他见了总监扭头、"哼"）
  const grudge = (await P(() => window.__patrol.state().marks)).find((m) => m.kind === 'ticketed');
  await goto(fairG, grudge?.who);
  await sleep(1200);
  await shot('day2-grudge');
  // 日志（右下"日志"键）
  await P((G) => G.kit.log(G.game.s.log));
  await sleep(500);
  await shot('day2-log');
  await tap(195, 422);
  await sleep(300);

  // ── 第二天放过一组真违规的：排队的人不高兴 ──
  const t3 = await truthAll();
  const passV = Object.keys(t3).find((g) => t3[g].length) ?? null;
  log('day2 violators', t3);
  if (passV) {
    await goto(passV);
    await waitRest(passV, 20);
    await tapMember(passV);
    await waitCard();
    await shot('day2-tablet');
    await tapEl('.kit-card .kit-btn', '放过');
    await sleep(900);
    await shot('day2-pass-unfair');
  }
  // ── 后面阶段的预览（调试钩子把阶段调到第 3 阶段、给红土那组放一条狗和一双黑底鞋）：走近看鞋底、狗跟着主人 ──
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
  await goto(fairG, pw);
  await waitRest(fairG, 30);
  // 走到他跟前站一会儿（头顶进度环 → 鞋底的小图标）
  await P((G, id) => {
    const o = G.host.cast.objOf(id);
    if (!o) return;
    const p = o.getWorldPosition(o.position.clone());
    G.host.play.walkTo(p.x, p.z - 1.2);
  }, pw);
  await sleep(1500);
  await shot('look-ring');
  await sleep(1500);
  await shot('look-result-dog');
  await tapMember(fairG);
  await waitCard();
  await shot('tablet-stage3');
  await tap(195, 200);
  await sleep(300);
  log('final', await P(() => ({ s5: window.__patrol.state(), cash: window.__game.s().cash, log: window.__game.s().log.filter((l) => l.f === 's5').map((l) => l.text) })));
};
