// S3 钥匙 · 山谷（valley，review-3 第三轮）：
//   钥匙到手那一刻由给钥匙的人当面说一句能开什么（窗口的办事员 / 总编 / 教练 / 公园的孩子，关键词标红），回俱乐部当天有会员来请你用它（来访）；
//   不画箭头（市政厅一进门不再有箭头指窗口）；钥匙串只放拿到的。
//   这一份是"跨两三天的长故事"：镇上离俱乐部几百米，走路用 teleport（手指门槛在 keys.mjs 里，俱乐部那一段不传送）。
//   市政厅：挑证 → 代价卡（按钮上只写钱、几小时、总监不在；不列高峰、不估少挣，2026-11-27 补丁）→ 等着办 → 再挑一张 → 明天取
//   报社：总编托你拍黄昏的喷泉 → 回俱乐部（"你不在的时候"卡：哪几个高峰没人顶，不写钱、不扣声望）→ 上午拍不到 → 黄昏拍到 → 交照片（明天见报）
//   第二天：市政厅取证；报社再去一趟 = 认识总编；教练托买球 → 买 → 交球（明天来看孩子们练）；黄昏公园的孩子（站定、面向他才算）
//   第三天：再见教练 = 认识；回俱乐部：日落吧、对墙、广告牌。
//   学校、公园在山谷里默认是锁着的区域（valley 的 REGIONS），脚本用 unlock=all。
//   PORT=5307 WAIT=9000 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-11-26-stier/tools/scen/keys-valley.mjs \
//     ~/workspace/tennis-director-refs/stier/keys/round-3/valley "http://localhost:5307/valley.html?gamereset=1&unlock=all"
import { touchKit } from './_touch.mjs';

