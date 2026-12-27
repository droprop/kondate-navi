import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEveningNotification,
  buildMorningNotification,
  getJstDateInfo,
} from '../src/messages.ts';

const sampleToday = {
  date: 7,
  day_of_week: '木',
  needs_chopsticks: true,
  menu_items: ['🥛 牛乳', '★🍖 豚丼（麦ごはん）', '🍍 フルーツポンチ', '🍲 七草風汁'],
  facility_name: '浦安市千鳥学校給食センター 第一調理場',
  year: 2027,
  month: 1,
  date_id: '2027-01-07',
  comment: '新年の始まりは、かぶ・大根・せりの3種を使った七草風汁。',
};

const sampleTomorrow = {
  date: 8,
  day_of_week: '金',
  needs_chopsticks: false,
  menu_items: ['🥛 牛乳', '★🍛 ハヤシライス', '🥗 サラダ'],
  facility_name: '浦安市千鳥学校給食センター 第一調理場',
  year: 2027,
  month: 1,
  date_id: '2027-01-08',
};

test('getJstDateInfo converts UTC cron times accurately to JST', () => {
  // 2027-01-06 22:00 UTC === 2027-01-07 07:00 JST
  const morningUtc = Date.UTC(2027, 0, 6, 22, 0, 0);
  const info = getJstDateInfo(morningUtc);
  assert.equal(info.year, 2027);
  assert.equal(info.month, 1);
  assert.equal(info.date, 7);
  assert.equal(info.hour, 7);
  assert.deepEqual(info.tomorrow, { year: 2027, month: 1, date: 8 });
});

test('buildMorningNotification returns null on non-school-lunch days', () => {
  assert.equal(buildMorningNotification(undefined), null);
});

test('buildMorningNotification builds chopsticks alert with main dish first and comment', () => {
  const n = buildMorningNotification(sampleToday);
  assert.ok(n);
  assert.equal(n.title, '🥢 今日はおはしを持っていこう！');
  assert.match(n.body, /^豚丼（麦ごはん）・フルーツポンチ ほか｜新年の始まりは/);
  assert.equal(n.url, '/?from=push_morning');
});

test('buildEveningNotification includes tomorrow preview when available and omits when holiday', () => {
  const withTomorrow = buildEveningNotification(sampleToday, sampleTomorrow);
  assert.ok(withTomorrow);
  assert.equal(withTomorrow.title, '🍽️ 今日の給食ふりかえり');
  assert.match(withTomorrow.body, /明日は 🥄 おはし不要（ハヤシライス ほか）/);

  const beforeWeekend = buildEveningNotification(sampleToday, undefined);
  assert.ok(beforeWeekend);
  assert.doesNotMatch(beforeWeekend.body, /明日は/);
});
