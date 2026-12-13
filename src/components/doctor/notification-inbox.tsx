"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { markDoctorNotificationRead } from "@/server/actions/lab";
import { Button } from "@/components/ui/button";

type Notification = {
  id: string;
  title: string;
  message: string;
  href: string;
  readAt: Date | string | null;
  createdAt: Date | string;
};

export function NotificationInbox({
  items,
}: {
  items: Notification[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function markRead(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await markDoctorNotificationRead(id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-semibold text-slate-900">Lab result notifications</h2>
        <p className="text-sm text-slate-500">
          {items.filter((item) => !item.readAt).length} unread
        </p>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
          No lab result notifications.
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
            >
              <Link href={item.href} className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-medium text-slate-900">{item.title}</span>
                  {!item.readAt && (
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                      New
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-sm text-slate-600">
                  {item.message}
                </span>
                <span className="mt-1 block text-xs text-slate-400">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </Link>
              {!item.readAt && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => markRead(item.id)}
                >
                  Mark read
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
