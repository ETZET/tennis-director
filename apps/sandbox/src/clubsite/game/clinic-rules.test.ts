// 谜的规矩（clinic.md 第 4.2 节）对任何病例表都成立：十个病例（五对）一条问题都没有；故意做坏的小表每条规矩都会响。
// 换病例表（CASES）时这个文件不用改：checkTable(CASES) 还得是空的。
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
  ROOM_TESTS,
  type RuleProblem,
  rightCures,
  splitsAll,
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
  facts: { talk: 't', look: 'l', zoom: 'z', video: 'v', fit: 'f', check: 'c', xray: 'x', ...facts },
  complex: false,
  cause: '',
  lesson: '',
  ...o,
});

/**
 * 一张守规矩的小表（照十个病例的形状：一个主诉一对）：
 *   A {a1 简单, a2 复杂} 陷阱（原话、全身一样），只有后院分得开；B {b1 简单, b2 复杂} 陷阱，只有查拍子分得开；
 *   C {c1, c2} 两个都简单，原话就分得开
 */
const good = (): CaseCore[] => [
  C('a1', 'A', { video: 'v1' }, { quick: 'cookie' }),
  C('a2', 'A', { video: 'v2' }, { quick: 'plugs', root: 'surgery', complex: true }),
  C('b1', 'B', { check: 'c1' }, { quick: 'mask' }),
  C('b2', 'B', { check: 'c2' }, { quick: 'banana', complex: true, relapse: 3 }),
  C('c1', 'C', { talk: 't1' }, { root: 'grip' }),
  C('c2', 'C', { talk: 't2' }, { quick: 'pat' }),
];
const rulesOf = (ps: RuleProblem[]) => [...new Set(ps.map((p) => p.rule))];
const fact = (id: string, p: ProbeId, v: string) => (c: CaseCore) =>
  c.id === id ? { ...c, facts: { ...c.facts, [p]: v } } : c;
const edit = (t: CaseCore[], id: string, o: Partial<CaseCore>) => t.map((c) => (c.id === id ? { ...c, ...o } : c));

