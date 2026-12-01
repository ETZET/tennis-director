// 谜的规矩（clinic.md 第 4.2 节）对任何病例表都成立：占位表一条问题都没有；故意做坏的小表每条规矩都会响。
// 第 2 波换病例表（CASES）时这个文件不用改：checkTable(CASES) 还得是空的。
import { describe, expect, it } from 'vitest';
import {
  availWith,
  baseAvail,
  CASES,
  type CaseCore,
  CURES,
  candidatesIn,
  checkTable,
  PROBE_IDS,
  type ProbeId,
  plannable,
  type RuleProblem,
  traps,
  WALK_FREE,
} from './clinic';

const C = (
  id: string,
  complaint: string,
  facts: Partial<Record<ProbeId, string>>,
  o: Partial<CaseCore> = {},
): CaseCore => ({
  id,
  complaint,
  facts: { talk: 't', look: 'l', video: 'v', fit: 'f', check: 'c', xray: 'x', ...facts },
  complex: false,
  cause: '',
  lesson: '',
  ...o,
});

/**
 * 一张守规矩的小表：A 的陷阱 {a2, a3} 只有录像分得开，B 的陷阱 {b2, b3} 只有查拍子分得开；
 * a1、b1 对话 + 看就认得出（简单的）
 */
const good = (): CaseCore[] => [
  C('a1', 'A', { talk: 'x', video: 'v1' }, { quick: 'damp' }),
  C('a2', 'A', { talk: 'y', video: 'v1' }, { quick: 'grip', complex: true }),
  C('a3', 'A', { talk: 'y', video: 'v2' }, { root: 'lesson', complex: true }),
  C('b1', 'B', { look: 'p', check: 'c1' }, { quick: 'ice' }),
  C('b2', 'B', { look: 'q', check: 'c1' }, { quick: 'salts', complex: true, relapse: 3 }),
  C('b3', 'B', { look: 'q', check: 'c2' }, { root: 'surgery', complex: true }),
];
const rulesOf = (ps: RuleProblem[]) => [...new Set(ps.map((p) => p.rule))];
const edit = (t: CaseCore[], id: string, f: (c: CaseCore) => CaseCore) => t.map((c) => (c.id === id ? f(c) : c));
const fact = (id: string, p: ProbeId, v: string) => (c: CaseCore) =>
  c.id === id ? { ...c, facts: { ...c.facts, [p]: v } } : c;

