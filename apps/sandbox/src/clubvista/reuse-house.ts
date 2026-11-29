// 会所三层（lobby = 1F、house2f、houseb1）复用的会所资产：clubhouse/assets 整个目录只读 import，id 加 'house:' 前缀
// （例 'house:shop-fridge-wall'、'house:up-safe'、'house:gym-squat-rack'、'house:lift'）。不复制、不改：
// 调色板是 clubhouse 的超集（palette.ts 并了 HOUSE_PAL），颜色一个不差。要改样子就复制到 assets/house-*.ts 再改。
// 早先大堂用的 'lobby:*'（reuse-lobby.ts）照旧能用。
import type { AssetBuild } from './ctx';

const MODS = import.meta.glob<{ build?: unknown }>('../clubhouse/assets/*.ts', { eager: true });

export const REUSED: Record<string, AssetBuild> = {};
for (const [path, mod] of Object.entries(MODS)) {
  if (typeof mod.build !== 'function') continue;
  const id = path.replace('../clubhouse/assets/', '').replace(/\.ts$/, '');
  REUSED[`house:${id}`] = mod.build as AssetBuild;
}
