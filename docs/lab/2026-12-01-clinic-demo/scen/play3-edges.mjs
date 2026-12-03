// 第 3 轮（PLAY-3）：横屏镜头上沿、屏边 "!" 不叠、圆环不压总监、空动作键藏掉。竖屏、横屏都跑（W=844 H=390 = 横屏）：
//   PORT=5437 W=844 H=390 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/play3-edges.mjs \
//     ~/workspace/tennis-director-refs/clinic-demo/play3/land "http://localhost:5437/clubvista.html?gamereset=1"
import { clinicKit } from './_clinic.mjs';

export default async (api) => {
  const { page, shot, game, log, sleep, W, H } = api;
  const K = clinicKit(api);
  const { C, check, until, tapName, ring } = K;
  const land = W > H;
  await page.waitForFunction(() => !!window.__clinic, null, { timeout: 60000 });
  await sleep(1500);
  await game((G) => {
    G.host.day.speed = 20;
  });
  await C((c) => c.calm());
  const named = await C((c) => c.pool().filter((id) => !id.includes(':')));
  await K.hour(9.0);
  await sleep(600);
  // ── 空的动作键：没活时整个藏掉（框也不画） ──
  {
    const r = await page.evaluate(() => {
      const b = document.querySelector('.pxh-use');
      if (!b) return null;
      const plate = b.querySelector('.pxh-plate');
      return {
        empty: b.classList.contains('empty'),
        vis: plate ? getComputedStyle(plate).visibility : null,
        pe: getComputedStyle(b).pointerEvents,
      };
    });
    log('动作键', r);
    if (r?.empty) check(r.vis === 'hidden', '没活时动作键的框藏掉了', r);
  }
  // ── 一位进门站上体重秤：横屏时他和他头上的 "!" 不压在日钟、钱底下，点得着 ──
  await C((c, w) => c.spawn(w, 'overheat'), named[0]);
  await until(async () => {
    const w = await C((c) => c.where('visit'));
    return !!w && !w.walking;
  }, 30000);
  // ── 点他：圆环别压总监草帽 ──
  await tapName('visit', '点他');
  await until(async () => !!(await K.rect('.k2-ring .opt')), 20000, 150);
  await sleep(600);
  const ov = await page.evaluate(() => {
    const G = window.__game;
    const d = G.host.director.position.clone();
    d.y += 1.6;
    const h = G.host.play.project(d, innerWidth, innerHeight);
    return {
      hat: h,
      discs: [...document.querySelectorAll('.k2-ring .opt')].map((e) => {
        const r = e.getBoundingClientRect();
        return { id: e.dataset.id, x: r.x + r.width / 2, y: r.y + r.height / 2, d: Math.hypot(r.x + r.width / 2 - h.x, r.y + r.height / 2 - h.y) };
      }),
    };
  });
  log('圆环和总监', ov);
  await shot('ring');
  // 横屏：他和他头上的 "!" 在顶上的日钟 / 钱下面（点他的时候镜头往北偏，人站在北墙边也不顶到屏幕上沿）
  const head = await page.evaluate(() => {
    const G = window.__game;
    const s = G.host.game.st('clinic');
    const o = G.host.scene.getObjectByName(`clinic:${s.visit.who}`);
    const v = o.getWorldPosition(G.host.director.position.clone());
    v.y += 2.4;
    return G.host.play.project(v, innerWidth, innerHeight);
  });
  log('他头上', head);
  check(head.y > (land ? 60 : 110), `${land ? '横屏' : '竖屏'}：他头上的 "!" 在屏幕里、不顶到上沿`, head);
  const near = ov.discs.filter((d) => d.d < 52);
  check(!near.length, '圆环的盘不压总监草帽', near);
  await ring('talk', '对话');
  await sleep(500);
  await game((G) => G.host.kit2.ringClose());
  await sleep(300);
  // ── 屏边 "!"：在看的那位 + 急的，同一边的合成一块（写几个），不叠 ──
  await C((c, w) => c.urgent(w), named[5]);
  await sleep(800);
  // 走到器材库最西边（离诊室、理疗室都远：两个 "!" 都在屏幕外同一边）
  // （这一段只看屏边的画法：调试传送到一处，在看的那位和急的那位都在屏幕外、同一边——竖屏到楼的西头，横屏到正门里面）
  const fd = await C((c) => c.at('clinic:door-front'));
  const to = land ? [fd[0], fd[1] - 1.2] : [1.2, 15];
  await game((G, p) => {
    const N = G.host.play.nav;
    const f = N.nearestFree(p[0], p[1], 3) ?? p;
    G.host.play.teleport(f[0], f[1]);
  }, to);
  await sleep(1500);
  const edges = await page.evaluate(() =>
    [...document.querySelectorAll('.pxh-edge')]
      .filter((e) => !e.hidden && e.getBoundingClientRect().width > 0)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { dir: e.dataset.dir, n: e.dataset.n ?? '1', x0: r.x, y0: r.y, x1: r.right, y1: r.bottom };
      }),
  );
  const att = await game((G) => G.integ().attention);
  log('屏边', edges, att);
  await shot('edges');
  let overlap = false;
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i];
      const b = edges[j];
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) overlap = true;
    }
  check(!overlap, '屏边的 "!" 不叠', edges);
  const dirs = edges.map((e) => e.dir);
  check(new Set(dirs).size === dirs.length, '同一边只有一块（多个的合起来写个数）', edges);
  check(edges.length === 1 && edges[0].n === '2', '这一回两个都在同一边：合成一块写"2"', edges);
  // 带 hidden 属性的东西真的藏掉了（页面的 canvas { display:block } 盖不过）
  const shown = await page.evaluate(() =>
    [...document.querySelectorAll('[hidden]')]
      .filter((e) => getComputedStyle(e).display !== 'none')
      .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`),
  );
  check(!shown.length, '带 hidden 的界面元素都藏掉了', shown);
  log('FAIL', K.fails);
};
