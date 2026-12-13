import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getInvoices, getRevenueSummary } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import { FilePlus } from "lucide-react";

function money(n: number) {
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

const statusVariant: Record<string, "default" | "warning" | "info" | "success" | "danger"> = {
  PENDING: "warning",
  PARTIAL: "info",
  PAID: "success",
  CANCELLED: "danger",
};

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

  const params = await searchParams;
  const status = params.status ?? "ALL";
  const q = params.q ?? "";

  const [invoices, summary] = await Promise.all([
    getInvoices({ status: status === "ALL" ? undefined : status, q: q || undefined }),
    getRevenueSummary(7),
  ]);

  const tabs = [
    { key: "ALL", label: "All" },
    { key: "PENDING", label: "Pending" },
    { key: "PARTIAL", label: "Partial" },
    { key: "PAID", label: "Paid" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billing</h1>
          <p className="text-slate-500">Invoices · payments · claims</p>
        </div>
        <Link href="/billing/new">
          <Button size="sm">
            <FilePlus className="h-4 w-4" />
            New invoice
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Collected today", value: money(summary.todayCollected) },
          { label: "Invoiced today", value: money(summary.todayInvoiced) },
          { label: "Outstanding", value: money(summary.outstanding), highlight: true },
          { label: "Collected (7d)", value: money(summary.weekCollected) },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <p className="text-sm text-slate-500">{s.label}</p>
            <p
              className={`mt-1 text-2xl font-bold ${
                s.highlight ? "text-amber-700" : "text-slate-900"
              }`}
            >
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {summary.byMethod.length > 0 && (
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="text-slate-500">Today by method:</span>
          {summary.byMethod.map((m) => (
            <span
              key={m.method}
              className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700"
            >
              {m.method}: {money(m.total)}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={`/billing?status=${t.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                status === t.key
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <form className="flex gap-2">
          <input type="hidden" name="status" value={status} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Invoice #, name, MRN…"
            className="h-9 rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Paid</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Claim</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                  No invoices yet.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <Link
                      href={`/billing/${inv.id}`}
                      className="font-mono text-sm font-medium text-blue-600 hover:underline"
                    >
                      {inv.invoiceNo}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">
                      {inv.patient.firstName} {inv.patient.lastName}
                    </div>
                    <div className="text-xs text-slate-500">{inv.patient.mrn}</div>
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {money(Number(inv.totalAmount))}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {money(Number(inv.paidAmount))}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={statusVariant[inv.status] ?? "default"}>
                      {inv.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {inv.claimStatus && inv.claimStatus !== "NONE"
                      ? inv.claimStatus
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                    {formatDateTime(inv.createdAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
