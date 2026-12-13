"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditChange } from "@/lib/audit";
import {
  prescriptionSchema,
  inventoryItemSchema,
  inventoryBatchSchema,
} from "@/lib/validations/pharmacy";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function addPrescription(
  raw: unknown
): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Only doctors can prescribe" };
  }

  const parsed = prescriptionSchema.safeParse(raw);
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
      return {
        success: false,
        error: "Not allowed to prescribe for this encounter",
      };
    }

    const rx = await prisma.$transaction(async (tx) => {
      const created = await tx.prescription.create({
        data: {
          encounterId: d.encounterId,
          patientId: d.patientId,
          medication: d.medication,
          dosage: d.dosage,
          frequency: d.frequency,
          duration: d.duration || null,
          quantity: d.quantity,
          instructions: d.instructions || null,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "CREATE",
          entity: "Prescription",
          entityId: created.id,
          details: auditChange(null, {
            encounterId: created.encounterId,
            patientId: created.patientId,
            medication: created.medication,
            dosage: created.dosage,
            frequency: created.frequency,
            duration: created.duration,
            quantity: created.quantity,
            instructions: created.instructions,
          }),
        },
      });
      return created;
    });
    revalidatePath("/pharmacy");
    revalidatePath(`/doctor/encounter/${d.encounterId}`);
    return { success: true, data: { id: rx.id } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to add prescription" };
  }
}

