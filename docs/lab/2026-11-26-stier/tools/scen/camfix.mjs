// CAMFIX（2026-11-29，镜头默认 7 米以后的两个毛病）的验收脚本：clubvista.html（clubgame），手机竖屏 390×844。
//   十二张图（含会所三层、餐车院子）：每个出口里面一点（出口半径 + 2 米）站一下、图的四条边（能走的最靠边的一点）各站一下，量：
//     · 同屏出口小箭头（.pxh-way 没藏的）≤ 2；
//     · 画面里纯黑像素（r、g、b 都 ≤ 24，界面藏起来只量画布）占比 ≈ 0（12 点，夜里不量）。
//   再拉远（host.camera 17.5）在每张图的第一个出口边站一下：箭头照旧（9 米以内的都出，只记数）。
//   最后一张：来访的 "!" 和他的一句话同时在头上 —— 两个框不叠。
// 站位用 play.teleport（不走路），换图用 vista.enter（不转场）。截图：每个站位一张带界面的（看）；量黑用不带界面的那张（不存）。
// 跑：DSF=1 PORT=5350 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/camfix.mjs \
//       ~/workspace/tennis-director-refs/stier/camfix/run "http://localhost:5350/clubvista.html?gamereset=1&gamesave=0&hour=12&hint=0"
import { PNG } from '../../../2026-11-07-3d-pixel/tools/lib.mjs';

