import { z } from "zod";

export const lineItemSchema = z.object({
  description: z.string().min(1).max(300),
  category: z.enum(["CONSULTATION", "LAB", "PHARMACY", "PROCEDURE", "OTHER"]),
  qty: z.coerce.number().min(1).default(1),
  unitPrice: z.coerce.number().min(0),
});

export const createInvoiceSchema = z.object({
  patientId: z.string().min(1, "Patient required"),
  encounterId: z.string().optional().or(z.literal("")),
  notes: z.string().max(1000).optional().or(z.literal("")),
  claimCodes: z.string().optional().default(""),
  items: z.array(lineItemSchema).min(1, "Add at least one line item"),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const recordPaymentSchema = z.object({
  invoiceId: z.string().min(1),
  amount: z.coerce.number().positive("Amount must be positive"),
  method: z.enum(["CASH", "CARD", "UPI", "INSURANCE", "OTHER"]),
  reference: z.string().max(100).optional().or(z.literal("")),
  notes: z.string().max(500).optional().or(z.literal("")),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const FEE_CATALOG = [
  { description: "Orthopedic consultation", category: "CONSULTATION" as const, unitPrice: 800 },
  { description: "General physician consultation", category: "CONSULTATION" as const, unitPrice: 500 },
  { description: "Follow-up visit", category: "CONSULTATION" as const, unitPrice: 400 },
  { description: "CBC", category: "LAB" as const, unitPrice: 350 },
  { description: "ESR", category: "LAB" as const, unitPrice: 150 },
  { description: "CRP (Quantitative)", category: "LAB" as const, unitPrice: 450 },
  { description: "Serum Vitamin D (25-OH)", category: "LAB" as const, unitPrice: 1200 },
  { description: "X-Ray single region", category: "LAB" as const, unitPrice: 600 },
  { description: "Cast application", category: "PROCEDURE" as const, unitPrice: 1500 },
  { description: "Joint injection", category: "PROCEDURE" as const, unitPrice: 2500 },
] as const;
