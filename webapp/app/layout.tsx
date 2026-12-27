import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { GoogleAnalytics } from '@next/third-parties/google';
import "./globals.css";
import { SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE, SEARCH_THUMBNAIL, buildPageSocialMeta } from "./site";

// 欧文・数字用（日付の大きな数字や栄養価の数値に使用）。
// 日本語本文は端末のシステムフォント（iOS=ヒラギノ角ゴ / Android=Noto Sans CJK / Win=游ゴシック）を
// 使うため Web フォントは読み込まない。0バイトで一瞬表示でき、各OSで最も鮮明に出る。
const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

function getMenuOrigin(): string | null {
  const baseUrl = process.env.NEXT_PUBLIC_MENU_BASE_URL;
  if (!baseUrl || !baseUrl.startsWith("http")) return null;
  try {
    return new URL(baseUrl).origin;
  } catch {
    return null;
  }
}

export const viewport: Viewport = {
  themeColor: [{ color: "#f97316" }],
  viewportFit: "cover",
};

const ROOT_TITLE = "浦安市の給食献立（PDF不要）今日・今月のお箸とメニュー｜こんだてボード";
const ROOT_DESCRIPTION =
  "【PDFを開かず1秒で確認】浦安市立の小学校（全17校・第一/第二調理場）・中学校（全9校・第三調理場）の今日・今月の給食献立予定表。お箸の要否、カロリー・塩分などの栄養価、三色食品群の食材がすぐわかる保護者運営の無料アプリです。";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: ROOT_TITLE,
  description: ROOT_DESCRIPTION,
  keywords: ["浦安市", "給食", "献立", "献立表", "小学校", "中学校", "今日", "メニュー", "お箸", "千鳥学校給食センター", "第一調理場", "第二調理場", "第三調理場"],
  applicationName: SITE_NAME,
  manifest: `${SITE_URL}/manifest.json`,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_NAME,
  },
  other: {
    thumbnail: SEARCH_THUMBNAIL.url,
  },
  ...buildPageSocialMeta({
    title: ROOT_TITLE,
    description: ROOT_DESCRIPTION,
    path: "/",
    type: "website",
  }),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const menuOrigin = getMenuOrigin();

  return (
    <html lang="ja" className={outfit.variable} suppressHydrationWarning>
      <head>
        {menuOrigin && (
          <link rel="preconnect" href={menuOrigin} crossOrigin="anonymous" />
        )}
        {/*
          Firebase Hosting は kondateboard-day.web.app / kondateboard-day.firebaseapp.com でも
          同一内容を配信するため、正規ホスト（kondateboard.rndesk.day）以外のアクセスは
          localhost 等を除き正規ホストへ送り返す。描画前に実行させたいので next/script ではなくインラインで置く。
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var c=${JSON.stringify(new URL(SITE_URL).hostname)},h=location.hostname;if(h!==c&&h!=="localhost"&&h!=="127.0.0.1"&&!h.endsWith(".local")){location.replace("https://"+c+location.pathname+location.search+location.hash);return;}if(location.search.indexOf("v=app")!==-1){var u=new URL(location.href);u.searchParams.delete("v");var clean=u.pathname+u.search+u.hash;if(typeof fetch==="function"){fetch(clean,{cache:"reload",credentials:"same-origin"}).catch(function(){});}if(history&&history.replaceState){history.replaceState(null,"",clean);}}if(localStorage.getItem("selectedSchool")||location.hash.indexOf("#school=")===0){var s=document.createElement("style");s.id="ks-init";s.textContent=".initial-guide-only{display:none!important}";document.head.appendChild(s);}}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              {
                "@context": "https://schema.org",
                "@type": "WebSite",
                "name": SITE_NAME,
                "alternateName": ["浦安こんだてボード", "浦安市の給食献立 こんだてボード"],
                "url": `${SITE_URL}/`,
                "inLanguage": "ja",
                "image": [SEARCH_THUMBNAIL.url, DEFAULT_OG_IMAGE.url],
                "publisher": {
                  "@type": "Organization",
                  "name": "こんだてボード プロジェクト",
                  "url": `${SITE_URL}/`,
                  "areaServed": {
                    "@type": "City",
                    "name": "浦安市",
                    "containedInPlace": {
                      "@type": "AdministrativeArea",
                      "name": "千葉県"
                    }
                  }
                }
              },
              {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": SITE_NAME,
                "url": `${SITE_URL}/`,
                "inLanguage": "ja",
                "isAccessibleForFree": true,
                "operatingSystem": "All",
                "applicationCategory": "EducationalApplication",
                "description": ROOT_DESCRIPTION,
                "image": [SEARCH_THUMBNAIL.url, DEFAULT_OG_IMAGE.url],
                "offers": {
                  "@type": "Offer",
                  "price": "0",
                  "priceCurrency": "JPY"
                },
                "author": {
                  "@type": "Organization",
                  "name": "こんだてボード プロジェクト"
                }
              }
            ])
          }}
        />
      </head>
      <body>
        {children}
      </body>
      <GoogleAnalytics gaId="G-WJG0XFQ7X8" />
    </html>
  );
}
