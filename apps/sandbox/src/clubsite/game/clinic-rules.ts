// 谜的规矩（docs/design/clinic.md 第 4.2 节）写成对**任何病例表**都成立的检查：换病例表（第 2 波 CASES）不换规矩。
// 纯函数，只读表；clinic-rules.test.ts 拿占位表跑一遍（应该一条问题都没有），再拿几张故意做坏的小表证明每条规矩真的会响。
//
// 用户 2026-12-01 定的病例是"五对长得像的"（一个主诉两个病例），规矩按"一对"写（三个以上的主诉也照样成立）：
//   规矩 1  单查一样永远分不全：每一样查法都至少在一个主诉里分不开（两个病例查着一样）——没有哪一样是万能钥匙。
//           主诉里有三个以上病例时更严：那个主诉里每一样查法都有两个看着一样（第 1 波占位表的写法）。
//   规矩 2  不走路能猜个大概：至少一个主诉光靠对话 + 看（全身像）就分得开；整张表至少有一组要再查一样的陷阱（对话 + 看分不开）。
//   规矩 3  每组陷阱要去的房间不一样：没有哪一间房能把所有陷阱都分开（不能只学一间房；推近不算房间）。
//   规矩 4  全查一遍一定分得出来：所有查法都查过，每个主诉里每个病例都不一样。
//   规矩 5  混着来（用户 2026-12-01 第 2 轮）：简单的病读得出就分得开——只有简单病例的主诉，对话 + 看就全分开；
//           复杂的病和它的简单邻居长得一样——有复杂病例的主诉，对话 + 看一点都分不开（原话一样、全身像一样）；
//           至少两组陷阱推近也分不开，**要去房间**（不让"推近一下"解决全部）。
//   数据    每样查法都有事实；对的治法在治法表里、保守 / 根治对得上；别的保守治法是保守的、天数 ≥ 1；会回来的要有保守治法；
//           会伤人的、"更怪"的不是对的治法；疗程只给后院的根治、2–3 次；
//           简单的：对话 + 看 + 最多一间开局就有的房就分得开，而且有开局就能用的治法；
//           复杂的：一定有开局就能用的保守治法（复杂的病从第 2 天就来，开局只能保守治：cases.md"病例和设施"第 1 条）；
//           陷阱里的人开局就能用的对的治法互不相同、根治互不相同（不然不用分）。
//
// 引擎也用这里的几样：candidatesIn（按查到的，还剩哪几种可能）、plannable（房间没建时哪些病例能来）。
import {
  type CaseCore,
  CURES,
  type CureDef,
  type CureId,
  HOW_NEEDS,
  PROBE_IDS,
  PROBE_ROOM,
  type ProbeId,
  ROOM_TESTS,
  type RoomKind,
  rightCures,
  WALK_FREE,
} from './clinic-cases';

