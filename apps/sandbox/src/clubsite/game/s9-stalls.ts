// S9 合伙摊位（意面热线 + 岛上营地）：给摊主入股，每次升级摊位看得出变化；每天的分成进摊位钱柜，钱柜几天就满要走过去收；
// 摊主是有好感的人，被叫走（S7）摊位关门。子代理 STALLS 负责。
// 契约：查询 's9.open' (stallId) => boolean；事件 s9/invest { stall, tier }、s9/collect { stall, coins }、s9/full { stall }
import type { FeatureDef } from './core';

/** 子代理填（要能 JSON 往返） */
export type S9State = Record<string, unknown>;

export const S9: FeatureDef<S9State> = {
  id: 's9',
  init: () => ({}),
};
