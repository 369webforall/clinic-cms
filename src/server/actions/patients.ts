"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { auditChange } from "@/lib/audit";
import { patientSchema, type PatientInput } from "@/lib/validations/patient";

export type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

async function nextMrn(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.patient.count({
    where: { mrn: { startsWith: `P-${year}-` } },
  });
  const seq = (count + 1).toString().padStart(4, "0");
  return `P-${year}-${seq}`;
}

function splitList(s?: string) {
  if (!s?.trim()) return [] as string[];
  return s
    .split(/[,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function patientDataFromInput(d: PatientInput) {
  return {
    firstName: d.firstName.trim(),
    lastName: d.lastName.trim(),
    phone: d.phone.trim(),
    email: d.email || null,
    dateOfBirth: d.dateOfBirth ? new Date(d.dateOfBirth) : null,
    gender: d.gender || null,
    address: d.address || null,
    bloodGroup: d.bloodGroup || null,
    allergies: splitList(d.allergies),
    chronicConditions: splitList(d.chronicConditions),
    emergencyName: d.emergencyName || null,
    emergencyPhone: d.emergencyPhone || null,
    insuranceProvider: d.insuranceProvider || null,
    insuranceNumber: d.insuranceNumber || null,
    notes: d.notes || null,
  };
}

export async function registerPatient(
  raw: unknown
): Promise<ActionResult<{ id: string; mrn: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = patientSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
  }
  const d = parsed.data;

  try {
    const mrn = await nextMrn();
    const patient = await prisma.patient.create({
      data: {
        mrn,
        ...patientDataFromInput(d),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "CREATE",
        entity: "Patient",
        entityId: patient.id,
        details: { mrn },
      },
    });

    revalidatePath("/frontdesk");
    return { success: true, data: { id: patient.id, mrn } };
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to register patient" };
  }
}

export async function updatePatient(
  id: string,
  raw: unknown,
  expectedUpdatedAt: string
): Promise<ActionResult<{ id: string; mrn: string }>> {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    return { success: false, error: "Not allowed" };
  }

  const parsed = patientSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid data" };
  }
  const expectedDate = new Date(expectedUpdatedAt);
  if (!Number.isFinite(expectedDate.getTime())) {
    return { success: false, error: "Patient data is out of date. Reload and try again." };
  }

  const data = patientDataFromInput(parsed.data);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.patient.findUnique({ where: { id } });
      if (!current) {
        return { success: false as const, error: "Patient not found" };
      }

      const updated = await tx.patient.updateMany({
        where: { id, updatedAt: expectedDate },
        data,
      });
      if (updated.count !== 1) {
        return {
          success: false as const,
          error: "Patient data changed while you were editing. Reload and try again.",
        };
      }

      const before = {
        firstName: current.firstName,
        lastName: current.lastName,
        phone: current.phone,
        email: current.email,
        dateOfBirth: current.dateOfBirth,
        gender: current.gender,
        address: current.address,
        bloodGroup: current.bloodGroup,
        allergies: current.allergies,
        chronicConditions: current.chronicConditions,
        emergencyName: current.emergencyName,
        emergencyPhone: current.emergencyPhone,
        insuranceProvider: current.insuranceProvider,
        insuranceNumber: current.insuranceNumber,
        notes: current.notes,
      };
      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "UPDATE",
          entity: "Patient",
          entityId: id,
          details: auditChange(before, data),
        },
      });

      return { success: true as const, data: { id, mrn: current.mrn } };
    });

    if (!result.success) return result;
    revalidatePath("/frontdesk");
    revalidatePath(`/frontdesk/patients/${id}`);
    return result;
  } catch (e) {
    console.error(e);
    return { success: false, error: "Failed to update patient" };
  }
}

