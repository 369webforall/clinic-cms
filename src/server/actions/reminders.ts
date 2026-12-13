"use server";

import { revalidatePath } from "next/cache";
import { addHours } from "date-fns";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  sendSms,
  appointmentConfirmationBody,
  appointmentReminderBody,
} from "@/lib/sms";
import { formatDateTime } from "@/lib/utils";
import { getClinicTodayBounds } from "@/lib/appointments/schedule";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function sendAppointmentConfirmation(
  appointmentId: string
): Promise<
  ActionResult<{ provider: string; messageId?: string; warning?: string }>
> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const appt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patient: { select: { id: true, firstName: true, lastName: true, phone: true } },
      doctor: { select: { firstName: true, lastName: true } },
    },
  });
  if (!appt) return { success: false, error: "Appointment not found" };
  if (appt.status !== "SCHEDULED") {
    return { success: false, error: "Only scheduled appointments can be confirmed" };
  }
  if (!appt.patient.phone) {
    return { success: false, error: "Patient has no phone number" };
  }

  const when = new Intl.DateTimeFormat("en-NP", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kathmandu",
  }).format(appt.scheduledAt);
  const doctorName = appt.doctor
    ? `Dr. ${appt.doctor.firstName} ${appt.doctor.lastName}`
    : "your doctor";
  const result = await sendSms({
    to: appt.patient.phone,
    body: appointmentConfirmationBody({
      patientName: `${appt.patient.firstName} ${appt.patient.lastName}`,
      doctorName,
      when,
    }),
    context: { appointmentId, patientId: appt.patientId },
  });

  try {
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "SMS_CONFIRMATION",
        entity: "Appointment",
        entityId: appointmentId,
        details: {
          provider: result.provider,
          ok: result.ok,
          messageId: result.messageId,
          error: result.error,
        },
      },
    });
  } catch (error) {
    console.error("Could not record appointment confirmation SMS", error);
    if (result.ok) {
      return {
        success: true,
        data: {
          provider: result.provider,
          messageId: result.messageId,
          warning: "SMS sent but its audit record could not be saved",
        },
      };
    }
    return {
      success: false,
      error: "SMS failed and its audit record could not be saved",
    };
  }

  if (!result.ok) {
    return { success: false, error: result.error || "SMS failed" };
  }

  revalidatePath("/frontdesk");
  return {
    success: true,
    data: { provider: result.provider, messageId: result.messageId },
  };
}

export async function sendAppointmentReminder(
  appointmentId: string
): Promise<ActionResult<{ messageId?: string; provider: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const appt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patient: true,
      doctor: { select: { firstName: true, lastName: true } },
    },
  });
  if (!appt) return { success: false, error: "Appointment not found" };
  if (!appt.patient.phone) {
    return { success: false, error: "Patient has no phone number" };
  }

  const doctorName = appt.doctor
    ? `Dr. ${appt.doctor.firstName} ${appt.doctor.lastName}`
    : "your doctor";

  const body = appointmentReminderBody({
    patientName: `${appt.patient.firstName} ${appt.patient.lastName}`,
    doctorName,
    when: formatDateTime(appt.scheduledAt),
  });

  const result = await sendSms({
    to: appt.patient.phone,
    body,
    context: { appointmentId, patientId: appt.patientId },
  });

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: "SMS_REMINDER",
      entity: "Appointment",
      entityId: appointmentId,
      details: {
        provider: result.provider,
        ok: result.ok,
        messageId: result.messageId,
        error: result.error,
      },
    },
  });

  if (!result.ok) {
    return { success: false, error: result.error || "SMS failed" };
  }

  revalidatePath("/frontdesk");
  return {
    success: true,
    data: { messageId: result.messageId, provider: result.provider },
  };
}

/** Send reminders for appointments in the next ~24h that are still SCHEDULED */
export async function sendUpcomingRemindersBatch(): Promise<
  ActionResult<{ sent: number; failed: number; skipped: number }>
> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const now = new Date();
  const until = addHours(now, 24);

  const appts = await prisma.appointment.findMany({
    where: {
      status: "SCHEDULED",
      scheduledAt: { gte: now, lte: until },
    },
    include: {
      patient: true,
      doctor: { select: { firstName: true, lastName: true } },
    },
    take: 50,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const appt of appts) {
    if (!appt.patient.phone) {
      skipped++;
      continue;
    }
    const doctorName = appt.doctor
      ? `Dr. ${appt.doctor.firstName} ${appt.doctor.lastName}`
      : "your doctor";
    const body = appointmentReminderBody({
      patientName: `${appt.patient.firstName} ${appt.patient.lastName}`,
      doctorName,
      when: formatDateTime(appt.scheduledAt),
    });
    const result = await sendSms({
      to: appt.patient.phone,
      body,
      context: { appointmentId: appt.id },
    });
    if (result.ok) sent++;
    else failed++;
  }

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: "SMS_REMINDER_BATCH",
      entity: "Appointment",
      details: { sent, failed, skipped },
    },
  });

  return { success: true, data: { sent, failed, skipped } };
}

export async function listTodaysScheduledWithPhone() {
  const session = await auth();
  if (!session?.user) return [];

  const { start, end } = getClinicTodayBounds();

  return prisma.appointment.findMany({
    where: {
      scheduledAt: { gte: start, lt: end },
      status: { in: ["SCHEDULED", "ARRIVED", "WAITING"] },
      patient: { phone: { not: null } },
    },
    include: {
      patient: {
        select: {
          firstName: true,
          lastName: true,
          phone: true,
          mrn: true,
        },
      },
      doctor: { select: { firstName: true, lastName: true } },
    },
    orderBy: { scheduledAt: "asc" },
  });
}
