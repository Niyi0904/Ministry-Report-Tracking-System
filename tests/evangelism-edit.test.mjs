import test from "node:test";
import assert from "node:assert/strict";
import { matchesLegacySoul, validateSoulEdit } from "../features/evangelism/editData.ts";

const valid = {
  name: " Alex ", phone: "0123", address: "", gender: "female", status: "saved",
  notes: "", date: "2027-01-12", extraFields: [{ label: "Age range", value: "Adult" }],
};

test("validates editable fields and preserves additional data", () => {
  const result = validateSoulEdit(valid);
  assert.equal(result.name, "Alex");
  assert.deepEqual(result.extraFields, valid.extraFields);
  assert.equal(validateSoulEdit({ ...valid, date: "2027-02-30" }), null);
  assert.equal(validateSoulEdit({ ...valid, status: "invalid" }), null);
  assert.equal(validateSoulEdit({ ...valid, name: "" }), null);
  assert.equal(validateSoulEdit({ ...valid, extraFields: [{ label: "", value: "x" }] }), null);
});

test("matches legacy session copies without relying on generated IDs", () => {
  assert.equal(matchesLegacySoul({ name: "Alex", phone: null }, { name: "Alex", phone: "" }), true);
  assert.equal(matchesLegacySoul({ name: "Alex", phone: "123" }, { name: "Alex", phone: "456" }), false);
});
