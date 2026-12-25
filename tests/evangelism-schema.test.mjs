import test from "node:test";
import assert from "node:assert/strict";
import { columnKey, mergeSchema, profileColumns } from "../features/evangelism/schemaChecks.ts";
import { suggestMapping } from "../features/evangelism/importData.ts";
import ts from "typescript";
import { readFileSync } from "node:fs";

test("flags new headings, mixed formats, duplicate headings and blanks", () => {
  const history = mergeSchema([], profileColumns(["Name", "Phone"], [
    { row: 2, values: ["Alex", "123"] },
  ], ["name", "phone"]));
  const headers = ["Name", "PHONE", "New field", "New field"];
  const checks = profileColumns(headers, [
    { row: 2, values: ["Alex", "123", "yes", ""] },
    { row: 3, values: ["alex", "call later", "42", ""] },
  ], ["name", "phone", "extra", "extra"], history);
  assert.match(checks[0].warnings.join(" "), /repeated name/);
  assert.match(checks[1].warnings.join(" "), /Mixed value formats/);
  assert.match(checks[1].warnings.join(" "), /differs from previous/);
  assert.match(checks[2].warnings.join(" "), /New heading/);
  assert.match(checks[2].warnings.join(" "), /Duplicate column/);
  assert.match(checks[3].warnings.join(" "), /Column is empty/);
  assert.equal(columnKey("  NAME of Worker! "), "nameofworker");
  assert.deepEqual(suggestMapping(["constructor"]), ["extra"]);
});

test("export retains additional fields across records and duplicate headings", () => {
  const source = readFileSync(new URL("../features/evangelism/exportData.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText;
  const mod = { exports: {} };
  const load = new Function("require", "module", "exports", compiled);
  load(id => {
    if (id === "./schemaChecks") return { columnKey };
    throw new Error("Unexpected module: " + id);
  }, mod, mod.exports);
  const result = mod.exports.buildEvangelismExport([
    { name: "Alex", date: "2025-01-01", extraFields: [{ label: "Area", value: "North" }, { label: "Area", value: "East" }] },
    { name: "Sam", extraFields: [{ label: "Area", value: "South" }, { label: "Group", value: "A" }] },
  ]);
  assert.deepEqual(result.headers.slice(-3), ["Additional: Area", "Additional: Area (2)", "Additional: Group"]);
  const [area, area2, group] = result.columns.slice(-3);
  assert.equal(result.rows[0][area.key], "North");
  assert.equal(result.rows[0][area2.key], "East");
  assert.equal(result.rows[1][area.key], "South");
  assert.equal(result.rows[1][group.key], "A");
});