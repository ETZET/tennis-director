// 各玩法的演出模块，按这个顺序挂（lead 改）。

import { presentClinic } from './clinic';
import { presentEvent } from './event';
import type { Presenter } from './host';
import { presentJobsGrounds } from './jobs-grounds';
import { presentJobsService } from './jobs-service';
import { presentKeys } from './keys';
import { presentPatrol } from './patrol';
import { presentRally } from './rally';
import { presentStalls } from './stalls';
import { presentWishes } from './wishes';

export const PRESENTERS: readonly Presenter[] = [
  presentJobsGrounds,
  presentJobsService,
  presentKeys,
  presentEvent,
  presentPatrol,
  presentClinic,
  presentWishes,
  presentRally,
  presentStalls,
];
