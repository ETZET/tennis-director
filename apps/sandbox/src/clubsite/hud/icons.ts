// 界面的像素图标（新的美术素材）：字符格子，颜色键见 colors.ts（每种材质 大写 = 亮档、小写 = 中 / 暗档）。
// 只画里面的形状：1 纹素靛黑描边和下面 1 纹素的深影由 sprite.ts 自动加。光从左上来：左上亮、右下暗（同场景的太阳在后上方）。
// 大图标（按钮）里面 ≤ 18×18，加描边 20×20、投影 21 高，放大 2 倍 = 40×42 CSS 像素，按钮框再留边到 ≥ 48。
// 心情泡（场景里人头上）的字形 7×7，放进 13×12 的气泡里。
import { PAL } from '../render/palette';
import { COIN_KEYS, PALE_SUN } from './colors';
import type { Sprite } from './sprite';

const S = (...rows: string[]): Sprite => ({ rows });
/** 星、月亮的黄：干草的亮 / 中档（比草帽淡，不抢焦点；Y / y 两个键换成它） */
const STAR_KEYS = { Y: PALE_SUN, y: PAL.dryTuft.ramp[1] };

/** 按钮图标 */
export const ICONS = {
  /** 名册：两个人（前面一个、后面一个浅灰的背影）—— "这儿的人"；低饱和 */
  roster: S(
    '.........SSS....',
    '........SzzzS...',
    '...tttt.SzzzS...',
    '..tttttt.zzz....',
    '..tFFFFt..zz....',
    '..FFKFKF.zzzzz..',
    '..FFFFFF.zzzzzz.',
    '...FFFF..zzzzzz.',
    '....ff...zzzzzz.',
    '.aaaaaaaa.zzzzz.',
    'aaaaWWaaaa.zzzz.',
    'aaaaWWaaaac.zzz.',
    'aaaaaaaaaac.zzz.',
    'ccccccccccc.zzz.',
  ),
  /**
   * 人物卡（点人的圆环第一格，一图一义：名册键是"两个人"，这里是"一张卡"）：一张奶油色的卡片，左边一个人的小像，右边三行字
   */
  card: S(
    '.WWWWWWWWWWWWWWW.',
    'WWWWWWWWWWWWWWWWw',
    'WWtttWWWWWWWWWWWw',
    'WtttttWWzzzzzzWWw',
    'WtFFFtWWWWWWWWWWw',
    'WFKFKFWWzzzzzWWWw',
    'WFFFFFWWWWWWWWWWw',
    'WWFFFWWWzzzzzzzWw',
    'WaaaaaWWWWWWWWWWw',
    'aaaaaaaWzzzWWWWWw',
    'WaaaaaWWWWWWWWWWw',
    '.wwwwwwwwwwwwwww.',
  ),
  /** 地图：三折的纸，一条虚线路 + 一个红点（要去的地方） */
  map: S(
    'WWWWW......WWWWW.',
    'WWWWWwwwwwwWWWWWW',
    'WWWWWwwwwwwWWrrWW',
    'WWWWWwwwwwwWWrrWW',
    'WWaaWwwwwwwWWWWWW',
    'WaaaWwwwwwdWdWWWW',
    'WWaaWwwwdwwWWWWWW',
    'WWWWWwdwwwwWWWWWW',
    'WWWWdwwwwwwWWppWW',
    'WWdWWwwwwwwWpppWW',
    'WWWWWwwwwwwWWppWW',
    'WWWWWwwwwwwWWWWWW',
    'WWWWWwwwwwwWWWWWW',
    '.wwww......wwwww.',
  ),
  /** 说话：奶油色对话框 + 三个点 */
  talk: S(
    '..WWWWWWWWWWWWW...',
    '.WWWWWWWWWWWWWWW..',
    'WWWWWWWWWWWWWWWWw.',
    'WWWWWWWWWWWWWWWWw.',
    'WWWKKWWWKKWWWKKWw.',
    'WWWKKWWWKKWWWKKWw.',
    'WWWWWWWWWWWWWWWWw.',
    'WWWWWWWWWWWWWWWww.',
    '.wwWWWWWWWWWWwww..',
    '...wwwWWwwwwww....',
    '.....wWw..........',
    '....wWw...........',
    '...ww.............',
  ),
  /** 推球车（侧面）：铁丝筐、上面一排网球团、右边把手、两个轮子 */
  cart: S(
    '...............SS.',
    '..............Ss..',
    '...gg.gg.gg..Ss...',
    '..gGGgGGgGGgSs....',
    '.SSSSSSSSSSSSS....',
    '.SsSsSsSsSsSsS....',
    '.SsSsSsSsSsSsS....',
    '.SSSSSSSSSSSSS....',
    '...s.......s......',
    '..ddd.....ddd.....',
    '.dSSSd...dSSSd....',
    '.dSdSd...dSdSd....',
    '..ddd.....ddd.....',
  ),
  /** 扫帚：斜着的木柄 + 草扎的头 */
  broom: S(
    '..............TT',
    '.............Ttu',
    '............Ttu.',
    '...........Ttu..',
    '..........Ttu...',
    '.........Ttu....',
    '........Ttu.....',
    '.......Ttu......',
    '.....RRtu.......',
    '....XXRRr.......',
    '...XXXXRr.......',
    '..XXXXxxx.......',
    '.XXXxXxxx.......',
    'XXxXxXxx........',
    'XxXxXxx.........',
    '.x.x.x..........',
  ),
  /** 车钥匙：金色的钥匙 + 蓝色的钥匙牌 */
  key: S(
    '.....YYYY.........',
    '....YyyyYY........',
    '...Yy....yY.......',
    '...Yy....yo.......',
    '...Yy....yo.......',
    '....YYyyoo........',
    '.....YYyo.........',
    '......Yyo.........',
    '......Yyo.........',
    '......Yyyy........',
    '......Yyo.........',
    '......Yyyyy.......',
    '......Yyo.........',
    '......Yyo.........',
    '......YYo.........',
    '.......o..........',
  ),
  /** 电梯：门框里一上一下两个箭头 */
  lift: S(
    'ssssssssssssss',
    'sSSSSSSSSSSSSd',
    'sSbbbbbbbbbbSd',
    'sSbbbbWbbbbbSd',
    'sSbbbWWWbbbbSd',
    'sSbbWWWWWbbbSd',
    'sSbbbbbbbbbbSd',
    'sSbbbbbbbbbbSd',
    'sSbbWWWWWbbbSd',
    'sSbbbWWWbbbbSd',
    'sSbbbbWbbbbbSd',
    'sSbbbbbbbbbbSd',
    'sSSSSSSSSSSSSd',
    'dddddddddddddd',
  ),
  /** 网球 */
  ball: S(
    '....GGGG....',
    '..GGGGGGGG..',
    '.WGGGGGGGgW.',
    '.GWGGGGGgWg.',
    'GGGWGGGGWggg',
    'GGGWGGGGWggg',
    'GGGWGGGgWggg',
    'GGGWGGggWggg',
    '.gWGggggWgh.',
    '.Wggggggghh.',
    '..hgggghhh..',
    '....hhhh....',
  ),
  /** 扳手（修东西） */
  wrench: S(
    '..........SS....',
    '.........SSs.SS.',
    '........SSs..SSd',
    '........Ss....Sd',
    '........Ss...SSd',
    '.......SSSsSSSd.',
    '......SSSsssdd..',
    '.....SSsd.......',
    '....SSsd........',
    '...SSsd.........',
    '..SSsd..........',
    '.SSsd...........',
    'SSsd............',
    'Ssd.............',
    '.d..............',
  ),
  /** 手（动手：挑不出别的图标的活） */
  hand: S(
    '.....FF.........',
    '..FF.FFf.FF.....',
    '..FFfFFf.FFf....',
    '..FFfFFfFFFf....',
    '..FFfFFfFFFf.FF.',
    '..FFfFFfFFFfFFf.',
    '..FFFFFFFFFfFFf.',
    '..FFFFFFFFFFFf..',
    '..FFFFFFFFFFFf..',
    '..FFFFFFFFFFf...',
    '...FFFFFFFFFf...',
    '...fFFFFFFFf....',
    '....fffffff.....',
    '....nnnnnnnn....',
    '....dddddddd....',
  ),
  /** 浇水：洒水壶（水滴只留给"渴了"） */
  can: S(
    '..........ssss..',
    '.........s....s.',
    'A.......SSSSSS.s',
    '.A.....SSSSSSSss',
    'A.sS..SSSSSSSSs.',
    '.A.sSSSSSSSSSSs.',
    'A...sSSSWSSSSSs.',
    '.....SSSWSSSSSd.',
    '.....SSSSSSSSSd.',
    '.....SSSSSSSSsd.',
    '.....sSSSSSSssd.',
    '......dddddddd..',
  ),
  /** 金币（右上的钱） */
  coin: {
    ...S(
      '..YYYYY..',
      '.YWWYYYy.',
      'YWYyyyYYy',
      'YWyYYYWyy',
      'YYyYYYWyy',
      'YYyYYYWyy',
      'YYYWWWYyy',
      '.yYYYYyy.',
      '..yyyyy..',
    ),
    keys: COIN_KEYS,
  },
  /** 调试（左下角的小点） */
  dots: S('S.S.S'),
  /** 日期前面的小日历（7×6） */
  cal: S('rrrrrrr', 'WWWWWWW', 'WsWsWsW', 'WWWWWWW', 'WsWsWWW', 'wwwwwww'),
  /** 互动点头上的小箭头（朝下，奶油色：不和草帽的金抢） */
  arrow: S('WWWWW', '.Www.', '..w..'),
  /** 人物卡开着时那个人头顶的箭头：草帽色，大一号 */
  focus: S('XXXXXXX', '.XXXXx.', '..XXx..', '...x...'),
  /** 拿 / 放（手里要拿的东西挑不出图标时）：一只纸箱，顶上一条胶带 */
  box: S(
    '...XXXXXXXXXX...',
    '..XXXXXWWXXXXX..',
    '.XXXXXXWWXXXXXX.',
    'XXXXXXXWWXXXXXXX',
    'xxxxxxxwwxxxxxxo',
    'xxxxxxxwwxxxxxxo',
    'xxxxxxxwwxxxxxxo',
    'xxxxxxxwwxxxxxxo',
    'xxxxxxxwwxxxxxxo',
    'xxxxxxxwwxxxxxxo',
    'xxxxxxxwwxxxxxxo',
    'oooooooooooooooo',
  ),

  // ── 游戏层（大脚怪 S 档）的图标：岗位的评分项、熟练的奖励、各玩法的东西（docs/lab/2026-11-26-stier/ui.md 有一张表） ──
  /** 拖场：红土的拖网（宽的刷子 + T 形把手），和斜着的扫帚分开 */
  drag: S(
    '..........TT....',
    '.........Ttu....',
    '........Ttu.....',
    '.......Ttu......',
    '......Ttu.......',
    '.....Ttu........',
    '....Ttu.........',
    '...Ttu..........',
    '.SSSSSSSSSSSSSS.',
    '.Sddddddddddddd.',
    'XXXXXXXXXXXXXXXX',
    'XxXxXxXxXxXxXxXx',
    'xXxXxXxXxXxXxXxo',
    '.o.o.o.o.o.o.o..',
  ),
  /** 浇水（场地湿度、喷灌）：蓝色的喷壶，嘴朝右上，洒两滴 */
  water: S(
    '...SSSSS.........',
    '..Ss....S......A.',
    '..S.....S.....AA.',
    '.AAAAAAAAa...AAa.',
    '.AWWAAAAAa..AAa..',
    '.AWAAAAAAaaAAa...',
    '.AWAAAAAAaAAa..A.',
    '.AAAAAAAAaaa..A..',
    '.AAAAAAAAa.......',
    '.aAAAAAAaa.......',
    '.aaaaaaaac.......',
    '..cccccccc.......',
  ),
  /** 准时 / 等待 / 快：钟面（俱乐部蓝的边，奶油的盘，两根墨色指针） */
  clock: S(
    '....BBBBBB....',
    '..BBWWWWWWbb..',
    '.BWWWWKWWWWWb.',
    '.BWWWWKWWWWWb.',
    'BWWWWWKWWWWWwb',
    'BWKWWWKWWWWKwb',
    'BWWWWWKKKKWWwb',
    'BWWWWWWWWWWWwb',
    'BWWWWWWWWWWWwb',
    '.bWWWWWKWWWwb.',
    '.bwWWWWWWWwwb.',
    '..bbwwwwwwbb..',
    '....bbbbbb....',
  ),
  /** 杯子（看台的杯子、热食冷饮）：带盖的纸杯 + 吸管 + 红色杯套 */
  cup: S(
    '........SS..',
    '.......Ss...',
    '..ZZZZZZZZ..',
    '.ZZZZZZZZZz.',
    '.zzzzzzzzzz.',
    '..WWWWWWWw..',
    '..WWWWWWWw..',
    '..RRRRRRRr..',
    '...RRRRRr...',
    '...WWWWWw...',
    '...WWWWWw...',
    '....wwww....',
  ),
  /** 长椅（广场的座位）：三根木条的靠背 + 座面 + 铁腿 */
  bench: S(
    '.TTTTTTTTTTTTTTt.',
    '.tttttttttttttuu.',
    '.TTTTTTTTTTTTTTt.',
    '.tttttttttttttuu.',
    '..S...........S..',
    'TTTTTTTTTTTTTTTTt',
    'ttttttttttttttttu',
    '.uuuuuuuuuuuuuuu.',
    '.S.............S.',
    '.S.............S.',
    '.d.............d.',
  ),
  /** 鸟（广场的鸽子）：侧面，灰身子、黄嘴 */
  bird: S(
    '...SSS..........',
    '..SSKSS.........',
    '.ySSSSS.........',
    '..SSSSSS........',
    '...SSSSSSSS.....',
    '...SSSSsssssss..',
    '....SSsssssssdd.',
    '.....sssssssd...',
    '......sssdd.....',
    '.......y..y.....',
    '......yy.yy.....',
  ),
  /** 球网（空场、挡风网）：两根柱子、白网带、网眼 */
  net: S(
    'S..............S',
    'SZZZZZZZZZZZZZZd',
    'SdsdsdsdsdsdsdsS',
    'SsdsdsdsdsdsdsdS',
    'SdsdsdsdsdsdsdsS',
    'SsdsdsdsdsdsdsdS',
    'SdsdsdsdsdsdsdsS',
    'SzzzzzzzzzzzzzzS',
    'S..............S',
    'd..............d',
  ),
  /** 车（代客）：侧面的小轿车，俱乐部蓝 */
  car: S(
    '.....BBBBBBBb.....',
    '....BAAAbBAAAb....',
    '...BAWAAbBAAAAb...',
    '.BBBBBBBBBBBBBBBb.',
    'BWBBBBBBBBBBBBBBBb',
    'BBBBBBBBBBBBBBBBRb',
    'bbbbbbbbbbbbbbbbbn',
    '.nndddnnnnnndddnn.',
    '...dSSd.....dSSd..',
    '....dd.......dd...',
  ),
  /** 毛巾（前台补给）：两条叠好的白毛巾，蓝条 */
  towel: S(
    '..ZZZZZZZZZZZZ..',
    '.ZZZZZZZZZZZZZz.',
    '.BBBBBBBBBBBBBb.',
    '.ZZZZZZZZZZZZZz.',
    '.zzzzzzzzzzzzzz.',
    '..ZZZZZZZZZZZZ..',
    '.ZZZZZZZZZZZZZz.',
    '.BBBBBBBBBBBBBb.',
    '.ZZZZZZZZZZZZZz.',
    '.zzzzzzzzzzzzzz.',
  ),
  /** 心（好感、叫得出名字） */
  heart: S(
    '..RRR....RRR..',
    '.RWWRR..RRRRr.',
    'RWWRRRRRRRRRrr',
    'RWRRRRRRRRRRrr',
    'RRRRRRRRRRRrrr',
    '.RRRRRRRRRRrr.',
    '..RRRRRRRRrr..',
    '...RRRRRRrr...',
    '....RRRRrr....',
    '.....RRrr.....',
    '......rr......',
  ),
  /** 遮阳伞（匹克球的阴凉）：红白条的伞面 + 铁杆 */
  umbrella: S(
    '.......SS.......',
    '.....RRWWRR.....',
    '...RRRWWWRRRr...',
    '..RRRWWWWWRRRr..',
    '.RRRRWWWWWRRRrr.',
    'rRrrWwwwwwwRrrrm',
    '.......Ss.......',
    '.......Ss.......',
    '.......Ss.......',
    '.......Ss.......',
    '.......Ss.......',
    '.....dSSsdd.....',
  ),
  /** 托盘（出餐、收拾）：木托盘上一只汉堡、一杯饮料 */
  tray: S(
    '..........ZZz...',
    '..TTTTT...ZWz...',
    '.TTtTTTT..AAa...',
    '.RRRRRRr..AAa...',
    '.PPPPPPp..AAa...',
    '.ttttttu..aac...',
    'TTTTTTTTTTTTTTTt',
    'tttttttttttttttu',
    '.uuuuuuuuuuuuuu.',
  ),
  /** 摇把（摇球网）：网柱上一只摇把（横臂 + 往下的木柄），柱子右边是白网带 —— 放在网柱上才认得出 */
  crank: S(
    '.SS..............',
    '.SsZZZZZZZZZZZZZz',
    '.Ss..............',
    '.Ss..............',
    'dSSd.............',
    'dSSdSSSSSSSs.....',
    'dSSd.......Ss....',
    '.Ss........Ss....',
    '.Ss.......TTTt...',
    '.Ss.......TTtt...',
    '.Ss.......TTtu...',
    '.Ss........uu....',
    'dddd.............',
  ),
  /** 工作服：场地的绿 T 恤，领口白边，胸口一个小牌 */
  shirt: S(
    '....PPZZZZPP....',
    '..PPPPPZZPPPPp..',
    '.PPPPPPPPPPPPPp.',
    'PPPPPPPPPPPPPPpp',
    'PPPpPPPPPPPWWPpp',
    '.ppPPPPPPPPWWpp.',
    '...PPPPPPPPPPp..',
    '...PPPPPPPPPPp..',
    '...PPPPPPPPPpp..',
    '...pppppppppqq..',
  ),
  /** 星（结果卡、熟练）：淡干草黄，比草帽淡（colors.ts 的 PALE_SUN） */
  star: {
    ...S(
      '......Y......',
      '.....YYy.....',
      '.....YWy.....',
      '....YYYYy....',
      'YYYYYWYYYYyyy',
      '.YYYWYYYYYyy.',
      '..YYYYYYYyy..',
      '...YYYYYyy...',
      '...YYYyYyy...',
      '..YYYy.yYyy..',
      '..YYy...yyy..',
      '.Yy.......yy.',
    ),
    keys: STAR_KEYS,
  },
  /** 日志（因果日志）：一本蓝皮笔记本，奶油纸边，一条红书签 */
  log: S(
    '..BBBBBBBBBBBb..',
    '.BBWWWWWWWWWBb..',
    '.BBWsssssssWBb..',
    '.BBWWWWWWWWWBb..',
    '.BBWsssssWWWBb..',
    '.BBWWWWWWWWWBb..',
    '.BBWssssssWWBb..',
    '.BBWWWWWWWWWBb..',
    '.BBWsssWWWWWBb..',
    '.BBWWWWWWWWWBb..',
    '.BBbbbbbbbbRRb..',
    '.bbbbbbbbbbRRn..',
    '...........Rr...',
  ),
  /** 平板（巡查、订场记录）：深色边框，屏幕上几行记录 */
  tablet: S(
    '.dddddddddddd.',
    'dSSSSSSSSSSSSd',
    'dSAAAAAAAAAASd',
    'dSAZZZZAAAAASd',
    'dSAAAAAAAAAASd',
    'dSAZZZZZZZAASd',
    'dSAAAAAAAAAASd',
    'dSARRAZZZZAASd',
    'dSAAAAAAAAAASd',
    'dSAZZZZZAAAASd',
    'dSAAAAAAAAAASd',
    'dSSSSSSSSSSSSd',
    'dSSSSSssSSSSSd',
    '.dddddddddddd.',
  ),
  /** 牌子（听证会的牌子、海报）：木板钉在铁桩上，两行奶油字（和纸片类图标分开：木头色） */
  sign: S(
    'TTTTTTTTTTTTTTt',
    'TWWWWWWWWWWWTTt',
    'TTTTTTTTTTTTTTt',
    'TWWWWWWWTTTTTTt',
    'TTTTTTTTTTTTTTt',
    'uuuuuuuuuuuuuuu',
    '.......Ss......',
    '.......Ss......',
    '.......Ss......',
    '.......Ss......',
    '.......Ss......',
    '......dddd.....',
  ),
  /** ✓（对、开方开对、选好了） */
  check: S(
    '...........PP',
    '..........PPp',
    '.........PPp.',
    '........PPp..',
    'PP.....PPp...',
    'pPP...PPp....',
    '.pPP.PPp.....',
    '..pPPPp......',
    '...pPp.......',
    '....p........',
  ),
  /** ✗（错、放过、不要） */
  cross: S(
    'RR.......RR',
    'RRR.....RRr',
    '.RRR...RRr.',
    '..RRR.RRr..',
    '...RRRRr...',
    '...RRRRr...',
    '..RRr.RRr..',
    '.RRr...RRr.',
    'RRr.....RRr',
    'Rr.......rr',
  ),
  /** 锁（钥匙还没拿到、没解锁）：铁的锁身、锁环、黑锁孔 */
  lock: S(
    '....SSSSS....',
    '...SsdddsS...',
    '..Ss.....sS..',
    '..Ss.....sd..',
    '..Ss.....sd..',
    'XXXXXXXXXXXXx',
    'XXXXXXXXXXXxo',
    'XXXXXKKXXXXxo',
    'XXXXXKKXXXXxo',
    'XXXXXXKXXXXxo',
    'XXXXXXXXXXXxo',
    'xxxxxxxxxxxoo',
  ),
  /** 单子（巡查开的提醒单）：草黄色的纸条（和奶油纸片分开），顶上锯齿边，几行字，右下一个红圈章 */
  ticket: S(
    '.X.X.X.X.X.X.',
    'XXXXXXXXXXXXx',
    'XddddddddXXXx',
    'XXXXXXXXXXXXx',
    'XdddddXXXXXXx',
    'XXXXXXXXXXXXx',
    'XddddddXXXXXx',
    'XXXXXXXXRRRXx',
    'XdddXXXRXXXRx',
    'XXXXXXXRXRXRx',
    'XXXXXXXXRRRXx',
    'xxxxxxxxxxxxo',
  ),
  /** 摊位（合伙的摊位）：红白条的雨篷 + 木柜台 + 一摞货 */
  stall: S(
    'RRWWRRWWRRWWRRWWr',
    'RRWWRRWWRRWWRRWWr',
    'rmwwrmwwrmwwrmwwm',
    '.T.............u.',
    '.T...GG...AA...u.',
    '.T..GGgg.AAaa..u.',
    'TTTTTTTTTTTTTTTTt',
    'TWWWWWWWWWWWWWWWt',
    'TtttttttttttttttT',
    'Tttttttttttttttu.',
    'uuuuuuuuuuuuuuuu.',
  ),
  /** 穿线（穿线台）：穿了一半的拍面（蓝框、奶油和灰的线），一根球黄的线头从拍喉拖出来 */
  string: S(
    '....BBBBBB......',
    '..BBWdWdWdBb....',
    '.BWdWdWdWdWdb...',
    '.BdWdWdWdWdWb...',
    'BWdWdWdwwwwwBb..',
    'BdWdWdwwwwwwbn..',
    'BWdWdwwwwwwwbn..',
    '.bdWdwwwwwwbn...',
    '.bbWdwwwwwbbn...',
    '..nbbbbbbbnn....',
    '......TT..GGG...',
    '......Tt.G...G..',
    '......RR.G....Gg',
    '......Rr..G.....',
    '......rm...GGg..',
  ),
  /** 便签（核心的日志行、挑不出图标的事）：绿色的便利贴，右下角折起来 */
  note: S(
    'PPPPPPPPPPPp',
    'PqqqqqqqqPPp',
    'PPPPPPPPPPPp',
    'PqqqqqqPPPPp',
    'PPPPPPPPPPPp',
    'PqqqqqqqPPPp',
    'PPPPPPPPPPPp',
    'PqqqqPPPppWw',
    'PPPPPPPPpWw.',
    'pppppppppw..',
  ),
  /** 睡（累了、回家了、摊位关门）：三个越来越小的蓝 Z */
  zzz: S(
    'BBBBBBB.........',
    'bbbbbBb.........',
    '....Bb..........',
    '...Bb...........',
    '..Bb....BBBBB...',
    '.Bb.....bbbBb...',
    'BBBBBBB...Bb....',
    'bbbbbbb..Bb.....',
    '........BBBBB.BBB',
    '........bbbbb.bBb',
    '..............Bb.',
    '.............BBBb',
  ),
  /** 皱眉（不高兴、投诉）：一张圆脸，眉头往下压，嘴角朝下 */
  grr: S(
    '....FFFFFF....',
    '..FFFFFFFFff..',
    '.FFFFFFFFFFff.',
    '.FKKFFFFFKKff.',
    'FFFKKFFFKKFFff',
    'FFFFFFFFFFFFff',
    'FFFKFFFFFKFFff',
    'FFFFFFFFFFFFff',
    'FFFFFFFFFFFfff',
    '.FFFFKKKKFFff.',
    '.FFFKFFFFKfff.',
    '..ffFFFFFfff..',
    '....ffffff....',
  ),
  /** 总监（代价：占用总监）：草帽 + 脸 + 蓝衣领 */
  director: S(
    '....XXXXXX....',
    '...XXXXXXXx...',
    '...RRRRRRRr...',
    'XXXXXXXXXXXXXx',
    '.xxxxxxxxxxxx.',
    '...FFFFFFFf...',
    '...FKFFFKFf...',
    '...FFFFFFFf...',
    '....FFFFFf....',
    '.....fff......',
    '...BBBBBBBb...',
    '..BBBBBBBBBb..',
  ),
  /** 以后的风险（代价）：草黄的三角警告牌 + 墨色 ! */
  risk: S(
    '.......X.......',
    '......XXX......',
    '......XKX......',
    '.....XXKXX.....',
    '.....XXKXX.....',
    '....XXXKXXX....',
    '....XXXKXXX....',
    '...XXXXXXXXX...',
    '...XXXXKXXXXx..',
    '..XXXXXXXXXXx..',
    '.xxxxxxxxxxxxx.',
  ),
  /** 月亮（收盘）：干草黄的弯月 */
  moon: {
    ...S(
      '....YYYY..',
      '..YYYYy...',
      '.YYWYy....',
      'YYWYy.....',
      'YYYYy.....',
      'YYYYy.....',
      'YYYYYy....',
      '.YYYYYyy..',
      '..YYYYYYyy',
      '....yyyy..',
    ),
    keys: STAR_KEYS,
  },
} as const;

