import re
p='apps/sandbox/src/clubsite/game/s6-cases.ts'
s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert a in s, a[:70]
    s=s.replace(a,b,cnt)
a=s.index("// 设计（docs/lab")
b=s.index("\n\n/** 症状")
s=s[:a]+"""// 设计（docs/lab/2026-11-26-stier/clinic.md，第 3 版）：同一个症状几种原因，每种原因一个对的方子。三种查法（问、看拍子、看挥拍）
// 单看一样永远分不全；"问 + 看拍子"（不用走）每个症状里都剩一对分不开的（一半多的病例要蒙），"看拍子 + 看挥拍"（要走一趟）一定分得出来
// （单测守着）。陷阱：真伤了的人拍子和"线太紧"的一模一样、问出来也一样，只有看他挥拍才分得开。
// 每个病例带一条"经验"（lesson）：见分晓以后特奥多拉 / 戴尔说的一句，记在穿线台的本子上（S6 的状态里），玩家下次凭它判断。"""+s[b:]
rep("export type AskClue = 'week' | 'month' | 'recent' | 'always' | 'sudden' | 'while' | 'practice' | 'fresh';","export type AskClue = 'week' | 'month' | 'recent' | 'sudden' | 'while' | 'practice' | 'fresh';")
rep("""  cause: string;
}""","""  cause: string;
  /** 经验（≤ 14 字，见分晓以后记在本子上）：看到什么 → 多半是什么 */
  lesson: string;
}""")
lessons={
'elbow-tight':'线紧又甩手腕，降磅',
'elbow-grip':'指节发白，多半握把小',
'elbow-wrist':'线不紧还甩腕，是动作',
'elbow-hurt':'指节发白线又紧，是伤',
'long-dead':'线松起毛，球就飘',
'long-soft':'拍头快配软线，压不住',
'long-open':'线没毛病还飘，是动作',
'buzz-damp':'挥得顺、避震器没了',
'buzz-dead':'硬线旧了，又硬又震',
'buzz-frame':'擦框的人换什么都震',
'snap-spin':'断在中间，是磨断的',
'snap-tight':'拍头快线又紧，边上崩',
'snap-frame':'擦框的人线断在边上',
}
for k,v in lessons.items():
    m=re.search(r"(id: '%s',.*?cause: '[^']*',)"%k, s, re.S)
    assert m,k
    s=s.replace(m.group(1), m.group(1)+"\n    lesson: '%s',"%v,1)
def setask(cid,new):
    global s
    m=re.search(r"(id: '%s',.*?ask: ')[a-z]+'"%cid, s, re.S)
    assert m
    s=s[:m.end(1)]+new+"'"+s[m.end():]
setask('elbow-hurt','week')
setask('long-dead','while')
setask('long-open','recent')
setask('buzz-frame','sudden')
setask('snap-frame','fresh')
open(p,'w').write(s)

# ── s6-clinic.ts ──
p='apps/sandbox/src/clubsite/game/s6-clinic.ts'
s=open(p).read()
rep("""  /** 看过几次拍子（前几次特奥多拉会帮着点一句） */
  looks: number;""","""  /** 看过几次拍子 */
  looks: number;
  /** 攒下的经验（病例 id，按学到的先后）：穿线台的本子上看得到 */
  lessons: string[];""")
rep("    looks: 0,\n","    looks: 0,\n    lessons: [],\n")
rep("""/** 前几次看拍子特奥多拉帮着点一句 */
export const TEACH_LOOKS = 3;
""","")
rep("""// ── 时间 ──""","""/** 见分晓以后学到一条经验（学过的不重复记）→ 事件 s6/lesson { case, from } */
function learn(g: Game, s: S6State, c: CaseDef, from: 'teodora' | 'dale') {
  if (s.lessons.includes(c.id)) return;
  s.lessons.push(c.id);
  g.emit({ f: 's6', type: 'lesson', data: { case: c.id, from } });
}
/** 本子上的经验（新的在前） */
export function lessons(g: Game): CaseDef[] {
  return [...st(g).lessons].reverse().map((id) => CASE_BY_ID[id]).filter((c): c is CaseDef => !!c);
}

// ── 时间 ──""")
rep("""      g.emit({ f: 's6', type: 'dale', data: { who: o.who, case: o.case } });
""","""      g.emit({ f: 's6', type: 'dale', data: { who: o.who, case: o.case } });
      learn(g, s, c, 'dale');
""")
rep("""      g.emit({ f: 's6', type: 'better', data: { who: o.who, case: o.case, favor } });
""","""      g.emit({ f: 's6', type: 'better', data: { who: o.who, case: o.case, favor } });
      learn(g, s, c, 'teodora');
""")
rep("""    const gossip = gossipOf(o.who);
""","""    const gossip = gossipOf(o.who);
    learn(g, s, c, 'teodora');
""")
rep("s6/tier { tier }、","s6/tier { tier }、s6/lesson { case, from }（学到一条经验）、")
open(p,'w').write(s)
