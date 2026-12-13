import { z } from "zod";

export const patientSchema = z.object({
  firstName: z.string().min(1, "First name required").max(100),
  lastName: z.string().min(1, "Last name required").max(100),
  phone: z.string().min(7, "Phone required").max(20),
  email: z.string().email().optional().or(z.literal("")),
  dateOfBirth: z.string().optional().or(z.literal("")),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional().or(z.literal("")),
  address: z.string().max(500).optional().or(z.literal("")),
  bloodGroup: z.string().max(10).optional().or(z.literal("")),
  allergies: z.string().optional().default(""), // comma-separated in form
  chronicConditions: z.string().optional().default(""),
  emergencyName: z.string().max(100).optional().or(z.literal("")),
  emergencyPhone: z.string().max(20).optional().or(z.literal("")),
  insuranceProvider: z.string().max(100).optional().or(z.literal("")),
  insuranceNumber: z.string().max(50).optional().or(z.literal("")),
  notes: z.string().max(1000).optional().or(z.literal("")),
});

export type PatientInput = z.infer<typeof patientSchema>;

export const appointmentSchema = z.object({
  patientId: z.string().min(1, "Patient required"),
  doctorId: z.string().min(1, "Doctor required"),
  scheduledAt: z.string().min(1, "Date/time required"),
  reason: z.string().max(300).optional().or(z.literal("")),
  notes: z.string().max(2500).optional().or(z.literal("")),
  type: z.enum(["SCHEDULED", "WALK_IN", "FOLLOW_UP"]).default("SCHEDULED"),
});

export type AppointmentInput = z.infer<typeof appointmentSchema>;

export const walkInSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  reason: z.string().max(300).optional().or(z.literal("")),
});

export type WalkInInput = z.infer<typeof walkInSchema>;