export type IconId = keyof typeof ICONS;

/** 别名：同一个图标的另一个名字（岗位表、各玩法用到的） */
const ALIAS: Record<string, string> = {
  'racket-string': 'string',
  stethoscope: 'string',
  drop2: 'water',
  drop: 'water',
};

/**
 * 小图标（9×9 以内，加描边 11×12）：浮动数字、头顶的进度环、一班的条、结果卡的评分项、结算卡的一行用它，
 * 和大图标同一个纹素网格（不把大图标缩小半格）。没有手画的就用心情字形（同名的），再没有就把大图标 2:1 自动缩。
 */
export const MINI = {
  star: {
    ...S('...Y...', '...Y...', 'YYYYYYy', '.YYYYy.', '..YYy..', '.YYyYy.', '.Y...y.'),
    keys: STAR_KEYS,
  },
  /** 没拿到的星：同形，暗紫灰 */
  starOff: S('...s...', '...s...', 'sssssss', '.sssss.', '..sss..', '.sssss.', '.s...s.'),
  /** 一班的条上的小星（5×5） */
  pip: { ...S('..Y..', '.YYy.', 'YYYYy', '.YYy.', '.Y.y.'), keys: STAR_KEYS },
  pipOff: S('..s..', '.sss.', 'sssss', '.sss.', '.s.s.'),
  coin: {
    ...S('.YYYYY.', 'YWWYYYy', 'YWYYYyy', 'YWYYYyy', 'YYYYYyy', 'yYYYyyy', '.yyyyy.'),
    keys: COIN_KEYS,
  },
  heart: S('.RR.RR.', 'RWRRRRr', 'RRRRRRr', '.RRRRr.', '..RRr..', '...r...'),
  drag: S('.....Tt', '....Tt.', '...Tt..', 'SSSSSSS', 'XXXXXXX', 'XxXxXxx', '.o.o.o.'),
  broom: S('......T', '.....T.', '....T..', '...T...', '.XRR...', 'XXXx...', 'XxXx...', 'x.x....'),
  water: S('.SSS.....', 'S...S..A.', 'AAAAa.Aa.', 'AWAAaAa..', 'AAAAaa...', 'aAAAa....', '.aaac....'),
  clock: S('..BBB..', '.BWKWb.', 'BWWKWWb', 'BWWKKWb', 'BWWWWwb', '.bWWwb.', '..bbb..'),
  ball: S('..GGG..', '.WGGGW.', 'GGWGWgg', 'GGWGWgg', 'GgWgWgh', '.Wgggh.', '..hhh..'),
  cup: S('....S..', '.ZZZZZ.', 'ZZZZZZz', '.WWWWw.', '.RRRRr.', '..WWw..', '..www..'),
  bench: S('TTTTTTTt', 'tttttttu', '.S....S.', 'TTTTTTTt', 'uuuuuuuu', '.S....S.'),
  bird: S('.SS.....', 'SKSS....', 'ySSSSS..', '.SSsssss', '..sssd..', '...y.y..'),
  net: S('S.......S', 'SZZZZZZZS', 'Sd.d.d.dS', 'S.d.d.d.S', 'Sd.d.d.dS', 'S.......S', 'd.......d'),
  car: S('..BBBB...', '.BAAbAb..', 'BBBBBBBBb', 'BWBBBBBRb', 'nndnnndnn', '..d...d..'),
  key: S('.YYY....', 'Y...Y...', 'Y...Yyyy', '.YYY..y.', '......y.'),
  towel: S('.ZZZZZZ.', 'ZBBBBBBz', 'ZZZZZZZz', '.ZZZZZZ.', 'ZBBBBBBz', 'zzzzzzzz'),
  umbrella: S('...WW...', '.RRWWRR.', 'RRRWWRRr', 'rrrwwrrm', '...Ss...', '...Ss...', '...Ss...'),
  tray: S('......Z.', '.TTT..A.', 'TRRRt.A.', '.PPP..a.', 'TTTTTTTt', '.uuuuuu.'),
  crank: S('S.ZZZZ', 'S.....', 'SSSSS.', 'S...S.', 'S..TT.', 'S..Tt.', 'd.....'),
  shirt: S('.PPZZPP.', 'PPPPPPPp', 'PPPPPWWp', '.PPPPPp.', '.PPPPPp.', '.ppppqq.'),
  cart: S('.g.g.g..S', 'GGGGGGGS.', 'SsSsSsS..', 'SSSSSSS..', '.d...d...'),
  check: S('......P', '.....Pp', 'P...Pp.', 'pP.Pp..', '.pPp...', '..p....'),
  cross: S('R.....R', 'RR...Rr', '.RR.Rr.', '..RRr..', '.RRrRr.', 'Rr...rr', 'r.....r'),
  lock: S('.SSS.', 'S...S', 'XXXXx', 'XXKXx', 'XXKXx', 'xxxxo'),
  ticket: S('X.X.X.X', 'XddddXx', 'XXXXXXx', 'XddXRRx', 'XXXRXRx', 'xxxxRRo'),
  log: S('BBBBBBb', 'BWWWWBb', 'BWssWBb', 'BWWWWBb', 'BWsWWBb', 'BbbbRRb', '....r..'),
  tablet: S('ddddddd', 'dAAAAAd', 'dAZZAAd', 'dAAAAAd', 'dARZZAd', 'dAAAAAd', 'ddddddd'),
  note: S('PPPPPPp', 'PqqqqPp', 'PPPPPPp', 'PqqqPpp', 'PPPPpWw', 'ppppw..'),
  wrench: S('....S.S', '....SSs', '...SSd.', '..SSd..', '.SSd...', 'SSd....', 'sd.....'),
  stall: S('RWRWRWRw', 'rwrwrwrm', '.T....u.', '.T.GA.u.', 'TTTTTTTt', 'uuuuuuuu'),
  sign: S('TTTTTTt', 'TWWWWTt', 'TWWTTTt', 'uuuuuuu', '...S...', '...S...', '..ddd..'),
  string: S('TTTTT...', '.GGG....', '.GgG....', '.GGGg...', '.GgG.g..', 'TTTTT.g.', '.......g'),
  /** 皱眉的脸（不用心情泡里的青筋：那个在场景外认不出） */
  grr: S('.FFFFF.', 'FKFFFKf', 'FFKFKFf', 'FFFFFFf', 'FFKKKFf', 'FKFFFKf', '.fffff.'),
  zzz: S('BBBB.....', '..Bb.....', '.Bb..BBB.', 'BBBB...Bb', '.....BBBb'),
  director: S('..XXXX..', '..RRRR..', 'XXXXXXXx', '.FKFFKf.', '.FFFFFf.', '..fff...', '.BBBBBb.'),
  risk: S('...X...', '..XKX..', '..XKX..', '.XXKXX.', '.XXXXX.', 'XXXKXXx', 'xxxxxxx'),
  moon: { ...S('..YYY.', '.YYy..', 'YWy...', 'YYy...', 'YYYy..', '.YYYyy', '..yyy.'), keys: STAR_KEYS },
} as const satisfies Record<string, Sprite>;

