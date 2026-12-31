'use client';

import { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import {
  UtensilsCrossed,
  Settings,
  Download,
  Sparkles,
  CheckCircle2,
  Calendar,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';

import { SCHOOL_CATEGORIES, SCHOOL_MAPPING } from '../lib/schools';
import type { MonthKey } from '../lib/archive';
import { type DailyMenu, parseMenuItem } from '../lib/menu';
import {
  type FavoriteMenuItem,
  loadFavorites,
  normalizeMenuKey,
  saveFavorites,
} from '../lib/favorites';
import {
  DEFAULT_PUSH_PREFS,
  type PushPreferences,
  getFacilityIdFromSchool,
  getNotificationPermission,
  isPushFeatureAvailable,
  loadPushPrefs,
  sendTestPushNotification,
  syncPushSubscription,
} from '../lib/push';
import MenuDetailCard from './MenuDetailCard';
import TodayView from './TodayView';
import MonthListView from './MonthListView';
import SettingsDialog from './SettingsDialog';
import InstallDialog, { type InstallEnv } from './InstallDialog';
import SiteFooter from './SiteFooter';

export interface FacilitySample {
  facilityId: '1' | '2' | '3';
  facilityName: string;
  shortLabel: string;
  subLabel: string;
  schools: string[];
  sampleMenu: DailyMenu;
}

export interface HomeFaqItem {
  q: string;
  a: string;
}

interface HomeClientProps {
  facilitySamples: FacilitySample[];
  latestMonth: MonthKey | null;
  recentMonths: MonthKey[];
  faqItems: HomeFaqItem[];
}

const SWR_PREFIX = 'swr_menu_';
const MAX_CACHED_MONTHS = 18;
const EMPTY_MENUS: DailyMenu[] = [];
const EMPTY_FAVORITES: FavoriteMenuItem[] = [];

const emptySubscribe = () => () => {};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface ClientBootstrap {
  mounted: boolean;
  school: string;
  cacheKey: string;
  cachedMenus: DailyMenu[] | null;
  favorites: FavoriteMenuItem[];
  pushPrefs: PushPreferences;
  pushAvailable: boolean;
  pushPermission: NotificationPermission | 'unsupported';
  isStandalone: boolean;
  installEnv: InstallEnv;
}

const SERVER_BOOTSTRAP: ClientBootstrap = {
  mounted: false,
  school: '',
  cacheKey: '',
  cachedMenus: null,
  favorites: EMPTY_FAVORITES,
  pushPrefs: DEFAULT_PUSH_PREFS,
  pushAvailable: false,
  pushPermission: 'unsupported',
  isStandalone: true,
  installEnv: 'desktop',
};

let lastBootstrapSig = '';
let lastBootstrapSnap: ClientBootstrap = SERVER_BOOTSTRAP;
let sessionHashSchool = '';

function detectInstallEnv(): InstallEnv {
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(ua);
  const isInApp = /\bline\/|instagram|fban|fbav|fb_iab|twitter|yjapp/.test(ua);

  if (isInApp && isIOS) return 'in-app-ios';
  if (isInApp && isAndroid) return 'in-app-android';
  if (isIOS && /crios|edgios|fxios/.test(ua)) return 'ios-chrome';
  if (isIOS) return 'ios-safari';
  if (isAndroid) return 'android';
  return 'desktop';
}

function getClientBootstrap(): ClientBootstrap {
  const hash = window.location.hash;
  const storedSchool = safeGetStorage('selectedSchool') || '';
  const now = new Date();
  const cacheKey = `${now.getFullYear()}_${now.getMonth() + 1}`;
  const sig = `${hash}|${storedSchool}|${sessionHashSchool}|${cacheKey}`;

  if (sig === lastBootstrapSig && lastBootstrapSnap.mounted) {
    return lastBootstrapSnap;
  }

  let school = storedSchool || sessionHashSchool;
  if (hash.startsWith('#school=')) {
    try {
      const fromHash = decodeURIComponent(hash.slice('#school='.length));
      if (SCHOOL_MAPPING[fromHash]) {
        school = fromHash;
        sessionHashSchool = fromHash;
      }
    } catch {
      // 不正なパーセントエンコードのハッシュは無視
    }
  }
  if (!SCHOOL_MAPPING[school]) {
    school = '';
  }

  let cachedMenus: DailyMenu[] | null = null;
  if (school) {
    const raw = safeGetStorage(`${SWR_PREFIX}${cacheKey}`);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          cachedMenus = parsed;
        }
      } catch {
        // 破損キャッシュは後続のネットワーク取得で復旧
      }
    }
  }

  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;

  const installEnv = detectInstallEnv();
  const favorites = isStandalone ? loadFavorites() : EMPTY_FAVORITES;
  const pushAvailable = isStandalone && isPushFeatureAvailable();
  const pushPrefs = pushAvailable ? loadPushPrefs() : DEFAULT_PUSH_PREFS;
  const pushPermission = pushAvailable ? getNotificationPermission() : 'unsupported';

  lastBootstrapSig = sig;
  lastBootstrapSnap = {
    mounted: true,
    school,
    cacheKey,
    cachedMenus,
    favorites,
    pushPrefs,
    pushAvailable,
    pushPermission,
    isStandalone,
    installEnv,
  };
  return lastBootstrapSnap;
}

function getServerBootstrap(): ClientBootstrap {
  return SERVER_BOOTSTRAP;
}

const PRIMARY_FACILITY_GROUPS = [
  {
    facilityId: '1',
    title: '第一調理場（小学校8校）',
    schools: SCHOOL_CATEGORIES.primary.schools.filter((s) => s.facility.includes('第一調理場')),
  },
  {
    facilityId: '2',
    title: '第二調理場（小学校9校）',
    schools: SCHOOL_CATEGORIES.primary.schools.filter((s) => s.facility.includes('第二調理場')),
  },
] as const;

