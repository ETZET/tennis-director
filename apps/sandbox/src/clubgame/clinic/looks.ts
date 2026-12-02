// 病例 → 看得见的东西（CASES，第 2 波）：全身像上的线索、推近哪一处、拍子的怪样子、X 光片上画什么、手术里取什么、后院那一课歪哪个关节、
// 给错了以后复诊时他的样子。纯层（clubsite/game/clinic-cases.ts）只给事实键；这里把键换成画面，INTEG 接线时从这里拿参数：
//
//   portraitFor(caseId, { worse? })  → { clues, racket, expr? }   全身像 / 递东西那一幕（portraitOf 的参数；clinicClues 换成读这个）
//   zoomFor(caseId)                  → SpotId                      推近能看清的那一处（截图、盲测、教程用；玩家自己点）
//   xrayFor(caseId)                  → { kv, body }                xrayStage 的参数（多出来的东西才画；别的是空片子）
//   surgeryFor(caseId)               → { things, hard } | null     surgeryStage 的参数（只有卡了东西的三个）
//   lessonFor(caseId)                → { fault } | null            lessonStage 的参数（后院根治的那几个）
//   URGENT_LOOK                      → 急的"纸片人"
//
// 怎么画、盲测结果在 docs/lab/2026-12-01-clinic-demo/cases-art.md。只演、不碰模拟（第 0 条：画面上不写是什么病）。
import { CASE_BY_ID, type RacketFacts } from '../../clubsite/game/clinic';
import type { Clue, Expr, RacketLook, SpotId } from '../../clubsite/portrait';
import { bouncyBallMesh, meetingFolkMesh, refereeChairMesh } from './props';
import type { Joint } from './stage-lesson';
import type { SurgeryThing } from './stage-surgery';
import type { XrayBody, XrayRegion } from './stage-xray';

export interface CaseLook {
  /** 全身像上的线索（一对共用的那一样在前） */
  clues: readonly Clue[];
  /** 推近能看清的那一处 */
  zoom: SpotId;
  /** 表情（不给 = 按线索挑） */
  expr?: Expr;
}

/**
 * 十个病例的样子（键 = 病例 id）。第 2 轮（用户定"混着来"）：
 *   - 复杂的病和它那一对里的简单邻居，全身像上一模一样（只画这一对共有的样子）；
 *   - 出界、画圈两对的区别是"推近才有的"线索（ladder、checker、spinEyes、bump：clubsite/portrait/odd.ts 里镜头推近才画），
 *   - 冒烟、粘手两对推近也一样（zoom 是没东西的那一处），要去房间：查拍子（烤焦 / 滴蜜 / 哭）、后院、X 光；
 *   - 瘫那一对（两个都简单）线索留在全身像上，一眼读得出。
 */
export const LOOKS: Readonly<Record<string, CaseLook>> = {
  // 第一对：头顶冒烟（推近也一样，要去房间）
  overheat: { clues: ['smoke'], zoom: 'hand' },
  meeting: { clues: ['smoke'], zoom: 'ear' },
  // 第二对：老听见"出界"（全身一样：歪头听；推近右耳 = 梯子 / 推近脸 = 格子眼）
  referee: { clues: ['listen', 'ladder'], zoom: 'ear' },
  hawkeye: { clues: ['listen', 'checker'], zoom: 'face' },
  // 第三对：拍子放不下来（推近也一样，要去房间：拍子有点像主人，查拍子才看得见滴蜜 / 在哭）
  honey: { clues: ['stuck'], zoom: 'hand' },
  clingy: { clues: ['stuck'], zoom: 'racket' },
  // 第四对：右胳膊停不下来地画圈（推近脸 = 眼睛在转 / 推近手肘 = 一颗网球顶出来）
  topspin: { clues: ['circle', 'spinEyes'], zoom: 'face' },
  elbowball: { clues: ['circle', 'bump'], zoom: 'elbow' },
  // 第五对：打两局就瘫（两个都简单：全身像一眼读得出）
  fuzz: { clues: ['slump', 'fuzzRash'], zoom: 'face' },
  battery: { clues: ['slump', 'battery'], zoom: 'chest' },
};