export async function getPharmacyQueue() {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "PHARMACIST", "DOCTOR"].includes(session.user.role)
  ) {
    return [];
  }

  return prisma.prescription.findMany({
    where: {
      isDispensed: false,
      ...(session.user.role === "DOCTOR"
        ? { encounter: { doctorId: session.user.id } }
        : {}),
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
      encounter: {
        select: {
          id: true,
          doctor: { select: { firstName: true, lastName: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
}

export async function dispensePrescription(
  prescriptionId: string
): Promise<ActionResult<{ medication: string; quantity: number }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["PHARMACIST", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Only pharmacy staff can dispense" };
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const rx = await tx.prescription.findUnique({
          where: { id: prescriptionId },
        });
        if (!rx) {
          return { success: false as const, error: "Prescription not found" };
        }
        if (rx.isDispensed) {
          return {
            success: false as const,
            error: "This prescription has already been dispensed",
          };
        }
        if (!rx.quantity || rx.quantity < 1) {
          return {
            success: false as const,
            error: "Prescription quantity is missing; ask the doctor to update it before dispensing",
          };
        }

        const medicationKey = rx.medication.trim().split(/\s+/)[0];
        const items = await tx.inventoryItem.findMany({
          where: {
            isActive: true,
            OR: [
              { name: { startsWith: medicationKey, mode: "insensitive" } },
              {
                genericName: {
                  startsWith: medicationKey,
                  mode: "insensitive",
                },
              },
            ],
          },
          take: 2,
        });
        if (items.length === 0) {
          return {
            success: false as const,
            error: `No active inventory item matches ${medicationKey}`,
          };
        }
        if (items.length > 1) {
          return {
            success: false as const,
            error: `Inventory match for ${medicationKey} is ambiguous; resolve the medicine name before dispensing`,
          };
        }

        const expiryDate = new Date();
        expiryDate.setUTCHours(0, 0, 0, 0);
        const batches = await tx.inventoryBatch.findMany({
          where: {
            itemId: items[0].id,
            quantity: { gt: 0 },
            OR: [{ expiryDate: null }, { expiryDate: { gte: expiryDate } }],
          },
          orderBy: [
            { expiryDate: { sort: "asc", nulls: "last" } },
            { receivedAt: "asc" },
          ],
        });
        const quantity = rx.quantity;
        const available = batches.reduce((total, batch) => total + batch.quantity, 0);
        if (available < quantity) {
          return {
            success: false as const,
            error: `Insufficient unexpired stock for ${items[0].name} (need ${quantity}, have ${available})`,
          };
        }

        let remaining = quantity;
        const allocations: {
          batchId: string;
          quantity: number;
          before: number;
          after: number;
        }[] = [];
        for (const batch of batches) {
          if (remaining === 0) break;
          const taken = Math.min(batch.quantity, remaining);
          const changed = await tx.inventoryBatch.updateMany({
            where: { id: batch.id, quantity: { gte: taken } },
            data: { quantity: { decrement: taken } },
          });
          if (changed.count !== 1) {
            throw new Error("Inventory changed during dispense");
          }
          allocations.push({
            batchId: batch.id,
            quantity: taken,
            before: batch.quantity,
            after: batch.quantity - taken,
          });
          remaining -= taken;
        }

        const dispensedAt = new Date();
        const dispensed = await tx.prescription.updateMany({
          where: { id: prescriptionId, isDispensed: false },
          data: {
            isDispensed: true,
            dispensedAt,
            dispensedById: session.user.id,
          },
        });
        if (dispensed.count !== 1) {
          throw new Error("Prescription was dispensed by another user");
        }

        await tx.auditLog.create({
          data: {
            userId: session.user.id,
            action: "DISPENSE",
            entity: "Prescription",
            entityId: prescriptionId,
            details: {
              medication: rx.medication,
              inventoryItemId: items[0].id,
              quantity,
              allocations,
              ...auditChange(
                {
                  isDispensed: rx.isDispensed,
                  dispensedAt: rx.dispensedAt,
                  dispensedById: rx.dispensedById,
                },
                {
                  isDispensed: true,
                  dispensedAt,
                  dispensedById: session.user.id,
                }
              ),
            },
          },
        });

        return {
          success: true as const,
          data: { medication: rx.medication, quantity },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
    if (!result.success) return result;

    revalidatePath("/pharmacy");
    revalidatePath("/pharmacy/inventory");
    return result;
  } catch (e) {
    console.error(e);
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2034"
    ) {
      return {
        success: false,
        error: "Inventory changed during dispense; refresh and try again",
      };
    }
    return { success: false, error: "Failed to dispense" };
  }
}

export async function getInventory() {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "PHARMACIST"].includes(session.user.role)
  ) {
    return [];
  }

  const items = await prisma.inventoryItem.findMany({
    where: { isActive: true },
    include: { batches: { orderBy: { expiryDate: "asc" } } },
    orderBy: { name: "asc" },
  });

  return items.map((item) => {
    const totalQty = item.batches.reduce((s, b) => s + b.quantity, 0);
    const nearestExpiry = item.batches
      .filter((b) => b.expiryDate && b.quantity > 0)
      .map((b) => b.expiryDate!)
      .sort((a, b) => a.getTime() - b.getTime())[0];
    return {
      ...item,
      totalQty,
      nearestExpiry,
      lowStock: totalQty <= item.reorderLevel,
    };
  });
}

export async function createInventoryItem(
  raw: unknown
): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["PHARMACIST", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = inventoryItemSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;

  try {
    const item = await prisma.inventoryItem.create({
      data: {
        name: d.name,
        genericName: d.genericName || null,
        sku: d.sku || null,
        unit: d.unit || "tablet",
        reorderLevel: d.reorderLevel ?? 10,
      },
    });
    revalidatePath("/pharmacy/inventory");
    return { success: true, data: { id: item.id } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed (SKU may be duplicate)" };
  }
}

export async function addInventoryBatch(
  raw: unknown
): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["PHARMACIST", "ADMIN"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = inventoryBatchSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;

  try {
    const batch = await prisma.inventoryBatch.create({
      data: {
        itemId: d.itemId,
        batchNo: d.batchNo,
        quantity: d.quantity,
        expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
        costPrice: d.costPrice ?? null,
        sellingPrice: d.sellingPrice ?? null,
      },
    });
    revalidatePath("/pharmacy/inventory");
    return { success: true, data: { id: batch.id } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to add batch" };
  }
}

export async function getRxForEncounter(encounterId: string) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "DOCTOR", "PHARMACIST"].includes(session.user.role)
  ) {
    return [];
  }
  if (session.user.role === "DOCTOR") {
    const encounter = await prisma.encounter.findFirst({
      where: { id: encounterId, doctorId: session.user.id },
      select: { id: true },
    });
    if (!encounter) return [];
  }
  return prisma.prescription.findMany({
    where: { encounterId },
    orderBy: { createdAt: "desc" },
  });
}
