// JOBS-B（服务岗位：前台、餐车；匹克球、代客关着）的试玩脚本（第 3 版）：
//   PORT=5303 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-service.mjs ~/workspace/tennis-director-refs/stier/jobs-service/round-3
// 第 1 天：
//   finger  手指门槛（review-2 第二节第 2 条）：开局位置出发，CDP 真触摸按住走到前台站位（不传送），站位上点动作键、连按 30 下数人物卡；
//           然后这一波用手指干完：看柜台前那位的样子（冒汗 = 毛巾、空水瓶 = 水、背着球拍 = 只签到），拿对东西递过去，台面没了去毛巾车 / 水站补。
//   food    午饭餐车：机器人看客人头上的泡（热 / 冷）去对的窗口取、端过去
//   unlock  熟练到第 3 档：场景里多出来的东西
//   eve     傍晚前台：故意"乱干"（只按签到、不递东西）→ ★；结果卡上点"教一个人"
// 收盘：点掉收盘卡，钟一格格走到第 2 天 7:00（不直接改 day.total）。
// 第 2 天：
//   day2    员工在柜台里干（只签到，干得粗）的截图 → 昨天 ★ 那位客人站在柜台南边等，点他（真触摸）开卡说那一句 →
//           总监按住走进柜台 = 接手，这一波认真干完。
// ONLY=finger,food,unlock,eve,day2 只跑几段。跳时间用调试钩子，手的操作在 finger、day2 两段里都是触摸。

const ONLY = (process.env.ONLY ?? 'finger,food,unlock,eve,day2').split(',');
const STATION = [55.55, 8.6];
const DESK_LABELS = ['签到', '递毛巾', '等下一位', '放毛巾', '换水桶'];

