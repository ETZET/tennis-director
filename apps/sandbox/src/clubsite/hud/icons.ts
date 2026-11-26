// 界面的像素图标（新的美术素材）：字符格子，颜色键见 colors.ts（每种材质 大写 = 亮档、小写 = 中 / 暗档）。
// 只画里面的形状：1 纹素靛黑描边和下面 1 纹素的深影由 sprite.ts 自动加。光从左上来：左上亮、右下暗（同场景的太阳在后上方）。
// 大图标（按钮）里面 ≤ 18×18，加描边 20×20、投影 21 高，放大 2 倍 = 40×42 CSS 像素，按钮框再留边到 ≥ 48。
// 心情泡（场景里人头上）的字形 7×7，放进 13×12 的气泡里。
import { COIN_KEYS } from './colors';
import type { Sprite } from './sprite';

const S = (...rows: string[]): Sprite => ({ rows });

/** 按钮图标 */
export const ICONS = {
  /** 名册：一张工牌（挂绳、蓝色抬头、照片、两行字）—— 场景里的实物，低饱和 */
  roster: S(
    '...nn......nn...',
    '....nn....nn....',
    '.....nn..nn.....',
    '......nSSn......',
    '..bbbbbSSbbbbb..',
    '..bbbbbbbbbbbb..',
    '..WWWWWWWWWWWw..',
    '..WvvvvWWWWWWw..',
    '..WvddvWssssWw..',
    '..WddddWWWWWWw..',
    '..WddddWsssWWw..',
    '..WWWWWWWWWWWw..',
    '..WsssssssWWWw..',
    '..WWWWWWWWWWWw..',
    '..wwwwwwwwwwww..',
  ),
  /** 地图：三折的米色纸，中间一折在影子里；低饱和的绿地、水，红色虚线路线 + 一个小红点 */
  map: S(
    'WWWWWW......WWWWWW',
    'WWWWWWwwwwwwWWWWWW',
    'WppWWWwwwwwwWWWaaw',
    'WpppWWwwwwwwWWaaaw',
    'WWpWrWwwwwwwWWWaaw',
    'WWWWWrwwwwwwWWWWWw',
    'WWWWWWrwwwwwWWWWWw',
    'WWWWWWwwrwwwWWWWWw',
    'WWWWWWwwwwrwWWWWWw',
    'WWaaWWwwwwwwrWRRWw',
    'WaaaWWwwwwwwWWRRWw',
    'WWaaWWwwwppwWWWWWw',
    'WWWWWWwwpppwWWWWWw',
    'wwwwwwwwwwwwwwwwww',
    '......vvvvvv......',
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
  /** 水滴（浇水、喝水） */
  drop: S(
    '.....AA.....',
    '.....AA.....',
    '....AAAa....',
    '....AAAa....',
    '...AAAAaa...',
    '..AWAAAAaa..',
    '.AWWAAAAaac.',
    '.AWAAAAAaac.',
    'AAAAAAAAaacc',
    'AAAAAAAaaacc',
    'aAAAAAaaaccc',
    '.aaaaaaaccc.',
    '..acccccc...',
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
  /** 球拍（别的活的默认图标） */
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
  /** 手（拿起 / 放下） */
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
    '....BBBBBBBB....',
    '....bbbbbbbb....',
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
} as const;

export type IconId = keyof typeof ICONS;

/** 心情泡里的字形（9×9）：提示色用暖红 / 橙 / 金，和奶油泡底拉开 */
export const MOODS = {
  '!': S(
    '...RRr...',
    '...RRr...',
    '...RRr...',
    '...RRr...',
    '...RRr...',
    '....r....',
    '.........',
    '...RRr...',
    '...rrr...',
  ),
  '?': S(
    '..RRRRr..',
    '.RRr.RRr.',
    '.....RRr.',
    '....RRr..',
    '...RRr...',
    '...RRr...',
    '.........',
    '...RRr...',
    '...rrr...',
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
  note: S(
    '....nnnnn',
    '....n...n',
    '....n...n',
    '....n...n',
    '..nnn.nnn',
    '.nnnnnnnn',
    '.nnn.nnn.',
    '.........',
    '.........',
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
  /** 不耐烦（脏、满、臭）：漫画里的青筋 */
  grr: S(
    '.RR...RR.',
    'RR.....RR',
    'R.......R',
    '.........',
    '.........',
    '.........',
    'R.......R',
    'RR.....RR',
    '.RR...RR.',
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
 * 查图标一律 iconSpriteOf(id)：先 ICONS，再登记的，都没有 = 球拍。
 */
const EXTRA: Record<string, Sprite> = {};
export function registerIcons(m: Record<string, Sprite>): void {
  Object.assign(EXTRA, m);
}
export function iconSpriteOf(id: string): Sprite {
  return (ICONS as Record<string, Sprite>)[id] ?? EXTRA[id] ?? ICONS.racket;
}
export function hasIcon(id: string): boolean {
  return id in ICONS || id in EXTRA;
}
/** 画图标的格子（给各玩法 registerIcons 用） */
export const iconRows = S;
