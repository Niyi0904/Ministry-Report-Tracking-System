import test from "node:test";
import assert from "node:assert/strict";
import { classifyWorksheet, combineWorksheets, possibleDuplicateRows } from "../features/evangelism/workbookImport.ts";
import { prepareImport, suggestMapping } from "../features/evangelism/importData.ts";

test("recognizes outreach headings and skips summaries", () => {
  assert.deepEqual(suggestMapping(["S/N", "NAMES", "TELEPHONE", "AGE RANGE", "STATUS", "NAME OF WORKER IN TRAINING"]),
    ["ignore", "name", "phone", "extra", "status", "worker"]);
  assert.equal(classifyWorksheet("SUMMARY "), "summary");
  assert.equal(classifyWorksheet("FADEYI"), "records");
});

test("combines independently mapped sheets with stable source rows and extra fields", () => {
  const sheets = [
    { sheet: { sheet: "FADEYI", kind: "records", headers: ["Names", "Age range"], rows: [{ row: 2, values: ["A", "Adult"] }] }, mapping: ["name", "extra"] },
    { sheet: { sheet: "IGBOBI", kind: "records", headers: ["Phone", "Names", "Notes"], rows: [{ row: 2, values: ["0123", "B", "Note"] }] }, mapping: ["phone", "name", "notes"] },
  ];
  const combined = combineWorksheets(sheets);
  const result = prepareImport(combined.headers, combined.rows, combined.mapping, "2027-01-01");
  assert.deepEqual(result.errors, []);
  assert.equal(result.records[1].phone, "0123");
  assert.deepEqual(result.records[0].extraFields, [{ label: "Age range", value: "Adult" }, { label: "Worksheet", value: "FADEYI" }]);
  assert.deepEqual(combined.rows.map(r => [r.row, r.sourceSheet, r.sourceRow]), [[1, "FADEYI", 2], [2, "IGBOBI", 2]]);
  assert.equal(combineWorksheets(sheets, new Set([1])).rows[0].row, 2);
});

test("flags possible duplicates without conflating different phone numbers", () => {
  const rows = [
    { row: 1, name: "Alex", phone: "012-34" }, { row: 2, name: " alex ", phone: "01234" },
    { row: 3, name: "Alex", phone: "999" }, { row: 4, name: "Sam", phone: null },
    { row: 5, name: "SAM", phone: "111" },
  ];
  assert.deepEqual([...possibleDuplicateRows(rows)].sort(), [1, 2, 4, 5]);
});
