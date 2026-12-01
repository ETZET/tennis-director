// 谜的规矩（docs/design/clinic.md 第 4.2 节）写成对**任何病例表**都成立的检查：换病例表（第 2 波 CASES）不换规矩。
// 纯函数，只读表；clinic-rules.test.ts 拿占位表跑一遍（应该一条问题都没有），再拿几张故意做坏的小表证明每条规矩真的会响。
//
//   规矩 1  单查一样永远分不全：每一样查法在每个主诉里都有两个病例看起来一样。
//   规矩 2  不走路能猜个大概：对话 + 看在每个主诉里至少分成两堆；整张表至少有一组要走一趟的陷阱。
//   规矩 3  每组陷阱要去的房间不一样：没有哪一间房能把所有陷阱都分开（不能只学一间房）。
//   规矩 4  全查一遍一定分得出来：所有查法都查过，每个主诉里每个病例都不一样。
//   数据    每样查法都有事实；对的治法在治法表里、保守 / 根治对得上；会回来的要有保守治法；会伤人的不是对的治法；
//           简单 / 复杂和"对话 + 看分不分得开"对得上；陷阱里的人对的治法互不相同（不然不用分）。
//
// 引擎也用这里的几样：candidatesIn（按查到的，还剩哪几种可能）、plannable（房间没建时哪些病例能来）。
import {
  type CaseCore,
  CURES,
  type CureDef,
  type CureId,
  PROBE_IDS,
  PROBE_ROOM,
  type ProbeId,
  type RoomKind,
  rightCures,
  TEST_IDS,
  WALK_FREE,
} from './clinic-cases';

export interface RuleProblem {
  rule: 1 | 2 | 3 | 4 | 'data';
  text: string;
}

/** 按某几样查法分堆（同一堆 = 这几样查着都一样） */
export function groupsBy<C extends CaseCore>(cases: readonly C[], ps: readonly ProbeId[]): C[][] {
  const m = new Map<string, C[]>();
  for (const c of cases) {
    const k = ps.map((p) => c.facts[p]).join('\u0001');
    m.set(k, [...(m.get(k) ?? []), c]);
  }
  return [...m.values()];
}
/** 按主诉分 */
export function byComplaint<C extends CaseCore>(table: readonly C[]): Map<string, C[]> {
  const m = new Map<string, C[]>();
  for (const c of table) m.set(c.complaint, [...(m.get(c.complaint) ?? []), c]);
  return m;
}
/** 陷阱：对话 + 看分不开的几堆（每堆 ≥ 2 个） */
export function traps<C extends CaseCore>(table: readonly C[]): C[][] {
  const out: C[][] = [];
  for (const [, cs] of byComplaint(table)) for (const g of groupsBy(cs, WALK_FREE)) if (g.length > 1) out.push(g);
  return out;
}
/** 这一样查法能不能把这几个全分开 */
export function splitsAll(cases: readonly CaseCore[], p: ProbeId): boolean {
  return new Set(cases.map((c) => c.facts[p])).size === cases.length;
}

/** 按查到的（known），同一主诉里还剩哪几种可能（在 pool 里找） */
export function candidatesIn<C extends CaseCore>(pool: readonly C[], c: CaseCore, known: readonly ProbeId[]): C[] {
  return pool.filter((x) => x.complaint === c.complaint && known.every((p) => x.facts[p] === c.facts[p]));
}

/** 现在能用的查法和治法（房间建没建；clinic-build.ts 的 available 给） */
export interface Avail {
  probes: readonly ProbeId[];
  cures: readonly CureId[];
}
/** 开局（什么都没建）能用的 */
export function baseAvail(cures: readonly CureDef[] = CURES): Avail {
  return {
    probes: PROBE_IDS.filter((p) => PROBE_ROOM[p] === null),
    cures: cures.filter((c) => c.room === null).map((c) => c.id),
  };
}
/** 开了这几间房能用的 */
export function availWith(rooms: readonly RoomKind[], cures: readonly CureDef[] = CURES): Avail {
  return {
    probes: PROBE_IDS.filter((p) => PROBE_ROOM[p] === null || rooms.includes(PROBE_ROOM[p] as RoomKind)),
    cures: cures.filter((c) => c.room === null || rooms.includes(c.room)).map((c) => c.id),
  };
}

