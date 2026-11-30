// 专门的一幕的美术（ART-STAGE）：每一幕直接开一张（调试钩子 __clinic.preview / __front.preview），同一时刻、同一位置前后对比用。
// 跑：PORT=5385 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/stage-art.mjs \
//       ~/workspace/tennis-director-refs/stier/art-stage/before "http://localhost:5385/clubvista.html?gamereset=1&settle=0"
//   ONLY=look,video 只拍其中几幕
export default async ({ page, shot, game, log, sleep }) => {
  await page.waitForFunction(() => window.__clinic && window.__front && window.__game, null, { timeout: 60000 });
  await sleep(2500);
  const only = process.env.ONLY?.split(',');
  const want = (k) => !only || only.includes(k);
  const press = (sel, type) =>
    page.evaluate(
      ([s, t]) => {
        const b = document.querySelector(s);
        if (!b) return false;
        const r = b.getBoundingClientRect();
        b.dispatchEvent(
          new PointerEvent(t, {
            bubbles: true,
            pointerId: 7,
            clientX: r.left + r.width / 2,
            clientY: r.top + r.height / 2,
          }),
        );
        return true;
      },
      [sel, type],
    );
  const clinic = [
    ['look', 1.2],
    ['give', 1.2],
    ['video', 1.2],
    ['fit', 0],
    ['check', 1.2],
    ['stringer', 1.2],
    ['shelf-A', 1.2],
    ['shelf-B', 1.2],
    ['shelf-C', 1.2],
  ];
  // 门诊的几幕在会所 1F 里开（室内的固定光）；前台的几幕在到达图、早高峰 7:20（HOUR 改）
  const hour = Number(process.env.HOUR ?? 7.33);
  const setHour = (h) =>
    game((G, h) => {
      const d = Math.floor(G.host.day.total / 24);
      G.host.day.total = d * 24 + h;
    }, h);
  if (clinic.some(([k]) => want(k))) {
    await game((G) => G.vista.enter('lobby', 'fromPlaza'));
    await setHour(10.5);
    await sleep(2500);
  }
  for (const [k, t] of clinic) {
    if (!want(k)) continue;
    await page.evaluate((kk) => window.__clinic.preview(kk), k);
    await sleep(t * 1000);
    if (k === 'video') {
      // 取景框拖到他身上（框变绿）
      await page.evaluate(() => {
        const a = document.querySelector('.cl-aim');
        if (a) {
          a.style.left = `${innerWidth / 2 - 64}px`;
          a.style.top = `${innerHeight * 0.36}px`;
        }
      });
      await sleep(400);
    }
    if (k === 'fit') {
      await press('.cl-hold', 'pointerdown');
      await sleep(3200);
    }
    await shot(`clinic-${k}`);
    if (k === 'fit') await press('.cl-hold', 'pointerup');
    log('stage', k, await game((g) => g.stage()));
  }
  const front = ['look', 'counter', 'book', 'towels', 'water', 'rack', 'lost'];
  if (front.some((k) => want(k) || want(`desk-${k}`))) {
    await page.evaluate(() => window.__game.stage().open && document.querySelector('.stg-btns .k2c-x')?.click());
    await game((G) => G.vista.enter('arrive', 'fromCourt'));
    await setHour(hour);
    await sleep(2500);
  }
  for (const k of front) {
    if (!want(`desk-${k}`) && !want(k)) continue;
    await page.evaluate((kk) => window.__front.preview(kk, 'towel'), k);
    await sleep(1200);
    await shot(`desk-${k}`);
    log('stage', k, await game((g) => g.stage()));
  }
};
