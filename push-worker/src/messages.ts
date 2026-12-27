/**
 * Notification copy builder & JST date helpers for こんだてボード
 */

export type FacilityId = '1' | '2' | '3';

export interface DailyMenu {
  date: number;
  day_of_week: string;
  needs_chopsticks: boolean;
  menu_items: string[];
  facility_name: string;
  year: number;
  month: number;
  date_id: string;
  comment?: string;
}

export interface NotificationPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export const FACILITY_NAME_BY_ID: Record<FacilityId, string> = {
  '1': '浦安市千鳥学校給食センター 第一調理場',
  '2': '浦安市千鳥学校給食センター 第二調理場',
  '3': '浦安市千鳥学校給食センター 第三調理場',
};

const NON_EMOJI_TEXT_RE = /[A-Za-z0-9\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;

export function stripMenuDecorations(item: string): { isMain: boolean; name: string } {
  const isMain = item.startsWith('★');
  const cleanStr = (isMain ? item.substring(1) : item).trim();
  const spaceIdx = cleanStr.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 12) {
    const prefix = cleanStr.substring(0, spaceIdx);
    if (!NON_EMOJI_TEXT_RE.test(prefix)) {
      return { isMain, name: cleanStr.substring(spaceIdx + 1).trim() };
    }
  }
  return { isMain, name: cleanStr };
}

function summarizeDishes(items: string[], maxCount = 2): string {
  const parsed = items
    .map(stripMenuDecorations)
    .filter((d) => !d.name.includes('牛乳'))
    .sort((a, b) => (a.isMain === b.isMain ? 0 : a.isMain ? -1 : 1));

  if (parsed.length === 0) return '';
  const picked = parsed.slice(0, maxCount).map((d) => d.name);
  const suffix = parsed.length > maxCount ? ' ほか' : '';
  return `${picked.join('・')}${suffix}`;
}

function truncateText(text: string, maxLen: number): string {
  const chars = Array.from(text);
  if (chars.length <= maxLen) return text;
  return `${chars.slice(0, maxLen - 1).join('')}…`;
}

export interface JstDateInfo {
  year: number;
  month: number;
  date: number;
  hour: number;
  tomorrow: {
    year: number;
    month: number;
    date: number;
  };
}

export function getJstDateInfo(nowMs = Date.now()): JstDateInfo {
  const jstMs = nowMs + 9 * 3600_000;
  const d = new Date(jstMs);
  const next = new Date(jstMs + 24 * 3600_000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    date: d.getUTCDate(),
    hour: d.getUTCHours(),
    tomorrow: {
      year: next.getUTCFullYear(),
      month: next.getUTCMonth() + 1,
      date: next.getUTCDate(),
    },
  };
}

export function findMenuForDate(
  menus: DailyMenu[],
  facilityId: FacilityId,
  year: number,
  month: number,
  date: number
): DailyMenu | undefined {
  const targetFacility = FACILITY_NAME_BY_ID[facilityId];
  return menus.find(
    (m) =>
      m.facility_name === targetFacility &&
      m.year === year &&
      m.month === month &&
      m.date === date
  );
}

/**
 * 朝 7:00 通知ペイロード生成（給食がない日は null）
 */
export function buildMorningNotification(todayMenu: DailyMenu | undefined): NotificationPayload | null {
  if (!todayMenu) return null;

  const title = todayMenu.needs_chopsticks
    ? '🥢 今日はおはしを持っていこう！'
    : '🥄 今日はおはしいらないよ（スプーン等）';

  const summary = summarizeDishes(todayMenu.menu_items, 2);
  const comment = todayMenu.comment?.trim();
  const body = comment
    ? truncateText(`${summary}｜${comment}`, 110)
    : summary || '今日の給食献立を確認できます';

  return {
    title,
    body,
    url: '/?from=push_morning',
    tag: `kondate-morning-${todayMenu.year}-${todayMenu.month}-${todayMenu.date}`,
  };
}

/**
 * 夕方 16:00 通知ペイロード生成（今日の給食がない日は null）
 */
export function buildEveningNotification(
  todayMenu: DailyMenu | undefined,
  tomorrowMenu: DailyMenu | undefined
): NotificationPayload | null {
  if (!todayMenu) return null;

  const todaySummary = summarizeDishes(todayMenu.menu_items, 2);
  let body = `今日の昼：${todaySummary}`;

  if (tomorrowMenu) {
    const tomorrowMain = summarizeDishes(tomorrowMenu.menu_items, 1);
    const chopstickLabel = tomorrowMenu.needs_chopsticks ? '🥢 おはし必要' : '🥄 おはし不要';
    const detail = tomorrowMain ? `（${tomorrowMain}）` : '';
    body = truncateText(`${body}｜明日は ${chopstickLabel}${detail}`, 115);
  }

  return {
    title: '🍽️ 今日の給食ふりかえり',
    body,
    url: '/?from=push_evening',
    tag: `kondate-evening-${todayMenu.year}-${todayMenu.month}-${todayMenu.date}`,
  };
}
