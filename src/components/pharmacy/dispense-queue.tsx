"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { dispensePrescription } from "@/server/actions/pharmacy";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import { Loader2, Pill, AlertTriangle } from "lucide-react";

type Rx = {
  id: string;
  medication: string;
  dosage: string;
  frequency: string;
  duration: string | null;
  quantity: number | null;
  instructions: string | null;
  createdAt: Date | string;
  patient: {
    mrn: string;
    firstName: string;
    lastName: string;
    allergies: string[];
  };
  encounter: { doctor: { firstName: string; lastName: string } };
};

export function DispenseQueue({
  items,
  canDispense,
}: {
  items: Rx[];
  canDispense: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function dispense(id: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await dispensePrescription(id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setNotice(
        `Dispensed ${result.data.quantity} of ${result.data.medication}.`
      );
      router.refresh();
    });
  }

  if (!items.length) {
    return (
      <div className="space-y-3">
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
          No pending prescriptions.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
          <tr>
            <th className="px-4 py-3">Patient</th>
            <th className="px-4 py-3">Medication</th>
            <th className="px-4 py-3">Sig</th>
            <th className="px-4 py-3">Doctor</th>
            <th className="px-4 py-3">Ordered</th>
            {canDispense && <th className="px-4 py-3 text-right">Action</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((rx) => (
            <tr key={rx.id} className="hover:bg-slate-50/80">
              <td className="px-4 py-3">
                <div className="font-medium">
                  {rx.patient.firstName} {rx.patient.lastName}
                </div>
                <div className="text-xs text-slate-500">{rx.patient.mrn}</div>
                {rx.patient.allergies?.length > 0 && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-red-600">
                    <AlertTriangle className="h-3 w-3" />
                    {rx.patient.allergies.join(", ")}
                  </div>
                )}
              </td>
              <td className="px-4 py-3">
                <div className="font-medium">{rx.medication}</div>
                <div className="text-xs text-slate-500">{rx.dosage}</div>
              </td>
              <td className="px-4 py-3 text-slate-600">
                {rx.frequency}
                {rx.duration ? ` × ${rx.duration}` : ""}
                {rx.quantity ? ` · Qty ${rx.quantity}` : ""}
              </td>
              <td className="px-4 py-3 text-slate-600">
                Dr. {rx.encounter.doctor.lastName}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                {formatDateTime(rx.createdAt)}
              </td>
              {canDispense && (
                <td className="px-4 py-3 text-right">
                  <Button size="sm" variant="success" disabled={pending} onClick={() => dispense(rx.id)}>
                    {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pill className="h-3.5 w-3.5" />}
                    Dispense
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </div>
  );
}
