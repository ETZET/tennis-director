// S5 场地巡查的像素图标（clubsite/hud/icons.ts 的画法和颜色键；registerIcons 登记，查图标一律 iconSpriteOf）。
// 大图标（卡片的行、转盘）≤ 18×18；头顶的小标记（m-*）≤ 9×9，画的时候加奶油贴纸边。

import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import type { CastPerson } from '../../clubsite/cast/types';
import type { Violation } from '../../clubsite/game/s5-patrol';
import { registerIcons, iconRows as S } from '../../clubsite/hud/icons';

registerIcons({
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
  // ── 头顶的小标记（m-*） ──
  's5-m-tablet': S('nnnnnnn', 'nAAAAAn', 'nAWWWAn', 'nAaaaAn', 'nAWWaAn', 'nAaaaAn', 'nnnSnnn'),
  's5-m-ok': S('......PP', '.....PPp', '....PPp.', 'PP.PPp..', 'pPPPp...', '.pPp....', '..p.....'),
  's5-m-ticket': S('WWWWWW', 'WssWWw', 'WWWWWw', 'WsssWw', 'WWRRWw', 'WRWWRw', 'WWRRWw', 'wwwwww'),
  's5-m-pass': S('.F.F.F..', '.F.F.F..', '.FFFFF.F', '.FFFFFFF', '.FFFFFF.', '..FFFF..', '..ffff..'),
  's5-m-sole-bad': S('...ZZZ..', '..ZZZZZ.', 'ZZZZZZZZ', 'zzzzzzzz', 'kkkkkkkk'),
  's5-m-sole-ok': S('...ZZZ..', '..ZZZZZ.', 'ZZZZZZZZ', 'zzzzzzzz', 'XXXXXXXX'),
  's5-m-wait': S('ttttttt', '.WWWWW.', '..WYW..', '...Y...', '..WYW..', '.WYYYW.', 'ttttttt'),
  's5-m-dog': S('u....u', 'uTTTTu', '.TKTK.', '.TTTT.', '.TWKW.', '..RR..'),
  /** 不高兴：皱眉的脸（八字眉、撇嘴） */
  's5-m-grr': S(
    '.FFFFFFF.',
    'FKFFFFFKF',
    'FFKFFFKFF',
    'FFFFFFFFF',
    'FFKFFFKFF',
    'FFFFFFFFF',
    'FFFKKKFFF',
    'FFKfffKFF',
    '.fffffff.',
  ),
  's5-m-heart': S('.RR.RR.', 'RWRRRRr', 'RRRRRRr', '.RRRRr.', '..RRr..', '...r...'),
  's5-m-wrong': S('RR...RR', '.RR.RRr', '..RRRr.', '...Rr..', '..RRRr.', '.RRr.Rr', 'Rr...Rr'),
});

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
  registerIcons({
    [id]: {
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
    },
  });
  return id;
}
