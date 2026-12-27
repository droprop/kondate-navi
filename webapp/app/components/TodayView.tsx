'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight, UtensilsCrossed } from 'lucide-react';
import { DailyMenu } from '../lib/menu';
import MenuDetailCard from './MenuDetailCard';

interface TodayViewProps {
  currentDate: Date;
  isMounted?: boolean;
  displayMenu: DailyMenu | undefined;
  selectedSchool: string;
  loading?: boolean;
  onPrevDay: () => void;
  onNextDay: () => void;
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export default function TodayView({
  currentDate,
  isMounted = true,
  displayMenu,
  selectedSchool,
  loading = false,
  onPrevDay,
  onNextDay,
}: TodayViewProps) {
  const swipeContainerRef = useRef<HTMLDivElement>(null);
  const swipeStateRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
    lock: 'none' | 'x' | 'y';
  } | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    swipeStateRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      lastDx: 0,
      lock: 'none',
    };
    if (swipeContainerRef.current) {
      swipeContainerRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = swipeStateRef.current;
    if (!state || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;

    if (state.lock === 'none') {
      if (Math.hypot(dx, dy) < 8) return;
      state.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
    }

    if (state.lock === 'x') {
      state.lastDx = dx;
      const damped = Math.max(-90, Math.min(90, dx * 0.35));
      if (swipeContainerRef.current) {
        swipeContainerRef.current.style.transform = `translate3d(${damped}px, 0, 0)`;
      }
    }
  };

  const resetSwipeTransform = (animate: boolean) => {
    const el = swipeContainerRef.current;
    if (!el) return;
    el.style.transition = animate ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    el.style.transform = '';
  };

  const handleTouchEnd = () => {
    const state = swipeStateRef.current;
    swipeStateRef.current = null;

    if (!state || state.lock !== 'x') {
      resetSwipeTransform(true);
      return;
    }

    const elapsed = Date.now() - state.startTime;
    const isSwipe =
      Math.abs(state.lastDx) > 55 || (Math.abs(state.lastDx) > 30 && elapsed < 250);

    if (isSwipe) {
      resetSwipeTransform(false);
      if (state.lastDx < 0) onNextDay();
      else onPrevDay();
    } else {
      resetSwipeTransform(true);
    }
  };

  const dayOfWeek = currentDate.getDay();

  return (
    <div className="space-y-3.5">
      {/* 日付ナビゲーション（2段横並びコンパクト） */}
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={onPrevDay}
          aria-label="前の日へ"
          className="p-2 text-orange-500 active:scale-95 transition hover:bg-orange-50 rounded-full"
        >
          <ChevronLeft size={24} />
        </button>
        <div
          key={isMounted ? 'client' : 'server'}
          className="text-center flex flex-col items-center"
        >
          <div
            suppressHydrationWarning
            className="font-en text-[10px] font-black text-stone-500 uppercase tracking-widest leading-none mb-1"
          >
            {currentDate.getFullYear()} / {currentDate.getMonth() + 1}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-baseline gap-0.5">
              <div
                suppressHydrationWarning
                className="font-en text-[30px] font-black text-stone-800 tracking-tighter leading-none"
              >
                {currentDate.getDate()}
              </div>
              <span className="text-sm font-bold text-stone-800">日</span>
            </div>
            <div
              suppressHydrationWarning
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full shadow-sm border leading-tight ${
                dayOfWeek === 0
                  ? 'bg-red-50 text-red-600 border-red-100'
                  : dayOfWeek === 6
                  ? 'bg-blue-50 text-blue-600 border-blue-100'
                  : 'bg-orange-50 text-orange-600 border-orange-100'
              }`}
            >
              {WEEKDAY_LABELS[dayOfWeek]}曜日
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onNextDay}
          aria-label="次の日へ"
          className="p-2 text-orange-500 active:scale-95 transition hover:bg-orange-50 rounded-full"
        >
          <ChevronRight size={24} />
        </button>
      </div>

      {selectedSchool && (
        // 左右スワイプで前日／翌日へ移動できる（縦スクロールはブラウザ標準に委譲）
        <div
          ref={swipeContainerRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="touch-pan-y"
        >
          {displayMenu ? (
            <MenuDetailCard key={displayMenu.date_id} menu={displayMenu} variant="today" />
          ) : loading ? (
            <div className="space-y-4" aria-busy="true" aria-label="献立データを読み込み中">
              <div className="h-11 bg-stone-100 rounded-2xl animate-pulse" />
              <div className="h-64 bg-stone-100 rounded-3xl animate-pulse" />
              <div className="h-16 bg-stone-100 rounded-2xl animate-pulse" />
              <div className="h-40 bg-stone-100 rounded-3xl animate-pulse" />
            </div>
          ) : (
            <div className="py-20 text-center text-stone-500 flex flex-col items-center justify-center space-y-4">
              <UtensilsCrossed size={48} className="text-stone-400" />
              <p className="font-bold text-sm">
                この日は給食がありません<br />
                <span className="text-xs font-normal mt-1 block">（または献立未登録）</span>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
