// 界面小组件（UI 子代理）：先翻组件画廊（?kitsheet=1）每一节截一张，再关掉画廊在真场景里调一遍每个组件。
//   PORT=5301 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/ui.mjs <输出目录> \
//     'http://localhost:5301/clubwalk.html?gamereset=1&kitsheet=1'
// 截图只放本地 ~/workspace/tennis-director-refs/stier/ui/round-N/。
const SECTIONS = ['float', 'ring', 'mark', 'bar', 'card', 'wheel', 'wheel9', 'stamp', 'sheet', 'log', 'icons'];

import { readFileSync } from 'node:fs';

/** 两张截图并排一张（新卡 / 旧卡、纸卡 / 人物卡对比）：开一个新页面摆两张图截下来 */
async function sideBySide(page, a, b, la, lb, out) {
  const p2 = await page.context().newPage();
  const img = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
  await p2.setViewportSize({ width: 800, height: 880 });
  await p2.setContent(
    `<body style="margin:0;background:#2c2848;display:flex;gap:8px;padding:8px;font:600 14px system-ui;color:#fff0c4">` +
      `<div><div>${la}</div><img src="${img(a)}" style="width:390px"></div>` +
      `<div><div>${lb}</div><img src="${img(b)}" style="width:390px"></div></body>`,
  );
  await p2.screenshot({ path: out });
  await p2.close();
}