/** 急的：被发球砸扁的纸片人（卷成一卷） */
export const URGENT_LOOK: CaseLook = { clues: ['flat'], zoom: 'chest', expr: 'blank' };

/**
 * 给错了以后他回来复诊的样子（纯层病例表的 worse 键 → 线索）：门诊常识 4"给错了不伤人，只会更怪"。
 * 原来的样子还在（加在上面）；glued（拍子粘上了总监的手）是那一幕里的事，人身上照旧
 */
export const WORSE_LOOK: Readonly<Record<string, { clues: readonly Clue[]; expr?: Expr }>> = {
  kettle: { clues: ['kettle', 'hotHand'] },
  cloud: { clues: ['smoke', 'earChat', 'cloud'], expr: 'cross' },
  refShades: { clues: ['listen', 'refShades'] },
  empty: { clues: ['listen', 'checker'], expr: 'blank' },
  frozen: { clues: ['stuck', 'frozen'], expr: 'blank' },
  glued: { clues: ['stuck'], expr: 'cross' },
  float: { clues: ['circle', 'spinEyes', 'float'] },
  propeller: { clues: ['propeller', 'bump'] },
  fluffFloor: { clues: ['slump', 'fuzzRash', 'fluffFloor'] },
  puddle: { clues: ['slump', 'battery'], expr: 'tired' },
};

/** 他手里那把拍子（病例的拍子；拍子有点像主人：烤焦 / 滴蜜 / 在哭 / 全是绒毛） */
export const racketLookOf = (f: RacketFacts): RacketLook => ({ ...f });
/**
 * 全身像里拍子上看得见的怪样子：第 2 轮起一样都没有。烤焦、滴蜜、在哭、绒毛都是查拍子（穿线间）才查得到的事实
 * （拍子有点像主人：门诊常识 2）——全身像里他手里那把是普通的，不然冒烟、粘手两对光看全身就分开了
 */
const LOOK_ODD: readonly string[] = [];

/**
 * 又犯了回来的人身上"用坏了的东西"（ART-3）：键 = 纯层 CureDef.worn（wornOf(cure)；事件 return / arrive / queue 和 Visit 的 worn），
 * 值 = 全身像上的线索（clubsite/portrait/odd.ts 的 WORN_CLUES，怎么画见那里）。保守治法各一样，根治没做成回来的也有。
 * 给对了的反应不缩它（病消下去，用坏的东西还在身上）。
 */
export const worn: Readonly<Record<string, Clue>> = {
  'icecover-puddle': 'worn-icecover-puddle',
  'icepack-soft': 'worn-icepack-soft',
  'lemon-cup': 'worn-lemon-cup',
  'plugs-wet': 'worn-plugs-wet',
  'quiet-tag': 'worn-quiet-tag',
  'cookie-crumbs': 'worn-cookie-crumbs',
  'cookie-bag': 'worn-cookie-bag',
  'shades-cracked': 'worn-shades-cracked',
  'cover-flat': 'worn-cover-flat',
  'top-stuck': 'worn-top-stuck',
  'pat-handprint': 'worn-pat-handprint',
  'mask-fuzzed': 'worn-mask-fuzzed',
  'banana-peel': 'worn-banana-peel',
  'foil-peel': 'worn-foil-peel',
  'grip-peel': 'worn-grip-peel',
  'lesson-note': 'worn-lesson-note',
  'phone-cheek': 'worn-phone-cheek',
  'bandage-loose': 'worn-bandage-loose',
};

