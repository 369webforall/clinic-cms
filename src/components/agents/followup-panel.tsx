"use client";

import { useState, useTransition } from "react";
import { suggestFollowUp } from "@/server/actions/agents";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { Loader2, CalendarClock } from "lucide-react";

type FollowUp = NonNullable<Awaited<ReturnType<typeof suggestFollowUp>>>;

export function FollowUpPanel({ encounterId }: { encounterId: string }) {
  const [result, setResult] = useState<FollowUp | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const r = await suggestFollowUp(encounterId);
      setResult(r);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <CalendarClock className="h-4 w-4 text-sky-600" />
        <h3 className="text-sm font-semibold text-slate-900">Follow-up agent</h3>
      </div>
      <p className="text-xs text-slate-500">
        Suggests post-visit timing and tracks pending labs.
      </p>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={run}>
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <CalendarClock className="h-4 w-4" />
        )}
        Suggest follow-up
      </Button>
      {result && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
          <p className="font-medium">
            ~{result.daysFromNow} days · {formatDate(result.suggestedDate)}
          </p>
          <p className="mt-1 text-xs">{result.reason}</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
            {result.actions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
          {result.pendingLabs.length > 0 && (
            <div className="mt-2 border-t border-sky-200 pt-2 text-xs">
              <p className="font-medium">Pending labs</p>
              <ul className="mt-1 space-y-0.5">
                {result.pendingLabs.map((l) => (
                  <li key={l.id}>
                    {l.testName} — {l.status.replace(/_/g, " ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
