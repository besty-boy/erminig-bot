/**
 * Centralized Paris timezone date utilities.
 * Replaces scattered Intl.DateTimeFormat and manual timezone handling.
 */

const PARIS_TIME_ZONE = 'Europe/Paris';

/**
 * Get the parts of a date in Paris timezone.
 * Returns { year, month, day, hour, minute, second }.
 */
export function parisParts(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PARIS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .formatToParts(date)
    .reduce((parts, part) => ({ ...parts, [part.type]: part.value }), {});
}

/**
 * Format a date as 'YYYY-MM-DD' in Paris timezone.
 */
export function parisDate(date) {
  const parts = parisParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Format a date as 'DD/MM/YYYY' in Paris timezone.
 */
export function parisDateFr(date) {
  const parts = parisParts(date);
  return `${parts.day}/${parts.month}/${parts.year}`;
}

/**
 * Format a date as 'DD/MM/YYYY HH:mm' in Paris timezone.
 */
export function parisDateTimeFr(date) {
  const parts = parisParts(date);
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

/**
 * Check if two dates fall on the same day in Paris timezone.
 */
export function isSameParisDay(first, second) {
  const a = parisParts(first);
  const b = parisParts(second);
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/**
 * Get the football season year for a given date.
 * Seasons start in July (month >= 7 → current year, otherwise previous year).
 */
export function footballSeason(date) {
  if (process.env.FOOTBALL_DATA_SEASON) return process.env.FOOTBALL_DATA_SEASON;
  const parts = parisParts(date);
  return Number(parts.month) >= 7 ? parts.year : String(Number(parts.year) - 1);
}

export { PARIS_TIME_ZONE };
