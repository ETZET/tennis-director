// S7 好感靠陪他做他想做的事（去某处、看某样、吃某样、认识某人），黄圈不倒退、一天 1–3 件就累、3–7 件到满、最多带 3 个人；
// 打电话叫人出来 = 他离岗，他的摊 / 岗位那段时间关门。子代理 WISHES 负责。
// 契约（S9 等会用）：查询 's7.away' (personId) => boolean（正被总监叫走）；事件 s7/called { who }、s7/wish-done { who, wish }、s7/full { who }
import type { FeatureDef } from './core';

/** 子代理填（要能 JSON 往返） */
export type S7State = Record<string, unknown>;

export const S7: FeatureDef<S7State> = {
  id: 's7',
  init: () => ({}),
};
