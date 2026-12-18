export function parsePaginationAndSort(
  query = {},
  {
    allowedSortFields = ["createdAt"],
    defaultSortBy = "createdAt",
    defaultSortOrder = "DESC",
    defaultLimit = 20,
    maxLimit = 100,
  } = {}
) {
  const rawPage = parseInt(query.page, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const rawLimit = parseInt(query.limit, 10);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;

  const offset = (page - 1) * limit;

  const requestedSortBy = String(query.sort_by || "");
  const sort_by = allowedSortFields.includes(requestedSortBy)
    ? requestedSortBy
    : defaultSortBy;

  const requestedOrder = String(query.sort_order || "").toUpperCase();
  const sort_order =
    requestedOrder === "ASC" || requestedOrder === "DESC"
      ? requestedOrder
      : defaultSortOrder;

  return { page, limit, offset, sort_by, sort_order };
}
