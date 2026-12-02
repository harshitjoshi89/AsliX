import test from "node:test";
import assert from "node:assert/strict";
import { mergeHistory, savedAfterScan } from "../lib/history.mjs";
test("new results merge without duplicates", () => {
  assert.deepEqual(
    mergeHistory([{ id: "b" }], [{ id: "a" }, { id: "b" }]).map((x) => x.id),
    ["b", "a"],
  );
});
test("history retention is bounded", () => {
  assert.equal(
    mergeHistory(
      Array.from({ length: 220 }, (_, i) => ({ id: String(i) })),
      [],
    ).length,
    200,
  );
});
test("turning saving on does not retroactively store session-only records", () => {
  const stored = [{ id: "old-saved" }],
    fresh = [{ id: "new" }];
  assert.deepEqual(
    savedAfterScan(fresh, stored, true).map((x) => x.id),
    ["new", "old-saved"],
  );
});
test("disabled saving preserves existing stored history", () => {
  const stored = [{ id: "existing" }];
  assert.strictEqual(
    savedAfterScan([{ id: "unsaved" }], stored, false),
    stored,
  );
});
