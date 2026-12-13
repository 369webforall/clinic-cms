"use client";

import { useState, useTransition } from "react";
import { sendAppointmentReminder, sendUpcomingRemindersBatch } from "@/server/actions/reminders";
import { Button } from "@/components/ui/button";
import { Loader2, MessageSquare } from "lucide-react";

export function SmsReminderButton({ appointmentId }: { appointmentId: string }) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => {
          setMsg(null);
          startTransition(async () => {
            const r = await sendAppointmentReminder(appointmentId);
            setMsg(
              r.success
                ? `Sent via ${r.data.provider}`
                : r.error || "Failed"
            );
          });
        }}
      >
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <MessageSquare className="h-3.5 w-3.5" />
        )}
        SMS
      </Button>
      {msg && <span className="text-[10px] text-slate-500">{msg}</span>}
    </span>
  );
}

export function BatchSmsButton() {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={pending}
        onClick={() => {
          setMsg(null);
          startTransition(async () => {
            const r = await sendUpcomingRemindersBatch();
            if (r.success) {
              setMsg(
                `Sent ${r.data.sent}, failed ${r.data.failed}, skipped ${r.data.skipped}`
              );
            } else {
              setMsg(r.error || "Failed");
            }
          });
        }}
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <MessageSquare className="h-4 w-4" />
        )}
        SMS next 24h
      </Button>
      {msg && <span className="text-xs text-slate-500">{msg}</span>}
    </div>
  );
}
