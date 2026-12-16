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
import { MetricCard } from "@/components/dashboard/metric-card";
import { UserPlus, CalendarPlus, List, ClipboardList, Clock3, Stethoscope } from "lucide-react";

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
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Clinic workspace</p>
          <h1 className="text-3xl font-bold text-slate-900">Frontdesk</h1>
          <p className="mt-1 text-slate-600">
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
          <Link href="/frontdesk/leads">
            <Button size="sm" variant="outline">
              <List className="h-4 w-4" />
              Website leads
            </Button>
          </Link>
          <BatchSmsButton />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="In queue today" value={active.length} icon={ClipboardList} />
        <MetricCard label="Waiting / arrived" value={waiting} icon={Clock3} tone="amber" />
        <MetricCard label="Doctors on roster" value={doctors.length} icon={Stethoscope} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <RequestInbox requests={requests} />
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">Live queue</h2>
            <p className="text-sm text-slate-500">Today&apos;s appointments and walk-ins</p>
          </div>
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
