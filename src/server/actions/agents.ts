"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { auditChange } from "@/lib/audit";
import { getClinicTodayBounds } from "@/lib/appointments/schedule";
import {
  runTriageAgent,
  runCdsAgent,
  runCodingAgent,
  runFollowUpAgent,
  type TriageResult,
  type CdsResult,
  type CodingSuggestion,
  type FollowUpSuggestion,
} from "@/lib/agents/engines";
import { z } from "zod";

async function requireUser() {
  const session = await auth();
  if (!session?.user) return null;
  return session.user;
}

export async function triageSymptoms(raw: {
  chiefComplaint?: string;
  notes?: string;
  reason?: string;
}): Promise<TriageResult | null> {
  const user = await requireUser();
  if (!user) return null;
  const result = runTriageAgent(raw);
  try {
    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: "AGENT_TRIAGE",
        entity: "Triage",
        details: { level: result.level, score: result.score },
      },
    });
  } catch {
    /* non-blocking */
  }
  return result;
}

export async function runClinicalDecisionSupport(raw: {
  patientId?: string;
  encounterId?: string;
  medications?: string[];
  clinicalNotes?: string;
}): Promise<CdsResult | null> {
  const user = await requireUser();
  if (!user) return null;

  let allergies: string[] = [];
  let chronicConditions: string[] = [];
  let medications = raw.medications ?? [];
  let clinicalNotes = raw.clinicalNotes ?? "";

  if (raw.patientId) {
    const patient = await prisma.patient.findUnique({ where: { id: raw.patientId } });
    if (patient) {
      allergies = patient.allergies;
      chronicConditions = patient.chronicConditions;
    }
  }

  if (raw.encounterId) {
    const enc = await prisma.encounter.findUnique({
      where: { id: raw.encounterId },
      include: { prescriptions: true, patient: true },
    });
    if (enc) {
      allergies = enc.patient.allergies;
      chronicConditions = enc.patient.chronicConditions;
      clinicalNotes = [
        clinicalNotes,
        enc.subjective,
        enc.objective,
        enc.assessment,
        enc.plan,
      ]
        .filter(Boolean)
        .join("\n");
      if (!medications.length) {
        medications = enc.prescriptions.map((p) => `${p.medication} ${p.dosage}`.trim());
      }
    }
  }

  const result = runCdsAgent({ allergies, chronicConditions, medications, clinicalNotes });
  try {
    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: "AGENT_CDS",
        entity: "Encounter",
        entityId: raw.encounterId,
        details: { alertCount: result.alerts.length, safe: result.safe },
      },
    });
  } catch {
    /* non-blocking */
  }
  return result;
}

export async function suggestMedicalCodes(raw: {
  encounterId?: string;
  text?: string;
}): Promise<CodingSuggestion | null> {
  const user = await requireUser();
  if (!user) return null;

  if (raw.encounterId) {
    const enc = await prisma.encounter.findUnique({ where: { id: raw.encounterId } });
    if (!enc) return runCodingAgent({ assessment: raw.text });
    const ortho =
      enc.orthoAssessment && typeof enc.orthoAssessment === "object"
        ? JSON.stringify(enc.orthoAssessment)
        : undefined;
    return runCodingAgent({
      chiefComplaint: enc.chiefComplaint,
      subjective: enc.subjective,
      objective: enc.objective,
      assessment: enc.assessment,
      plan: enc.plan,
      diagnoses: enc.diagnoses,
      orthoSummary: ortho,
    });
  }
  return runCodingAgent({ assessment: raw.text });
}

export async function suggestFollowUp(
  encounterId: string
): Promise<FollowUpSuggestion | null> {
  const user = await requireUser();
  if (!user) return null;

  const enc = await prisma.encounter.findUnique({
    where: { id: encounterId },
    include: { labOrders: true },
  });
  if (!enc) return null;

  return runFollowUpAgent({
    assessment: enc.assessment,
    plan: enc.plan,
    diagnoses: enc.diagnoses,
    completedAt: enc.completedAt ?? enc.startedAt,
    pendingLabs: enc.labOrders,
  });
}

export async function applyCodingSuggestions(raw: {
  encounterId: string;
  codes: string[];
}): Promise<{ success: boolean; error?: string }> {
  const user = await requireUser();
  if (!user) return { success: false, error: "Unauthorized" };
  if (!["DOCTOR", "ADMIN"].includes(user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const schema = z.object({
    encounterId: z.string().min(1),
    codes: z.array(z.string()).min(1),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid input" };

  try {
    const result = await prisma.$transaction(async (tx) => {
      const enc = await tx.encounter.findUnique({
        where: { id: parsed.data.encounterId },
      });
      if (!enc) return { success: false as const, error: "Encounter not found" };
      if (user.role === "DOCTOR" && enc.doctorId !== user.id) {
        return { success: false as const, error: "Not allowed" };
      }

      const diagnoses = [...new Set([...enc.diagnoses, ...parsed.data.codes])];
      const updated = await tx.encounter.updateMany({
        where: { id: enc.id, updatedAt: enc.updatedAt },
        data: { diagnoses },
      });
      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "Encounter changed; refresh and try again",
        };
      }
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "Encounter",
          entityId: enc.id,
          details: auditChange(
            { diagnoses: enc.diagnoses },
            { diagnoses }
          ),
        },
      });
      return { success: true as const, encounterId: enc.id };
    });
    if (!result.success) return result;
    revalidatePath("/doctor");
    revalidatePath(`/doctor/encounter/${result.encounterId}`);
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: "Failed to apply codes" };
  }
}

export async function triageTodaysAppointments() {
  const user = await requireUser();
  if (!user) return [];

  const { start, end } = getClinicTodayBounds();

  const appts = await prisma.appointment.findMany({
    where: {
      scheduledAt: { gte: start, lt: end },
      status: { in: ["SCHEDULED", "ARRIVED", "WAITING", "VITALS_TAKEN"] },
    },
    include: {
      patient: {
        select: { firstName: true, lastName: true, mrn: true },
      },
    },
    orderBy: { scheduledAt: "asc" },
    take: 40,
  });

  return appts.map((a) => ({
    appointmentId: a.id,
    scheduledAt: a.scheduledAt,
    reason: a.reason,
    status: a.status,
    patient: a.patient,
    triage: runTriageAgent({ chiefComplaint: a.reason, notes: a.notes }),
  }));
}
