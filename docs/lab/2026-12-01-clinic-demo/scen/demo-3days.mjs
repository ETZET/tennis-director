// 球员门诊 · 游戏流程 demo 第 1–3 天（INTEG，docs/lab/2026-12-01-clinic-demo/integ.md；第 2 轮 PLAY 加了一圈检查）：clubvista.html?gamereset=1，竖屏 390×844 真触摸。
//   第 1 天：开局在诊室门口 → 叫号（铃 + 门口亮）→ 两位简单的（一位给对：冰柜里的冰镇拍套 → 身上的烟缩下去、安心那一句；
//            一位给错："说一句"先切到当面、✓ 才算说了 → 线索不动、犹豫那一句）→ 再一位给错的（香蕉 → 冒出一点"给错了"的怪样子）
//            → 急的纸片人连来 3 位（世界里是扁的、点他一定出圆环、打气 → 鼓回来 → 拍平）→ 待建牌建影像室 → 收盘前台一句 + 柜台上一叠支票 → 存 → 正门回家（不弹发票，醒来日钟是 8 点）
//   第 2 天：影像室开张；给错的那位拿复诊纸回来（给对：A 架的陀螺）→ 一位复杂的（肘里的球）：推近手肘、拍一张 X 光、保守治（理疗床拍背）→ 楼梯口加盖二楼 → 存支票 → 回家
//   第 3 天：二楼开放，上楼建手术室（调试：马上开张）；保守治的那位又来了 → 手术（先"片子呢？"→ 去拍片 → 再上楼开刀）→ 恢复床；
//            一位上课的：后院（镜头拉远）改动作 → 存支票 → 22:00 还没走 = 自己收盘睡觉 → 第 4 天早上出院
//   一路：说话框里每句都有说话的人、没有前台那个玩法的台词；开着一幕钟停走；递东西那一幕递出去一定收场。
//   第 3 轮（PLAY-3）：走路一律真按住（每一下 > 250 ms、手指不让开路上的东西），走路时开了一幕 = FAIL（不再悄悄收掉）；
//     按住走过平板 / 待建牌松手不开（700 ms、220 ms 两种）；全身像点空白也推近；没收钱的"看完了"放他转身走的小图、不写"0"；
//     屏上不飘好感数（__gainLog 里没有心、没有 ±0.x）；第一位（冰镇拍套，保守）第 2 天又犯：不说天数、不说东西名、付一半，
//     第 3 天再犯：不耐烦，第 4 天去别家（门口摆摆手）。
// 点按 / 拖都是手指；走路按住地面走；跳时刻、挑病例、"约好的人提前到明天"、"手术室马上开张"、给钱用调试钩子（window.__clinic，integ.md 写了）。
// 跑：PORT=5407 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/demo-3days.mjs \
//       ~/workspace/tennis-director-refs/clinic-demo/play2/run1 "http://localhost:5407/clubvista.html?gamereset=1"
// STOP=1 / 2 跑到第几天为止（调脚本用）。
import { clinicKit } from './_clinic.mjs';
import { days23, makeHelpers } from './_days23.mjs';

/** 他当面那一句的两池（同 clubgame/clinic/text.ts 的 EASE_LINE / UNSURE_LINE） */
const EASE = ['嗯……松快点了', '这感觉对了', '舒服多了', '好像好点了'];
const UNSURE = ['……先这样吧', '嗯……我回去看看', '好吧……', '是吗……那我试试'];
/** 前台一班那个玩法的台词（clubgame/front/text.ts）：门诊的说话框里不该有 */
const FRONT_BITS = ['自己签', '签到', '签个字', '扫码'];

