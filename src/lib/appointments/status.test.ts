import assert from "node:assert/strict";
import test from "node:test";
import { canTransitionAppointmentStatus } from "./status";

test("front-desk roles can advance appointments through allowed steps", () => {
  assert.equal(
    canTransitionAppointmentStatus("FRONTDESK", "REQUESTED", "CANCELLED"),
    true
  );
  assert.equal(
    canTransitionAppointmentStatus("FRONTDESK", "SCHEDULED", "ARRIVED"),
    true
  );
  assert.equal(
    canTransitionAppointmentStatus("NURSE", "ARRIVED", "WITH_DOCTOR"),
    true
  );
});

test("appointment updates reject invalid transitions and non-front-desk roles", () => {
  assert.equal(
    canTransitionAppointmentStatus("FRONTDESK", "SCHEDULED", "WITH_DOCTOR"),
    false
  );
  assert.equal(
    canTransitionAppointmentStatus("PHARMACIST", "SCHEDULED", "ARRIVED"),
    false
  );
  assert.equal(
    canTransitionAppointmentStatus("ADMIN", "COMPLETED", "ARRIVED"),
    false
  );
  assert.equal(
    canTransitionAppointmentStatus("DOCTOR", "REQUESTED", "CANCELLED"),
    false
  );
});
