import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getPharmacyQueue } from "@/server/actions/pharmacy";
import { DispenseQueue } from "@/components/pharmacy/dispense-queue";
import { Button } from "@/components/ui/button";
import { Package } from "lucide-react";

export default async function PharmacyPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "PHARMACIST", "DOCTOR"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

  const canDispense = ["ADMIN", "PHARMACIST"].includes(session.user.role);
  const queue = await getPharmacyQueue();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pharmacy</h1>
          <p className="text-slate-500">Dispense queue · inventory-aware</p>
        </div>
        {["ADMIN", "PHARMACIST"].includes(session.user.role) && (
          <Link href="/pharmacy/inventory">
            <Button size="sm" variant="outline">
              <Package className="h-4 w-4" />
              Inventory
            </Button>
          </Link>
        )}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:w-48">
        <p className="text-sm text-slate-500">Pending</p>
        <p className="mt-1 text-3xl font-bold text-slate-900">{queue.length}</p>
      </div>
      <DispenseQueue
        items={queue}
        canDispense={canDispense}
      />
    </div>
  );
}
