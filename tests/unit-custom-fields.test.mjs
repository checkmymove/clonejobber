import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanPropertyContacts,
  describeField,
  formatCustomValue,
  normalizeCustomValue,
  splitArea,
  validateCustomField,
} from "../.testbuild/properties/custom-fields.js";

test("custom field values are cleaned by type", () => {
  assert.equal(normalizeCustomValue({ field_type: "text", options: [] }, "  Gate code 12 "), "Gate code 12");
  assert.equal(normalizeCustomValue({ field_type: "numeric", options: [] }, "3.5"), "3.5");
  assert.equal(normalizeCustomValue({ field_type: "numeric", options: [] }, "three"), null);
  assert.equal(normalizeCustomValue({ field_type: "boolean", options: [] }, "yes"), "false");
  assert.equal(normalizeCustomValue({ field_type: "boolean", options: [] }, "true"), "true");
  assert.equal(normalizeCustomValue({ field_type: "area", options: [] }, "50 x 75"), "50x75");
  assert.equal(normalizeCustomValue({ field_type: "area", options: [] }, "50 x big"), null);
  assert.equal(normalizeCustomValue({ field_type: "dropdown", options: ["Flat", "House"] }, "House"), "House");
  assert.equal(normalizeCustomValue({ field_type: "dropdown", options: ["Flat", "House"] }, "Castle"), null);
});

test("area values read as length × width with the unit", () => {
  assert.deepEqual(splitArea("50x75"), ["50", "75"]);
  assert.equal(formatCustomValue({ field_type: "area", unit: "ft" }, "50x75"), "50 × 75 ft");
  assert.equal(formatCustomValue({ field_type: "boolean", unit: "" }, "true"), "Yes");
});

test("field definitions: dropdown needs options and defaults to the first", () => {
  const empty = validateCustomField({ name: "Type", fieldType: "dropdown", defaultValue: "", options: ["", " "] });
  assert.equal(empty.clean, null);
  assert.ok(empty.errors.options);
  const dup = validateCustomField({ name: "Type", fieldType: "dropdown", defaultValue: "", options: ["Flat", "flat"] });
  assert.ok(dup.errors.options);
  const ok = validateCustomField({ name: " Type ", fieldType: "dropdown", defaultValue: "x", options: ["Flat", "House", ""] });
  assert.deepEqual(ok.clean, { name: "Type", type: "dropdown", defaultValue: "Flat", options: ["Flat", "House"], unit: "" });
  assert.match(describeField({ id: "1", name: "Type", field_type: "dropdown", default_value: "Flat", options: ["Flat", "House"], unit: "" }), /default: Flat/);
  assert.ok(validateCustomField({ name: "", fieldType: "text", defaultValue: "" }).errors.name);
  assert.ok(validateCustomField({ name: "X", fieldType: "colour", defaultValue: "" }).errors.fieldType);
  assert.equal(validateCustomField({ name: "Yard", fieldType: "area", defaultValue: "5x6", unit: " m " }).clean.unit, "m");
});

test("property contacts need a name and a valid email", () => {
  const { contacts, errors } = cleanPropertyContacts([
    { title: "Mr.", firstName: " Tom ", lastName: "", role: "tenant", phone: "", email: "tom@x.co", isBilling: false },
    { title: "", firstName: "", lastName: "", role: "", phone: "", email: "", isBilling: false },
    { title: "", firstName: "Ann", lastName: "", role: "", phone: "", email: "nope", isBilling: true },
  ]);
  assert.equal(contacts[0].firstName, "Tom");
  assert.ok(errors["contacts.1"]);
  assert.ok(errors["contacts.2"]);
  assert.equal(errors["contacts.0"], undefined);
});
