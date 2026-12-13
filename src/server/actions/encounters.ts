"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { soapSchema, orthoSchema } from "@/lib/validations/encounter";
import { getClinicTodayBounds } from "@/lib/appointments/schedule";
import { auditChange } from "@/lib/audit";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

function buildSummary(parts: {
  chiefComplaint?: string | null;
  assessment?: string | null;
  diagnoses?: string[];
  ortho?: Record<string, unknown> | null;
}) {
  const bits: string[] = [];
  if (parts.chiefComplaint) bits.push(parts.chiefComplaint);
  if (parts.assessment) bits.push(parts.assessment);
  if (parts.diagnoses?.length) bits.push(parts.diagnoses.join("; "));
  if (parts.ortho && typeof parts.ortho === "object") {
    const o = parts.ortho as Record<string, string>;
    if (o.region) bits.push(String(o.region));
    if (o.aoClassification) bits.push(`AO ${o.aoClassification}`);
  }
  return bits.filter(Boolean).join(" | ").slice(0, 500) || null;
}

/** Doctor's patients ready to see / in progress today */
export async function getDoctorQueue() {
  const session = await auth();
  if (!session?.user) return [];
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) return [];

  const doctorId =
    session.user.role === "DOCTOR" ? session.user.id : undefined;
  const { start, end } = getClinicTodayBounds();

  return prisma.appointment.findMany({
    where: {
      scheduledAt: { gte: start, lt: end },
      status: { in: ["ARRIVED", "WAITING", "WITH_DOCTOR"] },
      ...(doctorId ? { doctorId } : {}),
    },
    include: {
      patient: {
        select: {
          id: true,
          mrn: true,
          firstName: true,
          lastName: true,
          phone: true,
          allergies: true,
          chronicConditions: true,
          gender: true,
          dateOfBirth: true,
        },
      },
      doctor: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
    orderBy: [{ tokenNo: "asc" }, { scheduledAt: "asc" }],
  });
}

export async function getDoctorAppointments(page = 1) {
  const session = await auth();
  if (!session?.user || session.user.role !== "DOCTOR") {
    return { appointments: [], page: 1, totalPages: 1, total: 0 };
  }

  const pageSize = 20;
  const total = await prisma.appointment.count({
    where: { doctorId: session.user.id },
  });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(
    totalPages,
    Math.max(1, Math.floor(Number.isFinite(page) ? page : 1))
  );
  const appointments = await prisma.appointment.findMany({
    where: { doctorId: session.user.id },
    include: {
      patient: {
        select: { mrn: true, firstName: true, lastName: true },
      },
    },
    orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
    skip: (currentPage - 1) * pageSize,
    take: pageSize,
  });

  return { appointments, page: currentPage, totalPages, total };
}

export async function startEncounter(
  appointmentId: string
): Promise<ActionResult<{ encounterId: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Only doctors can start encounters" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const appt = await tx.appointment.findUnique({
        where: { id: appointmentId },
      });
      if (!appt) {
        return { success: false as const, error: "Appointment not found" };
      }
      if (
        session.user.role === "DOCTOR" &&
        appt.doctorId !== session.user.id
      ) {
        return {
          success: false as const,
          error: "This appointment is assigned to another doctor",
        };
      }

      const doctorId =
        session.user.role === "DOCTOR" ? session.user.id : appt.doctorId;
      if (!doctorId) {
        return { success: false as const, error: "Doctor required" };
      }

      if (appt.status !== "WITH_DOCTOR") {
        const changed = await tx.appointment.updateMany({
          where: { id: appointmentId, status: appt.status },
          data: { status: "WITH_DOCTOR" },
        });
        if (changed.count !== 1) {
          return {
            success: false as const,
            error: "Appointment changed; refresh and try again",
          };
        }
        await tx.auditLog.create({
          data: {
            userId: session.user.id,
            action: "STATUS_CHANGE",
            entity: "Appointment",
            entityId: appointmentId,
            details: {
              from: appt.status,
              to: "WITH_DOCTOR",
              ...auditChange(
                { status: appt.status },
                { status: "WITH_DOCTOR" }
              ),
            },
          },
        });
      }

      const existing = await tx.encounter.findFirst({
        where: {
          appointmentId,
          status: { in: ["OPEN", "WITH_DOCTOR"] },
        },
      });
      if (existing) {
        if (existing.doctorId !== doctorId) {
          return {
            success: false as const,
            error: "This encounter is assigned to another doctor",
          };
        }
        return { success: true as const, encounterId: existing.id };
      }

      const encounter = await tx.encounter.create({
        data: {
          patientId: appt.patientId,
          doctorId,
          appointmentId,
          status: "WITH_DOCTOR",
          chiefComplaint: appt.reason,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "CREATE",
          entity: "Encounter",
          entityId: encounter.id,
          details: auditChange(null, {
            patientId: encounter.patientId,
            doctorId: encounter.doctorId,
            appointmentId: encounter.appointmentId,
            status: encounter.status,
            chiefComplaint: encounter.chiefComplaint,
            startedAt: encounter.startedAt,
          }),
        },
      });
      return { success: true as const, encounterId: encounter.id };
    });
    if (!result.success) return result;

    revalidatePath("/doctor");
    revalidatePath("/frontdesk");
    return { success: true, data: { encounterId: result.encounterId } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to start encounter" };
  }
}

