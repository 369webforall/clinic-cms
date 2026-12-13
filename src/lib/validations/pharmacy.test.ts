import assert from "node:assert/strict";
import test from "node:test";
import { prescriptionSchema } from "./pharmacy";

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
