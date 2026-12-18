"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditChange } from "@/lib/audit";
import { appointmentSchema, walkInSchema } from "@/lib/validations/patient";
import {
  appointmentCancellationBody,
  sendSms,
  type SmsResult,
} from "@/lib/sms";
import {
  DAILY_PATIENT_CAPACITY,
  CLINIC_CLOSE_MINUTE,
  CLINIC_OPEN_MINUTE,
  getAppointmentSlots,
  getClinicDateKey,
  getClinicDayBounds,
  getClinicTodayBounds,
  getClinicWeekday,
  isClinicDateKey,
  parseAppointmentSlot,
} from "@/lib/appointments/schedule";
import {
  canTransitionAppointmentStatus,
  isAppointmentStatus,
} from "@/lib/appointments/status";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

async function nextToken(
  tx: Prisma.TransactionClient,
  doctorId: string,
  dateKey: string
): Promise<number> {
  const { start, end } = getClinicDayBounds(dateKey);
  const last = await tx.appointment.findFirst({
    where: {
      doctorId,
      scheduledAt: { gte: start, lt: end },
      tokenNo: { not: null },
    },
    orderBy: { tokenNo: "desc" },
  });
  return (last?.tokenNo ?? 0) + 1;
}

async function runSerializable<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034" &&
        attempt < 2
      ) {
        continue;
      }
      throw error;
    }
  }

  throw new Error("Could not complete appointment transaction");
}

export async function getAvailableAppointmentSlots(
  dateKey: string,
  doctorId: string
): Promise<ActionResult<{ slots: string[]; remaining: number }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }
  if (!isClinicDateKey(dateKey)) {
    return { success: false, error: "Invalid appointment date" };
  }

  if (!doctorId) {
    return {
      success: true,
      data: { slots: [], remaining: DAILY_PATIENT_CAPACITY },
    };
  }
  const weekday = getClinicWeekday(dateKey);
  if (weekday === null || weekday === 6) {
    return {
      success: true,
      data: { slots: [], remaining: DAILY_PATIENT_CAPACITY },
    };
  }

  const { start, end } = getClinicDayBounds(dateKey);
  const now = new Date();
  if (end <= now) {
    return {
      success: true,
      data: { slots: [], remaining: DAILY_PATIENT_CAPACITY },
    };
  }

  const [doctor, appointments] = await Promise.all([
    prisma.user.findFirst({
      where: { id: doctorId, role: "DOCTOR", isActive: true },
      select: {
        id: true,
        shifts: { select: { weekday: true, startMinute: true, endMinute: true } },
      },
    }),
    prisma.appointment.findMany({
      where: {
        scheduledAt: { gte: start, lt: end },
        status: { notIn: ["CANCELLED", "REQUESTED"] },
      },
      select: { doctorId: true, scheduledAt: true },
    }),
  ]);
  if (!doctor) return { success: false, error: "Doctor is not available" };

  const shift =
    doctor.shifts.length === 0
      ? {
          weekday,
          startMinute: CLINIC_OPEN_MINUTE,
          endMinute: CLINIC_CLOSE_MINUTE,
        }
      : doctor.shifts.find((doctorShift) => doctorShift.weekday === weekday);
  const slots = shift
    ? getAppointmentSlots(dateKey, shift.startMinute, shift.endMinute)
    : [];
  if (!slots.length) {
    return {
      success: true,
      data: {
        slots: [],
        remaining: Math.max(0, DAILY_PATIENT_CAPACITY - appointments.length),
      },
    };
  }

  const occupiedSlots = new Set(
    appointments
      .filter((appointment) => appointment.doctorId === doctorId)
      .map((appointment) => appointment.scheduledAt.getTime())
  );
  const remaining = Math.max(0, DAILY_PATIENT_CAPACITY - appointments.length);
  const availableSlots =
    remaining === 0
      ? []
      : slots.filter((slot) => {
          const scheduledAt = parseAppointmentSlot(`${dateKey}T${slot}`);
          return (
            scheduledAt !== null &&
            scheduledAt > now &&
            !occupiedSlots.has(scheduledAt.getTime())
          );
        });

  return {
    success: true,
    data: { slots: availableSlots, remaining },
  };
}