describe('门诊 谜的规矩（对任何病例表）', () => {
  it('十个病例（五对）守全部规矩', () => {
    expect(checkTable(CASES)).toEqual([]);
  });
  it('守规矩的小表：没有问题', () => {
    expect(checkTable(good())).toEqual([]);
  });
  it('规矩 1：有一样查法每一对都分得开（万能钥匙）→ 响', () => {
    const t = good()
      .map(fact('a1', 'zoom', 'z1'))
      .map(fact('b1', 'zoom', 'z1'))
      .map(fact('c1', 'zoom', 'z1'));
    expect(rulesOf(checkTable(t))).toContain(1);
  });
  it('规矩 1（三个以上的主诉更严）：主诉里单查一样就全分开了 → 响', () => {
    const t = [...good(), C('a3', 'A', { video: 'v3', talk: 'tx' }, { quick: 'top' })];
    // 三个的 A 里后院一样就把三个都分开了
    expect(checkTable(t).some((p) => p.rule === 1 && p.text.startsWith('A：'))).toBe(true);
  });
  it('规矩 2：没有一对光靠对话 + 看就分得开（全靠走）→ 响', () => {
    const t = good()
      .map(fact('c2', 'talk', 't1'))
      .map(fact('c2', 'check', 'c9'));
    expect(rulesOf(checkTable(t))).toContain(2);
  });
  it('规矩 2：一组陷阱都没有（对话 + 看全分得开）→ 响', () => {
    const t = good()
      .map(fact('a2', 'talk', 'tx'))
      .map(fact('b2', 'look', 'lx'));
    expect(checkTable(t).some((p) => p.rule === 2 && p.text.includes('没有要再查一样的陷阱'))).toBe(true);
  });
  it('规矩 3：一间房就能把所有陷阱都分开 → 响（推近不算房间）', () => {
    const t = good().map(fact('b2', 'video', 'v2'));
    expect(rulesOf(checkTable(t))).toContain(3);
    // 推近把两组陷阱都分开：不算违反规矩 3（推近不用走，但得知道往哪看）
    const z = good()
      .map(fact('a2', 'zoom', 'z2'))
      .map(fact('b2', 'zoom', 'z2'));
    expect(rulesOf(checkTable(z))).not.toContain(3);
  });
  it('规矩 4：全查一遍还分不开 → 响', () => {
    const t = good().map(fact('a2', 'video', 'v1'));
    expect(rulesOf(checkTable(t))).toContain(4);
  });
  it('数据：治法不在表里、别的保守是根治、会回来却没有保守的、"更怪"的是对的、疗程给错了、复杂的开局没有保守、陷阱里能用同一样治', () => {
    const msg = (t: CaseCore[]) =>
      checkTable(t)
        .filter((p) => p.rule === 'data')
        .map((p) => p.text)
        .join('\n');
    expect(msg(edit(good(), 'a1', { quick: 'nope' }))).toMatch(/a1：quick 的 nope 不在治法表里/);
    expect(msg(edit(good(), 'a1', { alt: { lesson: 3 } }))).toMatch(/a1：别的保守 lesson 是 root/);
    expect(msg(edit(good(), 'c1', { relapse: 2 }))).toMatch(/c1：会回来的要有保守治法/);
    expect(msg(edit(good(), 'a1', { worse: { cookie: 'x' } }))).toMatch(/a1：cookie 是对的/);
    expect(msg(edit(good(), 'c1', { sessions: 2 }))).toMatch(/c1：疗程只给后院的根治/);
    expect(msg(edit(good(), 'a2', { quick: undefined }))).toMatch(/a2：复杂的要有开局就能用的保守治法/);
    expect(msg(edit(good(), 'b2', { quick: 'mask' }))).toMatch(/B：陷阱里两个病例都能用 mask 治/);
    // 简单的：对话 + 看 + 一间开局的房分不开（要 X 光）
    expect(
      msg(
        good()
          .map(fact('a1', 'video', 'v2'))
          .map(fact('a1', 'xray', 'x1')),
      ),
    ).toMatch(/a1：标的是简单/);
  });
  it('规矩 5：有复杂病的一对，对话 + 看分开了 → 响', () => {
    const t = good().map(fact('a2', 'talk', 'tx'));
    expect(checkTable(t).some((p) => p.rule === 5 && p.text.startsWith('A：'))).toBe(true);
  });
  it('规矩 5：都是简单病的一对，对话 + 看分不全 → 响', () => {
    const t = good()
      .map(fact('c2', 'talk', 't1'))
      .map(fact('c2', 'check', 'c9'));
    expect(checkTable(t).some((p) => p.rule === 5 && p.text.startsWith('C：'))).toBe(true);
  });
  it('规矩 5：推近就能分开所有陷阱（要去房间的不到两组）→ 响', () => {
    const t = good().map(fact('a2', 'zoom', 'z2'));
    expect(checkTable(t).some((p) => p.rule === 5 && p.text.includes('至少两组'))).toBe(true);
  });
  it('陷阱 = 有复杂病的四对（冒烟、出界、粘手、画圈）；瘫那一对（两个都简单）对话 + 看就分得开', () => {
    expect(traps(CASES).map((g) => g.map((c) => c.id).sort())).toEqual([
      ['meeting', 'overheat'],
      ['hawkeye', 'referee'],
      ['clingy', 'honey'],
      ['elbowball', 'topspin'],
    ]);
    const [smoke, out, stuck, circle] = traps(CASES);
    const by = (g: CaseCore[]) => ROOM_TESTS.filter((t) => splitsAll(g, t));
    // 冒烟：查拍子、后院、X 光；粘手：查拍子、后院（推近都没用）
    expect(by(smoke)).toEqual(['video', 'check', 'xray']);
    expect(by(stuck)).toEqual(['video', 'check']);
    expect(splitsAll(smoke, 'zoom') || splitsAll(stuck, 'zoom')).toBe(false);
    // 出界：推近（耳朵 / 脸）、后院、X 光；画圈：推近（手肘 / 脸）、跑步机、X 光
    expect(by(out)).toEqual(['video', 'xray']);
    expect(by(circle)).toEqual(['fit', 'xray']);
    expect(splitsAll(out, 'zoom') && splitsAll(circle, 'zoom')).toBe(true);
    // 每个复杂的病都在陷阱里；瘫那一对不是陷阱
    for (const c of CASES.filter((x) => x.complex)) expect(traps(CASES).flat()).toContain(c);
    expect(
      traps(CASES)
        .flat()
        .some((c) => c.complaint === 'drain'),
    ).toBe(false);
  });
  it('X 光只看得见多出来的东西：开会的小人、耳朵里的小裁判、肘里的球；别的片子都是空的', () => {
    const seen = CASES.filter((c) => c.facts.xray !== 'clear').map((c) => c.id);
    expect(seen.sort()).toEqual(['elbowball', 'meeting', 'referee']);
    // 要手术的就是这三个
    expect(
      CASES.filter((c) => c.root === 'surgery')
        .map((c) => c.id)
        .sort(),
    ).toEqual(seen.sort());
  });
  it('给错了不伤人（门诊常识 4）：没有一样伤人的；每一对至少一样"更怪"的样子', () => {
    expect(CASES.every((c) => !c.harm?.length)).toBe(true);
    expect(CURES.every((c) => !c.risky)).toBe(true);
    const pairs = new Map<string, number>();
    for (const c of CASES) pairs.set(c.complaint, (pairs.get(c.complaint) ?? 0) + Object.keys(c.worse ?? {}).length);
    expect([...pairs.values()].every((n) => n >= 1)).toBe(true);
  });
});

