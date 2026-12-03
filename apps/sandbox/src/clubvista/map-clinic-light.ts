// 门诊楼（clinic、clinic2f）的室内光跟着时刻走（MAP 第 2 轮，lead：门诊傍晚、夜里和中午一模一样）。
// 别的室内图（会所三层）照旧用 world.ts 的固定光 INDOOR；world.ts 只对 CLINIC_LIT 里的图每半秒换一次 override。
//   白天：同 INDOOR（正午的颜色，光从高处来、影子短）；
//   傍晚：亮档往暖里收一点、整体暗一档（窗外 / 门外的光变黄变低）；
//   夜里：外面的天光没了，整屋暗下来、暗档偏冷；墙头的小灯（clinic2-wall-lamp 的 nightLight）开，地上一圈圈暖光 —— 四层明暗照旧，
//         只是"地"从一整片亮变成灯下亮、灯外暗。门口外面那块室外的地（out-front / out-back）没有灯，夜里是冷的暗块 = 门外是夜。
import { type DayLook, dayLook } from '../clubsite/daylight/sky';

/** 跟时刻走的室内图 */
export const CLINIC_LIT: ReadonlySet<string> = new Set(['clinic', 'clinic2f']);

type RGB = [number, number, number];
const BLACK = { sky: { top: 0x000000, horizon: 0x000000 } };
/** 白天（同 world.ts 的 INDOOR） */
const DAY = dayLook(12, 'clear', BLACK);
const DAY_LIT: RGB = [1.0, 0.98, 0.95];
/**
 * 夜里开着灯的屋里：亮档暗两档、往冷靛里收（灯光的暖只靠光斑），中档、暗档更冷。
 * 美术评审 2026-12-01：原来的 [0.56, 0.53, 0.56] 乘在奶白地上是一层灰褐，夜里整屏反而更暖（暖 55～65%、红色家族最大）。
 */
const NIGHT_LIT: RGB = [0.42, 0.48, 0.76];
const NIGHT_COOL: RGB = [0.55, 0.65, 1.0];
/** 傍晚的暖：亮档乘它（最暖在白天、夜里正中间） */
const DUSK_WARM: RGB = [1.04, 0.92, 0.78];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (a: RGB, b: RGB): RGB => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const pow3 = (a: RGB, k: number): RGB => [a[0] ** k, a[1] ** k, a[2] ** k];

/** 外面有多亮（0 = 夜，1 = 白天）：拿室外同一时刻的亮档量 */
function daylightOf(hour: number): number {
  const out = dayLook(hour, 'clear', BLACK);
  const l = (out.lit[0] + out.lit[1] + out.lit[2]) / 3;
  const ref = (DAY.lit[0] + DAY.lit[1] + DAY.lit[2]) / 3;
  return Math.max(0, Math.min(1, (l / ref - 0.5) / 0.45));
}

/**
 * 太阳色在 shader 里乘到亮档上（toon.ts：mix(1, 太阳色 / 最大分量, 0.35)）；午后金光的太阳偏橙，亮的地、墙全被染成桃色。
 * 中性室内光（2026-12-02）：亮档乘子先除掉这一份，白就是白。
 */
function unSunMul(sunHex: number): RGB {
  const c: RGB = [((sunHex >> 16) & 255) / 255, ((sunHex >> 8) & 255) / 255, (sunHex & 255) / 255];
  const m = Math.max(c[0], c[1], c[2], 1e-3);
  return [1 / mix(1, c[0] / m, 0.35), 1 / mix(1, c[1] / m, 0.35), 1 / mix(1, c[2] / m, 0.35)];
}
/** 中性室内光的白天亮档：不偏暖，略偏一点冷（日光灯） */
const NEUTRAL_DAY_LIT: RGB = [0.97, 0.98, 1.0];

/** 门诊楼这一刻的室内光（hour 0…24）；给了 neutralSun（场景太阳色）= 中性室内光：亮档除掉太阳色、白天不偏暖 */
export function clinicIndoorLook(hour: number, neutralSun?: number): DayLook {
  const d = daylightOf(((hour % 24) + 24) % 24);
  // 傍晚 / 清晨：d 在中间时最暖
  const warm = 4 * d * (1 - d);
  const dayLit = neutralSun === undefined ? DAY_LIT : mul3(NEUTRAL_DAY_LIT, unSunMul(neutralSun));
  const lit = mul3(mix3(NIGHT_LIT, dayLit, d), pow3(DUSK_WARM, warm));
  const shade = mix(0.6, 1, d);
  const cool = mix3(NIGHT_COOL, [1, 1, 1], d);
  return {
    ...DAY,
    // 美术评审 2026-12-01：72° 的顶光影子太短，整屏的冷色只剩墙面那几条（冷 5～18%）；58° 让家具、人、墙脚的冷影子大一圈
    // 2026-12-02 中性室内光：投影改成顶灯的（光几乎从正上方来，影子是东西脚下短短一块、软的中档，见 world.ts uCastMode）；
    // 着色仰角（shadeEl）不动，墙、家具的明暗面照旧
    el: neutralSun === undefined ? 58 : 80,
    az: 10,
    shadeEl: 58,
    lit,
    mid: mul3(mul3(DAY.mid, cool), [shade, shade, shade]),
    dark: mul3(mul3(DAY.dark, cool), [shade, shade, shade]),
    // 美术评审 2026-12-01：0.76 压得整屏发粉（饱和 0.21～0.28）；奶油 / 薄荷地砖本身就浅，不用再压
    sat: mix(0.95, 1.0, d),
    cloudCut: 0.01,
    rain: 0,
    dust: 0,
    stars: 0,
    // 外面暗到一半就开灯（> 0.35 才算开）
    lamps: Math.max(0, Math.min(1, (0.75 - d) / 0.45)),
  };
}
