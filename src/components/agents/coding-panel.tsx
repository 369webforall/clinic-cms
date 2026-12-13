"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { suggestMedicalCodes, applyCodingSuggestions } from "@/server/actions/agents";
import { Button } from "@/components/ui/button";
import { Loader2, Code2, Check } from "lucide-react";

type CodingSuggestion = NonNullable<Awaited<ReturnType<typeof suggestMedicalCodes>>>;

export function CodingPanel({ encounterId }: { encounterId: string }) {
  const router = useRouter();
  const [result, setResult] = useState<CodingSuggestion | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  function run() {
    setMsg(null);
    startTransition(async () => {
      const r = await suggestMedicalCodes({ encounterId });
      setResult(r);
      setSelected(r?.icd10.slice(0, 2).map((c) => `${c.code} - ${c.label}`) ?? []);
    });
  }

  function toggle(codeLabel: string) {
    setSelected((prev) =>
      prev.includes(codeLabel) ? prev.filter((x) => x !== codeLabel) : [...prev, codeLabel]
    );
  }

  function apply() {
    if (!selected.length) return;
    startTransition(async () => {
      const r = await applyCodingSuggestions({ encounterId, codes: selected });
      if (r.success) {
        setMsg("Codes added to encounter diagnoses");
        router.refresh();
      } else {
        setMsg(r.error ?? "Failed");
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Code2 className="h-4 w-4 text-indigo-600" />
        <h3 className="text-sm font-semibold text-slate-900">Coding agent</h3>
      </div>
      <p className="text-xs text-slate-500">
        ICD-10 / CPT from SOAP &amp; ortho notes. Confirm before applying.
      </p>
      <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={run}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Code2 className="h-4 w-4" />}
        Suggest codes
      </Button>
      {msg && <p className="text-xs text-slate-600">{msg}</p>}
      {result && (
        <div className="space-y-3 text-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">ICD-10</p>
            {result.icd10.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">No ICD matches</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {result.icd10.map((c) => {
                  const label = `${c.code} - ${c.label}`;
                  const on = selected.includes(label);
                  return (
                    <li key={c.code}>
                      <button
                        type="button"
                        onClick={() => toggle(label)}
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                          on
                            ? "border-indigo-300 bg-indigo-50 text-indigo-900"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <span className="font-mono font-semibold">{c.code}</span> {c.label}
                        <span className="ml-1 text-slate-400">
                          {Math.round(c.confidence * 100)}%
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">CPT</p>
            {result.cpt.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">No CPT matches</p>
            ) : (
              <ul className="mt-1 space-y-1 text-xs text-slate-700">
                {result.cpt.map((c) => (
                  <li
                    key={c.code}
                    className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                  >
                    <span className="font-mono font-semibold">{c.code}</span> {c.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="text-[11px] text-slate-400">{result.notes}</p>
          {selected.length > 0 && (
            <Button type="button" size="sm" disabled={pending} onClick={apply}>
              <Check className="h-3.5 w-3.5" />
              Apply selected ICD to diagnoses
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