describe('门诊 房间没建时能来哪些病', () => {
  it('什么都没建：十个都能来（复杂的有开局的保守治法：耳塞、饼干、拍套、拍背）', () => {
    expect(plannable(CASES, baseAvail()).length).toBe(10);
    for (const c of CASES.filter((x) => x.complex))
      expect(
        rightCures(c).some((x) => baseAvail().cures.includes(x)),
        c.id,
      ).toBe(true);
  });
  it('简单的要分得开：要 X 光才分得开的简单病，影像室建了才来', () => {
    const t = [
      C('x1', 'X', { xray: 'x1' }, { quick: 'cookie' }),
      C('x2', 'X', { xray: 'x2' }, { quick: 'plugs' }),
      C('y1', 'Y', { talk: 'y1' }, { quick: 'mask' }),
      C('y2', 'Y', { talk: 'y2' }, { quick: 'pat', complex: true }),
    ];
    expect(plannable(t, baseAvail()).map((c) => c.id)).toEqual(['y1', 'y2']);
    expect(plannable(t, availWith(['xray'])).map((c) => c.id)).toEqual(['x1', 'x2', 'y1', 'y2']);
  });
  it('复杂的只要有一样现在能用的保守治法就来（只能手术的复杂病要等手术室也不来：它得有保守的）', () => {
    const t = [
      C('s1', 'S', { talk: 'a' }, { root: 'surgery', complex: true }),
      C('s2', 'S', { talk: 'b' }, { quick: 'quiet', complex: true }),
    ];
    expect(plannable(t, baseAvail())).toEqual([]);
    expect(plannable(t, availWith(['surgery'])).map((c) => c.id)).toEqual([]);
    expect(plannable(t, availWith(['quiet'])).map((c) => c.id)).toEqual(['s2']);
  });
  it('按查到的还剩几种：对话 + 看留下陷阱那一对；再推近 / 去一间房就剩一种', () => {
    const ref = CASES.find((c) => c.id === 'referee') as CaseCore;
    expect(
      candidatesIn(CASES, ref, WALK_FREE)
        .map((c) => c.id)
        .sort(),
    ).toEqual(['hawkeye', 'referee']);
    expect(candidatesIn(CASES, ref, [...WALK_FREE, 'zoom']).length).toBe(1);
    expect(candidatesIn(CASES, ref, [...WALK_FREE, 'video']).length).toBe(1);
    expect(candidatesIn(CASES, ref, [...WALK_FREE, 'check']).length).toBe(2);
    expect(candidatesIn(CASES, ref, PROBE_IDS).length).toBe(1);
  });
});