export interface RuleProblem {
  rule: 1 | 2 | 3 | 4 | 5 | 'data';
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
 * 现在能来的病例：
 *   - 简单的：至少一样对的治法能用，而且用现在能用的查法能跟同一主诉的每一个对手分开；
 *   - 复杂的：只要有一样现在能用的**保守**治法就能来（cases.md"病例和设施"第 1 条：复杂的病从第 2 天就来，开局只能保守治，
 *     他们两三天回来一次——回来的人就是想扩建的理由）。哪天开始来复杂的归 clinic-day.ts（第 1 天全是简单的）。
 */
export function plannable<C extends CaseCore>(table: readonly C[], av: Avail, cures: readonly CureDef[] = CURES): C[] {
  const kind = new Map(cures.map((c) => [c.id, c.kind]));
  return table.filter((c) => {
    if (c.complex) return rightCures(c).some((x) => av.cures.includes(x) && kind.get(x) === 'quick');
    if (!rightCures(c).some((x) => av.cures.includes(x))) return false;
    return candidatesIn(table, c, av.probes).length === 1;
  });
}

/**
 * 要去房间才分得开的陷阱（第 3 轮"第 1 天至少一对必须去房间才分得开"）：在 pool 里，对话 + 看 + 推近（不用走的）还剩不止一种可能，
 * 而现在能用的某一间房能把它跟剩下的分开
 */
export function needsRoom(pool: readonly CaseCore[], c: CaseCore, av: Avail): boolean {
  const FREE: readonly ProbeId[] = [...WALK_FREE, 'zoom'];
  if (candidatesIn(pool, c, FREE).length <= 1) return false;
  return ROOM_TESTS.some((t) => av.probes.includes(t) && candidatesIn(pool, c, [...FREE, t]).length === 1);
}

/**
 * 缺的那间房（第 3 轮"缺房间要感觉得到"）：这个病要靠一间还没开的房才查得清、或者断根要那间房（断根之前得先查的那一样也算：
 * 手术要先拍片 → 先缺影像室）。按先后给第一间缺的；什么都不缺 = null。table = 能来的病例（同一主诉的对手在里面找）
 */
export function roomWanted(
  table: readonly CaseCore[],
  c: CaseCore,
  open: readonly RoomKind[],
  cures: readonly CureDef[] = CURES,
): RoomKind | null {
  const av = availWith(open, cures);
  // 查不清：现在能用的查法分不开，没开的哪一间房能分开
  if (candidatesIn(table, c, av.probes).length > 1)
    for (const p of PROBE_IDS) {
      const room = PROBE_ROOM[p];
      if (room && !open.includes(room) && candidatesIn(table, c, [...av.probes, p]).length === 1) return room;
    }
  // 断根要的房（先得查的那一样要的房在前）
  const root = c.root ? cures.find((x) => x.id === c.root) : undefined;
  if (!root) return null;
  const pre = HOW_NEEDS[root.how];
  const preRoom = pre ? PROBE_ROOM[pre] : null;
  if (preRoom && !open.includes(preRoom)) return preRoom;
  if (root.room && !open.includes(root.room)) return root.room;
  return null;
}

/** 检查一张病例表守不守第 4.2 节的规矩。返回问题（空 = 守） */
export function checkTable(table: readonly CaseCore[], cures: readonly CureDef[] = CURES): RuleProblem[] {
  const out: RuleProblem[] = [];
  const bad = (rule: RuleProblem['rule'], text: string) => out.push({ rule, text });
  const cureById = new Map(cures.map((c) => [c.id, c]));
  const base = baseAvail(cures);
  const baseCure = (x: CureId) => base.cures.includes(x);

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
    for (const [id, days] of Object.entries(c.alt ?? {})) {
      const d = cureById.get(id);
      if (!d) bad('data', `${c.id}：别的保守 ${id} 不在治法表里`);
      else if (d.kind !== 'quick') bad('data', `${c.id}：别的保守 ${id} 是 ${d.kind}`);
      if (!(days >= 1)) bad('data', `${c.id}：别的保守 ${id} 管的天数要 ≥ 1`);
    }
    if (c.relapse !== undefined && (!c.quick || c.relapse < 1)) bad('data', `${c.id}：会回来的要有保守治法、天数 ≥ 1`);
    if (c.sessions !== undefined) {
      const how = c.root ? cureById.get(c.root)?.how : undefined;
      if (how !== 'yard') bad('data', `${c.id}：疗程只给后院的根治`);
      if (c.sessions < 2 || c.sessions > 3) bad('data', `${c.id}：疗程 2–3 次`);
    }
    for (const h of c.harm ?? []) {
      if (!cureById.has(h)) bad('data', `${c.id}：伤人的 ${h} 不在治法表里`);
      if (right.includes(h)) bad('data', `${c.id}：${h} 既是对的又伤人`);
    }
    for (const w of Object.keys(c.worse ?? {})) {
      if (!cureById.has(w)) bad('data', `${c.id}：更怪的 ${w} 不在治法表里`);
      if (right.includes(w)) bad('data', `${c.id}：${w} 是对的，不会"更怪"`);
    }
    // 复杂的：开局就有保守治法（第 2 天就来）；简单的：开局就有对的治法
    if (c.complex && !right.some((x) => baseCure(x) && cureById.get(x)?.kind === 'quick'))
      bad('data', `${c.id}：复杂的要有开局就能用的保守治法`);
    if (!c.complex && !right.some(baseCure)) bad('data', `${c.id}：简单的要有开局就能用的治法`);
  }
  const complaints = byComplaint(table);
  for (const [k, cs] of complaints) {
    if (cs.length < 2) bad('data', `${k}：一个主诉至少两种原因（不然没有谜）`);
    // 简单的：对话 + 看 + 最多一间开局就有的房就分得开
    for (const c of cs) {
      if (c.complex) continue;
      const ok =
        candidatesIn(cs, c, WALK_FREE).length === 1 ||
        ROOM_TESTS.some((t) => base.probes.includes(t) && candidatesIn(cs, c, [...WALK_FREE, t]).length === 1);
      if (!ok) bad('data', `${c.id}：标的是简单，可对话 + 看 + 一间开局的房分不开`);
    }
    // 陷阱里的人：开局就能用的对的治法互不相同、根治互不相同
    for (const g of groupsBy(cs, WALK_FREE)) {
      if (g.length < 2) continue;
      const seen = new Set<string>();
      for (const c of g)
        for (const x of rightCures(c).filter(baseCure)) {
          if (seen.has(x)) bad('data', `${k}：陷阱里两个病例都能用 ${x} 治（不用分）`);
          seen.add(x);
        }
      const roots = g.map((c) => c.root).filter((x): x is CureId => !!x);
      if (new Set(roots).size < roots.length) bad('data', `${k}：陷阱里两个病例根治一样（不用分）`);
    }
  }