export default async (api) => {
  const { page, shot, game, step, log } = api;
  const cdp = await page.context().newCDPSession(page);
  const st = () =>
    game((G) => {
      const s = G.s();
      return {
        clock: s.clock,
        cash: s.cash,
        run: s.f.s1.run && { post: s.f.s1.run.post, work: s.f.s1.run.work },
        today: s.f.s1.today,
        last: s.f.s1.history.at(-1),
        s2: { got: s.f.s2.got, staff: s.f.s2.staff },
      };
    });
  const probe = (scene) => game((G, id) => G.host.region(id)?.jobs?.probe?.() ?? null, scene);
  const hour = (h) => game((G, hh) => G.hour(hh), h);
  const tp = (x, z, yaw = 0) => game((G, a) => G.host.play.teleport(a[0], a[1], a[2]), [x, z, yaw]);
  const running = () => game((G) => !!G.s().f.s1.run);
  const cardOpen = () =>
    game(() =>
      [...document.querySelectorAll('.pxs-shade:not([hidden]) .pxs-card, .cast-card')].some((e) => e.offsetParent !== null),
    );
  // 页面里的前台机器人：deskPlan 的决定用 API 执行（walkTo / setUse / pick）
  await game((G, src) => {
    // biome-ignore lint/security/noGlobalEval: 测试脚本
    const plan = eval(`(${src})`);
    G.__jbBot = (mode) => {
      const P = G.host.play;
      // 叫得出名字的卡（两张脸）：机器人看答案点那个和柜台前的人同名的（只为了把流程走下去）
      const btns = [...document.querySelectorAll('.kit-card .kit-pb')].filter((e) => e.offsetParent !== null);
      if (btns.length >= 2) {
        const life = G.host.region('clubdesk')?.region?.debug?.life;
        const who = life?.game.atCounter();
        const id = who && G.host.cast?.idOf(who);
        const want = id ? G.host.cast.nameOf(id) : '';
        const b = btns.find((e) => want && e.textContent.includes(want)) ?? btns[0];
        b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
        return;
      }
      if (P.state().busy || P.pathLeft() > 0) return;
      const a = plan(G, mode);
      if (a.do === 'walk') {
        const w = a.via[a.via.length - 1];
        P.walkTo(w[0], w[1]);
      } else if (a.do === 'use') {
        P.setUse(true);
        setTimeout(() => P.setUse(false), 80);
      } else if (a.do === 'pick') P.pick();
    };
  }, deskPlan.toString());
  /** 收起卡：人物卡用 cast.close；结果卡（没有按钮的纸卡）点一下卡外面就收 */
  const closeAll = async () => {
    await game((G) => G.host.cast?.close());
    const open = await game(() => [...document.querySelectorAll('.kit-card')].some((e) => e.offsetParent !== null));
    if (open) {
      await page.touchscreen.tap(30, 300);
      await step(0.5);
    }
  };

  // ── 手指（CDP Input.dispatchTouchEvent） ──
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, radiusX: 6, radiusY: 6, force: 1, id: 1 }],
    });
  const screenOf = (x, z) =>
    game(
      (G, a) => {
        const c = document.querySelector('canvas');
        const r = c.getBoundingClientRect();
        const p = G.host.play.project(new G.host.director.position.constructor(a[0], 0, a[1]), r.width, r.height);
        return [r.x + p.x, r.y + p.y];
      },
      [x, z],
    );
  const pos = () => game((G) => [G.host.director.position.x, G.host.director.position.z]);
  /** 按住画面走：手指一直按在目标那块地上（镜头在动，每 0.1 秒挪一下手指），到了松手。返回秒数（到不了 = -1） */
  const holdTo = async (x, z, maxSec = 25, near = 0.45) => {
    const t0 = Date.now();
    let [sx, sy] = await screenOf(x, z);
    await touch('touchStart', sx, sy);
    for (;;) {
      await step(0.1);
      const [px, pz] = await pos();
      if (Math.hypot(px - x, pz - z) < near) break;
      if (Date.now() - t0 > maxSec * 1000) {
        await touch('touchEnd');
        log('hold STUCK at', px.toFixed(2), pz.toFixed(2), '→', x, z);
        return -1;
      }
      [sx, sy] = await screenOf(x, z);
      await touch('touchMove', sx, sy);
    }
    await touch('touchEnd');
    return +((Date.now() - t0) / 1000).toFixed(1);
  };
  /** 点一下 HUD 的按钮（动作键 .pxh-use / 拿放键 .pxh-pick / 卡上的按钮），真触摸 */
  const tapEl = async (sel, text) => {
    const r = await game(
      (_G, a) => {
        const b = [...document.querySelectorAll(a[0])].find(
          (e) => e.offsetParent !== null && (!a[1] || e.textContent.includes(a[1]) || e.getAttribute('aria-label')?.includes(a[1])),
        );
        if (!b) return null;
        const q = b.getBoundingClientRect();
        return [q.x + q.width / 2, q.y + q.height / 2];
      },
      [sel, text ?? ''],
    );
    if (!r) return false;
    await touch('touchStart', r[0], r[1]);
    await step(0.08);
    await touch('touchEnd');
    return true;
  };
  const useLabel = () => game((G) => G.host.play.ui().use);
  const pickLabel = () => game((G) => G.host.play.ui().pick);

  /** 钟一格格往后走到 h 点（可以 > 24：第二天），每一格都推游戏钟（同 integ.mjs 的 skipTo） */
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
  const integ = () => game((G) => G.integ?.() ?? null);
  /** 点来访的人（他头顶，真触摸 playwright touchscreen.tap） */
  const tapVisitor = async () => {
    for (let k = 0; k < 6; k++) {
      const v = (await integ())?.visits;
      if (!v?.active) return false;
      const p = await game((G) => {
        const a = G.integ().visits;
        let o = typeof a.who === 'string' ? G.host.cast.objOf(a.who) : null;
        if (!o) o = G.host.scene.getObjectByName('slot:__none__');
        const d = window.__jobsService?.visitorObj?.();
        o = o ?? d;
        if (!o) return null;
        const q = o.getWorldPosition(new G.host.director.position.constructor());
        q.y += 2.0;
        return G.host.play.project(q, innerWidth, innerHeight);
      });
      if (p) await page.touchscreen.tap(p.x, p.y);
      await step(0.8);
      const open = await game(() => [...document.querySelectorAll('.kit-card')].some((e) => e.offsetParent !== null));
      if (open) return true;
    }
    return false;
  };

  await shot('start');
  log('start', await st(), await pos());

  if (ONLY.includes('finger')) await finger();
  if (ONLY.includes('food')) await food();
  if (ONLY.includes('unlock')) await unlock();
  if (ONLY.includes('eve')) await eve();
  await hour(21.97);
  await step(3.5);
  await shot('settle');
  log('lastClose', await game((G) => G.s().lastClose));
  // 点掉收盘卡（真触摸）
  for (let k = 0; k < 3; k++) {
    const open = await game(() => [...document.querySelectorAll('.kit-card, .pxs-kitsettle')].some((e) => e.offsetParent !== null));
    if (!open) break;
    await page.touchscreen.tap(30, 300);
    await step(0.8);
  }
  if (ONLY.includes('day2')) await day2();

  // ── 手指门槛 + 前台早班 ──
  async function finger() {
    // 开局（6:30）在哪就从哪走；钟拨到高峰开始
    await hour(7.0);
    await step(3);
    await shot('finger-rush');
    const from = await pos();
    // 像玩家那样拐弯：手指先按在柜台东边的空地上，再按到柜台南边，再按进口子、按在地上画的站位上
    const t0 = Date.now();
    let ok = true;
    for (const [x, z, r] of [
      [57.7, 3.5, 0.6],
      [57.5, 10.9, 0.6],
      [54.7, 9.8, 0.45],
      [STATION[0], STATION[1], 0.45],
    ])
      if ((await holdTo(x, z, 25, r)) < 0) ok = false;
    const sec = ok ? +((Date.now() - t0) / 1000).toFixed(1) : -1;
    const at = await pos();
    log('GATE walk-to-station sec', sec, 'from', from, 'to', at, 'run', (await st()).run);
    await shot('finger-at-station');
    // 动作键 10 次（间隔 1.3 秒：签到、递毛巾、等下一位都算拿到；"和 X 说话"算没拿到）
    let got = 0;
    const seen = {};
    for (let i = 0; i < 10; i++) {
      const l = await useLabel();
      seen[l] = (seen[l] ?? 0) + 1;
      if (DESK_LABELS.includes(l)) got++;
      await tapEl('.pxh-use');
      await step(1.3);
      if (await cardOpen()) await closeAll();
    }
    log('GATE action 10 presses got', got, seen);
    // 连按 30 下（0.15 秒一下），数人物卡开了几次
    let opens = 0;
    let was = false;
    for (let i = 0; i < 30; i++) {
      await tapEl('.pxh-use');
      await step(0.15);
      const o = await cardOpen();
      if (o && !was) opens++;
      was = o;
    }
    if (was) await closeAll();
    log('GATE mash 30 card opens', opens);
    // 这一波用手指干完：签到 / 递毛巾；台面没毛巾 → 按住走到毛巾车、拿毛巾、走回来、放毛巾；水桶见底 → 换水桶
    await fingerShift();
    await step(2);
    await shot('finger-result');
    log('finger shift result', (await st()).last);
    await closeAll();
  }
  /** 这一波用手指干完：每一步问页面里的 deskPlan 该做什么，走路用按住、按键用点 */
  async function fingerShift() {
    const t0 = Date.now();
    let mid = false;
    const acts = {};
    while (Date.now() - t0 < 150000) {
      const on = await running();
      if (!on && Date.now() - t0 > 5000) break;
      if (!mid && Date.now() - t0 > 20000) {
        mid = true;
        await shot('finger-shift-mid');
      }
      const a = await game(deskPlan, 'careful');
      acts[a.do] = (acts[a.do] ?? 0) + 1;
      if (a.do === 'walk') {
        for (const w of a.via) await holdTo(w[0], w[1], 12, w[2] ?? 0.45);
      } else if (a.do === 'use') await tapEl('.pxh-use');
      else if (a.do === 'pick') await tapEl('.pxh-pick');
      await step(a.do === 'wait' ? 0.4 : 0.35);
    }
    log('finger shift sec', (Date.now() - t0) / 1000, 'acts', acts, 'probe', await probe('clubdesk'));
  }

  // ── 傍晚前台：故意乱干（只按签到）→ ★；结果卡上点"教一个人" ──
  async function eve() {
    await tp(57.6, 12.0, Math.PI);
    await hour(17.0);
    await step(3);
    await shot('eve-rush');
    await botShift((G) => G.__jbBot('sloppy'), 150, 'eve-mid');
    await step(2.2);
    await shot('eve-result');
    log('eve result', (await st()).last);
    const ok = await tapEl('.kit-pb', '教一个人');
    await step(1.5);
    log('trained', ok, (await st()).s2.staff);
    await closeAll();
  }

  async function botShift(fn, maxSec, midShot) {
    const t0 = Date.now();
    let seen = false;
    let mid = false;
    let k = 0;
    while (Date.now() - t0 < maxSec * 1000) {
      // 别的玩法弹出来的人物卡（S7 的来访、点到人）：先收起来
      if (await cardOpen()) {
        log('closed a card in shift');
        await game((G) => G.host.cast?.close());
      }
      await game(fn);
      if (k++ % 25 === 0)
        log(
          'bot',
          await game((G) => {
            const s = G.host.play.state();
            return [s.x.toFixed(1), s.z.toFixed(1), s.held?.id ?? '-', G.host.play.ui().use, G.host.play.ui().pick, G.host.play.pathLeft()];
          }),
        );
      await step(0.4);
      if (midShot && !mid && Date.now() - t0 > 25000) {
        mid = true;
        await shot(midShot);
      }
      const on = await running();
      if (on) seen = true;
      else if (seen) break;
    }
    log('bot shift sec', (Date.now() - t0) / 1000);
    await game((G) => G.host.play.setUse(false));
    await game((G) => {
      const h = G.host.play.held();
      if (h && h.spec.droppable !== false) G.host.play.drop();
      else if (h) G.host.play.take()?.remove();
    });
  }

  // ── 餐车 ──
  async function food() {
    await tp(-30.0, -30.0, Math.PI);
    await hour(11.5);
    await step(6);
    await shot('food-rush');
    log('food probe', await probe('clubfood'));
    await botShift(autoFood, 150, 'food-mid');
    await step(2);
    await shot('food-result');
    log('food result', (await st()).last, await probe('clubfood'));
    await closeAll();
  }

  // ── 熟练：场景里多出来的东西 ──
  async function unlock() {
    await tp(58.6, 13.6, Math.PI);
    await step(2);
    await shot('desk-station-empty');
    await game((G) => {
      for (const k of ['desk.checkin', 'desk.towel', 'food.serve'])
        G.emit({ f: 'core', type: 'chore', data: { kind: k, n: 60 } });
    });
    // 9 枚徽章一枚枚落（kit 排队），等它们落完
    await step(24);
    await shot('desk-tier3');
    await tp(-30.0, -33.0, Math.PI);
    await step(6);
    await shot('food-tier3');
    log('unlocked', (await st()).s2.got);
  }

  // ── 第二天早上：员工在柜台里干；昨天那位客人来找总监；总监走进柜台 = 接手 ──
  async function day2() {
    await tp(57.6, 12.8, Math.PI);
    await skipTo(24 + 7.0);
    await step(4);
    log('day2 clock', (await st()).clock, 'integ visits', (await integ())?.visits);
    await shot('day2-staff');
    log('day2 staff probe', await probe('clubdesk'));
    await closeAll();
    // 接手（员工那一班 7:40 记账之前）：按住走进柜台（南边 → 口子 → 站位）
    const t0 = Date.now();
    for (const [x, z, r] of [
      [57.5, 11.4, 0.6],
      [54.7, 10.5, 0.45],
      [54.7, 9.7, 0.45],
      [STATION[0], STATION[1], 0.45],
    ])
      await holdTo(x, z, 20, r);
    await step(1.5);
    log('day2 takeover walk', +((Date.now() - t0) / 1000).toFixed(1), (await st()).run);
    await shot('day2-takeover');
    await botShift((G) => G.__jbBot('careful'), 150);
    await step(2.2);
    await shot('day2-result');
    await closeAll();
    // 来访（一班里不放行；收了班以后放）：昨天那位客人站在柜台南边等，点他
    let opened = false;
    for (let k = 0; k < 45 && !opened; k++) {
      const v = (await integ())?.visits;
      if (v?.active) {
        const mine = String(v.active).startsWith('s1svc:');
        // 排在前面的别的来访（今天的传闻）：先点他；点不到就撤掉（调试钩子），让昨天那位进来
        if (!mine && !(await tapVisitor())) {
          log('cancel other visit', v.active);
          await game((G, id) => G.host.visits.cancel(id), v.active);
          await step(1);
          continue;
        }
        log('visit active', v.active);
        if (mine) await shot('day2-visit-mark');
        const ok = await tapVisitor();
        if (ok) {
          await step(0.6);
          await shot(mine ? 'day2-visit-card' : 'day2-other-visit');
          await closeAll();
          opened = mine;
        }
      }
      await step(1);
    }
    log('visit opened', opened, (await integ())?.visits);
    log('day2 result', (await st()).last);
  }

};

