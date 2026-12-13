"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { updateLabStatus, enterLabResult } from "@/server/actions/lab";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import { Loader2, Beaker, CheckCircle2 } from "lucide-react";

type Item = {
  id: string;
  testName: string;
  testCode: string | null;
  sampleId: string | null;
  status: string;
  result: string | null;
  resultUnit: string | null;
  referenceRange: string | null;
  orderedAt: Date | string;
  patient: { mrn: string; firstName: string; lastName: string };
  encounter: {
    doctor: { firstName: string; lastName: string };
  };
};

const variant: Record<string, "default" | "info" | "warning" | "success" | "danger"> = {
  ORDERED: "default",
  SAMPLE_COLLECTED: "warning",
  IN_PROGRESS: "info",
  COMPLETED: "success",
  CANCELLED: "danger",
};

export function LabQueue({
  items,
  canEnterResults,
  canUpdateStatus,
}: {
  items: Item[];
  canEnterResults: boolean;
  canUpdateStatus: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [resultFor, setResultFor] = useState<string | null>(null);
  const [result, setResult] = useState("");
  const [unit, setUnit] = useState("");
  const [refRange, setRefRange] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function setStatus(orderId: string, status: "ORDERED" | "SAMPLE_COLLECTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED") {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const action = await updateLabStatus({ orderId, status });
      if (!action.success) {
        setError(action.error);
        return;
      }
      setNotice("Lab order status updated.");
      router.refresh();
    });
  }

  function saveResult(orderId: string) {
    if (!result.trim()) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const action = await enterLabResult({
        orderId,
        result: result.trim(),
        resultUnit: unit,
        referenceRange: refRange,
      });
      if (!action.success) {
        setError(action.error);
        return;
      }
      setResultFor(null);
      setResult("");
      setUnit("");
      setRefRange("");
      setNotice("Result saved and sent to the ordering doctor.");
      router.refresh();
    });
  }

  if (!items.length) {
    return (
      <div className="space-y-3">
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
          No lab orders in this view.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
      {items.map((item) => (
        <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">{item.testName}</span>
                {item.testCode && (
                  <span className="font-mono text-xs text-slate-500">{item.testCode}</span>
                )}
                <Badge variant={variant[item.status] ?? "default"}>
                  {item.status.replace(/_/g, " ")}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {item.patient.firstName} {item.patient.lastName}{" "}
                <span className="font-mono text-xs text-slate-400">{item.patient.mrn}</span>
              </p>
              <p className="text-xs text-slate-500">
                Sample {item.sampleId || "—"} · {formatDateTime(item.orderedAt)} · Dr.{" "}
                {item.encounter.doctor.lastName}
              </p>
              {item.result && (
                <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                  <strong>Result:</strong> {item.result}
                  {item.resultUnit ? ` ${item.resultUnit}` : ""}
                  {item.referenceRange ? ` (Ref: ${item.referenceRange})` : ""}
                </p>
              )}
              {item.status === "COMPLETED" && (
                <Link
                  href={`/print/lab/${item.id}`}
                  target="_blank"
                  className="mt-2 inline-flex text-sm font-medium text-blue-700 hover:text-blue-900"
                >
                  Print lab report
                </Link>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {canUpdateStatus && item.status === "ORDERED" && (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => setStatus(item.id, "SAMPLE_COLLECTED")}>
                  <Beaker className="h-3.5 w-3.5" />
                  Sample collected
                </Button>
              )}
              {canUpdateStatus && (item.status === "SAMPLE_COLLECTED" || item.status === "ORDERED") && (
                <Button size="sm" variant="secondary" disabled={pending} onClick={() => setStatus(item.id, "IN_PROGRESS")}>
                  In progress
                </Button>
              )}
              {canEnterResults && item.status !== "COMPLETED" && item.status !== "CANCELLED" && (
                <Button size="sm" disabled={pending} onClick={() => setResultFor(resultFor === item.id ? null : item.id)}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Enter result
                </Button>
              )}
            </div>
          </div>
          {resultFor === item.id && (
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>Result *</Label>
                  <Input className="mt-1.5" value={result} onChange={(e) => setResult(e.target.value)} />
                </div>
                <div>
                  <Label>Unit</Label>
                  <Input className="mt-1.5" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="mg/dL" />
                </div>
                <div>
                  <Label>Reference</Label>
                  <Input className="mt-1.5" value={refRange} onChange={(e) => setRefRange(e.target.value)} />
                </div>
              </div>
              <Button size="sm" variant="success" disabled={pending || !result.trim()} onClick={() => saveResult(item.id)}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Save & complete
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
