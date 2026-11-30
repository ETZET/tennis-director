// S7 自己的图标（registerIcons，画法和颜色键同 clubsite/hud/icons.ts：只画里面的形状，描边和投影自动加）。
// id 都带 's7.' 前缀，免得和别的玩法登记的撞。
import { hasIcon, registerIcons, iconRows as S } from '../../clubsite/hud/icons';

export const S7_ICONS = {
  /** 好感：红心 */
  's7.heart': S(
    '.RRR...RRR.',
    'RWWRR.RRRRr',
    'RWRRRRRRRRr',
    'RRRRRRRRRrr',
    'RRRRRRRRrrr',
    '.RRRRRRrrr.',
    '..RRRRrrr..',
    '...RRrrr...',
    '....Rrr....',
    '.....r.....',
  ),
  /** 泳池：池边扶梯 + 三道水波 */
  's7.pool': S(
    '..S....S.......',
    '..S....S.......',
    '..SSSSSS.......',
    '..S....S.......',
    '..SSSSSS.......',
    'AAASAAAASAAAAAA',
    'AWWAAAAAAAWWAAa',
    'AAAAWWAAAAAAWWa',
    'aAAAAAAWWAAAAaa',
    'AAWWAAAAAAWWAAa',
    'aaaaaaaaaaaaaac',
  ),
  /** 大树：一团树冠 + 树干 */
  's7.tree': S(
    '....PPPPP....',
    '..PPPPPPPPp..',
    '.PPGPPPPPPpp.',
    'PPPPPPPPPPPpp',
    'PPPPPPPPPPppq',
    'pPPPPPPPPpppq',
    '.ppPPPPpppqq.',
    '..qqppppqqq..',
    '.....Tt......',
    '.....Tt......',
    '.....Tu......',
    '...TTTuuu....',
  ),
  /** 高尔夫：旗杆、红旗、一小片果岭 */
  's7.flag': S(
    '...SRRRR....',
    '...SRRRRRR..',
    '...SRRRRm...',
    '...Smmm.....',
    '...S........',
    '...S........',
    '...S........',
    '.PPSPPPPPP..',
    'PPPKPPPPPPPp',
    '.ppppppppppp',
  ),
  /** 中心球场：两排看台 + 蓝色场地 + 网 */
  's7.stadium': S(
    'wwwwwwwwwwwwwww',
    'WvWvWvWvWvWvWvW',
    'sssssssssssssss',
    'BBBBBBBZBBBBBBB',
    'BZZZZZZZZZZZZZB',
    'BZBBBBBZBBBBBZB',
    'BZBBBBBKBBBBBZB',
    'BZBBBBBZBBBBBZB',
    'BZZZZZZZZZZZZZB',
    'bbbbbbbbbbbbbbb',
  ),
  /** 喷泉边的鸟：一只小麻雀 */
  's7.bird': S(
    '.....TTT....',
    '....TTKTT...',
    '.TTTTTTTTYY.',
    'TTTWWTTTT...',
    'tTWWWWTTT...',
    '.tWWWWTtt...',
    '..tttttt....',
    '....o.o.....',
    '...oo.oo....',
  ),
  /** 红土场：一角场地 + 白线 */
  's7.clay': S(
    'RRRRRRRRRRRRR',
    'RZZZZZZZZZZZR',
    'RZRRRRRRRRRZR',
    'RZRRRRRRRRRZR',
    'RZZZZZZZZZZZR',
    'RZRRRRRRRRRZR',
    'RZRRRRGRRRRZR',
    'RZRRRRRRRRRZR',
    'mmmmmmmmmmmmm',
  ),
  /** 匹克球拍 + 一颗洞洞球 */
  's7.paddle': S(
    '..BBBBB.......',
    '.BBBBBBb......',
    '.BWBBBBb......',
    '.BBBBBBb......',
    '.BBBBBBb..YY..',
    '..bbbbb..YoYY.',
    '....T....YYoY.',
    '....T.....YY..',
    '....u.........',
  ),
  /** 鱼塔可：半月的饼 + 生菜、番茄 */
  's7.taco': S(
    '...PpGRrPp...',
    '..YPGRRGPpY..',
    '.YYYPpGPpYyy.',
    'YYYYYYYYYYyyo',
    'YYYYYYYYYyyyo',
    '.yYYYYYYyyyo.',
    '..ooyyyyyoo..',
  ),
  /** 一块披萨 */
  's7.pizza': S(
    'TTTTTTTTTTTT',
    'tYYYYYYYYYYt',
    '.YYRYYYYRYy.',
    '.YYYYYYYYYy.',
    '..YYRYYYYy..',
    '..YYYYYYyy..',
    '...YYYRYy...',
    '....YYyy....',
    '.....yy.....',
  ),
  /** 汉堡：面包、生菜、肉、面包 */
  's7.burger': S(
    '...XXXXXX...',
    '.XXWXXXXXXx.',
    'XXXXXXXXXXxx',
    'PPpPPpPPpPPp',
    'uuuuuuuuuuuu',
    'YYYYYYYYYYYo',
    'xxxxxxxxxxxx',
    '.xxxxxxxxxx.',
  ),
  /** 吉事果：两根带糖的棍 */
  's7.churro': S(
    '.......XW.',
    '......XxW.',
    '.XW..XxW..',
    'XxW.XxW...',
    'xW.XxW....',
    '..XxW.....',
    '.XxW......',
    'XxW.......',
    'xW........',
  ),
  /** 芒果冰棍 */
  's7.paleta': S(
    '..YYYY..',
    '.YWYYYo.',
    '.YWYYRo.',
    '.YYYYYo.',
    '.YYRYYo.',
    '.YYYYYo.',
    '.ooooooo',
    '...TT...',
    '...Tt...',
    '...tt...',
  ),
  /** 洛神花冰水：一杯红的 */
  's7.agua': S(
    '......Z...',
    '.....Z....',
    'ZZZZZZZZZZ',
    'ZRRRRZRRRz',
    'ZRWRRZRRRz',
    '.RWRRRRRr.',
    '.RRRRRRRr.',
    '.zRRRRRrz.',
    '..zzzzzz..',
  ),
  /** 珍珠奶茶 */
  's7.boba': S(
    '......K...',
    '.....K....',
    'ZZZZZKZZZZ',
    'ZXXXXKXXXz',
    'ZXWXXXXXXz',
    '.XWXXXXXx.',
    '.XKXKXKXx.',
    '.zKXKXKxz.',
    '..zzzzzz..',
  ),
  /** 手冲咖啡：一个杯子冒热气 */
  's7.coffee': S(
    '..W..W....',
    '...W..W...',
    '..W..W....',
    'ZZZZZZZZ..',
    'ZuuuuuuZZZ',
    'ZWZZZZZZ.Z',
    'ZWZZZZZZ.Z',
    'ZZZZZZZZZz',
    '.zzzzzzz..',
  ),
  /** 冰柠檬水：一杯黄的 + 柠檬片 */
  's7.lemon': S(
    '......YYY.',
    '.....YWYYo',
    'ZZZZZZYYoZ',
    'ZYYYYYooYz',
    'ZYWYYYYYYz',
    '.YWYAYYYy.',
    '.YYYYYAYy.',
    '.zYYYYYyz.',
    '..zzzzzz..',
  ),
  /** 教练的哨子 */
  's7.whistle': S(
    '..........RR',
    '.........RR.',
    '..SSSSSSRR..',
    '.SWWSSSSs...',
    'SSWSSSSSs...',
    'SSSSSSSss...',
    'SSSSSSss....',
    '.sssss......',
  ),
  /** 星（见见前职业球员） */
  's7.star': S(
    '.....Y.....',
    '....YYo....',
    '....YYo....',
    'YYYYWYYYyyo',
    '.YYYWYYyyo.',
    '..YYYYYyo..',
    '..YYyoYYo..',
    '.YYo...Yyo.',
    '.Yo.....yo.',
  ),
  /** 关门：木牌子，红条 */
  's7.closed': S(
    '.....KK.....',
    '....K..K....',
    '...K....K...',
    'TTTTTTTTTTTT',
    'TWWWWWWWWWWt',
    'TRRRRRRRRRRt',
    'TWWWWWWWWWWt',
    'tttttttttttu',
    '.u........u.',
    '.u........u.',
  ),
  /** 用时：沙漏 */
  's7.time': S(
    'TTTTTTTT',
    '.WWWWWW.',
    '.WYYYYW.',
    '..WYYW..',
    '...WW...',
    '..WWYW..',
    '.WWYYYW.',
    '.WYYYYW.',
    'TTTTTTTT',
  ),
  /** 跟着的人：三个小人头 */
  's7.party': S(
    '..XX...XX...XX..',
    '.FFFF.FFFF.FFFF.',
    '.FKFK.FKFK.FKFK.',
    '.FFFF.FFFF.FFFF.',
    '..PP...AA...RR..',
    '.PPPP.AAAA.RRRR.',
    '.pppp.aaaa.rrrr.',
  ),
  /** 累了：Z */
  's7.zzz': S('AAAAA.....', '...A......', '..A.AAAA..', '.A....A...', 'AAAAA.A...', '.....AAAA.'),
} as const;

let done = false;
export function registerWishIcons(): void {
  if (done) return;
  done = true;
  registerIcons(S7_ICONS);
  // 收盘结算卡上 S7 的行用 'heart'（mount.ts 的 ICON_OF）：UI 没画之前先用这里的红心顶上（ICONS 里有了就用 ICONS 的）
  if (!hasIcon('heart')) registerIcons({ heart: S7_ICONS['s7.heart'] });
}
