// S3 钥匙 · 俱乐部（clubwalk，第 2 版）：开局看得见一样锁着的东西 → 走过去点它 → 钥匙串（要去镇上的灰掉）→ 干活拿"做过什么"
// → 器材间打开的前后对比（有人用）→ 会员日 → 戴尔：好感够了 + 清晨陪他坐坐 → 傍晚吧台前有人张望 → 收盘。
//   PORT=5307 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/keys.mjs ~/workspace/tennis-director-refs/stier/keys/round-2/club
export default async ({ page, shot, tap, game, step, log, sleep }) => {
  const tp = (x, z) =>
    game(
      (G, a) => {
        G.host.play.teleport(a[0], a[1]);
      },
      [x, z],
    );
  const pos = () => game((G) => [+G.host.director.position.x.toFixed(1), +G.host.director.position.z.toFixed(1)]);
  const ui = () => game((G) => G.host.play.ui().use);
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
    if (!el) {
      log('没找到', sel);
      return false;
    }
    const b = await el.boundingBox();
    if (!b || !b.width) {
      log('看不见', sel);
      return false;
    }
    await tap(b.x + b.width / 2, b.y + b.height / 2);
    return true;
  };
  const useBtn = () => tapDom('.pxh-use:not(.empty)');
  const keys = () => game((G) => G.game.query('s3.keys')());
  const spot = await game(() => window.__keys.spot);

  await game((G) => G.hour(9));
  await step(2);
  // 1. 开局：代客那儿往下看，停车场南边的广告牌盖着篷布、拉着警戒带
  await shot('first-look');
  log('开局', await pos());
  // 2. 器材间：点画面上的它 → 走过去 → 动作键"要钥匙" → 卡
  await tp(-25, 50);
  await step(2.5);
  await shot('locked-shed');
  const s = await proj(spot.grounds[0], spot.grounds[1] + 1.4);
  await tap(s.x, s.y);
  await sleep(3500);
  log('点器材间以后', await pos(), await ui());
  if (!(await page.$('.kit-card'))) await useBtn();
  await sleep(500);
  await shot('lock-card');
  await sleep(4200);
  // 3. 钥匙串：没有镇子 → 要去镇上的灰掉
  await tapDom('[data-id="s3:keys"]');
  await sleep(500);
  await tapDom('.s3-tile[data-key="liquor"]');
  await sleep(300);
  await shot('ring-no-town');
  await tapDom('.s3-tile[data-key="grounds"]');
  await sleep(300);
  await shot('ring-grounds');
  await tapDom('.s3-go');
  await sleep(500);
  // 4. 干活：红土、硬地、匹克（各 5 个单位 = S2 第 1 档）
  for (const k of ['clay.drag', 'courts.squeegee', 'pickle.net']) {
    await game((G, kind) => {
      for (let i = 0; i < 5; i++) G.emit({ f: 'core', type: 'chore', data: { kind, n: 1 } });
    }, k);
    await sleep(200);
  }
  await sleep(300);
  await shot('stamp-grounds');
  await sleep(2400);
  await shot('shed-open-member');
  // 5. 会员日：前台 + 代客 → 帐篷；点画面上的帐篷 → 动作键"办会员日"
  await game((G) => {
    G.emit({ f: 'core', type: 'chore', data: { kind: 'desk.checkin', n: 5 } });
    G.emit({ f: 'core', type: 'chore', data: { kind: 'valet.key', n: 5 } });
  });
  await tp(46, 50);
  await sleep(2500);
  const t = await proj(spot.memberday[0], spot.memberday[1] + 1.4);
  await tap(t.x, t.y);
  await sleep(3500);
  log('点帐篷以后', await pos(), await ui());
  // 点帐篷会自动按一下（autoUse）：会员日的卡直接出来
  if (!(await page.$('.kit-card'))) await useBtn();
  await sleep(600);
  await shot('memberday-card');
  await tapDom('.kit-card .kit-btn.pri');
  await sleep(900);
  await shot('memberday-party');
  // 6. 戴尔：好感推到 8 → 钥匙串写"6–8 点"→ 第二天清晨去中心球场南边陪他坐坐
  await game((G) => G.host.cast?.nudge('dale', 2.5, '总监陪他把 1994 年的事听完了'));
  await game(() => window.__keys.open('dale'));
  await sleep(400);
  await shot('ring-dale');
  await game(() => window.__keys.close());
  await game((G) => {
    G.host.day.total = 24 + 6.4;
  });
  await sleep(1500);
  await shot('settle-day1');
  await tapDom('.kit-sheet');
  await sleep(400);
  const dd = await game(() => window.__keys.daleDawn);
  await tp(dd[0], dd[1] + 1.5);
  await sleep(2500);
  log('清晨', await ui());
  await useBtn();
  await sleep(400);
  await shot('stamp-dale');
  await sleep(2400);
  await tp(spot.dale[0], spot.dale[1] + 3);
  await game((G) => G.hour(9));
  await sleep(2500);
  await shot('oldboard-open');
  // 7. 傍晚：没有酒牌，吧台前有会员张望（渴）
  await game((G) => G.hour(17.6));
  await tp(spot.liquor[0], spot.liquor[1] + 5);
  await sleep(2500);
  await shot('bar-tease');
  log('钥匙', await keys());
  // 8. 收盘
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
