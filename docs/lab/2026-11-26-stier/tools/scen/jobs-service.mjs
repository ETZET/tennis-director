// JOBS-B（服务四岗：前台、代客、匹克球、餐车）的试玩脚本：
//   PORT=5303 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-service.mjs ~/workspace/tennis-director-refs/stier/jobs-service/round-N
// 第 1 天按钟点走：7:00 前台高峰（从代客亭按住走过去、"进柜台"、上岗；岗位上连按 30 下数人物卡）→ 一班到高峰结束 → 结果卡；
// 8:30 匹克球（从场外按住走进西门、到工具箱）；11:30 餐车（按住走到窗口前、"上车帮忙"、跑腿的单）；前台快进到第 3 档；
// 16:30 代客（按住从前台走到代客台）；17:00 前台再顶一班 → "教一个人" → 员工；22:00 收盘；第 2 天员工守前台、匹克球的网又松了。
// 走路全用"按住画面"（setStick 朝下一个路点，像玩家用手指拐弯），不 teleport；一班里由自动驾驶干活（像一个手快的玩家）。
// 门槛（log 里 GATE 开头的行）：按住走到岗位 ≤ 10 秒（前台、匹克球、塔可车）；岗位上连按 30 下开人物卡 = 0 次。
// 环境变量 ONLY=desk,pickle,food,unlock,valet,desk2,day2 只跑其中几段。

const ONLY = (process.env.ONLY ?? 'desk,pickle,food,unlock,valet,desk2,day2').split(',');

