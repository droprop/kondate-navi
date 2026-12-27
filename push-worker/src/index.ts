/**
 * こんだてボード Web Push Worker (Cloudflare Workers + D1)
 *
 * Endpoints:
 *   GET  /api/push/config      -> { vapidPublicKey }
 *   POST /api/push/subscribe   -> 購読登録・設定更新（両方OFFなら自動削除）
 *   POST /api/push/unsubscribe -> 購読解除
 *   POST /api/push/test        -> D1登録済みの自身の端末へテスト通知送信
 *
 * Scheduled Cron Triggers (UTC):
 *   "0 22 * * *" -> 07:00 JST（朝：お箸＆今日の献立）
 *   "0 7 * * *"  -> 16:00 JST（夕方：今日の昼ふりかえり＋明日のお箸予告）
 */

import {
  buildEveningNotification,
  buildMorningNotification,
  findMenuForDate,
  getJstDateInfo,
  type DailyMenu,
  type FacilityId,
} from './messages.ts';
import { sendWebPush, type PushSubscriptionRecord, type VapidConfig } from './webpush.ts';
import type { WorkerEnv } from '../cloudflare.config.ts';

type MorningMode = 'off' | 'all' | 'chopsticks';

interface SubscriptionRow extends PushSubscriptionRecord {
  facility_id: FacilityId;
  morning_mode: MorningMode;
  evening_enabled: number;
}

const VALID_FACILITIES = new Set<FacilityId>(['1', '2', '3']);
const VALID_MORNING_MODES = new Set<MorningMode>(['off', 'all', 'chopsticks']);
const MAX_BODY_BYTES = 4096;
const SEND_CONCURRENCY = 20;

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.apple.com',
  '.googleapis.com',
  '.push.services.mozilla.com',
  '.notify.windows.com',
];

function isValidPushEndpoint(endpoint: string): boolean {
  if (endpoint.length === 0 || endpoint.length > 2048) return false;
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

function getAllowedOrigins(env: WorkerEnv): string[] {
  return (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function corsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = getAllowedOrigins(env);
  const allowOrigin = allowed.includes(origin) ? origin : allowed[0] || '';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function isOriginAllowed(request: Request, env: WorkerEnv): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  return getAllowedOrigins(env).includes(origin);
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  request: Request,
  env: WorkerEnv
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(request, env),
    },
  });
}

async function readBoundedJson(request: Request): Promise<Record<string, unknown> | null> {
  const contentLength = Number(request.headers.get('content-length') || '0');
  if (contentLength > MAX_BODY_BYTES) return null;
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function getVapidConfig(env: WorkerEnv): VapidConfig {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
    throw new Error('VAPID configuration is incomplete');
  }
  return {
    publicKey: env.VAPID_PUBLIC_KEY.trim(),
    privateKey: env.VAPID_PRIVATE_KEY.trim(),
    subject: env.VAPID_SUBJECT.trim(),
  };
}

async function fetchMonthMenus(baseUrl: string, year: number, month: number): Promise<DailyMenu[]> {
  const url = `${baseUrl.replace(/\/$/, '')}/${year}_${month}.json`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    cf: { cacheTtl: 300, cacheEverything: true },
  });
  if (!res.ok) {
    console.log(JSON.stringify({ event: 'menu_fetch_miss', url, status: res.status }));
    return [];
  }
  const data = (await res.json()) as { menus?: DailyMenu[] };
  return Array.isArray(data.menus) ? data.menus : [];
}

async function deleteExpiredEndpoints(db: D1Database, endpoints: string[]): Promise<void> {
  if (endpoints.length === 0) return;
  const stmts = endpoints.map((ep) => db.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(ep));
  await db.batch(stmts);
}

async function sendToSubscribers(
  db: D1Database,
  rows: SubscriptionRow[],
  payload: Record<string, unknown>,
  vapid: VapidConfig,
  urgency: 'normal' | 'high'
): Promise<{ sent: number; failed: number; expired: number }> {
  let sent = 0;
  let failed = 0;
  const expiredEndpoints: string[] = [];

  for (let i = 0; i < rows.length; i += SEND_CONCURRENCY) {
    const batch = rows.slice(i, i + SEND_CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (row) => {
        try {
          const result = await sendWebPush(row, payload, vapid, { urgency });
          return { endpoint: row.endpoint, result };
        } catch (err) {
          return {
            endpoint: row.endpoint,
            result: {
              ok: false,
              status: 0,
              expired: false,
              error: err instanceof Error ? err.message : String(err),
            },
          };
        }
      })
    );

    for (const { endpoint, result } of results) {
      if (result.ok) {
        sent += 1;
      } else {
        failed += 1;
        if (result.expired) {
          expiredEndpoints.push(endpoint);
        }
      }
    }
  }

  if (expiredEndpoints.length > 0) {
    await deleteExpiredEndpoints(db, expiredEndpoints);
  }

  return { sent, failed, expired: expiredEndpoints.length };
}