export default async ({ page, shot, game, log, sleep }) => {
  const fails = [];
  const check = (ok, what, v) => {
    log(ok ? 'ok  ' : 'FAIL', what, v ?? '');
    if (!ok) fails.push(what);
  };
  await page.addStyleTag({ content: 'body.cf-bare > :not(#c) { visibility: hidden !important; }' });
  /** 画布上纯黑的占比（界面藏起来截一张） */
  const blackRatio = async () => {
    await page.evaluate(() => document.body.classList.add('cf-bare'));
    const buf = await page.screenshot();
    await page.evaluate(() => document.body.classList.remove('cf-bare'));
    const im = PNG.sync.read(buf);
    let n = 0;
    const N = im.width * im.height;
    for (let k = 0; k < N * 4; k += 4) if (im.data[k] <= 24 && im.data[k + 1] <= 24 && im.data[k + 2] <= 24) n++;
    return n / N;
  };
  const arrows = () =>
    page.evaluate(() => [...document.querySelectorAll('.pxh-way')].filter((e) => !e.hidden && e.offsetWidth).length);
  /** 每张图：出口里面一点、四条边上能走的最靠边的一点（本图坐标） */
  const plan = await game((G) =>
    G.vista.built.map((b) => {
      const nav = G.host.play.nav;
      const ok = (x, z) => nav.clearAt(x + b.ox, z) !== null && !nav.hitsBlocked(x + b.ox, z, nav.body);
      const ents = Object.values(b.def.entries);
      const spots = [];
      for (const ex of b.def.exits) {
        // 通到小镇的口（换世界）不站：站过去会坐车走
        if (!G.vista.built.some((m) => m.def.id === ex.to)) continue;
        let best = null;
        let bd = Number.POSITIVE_INFINITY;
        for (const e of ents) {
          const d = Math.hypot(e.at[0] - ex.at[0], e.at[1] - ex.at[1]);
          if (d < bd && d > 0.5) {
            bd = d;
            best = e.at;
          }
        }
        const u = best ? [(best[0] - ex.at[0]) / bd, (best[1] - ex.at[1]) / bd] : [0, 0];
        const k = ex.r + 2;
        spots.push({ kind: `exit>${ex.to}`, at: [ex.at[0] + u[0] * k, ex.at[1] + u[1] * k] });
      }
      return { id: b.def.id, spots, interior: !!b.def.interior, W: b.def.W, D: b.def.D, view: b.def.view ?? null };
    }),
  );
  // 四条边：要先换到那张图（导航是当前图的），再扫
  const edgesOf = (id) =>
    game((G, id) => {
      const b = G.vista.built.find((m) => m.def.id === id);
      const nav = G.host.play.nav;
      // 出口的圈（+ 1.5 米）里不站：站进去就换图 / 换世界了
      const ok = (x, z) =>
        nav.clearAt(x + b.ox, z) !== null &&
        !nav.hitsBlocked(x + b.ox, z, nav.body) &&
        !b.def.exits.some((ex) => Math.hypot(x - ex.at[0], z - ex.at[1]) < ex.r + 1.5);
      const v = b.def.view ?? { x0: 0, x1: b.def.W, z0: 0, z1: b.def.D };
      let w = null;
      let e = null;
      let n = null;
      let s = null;
      for (let z = v.z0; z <= v.z1; z += 0.5)
        for (let x = v.x0; x <= v.x1; x += 0.5) {
          if (!ok(x, z)) continue;
          if (!w || x < w[0]) w = [x, z];
          if (!e || x > e[0]) e = [x, z];
          if (!n || z < n[1]) n = [x, z];
          if (!s || z > s[1]) s = [x, z];
        }
      return [
        { kind: 'edge-w', at: w },
        { kind: 'edge-e', at: e },
        { kind: 'edge-n', at: n },
        { kind: 'edge-s', at: s },
      ].filter((p) => p.at);
    }, id);
  const stand = (id, at) =>
    game(
      (G, [id, at]) => {
        if (G.vista.cur() !== id) G.vista.enter(id, Object.keys(G.vista.built.find((b) => b.def.id === id).def.entries)[0]);
        const b = G.vista.curMap();
        G.host.play.teleport(at[0] + b.ox, at[1]);
      },
      [id, at],
    );
  const rows = [];
  let maxArrows = 0;
  let maxBlack = 0;
  // CF_ONLY=visit：只跑最后的来访那一段（调试）
  const only = process.env.CF_ONLY;
  for (const m of only === 'visit' ? [] : plan) {
    await stand(m.id, m.spots[0]?.at ?? [m.W / 2, m.D / 2]);
    await sleep(300);
    const spots = [...m.spots, ...(await edgesOf(m.id))];
    for (const sp of spots) {
      await stand(m.id, sp.at);
      await sleep(700);
      const wd = await game((G) => G.world());
      if (wd !== 'vista') {
        log('FAIL 跑出分图了', { map: m.id, at: sp.kind, world: wd });
        fails.push(`跑出分图 ${m.id} ${sp.kind}`);
        break;
      }
      const a = await arrows();
      const k = await blackRatio();
      maxArrows = Math.max(maxArrows, a);
      maxBlack = Math.max(maxBlack, k);
      const row = { map: m.id, at: sp.kind, arrows: a, black: +(k * 100).toFixed(2) };
      rows.push(row);
      log('站', row);
      await shot(`${m.id}-${sp.kind.replace('>', '-')}`);
    }
  }
  check(maxArrows <= 2, '同屏出口箭头 ≤ 2（7 米）', maxArrows);
  check(maxBlack < 0.001, '画面里纯黑 ≈ 0（12 点，< 0.1%）', `${(maxBlack * 100).toFixed(3)}%`);
  const bad = rows.filter((r) => r.arrows > 2 || r.black >= 0.1);
  if (bad.length) log('超的', bad);

  // ── 拉远：照旧（9 米以内都出），只记数 ──
  const far = [];
  await game((G) => G.host.camera(17.5, 'camfix'));
  for (const m of only === 'visit' ? [] : plan) {
    if (!m.spots[0]) continue;
    await stand(m.id, m.spots[0].at);
    await sleep(900);
    far.push([m.id, await arrows()]);
  }
  log('拉远 17.5 米时的箭头数', far);
  await shot('far-last');
  await game((G) => G.host.camera(null, 'camfix'));
  await sleep(900);

  // ── 来访的 "!" + 他的一句：不叠 ──
  const nearPerson = () =>
    game((G) => {
      const d = G.host.director.position;
      let best = null;
      for (const b of G.host.cast.bound()) {
        const q = b.obj.getWorldPosition(new d.constructor());
        const dd = Math.hypot(q.x - d.x, q.z - d.z);
        const s = G.host.play.project(new d.constructor(q.x, q.y + 1.3, q.z), innerWidth, innerHeight);
        if (s.x < 60 || s.x > innerWidth - 60 || s.y < 180 || s.y > innerHeight - 160) continue;
        if (!best || dd < best.d) best = { id: b.id, d: dd };
      }
      return best;
    });
  await stand('arrive', [19.6, 14.5]);
  let who = null;
  for (let k = 0; k < 10 && !who; k++) {
    await sleep(600);
    who = await nearPerson();
    // 柜台一带这会儿没人：站到图上随便一个人南边 3 米
    if (!who && k === 4)
      await game((G) => {
        const b = G.host.cast.bound().find((x) => x.obj.visible);
        if (!b) return;
        const q = b.obj.getWorldPosition(new G.host.director.position.constructor());
        const nav = G.host.play.nav;
        const p = nav.nearestFree(q.x, q.z + 3, 3) ?? [q.x, q.z + 3];
        G.host.play.teleport(p[0], p[1]);
      });
  }
  log('来访的人', who, await game((G) => G.host.cast.bound().length));
  if (who) {
    await game(
      (G, id) =>
        G.host.visits.push({ id: 'camfix:visit', who: id, f: 'core', icon: '!', expires: 120, open: () => {} }),
      who.id,
    );
    await sleep(1500);
    await game((G, id) => G.host.say(id, '总监，有空吗？', 'ask', { sec: 8 }), who.id);
    await sleep(700);
    const boxes = await page.evaluate(() => {
      const r = (e) => {
        const b = e.getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      };
      const say = [...document.querySelectorAll('.k2-say')].map((e) => r(e.firstElementChild ?? e));
      const sign = [...document.querySelectorAll('.pxh-job')].filter((e) => !e.hidden).map((e) => r(e));
      return { say, sign };
    });
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const overlap = boxes.say.some((s) => boxes.sign.some((g) => hit(s, g)));
    check(boxes.say.length >= 1 && boxes.sign.length >= 1 && !overlap, '来访 "!" 和他的一句不叠', boxes);
    await shot('visit-say');
  } else check(false, '来访 "!" 和他的一句不叠：附近没找到人', null);

  log('不过的', fails);
};
