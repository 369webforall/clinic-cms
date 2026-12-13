import assert from "node:assert/strict";
import test from "node:test";
import {
  appointmentCancellationBody,
  appointmentConfirmationBody,
} from "./sms";

test("appointment confirmation includes the confirmed time and rescheduling contact", () => {
  const body = appointmentConfirmationBody({
    patientName: "Asha Rai",
    doctorName: "Dr. Ram Sharma",
    when: "13 Dec 2026, 7:00 AM",
  });

  assert.match(body, /Asha Rai/);
  assert.match(body, /13 Dec 2026, 7:00 AM/);
  assert.match(body, /Dr\. Ram Sharma/);
  assert.match(body, /\+977-1-4414141/);
});

test("appointment cancellation tells the patient how to reschedule", () => {
  const body = appointmentCancellationBody({
    patientName: "Asha Rai",
    doctorName: "Dr. Ram Sharma",
    when: "13 Dec 2026, 7:00 AM",
  });

  assert.match(body, /has been cancelled/);
  assert.match(body, /13 Dec 2026, 7:00 AM/);
  assert.match(body, /Call \+977-1-4414141 to reschedule/);
});
