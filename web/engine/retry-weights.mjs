import { check } from './population.mjs';

// The model stores signed terms to one decimal place. Work in tenths and
// round the hypothetical total once, then apply the same positive threshold.
const tenths = (n) => Math.round(n * 10);
const finite = (n) => Number.isFinite(n) && Math.abs(n) <= 10000 && tenths(n) / 10 === n;
const resolved = (x) => x === 'restarted' || x === 'stopped';
export function validTerms({ first, terms, margin }) {
  if (
    !(resolved(first) || first === 'pending') ||
    !finite(margin) ||
    margin > 0 !== (first !== 'stopped') ||
    !Array.isArray(terms) ||
    terms.length < 1 ||
    terms.length > 32
  )
    return false;
  const seen = new Set();
  let total = 0;
  for (const term of terms) {
    if (!Array.isArray(term) || term.length !== 2) return false;
    const [key, value] = term;
    if (typeof key !== 'string' || !key || key.length > 80 || seen.has(key) || !finite(value)) return false;
    seen.add(key);
    total += tenths(value);
  }
  return total === tenths(margin);
}
export function sensitivity(rows, term, percent) {
  check(Number.isInteger(percent) && percent >= 0 && percent <= 200, 'term weight');
  check(typeof term === 'string' && term.length > 0, 'term');
  const result = {
    eligible: 0,
    open: 0,
    missing: 0,
    actual: 0,
    requests: 0,
    toRetry: 0,
    toStop: 0,
    flips: [],
  };
  for (const row of rows) {
    if (!resolved(row.first)) {
      result.open++;
      continue;
    }
    if (!validTerms(row)) {
      result.missing++;
      continue;
    }
    const pair = row.terms.find(([k]) => k === term);
    if (!pair) {
      result.missing++;
      continue;
    }
    const original = row.first === 'restarted';
    const newTenths = Math.round((100 * tenths(row.margin) + (percent - 100) * tenths(pair[1])) / 100);
    const request = newTenths > 0;
    result.eligible++;
    if (original) result.actual++;
    if (request) result.requests++;
    if (request !== original) {
      if (request) result.toRetry++;
      else result.toStop++;
      result.flips.push({
        number: row.number,
        name: row.name,
        first: row.first,
        term,
        value: pair[1],
        percent,
        margin: row.margin,
        adjusted: newTenths / 10 || 0,
        request,
      });
    }
  }
  return result;
}
