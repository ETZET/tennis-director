// clubvista 的文字（中英文，跟着像素界面的语言 clubsite/hud/i18n 的 lang()）和"一张图算演员表里的哪个场景"。
import type { SceneId } from '../clubsite/cast/types';
import { lang } from '../clubsite/hud';

/** 地点名：九张分图 + 旧内场（clubgame ?inner=1 才接：clubwalk 的整座俱乐部，作对照） */
const NAMES: Record<string, { zh: string; en: string }> = {
  arrive: { zh: '到达 · 前台', en: 'Arrival · Front Desk' },
  court: { zh: '中心球场', en: 'Center Court' },
  food: { zh: '餐车院子', en: 'Food Truck Yard' },
  oasis: { zh: '歇脚', en: 'The Oasis' },
  practice: { zh: '练习场', en: 'Practice Courts' },
  plaza: { zh: '喷泉广场', en: 'Fountain Plaza' },
  lobby: { zh: '会所 1F', en: 'Clubhouse 1F' },
  house2f: { zh: '会所 2F 会员层', en: 'Clubhouse 2F · Members' },
  houseb1: { zh: '会所 B1 健身房', en: 'Clubhouse B1 · Gym' },
  street: { zh: '球场街', en: 'Court Row' },
  academy: { zh: '青训场', en: 'Academy Courts' },
  golf: { zh: '果岭', en: 'The Green' },
  club: { zh: '俱乐部内场（旧）', en: 'Old Grounds' },
  town: { zh: '小镇', en: 'Town' },
  // 球员门诊（2026-12-01）：门诊楼 1F、二楼、后院球场；正门出去 = 回家
  clinic: { zh: '球员门诊', en: 'Player Clinic' },
  clinic2f: { zh: '门诊二楼', en: 'Clinic 2F' },
  yard: { zh: '后院球场', en: 'Back Court' },
  home: { zh: '回家', en: 'Home' },
};
export const mapName = (id: string): string => NAMES[id]?.[lang()] ?? id;
/** 小地图牌子底下的短名（格子窄） */
const SHORT: Record<string, { zh: string; en: string }> = {
  arrive: { zh: '到达', en: 'Arrival' },
  court: { zh: '中心球场', en: 'Center' },
  food: { zh: '餐车院子', en: 'Food Yard' },
  oasis: { zh: '歇脚', en: 'Oasis' },
  practice: { zh: '练习场', en: 'Practice' },
  plaza: { zh: '喷泉广场', en: 'Plaza' },
  lobby: { zh: '会所', en: 'Lobby' },
  house2f: { zh: '会员层', en: '2F' },
  houseb1: { zh: '健身房', en: 'Gym' },
  street: { zh: '球场街', en: 'Row' },
  academy: { zh: '青训场', en: 'Academy' },
  golf: { zh: '果岭', en: 'Green' },
  club: { zh: '旧内场', en: 'Old' },
  town: { zh: '小镇', en: 'Town' },
  clinic: { zh: '门诊', en: 'Clinic' },
  clinic2f: { zh: '二楼', en: '2F' },
  yard: { zh: '后院', en: 'Court' },
  home: { zh: '回家', en: 'Home' },
};
export const mapShort = (id: string): string => SHORT[id]?.[lang()] ?? mapName(id);

/** 一张图上摆的人按演员表的哪个场景选角（clubsite/cast 的 SceneId） */
export const CAST_SCENE: Record<string, SceneId> = {
  arrive: 'clubdesk',
  court: 'clubstadium',
  food: 'clubfood',
  oasis: 'clubpool',
  practice: 'clubcourts',
  plaza: 'clubplaza',
  lobby: 'clubhouse',
  house2f: 'clubhouse',
  houseb1: 'clubhouse',
  street: 'clubclay',
  academy: 'clubcourts',
  golf: 'clubgolf',
  // 门诊楼里摆的人（管器材的、家属）按会所选角，后院的按球场
  clinic: 'clubhouse',
  clinic2f: 'clubhouse',
  yard: 'clubcourts',
};

/**
 * 一张图上还有别的场景的人（本图坐标的矩形）：摆在矩形里的人按那个场景选角（life.ts 的 prepareLife）。
 * 球场街南边两块匹克球场 = clubpickle（匹克球的人、巡查的第三组）；到达图下半屏的停车场 = clubpark（代客、下车的会员）。
 * 几张图对同一个场景（会所三层 = clubhouse，练习场 / 青训场 = clubcourts）时人位按场景共用、不重复：同一个人只出在一张图上
 */
export const CAST_EXTRA: Record<string, readonly { scene: SceneId; x0: number; x1: number; z0: number; z1: number }[]> =
  {
    street: [{ scene: 'clubpickle', x0: -4, x1: 32, z0: 50.5, z1: 80 }],
    arrive: [{ scene: 'clubpark', x0: 14, x1: 40, z0: 30, z1: 60 }],
  };
