// S7 试玩脚本（第 2 版）：
//   1. 点会员 → 他为什么想做什么 → 卡 → 陪他去（吃喝：从远处点地面走到摊前，摊主递、他接，圈涨）→ 做成（心形炸开）
//   2. 远远叫温德尔：12 米外点他一下（总监不跑）→ 点那行字开卡 → 叫他过来（总监举手、他走过来、身后摊子空着、拦路架）
//   3. 带着两个人：头上各一块圆牌、两块引路牌
//   4. 陪温德尔待着：他坐上长椅 / 鼓掌，总监按住"一起看"圈涨得快一倍；摊前的人等不到放弃
//   5. 收盘结算卡（关门那一行是声望）→ 第二天：温德尔念叨、好朋友走过来打招呼、日志
//   PORT=5305 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/wishes.mjs ~/workspace/tennis-director-refs/stier/wishes/round-2
// 点人、点卡上的按钮、按住动作键都是真的点（触屏 / 鼠标）；走路用点地面（play.tapWorld），等的时间是真实时间（1 秒 = 1 游戏分钟）。
export default async ({ page, shot, tap, game, step, log, sleep }) => {
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const screenOf = (id) =>
    ev((id) => {
      const G = window.__game;
      const c = G.host.cast;
      const o = c.objOf(id) ?? window.__s7.follow.get(id)?.obj;
      if (!o) return null;
      const v = o.getWorldPosition(o.position.clone());
      v.y += 1.2;
      const s = G.host.play.project(v, innerWidth, innerHeight);
      return { x: Math.round(s.x), y: Math.round(s.y) };
    }, id);
  const tapPerson = async (id) => {
    const s = await screenOf(id);
    if (!s) throw new Error(`看不见 ${id}`);
    await tap(s.x, s.y);
  };
  const dirPos = () => ev(() => window.__game.host.director.position.toArray().map((v) => +v.toFixed(2)));
  const posOf = (id) =>
    ev((id) => {
      const o = window.__game.host.cast.objOf(id);
      if (!o) return null;
      const v = o.getWorldPosition(o.position.clone());
      return [v.x, v.z];
    }, id);
  /** 点地面走过去（找一个能站的点） */
  const walkTo = (x, z) =>
    ev(
      ([x, z]) => {
        const p = window.__game.host.play;
        for (const r of [0, 1, 2, 3]) {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            if (p.walkTo(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true;
          }
        }
        return false;
      },
      [x, z],
    );
  const arrive = () => until(() => !window.__game.host.play.pathLeft(), null, 60);
  const until = async (fn, arg, sec, every = 0.5) => {
    for (let t = 0; t < sec; t += every) {
      const v = await ev(fn, arg);
      if (v) return v;
      await sleep(every * 1000);
    }
    return null;
  };
  const card = () => ev(() => document.querySelector('.kit-card')?.innerText ?? null);
  const pressBtn = async (sel) => {
    const b = page.locator(sel).first();
    await b.waitFor({ timeout: 4000 });
    const bb = await b.boundingBox();
    await tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  };
  const pri = () => pressBtn('.kit-card .kit-btn.pri');
  /** 开他的卡：点上方那行他说的话（亮着时）；不亮就再点他一次 */
  const openCard = async (id) => {
    for (let k = 0; k < 3; k++) {
      const line = page.locator('.pxh-toast.tap');
      if (await line.count()) {
        const bb = await line.first().boundingBox();
        await tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      } else await tapPerson(id);
      await sleep(700);
      if (await card()) return true;
    }
    return !!(await card());
  };
  const s7 = () => ev(() => JSON.parse(JSON.stringify(window.__s7.state())));
  const prog = (id) => ev((id) => window.__s7.state().people[id]?.prog ?? 0, id);

  await shot('start');
  await game((G) => G.hour(9));
  await step(1.5);

  // ── 1. 点一个会员：他为什么想做什么 ──
  const who = await ev(() => {
    const G = window.__game;
    const c = G.host.cast;
    // 开局前台排队的安东尼奥（reg:84）最稳：在画面里、离得近；不在再挑别人
    const near = window.__s7.near().sort((a, b) => (b.id === "reg:84") - (a.id === "reg:84"));
    for (const n of near) {
      const p = c.person(n.id);
      if (!n.el || !['member', 'parent', 'guest'].includes(p?.role) || n.d > 24) continue;
      const o = c.objOf(n.id);
      const v = o.getWorldPosition(o.position.clone());
      v.y += 1.2;
      const s = G.host.play.project(v, innerWidth, innerHeight);
      if (s.x > 30 && s.x < innerWidth - 30 && s.y > 160 && s.y < innerHeight - 220) return n.id;
    }
    return null;
  });
  log('会员', who);
  // 第一下点他：他说出想做的事；演示吃喝，把他的题换成冰柠檬水（温德尔的饮料车），再点一下看新的那句
  await tapPerson(who);
  await sleep(1200);
  await ev((id) => {
    const s = window.__s7.state().people[id];
    if (s) {
      s.wish = 'lemonade';
      s.prog = 0;
    }
  }, who);
  // 等那行字过去（8 秒）再点他：这回他说的是新的那句
  await sleep(8600);
  await tapPerson(who);
  await sleep(1000);
  await shot('peek-reason');
  if (!(await card())) await openCard(who);
  log('卡', await card());
  await shot('wish-card');
  await pri();
  await sleep(1500);
  log('跟着', (await s7()).party);
  await shot('following');

  // 从远处点地面走到饮料车前（离摊 4–5 米就该算）
  const wp = (await posOf('wendell')) ?? [47.2, -33.45];
  await walkTo(46, -14);
  await arrive();
  await until(() => !!window.__game.host.cast.objOf('wendell'), null, 30);
  const wp2 = (await posOf('wendell')) ?? wp;
  log('温德尔', wp2);
  await walkTo(wp2[0] - 0.5, wp2[1] + 4.6);
  await arrive();
  await step(2);
  await shot('at-stall');
  await until((id) => (window.__s7.state().people[id]?.prog ?? 0) > 0, who, 20);
  await step(1.5);
  await shot('handout');
  log('吃喝的圈', await prog(who));
  const done = await until(
    (id) => {
      const s = window.__s7.state().people[id];
      return s && s.done > 0 ? s : null;
    },
    who,
    40,
  );
  log('做成', done, '好感', await ev((id) => window.__game.host.cast.favor(id), who));
  await sleep(200);
  await shot('wish-done');
  await step(2);
  await shot('next-wish');

  // ── 2. 远远叫温德尔：先走到摊前跟他照个面（见过面才能远远叫），再走到 12 米外 ──
  await walkTo(wp2[0], wp2[1] + 2.4);
  await arrive();
  await until(() => window.__s7.state().people.wendell?.met, null, 10);
  log('见过面', (await s7()).people.wendell?.met);
  await walkTo(wp2[0] - 3, wp2[1] + 12);
  await arrive();
  await step(1);
  const before = await dirPos();
  await tapPerson('wendell');
  await sleep(1500);
  const after = await dirPos();
  log('点了以后总监动了吗', before, after);
  await shot('far-peek');
  await openCard('wendell');
  log('叫他的卡', await card());
  await shot('call-card');
  await pri();
  await step(0.6);
  await shot('calling');
  await step(2.5);
  await shot('coming-stall-empty');
  log('关门', await ev(() => ({ away: window.__game.game.query('s7.away')('wendell'), signs: window.__s7.signs() })));

  // ── 3. 再带一个广场上的人：两块圆牌、两块引路牌 ──
  await step(2);
  const second = await ev(() => {
    const G = window.__game;
    const c = G.host.cast;
    for (const n of window.__s7.near()) {
      if (n.id === 'wendell' || !n.el || n.d > 24) continue;
      const st = window.__s7.state().people[n.id];
      if (st && (st.full || st.today >= st.cap)) continue;
      const p = c.person(n.id);
      if (!['member', 'parent', 'guest'].includes(p?.role)) continue;
      const o = c.objOf(n.id);
      const v = o.getWorldPosition(o.position.clone());
      v.y += 1.2;
      const s = G.host.play.project(v, innerWidth, innerHeight);
      if (s.x > 30 && s.x < innerWidth - 30 && s.y > 160 && s.y < innerHeight - 260) return n.id;
    }
    return null;
  });
  log('第二个', second);
  if (second) {
    await tapPerson(second);
    await sleep(900);
    if (!(await card())) await openCard(second);
    log('第二个的卡', await card());
    const pb = page.locator('.kit-card .kit-btn.pri');
    if (await pb.count()) await pri();
    else await tap(20, 300);
    await until((id) => window.__s7.party().includes(id), second, 35);
    await step(4);
  }
  log('队伍', (await s7()).party, await ev(() => window.__s7.party().map((id) => window.__s7.target(id)?.to)));
  await shot('two-followers');

  // ── 4. 陪温德尔：去他想去的地方，等他坐下，按住动作键陪着 ──
  const tw = await ev(() => window.__s7.target('wendell'));
  log('温德尔想去', tw);
  if (tw?.to) {
    await walkTo(tw.to[0], tw.to[1]);
    await arrive();
  }
  await until(() => window.__s7.follow.get('wendell')?.settled, null, 25);
  await step(1.5);
  const p0 = await prog('wendell');
  await shot('settled');
  const use = page.locator('.pxh-use');
  let held = false;
  if (await use.count()) {
    const bb = await use.first().boundingBox();
    if (bb) {
      await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.mouse.down();
      held = true;
    }
  }
  await sleep(4000);
  await shot('with-him');
  await sleep(2000);
  if (held) await page.mouse.up();
  const p1 = await prog('wendell');
  log('陪着 6 秒涨了', +(p1 - p0).toFixed(3), '动作键', await ev(() => window.__s7.with()));
  await until(() => (window.__s7.state().people.wendell?.done ?? 0) > 0, null, 60);
  log('温德尔做成', (await s7()).people.wendell);
  await shot('wendell-done');

  // 温德尔还要跟（今天还没累）：点他 → 让他回去，看他走回饮料车、拦路架收掉
  await step(2);
  if (await ev(() => window.__s7.party().includes('wendell'))) {
    await tapPerson('wendell');
    await sleep(800);
    log('跟着的卡', await card());
    await shot('follower-card');
    await pressBtn('.kit-card .kit-btn');
  }
  await until(() => !window.__s7.follow.has('wendell'), null, 60);
  log('回到岗位', await ev(() => ({ away: window.__game.game.query('s7.away')('wendell'), signs: window.__s7.signs() })));

  // ── 5. 收盘 ──
  await step(3);
  await game((G) => G.hour(21.95));
  await step(4);
  log('收盘', await game((G) => G.s().lastClose));
  log('声望', await game((G) => G.s().rep));
  await shot('settle');
  await tap(195, 422);
  await sleep(500);

  // ── 6. 第二天：温德尔念叨；好朋友走过来打招呼（把会员的好感先记满，演示用）；日志 ──
  await ev(() => {
    const d = window.__game.host.day;
    d.total = Math.floor(d.total / 24) * 24 + 24 + 8.5;
  });
  await step(3);
  await ev((id) => {
    const s = window.__s7.state().people[id];
    s.full = true;
    s.done = s.goal;
    s.wish = null;
    s.greet = 0;
  }, who);
  await walkTo(46, -14);
  await arrive();
  await until(() => !!window.__game.host.cast.objOf('wendell'), null, 20);
  const wp3 = (await posOf('wendell')) ?? wp2;
  await walkTo(wp3[0] - 1, wp3[1] + 6);
  const gr = await until(() => /昨天/.test(document.querySelector('.pxh-toast')?.innerText ?? ''), null, 30, 0.25);
  log('念叨', gr);
  await sleep(400);
  await shot('next-day-grumble');
  log('念叨过', (await s7()).grumble);
  const met2 = await posOf(who);
  if (met2) {
    await walkTo(met2[0] + 6, met2[1]);
    const g2 = await until(() => window.__s7.follow.list().some((f) => f.mode === 'visit'), null, 30);
    log('打招呼', g2);
    await step(0.8);
    await shot('friend-greets');
  } else log('他今天不在');
  await page.locator('.pxh-btn[data-id="log"]').first().tap().catch(() => {});
  await sleep(600);
  await shot('log');
  log('日志', await game((G) => G.s().log.filter((l) => l.f === 's7').map((l) => `${l.day} ${l.text}`)));
};
