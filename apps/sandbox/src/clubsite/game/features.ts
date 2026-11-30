// 九个玩法按这个顺序注册（事件按这个顺序先给各玩法的 on）。加玩法 = 这里加一行（lead 改）。

import { CLINIC } from './clinic';
import type { FeatureDef } from './core';
import { FRONT } from './front';
import { S1 } from './s1-shift';
import { S2 } from './s2-mastery';
import { S3 } from './s3-keys';
import { S4 } from './s4-event';
import { S5 } from './s5-patrol';
import { S6 } from './s6-clinic';
import { S7 } from './s7-wishes';
import { S8 } from './s8-rally';
import { S9 } from './s9-stalls';

export const FEATURES: readonly FeatureDef[] = [S1, S2, S3, S4, S5, S6, S7, S8, S9] as unknown as FeatureDef[];

/**
 * 整个游戏（clubvista 的分图）：S6 穿线台换成球员门诊（CLINIC-PLAY 2026-11-29，用户定）；前台一班的这一波人（FRONT，DESK-VISTA）排在最后
 * （S1 先 tick 完再轮到它，收班时 S1 的状态是新的）。clubwalk.html 照旧是上面九个
 */
export const VISTA_FEATURES: readonly FeatureDef[] = [
  S1,
  S2,
  S3,
  S4,
  S5,
  CLINIC,
  S7,
  S8,
  S9,
  FRONT,
] as unknown as FeatureDef[];