const FEATURE_ITEMS = [
  {
    title: 'PDFを開かずに1秒で今日の給食がわかる',
    desc: '毎月公開される献立予定表PDFを探して拡大する必要はありません。選んだ学校の献立がすぐに開きます。',
  },
  {
    title: 'お箸が必要な日をひと目で確認',
    desc: '献立表のお箸マークを自動で判定し、献立カード上に「おはし持参／おはし不要」と分かりやすく表示します。',
  },
  {
    title: '栄養価と三色食品群で夕飯づくりの参考に',
    desc: 'カロリー・塩分・たんぱく質・脂質と、赤・黄・緑の食材がわかるため、夕食の献立決めにも役立ちます。',
  },
] as const;

function toDayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function formatHeaderSchoolName(school: string): string {
  if (!school) return '学校を選択';
  if (school === '浦安市内中学校すべて') return '市内中学校';
  return school.replace(/小学校$/, '小');
}

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function pruneOldMenuCaches(keepCount: number) {
  try {
    const keys: { key: string; sortVal: number }[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(SWR_PREFIX)) continue;
      const m = /^swr_menu_(\d{4})_(\d{1,2})$/.exec(k);
      const sortVal = m ? parseInt(m[1], 10) * 100 + parseInt(m[2], 10) : 0;
      keys.push({ key: k, sortVal });
    }
    if (keys.length <= keepCount) return;
    keys.sort((a, b) => a.sortVal - b.sortVal);
    const removeCount = keys.length - keepCount;
    for (let i = 0; i < removeCount; i += 1) {
      localStorage.removeItem(keys[i].key);
    }
  } catch {
    // ストレージアクセス不可環境では無視
  }
}

function safeSetStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    if (key.startsWith(SWR_PREFIX)) {
      pruneOldMenuCaches(MAX_CACHED_MONTHS);
    }
  } catch {
    // QuotaExceededError 等では古い月キャッシュを整理して1回だけ再試行
    pruneOldMenuCaches(4);
    try {
      localStorage.setItem(key, value);
    } catch {
      // プライベートブラウズ等で保存不可の場合はメモリキャッシュのみで動作継続
    }
  }
}

type TransitionDirection = 'forward' | 'backward';

interface ViewTransitionLike {
  ready?: Promise<void>;
  finished?: Promise<void>;
}

type StartViewTransitionDoc = Document & {
  startViewTransition?: (
    callbackOrOptions:
      | (() => void)
      | { update: () => void; types?: string[] }
  ) => ViewTransitionLike;
};

function runViewTransition(updateFn: () => void, direction?: TransitionDirection) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    updateFn();
    return;
  }
  const prefersReduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const doc = document as StartViewTransitionDoc;

  if (prefersReduced || typeof doc.startViewTransition !== 'function') {
    updateFn();
    return;
  }

  const syncUpdate = () => {
    flushSync(updateFn);
  };

  let transition: ViewTransitionLike | undefined;
  try {
    if (direction && 'ViewTransitionTypeSet' in window) {
      transition = doc.startViewTransition({
        update: syncUpdate,
        types: [direction],
      });
    } else {
      transition = doc.startViewTransition(syncUpdate);
    }
  } catch {
    // startViewTransition のオーバーロード非対応ブラウザ向けフォールバック
    try {
      transition = doc.startViewTransition(syncUpdate);
    } catch {
      updateFn();
      return;
    }
  }

  // 連続タップで前のトランジションが中断された場合の未処理Rejectionを抑制
  transition?.ready?.catch(() => {});
  transition?.finished?.catch(() => {});
}