export async function getEncounterById(id: string) {
  const session = await auth();
  if (!session?.user || !["DOCTOR", "ADMIN"].includes(session.user.role)) {
    return null;
  }

  const encounter = await prisma.encounter.findUnique({
    where: { id },
    include: {
      patient: true,
      doctor: {
        select: { id: true, firstName: true, lastName: true, specialty: true },
      },
      labOrders: { orderBy: { orderedAt: "desc" } },
      prescriptions: { orderBy: { createdAt: "desc" } },
    },
  });
  if (
    session.user.role === "DOCTOR" &&
    encounter?.doctorId !== session.user.id
  ) {
    return null;
  }
  return encounter;
}

export async function saveSoap(raw: unknown): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = soapSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;
  const diagnoses = d.diagnoses
    ? d.diagnoses
        .split(/[,;]+/)
        .map((x) => x.trim())
        .filter(Boolean)
    : [];

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.encounter.findUnique({
        where: { id: d.encounterId },
      });
      if (!current) {
        return { success: false as const, error: "Encounter not found" };
      }
      if (
        session.user.role === "DOCTOR" &&
        current.doctorId !== session.user.id
      ) {
        return {
          success: false as const,
          error: "Not allowed to edit this encounter",
        };
      }

      const after = {
        chiefComplaint: d.chiefComplaint || null,
        subjective: d.subjective || null,
        objective: d.objective || null,
        assessment: d.assessment || null,
        plan: d.plan || null,
        diagnoses,
        summary: buildSummary({
          chiefComplaint: d.chiefComplaint || current.chiefComplaint,
          assessment: d.assessment || current.assessment,
          diagnoses: diagnoses.length ? diagnoses : current.diagnoses,
          ortho: current.orthoAssessment as Record<string, unknown> | null,
        }),
      };
      const updated = await tx.encounter.updateMany({
        where: { id: d.encounterId, updatedAt: current.updatedAt },
        data: after,
      });
      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "Encounter changed; refresh and try again",
        };
      }
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "UPDATE",
          entity: "Encounter",
          entityId: d.encounterId,
          details: {
            ...auditChange(
              {
                chiefComplaint: current.chiefComplaint,
                subjective: current.subjective,
                objective: current.objective,
                assessment: current.assessment,
                plan: current.plan,
                diagnoses: current.diagnoses,
                summary: current.summary,
              },
              after
            ),
          },
        },
      });
      return { success: true as const };
    });
    if (!result.success) return result;

    revalidatePath(`/doctor/encounter/${d.encounterId}`);
    revalidatePath("/doctor");
    return { success: true, data: null };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to save SOAP" };
  }
}

export async function saveOrtho(raw: unknown): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = orthoSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;

  try {
    const orthoAssessment = {
      region: d.region || null,
      side: d.side || null,
      injuryMechanism: d.injuryMechanism || null,
      painScale: d.painScale ?? null,
      neurovascular: d.neurovascular || null,
      rom: d.rom || null,
      specialTests: d.specialTests || null,
      imaging: d.imaging || null,
      aoClassification: d.aoClassification || null,
      notes: d.notes || null,
    };

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.encounter.findUnique({
        where: { id: d.encounterId },
      });
      if (!current) return { success: false as const, error: "Not found" };
      if (
        session.user.role === "DOCTOR" &&
        current.doctorId !== session.user.id
      ) {
        return {
          success: false as const,
          error: "Not allowed to edit this encounter",
        };
      }

      const after = {
        orthoAssessment,
        summary: buildSummary({
          chiefComplaint: current.chiefComplaint,
          assessment: current.assessment,
          diagnoses: current.diagnoses,
          ortho: orthoAssessment,
        }),
      };
      const updated = await tx.encounter.updateMany({
        where: { id: d.encounterId, updatedAt: current.updatedAt },
        data: after,
      });
      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "Encounter changed; refresh and try again",
        };
      }
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "UPDATE",
          entity: "Encounter",
          entityId: d.encounterId,
          details: auditChange(
            {
              orthoAssessment: current.orthoAssessment,
              summary: current.summary,
            },
            after
          ),
        },
      });
      return { success: true as const };
    });
    if (!result.success) return result;

    revalidatePath(`/doctor/encounter/${d.encounterId}`);
    return { success: true, data: null };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to save ortho assessment" };
  }
}