export async function createAppointment(
  raw: unknown,
  requestId?: string
): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = appointmentSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;
  const scheduledAt = parseAppointmentSlot(d.scheduledAt);
  if (!scheduledAt || scheduledAt <= new Date()) {
    return {
      success: false,
      error: "Choose an available 10-minute slot between 7:00 and 10:00 AM, Sunday through Friday",
    };
  }
  if (d.type === "WALK_IN") {
    return {
      success: false,
      error: "Use the walk-in form to add a walk-in patient",
    };
  }
  const dateKey = d.scheduledAt.slice(0, 10);

  try {
    const result = await runSerializable(async (tx) => {
      const [patient, doctor, request] = await Promise.all([
        tx.patient.findUnique({ where: { id: d.patientId }, select: { id: true } }),
        tx.user.findFirst({
          where: { id: d.doctorId, role: "DOCTOR", isActive: true },
          select: {
            id: true,
            shifts: {
              select: { weekday: true, startMinute: true, endMinute: true },
            },
          },
        }),
        requestId
          ? tx.appointment.findFirst({
              where: {
                id: requestId,
                patientId: d.patientId,
                status: "REQUESTED",
              },
              select: {
                id: true,
                patientId: true,
                doctorId: true,
                scheduledAt: true,
                reason: true,
                notes: true,
                type: true,
                tokenNo: true,
                status: true,
              },
            })
          : Promise.resolve(null),
      ]);
      if (!patient) return { success: false as const, error: "Patient not found" };
      if (!doctor) return { success: false as const, error: "Doctor is not available" };
      if (requestId && !request) {
        return {
          success: false as const,
          error: "Appointment request was already processed or could not be found",
        };
      }

      const weekday = getClinicWeekday(dateKey);
      if (weekday === null || weekday === 6) {
        return {
          success: false as const,
          error: "The clinic is closed on this day",
        };
      }
      const shift =
        doctor.shifts.length === 0
          ? {
              weekday,
              startMinute: CLINIC_OPEN_MINUTE,
              endMinute: CLINIC_CLOSE_MINUTE,
            }
          : doctor.shifts.find((doctorShift) => doctorShift.weekday === weekday);
      if (
        !shift ||
        !parseAppointmentSlot(
          d.scheduledAt,
          shift.startMinute,
          shift.endMinute
        )
      ) {
        return {
          success: false as const,
          error: "Doctor is not scheduled for that time",
        };
      }

      const { start, end } = getClinicDayBounds(dateKey);
      const dailyCount = await tx.appointment.count({
        where: {
          scheduledAt: { gte: start, lt: end },
          status: { notIn: ["CANCELLED", "REQUESTED"] },
        },
      });
      if (dailyCount >= DAILY_PATIENT_CAPACITY) {
        return {
          success: false as const,
          error: "The clinic has reached its 50-patient daily capacity",
        };
      }

      const occupied = await tx.appointment.findFirst({
        where: {
          doctorId: d.doctorId,
          scheduledAt,
          status: { notIn: ["CANCELLED", "REQUESTED"] },
        },
        select: { id: true },
      });
      if (occupied) {
        return {
          success: false as const,
          error: "That doctor’s slot was just booked. Choose another time",
        };
      }

      const tokenNo = await nextToken(tx, d.doctorId, dateKey);
      const appointment = request
        ? await tx.appointment.update({
            where: { id: request.id },
            data: {
              doctorId: d.doctorId,
              scheduledAt,
              reason: d.reason || null,
              notes: d.notes || null,
              type: d.type,
              tokenNo,
              status: "SCHEDULED",
            },
          })
        : await tx.appointment.create({
            data: {
              patientId: d.patientId,
              doctorId: d.doctorId,
              scheduledAt,
              reason: d.reason || null,
              notes: d.notes || null,
              type: d.type,
              tokenNo,
              status: "SCHEDULED",
            },
          });

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: request ? "STATUS_CHANGE" : "CREATE",
          entity: "Appointment",
          entityId: appointment.id,
          details: {
            ...auditChange(
              request
                ? {
                    patientId: request.patientId,
                    doctorId: request.doctorId,
                    scheduledAt: request.scheduledAt,
                    reason: request.reason,
                    notes: request.notes,
                    type: request.type,
                    tokenNo: request.tokenNo,
                    status: request.status,
                  }
                : null,
              {
                patientId: d.patientId,
                doctorId: d.doctorId,
                scheduledAt,
                reason: d.reason || null,
                notes: d.notes || null,
                type: d.type,
                tokenNo,
                status: "SCHEDULED",
              }
            ),
            ...(request ? { requestId: request.id } : {}),
          },
        },
      });

      return { success: true as const, data: { id: appointment.id } };
    });

    if (!result.success) return result;
    revalidatePath("/frontdesk");
    revalidatePath("/frontdesk/appointments");
    return result;
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to create appointment" };
  }
}

