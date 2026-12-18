import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { listDoctors, searchPatients } from "@/server/actions/patients";
import { getAppointmentRequest } from "@/server/actions/appointments";
import { AppointmentForm } from "@/components/frontdesk/appointment-form";
import { getClinicDateKey } from "@/lib/appointments/schedule";
import { ArrowLeft } from "lucide-react";

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ patientId?: string; requestId?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

  const params = await searchParams;
  const [doctors, patients, appointmentRequest] = await Promise.all([
    listDoctors(),
    searchPatients("", params.patientId),
    params.requestId ? getAppointmentRequest(params.requestId) : null,
  ]);
  const patientOptions = patients.map(({ id, mrn, firstName, lastName, phone }) => ({
    id,
    mrn,
    firstName,
    lastName,
    phone,
  }));
  if (
    appointmentRequest &&
    !patientOptions.some((patient) => patient.id === appointmentRequest.patient.id)
  ) {
    patientOptions.push(appointmentRequest.patient);
  }
  const todayKey = getClinicDateKey(new Date());
  const requestedDateKey = appointmentRequest
    ? getClinicDateKey(appointmentRequest.scheduledAt)
    : null;
  const initialDateKey =
    requestedDateKey && requestedDateKey >= todayKey ? requestedDateKey : todayKey;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/frontdesk"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Frontdesk
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Book appointment</h1>
        <p className="text-slate-500">Scheduled visit with token for the day</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <AppointmentForm
          doctors={doctors}
          patients={patientOptions}
          defaultPatientId={appointmentRequest?.patient.id ?? params.patientId}
          requestId={appointmentRequest?.id}
          defaultReason={appointmentRequest?.reason ?? ""}
          defaultNotes={appointmentRequest?.notes ?? ""}
          initialDateKey={initialDateKey}
        />
      </div>
    </div>
  );
}
