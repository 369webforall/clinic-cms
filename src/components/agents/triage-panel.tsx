"use client";

import { useState, useTransition } from "react";
import { triageSymptoms } from "@/server/actions/agents";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2, AlertTriangle, Activity, ShieldAlert } from "lucide-react";

type TriageResult = NonNullable<Awaited<ReturnType<typeof triageSymptoms>>>;

const levelStyle: Record<string, string> = {
  EMERGENCY: "bg-red-100 text-red-800 border-red-200",
  URGENT: "bg-orange-100 text-orange-800 border-orange-200",
  SEMI_URGENT: "bg-amber-100 text-amber-900 border-amber-200",
  ROUTINE: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

export function TriagePanel({ defaultText = "" }: { defaultText?: string }) {
  const [text, setText] = useState(defaultText);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const r = await triageSymptoms({ chiefComplaint: text, notes: text });
      setResult(r);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 text-rose-600" />
        <h3 className="text-sm font-semibold text-slate-900">Triage agent</h3>
      </div>
      <p className="text-xs text-slate-500">
        Rule-based priority from symptoms. Does not replace clinical judgment.
      </p>
      <div>
        <Label className="text-xs">Symptoms / chief complaint</Label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          placeholder="e.g. FOOSH injury, severe wrist pain, numbness…"
        />
      </div>
      <Button type="button" size="sm" disabled={pending || text.trim().length < 3} onClick={run}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
        Run triage
      </Button>
      {result && (
        <div className={`rounded-lg border p-3 text-sm ${levelStyle[result.level]}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold tracking-wide">
              {result.level.replace("_", " ")}
            </span>
            <span className="text-xs opacity-80">score {result.score}</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
            {result.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <div className="mt-2 space-y-1 text-xs font-medium">
            {result.recommendations.map((r, i) => (
              <div key={i} className="flex gap-1.5">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                {r}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