export async function createWalkIn(
  raw: unknown
): Promise<ActionResult<{ id: string; tokenNo: number }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = walkInSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;
  const now = new Date();
  const dateKey = getClinicDateKey(now);

  try {
    const result = await runSerializable(async (tx) => {
      const [patient, doctor] = await Promise.all([
        tx.patient.findUnique({ where: { id: d.patientId }, select: { id: true } }),
        tx.user.findFirst({
          where: { id: d.doctorId, role: "DOCTOR", isActive: true },
          select: { id: true },
        }),
      ]);
      if (!patient) return { success: false as const, error: "Patient not found" };
      if (!doctor) return { success: false as const, error: "Doctor is not available" };

      const { start, end } = getClinicDayBounds(dateKey);
      const dailyCount = await tx.appointment.count({
        where: {
          scheduledAt: { gte: start, lt: end },
          status: { notIn: ["CANCELLED", "REQUESTED"] },
        },
      });
      if (dailyCount >= DAILY_PATIENT_CAPACITY) {
        return {
          success: false as const,
          error: "The clinic has reached its 50-patient daily capacity",
        };
      }

      const tokenNo = await nextToken(tx, d.doctorId, dateKey);
      const appointment = await tx.appointment.create({
        data: {
          patientId: d.patientId,
          doctorId: d.doctorId,
          scheduledAt: now,
          reason: d.reason || null,
          type: "WALK_IN",
          tokenNo,
          status: "ARRIVED",
        },
      });

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "CREATE",
          entity: "Appointment",
          entityId: appointment.id,
          details: {
            ...auditChange(null, {
              patientId: d.patientId,
              doctorId: d.doctorId,
              scheduledAt: now,
              reason: d.reason || null,
              type: "WALK_IN",
              tokenNo,
              status: "ARRIVED",
            }),
          },
        },
      });

      return {
        success: true as const,
        data: { id: appointment.id, tokenNo },
      };
    });

    if (!result.success) return result;
    revalidatePath("/frontdesk");
    return result;
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to add walk-in" };
  }
}