// ── 机器人（在页面里跑：读场景、走路用 walkTo、按键用 setUse / pick） ──

/**
 * 前台这一步该做什么（页面里跑）。mode：'careful' 看柜台前那位的样子递对东西、台面没了去补；'sloppy' 只按签到。
 * 返回 { do: 'walk', via: [[x, z, 到了算的半径?], …] } | { do: 'use' } | { do: 'pick' } | { do: 'wait' }。
 * "看样子"在这里读的是场景的调试数（life.stats().need），对应画面上的冒汗 / 空水瓶 / 背球拍。
 */
function deskPlan(G, mode) {
  const P = G.host.play;
  const life = G.host.region('clubdesk')?.region?.debug?.life;
  if (!life) return { do: 'wait' };
  const s = P.state();
  if (s.busy) return { do: 'wait' };
  const u = P.ui();
  const st = life.stats();
  const D = [55.55, 8.6];
  const GAP = [54.6, 9.6];
  const inDesk = s.x < 56 && s.z < 9.3 && s.x > 52.5;
  const near = (x, z, r = 0.55) => Math.hypot(s.x - x, s.z - z) < r;
  const toDesk = () => ({ do: 'walk', via: inDesk ? [D] : [GAP, D] });
  const c = G.host.scene.getObjectByName('slot:towel-cart');
  const CART = [c.position.x + 0.95, Math.max(c.position.z + 0.05, 8.2)];
  const WATER = [54.6, 10.9];
  const held = s.held?.id ?? '';
  if (mode === 'sloppy') {
    if (held) return { do: 'pick' };
    if (!near(D[0], D[1])) return toDesk();
    return u.use === '签到' ? { do: 'use' } : { do: 'wait' };
  }
  // 手里一摞毛巾 / 一托盘水：放回柜台
  if (held.startsWith('towel-') || held.startsWith('cups-')) {
    if (near(D[0], D[1]) && u.pick) return { do: 'pick' };
    return toDesk();
  }
  const want = st.need && st.checked && !st.got ? st.need : '';
  // 手里一条毛巾 / 一杯水
  if (held.startsWith('tw1-') || held.startsWith('cup1-')) {
    const kind = held.startsWith('tw1-') ? 'towel' : 'water';
    if (!near(D[0], D[1])) return toDesk();
    if (st.need && st.need !== 'none' && !st.got && kind === st.need) return u.use === '递过去' ? { do: 'use' } : { do: 'wait' };
    // 拿错了：换（放回去 / 换成另一样）
    return { do: 'pick' };
  }
  const stock = (k) => (k === 'towel' ? st.towels : st.cups);
  const restock = (k) => {
    if (k === 'towel') {
      if (u.pick === '拿毛巾' && near(CART[0], CART[1], 0.5)) return { do: 'pick' };
      return { do: 'walk', via: inDesk ? [CART] : [GAP, CART] };
    }
    if (near(WATER[0], WATER[1], 0.5) && (u.use === '接水' || u.use === '换水桶')) return { do: 'use' };
    return { do: 'walk', via: inDesk ? [GAP, WATER] : [WATER] };
  };
  if (want) {
    if (stock(want) > 0) {
      if (!near(D[0], D[1])) return toDesk();
      return u.pick ? { do: 'pick' } : { do: 'wait' };
    }
    return restock(want);
  }
  if (!near(D[0], D[1])) {
    // 没人等东西的空当：先补货
    if (st.towels === 0 && st.cart > 0) return restock('towel');
    if (st.cups === 0) return restock('water');
    return toDesk();
  }
  if (u.use === '签到') return { do: 'use' };
  if (!st.need) {
    if (st.towels === 0 && st.cart > 0) return restock('towel');
    if (st.cups === 0) return restock('water');
  }
  return { do: 'wait' };
}

