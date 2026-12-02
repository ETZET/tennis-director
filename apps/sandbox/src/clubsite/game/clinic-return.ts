// 回来的人（docs/design/clinic.md 第 11 节第 5 条）：纯状态机，状态在门诊的状态里（ClinicState.returns、.met）。
//
//   - 保守治好的（给的是病例的 quick 或别的保守 alt，各管几天：clinic-cases.ts 的 relapseOf）：过那几天**同一个毛病**回来（why 'relapse'）。
//     小厨房、安静室的保守比货架上的管得久（回来得晚）；理疗床冰敷当场好、管得短。
//   - 后院改动作的疗程（病例的 sessions，2–3 次）：上完一次约下一次（why 'course'，隔一天）；上完最后一次才算根治。
//   - 手术、改动作没做成（那一幕失败）：钱照付，过两天同一个毛病回来（why 'relapse'）。
//   - 根治的（lesson、surgery），或者保守治好、病根不会回来的：有 NEW_CHANCE 的机会过 NEW_DAYS 天**带着新毛病**来（why 'new'）。
//     根治的不会回来同一个毛病。
//   - 给错了的：两天后回来复诊（why 'comeback'，老规矩：支票退、可能赔钱；见 clinic.ts 的 comeBack）。
//   - 来过的人都记得总监：met[who] = 上回在这儿看的（病例、给的、哪天）。事件 return / arrive 带着它（back），演出层用来写他那句话
//     （"上回那个避震器又掉了"、"又是我，这回是……"）。演员表里来过的人自己又来了，也算 why 'new'。
//   - 复诊时又给错了的：再也不来（gone）。
//   - 缺房间的（第 3 轮"缺房间要感觉得到"）：病要靠一间还没开的房才查得清、或者断根要那间房（手术 → 先缺影像室），
//     保守治好了（或者没给就让他走了）时，他留一句"等你们有机器了我再来"走掉（事件 wait-room，一天最多一位）：
//     不按"又犯了"回来，那间房开张以后 ROOM_BACK_DAYS（1–2）天他真的回来（why 'room'，同一个病）。
//
// 什么时候来：clinic-day.ts 排一天的时候，把今天到期的回来的人先排进去（一天最多 DAY_MAX 位，排不下的往后推一天）。
import type { CaseCore, CureId, ProbeId, RoomKind } from './clinic-cases';
import { CURE_BY_ID, relapseOf } from './clinic-cases';
import type { Game } from './core';

/** 这一位为什么来：第一次 / 同一个毛病又犯了 / 治好了带新毛病来 / 上回给错了回来复诊 / 来上疗程的下一次课 / 等的那间房开张了 */
export type Why = 'first' | 'relapse' | 'new' | 'comeback' | 'course' | 'room';

/** 上回在这儿看的（他记得你） */
export interface Back {
  case: string;
  cure: CureId;
  day: number;
}

/** 约好了要回来的一位 */
export interface Return {
  who: string;
  why: Exclude<Why, 'first'>;
  /** 哪天来 */
  day: number;
  /** 什么病（relapse / comeback / course = 上回那个；new = 排那天再挑，先空着） */
  case?: string;
  back: Back;
  /** 复诊：上回那张支票的数、上回查过的（到了才退钱、赔钱；复诊那张纸用） */
  out?: { cheque: number; seen: ProbeId[] };
  /** why 'room'：他等的那间房 */
  room?: RoomKind;
}

/** 留了话、等一间房开张的人 */
export interface RoomWait {
  who: string;
  case: string;
  room: RoomKind;
  back: Back;
}

export interface ReturnState {
  returns: Return[];
  met: Record<string, Back>;
  /** 复诊又给错了、说再也不来的人（不再排他） */
  gone: string[];
  /** 留了话等房间开张的人（开张以后约他回来） */
  roomWait: RoomWait[];
  /** 最近一次有人留话走掉的那天（一天最多一位） */
  roomWaitDay: number;
}

/** 治好了以后带新毛病来的机会、隔几天 */
export const NEW_CHANCE = 0.4;
export const NEW_DAYS = [3, 6] as const;
/** 疗程：隔几天来上下一次课 */
export const COURSE_GAP = 1;
/** 手术、改动作没做成：过几天同一个毛病回来 */
export const BOTCH_DAYS = 2;
/** 等的那间房开张以后几天回来（开张那天早上算第 0 天） */
export const ROOM_BACK_DAYS = [1, 2] as const;

/** 记住他（不管给对给错） */
export function remember(s: ReturnState, who: string, back: Back): void {
  s.met[who] = back;
}

/** 已经约了要回来的人（同一个人不约两次；留了话等房间的也算） */
export function returning(s: ReturnState, who: string): boolean {
  return s.returns.some((r) => r.who === who) || (s.roomWait ?? []).some((r) => r.who === who);
}

