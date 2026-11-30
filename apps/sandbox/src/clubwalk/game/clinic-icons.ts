// S6 穿线台 + 设施故障的像素图标（registerIcons，同 clubsite/hud/icons.ts 的画法和颜色键：大写亮档、小写中 / 暗档；描边和投影自动加）。
// 症状（手肘、出底线、震手、断线）、方子（降磅、加磅、软线、硬线、避震器、握把、上课、理疗）、线索（表盘、眼睛）、
// 坏的东西（发球机、记分牌、喷雾管）、修法（插头、电闸、线、太阳、胶带、阀门）。
import { CAST } from '../../clubsite/cast';
import { CLOTH, HAIR, SKIN } from '../../clubsite/cast/colors';
import { iconSpriteOf, registerActionIcon, registerIcons, iconRows as S } from '../../clubsite/hud';
import type { Sprite } from '../../clubsite/hud/sprite';

/** 圆表盘 + 箭头（降磅 = 蓝箭头朝下，加磅 = 红箭头朝上） */
const dial = (a: string, up: boolean) => {
  const arrow = up
    ? [
        '.......AA.......',
        '......AAAA......',
        '.....AAAAAA.....',
        '.......AA.......',
        '.......AA.......',
        '.......AA.......',
      ]
    : [
        '.......AA.......',
        '.......AA.......',
        '.......AA.......',
        '.....AAAAAA.....',
        '......AAAA......',
        '.......AA.......',
      ];
  const art = arrow.map((r) => r.replaceAll('A', a));
  const ring = [
    '.....SSSSSS.....',
    '...SSWWWWWWSS...',
    '..SWWWWWWWWWWS..',
    '.SWWWWWWWWWWWWS.',
    '.SWWWWWWWWWWWWS.',
    'SWWWWWWWWWWWWWWS',
    'SWWWWWWWWWWWWWWS',
    'SWWWWWWWWWWWWWWs',
    '.SWWWWWWWWWWWWs.',
    '.SWWWWWWWWWWWWs.',
    '..sWWWWWWWWWWs..',
    '...ssWWWWWWss...',
    '.....ssssss.....',
  ];
  // 箭头压在表盘第 3..8 行
  return S(
    ...ring.map((row, i) => {
      const k = i - 3;
      if (k < 0 || k >= art.length) return row;
      return [...row].map((ch, j) => (art[k][j] !== '.' ? art[k][j] : ch)).join('');
    }),
  );
};

/** 一个人的大头（帽子、头发、脸、眼镜 / 胡子、衣服）：转盘上"交给戴尔"用他的脸，不用手 */
function headIcon(id: string): Sprite {
  const p = CAST.get(id);
  const lk = p?.look;
  const hat = lk?.hat ? CLOTH[lk.hat.color][0] : lk ? HAIR[lk.hair][1] : 0x888888;
  return {
    rows: [
      '....CCCCCC....',
      '...CCCCCCCC...',
      '..CCCCCCCCCCC.',
      '..HFFFFFFFFH..',
      '..FFKKFFKKFF..',
      '..FFFFFFFFFF..',
      '..FFFMMMMFFF..',
      '...FFFFFFFF...',
      '....FFFFFF....',
      '..SSSSSSSSSS..',
      '.SSSSSSSSSSSS.',
      'SSSSSSSSSSSSSS',
    ],
    keys: {
      C: hat,
      H: lk ? HAIR[lk.hair][1] : 0x888888,
      F: lk ? SKIN[lk.skin][0] : 0xe0b090,
      M: lk?.facial ? HAIR[lk.hair][1] : lk ? SKIN[lk.skin][1] : 0xc09070,
      S: lk ? CLOTH[lk.shirt][0] : 0x8060a0,
    },
  };
}

