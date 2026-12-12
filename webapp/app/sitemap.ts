export const dynamic = 'force-static';
import { MetadataRoute } from 'next';
import { SITE_URL } from './site';
import {
  FACILITIES,
  getAvailableMonths,
  getMonthLastModified,
  getLatestDataLastModified,
} from './lib/archive';

const TEMPLATE_UPDATED_AT = new Date('2026-12-13T00:00:00+09:00');

export default function sitemap(): MetadataRoute.Sitemap {
  const months = getAvailableMonths();
  const latestDataDate = getLatestDataLastModified();
  const freshDate = new Date(
    Math.max(latestDataDate.getTime(), TEMPLATE_UPDATED_AT.getTime())
  );

  const facilityEntries: MetadataRoute.Sitemap = FACILITIES.map((f) => ({
    url: `${SITE_URL}/facility/${f.id}/`,
    lastModified: freshDate,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  const archiveEntries: MetadataRoute.Sitemap = months.map((m, idx) => ({
    url: `${SITE_URL}/archive/${m.ym}/`,
    lastModified: getMonthLastModified(m.fileKey),
    changeFrequency: idx <= 1 ? 'weekly' : 'monthly',
    priority: idx <= 1 ? 0.8 : 0.7,
  }));

  return [
    {
      url: `${SITE_URL}/`,
      lastModified: freshDate,
      changeFrequency: 'daily',
      priority: 1,
    },
    ...facilityEntries,
    {
      url: `${SITE_URL}/archive/`,
      lastModified: freshDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/about/`,
      lastModified: TEMPLATE_UPDATED_AT,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    ...archiveEntries,
  ];
}
