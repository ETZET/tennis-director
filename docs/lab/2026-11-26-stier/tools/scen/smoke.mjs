// 冒烟：开局一张、日志按钮、跳到收盘看结算卡
export default async ({ shot, game, step, log }) => {
  await shot('start');
  log(await game((G) => ({ day: G.s().clock, cash: G.s().cash, features: Object.keys(G.s().f) })));
  await game((G) => G.hour(21.9));
  await step(3);
  await shot('settle');
  log(await game((G) => G.s().lastClose));
};
