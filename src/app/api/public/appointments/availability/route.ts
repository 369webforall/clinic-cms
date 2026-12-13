import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { schedulingDisabledResponse } from "@/lib/appointments/online-scheduling";
import {
  CLINIC_CLOSE_MINUTE,
  CLINIC_OPEN_MINUTE,
  DAILY_PATIENT_CAPACITY,
  getAppointmentSlots,
  getClinicDateKey,
  getClinicDayBounds,
  getClinicWeekday,
  isClinicDateKey,
  parseAppointmentSlot,
} from "@/lib/appointments/schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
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

  const dateKey = request.nextUrl.searchParams.get("date") ?? "";
  const doctorId = request.nextUrl.searchParams.get("doctorId");
  if (!isClinicDateKey(dateKey) || dateKey < getClinicDateKey(new Date())) {
    return NextResponse.json(
      { error: "Date must be today or later in Kathmandu time" },
      { status: 400 }
    );
  }

  const weekday = getClinicWeekday(dateKey);
  if (weekday === null) {
    return NextResponse.json({ error: "Invalid appointment date" }, { status: 400 });
  }

  try {
    const setting = await prisma.onlineSchedulingSetting.findUnique({ where: { id: 1 } });
    if (!setting) throw new Error("Online scheduling setting is missing");
    if (!setting.enabled) return schedulingDisabledResponse();

    const { start, end } = getClinicDayBounds(dateKey);
    const now = new Date();
    const [doctors, appointments] = await Promise.all([
      prisma.user.findMany({
        where: {
          role: "DOCTOR",
          isActive: true,
          ...(doctorId ? { id: doctorId } : {}),
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          specialty: true,
          shifts: {
            select: { weekday: true, startMinute: true, endMinute: true },
          },
        },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      }),
      prisma.appointment.findMany({
        where: {
          scheduledAt: { gte: start, lt: end },
          status: { notIn: ["CANCELLED", "REQUESTED"] },
        },
        select: { doctorId: true, scheduledAt: true },
      }),
    ]);

    if (doctorId && !doctors.length) {
      return NextResponse.json(
        { error: "Doctor is not available" },
        { status: 404 }
      );
    }

    const remaining = Math.max(0, DAILY_PATIENT_CAPACITY - appointments.length);
    const results = doctors.map((doctor) => {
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
      const occupied = new Set(
        appointments
          .filter((appointment) => appointment.doctorId === doctor.id)
          .map((appointment) => appointment.scheduledAt.getTime())
      );

      return {
        doctorId: doctor.id,
        doctorName: `${doctor.firstName} ${doctor.lastName}`,
        specialty: doctor.specialty,
        slots:
          end <= now || remaining === 0
            ? []
            : slots.filter((slot) => {
                const scheduledAt = parseAppointmentSlot(`${dateKey}T${slot}`);
                return (
                  scheduledAt !== null &&
                  scheduledAt > now &&
                  !occupied.has(scheduledAt.getTime())
                );
              }),
      };
    });

    return NextResponse.json({
      date: dateKey,
      timeZone: "Asia/Kathmandu",
      remainingClinicCapacity: remaining,
      doctors: results,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Public appointment availability lookup failed", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json(
      { error: "Could not load appointment availability" },
      { status: 500 }
    );
  }
}
