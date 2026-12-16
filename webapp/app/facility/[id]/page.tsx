import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  UtensilsCrossed,
  Calendar,
  School,
} from 'lucide-react';
import {
  FACILITIES,
  getFacilityById,
  getAvailableMonths,
  getTargetDisplayMonth,
  getMonthMenus,
  getFacilityMonthStats,
} from '../../lib/archive';
import { sortMenuItems, parseMenuItem } from '../../lib/menu';
import { SITE_URL, SITE_NAME, buildPageSocialMeta, PAGE_IMAGE_SCHEMA } from '../../site';
import SiteFooter from '../../components/SiteFooter';

interface PageProps {
  params: Promise<{ id: string }>;
}

export function generateStaticParams(): { id: string }[] {
  return FACILITIES.map((f) => ({ id: f.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const facility = getFacilityById(id);
  if (!facility) {
    return {
      title: `調理場が見つかりません｜${SITE_NAME}`,
    };
  }

  const targetMonth = getTargetDisplayMonth();
  const ymLabel = targetMonth ? `${targetMonth.year}年${targetMonth.month}月` : '今月';
  const title = `【浦安市 ${facility.schoolCategoryLabel} 給食】${facility.plainName}（${facility.representativeLabel}）今月の献立・お箸｜${SITE_NAME}`;
  const description = `【PDF不要】${facility.facilityName}（${facility.schools.join('・')}）の${ymLabel}給食献立予定表。お箸が必要な日まとめ、毎日のメニュー、栄養価（カロリー・塩分等）、三色食品群の食材を一覧で確認できます。`;

  return {
    title,
    description,
    alternates: { canonical: `/facility/${facility.id}/` },
    ...buildPageSocialMeta({
      title,
      description,
      path: `/facility/${facility.id}/`,
      type: 'website',
    }),
  };
}

export default async function FacilityPage({ params }: PageProps) {
  const { id } = await params;
  const facility = getFacilityById(id);
  if (!facility) {
    notFound();
  }

  const availableMonths = getAvailableMonths();
  const targetMonth = getTargetDisplayMonth();
  const monthData = targetMonth ? getMonthMenus(targetMonth.ym) : null;
  const facilityMenus = (monthData?.menus || [])
    .filter((m) => m.facility_name === facility.facilityName)
    .sort((a, b) => a.date - b.date);

  const stats = getFacilityMonthStats(facilityMenus);
  const ymLabel = monthData ? `${monthData.meta.year}年${monthData.meta.month}月` : '最新月';
  const otherFacilities = FACILITIES.filter((f) => f.id !== facility.id);
  const recentMonths = availableMonths.slice(0, 6);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: `浦安市の給食献立 - ${SITE_NAME}`,
          item: `${SITE_URL}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: `${facility.plainName}（${facility.schoolCategoryLabel}）の給食献立`,
          item: `${SITE_URL}/facility/${facility.id}/`,
        },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `浦安市 ${facility.plainName}（${facility.schoolCategoryLabel}）の給食献立`,
      url: `${SITE_URL}/facility/${facility.id}/`,
      inLanguage: 'ja',
      ...PAGE_IMAGE_SCHEMA,
      isPartOf: {
        '@type': 'WebSite',
        name: SITE_NAME,
        url: `${SITE_URL}/`,
      },
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFFDF9] text-stone-800 pb-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="bg-white/95 backdrop-blur-md border-b border-stone-100 px-4 py-3 sticky top-0 z-30 shadow-sm">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              aria-label="今日の給食画面へ戻る"
              className="p-1.5 -ml-1.5 text-orange-500 rounded-full hover:bg-orange-50 active:scale-95 transition shrink-0"
            >
              <ChevronLeft size={22} />
            </Link>
            <div className="bg-orange-100 p-1.5 rounded-lg text-orange-600 shrink-0">
              <UtensilsCrossed size={18} />
            </div>
            <h1 className="text-sm sm:text-base font-bold text-stone-700 tracking-tight truncate">
              浦安市 {facility.plainName}の給食献立
            </h1>
          </div>
          <Link
            href="/"
            className="text-xs font-bold text-white bg-orange-500 px-3 py-1.5 rounded-full shadow-sm hover:bg-orange-600 transition shrink-0"
          >
            今日の献立へ
          </Link>
        </div>
      </header>

      <main className="max-w-md mx-auto p-3 sm:p-4 space-y-4">
        {/* 1. 対象校＆1タップで今日の献立へ起動 */}
        <section className="bg-white rounded-3xl border border-orange-100 shadow-sm p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-600 bg-orange-50 border border-orange-100 px-2.5 py-0.5 rounded-full">
                  <School size={12} />
                  <span>{facility.schoolTypeLabel}</span>
                </span>
                {monthData && (
                  <span className="inline-block text-[11px] font-bold text-stone-600 bg-stone-100 px-2.5 py-0.5 rounded-full">
                    {ymLabel} 献立予定表
                  </span>
                )}
              </div>
              <h2 className="text-base font-bold text-stone-800 tracking-tight">
                {facility.facilityName} の対象校
              </h2>
            </div>
            <div className="w-16 h-16 rounded-2xl overflow-hidden border border-orange-100 shadow-sm shrink-0 bg-orange-50">
              <Image
                src="/search-thumbnail.jpg"
                alt={`浦安市 ${facility.plainName}の給食献立イメージ`}
                width={800}
                height={800}
                priority
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            浦安市立{facility.schoolCategoryLabel}のうち下記{facility.schools.length}校は{facility.plainName}で調理されており、同じ献立が提供されます。学校をタップすると「今日の給食」画面がすぐ開きます。
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            {facility.schools.map((school) => {
              const targetSchool = facility.selectTargetSchool ?? school;
              return (
                <Link
                  key={school}
                  href={`/#school=${encodeURIComponent(targetSchool)}`}
                  className="py-2 px-3 rounded-xl bg-stone-50/80 border border-stone-200/80 text-xs font-bold text-stone-700 hover:border-orange-300 hover:bg-orange-50/50 hover:text-orange-600 active:scale-[0.98] transition flex items-center justify-between gap-1"
                >
                  <span className="truncate">{school}</span>
                  <ChevronRight size={14} className="text-stone-400 shrink-0" />
                </Link>
              );
            })}
          </div>
        </section>

        {/* 2. 今月のお箸が必要な日まとめ＆平均栄養価 */}
        {stats.totalDays > 0 && (
          <section className="bg-white rounded-3xl border border-stone-100 shadow-sm p-5 space-y-3.5">
            <div className="space-y-1 border-b border-stone-100 pb-2.5">
              <h2 className="text-base font-bold text-stone-800 tracking-tight flex items-center gap-1.5">
                <span>🥢</span>
                <span>{ymLabel}のお箸が必要な日まとめ</span>
              </h2>
              <p className="text-xs text-stone-500 leading-relaxed">
                給食実施 {stats.totalDays}日間のうち、お箸が必要な日は{' '}
                <strong className="text-orange-600">全{stats.chopstickDates.length}日</strong>{' '}
                です（それ以外の日はスプーン等が提供されます）。
              </p>
            </div>

            {stats.chopstickDates.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5">
                {stats.chopstickDates.map((d) => (
                  <li
                    key={d.date}
                    className="text-xs font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-xl"
                  >
                    {d.date}日（{d.dayOfWeek}）
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-stone-500">今月はお箸が必要な日はありません。</p>
            )}

            {stats.avgNutrition && (
              <div className="bg-[#FFFDF9] rounded-2xl p-3 border border-stone-100 space-y-1.5">
                <p className="text-[11px] font-bold text-stone-500 text-center">
                  {ymLabel}の1日あたり平均栄養価（{facility.plainName}）
                </p>
                <div className="flex items-center justify-between gap-1">
                  {[
                    {
                      label: '平均エネルギー',
                      val: stats.avgNutrition.energyKcal,
                      unit: 'kcal',
                      color: 'text-orange-500',
                    },
                    {
                      label: '平均塩分',
                      val: stats.avgNutrition.saltG,
                      unit: 'g',
                      color: 'text-stone-700',
                    },
                    {
                      label: 'タンパク質',
                      val: stats.avgNutrition.proteinG,
                      unit: 'g',
                      color: 'text-stone-700',
                    },
                    {
                      label: '脂質',
                      val: stats.avgNutrition.fatG,
                      unit: 'g',
                      color: 'text-stone-700',
                    },
                  ].map((n) => (
                    <div key={n.label} className="flex flex-col items-center flex-1">
                      <span className="text-[10px] font-medium text-stone-500 whitespace-nowrap">
                        {n.label}
                      </span>
                      <span className={`font-en text-sm font-medium ${n.color}`}>
                        {n.val} <small className="text-[10px] font-normal">{n.unit}</small>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* 3. 今月の毎日の給食献立一覧 */}
        <section className="bg-white rounded-3xl border border-stone-100 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="border-b border-stone-100 pb-3 space-y-1">
            <span className="inline-block text-[11px] font-bold text-orange-600 bg-orange-50 px-2.5 py-0.5 rounded-full">
              {ymLabel} 毎日の献立
            </span>
            <h2 className="text-base font-bold text-stone-800 tracking-tight">
              {ymLabel}の給食献立一覧（{facility.plainName}）
            </h2>
          </div>

          {facilityMenus.length > 0 && monthData ? (
            <div className="divide-y divide-stone-100">
              {facilityMenus.map((m, idx) => {
                const sortedItems = sortMenuItems(m.menu_items);
                const allIngredients = [
                  ...(m.ingredients?.body_building || []),
                  ...(m.ingredients?.energy_source || []),
                  ...(m.ingredients?.body_regulating || []),
                ];

                return (
                  <article
                    key={m.date_id}
                    className={`py-3.5 first:pt-1 last:pb-1 space-y-2 ${
                      idx >= 4 ? 'cv-auto-card' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-stone-800">
                        {monthData.meta.month}月{m.date}日（{m.day_of_week}）
                      </h3>
                      {m.needs_chopsticks ? (
                        <span className="text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-full">
                          🥢 お箸が必要
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-stone-500 bg-stone-50 px-2 py-0.5 rounded-full">
                          🥄 スプーン等
                        </span>
                      )}
                    </div>

                    <ul className="flex flex-wrap gap-1.5">
                      {sortedItems.map((item, itemIdx) => {
                        const { isMain, emoji, name } = parseMenuItem(item);
                        return (
                          <li
                            key={itemIdx}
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

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500">
                      <span>
                        エネルギー:{' '}
                        <strong className="text-stone-700">{m.nutrition.energy_kcal}kcal</strong>
                      </span>
                      <span>
                        タンパク質:{' '}
                        <strong className="text-stone-700">{m.nutrition.protein_g}g</strong>
                      </span>
                      <span>
                        脂質: <strong className="text-stone-700">{m.nutrition.fat_g}g</strong>
                      </span>
                      <span>
                        塩分: <strong className="text-stone-700">{m.nutrition.salt_g}g</strong>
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
              })}
            </div>
          ) : (
            <p className="text-xs text-stone-500 py-4 text-center">
              現在この調理場の献立データはありません。
            </p>
          )}
        </section>

        {/* 4. 過去の月別献立＆他の調理場への導線 */}
        <section className="bg-white rounded-3xl border border-stone-100 shadow-sm p-5 space-y-4">
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
              <Calendar size={16} className="text-orange-500" />
              <span>{facility.plainName}の月別献立アーカイブ</span>
            </h2>
            <div className="grid grid-cols-3 gap-1.5">
              {recentMonths.map((m) => (
                <Link
                  key={m.ym}
                  href={`/archive/${m.ym}/#${facility.anchorId}`}
                  className="py-2 px-2.5 rounded-xl bg-stone-50 border border-stone-100 text-xs font-bold text-stone-700 hover:border-orange-200 hover:text-orange-600 transition text-center"
                >
                  {m.year}年{m.month}月
                </Link>
              ))}
            </div>
            <Link
              href="/archive/"
              className="block text-center text-xs font-bold text-orange-600 hover:underline pt-0.5"
            >
              すべての月別献立一覧をみる →
            </Link>
          </div>

          <div className="border-t border-stone-100 pt-3.5 space-y-2">
            <h2 className="text-sm font-bold text-stone-800">
              他の調理場の献立もみる
            </h2>
            <div className="grid gap-2">
              {otherFacilities.map((other) => (
                <Link
                  key={other.id}
                  href={`/facility/${other.id}/`}
                  className="flex items-center justify-between p-3 rounded-2xl bg-stone-50/70 border border-stone-100 hover:border-orange-200 hover:bg-orange-50/40 transition"
                >
                  <div>
                    <div className="text-xs font-bold text-stone-800">
                      {other.shortName}（{other.schoolTypeLabel}）
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">
                      {other.representativeLabel}
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-stone-400 shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        </section>

        <SiteFooter />
      </main>
    </div>
  );
}