/** 大图标 2:1 缩成小图标（每 2×2 格取出现最多的颜色；有一格不透明就算不透明，细线不丢） */
function shrink(s: Sprite): Sprite {
  const h = s.rows.length;
  const w = Math.max(...s.rows.map((r) => r.length));
  const rows: string[] = [];
  for (let y = 0; y < h; y += 2) {
    let row = '';
    for (let x = 0; x < w; x += 2) {
      const n = new Map<string, number>();
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const ch = s.rows[y + dy]?.[x + dx];
        if (ch && ch !== '.' && ch !== ' ') n.set(ch, (n.get(ch) ?? 0) + 1);
      }
      let best = '.';
      let bn = 0;
      for (const [ch, c] of n)
        if (c > bn) {
          best = ch;
          bn = c;
        }
      row += best;
    }
    rows.push(row);
  }
  return { rows, keys: s.keys };
}

const shrunk = new Map<string, Sprite>();
/** 小图标：手画的 → 同名的心情字形 → 大图标自动缩 */
export function miniSpriteOf(id: string): Sprite {
  const a = ALIAS[id] ?? id;
  const m = (MINI as Record<string, Sprite>)[a] ?? EXTRA_MINI[a] ?? (MOODS as Record<string, Sprite>)[a];
  if (m) return m;
  let s = shrunk.get(a);
  if (!s) {
    s = shrink(iconSpriteOf(a));
    shrunk.set(a, s);
  }
  return s;
}

