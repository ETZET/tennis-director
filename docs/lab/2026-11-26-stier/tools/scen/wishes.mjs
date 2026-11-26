// S7 试玩脚本：问到一件想做的事 → 带着他去 → 黄圈涨 → 做完好感涨 → 远远叫一个摊主离岗（摊位关门、排队的人抱怨）→ 收盘结算 → 第二天。
//   PORT=5305 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/wishes.mjs ~/workspace/tennis-director-refs/stier/wishes/round-N
// 点人、点卡上的按钮都是真的点（触屏）；走路用 play.walkTo（等于点地面走过去），等的时间是真实时间（1 秒 = 1 游戏分钟）。
export default async ({ page, shot, tap, game, step, log, sleep }) => {
  const ev = (fn, arg) => page.evaluate(fn, arg);
  /** 一个人头顶在屏幕上的位置（CSS 像素） */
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
  const until = async (fn, arg, sec, every = 0.5) => {
    for (let t = 0; t < sec; t += every) {
      const v = await ev(fn, arg);
      if (v) return v;
      await sleep(every * 1000);
    }
    return null;
  };
  const pri = async () => {
    const b = page.locator('.kit-card .kit-btn.pri');
    await b.waitFor({ timeout: 4000 });
    const bb = await b.boundingBox();
    await tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  };
  const s7 = () => ev(() => JSON.parse(JSON.stringify(window.__s7.state())));
  const card = () => ev(() => document.querySelector('.kit-card')?.innerText ?? null);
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
      await tapPerson(id);
      await sleep(900);
    }
    return !!(await card());
  };

  await shot('start');
  await game((G) => G.hour(9));
  await step(1.5);

  // ── 1. 点一个会员：他说想干什么 ──
  const who = await ev(() => {
    const G = window.__game;
    const c = G.host.cast;
    for (const n of window.__s7.near()) {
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
  await shot('peek-wish');
  // 再点他一次（或点上方那行字）→ 卡
  await openCard(who);
  log('卡', await card());
  await shot('wish-card');
  await pri();
  await sleep(1500);
  log('跟着', (await s7()).party);
  await shot('following');

  // ── 2. 带他去：往他想去的地方走，圈涨 ──
  const tgt = await ev((id) => window.__s7.target(id), who);
  log('去', tgt);
  if (tgt?.to) log('走', await walkTo(tgt.to[0], tgt.to[1]));
  await until(
    (id) => {
      const s = window.__s7.state().people[id];
      return s && (s.prog > 0.25 || s.done > 0);
    },
    who,
    90,
  );
  await step(4);
  log('圈', (await s7()).people[who]);
  await shot('ring-filling');
  const done = await until(
    (id) => {
      const s = window.__s7.state().people[id];
      return s && s.done > 0 ? s : null;
    },
    who,
    90,
  );
  log('做成', done, '好感', await ev((id) => window.__game.host.cast.favor(id), who));
  await sleep(300);
  await shot('wish-done');
  await step(3);
  await shot('next-or-tired');

  // ── 3. 远远叫广场饮料车的温德尔：先去见一面，再走开叫他 ──
  await walkTo(44, -14);
  await until(() => !!window.__game.host.cast.objOf('wendell'), null, 60);
  const wpos = await ev(() => {
    const o = window.__game.host.cast.objOf('wendell');
    const v = o.getWorldPosition(o.position.clone());
    return [v.x, v.z];
  });
  log('温德尔', wpos);
  await walkTo(wpos[0], wpos[1] + 1.6);
  await until(() => window.__s7.state().people.wendell?.met, null, 40);
  await tapPerson('wendell');
  await sleep(1200);
  await shot('wendell-met');
  // 走开 10 米
  await walkTo(wpos[0] - 2, wpos[1] + 11);
  await until(() => !window.__game.host.play.pathLeft(), null, 20);
  await step(1);
  await tapPerson('wendell');
  await sleep(900);
  await openCard('wendell');
  log('叫他的卡', await card());
  await shot('call-card');
  await pri();
  await step(1.2);
  await shot('calling');
  await step(5);
  log('关门', await ev(() => ({ away: window.__game.game.query('s7.away')('wendell'), signs: window.__s7.signs() })));
  await shot('stall-closed');
  // 回头看看饮料车：牌子、抱怨
  await walkTo(wpos[0] + 2.5, wpos[1] + 4);
  await step(7);
  await shot('queue-complains');

  // ── 4. 点跟着的温德尔：让他回去（看他走回去、牌子收掉）──
  await step(20);
  await tapPerson('wendell');
  await sleep(800);
  log('跟着的卡', await card());
  await shot('follower-card');
  const back = page.locator('.kit-card .kit-btn');
  await back.first().waitFor({ timeout: 3000 });
  const bb = await back.first().boundingBox();
  await tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await until(() => !window.__s7.follow.has('wendell'), null, 40);
  log('回到岗位', await ev(() => ({ away: window.__game.game.query('s7.away')('wendell'), signs: window.__s7.signs() })));
  await shot('wendell-back');

  // ── 5. 收盘：结算卡上有关门的一行 ──
  await game((G) => G.hour(21.95));
  await step(4);
  log('收盘', await game((G) => G.s().lastClose));
  log('声望', await game((G) => G.s().rep));
  await shot('settle');
  await tap(195, 422);
  await sleep(500);

  // ── 6. 第二天：好朋友走过来打招呼（把会员的好感先记满，演示用），圈接着涨的题、日志 ──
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
  await walkTo(...(await ev(() => [window.__game.host.director.position.x + 3, window.__game.host.director.position.z])));
  // 找到他（今天他还在不在？不在就跳过）
  const met2 = await until(
    (id) => {
      const o = window.__game.host.cast.objOf(id);
      return o ? 1 : 0;
    },
    who,
    3,
  );
  if (met2) {
    const p = await ev((id) => {
      const o = window.__game.host.cast.objOf(id);
      const v = o.getWorldPosition(o.position.clone());
      return [v.x, v.z];
    }, who);
    await walkTo(p[0] + 6, p[1]);
    const g2 = await until(() => window.__s7.follow.list().some((f) => f.mode === 'visit'), null, 30);
    log('打招呼', g2);
    await step(2.5);
    await shot('friend-greets');
  } else log('他今天不在');
  await page.locator('.pxh-btn[data-id="log"]').first().tap().catch(() => {});
  await sleep(600);
  await shot('log');
  log('日志', await game((G) => G.s().log.filter((l) => l.f === 's7').map((l) => `${l.day} ${l.text}`)));
};
