"use client";

import { Printer } from "lucide-react";

export function PrintToolbar({ title }: { title?: string }) {
  return (
    <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 print:hidden">
      <span className="text-sm text-slate-600">
        {title || "Print preview"} — browser Print → “Save as PDF”
      </span>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
      >
        <Printer className="h-4 w-4" />
        Print / PDF
      </button>
    </div>
  );
}
