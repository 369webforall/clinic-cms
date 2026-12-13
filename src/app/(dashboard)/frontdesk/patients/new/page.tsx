import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { PatientForm } from "@/components/frontdesk/patient-form";
import { ArrowLeft } from "lucide-react";

export default async function NewPatientPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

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
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Register patient</h1>
        <p className="text-slate-500">Creates MRN automatically (P-YYYY-XXXX)</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <PatientForm />
      </div>
    </div>
  );
}
