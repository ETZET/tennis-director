// S4 赛事日：杂活大考。中心球场的表演赛 / 会员杯那天，所有日常的活一起压上来；平时干得多熟、教出了谁（S2）决定办得怎么样。
// 子代理 EVENT 负责（第三波，等 S1/S2/S9 合进来）。
// 契约：事件 s4/announce { day, kind }（提前几天）、s4/start、s4/end { grade: 0..1, lines }；查询 's4.today' () => kind | null
import type { FeatureDef } from './core';

/** 子代理填（要能 JSON 往返） */
export type S4State = Record<string, unknown>;

export const S4: FeatureDef<S4State> = {
  id: 's4',
  init: () => ({}),
};
