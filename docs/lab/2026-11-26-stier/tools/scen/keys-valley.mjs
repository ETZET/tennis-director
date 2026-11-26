// S3 钥匙 · 山谷（valley）：市政厅办一张证（转盘 → 代价卡 → 圆形转场、钟往前拨 → 盖章）→ 报社见总编两天各一回
// → 黄昏去公园看对墙的孩子 → 回俱乐部看日落吧、对墙、广告牌开了。
//   PORT=5307 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/keys-valley.mjs \
//     ~/workspace/tennis-director-refs/stier/keys/round-1/valley "http://localhost:5307/valley.html?gamereset=1&settle=0"
export default async ({ page, shot, game, step, log, sleep }) => {
  const tp = (x, z) =>
    game(
      (G, a) => {
        G.host.play.teleport(a[0], a[1]);
      },
      [x, z],
    );
  const use = (id) =>
    game((G, i) => {
      const it = G.host.play.get(i);
      if (!it) return `没有 ${i}`;
      it.onUse?.(G.host.play);
      return 'ok';
    }, id);
  const anchor = (n) => game((G, a) => G.host.anchor(a), n);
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
  const clock = () => game((G) => G.s().clock);
  const keys = () => game((G) => G.game.query('s3.keys')());

  log('山谷', await game((G) => G.host.hasTown));
  await game((G) => G.hour(10));
  // 1. 市政厅：进门，走到 1 号窗口
  const door = await anchor('town.cityhall');
  await tp(door[0], door[1] + 1.5);
  await step(3);
  log('进市政厅', await use('valley:enter:cityhall'));
  await step(2.5);
  const win = await anchor('town.cityhall.talk1');
  await tp(win[0], win[1] + 1.2);
  await step(1.5);
  await shot('hall-window');
  log('办证前', await clock(), await game((G) => G.s().cash));
  log('办证', await use('s3:hall'));
  await sleep(600);
  await shot('hall-wheel');
  await tapDom('.kit-wheel .opt');
  await sleep(500);
  await shot('hall-card');
  await tapDom('.kit-card .kit-btn.pri');
  await sleep(900);
  await shot('hall-iris');
  await sleep(1500);
  await shot('hall-stamp');
  log('办证后', await clock(), await game((G) => G.s().cash), await keys());
  log('出市政厅', await use('valley:exit:cityhall'));
  await step(2);
  // 2. 报社：见总编（第一天）
  const paper = await anchor('town.paper');
  await tp(paper[0], paper[1] + 1.5);
  await step(3);
  log('进报社', await use('valley:enter:paper'));
  await step(2.5);
  const ed = (await anchor('town.paper.talk0')) ?? (await anchor('town.paper.in'));
  await tp(ed[0], ed[1] + 1.2);
  await step(1.5);
  log('见总编 1', await use('s3:meet:editor'));
  await sleep(500);
  await shot('editor-1');
  // 第二天上午再来
  await game((G) => {
    G.host.day.total += 24 - 2;
  });
  await step(2);
  log('第二天', await clock());
  log('见总编 2', await use('s3:meet:editor'));
  await sleep(400);
  await shot('editor-2-stamp');
  log('钥匙', await keys());
  await sleep(1500);
  log('出报社', await use('valley:exit:paper'));
  await step(2);
  // 3. 黄昏：公园对墙的孩子
  await game((G) => G.hour(17.4));
  const kid = await anchor('town.kid');
  await tp(kid[0], kid[1] + 1);
  await step(2.2);
  await shot('kid-watch');
  await step(3.2);
  await shot('kid-stamp');
  log('钥匙', await keys());
  // 4. 回俱乐部：日落吧（酒牌）、对墙（孩子来了）、广告牌（认识总编 → 登广告）
  await game((G) => G.hour(18.6));
  await tp(47, 34.5);
  await step(3);
  await shot('club-bar-open');
  await tp(-44, 47);
  await step(3);
  await shot('club-wall-kid');
  await tp(93, -4.5);
  await step(3);
  log('登广告', await use('s3:f:editor'));
  await sleep(500);
  await shot('ad-card');
  await tapDom('.kit-card .kit-btn.pri');
  await sleep(900);
  await shot('ad-up');
  await game(() => window.__keys.open('referee'));
  await sleep(400);
  await shot('ring-valley');
  log('收尾', await clock(), await game((G) => G.s().cash), await keys());
  log(
    '日志',
    await game((G) =>
      G.s()
        .log.filter((l) => l.f === 's3')
        .map((l) => `${l.day}天 ${Math.floor(l.minute / 60)}:${String(l.minute % 60).padStart(2, '0')} ${l.text}`),
    ),
  );
};
