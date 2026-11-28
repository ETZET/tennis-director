// S5 场地巡查的像素图标（clubsite/hud/icons.ts 的画法和颜色键；registerIcons 登记，查图标一律 iconSpriteOf）。
// 大图标（卡片的行、转盘）≤ 18×18；头顶的小标记（m-*）≤ 9×9，画的时候加奶油贴纸边。

import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import type { CastPerson } from '../../clubsite/cast/types';
import type { Violation } from '../../clubsite/game/s5-patrol';
import { iconSpriteOf, registerIcons, iconRows as S } from '../../clubsite/hud/icons';

registerIcons(
  {
    /** 巡查平板：深蓝外壳、浅蓝屏、几行字、一个红点一个绿点 */
    's5-tablet': S(
      '.nnnnnnnnnnnn.',
      'nnnnnnnnnnnnnn',
      'nnAAAAAAAAAAnn',
      'nnAWWWWWWWWann',
      'nnAaaaaaaaaann',
      'nnAWWWWWaaaann',
      'nnAaaaaaaaaann',
      'nnAWWWaaaaaann',
      'nnAaaaaaaaaann',
      'nnARRaaaaPPann',
      'nnAaaaaaaaaann',
      'nnaaaaaaaaaann',
      'nnnnnnSSnnnnnn',
      '.nnnnnnnnnnnn.',
    ),
    /** 没订场：日历上一个红叉 */
    's5-nobook': S(
      '..S.......S...',
      '.rSrrrrrrrSrr.',
      '.rrrrrrrrrrrr.',
      '.WWWWWWWWWWWW.',
      '.WWRRWWWWRRWw.',
      '.WWWRRWWRRWWw.',
      '.WWWWRRRRWWWw.',
      '.WWWWWRRWWWWw.',
      '.WWWWRRRRWWWw.',
      '.WWWRRWWRRWWw.',
      '.WWRRWWWWRRWw.',
      '.WWWWWWWWWWWw.',
      '.wwwwwwwwwwww.',
    ),
    /** 订了场：日历上一个勾 */
    's5-booked': S(
      '..S.......S...',
      '.bSbbbbbbbSbb.',
      '.bbbbbbbbbbbb.',
      '.WWWWWWWWWWWW.',
      '.WWWWWWWWWPPw.',
      '.WWWWWWWWPPWw.',
      '.WWWWWWWPPWWw.',
      '.WPPWWWPPWWWw.',
      '.WWPPWPPWWWWw.',
      '.WWWPPPWWWWWw.',
      '.WWWWPWWWWWWw.',
      '.WWWWWWWWWWWw.',
      '.wwwwwwwwwwww.',
    ),
    /** 客人没登记：一个会员 + 一个灰色的人 */
    's5-guest': S(
      '...ttt......sss..',
      '..ttttt....sssss.',
      '..FFFFF....SSSSS.',
      '..FKFKF....SdSdS.',
      '..FFFFF....SSSSS.',
      '...FFF......SSS..',
      '.BBBBBBB..SSSSSSS',
      'BBBBBBBBBSSSSSSSS',
      'BBBBBBBBBSSSSSSSS',
      'bbbbbbbbbssssssss',
    ),
    /** 超时：钟，红色的分针走过了头 */
    's5-overtime': S(
      '....WWWWW....',
      '..WWWWWWWWW..',
      '.WWWWWKWWWWw.',
      '.WWWWWKWWWWw.',
      'WWWWWWKWWWWWw',
      'WWWWWWKWWWWWw',
      'WWWWWWKRRRRWw',
      'WWWWWWWWWWWWw',
      'WWWWWWWWWWWWw',
      '.WWWWWWWWWWw.',
      '.wWWWWWWWWww.',
      '..wwwwwwwww..',
      '....wwwww....',
    ),
    /** 鞋：白鞋面、黑鞋底 */
    's5-shoes': S(
      '......ZZZZ......',
      '.....ZZzZZZ.....',
      '....ZZZZZZZZ....',
      '..ZZZZZZZZZZZZ..',
      '.ZZZZZZZZZZZZZZz',
      'ZZZZZZZZZZZZZZZz',
      'zzzzzzzzzzzzzzzz',
      'kkkkkkkkkkkkkkkk',
    ),
    /** 会籍过期：会员卡上一道红杠 */
    's5-expired': S(
      'bbbbbbbbbbbbbbbb',
      'bWWWWWWWWWWWWRRb',
      'bWFFWWWWWWWWRRWb',
      'bWFFWsssssWRRWWb',
      'bWttWWWWWWRRWWWb',
      'bWWWWsssWRRWWWWb',
      'bWWWWWWWRRWWWWWb',
      'bWWWWWWRRWWWWWWb',
      'bbbbbbbbbbbbbbbb',
    ),
    /** 会员卡（有效） */
    's5-card': S(
      'bbbbbbbbbbbbbbbb',
      'bWWWWWWWWWWWWWWb',
      'bWFFWWWWWWWWWWWb',
      'bWFFWsssssWWWWWb',
      'bWttWWWWWWWWWWWb',
      'bWWWWsssWWWWPPWb',
      'bWWWWWWWWWWWPPWb',
      'bWWWWWWWWWWWWWWb',
      'bbbbbbbbbbbbbbbb',
    ),
    /** 狗：棕色的头、耷拉的耳朵、粉舌头 */
    's5-dog': S(
      '.uu......uu.',
      'uuuu....uuuu',
      'uuTTTTTTTTuu',
      '.uTTTTTTTTu.',
      '..TKTTTTKT..',
      '..TTTTTTTT..',
      '..TTWWWWTT..',
      '...TWKKWT...',
      '....WWWW....',
      '.....RR.....',
    ),
    /** 提醒单：一张纸、红色的章 */
    's5-ticket': S(
      'WWWWWWWWWWWW',
      'WssssssssWWw',
      'WWWWWWWWWWWw',
      'WsssssWWWWWw',
      'WWWWWWWWWWWw',
      'WssssssssWWw',
      'WWWWWWWWWWWw',
      'WWWWWWRRRRWw',
      'WWWWWRWWWWRw',
      'WWWWWRWRRWRw',
      'WWWWWRWWWWRw',
      'WWWWWWRRRRWw',
      'wwwwwwwwwwww',
    ),
    /** 董事会来电：红色听筒 */
    's5-phone': S(
      '...rRRRRRRRRRr...',
      '.rRRRRRRRRRRRRRr.',
      'rRRRRmmmmmmmRRRRr',
      'RRRm.........mRRR',
      'RRm...........mRR',
      'mm.............mm',
      '.................',
      '.....SSSSSSS.....',
      '....SsssssssS....',
      '...SsdSdSdSdsS...',
      '...SssssssssssS..',
      '...ddddddddddd...',
    ),
    /** 错了：红叉 */
    's5-wrong': S(
      'RR.......RR',
      'RRR.....RRr',
      '.RRR...RRr.',
      '..RRR.RRr..',
      '...RRRRr...',
      '....RRr....',
      '...RRRRr...',
      '..RRr.RRr..',
      '.RRr...RRr.',
      'RRr.....RRr',
      'Rr.......Rr',
    ),
    /** 对了：绿勾 */
    's5-ok': S(
      '.........PP',
      '........PPp',
      '.......PPp.',
      '......PPp..',
      'PP...PPp...',
      'pPP.PPp....',
      '.pPPPp.....',
      '..pPp......',
      '...p.......',
    ),
    /** 放过：张开的手 */
    's5-pass': S(
      '...F.F.F....',
      '...F.F.F....',
      '.F.F.F.F....',
      '.F.F.F.F....',
      '.FFFFFFF..F.',
      '.FFFFFFF.FF.',
      '.FFFFFFFFFf.',
      '.FFFFFFFFf..',
      '..FFFFFFf...',
      '...FFFFf....',
      '...ffff.....',
    ),
  },
  // 小图标（卡片的行、头顶小圆牌、按钮上的代价；≤ 9×9，同一个网格）
  {
    's5-tablet': S('ddddddd', 'dAAAAAd', 'dAZZAAd', 'dAAAAAd', 'dARZZAd', 'dAAAAAd', 'ddddddd'),
    's5-booked': S('.S...S.', 'bbbbbbb', 'WWWWWPw', 'WWWWPWw', 'WPWPWWw', 'WWPWWWw', 'wwwwwww'),
    's5-nobook': S('.S...S.', 'rrrrrrr', 'WRWWWRw', 'WWRWRWw', 'WWWRWWw', 'WWRWRWw', 'wwwwwww'),
    's5-cancel': S('.S...S.', 'rrrrrrr', 'WRWWWRw', 'WWRWRWw', 'WWWRWWw', 'WWRWRWw', 'wwwwwww'),
    's5-guest': S('.tt..ss.', 'FFFF.SSS', 'FKFK.SdS', 'FFFF.SSS', 'BBBBSSSS', 'BBBBSSSS'),
    's5-overtime': S('..WWW..', '.WWKWW.', 'WWWKWWw', 'WWWKRRw', 'WWWWWWw', '.wWWWw.', '..www..'),
    's5-shoes': S('...ZZ...', '..ZZZZ..', 'ZZZZZZZz', 'zzzzzzzz', 'kkkkkkkk'),
    's5-expired': S('bbbbbbbb', 'bFWWWRRb', 'bFWsRRWb', 'bWWRRWWb', 'bWRRWWWb', 'bbbbbbbb'),
    's5-dog': S('u....u', 'uTTTTu', '.TKTK.', '.TTTT.', '.TWKW.', '..RR..'),
    's5-pass': S('.F.F.F..', '.F.F.F..', '.FFFFF.F', '.FFFFFFF', '.FFFFFF.', '..FFFF..', '..ffff..'),
    's5-wrong': S('R.....R', 'RR...Rr', '.RR.Rr.', '..RRr..', '.RRrRr.', 'Rr...rr', 'r.....r'),
    's5-ok': S('......P', '.....Pp', 'P...Pp.', 'pP.Pp..', '.pPp...', '..p....'),
    's5-ticket': S('X.X.X.X', 'XddddXx', 'XXXXXXx', 'XddXRRx', 'XXXRXRx', 'xxxxRRo'),
    /** 手环（登记过）：手腕上一圈蓝带 */
    's5-band': S('..FFF..', '..FFF..', '.BBBBb.', '.BWBBb.', '.BBBBb.', '..FFF..', '..FFf..'),
    /** 没手环：光手腕 + 红点 */
    's5-noband': S('..FFF.R', '..FFFRr', '..FFF..', '..FFF..', '..FFF..', '..FFF..', '..FFf..'),
    /** 鞋底：白底（草帽色的胶底 = 不留印）/ 黑底 */
    's5-sole-ok': S('...ZZZ..', '..ZZZZZ.', 'ZZZZZZZZ', 'zzzzzzzz', 'XXXXXXXX'),
    's5-sole-bad': S('...ZZZ..', '..ZZZZZ.', 'ZZZZZZZZ', 'zzzzzzzz', 'kkkkkkkk'),
    /** 声望（俱乐部的口碑）：一颗星 */
    's5-rep': S('...Y...', '..YYy..', 'YYYYYYy', '.YYYYy.', '.YYyYy.', 'Yy...yy'),
  },
);

