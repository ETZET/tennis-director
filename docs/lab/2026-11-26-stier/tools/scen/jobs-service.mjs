// JOBS-B（服务岗位：前台、餐车、匹克球；代客关着）的试玩脚本：
//   PORT=5303 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/jobs-service.mjs ~/workspace/tennis-director-refs/stier/jobs-service/round-N
// 段落（ONLY=finger,desk,food,pickle,unlock,train,day2 只跑其中几段）：
//   finger  手指门槛（review-2 第二节第 2 条）：开局位置出发，CDP 真触摸按住走到前台站位（不传送），在站位上点动作键签到、
//           去毛巾车拿毛巾、回来递毛巾 —— 全程手指。量三个数：走到入口的秒数、动作键 10 次里拿到几次、连按 30 下误开人物卡几次。
//           之后这一波前台由手指干完（同样是触摸），收班出结果卡。
//   desk    傍晚的前台：机器人（走路用 play.walkTo，按键用 setUse，像一个手快的玩家）干完一波，结果卡
//   food    午饭餐车：机器人看客人头上的泡（热 / 冷）去对的窗口取、端过去
//   pickle  匹克球：摇网、收球、撑伞
//   unlock  熟练到第 3 档：场景里多出来的东西（扫码枪、照片板、签到机、大毛巾车、冰毛巾柜、毛巾架；保温灯、冰桶、冷柜）
//   train   教一个人：结果卡上的按钮；第二天员工在柜台里干得粗（只签到）
//   day2    第二天早上：员工顶前台，总监走进柜台 = 接手
// 跳时间、传送只在段与段之间（调试钩子）；finger 一段里手的操作全是触摸。