export default function HomeClient({
  facilitySamples,
  latestMonth,
  recentMonths,
  faqItems,
}: HomeClientProps) {
  const bootstrap = useSyncExternalStore(
    emptySubscribe,
    getClientBootstrap,
    getServerBootstrap
  );

  const [menusCache, setMenusCache] = useState<Record<string, DailyMenu[]>>({});
  const [failedMonths, setFailedMonths] = useState<Record<string, boolean>>({});
  const [userSelectedSchool, setUserSelectedSchool] = useState<string | null>(null);
  const [userFavorites, setUserFavorites] = useState<FavoriteMenuItem[] | null>(null);
  const [userPushPrefs, setUserPushPrefs] = useState<PushPreferences | null>(null);
  const [userPushPermission, setUserPushPermission] = useState<
    NotificationPermission | 'unsupported' | null
  >(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatusMessage, setPushStatusMessage] = useState<string | null>(null);
  const [isSettingOpen, setIsSettingOpen] = useState(false);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [todayDate, setTodayDate] = useState(() => new Date());
  const [reloadTick, setReloadTick] = useState(0);
  const [viewMode, setViewMode] = useState<'today' | 'calendar'>('today');
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedInSession, setInstalledInSession] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [previewFacilityIdx, setPreviewFacilityIdx] = useState(0);

  const selectedSchool = userSelectedSchool ?? bootstrap.school;
  const isMounted = bootstrap.mounted;
  const isStandalone = bootstrap.isStandalone;
  const installEnv = bootstrap.installEnv;
  const favoritesEnabled = isMounted && isStandalone;
  const favorites = userFavorites ?? bootstrap.favorites;
  const pushAvailable = isMounted && bootstrap.pushAvailable;
  const pushPrefs = userPushPrefs ?? bootstrap.pushPrefs;
  const pushPermission = userPushPermission ?? bootstrap.pushPermission;
  const favoriteKeys = useMemo(() => new Set(favorites.map((f) => f.key)), [favorites]);
  const showInstallButton =
    !isStandalone &&
    !installedInSession &&
    (installEnv !== 'desktop' || Boolean(deferredInstallPrompt));

  // このセッション内でネットワーク再検証済みの月キー（通信エラー時は登録せず再訪時に再試行可能にする）
  const fetchedMonthsRef = useRef<Set<string>>(new Set());
  // PWAを翌朝バックグラウンド復帰させたときの日付ロールオーバー検知用
  const lastTodayKeyRef = useRef<string>('');

  useEffect(() => {
    const now = new Date();
    lastTodayKeyRef.current = toDayKey(now);

    const hash = window.location.hash;
    if (hash.startsWith('#school=')) {
      try {
        const fromHash = decodeURIComponent(hash.slice('#school='.length));
        if (SCHOOL_MAPPING[fromHash]) {
          safeSetStorage('selectedSchool', fromHash);
        }
      } catch {
        // 不正なパーセントエンコードのハッシュは無視
      }
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }

    // React state に反映されたので初期チラつき防止用の style タグは役目を終えて削除
    document.getElementById('ks-init')?.remove();

    // Service Worker 登録（オフライン時もアプリシェルを表示できるようにする）
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // 登録失敗してもアプリ動作には影響しない
      });
    }

    // 翌朝PWAをフォアグラウンド復帰させたときに「今日」を自動追従させる
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const freshNow = new Date();
      const freshKey = toDayKey(freshNow);
      const prevTodayKey = lastTodayKeyRef.current;
      if (freshKey === prevTodayKey) return;

      lastTodayKeyRef.current = freshKey;
      setTodayDate(freshNow);
      // 新しい日になったら同月内でも最新データ再検証を確実に発火させる
      fetchedMonthsRef.current.clear();
      setReloadTick((t) => t + 1);

      // ユーザーが「前回の今日」を見ていた場合のみ、新しい今日へ自動更新する
      setCurrentDate((prev) => (toDayKey(prev) === prevTodayKey ? freshNow : prev));
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Android Chrome 等でのネイティブPWAインストールプロンプトを捕捉
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstalledInSession(true);
      setDeferredInstallPrompt(null);
      setIsInstallModalOpen(false);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (userSelectedSchool) {
      safeSetStorage('selectedSchool', userSelectedSchool);
    }
  }, [userSelectedSchool]);

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth() + 1;
  const currentCacheKey = `${currentYear}_${currentMonth}`;
  const bootstrapMonthMenus =
    currentCacheKey === bootstrap.cacheKey ? bootstrap.cachedMenus : null;
  const effectiveMonthMenus = menusCache[currentCacheKey] ?? bootstrapMonthMenus;
  const isLoadingCurrentMonth =
    Boolean(selectedSchool) && effectiveMonthMenus === null && !failedMonths[currentCacheKey];
  const isCurrentMonthError =
    Boolean(failedMonths[currentCacheKey]) && effectiveMonthMenus === null;

  // 動的Fetch処理 (学校選択済み かつ 年月が変わるたびに実行)
  useEffect(() => {
    if (!selectedSchool) return;

    const cacheKey = `${currentYear}_${currentMonth}`;

    // このセッション内で既にネットワーク確認済みならスキップ
    if (fetchedMonthsRef.current.has(cacheKey)) return;

    const controller = new AbortController();
    let cancelled = false;

    async function loadMonthData() {
      // 1. 【爆速表示】まずは LocalStorage にキャッシュがあれば即座に画面に出す（待ち時間ゼロ）
      const localSWRKey = `${SWR_PREFIX}${cacheKey}`;
      const cachedString = safeGetStorage(localSWRKey);
      let hasValidCache = false;

      if (cachedString) {
        try {
          const parsed = JSON.parse(cachedString);
          if (Array.isArray(parsed)) {
            hasValidCache = true;
            setMenusCache((prev) => (prev[cacheKey] ? prev : { ...prev, [cacheKey]: parsed }));
          }
        } catch {
          // 破損キャッシュは無視してネットワークから再取得
        }
      }

      // 前回通信失敗した月を再訪した際はリトライ中として失敗フラグを解除
      setFailedMonths((prev) => (prev[cacheKey] ? { ...prev, [cacheKey]: false } : prev));

      // 2. 【裏側更新】裏で最新のデータを必ず取りに行く（変更がなければ 304 で軽量）
      try {
        const baseUrl = (process.env.NEXT_PUBLIC_MENU_BASE_URL || '/data').replace(/\/$/, '');
        const dataUrl = `${baseUrl}/${cacheKey}.json`;

        const res = await fetch(dataUrl, {
          cache: 'no-cache',
          signal: controller.signal,
        });

        if (cancelled) return;

        if (!res.ok) {
          // 404（未公開月）はセッション内再試行を抑止。ただし手元キャッシュは消さない。
          if (res.status === 404) {
            fetchedMonthsRef.current.add(cacheKey);
            if (!hasValidCache) {
              setMenusCache((prev) => ({ ...prev, [cacheKey]: [] }));
            }
          } else if (!hasValidCache) {
            setFailedMonths((prev) => ({ ...prev, [cacheKey]: true }));
          }
          return;
        }

        const data = (await res.json()) as { menus?: DailyMenu[] };
        if (cancelled) return;

        const apiMenus = Array.isArray(data.menus) ? data.menus : [];
        const serialized = JSON.stringify(apiMenus);
        fetchedMonthsRef.current.add(cacheKey);

        // 3. キャッシュ内容と完全に同一なら不要な再レンダリング＆ストレージ書き込みをスキップ
        if (!hasValidCache || serialized !== cachedString) {
          setMenusCache((prev) => ({ ...prev, [cacheKey]: apiMenus }));
          safeSetStorage(localSWRKey, serialized);
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        console.error(`Failed to load menu data for ${cacheKey}:`, err);
        // 通信エラー時は fetchedMonthsRef に登録せず、再訪問時に再取得できるようにしつつローディングを解除
        if (!hasValidCache) {
          setFailedMonths((prev) => ({ ...prev, [cacheKey]: true }));
        }
      }
    }

    loadMonthData();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedSchool, currentYear, currentMonth, reloadTick]);

  const currentMonthMenusData = effectiveMonthMenus ?? EMPTY_MENUS;

  const currentDay = currentDate.getDate();

  const displayMenu = useMemo(() => {
    if (!selectedSchool) return undefined;
    const facility = SCHOOL_MAPPING[selectedSchool]?.facility;
    if (!facility) return undefined;
    return currentMonthMenusData.find(
      (menu) =>
        menu.facility_name === facility &&
        menu.year === currentYear &&
        menu.month === currentMonth &&
        menu.date === currentDay
    );
  }, [currentMonthMenusData, selectedSchool, currentYear, currentMonth, currentDay]);

  const currentMonthMenus = useMemo(() => {
    if (!selectedSchool) return [];
    const facility = SCHOOL_MAPPING[selectedSchool]?.facility;
    if (!facility) return [];
    return currentMonthMenusData
      .filter(
        (menu) =>
          menu.facility_name === facility &&
          menu.year === currentYear &&
          menu.month === currentMonth
      )
      .sort((a, b) => a.date - b.date);
  }, [currentMonthMenusData, selectedSchool, currentYear, currentMonth]);

  const nextMonthYear = currentMonth === 12 ? currentYear + 1 : currentYear;
  const nextMonthNum = currentMonth === 12 ? 1 : currentMonth + 1;
  const nextCacheKey = `${nextMonthYear}_${nextMonthNum}`;
  const hasRemainingInCurrentMonth = currentMonthMenus.some((m) => m.date > currentDay);
  const shouldPrefetchNextMonth = Boolean(
    selectedSchool &&
      viewMode === 'today' &&
      !displayMenu &&
      !isLoadingCurrentMonth &&
      !isCurrentMonthError &&
      effectiveMonthMenus !== null &&
      !hasRemainingInCurrentMonth
  );

  // 月末や冬休みなど当月に残りの給食がないときだけ、翌月データを1回確認してジャンプ導線を出す
  useEffect(() => {
    if (!shouldPrefetchNextMonth) return;
    if (menusCache[nextCacheKey] !== undefined) return;
    if (fetchedMonthsRef.current.has(nextCacheKey)) return;

    const controller = new AbortController();
    let cancelled = false;

    async function prefetchNextMonth() {
      const localSWRKey = `${SWR_PREFIX}${nextCacheKey}`;
      const cachedString = safeGetStorage(localSWRKey);
      let hasValidCache = false;
      if (cachedString) {
        try {
          const parsed = JSON.parse(cachedString);
          if (Array.isArray(parsed)) {
            hasValidCache = true;
            setMenusCache((prev) =>
              prev[nextCacheKey] ? prev : { ...prev, [nextCacheKey]: parsed }
            );
          }
        } catch {
          // 破損キャッシュは無視
        }
      }

      try {
        const baseUrl = (process.env.NEXT_PUBLIC_MENU_BASE_URL || '/data').replace(/\/$/, '');
        const res = await fetch(`${baseUrl}/${nextCacheKey}.json`, {
          cache: 'no-cache',
          signal: controller.signal,
        });
        if (cancelled) return;

        if (!res.ok) {
          if (res.status === 404) {
            fetchedMonthsRef.current.add(nextCacheKey);
            if (!hasValidCache) {
              setMenusCache((prev) => ({ ...prev, [nextCacheKey]: [] }));
            }
          }
          return;
        }

        const data = (await res.json()) as { menus?: DailyMenu[] };
        if (cancelled) return;
        const apiMenus = Array.isArray(data.menus) ? data.menus : [];
        const serialized = JSON.stringify(apiMenus);
        fetchedMonthsRef.current.add(nextCacheKey);
        if (!hasValidCache || serialized !== cachedString) {
          setMenusCache((prev) => ({ ...prev, [nextCacheKey]: apiMenus }));
          safeSetStorage(localSWRKey, serialized);
        }
      } catch {
        // 翌月先読みの失敗は静かに無視する
      }
    }

    prefetchNextMonth();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [shouldPrefetchNextMonth, nextCacheKey, menusCache]);

  const nextSchoolLunch = useMemo(() => {
    if (!selectedSchool) return null;
    const facility = SCHOOL_MAPPING[selectedSchool]?.facility;
    if (!facility) return null;

    const upcomingInMonth = currentMonthMenus.find((m) => m.date > currentDay);
    if (upcomingInMonth) {
      return {
        year: upcomingInMonth.year,
        month: upcomingInMonth.month,
        date: upcomingInMonth.date,
        dayOfWeek: upcomingInMonth.day_of_week,
      };
    }

    const nextMonthData = menusCache[nextCacheKey];
    if (!nextMonthData) return null;
    const firstNext = nextMonthData
      .filter(
        (menu) =>
          menu.facility_name === facility &&
          menu.year === nextMonthYear &&
          menu.month === nextMonthNum
      )
      .sort((a, b) => a.date - b.date)[0];
    if (!firstNext) return null;
    return {
      year: firstNext.year,
      month: firstNext.month,
      date: firstNext.date,
      dayOfWeek: firstNext.day_of_week,
    };
  }, [
    selectedSchool,
    currentMonthMenus,
    currentDay,
    menusCache,
    nextCacheKey,
    nextMonthYear,
    nextMonthNum,
  ]);

  const handleRetryCurrentMonth = useCallback(() => {
    fetchedMonthsRef.current.delete(currentCacheKey);
    setFailedMonths((prev) => ({ ...prev, [currentCacheKey]: false }));
    setReloadTick((t) => t + 1);
  }, [currentCacheKey]);

  const changeView = useCallback((mode: 'today' | 'calendar') => {
    runViewTransition(() => {
      setViewMode(mode);
      if (mode === 'today') {
        window.scrollTo(0, 0);
      }
    });
  }, []);

  const handleTodayTabClick = useCallback(() => {
    if (viewMode === 'today' && toDayKey(currentDate) !== toDayKey(todayDate)) {
      const currentUtc = Date.UTC(
        currentDate.getFullYear(),
        currentDate.getMonth(),
        currentDate.getDate()
      );
      const todayUtc = Date.UTC(
        todayDate.getFullYear(),
        todayDate.getMonth(),
        todayDate.getDate()
      );
      runViewTransition(
        () => {
          setCurrentDate(
            new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate())
          );
          window.scrollTo(0, 0);
        },
        currentUtc < todayUtc ? 'forward' : 'backward'
      );
      return;
    }
    changeView('today');
  }, [viewMode, currentDate, todayDate, changeView]);

  const handleJumpToDate = useCallback((year: number, month: number, date: number) => {
    runViewTransition(
      () => {
        setCurrentDate(new Date(year, month - 1, date));
        setViewMode('today');
        window.scrollTo(0, 0);
      },
      'forward'
    );
  }, []);

  const shiftDate = useCallback((days: number) => {
    runViewTransition(
      () => {
        setCurrentDate((prev) => {
          const d = new Date(prev);
          d.setDate(d.getDate() + days);
          return d;
        });
      },
      days > 0 ? 'forward' : 'backward'
    );
  }, []);

  // 月末日（31日等）のロールオーバーを防ぎ、当月に戻る場合のみ今日の日付へ戻す
  const shiftMonth = useCallback((months: number) => {
    runViewTransition(
      () => {
        setCurrentDate((prev) => {
          const normalized = new Date(prev.getFullYear(), prev.getMonth() + months, 1);
          const today = new Date();
          if (
            normalized.getFullYear() === today.getFullYear() &&
            normalized.getMonth() === today.getMonth()
          ) {
            return new Date(today.getFullYear(), today.getMonth(), today.getDate());
          }
          return normalized;
        });
      },
      months > 0 ? 'forward' : 'backward'
    );
  }, []);

  const handleSelectDateFromList = useCallback((date: number) => {
    runViewTransition(() => {
      setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth(), date));
      setViewMode('today');
      window.scrollTo(0, 0);
    });
  }, []);

  const handleSelectSchoolAndScroll = useCallback((name: string) => {
    runViewTransition(() => {
      setUserSelectedSchool(name);
      window.scrollTo(0, 0);
    });
  }, []);

  const handleToggleFavorite = useCallback(
    (item: string) => {
      if (!favoritesEnabled) return;
      const { emoji, name } = parseMenuItem(item);
      const key = normalizeMenuKey(name);
      if (!key) return;
      setUserFavorites((prev) => {
        const base = prev ?? bootstrap.favorites;
        const exists = base.some((f) => f.key === key);
        const next = exists
          ? base.filter((f) => f.key !== key)
          : [{ key, label: name, emoji, addedAt: Date.now() }, ...base];
        saveFavorites(next);
        return next;
      });
    },
    [favoritesEnabled, bootstrap.favorites]
  );

  const handleRemoveFavorite = useCallback(
    (key: string) => {
      setUserFavorites((prev) => {
        const base = prev ?? bootstrap.favorites;
        const next = base.filter((f) => f.key !== key);
        saveFavorites(next);
        return next;
      });
    },
    [bootstrap.favorites]
  );

  const handleNativeInstall = useCallback(async () => {
    if (!deferredInstallPrompt) return;
    setIsInstalling(true);
    try {
      await deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalledInSession(true);
        setIsInstallModalOpen(false);
      }
    } catch {
      // キャンセル・未対応時は手動案内にフォールバック
    } finally {
      setDeferredInstallPrompt(null);
      setIsInstalling(false);
    }
  }, [deferredInstallPrompt]);

  const handleSelectSchoolFromSettings = useCallback(
    (name: string) => {
      setUserSelectedSchool(name);
      if (!pushAvailable) return;
      if (pushPrefs.morningMode === 'off' && !pushPrefs.eveningEnabled) return;
      const facilityId = getFacilityIdFromSchool(name);
      if (!facilityId) return;
      // 通知ONのまま学校（調理場）を変更したら裏で新しい調理場へ自動同期する
      void syncPushSubscription({
        facilityId,
        morningMode: pushPrefs.morningMode,
        eveningEnabled: pushPrefs.eveningEnabled,
        silentOnly: true,
      });
    },
    [pushAvailable, pushPrefs]
  );

  const handleChangePushPrefs = useCallback(
    async (next: PushPreferences) => {
      const facilityId = getFacilityIdFromSchool(selectedSchool);
      if (!facilityId || pushBusy) return;
      setPushBusy(true);
      setPushStatusMessage(null);
      try {
        const res = await syncPushSubscription({
          facilityId,
          morningMode: next.morningMode,
          eveningEnabled: next.eveningEnabled,
        });
        if (res.permission) {
          setUserPushPermission(res.permission);
        }
        if (res.ok) {
          setUserPushPrefs(next);
          setPushStatusMessage(
            next.morningMode === 'off' && !next.eveningEnabled
              ? '通知をオフにしました'
              : '通知設定を保存しました'
          );
        } else if (res.error === 'denied') {
          setPushStatusMessage('通知が許可されていません');
        } else {
          setPushStatusMessage('設定の保存に失敗しました（通信をご確認ください）');
        }
      } finally {
        setPushBusy(false);
      }
    },
    [selectedSchool, pushBusy]
  );

  const handleSendTestPush = useCallback(async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setPushStatusMessage(null);
    try {
      const res = await sendTestPushNotification();
      setPushStatusMessage(
        res.ok
          ? 'テスト通知を送りました！まもなく届きます'
          : 'テスト通知の送信に失敗しました（設定を一度入れ直してください）'
      );
    } finally {
      setPushBusy(false);
    }
  }, [pushBusy]);

  const closeSettings = useCallback(() => {
    setIsSettingOpen(false);
    setPushStatusMessage(null);
  }, []);
  const closeInstall = useCallback(() => setIsInstallModalOpen(false), []);

  return (
    <div className="min-h-screen bg-[#FAF6EE] font-sans text-stone-800 pb-10 selection:bg-orange-200">
      {/* ヘッダー */}
      <header className="bg-white/95 backdrop-blur-md border-b border-stone-200/70 px-3 sm:px-4 py-2.5 sticky top-0 z-30">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="bg-orange-100 p-1.5 rounded-lg text-orange-600 shrink-0">
              <UtensilsCrossed size={18} />
            </div>
            <h1 className="text-[15px] sm:text-base font-bold text-stone-700 tracking-tight flex items-center whitespace-nowrap">
              <span className="sr-only">浦安市の給食献立 </span>
              こんだてボード
            </h1>
          </div>
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0">
            {showInstallButton && (
              <button
                type="button"
                onClick={() => setIsInstallModalOpen(true)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-full transition-all bg-stone-100 text-stone-600 border border-stone-200 active:scale-95 shrink-0"
              >
                <Download size={13} className="text-orange-500 shrink-0" />
                <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">アプリ化</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsSettingOpen(true)}
              aria-label={selectedSchool ? `学校の設定（現在: ${selectedSchool}）` : '学校を選択'}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full transition-all min-w-0 ${
                selectedSchool
                  ? 'bg-stone-100 text-stone-600'
                  : 'bg-orange-500 text-white shadow-lg shadow-orange-500/20 active:scale-95'
              }`}
            >
              <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap truncate">
                {formatHeaderSchoolName(selectedSchool)}
              </span>
              <Settings size={13} className="shrink-0" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto p-3 sm:p-4 space-y-3.5">
        {/* 学校未選択時のプロンプト（従来の洗練されたファーストビューカード） */}
        {!selectedSchool && (
          <div className="initial-guide-only bg-white rounded-[20px] p-8 text-center shadow-sm border border-stone-200/75 space-y-4">
            <div className="w-28 h-28 rounded-2xl overflow-hidden shadow-sm border border-orange-100 mx-auto bg-orange-50">
              {/* 静的export(images.unoptimized)環境でnext/imageの不要なpreloadとランタイムを省き、軽量WebPを直接配信 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/search-thumbnail-sm.webp"
                alt="浦安市の給食献立 こんだてボード（小学校・中学校の給食メニュー）"
                width={112}
                height={112}
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-stone-800">お子さんの学校を選んでください</h2>
              <p className="text-sm text-stone-500 px-2 leading-relaxed">
                学校を選ぶと、今日・明日の給食や今月の献立を確認できます。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsSettingOpen(true)}
              className="w-full bg-orange-500 text-white py-3 rounded-2xl font-bold shadow-lg shadow-orange-500/20 active:scale-[0.98] transition"
            >
              学校を選ぶ
            </button>
          </div>
        )}

        {/* タブ */}
        <div className="flex bg-stone-200/55 p-1 rounded-[14px]">
          <button
            type="button"
            onClick={handleTodayTabClick}
            className={`flex-1 py-1.5 rounded-[10px] text-sm font-bold transition-all ${
              viewMode === 'today' ? 'bg-white text-orange-700 shadow-sm' : 'text-stone-500'
            }`}
          >
            今日
          </button>
          <button
            type="button"
            onClick={() => changeView('calendar')}
            className={`flex-1 py-1.5 rounded-[10px] text-sm font-bold transition-all ${
              viewMode === 'calendar' ? 'bg-white text-orange-700 shadow-sm' : 'text-stone-500'
            }`}
          >
            一覧
          </button>
        </div>

        {viewMode === 'today' ? (
          <TodayView
            currentDate={currentDate}
            today={todayDate}
            isMounted={isMounted}
            displayMenu={displayMenu}
            selectedSchool={selectedSchool}
            loading={isLoadingCurrentMonth}
            isError={isCurrentMonthError}
            onRetry={handleRetryCurrentMonth}
            nextSchoolLunch={nextSchoolLunch}
            onJumpToDate={handleJumpToDate}
            favoritesEnabled={favoritesEnabled}
            favoriteKeys={favoritesEnabled ? favoriteKeys : undefined}
            favoriteCount={favorites.length}
            onToggleFavorite={handleToggleFavorite}
            onPrevDay={() => shiftDate(-1)}
            onNextDay={() => shiftDate(1)}
          />
        ) : (
          <MonthListView
            currentDate={currentDate}
            today={todayDate}
            menus={currentMonthMenus}
            selectedSchool={selectedSchool}
            loading={isLoadingCurrentMonth}
            isError={isCurrentMonthError}
            onRetry={handleRetryCurrentMonth}
            favoriteKeys={favoritesEnabled ? favoriteKeys : undefined}
            onPrevMonth={() => shiftMonth(-1)}
            onNextMonth={() => shiftMonth(1)}
            onSelectDate={handleSelectDateFromList}
          />
        )}

        {/*
          学校未選択時（初回訪問者 ＆ Googleクローラー）のみ下に続くショーケース＆学校一覧。
          一度学校を選択すると非表示になり、普段のストイックなアプリ画面を一切邪魔しない。
        */}
        {!selectedSchool && facilitySamples.length > 0 && (
          <div className="initial-guide-only pt-2 space-y-5">
            {/* 1. 実際の献立表示イメージ（実データ連動ショーケース） */}
            <section
              aria-label="こんだてボードの表示イメージと献立例"
              className="bg-white rounded-[20px] p-5 border border-stone-200/75 shadow-sm space-y-4"
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-100 text-orange-600 text-[11px] font-bold">
                  <Sparkles size={12} />
                  <span>表示イメージ（実際の献立データ）</span>
                </div>
                <h2 className="text-base font-bold text-stone-800 tracking-tight">
                  毎日の給食・お箸・栄養価がひと目でわかる
                </h2>
                <p className="text-xs text-stone-500 leading-relaxed">
                  浦安市の小学校（第一・第二調理場）・中学校（第三調理場）の献立予定表から、その日のメニューや食材を見やすく整理して表示します。
                </p>
              </div>

              {/* 調理場切り替えタブ */}
              <div className="flex bg-stone-100 p-1 rounded-2xl gap-1">
                {facilitySamples.map((sample, idx) => (
                  <button
                    type="button"
                    key={sample.facilityName}
                    onClick={() => setPreviewFacilityIdx(idx)}
                    className={`flex-1 py-2 px-1 rounded-xl text-xs font-bold transition-all text-center ${
                      previewFacilityIdx === idx
                        ? 'bg-white text-orange-600 shadow-sm'
                        : 'text-stone-600 hover:text-stone-800'
                    }`}
                  >
                    <div>{sample.shortLabel}</div>
                    <div className="text-[10px] font-medium opacity-75">{sample.subLabel}</div>
                  </button>
                ))}
              </div>

              {/* 各調理場の実際の献立プレビュー（TodayViewと完全統一のデザイン） */}
              {facilitySamples.map((sample, idx) => {
                const menu = sample.sampleMenu;
                const isVisible = previewFacilityIdx === idx;
                return (
                  <div
                    key={sample.facilityName}
                    className={
                      isVisible
                        ? 'space-y-3 rounded-2xl bg-[#FAF6EE] p-3 border border-stone-200/70'
                        : 'hidden'
                    }
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-stone-600">
                        📅 {menu.year}年{menu.month}月{menu.date}日（{menu.day_of_week}）の献立例
                      </span>
                      <span className="text-[11px] font-medium text-stone-500">
                        {sample.shortLabel}
                      </span>
                    </div>

                    <MenuDetailCard menu={menu} variant="preview" />

                    <Link
                      href={`/facility/${sample.facilityId}/`}
                      className="flex items-center justify-center gap-1 w-full py-2.5 px-3 rounded-2xl bg-orange-50 border border-orange-200/80 text-xs font-bold text-orange-700 hover:bg-orange-100 transition"
                    >
                      <span>{sample.shortLabel}の今月の献立・お箸まとめを見る</span>
                      <ChevronRight size={14} />
                    </Link>
                  </div>
                );
              })}
            </section>

            {/* 2. 調理場別の対応校一覧（ここからも1タップで学校選択可能＆調理場ページへリンク） */}
            <section
              aria-label="浦安市立の小・中学校と調理場一覧"
              className="bg-white rounded-3xl p-5 border border-stone-100 shadow-sm space-y-4"
            >
              <div className="space-y-1">
                <h2 className="text-base font-bold text-stone-800 tracking-tight">
                  対応している浦安市立の小・中学校（全26校）
                </h2>
                <p className="text-xs text-stone-500 leading-relaxed">
                  千鳥学校給食センターの第一・第二・第三調理場すべてに対応しています。学校名をタップして今日の献立を見たり、調理場ごとの月間献立ページを開けます。
                </p>
              </div>

              <div className="space-y-4">
                {/* 中学校（第三調理場） */}
                <div className="p-3.5 rounded-2xl bg-stone-50/70 border border-stone-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                      <span>🎓</span>
                      <span>第三調理場（浦安市立中学校 全9校共通）</span>
                    </h3>
                    <Link
                      href="/facility/3/"
                      className="text-[11px] font-bold text-orange-600 hover:underline whitespace-nowrap shrink-0"
                    >
                      献立一覧 →
                    </Link>
                  </div>
                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    浦安中・堀江中・見明川中・入船中・富岡中・美浜中・日の出中・明海中・高洲中
                  </p>
                  {SCHOOL_CATEGORIES.juniorHigh.schools.map((s) => (
                    <button
                      type="button"
                      key={s.name}
                      onClick={() => handleSelectSchoolAndScroll(s.name)}
                      className="w-full py-2.5 px-3.5 rounded-xl bg-white border border-orange-200 text-xs font-bold text-orange-600 hover:bg-orange-500 hover:text-white transition shadow-sm flex items-center justify-between"
                    >
                      <span>{s.name} の献立を見る</span>
                      <span>→</span>
                    </button>
                  ))}
                </div>

                {/* 小学校 第一調理場・第二調理場 */}
                {PRIMARY_FACILITY_GROUPS.map((group) => (
                  <div
                    key={group.title}
                    className="p-3.5 rounded-2xl bg-stone-50/70 border border-stone-100 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                        <span>🎒</span>
                        <span>{group.title}</span>
                      </h3>
                      <Link
                        href={`/facility/${group.facilityId}/`}
                        className="text-[11px] font-bold text-orange-600 hover:underline whitespace-nowrap shrink-0"
                      >
                        献立一覧 →
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {group.schools.map((s) => (
                        <button
                          type="button"
                          key={s.name}
                          onClick={() => handleSelectSchoolAndScroll(s.name)}
                          className="py-2 px-3 rounded-xl bg-white border border-stone-200/80 text-xs font-bold text-stone-700 hover:border-orange-300 hover:text-orange-600 active:scale-95 transition text-left truncate"
                        >
                          {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. こんだてボードの3つの特徴 */}
            <section
              aria-label="こんだてボードの特徴"
              className="bg-white rounded-3xl p-5 border border-stone-100 shadow-sm space-y-3"
            >
              <h2 className="text-base font-bold text-stone-800 tracking-tight">
                こんだてボードの3つの特徴
              </h2>
              <div className="grid gap-2.5">
                {FEATURE_ITEMS.map((feat) => (
                  <div
                    key={feat.title}
                    className="flex items-start gap-2.5 p-3 rounded-2xl bg-stone-50/60 border border-stone-100"
                  >
                    <CheckCircle2 size={16} className="text-orange-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <h3 className="text-xs font-bold text-stone-700">{feat.title}</h3>
                      <p className="text-[11px] text-stone-500 leading-relaxed">{feat.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. 今月・月別の献立予定表アーカイブへの導線 */}
            {latestMonth && (
              <section
                aria-label="月別の給食献立予定表アーカイブ"
                className="bg-white rounded-3xl p-5 border border-stone-100 shadow-sm space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Calendar size={17} className="text-orange-500 shrink-0" />
                  <h2 className="text-base font-bold text-stone-800 tracking-tight">
                    今月・月別の献立予定表（全調理場）
                  </h2>
                </div>
                <p className="text-xs text-stone-500 leading-relaxed">
                  学校を設定せずに1ヶ月分のメニュー・お箸の日・食材をまとめて一覧で確認したい場合は、月別献立表ページをご利用ください。
                </p>
                <Link
                  href={`/archive/${latestMonth.ym}/`}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-orange-50 border border-orange-200 text-orange-700 hover:bg-orange-100 transition"
                >
                  <span className="text-xs font-bold">
                    📅 {latestMonth.year}年{latestMonth.month}月の給食献立予定表を見る
                  </span>
                  <ChevronRight size={16} className="shrink-0" />
                </Link>
                {recentMonths.length > 1 && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {recentMonths.slice(1).map((m) => (
                      <Link
                        key={m.ym}
                        href={`/archive/${m.ym}/`}
                        className="py-2 px-2 rounded-xl bg-stone-50 border border-stone-100 text-[11px] font-bold text-stone-600 hover:border-orange-200 hover:text-orange-600 transition text-center"
                      >
                        {m.year}年{m.month}月
                      </Link>
                    ))}
                  </div>
                )}
                <Link
                  href="/archive/"
                  className="block text-center text-xs font-bold text-stone-600 hover:text-orange-600 underline decoration-stone-300 underline-offset-2 pt-0.5"
                >
                  過去の月別献立一覧をすべて見る →
                </Link>
              </section>
            )}

            {/* 5. 浦安市の給食・こんだてボード よくある質問 */}
            {faqItems.length > 0 && (
              <section
                aria-label="浦安市の給食献立に関するよくある質問"
                className="bg-white rounded-3xl p-5 border border-stone-100 shadow-sm space-y-3"
              >
                <h2 className="text-base font-bold text-stone-800 tracking-tight">
                  浦安市の給食・よくある質問
                </h2>
                <div className="space-y-2">
                  {faqItems.map((item, idx) => (
                    <details
                      key={item.q}
                      name="home-faq"
                      open={idx === 0}
                      className="group rounded-2xl bg-stone-50/70 border border-stone-100 px-3.5 py-2.5"
                    >
                      <summary className="flex items-center justify-between gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-xs font-bold text-stone-700">
                        <span>{item.q}</span>
                        <ChevronDown
                          size={15}
                          aria-hidden="true"
                          className="text-stone-400 shrink-0 transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <p className="text-[11px] text-stone-600 leading-relaxed pt-2 mt-2 border-t border-stone-200/60">
                        {item.a}
                      </p>
                    </details>
                  ))}
                </div>
                <Link
                  href="/about/"
                  className="block text-center text-xs font-bold text-orange-600 hover:underline pt-1"
                >
                  使い方・データの作り方・全FAQを見る →
                </Link>
              </section>
            )}
          </div>
        )}

        {/* Footer inside main for better mobile scrolling visibility */}
        <SiteFooter />
      </main>

      <SettingsDialog
        isOpen={isSettingOpen}
        onClose={closeSettings}
        selectedSchool={selectedSchool}
        onSelectSchool={handleSelectSchoolFromSettings}
        favoritesEnabled={favoritesEnabled}
        favorites={favorites}
        onRemoveFavorite={handleRemoveFavorite}
        pushAvailable={pushAvailable}
        pushPrefs={pushPrefs}
        pushBusy={pushBusy}
        pushStatusMessage={pushStatusMessage}
        pushPermission={pushPermission}
        onChangePushPrefs={handleChangePushPrefs}
        onSendTestPush={handleSendTestPush}
      />

      <InstallDialog
        isOpen={isInstallModalOpen}
        onClose={closeInstall}
        installEnv={installEnv}
        canNativeInstall={Boolean(deferredInstallPrompt)}
        isInstalling={isInstalling}
        onNativeInstall={handleNativeInstall}
      />
    </div>
  );
}
