import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getInventory } from "@/server/actions/pharmacy";
import { AddItemForm, AddBatchForm } from "@/components/pharmacy/inventory-forms";
import { formatDate } from "@/lib/utils";
import { ArrowLeft, AlertTriangle } from "lucide-react";

export default async function InventoryPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "PHARMACIST"].includes(session.user.role)) {
    redirect("/pharmacy");
  }

  const items = await getInventory();
  const low = items.filter((i) => i.lowStock).length;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/pharmacy"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Pharmacy
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Inventory</h1>
        <p className="text-slate-500">
          Stock &amp; batches
          {low > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              {low} low stock
            </span>
          )}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                    No items yet
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className={item.lowStock ? "bg-amber-50/50" : ""}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{item.name}</div>
                      {item.genericName && (
                        <div className="text-xs text-slate-500">{item.genericName}</div>
                      )}
                      {item.lowStock && (
                        <span className="text-xs text-amber-700">Low stock</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold">{item.totalQty}</td>
                    <td className="px-4 py-3">{item.unit}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.nearestExpiry ? formatDate(item.nearestExpiry) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold">Add medicine</h2>
            <div className="mt-3">
              <AddItemForm />
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold">Receive batch</h2>
            <div className="mt-3">
              <AddBatchForm items={items.map((i) => ({ id: i.id, name: i.name }))} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
