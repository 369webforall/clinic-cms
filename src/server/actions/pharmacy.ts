"use server";

import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditChange } from "@/lib/audit";
import {
  prescriptionSchema,
  prescriptionTemplateSchema,
  inventoryItemSchema,
  inventoryBatchSchema,
} from "@/lib/validations/pharmacy";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

const searchMedicineCatalog = unstable_cache(
  async (term: string) =>
    prisma.inventoryItem.findMany({
      where: {
        isActive: true,
        OR: [
          { name: { contains: term, mode: "insensitive" } },
          { genericName: { contains: term, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true, genericName: true, unit: true },
      orderBy: { name: "asc" },
      take: 20,
    }),
  ["medicine-catalog-search"],
  { revalidate: 60, tags: ["medicine-catalog"] }
);

export async function searchInventoryMedicines(
  query: string,
  encounterId?: string
) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "DOCTOR", "PHARMACIST"].includes(session.user.role)
  ) {
    throw new Error("Not allowed to search the medicine catalog");
  }

  if (session.user.role === "DOCTOR") {
    if (!encounterId) throw new Error("An encounter is required to search medicines");
    const encounter = await prisma.encounter.findFirst({
      where: { id: encounterId, doctorId: session.user.id },
      select: { id: true },
    });
    if (!encounter) throw new Error("Not allowed to search medicines for this encounter");
  }

  const term = query.trim().slice(0, 100);
  if (term.length < 2) return [];
  return searchMedicineCatalog(term);
}

export async function getPrescriptionTemplates() {
  const session = await auth();
  if (!session?.user || !["ADMIN", "DOCTOR"].includes(session.user.role)) {
    return [];
  }
  return prisma.prescriptionTemplate.findMany({
    where: { doctorId: session.user.id },
    include: {
      inventoryItem: {
        select: { id: true, name: true, genericName: true, unit: true, isActive: true },
      },
    },
    orderBy: { name: "asc" },
  });
}

export async function savePrescriptionTemplate(
  raw: unknown
): Promise<ActionResult<{ id: string }>> {
  const session = await auth();
  if (!session?.user || !["ADMIN", "DOCTOR"].includes(session.user.role)) {
    return { success: false, error: "Not allowed to save prescription templates" };
  }

  const parsed = prescriptionTemplateSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid template" };
  }
  const d = parsed.data;

  try {
    const item = d.inventoryItemId
      ? await prisma.inventoryItem.findFirst({
          where: { id: d.inventoryItemId, isActive: true },
          select: { id: true, name: true },
        })
      : null;
    if (d.inventoryItemId && !item) {
      return {
        success: false,
        error: "Selected inventory medicine is no longer active. Search and select it again.",
      };
    }

    const data = {
      doctorId: session.user.id,
      inventoryItemId: item?.id ?? null,
      name: d.name,
      medication: item?.name ?? d.medication.trim(),
      dosage: d.dosage.trim(),
      frequency: d.frequency.trim(),
      duration: d.duration?.trim() || null,
      quantity: d.quantity,
      instructions: d.instructions?.trim() || null,
    };
    const template = await prisma.$transaction(async (tx) => {
      const created = await tx.prescriptionTemplate.create({ data });
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "CREATE",
          entity: "PrescriptionTemplate",
          entityId: created.id,
          details: auditChange(null, data),
        },
      });
      return created;
    });
    return { success: true, data: { id: template.id } };
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return {
        success: false,
        error: "A template with this name already exists in your account.",
      };
    }
    console.error(e);
    return { success: false, error: "Failed to save prescription template" };
  }
}

export async function deletePrescriptionTemplate(
  templateId: string
): Promise<ActionResult> {
  const session = await auth();
  if (!session?.user || !["ADMIN", "DOCTOR"].includes(session.user.role)) {
    return { success: false, error: "Not allowed to manage prescription templates" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const template = await tx.prescriptionTemplate.findFirst({
        where: { id: templateId, doctorId: session.user.id },
      });
      if (!template) {
        return { success: false as const, error: "Template not found" };
      }
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "DELETE",
          entity: "PrescriptionTemplate",
          entityId: template.id,
          details: auditChange(template, null),
        },
      });
      await tx.prescriptionTemplate.delete({ where: { id: template.id } });
      return { success: true as const, data: null };
    });
    return result;
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to delete prescription template" };
  }
}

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
    const [encounter, inventoryItem] = await Promise.all([
      prisma.encounter.findUnique({
        where: { id: d.encounterId },
        select: { patientId: true, doctorId: true },
      }),
      d.inventoryItemId
        ? prisma.inventoryItem.findFirst({
            where: { id: d.inventoryItemId, isActive: true },
            select: { id: true, name: true },
          })
        : Promise.resolve(null),
    ]);
    if (!encounter) return { success: false, error: "Encounter not found" };
    if (d.inventoryItemId && !inventoryItem) {
      return {
        success: false,
        error: "Selected inventory medicine is no longer active. Search and select it again.",
      };
    }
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
          inventoryItemId: inventoryItem?.id ?? null,
          medication: inventoryItem?.name ?? d.medication.trim(),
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
            inventoryItemId: created.inventoryItemId,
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
      inventoryItem: {
        select: { id: true, name: true, genericName: true, isActive: true },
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
  prescriptionId: string,
  inventoryItemId?: string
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

        const linkedItem = rx.inventoryItemId
          ? await tx.inventoryItem.findUnique({
              where: { id: rx.inventoryItemId },
              select: { id: true, name: true, isActive: true },
            })
          : null;
        if (
          linkedItem?.isActive &&
          inventoryItemId &&
          inventoryItemId !== linkedItem.id
        ) {
          return {
            success: false as const,
            error: "This prescription is already linked to a different inventory medicine",
          };
        }
        const selectedItemId =
          linkedItem?.isActive ? linkedItem.id : inventoryItemId;
        if (!selectedItemId) {
          return {
            success: false as const,
            error: "Select the exact inventory medicine before dispensing this prescription",
          };
        }
        const item = await tx.inventoryItem.findFirst({
          where: { id: selectedItemId, isActive: true },
          select: { id: true, name: true },
        });
        if (!item) {
          return {
            success: false as const,
            error: "Selected inventory medicine is no longer active; choose another",
          };
        }

        const expiryDate = new Date();
        expiryDate.setUTCHours(0, 0, 0, 0);
        const batches = await tx.inventoryBatch.findMany({
          where: {
            itemId: item.id,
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
            error: `Insufficient unexpired stock for ${item.name} (need ${quantity}, have ${available})`,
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
            inventoryItemId: item.id,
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
              inventoryItemId: item.id,
              inventoryItemChanged: rx.inventoryItemId !== item.id,
              quantity,
              allocations,
              ...auditChange(
                {
                  inventoryItemId: rx.inventoryItemId,
                  isDispensed: rx.isDispensed,
                  dispensedAt: rx.dispensedAt,
                  dispensedById: rx.dispensedById,
                },
                {
                  inventoryItemId: item.id,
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
          data: { medication: item.name, quantity },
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
    revalidateTag("medicine-catalog");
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
