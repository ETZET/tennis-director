// 地点的像素小图（第三轮）：每个地方画成那块地方的缩小剪影（俯视的球场、泳池、喷泉；正面的房子、餐车、候车亭），
// 不再借用别的意思的图标（原来：水滴 = 泳池、小旗 = 高尔夫、球拍 = 会员场、杯子 = 美食广场……）。
// 名册看板每一簇打头的图、小地图上每张图的牌子都用它（13×9 纹素，同 icons.ts 的画法：只画里面，描边由 sprite.ts 加）。
// 键是"地方的 id"：演员表的场景（clubpark……，clubsite/cast 的 SceneId）和分图的图（arrive、court、oasis、practice、club）；
// 没画过的 id → placeSprite 给一块通用的"小院子"（world 代理加了新图、还没画剪影时不会坏）。
import type { Sprite } from './sprite';

const S = (...rows: string[]): Sprite => ({ rows });

export const PLACES: Record<string, Sprite> = {
  // ── 内场（clubwalk）的十一处 ──
  /** 停车场：路边的蓝色 P 牌 */
  clubpark: S(
    '..nnnnnnnnn..',
    '..nnWWWWnnn..',
    '..nnWnnnWnn..',
    '..nnWnnnWnn..',
    '..nnWWWWnnn..',
    '..nnWnnnnnn..',
    '..nnWnnnnnn..',
    '..nnnnnnnnn..',
    '......d......',
  ),
  /** 前台：柜台后面站着一个人，台上一只服务铃 */
  clubdesk: S(
    '....ttt......',
    '....FFF......',
    '...nnnnn.....',
    '...nnnnn.SSS.',
    'TTTTTTTTTTTTT',
    'tWWWWWWWWWWWt',
    'ttttttttttttt',
    'ttttttttttttt',
    'uuuuuuuuuuuuu',
  ),
  /** 匹克球：一只实心的蓝色板拍 + 一颗带洞的球 */
  clubpickle: S(
    '..nnnnn......',
    '.nBBBBBn.....',
    '.nBWBBBn.....',
    '.nBBBBBn.....',
    '.nBBBBbn.ggg.',
    '..nBBbn.gdgdg',
    '...ttt..ggggg',
    '...ttt...ggg.',
    '...ttt.......',
  ),
  /** 喷泉广场：两层的喷泉 */
  clubplaza: S(
    '......A......',
    '....AAWAA....',
    '...A..A..A...',
    '..A.SSSSS.A..',
    '.A...SAS...A.',
    '.SSSSSSSSSSS.',
    'SAAAAAAAAAAAS',
    'SAaAAAaAAAaAS',
    '.SSSSSSSSSSS.',
  ),
  /** 中心球场：一圈高看台，顶上插着旗，前面是场地 */
  clubstadium: S(
    '..r...r...r..',
    '..d...d...d..',
    'SSSSSSSSSSSSS',
    'SsSsSsSsSsSsS',
    'SSSSSSSSSSSSS',
    'SsSsSsSsSsSsS',
    'bbbbbbbbbbbbb',
    'bWWWWWKWWWWWb',
    'bbbbbbbbbbbbb',
  ),
  /** 会员场：一排三片小场地 */
  clubcourts: S(
    'ppppppppppppp',
    'pbbbpbbbpbbbp',
    'pbWbpbWbpbWbp',
    'pbbbpbbbpbbbp',
    'pKKKpKKKpKKKp',
    'pbbbpbbbpbbbp',
    'pbWbpbWbpbWbp',
    'pbbbpbbbpbbbp',
    'ppppppppppppp',
  ),
  /** 红土场：一片红土，白色底线，一把拖场的大刷子 */
  clubclay: S(
    '.........t...',
    '........t....',
    '.......t.....',
    '..TTTTTTTTT..',
    '..ttttttttt..',
    'rrrrrrrrrrrrr',
    'rWWWWWWWWWWWr',
    'rrrrrrrrrrrrr',
    'mmmmmmmmmmmmm',
  ),
  /** 会所：两层的房子，平屋顶，一排窗，中间一扇门 */
  clubhouse: S(
    '.RRRRRRRRRRR.',
    'RRRRRRRRRRRRR',
    '.WWWWWWWWWWW.',
    '.WaaWaaWaaWW.',
    '.WWWWWWWWWWW.',
    '.WaaWTTWaaWW.',
    '.WaaWTtWaaWW.',
    '.wwwwTtwwwww.',
    'sssssssssssss',
  ),
  /** 泳池：一池水上的波纹，池边石沿 */
  clubpool: S(
    'SSSSSSSSSSSSS',
    'SaaaaaaaaaaaS',
    'SaAAaaaAAaaaS',
    'SaaaaaaaaaaaS',
    'SaaaAAaaaAAaS',
    'SaaaaaaaaaaaS',
    'SaAAaaaAAaaaS',
    'SaaaaaaaaaaaS',
    'SSSSSSSSSSSSS',
  ),
  /** 高尔夫：一片果岭、一个洞、一面旗、一处沙坑 */
  clubgolf: S(
    '......SRRR...',
    '......SRR....',
    '...PPPSPPP...',
    '.PPPPPSPPPPP.',
    'PPPPPPKPPPPPP',
    'PPPPPPPPPPXXP',
    '.PPPPPPPPXXX.',
    '..pPPPPPPpp..',
    '....ppppp....',
  ),
  /** 美食广场：一辆餐车，掀起的窗板、条纹篷、两个轮子 */
  clubfood: S(
    '.RWRWRWRWRW..',
    '.RWRWRWRWRW..',
    '.SSSSSSSSSSS.',
    '.SdddddddSaS.',
    '.SdTdXdRdSaS.',
    '.SSSSSSSSSSS.',
    '.SSSSSSSSSSS.',
    '..dd.....dd..',
    '..dd.....dd..',
  ),
  // ── 分图（clubvista）和整座内场 ──
  /** 到达：一辆公交车（侧面）停在站牌边 */
  arrive: S(
    '..........nnn',
    '..........nWn',
    'SSSSSSSSS.nnn',
    'SAASAASAS..d.',
    'SAASAASAS..d.',
    'SSSSSSSSS..d.',
    'SSSSSSSSS..d.',
    '.dd...dd...d.',
    'ddddddddddddd',
  ),
  /** 歇脚：一汪水、一棵棕榈、一把伞 */
  oasis: S(
    '..PP.PP......',
    '.PPPPPPP..WWW',
    '..PPtPP.WWWWW',
    '....t......S.',
    '....t..AAA.S.',
    '.XXXtXAAAAAAX',
    'XXXXXAAaAAAAA',
    'XXXXXXAAAAAXX',
    '.XXXXXXXXXXX.',
  ),
  /** 练习场：一面练习墙前面一筐球 */
  practice: S(
    'SSSSSSSSSSSSS',
    'SdSdSdSdSdSdS',
    'SSSSSSSSSSSSS',
    '.............',
    '...SSSSSSS...',
    '...SgGgGgS...',
    '...SGgGgGS...',
    '...SSSSSSS...',
    '...d.....d...',
  ),
  /** 内场：大门的拱 + 门里两片球场 */
  club: S(
    '..TTTTTTTTT..',
    '.TTWWWWWWWTT.',
    '.TT.......TT.',
    '.Tt.bbbbb.tT.',
    '.Tt.bWbWb.tT.',
    '.Tt.bbbbb.tT.',
    '.Tt.......tT.',
    '.Tt.XXXXX.tT.',
    'XXXXXXXXXXXXX',
  ),
  /** 会所大堂（室内）：一张长沙发 */
  lobby: S(
    '.............',
    '..TTTTTTTTT..',
    '.TtttttttttT.',
    '.TtttttttttT.',
    'TTTTTTTTTTTTT',
    'TtTTTTTTTTTtT',
    'TtTTTTTTTTTtT',
    'TTTTTTTTTTTTT',
    '.u.........u.',
  ),
  /** 小镇（clubgame 的第二个世界）：主街上两间店（红、蓝雨棚）、中间一棵棕榈，门前一条有虚线的马路 */
  town: S(
    '......P......',
    '.RRRR.PP.BBBB',
    '.rrrr.t..bbbb',
    '.WWWW.t..WWWW',
    '.WnWW.t..WnWW',
    '.WnWW.t..WnWW',
    'SSSSSSSSSSSSS',
    'ddddddddddddd',
    'dWWddWWddWWdd',
  ),
  // ── 门诊楼（clubvista 的 clinic / clinic2f / yard；MAP-3，2026-12-01）：出口小箭头旁边的剪影，一个目的地一个样子 ──
  /** 后院球场：一把网球拍（红框、奶油弦）斜着，右上一颗球 */
  yard: S(
    '..rrrr....GG.',
    '.rWwWwr..GGg.',
    '.rwWwWr...g..',
    '.rWwWwr......',
    '..rrrr.......',
    '....tt.......',
    '.....tt......',
    '......tu.....',
    '.......uu....',
  ),
  /** 回家（正门出去 = 睡觉）：一间小房子（红顶、奶油墙、木门、亮着的窗），左上一弯月亮 */
  home: S(
    'YY....R......',
    '.Y..RRRRR....',
    'YY.RRRRRRR...',
    '..RRRRRRRRR..',
    '...WWWWWWW...',
    '...WYYWttW...',
    '...WYYWttW...',
    '...WWWWttW...',
    '.ddddddddddd.',
  ),
  /** 门诊楼（后院回去的门）：一栋白楼，墙上一个绿十字，门两边两扇窗 */
  clinic: S(
    '.............',
    '.WWWWWWWWWWW.',
    '.WWWWWPWWWWW.',
    '.WWWWPPPWWWW.',
    '.WWWWWPWWWWW.',
    '.WAAWWWWWAAW.',
    '.WAAWWttWAAW.',
    '.WWWWWttWWWW.',
    'ddddddddddddd',
  ),
  /** 上楼：一段往右上去的台阶（踏面亮、立面暗），左上一个往右上的小箭头 */
  'stairs-up': S(
    'YYY......TTTT',
    '.YY......tttt',
    'Y.Y...TTTuuuu',
    '......tttuuuu',
    '...TTTuuuuuuu',
    '...tttuuuuuuu',
    'TTTuuuuuuuuuu',
    'tttuuuuuuuuuu',
    'uuuuuuuuuuuuu',
  ),
  /** 下楼：一段往右下去、落进暗处的台阶，右上一个往右下的小箭头 */
  'stairs-down': S(
    'TTTT......Y.Y',
    'tttt......YY.',
    'uuuuTTT...YYY',
    'uuuuttt......',
    'uuuuuuuTTT...',
    'uuuuuuuttt...',
    'uuuuuuuuuuTTT',
    'uuuuuuuuuuttt',
    'uuuuuuuuuunnn',
  ),
};

// 同一块地的别名：分图的中心球场就是内场的中心球场；world 代理的新图按 clubvista/text.ts 的 CAST_SCENE 对上
PLACES.court = PLACES.clubstadium;
PLACES.plaza = PLACES.clubplaza;
PLACES.street = PLACES.clubclay;
PLACES.academy = PLACES.clubcourts;
PLACES.golf = PLACES.clubgolf;
PLACES.food = PLACES.clubfood;

/** 没画过剪影的地方：一块围着矮墙的小院子 */
const GENERIC = S(
  '.............',
  '.SSSSSSSSSSS.',
  '.SXXXXXXXXXS.',
  '.SXXPPXXXXXS.',
  '.SXPPPPXXXXS.',
  '.SXXPPXXXXXS.',
  '.SXXXXXXXXXS.',
  '.SSSS...SSSS.',
  '.............',
);

/** 地方的 id → 剪影（没有就是通用的小院子） */
export const placeSprite = (id: string): Sprite => PLACES[id] ?? GENERIC;