const ONLY = (process.env.ONLY ?? 'finger,desk,food,pickle,unlock,train,day2').split(',');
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

  await shot('start');
  log('start', await st(), await pos());

  if (ONLY.includes('finger')) await finger();
  if (ONLY.includes('desk')) await desk();
  if (ONLY.includes('food')) await food();
  if (ONLY.includes('pickle')) await pickle();
  if (ONLY.includes('unlock')) await unlock();
  if (ONLY.includes('train')) await trainIt();
  await hour(21.97);
  await step(3.5);
  await shot('settle');
  log('lastClose', await game((G) => G.s().lastClose));
  await closeAll();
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
  async function fingerShift() {
    const t0 = Date.now();
    let towelTrip = 0;
    let mid = false;
    while (Date.now() - t0 < 150000) {
      const life = await game((G) => {
        const l = G.host.region('clubdesk')?.region?.debug?.life;
        const c = G.host.scene.getObjectByName('slot:towel-cart');
        return l ? { ...l.stats(), cx: c.position.x, cz: c.position.z } : null;
      });
      const on = await running();
      if (!on && Date.now() - t0 > 5000) break;
      if (!life) break;
      if (!mid && Date.now() - t0 > 25000) {
        mid = true;
        await shot('finger-shift-mid');
      }
      if (life.water < 0.2) {
        // 从口子出去、到水站东边
        await holdTo(54.6, 9.6, 10);
        await holdTo(54.6, 10.9, 10);
        if ((await useLabel()) === '换水桶') await tapEl('.pxh-use');
        await step(2);
        await holdTo(54.6, 9.6, 10);
        await holdTo(STATION[0], STATION[1], 10);
        continue;
      }
      if (life.towels === 0 && life.cart > 0) {
        await holdTo(life.cx + 0.95, Math.max(life.cz + 0.05, 8.2), 15, 0.35);
        if ((await pickLabel()) === '拿毛巾') await tapEl('.pxh-pick');
        await step(0.6);
        await holdTo(STATION[0], STATION[1], 15);
        await step(0.2);
        if ((await pickLabel()).includes('毛巾')) await tapEl('.pxh-pick');
        towelTrip++;
        await step(0.7);
        continue;
      }
      const l = await useLabel();
      if (l === '签到' || l === '递毛巾') await tapEl('.pxh-use');
      await step(0.5);
    }
    log('finger shift sec', (Date.now() - t0) / 1000, 'towel trips', towelTrip, 'probe', await probe('clubdesk'));
  }

  // ── 傍晚前台：机器人 ──
  async function desk() {
    await tp(57.6, 12.0, Math.PI);
    await hour(17.0);
    await step(3);
    await shot('desk-eve-rush');
    await botShift(autoDesk, 150, 'desk-eve-mid');
    await step(2);
    await shot('desk-eve-result');
    log('desk eve result', (await st()).last);
    await closeAll();
  }

  async function botShift(fn, maxSec, midShot) {
    const t0 = Date.now();
    let seen = false;
    let mid = false;
    while (Date.now() - t0 < maxSec * 1000) {
      await game(fn);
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
      if (G.host.play.held()?.spec.droppable !== false) G.host.play.drop();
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

  // ── 匹克球 ──
  async function pickle() {
    await tp(37.2, 6.9, Math.PI / 2);
    await hour(18.0);
    await step(5);
    await shot('pickle-rush');
    log('pickle probe', await probe('clubpickle'));
    await botShift(autoPickle, 150, 'pickle-mid');
    await step(2);
    await shot('pickle-result');
    log('pickle result', (await st()).last, await probe('clubpickle'));
    await closeAll();
  }

  // ── 熟练：场景里多出来的东西 ──
  async function unlock() {
    await tp(58.6, 13.6, Math.PI);
    await step(2);
    await shot('desk-station-empty');
    await game((G) => {
      for (const k of ['desk.checkin', 'desk.towel', 'food.serve', 'pickle.net', 'pickle.balls'])
        G.emit({ f: 'core', type: 'chore', data: { kind: k, n: 60 } });
    });
    await step(8);
    await shot('desk-tier3');
    await tp(-30.0, -33.0, Math.PI);
    await step(6);
    await shot('food-tier3');
    log('unlocked', (await st()).s2.got);
  }

  // ── 教一个人：第 3 档以后的结果卡 ──
  async function trainIt() {
    await tp(57.6, 12.0, Math.PI);
    await game((G) => {
      G.host.day.total = 24 + 7.0;
    });
    await step(3);
    await botShift(autoDesk, 150);
    await step(2);
    await shot('train-card');
    const ok = await tapEl('.kit-pb', '教一个人');
    await step(1.5);
    log('trained', ok, (await st()).s2.staff);
    await closeAll();
  }

  // ── 第二天傍晚：员工顶前台（干得粗），总监走进柜台 = 接手 ──
  async function day2() {
    await tp(57.6, 12.0, Math.PI);
    await game((G) => {
      const d = G.s().clock.day;
      G.host.day.total = (d - 1) * 24 + 17.05;
    });
    await step(14);
    await shot('day2-staff');
    log('day2 staff probe', await probe('clubdesk'));
    const t = await holdTo(STATION[0], STATION[1], 30);
    await step(1.5);
    log('day2 takeover walk', t, (await st()).run);
    await shot('day2-takeover');
    await botShift(autoDesk, 150);
    await step(2);
    await shot('day2-result');
    log('day2 result', (await st()).last);
  }
};

// ── 机器人（在页面里跑：读场景、走路用 walkTo、按键用 setUse / pick） ──

function autoDesk(G) {
  const P = G.host.play;
  const life = G.host.region('clubdesk')?.region?.debug?.life;
  if (!life) return;
  const s = P.state();
  if (s.busy || P.pathLeft() > 0) return;
  const u = P.ui();
  const st = life.stats();
  const near = (x, z, r = 0.6) => Math.hypot(s.x - x, s.z - z) < r;
  const D = [55.55, 8.6];
  const tap = () => {
    P.setUse(true);
    setTimeout(() => P.setUse(false), 80);
  };
  if (s.held?.id?.startsWith('towel-')) {
    if (near(D[0], D[1]) && u.pick) P.pick();
    else P.walkTo(D[0], D[1]);
    return;
  }
  if (st.water < 0.2) {
    if (u.use === '换水桶') tap();
    else P.walkTo(54.6, 10.9);
    return;
  }
  if (st.towels === 0 && st.cart > 0) {
    if (u.pick === '拿毛巾') P.pick();
    else {
      const c = G.host.scene.getObjectByName('slot:towel-cart');
      P.walkTo(c.position.x + 0.95, Math.max(c.position.z + 0.05, 8.2));
    }
    return;
  }
  if (!near(D[0], D[1])) {
    P.walkTo(D[0], D[1]);
    return;
  }
  // 叫得出名字的卡：点那个和柜台前的人同名的（机器人作弊看答案，只为了走流程）
  const btn = [...document.querySelectorAll('.kit-pb')].find((e) => e.offsetParent !== null);
  if (btn) {
    const who = life.game.atCounter();
    const id = who && G.host.cast?.idOf(who);
    const p = id && G.host.cast.person(id);
    const want = p && (p.nameZh || p.name);
    const b = [...document.querySelectorAll('.kit-pb')].find((e) => e.textContent.includes(want)) ?? btn;
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    return;
  }
  if (u.use === '签到' || u.use === '递毛巾') tap();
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
  const ui = play.ui();
  const taut = J.tension() >= 0.97;
  if (!taut && !held && ui.pick === '拿摇把') return play.pick();
  if (taut && held === 'pk-crank' && ui.pick === '放回摇把') return play.pick();
  if (taut && !held && J.umbrella() < 1 && ui.use === '撑伞') return tap();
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
  if (!taut) {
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
    return;
  }
  if (held === 'pk-picker') {
    play.drop();
    return;
  }
  if (J.umbrella() < 1) {
    if (near(47.45, 5.5)) tap();
    else play.tapWorld(47.45, 5.5);
  }
}
