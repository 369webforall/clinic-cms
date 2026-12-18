"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { appointmentSchema, type AppointmentInput } from "@/lib/validations/patient";
import {
  createAppointment,
  getAvailableAppointmentSlots,
} from "@/server/actions/appointments";
import { sendAppointmentConfirmation } from "@/server/actions/reminders";
import { getClinicWeekday } from "@/lib/appointments/schedule";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { PatientPicker, type PatientOption } from "@/components/frontdesk/patient-picker";
import { Loader2 } from "lucide-react";

type Doctor = { id: string; firstName: string; lastName: string; specialty: string | null };

export function AppointmentForm({
  doctors,
  patients,
  defaultPatientId,
  requestId,
  defaultReason,
  defaultNotes,
  initialDateKey,
}: {
  doctors: Doctor[];
  patients: PatientOption[];
  defaultPatientId?: string;
  requestId?: string;
  defaultReason?: string;
  defaultNotes?: string;
  initialDateKey: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [completionMessage, setCompletionMessage] = useState<string | null>(null);
  const [dateKey, setDateKey] = useState(initialDateKey);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [remainingCapacity, setRemainingCapacity] = useState<number | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { isSubmitting },
  } = useForm<AppointmentInput>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      patientId: defaultPatientId ?? "",
      reason: defaultReason ?? "",
      notes: defaultNotes ?? "",
      type: "SCHEDULED",
    },
  });
  const selectedDoctorId = watch("doctorId");
  const selectedPatientId = watch("patientId");
  const clinicClosed = getClinicWeekday(dateKey) === 6;

  useEffect(() => {
    setSelectedSlot("");
    setValue("scheduledAt", "");
    setAvailableSlots([]);
    setRemainingCapacity(null);
    setLoadingSlots(false);

    if (!selectedDoctorId || !dateKey) return;

    let active = true;
    setLoadingSlots(true);
    setError(null);
    getAvailableAppointmentSlots(dateKey, selectedDoctorId)
      .then((result) => {
        if (!active) return;
        if (!result.success) {
          setError(result.error);
          return;
        }
        setAvailableSlots(result.data.slots);
        setRemainingCapacity(result.data.remaining);
      })
      .catch(() => {
        if (active) setError("Could not load available appointment slots");
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
    };
  }, [dateKey, selectedDoctorId, setValue]);

  async function onSubmit(data: AppointmentInput) {
    setError(null);
    const result = await createAppointment(data, requestId);
    if (!result.success) {
      setError(result.error);
      return;
    }
    if (requestId) {
      try {
        const confirmation = await sendAppointmentConfirmation(result.data.id);
        const delivery = confirmation.success
          ? confirmation.data.provider === "console"
            ? "SMS confirmation logged to the development console."
            : `Confirmation SMS sent via ${confirmation.data.provider}.`
          : `Confirmation SMS was not sent: ${confirmation.error}`;
        setCompletionMessage(
          `Appointment scheduled. ${delivery}${confirmation.success && confirmation.data.warning ? ` ${confirmation.data.warning}.` : ""}`
        );
      } catch {
        setCompletionMessage(
          "Appointment scheduled, but the SMS confirmation result could not be verified. Check the appointment before retrying."
        );
      }
    } else {
      setCompletionMessage("Appointment scheduled.");
    }
  }

  if (completionMessage) {
    return (
      <div
        role="status"
        className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900"
      >
        <p>{completionMessage}</p>
        <Link
          href="/frontdesk"
          className="inline-flex h-9 items-center rounded-md bg-blue-700 px-4 font-medium text-white hover:bg-blue-800"
        >
          Return to frontdesk
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <PatientPicker
            patients={patients}
            value={selectedPatientId}
            onChange={(patientId) =>
              setValue("patientId", patientId, { shouldValidate: true })
            }
          />
        </div>
        <div>
          <Label>Doctor *</Label>
          <Select className="mt-1.5" {...register("doctorId")}>
            <option value="">Select…</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                Dr. {d.firstName} {d.lastName}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Visit date *</Label>
          <Input
            type="date"
            min={initialDateKey}
            value={dateKey}
            onChange={(event) => setDateKey(event.target.value)}
            className="mt-1.5"
          />
          {clinicClosed && (
            <p role="status" className="mt-1 text-xs text-amber-700">
              The clinic is closed on Saturdays. Choose a Sunday–Friday date.
            </p>
          )}
        </div>
        <div>
          <Label>Available appointment time *</Label>
          <Select
            className="mt-1.5"
            value={selectedSlot}
            disabled={loadingSlots || !selectedDoctorId || availableSlots.length === 0}
            onChange={(event) => {
              const time = event.target.value;
              setSelectedSlot(time);
              setValue("scheduledAt", time ? `${dateKey}T${time}` : "", {
                shouldValidate: true,
              });
            }}
          >
            <option value="">
              {loadingSlots
                ? "Loading slots…"
                : clinicClosed
                  ? "Clinic closed Saturday"
                : availableSlots.length
                  ? "Select a time…"
                  : "No available slots"}
            </option>
            {availableSlots.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </Select>
          <input type="hidden" {...register("scheduledAt")} />
          <p className="mt-1 text-xs text-slate-500">
            Sun–Fri, 7:00–9:50 AM · Asia/Kathmandu
            {remainingCapacity !== null
              ? ` · ${remainingCapacity} of 50 clinic places remain`
              : ""}
          </p>
        </div>
        <div>
          <Label>Type</Label>
          <Select className="mt-1.5" {...register("type")}>
            <option value="SCHEDULED">Scheduled</option>
            <option value="FOLLOW_UP">Follow-up</option>
          </Select>
        </div>
      </div>
      <div>
        <Label>Reason</Label>
        <Input className="mt-1.5" {...register("reason")} />
      </div>
      <div>
        <Label>Notes</Label>
        <textarea
          className="mt-1.5 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          rows={4}
          {...register("notes")}
        />
      </div>
      <Button type="submit" disabled={isSubmitting || !selectedSlot}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Book appointment
      </Button>
    </form>
  );
}
