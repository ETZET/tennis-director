// S8 集结任务（选举的翻版）：市政厅夜场灯听证会。四件事顺序随意（签名 / 贴海报立牌 / 交够愿意出席的朋友 / 登公告），
// 结果跟着支持度走（灯开到 21 点 / 22 点 / 驳回），听证会那晚你交过的人坐满大厅。子代理 RALLY 负责（valley 的镇子 + 像素界面）。
// 契约：事件 s8/start、s8/progress { task, n, of }、s8/hearing { result: 'none' | '21' | '22', supporters: string[] }；查询 's8.lightsUntil' () => minute | null
import type { FeatureDef } from './core';

/** 子代理填（要能 JSON 往返） */
export type S8State = Record<string, unknown>;

export const S8: FeatureDef<S8State> = {
  id: 's8',
  init: () => ({}),
};
