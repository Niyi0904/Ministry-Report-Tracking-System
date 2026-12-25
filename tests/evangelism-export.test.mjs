import test from "node:test";
import assert from "node:assert/strict";
import { deduplicateEvangelismExport } from "../features/evangelism/exportDedup.ts";

const identify = row => row;

test("deduplicates normalized names and prefers the latest date", () => {
  const result = deduplicateEvangelismExport([
    { id: "a", name: "  Alex   Smith ", date: "2025-01-01", imported: true },
    { id: "b", name: "alex smith", date: "2025-02-01" },
    { id: "c", name: "Pat Smith", date: "2025-01-01" },
  ], identify);
  assert.deepEqual(result.rows.map(r => r.id), ["b", "c"]);
  assert.equal(result.removed, 1);
});

test("prefers member entry over import on the same day regardless of input order", () => {
  const rows = [
    { id: "a", name: "Sam", date: "2025-01-01T00:00:00Z", imported: true },
    { id: "z", name: "SAM", date: new Date("2025-01-01T15:00:00Z") },
  ];
  for (const input of [rows, [...rows].reverse()]) {
    assert.equal(deduplicateEvangelismExport(input, identify).rows[0].id, "z");
  }
});

test("keeps unnamed rows and does not merge different spellings", () => {
  const result = deduplicateEvangelismExport([
    { id: "1", name: "" }, { id: "2", name: " " },
    { id: "3", name: "Jose" }, { id: "4", name: "José" },
  ], identify);
  assert.equal(result.rows.length, 4);
});

test("ties are stable and missing dates lose to valid dates", () => {
  const rows = [
    { id: "z", name: "Lee", date: null },
    { id: "b", name: "Lee", date: "2025-01-01" },
    { id: "a", name: "Lee", date: "2025-01-01" },
  ];
  assert.equal(deduplicateEvangelismExport(rows, identify).rows[0].id, "a");
  assert.equal(deduplicateEvangelismExport([...rows].reverse(), identify).rows[0].id, "a");
});