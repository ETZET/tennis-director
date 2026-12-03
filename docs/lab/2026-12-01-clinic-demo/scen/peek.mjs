// 开着的一幕截一张（调构图用）：PORT=5403 node docs/lab/2026-11-26-stier/tools/stplay.mjs docs/lab/2026-12-01-clinic-demo/scen/peek.mjs <out> "http://localhost:5403/clubvista.html?gamereset=1&stagedemo=xray&again=0"
export default async ({ page, shot, sleep, game, log }) => {
  await page.waitForFunction(() => window.__game?.stage?.().open, null, { timeout: 60000 });
  await sleep(Number(process.env.PEEK ?? 1500));
  await shot('open');
  log(await game((G) => G.stage()));
};
