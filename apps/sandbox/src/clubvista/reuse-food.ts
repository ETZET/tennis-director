// 餐车院子（food）只读复用的资产：clubfood 的八家餐车、凉棚、长桌、野餐桌、伞、回收站、回收台、补货堆、手推车、草皮角、垃圾袋、托盘；
// 鲜果水是 clubplaza 的饮料车。id 都带 food: 前缀。clubvista 的调色板是这些场景调色板的超集（palette.ts 并了 FOOD_PAL），能直接拿这里的 ctx 建。
// 夜里要亮的（凉棚的灯、串灯）包一层 userData.night（daylight 调 setOn）。要改样子就复制到 assets/food-*.ts 再改。
import type * as THREE from 'three';
import { build as binStation } from '../clubfood/assets/bin-station';
import { build as cartChurros } from '../clubfood/assets/cart-churros';
import { build as cartPaletas } from '../clubfood/assets/cart-paletas';
import { build as festoon } from '../clubfood/assets/festoon';
import { build as foodTray } from '../clubfood/assets/food-tray';
import { build as handTruck } from '../clubfood/assets/hand-truck';
import { build as lawnGames } from '../clubfood/assets/lawn-games';
import { build as longTable } from '../clubfood/assets/long-table';
import { build as patioUmbrella } from '../clubfood/assets/patio-umbrella';
import { build as picnicTable } from '../clubfood/assets/picnic-table';
import { build as supplyStack } from '../clubfood/assets/supply-stack';
import { build as trailerBurger } from '../clubfood/assets/trailer-burger';
import { build as trashBag } from '../clubfood/assets/trash-bag';
import { build as trayReturn } from '../clubfood/assets/tray-return';
import { build as truckCoffee } from '../clubfood/assets/truck-coffee';
import { build as truckPizza } from '../clubfood/assets/truck-pizza';
import { build as truckTaco } from '../clubfood/assets/truck-taco';
import { build as tuktukBoba } from '../clubfood/assets/tuktuk-boba';
import { build as drinksCart } from '../clubplaza/assets/drinks-cart';
import type { AssetBuild, AssetCtx } from './ctx';

const as = (b: unknown) => b as AssetBuild;

/**
 * 换色（第 2 轮评判："一屏只有一个最鲜艳的暖色"，三辆车 + 粉伞 + 条纹棚排成一排）：原样建，只把几个材质名换掉 ——
 * 不改资产的形状、不复制文件。披萨车车身番茄红 → 陶土砖色（窑砖那一档）；冰棍车的粉伞 → 奶白；吉事果车的芥末黄 + 红条篷 → 旧木 + 奶白。
 * 第 3 轮：奶茶三轮的薰衣草 → 燕麦奶白、粉吸管 → 陶土；沙包板的回收蓝 / 番茄红 → 原木 + 陶土。
 * 一屏最饱和的暖色只留橙色塔可车（能走进去、高峰出餐的那辆）。
 */
const recolor =
  (b: unknown, swap: Record<string, string>): AssetBuild =>
  (ctx: AssetCtx) => {
    const mat = ctx.mat.bind(ctx);
    const c = { ...ctx, mat: (k: string, o?: unknown) => mat((swap[k] ?? k) as never, o as never) } as AssetCtx;
    return (b as AssetBuild)(c);
  };

/** 有 setLit(k) 的（凉棚、串灯）：天黑自动亮 */
const lit =
  (b: unknown): AssetBuild =>
  (ctx: AssetCtx) => {
    const g = (b as AssetBuild)(ctx) as THREE.Object3D;
    const setLit = g.userData.setLit as ((k: number) => void) | undefined;
    if (setLit) g.userData.night = { setOn: (on: boolean) => setLit(on ? 1 : 0) };
    return g;
  };

export const REUSED: Record<string, AssetBuild> = {
  'food:coffee': as(truckCoffee),
  'food:taco': as(truckTaco),
  'food:pizza': recolor(truckPizza, { accPizza: 'roofClay' }),
  'food:burger': as(trailerBurger),
  'food:agua': as(drinksCart),
  'food:boba': recolor(tuktukBoba, { accBoba: 'parasolWhite', accPaleta: 'roofClay' }),
  'food:paletas': recolor(cartPaletas, { accPaleta: 'parasolWhite' }),
  'food:churros': recolor(cartChurros, { accChurro: 'woodWeathered', flowerRed: 'clothWhite' }),
  'food:festoon': lit(festoon),
  'food:long-table': as(longTable),
  'food:picnic': as(picnicTable),
  'food:umbrella': as(patioUmbrella),
  'food:bins': as(binStation),
  'food:tray-return': as(trayReturn),
  'food:supply': as(supplyStack),
  'food:hand-truck': as(handTruck),
  'food:lawn-games': recolor(lawnGames, { accRecycle: 'woodWeathered', accPizza: 'roofClay' }),
  'food:trash-bag': as(trashBag),
  'food:tray': as(foodTray),
};
