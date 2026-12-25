/** Runs a filtered, sorted, paginated query. `_id` is a tie-breaker so pages never overlap. */
export async function paginate(model, filter, { page, limit, sort, select, populate = [] }) {
  const query = model
    .find(filter)
    .sort({ ...sort, _id: 1 })
    .skip((page - 1) * limit)
    .limit(limit);
  if (select) query.select(select);
  populate.forEach((p) => query.populate(p));
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  return { items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Turns "-visitDate" into { visitDate: -1 }. Allowed fields are enforced by the validators. */
export const parseSort = (sort) =>
  sort.startsWith('-') ? { [sort.slice(1)]: -1 } : { [sort]: 1 };