export default async (api) => {
  const { page, shot, tap, game, step, log, sleep } = api;
  const T = touchKit(api);
  await T.sampler();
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
  const ui = () => game((G) => G.host.play.ui().use);
  const tapDom = async (sel) => {
    const el = await page.$(sel);
    if (!el) {
      log('没找到', sel);
      return false;
    }
    const b = await el.boundingBox();
    await tap(b.x + b.width / 2, b.y + b.height / 2);
    return true;
  };
  const tapBtn = async (text) => {
    const r = await page.evaluate((t) => {
      const b = [...document.querySelectorAll('.kit-card .kit-pb')].find((e) => e.textContent?.includes(t));
      if (!b) return null;
      const q = b.getBoundingClientRect();
      return { x: q.x + q.width / 2, y: q.y + q.height / 2 };
    }, text);
    if (!r) return log('没有按钮', text);
    await tap(r.x, r.y);
  };
  const closeSheet = async () => {
    if (await page.$('.kit-sheet button')) await tapDom('.kit-sheet button');
  };
  const clock = () =>
    game((G) => {
      const c = G.s().clock;
      return `${c.day}天 ${Math.floor(c.minute / 60)}:${String(Math.floor(c.minute % 60)).padStart(2, '0')}`;
    });
  const keys = () => game((G) => G.game.query('s3.keys')());
  const enter = async (shop) => {
    const d = await anchor(`town.${shop}`);
    await tp(d[0], d[1] + 1.5);
    await step(2.5);
    log(`进${shop}`, await use(`valley:enter:${shop}`));
    await step(2.5);
  };

  log('山谷', await game((G) => G.host.hasTown));
  await game((G) => G.hour(9.6));
  await step(1);
  // 1. 市政厅：一进门（没有箭头，窗口上挂着证书牌）
  await enter('cityhall');
  await shot('hall-enter');
  log('一进门有没有箭头', await page.evaluate(() => !!document.querySelector('.s3-arrow')));
  const win = await anchor('town.cityhall.talk1');
  await tp(win[0], win[1] + 1);
  await step(1.5);
  log('窗口', await ui(), await clock(), await game((G) => G.s().cash));
  await use('s3:hall');
  await sleep(600);
  await shot('hall-wheel');
  await tapDom('.kit-wheel .opt');
  await sleep(500);
  await shot('hall-card-wait');
  log('代价卡', await page.evaluate(() => document.querySelector('.kit-card')?.textContent));
  await tapBtn('等着办');
  await sleep(900);
  await shot('hall-iris');
  await sleep(1600);
  await shot('hall-stamp');
  log('办完', await clock(), await game((G) => G.s().cash), await keys());
  log('窗口的人当面说', (await T.said()).filter((t) => /酒牌|裁判证|日落吧|赛事台/.test(t)));
  await shot('hall-clerk-says');
  // 再办一张：等 4 小时 → 过 17 点，只能明天取
  await sleep(1500);
  await use('s3:hall');
  await sleep(600);
  await shot('hall-card-late');
  log('代价卡（过点）', await page.evaluate(() => document.querySelector('.kit-card')?.textContent));
  await tapBtn('明天取');
  await sleep(600);
  log('递交', await game((G) => G.s().f.s3.pending));
  log('出市政厅', await use('valley:exit:cityhall'));
  await step(1.5);
  // 2. 报社：总编托你拍照
  await enter('paper');
  const ed = (await anchor('town.paper.talk0')) ?? [3015.8, 6.4];
  await tp(ed[0], ed[1] + 0.6);
  await step(1.5);
  log('总编跟前', await ui());
  await use('s3:meet:editor');
  await sleep(500);
  await shot('editor-ask');
  log('出报社', await use('valley:exit:paper'));
  await step(1.5);
  // 3. 回俱乐部：你不在的时候（少挣多少，不扣声望）；上午拍不到总编要的照片
  const ph = await game(() => window.__keys.photo);
  await tp(ph[0], ph[1] + 1);
  await sleep(1200);
  await shot('away-card');
  log('你不在的时候', await page.evaluate(() => document.querySelector('.kit-card')?.textContent));
  log('回来以后的声望', await game((G) => G.s().rep));
  await sleep(6500);
  await use('s3:photo');
  await sleep(500);
  await shot('photo-too-early');
  // 黄昏才拍得到
  await game((G) => G.hour(17.5));
  await sleep(1500);
  await use('s3:photo');
  await sleep(600);
  await shot('photo-dusk');
  await sleep(2500);
  // 4. 回报社交照片：总编说明天见报
  await enter('paper');
  await tp(ed[0], ed[1] + 0.6);
  await step(1.5);
  log('交照片', await ui());
  await use('s3:meet:editor');
  await sleep(500);
  await shot('editor-tomorrow');
  await sleep(4000);
  await use('valley:exit:paper');
  await step(1.5);
  // 5. 第二天：取证；报社再去一趟 = 认识总编；教练托买球 → 体育用品店 → 交球
  await game((G) => {
    G.host.day.total = Math.floor(G.host.day.total / 24) * 24 + 24 + 9.5;
  });
  await sleep(1500);
  await closeSheet();
  log('第二天', await clock());
  await enter('cityhall');
  await tp(win[0], win[1] + 1);
  await step(1.5);
  log('取证', await ui());
  await use('s3:hall');
  await sleep(400);
  await shot('hall-pickup');
  await sleep(1500);
  await use('valley:exit:cityhall');
  await step(1.5);
  await enter('paper');
  await tp(ed[0], ed[1] + 0.6);
  await step(1.5);
  log('第二天的总编', await ui());
  await use('s3:meet:editor');
  await sleep(400);
  await shot('editor-gives');
  log('总编当面说', (await T.said()).filter((t) => /广告牌|找我/.test(t)));
  await sleep(1500);
  await use('valley:exit:paper');
  await step(1.5);
  const co = await anchor('town.school_coach');
  await tp(co[0], co[1] + 1.2);
  await step(3);
  log('教练跟前', await ui());
  await use('s3:meet:coach');
  await sleep(500);
  await shot('coach-ask');
  await enter('sports');
  const shop = (await anchor('town.sports.talk0')) ?? (await anchor('town.sports.in'));
  await tp(shop[0], shop[1] + 0.8);
  await step(1.5);
  log('店里', await ui());
  await use('s3:balls');
  await sleep(400);
  await use('valley:exit:sports');
  await step(1.5);
  await tp(co[0], co[1] + 1.2);
  await step(2.5);
  log('交球', await ui());
  await use('s3:meet:coach');
  await sleep(500);
  await shot('coach-tomorrow');
  // 6. 黄昏：公园的孩子（站定、面向他才计时）
  await game((G) => G.hour(17.3));
  const kid = await anchor('town.kid');
  await tp(kid[0] + 2.2, kid[1] + 9);
  await step(1.5);
  await game((G, a) => G.host.play.tapWorld(a[0], a[1]), [kid[0] + 0.6, kid[1] + 4.2]);
  await step(3);
  await shot('kid-watch');
  await step(3.5);
  await shot('kid-gives');
  log('钥匙', await keys());
  log('孩子当面说', (await T.said()).filter((t) => /墙|傍晚/.test(t)));
  // 7. 第三天：再去见教练 = 认识
  await game((G) => {
    G.host.day.total = Math.floor(G.host.day.total / 24) * 24 + 24 + 10;
  });
  await sleep(1500);
  await closeSheet();
  await tp(co[0], co[1] + 1.2);
  await step(2.5);
  await use('s3:meet:coach');
  await sleep(400);
  await shot('coach-gives');
  log('教练当面说', (await T.said()).filter((t) => /青训|孩子/.test(t)));
  // 8. 傍晚回俱乐部：日落吧、对墙、广告牌（越登越不灵）
  await game((G) => G.hour(18.6));
  const sp = await game(() => window.__keys.spot);
  await tp(sp.liquor[0], sp.liquor[1] + 5.5);
  await sleep(2500);
  await closeSheet();
  await shot('club-bar-open');
  await tp(sp.kid[0], sp.kid[1] + 6);
  await step(2.5);
  await shot('club-wall-kid');
  await tp(sp.editor[0], sp.editor[1] + 3.5);
  await step(2.5);
  await use('s3:f:editor');
  await sleep(500);
  await shot('ad-card');
  log('广告卡', await page.evaluate(() => document.querySelector('.kit-card')?.textContent));
  await tapDom('.kit-card .kit-pb.pri');
  await sleep(900);
  await shot('ad-up');
  await game(() => window.__keys.open('liquor'));
  await sleep(400);
  await shot('ring-valley');
  log('钥匙串', await page.evaluate(() => ({ tiles: document.querySelectorAll('.s3-board .s3-tile').length, text: document.querySelector('.s3-board')?.innerText })));
  log('等着来请你用的', await game(() => window.__keys.asks()), await game((G) => G.integ().visits));
  log('收尾', await clock(), await game((G) => [G.s().cash, G.s().rep]), await keys());
  log(
    '日志',
    await game((G) =>
      G.s()
        .log.filter((l) => l.f === 's3')
        .map((l) => `${l.day}天 ${Math.floor(l.minute / 60)}:${String(l.minute % 60).padStart(2, '0')} ${l.text}`),
    ),
  );
};
