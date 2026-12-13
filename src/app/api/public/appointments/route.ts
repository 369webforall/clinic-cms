import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { lockOnlineScheduling, schedulingDisabledResponse } from "@/lib/appointments/online-scheduling";
import {
  getClinicDateKey,
  getClinicDayBounds,
  isClinicDateKey,
} from "@/lib/appointments/schedule";

export const runtime = "nodejs";

const requestSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(7).max(40),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  specialty: z.string().trim().min(1).max(80),
  physician: z.string().trim().max(120).optional(),
  message: z.string().trim().min(10).max(2000),
  isNewPatient: z.boolean(),
});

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

  const dateKey = parsed.data.preferredDate;
  if (!isClinicDateKey(dateKey) || dateKey < getClinicDateKey(new Date())) {
    return NextResponse.json(
      { error: "Preferred date must be today or later" },
      { status: 400 }
    );
  }
  const preferredDate = getClinicDayBounds(dateKey).start;

  try {
    const result = await prisma.$transaction(async (tx) => {
      if (!(await lockOnlineScheduling(tx))) return { disabled: true as const };

      const matches = await tx.patient.findMany({
        where: {
          OR: [{ email: parsed.data.email }, { phone: parsed.data.phone }],
        },
        take: 2,
      });
      if (matches.length > 1) {
        return { conflict: true as const };
      }
      let patient = matches[0] ?? null;

      if (!patient) {
        const mrn = `WEB-${Date.now().toString().slice(-10)}-${Math.floor(
          Math.random() * 1000
        )
          .toString()
          .padStart(3, "0")}`;
        patient = await tx.patient.create({
          data: {
            mrn,
            firstName: parsed.data.firstName,
            lastName: parsed.data.lastName,
            email: parsed.data.email,
            phone: parsed.data.phone,
          },
        });
      }

      const appointment = await tx.appointment.create({
        data: {
          patientId: patient.id,
          scheduledAt: preferredDate,
          reason: parsed.data.specialty,
          notes: [
            "Website appointment request",
            `Preferred physician: ${parsed.data.physician || "First available"}`,
            `New patient: ${parsed.data.isNewPatient ? "Yes" : "No"}`,
            `Request: ${parsed.data.message}`,
          ].join("\n"),
          type: "SCHEDULED",
          status: "REQUESTED",
        },
      });

      return { id: appointment.id };
    }, { maxWait: 5_000, timeout: 20_000 });

    if ("disabled" in result) return schedulingDisabledResponse();
    if ("conflict" in result) {
      return NextResponse.json(
        {
          error:
            "Contact details match multiple patient records. Please call the clinic to book.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { id: result.id, status: "REQUESTED" },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Could not save the appointment request" },
        { status: 409 }
      );
    }
    console.error("Public appointment creation failed", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json(
      { error: "Could not save the appointment request" },
      { status: 500 }
    );
  }
}
