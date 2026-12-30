import type { Metadata } from 'next';
import {
  getAvailableMonths,
  getTargetDisplayMonth,
  getMonthMenus,
  getJstNowParts,
  FACILITIES,
} from './lib/archive';
import { SITE_URL, SITE_NAME, PAGE_IMAGE_SCHEMA } from './site';
import HomeClient, { FacilitySample, HomeFaqItem } from './components/HomeClient';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

const HOME_FAQ: HomeFaqItem[] = [
  {
    q: '浦安市の第一調理場・第二調理場・第三調理場の違いは何ですか？',
    a: '浦安市立の学校給食はすべて千鳥学校給食センターで作られています。小学校（全17校）は第一調理場（浦安小・南小・北部小・美浜南小・東小・舞浜小・美浜北小・入船小の8校）と第二調理場（見明川小・富岡小・日の出小・明海小・高洲小・日の出南小・明海南小・高洲北小・東野小の9校）に分かれており、中学校（全9校）はすべて第三調理場の共通献立です。学校を選ぶと該当する調理場の献立が表示されます。',
  },
  {
    q: 'お箸が必要な日はどうやって確認できますか？',
    a: '献立予定表のお箸マークを毎日自動で判定し、献立カード上に「おはしあり／おはし不要」と分かりやすく表示します。一覧タブではお箸が必要な日にアイコンが付き、各調理場の月間ページでは今月のお箸が必要な日のまとめリストも確認できます。',
  },
  {
    q: '来月の給食献立はいつごろ更新されますか？',
    a: '浦安市公式サイトで翌月分の献立予定表PDFが公開されたあと、前月の下旬から月初にかけて順次反映しています。アプリを開くと自動で最新月を取得するため、更新のための操作は不要です。',
  },
  {
    q: 'アレルギー情報や急な献立変更も確認できますか？',
    a: 'こんだてボードは献立名・栄養価・三色食品群の食材と、AIによる非公式の参考メモ（「きょうのひとこと」）を表示する保護者運営の非公式アプリであり、食物アレルギー詳細表示には対応していません。アレルギーに関わる判断や急な献立変更は、必ず学校または浦安市が配布する「食品材料一覧表」等の公式資料でご確認ください。',
  },
];

export default function HomePage() {
  const { day: currentDay } = getJstNowParts();

  // 当月のデータがあれば当月、なければ最新の月を取得して初期プレビュー用の献立データを抽出
  const availableMonths = getAvailableMonths();
  const latestMonth = getTargetDisplayMonth();
  const recentMonths = availableMonths.slice(0, 4);

  const monthData = latestMonth ? getMonthMenus(latestMonth.ym) : null;
  const allMenus = monthData?.menus || [];

  const facilitySamples: FacilitySample[] = [];
  const labels = [
    { shortLabel: '第一調理場', subLabel: '小学校8校' },
    { shortLabel: '第二調理場', subLabel: '小学校9校' },
    { shortLabel: '第三調理場', subLabel: '中学校全9校' },
  ];

  FACILITIES.forEach((fac, idx) => {
    const menusForFacility = allMenus
      .filter((m) => m.facility_name === fac.facilityName)
      .sort((a, b) => a.date - b.date);

    if (menusForFacility.length > 0) {
      // 現在日以降で最も近い給食日、なければ月内の代表的な日を選択
      const sampleMenu =
        menusForFacility.find((m) => m.date >= currentDay) ||
        menusForFacility[menusForFacility.length - 1];

      facilitySamples.push({
        facilityId: fac.id,
        facilityName: fac.facilityName,
        shortLabel: labels[idx]?.shortLabel || fac.plainName,
        subLabel: labels[idx]?.subLabel || fac.schoolTypeLabel,
        schools: fac.schools,
        sampleMenu,
      });
    }
  });

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `浦安市の給食献立 - ${SITE_NAME}`,
      url: `${SITE_URL}/`,
      inLanguage: 'ja',
      ...PAGE_IMAGE_SCHEMA,
      isPartOf: {
        '@type': 'WebSite',
        name: SITE_NAME,
        url: `${SITE_URL}/`,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: HOME_FAQ.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HomeClient
        facilitySamples={facilitySamples}
        latestMonth={latestMonth}
        recentMonths={recentMonths}
        faqItems={HOME_FAQ}
      />
    </>
  );
}
