// 山谷冒烟：开局一张、镇上的点、跳到收盘
export default async ({ shot, game, step, log }) => {
  await shot('start');
  log(await game((G) => ({ town: G.host.hasTown, cityhall: G.host.anchor('town.cityhall'), in: G.host.anchor('town.cityhall.in'), talk: G.host.anchor('town.cityhall.talk0') })));
  await game((G) => G.hour(21.95));
  await step(5);
  await shot('settle');
  log(await game((G) => G.s().lastClose?.total ?? null));
};