export async function searchPatients(q: string, selectedPatientId?: string) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)
  ) {
    return [];
  }

  const term = q.trim().slice(0, 100);
  const patients = await prisma.patient.findMany({
    where: term
      ? {
          OR: [
            { mrn: { contains: term, mode: "insensitive" } },
            { phone: { contains: term } },
            { firstName: { contains: term, mode: "insensitive" } },
            { lastName: { contains: term, mode: "insensitive" } },
          ],
        }
      : undefined,
    select: {
      id: true,
      mrn: true,
      firstName: true,
      lastName: true,
      phone: true,
    },
    orderBy: term ? { lastName: "asc" } : { createdAt: "desc" },
    take: term ? 40 : 30,
  });

  if (selectedPatientId && !patients.some((patient) => patient.id === selectedPatientId)) {
    const selectedPatient = await prisma.patient.findUnique({
      where: { id: selectedPatientId },
      select: {
        id: true,
        mrn: true,
        firstName: true,
        lastName: true,
        phone: true,
      },
    });
    if (selectedPatient) patients.unshift(selectedPatient);
  }

  return patients;
}

function doctorPatientSearchWhere(term: string, doctorId: string) {
  const nameParts = term.split(/\s+/);
  const nameFilter: Prisma.PatientWhereInput[] = [];

  if (nameParts.length === 1) {
    nameFilter.push(
      { firstName: { contains: term, mode: "insensitive" } },
      { lastName: { contains: term, mode: "insensitive" } }
    );
  } else {
    for (let split = 1; split < nameParts.length; split++) {
      const firstPart = nameParts.slice(0, split).join(" ");
      const lastPart = nameParts.slice(split).join(" ");
      nameFilter.push(
        {
          AND: [
            { firstName: { contains: firstPart, mode: "insensitive" } },
            { lastName: { contains: lastPart, mode: "insensitive" } },
          ],
        },
        {
          AND: [
            { firstName: { contains: lastPart, mode: "insensitive" } },
            { lastName: { contains: firstPart, mode: "insensitive" } },
          ],
        }
      );
    }
  }

  return {
    AND: [
      {
        OR: [
          { mrn: { contains: term, mode: "insensitive" as const } },
          ...nameFilter,
        ],
      },
      {
        OR: [
          { appointments: { some: { doctorId } } },
          { encounters: { some: { doctorId } } },
        ],
      },
    ],
  };
}