export async function updateAppointmentStatus(
  id: string,
  status: string
): Promise<ActionResult<{ notification?: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }
  if (!isAppointmentStatus(status)) {
    return { success: false, error: "Invalid status" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUnique({
        where: { id },
        include: {
          patient: {
            select: { id: true, phone: true, firstName: true, lastName: true },
          },
          doctor: { select: { firstName: true, lastName: true } },
        },
      });
      if (!appointment) {
        return { success: false as const, error: "Appointment not found" };
      }
      if (
        !canTransitionAppointmentStatus(
          session.user.role,
          appointment.status,
          status
        )
      ) {
        return {
          success: false as const,
          error: "Invalid appointment status transition",
        };
      }

      const updated = await tx.appointment.updateMany({
        where: { id, status: appointment.status },
        data: { status },
      });
      if (updated.count !== 1) {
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
          entityId: id,
          details: {
            from: appointment.status,
            to: status,
            ...auditChange(
              {
                status: appointment.status,
                scheduledAt: appointment.scheduledAt,
                doctorId: appointment.doctorId,
                reason: appointment.reason,
                notes: appointment.notes,
              },
              {
                status,
                scheduledAt: appointment.scheduledAt,
                doctorId: appointment.doctorId,
                reason: appointment.reason,
                notes: appointment.notes,
              }
            ),
          },
        },
      });

      return {
        success: true as const,
        shouldNotify:
          status === "CANCELLED" && appointment.status === "SCHEDULED",
        patient: appointment.patient,
        scheduledAt: appointment.scheduledAt,
        doctor: appointment.doctor,
      };
    });
    if (!result.success) return result;

    let notification: string | undefined;
    if (result.shouldNotify) {
      if (!result.patient.phone) {
        notification = "Appointment cancelled; no patient phone is on file, so no SMS was sent.";
      } else {
        const when = new Intl.DateTimeFormat("en-NP", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Asia/Kathmandu",
        }).format(result.scheduledAt);
        const doctorName = result.doctor
          ? `Dr. ${result.doctor.firstName} ${result.doctor.lastName}`
          : "your doctor";
        let smsResult: SmsResult | undefined;
        try {
          smsResult = await sendSms({
            to: result.patient.phone,
            body: appointmentCancellationBody({
              patientName: `${result.patient.firstName} ${result.patient.lastName}`,
              doctorName,
              when,
            }),
            context: { appointmentId: id, patientId: result.patient.id },
          });
        } catch (error) {
          console.error("Could not send appointment cancellation SMS", error);
          notification =
            "Appointment cancelled; the SMS provider could not be reached.";
        }

        if (smsResult) {
          try {
            await prisma.auditLog.create({
              data: {
                userId: session.user.id,
                action: "SMS_CANCELLATION",
                entity: "Appointment",
                entityId: id,
                details: {
                  provider: smsResult.provider,
                  ok: smsResult.ok,
                  messageId: smsResult.messageId,
                  error: smsResult.error,
                },
              },
            });
          } catch (error) {
            console.error("Could not record appointment cancellation SMS", error);
            notification = smsResult.ok
              ? "Appointment cancelled; SMS was sent, but its audit record could not be saved."
              : "Appointment cancelled; SMS failed and its audit record could not be saved.";
          }

          if (!notification) {
            notification = smsResult.ok
              ? smsResult.provider === "console"
                ? "Appointment cancelled; cancellation SMS logged to the development console."
                : `Appointment cancelled; cancellation SMS sent via ${smsResult.provider}.`
              : `Appointment cancelled; cancellation SMS was not sent: ${smsResult.error || "SMS failed"}.`;
          }
        }
      }
    }

    revalidatePath("/frontdesk");
    return {
      success: true,
      data: notification ? { notification } : {},
    };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to update status" };
  }
}

export async function getTodayQueue(doctorId?: string) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)
  ) {
    return [];
  }

  const { start, end } = getClinicTodayBounds();

  return prisma.appointment.findMany({
    where: {
      scheduledAt: { gte: start, lt: end },
      status: { notIn: ["CANCELLED", "REQUESTED"] },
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
        },
      },
      doctor: {
        select: { id: true, firstName: true, lastName: true, specialty: true },
      },
    },
    orderBy: [{ tokenNo: "asc" }, { scheduledAt: "asc" }],
  });
}

export async function getAppointmentRequests() {
  const session = await auth();
  if (!session?.user || !["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return [];
  }

  return prisma.appointment.findMany({
    where: { status: "REQUESTED" },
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
    },
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
    take: 100,
  });
}

export async function getAppointmentRequest(id: string) {
  const session = await auth();
  if (!session?.user || !["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return null;
  }

  return prisma.appointment.findFirst({
    where: { id, status: "REQUESTED" },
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
    },
  });
}
