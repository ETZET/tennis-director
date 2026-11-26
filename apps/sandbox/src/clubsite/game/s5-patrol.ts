// S5 场地巡查（交警开罚单的翻版）：拿平板查一组人（订场、客费、超时、鞋、会籍、带狗），开提醒单收钱、扣好感；放过少收钱、排队的人觉得不公平；
// 开错 3 次董事会来电（扣进度不降级）；每个阶段只盯两种违规。子代理 PATROL 负责。
// 契约：事件 s5/ticket { who, violation, fair, fee }、s5/reprimand；好感变化走 cast（演出层），日志 g.log 带 who / favor。
import type { FeatureDef } from './core';

/** 子代理填（要能 JSON 往返） */
export type S5State = Record<string, unknown>;

export const S5: FeatureDef<S5State> = {
  id: 's5',
  init: () => ({}),
};