/** 在一个图标上画一个红叉（复诊时转盘上"上回开过的"） */
function crossed(sp: Sprite): Sprite {
  const h = sp.rows.length;
  const w = Math.max(...sp.rows.map((r) => r.length));
  const rows = sp.rows.map((r, y) =>
    [...r.padEnd(w, '.')]
      .map((ch, x) => {
        const a = Math.round((x / (w - 1)) * (h - 1));
        const b = Math.round(((w - 1 - x) / (w - 1)) * (h - 1));
        return Math.abs(a - y) <= 0 || Math.abs(b - y) <= 0 ? 'R' : ch;
      })
      .join(''),
  );
  return { rows, keys: sp.keys };
}

let done = false;
export function registerClinicIcons(): void {
  if (done) return;
  done = true;
  registerIcons({
    // ── 症状 ──
    /** 手肘疼：弯着的胳膊，手肘边上几道红 */
    's6-elbow': S(
      '.........FFF....',
      '........FFFFF...',
      '........FFFFf...',
      '.........FFf....',
      '.........FFf....',
      '.........FFf....',
      '.........FFf.R..',
      '.........FFf..R.',
      'BBBBBBFFFFFf....',
      'BBBBBBFFFFFf.RR.',
      'bbbbbbffffff....',
      '..............R.',
      '.............R..',
    ),
    /** 好感：一颗心 */
    's6-heart': S(
      '..RRR...RRR..',
      '.RWRRR.RRRRr.',
      'RWRRRRRRRRRRr',
      'RRRRRRRRRRRRr',
      'RRRRRRRRRRRrr',
      '.RRRRRRRRRrr.',
      '..RRRRRRRrr..',
      '...RRRRRrr...',
      '....RRRrr....',
      '.....Rrr.....',
      '......r......',
    ),
    /** 球老出底线：白线、一道弧线越过线、球落在线外 */
    's6-long': S(
      '...........GGg..',
      '..........GGGGg.',
      '..........GGGGh.',
      '...........ghh..',
      '........w.......',
      '......w.........',
      '....w...........',
      'ZZZZZZZZZZZZZZZZ',
      'zzzzzzzzzzzzzzzz',
      '..w.............',
      '.w..............',
      'w...............',
    ),
    /** 拍子震手：拍子两边的折线 */
    's6-buzz': S(
      '.....BBBBBB.....',
      '....BWdWdWdB....',
      '.R..BdWdWdWB..R.',
      'R...BWdWdWdB...R',
      '.R..BdWdWdWB..R.',
      'R...bBWdWdBb...R',
      '.R...bbBBbb...R.',
      '.......TT.......',
      '.......Tt.......',
      '.......RR.......',
      '.......Rr.......',
      '.......rm.......',
    ),
    /** 线老断：拍面中间断开一个洞 */
    's6-snap': S(
      '....BBBBBBBB....',
      '...BWdWdWdWdB...',
      '..BWdWd..dWdWB..',
      '..BdWR....RWdB..',
      '..BWd......dWB..',
      '..BdWR....RWdB..',
      '..BWdWd..dWdWB..',
      '...BdWdWdWdWB...',
      '....bbBBBBbb....',
      '.......TT.......',
      '.......Tt.......',
      '.......Rr.......',
    ),
    // ── 方子 ──
    's6-lower': dial('A', false),
    's6-raise': dial('R', true),
    /** 换软线：一卷草色的软线（圆的） */
    's6-soft': S(
      '....XXXXXXXX....',
      '..XXxxxxxxxxXX..',
      '.XxxXXXXXXXXxxX.',
      'XxxX........XxxX',
      'XxX..XXXXXX..XxX',
      'XxX.XxxxxxxX.XxX',
      'XxX.Xx....xX.XxX',
      'XxX.Xx..XXxX.XxX',
      'XxX.XxXXxxX..XxX',
      'XxX..XxxxX...XxX',
      'XxxX..XXX...XxxX',
      '.XxxXXXXXXXXxxX.',
      '..XXxxxxxxxxXX..',
      '....XXXXXXXX....',
    ),
    /** 换硬线：一卷灰的硬线（方的） */
    's6-poly': S(
      'SSSSSSSSSSSSSSSS',
      'SssssssssssssssS',
      'SsSSSSSSSSSSSSsS',
      'SsS..........SsS',
      'SsS.SSSSSSSS.SsS',
      'SsS.SssssssS.SsS',
      'SsS.Ss....sS.SsS',
      'SsS.Ss.SSSsS.SsS',
      'SsS.Ss.SssSS.SsS',
      'SsS.SSSSs....SsS',
      'SsS..........SsS',
      'SsSSSSSSSSSSSSsS',
      'SssssssssssssssS',
      'dddddddddddddddd',
    ),
    /** 加避震器：拍面下沿夹着一个红的小橡胶 */
    's6-damp': S(
      '....BBBBBBBB....',
      '...BWdWdWdWdB...',
      '..BWdWdWdWdWdB..',
      '..BdWdWdWdWdWB..',
      '..BWdWdWdWdWdB..',
      '..BdWdWdWdWdWB..',
      '..BWdWdWdWdWdB..',
      '...BdWdRRRWdB...',
      '....bbRRrRRb....',
      '.......RRr......',
      '.......TT.......',
      '.......Tt.......',
    ),
    /** 加大握把：缠着蓝手胶的拍柄，两边小箭头往外 */
    's6-grip': S(
      '.....SSSSSS.....',
      '.....SssssS.....',
      '....BBBBBBBB....',
      '....BbbBBBBb....',
      '....bBBbbBBB....',
      'W...BBBBBbbB...W',
      'WW..BbbBBBBb..WW',
      'W...bBBbbBBB...W',
      '....BBBBBbbB....',
      '....BbbBBBBb....',
      '....bBBbbBBB....',
      '....nnnnnnnn....',
      '.....nnnnnn.....',
    ),
    /** 去上课：教练的哨子 */
    's6-lesson': S(
      '..rr............',
      '.r..r...........',
      '.r...r..........',
      '..r...rSSSSSSS..',
      '......SSWWWWSSS.',
      '.....SSWSSSSWSSs',
      '.....SSWSddSWSSs',
      '.....SSWSddSWSs.',
      '......SSWWWWSs..',
      '.......ssssss...',
    ),
    /** 去看理疗：白药箱 + 红十字 */
    's6-physio': S(
      '.....SSSSSS.....',
      '.....S....S.....',
      '..WWWWWWWWWWWW..',
      '.WWWWWWRRWWWWWW.',
      '.WWWWWWRRWWWWWw.',
      '.WWWWRRRRRRWWWw.',
      '.WWWWRRRRRRWWWw.',
      '.WWWWWWRRWWWWWw.',
      '.WWWWWWRRWWWWWw.',
      '.wWWWWWWWWWWWww.',
      '..wwwwwwwwwwww..',
    ),
    // ── 线索 ──
    /** 看他挥拍：眼睛 */
    's6-eye': S(
      '....dddddddd....',
      '..ddWWWWWWWWdd..',
      '.dWWWWaaaaWWWWd.',
      'dWWWWaaKKaaWWWWd',
      'dWWWWaKKKKaWWWWd',
      '.dWWWWaaaaWWWWd.',
      '..ddWWWWWWWWdd..',
      '....dddddddd....',
    ),
    /** 磅数：表盘 + 指针 */
    's6-gauge': S(
      '.....SSSSSS.....',
      '...SSWWWWWWSS...',
      '..SWWWWWWWWWWS..',
      '.SWWRWWWWWWBWWS.',
      '.SWWWRWWWWWWWWS.',
      'SWWWWWRWWWWWWWWS',
      'SWWWWWWRdWWWWWWS',
      'SWWWWWWddWWWWWWS',
      'ssssssssssssssss',
    ),
    // ── 坏的东西 ──
    /** 发球机：蓝箱子、顶上一排球、嘴里卡着一个 */
    's6-machine': S(
      '...GGg.GGg.GGg..',
      '..BBBBBBBBBBBB..',
      '..BWWWWWWWWWWB..',
      '..BWBBBBBBBBWB..',
      '..BWBnnnnnnBWB..',
      'GGBWBnnnnnnBWB..',
      'ghBWBBBBBBBBWB..',
      '..BbbbbbbbbbbB..',
      '..nn........nn..',
      '.SddS......SddS.',
    ),
    /** 记分牌：一半黑着 */
    's6-board': S(
      'BBBBBBBBBBBBBBBB',
      'BnnnnnnnnnnnnnnB',
      'BnWWnWWnnnnnnnnB',
      'BnWnnnWnnnnnnnnB',
      'BnWWnWWnnnnnnnnB',
      'BnnnnnnnnnnnnnnB',
      'BBBBBBBBBBBBBBBB',
      '.....dd..dd.....',
      '.....dd..dd.....',
      '.....dd..dd.....',
    ),
    /** 喷雾管：一根管子在滴水 */
    's6-mist': S(
      'SSSSSSSSSSSSSSSS',
      'ssssssssssssssss',
      '..A....A....A...',
      '..a....a....a...',
      '.......A........',
      '..A....a....A...',
      '..a.........a...',
    ),
    // ── 修法 ──
    /** 插好电源：插头 */
    's6-plug': S(
      '....SS...SS.....',
      '....SS...SS.....',
      '..WWWWWWWWWWW...',
      '..WWWWWWWWWWWw..',
      '..WWWWWWWWWWWw..',
      '..wWWWWWWWWWww..',
      '...wwwwwwwwww...',
      '......dddd......',
      '.......dd.......',
      '.......dd.......',
      '........dd......',
      '.........ddd....',
    ),
    /** 推上电闸：灰盒子里一个红闸把 */
    's6-breaker': S(
      '..SSSSSSSSSSSS..',
      '..SddddddddddS..',
      '..Sd...RR...dS..',
      '..Sd...RR...dS..',
      '..Sd..RRRR..dS..',
      '..Sd..dddd..dS..',
      '..Sd..dddd..dS..',
      '..Sd........dS..',
      '..SSSSSSSSSSSS..',
      '..ssssssssssss..',
    ),
    /** 插紧线：两个接头一根线 */
    's6-cable': S(
      '.SS.............',
      'SSSS............',
      'SSSSdd..........',
      '.SS...dd........',
      '........dd......',
      '..........dd.SS.',
      '............SSSS',
      '............SSSS',
      '.............SS.',
    ),
    /** 拔电晾干：太阳 */
    's6-sun': S(
      '.......Y........',
      '..Y....Y....Y...',
      '...Y.......Y....',
      '......YYYY......',
      '.....YYYYYY.....',
      'YY..YYYYYYYY..YY',
      '....YYYYYYyy....',
      '.....YYYyyy.....',
      '......yyyy......',
      '...y.......y....',
      '..y....y....y...',
      '.......y........',
    ),
    /** 缠胶带：一卷银胶带 */
    's6-tape': S(
      '....SSSSSSS.....',
      '..SSSSSSSSSSS...',
      '.SSSSsssssSSSS..',
      '.SSSs.....sSSS..',
      '.SSSs.....sSSS..',
      '.SSSs.....sSSSSS',
      '.SSSSsssssSSSSSS',
      '..SSSSSSSSSSS...',
      '....sssssss.....',
    ),
    /** 碎心（回来更疼了） */
    's6-heartbreak': S(
      '..RRR...RRR..',
      '.RWRR..RRRRr.',
      'RWRRR.RRRRRRr',
      'RRRR..RRRRRRr',
      'RRRRR..RRRRrr',
      '.RRRR.RRRRrr.',
      '..RRR..RRrr..',
      '...RRR.Rrr...',
      '....RR.rr....',
      '.....R.r.....',
    ),
    /** 点赞（开对了的人，第二天在场上） */
    's6-thumb': S(
      '....FF......',
      '...FFf......',
      '...FFf......',
      '..FFFf......',
      'BBFFFFFFFFF.',
      'BBFFFFFFFFf.',
      'BBFFFFFFFf..',
      'BBFFFFFFFf..',
      'BBfFFFFFf...',
      'BBfffffff...',
    ),
    /** 说（对他说一句：去看理疗 / 去上课 / 去找戴尔）：对话框里一个红感叹号，和"问"（三个点）分开 */
    's6-tell': S(
      '..WWWWWWWWWWWWW...',
      '.WWWWWWWRRWWWWWW..',
      'WWWWWWWWRRWWWWWWw.',
      'WWWWWWWWRRWWWWWWw.',
      'WWWWWWWWRRWWWWWWw.',
      'WWWWWWWWWWWWWWWWw.',
      'WWWWWWWWRRWWWWWWw.',
      'WWWWWWWWWWWWWWWww.',
      '.wwWWWWWWWWWWwww..',
      '...wwwWWwwwwww....',
      '.....wWw..........',
      '....wWw...........',
      '...ww.............',
    ),
    /** 开方：一张夹板上的方子 */
    's6-rx': S(
      '....SSSS....',
      '.TTTSddSTTT.',
      '.TWWWWWWWWT.',
      '.TWRRWWWWWT.',
      '.TWRWRWWWWT.',
      '.TWRRWWddWT.',
      '.TWRWRWWWWT.',
      '.TWWWWddddT.',
      '.TWWWWWWWWT.',
      '.TWddddddWT.',
      '.TWWWWWWWWT.',
      '.TTTTTTTTTT.',
    ),
    /** 掏出卡住的球：一把夹子夹着一个球 */
    's6-tongs': S(
      '..S......S......',
      '..SS....SS......',
      '...SS..SS.......',
      '....SSSS........',
      '.....SS.........',
      '....SSSS........',
      '...SS..SS.GGg...',
      '..SS....GGGGg...',
      '..S.....GGGGh...',
      '.........ghh....',
    ),
    /** 关小阀门：管子上一个红手轮 */
    's6-valve': S(
      '....RRRRRRR.....',
      '...R...R...R....',
      '..R....R....R...',
      '..RRRRRRRRRRR...',
      '..R....R....R...',
      '...R...R...R....',
      '....RRRRRRR.....',
      '.......S........',
      'SSSSSSSSSSSSSSSS',
      'ssssssssssssssss',
      'dddddddddddddddd',
    ),
  });
  registerIcons({ 's6-dale': headIcon('dale'), 's6-teo': headIcon('teodora') });
  for (const r of ['lower', 'raise', 'soft', 'poly', 'damp', 'grip', 'lesson', 'physio'])
    registerIcons({ [`s6-${r}-x`]: crossed(iconSpriteOf(`s6-${r}`)) });
  registerActionIcon('看他挥拍', 's6-eye');
  registerActionIcon('看挥拍', 's6-eye');
  registerActionIcon('开方', 's6-rx');
  registerActionIcon('看拍子', 'racket');
  registerActionIcon('看黑板', 's6-lesson');
}

/** 方子 → 图标 */
export const REMEDY_ICON: Record<string, string> = {
  lower: 's6-lower',
  raise: 's6-raise',
  soft: 's6-soft',
  poly: 's6-poly',
  damp: 's6-damp',
  grip: 's6-grip',
  lesson: 's6-lesson',
  physio: 's6-physio',
  hand: 's6-dale',
};

/** 修法 → 图标 */
export const FIX_ICON: Record<string, string> = {
  clear: 's6-tongs',
  plug: 's6-plug',
  swap: 'ball',
  breaker: 's6-breaker',
  cable: 's6-cable',
  dry: 's6-sun',
  tighten: 'wrench',
  tape: 's6-tape',
  valve: 's6-valve',
};
