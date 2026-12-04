/**
 * Parse a strictly positive safe integer from route params or query strings.
 * Prevents non-numeric values (such as NaN) from reaching SQL queries.
 */
function parsePositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      return Number.isSafeInteger(num) && num > 0 ? num : null;
    }
  }
  return null;
}

module.exports = {
  parsePositiveInt
};
