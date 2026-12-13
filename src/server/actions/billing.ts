"use server";

import { revalidatePath } from "next/cache";
import { startOfDay, endOfDay, subDays } from "date-fns";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  createInvoiceSchema,
  recordPaymentSchema,
} from "@/lib/validations/billing";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

type LineItem = {
  description: string;
  category: string;
  qty: number;
  unitPrice: number;
  amount: number;
};

function invoiceNo() {
  const d = new Date();
  const y = d.getFullYear().toString().slice(-2);
  const m = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  const r = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, "0");
  return `INV-${y}${m}${day}-${r}`;
}

function num(v: Prisma.Decimal | number | string) {
  return Number(v);
}

function statusFrom(total: number, paid: number) {
  if (paid <= 0) return "PENDING";
  if (paid + 0.001 >= total) return "PAID";
  return "PARTIAL";
}

export async function createInvoice(
  raw: unknown
): Promise<ActionResult<{ id: string; invoiceNo: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = createInvoiceSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;

  const items: LineItem[] = d.items.map((i) => ({
    description: i.description,
    category: i.category,
    qty: i.qty,
    unitPrice: i.unitPrice,
    amount: Math.round(i.qty * i.unitPrice * 100) / 100,
  }));
  const totalAmount = items.reduce((s, i) => s + i.amount, 0);
  const claimCodes = d.claimCodes
    ? d.claimCodes
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  let no = invoiceNo();
  for (let i = 0; i < 5; i++) {
    if (!(await prisma.invoice.findUnique({ where: { invoiceNo: no } }))) break;
    no = invoiceNo();
  }

  try {
    const patient = await prisma.patient.findUnique({ where: { id: d.patientId } });
    if (!patient) return { success: false, error: "Patient not found" };

    const inv = await prisma.invoice.create({
      data: {
        patientId: d.patientId,
        encounterId: d.encounterId || null,
        invoiceNo: no,
        totalAmount,
        paidAmount: 0,
        status: "PENDING",
        items,
        notes: d.notes || null,
        insuranceProvider: patient.insuranceProvider,
        insuranceNumber: patient.insuranceNumber,
        claimStatus: claimCodes.length || patient.insuranceProvider ? "DRAFT" : "NONE",
        claimCodes,
      },
    });

    revalidatePath("/billing");
    return { success: true, data: { id: inv.id, invoiceNo: inv.invoiceNo } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to create invoice" };
  }
}

export async function suggestInvoiceItems(encounterId: string) {
  const session = await auth();
  if (!session?.user) return null;

  const enc = await prisma.encounter.findUnique({
    where: { id: encounterId },
    include: {
      labOrders: true,
      prescriptions: true,
      patient: true,
      doctor: { select: { specialty: true } },
    },
  });
  if (!enc) return null;

  const items: LineItem[] = [];
  const isOrtho = enc.doctor.specialty === "ORTHOPEDICS";
  items.push({
    description: isOrtho ? "Orthopedic consultation" : "General physician consultation",
    category: "CONSULTATION",
    qty: 1,
    unitPrice: isOrtho ? 800 : 500,
    amount: isOrtho ? 800 : 500,
  });

  for (const lab of enc.labOrders) {
    if (lab.status === "CANCELLED") continue;
    const price =
      lab.testCode === "CBC"
        ? 350
        : lab.testCode === "VITD"
          ? 1200
          : lab.testCode === "CRP"
            ? 450
            : lab.testCode === "ESR"
              ? 150
              : lab.testCode === "XRAY"
                ? 600
                : 400;
    items.push({
      description: lab.testName,
      category: "LAB",
      qty: 1,
      unitPrice: price,
      amount: price,
    });
  }

  for (const rx of enc.prescriptions) {
    const inv = await prisma.inventoryItem.findFirst({
      where: {
        OR: [
          { name: { contains: rx.medication.split(" ")[0], mode: "insensitive" } },
          { genericName: { contains: rx.medication.split(" ")[0], mode: "insensitive" } },
        ],
      },
      include: { batches: { where: { quantity: { gt: 0 } }, take: 1 } },
    });
    const unitPrice =
      inv?.batches[0]?.sellingPrice != null ? num(inv.batches[0].sellingPrice) : 50;
    const qty = rx.quantity && rx.quantity > 0 ? rx.quantity : 1;
    items.push({
      description: `${rx.medication} ${rx.dosage}`.trim(),
      category: "PHARMACY",
      qty,
      unitPrice,
      amount: Math.round(qty * unitPrice * 100) / 100,
    });
  }

  return {
    patientId: enc.patientId,
    encounterId: enc.id,
    items,
    claimCodes: enc.diagnoses,
  };
}

export async function recordPayment(
  raw: unknown
): Promise<ActionResult<{ status: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = recordPaymentSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  }
  const d = parsed.data;

  try {
    const inv = await prisma.invoice.findUnique({ where: { id: d.invoiceId } });
    if (!inv) return { success: false, error: "Invoice not found" };
    if (inv.status === "CANCELLED") {
      return { success: false, error: "Cannot pay cancelled invoice" };
    }

    const total = num(inv.totalAmount);
    const currentPaid = num(inv.paidAmount);
    const balance = Math.round((total - currentPaid) * 100) / 100;
    if (d.amount > balance + 0.01) {
      return { success: false, error: `Exceeds balance (₹${balance.toFixed(2)})` };
    }

    await prisma.payment.create({
      data: {
        invoiceId: d.invoiceId,
        amount: d.amount,
        method: d.method,
        reference: d.reference || null,
        notes: d.notes || null,
        receivedById: session.user.id,
      },
    });

    const newPaid = Math.round((currentPaid + d.amount) * 100) / 100;
    const status = statusFrom(total, newPaid);

    await prisma.invoice.update({
      where: { id: d.invoiceId },
      data: { paidAmount: newPaid, status },
    });

    revalidatePath("/billing");
    revalidatePath(`/billing/${d.invoiceId}`);
    return { success: true, data: { status } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to record payment" };
  }
}

export async function getInvoices(opts?: { status?: string; q?: string }) {
  const session = await auth();
  if (!session?.user) return [];

  const where: Prisma.InvoiceWhereInput = {};
  if (opts?.status && opts.status !== "ALL") where.status = opts.status;
  if (opts?.q?.trim()) {
    const q = opts.q.trim();
    where.OR = [
      { invoiceNo: { contains: q, mode: "insensitive" } },
      { patient: { firstName: { contains: q, mode: "insensitive" } } },
      { patient: { lastName: { contains: q, mode: "insensitive" } } },
      { patient: { mrn: { contains: q, mode: "insensitive" } } },
    ];
  }

  return prisma.invoice.findMany({
    where,
    include: {
      patient: {
        select: { id: true, mrn: true, firstName: true, lastName: true, phone: true },
      },
      payments: { orderBy: { paidAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function getInvoiceById(id: string) {
  const session = await auth();
  if (!session?.user) return null;
  return prisma.invoice.findUnique({
    where: { id },
    include: {
      patient: true,
      payments: { orderBy: { paidAt: "desc" } },
    },
  });
}

export async function getRevenueSummary(days = 7) {
  const session = await auth();
  if (!session?.user) {
    return {
      todayCollected: 0,
      todayInvoiced: 0,
      outstanding: 0,
      weekCollected: 0,
      byMethod: [] as { method: string; total: number }[],
    };
  }

  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());
  const weekStart = startOfDay(subDays(new Date(), days - 1));

  const [todayPayments, todayInvoices, outstanding, weekPayments] =
    await Promise.all([
      prisma.payment.findMany({
        where: { paidAt: { gte: todayStart, lte: todayEnd } },
      }),
      prisma.invoice.findMany({
        where: {
          createdAt: { gte: todayStart, lte: todayEnd },
          status: { not: "CANCELLED" },
        },
      }),
      prisma.invoice.findMany({
        where: { status: { in: ["PENDING", "PARTIAL"] } },
      }),
      prisma.payment.findMany({
        where: { paidAt: { gte: weekStart, lte: todayEnd } },
      }),
    ]);

  const todayCollected = todayPayments.reduce((s, p) => s + num(p.amount), 0);
  const todayInvoiced = todayInvoices.reduce((s, i) => s + num(i.totalAmount), 0);
  const outstandingAmt = outstanding.reduce(
    (s, i) => s + (num(i.totalAmount) - num(i.paidAmount)),
    0
  );
  const weekCollected = weekPayments.reduce((s, p) => s + num(p.amount), 0);

  const methodMap = new Map<string, number>();
  for (const p of todayPayments) {
    methodMap.set(p.method, (methodMap.get(p.method) ?? 0) + num(p.amount));
  }

  return {
    todayCollected: Math.round(todayCollected * 100) / 100,
    todayInvoiced: Math.round(todayInvoiced * 100) / 100,
    outstanding: Math.round(outstandingAmt * 100) / 100,
    weekCollected: Math.round(weekCollected * 100) / 100,
    byMethod: [...methodMap.entries()].map(([method, total]) => ({ method, total })),
  };
}

export async function getRecentEncountersForBilling() {
  const session = await auth();
  if (!session?.user) return [];
  return prisma.encounter.findMany({
    where: { status: { in: ["COMPLETED", "WITH_DOCTOR", "OPEN"] } },
    include: {
      patient: {
        select: { id: true, mrn: true, firstName: true, lastName: true },
      },
      doctor: { select: { firstName: true, lastName: true, specialty: true } },
    },
    orderBy: { startedAt: "desc" },
    take: 30,
  });
}
