import { Heart, MessageCircle } from 'lucide-react';
import { DailyMenu, sortMenuItems, parseMenuItem } from '../lib/menu';
import { normalizeMenuKey } from '../lib/favorites';

interface MenuDetailCardProps {
  menu: DailyMenu;
  /** 'today': メイン画面の今日の献立表示 / 'preview': 初回ガイド内の献立例表示 */
  variant?: 'today' | 'preview';
  /** 表示日が今日・明日・それ以外かの文脈 */
  dayContext?: 'today' | 'tomorrow' | 'other';
  /** PWA起動時のみ有効にするお気に入り機能 */
  favoritesEnabled?: boolean;
  favoriteKeys?: Set<string>;
  favoriteCount?: number;
  onToggleFavorite?: (item: string) => void;
}

function formatNutritionValue(val: number | null | undefined, decimals: number): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '-';
  return decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
}

export default function MenuDetailCard({
  menu,
  variant = 'today',
  dayContext = 'today',
  favoritesEnabled = false,
  favoriteKeys,
  favoriteCount = 0,
  onToggleFavorite,
}: MenuDetailCardProps) {
  const isPreview = variant === 'preview';
  const canFavorite = !isPreview && favoritesEnabled && Boolean(onToggleFavorite);
  const menuHeading = isPreview
    ? 'こんだて'
    : dayContext === 'today'
    ? 'きょうのこんだて'
    : dayContext === 'tomorrow'
    ? 'あしたのこんだて'
    : 'この日のこんだて';
  const commentHeading = isPreview
    ? 'この日のひとこと'
    : dayContext === 'today'
    ? 'きょうのひとこと'
    : dayContext === 'tomorrow'
    ? 'あしたのひとこと'
    : 'この日のひとこと';
  const sortedItems = sortMenuItems(menu.menu_items);
  const parsedItems = sortedItems.map((item) => ({
    raw: item,
    ...parseMenuItem(item),
  }));
  const hasFavoriteToday =
    canFavorite &&
    Boolean(favoriteKeys && favoriteKeys.size > 0) &&
    parsedItems.some((p) => favoriteKeys!.has(normalizeMenuKey(p.name)));

  const nutritionItems = [
    { label: 'エネルギー', val: formatNutritionValue(menu.nutrition?.energy_kcal, 0), unit: 'kcal' },
    { label: '塩分', val: formatNutritionValue(menu.nutrition?.salt_g, 1), unit: 'g' },
    { label: 'たんぱく質', val: formatNutritionValue(menu.nutrition?.protein_g, 1), unit: 'g' },
    { label: '脂質', val: formatNutritionValue(menu.nutrition?.fat_g, 1), unit: 'g' },
  ];

  const ingredientGroups = [
    {
      color: 'bg-rose-400',
      label: '赤　からだをつくる',
      items: menu.ingredients?.body_building || [],
    },
    {
      color: 'bg-amber-400',
      label: '黄　力・熱のもと',
      items: menu.ingredients?.energy_source || [],
    },
    {
      color: 'bg-emerald-400',
      label: '緑　調子をととのえる',
      items: menu.ingredients?.body_regulating || [],
    },
  ];

  const cardSurface = isPreview
    ? 'bg-white rounded-[20px] border border-stone-200/75'
    : 'bg-white rounded-[20px] border border-stone-200/75 shadow-sm';

  return (
    <div className="space-y-3">
      {/* 朝のエリア：献立カード（見出し右上にお箸チップ）＋ 吹き出しひとこと */}
      <div className="space-y-3">
        <div className={`${cardSurface} overflow-hidden`}>
          <div className="px-4 py-2.5 border-b border-stone-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-stone-500 tracking-widest">
              {menuHeading}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {hasFavoriteToday && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-500 bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded-full">
                  <Heart size={10} className="fill-rose-500" aria-hidden="true" />
                  <span>お気に入り</span>
                </span>
              )}
              {menu.needs_chopsticks ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200/80 text-[11px] font-bold text-orange-700 leading-snug">
                  <span className="text-[13px] leading-none" aria-hidden="true">🥢</span>
                  <span>おはしあり</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 text-[11px] font-medium text-stone-500 leading-snug">
                  <span className="text-[13px] leading-none" aria-hidden="true">🥄</span>
                  <span>おはし不要</span>
                </span>
              )}
            </div>
          </div>

          <ul className="divide-y divide-stone-100">
            {parsedItems.map(({ raw: item, isMain, emoji, name }, i) => {
              const isFav = canFavorite && Boolean(favoriteKeys?.has(normalizeMenuKey(name)));
              const rowInner = (
                <>
                  {isMain && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-orange-400"
                    />
                  )}
                  <div
                    className={`flex items-center justify-center shrink-0 ${
                      isMain
                        ? 'w-9 h-9 rounded-xl text-lg bg-white ring-2 ring-orange-200/90 shadow-sm'
                        : 'w-8 h-8 rounded-[10px] text-base bg-stone-50 border border-stone-100 mx-0.5'
                    }`}
                  >
                    {emoji}
                  </div>
                  <span
                    className={`leading-snug flex-1 min-w-0 text-base ${
                      isMain
                        ? 'text-stone-900 font-bold tracking-tight'
                        : 'text-stone-700 font-medium'
                    }`}
                  >
                    {name}
                  </span>
                  {isFav && (
                    <span className="ml-auto pl-2 shrink-0 flex items-center">
                      <Heart
                        size={16}
                        className="text-rose-500 fill-rose-500 favorite-pop"
                        aria-hidden="true"
                      />
                      <span className="sr-only">お気に入り登録済み</span>
                    </span>
                  )}
                </>
              );

              if (canFavorite) {
                return (
                  <li key={`${item}-${i}`}>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite?.(item)}
                      aria-pressed={isFav}
                      className={`w-full flex items-center text-left relative px-4 gap-3.5 transition ${
                        isMain
                          ? 'py-2.5 bg-gradient-to-r from-orange-50/75 to-white active:from-orange-100/70'
                          : 'py-2 active:bg-stone-50'
                      }`}
                    >
                      {rowInner}
                    </button>
                  </li>
                );
              }

              return (
                <li
                  key={`${item}-${i}`}
                  className={`flex items-center relative px-4 gap-3.5 transition ${
                    isMain
                      ? 'py-2.5 bg-gradient-to-r from-orange-50/75 to-white'
                      : 'py-2'
                  }`}
                >
                  {rowInner}
                </li>
              );
            })}
          </ul>

          {canFavorite && favoriteCount === 0 && (
            <div className="px-4 py-1.5 border-t border-stone-100 bg-stone-50/40 text-right">
              <span className="text-[10px] font-medium text-stone-500">
                料理をタップでお気に入り登録
              </span>
            </div>
          )}
        </div>

        {/* きょうのひとこと（献立直下の吹き出し・#FFF4DD） */}
        {menu.comment && (
          <div
            className={`relative rounded-[20px] bg-[#FFF4DD] border border-amber-200 ${
              isPreview ? 'px-3.5 pt-2.5 pb-3' : 'px-4 pt-3 pb-3.5 shadow-sm'
            }`}
          >
            <span
              aria-hidden="true"
              className="absolute -top-[7px] left-9 w-3.5 h-3.5 rotate-45 bg-[#FFF4DD] border-l border-t border-amber-200"
            />
            <div className="relative flex items-center justify-between gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 tracking-wide">
                <MessageCircle size={14} aria-hidden="true" />
                <span>{commentHeading}</span>
              </span>
              <span className="text-[10px] font-bold text-amber-900/70 bg-white/75 rounded-full px-2 py-0.5 shrink-0">
                AI参考メモ
              </span>
            </div>
            <p className="relative text-[14px] text-stone-800 font-medium leading-[1.75]">
              {menu.comment}
            </p>
          </div>
        )}
      </div>

      {/* 夕方の確認エリア：栄養グリッド ＋ 三色食品群 */}
      <div className="pt-1 space-y-2.5">
        <div className="bg-white rounded-[20px] py-2.5 border border-stone-200/75 flex divide-x divide-stone-100 overflow-x-auto custom-scrollbar">
          {nutritionItems.map((n) => (
            <div
              key={n.label}
              className={`flex flex-col items-center flex-1 ${isPreview ? '' : 'min-w-[65px]'}`}
            >
              <span className="text-[11px] font-medium text-stone-500 whitespace-nowrap">
                {n.label}
              </span>
              <span
                className={`font-en font-semibold text-stone-800 tabular-nums whitespace-nowrap ${
                  isPreview ? 'text-sm sm:text-base' : 'text-[16px]'
                }`}
              >
                {n.val}
                <small className="text-[11px] font-medium text-stone-500 ml-0.5">
                  {n.unit}
                </small>
              </span>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-[20px] p-4 border border-stone-200/75 space-y-3">
          <div className="text-xs font-bold text-stone-600 pb-2 border-b border-stone-100">
            三色食品群
            <span className="font-medium text-stone-500">（使われている食材）</span>
          </div>
          <div className="space-y-3">
            {ingredientGroups.map((g) => (
              <div key={g.label}>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${g.color}`} aria-hidden="true" />
                  <span className="text-[11px] font-bold text-stone-500">
                    {g.label}
                  </span>
                </div>
                <p className="text-[13px] text-stone-700 leading-relaxed pl-4">
                  {g.items.join('、')}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
