// 动作键 / 拿放键的图标：互动点只给中文名字，HUD 按名字猜图标（index.ts 的 actionIcon）。猜不准的，在这里按名字登记：
//   registerActionIcon('办证', 'stamp')      // 名字完全一样才用；图标 id = ICONS 的或 registerIcons 登记过的
const BY_LABEL = new Map<string, string>();
export function registerActionIcon(label: string, icon: string): void {
  BY_LABEL.set(label, icon);
}
export function registeredActionIcon(label: string): string | undefined {
  return BY_LABEL.get(label);
}
