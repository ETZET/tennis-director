// S3 钥匙 · 俱乐部（clubwalk，最终版）：
//   开局看得见锁着的广告牌 → 走过去点器材间 → 钥匙串（要去镇上的灰掉）→ 去哪拿的箭头（图标和距离分开）
//   → 干活连拿两把（两个章排队）→ 器材间开了：推发球机去会员场，会员排着队练
//   → 会员日：卡上的代价（钱、1 小时、总监、看天）→ 在帐篷主持一个钟头（头上进度环）→ 傍晚吧台前有人张望（头上一个杯子）→ 收盘
//   → 第二天清晨：戴尔走到长椅坐下，陪他坐坐（两个人头上一起涨）→ 老记分牌开了。
//   PORT=5307 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/keys.mjs ~/workspace/tennis-director-refs/stier/keys/round-3/club
export default async ({ page, shot, tap, game, step, log, sleep }) => {
  const tp = (x, z) =>
    game(
      (G, a) => {
        G.host.play.teleport(a[0], a[1]);
      },
      [x, z],
    );
  const pos = () => game((G) => [+G.host.director.position.x.toFixed(1), +G.host.director.position.z.toFixed(1)]);
  const ui = () => game((G) => [G.host.play.ui().use, G.host.play.ui().pick]);
  const proj = (x, z, y = 1) =>
    game(
      (G, a) => {
        const V = G.host.director.position.constructor;
        return G.host.play.project(new V(a[0], a[2], a[1]), innerWidth, innerHeight);
      },
      [x, z, y],
    );
  const tapDom = async (sel) => {
    const el = await page.$(sel);
    if (!el) return log('没找到', sel);
    const b = await el.boundingBox();
    if (!b || !b.width) return log('看不见', sel);
    await tap(b.x + b.width / 2, b.y + b.height / 2);
  };
  const tapBtn = async (text) => {
    const r = await page.evaluate((t) => {
      const b = [...document.querySelectorAll('.kit-card button')].find((e) => e.textContent?.includes(t));
      if (!b) return null;
      const q = b.getBoundingClientRect();
      return { x: q.x + q.width / 2, y: q.y + q.height / 2 };
    }, text);
    if (!r) return log('没有按钮', text);
    await tap(r.x, r.y);
  };
  const useBtn = () => tapDom('.pxh-use:not(.empty)');
  const keys = () => game((G) => G.game.query('s3.keys')());
  const K = await game(() => ({ spot: window.__keys.spot, courts: window.__keys.courts, shed: window.__keys.shedSpot, dale: window.__keys.daleStand }));

  await game((G) => G.hour(9));
  await step(2);
  // 1. 开局：广告牌盖着篷布、拉着警戒带
  await shot('first-look');
  // 2. 器材间：点画面上的它 → 走过去 → 卡
  await tp(-25, 50);
  await step(2.5);
  const s = await proj(K.spot.grounds[0], K.spot.grounds[1] + 1.4);
  await tap(s.x, s.y);
  await sleep(3500);
  if (!(await page.$('.kit-card'))) await useBtn();
  await sleep(500);
  await shot('locked-shed-card');
  await sleep(4200);
  // 3. 钥匙串（没有镇子的灰掉）→ 去哪拿（箭头 + 小图标 + 距离分开排）
  await tapDom('[data-id="s3:keys"]');
  await sleep(500);
  await tapDom('.s3-tile[data-key="memberday"]');
  await sleep(300);
  await shot('ring');
  await tapDom('.s3-go');
  await sleep(600);
  await shot('arrow-distance');
  // 4. 干活：一口气熟了五样 → 场地主管、会员日两个章排队
  await game((G) => {
    for (const kind of ['clay.drag', 'courts.squeegee', 'pickle.net', 'desk.checkin', 'valet.key'])
      G.emit({ f: 'core', type: 'chore', data: { kind, n: 5 } });
  });
  await sleep(500);
  await shot('stamp-1');
  await sleep(1800);
  await shot('stamp-2');
  await sleep(1500);
  // 5. 发球机：器材间门口推起来 → 推到会员场南边 → 放下
  await tp(K.shed[0], K.shed[1] + 0.9);
  await sleep(2000);
  log('器材间门口', await ui());
  await game((G) => G.host.play.pick());
  await sleep(900);
  await shot('machine-push');
  const c = K.courts.member;
  await tp(c.drop[0], c.drop[1] + 1);
  await sleep(2000);
  log('会员场边', await ui());
  await game((G) => G.host.play.pick());
  await sleep(1200);
  await tp(c.at[0] - 3, c.at[1] + 4);
  await sleep(2000);
  await shot('machine-placed');
  log('发球机', await game((G) => G.s().f.s3.machine));
  // 6. 会员日：卡上的代价 → 开 → 主持一个钟头
  await tp(K.spot.memberday[0], K.spot.memberday[1] + 4);
  await sleep(2000);
  await game(() => window.__keys.tap('s3:f:memberday'));
  await sleep(600);
  await shot('memberday-card');
  await tapBtn('开');
  await sleep(800);
  await game((G) => {
    G.host.day.speed = 600;
  });
  await sleep(2500);
  await shot('hosting');
  await sleep(4500);
  await game((G) => {
    G.host.day.speed = 60;
  });
  log('主持', await game((G) => G.s().f.s3.mdHosted));
  await shot('party');
  // 7. 傍晚：吧台前有人张望，头上一个杯子
  await game((G) => G.hour(17.6));
  await tp(K.spot.liquor[0], K.spot.liquor[1] + 5.5);
  await sleep(2500);
  await shot('bar-tease');
  // 8. 收盘
  await game((G) => G.hour(21.95));
  await step(4);
  await shot('settle-day1');
  log(
    '收盘',
    await game((G) => (G.s().lastClose?.lines ?? []).filter((l) => l.f === 's3').map((l) => [l.key, l.amount])),
  );
  await tapDom('.kit-sheet button');
  // 9. 第二天清晨：戴尔走过来坐下；好感 8 → 陪他坐坐
  await game((G) => G.host.cast?.nudge('dale', 2.5, '总监陪他把 1994 年的事听完了'));
  await game((G) => {
    G.host.day.total = 24 + 6.05;
  });
  await sleep(1500);
  await tp(K.dale[0], K.dale[1] + 0.4);
  await sleep(4000);
  await shot('dale-walking');
  await sleep(6000);
  log('长椅', await ui());
  await useBtn();
  await sleep(3000);
  await shot('dale-sitting-rings');
  await sleep(3800);
  await shot('stamp-dale');
  await game((G) => G.hour(9));
  await tp(K.spot.dale[0] - 1, K.spot.dale[1] + 3.5);
  await sleep(2500);
  await shot('oldboard-open');
  log('钥匙', await keys());
  log(
    '日志',
    await game((G) =>
      G.s()
        .log.filter((l) => l.f === 's3')
        .map((l) => l.text),
    ),
  );
  log('位置', await pos());
};
