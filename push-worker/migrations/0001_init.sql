-- こんだてボード Web Push 購読管理テーブル（個人名・メール等は一切保存しない）
CREATE TABLE IF NOT EXISTS subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  facility_id TEXT NOT NULL CHECK (facility_id IN ('1', '2', '3')),
  morning_mode TEXT NOT NULL DEFAULT 'off' CHECK (morning_mode IN ('off', 'all', 'chopsticks')),
  evening_enabled INTEGER NOT NULL DEFAULT 0 CHECK (evening_enabled IN (0, 1)),
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_facility_morning
  ON subscriptions (facility_id, morning_mode);

CREATE INDEX IF NOT EXISTS idx_subscriptions_facility_evening
  ON subscriptions (facility_id, evening_enabled);
