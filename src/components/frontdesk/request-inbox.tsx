"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateAppointmentStatus } from "@/server/actions/appointments";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

type AppointmentRequest = {
  id: string;
  scheduledAt: Date | string;
  reason: string | null;
  notes: string | null;
  patient: {
    id: string;
    mrn: string;
    firstName: string;
    lastName: string;
    phone: string | null;
  };
};

function formatPreferredDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-NP", {
    dateStyle: "medium",
    timeZone: "Asia/Kathmandu",
  }).format(new Date(value));
}

export function RequestInbox({
  requests,
}: {
  requests: AppointmentRequest[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function cancelRequest(id: string) {
    setPendingId(id);
    startTransition(async () => {
      const result = await updateAppointmentStatus(id, "CANCELLED");
      setPendingId(null);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setError(null);
      router.refresh();
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-slate-900">
          Website appointment requests
        </h2>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
          {requests.length} pending
        </span>
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {requests.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500">
          No pending website requests.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Preferred date</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((request) => (
                <tr key={request.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">
                      {request.patient.firstName} {request.patient.lastName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {request.patient.phone || request.patient.mrn}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatPreferredDate(request.scheduledAt)}
                  </td>
                  <td className="max-w-[240px] px-4 py-3 text-slate-600">
                    <div>{request.reason || "—"}</div>
                    {request.notes && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {request.notes}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/frontdesk/appointments?requestId=${encodeURIComponent(request.id)}`}
                        className="inline-flex h-8 items-center rounded-md bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800"
                      >
                        Schedule
                      </Link>
                      <Link
                        href={`/frontdesk/patients/${request.patient.id}`}
                        className="inline-flex h-8 items-center rounded-md border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Patient
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => cancelRequest(request.id)}
                      >
                        {pendingId === request.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          "Cancel"
                        )}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
