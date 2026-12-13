import { z } from "zod";
import { isValidShiftRange } from "@/lib/appointments/schedule";

const specialties = [
  "ORTHOPEDICS",
  "GENERAL_PRACTICE",
  "SPORTS_MEDICINE",
  "SPINE",
] as const;

export const createDoctorSchema = z.object({
  firstName: z.string().trim().min(1, "First name required").max(100),
  lastName: z.string().trim().min(1, "Last name required").max(100),
  email: z.string().trim().email("Valid email required").max(254).toLowerCase(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  specialty: z.enum(specialties),
  temporaryPassword: z
    .string()
    .min(12, "Temporary password must be at least 12 characters")
    .max(128),
});

export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;

export const updateDoctorShiftsSchema = z
  .object({
    doctorId: z.string().min(1),
    shifts: z
      .array(
        z
          .object({
            weekday: z.number().int().min(0).max(5),
            startTime: z
              .string()
              .regex(/^\d{2}:\d{2}$/, "Select a valid start time"),
            endTime: z
              .string()
              .regex(/^\d{2}:\d{2}$/, "Select a valid end time"),
          })
          .refine(
            (shift) => {
              const [startHour, startMinute] = shift.startTime.split(":").map(Number);
              const [endHour, endMinute] = shift.endTime.split(":").map(Number);
              return isValidShiftRange(
                startHour * 60 + startMinute,
                endHour * 60 + endMinute
              );
            },
            {
              message: "Shift must be within 7:00–10:00 AM in 10-minute intervals",
              path: ["endTime"],
            }
          )
      )
      .min(1, "Select at least one working day")
      .max(6)
      .refine(
        (shifts) =>
          new Set(shifts.map((shift) => shift.weekday)).size === shifts.length,
        {
        message: "Working days must be unique",
        }
      ),
  });

export type UpdateDoctorShiftsInput = z.infer<typeof updateDoctorShiftsSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password required"),
    newPassword: z
      .string()
      .min(12, "New password must be at least 12 characters")
      .max(128),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
