// 九个玩法按这个顺序注册（事件按这个顺序先给各玩法的 on）。加玩法 = 这里加一行（lead 改）。
import type { FeatureDef } from './core';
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