/** 心情泡里的字形（9×9）：提示色用暖红 / 橙 / 金，和奶油泡底拉开 */
export const MOODS = {
  '!': S(
    '...nnd...',
    '...nnd...',
    '...nnd...',
    '...nnd...',
    '...nnd...',
    '....d....',
    '.........',
    '...nnd...',
    '...ddd...',
  ),
  '?': S(
    '..nnnnd..',
    '.nnd.nnd.',
    '.....nnd.',
    '....nnd..',
    '...nnd...',
    '...nnd...',
    '.........',
    '...nnd...',
    '...ddd...',
  ),
  '…': S(
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    'RR.RR.RR.',
    'rr.rr.rr.',
    '.........',
  ),
  /** 坏了要修：扳手（开口在右上，深一档描边在奶油泡底上读得出形） */
  wrench: S(
    '....dddd.',
    '...dSWSSd',
    '...dSd.dd',
    '...dSSd..',
    '..dSSdd..',
    '.dSSd....',
    'dSSd.....',
    'dSd......',
    '.d.......',
  ),
  ball: S(
    '...GGG...',
    '.WGGGGGW.',
    '.GWGGGWg.',
    'GGGWGWggg',
    'GGGWGWggg',
    'GGGWgWggg',
    '.gWgggWh.',
    '.Wgggghh.',
    '...hhh...',
  ),
  heart: S(
    '.RR...RR.',
    'RWRR.RRRr',
    'RWRRRRRRr',
    'RRRRRRRrr',
    '.RRRRRrr.',
    '..RRRrr..',
    '...RRr...',
    '....r....',
    '.........',
  ),
  /** 喊、唱：一个八分音符 */
  note: S(
    '....nn...',
    '....nnn..',
    '....n.nn.',
    '....n..n.',
    '....n....',
    '..nnn....',
    '.nnnn....',
    '.nnnn....',
    '..nn.....',
  ),
  drop: S(
    '....A....',
    '....A....',
    '...AAa...',
    '..AWAAa..',
    '.AWWAAaa.',
    '.AWAAAaa.',
    '.AAAAaac.',
    '..aaaacc.',
    '...ccc...',
  ),
  zzz: S(
    'BBBBB....',
    '...Bb....',
    '..Bb.....',
    '.Bb......',
    'BBBBB....',
    '.....BBBb',
    '.......Bb',
    '......Bb.',
    '.....BBBb',
  ),
  cup: S(
    '..W.W....',
    '...W.W...',
    '.........',
    '.RRRRR...',
    '.RTTTRRR.',
    '.RRRRR.R.',
    '.RRRRRRR.',
    '.rrrrr...',
    '.........',
  ),
  /** 不耐烦（脏、满、臭）：一团乱线 */
  grr: S(
    '.........',
    '..dddd...',
    '.d....d..',
    'd..dd..d.',
    'd.d..d.d.',
    'd..d.d.d.',
    '.d..d..d.',
    '..ddd.d..',
    '.......d.',
  ),
  /** 等：沙漏 */
  wait: S(
    'ttttttttt',
    '.WWWWWWW.',
    '..WYYYW..',
    '...WYW...',
    '....Y....',
    '...WYW...',
    '..WYYYW..',
    '.WYYYYYW.',
    'ttttttttt',
  ),
} as const;

