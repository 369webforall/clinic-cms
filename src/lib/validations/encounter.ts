import { z } from "zod";

export const soapSchema = z.object({
  encounterId: z.string().min(1),
  chiefComplaint: z.string().max(500).optional().or(z.literal("")),
  subjective: z.string().max(5000).optional().or(z.literal("")),
  objective: z.string().max(5000).optional().or(z.literal("")),
  assessment: z.string().max(5000).optional().or(z.literal("")),
  plan: z.string().max(5000).optional().or(z.literal("")),
  diagnoses: z.string().optional().default(""), // comma-separated
});

export type SoapInput = z.infer<typeof soapSchema>;

export const orthoSchema = z.object({
  encounterId: z.string().min(1),
  region: z.string().max(100).optional().or(z.literal("")),
  side: z.enum(["LEFT", "RIGHT", "BILATERAL", "NA"]).optional().or(z.literal("")),
  injuryMechanism: z.string().max(500).optional().or(z.literal("")),
  painScale: z.coerce.number().min(0).max(10).optional().or(z.nan()).transform((v) => (Number.isNaN(v) ? undefined : v)),
  neurovascular: z.string().max(500).optional().or(z.literal("")),
  rom: z.string().max(500).optional().or(z.literal("")),
  specialTests: z.string().max(500).optional().or(z.literal("")),
  imaging: z.string().max(500).optional().or(z.literal("")),
  aoClassification: z.string().max(50).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export type OrthoInput = z.infer<typeof orthoSchema>;
