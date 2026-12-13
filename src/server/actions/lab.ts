"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditChange } from "@/lib/audit";
import {
  labOrderSchema,
  labResultSchema,
  labStatusSchema,
} from "@/lib/validations/lab";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

function sampleId() {
  return `LAB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export async function orderLabTest(
  raw: unknown
): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["DOCTOR", "ADMIN", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = labOrderSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;

  try {
    const encounter = await prisma.encounter.findUnique({
      where: { id: d.encounterId },
      select: { patientId: true, doctorId: true },
    });
    if (!encounter) return { success: false, error: "Encounter not found" };
    if (encounter.patientId !== d.patientId) {
      return {
        success: false,
        error: "The patient does not match the selected encounter",
      };
    }
    if (
      session.user.role === "DOCTOR" &&
      encounter.doctorId !== session.user.id
    ) {
      return { success: false, error: "Not allowed to order for this encounter" };
    }

    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.labOrder.create({
        data: {
          encounterId: d.encounterId,
          patientId: d.patientId,
          testName: d.testName,
          testCode: d.testCode || null,
          sampleId: sampleId(),
          status: "ORDERED",
        },
      });
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "CREATE",
          entity: "LabOrder",
          entityId: created.id,
          details: auditChange(null, {
            encounterId: created.encounterId,
            patientId: created.patientId,
            testName: created.testName,
            testCode: created.testCode,
            sampleId: created.sampleId,
            status: created.status,
            orderedAt: created.orderedAt,
          }),
        },
      });
      return created;
    });
    revalidatePath("/lab");
    revalidatePath(`/doctor/encounter/${d.encounterId}`);
    return { success: true, data: { id: order.id } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to order test" };
  }
}

export async function getLabQueue(statusFilter?: string) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "LAB_TECH", "DOCTOR"].includes(session.user.role)
  ) {
    return [];
  }

  const where: Prisma.LabOrderWhereInput = {
    ...(statusFilter && statusFilter !== "ALL"
      ? { status: statusFilter }
      : { status: { not: "CANCELLED" } }),
    ...(session.user.role === "DOCTOR"
      ? { encounter: { doctorId: session.user.id } }
      : {}),
  };

  return prisma.labOrder.findMany({
    where,
    include: {
      patient: {
        select: {
          id: true,
          mrn: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      },
      encounter: {
        select: {
          id: true,
          chiefComplaint: true,
          doctor: { select: { firstName: true, lastName: true } },
        },
      },
    },
    orderBy: [{ status: "asc" }, { orderedAt: "desc" }],
    take: 100,
  });
}

export async function updateLabStatus(raw: unknown): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["LAB_TECH", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = labStatusSchema.safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid status" };
  if (parsed.data.status === "COMPLETED") {
    return {
      success: false,
      error: "Enter a result to complete a lab order",
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.labOrder.findUnique({
        where: { id: parsed.data.orderId },
      });
      if (!current) {
        return { success: false as const, error: "Lab order not found" };
      }
      const updated = await tx.labOrder.updateMany({
        where: { id: current.id, updatedAt: current.updatedAt },
        data: { status: parsed.data.status },
      });
      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "Lab order changed; refresh and try again",
        };
      }
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "STATUS_CHANGE",
          entity: "LabOrder",
          entityId: current.id,
          details: auditChange(
            {
              status: current.status,
              result: current.result,
              resultUnit: current.resultUnit,
              referenceRange: current.referenceRange,
              completedAt: current.completedAt,
            },
            {
              status: parsed.data.status,
              result: current.result,
              resultUnit: current.resultUnit,
              referenceRange: current.referenceRange,
              completedAt: current.completedAt,
            }
          ),
        },
      });
      return { success: true as const };
    });
    if (!result.success) return result;
    revalidatePath("/lab");
    return { success: true, data: null };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to update" };
  }
}

export async function enterLabResult(raw: unknown): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["LAB_TECH", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Only lab staff can enter results" };
  }

  const parsed = labResultSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.labOrder.findUnique({
        where: { id: d.orderId },
        include: {
          patient: { select: { firstName: true, lastName: true } },
          encounter: { select: { id: true, doctorId: true } },
        },
      });
      if (!order) return { success: false as const, error: "Lab order not found" };

      const completedAt = new Date();
      const updated = await tx.labOrder.update({
        where: { id: d.orderId },
        data: {
          result: d.result,
          resultUnit: d.resultUnit || null,
          referenceRange: d.referenceRange || null,
          status: "COMPLETED",
          completedAt,
        },
      });

      if (order.status !== "COMPLETED") {
        await tx.notification.create({
          data: {
            userId: order.encounter.doctorId,
            type: "LAB_RESULT_READY",
            title: "Lab result ready",
            message: `${order.testName} result is ready for ${order.patient.firstName} ${order.patient.lastName}.`,
            href: `/doctor/encounter/${order.encounter.id}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "LAB_RESULT",
          entity: "LabOrder",
          entityId: updated.id,
          details: {
            encounterId: order.encounter.id,
            ...auditChange(
              {
                result: order.result,
                resultUnit: order.resultUnit,
                referenceRange: order.referenceRange,
                status: order.status,
                completedAt: order.completedAt,
              },
              {
                result: updated.result,
                resultUnit: updated.resultUnit,
                referenceRange: updated.referenceRange,
                status: updated.status,
                completedAt: updated.completedAt,
              }
            ),
          },
        },
      });

      return { success: true as const, encounterId: order.encounter.id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!result.success) return result;

    revalidatePath("/lab");
    revalidatePath("/doctor");
    revalidatePath(`/doctor/encounter/${result.encounterId}`);
    return { success: true, data: null };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to save result" };
  }
}

