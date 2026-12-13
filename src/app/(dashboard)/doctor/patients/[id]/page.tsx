import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getDoctorPatientHistory } from "@/server/actions/patients";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

function PageControls({
  page,
  totalPages,
  href,
}: {
  page: number;
  totalPages: number;
  href: (page: number) => string;
}) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-end gap-3 text-sm">
      {page > 1 ? (
        <Link
          href={href(page - 1)}
          className="font-medium text-blue-700 hover:text-blue-900"
        >
          Previous
        </Link>
      ) : (
        <span className="text-slate-400">Previous</span>
      )}
      <span className="text-slate-500">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link
          href={href(page + 1)}
          className="font-medium text-blue-700 hover:text-blue-900"
        >
          Next
        </Link>
      ) : (
        <span className="text-slate-400">Next</span>
      )}
    </div>
  );
}

export default async function DoctorPatientHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    encounterPage?: string;
    appointmentPage?: string;
    auditPage?: string;
  }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "DOCTOR") redirect("/doctor");

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const history = await getDoctorPatientHistory(
    id,
    Number(query.encounterPage ?? "1"),
    Number(query.appointmentPage ?? "1"),
    Number(query.auditPage ?? "1")
  );
  if (!history) notFound();

  const base = `/doctor/patients/${id}`;
  const encounterHref = (page: number) =>
    `${base}?encounterPage=${page}&appointmentPage=${history.appointments.page}`;
  const appointmentHref = (page: number) =>
    `${base}?encounterPage=${history.encounters.page}&appointmentPage=${page}`;
  const auditHref = (page: number) =>
    `${base}?encounterPage=${history.encounters.page}&appointmentPage=${history.appointments.page}&auditPage=${page}`;
  const patient = history.patient;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/doctor?patientQuery=${encodeURIComponent(patient.mrn)}`}
          className="text-sm font-medium text-blue-700 hover:text-blue-900"
        >
          ← Back to patient search
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          {patient.firstName} {patient.lastName}
        </h1>
        <p className="font-mono text-sm text-slate-500">{patient.mrn}</p>
        {(patient.allergies.length > 0 ||
          patient.chronicConditions.length > 0) && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            {patient.allergies.length > 0 && (
              <p>
                <strong>Allergies:</strong> {patient.allergies.join(", ")}
              </p>
            )}
            {patient.chronicConditions.length > 0 && (
              <p className="mt-1">
                <strong>Chronic conditions:</strong>{" "}
                {patient.chronicConditions.join(", ")}
              </p>
            )}
          </div>
        )}
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900">Visit history</h2>
            <p className="text-sm text-slate-500">
              {history.encounters.total} visits with you
            </p>
          </div>
          <PageControls
            page={history.encounters.page}
            totalPages={history.encounters.totalPages}
            href={encounterHref}
          />
        </div>
        {history.encounters.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No visits recorded with you yet.
          </div>
        ) : (
          <ul className="space-y-3">
            {history.encounters.items.map((encounter) => (
              <li
                key={encounter.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/doctor/encounter/${encounter.id}`}
                    className="font-semibold text-blue-700 hover:text-blue-900"
                  >
                    {formatDateTime(encounter.startedAt)}
                  </Link>
                  <Badge variant="default">
                    {encounter.status.replace(/_/g, " ")}
                  </Badge>
                </div>
                {encounter.chiefComplaint && (
                  <p className="mt-2 text-sm text-slate-700">
                    <strong>Chief complaint:</strong> {encounter.chiefComplaint}
                  </p>
                )}
                {encounter.subjective && (
                  <p className="mt-1 text-sm text-slate-700">
                    <strong>Subjective:</strong> {encounter.subjective}
                  </p>
                )}
                {encounter.objective && (
                  <p className="mt-1 text-sm text-slate-700">
                    <strong>Objective:</strong> {encounter.objective}
                  </p>
                )}
                {(encounter.assessment || encounter.summary) && (
                  <p className="mt-1 text-sm text-slate-700">
                    <strong>Assessment:</strong>{" "}
                    {encounter.assessment || encounter.summary}
                  </p>
                )}
                {encounter.diagnoses.length > 0 && (
                  <p className="mt-1 text-sm text-slate-700">
                    <strong>Diagnoses:</strong> {encounter.diagnoses.join(", ")}
                  </p>
                )}
                {encounter.plan && (
                  <p className="mt-1 text-sm text-slate-700">
                    <strong>Plan:</strong> {encounter.plan}
                  </p>
                )}
                {encounter.orthoAssessment && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer font-medium text-slate-700">
                      Orthopedic assessment
                    </summary>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                      {JSON.stringify(encounter.orthoAssessment, null, 2)}
                    </pre>
                  </details>
                )}
                {encounter.labOrders.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-2">
                    <h3 className="text-xs font-semibold uppercase text-slate-500">
                      Lab orders
                    </h3>
                    <ul className="mt-1 space-y-1">
                      {encounter.labOrders.map((lab) => (
                        <li key={lab.id} className="text-sm text-slate-700">
                          {lab.testName} · {lab.status.replace(/_/g, " ")}
                          {lab.result &&
                            ` · ${lab.result}${lab.resultUnit ? ` ${lab.resultUnit}` : ""}`}
                          {lab.status === "COMPLETED" && (
                            <>
                              {" · "}
                              <Link
                                href={`/print/lab/${lab.id}`}
                                target="_blank"
                                className="font-medium text-blue-700 hover:text-blue-900"
                              >
                                Print report
                              </Link>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {encounter.prescriptions.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-2">
                    <h3 className="text-xs font-semibold uppercase text-slate-500">
                      Prescriptions
                    </h3>
                    <ul className="mt-1 space-y-1">
                      {encounter.prescriptions.map((prescription) => (
                        <li
                          key={prescription.id}
                          className="text-sm text-slate-700"
                        >
                          {prescription.medication} · {prescription.dosage} ·{" "}
                          {prescription.frequency}
                          {prescription.quantity
                            ? ` · Qty ${prescription.quantity}`
                            : ""}
                          {prescription.isDispensed ? " · Dispensed" : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <PageControls
          page={history.encounters.page}
          totalPages={history.encounters.totalPages}
          href={encounterHref}
        />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900">Appointments</h2>
            <p className="text-sm text-slate-500">
              {history.appointments.total} appointments assigned to you
            </p>
          </div>
          <PageControls
            page={history.appointments.page}
            totalPages={history.appointments.totalPages}
            href={appointmentHref}
          />
        </div>
        {history.appointments.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No appointments recorded with you.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {history.appointments.items.map((appointment) => (
              <li
                key={appointment.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {formatDateTime(appointment.scheduledAt)}
                    {appointment.tokenNo ? ` · Token #${appointment.tokenNo}` : ""}
                  </p>
                  {appointment.reason && (
                    <p className="text-sm text-slate-600">{appointment.reason}</p>
                  )}
                </div>
                <Badge
                  variant={
                    appointment.status === "CANCELLED"
                      ? "danger"
                      : appointment.status === "COMPLETED"
                        ? "success"
                        : "default"
                  }
                >
                  {appointment.status.replace(/_/g, " ")}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <PageControls
          page={history.appointments.page}
          totalPages={history.appointments.totalPages}
          href={appointmentHref}
        />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900">Clinical edit history</h2>
            <p className="text-sm text-slate-500">
              {history.audit.total} recorded changes to your appointments, visits,
              lab orders, and prescriptions
            </p>
          </div>
          <PageControls
            page={history.audit.page}
            totalPages={history.audit.totalPages}
            href={auditHref}
          />
        </div>
        {history.audit.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No edit history recorded yet.
          </div>
        ) : (
          <ul className="space-y-2">
            {history.audit.items.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <details>
                  <summary className="cursor-pointer">
                    <span className="font-medium text-slate-900">
                      {entry.action.replace(/_/g, " ")} · {entry.entity}
                    </span>
                    <span className="ml-2 text-sm text-slate-500">
                      {formatDateTime(entry.createdAt)}
                    </span>
                    {entry.user && (
                      <span className="ml-2 text-sm text-slate-500">
                        by {entry.user.firstName} {entry.user.lastName}
                      </span>
                    )}
                  </summary>
                  <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                    {JSON.stringify(entry.details, null, 2)}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
        )}
        <PageControls
          page={history.audit.page}
          totalPages={history.audit.totalPages}
          href={auditHref}
        />
      </section>
    </div>
  );
}
