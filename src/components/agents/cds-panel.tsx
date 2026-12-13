"use client";

import { useState, useTransition, useEffect } from "react";
import { runClinicalDecisionSupport } from "@/server/actions/agents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, ShieldCheck, AlertOctagon } from "lucide-react";

type CdsResult = NonNullable<Awaited<ReturnType<typeof runClinicalDecisionSupport>>>;

export function CdsPanel({
  patientId,
  encounterId,
  initialMeds = "",
}: {
  patientId?: string;
  encounterId?: string;
  initialMeds?: string;
}) {
  const [meds, setMeds] = useState(initialMeds);
  const [result, setResult] = useState<CdsResult | null>(null);
  const [pending, startTransition] = useTransition();

  function run(extra?: string) {
    const list = (extra ?? meds)
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    startTransition(async () => {
      const r = await runClinicalDecisionSupport({
        patientId,
        encounterId,
        medications: list,
      });
      setResult(r);
    });
  }

  useEffect(() => {
    if (encounterId || patientId) run(initialMeds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounterId, patientId]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-teal-600" />
        <h3 className="text-sm font-semibold text-slate-900">CDS agent</h3>
      </div>
      <p className="text-xs text-slate-500">
        Allergy &amp; interaction checks against patient history and proposed meds.
      </p>
      <div>
        <Label className="text-xs">Medications to check</Label>
        <Input
          value={meds}
          onChange={(e) => setMeds(e.target.value)}
          className="mt-1"
          placeholder="Ibuprofen 400mg, Amoxicillin…"
        />
      </div>
      <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => run()}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
        Check safety
      </Button>
      {result && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            result.safe
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <p className="font-medium">{result.summary}</p>
          {result.alerts.length > 0 && (
            <ul className="mt-2 space-y-2">
              {result.alerts.map((a, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    <span className="font-semibold">[{a.severity}]</span> {a.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
