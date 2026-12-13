"use client";

import { useState, useTransition } from "react";
import { findSimilarCases } from "@/server/actions/encounters";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { Loader2, Search } from "lucide-react";

type Case = {
  id: string;
  summary: string | null;
  assessment: string | null;
  diagnoses: string[];
  completedAt: Date | string | null;
  score: number;
  patient: { mrn: string; firstName: string; lastName: string };
  doctor: { firstName: string; lastName: string };
};

export function SimilarCases({ encounterId }: { encounterId: string }) {
  const [cases, setCases] = useState<Case[] | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const result = await findSimilarCases(encounterId);
      setCases(result as Case[]);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Similar cases</h3>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={run}>
          {pending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          Search
        </Button>
      </div>
      <p className="text-xs text-slate-500">
        Matches past completed encounters by clinical summary keywords.
      </p>
      {cases && cases.length === 0 && (
        <p className="text-sm text-slate-500">No similar cases found. Save SOAP first.</p>
      )}
      {cases && cases.length > 0 && (
        <ul className="space-y-2">
          {cases.map((c) => (
            <li
              key={c.id}
              className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm"
            >
              <div className="flex justify-between gap-2">
                <span className="font-medium text-slate-900">
                  {c.patient.firstName} {c.patient.lastName}
                </span>
                <span className="text-xs text-slate-400">score {c.score}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {c.patient.mrn} · Dr. {c.doctor.lastName}
                {c.completedAt ? ` · ${formatDate(c.completedAt)}` : ""}
              </p>
              <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                {c.summary || c.assessment || c.diagnoses.join(", ") || "—"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
