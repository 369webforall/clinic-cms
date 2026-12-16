import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { triageTodaysAppointments } from "@/server/actions/agents";
import { TriagePanel } from "@/components/agents/triage-panel";
import { formatDateTime } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";

const levelStyle: Record<string, string> = {
  EMERGENCY: "bg-red-100 text-red-800",
  URGENT: "bg-orange-100 text-orange-800",
  SEMI_URGENT: "bg-amber-100 text-amber-900",
  ROUTINE: "bg-emerald-100 text-emerald-800",
};

export default async function AgentsAdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "DOCTOR", "FRONTDESK"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

  const ranked = await triageTodaysAppointments();
  const order = ["EMERGENCY", "URGENT", "SEMI_URGENT", "ROUTINE"];
  ranked.sort(
    (a, b) => order.indexOf(a.triage.level) - order.indexOf(b.triage.level)
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Admin
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Agentic AI console</h1>
        <p className="text-slate-500">
          Rule-based agents — human-in-the-loop always
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">
            Today&apos;s appointments — triage ranking
          </h2>
          {ranked.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              No appointments today to triage.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Agent note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ranked.map((row) => (
                    <tr key={row.appointmentId} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            levelStyle[row.triage.level]
                          }`}
                        >
                          {row.triage.level.replace("_", " ")}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatDateTime(row.scheduledAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {row.patient.firstName} {row.patient.lastName}
                        </div>
                        <div className="text-xs text-slate-500">{row.patient.mrn}</div>
                      </td>
                      <td className="max-w-[160px] truncate px-4 py-3 text-slate-600">
                        {row.reason || "—"}
                      </td>
                      <td className="max-w-[200px] px-4 py-3 text-xs text-slate-500">
                        {row.triage.reasons[0]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-rose-200 bg-white p-5 shadow-sm">
            <TriagePanel />
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">Design principles</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Never auto-prescribe or auto-diagnose</li>
              <li>Suggestions require clinician confirmation</li>
              <li>Rule engine works offline; LLM optional later</li>
              <li>Agent runs write audit log entries</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
