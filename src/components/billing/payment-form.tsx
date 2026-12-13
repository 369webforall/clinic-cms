"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  recordPaymentSchema,
  type RecordPaymentInput,
} from "@/lib/validations/billing";
import { recordPayment } from "@/server/actions/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2, Banknote } from "lucide-react";

export function PaymentForm({
  invoiceId,
  balance,
}: {
  invoiceId: string;
  balance: number;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, formState: { isSubmitting } } =
    useForm<RecordPaymentInput>({
      resolver: zodResolver(recordPaymentSchema),
      defaultValues: {
        invoiceId,
        amount: balance > 0 ? balance : 0,
        method: "CASH",
      },
    });

  async function onSubmit(data: RecordPaymentInput) {
    setError(null);
    const result = await recordPayment(data);
    if (!result.success) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  if (balance <= 0) {
    return (
      <p className="text-sm font-medium text-emerald-700">Fully paid — no balance due.</p>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Amount (balance ₹{balance.toFixed(2)})</Label>
          <Input
            type="number"
            step="0.01"
            min={0.01}
            className="mt-1.5"
            {...register("amount")}
          />
          <button
            type="button"
            className="mt-1 text-xs text-blue-600 hover:underline"
            onClick={() => setValue("amount", balance)}
          >
            Pay full balance
          </button>
        </div>
        <div>
          <Label>Method</Label>
          <Select className="mt-1.5" {...register("method")}>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="UPI">UPI</option>
            <option value="INSURANCE">Insurance</option>
            <option value="OTHER">Other</option>
          </Select>
        </div>
      </div>
      <div>
        <Label>Reference / txn ID</Label>
        <Input className="mt-1.5" {...register("reference")} placeholder="Optional" />
      </div>
      <Button type="submit" variant="success" size="sm" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />}
        Record payment
      </Button>
    </form>
  );
}
