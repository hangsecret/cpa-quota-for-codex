import test from 'node:test';
import assert from 'node:assert/strict';
import { compactWindows } from './compact.mjs';
import { normalizeQuota } from './quota.mjs';

test('Codex weekly-only primary window is one weekly row, independent of plan and code review', () => {
  const windows = normalizeQuota({
    rate_limit: { primary_window: { limit_window_seconds: 604800, used_percent: 7, reset_at: 1798128521 }, secondary_window: null },
    code_review_rate_limit: { primary_window: { limit_window_seconds: 18000, used_percent: 2 } }
  }, 'codex');
  assert.deepEqual(compactWindows({ provider: 'codex', windows }), [
    { label: '每周', remainingPercent: 93, resetAt: new Date(1798128521000).toISOString() }
  ]);
});
test('Codex sorts actual periods and keeps zero and reset times with their windows', () => {
  const windows = normalizeQuota({ rate_limit: {
    primary_window: { limit_window_seconds: 604800, used_percent: 10, reset_at: 1800000000 },
    secondary_window: { limit_window_seconds: 18000, used_percent: 100, reset_at: 1799900000 }
  } }, 'codex');
  assert.deepEqual(compactWindows({ provider: 'codex', windows }), [
    { label: '5 小时', remainingPercent: 0, resetAt: new Date(1799900000000).toISOString() },
    { label: '每周', remainingPercent: 90, resetAt: new Date(1800000000000).toISOString() }
  ]);
});
test('older quota rows retain available labels without inventing a second window', () => {
  const rows = compactWindows({ windows: [
    { label: '代码审查 · 短周期', remainingPercent: 90 },
    { label: '主配额 · 短周期', remainingPercent: 0, resetAt: '2026-11-06T12:00:00Z' }
  ] });
  assert.deepEqual(rows, [
    { label: '短周期', remainingPercent: 0, resetAt: '2026-11-06T12:00:00Z' }
  ]);
});
test('daily and weekly limits map to the two compact periods', () => {
  const rows = compactWindows({ windows: [{ label: '每日额度', remainingPercent: 30 }, { label: '每周额度', remainingPercent: 40 }] });
  assert.deepEqual(rows.map(row => [row.label, row.remainingPercent]), [['短周期', 30], ['长周期', 40]]);
});
test('model-specific quotas keep their real labels and select the current model', () => {
  const row = { label: 'gemini-3.8-flash-high', remainingPercent: 75 };
  assert.deepEqual(compactWindows({ windows: [{ label: 'other-model', remainingPercent: 99 }, row] }, row.label), [row]);
});
test('unrelated model buckets and code-review quota cannot replace the requested main quota', () => {
  assert.deepEqual(compactWindows({ provider: 'antigravity', windows: [{ label: 'other-model', remainingPercent: 99 }] }, 'current-model'), []);
  assert.deepEqual(compactWindows({ provider: 'codex', windows: [{ label: '代码审查 · 短周期', remainingPercent: 99 }] }), []);
});
test('Codex plugin buckets only show the matching main pool', () => {
  const windows = normalizeQuota({ groups: [
    { displayName: 'Code review', buckets: [{ window: 'Five Hour Limit Remaining', remainingFraction: 1 }] },
    { displayName: 'Codex', buckets: [{ window: 'Weekly Limit Remaining', remainingFraction: 0.75 }] }
  ] }, 'codex');
  assert.deepEqual(compactWindows({ provider: 'codex', windows }), [
    { label: '每周', remainingPercent: 75, resetAt: null }
  ]);
});

test('the Gemini quota pool shows its actual weekly limit without borrowing Claude and GPT windows', () => {
  const provider = 'agy-antigravity-quota';
  const modelId = 'agy/gemini-4-hydrogen-high';
  const resetTime = '2026-12-04T16:13:05Z';
  const other = { displayName: 'Claude and GPT models', buckets: [
    { window: 'Weekly Limit Remaining', remainingFraction: 1 },
    { window: 'Five Hour Limit Remaining', remainingFraction: 1 },
  ] };
  const gemini = { displayName: 'Gemini Models', buckets: [{ window: 'Weekly Limit Remaining', remainingFraction: 0, resetTime }] };
  assert.deepEqual(compactWindows({ provider, windows: normalizeQuota({ groups: [other, gemini] }, provider) }, modelId), [
    { label: '每周', remainingPercent: 0, resetAt: resetTime },
  ]);
  assert.deepEqual(compactWindows({ provider, windows: normalizeQuota({ groups: [other] }, provider) }, modelId), []);
});
