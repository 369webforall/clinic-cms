"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createInvoice, suggestInvoiceItems } from "@/server/actions/billing";
import { FEE_CATALOG } from "@/lib/validations/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2, Plus, Trash2, FileText, Sparkles } from "lucide-react";

type PatientOpt = { id: string; mrn: string; firstName: string; lastName: string };
type EncounterOpt = {
  id: string;
  patientId: string;
  chiefComplaint: string | null;
  patient: PatientOpt;
  doctor: { firstName: string; lastName: string };
};

type Line = {
  description: string;
  category: "CONSULTATION" | "LAB" | "PHARMACY" | "PROCEDURE" | "OTHER";
  qty: number;
  unitPrice: number;
};

export function InvoiceForm({
  patients,
  encounters,
}: {
  patients: PatientOpt[];
  encounters: EncounterOpt[];
}) {
  const router = useRouter();
  const [patientId, setPatientId] = useState("");
  const [encounterId, setEncounterId] = useState("");
  const [notes, setNotes] = useState("");
  const [claimCodes, setClaimCodes] = useState("");
  const [lines, setLines] = useState<Line[]>([
    { description: "Orthopedic consultation", category: "CONSULTATION", qty: 1, unitPrice: 800 },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  async function loadFromEncounter() {
    if (!encounterId) return;
    setSuggesting(true);
    setError(null);
    try {
      const data = await suggestInvoiceItems(encounterId);
      if (!data) {
        setError("Could not load encounter");
        return;
      }
      setPatientId(data.patientId);
      setLines(
        data.items.map((i) => ({
          description: i.description,
          category: i.category as Line["category"],
          qty: i.qty,
          unitPrice: i.unitPrice,
        }))
      );
      setClaimCodes(data.claimCodes.join(", "));
    } finally {
      setSuggesting(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!patientId) {
      setError("Select a patient");
      return;
    }
    if (!lines.length || lines.some((l) => !l.description)) {
      setError("Each line needs a description");
      return;
    }
    setLoading(true);
    const result = await createInvoice({
      patientId,
      encounterId: encounterId || undefined,
      notes,
      claimCodes,
      items: lines,
    });
    setLoading(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    router.push(`/billing/${result.data.id}`);
    router.refresh();
  }

  const patientEncounters = encounters.filter(
    (e) => !patientId || e.patientId === patientId
  );

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Patient *</Label>
          <Select
            className="mt-1.5"
            value={patientId}
            onChange={(e) => {
              setPatientId(e.target.value);
              setEncounterId("");
            }}
          >
            <option value="">Select…</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName} ({p.mrn})
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Link encounter (optional)</Label>
          <div className="mt-1.5 flex gap-2">
            <Select
              className="flex-1"
              value={encounterId}
              onChange={(e) => setEncounterId(e.target.value)}
            >
              <option value="">None</option>
              {patientEncounters.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.patient.firstName} — {e.chiefComplaint || "Visit"} (Dr.{" "}
                  {e.doctor.lastName})
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!encounterId || suggesting}
              onClick={loadFromEncounter}
            >
              {suggesting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Auto-fill
            </Button>
          </div>
        </div>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <Label>Line items</Label>
          <div className="flex flex-wrap gap-2">
            <Select
              className="w-auto text-xs"
              value=""
              onChange={(e) => {
                const fee = FEE_CATALOG.find((f) => f.description === e.target.value);
                if (!fee) return;
                setLines((prev) => [
                  ...prev,
                  {
                    description: fee.description,
                    category: fee.category,
                    qty: 1,
                    unitPrice: fee.unitPrice,
                  },
                ]);
              }}
            >
              <option value="">+ Catalog</option>
              {FEE_CATALOG.map((f) => (
                <option key={f.description} value={f.description}>
                  {f.description} (₹{f.unitPrice})
                </option>
              ))}
            </Select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  { description: "", category: "OTHER", qty: 1, unitPrice: 0 },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Line
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          {lines.map((line, i) => (
            <div
              key={i}
              className="grid grid-cols-12 gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-2"
            >
              <div className="col-span-12 sm:col-span-5">
                <Input
                  placeholder="Description"
                  value={line.description}
                  onChange={(e) => updateLine(i, { description: e.target.value })}
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Select
                  value={line.category}
                  onChange={(e) =>
                    updateLine(i, { category: e.target.value as Line["category"] })
                  }
                >
                  <option value="CONSULTATION">Consult</option>
                  <option value="LAB">Lab</option>
                  <option value="PHARMACY">Pharmacy</option>
                  <option value="PROCEDURE">Procedure</option>
                  <option value="OTHER">Other</option>
                </Select>
              </div>
              <div className="col-span-3 sm:col-span-1">
                <Input
                  type="number"
                  min={1}
                  value={line.qty}
                  onChange={(e) => updateLine(i, { qty: Number(e.target.value) || 1 })}
                />
              </div>
              <div className="col-span-3 sm:col-span-2">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={line.unitPrice}
                  onChange={(e) =>
                    updateLine(i, { unitPrice: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="col-span-1 flex items-center justify-end text-sm font-medium">
                ₹{(line.qty * line.unitPrice).toFixed(0)}
              </div>
              <div className="col-span-1 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={lines.length === 1}
                  onClick={() => setLines((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </Button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex justify-end text-lg font-bold">Total: ₹{total.toFixed(2)}</div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Claim / ICD codes</Label>
          <Input
            className="mt-1.5"
            value={claimCodes}
            onChange={(e) => setClaimCodes(e.target.value)}
            placeholder="S52.5, M17.11"
          />
        </div>
        <div>
          <Label>Notes</Label>
          <Input className="mt-1.5" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      <Button type="submit" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
        Create invoice
      </Button>
    </form>
  );
}