/** 违规 → 图标 */
export const V_ICON: Record<Violation, string> = {
  nobook: 's5-nobook',
  guest: 's5-guest',
  overtime: 's5-overtime',
  shoes: 's5-shoes',
  expired: 's5-expired',
  dog: 's5-dog',
};

/** 人头小像（平板上一行一个人）：头发、脸、两只眼、衣服；按人登记一次 */
const faces = new Set<string>();
export function faceIcon(p: CastPerson): string {
  const id = `s5-face:${p.id}`;
  if (faces.has(id)) return id;
  faces.add(id);
  const lk = p.look;
  const face = {
    rows: [
      '..HHHHH..',
      '.HHHHHHH.',
      '.HFFFFFH.',
      '.FFKFKFF.',
      '.FFFFFFF.',
      '..FFFFF..',
      '...FFF...',
      '.CCCCCCC.',
      'CCCCCCCCC',
    ],
    keys: { H: HAIR[lk.hair][1], F: SKIN[lk.skin][0], C: CLOTH[lk.shirt][0] },
  };
  registerIcons({ [id]: face }, { [id]: face });
  return id;
}

// ── 平板上每个人那一行的图：小人头 + 一排格子（手环 / 鞋底 / 会籍 / 狗）。底色只说"看到了什么"：
//    灰 = 还没走近看，绿 = 看到了（戴着手环、白底鞋、没带狗），红 = 看到了相反的（光手腕、黑底鞋、狗是他的）；会籍格永远是奶油底（到期日写在旁边，自己和今天比）。
const GLYPH: Record<CellKind, string[]> = {
  band: ['..KKK..', '.K...K.', 'K.WWW.K', 'K.WWW.K', 'K.WWW.K', '.K...K.', '..KKK..'],
  shoes: ['.......', '...WW..', '..WWWW.', 'WWWWWWW', 'WWWWWWW', 'KKKKKKK', '.......'],
  card: ['.......', 'KKKKKKK', 'KWWWWWK', 'KKKKKKK', 'KWWWWWK', 'KKKKKKK', '.......'],
  dog: ['K.....K', 'KWWWWWK', '.WKWKW.', '.WWWWW.', '.WWKWW.', '..WWW..', '.......'],
};
export type CellKind = 'band' | 'shoes' | 'card' | 'dog';
export type Cell = { kind: CellKind; state: 'unknown' | 'ok' | 'bad' | 'plain' };
const CELL_BG = { unknown: 's', ok: 'P', bad: 'R', plain: 'W' } as const;
const rowIcons = new Set<string>();
/** 一个人那一行的图（按内容登记一次，id 里带着状态） */
export function rowIcon(p: CastPerson, cells: Cell[]): string {
  const face = faceIcon(p);
  const key = cells.map((c) => `${c.kind[0]}${c.state[0]}`).join('');
  const id = `s5-row:${p.id}:${key}`;
  if (rowIcons.has(id)) return id;
  rowIcons.add(id);
  const fs = iconSpriteOf(face);
  const faceRows = fs.rows.map((r) => r.padEnd(9, '.'));
  const rows: string[] = [];
  for (let y = 0; y < 9; y++) {
    let r = faceRows[y] ?? '.........';
    for (const c of cells) {
      const bg = CELL_BG[c.state];
      const g = GLYPH[c.kind];
      let cell = '';
      for (let x = 0; x < 9; x++) {
        const edge = y === 0 || y === 8 || x === 0 || x === 8;
        const ch = edge ? 'K' : g[y - 1][x - 1];
        cell += ch === '.' ? bg : c.state === 'plain' && ch === 'W' ? 's' : ch;
      }
      r += `.${cell}`;
    }
    rows.push(r);
  }
  const sp = { rows, keys: { ...(fs.keys ?? {}) } };
  registerIcons({ [id]: sp }, { [id]: sp });
  return id;
}

// ── 特写平板上一格一格的事实（review-3：特写里的格子 ≥ 44 px）：一格一张 9×9 的图，平板按 5 倍画（45 px） ──
const cellIcons = new Set<string>();
/** 一格（手环 / 鞋底 / 狗 × 没看 / 看到正常 / 看到相反）：按内容登记一次 */
export function cellIcon(kind: CellKind, state: Cell['state']): string {
  const id = `s5-cell:${kind}:${state}`;
  if (cellIcons.has(id)) return id;
  cellIcons.add(id);
  const bg = CELL_BG[state];
  const g = GLYPH[kind];
  const rows: string[] = [];
  for (let y = 0; y < 9; y++) {
    let r = '';
    for (let x = 0; x < 9; x++) {
      const edge = y === 0 || y === 8 || x === 0 || x === 8;
      const ch = edge ? 'K' : g[y - 1][x - 1];
      r += ch === '.' ? bg : state === 'plain' && ch === 'W' ? 's' : ch;
    }
    rows.push(r);
  }
  const sp = { rows };
  registerIcons({ [id]: sp }, { [id]: sp });
  return id;
}
