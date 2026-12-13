"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { prescriptionSchema, type PrescriptionInput } from "@/lib/validations/pharmacy";
import { addPrescription } from "@/server/actions/pharmacy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Pill } from "lucide-react";

export function RxForm({
  encounterId,
  patientId,
}: {
  encounterId: string;
  patientId: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm<PrescriptionInput>({
    resolver: zodResolver(prescriptionSchema),
    defaultValues: {
      encounterId,
      patientId,
      medication: "",
      dosage: "",
      frequency: "",
    },
  });

  async function onSubmit(data: PrescriptionInput) {
    setError(null);
    const r = await addPrescription(data);
    if (!r.success) {
      setError(r.error);
      return;
    }
    reset({ encounterId, patientId, medication: "", dosage: "", frequency: "", duration: "", instructions: "" });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Medication *</Label>
          <Input className="mt-1.5" {...register("medication")} placeholder="Ibuprofen" />
        </div>
        <div>
          <Label>Dosage *</Label>
          <Input className="mt-1.5" {...register("dosage")} placeholder="400 mg" />
        </div>
        <div>
          <Label>Frequency *</Label>
          <Input className="mt-1.5" {...register("frequency")} placeholder="TID" />
        </div>
        <div>
          <Label>Duration</Label>
          <Input className="mt-1.5" {...register("duration")} placeholder="5 days" />
        </div>
        <div>
          <Label>Quantity *</Label>
          <Input type="number" min={1} step={1} required className="mt-1.5" {...register("quantity")} />
        </div>
        <div>
          <Label>Instructions</Label>
          <Input className="mt-1.5" {...register("instructions")} placeholder="After food" />
        </div>
      </div>
      <Button type="submit" size="sm" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pill className="h-4 w-4" />}
        Add prescription
      </Button>
    </form>
  );
}
