/**
 * Column sorting for list pages: ?sort=<key>&order=asc|desc.
 * Only the keys a list allows are used, so nothing else from the address reaches the query.
 * Empty values always go last, in both directions.
 */

/** "asc" (default) or "desc" from the address, as a Sequelize direction with empties last. */
const direction = (order) => (String(order).toLowerCase() === "desc" ? "DESC NULLS LAST" : "ASC NULLS LAST");

/**
 * The ORDER BY for a list.
 * @param {object} query   req.query (sort, order)
 * @param {object} allowed key → (dir) => order items, e.g. { name: (dir) => [["name", dir]] }
 * @param {Array}  fallback the list's normal order, used when no (allowed) sort is given
 * @param {Array}  tiebreak added after a chosen sort, so equal values keep a steady order
 */
const sortOrder = (query, allowed, fallback, tiebreak = []) => {
  const key = typeof query?.sort === "string" ? query.sort : "";
  const make = Object.prototype.hasOwnProperty.call(allowed, key) ? allowed[key] : null;
  if (!make) return fallback;
  return [...make(direction(query.order)), ...tiebreak];
};

/**
 * Text with a number in it sorted the way people read it: "Team 2" before "Team 12".
 * `sql` is a column or a sub-query (trusted SQL, never user text).
 */
const naturalOrder = (sql, dir) => {
  const { literal } = require("sequelize");
  return [
    [literal(`regexp_replace(lower(${sql}), '[0-9]+', '', 'g')`), dir],
    [literal(`NULLIF(substring(${sql} from '[0-9]+'), '')::numeric`), dir],
  ];
};

/**
 * Active / Inactive sorted by the words people see: A→Z puts Active first
 * (the database puts false, i.e. Inactive, first).
 */
const activeOrder = (column, dir) => [[column, dir.startsWith("ASC") ? "DESC NULLS LAST" : "ASC NULLS LAST"]];

/** Sorts rows already in memory the same way (for lists built in code). */
const sortRows = (rows, query, allowed) => {
  const key = typeof query?.sort === "string" ? query.sort : "";
  const get = Object.prototype.hasOwnProperty.call(allowed, key) ? allowed[key] : null;
  if (!get) return rows;
  const desc = String(query.order).toLowerCase() === "desc";
  const empty = (v) => v === null || v === undefined || v === "";
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    if (empty(x) || empty(y)) return empty(x) === empty(y) ? 0 : empty(x) ? 1 : -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
    return desc ? -c : c;
  });
};

module.exports = { sortOrder, sortRows, naturalOrder, activeOrder, direction };
