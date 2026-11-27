// 场地岗位（JOBS-A）用到的图标。UI 代理在 icons.ts 里补通用图标（drag、water、clock……）：icons.ts 里有的优先（registerIcons 只补没有的）。
// 字符格子的颜色键见 clubsite/hud/colors.ts（大写亮档、小写中 / 暗档，'.' 透明）；描边和投影由 sprite.ts 自动加。
import { registerIcons, iconRows as S } from '../../clubsite/hud';

export function registerGroundIcons(): void {
  registerIcons({
    /** 拖垫：木拖杆 + 灰色钢丝垫 + 一根绳往左上 */
    drag: S(
      'xx..........',
      '.xx.........',
      '..xx........',
      '...xx.......',
      '....xTTTTTTT',
      '....Ttttttuu',
      '....SSSSSSSs',
      '....SsSsSsSs',
      '....SSSSSSSs',
      '....SsSsSsSs',
      '....sssssssd',
    ),
    /** 水管喷头 + 一串水珠 */
    water: S(
      '.........A..',
      '.......A..A.',
      '.....A..A...',
      '..RRr..A..A.',
      '.RRrr.......',
      'PRrrm.......',
      'Pp.m........',
      'Pp..........',
      '.Pp.........',
      '..Ppp.......',
      '....ppq.....',
    ),
    /** 表：奶油表盘、墨色指针 */
    clock: S(
      '...WWWW...',
      '.WWWKWWWw.',
      '.WWWKWWWw.',
      'WWWWKWWWWw',
      'WWWWKKKWWw',
      'WWWWWWWWWw',
      '.WWWWWWWw.',
      '.wWWWWWww.',
      '...wwww...',
    ),
    /** 长椅 */
    bench: S(
      'TTTTTTTTTTTT',
      'tttttttttttu',
      '............',
      'TTTTTTTTTTTT',
      'tttttttttttu',
      '.s........s.',
      '.s........s.',
      '.d........d.',
    ),
    /** 小鸟（麻雀）：棕背、奶油肚子 */
    bird: S('...TT.....', '..TTtK....', '.YTTtt....', '...WTttT..', '...WWtttTT', '....WWttu.', '.....s.s..'),
    /** 捞网 / 球网：一块网格 */
    net: S('TTTTTTTTTTT', 'SsSsSsSsSsS', 's.s.s.s.s.s', 'SsSsSsSsSsS', 's.s.s.s.s.s', 'SsSsSsSsSsS', 'WWWWWWWWWWW'),
    /** 纸杯 */
    cup: S('WWWWWWWW', 'RRRRRRRR', '.WWWWWw.', '.WRRRWw.', '.WWWWWw.', '..WWWw..', '..wwww..'),
    /** 工作服：俱乐部蓝 Polo */
    shirt: S('..BBW.WBB..', '.BBBBWBBBB.', 'BBBBBBBBBbb', 'Bb.BBBBBb.b', '...BBBBBb..', '...BBBBBb..', '...bbbbbn..'),
    /** 沙漏（会员在门外等）：木框、奶油玻璃、上半沙子漏到下半 */
    hourglass: S(
      'TTTTTTTTT',
      '.WXXXXXw.',
      '..WXXXw..',
      '...WXw...',
      '....X....',
      '...WXw...',
      '..WWXww..',
      '.WXXXXXw.',
      'TTTTTTTTT',
    ),
    /** 积水：一滴水 + 红叉（浇过头了） */
    puddle: S(
      '....AA........',
      '...AAAa.......',
      '..AWAAaa......',
      '.AWAAAAaa.....',
      '.AAAAAAaa.....',
      '.aAAAAaac.....',
      '..aaaac..R...R',
      '..........R.R.',
      '...........R..',
      '..........R.R.',
      '.........R...R',
    ),
    /** 喷灌：地上一个喷头，两边弧形的水珠 */
    sprinkler: S(
      '..A......A..',
      '.A..A..A..A.',
      'A..A....A..A',
      '...A....A...',
      '.....SS.....',
      '....SssS....',
      '...dddddd...',
    ),
  });
}
