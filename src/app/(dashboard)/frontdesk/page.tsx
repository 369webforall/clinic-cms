import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  getAppointmentRequests,
  getTodayQueue,
} from "@/server/actions/appointments";
import { searchPatients, listDoctors } from "@/server/actions/patients";
import { QueueBoard } from "@/components/frontdesk/queue-board";
import { RequestInbox } from "@/components/frontdesk/request-inbox";
import { WalkInForm } from "@/components/frontdesk/walk-in-form";
import { TriagePanel } from "@/components/agents/triage-panel";
import { BatchSmsButton } from "@/components/frontdesk/sms-reminder-button";
import { Button } from "@/components/ui/button";
import { UserPlus, CalendarPlus } from "lucide-react";

export default async function FrontdeskPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    redirect("/");
  }

  const params = await searchParams;
  const q = params.q ?? "";

  const [queue, requests, patients, doctors] = await Promise.all([
    getTodayQueue(),
    getAppointmentRequests(),
    searchPatients(q),
    listDoctors(),
  ]);

  const active = queue.filter((a) =>
    ["SCHEDULED", "ARRIVED", "WAITING", "WITH_DOCTOR"].includes(a.status)
  );
  const waiting = queue.filter((a) =>
    ["ARRIVED", "WAITING"].includes(a.status)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Frontdesk</h1>
          <p className="text-slate-500">
            Today&apos;s queue · Registration · Walk-ins
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/frontdesk/patients/new">
            <Button size="sm">
              <UserPlus className="h-4 w-4" />
              New patient
            </Button>
          </Link>
          <Link href="/frontdesk/appointments">
            <Button size="sm" variant="outline">
              <CalendarPlus className="h-4 w-4" />
              Book appointment
            </Button>
          </Link>
          <BatchSmsButton />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">In queue today</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{active.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Waiting / arrived</p>
          <p className="mt-1 text-3xl font-bold text-amber-700">{waiting}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Doctors on roster</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{doctors.length}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <RequestInbox requests={requests} />
          <h2 className="font-semibold text-slate-900">Live queue</h2>
          <QueueBoard items={queue} />
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Walk-in</h2>
            <p className="mt-1 text-xs text-slate-500">
              Add an existing patient to today&apos;s queue immediately
            </p>
            <div className="mt-4">
              <WalkInForm
                doctors={doctors}
                patients={patients.map((p) => ({
                  id: p.id,
                  mrn: p.mrn,
                  firstName: p.firstName,
                  lastName: p.lastName,
                }))}
              />
            </div>
          </div>

          <div className="rounded-xl border border-rose-200 bg-white p-5 shadow-sm">
            <TriagePanel />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Find patient</h2>
            <form className="mt-3 flex gap-2">
              <input
                name="q"
                defaultValue={q}
                placeholder="Name, phone, or MRN…"
                className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <Button type="submit" size="sm" variant="secondary">
                Search
              </Button>
            </form>
            <ul className="mt-3 max-h-64 space-y-1 overflow-auto text-sm">
              {patients.length === 0 ? (
                <li className="text-slate-500">No matches</li>
              ) : (
                patients.slice(0, 12).map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/frontdesk/patients/${p.id}`}
                      className="block rounded-lg px-2 py-1.5 hover:bg-slate-50"
                    >
                      <span className="font-medium text-slate-900">
                        {p.firstName} {p.lastName}
                      </span>
                      <span className="ml-2 font-mono text-xs text-slate-400">
                        {p.mrn}
                      </span>
                      {p.phone && (
                        <span className="ml-2 text-xs text-slate-500">{p.phone}</span>
                      )}
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
