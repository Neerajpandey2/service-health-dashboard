// Run with: npm test  (uses Node's built-in test runner, no extra dependencies)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBriefing } from '../src/lib/briefing.js';

const svc = (service, health, extra = {}) => ({
  service,
  service_label: service,
  health,
  health_reasons: health === 'healthy' ? ['Within warning thresholds'] : [`${health} reason`],
  error_rate_pct: 0.5,
  ...extra,
});
const trendOf = (...rows) => ({ services: rows });
const rising = (service, from, to) => ({
  service,
  sufficient_data: true,
  increasing: true,
  first_half_avg_p95_ms: from,
  second_half_avg_p95_ms: to,
  change_pct: ((to - from) / from) * 100,
});

test('ranks critical before warning and skips healthy services', () => {
  const b = buildBriefing([svc('ok', 'healthy'), svc('slow', 'warning'), svc('down', 'critical')]);
  assert.deepEqual(b.items.map((i) => i.service), ['down', 'slow']);
  assert.equal(b.tone, 'critical');
  assert.match(b.headline, /2 of 3 services need attention.*Start with down/);
});

test('a critical service that is getting worse comes first', () => {
  const services = [svc('a', 'critical', { error_rate_pct: 5 }), svc('b', 'critical', { error_rate_pct: 1 })];
  const b = buildBriefing(services, trendOf(rising('b', 200, 600)));
  assert.equal(b.items[0].service, 'b');
  assert.ok(b.items[0].reasons.some((r) => r.includes('200 → 600 ms (+200%)')));
});

test('a healthy service with a rising p95 is promoted to warning', () => {
  const b = buildBriefing([svc('x', 'healthy')], trendOf(rising('x', 100, 150)));
  assert.equal(b.items.length, 1);
  assert.equal(b.items[0].severity, 'warning');
  assert.deepEqual(b.items[0].reasons, ['p95 rising 100 → 150 ms (+50%)']);
});

test('a trend without enough data is ignored', () => {
  const t = { ...rising('x', 100, 300), sufficient_data: false };
  const b = buildBriefing([svc('x', 'healthy')], trendOf(t));
  assert.equal(b.items.length, 0);
  assert.equal(b.tone, 'healthy');
});

test('all clear and empty states', () => {
  assert.match(buildBriefing([svc('a', 'healthy')]).headline, /All 1 services are within thresholds/);
  assert.equal(buildBriefing([]).tone, 'no_data');
});

test('focusing on one service only reports that service', () => {
  const b = buildBriefing([svc('a', 'critical'), svc('b', 'warning')], undefined, 'b');
  assert.deepEqual(b.items.map((i) => i.service), ['b']);
  assert.equal(b.headline, 'b needs attention.');
});
