import type { Metadata } from 'next';

export const SITE_URL = "https://kondateboard.rndesk.day";
export const SITE_NAME = "こんだてボード";

export const DEFAULT_OG_IMAGE = {
  url: `${SITE_URL}/opengraph-image.png`,
  width: 1200,
  height: 630,
  alt: "浦安市の小・中学校 給食献立アプリ こんだてボード",
} as const;

export const SEARCH_THUMBNAIL = {
  url: `${SITE_URL}/search-thumbnail.jpg`,
  width: 800,
  height: 800,
  alt: "浦安市の給食献立 こんだてボード（小学校・中学校の給食メニュー・お箸）",
} as const;

export const PAGE_IMAGE_SCHEMA = {
  primaryImageOfPage: {
    "@type": "ImageObject",
    url: SEARCH_THUMBNAIL.url,
    width: SEARCH_THUMBNAIL.width,
    height: SEARCH_THUMBNAIL.height,
  },
  image: [SEARCH_THUMBNAIL.url, DEFAULT_OG_IMAGE.url],
} as const;

export function buildPageSocialMeta({
  title,
  description,
  path,
  type = 'website',
}: {
  title: string;
  description: string;
  path: string;
  type?: 'website' | 'article';
}): Pick<Metadata, 'openGraph' | 'twitter'> {
  return {
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${path}`,
      siteName: SITE_NAME,
      locale: 'ja_JP',
      type,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [DEFAULT_OG_IMAGE.url],
    },
  };
}
