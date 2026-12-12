import fs from 'fs';
import path from 'path';
import { DailyMenu } from './menu';
import { SCHOOL_CATEGORIES } from './schools';

export interface MonthKey {
  year: number;
  month: number;
  /** URL slug: e.g. "2026-10" */
  ym: string;
  /** File base: e.g. "2026_10" */
  fileKey: string;
}

export interface FacilityInfo {
  id: '1' | '2' | '3';
  facilityName: string;
  plainName: string;
  shortName: string;
  schoolTypeLabel: string;
  schoolCategoryLabel: '小学校' | '中学校';
  representativeLabel: string;
  selectTargetSchool: string | null;
  schools: string[];
  anchorId: string;
}

export const FACILITIES: FacilityInfo[] = [
  {
    id: '1',
    facilityName: '浦安市千鳥学校給食センター 第一調理場',
    plainName: '第一調理場',
    shortName: '第一調理場（小学校）',
    schoolTypeLabel: '小学校8校',
    schoolCategoryLabel: '小学校',
    representativeLabel: '浦安小・舞浜小ほか8校',
    selectTargetSchool: null,
    schools: SCHOOL_CATEGORIES.primary.schools
      .filter((s) => s.facility.includes('第一調理場'))
      .map((s) => s.name),
    anchorId: 'facility-1',
  },
  {
    id: '2',
    facilityName: '浦安市千鳥学校給食センター 第二調理場',
    plainName: '第二調理場',
    shortName: '第二調理場（小学校）',
    schoolTypeLabel: '小学校9校',
    schoolCategoryLabel: '小学校',
    representativeLabel: '富岡小・高洲小ほか9校',
    selectTargetSchool: null,
    schools: SCHOOL_CATEGORIES.primary.schools
      .filter((s) => s.facility.includes('第二調理場'))
      .map((s) => s.name),
    anchorId: 'facility-2',
  },
  {
    id: '3',
    facilityName: '浦安市千鳥学校給食センター 第三調理場',
    plainName: '第三調理場',
    shortName: '第三調理場（中学校）',
    schoolTypeLabel: '市内中学校全9校',
    schoolCategoryLabel: '中学校',
    representativeLabel: '浦安中・堀江中ほか全9校',
    selectTargetSchool: '浦安市内中学校すべて',
    schools: ['浦安中学校', '堀江中学校', '見明川中学校', '入船中学校', '富岡中学校', '美浜中学校', '日の出中学校', '明海中学校', '高洲中学校'],
    anchorId: 'facility-3',
  },
];

export function getFacilityById(id: string): FacilityInfo | undefined {
  return FACILITIES.find((f) => f.id === id);
}

function getDataDir(): string {
  const publicDataDir = path.join(process.cwd(), 'public', 'data');
  if (fs.existsSync(publicDataDir)) {
    return publicDataDir;
  }
  return path.join(process.cwd(), '..', 'data');
}

/**
 * 利用可能なすべての年月を取得（新しい順）
 */
export function getAvailableMonths(): MonthKey[] {
  const dataDir = getDataDir();
  if (!fs.existsSync(dataDir)) return [];

  const files = fs.readdirSync(dataDir);
  const months: MonthKey[] = [];

  for (const file of files) {
    const match = /^(\d{4})_(\d{1,2})\.json$/.exec(file);
    if (!match) continue;
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    months.push({
      year,
      month,
      ym: `${year}-${month}`,
      fileKey: `${year}_${month}`,
    });
  }

  return months.sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    return b.month - a.month;
  });
}

/**
 * 指定した年月（"2026-10" など）の献立データを読み込む
 */
export function getMonthMenus(ym: string): { meta: MonthKey; menus: DailyMenu[] } | null {
  const match = /^(\d{4})-(\d{1,2})$/.exec(ym);
  if (!match) return null;

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const fileKey = `${year}_${month}`;
  const filePath = path.join(getDataDir(), `${fileKey}.json`);

  if (!fs.existsSync(filePath)) return null;

  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as { menus?: DailyMenu[] };
    return {
      meta: { year, month, ym: `${year}-${month}`, fileKey },
      menus: parsed.menus || [],
    };
  } catch {
    return null;
  }
}

/**
 * 表示優先対象月（現在年月があれば当月、なければ最新月）を取得
 */
export function getTargetDisplayMonth(): MonthKey | null {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const months = getAvailableMonths();
  return (
    months.find((m) => m.year === currentYear && m.month === currentMonth) ||
    months[0] ||
    null
  );
}

/**
 * 指定月JSONファイルの実更新日時を取得（sitemapのlastmod用）
 */
export function getMonthLastModified(fileKey: string): Date {
  const filePath = path.join(getDataDir(), `${fileKey}.json`);
  try {
    if (fs.existsSync(filePath)) {
      return fs.statSync(filePath).mtime;
    }
  } catch {
    // 取得失敗時は現在時刻へフォールバック
  }
  return new Date();
}

/**
 * 利用可能な献立JSON全体の最新更新日時を取得
 */
export function getLatestDataLastModified(): Date {
  const months = getAvailableMonths();
  if (months.length === 0) return new Date();
  let maxTime = 0;
  for (const m of months) {
    const t = getMonthLastModified(m.fileKey).getTime();
    if (t > maxTime) maxTime = t;
  }
  return maxTime > 0 ? new Date(maxTime) : new Date();
}

export interface FacilityMonthStats {
  totalDays: number;
  chopstickDates: { date: number; dayOfWeek: string }[];
  avgNutrition: {
    energyKcal: number;
    proteinG: number;
    fatG: number;
    saltG: number;
  } | null;
}

/**
 * 調理場別の月間統計（お箸が必要な日一覧・平均栄養価）を算出
 */
export function getFacilityMonthStats(menus: DailyMenu[]): FacilityMonthStats {
  const sorted = [...menus].sort((a, b) => a.date - b.date);
  const chopstickDates = sorted
    .filter((m) => m.needs_chopsticks)
    .map((m) => ({ date: m.date, dayOfWeek: m.day_of_week }));

  if (sorted.length === 0) {
    return { totalDays: 0, chopstickDates: [], avgNutrition: null };
  }

  let sumEnergy = 0;
  let sumProtein = 0;
  let sumFat = 0;
  let sumSalt = 0;
  for (const m of sorted) {
    sumEnergy += m.nutrition.energy_kcal;
    sumProtein += m.nutrition.protein_g;
    sumFat += m.nutrition.fat_g;
    sumSalt += m.nutrition.salt_g;
  }

  const count = sorted.length;
  return {
    totalDays: count,
    chopstickDates,
    avgNutrition: {
      energyKcal: Math.round(sumEnergy / count),
      proteinG: Math.round((sumProtein / count) * 10) / 10,
      fatG: Math.round((sumFat / count) * 10) / 10,
      saltG: Math.round((sumSalt / count) * 10) / 10,
    },
  };
}