export type MoodId = keyof typeof MOODS;

/** 心情泡：奶油色圆角小方块（11×11，字形 9×9 放在 (1,1)），不要尾巴；加描边 13×13，正放在头顶 */
export const BUBBLE = S(
  '.WWWWWWWWW.',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  'WWWWWWWWWWW',
  '.wwwwwwwww.',
);

/** 把字形（9×9）叠进心情泡的格子里 */
export function moodSprite(id: MoodId): Sprite {
  const g = MOODS[id].rows;
  const rows = BUBBLE.rows.map((r, y) => {
    const gy = y - 1;
    if (gy < 0 || gy >= g.length) return r;
    const chars = [...r];
    const gr = g[gy];
    for (let x = 0; x < gr.length; x++) if (gr[x] !== '.') chars[1 + x] = gr[x];
    return chars.join('');
  });
  return { rows };
}

/** 天气小图标（11×9）：点日钟冒出来的小牌子里用 */
export const WEATHER_ICONS = {
  clear: S(
    '.....w.....',
    '.....w.....',
    '..w.www.w..',
    '...wWWww...',
    '.wwwWwwwww.',
    '...wwwww...',
    '..w.www.w..',
    '.....w.....',
    '.....w.....',
  ),
  cloudy: S(
    '...Y.......',
    '.Y.YYY.....',
    '..YYWWW....',
    '.YYWWWWW...',
    '..WWWWWWWW.',
    '.WWWWWWWWWW',
    'WWWWWWWWWWw',
    '.wwwwwwwww.',
    '...........',
  ),
  overcast: S(
    '...........',
    '....SSS....',
    '..SSSSSS...',
    '.SSSSSSSSS.',
    'SSSSSSSSSSs',
    'SSSSSSSSSss',
    '.sssssssss.',
    '...........',
    '...........',
  ),
  rain: S(
    '....SSS....',
    '..SSSSSS...',
    '.SSSSSSSSS.',
    'SSSSSSSSSSs',
    '.sssssssss.',
    '...........',
    '.A...A...A.',
    'A...A...A..',
    '...........',
  ),
  dust: S(
    '...........',
    'XXXXXXX....',
    '.......X...',
    '..xxxxxxX..',
    '.........x.',
    'XXXXXXXXx..',
    '...........',
    '..xxxxx....',
    '...........',
  ),
} as const;

