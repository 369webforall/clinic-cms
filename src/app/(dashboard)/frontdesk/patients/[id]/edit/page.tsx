import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { getPatientById } from "@/server/actions/patients";
import { PatientForm } from "@/components/frontdesk/patient-form";

export default async function EditPatientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

  const { id } = await params;
  const patient = await getPatientById(id);
  if (!patient) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={`/frontdesk/patients/${patient.id}`}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Patient profile
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Edit patient</h1>
        <p className="font-mono text-sm text-slate-500">
          {patient.mrn} · MRN cannot be changed
        </p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <PatientForm
          patient={{
            id: patient.id,
            mrn: patient.mrn,
            updatedAt: patient.updatedAt.toISOString(),
            firstName: patient.firstName,
            lastName: patient.lastName,
            phone: patient.phone ?? "",
            email: patient.email ?? "",
            dateOfBirth: patient.dateOfBirth?.toISOString().slice(0, 10) ?? "",
            gender: patient.gender ?? "",
            address: patient.address ?? "",
            bloodGroup: patient.bloodGroup ?? "",
            allergies: patient.allergies.join(", "),
            chronicConditions: patient.chronicConditions.join(", "),
            emergencyName: patient.emergencyName ?? "",
            emergencyPhone: patient.emergencyPhone ?? "",
            insuranceProvider: patient.insuranceProvider ?? "",
            insuranceNumber: patient.insuranceNumber ?? "",
            notes: patient.notes ?? "",
          }}
        />
      </div>
    </div>
  );
}
