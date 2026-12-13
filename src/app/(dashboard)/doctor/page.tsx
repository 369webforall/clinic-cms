import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  getDoctorAppointments,
  getDoctorQueue,
  getOpenEncountersForDoctor,
} from "@/server/actions/encounters";
import { DoctorQueue } from "@/components/doctor/doctor-queue";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  getDoctorLabOrders,
  getDoctorNotifications,
} from "@/server/actions/lab";
import { NotificationInbox } from "@/components/doctor/notification-inbox";
import { formatDateTime } from "@/lib/utils";
import { searchDoctorPatients } from "@/server/actions/patients";
import { Button } from "@/components/ui/button";

export default async function DoctorPage({
  searchParams,
}: {
  searchParams: Promise<{
    appointmentPage?: string;
    patientQuery?: string;
    patientPage?: string;
  }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["DOCTOR", "ADMIN"].includes(session.user.role)) {
    redirect("/frontdesk");
  }
  const params = await searchParams;
  const requestedPage = Number(params.appointmentPage ?? "1");
  const patientQuery = params.patientQuery?.trim().slice(0, 100) ?? "";
  const requestedPatientPage = Number(params.patientPage ?? "1");

  const [queue, openEncounters, notifications, labOrders, appointmentData] =
    await Promise.all([
      getDoctorQueue(),
      getOpenEncountersForDoctor(),
      getDoctorNotifications(),
      getDoctorLabOrders(),
      getDoctorAppointments(requestedPage),
    ]);
  const patientSearch = patientQuery
    ? await searchDoctorPatients(patientQuery, requestedPatientPage)
    : { patients: [], page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Doctor workspace</h1>
        <p className="text-slate-500">
          Your queue · Start consult · SOAP &amp; ortho notes
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Waiting for you</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{queue.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Open encounters</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">
            {openEncounters.length}
          </p>
        </div>
      </div>

      <NotificationInbox items={notifications} />

      {session.user.role === "DOCTOR" && (
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold text-slate-900">
              Search patient history
            </h2>
            <p className="text-sm text-slate-500">
              Search patients you have seen by name or medical record number.
            </p>
          </div>
          <form action="/doctor" method="get" className="flex flex-wrap gap-2">
            <input
              type="search"
              name="patientQuery"
              defaultValue={patientQuery}
              minLength={2}
              maxLength={100}
              placeholder="Patient name or MRN"
              aria-label="Search patients by name or medical record number"
              className="h-9 min-w-56 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <Button type="submit" size="sm">
              Search
            </Button>
          </form>
          {patientQuery.length > 0 && patientQuery.length < 2 ? (
            <p className="text-sm text-slate-500">
              Enter at least 2 characters to search.
            </p>
          ) : patientQuery && patientSearch.total === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">
              No matching patients in your care history.
            </p>
          ) : (
            <>
              {patientSearch.patients.map((patient) => (
                <Link
                  key={patient.id}
                  href={`/doctor/patients/${patient.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:bg-slate-50"
                >
                  <span>
                    <span className="font-semibold text-slate-900">
                      {patient.firstName} {patient.lastName}
                    </span>
                    <span className="ml-2 font-mono text-xs text-slate-500">
                      {patient.mrn}
                    </span>
                  </span>
                  <span className="text-sm font-medium text-blue-700">
                    Open full history
                  </span>
                </Link>
              ))}
              {patientSearch.totalPages > 1 && (
                <div className="flex items-center justify-end gap-3 text-sm">
                  {patientSearch.page > 1 ? (
                    <Link
                      href={`/doctor?patientQuery=${encodeURIComponent(patientQuery)}&patientPage=${patientSearch.page - 1}`}
                      className="font-medium text-blue-700 hover:text-blue-900"
                    >
                      Previous
                    </Link>
                  ) : (
                    <span className="text-slate-400">Previous</span>
                  )}
                  <span className="text-slate-500">
                    Page {patientSearch.page} of {patientSearch.totalPages}
                  </span>
                  {patientSearch.page < patientSearch.totalPages ? (
                    <Link
                      href={`/doctor?patientQuery=${encodeURIComponent(patientQuery)}&patientPage=${patientSearch.page + 1}`}
                      className="font-medium text-blue-700 hover:text-blue-900"
                    >
                      Next
                    </Link>
                  ) : (
                    <span className="text-slate-400">Next</span>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900">Your lab orders</h2>
          <Link
            href="/lab"
            className="text-sm font-medium text-blue-700 hover:text-blue-900"
          >
            Open lab workspace
          </Link>
        </div>
        {labOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No lab orders for your encounters.
          </div>
        ) : (
          <ul className="space-y-2">
            {labOrders.map((lab) => (
              <li
                key={lab.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
              >
                <Link
                  href={`/doctor/encounter/${lab.encounter.id}`}
                  className="min-w-0 flex-1"
                >
                  <span className="font-medium text-slate-900">
                    {lab.testName}
                  </span>
                  <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                    {lab.status.replace(/_/g, " ")}
                  </span>
                  <span className="mt-1 block text-sm text-slate-600">
                    {lab.patient.firstName} {lab.patient.lastName} · {lab.patient.mrn}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Ordered {formatDateTime(lab.orderedAt)}
                    {lab.result && ` · Result: ${lab.result}${lab.resultUnit ? ` ${lab.resultUnit}` : ""}`}
                  </span>
                </Link>
                {lab.status === "COMPLETED" && (
                  <Link
                    href={`/print/lab/${lab.id}`}
                    target="_blank"
                    className="text-sm font-medium text-blue-700 hover:text-blue-900"
                  >
                    Print report
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold text-slate-900">Today&apos;s queue</h2>
        <DoctorQueue items={queue} />
      </section>

      {session.user.role === "DOCTOR" && (
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">All my appointments</h2>
              <p className="text-sm text-slate-500">
                {appointmentData.total} assigned appointments, including past and cancelled
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm">
              {appointmentData.page > 1 ? (
                <Link
                  href={`/doctor?appointmentPage=${appointmentData.page - 1}`}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Previous
                </Link>
              ) : (
                <span className="rounded-lg border border-slate-100 px-3 py-1.5 text-slate-400">
                  Previous
                </span>
              )}
              <span className="text-slate-500">
                Page {appointmentData.page} of {appointmentData.totalPages}
              </span>
              {appointmentData.page < appointmentData.totalPages ? (
                <Link
                  href={`/doctor?appointmentPage=${appointmentData.page + 1}`}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Next
                </Link>
              ) : (
                <span className="rounded-lg border border-slate-100 px-3 py-1.5 text-slate-400">
                  Next
                </span>
              )}
            </div>
          </div>
          {appointmentData.appointments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              No appointments have been assigned to you.
            </div>
          ) : (
            <ul className="space-y-2">
              {appointmentData.appointments.map((appointment) => (
                <li
                  key={appointment.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {appointment.patient.firstName} {appointment.patient.lastName}
                      <span className="ml-2 font-mono text-xs text-slate-400">
                        {appointment.patient.mrn}
                      </span>
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {formatDateTime(appointment.scheduledAt)}
                      {appointment.reason ? ` · ${appointment.reason}` : ""}
                    </p>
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
        </section>
      )}

      {openEncounters.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold text-slate-900">In progress</h2>
          <ul className="space-y-2">
            {openEncounters.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/doctor/encounter/${e.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm hover:bg-slate-50"
                >
                  <span>
                    <span className="font-medium">
                      {e.patient.firstName} {e.patient.lastName}
                    </span>
                    <span className="ml-2 font-mono text-xs text-slate-400">
                      {e.patient.mrn}
                    </span>
                    {e.chiefComplaint && (
                      <span className="ml-2 text-slate-500">
                        — {e.chiefComplaint}
                      </span>
                    )}
                  </span>
                  <Badge variant="success">{e.status.replace(/_/g, " ")}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
