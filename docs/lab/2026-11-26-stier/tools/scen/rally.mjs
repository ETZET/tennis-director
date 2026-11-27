// S8 听证会集结（RALLY）的场景脚本：PORT=5309 node ../stplay.mjs rally.mjs <输出目录> "http://localhost:5309/valley.html?gamereset=1"
// 走一遍：开局 → 第一天 20:00 灯一关、会员来找（接）→ 陪他练一次握手 → 第二天白天：拿牌子、立牌子、回去补、镇上立牌子
// → 镇上餐馆找人握手签名 → 报社登公告 → 俱乐部找会员签名、请好感够的人作证
// → 第二天 18:45 进市政厅大厅：你认识的人一个个走进来坐下 → 19:00 主席喊人、自动开会 → 证人站出来说话 → 委员举手表决 → 鼓掌 → 结果卡（拔河条）
// → 俱乐部的球场灯亮到几点。
// 路程用 play.teleport 快进（山谷大）；按钮照样点（卡片按钮、握手按住松开：按这个人的金色那段正中算按多久）。
export default async ({ page, shot, tap, step, game, log, sleep }) => {
  const R = (fn, arg) =>
    page.evaluate(
      ([src, a]) => {
        // biome-ignore lint/security/noGlobalEval: 测试脚本
        const f = eval(`(${src})`);
        return f(window.__rally, window.__game, a);
      },
      [fn.toString(), arg],
    );
  const tele = (x, z) => game((G, p) => G.host.play.teleport(p[0], p[1]), [x, z]);
  const center = async (sel) => {
    const el = await page.$(sel);
    const b = el ? await el.boundingBox() : null;
    return b ? [b.x + b.width / 2, b.y + b.height / 2] : null;
  };
  const tapSel = async (sel) => {
    const c = await center(sel);
    if (c) await tap(c[0], c[1]);
    return !!c;
  };
  const use = async () => {
    await game((G) => G.host.play.setUse(true));
    await sleep(120);
    await game((G) => G.host.play.setUse(false));
  };
  const setHour = async (d, h) => {
    await game((G, a) => (G.host.day.total = (a[0] - 1) * 24 + a[1]), [d, h]);
    await sleep(800);
    // 跨过收盘：结算卡点掉
    for (let i = 0; i < 4 && (await center('.kit-sheet')); i++) {
      if (!(await tapSel('.kit-sheet .kit-btn.pri'))) await tapSel('.kit-sheet');
      await sleep(500);
    }
  };
  /** 握手：像人一样看着条松手——你的手走到这个人金色那段正中（off = 故意偏多少，0..1 的力度）时抬手 */
  const valueNow = () =>
    page.evaluate(() => {
      const f = document.querySelector('.s8-grip .fill');
      return f ? (Number.parseFloat(f.style.width) / 100) * 1.15 : -1;
    });
  const grip = async (id, off = 0, shotName = null) => {
    for (let i = 0; i < 20 && !(await center('.s8-grip .btn')); i++) await sleep(150);
    const btn = await center('.s8-grip .btn');
    if (!btn) return false;
    const sp = await R((r, _g, a) => r.grip(a), id);
    const target = (sp.zone[0] + sp.zone[1]) / 2 + off;
    await page.mouse.move(btn[0], btn[1]);
    await page.mouse.down();
    if (shotName) {
      for (let i = 0; i < 100 && (await valueNow()) < 0.12; i++) await sleep(5);
      await shot(shotName);
    }
    // 在页面里盯着条，到了就抬手（同一帧发 pointerup，不受截图、通信的延迟影响）
    await page.evaluate(
      ([t]) =>
        new Promise((res) => {
          const tick = () => {
            const f = document.querySelector('.s8-grip .fill');
            const b = document.querySelector('.s8-grip .btn');
            if (!f || !b) return res(false);
            const v = (Number.parseFloat(f.style.width) / 100) * 1.15;
            if (v >= t) {
              b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
              return res(true);
            }
            requestAnimationFrame(tick);
          };
          tick();
        }),
      [target],
    );
    await page.mouse.up();
    return true;
  };

  await shot('start-clean');

  // ── 1. 第一天 20:00：灯一关，会员来找；接了先陪他练一次握手 ──
  await tele(-10, 33);
  await setHour(1, 19.8);
  await step(4);
  await shot('lights-on-1950');
  await step(10);
  log('offer', await R((r) => ({ phase: r.s().phase, asker: r.s().asker })));
  await shot('offer');
  await tapSel('.kit-btn.pri');
  await sleep(700);
  await shot('accepted');
  const asker = await R((r) => r.s().asker);
  if (await grip(asker, 0, 'practice')) {
    await sleep(700);
    await shot('practice-done');
    // 截图拖慢了松手、握砸了：练手不算，他再伸一次手
    await sleep(1600);
    if (await center('.s8-grip .btn')) {
      await grip(asker, 0, null);
      await sleep(700);
      await shot('practice-again');
    }
  }
  log('start', await R((r) => ({ phase: r.s().phase, hearingDay: r.s().hearingDay, neighbors: r.s().neighbors, signed: r.s().signed })));
  await step(2);
  await shot('lights-off');

  // ── 2. 第二天白天：牌子（大门口一次拿 3 块，回去补） ──
  await setHour(2, 9);
  await step(3);
  const depot = await R((r) => r.depot());
  const refill = async (name) => {
    await tele(depot[0] + 0.8, depot[2] + 1.2);
    await step(1.2);
    if (name) await shot(name);
    await game((G) => G.host.play.pick());
    await step(1.2);
  };
  const placeAll = async (ids, first) => {
    for (const id of ids) {
      const p = await R((r, _g, a) => r.slotAt(a), id);
      await tele(p[0] + 0.9, p[2] + 0.6);
      await step(1);
      if (id === first) await shot('slot-before');
      await game((G) => G.host.play.pick());
      await step(1.2);
      if (id === first) await shot('slot-after');
    }
  };
  await refill('depot');
  await placeAll(['club.gate', 'club.plaza', 'club.courts'], 'club.gate');
  await refill(null);
  await placeAll(['town.cityhall', 'town.diner', 'town.bank'], 'town.cityhall');
  log('placed', await R((r) => r.s().placed));

  // ── 3. 镇上：餐馆、报社前台找人签名（握手） ──
  const folk = await R((r) => r.folk());
  for (const [i, f] of folk.entries()) {
    // 餐馆的点就是总监该站的地方；报社前台的点是接待员本人，站到柜台前
    await tele(f.at[0] + (f.id.endsWith(':front') ? 0.8 : 0), f.at[1] + (f.id.endsWith(':front') ? 2.1 : 0));
    await step(1);
    await use();
    await sleep(500);
    // 第 3 个故意握软
    const ok = await grip(f.id, i === 2 ? -0.25 : 0, i === 0 ? 'grip-holding' : null);
    if (!ok) {
      log('no grip widget for', f.id);
      continue;
    }
    await sleep(600);
    if (i === 0) await shot('signed');
    if (i === 2) await shot('soft');
    await step(1.2);
  }
  log('signed', await R((r) => ({ signed: r.s().signed, refused: r.s().refused })));

  // ── 4. 报社登公告（整版） ──
  const nd = await R((r) => r.notice());
  await tele(nd[0], nd[1] + 1);
  await step(1.2);
  await use();
  await sleep(700);
  await shot('notice-card');
  await tapSel('.kit-btn.pri');
  await sleep(800);
  log('notice', await R((r, g) => ({ notice: r.s().notice, cash: g.s().cash })));

  // ── 5. 回俱乐部：找会员签名、请好感够的人作证 ──
  await tele(-17, 18);
  await step(3);
  const near = (await R((r) => r.asks())).filter((a) => !a.id.startsWith('town:'));
  log('club asks', near.map((a) => [a.id, a.mode, a.name]));
  const members = near.slice(0, 7);
  // 试玩捷径：把前三个人的好感调到 7.5（正常玩法靠聊天、请客、S7 陪他做事攒）
  for (const m of members.slice(0, 3))
    await game((G, id) => G.host.cast.nudge(id, 7.5 - G.host.cast.favor(id), '（试玩：好感调到 7.5）'), m.id);
  await step(1);
  for (const [k, m] of members.entries()) {
    const a = (await R((r) => r.asks())).find((x) => x.id === m.id);
    if (!a) {
      log('no ask for', m.id);
      continue;
    }
    await tele(a.at[0] + 0.8, a.at[2] + 0.5);
    await step(0.6);
    await use();
    await sleep(500);
    if (a.mode === 'sign') {
      await grip(m.id, 0, k === 1 ? 'grip-person' : null);
      await sleep(900);
      await step(0.8);
      if (k < 3) {
        await use();
        await sleep(500);
      }
    }
    if (await center('.kit-card')) {
      if (k === 0) await shot('pledge-card');
      await tapSel('.kit-btn.pri');
      await sleep(900);
      if (k === 0) await shot('pledged');
    }
  }
  await shot('club-progress');
  log('pledged', await R((r) => r.s().pledged));

  // ── 6. 听证会那晚：18:45 进市政厅大厅，看着人一个个进来坐下；19:00 自动开会 ──
  const hd = await R((r) => r.s().hearingDay);
  await setHour(hd, 18.72);
  const hall = await R((r) => r.hall());
  await tele(hall.podium[0] - 3.5, hall.podium[1] + 0.8);
  await step(3);
  await shot('hall-arriving');
  log('friends', await R((r) => r.friends()));
  await step(6);
  await shot('hall-filling');
  // 等主席喊人、开会（按演出的段落截图）
  // 段落有先后：已经演到后面的段落也算到了（机器忙的时候轮询慢，别漏截）
  const ORDER = ['open', 'witness:0', 'witness:1', 'witness:2', 'neighbors', 'vote', 'verdict', 'applause', 'result'];
  const waitBeat = async (b, ms = 40000) => {
    const want = ORDER.indexOf(b);
    for (let t = 0; t < ms; t += 150) {
      const cur = await R((r) => r.beat());
      if (ORDER.indexOf(cur) >= want) return true;
      await sleep(150);
    }
    return false;
  };
  await waitBeat('open');
  log('running', await R((r) => r.running()), await R((r, g) => g.s().clock.minute));
  await sleep(600);
  await shot('hearing-open');
  if (await waitBeat('witness:0')) {
    await sleep(1800);
    await shot('witness-1');
    await sleep(2300);
    await shot('witness-1b');
  }
  if (await waitBeat('witness:1', 9000)) {
    await sleep(2200);
    await shot('witness-2');
  }
  if (await waitBeat('vote')) {
    await sleep(2900);
    await shot('vote');
  }
  if (await waitBeat('verdict')) {
    await sleep(500);
    await shot('verdict');
  }
  if (await waitBeat('applause', 8000)) {
    await sleep(900);
    await shot('applause');
  }
  for (let i = 0; i < 40 && !(await center('.s8-res')); i++) await sleep(300);
  await shot('result');
  log('result', await R((r) => r.s().result), await R((r) => r.until()));
  await tapSel('.s8-res .s8-ok');
  await sleep(700);
  await shot('stamp');

  // ── 7. 俱乐部的灯：20:30、21:36 ──
  await setHour(hd, 20.5);
  await tele(-10, 33);
  await step(4);
  await shot('club-2030');
  log('lights 20:30', (await R((r) => r.lights())).slice(0, 3), await R((r) => r.until()));
  await setHour(hd, 21.6);
  await step(4);
  await shot('club-2136');
  log('lights 21:36', (await R((r) => r.lights())).slice(0, 3));
};
