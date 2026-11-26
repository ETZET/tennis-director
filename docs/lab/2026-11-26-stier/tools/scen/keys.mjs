// S3 钥匙 · 俱乐部（clubwalk）：看到一个锁着的东西 → 点它 → 看钥匙串 → 干活拿一把"做过什么"的钥匙（emit chore 快进熟练）
// → 那个东西打开的前后对比 → 会员日（做过什么 #2）开一次 → 认识谁（戴尔好感够了）→ 收盘结算卡。
//   PORT=5307 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/keys.mjs ~/workspace/tennis-director-refs/stier/keys/round-1/club
export default async ({ page, shot, game, step, log, sleep }) => {
  const tp = (x, z) =>
    game(
      (G, a) => {
        G.host.play.teleport(a[0], a[1]);
      },
      [x, z],
    );
  const tapDom = async (sel) => {
    const el = await page.$(sel);
    if (!el) {
      log('没找到', sel);
      return false;
    }
    const b = await el.boundingBox();
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    return true;
  };
  const keys = () => game((G) => G.game.query('s3.keys')());

  await game((G) => G.hour(9));
  // 1. 锁着的器材间：暗、空、警戒带、锁牌
  await tp(-25, 48.6);
  await step(2.5);
  await shot('locked-shed');
  // 2. 点它：拇指区一张卡（要哪把钥匙、进度）
  await game(() => window.__keys.tap('s3:f:grounds'));
  await sleep(500);
  await shot('lock-card');
  await sleep(4200);
  // 3. 钥匙串（右下角按钮）
  await tapDom('[data-id="s3:keys"]').then((ok) => ok || game(() => window.__keys.open()));
  await sleep(500);
  if (!(await page.$('.s3-board'))) await game(() => window.__keys.open());
  await sleep(300);
  await tapDom('.s3-tile[data-key="grounds"]');
  await sleep(300);
  await shot('ring-grounds');
  // 去哪拿：箭头
  await tapDom('.s3-go');
  await sleep(600);
  await shot('ring-point');
  // 4. 干活：红土拖场、硬地刮水、匹克摇网（各 5 个单位 = S2 第 1 档）
  for (const k of ['clay.drag', 'courts.squeegee']) {
    await game((G, kind) => {
      for (let i = 0; i < 5; i++) G.emit({ f: 'core', type: 'chore', data: { kind, n: 1 } });
    }, k);
  }
  log('两样熟了', await keys());
  await game(() => window.__keys.open('grounds'));
  await sleep(400);
  await shot('ring-2of3');
  await game(() => window.__keys.close());
  await game((G) => {
    for (let i = 0; i < 5; i++) G.emit({ f: 'core', type: 'chore', data: { kind: 'pickle.net', n: 1 } });
  });
  await sleep(350);
  await shot('stamp-grounds');
  log('第三样熟了', await keys());
  await sleep(2200);
  await shot('shed-open');
  // 5. 会员日：前台 + 代客熟了 → 帐篷支起来；上午去开一次
  await game((G) => {
    G.emit({ f: 'core', type: 'chore', data: { kind: 'desk.checkin', n: 5 } });
    G.emit({ f: 'core', type: 'chore', data: { kind: 'valet.key', n: 5 } });
  });
  await tp(49, 47.2);
  await sleep(2400);
  await shot('tent-open');
  await game(() => window.__keys.tap('s3:f:memberday'));
  await sleep(500);
  await shot('memberday-card');
  await tapDom('.kit-card .kit-btn.pri');
  await sleep(900);
  await shot('memberday-party');
  // 6. 认识谁：戴尔的好感（人物卡里请他喝咖啡、陪他打球……这里直接推）
  await game((G) => G.host.cast?.nudge('dale', 2.5, '总监陪他把 1994 年的事听完了'));
  await sleep(2600);
  await tp(42.5, 49);
  await sleep(2200);
  await shot('oldboard-open');
  // 7. 钥匙串：拿到三把
  await game(() => window.__keys.open('dale'));
  await sleep(400);
  await shot('ring-after');
  await game(() => window.__keys.close());
  log('钥匙', await keys());
  // 8. 收盘：钥匙开出来的东西进账
  await game((G) => G.hour(21.95));
  await step(4);
  await shot('settle');
  log(
    '收盘',
    await game((G) => (G.s().lastClose?.lines ?? []).filter((l) => l.f === 's3').map((l) => [l.key, l.amount])),
  );
  log(
    '日志',
    await game((G) =>
      G.s()
        .log.filter((l) => l.f === 's3')
        .map((l) => l.text),
    ),
  );
};
