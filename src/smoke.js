/**
 * smoke.js
 *
 * Lightweight verification that does NOT require the @js-joda/core package
 * (so it can run in an offline sandbox). Exercises the Python bridge and the
 * plain-Date/string paths of dateDiff by stubbing out the joda module.
 */

const Module = require('node:module');
const originalResolve = Module._resolveFilename;
const assert = require('node:assert/strict');

// ---- stub @js-joda/core with just what dateDiff needs ------------------
class FakeInstant {
  constructor(ms) { this.ms = ms; }
  static ofEpochMilli(ms) { return new FakeInstant(ms); }
  static parse(s) { return new FakeInstant(Date.parse(s)); }
  toString() { return new Date(this.ms).toISOString(); }
}
class FakeZonedDateTime {
  constructor(ms) { this.ms = ms; }
  toInstant() { return new FakeInstant(this.ms); }
}
const FakeDuration = {
  between(a, b) {
    const ms = b.ms - a.ms;
    return { toMillis: () => ms };
  },
};
const FakeChronoUnit = {};
const fakeModule = {
  Instant: FakeInstant,
  ZonedDateTime: FakeZonedDateTime,
  Duration: FakeDuration,
  ChronoUnit: FakeChronoUnit,
};
require.cache[require.resolve.paths('@js-joda/core') ? '__joda__' : '__joda__'] = {
  id: '__joda__',
  filename: '__joda__',
  loaded: true,
  exports: fakeModule,
};
Module._resolveFilename = function (request, parent, ...rest) {
  if (request === '@js-joda/core') return '__joda__';
  return originalResolve.call(this, request, parent, ...rest);
};

const { dateDiff } = require('./dateDiff');
const { callPythonDiff } = require('./pyBridge');

(async () => {
  // 1) JS dateDiff with strings / Dates
  let r = dateDiff('2026-04-15T10:00:00Z', '2026-04-15T11:30:00Z');
  assert.equal(r.minutes, 90);
  assert.equal(r.sign, 1);
  console.log('ok  strings 90 min');

  r = dateDiff(new Date('2026-04-15T12:00:00Z'), new Date('2026-04-15T11:00:00Z'));
  assert.equal(r.hours, -1);
  assert.equal(r.sign, -1);
  console.log('ok  negative hour');

  // 2) Fake ZonedDateTime path (via .toInstant())
  const zdt = new FakeZonedDateTime(Date.parse('2026-04-15T00:00:00Z'));
  const inst = FakeInstant.parse('2026-04-16T00:00:00Z');
  r = dateDiff(zdt, inst);
  assert.equal(r.days, 1);
  console.log('ok  ZonedDateTime -> Instant path');

  // 3) Python bridge agrees
  const py = await callPythonDiff('2026-04-15T10:00:00Z', '2026-04-15T11:30:00Z');
  assert.equal(py.minutes, 90);
  assert.equal(py.sign, 1);
  console.log('ok  python bridge 90 min  ->', JSON.stringify(py));

  // 4) Python bridge error surfacing
  try {
    await callPythonDiff('nope', '2026-04-15T00:00:00Z');
    throw new Error('expected rejection');
  } catch (e) {
    assert.match(e.message, /python error/);
    console.log('ok  python error surfaced');
  }

  console.log('\nall smoke checks passed');
})().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
