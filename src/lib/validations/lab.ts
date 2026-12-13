import { z } from "zod";

export const labOrderSchema = z.object({
  encounterId: z.string().min(1),
  patientId: z.string().min(1),
  testName: z.string().min(1).max(200),
  testCode: z.string().max(50).optional().or(z.literal("")),
});

export const labResultSchema = z.object({
  orderId: z.string().min(1),
  result: z.string().min(1).max(2000),
  resultUnit: z.string().max(50).optional().or(z.literal("")),
  referenceRange: z.string().max(100).optional().or(z.literal("")),
});

export const labStatusSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum([
    "ORDERED",
    "SAMPLE_COLLECTED",
    "IN_PROGRESS",
    "COMPLETED",
    "CANCELLED",
  ]),
});

export const COMMON_LAB_TESTS = [
  { name: "Complete Blood Count (CBC)", code: "CBC" },
  { name: "ESR", code: "ESR" },
  { name: "CRP (Quantitative)", code: "CRP" },
  { name: "Serum Vitamin D (25-OH)", code: "VITD" },
  { name: "Rheumatoid Factor (RF)", code: "RF" },
  { name: "Uric Acid", code: "UA" },
  { name: "PT / INR", code: "PTINR" },
  { name: "X-Ray (specify region)", code: "XRAY" },
  { name: "Other", code: "OTHER" },
] as const;
