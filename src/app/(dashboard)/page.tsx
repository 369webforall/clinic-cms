import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { startOfDay, endOfDay } from "date-fns";
import { Button } from "@/components/ui/button";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const from = startOfDay(new Date());
  const to = endOfDay(new Date());

  const [userCount, patientCount, todayQueue] = await Promise.all([
    prisma.user.count(),
    prisma.patient.count(),
    prisma.appointment.count({
      where: {
        scheduledAt: { gte: from, lte: to },
        status: { notIn: ["CANCELLED"] },
      },
    }),
  ]);

  const canFrontdesk = ["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Welcome, {session.user.firstName}
        </h1>
        <p className="text-slate-500">
          Role: <span className="font-medium text-slate-700">{session.user.role}</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Staff users</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{userCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Patients</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{patientCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Today&apos;s queue</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{todayQueue}</p>
        </div>
      </div>

      {canFrontdesk && (
        <div>
          <Link href="/dashboard/frontdesk">
            <Button>Open Frontdesk</Button>
          </Link>
        </div>
      )}

      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        <p className="font-semibold text-slate-900">Progress</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Phase 1 — Auth &amp; foundation ✅</li>
          <li>Phase 2 — Frontdesk (patients, appointments, queue) ✅</li>
          <li>Phase 3 — Doctor workspace (next)</li>
        </ul>
      </div>
    </div>
  );
}
