import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { DoctorManager } from "@/components/admin/doctor-manager";
import { ArrowLeft } from "lucide-react";

export default async function DoctorsAdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/frontdesk");

  const doctors = await prisma.user.findMany({
    where: { role: "DOCTOR" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      specialty: true,
      isActive: true,
      shifts: {
        select: { weekday: true, startMinute: true, endMinute: true },
        orderBy: { weekday: "asc" },
      },
    },
    orderBy: [{ isActive: "desc" }, { firstName: "asc" }],
  });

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
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Doctors</h1>
        <p className="text-slate-500">
          Manage doctor accounts used for clinic bookings and clinical queues.
        </p>
      </div>
      <DoctorManager doctors={doctors} />
    </div>
  );
}
