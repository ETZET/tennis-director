// S7 试玩脚本（最终版）：
//   1. 点会员 → 人物卡上一行"他为什么想做什么" → 陪他去（吃喝：从远处点地面走到摊前 5 米，摊主递、他接，圈涨）→ 做成（心）
//   2. 远远叫温德尔：13 米外点他一下 = 直接开人物卡（总监不动）→ 叫他过来（举手、"收摊！"、盖布、拦路架，他走着过来）
//   3. 带两个人：两个暖黄进度环、两块引路牌
//   4. 陪温德尔待着：他坐上长椅；他回头看你（头上一颗心）时点他 = 一起鼓掌，圈涨一截；摊前等不到的人走开
//   5. 收盘结算卡（声望一行 + 少做的生意一行）→ 第二天：温德尔念叨、好朋友走过来打招呼、日志
//   PORT=5305 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/wishes.mjs ~/workspace/tennis-director-refs/stier/wishes/round-3
// 点人、点卡上的按钮都是真的点（触屏）；走路用点地面（play.walkTo），等的时间是真实时间（1 秒 = 1 游戏分钟）。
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
  /** 人物卡上 S7 那一行（cast.cardRow）的字；没开卡 = null */
  const card = () =>
    ev(() => [...document.querySelectorAll('.pxc-game')].find((e) => e.offsetParent !== null)?.innerText ?? null);
  const pressBtn = async (sel) => {
    const b = page.locator(sel).first();
    await b.waitFor({ timeout: 5000 });
    const bb = await b.boundingBox();
    await tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  };
  /** S7 那一行的按钮（陪他去 / 叫他过来 / 让他回去） */
  const rowBtn = () => pressBtn('.pxc-game .pxs-big:visible');
  /** 开他的人物卡：点他；第一下是上方那行字（总监走过去），再点一下开卡 */
  const openCard = async (id) => {
    for (let k = 0; k < 4; k++) {
      if (await card()) return true;
      await tapPerson(id);
      await sleep(900);
    }
    return !!(await card());
  };
  const s7 = () => ev(() => JSON.parse(JSON.stringify(window.__s7.state())));
  const prog = (id) => ev((id) => window.__s7.state().people[id]?.prog ?? 0, id);

  await shot('start');
  await game((G) => G.hour(9));
  await step(1.5);

  // ── 1. 点一个会员：人物卡上一行"他为什么想做什么" + 陪他去 ──
  const who = await ev(() => {
    const G = window.__game;
    const c = G.host.cast;
    // 开局前台排队的安东尼奥（reg:84）最稳：在画面里、离得近；不在再挑别人
    const near = window.__s7.near().sort((a, b) => (b.id === 'reg:84') - (a.id === 'reg:84'));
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
  await tapPerson(who);
  await sleep(1200);
  await shot('peek');
  // 演示吃喝：把他的题换成冰柠檬水（温德尔的饮料车）
  await ev((id) => {
    const s = window.__s7.state().people[id];
    if (s) {
      s.wish = 'lemonade';
      s.prog = 0;
    }
  }, who);
  await openCard(who);
  log('卡', await card());
  await shot('card-row');
  await rowBtn();
  await sleep(1500);
  log('跟着', (await s7()).party);
  await shot('following');

  // 从远处点地面走到饮料车前 5 米停下（不走到摊主跟前：喝了他递的东西就算见过面）
  const wp = (await posOf('wendell')) ?? [47.2, -33.45];
  await walkTo(46, -14);
  await arrive();
  await until(() => !!window.__game.host.cast.objOf('wendell'), null, 30);
  const wp2 = (await posOf('wendell')) ?? wp;
  log('温德尔', wp2);
  await walkTo(wp2[0] - 0.5, wp2[1] + 5.2);
  await arrive();
  await step(2);
  await shot('at-stall');
  await until((id) => (window.__s7.state().people[id]?.prog ?? 0) > 0, who, 20);
  await step(1.2);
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
  log('喝了他递的就算见过面', (await s7()).people.wendell?.met);

  // ── 2. 远远叫温德尔：走到 13 米外，点他一下 = 直接开卡（总监不动） ──
  await walkTo(wp2[0] - 3, wp2[1] + 13);
  await arrive();
  await step(1);
  const before = await dirPos();
  await tapPerson('wendell');
  await sleep(1200);
  const after = await dirPos();
  log('点了以后总监动了吗', before, after);
  log('叫他的卡', await card());
  await shot('call-card');
  await rowBtn();
  await step(0.6);
  await shot('calling');
  await step(3);
  await shot('coming-stall-empty');
  log('关门', await ev(() => ({ away: window.__game.game.query('s7.away')('wendell'), signs: window.__s7.signs() })));
  await step(4);
  await shot('walking-over');

  // ── 3. 再带一个广场上的人：两个暖黄的环、两块引路牌 ──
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
    await openCard(second);
    log('第二个的卡', await card());
    if (await page.locator('.pxc-game .pxs-big:visible').count()) await rowBtn();
    await until((id) => window.__s7.party().includes(id), second, 35);
    await step(4);
  }
  log('队伍', (await s7()).party, await ev(() => window.__s7.party().map((id) => window.__s7.target(id)?.to)));
  await shot('two-followers');

  // ── 4. 陪温德尔：去他想去的地方，他坐下；他回头看你（头上一颗心）时点他 = 一起鼓掌 ──
  const tw = await ev(() => window.__s7.target('wendell'));
  log('温德尔想去', tw);
  if (tw?.to) {
    await walkTo(tw.to[0], tw.to[1]);
    await arrive();
  }
  await until(() => window.__s7.follow.get('wendell')?.settled, null, 25);
  await step(1.5);
  await shot('settled');
  for (let k = 0; k < 2; k++) {
    const m = await until(() => window.__s7.moment(), null, 16, 0.25);
    if (!m) break;
    const p0 = await prog(m.id);
    await shot(`moment-${k + 1}`);
    await tapPerson(m.id);
    await sleep(500);
    const p1 = await prog(m.id);
    log('回头看你，点了涨了', m.id, +(p1 - p0).toFixed(3));
    await shot(`together-${k + 1}`);
  }
  await until(() => (window.__s7.state().people.wendell?.done ?? 0) > 0, null, 60);
  log('温德尔做成', (await s7()).people.wendell);
  await shot('wendell-done');

  // 温德尔还要跟（今天还没累）：点他 → 人物卡那一行"让他回去"，看他走回饮料车、拦路架和布收掉
  await step(2);
  if (await ev(() => window.__s7.party().includes('wendell'))) {
    await tapPerson('wendell');
    await sleep(900);
    log('跟着的卡', await card());
    await shot('follower-card');
    await rowBtn();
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
