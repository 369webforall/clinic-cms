"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { patientSchema, type PatientInput } from "@/lib/validations/patient";
import { registerPatient, updatePatient } from "@/server/actions/patients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2 } from "lucide-react";

type ExistingPatient = PatientInput & {
  id: string;
  mrn: string;
  updatedAt: string;
};

export function PatientForm({ patient }: { patient?: ExistingPatient }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm<PatientInput>({
    resolver: zodResolver(patientSchema),
    defaultValues: patient
      ? {
          firstName: patient.firstName,
          lastName: patient.lastName,
          phone: patient.phone ?? "",
          email: patient.email ?? "",
          dateOfBirth: patient.dateOfBirth ?? "",
          gender: patient.gender ?? "",
          address: patient.address ?? "",
          bloodGroup: patient.bloodGroup ?? "",
          allergies: patient.allergies ?? "",
          chronicConditions: patient.chronicConditions ?? "",
          emergencyName: patient.emergencyName ?? "",
          emergencyPhone: patient.emergencyPhone ?? "",
          insuranceProvider: patient.insuranceProvider ?? "",
          insuranceNumber: patient.insuranceNumber ?? "",
          notes: patient.notes ?? "",
        }
      : {
          firstName: "",
          lastName: "",
          phone: "",
          allergies: "",
          chronicConditions: "",
        },
  });

  async function onSubmit(data: PatientInput) {
    setError(null);
    const result = patient
      ? await updatePatient(patient.id, data, patient.updatedAt)
      : await registerPatient(data);
    if (!result.success) {
      setError(result.error);
      return;
    }
    router.push(`/frontdesk/patients/${result.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>First name *</Label>
          <Input className="mt-1.5" {...register("firstName")} />
          {errors.firstName && (
            <p className="mt-1 text-xs text-red-600">{errors.firstName.message}</p>
          )}
        </div>
        <div>
          <Label>Last name *</Label>
          <Input className="mt-1.5" {...register("lastName")} />
          {errors.lastName && (
            <p className="mt-1 text-xs text-red-600">{errors.lastName.message}</p>
          )}
        </div>
        <div>
          <Label>Phone *</Label>
          <Input className="mt-1.5" {...register("phone")} placeholder="+97798..." />
          {errors.phone && (
            <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>
          )}
        </div>
        <div>
          <Label>Email</Label>
          <Input type="email" className="mt-1.5" {...register("email")} />
        </div>
        <div>
          <Label>Date of birth</Label>
          <Input type="date" className="mt-1.5" {...register("dateOfBirth")} />
        </div>
        <div>
          <Label>Gender</Label>
          <Select className="mt-1.5" {...register("gender")}>
            <option value="">—</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </Select>
        </div>
        <div>
          <Label>Blood group</Label>
          <Select className="mt-1.5" {...register("bloodGroup")}>
            <option value="">—</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Address</Label>
          <Input className="mt-1.5" {...register("address")} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Allergies (comma-separated)</Label>
          <Input className="mt-1.5" {...register("allergies")} placeholder="NSAID, Penicillin" />
        </div>
        <div>
          <Label>Chronic conditions</Label>
          <Input
            className="mt-1.5"
            {...register("chronicConditions")}
            placeholder="Hypertension, Diabetes"
          />
        </div>
        <div>
          <Label>Emergency contact name</Label>
          <Input className="mt-1.5" {...register("emergencyName")} />
        </div>
        <div>
          <Label>Emergency phone</Label>
          <Input className="mt-1.5" {...register("emergencyPhone")} />
        </div>
        <div>
          <Label>Insurance provider</Label>
          <Input className="mt-1.5" {...register("insuranceProvider")} />
        </div>
        <div>
          <Label>Insurance number</Label>
          <Input className="mt-1.5" {...register("insuranceNumber")} />
        </div>
      </div>

      <div>
        <Label>Notes</Label>
        <Input className="mt-1.5" {...register("notes")} />
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {patient ? "Save changes" : "Register patient"}
      </Button>
    </form>
  );
}
