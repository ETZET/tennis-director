// 第三批公共设施（INTEG-3，review-3 第二节第 10 条"动作搬到世界里"）的试玩脚本。全用 CDP 的 Input.dispatchTouchEvent（真触摸：按住、滑、画）；
// 摆位置（传送、跳时间）用调试钩子。开关 ?gesture=1（红土的三样工具 + 前台毛巾的示范）。
//   1. 空手按住走照旧（没有手势接手）；
//   2. 点远处的拖垫 = 自己走过去拿起（路上拖垫脚下一圈）；
//   3. 拿着拖垫在远场上画一条 S 形 = 总监沿着画的路拖，拖过的那条在地上看得见（量：S 线上的格子从没拖平变成拖平）；
//   4. 点卷盘下的喷头 = 走过去拿起水管；按住一块地 3 秒 = 那块变湿，再按 = 积水（量：那一点的湿、远场积水的格子）；
//   5. 点扫线刷 = 拿起；手指沿东底线滑 = 沿那条走一段扫，那条线变白（量：线上盖土的比例）；
//   6. 前台：柜台上那叠毛巾按住拖到客人身上 = 递过去，他当场说一句（host.say）；拖到空地上 = 放回；
//   7. 横屏 844×390 一张（水管按住）。
// 跑：PORT=5326 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/integ3.mjs ~/workspace/tennis-director-refs/stier/integ3/round-1 \
//       "http://localhost:5326/clubwalk.html?gamereset=1&gesture=1"
export default async ({ page, shot, game, log, sleep }) => {
  let cdp;
  const send = async (type, pts) => {
    cdp ??= await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  };
  const nums = {};
  const S = () =>
    game((G) => {
      const s = G.host.play.state();
      return { x: +s.x.toFixed(2), z: +s.z.toFixed(2), held: s.held?.id ?? null, holding: s.holding, busy: s.busy };
    });
  const I3 = () => game((G) => G.integ3());
  /** 世界点 → 屏幕（每次现算：镜头跟着总监走） */
  const scr = (x, z, y = 0) =>
    game((G, [x, y, z]) => G.host.play.project(new G.host.director.position.constructor(x, y, z), innerWidth, innerHeight), [
      x,
      y,
      z,
    ]);
  const tp = (x, z, yaw = 0) => game((G, a) => G.host.play.teleport(a[0], a[1], a[2]), [x, z, yaw]);
  const until = async (fn, ms = 10000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await fn()) return (Date.now() - t0) / 1000;
      await sleep(150);
    }
    return null;
  };
  /** 一根手指沿世界点走一条路：按下、按住 holdMs 过门槛、每段 steps 步（每一步按现在的镜头重新投影），mid() 在抬手前调 */
  const drawWorld = async (pts, { steps = 6, stepMs = 40, holdMs = 200, mid } = {}) => {
    let p = await scr(pts[0][0], pts[0][1]);
    await send('touchStart', [{ x: p.x, y: p.y, id: 1 }]);
    await sleep(holdMs);
    for (let i = 1; i < pts.length; i++)
      for (let k = 1; k <= steps; k++) {
        const x = pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / steps;
        const z = pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / steps;
        p = await scr(x, z);
        await send('touchMove', [{ x: p.x, y: p.y, id: 1 }]);
        await sleep(stepMs);
      }
    if (mid) await mid();
    await send('touchEnd', []);
  };
  /** 按住世界里的一点 ms 毫秒（每 100 毫秒按现在的镜头对准一次），at(秒) 在中途调 */
  const holdWorld = async (x, z, ms, at) => {
    let p = await scr(x, z);
    await send('touchStart', [{ x: p.x, y: p.y, id: 1 }]);
    const t0 = Date.now();
    let next = 0;
    while (Date.now() - t0 < ms) {
      await sleep(100);
      p = await scr(x, z);
      await send('touchMove', [{ x: p.x, y: p.y, id: 1 }]);
      const sec = (Date.now() - t0) / 1000;
      if (at && sec >= next) {
        next = Math.floor(sec) + 1;
        await at(Math.floor(sec));
      }
    }
    await send('touchEnd', []);
  };
  const tapWorld = async (x, z, y = 0) => {
    const p = await scr(x, z, y);
    await page.touchscreen.tap(p.x, p.y);
    return p;
  };
  const rect = (sel) =>
    page.evaluate((sel) => {
      const e = document.querySelector(sel);
      if (!e || e.classList.contains('empty')) return null;
      const r = e.getBoundingClientRect();
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, sel);
  const pickBtn = async () => {
    const r = await rect('.pxh-pick');
    if (r) await page.touchscreen.tap(r.x, r.y);
    await sleep(700);
    return !!r;
  };
  const farAt = (pts) =>
    game((G, pts) => {
      const far = G.host.scene.getObjectByName('slot:clay-far').userData.clay;
      return pts.map(([x, z]) => far.at(x, z));
    }, pts);
  const clayRep = () => game((G) => G.host.region('clubclay')?.region.clayPlay?.report() ?? null);
  /** 远场的线（本地坐标 → 世界：场地中心 17, 25）：i 号线上还盖着土的比例 */
  const lineCover = (i) =>
    game((G, i) => {
      const st = G.host.scene.getObjectByName('slot:clay-far').userData.clay.state;
      const t = st.tape[i];
      return +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(3);
    }, i);
  const where = (n) =>
    game((G, n) => {
      const o = G.host.scene.getObjectByName(n);
      const p = o.getWorldPosition(o.position.clone());
      return [p.x, p.z];
    }, n);

  // 上午 10 点（不在红土的高峰里：拿起拖垫不开班）、钟停住（脚本慢，手势的量不受日钟影响）
  await game((G) => {
    G.hour(10.5);
    G.host.day.speed = 0;
  });
  await sleep(800);

  // ── 1. 空手按住走照旧 ──
  await tp(27.5, 19.0);
  await sleep(1200);
  const a0 = await S();
  {
    const me = await scr(a0.x, a0.z);
    await send('touchStart', [{ x: me.x - 110, y: me.y, id: 1 }]);
    await sleep(1500);
    nums.emptyGesture = (await I3()).gesture;
    await send('touchEnd', []);
  }
  const a1 = await S();
  nums.emptyWalk = +Math.hypot(a1.x - a0.x, a1.z - a0.z).toFixed(2);
  log('1. 空手按住 1.5 秒（手指在左边 110 px）', { from: a0, to: a1, walked: nums.emptyWalk, gesture: nums.emptyGesture });

  // ── 2. 点远处的拖垫 = 走过去拿起 ──
  const mat = await where('slot:drag-mat');
  await tp(31.0, 21.0);
  await sleep(1000);
  nums.matDist = +Math.hypot(mat[0] - 31, mat[1] - 21).toFixed(1);
  await tapWorld(mat[0], mat[1]);
  await sleep(700);
  nums.goalRing = (await I3()).goal;
  await shot('tap-mat-walking');
  nums.matSec = await until(async () => (await S()).held === 'drag-mat', 12000);
  log('2. 点远处的拖垫', { dist: nums.matDist, goalRing: nums.goalRing, sec: nums.matSec, s: await S() });

  // ── 3. 拿着拖垫画 S 形 ──
  const s3 = await S();
  // 从总监西边 0.8 米起，往西画到 x 18.6（网在 x 17），z 按正弦摆 ±3、一整个周期 = 一个横着的 S（远场东半边）
  const x0 = s3.x - 0.8;
  const span = x0 - 18.6;
  const zOf = (x) => s3.z + Math.sin(((x0 - x) / span) * Math.PI * 2) * 3;
  const S_PTS = [];
  for (let x = x0; x >= 18.6 - 1e-6; x -= 0.45) S_PTS.push([x, zOf(x)]);
  // 量的点：S 线上每 0.3 米一个，去掉最后 1.8 米（拖垫拖在身后 1.75 米，最后一段没拖到）
  const sample = [];
  for (let x = x0 - 0.3; x > 18.6 + 1.8; x -= 0.3) sample.push([x, zOf(x)]);
  const before = await farAt(sample);
  nums.gestureOnMat = null;
  await drawWorld(S_PTS, {
    steps: 4,
    stepMs: 60,
    mid: async () => {
      const i = await I3();
      nums.gestureOnMat = i.gesture;
      nums.trailPts = i.trail;
      await shot('mat-drawing-S');
    },
  });
  nums.matTrailSec = await until(async () => (await I3()).trail === 0, 25000);
  await sleep(600);
  const after = await farAt(sample);
  const br = (a) => a.filter((c) => c.state === 'brushed').length;
  nums.sBrushed = `${br(before)}/${sample.length} → ${br(after)}/${sample.length}`;
  nums.sDust = `${(before.reduce((a, c) => a + c.dust, 0) / sample.length).toFixed(2)} → ${(after.reduce((a, c) => a + c.dust, 0) / sample.length).toFixed(2)}`;
  const s3b = await S();
  log('3. 拖垫画 S 形', {
    gesture: nums.gestureOnMat,
    trailPtsWhileDrawing: nums.trailPts,
    trailDoneSec: nums.matTrailSec,
    brushedOnS: nums.sBrushed,
    dustOnS: nums.sDust,
    end: s3b,
    lastDrawn: S_PTS[S_PTS.length - 1].map((v) => +v.toFixed(2)),
  });
  // 往后退一步再截图（拖垫留在原地，S 形在画面里）
  await shot('mat-S-dragged');
  await pickBtn(); // 放下拖垫

  // ── 4. 水管：点喷头 = 走过去拿；按住一块地 ──
  const noz = await game((G) => {
    const reel = G.host.scene.getObjectByName('slot:hose-reel');
    const p = reel.userData.nozzle.getWorldPosition(reel.position.clone());
    return [p.x, p.z, p.y];
  });
  await tp(26.5, 21.5);
  await sleep(800);
  await tapWorld(noz[0], noz[1], noz[2]);
  nums.hoseSec = await until(async () => (await S()).held === 'hose', 12000);
  log('4. 点卷盘下的喷头', { noz, sec: nums.hoseSec, s: await S() });
  const s4 = await S();
  // 往西南 3 米那块地（远场后场里）
  const spot = [s4.x - 2.6, s4.z + 1.6];
  const w0 = (await farAt([spot]))[0];
  const rep0 = await clayRep();
  const wet = [];
  await holdWorld(spot[0], spot[1], 3200, async (sec) => {
    const c = (await farAt([spot]))[0];
    const r = await clayRep();
    wet.push({ sec, wet: +c.wet.toFixed(2), state: c.state, puddle: +(r?.puddle ?? 0).toFixed(3), holding: (await S()).holding });
    if (sec === 2) await shot('hose-hold-2s');
  });
  const s4b = await S();
  nums.hoseMoved = +Math.hypot(s4b.x - s4.x, s4b.z - s4.z).toFixed(2);
  const w3 = (await farAt([spot]))[0];
  const rep3 = await clayRep();
  // 再按 4 秒
  await holdWorld(spot[0], spot[1], 4000);
  const rep7 = await clayRep();
  await sleep(600);
  await shot('hose-puddle');
  nums.hose = {
    wet: `${w0.wet.toFixed(2)}(${w0.state}) → 3 秒 ${w3.wet.toFixed(2)}(${w3.state})`,
    puddle: `${(rep0?.puddle ?? 0).toFixed(3)} → 3 秒 ${(rep3?.puddle ?? 0).toFixed(3)} → 7 秒 ${(rep7?.puddle ?? 0).toFixed(3)}`,
    moved: nums.hoseMoved,
  };
  log('4. 水管按住一块地', { spot, perSec: wet, ...nums.hose, holdingAfter: (await S()).holding });

  // ── 5. 扫线刷沿东底线滑 ──
  await pickBtn(); // 放下水管（喷头挂回卷盘）
  const brush = await where('slot:line-brush');
  await tp(brush[0] + 2.2, brush[1] - 1.5);
  await sleep(800);
  await tapWorld(brush[0], brush[1]);
  nums.brushSec = await until(async () => (await S()).held === 'line-brush', 12000);
  log('5. 点扫线刷', { brush, sec: nums.brushSec, s: await S() });
  // 东底线（1 号线：x = 17 + 11.88，z 19.5…30.5）：从北头往南滑
  const LX = 17 + 11.88;
  // 先把线盖上土（拖垫刚才没拖到这里时它本来就盖着；量开始时的比例）
  const c0 = await lineCover(1);
  // 线上的格子（每 0.18 米一格，本地 z = 世界 z − 25）在 [z0, z1] 里干净（盖土 < 0.3）的比例
  const lineClean = (z0, z1) =>
    game(
      (G, [z0, z1]) => {
        const st = G.host.scene.getObjectByName('slot:clay-far').userData.clay.state;
        const l = st.lines[1];
        let n = 0;
        let ok = 0;
        for (let k = 0; k < st.tape[1].length; k++) {
          const z = 25 + Math.min(l.a1, l.a0 + k * 0.18);
          if (z < z0 || z > z1 || l.a0 + k * 0.18 > l.a1 + 0.18) continue;
          n++;
          if (st.tape[1][k] < 0.3) ok++;
        }
        return `${ok}/${n}`;
      },
      [z0, z1],
    );
  const SL = [20.5, 29.5];
  const k0 = await lineClean(SL[0], SL[1]);
  await drawWorld(
    [
      [LX, SL[0]],
      [LX, 23.5],
      [LX, 26.5],
      [LX, SL[1]],
    ],
    {
      steps: 10,
      stepMs: 60,
      mid: async () => {
        await shot('brush-sliding');
      },
    },
  );
  await until(async () => (await I3()).trail === 0, 20000);
  await sleep(500);
  const c1 = await lineCover(1);
  const k1 = await lineClean(SL[0], SL[1]);
  nums.lineCover = `${c0} → ${c1}`;
  nums.lineClean = `${k0} → ${k1}`;
  log('5. 扫线刷沿东底线滑', { slid: SL, cover: nums.lineCover, cleanInSlid: nums.lineClean, s: await S() });
  await shot('brush-line-white');
  await pickBtn();

  // ── 6. 前台：柜台上的毛巾拖到客人身上 ──
  await tp(55.55, 8.6, 1.25);
  await sleep(1500);
  const desk = await game((G) => {
    const reg = G.host.region('clubdesk');
    const g = reg?.region.life?.game.atCounter();
    const c = G.host.scene.getObjectByName('slot:desk-counter');
    return {
      guest: g ? [g.position.x, g.position.z] : null,
      towels: c?.userData.towels?.() ?? null,
      sources: G.integ3().sources,
    };
  });
  log('6. 前台', desk);
  // 柜台上那叠毛巾的屏幕位置（同 integ3-demo 的 stack()）
  const stackScr = await game((G) => {
    const c = G.host.scene.getObjectByName('slot:desk-counter');
    const sp = c.userData.spots;
    const n = c.userData.towels();
    const v = new G.host.director.position.constructor(sp.towels[0], sp.towels[1] + n * (sp.towelH ?? 0.08), sp.towels[2]);
    c.localToWorld(v);
    return G.host.play.project(v, innerWidth, innerHeight);
  });
  // 拖到别处 = 放回
  {
    await send('touchStart', [{ x: stackScr.x, y: stackScr.y, id: 1 }]);
    await sleep(220);
    for (let k = 1; k <= 8; k++) {
      await send('touchMove', [{ x: stackScr.x - 15 * k, y: stackScr.y + 25 * k, id: 1 }]);
      await sleep(40);
    }
    nums.dragBackDragging = (await I3()).dragging;
    await send('touchEnd', []);
    await sleep(300);
  }
  const t1 = await game((G) => G.host.scene.getObjectByName('slot:desk-counter').userData.towels());
  // 目标：柜台前的客人（没有就找最近的演员表的人）
  let target = desk.guest;
  if (!target)
    target = await game((G) => {
      const me = G.host.director.position;
      let best = null;
      let bd = 14;
      for (const b of G.host.cast?.bound() ?? []) {
        if (!b.obj.visible) continue;
        const p = b.obj.getWorldPosition(b.obj.position.clone());
        const d = Math.hypot(p.x - me.x, p.z - me.z);
        if (d < bd) {
          bd = d;
          best = [p.x, p.z];
        }
      }
      return best;
    });
  log('6. 目标', target);
  if (target) {
    const waist = await scr(target[0], target[1], 0.9);
    await send('touchStart', [{ x: stackScr.x, y: stackScr.y, id: 1 }]);
    await sleep(220);
    for (let k = 1; k <= 10; k++) {
      await send('touchMove', [
        { x: stackScr.x + ((waist.x - stackScr.x) * k) / 10, y: stackScr.y + ((waist.y - stackScr.y) * k) / 10, id: 1 },
      ]);
      await sleep(50);
    }
    const mid = await I3();
    nums.dragOver = mid.over;
    await shot('towel-drag-over-guest');
    await send('touchEnd', []);
    await sleep(500);
    const says = await page.evaluate(() =>
      [...document.querySelectorAll('.k2-root .k2-say')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent),
    );
    const t2 = await game((G) => G.host.scene.getObjectByName('slot:desk-counter').userData.towels());
    nums.towel = { back: nums.dragBackDragging, towels: `${desk.towels} → 放回 ${t1} → 递过去 ${t2}`, over: nums.dragOver, given: (await I3()).given, says };
    log('6. 毛巾拖到客人身上', nums.towel);
    await shot('towel-given-say');
  }

  // ── 7. 横屏一张：拿水管按住一块地 ──
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(800);
  await tp(noz[0] - 0.8, noz[1] + 0.3);
  await sleep(600);
  await tapWorld(noz[0], noz[1], noz[2]);
  await until(async () => (await S()).held === 'hose', 8000);
  const s7 = await S();
  await holdWorld(s7.x - 3.0, s7.z + 0.5, 2500, async (sec) => {
    if (sec === 2) await shot('landscape-hose');
  });
  log('7. 横屏', { held: (await S()).held });
  await page.setViewportSize({ width: 390, height: 844 });
  log('数', nums);
};
