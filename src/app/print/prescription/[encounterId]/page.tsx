import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ClinicHeader } from "@/components/print/clinic-header";
import { PrintToolbar } from "@/components/print/print-toolbar";
import { formatDate } from "@/lib/utils";

export default async function PrintPrescriptionPage({
  params,
}: {
  params: Promise<{ encounterId: string }>;
}) {
  const session = await auth();
  if (!session?.user) notFound();

  const { encounterId } = await params;
  const enc = await prisma.encounter.findUnique({
    where: { id: encounterId },
    include: {
      patient: true,
      doctor: true,
      prescriptions: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!enc) notFound();
  if (enc.prescriptions.length === 0) notFound();

  const p = enc.patient;

  return (
    <>
      <PrintToolbar title="Prescription" />
      <article className="print-page">
        <ClinicHeader
          subtitle="PRESCRIPTION"
          docNo={`Rx-${enc.id.slice(-8).toUpperCase()}`}
        />
        <div className="mb-6 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs font-medium uppercase text-slate-500">Patient</p>
            <p className="font-semibold">
              {p.firstName} {p.lastName}
            </p>
            <p className="text-slate-600">{p.mrn}</p>
            {p.dateOfBirth && <p className="text-slate-600">DOB {formatDate(p.dateOfBirth)}</p>}
            {p.allergies.length > 0 && (
              <p className="mt-1 font-medium text-red-700">
                Allergies: {p.allergies.join(", ")}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs font-medium uppercase text-slate-500">Prescriber</p>
            <p className="font-semibold">
              Dr. {enc.doctor.firstName} {enc.doctor.lastName}
            </p>
            {enc.doctor.specialty && (
              <p className="text-slate-600">{enc.doctor.specialty}</p>
            )}
            <p className="text-slate-600">{formatDate(enc.startedAt)}</p>
          </div>
        </div>

        {enc.chiefComplaint && (
          <p className="mb-4 text-sm text-slate-700">
            <strong>CC:</strong> {enc.chiefComplaint}
          </p>
        )}

        <table className="mb-8 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-slate-800 text-left">
              <th className="py-2 pr-2">#</th>
              <th className="py-2 pr-2">Medication</th>
              <th className="py-2 pr-2">Dose</th>
              <th className="py-2 pr-2">Frequency</th>
              <th className="py-2 pr-2">Duration</th>
              <th className="py-2">Instructions</th>
            </tr>
          </thead>
          <tbody>
            {enc.prescriptions.map((rx, i) => (
              <tr key={rx.id} className="border-b border-slate-200 align-top">
                <td className="py-2.5 pr-2">{i + 1}</td>
                <td className="py-2.5 pr-2 font-medium">{rx.medication}</td>
                <td className="py-2.5 pr-2">{rx.dosage}</td>
                <td className="py-2.5 pr-2">{rx.frequency}</td>
                <td className="py-2.5 pr-2">{rx.duration || "—"}</td>
                <td className="py-2.5">{rx.instructions || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-16 flex justify-end">
          <div className="w-48 border-t border-slate-400 pt-2 text-center text-sm">
            <p className="font-medium">
              Dr. {enc.doctor.firstName} {enc.doctor.lastName}
            </p>
            <p className="text-xs text-slate-500">Signature</p>
          </div>
        </div>

        <footer className="mt-10 border-t border-slate-200 pt-4 text-xs text-slate-500">
          Take medicines as directed. Return if symptoms worsen. Clinic CMS e-prescription.
        </footer>
      </article>
    </>
  );
}