/**
 * 全身像的参数（portraitOf(ctx, who, …)）：线索、拍子、表情。worse = 复诊时上回给错了的那样（纯层 comeback 事件的 data.worse）；
 * worn = 又犯了回来时上回那一样用坏了的样子（纯层 return / arrive 事件、Visit 的 worn 键，见上面的 worn 表）。
 * 不认得的病例 = 空线索（普通的人）；不认得的 worn 键 = 不画
 */
export function portraitFor(
  caseId: string,
  o: { worse?: string | null; worn?: string | null; racket?: RacketFacts } = {},
): { clues: Clue[]; racket: RacketLook | null; expr?: Expr } {
  const c = CASE_BY_ID[caseId];
  const look = LOOKS[caseId];
  const w = o.worse ? WORSE_LOOK[o.worse] : undefined;
  const wc = o.worn ? worn[o.worn] : undefined;
  const clues = [...new Set([...(w?.clues ?? look?.clues ?? []), ...(wc ? [wc] : [])])];
  const f = o.racket ?? c?.racket;
  const r = f ? racketLookOf(f) : null;
  if (r?.odd && !LOOK_ODD.includes(r.odd)) r.odd = undefined;
  return { clues, racket: r, expr: w?.expr ?? look?.expr };
}

/** 推近能看清的那一处 */
export function zoomFor(caseId: string): SpotId {
  return LOOKS[caseId]?.zoom ?? 'hand';
}

// ── X 光片（stage-xray 的 XrayBody：身体图 200 × 420，他的右边在图的左边；多出来的东西比骨头还亮） ──

const WHITE = '#ffffff';
const GLOW = '#d8f4ff';
const CAVITY = '#22324a';

