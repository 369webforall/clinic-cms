"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Specialty } from "@prisma/client";
import { DoctorShiftEditor } from "@/components/admin/doctor-shift-editor";
import { createDoctor, setDoctorActive } from "@/server/actions/doctors";
import {
  createDoctorSchema,
  type CreateDoctorInput,
} from "@/lib/validations/doctors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Loader2, UserPlus } from "lucide-react";

type DoctorAccount = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  specialty: Specialty | null;
  isActive: boolean;
  shifts: { weekday: number; startMinute: number; endMinute: number }[];
};

const specialtyNames: Record<Specialty, string> = {
  ORTHOPEDICS: "Orthopedics",
  GENERAL_PRACTICE: "General practice",
  SPORTS_MEDICINE: "Sports medicine",
  SPINE: "Spine",
};

export function DoctorManager({ doctors }: { doctors: DoctorAccount[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [updatingDoctorId, setUpdatingDoctorId] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<CreateDoctorInput>({
    resolver: zodResolver(createDoctorSchema),
    defaultValues: { specialty: "ORTHOPEDICS" },
  });

  async function onSubmit(data: CreateDoctorInput) {
    setError(null);
    setMessage(null);
    const result = await createDoctor(data);
    if (!result.success) {
      setError(result.error);
      return;
    }

    setMessage(
      "Doctor account created. Share the temporary password securely and ask the doctor to change it after signing in."
    );
    reset({ specialty: "ORTHOPEDICS" });
    router.refresh();
  }

  async function updateDoctorStatus(doctor: DoctorAccount) {
    setError(null);
    setMessage(null);
    setUpdatingDoctorId(doctor.id);
    try {
      const result = await setDoctorActive(doctor.id, !doctor.isActive);
      if (!result.success) {
        setError(result.error);
        return;
      }

      setMessage(
        `${doctor.firstName} ${doctor.lastName} is now ${
          doctor.isActive ? "inactive" : "active"
        }.`
      );
      router.refresh();
    } catch {
      setError("Could not update doctor status");
    } finally {
      setUpdatingDoctorId(null);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {message}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-blue-700" />
          <h2 className="text-lg font-semibold text-slate-900">Add doctor</h2>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          New active doctors are available for clinic bookings and their own
          doctor queue.
        </p>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="mt-5 grid gap-4 sm:grid-cols-2"
        >
          <div>
            <Label htmlFor="firstName">First name *</Label>
            <Input id="firstName" autoComplete="given-name" {...register("firstName")} />
          </div>
          <div>
            <Label htmlFor="lastName">Last name *</Label>
            <Input id="lastName" autoComplete="family-name" {...register("lastName")} />
          </div>
          <div>
            <Label htmlFor="email">Clinic email *</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              {...register("email")}
            />
          </div>
          <div>
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" type="tel" autoComplete="tel" {...register("phone")} />
          </div>
          <div>
            <Label htmlFor="specialty">Specialty *</Label>
            <Select id="specialty" {...register("specialty")}>
              {Object.entries(specialtyNames).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="temporaryPassword">Temporary password *</Label>
            <Input
              id="temporaryPassword"
              type="password"
              autoComplete="new-password"
              {...register("temporaryPassword")}
            />
            <p className="mt-1 text-xs text-slate-500">
              At least 12 characters. Share it out-of-band; it is not emailed.
            </p>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Create doctor account
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Doctor roster</h2>
          <p className="mt-1 text-sm text-slate-500">
            Inactive doctors are removed from new bookings and cannot sign in
            again. Existing sessions are rejected on their next server request.
          </p>
        </div>
        {doctors.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">No doctor accounts yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Doctor</th>
                  <th className="px-5 py-3">Specialty</th>
                  <th className="px-5 py-3">Shifts</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctors.map((doctor) => (
                  <tr key={doctor.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      Dr. {doctor.firstName} {doctor.lastName}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {doctor.specialty
                        ? specialtyNames[doctor.specialty]
                        : "Not set"}
                    </td>
                    <td className="px-5 py-3">
                      <DoctorShiftEditor
                        doctorId={doctor.id}
                        shifts={doctor.shifts}
                      />
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      <div>{doctor.email}</div>
                      {doctor.phone && (
                        <div className="text-xs text-slate-500">{doctor.phone}</div>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={
                          doctor.isActive
                            ? "rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-800"
                            : "rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600"
                        }
                      >
                        {doctor.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={updatingDoctorId !== null}
                        onClick={() => updateDoctorStatus(doctor)}
                      >
                        {updatingDoctorId === doctor.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : null}
                        {doctor.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
