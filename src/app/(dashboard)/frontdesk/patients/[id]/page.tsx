import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getPatientById } from "@/server/actions/patients";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CalendarPlus, Pencil } from "lucide-react";

export default async function PatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    redirect("/");
  }

  const { id } = await params;
  const patient = await getPatientById(id);
  if (!patient) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/frontdesk"
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Frontdesk
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            {patient.firstName} {patient.lastName}
          </h1>
          <p className="font-mono text-sm text-slate-500">{patient.mrn}</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/frontdesk/patients/${patient.id}/edit`}>
            <Button size="sm" variant="outline">
              <Pencil className="h-4 w-4" />
              Edit patient
            </Button>
          </Link>
          <Link href={`/frontdesk/appointments?patientId=${patient.id}`}>
            <Button size="sm">
              <CalendarPlus className="h-4 w-4" />
              Book appointment
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-sm">
          <h2 className="font-semibold text-slate-900">Demographics</h2>
          <dl className="mt-3 space-y-2 text-slate-600">
            <div className="flex justify-between gap-2">
              <dt>Phone</dt>
              <dd>{patient.phone || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Email</dt>
              <dd>{patient.email || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>DOB</dt>
              <dd>{formatDate(patient.dateOfBirth)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Gender</dt>
              <dd>{patient.gender || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Blood group</dt>
              <dd>{patient.bloodGroup || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Address</dt>
              <dd className="text-right">{patient.address || "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-sm">
          <h2 className="font-semibold text-slate-900">Clinical flags</h2>
          <div className="mt-3 space-y-3">
            <div>
              <p className="text-xs text-slate-500">Allergies</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {patient.allergies.length === 0 ? (
                  <span className="text-slate-400">None recorded</span>
                ) : (
                  patient.allergies.map((a) => (
                    <Badge key={a} variant="danger">
                      {a}
                    </Badge>
                  ))
                )}
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500">Chronic conditions</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {patient.chronicConditions.length === 0 ? (
                  <span className="text-slate-400">None recorded</span>
                ) : (
                  patient.chronicConditions.map((c) => (
                    <Badge key={c} variant="warning">
                      {c}
                    </Badge>
                  ))
                )}
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500">Insurance</p>
              <p className="text-slate-700">
                {patient.insuranceProvider || "—"}
                {patient.insuranceNumber ? ` · ${patient.insuranceNumber}` : ""}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Emergency</p>
              <p className="text-slate-700">
                {patient.emergencyName || "—"}
                {patient.emergencyPhone ? ` · ${patient.emergencyPhone}` : ""}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Recent appointments</h2>
        {patient.appointments.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No appointments yet</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {patient.appointments.map((a) => (
              <li key={a.id} className="flex justify-between gap-4 py-2">
                <span>
                  {formatDateTime(a.scheduledAt)}
                  {a.doctor && (
                    <span className="text-slate-500">
                      {" "}
                      · Dr. {a.doctor.firstName} {a.doctor.lastName}
                    </span>
                  )}
                  {a.reason && (
                    <span className="text-slate-400"> — {a.reason}</span>
                  )}
                </span>
                <Badge>{a.status.replace(/_/g, " ")}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
