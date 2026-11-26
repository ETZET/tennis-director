// S3 钥匙是"你已经是谁"（证书和许可 / 认识谁 / 去过哪 / 做过什么），不设总等级。子代理 KEYS 负责。
// 契约（别的玩法会用）：
//   查询 's3.has' (key: string) => boolean       例如 's3.has'('night-lights')
//   事件 s3/key { key, why }                      拿到一把钥匙
//   命令 grant(g, key, why)                       演出层在条件满足时调（去过某处、认识了某人、证书考下来）
// 锁着的东西在画面上：暗、空、拉着警戒带（flowlab 时用户定的）。
import type { FeatureDef } from './core';

/** 子代理填（要能 JSON 往返） */
export type S3State = Record<string, unknown>;

export const S3: FeatureDef<S3State> = {
  id: 's3',
  init: () => ({}),
};