/**
 * 游戏层（大脚怪 S 档）各玩法自己画的图标：在自己的文件里 registerIcons({ id: S(...) })，同 ICONS 的画法和颜色键。
 * 查图标一律 iconSpriteOf(id)：先 ICONS，再登记的，都没有 = 一只手（动手，同 main 的 actionIcon）。
 */
const EXTRA: Record<string, Sprite> = {
  /** 球拍：main 的"一图一义"把它从界面图标里拿掉了（球技 = 卡片的字形）；游戏层"看拍子"（S6 穿线台）还要一把实物球拍 */
  racket: S(
    '......BBBBB.....',
    '....BBWWWWWBb...',
    '...BWdWdWdWdBb..',
    '..BWdWdWdWdWdBb.',
    '..BdWdWdWdWdWdb.',
    '.BWdWdWdWdWdWdBb',
    '.BdWdWdWdWdWdWbn',
    '.BWdWdWdWdWdWdbn',
    '.bdWdWdWdWdWdWbn',
    '..bWdWdWdWdWdbn.',
    '..bbdWdWdWdWbbn.',
    '...nbbWdWdbbnn..',
    '....nnbbbbnn....',
    '.......TT.......',
    '.......Tt.......',
    '.......RR.......',
    '.......Rr.......',
    '.......rm.......',
  ),
};
const EXTRA_MINI: Record<string, Sprite> = {};
/** minis：同名的小图标（9×9 以内）；不给就把大图标自动缩一半 */
export function registerIcons(m: Record<string, Sprite>, minis?: Record<string, Sprite>): void {
  Object.assign(EXTRA, m);
  if (minis) Object.assign(EXTRA_MINI, minis);
}
export function iconSpriteOf(id: string): Sprite {
  const a = ALIAS[id] ?? id;
  return (ICONS as Record<string, Sprite>)[a] ?? EXTRA[a] ?? ICONS.hand;
}
export function hasIcon(id: string): boolean {
  const a = ALIAS[id] ?? id;
  return a in ICONS || a in EXTRA;
}
/** 画图标的格子（给各玩法 registerIcons 用） */
export const iconRows = S;
