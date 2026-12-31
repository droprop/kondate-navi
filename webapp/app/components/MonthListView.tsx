'use client';

import { useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Heart, Info, RefreshCw, School, WifiOff } from 'lucide-react';
import { DailyMenu, sortMenuItems, parseMenuItem } from '../lib/menu';
import { normalizeMenuKey } from '../lib/favorites';

interface MonthListViewProps {
  currentDate: Date;
  today: Date;
  menus: DailyMenu[];
  selectedSchool: string;
  loading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  favoriteKeys?: Set<string>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectDate: (date: number) => void;
}

export default function MonthListView({
  currentDate,
  today,
  menus,
  selectedSchool,
  loading = false,
  isError = false,
  onRetry,
  favoriteKeys,
  onPrevMonth,
  onNextMonth,
  onSelectDate,
}: MonthListViewProps) {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const todayDate = today.getDate();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  // 今月を表示しているときは、今日（休日の場合は直近の次の給食日）の行まで自動スクロールする
  const focusDate = useMemo(() => {
    if (!isCurrentMonth || menus.length === 0) return null;
    const exactToday = menus.find((m) => m.date === todayDate);
    if (exactToday) return exactToday.date;
    const upcoming = menus.find((m) => m.date > todayDate);
    return upcoming ? upcoming.date : menus[menus.length - 1].date;
  }, [isCurrentMonth, menus, todayDate]);

  const menuRows = useMemo(
    () =>
      menus.map((m) => {
        const parsed = sortMenuItems(m.menu_items).map((item) => parseMenuItem(item).name);
        const hasFavorite =
          Boolean(favoriteKeys && favoriteKeys.size > 0) &&
          parsed.some((name) => favoriteKeys!.has(normalizeMenuKey(name)));
        return {
          menu: m,
          summary: parsed.join(' / '),
          hasFavorite,
        };
      }),
    [menus, favoriteKeys]
  );

  const focusRowRef = useRef<HTMLButtonElement>(null);
  const lastScrolledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (focusDate === null || !focusRowRef.current) return;
    const scrollKey = `${year}-${month}-${focusDate}`;
    if (lastScrolledKeyRef.current === scrollKey) return;
    lastScrolledKeyRef.current = scrollKey;
    focusRowRef.current.scrollIntoView({ block: 'center' });
  }, [year, month, focusDate]);

  return (
    <div className="space-y-4">
      {/* 月ナビゲーション */}
      <div className="flex items-center justify-between px-1.5 bg-white/85 py-1.5 rounded-[20px] border border-stone-200/75">
        <button
          type="button"
          onClick={onPrevMonth}
          aria-label="前の月へ"
          className="w-11 h-11 flex items-center justify-center text-stone-400 hover:bg-stone-200/50 active:text-orange-600 active:scale-95 transition rounded-full"
        >
          <ChevronLeft size={24} />
        </button>
        <h3 className="text-lg font-black text-stone-800 tracking-tight flex items-center gap-2 tabular-nums">
          {year}年 {month + 1}月
        </h3>
        <button
          type="button"
          onClick={onNextMonth}
          aria-label="次の月へ"
          className="w-11 h-11 flex items-center justify-center text-stone-400 hover:bg-stone-200/50 active:text-orange-600 active:scale-95 transition rounded-full"
        >
          <ChevronRight size={24} />
        </button>
      </div>

      {selectedSchool ? (
        <div className="grid gap-2">
          {menuRows.length > 0 ? (
            menuRows.map(({ menu: m, summary, hasFavorite }) => {
              const isToday = isCurrentMonth && m.date === todayDate;
              const isFocusTarget = focusDate === m.date;
              return (
                <button
                  type="button"
                  key={m.date_id}
                  ref={isFocusTarget ? focusRowRef : undefined}
                  onClick={() => onSelectDate(m.date)}
                  className={`p-4 rounded-2xl flex items-center gap-4 text-left shadow-sm active:scale-[0.98] active:bg-orange-50 transition-all group border ${
                    isToday
                      ? 'bg-orange-50/70 border-orange-200 ring-2 ring-orange-200'
                      : 'bg-white border-stone-200/75'
                  }`}
                >
                  <div className="w-10 text-center shrink-0">
                    <div
                      className={`font-en text-xl font-black leading-none ${
                        m.day_of_week === '土'
                          ? 'text-blue-600'
                          : m.day_of_week === '日'
                          ? 'text-red-600'
                          : 'text-stone-700'
                      }`}
                    >
                      {m.date}
                    </div>
                    <div className="text-[11px] font-bold text-stone-500 mt-0.5">
                      {m.day_of_week}
                    </div>
                    {isToday && (
                      <div className="text-[10px] font-bold text-white bg-orange-500 rounded-full px-1.5 py-px mt-1">
                        今日
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-stone-600 leading-snug line-clamp-2 group-active:text-orange-600">
                      {summary}
                    </div>
                  </div>
                  {(hasFavorite || m.needs_chopsticks) && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hasFavorite && (
                        <Heart
                          size={15}
                          className="text-rose-500 fill-rose-500"
                          aria-label="お気に入りメニューあり"
                        />
                      )}
                      {m.needs_chopsticks && (
                        <span className="text-xl drop-shadow-sm" aria-label="お箸が必要">
                          🥢
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })
          ) : loading ? (
            <div className="space-y-2" aria-busy="true" aria-label="月間献立を読み込み中">
              {[...Array(6)].map((_, idx) => (
                <div key={idx} className="h-16 bg-stone-100 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : isError ? (
            <div className="py-16 px-4 text-center text-stone-600 flex flex-col items-center justify-center space-y-4">
              <WifiOff size={36} className="text-stone-400" />
              <div className="space-y-1">
                <p className="font-bold text-sm">献立データを読み込めませんでした</p>
                <p className="text-xs text-stone-500 leading-relaxed">
                  通信環境をご確認のうえ、もう一度お試しください
                </p>
              </div>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-stone-200 shadow-sm text-xs font-bold text-stone-700 hover:text-orange-600 hover:border-orange-200 active:scale-95 transition"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>もう一度読み込む</span>
                </button>
              )}
            </div>
          ) : (
            <div className="py-20 text-center text-stone-500 space-y-2">
              <Info size={32} className="mx-auto text-stone-400" />
              <p className="font-bold text-sm">この月のデータはありません</p>
            </div>
          )}
        </div>
      ) : (
        <div className="py-20 text-center text-stone-500 flex flex-col items-center space-y-3">
          <School size={32} className="text-stone-400" />
          <p className="font-bold text-sm">学校を選択するとリストが表示されます</p>
        </div>
      )}
    </div>
  );
}
