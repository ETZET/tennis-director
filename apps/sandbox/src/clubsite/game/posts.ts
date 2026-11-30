// 岗位的定义（S1 顶岗 + S2 熟练共用）。表分两半给两个子代理各填各的：posts-grounds.ts（红土、硬地、中心球场、广场）、
// posts-service.ts（代客、前台、匹克球、餐车）。这里只有形状和合并。
import type { ChoreKind, PostId } from './types';

/** 熟练档的奖励（S2）。kind 决定演出怎么给：tool 换手里 / 场景里的工具，vehicle 给车，auto 装一台自动的，outfit 给衣服，perk 一条小特权 */
export interface Reward {
  id: string;
  kind: 'tool' | 'vehicle' | 'auto' | 'outfit' | 'perk';
  /** 玩家看到的名字（短） */
  name: string;
  /** clubsite/hud 的图标 id（没有合适的就先用 'racket'，UI 代理会补图标） */
  icon: string;
}

export interface Dim {
  /** 例如 'wait'（等待）、'smooth'（平整）、'temp'（冷热） */
  id: string;
  /** 图标 id（结果卡上一格一个图标 + 星） */
  icon: string;
  /** 权重 */
  w: number;
  /** 熟练到第几档才开始算这一项（S1：熟练以后评分多看一样东西）；不给 = 一开始就算 */
  fromTier?: number;
}

export interface PostDef {
  post: PostId;
  /** 高峰时段（当天的分钟）：只有这些时段里能顶一班（每天限额的来源） */
  rush: readonly (readonly [number, number])[];
  /** 每天最多几班 */
  cap: number;
  /** 一班多长（游戏分钟；日钟默认 1 真实秒 = 1 游戏分钟） */
  len: number;
  /** 一班满分给俱乐部多少钱（实际 = pay × (0.4 + 0.6 × 分数)，不会是 0：做差只少拿） */
  pay: number;
  dims: readonly Dim[];
  /** 这个岗位的活（S2 按它们数熟练） */
  chores: readonly ChoreKind[];
  /** 每种活三档的奖励（门槛 TIERS） */
  rewards: Partial<Record<ChoreKind, readonly [Reward, Reward, Reward]>>;
  /** 主活到第几档以后可以"教会别人"顶这个岗（S2 的员工） */
  trainAt?: { chore: ChoreKind; tier: 1 | 2 | 3 };
  /** 教出来的员工每天的工资 */
  wage?: number;
}

/** 熟练三档的门槛（干了多少个单位）：小门槛，不刷 */
export const TIERS = [5, 20, 60] as const;
