import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { lockOnlineScheduling, schedulingDisabledResponse, SCHEDULING_DISABLED_MESSAGE } from "@/lib/appointments/online-scheduling";
import {
  CLINIC_CLOSE_MINUTE,
  CLINIC_OPEN_MINUTE,
  DAILY_PATIENT_CAPACITY,
  getClinicDateKey,
  getClinicDayBounds,
  getClinicWeekday,
  isClinicDateKey,
  parseAppointmentSlot,
} from "@/lib/appointments/schedule";

export const runtime = "nodejs";

const requestSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(160).optional(),
  phone: z.string().trim().min(7).max(40),
  doctorId: z.string().trim().min(1).max(100),
  scheduledAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
});

type BookingResult =
  | { success: false; error: string; status: number }
  | {
      success: true;
      appointment: {
        id: string;
        tokenNo: number;
        scheduledAt: Date;
        doctorName: string;
      };
    };

async function createBooking(
  operation: (tx: Prisma.TransactionClient) => Promise<BookingResult>
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 20_000,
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

export async function POST(request: NextRequest) {
  const configuredKey = process.env.PUBLIC_APPOINTMENT_API_KEY;
  if (!configuredKey) {
    return NextResponse.json(
      { error: "Public appointment API is not configured" },
      { status: 503 }
    );
  }
  if (request.headers.get("x-api-key") !== configuredKey) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const dateKey = data.scheduledAt.slice(0, 10);
  if (!isClinicDateKey(dateKey) || dateKey < getClinicDateKey(new Date())) {
    return NextResponse.json(
      { error: "Appointment must be today or later in Kathmandu time" },
      { status: 400 }
    );
  }

  try {
    const result = await createBooking(async (tx) => {
      if (!(await lockOnlineScheduling(tx))) {
        return { success: false, error: SCHEDULING_DISABLED_MESSAGE, status: 503 };
      }

      const weekday = getClinicWeekday(dateKey);
      if (weekday === null || weekday === 6) {
        return {
          success: false,
          error: "The clinic is closed on this day",
          status: 409,
        };
      }

      const doctor = await tx.user.findFirst({
        where: { id: data.doctorId, role: "DOCTOR", isActive: true },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          shifts: {
            select: { weekday: true, startMinute: true, endMinute: true },
          },
        },
      });
      if (!doctor) {
        return { success: false, error: "Doctor is not available", status: 404 };
      }

      const shift =
        doctor.shifts.length === 0
          ? {
              weekday,
              startMinute: CLINIC_OPEN_MINUTE,
              endMinute: CLINIC_CLOSE_MINUTE,
            }
          : doctor.shifts.find((doctorShift) => doctorShift.weekday === weekday);
      const scheduledAt =
        shift &&
        parseAppointmentSlot(
          data.scheduledAt,
          shift.startMinute,
          shift.endMinute
        );
      if (!scheduledAt || scheduledAt <= new Date()) {
        return {
          success: false,
          error: "That doctor is not scheduled for the selected time",
          status: 409,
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
          success: false,
          error: "The clinic has reached its daily appointment capacity",
          status: 409,
        };
      }

      const occupied = await tx.appointment.findFirst({
        where: {
          doctorId: doctor.id,
          scheduledAt,
          status: { notIn: ["CANCELLED", "REQUESTED"] },
        },
        select: { id: true },
      });
      if (occupied) {
        return {
          success: false,
          error: "That appointment time was just booked. Please choose another",
          status: 409,
        };
      }

      const matches = await tx.patient.findMany({
        where: {
          OR: [
            { phone: data.phone },
            ...(data.email ? [{ email: data.email.toLowerCase() }] : []),
          ],
        },
        select: { id: true },
        take: 2,
      });
      if (matches.length > 1) {
        return {
          success: false,
          error:
            "Those contact details match multiple patient records. Please call the clinic to book",
          status: 409,
        };
      }

      const patient =
        matches[0] ??
        (await tx.patient.create({
          data: {
            mrn: `WEB-${randomUUID().replaceAll("-", "").toUpperCase()}`,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email?.toLowerCase() ?? null,
            phone: data.phone,
          },
          select: { id: true },
        }));

      const lastAppointment = await tx.appointment.findFirst({
        where: {
          doctorId: doctor.id,
          scheduledAt: { gte: start, lt: end },
          tokenNo: { not: null },
        },
        orderBy: { tokenNo: "desc" },
        select: { tokenNo: true },
      });
      const tokenNo = (lastAppointment?.tokenNo ?? 0) + 1;
      const appointment = await tx.appointment.create({
        data: {
          patientId: patient.id,
          doctorId: doctor.id,
          scheduledAt,
          reason: "Website chatbot booking",
          type: "SCHEDULED",
          status: "SCHEDULED",
          tokenNo,
        },
        select: { id: true, tokenNo: true, scheduledAt: true },
      });

      return {
        success: true,
        appointment: {
          ...appointment,
          tokenNo,
          doctorName: `${doctor.firstName} ${doctor.lastName}`,
        },
      };
    });

    if (!result.success) {
      if (result.status === 503) return schedulingDisabledResponse();
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      {
        id: result.appointment.id,
        tokenNo: result.appointment.tokenNo,
        scheduledAt: result.appointment.scheduledAt.toISOString(),
        doctorName: result.appointment.doctorName,
        status: "SCHEDULED",
      },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Could not save the appointment booking" },
        { status: 409 }
      );
    }
    console.error("Public appointment booking failed", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json(
      { error: "Could not save the appointment booking" },
      { status: 500 }
    );
  }
}
