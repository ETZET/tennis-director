// S6 看症状下判断（医生的翻版）：穿线台（会员拿拍子来说手肘疼……问、看、看他挥拍 → 开方）+ 设施故障（发球机卡球、喷雾不出水……）。
// 开对好感涨、他打得更好；开错几天后他回来更疼（好感大跌、关系网传开）；没把握交给教练长（不扣不赚、不涨熟练）。子代理 CLINIC 负责。
// 契约：事件 s6/advice { who, case, right }、s6/comeback { who }、s6/fix { thing, right }
import type { FeatureDef } from './core';

/** 子代理填（要能 JSON 往返） */
export type S6State = Record<string, unknown>;

export const S6: FeatureDef<S6State> = {
  id: 's6',
  init: () => ({}),
};