/** 今天还能不能有人留话走掉（一天最多一位；他自己没在等别的房） */
export function canWaitRoom(s: ReturnState, who: string, day: number): boolean {
  return s.roomWaitDay !== day && !(s.roomWait ?? []).some((r) => r.who === who);
}

/** 他留一句"等你们有机器了我再来"走掉：记下他等的房（开张以后 wakeRoomWaits 约他回来）；约好的别的回来作废 */
export function planRoomWait(s: ReturnState, w: RoomWait, day: number): void {
  s.returns = s.returns.filter((x) => x.who !== w.who);
  s.roomWait = [...(s.roomWait ?? []), w];
  s.roomWaitDay = day;
}

/** 天亮（房间开张以后）：等这几间房的人，约他 ROOM_BACK_DAYS 天以后回来（why 'room'，同一个病）。返回约好的 */
export function wakeRoomWaits(g: Game, s: ReturnState, open: readonly RoomKind[]): Return[] {
  const day = g.s.clock.day;
  const ready = (s.roomWait ?? []).filter((w) => open.includes(w.room));
  if (!ready.length) return [];
  s.roomWait = s.roomWait.filter((w) => !ready.includes(w));
  const r = g.rng('clinic.room-back');
  const out = ready.map(
    (w): Return => ({
      who: w.who,
      why: 'room',
      day: day + ROOM_BACK_DAYS[0] + Math.floor(r() * (ROOM_BACK_DAYS[1] - ROOM_BACK_DAYS[0] + 1)),
      case: w.case,
      back: w.back,
      room: w.room,
    }),
  );
  s.returns.push(...out);
  return out;
}

/**
 * 给对了：约他以后回来（保守 + 会复发 → 同一个毛病；否则有机会带新毛病来）。返回约好的，没约 = null。
 * 给错了不在这里约（clinic.ts 的复诊）
 */
export function planReturn(g: Game, s: ReturnState, who: string, c: CaseCore, cure: CureId): Return | null {
  if (returning(s, who)) return null;
  const day = g.s.clock.day;
  const back: Back = { case: c.id, cure, day };
  const kind = CURE_BY_ID[cure]?.kind ?? 'quick';
  const r = g.rng('clinic.return');
  let out: Return | null = null;
  const days = kind === 'quick' ? relapseOf(c, cure) : undefined;
  if (days) out = { who, why: 'relapse', day: day + days, case: c.id, back };
  else if (r() < NEW_CHANCE)
    out = { who, why: 'new', day: day + NEW_DAYS[0] + Math.floor(r() * (NEW_DAYS[1] - NEW_DAYS[0] + 1)), back };
  if (out) s.returns.push(out);
  return out;
}

/** 疗程：约他隔 COURSE_GAP 天来上下一次课（同一个病） */
export function planCourse(g: Game, s: ReturnState, who: string, c: CaseCore, cure: CureId): Return {
  const day = g.s.clock.day;
  const out: Return = { who, why: 'course', day: day + COURSE_GAP, case: c.id, back: { case: c.id, cure, day } };
  s.returns = s.returns.filter((x) => x.who !== who);
  s.returns.push(out);
  return out;
}

/** 手术、改动作没做成：钱照付，过 BOTCH_DAYS 天同一个毛病回来 */
export function planBotch(g: Game, s: ReturnState, who: string, c: CaseCore, cure: CureId): Return {
  const day = g.s.clock.day;
  const out: Return = { who, why: 'relapse', day: day + BOTCH_DAYS, case: c.id, back: { case: c.id, cure, day } };
  s.returns = s.returns.filter((x) => x.who !== who);
  s.returns.push(out);
  return out;
}

/** 约一位复诊（给错了，两天后） */
export function planComeback(s: ReturnState, r: Return): void {
  s.returns.push(r);
}

/** 今天（和以前没来成的）该来的，从约好的里拿出来 */
export function takeDue(s: ReturnState, day: number): Return[] {
  const due = s.returns.filter((r) => r.day <= day);
  s.returns = s.returns.filter((r) => r.day > day);
  // 复诊先（他在等一个说法），再上课的（疗程断不得），再同一个毛病的，最后新毛病的；同一类按约的先后
  const rank: Record<Return['why'], number> = { comeback: 0, course: 1, room: 2, relapse: 2, new: 3 };
  return due.sort((a, b) => rank[a.why] - rank[b.why] || a.day - b.day);
}

/** 今天排不下：往后推一天 */
export function postpone(s: ReturnState, r: Return, day: number): void {
  s.returns.push({ ...r, day: day + 1 });
}

/** 约好了还没来的（测试、调试看） */
export function returns(g: Game): readonly Return[] {
  return g.st<ReturnState>('clinic').returns;
}
