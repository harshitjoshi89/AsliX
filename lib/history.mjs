export function mergeHistory(incoming, existing, limit = 200) {
  return [...incoming, ...existing]
    .filter(
      (row, index, rows) =>
        rows.findIndex((other) => other.id === row.id) === index,
    )
    .slice(0, limit);
}

export function savedAfterScan(incoming, stored, enabled) {
  // Do not persist older in-memory results when saving is enabled later.
  return enabled ? mergeHistory(incoming, stored) : stored;
}