function autoFood(G) {
  const P = G.host.play;
  const jobs = G.host.region('clubfood')?.jobs;
  if (!jobs?.orders) return;
  const s = P.state();
  if (s.busy || P.pathLeft() > 0) return;
  const u = P.ui();
  const orders = jobs.orders();
  const held = s.held?.id ?? '';
  window.__jbFood ??= { want: null };
  const M = window.__jbFood;
  if (held.startsWith('food-cup')) {
    const name = s.held.spec.name;
    const kind = name === '热咖啡' ? 'hot' : 'cold';
    // 端着的这样东西：送给要它的、离得最近的那位
    const o = orders
      .filter((q) => q.kind === kind)
      .sort((a, b) => Math.hypot(a.obj.position.x - s.x, a.obj.position.z - s.z) - Math.hypot(b.obj.position.x - s.x, b.obj.position.z - s.z))[0];
    if (!o) {
      // 没人要了：放回窗口
      const w = G.host.scene.getObjectByName(kind === 'hot' ? 'slot:truck-coffee' : 'slot:agua');
      if (u.pick === '放回去') P.pick();
      else if (w) P.walkTo(w.position.x + 1.6, w.position.z + 1.2);
      return;
    }
    const p = o.obj.getWorldPosition(o.obj.position.clone());
    if (u.pick === '递过去' && Math.hypot(s.x - p.x, s.z - p.z) < 2.2) P.pick();
    else P.walkTo(p.x + 0.9, p.z + 0.6);
    return;
  }
  if (!orders.length) return;
  const kind = orders[0].kind;
  const want = kind === 'hot' ? '取热咖啡' : '取冰水';
  if (u.use === want) {
    P.setUse(true);
    setTimeout(() => P.setUse(false), 80);
    return;
  }
  const it = P.get(kind === 'hot' ? 'clubfood:food-fetch-hot' : 'clubfood:food-fetch-cold');
  const st = it?.stand?.();
  if (st) P.walkTo(st[0], st[1]);
}