export async function getLabsForEncounter(encounterId: string) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "DOCTOR", "LAB_TECH"].includes(session.user.role)
  ) {
    return [];
  }
  return prisma.labOrder.findMany({
    where: {
      encounterId,
      ...(session.user.role === "DOCTOR"
        ? { encounter: { doctorId: session.user.id } }
        : {}),
    },
    orderBy: { orderedAt: "desc" },
  });
}

export async function getDoctorNotifications() {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "DOCTOR"].includes(session.user.role)
  ) {
    return [];
  }
  return prisma.notification.findMany({
    where: {
      userId: session.user.id,
      ...(session.user.role === "DOCTOR"
        ? { type: "LAB_RESULT_READY" }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
}

export async function getDoctorLabOrders() {
  const session = await auth();
  if (!session?.user || !["ADMIN", "DOCTOR"].includes(session.user.role)) {
    return [];
  }
  return prisma.labOrder.findMany({
    where: {
      encounter: { doctorId: session.user.id },
      status: { not: "CANCELLED" },
    },
    include: {
      patient: {
        select: { mrn: true, firstName: true, lastName: true },
      },
      encounter: { select: { id: true } },
    },
    orderBy: { orderedAt: "desc" },
    take: 30,
  });
}

export async function getLabReportForPrint(id: string) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "LAB_TECH", "DOCTOR"].includes(session.user.role)
  ) {
    return null;
  }
  return prisma.labOrder.findFirst({
    where: {
      id,
      status: "COMPLETED",
      ...(session.user.role === "DOCTOR"
        ? { encounter: { doctorId: session.user.id } }
        : {}),
    },
    include: {
      patient: true,
      encounter: {
        include: { doctor: { select: { firstName: true, lastName: true } } },
      },
    },
  });
}

export async function markDoctorNotificationRead(
  notificationId: string
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || !["ADMIN", "DOCTOR"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }
  try {
    const updated = await prisma.notification.updateMany({
      where: {
        id: notificationId,
        userId: session.user.id,
        ...(session.user.role === "DOCTOR"
          ? { type: "LAB_RESULT_READY" }
          : {}),
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    if (updated.count === 0) {
      return {
        success: false,
        error: "Notification not found or already read",
      };
    }
    revalidatePath("/doctor");
    return { success: true, data: null };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to mark notification as read" };
  }
}
