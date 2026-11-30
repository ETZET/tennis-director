// 近景人像的"线索全集"：每种线索一位（不同的人），给 portraitshot.mjs 的列表。
//   node docs/lab/2026-11-26-stier/tools/portrait-set.mjs [all|blind]  → 打印 JSON
// blind = 盲测那一套（不带名牌、不带字；名字只是编号）。
const R = (o = {}) => ({ str: 'poly', wear: 'new', grip: 'ok', damp: true, frame: 'ok', ...o });
export const SET = [
  ['01-rub', { who: 'harold', clues: ['rub'], racket: R() }],
  ['02-knuckle', { who: 'hector', clues: ['knuckle'], racket: R() }],
  ['03-sleeve', { who: 'carmen', clues: ['sleeve'], racket: R() }],
  ['04-tape', { who: 'veronica', clues: ['tape'], racket: R() }],
  ['05-wrap', { who: 'marcus', clues: ['wrap'], racket: R() }],
  ['06-red', { who: 'hal', clues: ['red'], racket: R() }],
  ['07-sweat', { who: 'raj', clues: ['sweat'], racket: R() }],
  ['08-limp', { who: 'al', clues: ['limp'], racket: R() }],
  ['09-cramp', { who: 'brianna', clues: ['cramp', 'sweat'], racket: R() }],
  ['10-shake', { who: 'danny', clues: ['shake'], racket: R({ damp: false }) }],
  ['11-fray', { who: 'tina', clues: ['show'], racket: R({ str: 'multi', wear: 'fray' }) }],
  ['12-snap', { who: 'bernice', clues: ['show'], racket: R({ wear: 'snapMid' }) }],
  ['13-wet', { who: 'omar', clues: ['wet'] }],
  ['14-bottle', { who: 'hannah', clues: ['bottle'] }],
  ['15-bag', { who: 'curtis', clues: ['bag'] }],
  ['16-case', { who: 'linh', clues: ['case'], big: true }],
  ['17-carryon', { who: 'patrick', clues: ['case'] }],
  ['18-kid', { who: 'midge', clues: ['kid'] }],
  ['19-pal', { who: 'june', clues: ['pal'], racket: R({ color: 'teal' }) }],
  ['20-search', { who: 'deb', clues: ['search'] }],
  ['21-shoes', { who: 'owen', clues: ['shoes'] }],
];
const mode = process.argv[2] ?? 'all';
if (mode === 'blind') console.log(JSON.stringify(SET.map(([, o], i) => [`blind/${String(i + 1).padStart(2, '0')}`, o])));
else if (mode === 'turn')
  console.log(
    JSON.stringify(
      SET.flatMap(([n, o]) => [
        [`turn/${n}-45`, { ...o, yaw: 0.785, wait: 1200 }],
        [`turn/${n}-90`, { ...o, yaw: 1.571, wait: 1200 }],
        [`turn/${n}-180`, { ...o, yaw: 3.142, wait: 1200 }],
      ]),
    ),
  );
else console.log(JSON.stringify(SET));
