import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ClinicHeader } from "@/components/print/clinic-header";
import { PrintToolbar } from "@/components/print/print-toolbar";
import { formatDateTime } from "@/lib/utils";

function money(n: number) {
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default async function PrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) notFound();

  const { id } = await params;
  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: { patient: true, payments: { orderBy: { paidAt: "asc" } } },
  });
  if (!inv) notFound();

  const items =
    (inv.items as Array<{
      description: string;
      category: string;
      qty: number;
      unitPrice: number;
      amount: number;
    }>) ?? [];
  const total = Number(inv.totalAmount);
  const paid = Number(inv.paidAmount);

  return (
    <>
      <PrintToolbar title={`Invoice ${inv.invoiceNo}`} />
      <article className="print-page">
        <ClinicHeader subtitle="TAX INVOICE" docNo={inv.invoiceNo} />
        <div className="mb-6 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs font-medium uppercase text-slate-500">Bill to</p>
            <p className="font-semibold">
              {inv.patient.firstName} {inv.patient.lastName}
            </p>
            <p className="text-slate-600">{inv.patient.mrn}</p>
            {inv.patient.phone && <p className="text-slate-600">{inv.patient.phone}</p>}
            {inv.patient.address && (
              <p className="text-slate-600">{inv.patient.address}</p>
            )}
          </div>
          <div className="text-right">
            <p>
              <span className="text-slate-500">Date:</span>{" "}
              {formatDateTime(inv.createdAt)}
            </p>
            <p>
              <span className="text-slate-500">Status:</span> {inv.status}
            </p>
            {inv.insuranceProvider && (
              <p className="text-slate-600">
                Insurance: {inv.insuranceProvider}
                {inv.insuranceNumber ? ` · ${inv.insuranceNumber}` : ""}
              </p>
            )}
          </div>
        </div>

        <table className="mb-6 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-slate-800 text-left">
              <th className="py-2 pr-2">Description</th>
              <th className="py-2 pr-2">Category</th>
              <th className="py-2 pr-2 text-right">Qty</th>
              <th className="py-2 pr-2 text-right">Rate</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i} className="border-b border-slate-200">
                <td className="py-2 pr-2">{item.description}</td>
                <td className="py-2 pr-2 text-slate-600">{item.category}</td>
                <td className="py-2 pr-2 text-right">{item.qty}</td>
                <td className="py-2 pr-2 text-right">{money(item.unitPrice)}</td>
                <td className="py-2 text-right font-medium">{money(item.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="pt-3 text-right font-semibold">
                Total
              </td>
              <td className="pt-3 text-right font-bold">{money(total)}</td>
            </tr>
            <tr>
              <td colSpan={4} className="text-right text-slate-600">
                Paid
              </td>
              <td className="text-right">{money(paid)}</td>
            </tr>
            <tr>
              <td colSpan={4} className="text-right font-semibold">
                Balance
              </td>
              <td className="text-right font-bold">{money(total - paid)}</td>
            </tr>
          </tfoot>
        </table>

        {inv.payments.length > 0 && (
          <div className="mb-6 text-sm">
            <p className="mb-1 font-semibold">Payments</p>
            <ul className="space-y-1 text-slate-700">
              {inv.payments.map((p) => (
                <li key={p.id}>
                  {money(Number(p.amount))} · {p.method}
                  {p.reference ? ` · ${p.reference}` : ""} ·{" "}
                  {formatDateTime(p.paidAt)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {inv.notes && (
          <p className="text-sm text-slate-600">
            <strong>Notes:</strong> {inv.notes}
          </p>
        )}

        <footer className="mt-10 border-t border-slate-200 pt-4 text-xs text-slate-500">
          Computer-generated invoice · Clinic CMS · Not a legal tax invoice unless
          configured for your jurisdiction
        </footer>
      </article>
    </>
  );
}
