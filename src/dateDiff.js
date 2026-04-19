/**
 * dateDiff.js
 *
 * Utility that computes the difference between two date-time values.
 * Inputs may be either a `ZonedDateTime` or an `Instant` (from `@js-joda/core`).
 * A plain JavaScript `Date` or an ISO-8601 string is also accepted and will be
 * normalized to an `Instant` so callers don't have to juggle types.
 *
 * The function returns an object containing the difference expressed in several
 * units (millis, seconds, minutes, hours, days) plus the sign of the difference.
 */

const {
  ZonedDateTime,
  Instant,
  Duration,
  ChronoUnit,
} = require('@js-joda/core');

/**
 * Coerce an arbitrary date-like input into an `Instant`.
 * Accepted types:
 *   - `Instant`        -> returned as-is
 *   - `ZonedDateTime`  -> converted via `.toInstant()`
 *   - `Date`           -> converted via `Instant.ofEpochMilli`
 *   - `string`         -> parsed as ISO-8601
 *   - `number`         -> treated as epoch milliseconds
 */
function toInstant(value) {
  if (value == null) {
    throw new TypeError('date value is required');
  }
  if (value instanceof Instant) return value;
  if (value instanceof ZonedDateTime) return value.toInstant();
  if (value instanceof Date) return Instant.ofEpochMilli(value.getTime());
  if (typeof value === 'number') return Instant.ofEpochMilli(value);
  if (typeof value === 'string') {
    // try ISO instant first, fall back to ZonedDateTime parse
    try {
      return Instant.parse(value);
    } catch (_) {
      return ZonedDateTime.parse(value).toInstant();
    }
  }
  throw new TypeError(
    `Unsupported date type: ${Object.prototype.toString.call(value)}`
  );
}

/**
 * Compute the difference between two date-time values.
 *
 * @param {*} a - first date (ZonedDateTime | Instant | Date | string | number)
 * @param {*} b - second date (same supported types)
 * @returns {{
 *   millis: number,
 *   seconds: number,
 *   minutes: number,
 *   hours: number,
 *   days: number,
 *   sign: 1 | 0 | -1,
 *   absMillis: number
 * }}
 */
function dateDiff(a, b) {
  const instantA = toInstant(a);
  const instantB = toInstant(b);

  // Duration.between returns b - a
  const duration = Duration.between(instantA, instantB);
  const millis = duration.toMillis();
  const absMillis = Math.abs(millis);

  return {
    millis,
    seconds: Math.trunc(millis / 1000),
    minutes: Math.trunc(millis / (1000 * 60)),
    hours: Math.trunc(millis / (1000 * 60 * 60)),
    days: Math.trunc(millis / (1000 * 60 * 60 * 24)),
    sign: Math.sign(millis),
    absMillis,
  };
}

module.exports = { dateDiff, toInstant };
