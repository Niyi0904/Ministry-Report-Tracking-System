import test from "node:test";
import assert from "node:assert/strict";
import { belongsToYear, dateInYear, ministryDateKey, validDateKey, yearForDate, yearsOverlap } from "../features/ministryYear/types.ts";

const old = { id: "old", name: "Old", startDate: "2024-07-01", endDate: "2025-06-30", includeLegacy: true };
const next = { id: "next", name: "Next", startDate: "2025-07-01", endDate: "2026-06-30", includeLegacy: false };
const years = [next, old];

test("new year excludes old and unassigned records even when their dates overlap", () => {
  assert.equal(belongsToYear("old", "2025-08-01", next, years), false);
  assert.equal(belongsToYear(null, "2025-08-01", next, years), false);
  assert.equal(belongsToYear("next", "2025-08-01", next, years), true);
});

test("legacy records can be included only in the configured initial period", () => {
  assert.equal(belongsToYear(null, "2025-06-30", old, years), true);
  assert.equal(belongsToYear(null, "2025-07-01", null, years), true);
  assert.equal(belongsToYear(null, "2025-06-30", null, years), false);
  assert.equal(belongsToYear("old", "2025-06-30", null, years), false);
});

test("date boundaries are inclusive and overlapping periods are rejected", () => {
  assert.equal(yearForDate("2025-06-30", years)?.id, "old");
  assert.equal(yearForDate("2025-07-01", years)?.id, "next");
  assert.equal(yearsOverlap("2025-06-30", "2025-07-01", old), true);
  assert.equal(yearsOverlap("2025-07-01", "2025-07-02", old), false);
  assert.equal(dateInYear("", old), false);
  assert.equal(validDateKey("2025-02-30"), false);
  assert.equal(ministryDateKey({ toDate: () => new Date("2025-06-30T12:00:00Z") }), "2025-06-30");
});