"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { dispensePrescription } from "@/server/actions/pharmacy";
import { Button } from "@/components/ui/button";
import { MedicineSearch } from "@/components/pharmacy/medicine-search";
import { formatDateTime } from "@/lib/utils";
import { Loader2, Pill, AlertTriangle } from "lucide-react";

type Rx = {
  id: string;
  inventoryItemId: string | null;
  inventoryItem: {
    id: string;
    name: string;
    genericName: string | null;
    isActive: boolean;
  } | null;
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
  const [selectedInventory, setSelectedInventory] = useState<Record<string, string>>({});

  function dispense(prescriptionId: string, inventoryItemId?: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await dispensePrescription(prescriptionId, inventoryItemId);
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
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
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
            {items.map((rx) => {
              const isLinked = rx.inventoryItem?.isActive === true;
              const selectedItemId = selectedInventory[rx.id] ?? "";
              return (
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
                    {isLinked && (
                      <div className="mt-1 text-xs text-emerald-700">
                        Inventory: {rx.inventoryItem?.name}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {rx.frequency}
                    {rx.duration ? ` × ${rx.duration}` : ""}
                    {rx.quantity ? ` · Qty ${rx.quantity}` : ""}
                    {rx.instructions && (
                      <div className="mt-1 whitespace-pre-wrap break-words text-slate-800">
                        <span className="font-medium">Instructions:</span> {rx.instructions}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    Dr. {rx.encounter.doctor.lastName}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                    {formatDateTime(rx.createdAt)}
                  </td>
                  {canDispense && (
                    <td className="min-w-64 px-4 py-3 text-right">
                      {!isLinked && (
                        <div className="mb-2 text-left">
                          <label
                            htmlFor={`inventory-item-${rx.id}`}
                            className="text-xs font-medium text-slate-600"
                          >
                            Match prescription to inventory
                          </label>
                          <InventoryMatch
                            prescriptionId={rx.id}
                            onChange={(id) =>
                              setSelectedInventory((current) => ({
                                ...current,
                                [rx.id]: id,
                              }))
                            }
                          />
                          <p className="mt-1 text-left text-xs text-slate-500">
                            Free-text and older prescriptions must be matched explicitly.
                          </p>
                        </div>
                      )}
                      <Button
                        size="sm"
                        variant="success"
                        disabled={pending || (!isLinked && !selectedItemId)}
                        onClick={() =>
                          dispense(rx.id, isLinked ? undefined : selectedItemId)
                        }
                      >
                        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pill className="h-3.5 w-3.5" />}
                        Dispense
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InventoryMatch({
  prescriptionId,
  onChange,
}: {
  prescriptionId: string;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState("");

  return (
    <div className="mt-1">
      <MedicineSearch
        id={`inventory-item-${prescriptionId}`}
        value={query}
        placeholder="Search inventory"
        onChange={(value) => {
          setQuery(value);
          setSelectedName("");
          onChange("");
        }}
        onSelect={(medicine) => {
          setQuery(medicine.name);
          setSelectedName(
            `${medicine.name}${medicine.genericName ? ` · ${medicine.genericName}` : ""} (${medicine.unit})`
          );
          onChange(medicine.id);
        }}
      />
      {selectedName && (
        <p className="mt-1 text-xs text-emerald-700">Selected: {selectedName}</p>
      )}
    </div>
  );
}
