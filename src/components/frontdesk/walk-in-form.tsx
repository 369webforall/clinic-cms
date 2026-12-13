"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { walkInSchema, type WalkInInput } from "@/lib/validations/patient";
import { createWalkIn } from "@/server/actions/appointments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2 } from "lucide-react";

type Doctor = { id: string; firstName: string; lastName: string; specialty: string | null };
type PatientOpt = { id: string; mrn: string; firstName: string; lastName: string };

export function WalkInForm({
  doctors,
  patients,
}: {
  doctors: Doctor[];
  patients: PatientOpt[];
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<WalkInInput>({
    resolver: zodResolver(walkInSchema),
  });

  async function onSubmit(data: WalkInInput) {
    setError(null);
    setMsg(null);
    const result = await createWalkIn(data);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setMsg(`Added to queue — Token #${result.data.tokenNo}`);
    reset();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      <div>
        <Label>Patient *</Label>
        <Select className="mt-1.5" {...register("patientId")}>
          <option value="">Select…</option>
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.firstName} {p.lastName} ({p.mrn})
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label>Doctor *</Label>
        <Select className="mt-1.5" {...register("doctorId")}>
          <option value="">Select…</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              Dr. {d.firstName} {d.lastName}
              {d.specialty ? ` · ${d.specialty}` : ""}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label>Chief complaint</Label>
        <Input className="mt-1.5" {...register("reason")} placeholder="Knee pain, FOOSH…" />
      </div>
      <Button type="submit" size="sm" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Add to queue
      </Button>
    </form>
  );
}
