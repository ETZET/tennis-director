// 确定性随机：种子 + 流名 + 计数器（计数器存在状态里，存档读档后接着同一条序列）。
import type { GameState } from './types';

function hash(str: string, seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 0x85ebca6b);
    h = (h ^ (h >>> 13)) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32 一步 */
function mul(a: number): number {
  let t = (a + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rngNext(s: GameState, stream: string): number {
  const n = (s.rngN[stream] ?? 0) + 1;
  s.rngN[stream] = n;
  return mul(hash(stream, s.seed) + Math.imul(n, 0x9e3779b1));
}
