// S9 合伙摊位自己的界面图标（registerIcons；画法和颜色键同 clubsite/hud/icons.ts：大写亮档、小写中 / 暗档，'.' 透明，
// 描边和投影由 sprite.ts 自动加）。前缀 s9-。
import { registerIcons, iconRows as S } from '../../clubsite/hud/icons';

export const STALL_ICONS = {
  /** 钱袋：干草色的麻袋、扎口、袋上一枚金币 */
  's9-bag': S(
    '.....tuut.....',
    '......TT......',
    '.....XXXX.....',
    '....XXXXXx....',
    '...XXXXXXXx...',
    '..XXXXYYXXXx..',
    '.XXXXYyyYXXXx.',
    '.XXXXYyyYXXXx.',
    '.XXXXXYYXXXxx.',
    '.XXXXXXXXXXxx.',
    '..XXXXXXXXxx..',
    '...xxxxxxxx...',
  ),
  /** 摊位：条纹篷 + 两根杆 + 蓝柜台 */
  's9-stall': S(
    'RRWWRRWWRRWWRRWW',
    'RRWWRRWWRRWWRRWW',
    'rrwwrrwwrrwwrrww',
    '.T............T.',
    '.T............T.',
    '.T..YY....ZZ..T.',
    'TTTTTTTTTTTTTTTT',
    'tBBBBBBBBBBBBBBt',
    'tBbbbbbbbbbbbbBt',
    'tBBBBBBBBBBBBBBt',
    'tuuuuuuuuuuuuuut',
  ),
  /** 招牌：红板奶油框 + 星，木杆 */
  's9-sign': S(
    '.RRRRRRRRRRRR.',
    'RWWWWWWWWWWWWR',
    'RWRRRRWRRRRRWR',
    'RWRRRWWWRRRRWR',
    'RWRRRRWRRRRRWR',
    'RWWWWWWWWWWWWR',
    '.rrrrrrrrrrrr.',
    '......Tt......',
    '......Tt......',
    '......Tt......',
    '......Tt......',
    '....uuuuuu....',
  ),
  /** 串灯：下垂的线 + 一串灯泡 */
  's9-lights': S(
    'KK..............KK',
    '..KK..........KK..',
    '....KKK....KKK....',
    '..Y....KKKK....Y..',
    '.YYo..Y....Y..YYo.',
    '.Yoo.YYo..YYo.Yoo.',
    '.....Yoo..Yoo.....',
  ),
  /** 冰柜：蓝盖白柜 */
  's9-cooler': S(
    '..BBBBBBBBBBBB..',
    '.BBBBBBBBBBBBBB.',
    '.nnnnnnnnnnnnnn.',
    '.ZZZZZZSSZZZZZz.',
    '.ZZZZZZZZZZZZZz.',
    '.RRRRRRRRRRRRRr.',
    '.ZZZZZZZZZZZZZz.',
    '.zzzzzzzzzzzzzz.',
    '..d..........d..',
  ),
  /** 桌椅 + 伞 */
  's9-table': S(
    '......RRWW......',
    '....RRRRWWWW....',
    '..RRRRRRWWWWWW..',
    'rrrrrrrrwwwwwwww',
    '.......SS.......',
    '.......SS.......',
    '.T..TTTTTTTT..T.',
    'TTT.tttttttt.TTT',
    '.t.....SS.....t.',
    '.t.....SS.....t.',
  ),
  /** 第二个窗口：条纹篷下两个窗口 */
  's9-window': S(
    'RWRWRWRWRWRWRWRW',
    'rwrwrwrwrwrwrwrw',
    'BBBBBBBBBBBBBBBB',
    'BkkkkkBBBBkkkkkB',
    'BkZkkkBBBBkkkZkB',
    'BTTTTTBBBBTTTTTB',
    'BBBBBBBBBBBBBBBB',
    'bbbbbbbbbbbbbbbb',
  ),
  /** 好感：红心（ICONS 里没有心，心情泡的心太小） */
  's9-heart': S(
    '..RRR...RRR...',
    '.RRWRR.RRRRr..',
    'RRWRRRRRRRRRr.',
    'RRRRRRRRRRRRr.',
    'RRRRRRRRRRRRr.',
    '.RRRRRRRRRRr..',
    '..RRRRRRRRr...',
    '...RRRRRRr....',
    '....RRRRr.....',
    '.....RRr......',
    '......r.......',
  ),
  /** 休息：三个 z */
  's9-zzz': S(
    '.........BBBBB',
    '............B.',
    '...........B..',
    '....BBBB..BBBB',
    '......B.......',
    '.....B........',
    'BBB.BBBB......',
    '..B...........',
    '.B............',
    'BBB...........',
  ),
  /** 不高兴：皱眉的脸 */
  's9-grr': S(
    '....XXXXXX....',
    '..XXXXXXXXXX..',
    '.XXKXXXXXXKXX.',
    '.XXXKXXXXKXXx.',
    'XXXKKXXXXKKXXx',
    'XXXXXXXXXXXXXx',
    'XXXXXXXXXXXXXx',
    'XXXXXKKKKXXXXx',
    '.XXXKXXXXKXXx.',
    '.XXXXXXXXXXxx.',
    '..xxXXXXXXxx..',
    '....xxxxxx....',
  ),
  /** 太阳升起（早上来谈） */
  's9-early': S(
    '......Y.......',
    '..Y...Y...Y...',
    '...Y.....Y....',
    '.....YYY......',
    '....YYYYY.....',
    'YY.YYYYYYY.YY.',
    '...YYYYYYY....',
    'WWWWWWWWWWWWWW',
    'wwwwwwwwwwwwww',
  ),
};

registerIcons(STALL_ICONS);
