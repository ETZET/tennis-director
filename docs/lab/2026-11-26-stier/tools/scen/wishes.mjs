// S7 试玩脚本（review-3 第三轮：点人 = 圆环，想做的事是他头上的一句）：
//   0. 手指门槛：从开局点一个会员（总监自己走过去）→ 秒数；走开 3 米再按住走回来、按动作键 10 次出他的圆环（有"陪着"）几次；
//      在他跟前连按动作键 30 下，人物卡开了几次（要 0：动作键 = 圆环，人物卡只在圆环里）
//   1. 陪一个人：点她（圆环 + 头上"想看*匹克球*双打"）→ 点"陪着" → 按住走到匹克球场边 → 待着（他回头看你时点他）→ 头上的金环满 →"正想要这个！"
//      数从看见到做完点了几下（要 ≤ 4）
//   2. 点跟着的人 → 圆环里有"让他走"；3. 请客（圆环里）；4. 陪成两件以后，路上的会员认出总监；5. 横屏一张
//   PORT=5325 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/wishes.mjs ~/workspace/tennis-director-refs/stier/people-r3/wishes
// 点按 = playwright touchscreen.tap，按住走 = CDP 真触摸，不传送。跳时间、换题（让脚本稳定地走喷泉那道题）用调试钩子。
import { touchKit } from './_touch.mjs';

