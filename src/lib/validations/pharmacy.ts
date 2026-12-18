import { z } from "zod";

const prescriptionDetailsSchema = z.object({
  inventoryItemId: z.string().optional().or(z.literal("")),
  medication: z.string().min(1).max(200),
  dosage: z.string().min(1).max(100),
  frequency: z.string().min(1).max(100),
  duration: z.string().max(50).optional().or(z.literal("")),
  quantity: z.coerce.number().int().min(1),
  instructions: z.string().max(500).optional().or(z.literal("")),
});

export const prescriptionSchema = prescriptionDetailsSchema.extend({
  encounterId: z.string().min(1),
  patientId: z.string().min(1),
});

export type PrescriptionInput = z.infer<typeof prescriptionSchema>;

export const prescriptionTemplateSchema = prescriptionDetailsSchema.extend({
  name: z.string().trim().min(1, "Template name is required").max(80),
});

export const inventoryItemSchema = z.object({
  name: z.string().min(1).max(200),
  genericName: z.string().max(200).optional().or(z.literal("")),
  sku: z.string().max(50).optional().or(z.literal("")),
  unit: z.string().max(30).default("tablet"),
  reorderLevel: z.coerce.number().min(0).default(10),
});

export const inventoryBatchSchema = z.object({
  itemId: z.string().min(1),
  batchNo: z.string().min(1).max(50),
  quantity: z.coerce.number().min(1),
  expiryDate: z.string().optional().or(z.literal("")),
  costPrice: z.coerce.number().min(0).optional(),
  sellingPrice: z.coerce.number().min(0).optional(),
});