describe('门诊 谜的规矩（对任何病例表）', () => {
  it('占位的病例表守全部规矩', () => {
    expect(checkTable(CASES)).toEqual([]);
  });
  it('守规矩的小表：没有问题', () => {
    expect(checkTable(good())).toEqual([]);
  });
  it('规矩 1：单查一样就分全了 → 响', () => {
    let t = good();
    t = edit(t, 'a1', fact('a1', 'fit', 'f1'));
    t = edit(t, 'a2', fact('a2', 'fit', 'f2'));
    t = edit(t, 'a3', fact('a3', 'fit', 'f3'));
    const ps = checkTable(t);
    expect(rulesOf(ps)).toContain(1);
    expect(ps.find((p) => p.rule === 1)?.text).toMatch(/fit/);
  });
  it('规矩 2：对话 + 看一点都分不开 → 响；整张表没有陷阱 → 也响', () => {
    let t = good();
    t = edit(t, 'b1', fact('b1', 'look', 'q'));
    expect(rulesOf(checkTable(t))).toContain(2);
    // 没有陷阱：a3 说的话不一样、b3 看着不一样（再把复杂改成简单，免得只报数据）
    const flat = good()
      .map(fact('a3', 'talk', 'z'))
      .map(fact('b3', 'look', 'r'))
      .map((c) => ({ ...c, complex: false }));
    expect(checkTable(flat).some((p) => p.rule === 2 && /陷阱/.test(p.text))).toBe(true);
  });
  it('规矩 3：一间房就能把所有陷阱分开 → 响', () => {
    const t = good()
      .map(fact('b2', 'video', 'v1'))
      .map(fact('b3', 'video', 'v2'));
    const ps = checkTable(t);
    expect(rulesOf(ps)).toContain(3);
    expect(ps.find((p) => p.rule === 3)?.text).toMatch(/video/);
  });
  it('规矩 4：全查一遍还分不开 → 响', () => {
    const t = good().map(fact('a3', 'video', 'v1'));
    expect(rulesOf(checkTable(t))).toContain(4);
  });
  it('数据：治法不在表里、会回来却没有保守的、伤人的又是对的、简单 / 复杂标错、陷阱里两个人能用同一样治', () => {
    const texts = (t: CaseCore[]) =>
      checkTable(t)
        .filter((p) => p.rule === 'data')
        .map((p) => p.text)
        .join('\n');
    expect(texts(edit(good(), 'a1', (c) => ({ ...c, quick: 'magic' })))).toMatch(/magic 不在治法表/);
    expect(texts(edit(good(), 'a1', (c) => ({ ...c, quick: 'lesson' })))).toMatch(/lesson 是 root/);
    expect(texts(edit(good(), 'a3', (c) => ({ ...c, relapse: 2 })))).toMatch(/会回来的要有保守治法/);
    expect(texts(edit(good(), 'a1', (c) => ({ ...c, harm: ['damp'] })))).toMatch(/既是对的又伤人/);
    expect(texts(edit(good(), 'a1', (c) => ({ ...c, complex: true })))).toMatch(/a1：标的是复杂/);
    expect(texts(edit(good(), 'a3', (c) => ({ ...c, root: undefined, quick: 'grip' })))).toMatch(/都能用 grip 治/);
    expect(texts(edit(good(), 'a1', (c) => ({ ...c, facts: { ...c.facts, xray: '' } })))).toMatch(/xray 没有事实/);
    expect(texts([C('z', 'Z', {}, { quick: 'damp' })])).toMatch(/至少两种原因/);
  });
  it('占位表的陷阱：手肘、震手、线老断、喘各一组，出底线没有', () => {
    const ts = traps(CASES).map((g) => g.map((c) => c.id).sort());
    expect(ts).toHaveLength(4);
    expect(ts).toContainEqual(['elbow-grip', 'elbow-hurt']);
    expect(ts).toContainEqual(['buzz-damp', 'buzz-frame']);
    expect(ts).toContainEqual(['gas-dry', 'gas-unfit']);
    expect(ts).toContainEqual(['snap-frame', 'snap-spin']);
    for (const c of CASES) expect(c.complex, c.id).toBe(ts.some((g) => g.includes(c.id)));
  });
});

describe('门诊 房间没建时能来哪些病', () => {
  // x1 / x2 只有 X 光分得开；s1 只有手术治得了
  const t = [
    C('x1', 'X', { talk: 'a', xray: 'ball' }, { quick: 'damp', complex: true }),
    C('x2', 'X', { talk: 'a', xray: 'clear' }, { quick: 'grip', complex: true }),
    C('x3', 'X', { talk: 'b', xray: 'clear' }, { quick: 'ice' }),
    C('s1', 'S', { look: 'p' }, { root: 'surgery' }),
    C('s2', 'S', { look: 'q' }, { quick: 'salts' }),
  ];
  it('什么都没建：要 X 光才分得开的那一对、只能手术的都先不来', () => {
    expect(plannable(t, baseAvail()).map((c) => c.id)).toEqual(['x3', 's2']);
  });
  it('建了影像室：那一对来了；建了手术室：要手术的来了', () => {
    expect(plannable(t, availWith(['xray'])).map((c) => c.id)).toEqual(['x1', 'x2', 'x3', 's2']);
    expect(plannable(t, availWith(['xray', 'surgery'])).map((c) => c.id)).toEqual(['x1', 'x2', 'x3', 's1', 's2']);
  });
  it('占位表：什么都没建 16 个都能来（X 光、手术只是多一条路）', () => {
    expect(plannable(CASES, baseAvail())).toHaveLength(CASES.length);
    expect(baseAvail().probes).not.toContain('xray');
    expect(baseAvail().cures).not.toContain('surgery');
    expect(availWith(['xray']).probes).toEqual(PROBE_IDS);
    expect(CURES.find((c) => c.id === 'surgery')?.room).toBe('surgery');
  });
  it('按查到的还剩几种：不走路（对话 + 看）留下陷阱那一对', () => {
    const hurt = CASES.find((c) => c.id === 'elbow-hurt')!;
    expect(
      candidatesIn(CASES, hurt, WALK_FREE)
        .map((c) => c.id)
        .sort(),
    ).toEqual(['elbow-grip', 'elbow-hurt']);
    expect(candidatesIn(CASES, hurt, ['talk', 'look', 'xray']).map((c) => c.id)).toEqual(['elbow-hurt']);
  });
});