export default async (api) => {
  const { page, shot, game, log, sleep } = api;
  const K = clinicKit(api);
  const { C, check, until, tapName, ring, task, tap, drag, zone, T } = K;
  const { shelf } = makeHelpers(api, K);
  const STOP = Number(process.env.STOP ?? 9);
  await page.waitForFunction(() => !!window.__clinic, null, { timeout: 60000 });
  await sleep(1500);
  // 完成那一下（.k2-cheer）一出来就记下（1.9 秒就收，轮询会漏）
  await page.evaluate(() => {
    window.__cheers = [];
    new MutationObserver((recs) => {
      for (const r of recs)
        for (const n of r.addedNodes)
          if (n instanceof HTMLElement && n.classList.contains('k2-cheer'))
            setTimeout(() => window.__cheers.push(n.innerText + (n.querySelector('.amt.art') ? ' [away]' : '')), 60);
    }).observe(document.body, { childList: true });
    // 给了的那一下（纯层的 give 事件：谁、给什么、支票多少、fed）
    window.__gives = [];
    window.__clinicEv = [];
    window.__game.host.game.on('*', (e) => {
      if (e.f !== 'clinic') return;
      if (e.type === 'give') window.__gives.push({ ...e.data });
      if (['return', 'arrive', 'gone', 'wait-room', 'comeback'].includes(e.type))
        window.__clinicEv.push({ type: e.type, ...e.data, back: undefined });
    });
  });
  // 场景脚本：只来挑好的病人（新人不自己来、急的不自己来；约好回来的照来）
  const calm = () => C((c) => c.calm());
  // 调试：钟走慢一点（1 现实秒 = 1/3 游戏分钟；脚本的手指比人慢，候诊椅上的人、急的条按游戏分钟算）。跳时刻照样用 hour()
  await game((G) => {
    G.host.day.speed = 20;
  });
  await calm();
  const named = await C((c) => c.pool().filter((id) => !id.includes(':')));
  const [pA, pB, pC, pD] = [named[0], named[3], named[6], named[9]];
  const pE = named[11];
  log('病人', { pA, pB, pC, pD, pE, pool: named.length });
  check((await K.where()) === 'clinic', '开局在门诊楼 1F', await K.where());
  const start = await game((G) => [G.host.director.position.x, G.host.director.position.z]);
  // 诊室门口：MAP-3 把 start 放在诊室南门口（有 exam-door 锚点就用它）
  const door = await C((c) => c.at('clinic:exam-door') ?? c.at('clinic:start'));
  log('开局站的地方', start, '诊室门口', door, await K.clock());
  check(Math.hypot(start[0] - door[0], start[1] - door[1]) < 4, '开局站在诊室门口', start);
  check(!(await K.rect('.pxh-btn[data-id="map"], [aria-label="map"]')), '地图键藏掉了');
  await shot('d1-start');

  const visitWho = () => C((c) => c.s().visit?.who ?? null);
  const waitVisitAt = async () => {
    // 他走进诊室、站上体重秤（不在走）
    return until(
      async () => {
        const w = await C((c) => c.where('visit'));
        return !!w && !w.walking;
      },
      30000,
      300,
    );
  };
  const say = () => page.evaluate(() => window.__game.host.kit2.talking()?.text ?? null);
  const cheerN = () => page.evaluate(() => window.__cheers.length);
  /** 已经对过的完成那一下有几个（cheerAfter 不给 n0 时从这儿往后等） */
  let used = 0;
  /** 等下一个完成那一下（n0 = 之前有几个），返回最新的那一个的字 */
  const nextCheer = async (n0, ms = 9000) => {
    await until(async () => (await cheerN()) > n0, ms, 80);
    used = await cheerN();
    return page.evaluate(() => window.__cheers.at(-1) ?? null);
  };
  /** 完成那一下里他那一句（“…”里的） */
  const quoteOf = (t) => /“(.*)”/.exec(t ?? '')?.[1] ?? null;
  const poolCheck = (t, pool, what) => {
    const q = quoteOf(t);
    const want = pool === 'ease' ? EASE : UNSURE;
    check(!!q && want.includes(q), `${what}：他那句在"${pool === 'ease' ? '安心' : '犹豫'}"那一池`, q);
  };
  /**
   * 第 3 轮：按住走过一样点得到的东西（平板、待建牌）——手指按在它上面 700 ms（总监往那儿走），松手不开那一幕；
   * 再按 ~220 ms（比轻点长、比走路短）也不开（只认短按）
   */
  const holdOver = async (name, what, shotName) => {
    let w = await C((c, n) => c.where(n), name);
    if (!K.onScreen(w)) await K.walkNear(name, 2.6);
    w = await C((c, n) => c.where(n), name);
    if (!check(K.onScreen(w), `${what}在屏幕上（按住走过它）`, w)) return;
    const p0 = await T.pos();
    await T.hold(w.x, w.y, 700);
    await sleep(700);
    const p1 = await T.pos();
    check(!(await K.stageOpen()), `按住走过${what}（700 ms）松手不开`, await game((G) => G.stage().title));
    check(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.2, `按住${what}那一下总监在走`, [p0, p1]);
    if (shotName) await shot(shotName);
    await K.shutStray(`按住${what}`);
    w = await C((c, n) => c.where(n), name);
    if (!K.onScreen(w)) {
      // 总监走到它跟前了（镜头跟过去，它可能贴在屏幕边上）：再往回站一点
      await K.walkNear(name, 2.6);
      w = await C((c, n) => c.where(n), name);
    }
    if (check(!!w && w.x > 30 && w.x < api.W - 30 && w.y > 60 && w.y < api.H - 60, `${what}还在屏幕上（再按 220 ms）`, w)) {
      await T.hold(w.x, w.y, 220);
      await sleep(700);
      check(!(await K.stageOpen()), `${what}：按了 ~220 ms 松手也不开（只认短按）`, await game((G) => G.stage().title));
      await K.shutStray(`按住${what}`);
    }
  };
  /** 他这一回给了以后支票多少（纯层 give 事件） */
  const lastGive = (who) => page.evaluate((w) => window.__gives.filter((g) => g.who === w).at(-1) ?? null, who);
  /** 小黑板那一幕：老教练那三条钉在最上面（学到的接在后面） */
  const openBoard = async (name) => {
    task.begin('看小黑板');
    await tapName('clinic:board', '小黑板');
    await page.waitForFunction(() => window.__game?.stage?.().open && window.__board, null, { timeout: 20000 });
    task.end();
    await sleep(1500);
    const rows = await page.evaluate(() => window.__board.rows());
    log('小黑板', rows);
    check(
      rows.slice(0, 3).join() === 'coach-yard,coach-racket,coach-loop',
      '小黑板最上面是老教练写好的三条（含"根"：后院）',
      rows,
    );
    await shot(`${name}-board`);
    await K.closeStage();
    await sleep(500);
    return rows;
  };
  /** 一位进门、走进诊室；进门那一下：叫号（铃 + 诊室门口亮一下） */
  const arrive = async (who, cs, callShot = null) => {
    const n0 = (await C((c) => c.call())).n;
    await C((c, a) => c.spawn(a[0], a[1]), [who, cs]);
    await sleep(400);
    check((await visitWho()) === who, `${who} 进门（${cs}）`);
    const cl = await C((c) => c.call());
    check(cl.n > n0, '叫号：铃 + 诊室门口亮 + 叫号牌跳', cl);
    if (callShot) await shot(callShot);
    await waitVisitAt();
  };
  /** 看：全身像，点一处推近（probe zoom），拉回，关；开着的时候钟停 */
  const look = async (spotId, name) => {
    await tapName('visit', '点他');
    await ring('clinic:look', '看');
    await K.waitStage();
    await sleep(600);
    const m0 = (await K.clock()).minute;
    await sleep(1500);
    const m1 = (await K.clock()).minute;
    check(m1 === m0 && (await C((c) => c.frozen())), '开着一幕钟停走', [m0, m1]);
    await shot(`${name}-look`);
    // 第 3 轮：点空白（离他远远的左边）也推到最近那一处
    {
      const z0 = await page.evaluate(() => window.__portrait.zoomed());
      await tap(Math.round(api.W * 0.1), Math.round(api.H * 0.3), '点空白');
      const z = await until(() => page.evaluate(() => !!window.__portrait.zoomed()), 2000, 100);
      check(!z0 && z, '全身像点空白也推近了（最近那一处）', await page.evaluate(() => window.__portrait.zoomed()));
      await sleep(500);
      await shot(`${name}-zoom-blank`);
      await tap(Math.round(api.W * 0.1), Math.round(api.H * 0.3), '拉回');
      await until(() => page.evaluate(() => !window.__portrait.zoomed()), 2000, 100);
      check(
        (await C((c) => c.s().visit?.seen ?? [])).includes('zoom'),
        '推近记了一样查法（平板不再说"凑近点"）',
        await C((c) => c.s().visit?.seen),
      );
      await sleep(500);
    }
    if (spotId) {
      const sp = await page.evaluate(() => window.__portrait.spots());
      const s = sp.find((q) => q.id === spotId);
      if (s) await tap(s.x, s.y, `推近${spotId}`);
      await sleep(900);
      await shot(`${name}-zoom-${spotId}`);
    }
    await K.closeStage();
    await sleep(500);
  };
  /** 平板：一叠拖到屏上 */
  const tablet = async (name) => {
    await tapName('clinic:tablet', '平板');
    await K.waitStage();
    await sleep(1400);
    const p = await zone('pile');
    if (p) {
      const R = await page.evaluate(() => window.__tablet.screen());
      await drag(p, { x: (R.x0 + R.x1) / 2, y: R.y0 + (R.y1 - R.y0) * 0.6 }, '拖进平板');
      await sleep(2200);
    }
    await shot(`${name}-tablet`);
    log('平板说', await page.evaluate(() => window.__tablet?.said?.()));
    await K.closeStage();
    await sleep(400);
  };
  /** 托盘里那一样在屏幕上哪、他身上的落点（落点框正中） */
  const trayGive = () =>
    page.evaluate(() => {
      const T = window.__tray;
      const id = T?.ids()[0];
      const it = id ? T.slot(id) : null;
      const b = T?.target();
      return { it, to: b ? { x: (b.x0 + b.x1) / 2, y: b.y0 + (b.y1 - b.y0) * 0.45 } : null };
    });
  /** 身上反应（递东西 / 说一句那一幕里的 window.__react） */
  const reactNow = () =>
    page.evaluate(() => {
      const r = window.__react;
      return r ? { kind: r.kind(), slow: +r.slow().toFixed(2), shrink: +r.shrink().toFixed(2), tells: r.tells() } : null;
    });
  /**
   * 递东西那一幕：手里那样从托盘拖到他身上。expect = ease（线索消退）/ same / odd（冒出一点怪样子）；pool = 他那句在哪一池。
   * 递出去以后一定收场（4 秒内）
   */
  const giveHeld = async (name, expect = null, pool = null) => {
    await tapName('visit', '点他');
    await ring('clinic:give', '给');
    await K.waitStage();
    await sleep(1200);
    const before = await reactNow();
    const { it, to } = await trayGive();
    check(!!it && it.y > api.H * 0.6, '东西在画面下方的托盘上', it);
    const n0 = await cheerN();
    if (it && to) await drag(it, to, '拖到他身上', async () => shot(`${name}-give-drag`));
    await until(async () => !!(await reactNow())?.kind, 3000, 80);
    await sleep(900);
    const after = await reactNow();
    log('身上的反应', before, '→', after);
    await shot(`${name}-react`);
    if (expect) {
      check(after?.kind === expect, `给完身上的反应是 ${expect}`, after?.kind);
      if (expect === 'ease') check(after.shrink < 0.8 || after.slow < 0.8, '对的：线索消退 / 慢下来', after);
      if (expect === 'odd')
        check(after.tells.length > (before?.tells.length ?? 0), '错的：冒出一点怪样子', [before?.tells, after.tells]);
      if (expect === 'same') check(after.shrink > 0.95 && after.slow > 0.95, '错的：线索不动', after);
    }
    const closed = await until(async () => !(await K.stageOpen()), 4000, 100);
    check(closed, '递出去以后那一幕收场');
    const t = await nextCheer(n0);
    await sleep(200);
    await shot(`${name}-cheer`);
    log('完成那一下', t);
    check((t ?? '').includes('看完了'), '完成那一下标题是"看完了"');
    if (pool) poolCheck(t, pool, name);
  };
  const cheerAfter = async (name, n0 = null, pool = null) => {
    const t = await nextCheer(n0 ?? used);
    await sleep(250);
    await shot(`${name}-cheer`);
    log('完成那一下', t);
    check((t ?? '').includes('看完了'), '完成那一下标题是"看完了"');
    if (pool) poolCheck(t, pool, name);
  };
  /** 说话框：每句都写了说话的人；没有前台那个玩法的台词 */
  const talkAudit = async (what) => {
    const L = await page.evaluate(() => window.__game.host.kit2.talkLog());
    const nameless = L.filter((l) => !l.who);
    const front = L.filter((l) => FRONT_BITS.some((b) => l.text.includes(b)));
    check(!nameless.length, `${what}：说话框里每句都写了谁说的`, nameless.slice(0, 3));
    check(!front.length, `${what}：说话框里没有前台那个玩法的台词`, front.slice(0, 3));
    return L;
  };

  // ════════ 第 1 天 ════════
  // ── 第 3 轮：小黑板开局就有老教练写好的三条（ART-3 的粉笔小画：后院有人在练 = "根"、拍子像主人、管一阵又回来） ──
  await openBoard('d1');
  await K.hour(9.0);
  await sleep(800);
  // ── 第一位（简单）：发球过热 → 冰柜的冰镇拍套（对的保守）──
  await arrive(pA, 'overheat', 'd1-a-call');
  await shot('d1-a-arrive');
  task.begin('对话');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  task.end();
  {
    const sd = await C((c) => c.side());
    check(!!sd && (Math.abs(sd.dx) >= 0.7 || sd.dz < 0), '点他时总监站在他侧边（不挡在正南）', sd);
  }
  await sleep(1000);
  await shot('d1-a-talk');
  log('他说', await say());
  task.begin('看 + 推近一处');
  await look('hand', 'd1-a');
  task.end();
  await holdOver('clinic:tablet', '平板', 'd1-hold-tablet');
  task.begin('平板');
  await tablet('d1-a');
  task.end();
  task.begin('冰柜拿冰镇拍套');
  await tapName('clinic:fridge', '冰柜');
  await until(async () => !!(await C((c) => c.held())), 15000);
  task.end();
  check(!!(await C((c) => c.held())), '手里拿着冰镇拍套', await C((c) => c.held()));
  task.begin('递给他（看完了 + 支票）');
  await giveHeld('d1-a', 'ease', 'ease');
  task.end();
  log('支票', await C((c) => c.s().cheques));
  const A1 = (await lastGive(pA))?.cheque ?? 0;
  log('第一位第一次的支票', A1);

  // ── 第二位（简单）：上旋过量 → 给错："说一句"（先切到当面听，✓ 才算说了）──
  await sleep(1500);
  await arrive(pB, 'topspin');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  await sleep(900);
  await shot('d1-b-talk');
  task.begin('说一句（先听再 ✓）');
  await tapName('visit', '点他');
  await ring('clinic:give', '给');
  await ring('clinic:g-say', '说一句');
  await K.waitStage();
  await sleep(1200);
  {
    const st = await game((G) => G.stage());
    check((st.line ?? '').includes('抱着拍子'), '先切到当面：底下是你要说的那句', st.line);
    check((await visitWho()) === pB && !(await reactNow())?.kind, '还没 ✓：没算治', await reactNow());
    await shot('d1-b-say');
    const n0 = await cheerN();
    const ok = await K.rect('.cl-say-ok');
    if (ok) await tap(ok.x, ok.y, '✓');
    await until(async () => !!(await reactNow())?.kind, 3000, 80);
    await sleep(800);
    const r = await reactNow();
    log('说完身上的反应', r);
    await shot('d1-b-say-react');
    check(r?.kind === 'same' || r?.kind === 'odd', '说错了：线索不动 / 冒出怪样子', r?.kind);
    check(await until(async () => !(await K.stageOpen()), 4000, 100), '说完那一幕收场');
    const t = await nextCheer(n0);
    task.end();
    await shot('d1-b-cheer');
    log('完成那一下', t);
    check((t ?? '').includes('看完了'), '完成那一下标题是"看完了"');
    poolCheck(t, 'unsure', 'd1-b');
  }

  // ── 第三位：发球过热 → 给错：C 架的闪电香蕉（冒出一点"给错了"那一栏的样子：头上一只小水壶）──
  await sleep(1500);
  await arrive(pE, 'overheat');
  await tapName('visit', '点他');
  await ring('talk', '对话');
  await sleep(700);
  task.begin('C 架拿香蕉');
  await shelf('C', 2, 'd1-e');
  task.end();
  check((await C((c) => c.held()))?.item === 'banana', '手里拿着闪电香蕉', await C((c) => c.held()));
  await giveHeld('d1-e', 'odd', 'unsure');
  // 三天的 demo 里他不回来（第 2、3 天只排挑好的人，免得和第 3 天的手术撞上）；第一位（冰镇拍套，保守）照回来：第 2、3 天又犯
  await C(
    (c, ws) => {
      const s = c.s();
      s.returns = s.returns.filter((r) => !ws.includes(r.who));
    },
    [pE],
  );
  await talkAudit('第 1 天上午');

  // ── 急的：纸片人连来 3 位（世界里是扁的；打气筒 → 打气 → 鼓回来 → 理疗床拍平），每一位都要走通 ──
  for (let i = 0; i < 3; i++) {
    const who = named[12 + i];
    await C((c, w) => c.urgent(w), who);
    await sleep(1200);
    check((await C((c) => c.flat())) === true, `急的 ${i + 1}：世界里是扁的（纸片人）`);
    if (i === 0) await shot('d1-urgent');
    task.begin('急的：拿打气筒');
    await tapName('clinic:pump', '打气筒');
    await until(async () => (await C((c) => c.held()))?.item === 'pump', 15000);
    task.end();
    task.begin('急的：打气');
    await tapName('urgent', '点他');
    if (i === 0) {
      await until(async () => !!(await K.rect('.k2-ring .opt')), 8000, 150);
      await sleep(500);
      await shot('d1-urgent-ring');
    }
    const r1 = await ring('clinic:u-give', '给');
    if (!r1) log('急的圆环', i, await C((c) => c.pts()), await game((G) => [G.host.director.position.x, G.host.director.position.z]));
    await K.waitStage();
    await sleep(1200);
    if (i === 0) await shot('d1-urgent-flat');
    {
      const { it, to } = await trayGive();
      if (it && to) await drag(it, to, '拖打气筒');
    }
    await until(async () => !!(await reactNow())?.kind, 3000, 80);
    await sleep(700);
    if (i === 0) await shot('d1-urgent-pumped');
    check((await reactNow())?.kind === 'ease', `急的 ${i + 1}：打完气当场鼓回来`, await reactNow());
    check(await until(async () => !(await K.stageOpen()), 4000), `急的 ${i + 1}：打气那一幕收场`);
    task.end();
    await sleep(600);
    check((await C((c) => c.flat())) === false, `急的 ${i + 1}：世界里鼓回来了`);
    task.begin('急的：理疗床拍平');
    const n0 = await cheerN();
    await tapName('urgent', '点他');
    await ring('clinic:u-bed', '理疗床');
    task.end();
    const t = await nextCheer(n0);
    if (i === 0) await shot('d1-urgent-cheer');
    check((t ?? '').includes('看完了'), `急的 ${i + 1}：救下来了（看完了）`, t);
    check(!(await C((c) => c.s().urgent)), `急的 ${i + 1}：走完了`);
    await sleep(800);
  }

  // ── 扩建：空房间 a 的待建牌 → 图纸 → 影像室（调试：给钱——SIM-2 开局 300，第 1 天自然建不起影像室）──
  await C((c) => c.cash(1200));
  await holdOver('clinic:sign-a', '待建牌', 'd1-hold-sign');
  task.begin('建影像室');
  await tapName('clinic:sign-a', '待建牌');
  await K.waitStage();
  await sleep(1400);
  await shot('d1-build-open');
  {
    const c = await zone('card-xray');
    const lit = await page.evaluate(() => window.__build.lit());
    if (c && lit) await drag(c, { x: (lit.x0 + lit.x1) / 2, y: (lit.y0 + lit.y1) / 2 }, '拖影像室的卡');
    await sleep(600);
    const st = await zone('stamp');
    if (st) await tap(st.x, st.y, '印章');
    await sleep(700);
    await shot('d1-build-paid');
  }
  await until(async () => !(await K.stageOpen()), 5000);
  task.end();
  await sleep(600);
  await shot('d1-building');
  log('楼', await C((c) => c.s().build));
  check((await C((c) => c.s().build.slots.a.show)) === 'building', '空房间 a 施工中');

  // ── 收盘：前台一句 + 柜台上一叠支票（不弹发票）；存支票 ──
  await K.hour(17.5);
  await sleep(1200);
  /** 收盘：前台存支票（STAGES-2 的那一幕：一叠拖进存款机的槽 → 余额跳 → 点日期章盖"已存"） */
  const bank = async (name) => {
    const stack0 = await C((c) => c.stack());
    check(stack0 > 0, '柜台上有一叠没存的支票', stack0);
    task.begin('存支票');
    await tapName('clinic:bank', '前台');
    await page.waitForFunction(() => window.__game?.stage?.().open && window.__bank, null, { timeout: 15000 });
    await sleep(1200);
    await shot(`${name}-bank`);
    const cash0 = await game((G) => G.s().cash);
    const st = await zone('stack');
    const sl = await page.evaluate(() => window.__bank.slot());
    if (st && sl) await drag(st, { x: (sl.x0 + sl.x1) / 2, y: (sl.y0 + sl.y1) / 2 }, '拖那一叠进槽', null, 18);
    await page.waitForFunction(() => window.__bank.phase() === 'slip', null, { timeout: 10000 }).catch(() => {});
    await sleep(500);
    await shot(`${name}-bank-slip`);
    const sp = await zone('stamp');
    if (sp) await tap(sp.x, sp.y, '日期章');
    await until(async () => !(await K.stageOpen()), 5000);
    task.end();
    const cash1 = await game((G) => G.s().cash);
    log('存了以后', cash0, '→', cash1, await C((c) => c.s().cheques));
    check(cash1 > cash0, '存了支票，钱多了', [cash0, cash1]);
    check(!(await K.stageOpen()), '盖完章那一幕收了');
    await sleep(600);
    check((await C((c) => c.stack())) === 0, '存完柜台上的那叠没了');
  };
  {
    const L = await talkAudit('收盘');
    const close = L.filter((l) => /支票/.test(l.text));
    log('前台收盘那句', close);
    check(close.length > 0, '收盘时前台说了一句（有人说）', close.slice(-1));
    await shot('d1-close');
  }
  await bank('d1');
  // 约好回来的人提前到明天（调试：纯层排的是 2–6 天以后；三天的 demo 里演完复诊）
  log('回来的人', await C((c, w) => c.soon(w), pB));
  log('回来的人', await C((c, w) => c.soon(w), pA));

  /** 醒来以后：不弹发票、日钟马上是早上的时刻、站在诊室门口 */
  const afterWake = async (name) => {
    await until(() => page.evaluate(() => !document.querySelector('.cl-night.on')), 6000, 200);
    await sleep(300);
    const tx = await page.evaluate(() => document.querySelector('.pxh-time')?.textContent ?? null);
    log('醒来时日钟', tx);
    check(/^8:0\d$/.test(tx ?? ''), '醒来日钟马上是早上 8 点', tx);
    await sleep(1500);
    check(!(await K.rect('.pxs-sheet')), '收盘不弹满屏发票');
    await shot(`${name}-wake`);
    await calm();
  };
  // ── 回家：从正门出去 ──
  const goHome = async (name) => {
    task.begin('回家睡觉');
    const night = () => page.evaluate(() => !!document.querySelector('.cl-night.on'));
    // 正门的出口在门外台阶上：走到正门里面（门洞正中偏东一点），再按住屏幕下沿、三键左边往外走
    const fd = await C((c) => c.at('clinic:door-front'));
    await K.walkTo(fd[0] + 0.25, fd[1] - 1.2, { tol: 0.3, until: night });
    await K.shutStray();
    let ok = false;
    for (let t0 = Date.now(); Date.now() - t0 < 30000; ) {
      if (await night()) {
        ok = true;
        break;
      }
      // 还没到门口（按住走卡住了）：点地走到门里，再按住往外
      const p = await T.pos();
      if (Math.hypot(p[0] - fd[0], p[1] - fd[1]) > 2.2) await K.tapWalk(fd[0], fd[1] - 0.6, 0.8);
      // 按住门外那一截（正门出口的正下方；右下三键那块按不得）
      const d = await T.scr(fd[0], fd[1] + 3.0);
      const fx = Math.max(20, Math.min(api.W - 196, d.x));
      const fy = Math.max(api.H * 0.6, Math.min(api.H - 14, d.y));
      await T.hold(fx, fy, 350);
      await K.shutStray();
    }
    task.end();
    check(ok, '走出正门 = 回家（黑幕）');
    await until(() => page.evaluate(() => !!document.querySelector('.cl-night.txt')), 4000, 100);
    await shot(`${name}-night`);
    log('黑幕上', await page.evaluate(() => document.querySelector('.cl-night b')?.textContent));
    await afterWake(name);
  };
  /** 22:00 还没走：自己收盘睡觉 */
  const lateHome = async (name) => {
    await K.hour(21.95);
    const ok = await until(() => page.evaluate(() => !!document.querySelector('.cl-night.on')), 30000, 200);
    check(ok, '22:00 还没回家 = 自动收盘睡觉');
    await shot(`${name}-late-night`);
    await afterWake(name);
  };
  await goHome('d1');
  const c2 = await K.clock();
  const p2 = await game((G) => [G.host.director.position.x, G.host.director.position.z]);
  log('醒来', c2, await K.where(), p2);
  check(c2.day === 2 && Math.round(c2.minute) >= 480 && c2.minute < 500, '第 2 天早上 8 点醒来', c2);
  check(Math.hypot(p2[0] - door[0], p2[1] - door[1]) < 4, '醒来站在诊室门口', p2);
  if (STOP <= 1) {
    log('FAIL', K.fails);
    return;
  }
  const X = {
    STOP,
    pA,
    A1,
    lastGive,
    pB,
    pC,
    pD,
    calm,
    visitWho,
    waitVisitAt,
    say,
    arrive,
    look,
    tablet,
    giveHeld,
    cheerAfter,
    cheerN,
    nextCheer,
    bank,
    goHome,
    lateHome,
    talkAudit,
    openBoard,
  };
  await days23(api, K, X);
  await talkAudit('三天');
  // 第 3 轮：没收钱的"看完了"不写"0"；屏上不飘好感数
  {
    const cheers = await page.evaluate(() => window.__cheers);
    const zero = cheers.filter((t) => t.split('\n').some((l) => l.trim() === '0'));
    check(!zero.length, '完成卡上没有"支票 0"', zero);
    log('完成卡', cheers);
    const gl = (await page.evaluate(() => window.__gainLog ?? [])).flat();
    const fav = gl.filter((g) => /heart/.test(g.icon) || /^[+−-]?\d+\.\d$/.test(g.text));
    check(!fav.length, '屏上没有飘的好感数（心、±0.x）', fav.slice(0, 4));
    log('钱下面那几行', gl.slice(-12));
  }
  log('点了几下（汇总）', task.rows);
  log('FAIL', K.fails);
};
