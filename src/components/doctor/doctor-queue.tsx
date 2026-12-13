"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { startEncounter } from "@/server/actions/encounters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import { Loader2, Stethoscope } from "lucide-react";

type Item = {
  id: string;
  tokenNo: number | null;
  status: string;
  reason: string | null;
  scheduledAt: Date | string;
  patient: {
    id: string;
    mrn: string;
    firstName: string;
    lastName: string;
    allergies: string[];
    chronicConditions: string[];
  };
};

export function DoctorQueue({ items }: { items: Item[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function open(appointmentId: string) {
    startTransition(async () => {
      const result = await startEncounter(appointmentId);
      if (result.success) {
        router.push(`/doctor/encounter/${result.data.encounterId}`);
        router.refresh();
      }
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
        No patients waiting for you right now.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-bold text-slate-900">
                #{item.tokenNo ?? "—"}
              </span>
              <span className="font-semibold text-slate-900">
                {item.patient.firstName} {item.patient.lastName}
              </span>
              <span className="font-mono text-xs text-slate-400">
                {item.patient.mrn}
              </span>
              <Badge
                variant={
                  item.status === "WITH_DOCTOR"
                    ? "success"
                    : item.status === "WAITING"
                      ? "warning"
                      : "info"
                }
              >
                {item.status.replace(/_/g, " ")}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {item.reason || "No chief complaint"} · {formatDateTime(item.scheduledAt)}
            </p>
            {item.patient.allergies.length > 0 && (
              <p className="mt-0.5 text-xs text-red-600">
                Allergies: {item.patient.allergies.join(", ")}
              </p>
            )}
          </div>
          <Button size="sm" disabled={pending} onClick={() => open(item.id)}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Stethoscope className="h-4 w-4" />
            )}
            {item.status === "WITH_DOCTOR" ? "Continue" : "Start consult"}
          </Button>
        </div>
      ))}
    </div>
  );
}
