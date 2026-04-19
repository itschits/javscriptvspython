/**
 * test.js
 *
 * Uses Node's built-in test runner (`node --test`) to cover two things:
 *   1. The JS `dateDiff` function correctly handles ZonedDateTime and Instant.
 *   2. The Node->Python bridge returns the same answer as the JS implementation.
 *
 * Run with:  npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ZonedDateTime,
  Instant,
  ZoneId,
  LocalDateTime,
} = require('@js-joda/core');
require('@js-joda/timezone'); // registers IANA zone data

const { dateDiff } = require('./dateDiff');
const { callPythonDiff } = require('./pyBridge');

// ---------------------------------------------------------------------------
// JS dateDiff tests
// ---------------------------------------------------------------------------

test('dateDiff: two Instants 90 minutes apart', () => {
  const a = Instant.parse('2026-04-15T10:00:00Z');
  const b = Instant.parse('2026-04-15T11:30:00Z');
  const result = dateDiff(a, b);
  assert.equal(result.millis, 90 * 60 * 1000);
  assert.equal(result.minutes, 90);
  assert.equal(result.hours, 1);
  assert.equal(result.sign, 1);
});

test('dateDiff: ZonedDateTime across timezones compares absolute instants', () => {
  // 2026-04-15 09:00 in New York == 2026-04-15 13:00 UTC
  const ny = ZonedDateTime.of(
    LocalDateTime.of(2026, 4, 15, 9, 0),
    ZoneId.of('America/New_York')
  );
  // 2026-04-15 15:30 in London == 2026-04-15 14:30 UTC (BST is UTC+1)
  const london = ZonedDateTime.of(
    LocalDateTime.of(2026, 4, 15, 15, 30),
    ZoneId.of('Europe/London')
  );
  const result = dateDiff(ny, london);
  // London is 1h30m after NY in absolute time
  assert.equal(result.minutes, 90);
  assert.equal(result.hours, 1);
  assert.equal(result.sign, 1);
});

test('dateDiff: mixed Instant and ZonedDateTime', () => {
  const instant = Instant.parse('2026-04-15T00:00:00Z');
  const zdt = ZonedDateTime.of(
    LocalDateTime.of(2026, 4, 16, 0, 0),
    ZoneId.of('UTC')
  );
  const result = dateDiff(instant, zdt);
  assert.equal(result.days, 1);
  assert.equal(result.hours, 24);
  assert.equal(result.sign, 1);
});

test('dateDiff: negative difference when b is before a', () => {
  const a = Instant.parse('2026-04-15T12:00:00Z');
  const b = Instant.parse('2026-04-15T11:00:00Z');
  const result = dateDiff(a, b);
  assert.equal(result.hours, -1);
  assert.equal(result.sign, -1);
  assert.equal(result.absMillis, 60 * 60 * 1000);
});

test('dateDiff: identical instants produce zero diff', () => {
  const a = Instant.parse('2026-04-15T00:00:00Z');
  const b = Instant.parse('2026-04-15T00:00:00Z');
  const result = dateDiff(a, b);
  assert.equal(result.millis, 0);
  assert.equal(result.sign, 0);
});

test('dateDiff: accepts ISO strings and JS Date', () => {
  const d = new Date('2026-04-15T10:00:00Z');
  const result = dateDiff(d, '2026-04-15T10:01:00Z');
  assert.equal(result.seconds, 60);
});

test('dateDiff: rejects unsupported types', () => {
  assert.throws(() => dateDiff({}, new Date()), /Unsupported date type/);
  assert.throws(() => dateDiff(null, new Date()), /required/);
});

// ---------------------------------------------------------------------------
// Node -> Python bridge tests
// ---------------------------------------------------------------------------

test('pyBridge: python returns same diff as JS for Instants', async () => {
  const a = '2026-04-15T10:00:00Z';
  const b = '2026-04-15T11:30:00Z';

  const [jsResult, pyResult] = await Promise.all([
    Promise.resolve(dateDiff(Instant.parse(a), Instant.parse(b))),
    callPythonDiff(a, b),
  ]);

  assert.equal(pyResult.millis, jsResult.millis);
  assert.equal(pyResult.minutes, jsResult.minutes);
  assert.equal(pyResult.sign, jsResult.sign);
});

test('pyBridge: python agrees with JS when ZonedDateTime is converted to Instant', async () => {
  const zdt = ZonedDateTime.of(
    LocalDateTime.of(2026, 4, 15, 9, 0),
    ZoneId.of('America/New_York')
  );
  const instant = Instant.parse('2026-04-15T14:30:00Z');

  const jsResult = dateDiff(zdt, instant);
  const pyResult = await callPythonDiff(
    zdt.toInstant().toString(), // normalize to ISO instant for Python
    instant.toString()
  );

  assert.equal(pyResult.minutes, jsResult.minutes);
  assert.equal(pyResult.sign, jsResult.sign);
});

test('pyBridge: surfaces python errors cleanly', async () => {
  await assert.rejects(
    () => callPythonDiff('not-a-date', '2026-04-15T00:00:00Z'),
    /python error/
  );
});
