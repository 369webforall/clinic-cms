"use server";

import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  CLINIC_CLOSE_MINUTE,
  CLINIC_OPEN_MINUTE,
  DEFAULT_DOCTOR_WORKDAYS,
} from "@/lib/appointments/schedule";
import {
  createDoctorSchema,
  updateDoctorShiftsSchema,
} from "@/lib/validations/doctors";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function createDoctor(
  raw: unknown
): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (session.user.role !== "ADMIN") {
    return { success: false, error: "Only administrators can add doctors" };
  }

  const parsed = createDoctorSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid doctor details",
    };
  }

  try {
    const passwordHash = await hash(parsed.data.temporaryPassword, 12);
    const doctor = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          firstName: parsed.data.firstName,
          lastName: parsed.data.lastName,
          email: parsed.data.email,
          phone: parsed.data.phone || null,
          specialty: parsed.data.specialty,
          passwordHash,
          role: "DOCTOR",
          isActive: true,
        },
      });
      await tx.doctorShift.createMany({
        data: DEFAULT_DOCTOR_WORKDAYS.map((weekday) => ({
          doctorId: created.id,
          weekday,
          startMinute: CLINIC_OPEN_MINUTE,
          endMinute: CLINIC_CLOSE_MINUTE,
        })),
      });

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "CREATE",
          entity: "User",
          entityId: created.id,
          details: {
            role: created.role,
            specialty: created.specialty,
            email: created.email,
          },
        },
      });

      return created;
    });

    revalidatePath("/admin/doctors");
    revalidatePath("/frontdesk/appointments");
    revalidatePath("/frontdesk");
    return { success: true, data: { id: doctor.id } };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        error: "That email address already belongs to a clinic account",
      };
    }

    console.error(error);
    return { success: false, error: "Failed to create doctor account" };
  }
}

export async function saveDoctorShifts(
  raw: unknown
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (session.user.role !== "ADMIN") {
    return { success: false, error: "Only administrators can manage shifts" };
  }

  const parsed = updateDoctorShiftsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid shift schedule",
    };
  }

  const { doctorId, shifts } = parsed.data;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const doctor = await tx.user.findFirst({
          where: { id: doctorId, role: "DOCTOR" },
          select: { id: true },
        });
        if (!doctor) {
          return { success: false as const, error: "Doctor not found" };
        }

        await tx.doctorShift.deleteMany({ where: { doctorId } });
        await tx.doctorShift.createMany({
          data: shifts.map(({ weekday, startTime, endTime }) => {
            const [startHour, startMinutePart] = startTime.split(":").map(Number);
            const [endHour, endMinutePart] = endTime.split(":").map(Number);
            return {
            doctorId,
            weekday,
            startMinute: startHour * 60 + startMinutePart,
            endMinute: endHour * 60 + endMinutePart,
            };
          }),
        });
        await tx.auditLog.create({
          data: {
            userId: session.user.id,
            action: "UPDATE_SHIFTS",
            entity: "User",
            entityId: doctorId,
            details: { shifts },
          },
        });

        return { success: true as const };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
    if (!result.success) return result;

    revalidatePath("/admin/doctors");
    revalidatePath("/frontdesk/appointments");
    return { success: true, data: null };
  } catch (error) {
    console.error(error);
    return { success: false, error: "Failed to save doctor shifts" };
  }
}

export async function setDoctorActive(
  doctorId: string,
  isActive: boolean
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (session.user.role !== "ADMIN") {
    return { success: false, error: "Only administrators can manage doctors" };
  }
  if (!doctorId || typeof isActive !== "boolean") {
    return { success: false, error: "Invalid doctor status update" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const doctor = await tx.user.findFirst({
        where: { id: doctorId, role: "DOCTOR" },
        select: { id: true, email: true, isActive: true },
      });
      if (!doctor) {
        return { success: false as const, error: "Doctor not found" };
      }
      if (doctor.isActive === isActive) {
        return { success: true as const };
      }

      const updated = await tx.user.updateMany({
        where: { id: doctor.id, role: "DOCTOR", isActive: doctor.isActive },
        data: { isActive, updatedAt: new Date() },
      });
      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "Doctor status changed; refresh and try again",
        };
      }

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: isActive ? "ACTIVATE" : "DEACTIVATE",
          entity: "User",
          entityId: doctor.id,
          details: { role: "DOCTOR", email: doctor.email, isActive },
        },
      });

      return { success: true as const };
    });
    if (!result.success) return result;

    revalidatePath("/admin/doctors");
    revalidatePath("/frontdesk/appointments");
    revalidatePath("/frontdesk");
    return { success: true, data: null };
  } catch (error) {
    console.error(error);
    return { success: false, error: "Failed to update doctor status" };
  }
}
