import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getInvoiceById } from "@/server/actions/billing";
import { PaymentForm } from "@/components/billing/payment-form";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";
import { PrintLink } from "@/components/print/print-link";

function money(n: number) {
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { id } = await params;
  const inv = await getInvoiceById(id);
  if (!inv) notFound();

  const total = Number(inv.totalAmount);
  const paid = Number(inv.paidAmount);
  const balance = Math.round((total - paid) * 100) / 100;
  const items =
    (inv.items as Array<{
      description: string;
      category: string;
      qty: number;
      unitPrice: number;
      amount: number;
    }>) ?? [];

  const statusVariant: Record<string, "default" | "warning" | "info" | "success" | "danger"> = {
    PENDING: "warning",
    PARTIAL: "info",
    PAID: "success",
    CANCELLED: "danger",
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/billing"
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            All invoices
          </Link>
          <h1 className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {inv.invoiceNo}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {inv.patient.firstName} {inv.patient.lastName} · {inv.patient.mrn} ·{" "}
            {formatDateTime(inv.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={statusVariant[inv.status] ?? "default"}>{inv.status}</Badge>
          <PrintLink href={`/print/invoice/${inv.id}`} label="Print invoice" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-3 font-semibold">
              Line items
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Description</th>
                  <th className="px-4 py-2">Cat</th>
                  <th className="px-4 py-2">Qty</th>
                  <th className="px-4 py-2">Rate</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5">{item.description}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{item.category}</td>
                    <td className="px-4 py-2.5">{item.qty}</td>
                    <td className="px-4 py-2.5">{money(item.unitPrice)}</td>
                    <td className="px-4 py-2.5 text-right font-medium">
                      {money(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-right font-semibold">
                    Total
                  </td>
                  <td className="px-4 py-3 text-right font-bold">{money(total)}</td>
                </tr>
                <tr>
                  <td colSpan={4} className="px-4 py-2 text-right text-slate-600">
                    Paid
                  </td>
                  <td className="px-4 py-2 text-right text-emerald-700">{money(paid)}</td>
                </tr>
                <tr>
                  <td colSpan={4} className="px-4 py-2 text-right font-medium text-amber-800">
                    Balance
                  </td>
                  <td className="px-4 py-2 text-right font-bold text-amber-800">
                    {money(balance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>

          {inv.payments.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold">Payment history</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {inv.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex justify-between gap-4 rounded-lg border border-slate-100 px-3 py-2"
                  >
                    <span>
                      <span className="font-medium">{money(Number(p.amount))}</span>
                      <span className="ml-2 text-slate-500">{p.method}</span>
                      {p.reference && (
                        <span className="ml-2 font-mono text-xs text-slate-400">
                          {p.reference}
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-slate-400">
                      {formatDateTime(p.paidAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-6">
          {inv.status !== "CANCELLED" && inv.status !== "PAID" && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold">Record payment</h2>
              <div className="mt-3">
                <PaymentForm invoiceId={inv.id} balance={balance} />
              </div>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm text-sm">
            <h2 className="font-semibold">Insurance / claim</h2>
            <dl className="mt-3 space-y-2 text-slate-600">
              <div className="flex justify-between gap-2">
                <dt>Provider</dt>
                <dd>{inv.insuranceProvider || "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Policy #</dt>
                <dd>{inv.insuranceNumber || "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Claim status</dt>
                <dd className="font-medium">{inv.claimStatus || "NONE"}</dd>
              </div>
              {inv.claimCodes?.length > 0 && (
                <div>
                  <dt className="text-slate-500">Codes</dt>
                  <dd className="mt-1 font-mono text-xs">{inv.claimCodes.join(", ")}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
