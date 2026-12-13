import { PrismaClient, Role, Specialty, Gender } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding clinic-cms...");

  await prisma.auditLog.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.labOrder.deleteMany();
  await prisma.prescription.deleteMany();
  await prisma.inventoryBatch.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.encounter.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.user.deleteMany();

  const adminHash = await bcrypt.hash("admin123", 10);
  const doctorHash = await bcrypt.hash("doctor123", 10);
  const frontHash = await bcrypt.hash("front123", 10);

  await prisma.user.create({
    data: {
      email: "admin@clinic.local",
      passwordHash: adminHash,
      firstName: "System",
      lastName: "Admin",
      role: Role.ADMIN,
    },
  });

  const doctor = await prisma.user.create({
    data: {
      email: "doctor@clinic.local",
      passwordHash: doctorHash,
      firstName: "Ram",
      lastName: "Sharma",
      role: Role.DOCTOR,
      specialty: Specialty.ORTHOPEDICS,
      phone: "+9779800000001",
    },
  });

  await prisma.user.create({
    data: {
      email: "front@clinic.local",
      passwordHash: frontHash,
      firstName: "Sita",
      lastName: "Thapa",
      role: Role.FRONTDESK,
      phone: "+9779800000002",
    },
  });

  const labHash = await bcrypt.hash("lab123", 10);
  const pharmHash = await bcrypt.hash("pharm123", 10);

  await prisma.user.create({
    data: {
      email: "lab@clinic.local",
      passwordHash: labHash,
      firstName: "Ananya",
      lastName: "Rai",
      role: Role.LAB_TECH,
    },
  });

  await prisma.user.create({
    data: {
      email: "pharm@clinic.local",
      passwordHash: pharmHash,
      firstName: "Karan",
      lastName: "Gurung",
      role: Role.PHARMACIST,
    },
  });

  const p1 = await prisma.patient.create({
    data: {
      mrn: "P-2026-0001",
      firstName: "Hari",
      lastName: "Bahadur",
      phone: "+9779811111111",
      gender: Gender.MALE,
      allergies: ["NSAID"],
      chronicConditions: ["Hypertension"],
    },
  });

  const p2 = await prisma.patient.create({
    data: {
      mrn: "P-2026-0002",
      firstName: "Gita",
      lastName: "Karki",
      phone: "+9779822222222",
      gender: Gender.FEMALE,
      allergies: [],
      chronicConditions: ["OA knee"],
    },
  });

  const p3 = await prisma.patient.create({
    data: {
      mrn: "P-2026-0003",
      firstName: "Bikash",
      lastName: "Tamang",
      phone: "+9779833333333",
      gender: Gender.MALE,
    },
  });

  const now = new Date();
  const later = new Date(now.getTime() + 60 * 60 * 1000);

  await prisma.appointment.create({
    data: {
      patientId: p1.id,
      doctorId: doctor.id,
      scheduledAt: now,
      reason: "Right knee pain",
      type: "WALK_IN",
      tokenNo: 1,
      status: "WAITING",
    },
  });

  await prisma.appointment.create({
    data: {
      patientId: p2.id,
      doctorId: doctor.id,
      scheduledAt: later,
      reason: "OA follow-up",
      type: "SCHEDULED",
      tokenNo: 2,
      status: "SCHEDULED",
    },
  });

  await prisma.appointment.create({
    data: {
      patientId: p3.id,
      doctorId: doctor.id,
      scheduledAt: now,
      reason: "FOOSH wrist injury",
      type: "WALK_IN",
      tokenNo: 3,
      status: "ARRIVED",
    },
  });


  // Completed encounter for similar-case search demos
  await prisma.encounter.create({
    data: {
      patientId: p2.id,
      doctorId: doctor.id,
      status: "COMPLETED",
      chiefComplaint: "Right knee pain, OA",
      subjective: "Chronic right knee pain worse on stairs. No trauma.",
      objective: "Crepitus, medial joint line tenderness. ROM 0-110.",
      assessment: "Primary osteoarthritis right knee",
      plan: "NSAID short course, physio, follow-up 3 months",
      diagnoses: ["M17.11 Primary osteoarthritis, right knee"],
      summary: "Right knee OA | Primary osteoarthritis right knee | M17.11",
      orthoAssessment: {
        region: "Knee",
        side: "RIGHT",
        painScale: 6,
        neurovascular: "Intact",
        rom: "0-110",
      },
      completedAt: new Date(),
    },
  });

  await prisma.encounter.create({
    data: {
      patientId: p3.id,
      doctorId: doctor.id,
      status: "COMPLETED",
      chiefComplaint: "FOOSH wrist injury",
      subjective: "Fall on outstretched hand yesterday. Wrist pain and swelling.",
      objective: "Dinner-fork deformity. Swelling distal radius. NVS intact.",
      assessment: "Distal radius fracture (Colles)",
      plan: "Closed reduction, short arm cast, fracture clinic 2 weeks",
      diagnoses: ["S52.5 Fracture of lower end of radius"],
      summary: "FOOSH wrist | Distal radius fracture Colles | S52.5",
      orthoAssessment: {
        region: "Wrist",
        side: "RIGHT",
        injuryMechanism: "FOOSH",
        painScale: 7,
        neurovascular: "Intact",
        aoClassification: "23-A2",
      },
      completedAt: new Date(),
    },
  });


  await prisma.inventoryItem.create({
    data: {
      name: "Ibuprofen 400mg",
      genericName: "Ibuprofen",
      sku: "IBU-400",
      unit: "tablet",
      reorderLevel: 50,
      batches: {
        create: [{ batchNo: "IBU-01", quantity: 200, expiryDate: new Date("2027-06-30"), sellingPrice: 2.5 }],
      },
    },
  });

  await prisma.inventoryItem.create({
    data: {
      name: "Paracetamol 500mg",
      genericName: "Paracetamol",
      sku: "PCM-500",
      unit: "tablet",
      reorderLevel: 100,
      batches: {
        create: [{ batchNo: "PCM-01", quantity: 500, expiryDate: new Date("2027-12-31"), sellingPrice: 1.0 }],
      },
    },
  });

  await prisma.inventoryItem.create({
    data: {
      name: "Calcium + Vitamin D3",
      sku: "CA-D3",
      unit: "tablet",
      reorderLevel: 30,
      batches: {
        create: [{ batchNo: "CAD-01", quantity: 8, expiryDate: new Date("2026-11-01"), sellingPrice: 5.5 }],
      },
    },
  });


  await prisma.invoice.create({
    data: {
      patientId: p1.id,
      invoiceNo: "INV-SEED-0001",
      totalAmount: 1150,
      paidAmount: 1150,
      status: "PAID",
      items: [
        { description: "Orthopedic consultation", category: "CONSULTATION", qty: 1, unitPrice: 800, amount: 800 },
        { description: "CBC", category: "LAB", qty: 1, unitPrice: 350, amount: 350 },
      ],
      claimStatus: "APPROVED",
      claimCodes: ["M17.11"],
      payments: {
        create: [{ amount: 1150, method: "UPI", reference: "UPI-DEMO-001" }],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      patientId: p2.id,
      invoiceNo: "INV-SEED-0002",
      totalAmount: 2025,
      paidAmount: 500,
      status: "PARTIAL",
      items: [
        { description: "Orthopedic consultation", category: "CONSULTATION", qty: 1, unitPrice: 800, amount: 800 },
        { description: "Serum Vitamin D (25-OH)", category: "LAB", qty: 1, unitPrice: 1200, amount: 1200 },
        { description: "Ibuprofen 400 mg", category: "PHARMACY", qty: 10, unitPrice: 2.5, amount: 25 },
      ],
      claimStatus: "DRAFT",
      claimCodes: ["M17.11"],
      notes: "Partial payment at desk",
      payments: {
        create: [{ amount: 500, method: "CASH" }],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      patientId: p3.id,
      invoiceNo: "INV-SEED-0003",
      totalAmount: 800,
      paidAmount: 0,
      status: "PENDING",
      items: [
        { description: "Orthopedic consultation", category: "CONSULTATION", qty: 1, unitPrice: 800, amount: 800 },
      ],
      claimStatus: "NONE",
    },
  });

  console.log("Seed complete.");
  console.log({
    admin: "admin@clinic.local / admin123",
    doctor: "doctor@clinic.local / doctor123",
    front: "front@clinic.local / front123",
    lab: "lab@clinic.local / lab123",
    pharm: "pharm@clinic.local / pharm123",
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
