import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { searchPatients } from "@/server/actions/patients";
import { getRecentEncountersForBilling } from "@/server/actions/billing";
import { InvoiceForm } from "@/components/billing/invoice-form";
import { ArrowLeft } from "lucide-react";

export default async function NewInvoicePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK"].includes(session.user.role)) {
    redirect("/billing");
  }

  const [patients, encounters] = await Promise.all([
    searchPatients(""),
    getRecentEncountersForBilling(),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/billing"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Billing
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">New invoice</h1>
        <p className="text-slate-500">
          Itemized bill — use Auto-fill from an encounter when available
        </p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <InvoiceForm
          patients={patients.map((p) => ({
            id: p.id,
            mrn: p.mrn,
            firstName: p.firstName,
            lastName: p.lastName,
          }))}
          encounters={encounters}
        />
      </div>
    </div>
  );
}
