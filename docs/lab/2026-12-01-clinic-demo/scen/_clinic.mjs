// 门诊游戏流程 demo（INTEG）的场景脚本共用：竖屏 390×844 真触摸（点 = touchscreen.tap，拖 / 按住走 = CDP 的 Input.dispatchTouchEvent）。
// 走路不传送：按住地面往那儿走（_touch.mjs 的 holdTo）；点远处的人 / 东西，总监自己走过去。跳时刻、挑病例、"提前回来"用调试钩子（window.__clinic）。
import { touchKit } from '../../2026-11-26-stier/tools/scen/_touch.mjs';
import { zoneAt } from './_stage.mjs';

export function clinicKit(api) {
  const { page, game, sleep, log, W, H } = api;
  const T = touchKit(api);
  // ── 数"这件事点了几下"（点按、拖各算一下；按住走路不算）：task.begin(名字) … task.end() ──
  const cnt = { task: null, n: 0, how: [] };
  const rows = [];
  const bump = (what) => {
    if (!cnt.task) return;
    cnt.n++;
    cnt.how.push(what);
  };
  const task = {
    begin(name) {
      Object.assign(cnt, { task: name, n: 0, how: [] });
    },
    end() {
      const r = { task: cnt.task, taps: cnt.n, how: cnt.how.slice() };
      if (cnt.task) {
        rows.push(r);
        log('点了几下', r);
      }
      cnt.task = null;
      return r;
    },
    rows,
    bump,
  };
  const tap = async (x, y, what = 'tap') => {
    bump(what);
    await page.touchscreen.tap(x, y);
  };
  const fails = [];
  const check = (ok, what, v) => {
    log(ok ? 'ok  ' : 'FAIL', what, v ?? '');
    if (!ok) fails.push(what);
    return ok;
  };
  /** 在页面里跑 fn(window.__clinic, a) */
  const C = (fn, a) =>
    page.evaluate(
      ([src, x]) => {
        // biome-ignore lint/security/noGlobalEval: 测试脚本
        const f = eval(`(${src})`);
        return f(window.__clinic, x);
      },
      [fn.toString(), a],
    );
  const until = async (fn, ms = 20000, step = 200) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await fn()) return true;
      await sleep(step);
    }
    return false;
  };
  const where = () => game((G) => G.where());
  const stageOpen = () => game((G) => G.stage().open);
  const rect = (sel) =>
    page.evaluate((s) => {
      const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    }, sel);
  // 屏上点得到：避开左上的日钟、右下的三键
  // （左右边上 20 px 不点：屏幕边上有指向屏外的人的 "!" 箭头，点上去是它）
  const onScreen = (p) =>
    p && p.x > 20 && p.x < W - 20 && p.y > 60 && p.y < H - 70 && !(p.x > W - 190 && p.y > H - 140) && !(p.x < 95 && p.y < 130);
  /** 总监在屏幕上哪 */
  const me = () => game((G) => G.host.play.project(G.host.director.position, innerWidth, innerHeight));
  /**
   * 按住走（第 3 轮：真按住，不再让开点得到的东西）：手指按在总监往目标那边、离他 90 px（目标更近就按在目标上，
   * 总监走到手指下面就停，不冲过头），每一下按 300–420 ms（> 250 ms = 是在走路，松手不算点）。
   * 手指照样会停在路上的平板、待建牌、人身上——松手不该开任何东西（noStray 查）。until() 为真就停
   */
  const holdToward = async (x, z, { tol = 0.6, maxMs = 30000, until: stop } = {}) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      if (stop && (await stop())) return true;
      // 走着走着开了一幕（按住被当成了点）：停下，交给 shutStray 记 FAIL
      if (await game((G) => G.stage().open)) return false;
      const p = await T.pos();
      if (Math.hypot(p[0] - x, p[1] - z) < tol) return true;
      const a = await me();
      const b = await T.scr(x, z);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const L = Math.hypot(dx, dy) || 1;
      // 圆环的盘（按在盘上 = 选那一格，不是走路）、右下三键、屏边的指示按不得：方向不变，远近挑一个让得开的
      const discs = await page.evaluate(() =>
        [...document.querySelectorAll('.k2-ring .opt, .pxh-edge:not([hidden])')].map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }),
      );
      let fx = 0;
      let fy = 0;
      for (const r0 of [90, 130, 60, 160, 45]) {
        const r = Math.min(r0, L);
        fx = Math.max(40, Math.min(W - 40, a.x + (dx / L) * r));
        fy = Math.max(60, Math.min(H - 12, a.y + (dy / L) * r));
        if (fx > W - 190 && fy > H - 140) {
          if (Math.abs(dx) > Math.abs(dy)) fy = H - 145;
          else fx = W - 200;
        }
        if (!discs.some((h) => Math.hypot(h.x - fx, h.y - fy) < 40)) break;
      }
      await T.hold(fx, fy, Math.max(300, Math.min(420, Math.hypot(p[0] - x, p[1] - z) * 120)));
    }
    return false;
  };
  /** 沿导航的路一段段按住走过去（绕墙） */
  const walkTo = async (x, z, { tol = 1, maxMs = 45000, until: stop } = {}) => {
    const t0 = Date.now();
    for (let tries = 0; tries < 3; tries++) {
      const p0 = await T.pos();
      const path =
        (await game(
          (G, [ax, az, bx, bz]) => {
            const N = G.host.play.nav;
            for (const r of [0, 0.4, 0.8])
              for (let k = 0; k < (r ? 8 : 1); k++) {
                const an = (k / 8) * Math.PI * 2;
                const q = N.findPath(ax + Math.cos(an) * r, az + Math.sin(an) * r, bx, bz);
                if (q) return q.map((v) => [v[0], v[1]]);
              }
            // 终点在挡路里（躺在床上的人、柜台后面）：走到它旁边能站的地方
            const f = N.nearestFree(bx, bz, 2.5);
            const q = f ? N.findPath(ax, az, f[0], f[1]) : null;
            return q ? q.map((v) => [v[0], v[1]]) : null;
          },
          [p0[0], p0[1], x, z],
        )) ?? [[x, z]];
      let stuck = false;
      for (let i = 0; i < path.length; i++) {
        const last = i === path.length - 1;
        const left = maxMs - (Date.now() - t0);
        if (left <= 0) return false;
        const ok = await holdToward(path[i][0], path[i][1], { tol: last ? tol : 0.35, maxMs: Math.min(left, 6000), until: stop });
        if (stop && (await stop())) return true;
        if (!ok) {
          stuck = true;
          break;
        }
      }
      if (!stuck) return true;
    }
    return false;
  };
  /**
   * 走路时开了一幕 / 特写 = 按住走路被当成了点（第 3 轮：不再悄悄收掉，记 FAIL），收掉接着走
   */
  const shutStray = async (what = '走路') => {
    for (let i = 0; i < 3 && (await game((G) => G.stage().open)); i++) {
      check(false, `${what}时误开了一幕`, await game((G) => G.stage().title));
      const b = await rect('.stg-btns .k2c-x');
      if (b) await page.touchscreen.tap(b.x, b.y);
      await sleep(700);
    }
    const x = await rect('.k2c-shade .k2c-x');
    if (x) {
      check(false, `${what}时误开了一张特写`);
      await page.touchscreen.tap(x.x, x.y);
      await sleep(500);
    }
  };
  /**
   * 点地走（按住走卡在门框上时的后手）：沿导航的路挑屏幕上点得到的最远那一点点一下（点地 = 沿寻路网格走过去），
   * 走停了再点下一段，最多 6 段
   */
  const tapWalk = async (x, z, tol) => {
    for (let k = 0; k < 6; k++) {
      const p = await T.pos();
      if (Math.hypot(p[0] - x, p[1] - z) < tol) return true;
      const path =
        (await game(
          (G, [ax, az, bx, bz]) => {
            const N = G.host.play.nav;
            const f = N.nearestFree(bx, bz, 2.5) ?? [bx, bz];
            const q = N.findPath(ax, az, f[0], f[1]);
            return q ? q.map((v) => [v[0], v[1]]) : null;
          },
          [p[0], p[1], x, z],
        )) ?? [];
      const hot = (await C((c) => c.hot?.() ?? [])) ?? [];
      let pick = null;
      for (let i = path.length - 1; i >= 0; i--) {
        const s = await T.scr(path[i][0], path[i][1]);
        if (onScreen(s) && !hot.some((h) => Math.hypot(h.x - s.x, h.y - s.y) < 50)) {
          pick = s;
          break;
        }
      }
      if (!pick) return false;
      await page.touchscreen.tap(pick.x, pick.y);
      await sleep(400);
      await until(async () => (await game((G) => G.host.play.state().speed)) < 0.05, 12000, 200);
    }
    return false;
  };
  const walkNear = async (name, tol = 2.4) => {
    const t = await C((c, n) => c.target(n), name);
    if (!t) return;
    // 按住走（真按住：每一下 > 250 ms，手指不让开路上的东西）；走路时开了一幕 = FAIL（shutStray 记下来）
    await walkTo(t[0], t[1], { tol, maxMs: 25000 });
    await shutStray();
    // 没走到（按住走卡在门框上）：点地走
    const p1 = await T.pos();
    if (Math.hypot(p1[0] - t[0], p1[1] - t[1]) > tol + 0.5) await tapWalk(t[0], t[1], tol + 0.3);
  };
  /** 点一个人 / 东西（在屏幕外就先走近；点了够不着的，总监自己走过去） */
  const tapName = async (name, what = name) => {
    let walks = 0;
    for (let i = 0; i < 40 && walks < 4; i++) {
      const w = await C((c, n) => c.where(n), name);
      if (onScreen(w) && !w.walking) {
        // 贴着屏幕左右边的东西（室内镜头夹着，器材库东墙那几样常在边上）：站到跟前了、动作键给的正是它 = 按动作键
        if (name.startsWith('clinic:') && (w.x < 60 || w.x > W - 60)) {
          const label = await page.evaluate((n) => window.__clinic.label?.(n) ?? null, name);
          const useLabel = await game((G) => G.host.play.ui().use ?? null);
          const use = label && JSON.stringify(useLabel ?? '').includes(label) ? await rect('.pxh-use:not(.empty)') : null;
          if (use) {
            await tap(use.x, use.y, `${what}（动作键）`);
            return true;
          }
        }
        await tap(w.x, w.y, what);
        return true;
      }
      // 他在走（换房间、从别的图回来）：等他站住
      if (w?.walking || (!w && /^(visit|urgent)/.test(name))) {
        await sleep(700);
        continue;
      }
      // 走到跟前了、但它被日钟 / 三键压着（室内图镜头夹在图边上，北墙边的货架在日钟底下）：按右下的动作键
      //（动作键这一刻给的是不是它：按它的名字对一下，免得按到别的）
      const label = name.startsWith('clinic:')
        ? await page.evaluate((n) => window.__clinic.label?.(n) ?? null, name)
        : null;
      const useLabel = await game((G) => G.host.play.ui().use ?? null);
      if (walks > 0 && label && JSON.stringify(useLabel ?? '').includes(label)) {
        const use = await rect('.pxh-use:not(.empty)');
        if (use) {
          await tap(use.x, use.y, `${what}（动作键）`);
          return true;
        }
      }
      walks++;
      // 病人站在诊室秤上走得到跟前；躺在床上的、站在手术台边的只能走到旁边
      await walkNear(name, name === 'visit' ? 1.6 : /^(urgent|surgeon|dale|ty:)/.test(name) ? 2.4 : 1.0);
    }
    check(false, `点得到 ${name}`, await C((c, n) => c.where(n), name));
    return false;
  };
  /** 圆环里点某一格（data-id） */
  const ring = async (id, what = id) => {
    // 点了远处的人：总监先走过去才出圆环（器材库 → 诊室要绕走廊、楼梯厅、大堂，走 20 多秒）——总监还在走就接着等
    const t0 = Date.now();
    let ok = false;
    while (Date.now() - t0 < 45000) {
      ok = await until(async () => !!(await rect(`.k2-ring .opt[data-id="${id}"]`)), 2000, 150);
      if (ok) break;
      const moving = await game((G) => G.host.play.state().speed > 0.05);
      if (!moving && Date.now() - t0 > 8000) break;
    }
    if (!check(ok, `圆环里有 ${id}`)) return false;
    await sleep(250);
    const r = await rect(`.k2-ring .opt[data-id="${id}"]`);
    await tap(r.x, r.y, what);
    await sleep(350);
    return true;
  };
  const ringIds = () =>
    page.evaluate(() => [...document.querySelectorAll('.k2-ring .opt')].map((e) => e.dataset.id));
  /** 这一幕的 ✕ / ✓ */
  const stageBtn = async (kind = 'x', what = kind) => {
    const b = await rect(kind === 'x' ? '.stg-btns .k2c-x' : '.stg-btns .k2c-ok');
    if (b) await tap(b.x, b.y, what);
    return !!b;
  };
  const closeStage = async () => {
    for (let i = 0; i < 3 && (await stageOpen()); i++) {
      await stageBtn('x');
      await sleep(700);
    }
  };
  const waitStage = (ms = 15000) => until(stageOpen, ms, 150);
  /** 一根手指拖（a → b，分 n 步；mid = 拖到 70% 时调一下，截图用）：算一下 */
  const drag = async (a, b, what = 'drag', mid = null, n = 20) => {
    bump(what);
    await T.send('touchStart', [{ x: a.x, y: a.y, id: 1 }]);
    for (let k = 1; k <= n; k++) {
      await T.send('touchMove', [{ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, id: 1 }]);
      await sleep(18);
      if (k === Math.round(n * 0.7) && mid) await mid();
    }
    await sleep(120);
    await T.send('touchEnd', []);
  };
  const zone = (n) => zoneAt(page, n);
  /** 等今天的钟走到 h 点（调试：跳时刻） */
  const hour = (h) => game((G, x) => G.hour(x), h);
  const clock = () => game((G) => G.s().clock);
  return {
    T,
    C,
    check,
    fails,
    until,
    where,
    stageOpen,
    rect,
    onScreen,
    walkNear,
    tapWalk,
    shutStray,
    walkTo,
    holdToward,
    me,
    tapName,
    ring,
    ringIds,
    stageBtn,
    closeStage,
    waitStage,
    drag,
    tap,
    task,
    zone,
    hour,
    clock,
    log,
    sleep,
  };
}
