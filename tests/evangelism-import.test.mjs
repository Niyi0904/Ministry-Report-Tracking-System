import test from "node:test";
import assert from "node:assert/strict";
import { matchWorkerAccount, prepareImport, resolveImportOwner, suggestMapping } from "../features/evangelism/importData.ts";

test("maps known columns and preserves new columns", () => {
  const headers = ["Full Name", "Date", "Status", "Location details", "Phone"];
  const mapping = suggestMapping(headers);
  assert.deepEqual(mapping, ["name", "date", "status", "extra", "phone"]);
  const result = prepareImport(headers, [{ row: 2, values: ["Alex", "2025-03-04", "Saved & Filled", "North", "00123"] }], mapping, "");
  assert.deepEqual(result.errors, []);
  assert.equal(result.records[0].status, "saved and filled");
  assert.equal(result.records[0].phone, "00123");
  assert.equal(result.records[0].gender, null);
  assert.deepEqual(result.records[0].extraFields, [{ label: "Location details", value: "North" }]);
});

test("missing optional fields remain empty and default dates are explicit", () => {
  const result = prepareImport(["Name"], [{ row: 2, values: ["Sam"] }], ["name"], "2025-04-01");
  assert.deepEqual(result.errors, []);
  assert.equal(result.records[0].date, "2025-04-01");
  assert.equal(result.records[0].status, null);
  assert.equal(result.records[0].phone, null);
  assert.deepEqual(prepareImport(["Name"], [{ row: 2, values: ["Sam"] }], ["name"], "").records, []);
});

test("rejects invalid dates, statuses, and duplicate standard mappings", () => {
  const result = prepareImport(["Name", "Date", "Status"], [{ row: 4, values: ["Sam", "2025-02-30", "unknown"] }], ["name", "date", "status"], "");
  assert.equal(result.records.length, 0);
  assert.match(result.errors[0], /Row 4/);
  assert.match(result.errors[0], /date/);
  assert.match(result.errors[0], /status/);
  assert.match(prepareImport(["Name", "Other"], [], ["name", "name"], "").errors[0], /only once/);
});

test("duplicate headings are preserved as extra fields until remapped", () => {
  assert.deepEqual(suggestMapping(["Name", "Name", "Date"]), ["name", "extra", "date"]);
});
test("recognizes worker-in-training attribution without confusing it with the soul name", () => {
  const headers = ["Name", "NAME OF WORKER IN TRAINING", "Date"];
  const mapping = suggestMapping(headers);
  assert.deepEqual(mapping, ["name", "worker", "date"]);
  const result = prepareImport(headers, [{ row: 2, values: ["Alex", "John Doe", "2025-01-01"] }], mapping, "");
  assert.equal(result.records[0].workerName, "John Doe");
});

test("only suggests an account for a unique normalized worker name", () => {
  const members = [{ id: "1", name: "John Doe" }, { id: "2", name: "Joy" }, { id: "3", name: "JOY" }];
  assert.equal(matchWorkerAccount("  JOHN   DOE ", members), "1");
  assert.equal(matchWorkerAccount("Joy", members), "");
  assert.equal(matchWorkerAccount("David", members), "");
});
test("row assignments override worker matches and can keep a row unassigned", () => {
  const options = {
    contributorId: "default", hasWorkerColumn: true,
    workerAccounts: new Map([["john", "john-id"]]),
    rowAccounts: new Map([[2, "joy-id"], [3, null]]),
  };
  assert.equal(resolveImportOwner({ row: 2, workerName: "John" }, options), "joy-id");
  assert.equal(resolveImportOwner({ row: 3, workerName: "John" }, options), null);
  assert.equal(resolveImportOwner({ row: 4, workerName: "John" }, options), "john-id");
  assert.equal(resolveImportOwner({ row: 5, workerName: null }, options), "default");
});

test("member imports cannot override the signed-in account", () => {
  const options = {
    fixedContributorId: "signed-in", contributorId: "other", hasWorkerColumn: true,
    workerAccounts: new Map([["john", "john-id"]]), rowAccounts: new Map([[2, "other"]]),
  };
  assert.equal(resolveImportOwner({ row: 2, workerName: "John" }, options), "signed-in");
});