async function runScheduledSlot(slot: 'morning' | 'evening', env: WorkerEnv): Promise<void> {
  const jst = getJstDateInfo();
  const vapid = getVapidConfig(env);

  const todayMenus = await fetchMonthMenus(env.MENU_BASE_URL, jst.year, jst.month);
  if (todayMenus.length === 0) {
    console.log(JSON.stringify({ event: 'scheduled_skip_no_month_data', slot, jst }));
    return;
  }

  let tomorrowMenus = todayMenus;
  if (
    slot === 'evening' &&
    (jst.tomorrow.year !== jst.year || jst.tomorrow.month !== jst.month)
  ) {
    tomorrowMenus = await fetchMonthMenus(
      env.MENU_BASE_URL,
      jst.tomorrow.year,
      jst.tomorrow.month
    );
  }

  const facilities: FacilityId[] = ['1', '2', '3'];
  for (const facilityId of facilities) {
    const todayMenu = findMenuForDate(todayMenus, facilityId, jst.year, jst.month, jst.date);
    if (!todayMenu) {
      console.log(JSON.stringify({ event: 'scheduled_skip_no_lunch', slot, facilityId, date: `${jst.year}-${jst.month}-${jst.date}` }));
      continue;
    }

    if (slot === 'morning') {
      const payload = buildMorningNotification(todayMenu);
      if (!payload) continue;

      const query = todayMenu.needs_chopsticks
        ? "SELECT endpoint, p256dh, auth, facility_id, morning_mode, evening_enabled FROM subscriptions WHERE facility_id = ? AND morning_mode IN ('all', 'chopsticks')"
        : "SELECT endpoint, p256dh, auth, facility_id, morning_mode, evening_enabled FROM subscriptions WHERE facility_id = ? AND morning_mode = 'all'";
      const { results } = await env.DB.prepare(query).bind(facilityId).all<SubscriptionRow>();
      if (!results || results.length === 0) continue;

      const stats = await sendToSubscribers(
        env.DB,
        results,
        payload as unknown as Record<string, unknown>,
        vapid,
        todayMenu.needs_chopsticks ? 'high' : 'normal'
      );
      console.log(
        JSON.stringify({
          event: 'scheduled_sent',
          slot,
          facilityId,
          needsChopsticks: todayMenu.needs_chopsticks,
          targetCount: results.length,
          ...stats,
        })
      );
    } else {
      const tomorrowMenu = findMenuForDate(
        tomorrowMenus,
        facilityId,
        jst.tomorrow.year,
        jst.tomorrow.month,
        jst.tomorrow.date
      );
      const payload = buildEveningNotification(todayMenu, tomorrowMenu);
      if (!payload) continue;

      const { results } = await env.DB.prepare(
        'SELECT endpoint, p256dh, auth, facility_id, morning_mode, evening_enabled FROM subscriptions WHERE facility_id = ? AND evening_enabled = 1'
      )
        .bind(facilityId)
        .all<SubscriptionRow>();
      if (!results || results.length === 0) continue;

      const stats = await sendToSubscribers(
        env.DB,
        results,
        payload as unknown as Record<string, unknown>,
        vapid,
        'normal'
      );
      console.log(
        JSON.stringify({
          event: 'scheduled_sent',
          slot,
          facilityId,
          hasTomorrow: Boolean(tomorrowMenu),
          targetCount: results.length,
          ...stats,
        })
      );
    }
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    try {
      if (request.method === 'GET' && url.pathname === '/api/push/config') {
        return jsonResponse({ vapidPublicKey: env.VAPID_PUBLIC_KEY }, 200, request, env);
      }

      if (request.method === 'GET' && url.pathname === '/health') {
        return jsonResponse({ ok: true }, 200, request, env);
      }

      if (request.method === 'POST' && url.pathname === '/api/push/subscribe') {
        if (!isOriginAllowed(request, env)) {
          return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
        }

        const body = await readBoundedJson(request);
        if (!body) {
          return jsonResponse({ error: 'invalid_json' }, 400, request, env);
        }

        const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
        const p256dh = typeof body.p256dh === 'string' ? body.p256dh.trim() : '';
        const auth = typeof body.auth === 'string' ? body.auth.trim() : '';
        const facilityId = typeof body.facilityId === 'string' ? (body.facilityId as FacilityId) : null;
        const morningMode =
          typeof body.morningMode === 'string' ? (body.morningMode as MorningMode) : null;
        const eveningEnabled = typeof body.eveningEnabled === 'boolean' ? body.eveningEnabled : null;

        if (
          !isValidPushEndpoint(endpoint) ||
          p256dh.length < 40 ||
          p256dh.length > 200 ||
          auth.length < 16 ||
          auth.length > 64 ||
          !facilityId ||
          !VALID_FACILITIES.has(facilityId) ||
          !morningMode ||
          !VALID_MORNING_MODES.has(morningMode) ||
          eveningEnabled === null
        ) {
          return jsonResponse({ error: 'invalid_payload' }, 400, request, env);
        }

        if (morningMode === 'off' && !eveningEnabled) {
          await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(endpoint).run();
          console.log(JSON.stringify({ event: 'subscription_removed_all_off', facilityId }));
          return jsonResponse({ ok: true, active: false }, 200, request, env);
        }

        await env.DB.prepare(
          `INSERT INTO subscriptions (endpoint, p256dh, auth, facility_id, morning_mode, evening_enabled, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(endpoint) DO UPDATE SET
             p256dh = excluded.p256dh,
             auth = excluded.auth,
             facility_id = excluded.facility_id,
             morning_mode = excluded.morning_mode,
             evening_enabled = excluded.evening_enabled,
             updated_at = excluded.updated_at`
        )
          .bind(endpoint, p256dh, auth, facilityId, morningMode, eveningEnabled ? 1 : 0, Date.now())
          .run();

        console.log(
          JSON.stringify({ event: 'subscription_saved', facilityId, morningMode, eveningEnabled })
        );
        return jsonResponse({ ok: true, active: true }, 200, request, env);
      }

      if (request.method === 'POST' && url.pathname === '/api/push/unsubscribe') {
        if (!isOriginAllowed(request, env)) {
          return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
        }

        const body = await readBoundedJson(request);
        const endpoint = body && typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
        if (!isValidPushEndpoint(endpoint)) {
          return jsonResponse({ error: 'invalid_endpoint' }, 400, request, env);
        }

        await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(endpoint).run();
        console.log(JSON.stringify({ event: 'subscription_unsubscribed' }));
        return jsonResponse({ ok: true }, 200, request, env);
      }

      if (request.method === 'POST' && url.pathname === '/api/push/test') {
        if (!isOriginAllowed(request, env)) {
          return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
        }

        const body = await readBoundedJson(request);
        const endpoint = body && typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
        if (!isValidPushEndpoint(endpoint)) {
          return jsonResponse({ error: 'invalid_endpoint' }, 400, request, env);
        }

        const row = await env.DB.prepare(
          'SELECT endpoint, p256dh, auth, facility_id, morning_mode, evening_enabled FROM subscriptions WHERE endpoint = ?'
        )
          .bind(endpoint)
          .first<SubscriptionRow>();

        if (!row) {
          return jsonResponse({ error: 'subscription_not_found' }, 404, request, env);
        }

        const vapid = getVapidConfig(env);
        const result = await sendWebPush(
          row,
          {
            title: '🥢 こんだてボード｜テスト通知です',
            body: '通知の設定が完了しました！給食のある朝や夕方にお知らせが届きます。',
            url: '/?from=push_test',
            tag: 'kondate-test',
          },
          vapid,
          { urgency: 'high', ttlSeconds: 300 }
        );

        if (result.expired) {
          await deleteExpiredEndpoints(env.DB, [endpoint]);
          return jsonResponse({ ok: false, error: 'subscription_expired' }, 410, request, env);
        }

        if (!result.ok) {
          console.error(JSON.stringify({ event: 'test_push_failed', status: result.status, error: result.error }));
          return jsonResponse({ ok: false, error: 'push_send_failed', status: result.status }, 502, request, env);
        }

        console.log(JSON.stringify({ event: 'test_push_sent', facilityId: row.facility_id }));
        return jsonResponse({ ok: true }, 200, request, env);
      }

      return jsonResponse({ error: 'not_found' }, 404, request, env);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'unhandled_fetch_error',
          path: url.pathname,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return jsonResponse({ error: 'internal_error' }, 500, request, env);
    }
  },

  async scheduled(controller: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    const slot: 'morning' | 'evening' =
      controller.cron === '0 22 * * *'
        ? 'morning'
        : controller.cron === '0 7 * * *'
        ? 'evening'
        : getJstDateInfo().hour < 12
        ? 'morning'
        : 'evening';

    ctx.waitUntil(
      runScheduledSlot(slot, env).catch((err) => {
        console.error(
          JSON.stringify({
            event: 'scheduled_error',
            slot,
            cron: controller.cron,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      })
    );
  },
} satisfies ExportedHandler<WorkerEnv>;
