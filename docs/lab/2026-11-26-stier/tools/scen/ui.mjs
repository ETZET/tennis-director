// 界面小组件（UI 子代理）：先翻组件画廊（?kitsheet=1）每一节截一张，再关掉画廊在真场景里调一遍每个组件。
//   PORT=5301 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/ui.mjs <输出目录> \
//     'http://localhost:5301/clubwalk.html?gamereset=1&kitsheet=1'
// 截图只放本地 ~/workspace/tennis-director-refs/stier/ui/round-N/。
const SECTIONS = ['float', 'ring', 'bar', 'card', 'wheel', 'stamp', 'sheet', 'log', 'icons'];

export default async ({ page, shot, game, step, tap, log, sleep, W, H }) => {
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
    const b = [...document.querySelectorAll('.kit-card .kit-btn.pri')].pop();
    const r = b?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } : null;
  });
  log('card ok button', ok);
  if (ok) await tap(ok.x, ok.y);
  log('card result', await page.evaluate(() => window.__uiCard));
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
  const o1 = await page.evaluate(() => {
    const r = document.querySelectorAll('.kit-root .kit-wheel .opt')[1]?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (o1) await tap(o1.x, o1.y);
  log('wheel1 result', await page.evaluate(() => window.__uiWheel1));
  // 日志：先记几条，点右下的日志按钮
  await game((G) => {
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
  await shot('live-log');
  const close = await page.evaluate(() => {
    const r = document.querySelector('.kit-sheet .kit-btn.pri')?.getBoundingClientRect();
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
  await shot('live-settle');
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
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.width && (r.width < 44 || r.height < 44))
      .map((r) => [Math.round(r.width), Math.round(r.height)]),
  );
  log('buttons < 44px', small);
};
