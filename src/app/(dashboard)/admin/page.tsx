import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ArrowUpRight, Bot, ClipboardList, Stethoscope } from "lucide-react";
import { prisma } from "@/lib/db";
import { OnlineSchedulingControl } from "@/components/admin/online-scheduling-control";

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/frontdesk");
  const setting = await prisma.onlineSchedulingSetting.findUnique({ where: { id: 1 } });

  return (
    <div className="space-y-7">
      <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white via-white to-blue-50 p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Clinic administration</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Admin overview</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Manage doctor accounts and online scheduling, and access clinic tools.</p>
      </div>
      {setting ? (
        <OnlineSchedulingControl enabled={setting.enabled} />
      ) : (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
          Online scheduling is unavailable because its setting is missing. Run the documented database setup.
        </p>
      )}
      <div>
        <h2 className="mb-3 text-lg font-bold tracking-tight text-slate-900">Management tools</h2>
        <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/admin/doctors"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-400 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Stethoscope className="h-5 w-5" aria-hidden="true" /></span>
            <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:text-blue-700" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-semibold text-slate-900">Doctors</h3>
          <p className="mt-1 text-sm text-slate-500">
            Add, activate, or deactivate doctor accounts
          </p>
        </Link>
        <Link
          href="/admin/agents"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-400 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Bot className="h-5 w-5" aria-hidden="true" /></span>
            <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:text-blue-700" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-semibold text-slate-900">Agentic AI console</h3>
          <p className="mt-1 text-sm text-slate-500">
            Triage today&apos;s queue, run coding &amp; CDS demos
          </p>
        </Link>
        <Link
          href="/admin/activity"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-400 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:text-blue-700" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-semibold text-slate-900">Activity log</h3>
          <p className="mt-1 text-sm text-slate-500">
            Review recorded staff actions and changes
          </p>
        </Link>
        </div>
      </div>
    </div>
  );
}
