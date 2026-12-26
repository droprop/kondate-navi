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
  ingredients: {
    energy_source: string[];
    body_building: string[];
    body_regulating: string[];
  };
  nutrition: {
    energy_kcal: number | null;
    protein_g: number | null;
    fat_g: number | null;
    salt_g: number | null;
  };
}

/**
 * メニュー項目の表示順ソート
 * 1. 主菜（★）を最優先
 * 2. 牛乳を最後尾に
 */
export function sortMenuItems(items: string[]): string[] {
  return [...items].sort((a, b) => {
    const isMainA = a.startsWith('★');
    const isMainB = b.startsWith('★');
    if (isMainA !== isMainB) return isMainA ? -1 : 1;

    const isMilkA = a.includes('牛乳');
    const isMilkB = b.includes('牛乳');
    if (isMilkA !== isMilkB) return isMilkA ? 1 : -1;
    return 0;
  });
}

// 英数字・かな・漢字を含む場合は「絵文字トークンではない」と判定する
const NON_EMOJI_TEXT_RE = /[A-Za-z0-9\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;

/**
 * メニュー項目文字列を「主菜フラグ・絵文字・名前」に分離する
 * Gemini出力例: "★🍞 シュガー揚げパン"
 * ZWJ絵文字や異体字セレクタ付きの長い絵文字にも対応しつつ、絵文字無しの通常語句は誤分割しない。
 */
export function parseMenuItem(item: string): { isMain: boolean; emoji: string; name: string } {
  const isMain = item.startsWith('★');
  const cleanStr = (isMain ? item.substring(1) : item).trim();

  const spaceIdx = cleanStr.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 12) {
    const prefix = cleanStr.substring(0, spaceIdx);
    if (!NON_EMOJI_TEXT_RE.test(prefix)) {
      return {
        isMain,
        emoji: prefix,
        name: cleanStr.substring(spaceIdx + 1).trim(),
      };
    }
  }
  return { isMain, emoji: '🍴', name: cleanStr };
}