export default async (api) => {
  const { page, shot, game, log, sleep } = api;
  const T = touchKit(api);
  await T.sampler();
  const nums = {};
  await game((G) => G.hour(9));
  await sleep(1500);
  await shot('start');

  /** 画面里、离总监近的有名字的会员（能有想做的事的）；still = 站着不动的（排队、坐着：1 秒里挪了不到 0.3 米） */
  const pickMember = async (ex = [], still = false, noDesk = false) => {
    const a = (await pickAll(ex)).filter((x) => !noDesk || x.scene !== 'clubdesk');
    if (!still) return a[0] ?? null;
    await sleep(1000);
    const b = (await pickAll(ex)).filter((x) => !noDesk || x.scene !== 'clubdesk');
    const st = b.filter((x) => a.some((y) => y.id === x.id && Math.hypot(y.x - x.x, y.z - x.z) < 0.3));
    // 站得到他 1.3 米内的（排在柜台后面、坐在喷泉沿上的不挑）
    for (const x of st) if (await T.standNear(x.x, x.z, [0.9, 1.3])) return x;
    return st[0] ?? b[0] ?? null;
  };
  const pickAll = (ex = []) =>
    game((G, ex) => {
      const H = G.host;
      const d = H.director.position;
      const party = window.__s7.party();
      const out = [];
      for (const b of H.cast.bound()) {
        const p = H.cast.person(b.id);
        if (!p || p.tier === 'crowd' || !['member', 'guest', 'parent', 'pro'].includes(p.role) || p.age < 13) continue;
        if (ex.includes(b.id) || party.includes(b.id)) continue;
        const q = b.obj.getWorldPosition(new d.constructor());
        const dd = Math.hypot(q.x - d.x, q.z - d.z);
        q.y += 1.3;
        const s = H.play.project(q, innerWidth, innerHeight);
        if (s.x < 40 || s.x > innerWidth - 40 || s.y < 130 || s.y > innerHeight - 170) continue;
        out.push({ id: b.id, d: dd, x: q.x, z: q.z, scene: b.scene });
      }
      return out.sort((x, y) => x.d - y.d);
    }, ex);
  const tapPerson = async (id, what = 'tap-person') => {
    const h = await T.headOf(id);
    if (!h) return false;
    await T.tapAt(h.x, h.y, what);
    await sleep(450);
    return (await T.ring()).open;
  };
  const posOf = (id) =>
    game((G, id) => {
      const o = G.host.cast.objOf(id) ?? window.__s7.follow.get(id)?.obj;
      if (!o) return null;
      const v = o.getWorldPosition(G.host.director.position.clone());
      return [v.x, v.z];
    }, id);
  const dist = async (id) => {
    const a = await posOf(id);
    const b = await T.pos();
    return a ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 99;
  };

  // ── 0. 手指门槛 ──
  // 广场上坐着的琳（有名字的家长，开局 18 米、在空地上，站着不动）；不在就挑画面里站着不动的会员
  const linh = await game((G) => {
    const o = G.host.cast.objOf('linh');
    if (!o) return null;
    const v = o.getWorldPosition(G.host.director.position.clone());
    return { id: 'linh', x: v.x, z: v.z };
  });
  const m0 = linh ?? (await pickMember([], true));
  // 门槛（入口 10 次、连按 30 下）挑开局附近站着不动的会员（琳坐在喷泉沿上，总监站不到 2 米内）；他走开了就换一个
  // 前台排队的人挤在柜台和栏杆之间，脚本按住走挤不进 2 米内：门槛挑前台以外的
  let g0 = (await pickMember(['linh'], true, true)) ?? (await pickMember(['linh'], true));
  log('会员', m0, '门槛', g0);
  // 从开局按住走到她旁边（路线拐点从导航读，手指一段段按住走；不传送）
  const t0 = Date.now();
  const st0 = (await T.standNear(g0.x, g0.z)) ?? [g0.x, g0.z + 1.5];
  const walked = await T.holdPath(st0[0], st0[1], { tol: 1, maxMs: 60000 });
  nums.gateSec = +((Date.now() - t0) / 1000).toFixed(1);
  const okRing = await tapPerson(g0.id);
  g0 = { ...g0, ...(await posOf(g0.id).then((p) => (p ? { x: p[0], z: p[1] } : {}))) };
  log('开局按住走到他跟前 → 点他', { sec: nums.gateSec, walked, ring: okRing, last: (await T.ring()).last });
  await shot('ring-first');

  // 点人 10 次（主路：点他 = 圆环）：圆环里有"陪着"几次
  let tapRing = 0;
  for (let i = 0; i < 10; i++) {
    const g = (await pickMember(['linh'])) ?? g0;
    await sleep(800);
    const ok = (await tapPerson(g.id)) && (await T.ring()).last.some((x) => x === 's7:with' || x === 's7:back');
    if (ok) tapRing++;
    log(`点人 ${i + 1}`, { who: g.id, ring: (await T.ring()).last, says: await T.says() });
  }
  nums.tapRing = `${tapRing}/10`;

  // 走开 4 米、按住走回来、按动作键（备用）：出她的圆环（对话 + 陪着 / 叫过来）几次
  let entry = 0;
  for (let i = 0; i < 10; i++) {
    let him = await posOf(g0.id);
    if (!him || Math.hypot(him[0] - g0.x, him[1] - g0.z) > 2.5) {
      g0 = (await pickMember(['linh'], true, true)) ?? g0;
      him = [g0.x, g0.z];
    }
    const away = await T.standNear(him[0], him[1], [4, 5]);
    if (away) await T.holdPath(away[0], away[1], { tol: 1.2, maxMs: 12000 });
    const back = (await T.standNear(him[0], him[1], [0.9, 1.2, 1.5])) ?? him;
    await T.holdPath(back[0], back[1], { tol: 0.8, maxMs: 12000 });
    await sleep(400);
    const k = await T.useKey();
    const lb = await T.useLabel();
    if (k) {
      await T.tapAt(k.x, k.y);
      await sleep(400);
    }
    const r = await T.ring();
    const ok = r.open && r.last.some((x) => x === 's7:with' || x === 's7:back') && r.last.includes('talk');
    if (ok) entry++;
    log(`入口 ${i + 1}`, { who: g0.id, label: lb, ring: r.last, ok, d: +(await dist(g0.id)).toFixed(1) });
    if (i === 0) await shot('entry-actionkey-ring');
  }
  nums.entry = `${entry}/10`;
  // 连按动作键 30 下：人物卡开了几次
  const c0 = await T.cardOpens();
  let presses = 0;
  for (let i = 0; i < 200 && presses < 30; i++) {
    const k = await T.useKey();
    if (k) {
      await T.tapAt(k.x, k.y);
      presses++;
    }
    await sleep(220);
  }
  nums.mashCard = (await T.cardOpens()) - c0;
  nums.mashPresses = presses;
  log('连按动作键 30 下', { cardOpens: nums.mashCard, label: await T.useLabel() });

  // 去广场找琳（按住走）
  {
    const st = (await T.standNear(m0.x, m0.z)) ?? [m0.x, m0.z + 1.5];
    await T.holdPath(st[0], st[1], { tol: 1, maxMs: 60000 });
  }

  // ── 1. 陪一个人：点他 → 圆环 + 他头上的一句 → 陪着 → 走到那个地方 → 待着 → 金环满 →"正想要这个！" ──
  // 让她想的是"看匹克球双打"（调试钩子换题：脚本才走得稳；平时题按她的性子挑）
  const who = m0.id;
  await game((G, id) => {
    const s = window.__s7.state().people[id];
    if (s) {
      s.wish = 'pickle';
      s.prog = 0;
      s.today = 0;
      s.cap = 3;
    }
  }, who);
  // 先等别人的圆环自己收起（10 秒没碰就收），免得点她的时候点在别人圆环的盘上
  await T.until(async () => !(await T.ring()).open, 12, 0.5);
  await sleep(500);
  T.taps.begin('陪一个人');
  const r1 = await tapPerson(who);
  await sleep(300);
  const wishLine = (await T.says()).join(' | ');
  log('点他', { ring: (await T.ring()).last, says: wishLine, ok: r1 });
  await shot('ring-wish-bubble');
  const w = await T.ringOpt('s7:with');
  if (w) await T.tapAt(w.x, w.y, 'ring:陪着');
  await sleep(1200);
  log('跟着', await game(() => window.__s7.party()));
  await shot('following-goldring');
  // 按住走到匹克球场边（她那件事的地方），站着等
  const tg = await game((G, id) => window.__s7.target(id), who);
  log('那件事在哪', tg);
  if (tg?.to) await T.holdPath(tg.to[0], tg.to[1], { tol: 1.2, maxMs: 60000 });
  await sleep(2500);
  await shot("at-place");
  let moments = 0;
  const doneAt = await T.until(async () => {
    const m = await game(() => window.__s7.moment());
    if (m && m.id === who && moments < 1) {
      const h = await T.headOf(who);
      if (h) {
        await shot('moment-heart');
        await T.tapAt(h.x, h.y, 'tap:回头看你');
        moments++;
      }
    }
    const s = await game((G, id) => window.__s7.state().people[id], who);
    return s && s.done >= 1 ? s : null;
  }, 120, 0.4);
  await sleep(300);
  await shot('done-want-this');
  const t1 = T.taps.end();
  nums.withTaps = t1.taps;
  log('做成', { done: doneAt?.done, said: (await T.said()).filter((x) => /正想要|够了|想/.test(x)) });

  // ── 2. 跟着的人：圆环里"让他走" ──
  const inParty = (await game(() => window.__s7.party())).includes(who);
  if (inParty) {
    await sleep(3000);
    await tapPerson(who);
    log('点跟着的人', (await T.ring()).last);
    await shot('follower-ring-back');
    const b = await T.ringOpt('s7:back');
    if (b) await T.tapAt(b.x, b.y);
    await sleep(800);
    log('让他走以后', { party: await game(() => window.__s7.party()), says: await T.says() });
  } else log('他做完就回去了（今天够了）', await T.says());

  // ── 3. 请客（圆环里） ──
  const m2 = await pickMember([who]);
  if (m2) {
    await sleep(4200);
    T.taps.begin('请客');
    await tapPerson(m2.id);
    const tr = await T.ringOpt('s7:treat');
    if (tr) await T.tapAt(tr.x, tr.y, 'ring:请客');
    await T.until(async () => (await T.says()).length > 0 && (await dist(m2.id)) < 3.2, 15);
    await sleep(500);
    T.taps.end();
    log('请客', { who: m2.id, says: await T.says() });
    await shot('treat');
  }

  // ── 4. 陪成两件以后：路上的会员认出总监（第二件用钩子记一笔，省一分钟） ──
  await game(
    (G, id) => {
      const s = window.__s7.state();
      s.helped = s.helped ?? [];
      if (s.helped.length < 2) s.helped.unshift({ who: 'hector', wish: 'stadium', day: G.s().clock.day });
    },
    who,
  );
  const desk = await game((G) => G.host.anchor('desk'));
  let recog = null;
  for (const [x, z] of [
    [desk[0] + 6, desk[1] + 1],
    [desk[0] + 2, desk[1] + 4],
    [44, -13],
    [44, 4],
  ]) {
    await T.holdPath(x, z, { tol: 1.5, maxMs: 25000 });
    recog = await T.until(async () => (await T.said()).find((t) => /你就是陪/.test(t)), 8);
    if (recog) break;
  }
  log('路上认出总监', recog);
  await shot('recognized');

  // ── 5. 横屏一张：点一个人，圆环 + 他头上的一句 ──
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(1500);
  const m3 = await pickMember([who]);
  if (m3) {
    await sleep(4200);
    await tapPerson(m3.id);
    await sleep(300);
    log('横屏', { ring: (await T.ring()).last, says: await T.says() });
  }
  await shot('landscape-ring');

  log('总结', { ...nums, said: await T.said() });
};
