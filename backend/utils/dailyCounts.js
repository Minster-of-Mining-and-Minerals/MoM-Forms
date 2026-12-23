"use strict";
/** Every one of the `days` days up to `lastDay` ("YYYY-MM-DD"), oldest first, with 0 for days not in `counts` (a Map of day → number). */
const fillDays = (counts, lastDay, days) => {
  const end = Date.parse(`${lastDay}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * 86400e3).toISOString().slice(0, 10);
    return { day, count: counts.get(day) || 0 };
  });
};

module.exports = { fillDays };