export async function searchDoctorPatients(query: string, requestedPage = 1) {
  const session = await auth();
  const term = query.trim().slice(0, 100);
  if (!session?.user || session.user.role !== "DOCTOR" || term.length < 2) {
    return { patients: [], page: 1, totalPages: 1, total: 0 };
  }

  const where = doctorPatientSearchWhere(term, session.user.id);
  const pageSize = 10;
  const total = await prisma.patient.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(
    totalPages,
    Math.max(
      1,
      Math.floor(Number.isFinite(requestedPage) ? requestedPage : 1)
    )
  );
  const patients = await prisma.patient.findMany({
    where,
    select: {
      id: true,
      mrn: true,
      firstName: true,
      lastName: true,
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return { patients, page, totalPages, total };
}

export async function getDoctorPatientHistory(
  patientId: string,
  requestedEncounterPage = 1,
  requestedAppointmentPage = 1,
  requestedAuditPage = 1
) {
  const session = await auth();
  if (!session?.user || session.user.role !== "DOCTOR") return null;

  const doctorId = session.user.id;
  const patient = await prisma.patient.findFirst({
    where: {
      id: patientId,
      OR: [
        { appointments: { some: { doctorId } } },
        { encounters: { some: { doctorId } } },
      ],
    },
    select: {
      id: true,
      mrn: true,
      firstName: true,
      lastName: true,
      allergies: true,
      chronicConditions: true,
    },
  });
  if (!patient) return null;

  const pageSize = 20;
  const [encounterCount, appointmentCount, encounterRefs, appointmentRefs] =
    await Promise.all([
      prisma.encounter.count({ where: { patientId, doctorId } }),
      prisma.appointment.count({ where: { patientId, doctorId } }),
      prisma.encounter.findMany({
        where: { patientId, doctorId },
        select: {
          id: true,
          labOrders: { select: { id: true } },
          prescriptions: { select: { id: true } },
        },
      }),
      prisma.appointment.findMany({
        where: { patientId, doctorId },
        select: { id: true },
      }),
    ]);
  const auditEntityIds = [
    ...encounterRefs.flatMap((encounter) => [
      encounter.id,
      ...encounter.labOrders.map((lab) => lab.id),
      ...encounter.prescriptions.map((prescription) => prescription.id),
    ]),
    ...appointmentRefs.map((appointment) => appointment.id),
  ];
  const auditWhere = {
    entityId: { in: auditEntityIds },
    entity: { in: ["Appointment", "Encounter", "LabOrder", "Prescription"] },
  };
  const auditCount = auditEntityIds.length
    ? await prisma.auditLog.count({ where: auditWhere })
    : 0;
  const auditTotalPages = Math.max(1, Math.ceil(auditCount / pageSize));
  const auditPage = Math.min(
    auditTotalPages,
    Math.max(
      1,
      Math.floor(Number.isFinite(requestedAuditPage) ? requestedAuditPage : 1)
    )
  );
  const encounterTotalPages = Math.max(
    1,
    Math.ceil(encounterCount / pageSize)
  );
  const appointmentTotalPages = Math.max(
    1,
    Math.ceil(appointmentCount / pageSize)
  );
  const encounterPage = Math.min(
    encounterTotalPages,
    Math.max(
      1,
      Math.floor(
        Number.isFinite(requestedEncounterPage) ? requestedEncounterPage : 1
      )
    )
  );
  const appointmentPage = Math.min(
    appointmentTotalPages,
    Math.max(
      1,
      Math.floor(
        Number.isFinite(requestedAppointmentPage)
          ? requestedAppointmentPage
          : 1
      )
    )
  );
  const [encounters, appointments, auditLogs] = await Promise.all([
    prisma.encounter.findMany({
      where: { patientId, doctorId },
      select: {
        id: true,
        status: true,
        startedAt: true,
        completedAt: true,
        chiefComplaint: true,
        subjective: true,
        objective: true,
        summary: true,
        assessment: true,
        plan: true,
        diagnoses: true,
        orthoAssessment: true,
        labOrders: {
          select: {
            id: true,
            testName: true,
            status: true,
            result: true,
            resultUnit: true,
          },
          orderBy: { orderedAt: "desc" },
        },
        prescriptions: {
          select: {
            id: true,
            medication: true,
            dosage: true,
            frequency: true,
            quantity: true,
            isDispensed: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { startedAt: "desc" },
      skip: (encounterPage - 1) * pageSize,
      take: pageSize,
    }),
    prisma.appointment.findMany({
      where: { patientId, doctorId },
      select: {
        id: true,
        scheduledAt: true,
        status: true,
        reason: true,
        tokenNo: true,
      },
      orderBy: { scheduledAt: "desc" },
      skip: (appointmentPage - 1) * pageSize,
      take: pageSize,
    }),
    auditCount
      ? prisma.auditLog.findMany({
          where: auditWhere,
          include: {
            user: { select: { firstName: true, lastName: true } },
          },
          orderBy: { createdAt: "desc" },
          skip: (auditPage - 1) * pageSize,
          take: pageSize,
        })
      : Promise.resolve([]),
  ]);

  return {
    patient,
    encounters: {
      items: encounters,
      page: encounterPage,
      totalPages: encounterTotalPages,
      total: encounterCount,
    },
    appointments: {
      items: appointments,
      page: appointmentPage,
      totalPages: appointmentTotalPages,
      total: appointmentCount,
    },
    audit: {
      items: auditLogs,
      page: auditPage,
      totalPages: auditTotalPages,
      total: auditCount,
    },
  };
}

export async function getPatientById(id: string) {
  const session = await auth();
  if (
    !session?.user ||
    !["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)
  ) {
    return null;
  }
  return prisma.patient.findUnique({
    where: { id },
    include: {
      appointments: {
        orderBy: { scheduledAt: "desc" },
        take: 10,
        include: {
          doctor: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
}

export async function listDoctors() {
  const session = await auth();
  if (!session?.user) return [];
  return prisma.user.findMany({
    where: { role: "DOCTOR", isActive: true },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      specialty: true,
    },
    orderBy: { firstName: "asc" },
  });
}