export default async (api) => {
  const { shot, game, step, log } = api;
  const st = () =>
    game((G) => {
      const s = G.s();
      return {
        clock: s.clock,
        cash: s.cash,
        run: s.f.s1.run && { post: s.f.s1.run.post, at: s.f.s1.run.at, work: s.f.s1.run.work },
        today: s.f.s1.today,
        last: s.f.s1.history.at(-1),
        s2: { count: s.f.s2.count, got: s.f.s2.got, staff: s.f.s2.staff },
      };
    });
  const probe = (scene) =>
    game((G, id) => {
      const r = G.host.region(id);
      return r?.jobs?.probe ? r.jobs.probe() : null;
    }, scene);
  const tp = (x, z, yaw = 0) => game((G, a) => G.host.play.teleport(a[0], a[1], a[2]), [x, z, yaw]);
  const hour = (h) => game((G, hh) => G.hour(hh), h);
  const running = () => game((G) => !!G.s().f.s1.run);
  const use = () =>
    game((G) => {
      G.host.play.setUse(true);
      setTimeout(() => G.host.play.setUse(false), 120);
      return G.host.play.ui().use;
    });
  /** 点结果卡上的按钮（真的点：按下、松开都在按钮上） */
  const tapBtn = async (text) => {
    const r = await game((_G, t) => {
      const b = [...document.querySelectorAll('.kit-btn')].find((e) => e.textContent.includes(t));
      if (!b) return null;
      const q = b.getBoundingClientRect();
      return [q.x + q.width / 2, q.y + q.height / 2];
    }, text);
    if (!r) return false;
    await api.tap(r[0], r[1]);
    return true;
  };
  const closeCards = () =>
    game(() => {
      for (const v of document.querySelectorAll('.kit-veil')) v.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
  const cardOpen = () => game(() => [...document.querySelectorAll('.cast-card')].some((e) => e.offsetParent !== null));
  /** 按住画面走：手指朝下一个路点（像玩家拐弯），不寻路、不 teleport。返回用了几秒（到不了 = -1） */
  const hold = async (pts, maxSec = 20) => {
    const t0 = Date.now();
    for (const to of pts) {
      for (;;) {
        const r = await game((G, p) => {
          const s = G.host.play.state();
          const dx = p[0] - s.x;
          const dz = p[1] - s.z;
          const L = Math.hypot(dx, dz);
          if (L < 0.55) return [s.x, s.z, true];
          G.host.play.setStick(dx / L, dz / L);
          return [s.x, s.z, false];
        }, to);
        if (r[2]) break;
        if (Date.now() - t0 > maxSec * 1000) {
          await game((G) => G.host.play.setStick(0, 0));
          log('hold STUCK', r[0].toFixed(2), r[1].toFixed(2), '→', to);
          return -1;
        }
        await step(0.12);
      }
    }
    await game((G) => G.host.play.setStick(0, 0));
    return +((Date.now() - t0) / 1000).toFixed(1);
  };
  /** 一班里每 0.45 秒让 auto 走一步，直到一班结束（或 maxSec） */
  const shift = async (auto, maxSec, midShot) => {
    const t0 = Date.now();
    let mid = false;
    let seen = false;
    while (Date.now() - t0 < maxSec * 1000) {
      await game(auto);
      if (process.env.TRACE)
        log(
          'trace',
          await game((G) => {
            const s = G.host.play.state();
            const u = G.host.play.ui();
            return [s.x.toFixed(1), s.z.toFixed(1), s.held?.id ?? '-', u.use, u.pick, G.host.play.pathLeft(), s.busy];
          }),
        );
      await step(0.45);
      if (midShot && !mid && Date.now() - t0 > 25000) {
        mid = true;
        await shot(midShot);
      }
      const on = await running();
      if (on) seen = true;
      else if (seen) break;
    }
    await game((G) => G.host.play.setUse(false));
    await step(0.8);
    // 手里剩的（一摞毛巾……）放下，别带到下一个岗位
    await game((G) => {
      if (G.host.play.held()?.spec.droppable !== false) G.host.play.drop();
    });
  };

  await shot('start');
  log('start', await st());

  if (ONLY.includes('desk')) await desk();
  if (ONLY.includes('pickle')) await pickle();
  if (ONLY.includes('food')) await food();
  if (ONLY.includes('unlock')) await unlock();
  if (ONLY.includes('valet')) await valet();
  if (ONLY.includes('desk2')) await desk2();

  // 收盘：结算卡里有顶岗、计件、员工、没人管
  await hour(21.97);
  await step(3.5);
  await shot('settle');
  log('lastClose', await game((G) => G.s().lastClose));
  await closeCards();
  if (ONLY.includes('day2')) await day2();

  // ── 前台 ──
  async function desk() {
    // 开局在代客亭边；7:00 前台排队
    await tp(64.55, -3.6, Math.PI);
    await hour(6.98);
    await step(8);
    await shot('desk-rush');
    log('desk rush probe', await probe('clubdesk'));
    // 按住走：大门 → 引导道东边 → 柜台南头外面（排队的人不挡），按"进柜台"
    const t = await hold([
      [60.2, 0.6],
      [58.0, 4.2],
      [57.7, 9.4],
      [57.3, 10.05],
    ]);
    const lab = await use();
    await step(1.2);
    log('GATE desk hold-walk sec', t, 'pressed', lab, 'probe', await probe('clubdesk'));
    log('desk shift', (await st()).run);
    await shot('desk-shift-start');
    // 门槛：岗位上连按 30 下，开人物卡 = 0 次（下一位没到时按的是"等下一位"）
    let opens = 0;
    let was = false;
    const labels = {};
    for (let i = 0; i < 30; i++) {
      const l = await use();
      labels[l] = (labels[l] ?? 0) + 1;
      await step(0.35);
      const o = await cardOpen();
      if (o && !was) opens++;
      was = o;
    }
    log('GATE desk 30 presses card opens', opens, labels);
    await shift(autoDesk, 100, 'desk-shift-mid');
    await shot('desk-result');
    log('desk after shift', await st());
    await closeCards();
  }
  async function desk2() {
    // 傍晚再顶一班：主活到第 3 档以后结果卡上多一个"教一个人"
    await tp(57.6, 12.0, Math.PI);
    await hour(17.02);
    await step(3);
    const t = await hold([[57.3, 10.05]]);
    await use();
    await step(1.2);
    log('desk2 hold', t, (await st()).run);
    await shift(autoDesk, 100);
    await shot('desk-result-train');
    const trained = await tapBtn('教一个人');
    log('trained?', trained, await st());
    await step(1.5);
    await shot('desk-trained');
    // 出柜台（拿 / 放键），走开：员工站到接待位
    await game((G) => G.host.play.pick());
    await step(1);
    await hold([[57.2, 13.2]]);
    await step(8);
    await shot('desk-staffed');
    log('desk staffed probe', await probe('clubdesk'));
  }
  async function unlock() {
    // 熟练：脚本替玩家把前台多干几天（第 3 档：签到机、毛巾架）
    await tp(57.2, 12.6, Math.PI);
    await step(3);
    await game((G) => {
      for (let i = 0; i < 60; i++) G.emit({ f: 'core', type: 'chore', data: { kind: 'desk.checkin' } });
    });
    await step(0.6);
    await shot('desk-unlock-stamp');
    await game((G) => {
      for (let i = 0; i < 60; i++) G.emit({ f: 'core', type: 'chore', data: { kind: 'desk.towel' } });
    });
    await step(7);
    await shot('desk-tier3-kiosk-rack');
  }

  // ── 匹克球：从场外按住走进西门、到工具箱 ──
  async function pickle() {
    await tp(35.3, 13.0, Math.PI);
    await hour(8.49);
    await step(8);
    await shot('pickle-rush');
    log('pickle rush probe', await probe('clubpickle'));
    // 场边的步道 → 西门 → 场边带 → 东头的工具箱（等场的人不挡）
    const t = await hold([
      [35.3, 6.9],
      [37.2, 6.9],
      [50.6, 6.9],
    ]);
    log('GATE pickle hold-walk sec', t);
    await step(1);
    await shift(autoPickle, 100, 'pickle-shift-mid');
    await shot('pickle-result');
    log('pickle after', await st(), await probe('clubpickle'));
    await closeCards();
  }

  // ── 餐车：按住走到塔可车窗口前、上车帮忙、跑腿的单 ──
  async function food() {
    await tp(-31.5, -30.0, Math.PI);
    await hour(11.49);
    await step(8);
    await shot('food-rush');
    log('food rush probe', await probe('clubfood'));
    const t = await hold([[-29.6, -37.6]]);
    const lab = await use();
    await step(1.2);
    log('GATE food hold-walk sec', t, 'pressed', lab, 'probe', await probe('clubfood'));
    await shift(autoFood, 100, 'food-shift-mid');
    await shot('food-result');
    log('food after', await st(), await probe('clubfood'));
    await closeCards();
  }

  // ── 代客：按住从前台走到代客台 ──
  async function valet() {
    await tp(57.6, 12.0, Math.PI);
    await hour(16.49);
    await step(6);
    const t = await hold([
      [57.9, 4.5],
      [60.2, 0.6],
      [64.0, 0.0],
      [65.6, -2.4],
    ]);
    log('GATE valet hold-walk sec', t);
    await step(2);
    await shot('valet-rush');
    log('valet rush probe', await probe('clubpark'));
    await shift(autoValet, 100, 'valet-shift-mid');
    await shot('valet-result');
    log('valet after', await st());
    await closeCards();
  }

  async function day2() {
    // 第 2 天早上：员工守前台（总监不在）、匹克球的网又松了、伞收了
    await game((G) => {
      G.host.day.total = 24 + 7.2;
    });
    await tp(57.2, 13.2, Math.PI);
    await step(12);
    await shot('day2-desk-staff');
    log('day2 desk', await probe('clubdesk'), await st());
    await tp(44.0, 15.6, Math.PI);
    await step(6);
    await shot('day2-pickle');
    log('day2 pickle', await probe('clubpickle'));
    // 前台第 2 天的早高峰结束：员工顶的那一班进账（再跳到 8:40）
    await game((G) => G.hour(8.7));
    await step(2);
    log('day2 today', await game((G) => G.s().today));
  }
};

// ── 自动驾驶（在页面里跑：G = window.__game） ──
function autoDesk(G) {
  const play = G.host.play;
  const life = G.host.region('clubdesk')?.region?.life;
  if (!life) return;
  const s = play.state();
  if (s.busy || play.pathLeft()) return;
  const st = life.stats();
  const near = (x, z, r = 0.7) => Math.hypot(s.x - x, s.z - z) < r;
  const D = [55.55, 8.6];
  const press = () => {
    if (!['签到', '递毛巾', '换水桶'].includes(play.ui().use)) return;
    play.setUse(true);
    setTimeout(() => play.setUse(false), 120);
  };
  if (s.held) {
    if (near(D[0], D[1], 0.9)) play.pick();
    else play.tapWorld(D[0], D[1]);
  } else if (st.water < 0.01) {
    if (near(54.6, 10.9, 0.8)) press();
    else play.tapWorld(54.6, 10.9);
  } else if (st.towels === 0 && st.cart > 0) {
    if (near(54.4, 8.75, 0.6)) play.pick();
    else play.tapWorld(54.4, 8.75);
  } else if (!near(D[0], D[1], 0.9)) play.tapWorld(D[0], D[1]);
  else press();
}

function autoPickle(G) {
  const play = G.host.play;
  const life = G.host.region('clubpickle')?.region?.life;
  if (!life) return;
  const J = life.jobs;
  const s = play.state();
  if (s.busy) return;
  const near = (x, z, r = 0.8) => Math.hypot(s.x - x, s.z - z) < r;
  const tap = () => {
    play.setUse(true);
    setTimeout(() => play.setUse(false), 120);
  };
  const held = s.held?.id ?? '';
  const crank = [J.winch.x - 0.45, J.winch.z + 0.5];
  const GEAR = [51.55, 6.4];
  // 够得着就直接按（不等走到正好的站位）
  const ui = play.ui();
  if (!life.game.open1() && !held && ui.pick === '拿摇把') return play.pick();
  if (life.game.open1() && held === 'pk-crank' && ui.pick === '放回摇把') return play.pick();
  if (life.game.open1() && !held && J.umbrella() < 1 && ui.use === '撑伞') return tap();
  if (play.pathLeft()) return;
  window.__jbPk ??= { sweep: 0 };
  const M = window.__jbPk;
  const lanes = [
    [42.6, -1.2],
    [42.6, 3.8],
    [44.0, 3.8],
    [44.0, -1.2],
    [45.4, -1.2],
    [45.4, 3.8],
    [46.6, 3.8],
    [46.6, -1.2],
  ];
  if (!life.game.open1()) {
    if (held === 'pk-picker') {
      play.drop();
      return;
    }
    if (held !== 'pk-crank') {
      if (near(GEAR[0], GEAR[1])) play.pick();
      else play.tapWorld(GEAR[0], GEAR[1]);
      return;
    }
    if (!near(crank[0], crank[1], 0.6)) {
      play.setUse(false);
      play.tapWorld(crank[0], crank[1]);
    } else play.setUse(true);
    return;
  }
  if (held === 'pk-crank') {
    play.setUse(false);
    if (near(GEAR[0], GEAR[1])) play.pick();
    else play.tapWorld(GEAR[0], GEAR[1]);
    return;
  }
  play.setUse(false);
  if (J.umbrella() < 1) {
    if (near(47.45, 5.5)) tap();
    else play.tapWorld(47.45, 5.5);
    return;
  }
  if (J.ballsLeft() > 0 || J.pickerCount() > 0) {
    if (held !== 'pk-picker') {
      const it = play.item('pk-picker');
      if (!it) return;
      if (near(it.obj.position.x, it.obj.position.z, 1.0)) play.pick();
      else play.tapWorld(it.obj.position.x, it.obj.position.z + 0.6);
      return;
    }
    if (J.ballsLeft() > 0 && M.sweep < lanes.length) {
      const p = lanes[M.sweep];
      M.sweep++;
      play.tapWorld(p[0], p[1]);
      return;
    }
    M.sweep = 0;
    if (near(45.4, 4.5, 0.9)) tap();
    else play.tapWorld(45.4, 4.5);
  }
}

function autoFood(G) {
  const play = G.host.play;
  const r = G.host.region('clubfood');
  const life = r?.region?.life;
  if (!life) return;
  const J = life.jobs;
  const s = play.state();
  if (s.busy || play.pathLeft()) return;
  const pr = r.jobs.probe();
  const hp = J.helperAt();
  const held = s.held?.id ?? '';
  const ui = play.ui();
  const tap = () => {
    play.setUse(true);
    setTimeout(() => play.setUse(false), 120);
  };
  // 跑腿：一班开起来、出了几份以后，有单就去送（从车里下来）
  const run = G.s().f.s1.run;
  if (pr.order && run && (run.work ?? 0) >= 6) {
    play.setUse(false);
    if (held.startsWith('food-cup')) {
      if (Math.hypot(s.x - pr.orderX, s.z - pr.orderZ) < 1.2) play.pick();
      else play.tapWorld(pr.orderX, pr.orderZ + 0.9);
      return;
    }
    const w = life.game.windowOf(pr.order === 1 ? 'coffee' : 'agua');
    if (Math.hypot(s.x - (w.x + 0.9), s.z - w.z) < 0.9 && ui.use.startsWith('取')) tap();
    else play.tapWorld(w.x + 0.9, w.z);
    return;
  }
  if (Math.hypot(s.x - hp.x, s.z - hp.z) > 0.6) {
    play.setUse(false);
    play.tapWorld(hp.x, hp.z);
    return;
  }
  play.setUse(ui.use === '出餐');
}

function autoValet(G) {
  const play = G.host.play;
  const life = G.host.region('clubpark')?.region?.life;
  if (!life) return;
  const H = life.hooks;
  const s = play.state();
  if (s.busy || play.pathLeft()) return;
  const held = s.held?.id ?? '';
  const near = (x, z, r = 1.0) => Math.hypot(s.x - x, s.z - z) < r;
  const booth = H.boothWindow();
  if (held.startsWith('valet-keys') || held.startsWith('pickup-keys') && !H.pickupMember()) {
    if (near(booth[0], booth[1], 0.8)) play.pick();
    else play.tapWorld(booth[0], booth[1]);
    return;
  }
  if (held.startsWith('pickup-keys')) {
    const m = H.pickupMember();
    if (near(m.position.x, m.position.z, 1.2)) play.pick();
    else play.tapWorld(m.position.x - 0.8, m.position.z);
    return;
  }
  if (held.startsWith('trolley-push')) {
    if (near(60.9, 0.4, 1.6)) play.pick();
    else play.tapWorld(60.9, 0.4);
    return;
  }
  const kw = H.keysWaiting();
  if (kw) {
    if (near(kw.x, kw.z, 1.3)) play.pick();
    else play.tapWorld(kw.x - 0.9, kw.z + 0.6);
    return;
  }
  if (H.pickupWaiting()) {
    if (near(booth[0], booth[1], 0.8)) play.pick();
    else play.tapWorld(booth[0], booth[1]);
    return;
  }
  if (H.trolleyBags() >= 3 && H.trolley) {
    const t = H.trolley.position;
    if (near(t.x, t.z, 1.4)) play.pick();
    else play.tapWorld(t.x + 0.9, t.z);
    return;
  }
  if (!near(65.6, -2.6, 1.5)) play.tapWorld(65.6, -2.6);
}
export { autoDesk, autoFood, autoPickle, autoValet };
