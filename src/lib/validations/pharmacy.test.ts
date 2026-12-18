import assert from "node:assert/strict";
import test from "node:test";
import { prescriptionSchema, prescriptionTemplateSchema } from "./pharmacy";
import { appendPrescriptionInstruction } from "../pharmacy/instructions";

const prescription = {
  encounterId: "encounter-1",
  patientId: "patient-1",
  medication: "Ibuprofen",
  dosage: "400 mg",
  frequency: "TID",
  quantity: "15",
};

test("prescriptions require a positive whole-number quantity", () => {
  const parsed = prescriptionSchema.safeParse(prescription);
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.quantity, 15);

  assert.equal(
    prescriptionSchema.safeParse({ ...prescription, quantity: undefined }).success,
    false
  );
  assert.equal(
    prescriptionSchema.safeParse({ ...prescription, quantity: "1.5" }).success,
    false
  );
  assert.equal(
    prescriptionSchema.safeParse({ ...prescription, quantity: "0" }).success,
    false
  );
});

test("prescriptions support catalog-linked and free-text medicines", () => {
  assert.equal(prescriptionSchema.safeParse(prescription).success, true);
  assert.equal(
    prescriptionSchema.safeParse({
      ...prescription,
      inventoryItemId: "inventory-item-1",
    }).success,
    true
  );
});

test("prescription templates require a name and valid prescription details", () => {
  const template = {
    name: "Common adult medication",
    medication: "Medicine",
    dosage: "Use as directed",
    frequency: "As directed",
    quantity: 1,
  };
  assert.equal(prescriptionTemplateSchema.safeParse(template).success, true);
  assert.equal(
    prescriptionTemplateSchema.safeParse({ ...template, name: " " }).success,
    false
  );
});

test("instruction shortcuts preserve existing text and reject duplicates", () => {
  assert.deepEqual(appendPrescriptionInstruction("", "After food"), {
    success: true,
    value: "After food",
  });
  assert.deepEqual(appendPrescriptionInstruction("For pain", "After food"), {
    success: true,
    value: "For pain; After food",
  });
  assert.equal(appendPrescriptionInstruction("For pain; after food", "After food").success, false);
});

test("instruction shortcuts do not exceed the existing 500-character limit", () => {
  assert.equal(appendPrescriptionInstruction("x".repeat(488), "After food").success, true);
  assert.equal(appendPrescriptionInstruction("x".repeat(489), "After food").success, false);
});

test("instruction shortcuts reject conflicting choices without changing custom text", () => {
  assert.equal(appendPrescriptionInstruction("Before food", "After food").success, false);
  assert.equal(appendPrescriptionInstruction("Form: capsule", "Form: tablet").success, false);
  assert.equal(appendPrescriptionInstruction("By mouth", "Apply to skin").success, false);
  assert.deepEqual(appendPrescriptionInstruction("After food", "At bedtime"), {
    success: true,
    value: "After food; At bedtime",
  });
});
