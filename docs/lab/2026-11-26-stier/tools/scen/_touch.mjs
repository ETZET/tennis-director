// 人的三条玩法（S3 / S7 / S9，review-3）的试玩脚本共用的手指：
//   点一下 = playwright 的 touchscreen.tap（计数）；按住走 / 拖 = CDP 的 Input.dispatchTouchEvent（真触摸，不传送）。
//   taps.begin(名字) … taps.end() 数这件事从看见到做完点了几下（点按 + 拖各算一下；按住走路不算）。
export function touchKit({ page, game, sleep, log }) {
  let cdp;
  const send = async (type, pts) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  };
  const count = { task: null, n: 0, log: [] };
  const bump = (what) => {
    if (!count.task) return;
    count.n++;
    count.log.push(what);
  };
  const tapAt = async (x, y, what = 'tap') => {
    bump(what);
    await page.touchscreen.tap(x, y);
  };
  /** 按住 (x, y) ms 毫秒（不算"点"） */
  const hold = async (x, y, ms) => {
    await send('touchStart', [{ x, y, id: 1 }]);
    for (let i = 0; i < Math.max(1, Math.floor(ms / 50)); i++) {
      await sleep(50);
      await send('touchMove', [{ x, y, id: 1 }]);
    }
    await send('touchEnd', []);
  };
  /** 一根手指拖一条路（点列）：算一下 */
  const drag = async (pts, steps = 10, what = 'drag') => {
    bump(what);
    await send('touchStart', [{ x: pts[0][0], y: pts[0][1], id: 1 }]);
    for (let i = 1; i < pts.length; i++)
      for (let k = 1; k <= steps; k++) {
        const x = pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / steps;
        const y = pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / steps;
        await send('touchMove', [{ x, y, id: 1 }]);
        await sleep(16);
      }
    await send('touchEnd', []);
  };
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  const scr = (x, z, y = 0) =>
    game(
      (G, [x, y, z]) => G.host.play.project(new G.host.director.position.constructor(x, y, z), innerWidth, innerHeight),
      [x, y, z],
    );
  /** 按住地面往 (x, z) 走（每 0.4 秒重新投影手指的位置）；until() 为真就停；返回到没到 */
  const holdTo = async (x, z, { tol = 1, maxMs = 30000, until } = {}) => {
    const t0 = Date.now();
    const W = await page.evaluate(() => [innerWidth, innerHeight]);
    while (Date.now() - t0 < maxMs) {
      if (until && (await until())) return true;
      const p = await pos();
      if (Math.hypot(p[0] - x, p[1] - z) < tol) return true;
      const s = await scr(x, z);
      let cx = Math.max(30, Math.min(W[0] - 30, s.x));
      let cy = Math.max(110, Math.min(W[1] - 150, s.y));
      // 圆环开着：手指别按在圆环的盘上（按住在盘上松手 = 选那一格），往同一个方向挪到圆环外面再按（手指按在哪个方向就往哪走）
      const discs = await page.evaluate(() =>
        [...document.querySelectorAll('.k2-ring .opt')].map((e) => {
          const r = e.getBoundingClientRect();
          return [r.x + r.width / 2, r.y + r.height / 2];
        }),
      );
      if (discs.some(([dx, dy]) => Math.hypot(dx - cx, dy - cy) < 48)) {
        const me = await game((G) => {
          const p = G.host.director.position;
          return G.host.play.project(p, innerWidth, innerHeight);
        });
        const ux = cx - me.x;
        const uy = cy - me.y;
        const l = Math.hypot(ux, uy) || 1;
        cx = Math.max(30, Math.min(W[0] - 30, cx + (ux / l) * 110));
        cy = Math.max(110, Math.min(W[1] - 150, cy + (uy / l) * 110));
      }
      // 近了按短一点（总监跑得快，按久了会冲过头）
      const d = Math.hypot(p[0] - x, p[1] - z);
      await hold(cx, cy, Math.max(60, Math.min(400, d * 110)));
    }
    return false;
  };
  /**
   * 按住走一段长路：路线的拐点从导航里读（只读，算路），手指一段一段按住走过去（按住走是直着走的，绕不过墙）。
   * 不传送；返回到没到
   */
  const holdPath = async (x, z, { tol = 1, maxMs = 60000, until } = {}) => {
    const t0 = Date.now();
    const plan = async () => {
      const p0 = await pos();
      return game(
        (G, [ax, az, bx, bz]) => {
          const N = G.host.play.nav;
          // 起点卡在挡路的边上时：从身边能站的点算
          for (const r of [0, 0.4, 0.8]) {
            for (let k = 0; k < (r ? 8 : 1); k++) {
              const a = (k / 8) * Math.PI * 2;
              const p = N.findPath(ax + Math.cos(a) * r, az + Math.sin(a) * r, bx, bz);
              if (p) return p.map((q) => [q[0], q[1]]);
            }
          }
          return null;
        },
        [p0[0], p0[1], x, z],
      );
    };
    // 走不动（某个拐点 8 秒没到）就从现在的位置重新算路，最多 8 次
    for (let tries = 0; tries < 8; tries++) {
      const path = (await plan()) ?? [[x, z]];
      let stuck = false;
      for (let i = 0; i < path.length; i++) {
        const last = i === path.length - 1;
        const left = maxMs - (Date.now() - t0);
        if (left <= 0) return false;
        const ok = await holdTo(path[i][0], path[i][1], { tol: last ? tol : 0.9, maxMs: Math.min(left, 8000), until });
        if (until && ok && (await until())) return true;
        if (!ok) {
          stuck = true;
          break;
        }
      }
      if (!stuck) break;
    }
    const p = await pos();
    return Math.hypot(p[0] - x, p[1] - z) < tol + 0.5;
  };
  /** 点地面走（点在哪走到哪，总监自己绕路）：目标在画面外就点画面边上朝它的那一点，一下一下点过去；不算"点了几下" */
  const tapWalk = async (x, z, { tol = 1.5, maxMs = 90000 } = {}) => {
    const t0 = Date.now();
    const W = await page.evaluate(() => [innerWidth, innerHeight]);
    while (Date.now() - t0 < maxMs) {
      const p = await pos();
      if (Math.hypot(p[0] - x, p[1] - z) < tol) return true;
      const s = await scr(x, z);
      const me = await scr(p[0], p[1]);
      let cx = s.x;
      let cy = s.y;
      const inside = cx > 40 && cx < W[0] - 40 && cy > 130 && cy < W[1] - 170;
      if (!inside) {
        const dx = s.x - me.x;
        const dy = s.y - me.y;
        const k = Math.min((W[0] / 2 - 50) / Math.max(1e-3, Math.abs(dx)), (W[1] / 2 - 180) / Math.max(1e-3, Math.abs(dy)));
        cx = me.x + dx * k;
        cy = me.y + dy * k;
      }
      await page.touchscreen.tap(cx, cy);
      await sleep(inside ? 2500 : 1800);
    }
    return false;
  };
  /** 站到某个世界点旁边能站、走得到的地方（r 米一圈里挑路最短的）：返回 [x, z] */
  const standNear = (x, z, rs = [1.4, 2, 2.6]) =>
    game(
      (G, [x, z, rs]) => {
        const P = G.host.play;
        const d = G.host.director.position;
        let best = null;
        for (const r of rs) {
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            const cx = x + Math.cos(a) * r;
            const cz = z + Math.sin(a) * r;
            if (P.nav.standAt(cx, cz) === null) continue;
            const p = P.nav.findPath(d.x, d.z, cx, cz);
            if (!p) continue;
            let L = 0;
            let px = d.x;
            let pz = d.z;
            for (const q of p) {
              L += Math.hypot(q[0] - px, q[1] - pz);
              px = q[0];
              pz = q[1];
            }
            if (!best || L < best.L) best = { L, x: cx, z: cz };
          }
          if (best) break;
        }
        return best ? [best.x, best.z] : null;
      },
      [x, z, rs],
    );
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().width > 0);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    }, sel);
  /** 演员表里的人头顶（y + 1.3）在屏幕上的位置；不在 = null */
  const headOf = (id) =>
    game((G, id) => {
      const o = G.host.cast.objOf(id) ?? window.__s7?.follow.get(id)?.obj;
      if (!o) return null;
      const q = o.getWorldPosition(new G.host.director.position.constructor());
      q.y += 1.3;
      const s = G.host.play.project(q, innerWidth, innerHeight);
      return { x: Math.round(s.x), y: Math.round(s.y) };
    }, id);
  const objHead = (fn, arg) =>
    game(
      (G, [src, a]) => {
        // biome-ignore lint/security/noGlobalEval: 测试脚本
        const o = eval(`(${src})`)(G, a);
        if (!o) return null;
        const q = o.getWorldPosition(new G.host.director.position.constructor());
        q.y += 1.3;
        const s = G.host.play.project(q, innerWidth, innerHeight);
        return { x: Math.round(s.x), y: Math.round(s.y) };
      },
      [fn.toString(), arg],
    );
  const ring = () => game((G) => G.integ2().ring);
  /** 圆环里某一格（data-id）的位置 */
  const ringOpt = (id) => rect(`.k2-ring .opt[data-id="${id}"]`);
  const says = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.k2-say')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.innerText),
    );
  /** 页面里的采样器：一直记着冒过的话（一句只记一次）、人物卡开了几次 */
  const sampler = () =>
    page.evaluate(() => {
      if (window.__r3) return;
      const W = (window.__r3 = { said: [], cardOpens: 0, cardWas: false });
      setInterval(() => {
        for (const e of document.querySelectorAll('.k2-say')) {
          const t = e.innerText;
          if (t && !W.said.includes(t)) W.said.push(t);
        }
        const c = document.querySelector('.pxs-card');
        const open = !!c && !c.closest('[hidden]');
        if (open && !W.cardWas) W.cardOpens++;
        W.cardWas = open;
      }, 100);
    });
  const said = () => page.evaluate(() => window.__r3?.said ?? []);
  const cardOpens = () => page.evaluate(() => window.__r3?.cardOpens ?? 0);
  const useKey = () => rect('.pxh-use:not(.empty)');
  const useLabel = () => game((G) => G.host.play.ui().use);
  const skipTo = (h) =>
    game((G, h) => {
      const D = G.host.day;
      const d0 = Math.floor(D.total / 24);
      const target = d0 * 24 + h;
      let t = D.total;
      while (t < target - 1e-6) {
        t = Math.min(target, t + 0.25);
        D.total = t;
        const dd = Math.floor(t / 24) + 1;
        G.game.setClock(dd, (t - (dd - 1) * 24) * 60);
      }
    }, h);
  const until = async (fn, sec, every = 0.25) => {
    for (let t = 0; t < sec; t += every) {
      const v = await fn();
      if (v) return v;
      await sleep(every * 1000);
    }
    return null;
  };
  const taps = {
    begin(name) {
      count.task = name;
      count.n = 0;
      count.log = [];
    },
    end() {
      const r = { task: count.task, taps: count.n, how: count.log.slice() };
      log('点了几下', r);
      count.task = null;
      return r;
    },
  };
  return {
    send,
    tapAt,
    hold,
    drag,
    pos,
    scr,
    holdTo,
    holdPath,
    tapWalk,
    standNear,
    rect,
    headOf,
    objHead,
    ring,
    ringOpt,
    says,
    sampler,
    said,
    cardOpens,
    useKey,
    useLabel,
    skipTo,
    until,
    taps,
  };
}
