/**
 * PWA限定お気に入りメニュー管理（localStorage永続化＋浦安市献立向け表記ゆれ正規化）
 *
 * - ホーム画面から起動する PWA（display-mode: standalone）でのみ利用し、
 *   iOS Safari の「7日間未アクセスでストレージ消去」リスクを構造的に回避する。
 * - DBを持たず、クライアント側の軽量な表記ゆれ正規化キーで月を跨いでも一致させる。
 */

export interface FavoriteMenuItem {
  key: string;
  label: string;
  emoji: string;
  addedAt: number;
}

export const FAVORITES_STORAGE_KEY = 'favorite_menus_v1';

/**
 * 浦安市の実データ（2026〜2027年・全870メニュー）で確認した頻出表記ゆれ辞書。
 * 長い語・複合語を先に置き換えることで誤マッチを防ぐ。
 */
const NORMALIZATION_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['麻婆', 'マーボー'],
  ['きな粉', 'きなこ'],
  ['お麩', 'おふ'],
  ['豆乳', 'とうにゅう'],
  ['お米', 'おこめ'],
  ['冬野菜', 'ふゆやさい'],
  ['麦ご飯', 'むぎごはん'],
  ['麦ごはん', 'むぎごはん'],
  ['ご飯', 'ごはん'],
  ['牛乳', 'ぎゅうにゅう'],
  ['納豆', 'なっとう'],
  ['味噌', 'みそ'],
  ['唐揚げ', 'からあげ'],
  ['から揚げ', 'からあげ'],
  ['唐あげ', 'からあげ'],
  ['揚げ', 'あげ'],
  ['和え', 'あえ'],
  ['漬け', 'づけ'],
  ['焼き', 'やき'],
  ['炒め', 'いため'],
  ['胡麻', 'ごま'],
  ['ゴマ', 'ごま'],
  ['ニラ', 'にら'],
  ['豚', 'ぶた'],
  ['豆', 'まめ'],
  ['粕汁', 'かすしる'],
  ['かす汁', 'かすしる'],
  ['汁', 'しる'],
  ['味付け', 'あじつけ'],
  ['味つけ', 'あじつけ'],
  ['味付き', 'あじつき'],
  ['黒糖', 'くろとう'],
  ['黒とう', 'くろとう'],
  ['蒸しパン', 'むしパン'],
  ['もみの木', 'もみのき'],
  ['野菜', 'やさい'],
  ['餃子', 'ぎょうざ'],
  ['ギョウザ', 'ぎょうざ'],
  ['鯛焼き', 'たいやき'],
  ['たい焼き', 'たいやき'],
  ['黒酢', 'くろず'],
  ['鶏', 'とり'],
  ['鮭', 'さけ'],
  ['鯖', 'さば'],
  ['鰯', 'いわし'],
  ['鱈', 'たら'],
];

/**
 * メニュー名から表記ゆれを吸収した比較キーを生成する。
 * 例:
 * - "お麩のラスク（きなこ味）" / "おふのラスク（きなこ）" -> "おふのラスク(きなこ)"
 * - "きな粉揚げパン" / "きなこ揚げパン" -> "きなこあげパン"
 * - "ししゃものカレー揚げ（2）" -> "ししゃものカレーあげ"
 */
export function normalizeMenuKey(rawName: string): string {
  let s = rawName.normalize('NFKC').trim();
  // 末尾の個数表記（例: (2), (3コ), (2個)）を除去
  s = s.replace(/\s*\(\d+(?:個|コ|本|枚|切)?\)\s*$/g, '');
  // 括弧内末尾の「味」を統一（例: (きなこ味) -> (きなこ)）
  s = s.replace(/\(([^)]+?)味\)/g, '($1)');
  // 空白除去
  s = s.replace(/\s+/g, '');

  for (const [from, to] of NORMALIZATION_PAIRS) {
    if (s.includes(from)) {
      s = s.split(from).join(to);
    }
  }
  return s;
}

export function loadFavorites(): FavoriteMenuItem[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const result: FavoriteMenuItem[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const label = typeof obj.label === 'string' ? obj.label.trim() : '';
      const emoji = typeof obj.emoji === 'string' && obj.emoji.trim() ? obj.emoji.trim() : '🍴';
      const key =
        typeof obj.key === 'string' && obj.key.trim()
          ? obj.key.trim()
          : label
          ? normalizeMenuKey(label)
          : '';
      const addedAt = typeof obj.addedAt === 'number' && Number.isFinite(obj.addedAt) ? obj.addedAt : 0;

      if (!key || !label || seen.has(key)) continue;
      seen.add(key);
      result.push({ key, label, emoji, addedAt });
    }
    return result;
  } catch {
    return [];
  }
}

export function saveFavorites(items: FavoriteMenuItem[]): void {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ストレージ書き込み不可環境では無視
  }
}