export default async ({ page, shot, game, step, tap, log, sleep, W, H }) => {
  const OUT = process.argv[3];
  // ── 画廊 ──
  const hasGal = await page.evaluate(() => !!document.querySelector('.kit-gal'));
  if (hasGal) {
    for (const s of SECTIONS) {
      await page.evaluate((id) => {
        const el = document.getElementById(`kit-s-${id}`);
        el?.scrollIntoView({ block: 'start' });
      }, s);
      await sleep(250);
      await shot(`gal-${s}`);
    }
    // 画廊里的多选转盘能点：点一个没选的，看 ✓ 和计数
    await page.evaluate(() => document.getElementById('kit-s-wheel')?.scrollIntoView({ block: 'start' }));
    await sleep(150);
    const opt = await page.evaluate(() => {
      const b = document.querySelectorAll('#kit-s-wheel .wst')[1]?.querySelectorAll('.opt')[2];
      const r = b?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
    if (opt) {
      await tap(opt.x, opt.y);
      await sleep(250);
      await shot('gal-wheel-tapped');
    }
    await page.evaluate(() => document.querySelector('.kit-gal')?.remove());
  }

  // ── 真场景：每个组件调一遍 ──
  await sleep(300);
  await shot('live-start');
  // 浮动数字（连着三个，看错开）+ 头顶进度环 + 一班的条
  await game((G) => {
    const k = G.kit;
    const d = G.host.director;
    k.ring('ui-demo', d, 0.45, 'drag');
    k.bar({ icon: 'drag', progress: 0.45, dims: [{ icon: 'drag', v: 0.66 }, { icon: 'broom', v: 0.33 }, { icon: 'water', v: 1 }] });
    k.float(d, '+3', 'gain', 'drag');
    setTimeout(() => k.float(d, '+12', 'coin'), 120);
    setTimeout(() => k.float(d, '+1', 'favor'), 240);
  });
  await sleep(450);
  await shot('live-float-ring-bar');
  // 头顶小圆牌：一个在总监头上（叠在进度环上面），一个在画面外（贴边）
  await game((G) => {
    const d = G.host.director;
    G.kit.mark('ui-a', d, 'ticket', 'loss');
    const far = d.position.clone();
    far.x += 80;
    far.y += 2;
    G.kit.mark('ui-b', far, 'stall', 'coin');
  });
  await sleep(400);
  await shot('live-mark');
  await game((G) => {
    G.kit.mark('ui-a', null);
    G.kit.mark('ui-b', null);
  });
  // 进度环满
  await game((G) => {
    G.kit.ring('ui-demo', G.host.director, 1, 'drag');
    G.kit.bar({ icon: 'drag', progress: 1, dims: [{ icon: 'drag', v: 1 }, { icon: 'broom', v: 0.66 }, { icon: 'water', v: 1 }] });
  });
  await sleep(500);
  await shot('live-ring-full');
  // 解锁（两个连着来，排队）
  await game((G) => {
    G.kit.stamp('cart', '场地小车');
    G.kit.stamp('water', '定时喷灌');
  });
  await sleep(700);
  await shot('live-stamp');
  await sleep(2600);
  await shot('live-stamp-2');
  // 结果卡：等星和金币滚完
  await game((G) => {
    G.kit.ring('ui-demo', null);
    G.kit.bar(null);
    window.__uiCard = G.kit.card({
      icon: 'drag',
      title: '红土 · 开场前',
      stars: 2,
      rows: [
        { icon: 'drag', stars: 3 },
        { icon: 'broom', stars: 2 },
        { icon: 'water', stars: 1 },
      ],
      coins: 34,
      buttons: [
        { id: 'again', label: '再来', icon: 'clock' },
        { id: 'ok', label: '好', icon: 'check', primary: true },
      ],
    });
  });
  await sleep(250);
  await shot('live-card-in');
  await sleep(1400);
  await shot('live-card');
  // 点"好"
  const ok = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.kit-card .kit-pb.pri')].pop();
    const r = b?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } : null;
  });
  log('card ok button', ok);
  if (ok) await tap(ok.x, ok.y);
  log('card result', await page.evaluate(() => window.__uiCard));
  // 要你选的卡：每个按钮写着代价；点外面不关（抖一下）
  await game((G) => {
    window.__uiChoose = G.kit.card({
      icon: 'ticket',
      title: '开单还是放过？',
      rows: [{ icon: 'net', text: '没订场占着 3 号场' }],
      buttons: [
        { id: 'let', label: '放过', icon: 'cross', gives: [{ icon: 'heart', value: -2 }, { icon: 'risk', value: '再犯' }] },
        { id: 'warn', label: '口头提醒', icon: 'talk', gives: [{ icon: 'clock', value: '5分钟' }] },
        { id: 'tick', label: '开单', icon: 'ticket', primary: true, gives: [{ icon: 'coin', value: 40 }, { icon: 'heart', value: -3 }] },
      ],
    });
  });
  await sleep(500);
  const chooseShot = await shot('live-card-choose');
  try {
    const oldC = `${process.env.HOME}/workspace/tennis-director-refs/stier/ui/round-3/${W > H ? 'land/09' : '20'}-live-card-choose.png`;
    await sideBySide(page, oldC, `${OUT}/${chooseShot}`, '旧（第 3 版）', '新（纸卡）', `${OUT}/cmp-card-old-new.png`);
  } catch (e) {
    log('no old card shot', String(e));
  }
  await tap(195, 200);
  await sleep(120);
  await shot('live-card-choose-shake');
  log('choose card still open after outside tap', await page.evaluate(() => !!document.querySelector('.kit-card')));
  const tick = await page.evaluate(() => {
    const r = document.querySelector('.kit-card .kit-pb.pri')?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } : null;
  });
  log('choose card primary', tick);
  if (tick) await tap(tick.x, tick.y);
  log('choose result', await page.evaluate(() => window.__uiChoose));
  // 卡讲的是谁（KitCard.who）：卡头是他的像素肖像，他头顶一个草帽色箭头
  const whoName = await game((G) => {
    const d = G.host.director.getWorldPosition(G.host.director.position.clone());
    const dist = (o) => o.getWorldPosition(d.clone()).distanceTo(d);
    const b = [...(G.host.cast?.bound() ?? [])].sort((x, y) => dist(x.obj) - dist(y.obj))[0];
    window.__uiWho = G.kit.card({
      icon: 'string',
      who: b ? b.obj : undefined,
      title: '要不要降磅？',
      rows: [{ icon: 'heart', text: '他说手肘有点疼' }],
      buttons: [
        { id: 'coach', label: '交给教练', icon: 'director', gives: [{ icon: 'coin', value: '0' }] },
        { id: 'lb', label: '降两磅', icon: 'string', primary: true, gives: [{ icon: 'coin', value: 25 }, { icon: 'risk', value: '复查' }] },
      ],
    });
    return b ? b.id : null;
  });
  log('who card person', whoName);
  await sleep(500);
  const whoShot = await shot('live-card-who');
  log(
    'focus arrow',
    await page.evaluate(() => {
      const f = document.querySelector('.pxh-focus');
      const r = f?.getBoundingClientRect();
      return f ? { shown: !f.hidden, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) } : null;
    }),
  );
  const lb2 = await page.evaluate(() => {
    const r = document.querySelector('.kit-card .kit-pb.pri')?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (lb2) await tap(lb2.x, lb2.y);
  log('who card result', await page.evaluate(() => window.__uiWho), 'focus after close', await page.evaluate(() => !!document.querySelector('.pxh-focus')?.hidden));
  // 人物卡的游戏行（cast.cardRow）：同一张纸
  if (whoName) {
    await game((G, id) => {
      window.__uiRowOff = G.host.cast.cardRow((pid) =>
        pid === id
          ? {
              icon: 'heart',
              text: '想去泳池躺一会儿',
              buttons: [
                { id: 'go', icon: 'director', label: '陪他去', gives: [{ icon: 'clock', value: '30分' }], onTap: () => (window.__uiRowTap = 'go') },
                { id: 'call', icon: 'talk', label: '叫他过来', gives: [{ icon: 'stall', value: -15 }], onTap: () => (window.__uiRowTap = 'call') },
              ],
            }
          : null,
      );
      window.__cast.open(id); // 调试直接开人物卡（INTEG-2 起玩法调 host.cast.open 在新界面里出圆环）
    }, whoName);
    await sleep(600);
    const personShot = await shot('live-personcard-row');
    await sideBySide(page, `${OUT}/${whoShot}`, `${OUT}/${personShot}`, '结果卡（kit.card + who）', '人物卡 + 游戏行', `${OUT}/cmp-kitcard-vs-personcard.png`);
    const rb = await page.evaluate(() => {
      const r = document.querySelector('.pxc-game .pxs-big')?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    });
    if (rb) await tap(rb.x, rb.y);
    log('card row tap', await page.evaluate(() => window.__uiRowTap));
    await tap(195, 120);
    await sleep(300);
    await game(() => window.__uiRowOff?.());
  }
  // 转盘：贴着离总监最近的一个演员（没有就贴总监）
  await game((G) => {
    const d = G.host.director;
    window.__uiWheel = G.kit.wheel(d, [
      { id: 'court', icon: 'net', label: '没订场占场' },
      { id: 'guest', icon: 'ticket', label: '客人没登记' },
      { id: 'over', icon: 'clock', label: '超时' },
      { id: 'shoe', icon: 'shirt', label: '黑底鞋' },
      { id: 'card', icon: 'lock', label: '会籍过期' },
    ], { multi: true, title: '勾违规' });
  });
  await sleep(400);
  const opts = await page.evaluate(() =>
    [...document.querySelectorAll('.kit-root .kit-wheel .opt')].map((b) => {
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    }),
  );
  log('wheel opts', opts);
  if (opts[0]) await tap(opts[0].x, opts[0].y);
  if (opts[2]) await tap(opts[2].x, opts[2].y);
  await sleep(250);
  await shot('live-wheel-multi');
  const okw = await page.evaluate(() => {
    const r = document.querySelector('.kit-root .kit-wheel .okb')?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (okw) await tap(okw.x, okw.y);
  log('wheel result', await page.evaluate(() => window.__uiWheel));
  // 单选转盘
  await game((G) => {
    window.__uiWheel1 = G.kit.wheel(G.host.director, [
      { id: 'lb', icon: 'string', label: '降磅数' },
      { id: 'soft', icon: 'heart', label: '换软线' },
      { id: 'damp', icon: 'towel', label: '加避震器' },
    ], { title: '开方' });
  });
  await sleep(400);
  await shot('live-wheel-single');
  const ctr = await page.evaluate(() =>
    [...document.querySelectorAll('.kit-root .kit-wheel .opt')].map((b) => {
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }),
  );
  const wc = await page.evaluate(() => {
    const r = document.querySelector('.kit-root .kit-wheel')?.getBoundingClientRect();
    return r ? { x: r.x, y: r.y } : null;
  });
  // 手指（CDP 的触摸事件，不用鼠标：第 2 轮评判发现手指滑动会被浏览器当成拖页面）：
  // 按住右边的盘 → 名字牌在它上方；滑到下一个 → 牌子跟着走；滑回中间松手 → 不选、转盘还在
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const slide = async (a, b, n = 6) => {
    for (let k = 1; k <= n; k++) {
      await touch('touchMove', a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n);
      await sleep(30);
    }
  };
  await page.evaluate(() => {
    window.__ev = [];
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
      document.addEventListener(t, (e) => window.__ev.push(`${t}:${e.pointerType}`), true);
  });
  await touch('touchStart', ctr[1].x, ctr[1].y);
  await sleep(150);
  await shot('live-wheel-press');
  await slide(ctr[1], ctr[2]);
  await sleep(150);
  await shot('live-wheel-slide');
  await slide(ctr[2], wc);
  await touch('touchEnd');
  await sleep(150);
  log('touch events', await page.evaluate(() => [...new Set(window.__ev)]));
  log('wheel1 open after center release', await page.evaluate(() => !!document.querySelector('.kit-root .kit-wheel')));
  // 再用手指：按在第 1 个上，滑到第 2 个上松手 = 选第 2 个
  await touch('touchStart', ctr[0].x, ctr[0].y);
  await sleep(80);
  await slide(ctr[0], ctr[1]);
  await touch('touchEnd');
  await sleep(200);
  log('wheel1 result (touch slide 0→1)', await page.evaluate(() => Promise.race([window.__uiWheel1, new Promise((r) => setTimeout(() => r('pending'), 50))])));
  // 九个盘的转盘（开方）：每个盘下面常驻名字，量一遍盘和名字牌两两不叠、都在屏幕里；再用手指滑选一次
  await game((G) => {
    window.__uiWheel9 = G.kit.wheel(G.host.director, [
      { id: 'lb', icon: 'string', label: '降磅数' },
      { id: 'soft', icon: 'heart', label: '换软线' },
      { id: 'damp', icon: 'towel', label: '加避震器' },
      { id: 'grip', icon: 'hand', label: '大一号握把' },
      { id: 'coach', icon: 'director', label: '去上课' },
      { id: 'doc', icon: 'risk', label: '看医生' },
      { id: 'new', icon: 'racket', label: '换拍子' },
      { id: 'ball', icon: 'ball', label: '换新球' },
      { id: 'no', icon: 'cross', label: '不改' },
    ], { title: '开方' });
  });
  await sleep(400);
  await shot('live-wheel9');
  const geo9 = await page.evaluate(() => {
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom };
    };
    const root = document.querySelector('.kit-root .kit-wheel');
    const discs = [...root.querySelectorAll('.opt')].map(box);
    const names = [...root.querySelectorAll('.nm')].map((e) => ({ ...box(e), text: e.textContent }));
    return { discs, names, vw: innerWidth, vh: innerHeight };
  });
  const bad9 = [];
  const all9 = [...geo9.discs.map((b, i) => ({ ...b, k: `盘${i}` })), ...geo9.names.map((b, i) => ({ ...b, k: `名${i}` }))];
  for (let i = 0; i < all9.length; i++) {
    const a = all9[i];
    if (a.l < 0 || a.t < 0 || a.r > geo9.vw || a.b > geo9.vh) bad9.push(`${a.k} 出屏`);
    for (let j = i + 1; j < all9.length; j++) {
      const b = all9[j];
      if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) bad9.push(`${a.k} 叠 ${b.k}`);
    }
  }
  for (const n of geo9.names) if ([...n.text].length > 4) bad9.push(`名字超过 4 个字：${n.text}`);
  if (geo9.names.length !== 9) bad9.push(`名字牌 ${geo9.names.length} 个`);
  log('wheel9 names', geo9.names.map((n) => n.text).join(' '));
  log('wheel9 overlap / offscreen', bad9.length ? bad9 : 'none');
  // 手指：按在第 3 个上，滑到第 4 个上松手 = 选第 4 个（grip）
  const c9 = geo9.discs.map((b) => ({ x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 }));
  await touch('touchStart', c9[2].x, c9[2].y);
  await sleep(80);
  await slide(c9[2], c9[3]);
  await sleep(120);
  await shot('live-wheel9-slide');
  await touch('touchEnd');
  await sleep(200);
  const r9 = await page.evaluate(() => Promise.race([window.__uiWheel9, new Promise((r) => setTimeout(() => r('pending'), 50))]));
  log('wheel9 result (touch slide 2→3)', r9);
  if (!Array.isArray(r9) || r9[0] !== 'grip') bad9.push(`滑选结果 ${JSON.stringify(r9)}`);
  if (bad9.length) await page.evaluate((m) => console.error(`wheel9: ${m}`), bad9.join('; '));
  // 日志：先记几条，点右下的日志按钮
  await game((G) => {
    const T = [
      ['s5', '给 Dan 开了单：没订场占着 3 号场', 9, -1],
      ['s7', '陪 Harper 去泳池躺了一会儿，他说下次还想来', 0, 2],
      ['s1', '红土一班 ★★☆', 34, 0],
      ['s6', '穿线机坏了，Mia 的拍子没穿完，她很不高兴', -12, -2],
      ['s9', '餐车分成', 31, 0],
    ];
    for (let i = 0; i < 15; i++) {
      const [f, text, cash, favor] = T[i % T.length];
      G.game.log({ f, key: 'ui.demo', text, cash: cash || undefined, favor: favor || undefined });
    }
    G.game.log({ f: 's1', key: 'ui.demo', text: '红土一班两颗星', cash: 34 });
    G.game.log({ f: 's7', key: 'ui.demo', text: '陪 Harper 去泳池躺了一会儿', favor: 2 });
    G.game.log({ f: 's5', key: 'ui.demo', text: '给 Dan 开了单：没订场占着 3 号场', cash: 40, favor: -3 });
  });
  const lb = await page.evaluate(() => {
    const r = document.querySelector('.pxh-btn[data-id="log"]')?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } : null;
  });
  log('log button', lb);
  await shot('live-dock');
  if (lb) await tap(lb.x, lb.y);
  await sleep(500);
  await shot('live-log-18');
  const close = await page.evaluate(() => {
    const r = document.querySelector('.kit-sheet .pxs-x')?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (close) await tap(close.x, close.y);
  // 收盘结算卡：跳到 21:59
  await game((G) => {
    G.game.earn('s1', 'ui.demo', '红土一班 ★★', 34);
    G.game.earn('s9', 'ui.demo', '塔可车分成', 18);
    G.game.earn('s2', 'ui.demo', '小林的工资', -30);
    G.hour(21.98);
  });
  await step(3);
  const settleShot = await shot('live-settle');
  // 收盘卡是纯通知：右下的按钮还点得到；点日志按钮 = 收起收盘卡、打开日志
  const hit = await page.evaluate(() => {
    const b = document.querySelector('.pxh-btn[data-id="log"]');
    const r = b?.getBoundingClientRect();
    if (!r) return null;
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { onButton: !!(e && b.contains(e)), x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  log('settle open: log button reachable', hit);
  const old = `${process.env.HOME}/workspace/tennis-director-refs/stier/ui/round-3/${W > H ? 'land/17' : '28'}-live-settle.png`;
  try {
    await sideBySide(page, old, `${OUT}/${settleShot}`, '旧（第 3 版）', '新（纸卡）', `${OUT}/cmp-settle-old-new.png`);
  } catch (e) {
    log('no old settle shot', String(e));
  }
  if (hit) {
    await tap(hit.x, hit.y);
    await sleep(500);
    log('after tapping log: settle gone, log open', await page.evaluate(() => [!document.querySelector('.pxs-kitsettle'), !!document.querySelector('.pxs-kitlog')]));
    await shot('live-settle-then-log');
  }
  // 中间 60% 的界面框：数一下（转盘、浮动数字、进度环以外不该有）
  const mid = await page.evaluate(
    ([w, h]) => {
      const x0 = w * 0.2;
      const x1 = w * 0.8;
      const y0 = h * 0.2;
      const y1 = h * 0.8;
      const hits = [];
      for (const el of document.querySelectorAll('.kit-root > *')) {
        const r = el.getBoundingClientRect();
        if (!r.width || el.classList.contains('kit-veil')) continue;
        if (r.right > x0 && r.left < x1 && r.bottom > y0 && r.top < y1) hits.push(el.className);
      }
      return hits;
    },
    [W, H],
  );
  log('mid60 kit elements (settle open)', mid);
  // 小按钮 ≥ 44 px
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('.kit-root button, .pxh-root button')]
      .map((b) => [b, b.getBoundingClientRect()])
      .filter(([, r]) => r.width && (r.width < 44 || r.height < 44))
      .map(([b, r]) => [Math.round(r.width), Math.round(r.height), b.className, b.getAttribute('aria-label')]),
  );
  log('buttons < 44px', small);
};
