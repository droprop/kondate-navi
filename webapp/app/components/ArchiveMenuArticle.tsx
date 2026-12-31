import { DailyMenu, sortMenuItems, parseMenuItem } from '../lib/menu';

interface ArchiveMenuArticleProps {
  menu: DailyMenu;
  month: number;
  className?: string;
}

export default function ArchiveMenuArticle({
  menu,
  month,
  className = '',
}: ArchiveMenuArticleProps) {
  const sortedItems = sortMenuItems(menu.menu_items);
  const allIngredients = [
    ...(menu.ingredients?.body_building || []),
    ...(menu.ingredients?.energy_source || []),
    ...(menu.ingredients?.body_regulating || []),
  ];

  return (
    <article className={`py-3.5 first:pt-1 last:pb-1 space-y-2 ${className}`.trim()}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-black text-stone-800">
          {month}月{menu.date}日（{menu.day_of_week}）
        </h3>
        {menu.needs_chopsticks ? (
          <span className="text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200/80 px-2.5 py-0.5 rounded-full">
            🥢 おはし持参
          </span>
        ) : (
          <span className="text-[11px] font-medium text-stone-500 bg-stone-100 px-2.5 py-0.5 rounded-full">
            🥄 おはし不要
          </span>
        )}
      </div>

      <ul className="flex flex-wrap gap-1.5">
        {sortedItems.map((item, itemIdx) => {
          const { isMain, emoji, name } = parseMenuItem(item);
          return (
            <li
              key={`${item}-${itemIdx}`}
              className={`text-xs px-2.5 py-1 rounded-xl flex items-center gap-1 ${
                isMain
                  ? 'bg-orange-50 text-stone-900 font-bold border border-orange-200/80'
                  : 'bg-stone-50 text-stone-700 font-medium border border-stone-100'
              }`}
            >
              <span>{emoji}</span>
              <span>{name}</span>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 tabular-nums">
        <span>
          エネルギー:{' '}
          <strong className="text-stone-700">
            {menu.nutrition?.energy_kcal != null ? Math.round(menu.nutrition.energy_kcal) : '-'}kcal
          </strong>
        </span>
        <span>
          たんぱく質:{' '}
          <strong className="text-stone-700">
            {menu.nutrition?.protein_g != null ? menu.nutrition.protein_g.toFixed(1) : '-'}g
          </strong>
        </span>
        <span>
          脂質:{' '}
          <strong className="text-stone-700">
            {menu.nutrition?.fat_g != null ? menu.nutrition.fat_g.toFixed(1) : '-'}g
          </strong>
        </span>
        <span>
          塩分:{' '}
          <strong className="text-stone-700">
            {menu.nutrition?.salt_g != null ? menu.nutrition.salt_g.toFixed(1) : '-'}g
          </strong>
        </span>
      </div>

      {allIngredients.length > 0 && (
        <p className="text-[11px] text-stone-500 leading-relaxed">
          <span className="font-bold text-stone-600">主な食材：</span>
          {allIngredients.join('、')}
        </p>
      )}
    </article>
  );
}
