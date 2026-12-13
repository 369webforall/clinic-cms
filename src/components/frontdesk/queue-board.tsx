"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateAppointmentStatus } from "@/server/actions/appointments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { SmsReminderButton } from "@/components/frontdesk/sms-reminder-button";

type QueueItem = {
  id: string;
  tokenNo: number | null;
  status: string;
  type: string;
  reason: string | null;
  scheduledAt: Date | string;
  patient: {
    id: string;
    mrn: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    allergies: string[];
  };
  doctor: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
};

const statusVariant: Record<string, "default" | "success" | "warning" | "danger" | "info"> = {
  SCHEDULED: "default",
  ARRIVED: "info",
  WAITING: "warning",
  WITH_DOCTOR: "success",
  COMPLETED: "default",
  NO_SHOW: "danger",
  CANCELLED: "danger",
};

const nextActions: Record<string, { label: string; status: string }[]> = {
  SCHEDULED: [
    { label: "Check in", status: "ARRIVED" },
    { label: "No show", status: "NO_SHOW" },
    { label: "Cancel", status: "CANCELLED" },
  ],
  ARRIVED: [
    { label: "Waiting", status: "WAITING" },
    { label: "With doctor", status: "WITH_DOCTOR" },
  ],
  WAITING: [{ label: "With doctor", status: "WITH_DOCTOR" }],
  WITH_DOCTOR: [{ label: "Complete", status: "COMPLETED" }],
};

export function QueueBoard({ items }: { items: QueueItem[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function setStatus(id: string, status: string) {
    setNotice(null);
    startTransition(async () => {
      const result = await updateAppointmentStatus(id, status);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setError(null);
      setNotice(result.data.notification ?? null);
      router.refresh();
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
        No patients in today&apos;s queue yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          {notice}
        </p>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Token</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Doctor</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/80">
                <td className="px-4 py-3 font-mono text-lg font-bold text-slate-900">
                  {item.tokenNo ?? "—"}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">
                    {item.patient.firstName} {item.patient.lastName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {item.patient.mrn}
                    {item.patient.phone ? ` · ${item.patient.phone}` : ""}
                  </div>
                  {item.patient.allergies?.length > 0 && (
                    <div className="mt-0.5 text-xs text-red-600">
                      Allergies: {item.patient.allergies.join(", ")}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {item.doctor
                    ? `Dr. ${item.doctor.firstName} ${item.doctor.lastName}`
                    : "—"}
                </td>
                <td className="max-w-[140px] truncate px-4 py-3 text-slate-600">
                  {item.reason || "—"}
                  <span className="ml-1 text-xs text-slate-400">{item.type}</span>
                </td>
                <td className="px-4 py-3">
                  <Badge variant={statusVariant[item.status] ?? "default"}>
                    {item.status.replace(/_/g, " ")}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  {formatDateTime(item.scheduledAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex flex-wrap justify-end gap-1">
                    {(nextActions[item.status] ?? []).map((a) => (
                      <Button
                        key={a.status}
                        size="sm"
                        variant={a.status === "CANCELLED" || a.status === "NO_SHOW" ? "outline" : "secondary"}
                        disabled={pending}
                        onClick={() => setStatus(item.id, a.status)}
                      >
                        {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                        {a.label}
                      </Button>
                    ))}
                    {item.status === "SCHEDULED" && (
                      <SmsReminderButton appointmentId={item.id} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
