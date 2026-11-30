// 推近（ZOOM-CLUES）的截图列表，给 portraitshot.mjs：
//   node docs/lab/2026-11-26-stier/tools/zoom-set.mjs [try|blind|plain]  → 打印 JSON
//   try   = 几种难读的线索 + 没问题的人，各推到那一处（调画法用）
//   blind = 盲测第 4 轮：每种线索两张（全身 + 推到那一处），名字只是编号；另加几张没问题的人的推近（看会不会误报）
//   plain = 一个没问题的人，每一处都推一遍（正常样子的对照）
// 盲测的答案表在 zoom-key.json（同一个列表的顺序，评判子代理看不到）。
import { writeFileSync } from 'node:fs';

const R = (o = {}) => ({ str: 'poly', wear: 'new', grip: 'ok', damp: true, frame: 'ok', ...o });
const Z = { hints: false, wait: 1400 };
/** [名字, 线索, 推到哪, 人像参数] */
export const CLUES = [
  ['rub', '揉手肘（肘疼：网球肘）', 'elbow', { who: 'harold', clues: ['rub'], racket: R() }],
  ['knuckle', '攥拍攥得指节发白（握太紧）', 'hand', { who: 'hector', clues: ['knuckle'], racket: R() }],
  ['sleeve', '戴着护肘', 'elbow', { who: 'carmen', clues: ['sleeve'], racket: R() }],
  ['tape', '前臂贴着肌贴', 'elbow', { who: 'veronica', clues: ['tape'], racket: R() }],
  ['wrap', '手腕绑着绷带', 'hand', { who: 'marcus', clues: ['wrap'], racket: R() }],
  ['red', '晒伤 / 中暑', 'hand', { who: 'hal', clues: ['red'], racket: R() }],
  ['sweat', '大汗', 'back', { who: 'raj', clues: ['sweat'], racket: R(), yaw: Math.PI }],
  ['limp', '一瘸一拐（腿 / 脚踝伤）', 'knee', { who: 'al', clues: ['limp'], racket: R() }],
  ['cramp', '抽筋（小腿）', 'knee', { who: 'brianna', clues: ['cramp', 'sweat'], racket: R() }],
  ['shake', '拍子震手（没避震器）', 'racket', { who: 'danny', clues: ['shake'], racket: R({ damp: false }) }],
  ['fray', '拍线起毛', 'racket', { who: 'tina', clues: ['show'], racket: R({ str: 'multi', wear: 'fray' }) }],
  ['snap', '断了一根线', 'racket', { who: 'bernice', clues: ['show'], racket: R({ wear: 'snapMid' }) }],
  ['wet', '一身湿要毛巾', 'hand', { who: 'omar', clues: ['wet'] }],
  ['bottle', '渴了要水', 'hand', { who: 'hannah', clues: ['bottle'] }],
  ['bag', '背着拍包来签到', 'back', { who: 'curtis', clues: ['bag'], yaw: Math.PI }],
  ['case', '拖着大箱子要寄存', 'hand', { who: 'linh', clues: ['case'], big: true }],
  ['kid', '带孩子订儿童场', 'hand', { who: 'midge', clues: ['kid'] }],
  ['pal', '带球友订场', 'hand', { who: 'june', clues: ['pal'], racket: R({ color: 'teal' }) }],
  ['search', '丢了东西（翻裤兜找）', 'pocket', { who: 'deb', clues: ['search'] }],
  ['shoes', '球鞋左右穿反了', 'feet', { who: 'owen', clues: ['shoes'] }],
];
/** 没问题的人（误报用）：[名字, 推到哪, 人像参数] */
export const PLAIN = [
  ['plain-a', 'hand', { who: 'june', clues: [], racket: R() }],
  ['plain-b', 'elbow', { who: 'marcus', clues: [], racket: R() }],
  ['plain-c', 'feet', { who: 'hal', clues: [], racket: R() }],
  ['plain-d', 'pocket', { who: 'omar', clues: [] }],
  ['plain-e', 'knee', { who: 'carmen', clues: [], racket: R() }],
  ['plain-f', 'racket', { who: 'tina', clues: [], racket: R() }],
];

const mode = process.argv[2] ?? 'try';
let out = [];
if (mode === 'try') {
  for (const [n, , at, o] of CLUES) out.push([`try/${n}-${at}`, { ...o, ...Z, zoom: at }]);
  for (const [n, at, o] of PLAIN) out.push([`try/${n}-${at}`, { ...o, ...Z, zoom: at }]);
} else if (mode === 'pick') {
  // pick rub,knuckle → 只截这几种（推近 + 全身带放大镜点）
  const names = (process.argv[3] ?? '').split(',');
  for (const [n, , at, o] of CLUES.filter(([n]) => names.includes(n))) {
    out.push([`pick/${n}-${at}`, { ...o, ...Z, zoom: at }]);
    out.push([`pick/${n}-full`, { ...o, wait: 1400 }]);
  }
} else if (mode === 'plain') {
  for (const at of ['hand', 'elbow', 'knee', 'feet', 'pocket', 'racket'])
    out.push([`plain/${at}`, { who: 'june', clues: [], racket: R(), ...Z, zoom: at }]);
  out.push(['plain/back', { who: 'june', clues: [], racket: R(), ...Z, zoom: 'back', yaw: Math.PI }]);
} else if (mode === 'blind') {
  // 打乱顺序（固定种子），编号 01..；每个编号两张：a 全身、b 推近
  const items = [
    ...CLUES.map(([n, what, at, o]) => ({ key: n, what, at, o })),
    ...PLAIN.map(([n, at, o]) => ({ key: n, what: '没问题', at, o })),
  ];
  let seed = Number(process.env.SEED ?? 7);
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  const key = [];
  items.forEach((it, i) => {
    const id = String(i + 1).padStart(2, '0');
    out.push([`blind/${id}a`, { ...it.o, yaw: undefined, hints: false, wait: 1200 }]);
    out.push([`blind/${id}b`, { ...it.o, ...Z, zoom: it.at }]);
    key.push({ id, key: it.key, what: it.what, at: it.at });
  });
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(key, null, 1));
} else {
  out = CLUES.map(([n, , at, o]) => [n, { ...o, ...Z, zoom: at }]);
}
console.log(JSON.stringify(out));
