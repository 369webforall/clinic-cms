import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getEncounterById } from "@/server/actions/encounters";
import { SoapEditor } from "@/components/doctor/soap-editor";
import { OrthoForm } from "@/components/doctor/ortho-form";
import { SimilarCases } from "@/components/doctor/similar-cases";
import { CompleteEncounterButton } from "@/components/doctor/complete-button";
import { OrderLabForm } from "@/components/lab/order-lab-form";
import { RxForm } from "@/components/pharmacy/rx-form";
import { CdsPanel } from "@/components/agents/cds-panel";
import { CodingPanel } from "@/components/agents/coding-panel";
import { FollowUpPanel } from "@/components/agents/followup-panel";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";
import { PrintLink } from "@/components/print/print-link";

export default async function EncounterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

  const { id } = await params;
  const encounter = await getEncounterById(id);
  if (!encounter) notFound();

  const patient = encounter.patient;
  const readOnly = encounter.status === "COMPLETED";
  const ortho =
    encounter.orthoAssessment && typeof encounter.orthoAssessment === "object"
      ? (encounter.orthoAssessment as Record<string, unknown>)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/doctor"
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Doctor queue
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            {patient.firstName} {patient.lastName}
          </h1>
          <p className="text-sm text-slate-500">
            <span className="font-mono">{patient.mrn}</span>
            {patient.phone ? ` · ${patient.phone}` : ""}
            {patient.dateOfBirth
              ? ` · DOB ${formatDate(patient.dateOfBirth)}`
              : ""}
            {patient.gender ? ` · ${patient.gender}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={readOnly ? "default" : "success"}>
            {encounter.status.replace(/_/g, " ")}
          </Badge>
          {!readOnly && <CompleteEncounterButton encounterId={encounter.id} />}
          {encounter.prescriptions.length > 0 && (
            <PrintLink
              href={`/print/prescription/${encounter.id}`}
              label="Print Rx"
            />
          )}
        </div>
      </div>

      {(patient.allergies.length > 0 || patient.chronicConditions.length > 0) && (
        <div className="flex flex-wrap gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {patient.allergies.length > 0 && (
            <span>
              <strong>Allergies:</strong> {patient.allergies.join(", ")}
            </span>
          )}
          {patient.chronicConditions.length > 0 && (
            <span>
              <strong>Chronic:</strong> {patient.chronicConditions.join(", ")}
            </span>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-slate-900">SOAP note</h2>
            <SoapEditor
              encounterId={encounter.id}
              readOnly={readOnly}
              defaults={{
                chiefComplaint: encounter.chiefComplaint,
                subjective: encounter.subjective,
                objective: encounter.objective,
                assessment: encounter.assessment,
                plan: encounter.plan,
                diagnoses: encounter.diagnoses,
              }}
            />
          </section>


          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold text-slate-900">Lab orders</h2>
            {encounter.labOrders.length > 0 && (
              <ul className="mb-4 space-y-2 text-sm">
                {encounter.labOrders.map((lab) => (
                  <li key={lab.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                    <span className="font-medium">{lab.testName}</span>
                    <span className="ml-2 text-xs text-slate-500">{lab.status.replace(/_/g, " ")}</span>
                    {lab.result && (
                      <div className="mt-1 text-emerald-700">
                        Result: {lab.result}
                        {lab.resultUnit ? ` ${lab.resultUnit}` : ""}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!readOnly && (
              <OrderLabForm encounterId={encounter.id} patientId={patient.id} />
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold text-slate-900">Prescriptions</h2>
            {encounter.prescriptions.length > 0 && (
              <ul className="mb-4 space-y-2 text-sm">
                {encounter.prescriptions.map((rx) => (
                  <li key={rx.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                    <span className="font-medium">{rx.medication}</span> {rx.dosage} · {rx.frequency}
                    {rx.isDispensed && (
                      <span className="ml-2 text-xs text-emerald-600">Dispensed</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!readOnly && (
              <RxForm encounterId={encounter.id} patientId={patient.id} />
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-slate-900">
              Orthopedic assessment
            </h2>
            <OrthoForm
              encounterId={encounter.id}
              readOnly={readOnly}
              defaults={ortho as Parameters<typeof OrthoForm>[0]["defaults"]}
            />
          </section>
        </div>

        <div className="space-y-6">
          <section className="rounded-xl border border-indigo-200 bg-white p-5 shadow-sm">
            <SimilarCases encounterId={encounter.id} />
          </section>

          
          <section className="rounded-xl border border-teal-200 bg-white p-5 shadow-sm">
            <CdsPanel
              patientId={patient.id}
              encounterId={encounter.id}
              initialMeds={encounter.prescriptions.map((r) => r.medication).join(", ")}
            />
          </section>

          <section className="rounded-xl border border-indigo-200 bg-white p-5 shadow-sm">
            <CodingPanel encounterId={encounter.id} />
          </section>

          <section className="rounded-xl border border-sky-200 bg-white p-5 shadow-sm">
            <FollowUpPanel encounterId={encounter.id} />
          </section>
<section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-sm text-slate-600">
            <h3 className="font-semibold text-slate-900">Visit meta</h3>
            <dl className="mt-3 space-y-2">
              <div className="flex justify-between gap-2">
                <dt>Doctor</dt>
                <dd>
                  Dr. {encounter.doctor.firstName} {encounter.doctor.lastName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Started</dt>
                <dd>{formatDate(encounter.startedAt)}</dd>
              </div>
              {encounter.completedAt && (
                <div className="flex justify-between gap-2">
                  <dt>Completed</dt>
                  <dd>{formatDate(encounter.completedAt)}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
