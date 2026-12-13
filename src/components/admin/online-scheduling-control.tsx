"use client";

import { useState, useTransition } from "react";
import { setOnlineScheduling } from "@/server/actions/online-scheduling";

export function OnlineSchedulingControl({ enabled }: { enabled: boolean }) {
  const [current, setCurrent] = useState(enabled);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function changeSetting() {
    setMessage("");
    startTransition(async () => {
      const next = !current;
      const result = await setOnlineScheduling(next);
      if (!result.success) {
        setMessage(result.error);
        return;
      }
      setCurrent(next);
      setMessage(next ? "Online scheduling is on." : "Online scheduling is off.");
    });
  }

  return (
    <section aria-labelledby="online-scheduling-heading" className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
      <h2 id="online-scheduling-heading" className="font-semibold text-slate-900">Online scheduling</h2>
      <p className="mt-1 text-sm text-slate-600">
        {current ? "On: visitors can see slots and submit appointments." : "Off: visitors cannot see slots or submit appointments. Existing appointments are unchanged."}
      </p>
      <button type="button" onClick={changeSetting} disabled={pending} className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {pending ? "Saving..." : current ? "Turn online scheduling off" : "Turn online scheduling on"}
      </button>
      <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>
    </section>
  );
}
