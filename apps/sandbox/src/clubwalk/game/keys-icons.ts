// S3 钥匙的像素图标（同 clubsite/hud/icons.ts 的画法和颜色键：K 墨、W/w/v 奶油、Y/y/o 金、B/b/n 俱乐部蓝、R/r/m 红橙、
// T/t/u 木、G/g/h 网球绿、S/s/d 冷灰金属、P/p/q 棕榈绿、A/a/c 水、F/f 皮肤、Z/z 白）。描边、投影由 sprite.ts 自动加。
import { registerActionIcon } from '../../clubsite/hud';
import { registerIcons, iconRows as S } from '../../clubsite/hud/icons';

export const KEY_ICONS = {
  /** 钥匙串：一个铁环挂两把钥匙（金、蓝牌） */
  's3-ring': S(
    '....SSSSS.......',
    '...Ss...sS......',
    '..Ss.....sS.....',
    '..S.......S.....',
    '..S.......S.....',
    '..sS.....Sd.....',
    '...YY..BBd......',
    '..YyyY.BbBb.....',
    '..YyoY.BBBB.....',
    '...Yo..bbbb.....',
    '...Yo...Ss......',
    '...Yyo..Ss......',
    '...Yo...Sss.....',
    '...Yyo..Ss......',
    '...Yo...Sss.....',
    '....o....d......',
  ),
  /** 证书：奶油纸、几行字、红色火漆印 */
  's3-cert': S(
    'WWWWWWWWWWWWw.',
    'WWWWWWWWWWWWw.',
    'WWssssssssWWw.',
    'WWWWWWWWWWWWw.',
    'WWssssssWWWWw.',
    'WWWWWWWWWWWWw.',
    'WWssssWWWRRWw.',
    'WWWWWWWWRRRRw.',
    'WWWWWWWWRRRmw.',
    'WWWWWWWWWRmWw.',
    'wwwwwwwwwRwmw.',
    '.........R.m..',
  ),
  /** 认识谁：两个人的上半身（一前一后） */
  's3-who': S(
    '......KKK.....',
    '.KKK.KFFFK....',
    'KFFFKKFFFK....',
    'KFFFK.FFF.....',
    '.FFF.BBBBB....',
    'RRRRRBbBBBB...',
    'RrRRRBbBBBBb..',
    'RrRRRBbBBBBb..',
    'RrRRRBbBBBBb..',
    'mmmmmbbbbbbb..',
  ),
  /** 去过哪：红色地图钉 */
  's3-been': S(
    '...RRRR...',
    '..RRRRRm..',
    '.RRWWRRmm.',
    '.RRWWRRmm.',
    '.RRRRRRmm.',
    '..RRRRmm..',
    '...RRmm...',
    '....Rm....',
    '....m.....',
  ),
  /** 做过什么：蓝绶带 + 金奖牌（中间一颗星） */
  's3-did': S(
    '..BB....BB..',
    '..BbB..BbB..',
    '...BbBBbB...',
    '....BbbB....',
    '...YYYYYY...',
    '..YYYWYYyY..',
    '.YYYWWWYyyY.',
    '.YYWWWWWyyY.',
    '.YYYWWWYyyo.',
    '..YYWyWYyo..',
    '...yyyyyo...',
  ),
  /** 锁 */
  's3-lock': S(
    '...SSSS...',
    '..Ss..sS..',
    '..S....S..',
    '..S....S..',
    '.YYYYYYYo.',
    '.YYYKKYYo.',
    '.YYYKKYYo.',
    '.YYYYKYYo.',
    '.YYYYKYYo.',
    '.yyyyyyyo.',
  ),
  /** 换来的：往上的绿箭头 */
  's3-gain': S('...PP...', '..PPPp..', '.PPPPpp.', 'PPPPPppq', '..PPpp..', '..PPpp..', '..PPpp..', '..qqqq..'),
  /** 好感：一颗心 */
  's3-heart': S('.RR...RR.', 'RWRR.RRRm', 'RWRRRRRRm', 'RRRRRRRRm', '.RRRRRRm.', '..RRRRm..', '...RRm...', '....m....'),
  /** 花掉的时间：钟 */
  's3-hours': S(
    '...WWWWW...',
    '..WWWKWWWw.',
    '.WWWWKWWWWw',
    '.WWWWKWWWWw',
    '.WWWWKKKKWw',
    '.WWWWWWWWWw',
    '..WWWWWWWw.',
    '...wwwww...',
  ),
  /** 器材间：红顶小屋、木墙、门 */
  's3-shed': S(
    '......RR......',
    '....RRRRRR....',
    '..RRRRRRRRRR..',
    'RRRRRRRRRRRRRm',
    '.TTTTTTTTTTTt.',
    '.TTTTuuuuTTTt.',
    '.TTTTuuuuTTTt.',
    '.TTTTuuuYTTTt.',
    '.TTTTuuuuTTTt.',
    '.ttttuuuuttt..',
  ),
  /** 会员日帐篷：红白条纹顶、两根柱 */
  's3-tent': S(
    '......YY......',
    '....RWRWRW....',
    '..RWRWRWRWRW..',
    'RWRWRWRWRWRWRW',
    'mvmvmvmvmvmvmv',
    '.S..........S.',
    '.S..BBBBBB..S.',
    '.S..BbbbbB..S.',
    '.s..bbbbbb..s.',
  ),
  /** 日落吧：一杯啤酒 */
  's3-bar': S(
    '.WWWWWW....',
    'WWWWWWWW...',
    'YYYYYYYwSS.',
    'YYWYYYYyS.S',
    'YYWYYYYyS.S',
    'YYWYYYYyS.S',
    'YYYYYYYySS.',
    'YYYYYYYy...',
    'oooooooo...',
  ),
  /** 裁判证：哨子 */
  's3-whistle': S(
    'KK..........',
    '.K..........',
    '..K.SSSSSSSS',
    '..SSSssssssd',
    '.SSSSsddddd.',
    'SSKKSSs.....',
    'SSKKSSs.....',
    'SSSSSsd.....',
    '.ssssd......',
  ),
  /** 报纸 */
  's3-news': S(
    'WWWWWWWWWWWWw',
    'WKKKKKKKKKKWw',
    'WWWWWWWWWWWWw',
    'WsssssWAAAAWw',
    'WWWWWWWAaaAWw',
    'WsssssWAAAAWw',
    'WWWWWWWWWWWWw',
    'WssssssssssWw',
    'WWWWWWWWWWWWw',
    'wwwwwwwwwwwww',
  ),
  /** 青训角：锥桶 + 小球 */
  's3-junior': S(
    '.....RR.......',
    '.....RR.......',
    '....WWWW......',
    '....RRRm......',
    '...RRRRmm.....',
    '...WWWWWW.GGg.',
    '..RRRRRRmmGgh.',
    '.RRRRRRRRmmhh.',
    'mmmmmmmmmmm...',
  ),
  /** 1994 的老记分牌：蓝板白字 */
  's3-board': S(
    'TTTTTTTTTTTTTTt',
    'TBBBBBBBBBBBBBt',
    'TBWWWBBBWBWBBBt',
    'TBWBWBBBWBWBBBt',
    'TBWWWBBBWWWBBBt',
    'TBBBWBBBBBWBBBt',
    'TBWWWBBBBBWBBBt',
    'TBBBBBBBBBBBBBt',
    'ttttttttttttttt',
    '..u.........u..',
  ),
  /** 对墙：砖墙 + 一颗球 */
  's3-wall': S(
    'TTTuTTTTuTTT..',
    'TTTuTTTTuTTT..',
    'uuuuuuuuuuuu..',
    'TuTTTTuTTTTu..',
    'TuTTTTuTTGGg..',
    'uuuuuuuuuGgh..',
    'TTTuTTTTuThh..',
    'TTTuTTTTuTTT..',
    'uuuuuuuuuuuu..',
  ),
  /** 相机（给总编拍照） */
  's3-camera': S(
    '...KKK.......',
    '.SSSSSSSSSSS.',
    'SSSSSSSSSSSSd',
    'SSSKKKKKSSWSd',
    'SSKAAAAAKSSSd',
    'SSKAWaacKSSSd',
    'SSKAaaccKSSSd',
    'SSSKKKKKSSSSd',
    '.ddddddddddd.',
  ),
  /** 镇子：两栋小楼 */
  's3-town': S(
    '...RRR......',
    '..RRRRR.....',
    '.RRRRRRRBBB.',
    '..WWWWW.BBB.',
    '..WsWsW.WWWw',
    '..WWWWW.WsWw',
    '..WsWsW.WWWw',
    '..WWuWW.WsWw',
    '..WWuWW.WWWw',
  ),
} as const;

registerIcons(KEY_ICONS);

// 动作键：名字 → 图标（HUD 按名字猜不准的）
for (const [label, icon] of [
  ['要钥匙', 's3-lock'],
  ['办证', 's3-cert'],
  ['取证', 's3-cert'],
  ['登广告', 's3-news'],
  ['办会员日', 's3-tent'],
  ['拍照', 's3-camera'],
  ['买一桶新球', 'ball'],
  ['交照片', 's3-camera'],
  ['交新球', 'ball'],
  ['陪戴尔坐坐', 's3-heart'],
  ['看他打球', 's3-been'],
  ['和总编聊聊', 'talk'],
  ['和教练聊聊', 'talk'],
] as const)
  registerActionIcon(label, icon);

/** 四种钥匙的图标 */
export const KIND_ICON = { cert: 's3-cert', who: 's3-who', been: 's3-been', did: 's3-did' } as const;