  // ── 规矩 1：单查一样永远分不全 ──
  const multi = [...complaints.values()].filter((cs) => cs.length > 1);
  for (const p of PROBE_IDS)
    if (multi.length && multi.every((cs) => splitsAll(cs, p))) bad(1, `单查 ${p} 就能把每个主诉都分开（万能钥匙）`);
  for (const [k, cs] of complaints)
    if (cs.length > 2)
      for (const p of PROBE_IDS) if (splitsAll(cs, p)) bad(1, `${k}：单查 ${p} 就把 ${cs.length} 个全分开了`);

  // ── 规矩 2：不走路能猜个大概 ──
  if (multi.length && !multi.some((cs) => groupsBy(cs, WALK_FREE).length > 1))
    bad(2, '没有一个主诉光靠对话 + 看就分得开（全靠走）');
  for (const [k, cs] of complaints)
    if (cs.length > 2 && groupsBy(cs, WALK_FREE).length < 2) bad(2, `${k}：对话 + 看一点都分不开（全靠走）`);
  const ts = traps(table);
  if (!ts.length) bad(2, '整张表没有要再查一样的陷阱（对话 + 看全分得开）');

  // ── 规矩 3：每组陷阱要去的房间不一样（推近不算房间） ──
  if (ts.length)
    for (const t of ROOM_TESTS) if (ts.every((g) => splitsAll(g, t))) bad(3, `只去 ${t} 一间房就能把所有陷阱都分开`);

  // ── 规矩 5：混着来——简单的读得出，复杂的那一对单看全身像 + 原话分不开；至少两组陷阱要去房间 ──
  for (const [k, cs] of complaints) {
    if (cs.length < 2) continue;
    const n = groupsBy(cs, WALK_FREE).length;
    if (cs.some((c) => c.complex)) {
      if (n > 1) bad(5, `${k}：有复杂的病，可对话 + 看就分开了一部分（复杂的那一对要长得一样）`);
    } else if (n < cs.length) bad(5, `${k}：都是简单的病，可对话 + 看分不全（简单的要读得出就分得开）`);
  }
  const FREE: readonly ProbeId[] = [...WALK_FREE, 'zoom'];
  const roomOnly = ts.filter((g) => groupsBy(g, FREE).length < g.length);
  if (ts.length && roomOnly.length < 2)
    bad(5, `推近就能分开 ${ts.length - roomOnly.length} 组陷阱，要去房间的只有 ${roomOnly.length} 组（至少两组）`);

  // ── 规矩 4：全查一遍一定分得出来 ──
  for (const [k, cs] of complaints)
    for (const g of groupsBy(cs, PROBE_IDS))
      if (g.length > 1) bad(4, `${k}：全查一遍还分不开 ${g.map((c) => c.id).join(' / ')}`);

  return out;
}
