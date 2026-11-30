// valley.html：小镇和山谷的独立页面（mountValley 在 town.ts）。默认还嵌着整座旧俱乐部（clubwalk）作对照；
// ?gate=1 = 游戏里的样子（俱乐部那块换成大门，见 town.ts 的 ValleyOpts.gate；这个页面里走到大门 / 公交站棚只出一个提示）。
import '../clubsite/render/colors';
import { mountValley } from './town';

mountValley({
  // 像素界面 + 游戏层（大脚怪 S 档，docs/lab/2026-11-26-stier：S3 镇上的钥匙、S8 听证会在这一页能玩）：?hud=old 回到旧界面（游戏层也跟着关）
  pixelHud: true,
  leave(how) {
    const w = window as unknown as { __walk?: { play?: { toast(t: string, s?: number): void } } };
    w.__walk?.play?.toast(how === 'bus' ? '（游戏里：坐公交回俱乐部）' : '（游戏里：进门回到达）', 2.5);
  },
});
