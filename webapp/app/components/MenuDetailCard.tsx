import { Heart, MessageCircle, UtensilsCrossed } from 'lucide-react';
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
  const dayPrefix =
    isPreview || dayContext === 'today'
      ? '今日は'
      : dayContext === 'tomorrow'
      ? '明日は'
      : 'この日は';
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
    { label: 'エネルギー', val: menu.nutrition?.energy_kcal, unit: 'kcal', color: 'text-orange-500' },
    { label: '塩分', val: menu.nutrition?.salt_g, unit: 'g', color: 'text-stone-700' },
    { label: 'タンパク質', val: menu.nutrition?.protein_g, unit: 'g', color: 'text-stone-700' },
    { label: '脂質', val: menu.nutrition?.fat_g, unit: 'g', color: 'text-stone-700' },
  ];

  const ingredientGroups = [
    {
      color: isPreview ? 'bg-rose-400' : 'bg-rose-400 shadow-rose-200',
      label: '赤（血や肉や骨をつくる）',
      items: menu.ingredients?.body_building || [],
    },
    {
      color: isPreview ? 'bg-amber-400' : 'bg-amber-400 shadow-amber-200',
      label: '黄（熱や力のもとになる）',
      items: menu.ingredients?.energy_source || [],
    },
    {
      color: isPreview ? 'bg-emerald-400' : 'bg-emerald-400 shadow-emerald-200',
      label: '緑（体の調子を整える）',
      items: menu.ingredients?.body_regulating || [],
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* もちもの（お箸案内：主役の献立を邪魔しない淡色＋左アクセント帯） */}
      {menu.needs_chopsticks ? (
        <div className="relative overflow-hidden bg-orange-50/95 rounded-2xl py-2 px-3.5 flex items-center justify-between gap-2 border border-orange-200/80 shadow-[0_1px_2px_rgba(249,115,22,0.06)]">
          <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-orange-500" aria-hidden="true" />
          <div className="flex items-center gap-2 pl-1 min-w-0">
            <span className="text-base shrink-0" aria-hidden="true">🥢</span>
            <span
              className={`font-bold text-stone-800 leading-snug ${
                isPreview ? 'text-[13px]' : 'text-[13px] sm:text-sm'
              }`}
            >
              {dayPrefix}
              <span className="text-orange-700">おはしを持っていこう</span>
            </span>
          </div>
          <span className="text-[10px] font-bold text-orange-700 bg-white/90 border border-orange-200/80 px-2 py-0.5 rounded-full shrink-0">
            もちもの
          </span>
        </div>
      ) : (
        <div className="relative overflow-hidden bg-stone-50 rounded-2xl py-2 px-3.5 flex items-center justify-between gap-2 border border-stone-200/70">
          <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-stone-300" aria-hidden="true" />
          <div className="flex items-center gap-2 pl-1 min-w-0">
            <span className="text-base shrink-0" aria-hidden="true">🥄</span>
            <span
              className={`font-semibold text-stone-600 leading-snug ${
                isPreview ? 'text-[13px]' : 'text-[13px] sm:text-sm'
              }`}
            >
              {dayPrefix}おはし不要（スプーン等）
            </span>
          </div>
          <span className="text-[10px] font-bold text-stone-500 bg-white border border-stone-200/70 px-2 py-0.5 rounded-full shrink-0">
            もちもの
          </span>
        </div>
      )}

      {/* メニューリスト */}
      <div
        className={
          isPreview
            ? 'bg-[#FFFDF9] rounded-3xl border border-stone-100 overflow-hidden'
            : 'bg-white rounded-3xl shadow-sm border border-stone-100 overflow-hidden'
        }
      >
        <div
          className={
            isPreview
              ? 'px-4 py-2.5 border-b border-stone-100 bg-stone-50/60 flex items-center justify-between'
              : 'px-4 py-2.5 border-b border-stone-50 bg-stone-50/50 flex items-center justify-between'
          }
        >
          <span className="text-[11px] font-bold text-stone-500 tracking-widest">
            きょうのこんだて
          </span>
          {isPreview ? (
            <span className="text-[10px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
              オレンジ枠が主菜・メイン
            </span>
          ) : hasFavoriteToday ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500 bg-rose-50 border border-rose-100 px-2 py-0.5 rounded-full">
              <Heart size={10} className="fill-rose-500" aria-hidden="true" />
              <span>お気に入りあり</span>
            </span>
          ) : canFavorite && favoriteCount === 0 ? (
            <span className="text-[10px] font-medium text-stone-400">
              料理タップでお気に入り
            </span>
          ) : null}
        </div>
        <ul className={isPreview ? 'divide-y divide-stone-100/80' : 'divide-y divide-stone-50'}>
          {parsedItems.map(({ raw: item, isMain, emoji, name }, i) => {
            const isFav = canFavorite && Boolean(favoriteKeys?.has(normalizeMenuKey(name)));
            const rowInner = (
              <>
                {isMain && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-orange-400 to-amber-300" />
                )}
                <div
                  className={
                    isPreview
                      ? `w-9 h-9 rounded-2xl flex items-center justify-center text-lg shrink-0 shadow-sm ${
                          isMain
                            ? 'bg-white ring-2 ring-orange-200 shadow-orange-100'
                            : 'bg-stone-50 border border-stone-100'
                        }`
                      : `flex items-center justify-center shrink-0 shadow-sm ${
                          isMain
                            ? 'w-9 h-9 rounded-2xl text-lg bg-white ring-2 ring-orange-200 shadow-orange-100'
                            : 'w-8 h-8 rounded-xl text-base bg-stone-50 border border-stone-100 mx-0.5 grayscale-[0.2]'
                        }`
                  }
                >
                  {emoji}
                </div>
                <span
                  className={`leading-snug flex-1 min-w-0 ${isPreview ? 'text-sm sm:text-base' : 'text-base'} ${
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
                        ? 'py-2 bg-gradient-to-r from-orange-50/80 to-white active:from-orange-100/70'
                        : 'py-1.5 active:bg-stone-50'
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
                className={`flex items-center relative ${
                  isPreview
                    ? `py-2.5 px-4 gap-3.5 ${isMain ? 'bg-gradient-to-r from-orange-50/80 to-white' : 'bg-white'}`
                    : `px-4 gap-3.5 transition ${
                        isMain
                          ? 'py-2 bg-gradient-to-r from-orange-50/80 to-white'
                          : 'py-1.5 active:bg-stone-50'
                      }`
                }`}
              >
                {rowInner}
              </li>
            );
          })}
        </ul>
      </div>

      {/* 栄養グリッド */}
      <div
        className={
          isPreview
            ? 'bg-[#FFFDF9] rounded-2xl p-3 border border-stone-100 flex items-center justify-between gap-1'
            : 'bg-white rounded-2xl py-2.5 px-3 border border-stone-100 shadow-sm flex items-center justify-between gap-1 overflow-x-auto custom-scrollbar'
        }
      >
        {nutritionItems.map((n) => (
          <div
            key={n.label}
            className={`flex flex-col items-center flex-1 ${isPreview ? '' : 'min-w-[65px]'}`}
          >
            <span className="text-[11px] font-medium text-stone-500 whitespace-nowrap">
              {n.label}
            </span>
            <span
              className={`font-en font-medium ${n.color} whitespace-nowrap ${
                isPreview ? 'text-sm sm:text-base' : 'text-[15px]'
              }`}
            >
              {n.val ?? '-'} <small className="text-[11px] font-normal">{n.unit}</small>
            </span>
          </div>
        ))}
      </div>

      {/* きょうのひとこと（案C・13px：コメントがある日のみ表示） */}
      {menu.comment && (
        <div
          className={
            isPreview
              ? 'rounded-2xl bg-gradient-to-br from-orange-50/75 via-amber-50/50 to-orange-50/40 border border-orange-200/60 px-3.5 py-3 space-y-1.5'
              : 'rounded-3xl bg-gradient-to-br from-orange-50/75 via-amber-50/50 to-orange-50/40 border border-orange-200/60 shadow-sm px-4 py-3.5 space-y-1.5'
          }
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 bg-white/90 text-orange-700 border border-orange-200/70 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <MessageCircle size={13} aria-hidden="true" />
              <span>きょうのひとこと</span>
            </div>
            <span className="text-[10px] font-medium text-stone-500 shrink-0">
              AI参考メモ
            </span>
          </div>
          <p className="text-[13px] text-stone-800 font-medium leading-[1.7] px-0.5">
            {menu.comment}
          </p>
        </div>
      )}

      {/* 三色食品群 */}
      <div
        className={
          isPreview
            ? 'bg-[#FFFDF9] rounded-2xl p-4 border border-stone-100 space-y-2.5'
            : 'bg-white rounded-3xl p-5 border border-stone-100 shadow-sm space-y-4'
        }
      >
        <div
          className={
            isPreview
              ? 'flex items-center gap-2 border-b border-stone-100 pb-1.5'
              : 'flex items-center gap-2 border-b border-stone-50 pb-2 mb-2'
          }
        >
          <div className="bg-orange-100 p-1 rounded-md text-orange-600">
            <UtensilsCrossed size={isPreview ? 11 : 12} />
          </div>
          <span className="text-xs font-bold text-stone-700 tracking-widest">
            {isPreview ? '三色食品群（使用食材）' : '三色食品群'}
          </span>
        </div>
        <div className={isPreview ? 'space-y-2' : 'space-y-4'}>
          {ingredientGroups.map((g) => (
            <div key={g.label}>
              <div className={`flex items-center gap-2 ${isPreview ? 'mb-0.5' : 'mb-1.5'}`}>
                <div
                  className={
                    isPreview
                      ? `w-2 h-2 rounded-full ${g.color}`
                      : `w-2.5 h-2.5 rounded-full shadow-lg ${g.color}`
                  }
                />
                <span
                  className={`text-[11px] font-bold ${
                    isPreview ? 'text-stone-600' : 'text-stone-500'
                  }`}
                >
                  {g.label}
                </span>
              </div>
              <p
                className={`text-[11px] font-medium text-stone-500 leading-relaxed ${
                  isPreview ? 'pl-4' : 'pl-[1.125rem]'
                }`}
              >
                {g.items.join('、')}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