export async function completeEncounter(
  encounterId: string
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.encounter.findUnique({
        where: { id: encounterId },
      });
      if (!current) {
        return { success: false as const, error: "Encounter not found" };
      }
      if (
        session.user.role === "DOCTOR" &&
        current.doctorId !== session.user.id
      ) {
        return {
          success: false as const,
          error: "Not allowed to complete this encounter",
        };
      }

      const completedAt = new Date();
      const after = { status: "COMPLETED", completedAt };
      const updated = await tx.encounter.updateMany({
        where: { id: encounterId, updatedAt: current.updatedAt },
        data: after,
      });
      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "Encounter changed; refresh and try again",
        };
      }
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "STATUS_CHANGE",
          entity: "Encounter",
          entityId: encounterId,
          details: auditChange(
            { status: current.status, completedAt: current.completedAt },
            after
          ),
        },
      });

      if (current.appointmentId) {
        const appointment = await tx.appointment.findUnique({
          where: { id: current.appointmentId },
          select: { id: true, status: true },
        });
        if (appointment && appointment.status !== "COMPLETED") {
          await tx.appointment.update({
            where: { id: appointment.id },
            data: { status: "COMPLETED" },
          });
          await tx.auditLog.create({
            data: {
              userId: session.user.id,
              action: "STATUS_CHANGE",
              entity: "Appointment",
              entityId: appointment.id,
              details: auditChange(
                { status: appointment.status },
                { status: "COMPLETED" }
              ),
            },
          });
        }
      }
      return { success: true as const };
    });
    if (!result.success) return result;

    revalidatePath("/doctor");
    revalidatePath("/frontdesk");
    revalidatePath(`/doctor/encounter/${encounterId}`);
    return { success: true, data: null };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to complete encounter" };
  }
}

/** Text similarity on clinical summary for case matching */
export async function findSimilarCases(encounterId: string) {
  const session = await auth();
  if (!session?.user) return [];

  const current = await prisma.encounter.findUnique({
    where: { id: encounterId },
  });
  if (!current) return [];

  const query =
    current.summary ||
    [current.chiefComplaint, current.assessment, ...(current.diagnoses || [])]
      .filter(Boolean)
      .join(" ");

  if (!query.trim()) return [];

  // Extract meaningful tokens (length > 3)
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((t) => t.length > 3)
    .slice(0, 8);

  if (tokens.length === 0) return [];

  const candidates = await prisma.encounter.findMany({
    where: {
      id: { not: encounterId },
      patientId: { not: current.patientId },
      status: "COMPLETED",
      OR: tokens.map((t) => ({
        summary: { contains: t, mode: "insensitive" as const },
      })),
    },
    include: {
      patient: {
        select: { mrn: true, firstName: true, lastName: true },
      },
      doctor: {
        select: { firstName: true, lastName: true },
      },
    },
    orderBy: { completedAt: "desc" },
    take: 20,
  });

  // Rank by token hit count
  const ranked = candidates
    .map((c) => {
      const text = (c.summary || "").toLowerCase();
      const score = tokens.filter((t) => text.includes(t)).length;
      return { ...c, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return ranked;
}

export async function getOpenEncountersForDoctor() {
  const session = await auth();
  if (!session?.user) return [];
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) return [];

  const doctorId =
    session.user.role === "DOCTOR" ? session.user.id : undefined;

  return prisma.encounter.findMany({
    where: {
      status: { in: ["OPEN", "WITH_DOCTOR"] },
      ...(doctorId ? { doctorId } : {}),
    },
    include: {
      patient: {
        select: {
          id: true,
          mrn: true,
          firstName: true,
          lastName: true,
          allergies: true,
        },
      },
    },
    orderBy: { startedAt: "desc" },
    take: 20,
  });
}