/**
 * 现在能来的病例：至少一样对的治法能用，而且用现在能用的查法能跟同一主诉的每一个对手分开
 * （房间没建，要靠那间房才分得开 / 治得了的病就先不来；建了才开始来）
 */
export function plannable<C extends CaseCore>(table: readonly C[], av: Avail): C[] {
  return table.filter((c) => {
    if (!rightCures(c).some((x) => av.cures.includes(x))) return false;
    return candidatesIn(table, c, av.probes).length === 1;
  });
}

/** 检查一张病例表守不守第 4.2 节的规矩。返回问题（空 = 守） */
export function checkTable(table: readonly CaseCore[], cures: readonly CureDef[] = CURES): RuleProblem[] {
  const out: RuleProblem[] = [];
  const bad = (rule: RuleProblem['rule'], text: string) => out.push({ rule, text });
  const cureById = new Map(cures.map((c) => [c.id, c]));

  // ── 数据 ──
  const ids = new Set<string>();
  for (const c of table) {
    if (ids.has(c.id)) bad('data', `${c.id}：id 重复`);
    ids.add(c.id);
    for (const p of PROBE_IDS) if (!c.facts[p]) bad('data', `${c.id}：${p} 没有事实`);
    const right = rightCures(c);
    if (!right.length) bad('data', `${c.id}：没有对的治法`);
    for (const [slot, kind] of [
      ['quick', 'quick'],
      ['root', 'root'],
    ] as const) {
      const id = c[slot];
      if (!id) continue;
      const d = cureById.get(id);
      if (!d) bad('data', `${c.id}：${slot} 的 ${id} 不在治法表里`);
      else if (d.kind !== kind) bad('data', `${c.id}：${id} 是 ${d.kind}，不能当 ${slot}`);
    }
    if (c.relapse !== undefined && (!c.quick || c.relapse < 1)) bad('data', `${c.id}：会回来的要有保守治法、天数 ≥ 1`);
    for (const h of c.harm ?? []) {
      if (!cureById.has(h)) bad('data', `${c.id}：伤人的 ${h} 不在治法表里`);
      if (right.includes(h)) bad('data', `${c.id}：${h} 既是对的又伤人`);
    }
    for (const w of Object.keys(c.worse ?? {})) if (right.includes(w)) bad('data', `${c.id}：${w} 是对的，不会"更糟"`);
  }
  const complaints = byComplaint(table);
  for (const [k, cs] of complaints) {
    if (cs.length < 2) bad('data', `${k}：一个主诉至少两种原因（不然没有谜）`);
    for (const g of groupsBy(cs, WALK_FREE)) {
      for (const c of g)
        if (c.complex !== g.length > 1)
          bad(
            'data',
            `${c.id}：标的是${c.complex ? '复杂' : '简单'}，可对话 + 看${g.length > 1 ? '分不开' : '就分得开'}`,
          );
      // 陷阱里的人对的治法互不相同
      const seen = new Set<string>();
      for (const c of g)
        for (const x of rightCures(c)) {
          if (g.length > 1 && seen.has(x)) bad('data', `${k}：陷阱里两个病例都能用 ${x} 治（不用分）`);
          seen.add(x);
        }
    }
  }

  // ── 规矩 1：单查一样永远分不全 ──
  for (const [k, cs] of complaints)
    for (const p of PROBE_IDS)
      if (cs.length > 1 && splitsAll(cs, p)) bad(1, `${k}：单查 ${p} 就把 ${cs.length} 个全分开了`);

  // ── 规矩 2：不走路能猜个大概 ──
  for (const [k, cs] of complaints)
    if (cs.length > 1 && groupsBy(cs, WALK_FREE).length < 2) bad(2, `${k}：对话 + 看一点都分不开（全靠走）`);
  const ts = traps(table);
  if (!ts.length) bad(2, '整张表没有要走一趟的陷阱（对话 + 看全分得开）');

  // ── 规矩 3：每组陷阱要去的房间不一样 ──
  if (ts.length)
    for (const t of TEST_IDS) if (ts.every((g) => splitsAll(g, t))) bad(3, `只去 ${t} 一间房就能把所有陷阱都分开`);

  // ── 规矩 4：全查一遍一定分得出来 ──
  for (const [k, cs] of complaints)
    for (const g of groupsBy(cs, PROBE_IDS))
      if (g.length > 1) bad(4, `${k}：全查一遍还分不开 ${g.map((c) => c.id).join(' / ')}`);

  return out;
}