/** 片子上的一块"空腔"（比骨头暗：亮的东西放在里面才看得出来） */
function cavity(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = CAVITY;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

/** 一个小人（头 + 身子 + 胳膊腿），站着；arm = 胳膊扬起来多少（吵架）。先描一圈暗边，再画亮的 */
function tinyFolk(g: CanvasRenderingContext2D, x: number, y: number, s: number, arm: number) {
  const draw = (c: string, w: number) => {
    g.fillStyle = c;
    g.strokeStyle = c;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.arc(x, y - 6 * s, 2.4 * s + w / 2, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 3.2 * s + w;
    g.beginPath();
    g.moveTo(x, y - 3.4 * s);
    g.lineTo(x, y + 1.2 * s);
    g.stroke();
    g.lineWidth = 1.3 * s + w;
    g.beginPath();
    g.moveTo(x - 1.2 * s, y - 2.6 * s);
    g.lineTo(x - 4 * s, y - 2.6 * s - arm * s);
    g.moveTo(x + 1.2 * s, y - 2.6 * s);
    g.lineTo(x + 4 * s, y - 1.6 * s + arm * 0.3 * s);
    g.moveTo(x - 0.8 * s, y + 1.4 * s);
    g.lineTo(x - 1.3 * s, y + 4.8 * s);
    g.moveTo(x + 0.8 * s, y + 1.4 * s);
    g.lineTo(x + 1.3 * s, y + 4.8 * s);
    g.stroke();
  };
  draw(CAVITY, 1.6);
  draw(WHITE, 0);
}

/** 脑袋里三个小人围着一张小桌子开会（桌上一张纸；两个在吵：胳膊扬起来，头上一道锯齿） */
function drawMeeting(g: CanvasRenderingContext2D, at: (r: XrayRegion) => [number, number]) {
  const [hx, hy] = at('head');
  const tx = hx;
  const ty = hy - 12;
  // 脑袋顶上一块空腔（眼眶上面），开会就在这里
  cavity(g, tx, ty - 2, 24, 12);
  // 桌子：椭圆桌面 + 一条腿
  g.fillStyle = GLOW;
  g.beginPath();
  g.ellipse(tx, ty + 2, 7, 2.4, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(tx - 0.8, ty + 2, 1.6, 5);
  g.fillStyle = CAVITY;
  g.fillRect(tx - 2.5, ty + 0.8, 4, 1.4);
  tinyFolk(g, tx - 12, ty + 3, 1.25, 3.5);
  tinyFolk(g, tx + 12, ty + 3, 1.25, 3.5);
  tinyFolk(g, tx, ty - 3, 0.95, 0.5);
  // 吵架的锯齿（两个吵的头上）
  g.strokeStyle = WHITE;
  g.lineWidth = 1;
  for (const sx of [-1, 1]) {
    const x0 = tx + sx * 13;
    g.beginPath();
    g.moveTo(x0 - 3, ty - 9);
    g.lineTo(x0 - 1, ty - 12);
    g.lineTo(x0 + 1, ty - 9);
    g.lineTo(x0 + 3, ty - 12);
    g.stroke();
  }
}

/** 耳道里一把迷你裁判高椅（两条长腿 + 横档 = 梯子，顶上一个座位），上面坐着一个小人 */
function drawReferee(g: CanvasRenderingContext2D, at: (r: XrayRegion) => [number, number]) {
  const [hx, hy] = at('head');
  // 他的右耳在图的左边：耳道是头左边缘往里的一条暗道
  const x = hx - 19;
  const y = hy + 19;
  cavity(g, x, y - 12, 9, 19);
  const line = (pts: [number, number][], w: number) => {
    g.beginPath();
    for (const [i, [a, b]] of pts.entries()) {
      if (i) g.lineTo(x + a, y + b);
      else g.moveTo(x + a, y + b);
    }
    g.lineWidth = w;
    g.stroke();
  };
  g.strokeStyle = WHITE;
  g.fillStyle = WHITE;
  g.lineCap = 'round';
  // 两条长腿 + 横档
  line(
    [
      [-4, 0],
      [-2, -16],
    ],
    1.6,
  );
  line(
    [
      [4, 0],
      [2, -16],
    ],
    1.6,
  );
  for (let i = 1; i <= 3; i++)
    line(
      [
        [-3.6 + i * 0.5, -i * 4],
        [3.6 - i * 0.5, -i * 4],
      ],
      1.1,
    );
  // 座位 + 椅背
  g.fillRect(x - 4, y - 18, 8, 2.2);
  g.fillRect(x + 2.6, y - 25, 1.8, 7.5);
  // 坐着的小人（举着一只手喊）
  tinyFolk(g, x - 0.5, y - 22, 1, 4);
  // 喊的那一声（三道短线）
  g.strokeStyle = GLOW;
  for (const [a, b] of [
    [-7, -32],
    [-8.5, -29],
    [-7.5, -26],
  ])
    line(
      [
        [a, b],
        [a - 2.5, b - 0.6],
      ],
      0.9,
    );
}

/** 肘里一颗网球，还在弹（一颗亮的 + 两颗淡的残影 + 两边弹的弧线；外面一圈暗边，和骨头分得开） */
function drawBall(g: CanvasRenderingContext2D, at: (r: XrayRegion) => [number, number]) {
  const [ex, ey] = at('elbow');
  const x = ex + 1;
  const y = ey + 2;
  for (const [dy, a] of [
    [-11, 0.22],
    [-5.5, 0.4],
  ] as const) {
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath();
    g.arc(x, y + dy, 6.5, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = CAVITY;
  g.beginPath();
  g.arc(x, y, 9.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = WHITE;
  g.beginPath();
  g.ellipse(x, y, 7.5, 7, 0, 0, Math.PI * 2);
  g.fill();
  // 网球的两道弯缝
  g.strokeStyle = '#6f88a0';
  g.lineWidth = 1.3;
  g.beginPath();
  g.arc(x - 8.5, y, 6.5, -0.75, 0.75);
  g.stroke();
  g.beginPath();
  g.arc(x + 8.5, y, 6.5, Math.PI - 0.75, Math.PI + 0.75);
  g.stroke();
  // 弹：底下一道地线 + 两边的动感弧
  g.strokeStyle = GLOW;
  g.lineWidth = 1.1;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + s * 12, y - 6);
    g.lineTo(x + s * 13, y - 1);
    g.moveTo(x + s * 14.5, y - 8);
    g.lineTo(x + s * 15.5, y - 2);
    g.stroke();
  }
}

/** 合适的电压（千伏）：每个病例差一点（表上不写；照过头他喊疼） */
const KV: Readonly<Record<string, [number, number]>> = {
  overheat: [64, 90],
  meeting: [76, 102],
  referee: [74, 98],
  hawkeye: [70, 96],
  honey: [68, 94],
  clingy: [72, 98],
  topspin: [70, 94],
  elbowball: [72, 98],
  fuzz: [66, 92],
  battery: [74, 100],
};
const BODY: Readonly<Record<string, XrayBody>> = {
  meeting: { draw: drawMeeting },
  referee: { draw: drawReferee },
  elbowball: { draw: drawBall },
};

/** X 光那一幕的参数：多出来的东西才画（开会的小人、耳道里的小裁判、肘里的球）；别的是空片子（鹰眼焦虑开刀的陷阱） */
export function xrayFor(caseId: string): { kv: [number, number]; body: XrayBody } {
  return { kv: KV[caseId] ?? [70, 100], body: BODY[caseId] ?? {} };
}

/** 片子上那样东西在哪一处（对准哪儿才拍得到；空片子 = null） */
export const XRAY_SPOT: Readonly<Record<string, XrayRegion>> = { meeting: 'head', referee: 'head', elbowball: 'elbow' };

// ── 手术里取的东西（stage-surgery 的 SurgeryThing：约 4～7 厘米；会动的挂 userData.update） ──

const SURGERY: Readonly<Record<string, { things: SurgeryThing[]; hard: number }>> = {
  // 多的两个小人夹出来，只留一个
  meeting: {
    things: [{ make: (ctx) => meetingFolkMesh(ctx, 0) }, { make: (ctx) => meetingFolkMesh(ctx, 1) }],
    hard: 0.5,
  },
  // 小裁判连椅子请出来（他会挣扎）
  referee: { things: [{ make: (ctx) => refereeChairMesh(ctx) }], hard: 0.6 },
  // 跟着它弹的节奏夹出来
  elbowball: { things: [{ make: (ctx) => bouncyBallMesh(ctx) }], hard: 0.45 },
};
/** 手术那一幕的参数（不是卡了东西的 = null：开了也是空的） */
export function surgeryFor(caseId: string): { things: SurgeryThing[]; hard: number } | null {
  return SURGERY[caseId] ?? null;
}

// ── 后院那一课（stage-lesson 的 fault：哪个关节歪、击球那一下比标准挪了多少米 [右, 上]） ──

const LESSON: Readonly<Record<string, { joint: Joint; off: [number, number] }>> = {
  // 发球过热：抛球太高、手举过头（改：放低）
  overheat: { joint: 'wrist', off: [0.04, 0.2] },
  // 鹰眼焦虑：一直扭头看线（"不看线"：髋拧回来）
  hawkeye: { joint: 'hip', off: [0.12, 0.02] },
  // 拍子认主：分手谈话——腕攥死了不肯松（慢放里一根根松开）
  clingy: { joint: 'wrist', off: [-0.1, -0.16] },
  // 上旋过量：刷得太狠，腕翻得太高
  topspin: { joint: 'wrist', off: [0.06, 0.18] },
  // 新球过敏：脱敏——一闻绒毛腿就软（膝弯得太低）
  fuzz: { joint: 'knee', off: [0.06, -0.1] },
};
/** 后院那一课的参数（根治是后院上课的才有） */
export function lessonFor(caseId: string): { fault: { joint: Joint; off: [number, number] } } | null {
  const f = LESSON[caseId];
  return f ? { fault: f } : null;
}
