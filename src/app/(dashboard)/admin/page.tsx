import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Bot, Stethoscope } from "lucide-react";
import { prisma } from "@/lib/db";
import { OnlineSchedulingControl } from "@/components/admin/online-scheduling-control";

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/frontdesk");
  const setting = await prisma.onlineSchedulingSetting.findUnique({ where: { id: 1 } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin</h1>
        <p className="text-slate-500">Clinic staff and system tools</p>
      </div>
      {setting ? (
        <OnlineSchedulingControl enabled={setting.enabled} />
      ) : (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
          Online scheduling is unavailable because its setting is missing. Run the documented database setup.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/admin/doctors"
          className="block rounded-xl border border-blue-200 bg-white p-5 shadow-sm transition hover:border-blue-400"
        >
          <Stethoscope className="h-6 w-6 text-blue-700" />
          <h2 className="mt-3 font-semibold text-slate-900">Doctors</h2>
          <p className="mt-1 text-sm text-slate-500">
            Add, activate, or deactivate doctor accounts
          </p>
        </Link>
        <Link
          href="/admin/agents"
          className="block rounded-xl border border-violet-200 bg-white p-5 shadow-sm transition hover:border-violet-400"
        >
          <Bot className="h-6 w-6 text-violet-600" />
          <h2 className="mt-3 font-semibold text-slate-900">Agentic AI console</h2>
          <p className="mt-1 text-sm text-slate-500">
            Triage today&apos;s queue, run coding &amp; CDS demos
          </p>
        </Link>
      </div>
    </div>
  );
}
