import assert from "node:assert/strict";
import test from "node:test";
import {
  getAppointmentSlots,
  getClinicDayBounds,
  getClinicDateKey,
  isClinicDateKey,
  isValidShiftRange,
  parseAppointmentSlot,
} from "./schedule";

test("clinic schedule offers 18 ten-minute slots Sunday through Friday", () => {
  const slots = getAppointmentSlots("2026-12-13");

  assert.equal(slots.length, 18);
  assert.equal(slots[0], "07:00");
  assert.equal(slots[17], "09:50");
  assert.deepEqual(getAppointmentSlots("2026-12-12"), []);
  assert.equal(isClinicDateKey("2026-02-30"), false);
});

test("appointment slots enforce clinic hours and ten-minute boundaries", () => {
  assert.equal(
    parseAppointmentSlot("2026-12-13T07:00")?.toISOString(),
    "2026-12-13T01:15:00.000Z"
  );
  assert.equal(parseAppointmentSlot("2026-12-13T07:05"), null);
  assert.equal(parseAppointmentSlot("2026-12-13T10:00"), null);
  assert.equal(parseAppointmentSlot("2026-12-12T08:00"), null);
});

test("doctor shifts can narrow appointment availability without leaving clinic hours", () => {
  assert.deepEqual(getAppointmentSlots("2026-12-13", 8 * 60, 9 * 60), [
    "08:00",
    "08:10",
    "08:20",
    "08:30",
    "08:40",
    "08:50",
  ]);
  assert.equal(
    parseAppointmentSlot("2026-12-13T08:00", 8 * 60, 9 * 60)?.toISOString(),
    "2026-12-13T02:15:00.000Z"
  );
  assert.equal(isValidShiftRange(8 * 60, 9 * 60), true);
  assert.equal(isValidShiftRange(6 * 60, 9 * 60), false);
  assert.equal(isValidShiftRange(8 * 60 + 5, 9 * 60), false);
});

test("clinic date and day bounds use Nepal local time", () => {
  assert.equal(getClinicDateKey(new Date("2026-12-13T18:30:00.000Z")), "2026-12-14");

  const { start, end } = getClinicDayBounds("2026-12-13");
  assert.equal(start.toISOString(), "2026-12-12T18:15:00.000Z");
  assert.equal(end.toISOString(), "2026-12-13T18:15:00.000Z");
});
