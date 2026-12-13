import assert from "node:assert/strict";
import test from "node:test";
import {
  changePasswordSchema,
  createDoctorSchema,
  updateDoctorShiftsSchema,
} from "./doctors";

test("doctor account input normalizes email and requires a strong initial password", () => {
  const parsed = createDoctorSchema.safeParse({
    firstName: "  Asha ",
    lastName: " Rai ",
    email: "  DOCTOR@CLINIC.EXAMPLE ",
    phone: "",
    specialty: "ORTHOPEDICS",
    temporaryPassword: "A-long-temporary-password",
  });

  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.firstName, "Asha");
    assert.equal(parsed.data.email, "doctor@clinic.example");
  }

  assert.equal(
    createDoctorSchema.safeParse({
      firstName: "Asha",
      lastName: "Rai",
      email: "asha@example.com",
      specialty: "ORTHOPEDICS",
      temporaryPassword: "short",
    }).success,
    false
  );
});

test("password changes require matching new passwords", () => {
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "Current-password-1",
      newPassword: "New-password-long-2",
      confirmPassword: "New-password-long-2",
    }).success,
    true
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "Current-password-1",
      newPassword: "New-password-long-2",
      confirmPassword: "Different-password-3",
    }).success,
    false
  );
});

test("doctor shifts require unique clinic days and valid hours", () => {
  assert.equal(
    updateDoctorShiftsSchema.safeParse({
      doctorId: "doctor-1",
      shifts: [
        { weekday: 0, startTime: "07:00", endTime: "10:00" },
        { weekday: 1, startTime: "08:00", endTime: "09:00" },
      ],
    }).success,
    true
  );
  assert.equal(
    updateDoctorShiftsSchema.safeParse({
      doctorId: "doctor-1",
      shifts: [
        { weekday: 0, startTime: "07:00", endTime: "10:00" },
        { weekday: 0, startTime: "08:00", endTime: "09:00" },
      ],
    }).success,
    false
  );
  assert.equal(
    updateDoctorShiftsSchema.safeParse({
      doctorId: "doctor-1",
      shifts: [{ weekday: 6, startTime: "07:00", endTime: "10:00" }],
    }).success,
    false
  );
  assert.equal(
    updateDoctorShiftsSchema.safeParse({
      doctorId: "doctor-1",
      shifts: [{ weekday: 2, startTime: "08:05", endTime: "09:00" }],
    }).success,
    false
  );
});
